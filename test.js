const BASE = 'http://localhost:3000/api';
const stamp = Date.now();
const emailA = `ana${stamp}@test.com`;
const emailB = `bob${stamp}@test.com`;
const emailC = `carlos${stamp}@test.com`;
const password = '123456';

let pasados = 0;
let fallidos = 0;

function check(nombre, condicion, detalle = '') {
  if (condicion) {
    pasados++;
    console.log(`✅ ${nombre}`);
  } else {
    fallidos++;
    console.log(`❌ ${nombre} ${detalle}`);
  }
}

function seccion(titulo) {
  console.log(`\n--- ${titulo} ---`);
}

async function req(metodo, ruta, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(BASE + ruta, {
    method: metodo,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

const ayer = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

async function main() {
  seccion('Auth');
  let r = await req('POST', '/auth/registro', { nombre: 'Ana', email: emailA, password });
  check('Registro usuario A (201)', r.status === 201, JSON.stringify(r.data));
  r = await req('POST', '/auth/registro', { nombre: 'Bob', email: emailB, password });
  check('Registro usuario B (201)', r.status === 201);
  r = await req('POST', '/auth/registro', { nombre: 'Carlos', email: emailC, password });
  check('Registro usuario C (201)', r.status === 201);
  r = await req('POST', '/auth/registro', { nombre: 'Ana', email: emailA, password });
  check('Email duplicado (409)', r.status === 409);
  r = await req('POST', '/auth/login', { email: emailA, password: 'mal' });
  check('Contraseña incorrecta (401)', r.status === 401);

  r = await req('POST', '/auth/login', { email: emailA, password });
  check('Login A regresa token e id', r.status === 200 && !!r.data.token && !!r.data.id);
  const tokenA = r.data.token;
  const idA = r.data.id;

  r = await req('POST', '/auth/login', { email: emailB, password });
  const tokenB = r.data.token;
  const idB = r.data.id;

  r = await req('POST', '/auth/login', { email: emailC, password });
  const tokenC = r.data.token;

  seccion('Crear con etiquetas');
  r = await req('POST', '/notas', {
    titulo: 'Apuntes de cálculo',
    contenido: 'derivadas e integrales',
    visibilidad: 'publica',
    etiquetas: ['Escuela', ' Cálculo ', '', 'escuela']
  }, tokenA);
  check('Crear nota pública con etiquetas (201)', r.status === 201, JSON.stringify(r.data));
  const publica = r.data;
  check('Etiquetas: minúsculas, sin vacías ni repetidas',
    JSON.stringify(publica.etiquetas) === JSON.stringify(['escuela', 'cálculo']),
    JSON.stringify(publica.etiquetas));

  r = await req('POST', '/notas', {
    titulo: 'Lista del súper',
    contenido: 'leche, pan',
    visibilidad: 'privada',
    etiquetas: ['personal']
  }, tokenA);
  check('Crear nota privada con etiqueta (201)', r.status === 201);
  const privada = r.data;

  r = await req('POST', '/notas', { titulo: '', contenido: 'x' }, tokenA);
  check('Sin título da 400', r.status === 400);
  r = await req('POST', '/notas', { titulo: 'Sin token' });
  check('Crear sin token da 401', r.status === 401);

  seccion('Ver y permisos');
  r = await req('GET', `/notas/${privada._id}`, null, tokenA);
  check('Dueño ve su nota privada', r.status === 200);
  r = await req('GET', `/notas/${privada._id}`, null, tokenB);
  check('Otro usuario NO ve nota privada (403)', r.status === 403);
  r = await req('GET', `/notas/${publica._id}`, null, tokenB);
  check('Otro usuario SÍ ve nota pública', r.status === 200);
  r = await req('GET', '/notas/abc', null, tokenA);
  check('Id inválido da 400', r.status === 400);

  seccion('Editar');
  r = await req('PUT', `/notas/${privada._id}`, { titulo: 'Súper editado', etiquetas: ['Personal', 'hogar'] }, tokenA);
  check('Dueño edita título y etiquetas',
    r.status === 200 && r.data.titulo === 'Súper editado' && r.data.etiquetas.length === 2,
    JSON.stringify(r.data));
  r = await req('PUT', `/notas/${privada._id}`, { titulo: 'Hackeada' }, tokenB);
  check('Otro usuario NO edita (403)', r.status === 403);
  r = await req('PUT', `/notas/${privada._id}`, { visibilidad: 'otra' }, tokenA);
  check('Visibilidad inválida da 400', r.status === 400);

  seccion('Compartir');
  r = await req('POST', `/notas/${privada._id}/compartir`, { email: emailB }, tokenA);
  check('Dueño comparte con B', r.status === 200);
  r = await req('GET', `/notas/${privada._id}`, null, tokenB);
  check('B ve la nota compartida', r.status === 200);
  r = await req('POST', `/notas/${privada._id}/compartir`, { email: emailB }, tokenB);
  check('B NO puede compartir (403)', r.status === 403);
  r = await req('POST', `/notas/${privada._id}/compartir`, { email: emailA }, tokenA);
  check('No puedes compartir contigo mismo (400)', r.status === 400);
  r = await req('GET', '/notas', null, tokenB);
  check('La compartida aparece en la lista de B', Array.isArray(r.data) && r.data.some(n => n._id === privada._id));

  seccion('Buscador privado');
  r = await req('GET', '/notas/buscar?etiqueta=escuela', null, tokenA);
  check('Filtro etiqueta encuentra la nota', r.data.some(n => n._id === publica._id));
  r = await req('GET', '/notas/buscar?etiqueta=ESCUELA', null, tokenA);
  check('Etiqueta ignora mayúsculas', r.data.some(n => n._id === publica._id));
  r = await req('GET', '/notas/buscar?q=derivadas', null, tokenA);
  check('Filtro texto encuentra por contenido', r.data.some(n => n._id === publica._id));
  r = await req('GET', '/notas/buscar?visibilidad=privada', null, tokenA);
  check('Filtro visibilidad privada solo trae privadas', r.status === 200 && r.data.every(n => n.visibilidad === 'privada'));
  r = await req('GET', `/notas/buscar?autor=${emailA}`, null, tokenB);
  check('Filtro autor trae solo notas de A', r.data.length > 0 && r.data.every(n => n.autor === idA));
  r = await req('GET', '/notas/buscar?autor=nadie@test.com', null, tokenA);
  check('Autor inexistente regresa lista vacía', Array.isArray(r.data) && r.data.length === 0);
  r = await req('GET', `/notas/buscar?desde=${ayer}`, null, tokenA);
  check('Filtro desde ayer incluye las creadas hoy', r.data.some(n => n._id === publica._id));
  r = await req('GET', '/notas/buscar?desde=2000-01-01&hasta=2000-01-02', null, tokenA);
  check('Rango de fechas viejo regresa vacío', r.data.length === 0);
  r = await req('GET', '/notas/buscar?orden=antiguas', null, tokenA);
  const antiguas = r.data.map(n => new Date(n.updatedAt).getTime());
  check('Orden antiguas va de menor a mayor', antiguas.every((f, i) => i === 0 || antiguas[i - 1] <= f));
  r = await req('GET', '/notas/buscar?orden=recientes', null, tokenA);
  const recientes = r.data.map(n => new Date(n.updatedAt).getTime());
  check('Orden recientes va de mayor a menor', recientes.every((f, i) => i === 0 || recientes[i - 1] >= f));

  seccion('Públicas (sin login)');
  r = await req('GET', '/publicas');
  check('Públicas sin token (200)', r.status === 200);
  check('Públicas incluye la pública', r.data.some(n => n._id === publica._id));
  check('Públicas no incluye privadas', r.data.every(n => n.visibilidad === 'publica'));
  check('Públicas no exponen compartida_con', r.data.every(n => !('compartida_con' in n)));
  r = await req('GET', '/publicas?etiqueta=escuela');
  check('Públicas filtra por etiqueta', r.data.length > 0 && r.data.every(n => n.etiquetas.includes('escuela')));
  r = await req('GET', '/publicas?q=derivadas');
  check('Públicas filtra por texto', r.data.some(n => n._id === publica._id));
  r = await req('GET', `/publicas?autor=${emailA}`);
  check('Públicas filtra por autor', r.data.length > 0 && r.data.every(n => n.autor === idA));
  r = await req('GET', '/publicas?desde=2000-01-01&hasta=2000-01-02');
  check('Públicas con rango viejo regresa vacío', r.data.length === 0);
  r = await req('GET', `/publicas/${publica._id}`);
  check('Pública por id sin token (200)', r.status === 200 && r.data._id === publica._id);
  r = await req('GET', `/publicas/${privada._id}`);
  check('Privada por id sin token da 404', r.status === 404);
  r = await req('GET', '/publicas/abc');
  check('Id inválido en públicas da 400', r.status === 400);

  seccion('Calificaciones');
  r = await req('POST', `/notas/${publica._id}/calificar`, { estrellas: 4 }, tokenA);
  check('Dueño NO puede calificar su nota (403)', r.status === 403);
  r = await req('POST', `/notas/${publica._id}/calificar`, { estrellas: 4 });
  check('Calificar sin token da 401', r.status === 401);
  r = await req('POST', `/notas/${publica._id}/calificar`, { estrellas: 6 }, tokenB);
  check('6 estrellas da 400', r.status === 400);
  r = await req('POST', `/notas/${publica._id}/calificar`, { estrellas: 0 }, tokenB);
  check('0 estrellas da 400', r.status === 400);
  r = await req('POST', `/notas/${publica._id}/calificar`, { estrellas: 'x' }, tokenB);
  check('Texto en estrellas da 400', r.status === 400);
  r = await req('POST', `/notas/${publica._id}/calificar`, { estrellas: 4 }, tokenB);
  check('B califica con 4 (200)', r.status === 200 && r.data.promedio === 4 && r.data.total_calificaciones === 1, JSON.stringify(r.data));
  check('B ve su propia calificación', r.data.mi_calificacion === 4);
  r = await req('POST', `/notas/${publica._id}/calificar`, { estrellas: 5 }, tokenB);
  check('B cambia su voto a 5 sin duplicar', r.data.promedio === 5 && r.data.total_calificaciones === 1);
  r = await req('POST', `/notas/${publica._id}/calificar`, { estrellas: 2 }, tokenC);
  check('C califica con 2 (promedio 3.5)', r.data.promedio === 3.5 && r.data.total_calificaciones === 2, JSON.stringify(r.data));
  r = await req('GET', '/publicas?q=derivadas');
  const conPromedio = r.data.find(n => n._id === publica._id);
  check('Públicas muestra promedio y votos', !!conPromedio && conPromedio.promedio === 3.5 && conPromedio.total_calificaciones === 2);
  r = await req('GET', `/publicas/${publica._id}`);
  check('Pública por id incluye calificaciones', r.data.total_calificaciones === 2);

  r = await req('POST', '/notas', { titulo: 'Sin votos', contenido: 'nadie la califica', visibilidad: 'publica' }, tokenA);
  const sinVotos = r.data;
  r = await req('GET', '/publicas?orden=calificacion');
  const idxA = r.data.findIndex(n => n._id === publica._id);
  const idxB = r.data.findIndex(n => n._id === sinVotos._id);
  check('Orden calificación pone primero la mejor calificada', idxA !== -1 && idxB !== -1 && idxA < idxB);

  r = await req('POST', `/notas/${privada._id}/calificar`, { estrellas: 3 }, tokenC);
  check('Calificar privada no compartida da 403', r.status === 403);
  r = await req('POST', `/notas/${privada._id}/calificar`, { estrellas: 3 }, tokenB);
  check('Calificar privada compartida conmigo sí (200)', r.status === 200);

  seccion('Quitar acceso');
  r = await req('DELETE', `/notas/${privada._id}/compartir/${idB}`, null, tokenA);
  check('Dueño quita acceso a B (200)', r.status === 200);
  r = await req('GET', `/notas/${privada._id}`, null, tokenB);
  check('B ya NO ve la nota (403)', r.status === 403);
  r = await req('POST', `/notas/${privada._id}/calificar`, { estrellas: 1 }, tokenB);
  check('B ya NO puede calificarla (403)', r.status === 403);

  seccion('Borrar');
  r = await req('DELETE', `/notas/${publica._id}`, null, tokenB);
  check('Otro usuario NO borra (403)', r.status === 403);
  r = await req('DELETE', `/notas/${publica._id}`, null, tokenA);
  check('Dueño borra su nota (200)', r.status === 200);
  r = await req('GET', `/notas/${publica._id}`, null, tokenA);
  check('Nota borrada da 404', r.status === 404);
  r = await req('DELETE', `/notas/${sinVotos._id}`, null, tokenA);
  check('Borra la nota "Sin votos"', r.status === 200);
  r = await req('DELETE', `/notas/${privada._id}`, null, tokenA);
  check('Dueño borra la privada', r.status === 200);

  console.log(`\nResultado: ${pasados} pasaron, ${fallidos} fallaron`);
}

main().catch(err => console.error('Error al correr las pruebas:', err.message));
