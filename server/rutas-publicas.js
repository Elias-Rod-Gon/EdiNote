const express = require('express');
const mongoose = require('mongoose');
const Note = require('./Note');
const { formatearNota, buscarNotas, idDesdeToken } = require('./notas-utils');

const router = express.Router();

// Lista de notas públicas con filtros, sin login
router.get('/', async (req, res) => {
  try {
    const miId = idDesdeToken(req);
    res.json(await buscarNotas(req.query, { visibilidad: 'publica' }, miId));
  } catch (err) {
    console.error('Error en públicas:', err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Una nota pública por id, sin login (tipo gist)
router.get('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Id inválido' });
  }
  try {
    const nota = await Note.findOne({ _id: req.params.id, visibilidad: 'publica' });
    if (!nota) return res.status(404).json({ error: 'No existe o no es pública' });

    res.json(formatearNota(nota, idDesdeToken(req)));
  } catch (err) {
    console.error('Error en pública por id:', err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

module.exports = router;
