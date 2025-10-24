
import React, { useEffect, useState } from 'react'
import { API } from '../lib/api'

export default function Settings() {
  const [settings, setSettings] = useState({ timeConstraintsEnabled: false })
  useEffect(()=>{
    API.getSettings().then(setSettings)
  }, [])

  const save = async () => {
    const s = await API.saveSettings(settings)
    setSettings(s)
  }

  return (
    <div className="card">
      <h3>Settings</h3>
      <label className="row">
        <input type="checkbox" checked={!!settings.timeConstraintsEnabled} onChange={e=>setSettings(s=>({...s, timeConstraintsEnabled:e.target.checked}))} />
        <span>Enable time constraints on components</span>
      </label>
      <div className="row">
        <button className="btn" onClick={save}>Save</button>
      </div>
      <p className="muted">When ON, component Effective From/To is respected during compute. When OFF, all components are treated as ongoing.</p>
    </div>
  )
}
