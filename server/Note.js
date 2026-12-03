const mongoose = require('mongoose');

function normalizarEtiquetas(lista) {
  if (!Array.isArray(lista)) return [];
  const limpias = lista
    .map(t => String(t).trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(limpias)];
}

const calificacionSchema = new mongoose.Schema({
  usuario: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  estrellas: { type: Number, required: true, min: 1, max: 5 }
}, { _id: false });

const noteSchema = new mongoose.Schema({
  titulo: { type: String, required: true },
  contenido: { type: String, default: '' },
  autor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  visibilidad: { type: String, enum: ['publica', 'privada'], default: 'privada' },
  compartida_con: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  etiquetas: { type: [String], default: [], set: normalizarEtiquetas },
  calificaciones: [calificacionSchema]
}, { timestamps: true });

noteSchema.index({ titulo: 'text', contenido: 'text' });
noteSchema.index({ etiquetas: 1 });

module.exports = mongoose.model('Note', noteSchema);
