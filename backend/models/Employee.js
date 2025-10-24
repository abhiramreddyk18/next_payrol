// backend/models/Employee.js
const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const EmployeeSchema = new Schema({
  emp_id: { type: String, unique: true, index: true },
  name: { type: String, required: true },
  employee_type: { type: String, required: true },
  doj: { type: String, required: true },
  dept: { type: String, default: '' },
  designation: { type: String, default: '' },
  manualGroups: [{ type: Schema.Types.ObjectId, ref: 'ManualGroup' }],
  templateId: { type: String, default: null },

  // NEW: per-employee components (e.g., special allowance with a time window)
  // Each override object follows the same "component" shape used in templates:
  // { name, kind, calc, value, base, cap, proration, timeWindow?: { from, to? }, enabled?: true }
  overrides: { type: Array, default: [] }
}, { timestamps: true });

module.exports = mongoose.model('Employee', EmployeeSchema);
