// frontend/src/pages/Groups.jsx
import React, { useEffect, useState, useMemo } from 'react'
import { API } from '../lib/api'

// ---- single stylesheet variable (all CSS lives here) ----
const STYLESHEET = `
:root {
  --bg: #0b1020;
  --panel: #111727;
  --panel-soft: #161d34;
  --line: #2a355a;
  --text: #e6ebf6;
  --muted: #9eaccb;
  --brand: #4f7cff;
}

/* App background + base text */
body {
  background: radial-gradient(1000px 600px at 10% -10%, #1b2547 0%, #0b1020 60%) no-repeat, var(--bg);
  color: var(--text);
}

/* Page + centering */
.page { width: 100%; max-width: 1100px; margin-top: 10px; padding: 0 16px; }
.page.page-center { align-self: center; margin-right: auto; }

/* Sections */
.section {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 16px;
  margin-bottom: 18px;
}
.section-header { display:flex; align-items:center; justify-content:space-between; margin-bottom: 12px; }

/* Text helpers */
.hint, .muted { color: var(--muted); font-size: 12px; }
.label { font-size: 12px; font-weight: 700; color: var(--muted); margin-bottom: 6px; display:block; }

/* Buttons */
.btn { background: var(--brand); color: #fff; border: none; border-radius: 10px; padding: 8px 12px; cursor: pointer; }
.btn:hover { filter: brightness(1.05); }
.btn.alt { background: transparent; color: var(--text); border: 1px solid var(--line); }
.btn.icon { padding: 6px 9px; }

/* Inputs */
.input, input, select {
  background: #0f1426;
  color: var(--text);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 8px 10px;
  outline: none;
}
.input:focus, input:focus, select:focus { border-color: var(--brand); box-shadow: 0 0 0 3px rgba(79,124,255,.15); }

/* Layout helpers */
.row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.pill { background:#0e1324; border:1px solid var(--line); color:#9eaccb; padding:6px 10px; border-radius:999px; }

/* Table */
.table { width: 100%; border-collapse: collapse; border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
.table th, .table td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--line); }
.table thead th { background: #0f1426; color: #9eaccb; font-weight: 600; }
.table tbody tr:hover { background: #121a33; }

/* Two-column grid */
.grid2 { display:grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 900px) { .grid2 { grid-template-columns: 1fr; } }
`;

export default function Groups() {
  const [groups, setGroups] = useState({ typeGroups:[], manualGroups:[], manualGroupTemplates:{}, typeGroupTemplates:{} })
  const [newName, setNewName] = useState('')
  const [templates, setTemplates] = useState([])

  // membership mgmt
  const [employees, setEmployees] = useState([])
  const [selectedManualGroupId, setSelectedManualGroupId] = useState('')
  const [groupMembers, setGroupMembers] = useState([])
  const [search, setSearch] = useState('')
  const [selectedEmpIds, setSelectedEmpIds] = useState(new Set())

  const refresh = async () => {
    const g = await API.listGroups()
    setGroups(g)
    const t = await API.listTemplates()
    setTemplates(t.templates || [])
    const e = await API.listEmployees()
    setEmployees(e.employees || [])
  }
  useEffect(()=>{ refresh() }, [])

  const createManual = async () => {
    if (!newName.trim()) return
    await API.createManualGroup(newName.trim())
    setNewName('')
    await refresh()
  }

  const assignTemplateToManual = async (groupId, templateId) => { await API.assignTemplateToManualGroup(groupId, templateId); await refresh() }
  const assignTemplateToType = async (type, templateId) => { await API.assignTemplateToType(type, templateId); await refresh() }

  const loadMembers = async (gid) => {
    if (!gid) { setGroupMembers([]); return }
    const res = await API.listEmployees({ manualGroupId: gid })
    setGroupMembers(res.employees || [])
  }
  useEffect(()=>{ loadMembers(selectedManualGroupId) }, [selectedManualGroupId])

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase()
    const memberIds = new Set(groupMembers.map(m => m.emp_id))
    return (employees || [])
      .filter(e => !memberIds.has(e.emp_id))
      .filter(e => !q || [e.emp_id, e.name, e.employee_type, e.dept||''].some(v => String(v).toLowerCase().includes(q)))
  }, [employees, groupMembers, search])

  const toggleSelect = (empId) => {
    setSelectedEmpIds(prev => {
      const copy = new Set(prev)
      if (copy.has(empId)) copy.delete(empId); else copy.add(empId)
      return copy
    })
  }

  const addSelectedToGroup = async () => {
    if (!selectedManualGroupId || selectedEmpIds.size === 0) return
    await API.addMembersToGroup(selectedManualGroupId, Array.from(selectedEmpIds))
    setSelectedEmpIds(new Set())
    await loadMembers(selectedManualGroupId)
    await refresh()
  }

  const removeMember = async (empId) => {
    if (!selectedManualGroupId) return
    await API.removeMemberFromGroup(selectedManualGroupId, empId)
    await loadMembers(selectedManualGroupId)
    await refresh()
  }

  return (
     
    <div className="page page-center">
      {/* single injection point for all styles */}
      <style>{STYLESHEET}</style>

      {/* Type groups */}
      <RouteFX>
      <div className="section">
        <h3 style={{marginTop:0}}>Type Groups (auto)</h3>
        <table className="table">
          <thead><tr><th>Type</th><th>Members</th><th>Assign Template</th></tr></thead>
          <tbody>
            {(groups.typeGroups||[]).map(g=>{
              const current = groups.typeGroupTemplates?.[g.type] || ''
              return (
                <tr key={g.id || g.type}>
                  <td>{g.type}</td>
                  <td>{g.members}</td>
                  <td>
                    <select className="input" onChange={e=>assignTemplateToType(g.type, e.target.value)} defaultValue={current || ""}>
                      <option value="">None</option>
                      {(templates||[]).map(t=>(<option value={t.id} key={t.id}>{t.name}</option>))}
                    </select>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Manual groups + assign template */}
      <div className="section">
        <div className="section-header">
          <h3 style={{margin:0}}>Manual Groups</h3>
          <div className="row">
            <input className="input" placeholder="New Group Name" value={newName} onChange={e=>setNewName(e.target.value)} />
            <button className="btn" onClick={createManual}>Create</button>
          </div>
        </div>

        <table className="table">
          <thead><tr><th>Name</th><th>Members</th><th>Template</th></tr></thead>
          <tbody>
            {(groups.manualGroups||[]).map(g=>{
              const current = groups.manualGroupTemplates?.[g.id] || ''
              return (
                <tr key={g.id}>
                  <td>
                    <button className="btn alt" onClick={()=>{
                      setSelectedManualGroupId(g.id)
                      setSelectedEmpIds(new Set())
                    }}>Manage</button>&nbsp;{g.name}
                  </td>
                  <td>{g.members}</td>
                  <td>
                    <select className="input" onChange={e=>assignTemplateToManual(g.id, e.target.value)} defaultValue={current || ""}>
                      <option value="">None</option>
                      {(templates||[]).map(t=>(<option value={t.id} key={t.id}>{t.name}</option>))}
                    </select>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Manage Members */}
      <div className="section">
        <h3 style={{marginTop:0}}>
          Manage Members {selectedManualGroupId ? '' : <span className="muted">(pick a manual group above and click “Manage”)</span>}
        </h3>
        {selectedManualGroupId && (
          <>
            <div className="row" style={{alignItems:'center', marginBottom:12}}>
              <strong>Selected Group:</strong>
              <span className="pill">{(groups.manualGroups||[]).find(g=>g.id===selectedManualGroupId)?.name}</span>
            </div>

            <div className="grid2">
              <div className="section" style={{marginBottom:0}}>
                <h4 style={{marginTop:0}}>Add Employees to Group</h4>
                <div className="row">
                  <input className="input" placeholder="Search (id, name, type, dept)" value={search} onChange={e=>setSearch(e.target.value)} />
                  <button className="btn" onClick={addSelectedToGroup} disabled={selectedEmpIds.size===0}>Add Selected</button>
                  <span className="muted">Selected: {selectedEmpIds.size}</span>
                </div>
                <table className="table" style={{marginTop:10}}>
                  <thead><tr><th></th><th>Emp ID</th><th>Name</th><th>Type</th><th>Dept</th></tr></thead>
                  <tbody>
                    {filteredEmployees.map(e=>(
                      <tr key={e.emp_id}>
                        <td><input type="checkbox" checked={selectedEmpIds.has(e.emp_id)} onChange={()=>toggleSelect(e.emp_id)} /></td>
                        <td>{e.emp_id}</td>
                        <td>{e.name}</td>
                        <td>{e.employee_type}</td>
                        <td>{e.dept}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredEmployees.length === 0 && <div className="muted">No more employees to add (or your search is too narrow).</div>}
              </div>

              <div className="section" style={{marginBottom:0}}>
                <h4 style={{marginTop:0}}>Current Members</h4>
                <table className="table">
                  <thead><tr><th>Emp ID</th><th>Name</th><th>Actions</th></tr></thead>
                  <tbody>
                    {groupMembers.map(m=>(
                      <tr key={m.emp_id}>
                        <td>{m.emp_id}</td>
                        <td>{m.name}</td>
                        <td><button className="btn alt" onClick={()=>removeMember(m.emp_id)}>Remove</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {groupMembers.length === 0 && <div className="muted">This group has no members yet.</div>}
              </div>
            </div>
          </>
        )}
      </div>
      </RouteFX>
    </div>
    
  )
}


function RouteFX({ children }) {
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div className={`route-fx ${ready ? "route-fx--in" : ""}`}>
      {children}
    </div>
  );
}