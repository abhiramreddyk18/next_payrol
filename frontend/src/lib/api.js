// frontend/src/lib/api.js
export const API = {
  async getSettings() { const r = await fetch('/api/settings'); return r.json() },
  async saveSettings(body) { const r = await fetch('/api/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}); return r.json() },

  async importEmployees(rows){ const r=await fetch('/api/employees/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({employees:rows})}); return r.json() },
  async listEmployees(params={}){ const qs=new URLSearchParams(params).toString(); const r=await fetch('/api/employees'+(qs?`?${qs}`:'')); return r.json() },
  async getEmployee(empId){ const r=await fetch(`/api/employees/${empId}`); return r.json() },

  async listGroups(){ const r=await fetch('/api/groups'); return r.json() },
  async createManualGroup(name){ const r=await fetch('/api/groups/manual',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})}); return r.json() },
  async addMembersToGroup(groupId, empIds){ const r=await fetch(`/api/groups/manual/${groupId}/add-members`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empIds})}); return r.json() },
  async removeMemberFromGroup(groupId, empId){ const r=await fetch(`/api/groups/manual/${groupId}/members/${empId}`,{method:'DELETE'}); return r.json() },
  async assignTemplateToManualGroup(groupId, templateId){ const r=await fetch(`/api/groups/manual/${groupId}/assign-template`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({templateId})}); return r.json() },
  async assignTemplateToType(type, templateId){ const r=await fetch(`/api/groups/type/${encodeURIComponent(type)}/assign-template`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({templateId})}); return r.json() },

  async listTemplates(){ const r=await fetch('/api/templates'); return r.json() },
  async getTemplate(id){ const r=await fetch(`/api/templates/${id}`); if(!r.ok) throw new Error(await r.text()); return r.json() },
  async createTemplate(payload){ const r=await fetch('/api/templates',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}); if(!r.ok) throw new Error(await r.text()); return r.json() },
  async updateTemplate(id, payload){ const r=await fetch(`/api/templates/${id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}); if(!r.ok) throw new Error(await r.text()); return r.json() },
  async deleteTemplate(id){ const r=await fetch(`/api/templates/${id}`,{method:'DELETE'}); if(!r.ok) throw new Error(await r.text()); return r.json() },

  async assignTemplateToEmployee(empId, templateId){ const r=await fetch(`/api/employees/${empId}/assign-template`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({templateId})}); return r.json() },

  async getOverrides(empId){ const r=await fetch(`/api/employees/${empId}/overrides`); return r.json() },
  async saveOverrides(empId, overrides){ const r=await fetch(`/api/employees/${empId}/overrides`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({overrides})}); return r.json() },

  async compute(scope, workingDays, presentDays, runDate){
    const r=await fetch('/api/run/compute',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope,workingDays,presentDays,runDate})})
    if(!r.ok) throw new Error(`Compute failed: ${r.status} ${await r.text()}`); return r.json()
  },
  async exportXlsx(computePayload){
    const r=await fetch('/api/run/export',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({compute:computePayload})})
    if(!r.ok) throw new Error(`Export failed: ${r.status} ${await r.text()}`); return r.blob()
  }
}
