const API = '/api';

// ---------- Utilidades ----------

function getToken() { return localStorage.getItem('token'); }

function cerrarSesion() {
  localStorage.clear();
  location.href = 'login.html';
}

function protegerPagina() {
  if (!getToken()) location.href = 'login.html';
}

async function api(metodo, ruta, body) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = 'Bearer ' + token;

  const res = await fetch(API + ruta, {
    method: metodo,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));

  if (res.status === 401 && token) {
    cerrarSesion();
    throw new Error('Tu sesión expiró, vuelve a entrar');
  }
  if (!res.ok) throw new Error(data.error || 'Error ' + res.status);
  return data;
}

function crearEl(tag, texto, clase) {
  const el = document.createElement(tag);
  el.textContent = texto;
  if (clase) el.className = clase;
  return el;
}

function mostrar(el, texto, ok = false) {
  if (!el) return;
  el.textContent = texto;
  el.style.color = ok ? '#2f5d50' : '#9e3b30';
}

async function conEspera(boton, textoEspera, fn) {
  const textoOriginal = boton.textContent;
  boton.disabled = true;
  boton.textContent = textoEspera;
  try {
    return await fn();
  } finally {
    boton.disabled = false;
    boton.textContent = textoOriginal;
  }
}

function parsearEtiquetas(texto) {
  return [...new Set(texto.split(',').map(t => t.trim().toLowerCase()).filter(Boolean))];
}

// ---------- Login y registro ----------

async function entrar(email, password) {
  const data = await api('POST', '/auth/login', { email, password });
  localStorage.setItem('token', data.token);
  localStorage.setItem('nombre', data.nombre);
  localStorage.setItem('miId', data.id);
  location.href = 'dashboard.html';
}

function iniciarLogin() {
  const formLogin = document.getElementById('form-login');
  if (!formLogin) return;
  if (getToken()) { location.href = 'dashboard.html'; return; }

  const formRegistro = document.getElementById('form-registro');
  const msg = document.getElementById('mensaje');

  document.getElementById('ir-registro').addEventListener('click', e => {
    e.preventDefault();
    formLogin.hidden = true;
    formRegistro.hidden = false;
  });
  document.getElementById('ir-login').addEventListener('click', e => {
    e.preventDefault();
    formRegistro.hidden = true;
    formLogin.hidden = false;
  });

  formLogin.addEventListener('submit', async e => {
    e.preventDefault();
    const boton = formLogin.querySelector('button[type="submit"]');
    try {
      await conEspera(boton, 'Entrando...', () => entrar(
        document.getElementById('login-email').value,
        document.getElementById('login-password').value
      ));
    } catch (err) {
      mostrar(msg, err.message);
    }
  });

  formRegistro.addEventListener('submit', async e => {
    e.preventDefault();
    const boton = formRegistro.querySelector('button[type="submit"]');
    const datos = {
      nombre: document.getElementById('reg-nombre').value,
      email: document.getElementById('reg-email').value,
      password: document.getElementById('reg-password').value
    };
    try {
      await conEspera(boton, 'Creando...', async () => {
        await api('POST', '/auth/registro', datos);
        await entrar(datos.email, datos.password);
      });
    } catch (err) {
      mostrar(msg, err.message);
    }
  });
}

// ---------- Dashboard ----------

async function cargarNotas() {
  const lista = document.getElementById('lista-notas');
  const msg = document.getElementById('mensaje');
  const valor = id => document.getElementById(id).value.trim();
  const params = new URLSearchParams();

  if (valor('q')) params.set('q', valor('q'));
  if (valor('filtro-vis')) params.set('visibilidad', valor('filtro-vis'));
  if (valor('filtro-autor')) params.set('autor', valor('filtro-autor'));
  if (valor('filtro-desde')) params.set('desde', valor('filtro-desde'));
  if (valor('filtro-hasta')) params.set('hasta', valor('filtro-hasta'));
  if (valor('filtro-etiqueta')) params.set('etiqueta', valor('filtro-etiqueta'));
  params.set('orden', valor('filtro-orden') || 'recientes');

  try {
    const notas = await api('GET', '/notas/buscar?' + params.toString());
    const miId = localStorage.getItem('miId');

    lista.replaceChildren();
    msg.textContent = '';
    if (notas.length === 0) {
      lista.appendChild(crearEl('p', 'No hay notas con esos filtros.'));
      return;
    }

    notas.forEach(n => {
      const enlace = crearEl('a', n.titulo, 'tarjeta');
      enlace.href = 'editor.html?id=' + n._id;

      const dueno = n.autor === miId ? 'Mía' : 'De otra persona';
      const tipo = n.visibilidad === 'publica' ? 'Pública' : 'Privada';
      enlace.appendChild(crearEl('small', `${dueno} · ${tipo}`));

      if (n.etiquetas && n.etiquetas.length) {
        enlace.appendChild(crearEl('small', '#' + n.etiquetas.join(' #')));
      }
      if (n.total_calificaciones) {
        enlace.appendChild(crearEl('small', `${n.promedio.toFixed(1)} ★ (${n.total_calificaciones})`));
      }
      lista.appendChild(enlace);
    });
  } catch (err) {
    mostrar(msg, err.message);
  }
}

function iniciarDashboard() {
  if (!document.getElementById('lista-notas')) return;
  protegerPagina();

  document.getElementById('saludo').textContent = 'Hola, ' + localStorage.getItem('nombre');
  document.getElementById('btn-salir').addEventListener('click', cerrarSesion);
  document.getElementById('btn-nueva').addEventListener('click', () => {
    location.href = 'editor.html';
  });

  document.getElementById('form-buscar').addEventListener('submit', e => {
    e.preventDefault();
    cargarNotas();
  });

  document.querySelectorAll('#form-buscar select, #form-buscar input[type="date"]')
    .forEach(el => el.addEventListener('change', cargarNotas));

  cargarNotas();
}

// ---------- Editor ----------

async function iniciarEditor() {
  const form = document.getElementById('form-nota');
  if (!form) return;
  protegerPagina();

  const msg = document.getElementById('mensaje');
  const titulo = document.getElementById('titulo');
  const visibilidad = document.getElementById('visibilidad');
  const etiquetas = document.getElementById('etiquetas');
  const contenido = document.getElementById('contenido');
  const btnGuardar = document.getElementById('btn-guardar');
  const btnBorrar = document.getElementById('btn-borrar');
  const seccionCompartir = document.getElementById('seccion-compartir');
  const id = new URLSearchParams(location.search).get('id');

  if (id) {
    try {
      const nota = await api('GET', '/notas/' + id);
      titulo.value = nota.titulo;
      visibilidad.value = nota.visibilidad;
      etiquetas.value = nota.etiquetas.join(', ');
      contenido.value = nota.contenido;

      if (nota.autor === localStorage.getItem('miId')) {
        btnBorrar.hidden = false;
        seccionCompartir.hidden = false;
      } else {
        [titulo, visibilidad, etiquetas, contenido].forEach(el => el.disabled = true);
        btnGuardar.hidden = true;
        mostrar(msg, 'Solo lectura: esta nota es de otra persona.');
      }
    } catch (err) {
      mostrar(msg, err.message);
      btnGuardar.disabled = true;
    }
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const body = {
      titulo: titulo.value,
      visibilidad: visibilidad.value,
      etiquetas: parsearEtiquetas(etiquetas.value),
      contenido: contenido.value
    };
    try {
      await conEspera(btnGuardar, 'Guardando...', async () => {
        if (id) {
          await api('PUT', '/notas/' + id, body);
          mostrar(msg, 'Guardado', true);
        } else {
          const nueva = await api('POST', '/notas', body);
          location.href = 'editor.html?id=' + nueva._id;
        }
      });
    } catch (err) {
      mostrar(msg, err.message);
    }
  });

  btnBorrar.addEventListener('click', async () => {
    if (!confirm('¿Borrar esta nota?')) return;
    try {
      await api('DELETE', '/notas/' + id);
      location.href = 'dashboard.html';
    } catch (err) {
      mostrar(msg, err.message);
    }
  });

  document.getElementById('form-compartir').addEventListener('submit', async e => {
    e.preventDefault();
    const boton = e.target.querySelector('button[type="submit"]');
    const email = document.getElementById('email-compartir').value;
    try {
      await conEspera(boton, 'Compartiendo...', () =>
        api('POST', `/notas/${id}/compartir`, { email })
      );
      mostrar(msg, 'Nota compartida con ' + email, true);
      e.target.reset();
    } catch (err) {
      mostrar(msg, err.message);
    }
  });
}

// ---------- Arranque ----------

document.addEventListener('DOMContentLoaded', () => {
  iniciarLogin();
  iniciarDashboard();
  iniciarEditor();
});
