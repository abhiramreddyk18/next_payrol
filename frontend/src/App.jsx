import React, { useState } from 'react'
import Employees from './pages/Employees'
import Groups from './pages/Groups'
import Templates from './pages/Templates'
import RunPayroll from './pages/RunPayroll'
import Settings from './pages/Settings'

// ---- Single stylesheet for the header + basic layout ----
const STYLESHEET = `
:root{
  --bg: #0b1020;
  --text: #e7ebf3;
  --muted:#9eaccb;
  --line:#273052;
  --brand:#4f7cff;
  --brand2:#6aa8ff;
  --panel:#12172a;
}

/* App chrome */
html, body, #root { height: 100%; }
body {
  margin: 0;
  background: radial-gradient(1000px 600px at 10% -10%, #1b2547 0%, #0b1020 60%) no-repeat, var(--bg);
  color: var(--text);
  font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, "Helvetica Neue", Arial;
}

/* Sticky Topbar */
.topbar {
  position: sticky;
  top: 0;
  z-index: 50;
  backdrop-filter: saturate(140%) blur(8px);
  background:
    linear-gradient(180deg, rgba(10,16,32,0.85), rgba(10,16,32,0.65)) 0 0 / cover no-repeat,
    rgba(10,16,32,0.6);
  border-bottom: 1px solid rgba(39,48,82,0.7);
  box-shadow: 0 10px 30px rgba(0,0,0,.35);
}

/* Topbar content container */
.topbar-inner {
  max-width: 1200px;
  margin: 0 auto;
  padding: 10px 16px;
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 14px;
}

/* Brand */
.brand {
  display:flex; align-items:center; gap:10px;
  font-weight: 800;
  letter-spacing: .2px;
  margin-right:300px;
}
.logo-dot {
  width: 28px; height: 28px; border-radius: 999px;
  background:
    conic-gradient(from 180deg, var(--brand2), var(--brand) 40%, #9aa9ff 60%, #3b66ff 90%, var(--brand2));
  box-shadow: 0 6px 18px rgba(79,124,255,.45), inset 0 0 12px rgba(255,255,255,.15);
  border: 1px solid rgba(255,255,255,.12);
}

/* Nav */
.nav {
  display:flex; gap: 6px; align-items:center;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  padding: 2px;
  border-radius: 12px;
  margin-left:100px;
 
}
.tab {
  appearance: none;
  border: 1px solid transparent;
  color: var(--text);
  background: transparent;
  padding: 8px 12px;
  border-radius: 10px;
  font-weight: 600;
  letter-spacing: .1px;
  cursor: pointer;
  transition: background .15s ease, transform .06s ease, border-color .15s ease, color .15s ease;
  position: relative;
}
.tab:hover {  transform: translateY(-1px); }
.tab:active { transform: translateY(0); }
.tab:focus-visible { outline: none; box-shadow: 0 0 0 3px rgba(79,124,255,.22); }

/* Active tab look */
.tab.active {
  color: orange;
}
.tab::after{
  content:"";
  position:absolute; left:10px; right:10px; bottom:4px;
  height: 2px; border-radius: 2px;
  background: linear-gradient(90deg, var(--brand2), var(--brand));
  transform: scaleX(0);
  transform-origin: left;
  transition: transform .200s ease-in;
  opacity: .9;
}
.tab.active::after{ transform: scaleX(1); }

/* Right-side slot (optional) */
.topbar-actions{
  display:flex; gap:8px; align-items:center;
  color: var(--muted);
  font-size: 12px;
}

/* Main content wrapper */
.content {
  max-width: 1200px;
  margin: 18px auto 32px;
  padding: 0 16px 24px;
}

/* Small screens */
@media (max-width: 720px){
  .topbar-inner { grid-template-columns: 1fr; gap: 8px; }
  .topbar-actions { display:none; }
  .brand { justify-content: space-between; }
}
`;

// ---- Payroll logo (inline SVG, no assets needed) ----
function PayrollLogo({ size = 28, title = "Payroll" }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="payroll-logo"
    >
      <defs>
        <linearGradient id="plGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--brand, #4f7cff)" />
          <stop offset="100%" stopColor="var(--brand-2, #6aa8ff)" />
        </linearGradient>
      </defs>

      {/* rounded square */}
      <rect x="2" y="2" width="60" height="60" rx="14"
            fill="#0f1426" stroke="#2a355a" />

      {/* stylized P */}
      <path
        d="M20 14 v36 M20 14 h16 a10 10 0 0 1 0 20 h-16"
        fill="none"
        stroke="url(#plGrad)"
        strokeWidth="6"
        strokeLinecap="round"
      />

      {/* rupee coin */}
      <circle cx="44" cy="44" r="11" fill="#132040" stroke="#2a355a" />
      <text
        x="44" y="48"
        textAnchor="middle"
        fontSize="16"
        fontWeight="700"
        fill="#9ec1ff"
        fontFamily="system-ui, -apple-system, Segoe UI, Roboto, 'Noto Sans', Arial"
      >₹</text>

      <title>{title}</title>
    </svg>
  );
}


export default function App() {
  const [page, setPage] = useState('employees');

  return (
    <>
      <style>{STYLESHEET}</style>

      {/* ADDED: styles for the existing .logo-line to render a logo */}
      <style>{`
        .logo-line{
          width:28px; height:28px; display:inline-block; position:relative;
          border-radius:8px;
          background:#0f1426; border:1px solid rgba(255,255,255,.12);
          box-shadow: 0 6px 18px rgba(79,124,255,.35), inset 0 0 12px rgba(255,255,255,.06);
        }
        .logo-line::before{
          content:"";
          position:absolute; inset:2px; border-radius:6px;
          background: conic-gradient(from 180deg, var(--brand2), var(--brand) 40%, #9aa9ff 60%, #3b66ff 90%, var(--brand2));
          filter: saturate(1.15);
          opacity:.95;
        }
        .logo-line::after{
          content:"₹";
          position:absolute; inset:0;
          display:flex; align-items:center; justify-content:center;
          color:#cfe0ff; font-size:16px; font-weight:800;
          text-shadow: 0 2px 8px rgba(79,124,255,.45);
        }
      `}</style>

      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="logo-line" />
            <span>nextPayroll</span>
          </div>

          <nav className="nav" role="tablist" aria-label="Primary">
            <button
              className={`tab ${page==='employees' ? 'active' : ''}`}
              onClick={()=>setPage('employees')}
              role="tab"
              aria-selected={page==='employees'}
            >
              Employees
            </button>
            <button
              className={`tab ${page==='groups' ? 'active' : ''}`}
              onClick={()=>setPage('groups')}
              role="tab"
              aria-selected={page==='groups'}
            >
              Groups
            </button>
            <button
              className={`tab ${page==='templates' ? 'active' : ''}`}
              onClick={()=>setPage('templates')}
              role="tab"
              aria-selected={page==='templates'}
            >
              Templates
            </button>
            <button
              className={`tab ${page==='run' ? 'active' : ''}`}
              onClick={()=>setPage('run')}
              role="tab"
              aria-selected={page==='run'}
            >
              Run Payroll
            </button>
            <button
              className={`tab ${page==='settings' ? 'active' : ''}`}
              onClick={()=>setPage('settings')}
              role="tab"
              aria-selected={page==='settings'}
            >
              Settings
            </button>
          </nav>
        </div>
      </header>

      <main className="content">
        {page === 'employees' && <Employees />}
        {page === 'groups' && <Groups />}
        {page === 'templates' && <Templates />}
        {page === 'run' && <RunPayroll />}
        {page === 'settings' && <Settings />}
      </main>
    </>
  )
}
