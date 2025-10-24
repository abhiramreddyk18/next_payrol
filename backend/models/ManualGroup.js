
const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ManualGroupSchema = new Schema({
  name: { type: String, unique: true },
  memberEmpIds: { type: [String], default: [] },
  templateId: { type: String, default: null }
}, { timestamps: true });

module.exports = mongoose.model('ManualGroup', ManualGroupSchema);
