
const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const SettingSchema = new Schema({
  key: { type: String, unique: true },
  timeConstraintsEnabled: { type: Boolean, default: false },
  // Store as Mixed so we can send/receive plain objects via API
  typeGroupTemplates: { type: Map, of: String, default: {} },
  perEmployeeTemplates: { type: Map, of: String, default: {} }
}, { timestamps: true });

module.exports = mongoose.model('Setting', SettingSchema);
