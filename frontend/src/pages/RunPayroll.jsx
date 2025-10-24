// frontend/src/pages/RunPayroll.jsx
import React, { useEffect, useState } from 'react'
import Papa from 'papaparse'
import { API } from '../lib/api'

function toCSV(rows) {
  if (!rows || !rows.length) return ''
  const compNames = new Set()
  for (const r of rows) {
    if (r.components) for (const k of Object.keys(r.components)) compNames.add(k)
  }
  const comps = Array.from(compNames)
  const header = ['Emp ID','Name','Present Days', ...comps, 'Earnings Total','Deductions Total','Net']
  const lines = [header.join(',')]
  for (const r of rows) {
    const cs = comps.map(cn => (r.components && r.components[cn]) || 0)
    const line = [
      r.emp_id, r.name, r.present_days, ...cs, r.earningsTotal||0, r.deductionsTotal||0, r.net||0
    ].map(v => (typeof v === 'string' && v.includes(',')) ? `"${v}"` : v).join(',')
    lines.push(line)
  }
  return lines.join('\n')
}

export default function RunPayroll() {
  const [groups, setGroups] = useState({ typeGroups:[], manualGroups:[] })
  const [scope, setScope] = useState({ kind:'all', id:'' }) // default ALL
  const [workingDays, setWorkingDays] = useState(26)
  const [rows, setRows] = useState([])                 // {emp_id, name, present_days}
  const [compute, setCompute] = useState(null)
  const [runDate, setRunDate] = useState(new Date().toISOString().slice(0,10))
  const [importSummary, setImportSummary] = useState(null)
  const [error, setError] = useState('')

  const refresh = async () => {
    const g = await API.listGroups()
    setGroups(g)
  }
  useEffect(()=>{ refresh() }, [])

  useEffect(()=>{
    const load = async () => {
      setError('')
      try {
        if (scope.kind === 'all') {
          const data = await API.listEmployees()
          const list = (data.employees||[]).map(e => ({
            emp_id: e.emp_id, name: e.name, present_days: workingDays
          }))
          setRows(list)
        } else if (scope.kind === 'type') {
          if (!scope.id && (groups.typeGroups||[]).length) {
            setScope({ kind:'type', id: groups.typeGroups[0].type })
            return
          }
          const data = await API.listEmployees({ type: scope.id })
          const list = (data.employees||[]).map(e => ({
            emp_id: e.emp_id, name: e.name, present_days: workingDays
          }))
          setRows(list)
        } else {
          if (!scope.id && (groups.manualGroups||[]).length) {
            setScope({ kind:'manual', id: groups.manualGroups[0].id })
            return
          }
          const data = await API.listEmployees({ manualGroupId: scope.id })
          const list = (data.employees||[]).map(e => ({
            emp_id: e.emp_id, name: e.name, present_days: workingDays
          }))
          setRows(list)
        }
        setImportSummary(null)
        setCompute(null)
      } catch (e) {
        setError(e.message || String(e))
      }
    }
    load()
  }, [scope, workingDays, groups])

  const onCompute = async () => {
    setError('')
    try {
      const presentDays = rows.map(r => ({ emp_id: r.emp_id, days: Number(r.present_days||0) }))
      const sc = scope.kind === 'type'
        ? { type: scope.id }
        : scope.kind === 'manual'
          ? { manualGroupId: scope.id }
          : {}
      const data = await API.compute(sc, Number(workingDays), presentDays, runDate)
      setCompute(data)
    } catch (e) {
      setError(e.message || String(e))
    }
  }

  const onExport = async () => {
    setError('')
    if (!compute) return
    try {
      const blob = await API.exportXlsx(compute)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'payroll.xlsx'
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      setError('XLSX export failed, try CSV export. ' + (e.message || String(e)))
    }
  }

  const onExportCSV = () => {
    if (!compute) return
    const csv = toCSV(compute.rows)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'payroll.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const onPresentCSV = (file) => {
    if (!file) return
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (res) => {
        const data = Array.isArray(res.data) ? res.data : []
        const map = new Map()
        let invalid = 0
        for (const r of data) {
          const id = String(r.emp_id || '').trim()
          const raw = r.present_days ?? r.days
          if (!id || raw === undefined || raw === null || raw === '') continue
          const num = Number(raw)
          if (Number.isNaN(num)) { invalid++; continue }
          map.set(id, num)
        }
        let matched = 0
        setRows(prev => prev.map(row => {
          if (map.has(row.emp_id)) { matched++; return { ...row, present_days: map.get(row.emp_id) } }
          return row
        }))
        const currentIds = new Set((rows||[]).map(r => r.emp_id))
        const notMatchedCSV = Array.from(map.keys()).filter(id => !currentIds.has(id))
        setImportSummary({ matched, notMatchedCSV: notMatchedCSV.slice(0, 10), notMatchedCount: notMatchedCSV.length, invalid })
        setCompute(null)
      }
    })
  }

  return (
   
    <div className="page page-center">
      
      {/* Embedded CSS */}
      <style>{`
.page { max-width: 1100px; padding: 0 16px; color:#e6ebf6; }
.section { background: #111727; border: 1px solid #2a355a; border-radius: 14px; padding: 16px; margin-bottom: 18px; }
.section-header { display:flex; align-items:center; justify-content:space-between; margin-bottom: 12px; }
.hint { color: #9eaccb; font-size: 12px; }

.btn { background: #4f7cff; color: white; border: none; border-radius: 10px; padding: 8px 12px; cursor: pointer; }
.btn:hover { filter: brightness(1.05); }
.btn.alt { background: transparent; color: #e6ebf6; border: 1px solid #2a355a; }

.input, input, select { background: #0f1426; color: #e6ebf6; border: 1px solid #2a355a; border-radius: 10px; padding: 8px 10px; outline: none; }
.input:focus, input:focus, select:focus { border-color: #4f7cff; box-shadow: 0 0 0 3px rgba(79,124,255,.15); }

.row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.pill { background:#0e1324; border:1px solid #2a355a; color:#9eaccb; padding:6px 10px; border-radius:999px; }
.muted { color: #9eaccb; }
.danger { color: #ff6b6b; }

/* Table */
.table { width: 100%; border-collapse: collapse; border: 1px solid #2a355a; border-radius: 12px; overflow: hidden; }
.table th, .table td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #2a355a; }
.table thead th { background: #0f1426; color: #9eaccb; font-weight: 600; }
.table tbody tr:hover { background: #121a33; }

.custom-file::file-selector-button {
  background: #4CAF50;
  color: white;
  border: none;
  padding: 5px 10px;
  border-radius: 6px;
  cursor: pointer;
}

.custom-file::file-selector-button:hover {
  background: #45a049;
}
      `}</style>
   <GlobalSkin />
   <RouteFX>
      {/* Controls */}
      <div className="section">
        <div className="section-header">
          <h3 style={{margin:0}}>Run Payroll</h3>
          {error && <div className="danger">{error}</div>}
        </div>

        <div className="row">
          <label>Scope:&nbsp;
            <select value={scope.kind} onChange={e=>setScope({ kind: e.target.value, id:'' })}>
              <option value="all">All employees</option>
              <option value="type">By Type</option>
              <option value="manual">By Manual Group</option>
            </select>
          </label>

          {scope.kind === 'type' && (
            <select value={scope.id} onChange={e=>setScope({ kind:'type', id:e.target.value })}>
              {(groups.typeGroups||[]).map(g=>(<option key={g.type} value={g.type}>{g.type} ({g.members})</option>))}
            </select>
          )}
          {scope.kind === 'manual' && (
            <select value={scope.id} onChange={e=>setScope({ kind:'manual', id:e.target.value })}>
              {(groups.manualGroups||[]).map(g=>(<option key={g.id} value={g.id}>{g.name} ({g.members})</option>))}
            </select>
          )}

          <label>Working Days:&nbsp;<input type="number" value={workingDays} onChange={e=>setWorkingDays(e.target.value)} style={{width:100}} /></label>
          <label>Run Date:&nbsp;<input type="date" value={runDate} onChange={e=>setRunDate(e.target.value)} /></label>

          <button className="btn" onClick={onCompute}>Compute</button>
          <button className="btn alt" onClick={onExport} disabled={!compute}>Generate Excel</button>
          <button className="btn alt" onClick={onExportCSV} disabled={!compute}>Generate CSV</button>
        </div>
      </div>

      {/* Present days & upload */}
      <div className="section">
        <div className="row">
          <button className="btn alt" onClick={()=>{
            setRows(rs => rs.map(r => ({ ...r, present_days: workingDays })))
            setImportSummary(null)
            setCompute(null)
          }}>Mark all present</button>

          <label className="row">
            <span className="pill">Upload Present Days CSV</span>
            <input type="file" className='custom-file' accept=".csv" onChange={e=>onPresentCSV(e.target.files?.[0])} />
          </label>
          <span className="muted">CSV headers: <code>emp_id,present_days</code> (or <code>emp_id,days</code>)</span>
        </div>

        {importSummary && (
          <div className="muted" style={{marginTop:8}}>
            <div>Matched: <b>{importSummary.matched}</b></div>
            {importSummary.invalid>0 && <div className="danger">Invalid numeric values: {importSummary.invalid}</div>}
            {importSummary.notMatchedCount>0 && (
              <div>Not matched to current scope ({importSummary.notMatchedCount}). First few: {importSummary.notMatchedCSV.join(', ')}</div>
            )}
          </div>
        )}
      </div>

      {/* Scope employees & present days editor */}
      <div className="section">
        <div className="muted" style={{marginBottom:8}}>Showing <b>{rows.length}</b> employee(s)</div>
        <table className="table">
          <thead><tr><th>Emp ID</th><th>Name</th><th>Present Days</th></tr></thead>
          <tbody>
            {rows.map((r, idx)=>(
              <tr key={r.emp_id}>
                <td>{r.emp_id}</td>
                <td>{r.name}</td>
                <td>
                  <input
                    type="number"
                    value={r.present_days}
                    onChange={e=>{
                      const v = e.target.value
                      setRows(list => {
                        const copy = [...list]
                        copy[idx] = { ...copy[idx], present_days: v }
                        return copy
                      })
                      setCompute(null)
                    }}
                    style={{width:100}}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Preview */}
      {compute && (
        <div className="section">
          <h4 style={{marginTop:0}}>Preview</h4>
          <table className="table">
            <thead>
              <tr>
                <th>Emp ID</th><th>Name</th><th>Present</th>
                <th>Earnings Total</th><th>Deductions Total</th><th>Net</th>
              </tr>
            </thead>
            <tbody>
              {compute.rows.map(r=>(
                <tr key={r.emp_id} className={r.error ? 'danger' : ''}>
                  <td>{r.emp_id}</td>
                  <td>{r.name}</td>
                  <td>{r.present_days}</td>
                  <td>{r.earningsTotal ?? '-'}</td>
                  <td>{r.deductionsTotal ?? '-'}</td>
                  <td>{r.net ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {compute.rows.some(r=>r.error) && <div className="danger" style={{marginTop:8}}>Some rows have errors (e.g., no template assigned). Fix groups/templates and recompute.</div>}
        </div>
      )}
      </RouteFX>
    </div>
   
  )
}


// ---- shared background skin (paste above your component) ----
const __bgSkin = `
  :root {
    --bg: #0b1020;
    --text: #e7ebf3;
  }
  /* full-app background + text color */
  body {
    background: radial-gradient(1000px 600px at 10% -10%, #1b2547 0%, #0b1020 60%) no-repeat, var(--bg);
    color: var(--text);
  }
`;

function GlobalSkin() {
  return <style>{__bgSkin}</style>;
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