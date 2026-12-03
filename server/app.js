require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');

if (!process.env.MONGO_URI) {
  console.error('Falta MONGO_URI en el archivo .env');
  process.exit(1);
}
if (!process.env.JWT_SECRET) {
  console.error('Falta JWT_SECRET en el archivo .env');
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, '..', 'public');

app.use(express.json({ limit: '1mb' }));
app.use(express.static(PUBLIC));

mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 })
  .then(() => console.log('Conectado a MongoDB'))
  .catch(err => {
    console.error('Error de Mongo:', err.message);
    process.exit(1);
  });

app.get('/', (req, res) => res.sendFile(path.join(PUBLIC, 'login.html')));
app.get('/api/salud', (req, res) => res.json({ ok: true }));

app.use('/api/auth', require('./rutas-auth'));
app.use('/api/notas', require('./rutas-notas'));
app.use('/api/publicas', require('./rutas-publicas'));

// Siempre responde JSON, también cuando el body es muy grande
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'La nota es demasiado grande' });
  }
  console.error('Error no controlado:', err);
  res.status(err.status || 500).json({ error: 'Error del servidor' });
});

app.listen(PORT, () => console.log(`Servidor en http://localhost:${PORT}`));
