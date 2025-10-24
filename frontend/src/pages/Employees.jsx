// frontend/src/pages/Employees.jsx
import React, { useState, useEffect } from "react";
import Papa from "papaparse";
import { API } from "../lib/api";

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
    <div className={`route-fx ${ready ? "route-fx--in" : ""}`}>{children}</div>
  );
}

export default function Employees() {
  const [rows, setRows] = useState([]);
  const [list, setList] = useState([]);
  const [importSummary, setImportSummary] = useState(null);

  // overrides editor (states kept; UI omitted as in your original)
  const [selectedEmpId, setSelectedEmpId] = useState("");
  const [overrides, setOverrides] = useState([]);
  const [ovDraft, setOvDraft] = useState({
    name: "Special Allowance",
    kind: "earning",
    calc: "fixed",
    value: 1000,
    base: "Basic",
    cap: "",
    proration: true,
    timeWindow: { from: "", to: "" },
    enabled: true,
  });
  const [msg, setMsg] = useState("");

  const refresh = async () => {
    const data = await API.listEmployees();
    setList(data.employees || []);
  };
  useEffect(() => {
    refresh();
  }, []);

  const onFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (res) => setRows(res.data || []),
    });
  };
  const importRows = async () => {
    const summary = await API.importEmployees(rows);
    setImportSummary(summary);
    await refresh();
  };

  // load overrides for selected employee
  useEffect(() => {
    const load = async () => {
      setOverrides([]);
      setMsg("");
      if (!selectedEmpId) return;
      const r = await API.getOverrides(selectedEmpId);
      setOverrides(r.overrides || []);
    };
    load();
  }, [selectedEmpId]);

  const addOverride = () => {
    const x = { ...ovDraft };
    if (!x.timeWindow?.from && !x.timeWindow?.to) delete x.timeWindow;
    setOverrides((prev) => [...prev, x]);
  };
  const saveOverrides = async () => {
    if (!selectedEmpId) {
      setMsg("Choose an employee");
      return;
    }
    const payload = overrides.map((o) => ({
      ...o,
      cap: o.cap === "" || o.cap === null ? undefined : Number(o.cap),
      value: Number(o.value),
    }));
    const r = await API.saveOverrides(selectedEmpId, payload);
    setMsg(r.ok ? "Saved" : "Failed");
  };
  const removeOverride = (idx) =>
    setOverrides((prev) => prev.filter((_, i) => i !== idx));

  return (
    <div className="page .page-center">
      <GlobalSkin />
      <style>{`
/* Layout */
.page { max-width: 1100px; padding: 0 16px; color:#e6ebf6; }
.section { background: #111727; border: 1px solid #2a355a; border-radius: 14px; padding: 16px; margin-bottom: 18px; }
.section-header { display:flex; align-items:center; justify-content:space-between; margin-bottom: 12px; }
.hint { color: #9eaccb; font-size: 12px; }

/* Controls */
.btn { background: #4f7cff; color: white; border: none; border-radius: 10px; padding: 8px 12px; cursor: pointer; }
.btn:hover { filter: brightness(1.05); }
.btn.alt { background: transparent; color: #e6ebf6; border: 1px solid #2a355a; }
.btn.icon { padding: 6px 9px; }

/* Inputs */
.input, input, select { background: #0f1426; color: #e6ebf6; border: 1px solid #2a355a; border-radius: 10px; padding: 8px 10px; outline: none; }
.input:focus, input:focus, select:focus { border-color: #4f7cff; box-shadow: 0 0 0 3px rgba(79,124,255,.15); }
.label { font-size: 12px; font-weight: 700; color: #9eaccb; margin-bottom: 6px; display:block; }
.row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.pill { background:#0e1324; border:1px solid #2a355a; color:#9eaccb; padding:6px 10px; border-radius:999px; }

/* Table */
.table { width: 100%; border-collapse: collapse; border: 1px solid #2a355a; border-radius: 12px; overflow: hidden; }
.table th, .table td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #2a355a; }
.table thead th { background: #0f1426; color: #9eaccb; font-weight: 600; }
.table tbody tr:hover { background: #121a33; cursor: pointer; }

/* States */
.muted { color: #9eaccb; }
.danger { color: #ff6b6b; }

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

      {/* Import Employees */}
      <RouteFX>
        <div className="section">
          <div className="section-header">
            <h3 style={{ margin: 0 }}>Employees</h3>
            <div className="row">
              <input type="file" className="custom-file" accept=".csv,.xlsx,.xls" onChange={onFile} />
              <button className="btn" onClick={importRows}>
                Import
              </button>
            </div>
          </div>
          <div className="hint">
            CSV headers:{" "}
            <code>
              emp_id,name,employee_type,doj,dept,designation,group_name
            </code>
          </div>
          {importSummary && (
            <div className="section" style={{ marginTop: 12 }}>
              <strong>Import summary:</strong>
              <div>
                created: {importSummary.created} · updated:{" "}
                {importSummary.updated} · errors:{" "}
                {importSummary.errors?.length || 0}
              </div>
            </div>
          )}
        </div>

        {/* Employees table */}
        <div className="section">
          <table className="table">
            <thead>
              <tr>
                <th>Emp ID</th>
                <th>Name</th>
                <th>Type</th>
                <th>DOJ</th>
                <th>Dept</th>
              </tr>
            </thead>
            <tbody>
              {(list || []).map((e) => (
                <tr key={e.emp_id} onClick={() => setSelectedEmpId(e.emp_id)}>
                  <td>{e.emp_id}</td>
                  <td>{e.name}</td>
                  <td>{e.employee_type}</td>
                  <td>{e.doj}</td>
                  <td>{e.dept}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {selectedEmpId && (
            <div className="row" style={{ marginTop: 10 }}>
              <span className="pill">Selected: {selectedEmpId}</span>
              {msg && <span className="hint">· {msg}</span>}
            </div>
          )}
        </div>
      </RouteFX>
    </div>
  );
}
