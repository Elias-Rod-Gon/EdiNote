// Página pública: filtros y calificación de notas

const listaPublicas = document.getElementById('lista-publicas');
const msgPublicas = document.getElementById('mensaje');
const formFiltros = document.getElementById('form-filtros');
const miId = localStorage.getItem('miId');
const conSesion = Boolean(getToken());

function parametros() {
  const valor = id => document.getElementById(id).value.trim();
  const p = new URLSearchParams();
  if (valor('q')) p.set('q', valor('q'));
  if (valor('filtro-autor')) p.set('autor', valor('filtro-autor'));
  if (valor('filtro-desde')) p.set('desde', valor('filtro-desde'));
  if (valor('filtro-hasta')) p.set('hasta', valor('filtro-hasta'));
  if (valor('filtro-etiqueta')) p.set('etiqueta', valor('filtro-etiqueta'));
  p.set('orden', valor('filtro-orden') || 'recientes');
  return p;
}

function textoResumen(n) {
  if (!n.total_calificaciones) return 'Sin calificaciones todavía';
  const votos = n.total_calificaciones === 1 ? 'voto' : 'votos';
  return `${n.promedio.toFixed(1)} ★ (${n.total_calificaciones} ${votos})`;
}

// Muestra el promedio y, si hay sesión y no es tu nota, las 5 estrellas para calificar
function crearCalificador(nota) {
  const caja = document.createElement('div');
  caja.className = 'calificador';
  caja.appendChild(crearEl('small', textoResumen(nota)));

  if (!conSesion) {
    caja.appendChild(crearEl('small', 'Inicia sesión para calificar esta nota.'));
    return caja;
  }
  if (nota.autor === miId) return caja;

  const fila = document.createElement('div');
  fila.className = 'estrellas';
  for (let i = 1; i <= 5; i++) {
    const estrella = crearEl('button', i <= (nota.mi_calificacion || 0) ? '★' : '☆', 'estrella');
    estrella.type = 'button';
    estrella.title = `${i} ${i === 1 ? 'estrella' : 'estrellas'}`;
    estrella.addEventListener('click', () => calificar(nota, i, caja));
    fila.appendChild(estrella);
  }
  caja.appendChild(fila);
  return caja;
}

async function calificar(nota, estrellas, caja) {
  try {
    const actualizada = await api('POST', `/notas/${nota._id}/calificar`, { estrellas });
    Object.assign(nota, actualizada);
    caja.replaceWith(crearCalificador(nota));
  } catch (err) {
    mostrar(msgPublicas, err.message);
  }
}

function pintarNotas(notas) {
  listaPublicas.replaceChildren();
  if (notas.length === 0) {
    listaPublicas.appendChild(crearEl('p', 'No hay notas con esos filtros.'));
    return;
  }

  notas.forEach(n => {
    const card = document.createElement('article');
    card.className = 'tarjeta';
    card.appendChild(crearEl('h2', n.titulo));

    const etiquetas = n.etiquetas.length ? n.etiquetas.map(e => '#' + e).join(' ') : 'sin etiquetas';
    const fecha = new Date(n.updatedAt).toLocaleDateString('es-MX');
    card.appendChild(crearEl('small', `${etiquetas} · ${fecha}`));

    card.appendChild(crearEl('div', n.contenido, 'contenido'));
    card.appendChild(crearCalificador(n));
    listaPublicas.appendChild(card);
  });
}

async function cargarPublicas() {
  try {
    const notas = await api('GET', '/publicas?' + parametros().toString());
    mostrar(msgPublicas, '');
    pintarNotas(notas);
  } catch (err) {
    mostrar(msgPublicas, err.message);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (!listaPublicas) return;

  formFiltros.addEventListener('submit', e => {
    e.preventDefault();
    cargarPublicas();
  });
  formFiltros.querySelectorAll('select, input[type="date"]').forEach(el =>
    el.addEventListener('change', cargarPublicas)
  );

  cargarPublicas();
});
