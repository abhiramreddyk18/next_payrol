
const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const TemplateSchema = new Schema({
  id: { type: String, unique: true }, // keep custom id to match API
  name: { type: String, required: true },
  components: { type: Array, default: [] },
  createdAt: { type: String }
}, { timestamps: true });

module.exports = mongoose.model('Template', TemplateSchema);
