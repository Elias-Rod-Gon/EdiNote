const express = require('express');
const mongoose = require('mongoose');
const Note = require('./Note');
const User = require('./User');
const verificarToken = require('./auth');
const { formatearNota, buscarNotas } = require('./notas-utils');

const router = express.Router();

// Valida que los ids de la URL sean ObjectId válidos
router.param('id', (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: 'Id inválido' });
  next();
});
router.param('userId', (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: 'Id inválido' });
  next();
});

const esDueno = (nota, miId) => nota.autor.equals(miId);
const esCompartida = (nota, miId) => nota.compartida_con.some(u => u.equals(miId));

// Crear nota
router.post('/', verificarToken, async (req, res) => {
  try {
    const { titulo, contenido, visibilidad, etiquetas } = req.body;
    if (typeof titulo !== 'string' || !titulo.trim()) {
      return res.status(400).json({ error: 'Falta el título' });
    }

    const nota = await Note.create({
      titulo: titulo.trim(),
      contenido: contenido || '',
      visibilidad: visibilidad === 'publica' ? 'publica' : 'privada',
      etiquetas: Array.isArray(etiquetas) ? etiquetas : [],
      autor: req.usuario.id // siempre del token, nunca del body
    });

    res.status(201).json(formatearNota(nota, req.usuario.id));
  } catch (err) {
    console.error('Error en crear nota:', err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Mis notas + las que me compartieron
router.get('/', verificarToken, async (req, res) => {
  try {
    const miId = req.usuario.id;
    const notas = await Note.find({
      $or: [{ autor: miId }, { compartida_con: miId }]
    }).sort({ updatedAt: -1 });

    res.json(notas.map(n => formatearNota(n, miId)));
  } catch (err) {
    console.error('Error en listar notas:', err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Buscador: mis notas, compartidas conmigo y públicas de otros
// Debe ir antes de /:id para que "buscar" no se tome como id
router.get('/buscar', verificarToken, async (req, res) => {
  try {
    const miId = req.usuario.id;
    const base = {
      $or: [
        { autor: miId },
        { compartida_con: miId },
        { visibilidad: 'publica' }
      ]
    };
    res.json(await buscarNotas(req.query, base, miId));
  } catch (err) {
    console.error('Error en buscar:', err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Ver una nota (dueño, compartida o pública)
router.get('/:id', verificarToken, async (req, res) => {
  try {
    const miId = req.usuario.id;
    const nota = await Note.findById(req.params.id);
    if (!nota) return res.status(404).json({ error: 'No existe' });

    const puedeVer = esDueno(nota, miId) || esCompartida(nota, miId) || nota.visibilidad === 'publica';
    if (!puedeVer) return res.status(403).json({ error: 'Sin permiso' });

    res.json(formatearNota(nota, miId));
  } catch (err) {
    console.error('Error en ver nota:', err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Editar (solo el dueño)
router.put('/:id', verificarToken, async (req, res) => {
  try {
    const miId = req.usuario.id;
    const nota = await Note.findById(req.params.id);
    if (!nota) return res.status(404).json({ error: 'No existe' });
    if (!esDueno(nota, miId)) {
      return res.status(403).json({ error: 'Solo el dueño puede editar' });
    }

    const { titulo, contenido, visibilidad, etiquetas } = req.body;

    if (titulo !== undefined) {
      if (typeof titulo !== 'string' || !titulo.trim()) {
        return res.status(400).json({ error: 'El título no puede estar vacío' });
      }
      nota.titulo = titulo.trim();
    }
    if (contenido !== undefined) nota.contenido = String(contenido);
    if (visibilidad !== undefined) {
      if (!['publica', 'privada'].includes(visibilidad)) {
        return res.status(400).json({ error: 'Visibilidad inválida' });
      }
      nota.visibilidad = visibilidad;
    }
    if (Array.isArray(etiquetas)) nota.etiquetas = etiquetas;

    await nota.save();
    res.json(formatearNota(nota, miId));
  } catch (err) {
    console.error('Error en editar nota:', err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Borrar (solo el dueño)
router.delete('/:id', verificarToken, async (req, res) => {
  try {
    const nota = await Note.findById(req.params.id);
    if (!nota) return res.status(404).json({ error: 'No existe' });
    if (!esDueno(nota, req.usuario.id)) {
      return res.status(403).json({ error: 'Solo el dueño puede borrar' });
    }

    await nota.deleteOne();
    res.json({ ok: true });
  } catch (err) {
    console.error('Error en borrar nota:', err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Compartir con otro usuario por email (solo el dueño)
router.post('/:id/compartir', verificarToken, async (req, res) => {
  try {
    const nota = await Note.findById(req.params.id);
    if (!nota) return res.status(404).json({ error: 'No existe' });
    if (!esDueno(nota, req.usuario.id)) {
      return res.status(403).json({ error: 'Solo el dueño puede compartir' });
    }

    const destino = await User.findOne({ email: (req.body.email || '').toLowerCase().trim() });
    if (!destino) return res.status(404).json({ error: 'Usuario no encontrado' });
    if (destino._id.equals(req.usuario.id)) {
      return res.status(400).json({ error: 'Ya eres el dueño de esta nota' });
    }

    if (!esCompartida(nota, destino._id)) {
      nota.compartida_con.push(destino._id);
      await nota.save();
    }

    res.json({ ok: true, compartida_con: nota.compartida_con });
  } catch (err) {
    console.error('Error en compartir:', err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Quitar acceso a alguien (solo el dueño)
router.delete('/:id/compartir/:userId', verificarToken, async (req, res) => {
  try {
    const nota = await Note.findById(req.params.id);
    if (!nota) return res.status(404).json({ error: 'No existe' });
    if (!esDueno(nota, req.usuario.id)) {
      return res.status(403).json({ error: 'Solo el dueño puede quitar acceso' });
    }

    nota.compartida_con = nota.compartida_con.filter(u => !u.equals(req.params.userId));
    await nota.save();
    res.json({ ok: true });
  } catch (err) {
    console.error('Error en quitar acceso:', err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Calificar de 1 a 5 estrellas (cualquiera que pueda ver la nota, menos el dueño)
router.post('/:id/calificar', verificarToken, async (req, res) => {
  try {
    const estrellas = Number(req.body.estrellas);
    if (!Number.isInteger(estrellas) || estrellas < 1 || estrellas > 5) {
      return res.status(400).json({ error: 'Las estrellas deben ser un número del 1 al 5' });
    }

    const miId = req.usuario.id;
    const nota = await Note.findById(req.params.id);
    if (!nota) return res.status(404).json({ error: 'No existe' });
    if (esDueno(nota, miId)) {
      return res.status(403).json({ error: 'No puedes calificar tu propia nota' });
    }
    if (nota.visibilidad !== 'publica' && !esCompartida(nota, miId)) {
      return res.status(403).json({ error: 'Sin permiso' });
    }

    // Una calificación por usuario: si ya existe, se actualiza
    const existente = nota.calificaciones.find(c => c.usuario.equals(miId));
    if (existente) {
      existente.estrellas = estrellas;
    } else {
      nota.calificaciones.push({ usuario: miId, estrellas });
    }

    await nota.save();
    res.json(formatearNota(nota, miId));
  } catch (err) {
    console.error('Error en calificar:', err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

module.exports = router;
