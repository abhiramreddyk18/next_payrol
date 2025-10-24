import React, { useEffect, useState } from "react";
import { API } from "../lib/api";

export default function Templates() {
  const [templates, setTemplates] = useState([]);
  const [editingId, setEditingId] = useState(""); // '' = creating new
  const [name, setName] = useState("");
  const [components, setComponents] = useState([]);
  const [msg, setMsg] = useState("");

  // ---------- Load ----------
  const refresh = async () => {
    const t = await API.listTemplates();
    setTemplates(t.templates || []);
  };
  useEffect(() => { refresh(); }, []);

  // ---------- Helpers ----------
  const resetForm = () => {
    setEditingId("");
    setName("");
    setComponents([]);
    setMsg("");
  };

  const loadForEdit = async (id) => {
    const t = await API.getTemplate(id);
    setEditingId(t.id || t._id);
    setName(t.name || "");
    setComponents((t.components || []).map((c) => ({
      ...c,
      id: c.id || (globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2))
    })));
    setMsg("");
  };

  const update = (i, patch) =>
    setComponents((prev) => {
      const copy = [...prev];
      copy[i] = { ...copy[i], ...patch };
      return copy;
    });

  const updateTime = (i, field, value) =>
    setComponents((prev) => {
      const copy = [...prev];
      const tw = { ...(copy[i].timeWindow || {}) };
      if (field === "from") tw.from = value || undefined;
      if (field === "to") tw.to = value || undefined;
      copy[i] = { ...copy[i], timeWindow: (tw.from || tw.to) ? tw : undefined };
      return copy;
    });

  const addComponent = () =>
    setComponents((prev) => [
      ...prev,
      {
        id: globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2),
        name: "New Component",
        kind: "earning",
        calc: "fixed",
        value: 0,
        base: "",
        cap: "",
        proration: true
      }
    ]);

  const removeComponent = (i) =>
    setComponents((prev) => prev.filter((_, idx) => idx !== i));

  const moveUp = (i) =>
    setComponents((prev) => {
      if (i === 0) return prev;
      const copy = [...prev];
      [copy[i - 1], copy[i]] = [copy[i], copy[i - 1]];
      return copy;
    });

  const moveDown = (i) =>
    setComponents((prev) => {
      if (i === prev.length - 1) return prev;
      const copy = [...prev];
      [copy[i], copy[i + 1]] = [copy[i + 1], copy[i]];
      return copy;
    });

  const duplicate = (i) =>
    setComponents((prev) => {
      const copy = [...prev];
      const item = { ...copy[i], id: globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2), name: copy[i].name + " (copy)" };
      copy.splice(i + 1, 0, item);
      return copy;
    });

  // ---------- Save / Delete ----------
  const payloadFromForm = () => ({
    name: name.trim(),
    components: components.map(({ id, ...c }) => ({
      ...c,
      value: c.value === "" || c.value === null ? undefined : Number(c.value),
      cap: c.cap === "" || c.cap === null ? undefined : Number(c.cap),
      base: (c.calc === "percentOf" || c.calc === "deductionPercentCap") ? (c.base || "") : undefined
    }))
  });

  const save = async () => {
    if (!name.trim()) { setMsg("Template name is required"); return; }

    // Basic validation: names unique & non-empty
    const names = components.map(c => (c.name || "").trim());
    if (names.some(n => !n)) { setMsg("Each component needs a Name"); return; }
    if (new Set(names).size !== names.length) { setMsg("Component names must be unique"); return; }

    // Base present when needed
    for (const c of components) {
      if ((c.calc === "percentOf" || c.calc === "deductionPercentCap") && !c.base) {
        setMsg(`"${c.name || "Component"}" requires a Base (e.g., Basic)`);
        return;
      }
      if (c.calc === "deductionPercentCap" && (c.value === "" || c.value === null)) {
        setMsg(`"${c.name || "Component"}" requires a % value`);
        return;
      }
    }

    const payload = payloadFromForm();
    try {
      if (editingId) {
        await API.updateTemplate(editingId, payload);
        setMsg("Updated ✓");
      } else {
        await API.createTemplate(payload);
        setMsg("Created ✓");
      }
      await refresh();
    } catch (e) {
      setMsg(String(e.message || e));
    }
  };

  const del = async (id) => {
    if (!confirm("Delete this template? This cannot be undone.")) return;
    try {
      await API.deleteTemplate(id);
      if (editingId === id) resetForm();
      await refresh();
      setMsg("Deleted ✓");
    } catch (e) {
      setMsg(`Cannot delete: ${e.message || e}`);
      alert("Delete blocked: template is in use (assigned to group or employees). Unassign first, then delete.");
    }
  };

  // ---------- Defaults for a new template ----------
  useEffect(() => {
    if (editingId) return;
    if (components.length === 0) {
      setComponents([
        { id: "c1", name: "Basic", kind: "earning",   calc: "fixed",               value: 30000, proration: true },
      ]);
    }
  }, [editingId, components.length]);

  const compNames = Array.from(new Set(components.map((c) => c.name).filter(Boolean)));

  // ---------- UI helpers ----------
  const valuePlaceholder = (calc) =>
    calc === "fixed" ? "₹ amount (e.g., 30000)" :
    (calc === "percentOf" || calc === "deductionPercentCap") ? "% (e.g., 40)" :
    "—";

  const showBase = (calc) => calc === "percentOf" || calc === "deductionPercentCap";
  const showCap  = (calc) => calc === "deductionPercentCap";
  const valueDisabled = (calc) => calc === "remainderToCTC"; // remainder ignores value

  return (
    <div className="page page-center">
      {/* Embedded CSS (styled, aligned, clean) */}
      <style>{`
:root {
  --bg:#0b1020; --surface:#111727; --surface2:#161d34;
  --border:#2a355a; --focus:#4f7cff; --text:#e6ebf6; --muted:#9eaccb;
}

/* Global reset & base */
* { box-sizing: border-box; min-width: 0; }
html, body, #root { height: 100%; }
body { background: var(--bg); color: var(--text); margin: 0; }

/* Layout */
.page { max-width: 1100px; padding: 0 16px; width: 100%; }
.page-center { margin: 24px auto; }
.section { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 16px; margin-bottom: 18px; overflow: hidden; }
.section-header { display:flex; align-items:center; justify-content:space-between; gap: 10px; margin-bottom: 10px; }
.hint { color: var(--muted); font-size: 12px; }

/* Controls */
.btn { background: var(--focus); color: white; border: none; border-radius: 10px; padding: 8px 12px; cursor: pointer; }
.btn:hover { filter: brightness(1.05); }
.btn.alt { background: transparent; color: #e6ebf6; border: 1px solid var(--border); }
.btn.icon { padding: 6px 9px; }

/* Inputs */
.input, input, select {
  background: #0f1426; color: #e6ebf6; border: 1px solid var(--border);
  border-radius: 10px; padding: 8px 10px; outline: none; width: 100%;
}
.input:focus, input:focus, select:focus { border-color: var(--focus); box-shadow: 0 0 0 3px rgba(79,124,255,.15); }
.label { font-size: 12px; font-weight: 700; color: var(--muted); margin-bottom: 6px; display:block; }

/* Flex rows */
.row { display: flex; gap: 10px; flex-wrap: wrap; }

/* Grid */
.grid-fields {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 12px;
}
.col-3 { grid-column: span 3; }
.col-4 { grid-column: span 4; }
.col-6 { grid-column: span 6; }
.col-12 { grid-column: span 12; }

/* Component card */
.comp-card { background: var(--surface2); border: 1px solid var(--border); border-radius: 12px; padding: 12px; margin-bottom: 10px; }
.comp-head { display:flex; align-items:center; justify-content:space-between; gap: 10px; margin-bottom: 10px; }
.comp-title { font-weight: 700; display:flex; align-items:center; gap:8px; flex-wrap: wrap; word-break: break-word; }
.badge { background:#0e1324; border:1px solid var(--border); color:var(--muted); padding:3px 8px; border-radius:999px; font-size:12px; }

/* Table */
.table { width: 100%; border-collapse: collapse; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; }
.table th, .table td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--border); }
.table thead th { background: #0f1426; color: var(--muted); font-weight: 600; }
.table tbody tr:hover { background: #121a33; }

/* Make actions wrap nicely in narrow cells */
.table td .btn { margin-bottom: 6px; }

/* Responsiveness */
@media (max-width: 1100px) {
  .grid-fields { grid-template-columns: repeat(8, minmax(0, 1fr)); }
  .col-6 { grid-column: span 8; }
  .col-4 { grid-column: span 8; }
  .col-3 { grid-column: span 4; }
}

@media (max-width: 800px) {
  .grid-fields { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .col-6, .col-4, .col-3 { grid-column: span 4; }
  .section { padding: 14px; }
  .comp-head { flex-direction: column; align-items: flex-start; }
}

@media (max-width: 560px) {
  .grid-fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .col-6, .col-4, .col-3, .col-12 { grid-column: span 2; }
  .section-header { flex-direction: column; align-items: flex-start; }
  .grid-fields .col-6:last-child { justify-content: flex-start !important; }
  .table { display: block; overflow-x: auto; }
}
      `}</style>

      {/* Create / Edit */}
      <div className="section">
        <div className="section-header">
          <h3 style={{ margin: 0 }}>{editingId ? "Edit Template" : "Create Template"}</h3>
          <div className="row">
            <button className="btn" onClick={save}>{editingId ? "Save Changes" : "Create"}</button>
            <button className="btn alt" onClick={resetForm} style={{ marginLeft: 8 }}>New Template</button>
          </div>
        </div>

        {msg && <div className="hint" style={{ marginBottom: 10 }}>{msg}</div>}

        <div className="grid-fields" style={{ marginBottom: 12 }}>
          <div className="col-6">
            <label className="label">Template Name</label>
            <input
              className="input"
              placeholder="e.g., Regular Faculty (No Quarters)"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <div className="hint" style={{ marginTop: 4 }}>Shown in Group/Type assignments.</div>
          </div>
          <div className="col-6" style={{ display:"flex", alignItems:"end", justifyContent:"flex-end" }}>
            <button className="btn alt" onClick={addComponent}>+ Add Component</button>
          </div>
        </div>

        <div className="hint" style={{ marginBottom: 8 }}>
          Tip: Order matters. Place the <b>base</b> line (e.g., Basic) above the lines that reference it.
        </div>

        {(components || []).map((c, i) => {
          const calc = c.calc || "fixed";
          return (
            <div key={c.id} className="comp-card">
              <div className="comp-head">
                <div className="comp-title">
                  #{i + 1} • {c.name || "Unnamed"}
                  <span className="badge">{c.kind || "earning"}</span>
                  <span className="badge">{calc}</span>
                </div>
                <div className="row">
                  <button className="btn alt icon" onClick={() => moveUp(i)} title="Move up">↑</button>
                  <button className="btn alt icon" onClick={() => moveDown(i)} title="Move down">↓</button>
                  <button className="btn alt icon" onClick={() => duplicate(i)} title="Duplicate">⧉</button>
                  <button className="btn alt icon" onClick={() => removeComponent(i)} title="Remove">✕</button>
                </div>
              </div>

              <div className="grid-fields">
                <div className="col-3">
                  <label className="label">Type</label>
                  <select
                    className="input"
                    value={c.kind}
                    onChange={(e) => update(i, { kind: e.target.value })}
                    title="Earning adds to pay; Deduction subtracts from pay"
                  >
                    <option value="earning">Earning</option>
                    <option value="deduction">Deduction</option>
                  </select>
                </div>

                <div className="col-4">
                  <label className="label">Component Name</label>
                  <input
                    className="input"
                    value={c.name}
                    onChange={(e) => update(i, { name: e.target.value })}
                    placeholder="e.g., Basic, HRA, PF, PT"
                  />
                </div>

                <div className="col-3">
                  <label className="label">Calculation Method</label>
                  <select
                    className="input"
                    value={calc}
                    onChange={(e) => update(i, { calc: e.target.value })}
                    title="fixed | percentOf | deductionPercentCap | remainderToCTC"
                  >
                    <option value="fixed">Fixed amount</option>
                    <option value="percentOf">% of Base</option>
                    <option value="deductionPercentCap">% of Base (capped)</option>
                    <option value="remainderToCTC">Remainder to base pay</option>
                  </select>
                </div>

                <div className="col-3">
                  <label className="label">
                    {(calc === "fixed") ? "Value (₹)" : (calc === "remainderToCTC" ? "Value (unused)" : "Value (%)")}
                  </label>
                  <input
                    className="input"
                    type="number"
                    placeholder={
                      (calc === "fixed") ? "₹ amount (e.g., 30000)" :
                      (calc === "percentOf" || calc === "deductionPercentCap") ? "% (e.g., 40)" : "—"
                    }
                    value={c.value ?? ""}
                    disabled={valueDisabled(calc)}
                    onChange={(e) => update(i, { value: e.target.value === "" ? "" : Number(e.target.value) })}
                  />
                </div>

                {(showBase(calc)) && (
                  <div className="col-4">
                    <label className="label">Base Component</label>
                    <input
                      className="input"
                      list="compnames"
                      placeholder="e.g., Basic (must exist above)"
                      value={c.base || ""}
                      onChange={(e) => update(i, { base: e.target.value })}
                      title="Type the exact Name of a component above (commonly Basic)."
                    />
                    <datalist id="compnames">
                      {compNames.map((n) => <option key={n} value={n} />)}
                    </datalist>
                  </div>
                )}

                {(showCap(calc)) && (
                  <div className="col-3">
                    <label className="label">Cap (₹ / month)</label>
                    <input
                      className="input"
                      type="number"
                      placeholder="e.g., 1800"
                      value={c.cap ?? ""}
                      onChange={(e) => update(i, { cap: e.target.value === "" ? "" : Number(e.target.value) })}
                      title="Monthly ceiling after % is applied (e.g., PF capped at 1800)."
                    />
                  </div>
                )}

                <div className="col-3">
                  <label className="label">Proration (attendance)</label>
                  <div className="row" style={{ alignItems: "center", gap: 8 }}>
                    <input
                      type="checkbox"
                      checked={!!c.proration}
                      onChange={(e) => update(i, { proration: e.target.checked })}
                      title="If ON, amount × (Present/Working) when global proration is enabled."
                    />
                    <span className="hint">{c.proration ? "Enabled" : "Disabled"}</span>
                  </div>
                </div>

                <div className="col-3">
                  <label className="label">Active From (optional)</label>
                  <input
                    className="input"
                    type="date"
                    value={c.timeWindow?.from || ""}
                    onChange={(e) => updateTime(i, "from", e.target.value)}
                  />
                </div>

                <div className="col-3">
                  <label className="label">Active To (optional)</label>
                  <input
                    className="input"
                    type="date"
                    value={c.timeWindow?.to || ""}
                    onChange={(e) => updateTime(i, "to", e.target.value)}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Existing Templates */}
      <div className="section">
        <h3 style={{ marginTop: 0 }}>Existing Templates</h3>
        <table className="table">
          <thead>
            <tr>
              <th style={{ width: "40%" }}>Name</th>
              <th style={{ width: "20%" }}># Components</th>
              <th style={{ width: "25%" }}>Created</th>
              <th style={{ width: "15%" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {(templates || []).map((t) => (
              <tr key={t.id}>
                <td>{t.name}</td>
                <td>{t.components?.length || 0}</td>
                <td>{new Date(t.createdAt).toLocaleString?.() || t.createdAt}</td>
                <td>
                  <button className="btn" onClick={() => loadForEdit(t.id)}>Edit</button>
                  <button className="btn alt" onClick={() => del(t.id)} style={{ marginLeft: 8 }}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="hint" style={{ marginTop: 8 }}>
          You can’t delete a template that’s assigned to any group or employee—unassign first.
        </div>
      </div>
    </div>
  );
}
