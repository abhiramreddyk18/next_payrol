/**
 * nextPayroll Backend (MongoDB Edition) — with per-employee overrides & time windows
 * Set MONGO_URI in .env (default: mongodb://localhost:27017/nextpayroll)
 */
const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const ExcelJS = require('exceljs');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/nextpayroll';
const PORT = process.env.PORT || 5000;

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// ---- Mongo connection ----
mongoose.set('strictQuery', true);
mongoose.connect(MONGO_URI).then(()=>{
  console.log('MongoDB connected:', MONGO_URI);
}).catch(err=>{
  console.error('MongoDB connect error', err);
  process.exit(1);
});

// ---- Models ----
const Employee = require('./models/Employee');
const ManualGroup = require('./models/ManualGroup');
const Template = require('./models/Template');
const Setting = require('./models/Setting');

async function getSettings() {
  let s = await Setting.findOne({ key: 'main' });
  if (!s) {
    s = await Setting.create({ key: 'main', timeConstraintsEnabled: false, typeGroupTemplates: {}, perEmployeeTemplates: {} });
  }
  return s;
}

// ---- Utils ----
function listTypeGroupsFromEmployees(employees) {
  const map = {};
  for (const e of employees) {
    const t = (e.employee_type || 'Unknown').trim();
    if (!map[t]) map[t] = [];
    map[t].push(e.emp_id);
  }
  return Object.keys(map).map(type => ({ id: `type:${type}`, type, memberEmpIds: map[type] }));
}

function isActiveComponent(settings, comp, runDateISO) {
  // default permanent (true) unless time window is enabled globally AND comp has a real window
  if (!settings.timeConstraintsEnabled) return true;
  if (!comp || !comp.timeWindow || !comp.timeWindow.from) return true;
  const d = new Date(runDateISO);
  const from = new Date(comp.timeWindow.from);
  const to = comp.timeWindow.to ? new Date(comp.timeWindow.to) : null;
  if (Number.isNaN(from.getTime())) return true; // if invalid date, ignore the window
  if (d < from) return false;
  if (to && !Number.isNaN(to.getTime()) && d > to) return false;
  return true;
}

// Merge template components with per-employee overrides by name.
// If override has same name → it replaces the template component.
// If override has new name → it is added.
// Disabled/inactive overrides are skipped.
function buildFinalComponents(tmplComponents, empOverrides, settings, runDateISO) {
  const out = [];
  const byName = new Map((tmplComponents || []).map(c => [String(c.name), { ...c }]));

  // apply overrides
  for (const raw of (empOverrides || [])) {
    const o = { ...raw };
    if (o.enabled === false) continue;
    if (!isActiveComponent(settings, o, runDateISO)) continue;
    byName.set(String(o.name), o);
  }
  for (const v of byName.values()) out.push(v);
  return out;
}

function computeWithComponents(emp, components, inputs, settings) {
  const workingDays = Number(inputs.workingDays || 0);
  const presentDays = Number(inputs.presentDaysByEmpId[emp.emp_id] || 0);
  const prorationFactor = (workingDays > 0) ? (presentDays / workingDays) : 1.0;

  const result = { components: {}, earningsTotal: 0, deductionsTotal: 0, net: 0 };

  for (const c of (components || [])) {
    // time-window filter on template components too (if enabled)
    if (!isActiveComponent(settings, c, inputs.runDate)) {
      result.components[c.name] = 0;
      continue;
    }
    let amount = 0;
    if (c.calc === 'fixed') {
      amount = Number(c.value || 0);
    } else if (c.calc === 'percentOf') {
      const baseVal = result.components[c.base] ?? (c.base === 'Basic' ? emp.base_pay : 0);
      amount = (Number(c.value || 0) / 100.0) * Number(baseVal || 0);
    } else if (c.calc === 'deductionPercentCap') {
      const baseVal = result.components[c.base] ?? (c.base === 'Basic' ? emp.base_pay : 0);
      const raw = (Number(c.value || 0) / 100.0) * Number(baseVal || 0);
      amount = Math.min(raw, Number(c.cap || raw));
    } else if (c.calc === 'remainderToCTC') {
      const earnedSoFar = Object.entries(result.components).reduce((acc,[,v])=>acc+v,0);
      amount = Math.max(0, Number(emp.base_pay || 0) - Number(earnedSoFar || 0));
    } else {
      amount = 0;
    }
    if (c.proration) amount = amount * prorationFactor;
    amount = Math.round(amount * 100) / 100;
    result.components[c.name] = amount;
    if (c.kind === 'earning') result.earningsTotal += amount;
    if (c.kind === 'deduction') result.deductionsTotal += amount;
  }
  result.earningsTotal = Math.round(result.earningsTotal * 100) / 100;
  result.deductionsTotal = Math.round(result.deductionsTotal * 100) / 100;
  result.net = Math.round((result.earningsTotal - result.deductionsTotal) * 100) / 100;
  return result;
}

function arrUnique(arr) { return Array.from(new Set(arr)); }

async function resolveTemplateIdForEmployee(emp, settings, groupsMap) {
  if (emp.templateId) return emp.templateId;
  if (emp.manualGroups && emp.manualGroups.length) {
    for (const gid of emp.manualGroups) {
      const g = groupsMap.get(String(gid));
      if (g && g.templateId) return g.templateId;
    }
  }
  const t = (emp.employee_type || '').trim();
  const mapObj = settings.typeGroupTemplates instanceof Map
    ? Object.fromEntries(settings.typeGroupTemplates)
    : (settings.typeGroupTemplates || {});
  if (mapObj[t]) return mapObj[t];
  return null;
}

// ---- Routes ----

// Health
app.get('/api/health', (req,res)=> res.json({ ok: true, service: 'nextPayroll-backend-mongo' }));

// Settings
app.get('/api/settings', async (req,res)=>{
  const s = await getSettings();
  const obj = s.toObject();
  if (obj.typeGroupTemplates instanceof Map) obj.typeGroupTemplates = Object.fromEntries(obj.typeGroupTemplates);
  if (obj.perEmployeeTemplates instanceof Map) obj.perEmployeeTemplates = Object.fromEntries(obj.perEmployeeTemplates);
  res.json(obj);
});

app.post('/api/settings', async (req,res)=>{
  const body = req.body || {};
  const s = await getSettings();
  if (typeof body.timeConstraintsEnabled === 'boolean') s.timeConstraintsEnabled = body.timeConstraintsEnabled;
  if (body.typeGroupTemplates && typeof body.typeGroupTemplates === 'object') {
    s.typeGroupTemplates = body.typeGroupTemplates;
  }
  await s.save();
  const obj = s.toObject();
  if (obj.typeGroupTemplates instanceof Map) obj.typeGroupTemplates = Object.fromEntries(obj.typeGroupTemplates);
  if (obj.perEmployeeTemplates instanceof Map) obj.perEmployeeTemplates = Object.fromEntries(obj.perEmployeeTemplates);
  res.json(obj);
});

// Employees
app.get('/api/employees', async (req,res)=>{
  const { type, manualGroupId } = req.query || {};
  if (type) {
    const employees = await Employee.find({ employee_type: type });
    return res.json({ employees });
  }
  if (manualGroupId) {
    const employees = await Employee.find({ manualGroups: manualGroupId });
    return res.json({ employees });
  }
  const employees = await Employee.find({});
  res.json({ employees });
});

// NEW: get one employee (with overrides)
app.get('/api/employees/:empId', async (req,res)=>{
  const e = await Employee.findOne({ emp_id: req.params.empId });
  if (!e) return res.status(404).json({ message: 'not found' });
  res.json(e);
});

app.post('/api/employees', async (req,res)=>{
  const b = req.body || {};
  if (!b.emp_id || !b.name || !b.employee_type || !b.doj) {
    return res.status(400).json({ message: 'emp_id, name, employee_type, doj required' });
  }
  const exists = await Employee.findOne({ emp_id: b.emp_id });
  if (exists) return res.status(400).json({ message: 'Duplicate emp_id' });
  const e = await Employee.create({
    emp_id: String(b.emp_id),
    name: String(b.name),
    employee_type: String(b.employee_type),
    doj: String(b.doj),
    dept: b.dept || '',
    designation: b.designation || '',
    base_pay: Number(b.base_pay || 0),
    manualGroups: Array.isArray(b.manualGroups) ? b.manualGroups : [],
    templateId: b.templateId || null,
    overrides: Array.isArray(b.overrides) ? b.overrides : []
  });
  res.json(e);
});

app.post('/api/employees/import', async (req,res)=>{
  const body = req.body || {};
  const rows = Array.isArray(body.employees) ? body.employees : [];
  let created=0, updated=0, errors=[];

  const groups = await ManualGroup.find({});
  const groupByName = new Map(groups.map(g => [g.name, g]));
  const groupById = new Map(groups.map(g => [String(g._id), g]));

  for (const row of rows) {
    const emp_id = String(row.emp_id || '').trim();
    const name = String(row.name || '').trim();
    const employee_type = String(row.employee_type || '').trim();
    const doj = String(row.doj || '').trim();
    if (!emp_id || !name || !employee_type || !doj) {
      errors.push({ emp_id, error: 'Missing required fields (emp_id, name, employee_type, doj)' });
      continue;
    }
    const base_pay = Number(row.base_pay || 0);
    const dept = String(row.dept || '').trim();
    const designation = String(row.designation || '').trim();
    const group_name = String(row.group_name || '').trim();

    let manualGroupIds = [];
    if (group_name) {
      const parts = group_name.split('|').map(s => s.trim()).filter(Boolean);
      for (const gn of parts) {
        let g = groupByName.get(gn);
        if (!g) {
          g = await ManualGroup.create({ name: gn, memberEmpIds: [] });
          groupByName.set(gn, g);
          groupById.set(String(g._id), g);
        }
        manualGroupIds.push(String(g._id));
      }
      manualGroupIds = arrUnique(manualGroupIds);
    }

    const existing = await Employee.findOne({ emp_id });
    if (existing) {
      existing.name = name;
      existing.employee_type = employee_type;
      existing.doj = doj;
      existing.dept = dept;
      existing.designation = designation;
      existing.base_pay = base_pay;
      existing.manualGroups = arrUnique([...(existing.manualGroups||[]).map(String), ...manualGroupIds]);
      await existing.save();
      updated++;
    } else {
      await Employee.create({
        emp_id, name, employee_type, doj, dept, designation, base_pay,
        manualGroups: manualGroupIds, templateId: row.templateId || null, overrides: []
      });
      created++;
    }

    for (const gid of manualGroupIds) {
      const g = await ManualGroup.findById(gid);
      const list = new Set((g.memberEmpIds || []).map(String));
      list.add(emp_id);
      g.memberEmpIds = Array.from(list);
      await g.save();
    }
  }
  res.json({ created, updated, errors });
});

// NEW: manage per-employee overrides (GET/POST replaces full list)
app.get('/api/employees/:empId/overrides', async (req,res)=>{
  const e = await Employee.findOne({ emp_id: req.params.empId });
  if (!e) return res.status(404).json({ message: 'not found' });
  res.json({ overrides: e.overrides || [] });
});
app.post('/api/employees/:empId/overrides', async (req,res)=>{
  const e = await Employee.findOne({ emp_id: req.params.empId });
  if (!e) return res.status(404).json({ message: 'not found' });
  let ov = Array.isArray(req.body.overrides) ? req.body.overrides : [];
  // small sanitation
  ov = ov.map(o => ({
    name: String(o.name || 'Component'),
    kind: o.kind === 'deduction' ? 'deduction' : 'earning',
    calc: ['fixed','percentOf','deductionPercentCap','remainderToCTC'].includes(o.calc) ? o.calc : 'fixed',
    value: Number(o.value || 0),
    base: o.base || 'Basic',
    cap: o.cap != null ? Number(o.cap) : undefined,
    proration: !!o.proration,
    timeWindow: o.timeWindow && o.timeWindow.from ? { from: String(o.timeWindow.from), to: o.timeWindow.to ? String(o.timeWindow.to) : undefined } : undefined,
    enabled: o.enabled === false ? false : true
  }));
  e.overrides = ov;
  await e.save();
  res.json({ ok: true, overrides: e.overrides });
});

// Manual Groups
app.get('/api/groups', async (req,res)=>{
  const employees = await Employee.find({});
  const typeGroups = listTypeGroupsFromEmployees(employees);
  const manualGroups = await ManualGroup.find({});

  // manual templates map
  const manualGroupTemplates = {};
  for (const g of manualGroups) {
    if (g.templateId) manualGroupTemplates[String(g._id)] = g.templateId;
  }
  // type templates map (from Settings)
  const s = await getSettings();
  const typeMap = s.typeGroupTemplates instanceof Map
    ? Object.fromEntries(s.typeGroupTemplates)
    : (s.typeGroupTemplates || {});

  res.json({
    typeGroups: typeGroups.map(g => ({ id: g.id, type: g.type, members: g.memberEmpIds.length })),
    manualGroups: manualGroups.map(g => ({ id: String(g._id), name: g.name, members: (g.memberEmpIds||[]).length })),
    manualGroupTemplates,
    typeGroupTemplates: typeMap
  });
});

app.post('/api/groups/manual', async (req,res)=>{
  const name = String((req.body && req.body.name) || '').trim();
  if (!name) return res.status(400).json({ message: 'name required' });
  const exists = await ManualGroup.findOne({ name });
  if (exists) return res.status(400).json({ message: 'group exists' });
  const g = await ManualGroup.create({ name, memberEmpIds: [] });
  res.json({ id: String(g._id), name: g.name, members: 0 });
});

app.post('/api/groups/manual/:groupId/add-members', async (req,res)=>{
  const { groupId } = req.params;
  const empIds = Array.isArray(req.body.empIds) ? req.body.empIds : [];
  const g = await ManualGroup.findById(groupId);
  if (!g) return res.status(404).json({ message: 'group not found' });
  const set = new Set((g.memberEmpIds || []).map(String));
  for (const id of empIds) set.add(String(id));
  g.memberEmpIds = Array.from(set);
  await g.save();

  await Employee.updateMany({ emp_id: { $in: empIds } }, { $addToSet: { manualGroups: groupId } });
  res.json({ ok: true, group: { id: String(g._id), name: g.name, members: g.memberEmpIds.length } });
});

app.delete('/api/groups/manual/:groupId/members/:empId', async (req,res)=>{
  const { groupId, empId } = req.params;
  const g = await ManualGroup.findById(groupId);
  if (!g) return res.status(404).json({ message: 'group not found' });
  g.memberEmpIds = (g.memberEmpIds || []).filter(x => String(x) !== String(empId));
  await g.save();
  await Employee.updateOne({ emp_id: empId }, { $pull: { manualGroups: groupId } });
  res.json({ ok: true });
});

// Templates
app.get('/api/templates', async (req,res)=>{
  const templates = await Template.find({}).sort({ createdAt: -1 });
  res.json({ templates });
});

app.post('/api/templates', async (req,res)=>{
  const body = req.body || {};
  if (!body.name || !Array.isArray(body.components)) {
    return res.status(400).json({ message: 'name and components[] required' });
  }
  const tmpl = await Template.create({
    id: 't_' + uuidv4(),
    name: String(body.name),
    components: body.components,
    createdAt: new Date().toISOString()
  });
  res.json(tmpl);
});

// --- Templates: read one ---
app.get('/api/templates/:id', async (req, res) => {
  const id = String(req.params.id)
  const t = await Template.findOne({ id }) || await Template.findById(id)
  if (!t) return res.status(404).json({ message: 'template not found' })
  res.json(t)
})

// --- Templates: update (edit) ---
app.put('/api/templates/:id', async (req, res) => {
  const id = String(req.params.id)
  const body = req.body || {}
  if (!body.name || !Array.isArray(body.components)) {
    return res.status(400).json({ message: 'name and components[] required' })
  }

  const t = await Template.findOne({ id }) || await Template.findById(id)
  if (!t) return res.status(404).json({ message: 'template not found' })

  t.name = String(body.name)
  t.components = body.components
  await t.save()
  res.json({ ok: true, template: t })
})

// --- Templates: delete (safe – blocks if in use) ---
app.delete('/api/templates/:id', async (req, res) => {
  const id = String(req.params.id)

  const t = await Template.findOne({ id }) || await Template.findById(id)
  if (!t) return res.status(404).json({ message: 'template not found' })

  // check references: manual groups, type-group settings, per-employee assignments
  const groupsUsing = await ManualGroup.countDocuments({ templateId: id })
  const settings = await getSettings()
  const typeMap = settings.typeGroupTemplates instanceof Map
    ? Object.fromEntries(settings.typeGroupTemplates)
    : (settings.typeGroupTemplates || {})
  const typesUsing = Object.values(typeMap).filter(v => v === id).length
  const empUsing = await Employee.countDocuments({ templateId: id })

  if (groupsUsing > 0 || typesUsing > 0 || empUsing > 0) {
    return res.status(409).json({
      message: 'Cannot delete: template is in use',
      details: { manualGroups: groupsUsing, typeGroups: typesUsing, employees: empUsing }
    })
  }

  await t.deleteOne()
  res.json({ ok: true })
})


// Assign Template to manual group
app.post('/api/groups/manual/:groupId/assign-template', async (req,res)=>{
  const { groupId } = req.params;
  const { templateId } = req.body || {};
  if (!templateId) return res.status(400).json({ message: 'templateId required' });
  const g = await ManualGroup.findById(groupId);
  if (!g) return res.status(404).json({ message: 'group not found' });
  g.templateId = templateId;
  await g.save();
  res.json({ ok: true, manualGroupTemplates: { [String(g._id)]: g.templateId } });
});

// Assign Template to type group
app.post('/api/groups/type/:type/assign-template', async (req,res)=>{
  const { type } = req.params;
  const { templateId } = req.body || {};
  if (!templateId) return res.status(400).json({ message: 'templateId required' });
  const s = await getSettings();
  const obj = s.typeGroupTemplates instanceof Map ? Object.fromEntries(s.typeGroupTemplates) : (s.typeGroupTemplates || {});
  obj[type] = templateId; // persist
  s.typeGroupTemplates = obj;
  await s.save();
  res.json({ ok: true, typeGroupTemplates: obj });
});

// Assign Template per employee
app.post('/api/employees/:empId/assign-template', async (req,res)=>{
  const { empId } = req.params;
  const { templateId } = req.body || {};
  const e = await Employee.findOne({ emp_id: empId });
  if (!e) return res.status(404).json({ message: 'employee not found' });
  e.templateId = templateId;
  await e.save();
  const s = await getSettings();
  const obj = s.perEmployeeTemplates instanceof Map ? Object.fromEntries(s.perEmployeeTemplates) : (s.perEmployeeTemplates || {});
  obj[empId] = templateId;
  s.perEmployeeTemplates = obj;
  await s.save();
  res.json({ ok: true });
});

// Compute
app.post('/api/run/compute', async (req,res)=>{
  const body = req.body || {};
  const scope = body.scope || {};
  const workingDays = Number(body.workingDays || 0);
  const presentDays = Array.isArray(body.presentDays) ? body.presentDays : [];
  const runDate = body.runDate || new Date().toISOString().slice(0,10);

  let members = [];
  if (scope.type) {
    members = await Employee.find({ employee_type: scope.type });
  } else if (scope.manualGroupId) {
    members = await Employee.find({ manualGroups: scope.manualGroupId });
  } else {
    members = await Employee.find({});
  }

  const presentDaysByEmpId = {};
  for (const row of presentDays) {
    presentDaysByEmpId[String(row.emp_id)] = Number(row.days || 0);
  }

  const settings = await getSettings();
  const manualGroupsAll = await ManualGroup.find({});
  const groupsMap = new Map(manualGroupsAll.map(g => [String(g._id), g]));

  const allTemplates = await Template.find({});
  const tmap = new Map(allTemplates.map(t => [t.id, t]));

  const rows = [];
  for (const emp of members) {
    const tid = await resolveTemplateIdForEmployee(emp, settings, groupsMap);
    if (!tid) {
      rows.push({ emp_id: emp.emp_id, name: emp.name, error: 'No template assigned (individual/group/type)' });
      continue;
    }
    const tmpl = tmap.get(tid);
    if (!tmpl) {
      rows.push({ emp_id: emp.emp_id, name: emp.name, error: `Template not found: ${tid}` });
      continue;
    }

    // build final component list (template + per-employee overrides)
    const finalComponents = buildFinalComponents(tmpl.components, emp.overrides, settings, runDate);
    const result = computeWithComponents(emp, finalComponents, { workingDays, presentDaysByEmpId, runDate }, settings);

    rows.push({
      emp_id: emp.emp_id,
      name: emp.name,
      present_days: presentDaysByEmpId[emp.emp_id] || 0,
      ...result
    });
  }
  res.json({ rows, workingDays, runDate });
});

// Export
app.post('/api/run/export', async (req,res)=>{
  const body = req.body || {};
  const compute = body.compute;
  if (!compute || !Array.isArray(compute.rows)) {
    return res.status(400).json({ message: 'compute payload with rows required' });
  }
  const rows = compute.rows;
  const componentNames = new Set();
  for (const r of rows) {
    if (r.components) {
      for (const k of Object.keys(r.components)) componentNames.add(k);
    }
  }
  const componentCols = Array.from(componentNames);

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Payroll');
  const header = ['Emp ID','Name','Present Days', ...componentCols, 'Earnings Total','Deductions Total','Net'];
  ws.addRow(header);
  for (const r of rows) {
    const comps = componentCols.map(cn => (r.components && r.components[cn]) || 0);
    ws.addRow([r.emp_id, r.name, r.present_days, ...comps, r.earningsTotal||0, r.deductionsTotal||0, r.net||0]);
  }
  ws.getRow(1).font = { bold: true };
  const buff = await wb.xlsx.writeBuffer();
  res.setHeader('Content-Disposition', 'attachment; filename="payroll.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(Buffer.from(buff));
});



app.listen(PORT, ()=> console.log('nextPayroll backend (Mongo) on http://localhost:'+PORT));
