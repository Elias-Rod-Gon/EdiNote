const jwt = require('jsonwebtoken');
const Note = require('./Note');
const User = require('./User');

// Convierte una nota en el JSON que usa el frontend, con su resumen de calificaciones
function formatearNota(nota, miId) {
  const o = nota.toObject ? nota.toObject() : nota;
  const califs = o.calificaciones || [];
  const total = califs.length;
  const suma = califs.reduce((acc, c) => acc + c.estrellas, 0);
  const mia = miId ? califs.find(c => String(c.usuario) === String(miId)) : undefined;

  return {
    _id: String(o._id),
    titulo: o.titulo,
    contenido: o.contenido,
    autor: String(o.autor),
    visibilidad: o.visibilidad,
    etiquetas: o.etiquetas || [],
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    promedio: total ? Math.round((suma / total) * 10) / 10 : 0,
    total_calificaciones: total,
    mi_calificacion: mia ? mia.estrellas : null
  };
}

// Arma el filtro de Mongo a partir de los parámetros de búsqueda.
// "base" define lo que la persona puede ver (mis notas, o solo públicas).
// Devuelve null si el autor buscado no existe.
async function construirFiltro(query, base) {
  const { q, visibilidad, autor, desde, hasta, etiqueta } = query;
  const filtro = { ...base };

  // 1. Texto en título y contenido
  if (q && q.trim()) filtro.$text = { $search: q.trim() };

  // 2. Visibilidad (solo si la base no la fija, como en públicas)
  if (!base.visibilidad && (visibilidad === 'publica' || visibilidad === 'privada')) {
    filtro.visibilidad = visibilidad;
  }

  // 3. Autor por email
  if (autor && autor.trim()) {
    const user = await User.findOne({ email: autor.toLowerCase().trim() });
    if (!user) return null;
    filtro.autor = user._id;
  }

  // 4. Rango de fechas (sobre createdAt)
  if (desde || hasta) {
    filtro.createdAt = {};
    if (desde) filtro.createdAt.$gte = new Date(desde);
    if (hasta) {
      const fin = new Date(hasta);
      fin.setHours(23, 59, 59, 999);
      filtro.createdAt.$lte = fin;
    }
  }

  // 5. Etiqueta
  if (etiqueta && etiqueta.trim()) {
    filtro.etiquetas = etiqueta.toLowerCase().trim();
  }

  return filtro;
}

// Orden: recientes (por defecto), antiguas o mejor calificadas
function ordenar(lista, orden) {
  if (orden === 'calificacion') {
    return lista.sort((a, b) =>
      b.promedio - a.promedio || b.total_calificaciones - a.total_calificaciones
    );
  }
  const fecha = n => new Date(n.updatedAt).getTime();
  if (orden === 'antiguas') return lista.sort((a, b) => fecha(a) - fecha(b));
  return lista.sort((a, b) => fecha(b) - fecha(a));
}

// Búsqueda completa: filtra, formatea y ordena
async function buscarNotas(query, base, miId) {
  const filtro = await construirFiltro(query, base);
  if (!filtro) return [];

  const notas = await Note.find(filtro);
  const lista = notas.map(n => formatearNota(n, miId));
  return ordenar(lista, query.orden);
}

// Lee el id del token si viene, sin exigirlo (para rutas públicas)
function idDesdeToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(header.slice(7), process.env.JWT_SECRET).id;
  } catch {
    return null;
  }
}

module.exports = { formatearNota, buscarNotas, idDesdeToken };
