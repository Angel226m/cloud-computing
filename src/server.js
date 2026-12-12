const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const { getPool, initialize, sql } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Servir frontend estático (HTML, CSS, JS)
app.use(express.static(path.join(__dirname, 'frontend')));

// Catch-all para rutas SPA (devuelve index.html para rutas no-API)
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, 'frontend', 'index.html'));
});

// --- Validación de DNI (formato chileno: 7-8 dígitos + verificador) ---
function validarDNI(dni) {
  if (!dni || typeof dni !== 'string') return false;
  const limpio = dni.replace(/[^0-9kK]/g, '');
  return /^\d{7,8}[0-9kK]$/.test(limpio);
}

// --- Validación de fecha ---
function esFechaValida(fecha) {
  if (!fecha) return false;
  const d = new Date(fecha);
  return !isNaN(d.getTime());
}

function esFechaPasada(fecha) {
  if (!esFechaValida(fecha)) return false;
  return new Date(fecha) < new Date();
}

function esFechaFutura(fecha) {
  if (!esFechaValida(fecha)) return false;
  return new Date(fecha) > new Date();
}

// datetime-local envía YYYY-MM-DDTHH:mm; SQL Server espera segundos para el estilo ISO
function normalizarFechaHora(fecha) {
  const texto = String(fecha).trim();
  return texto.length === 16 ? `${texto}:00` : texto;
}

// --- Salud (usada por el health check de App Service) ---
app.get('/api/health', async (_req, res) => {
  try {
    const pool = await getPool();
    await pool.request().query('SELECT 1 AS ok');
    res.json({ status: 'ok', database: 'connected' });
  } catch {
    res.status(503).json({ status: 'error', database: 'unavailable' });
  }
});

// --- Rutas: Pacientes ---

const PACIENTE_COLUMNS = `
  id,
  nombre,
  dni,
  CONVERT(varchar(10), fechaNacimiento, 23) AS fechaNacimiento,
  telefono,
  email,
  CONVERT(varchar(23), creadoEn, 126) AS creadoEn
`;

app.get('/api/pacientes', async (_req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(
      `SELECT ${PACIENTE_COLUMNS} FROM dbo.pacientes ORDER BY id DESC`
    );
    res.json(result.recordset);
  } catch (error) {
    next(error);
  }
});

app.post('/api/pacientes', async (req, res, next) => {
  const { nombre, dni, fechaNacimiento, telefono, email } = req.body;

  if (!nombre || !dni || !fechaNacimiento) {
    return res.status(400).json({ error: 'nombre, dni y fechaNacimiento son obligatorios' });
  }

  if (!validarDNI(dni)) {
    return res.status(400).json({ error: 'DNI inválido (formato: 12345678-9)' });
  }

  if (!esFechaPasada(fechaNacimiento)) {
    return res.status(400).json({ error: 'fechaNacimiento debe ser una fecha válida en el pasado' });
  }

  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('nombre', sql.NVarChar(120), nombre.trim())
      .input('dni', sql.NVarChar(12), dni.trim())
      .input('fechaNacimiento', sql.NVarChar(10), fechaNacimiento)
      .input('telefono', sql.NVarChar(40), (telefono || '').trim())
      .input('email', sql.NVarChar(160), (email || '').trim())
      .query(`
        INSERT INTO dbo.pacientes (nombre, dni, fechaNacimiento, telefono, email)
        OUTPUT
          INSERTED.id,
          INSERTED.nombre,
          INSERTED.dni,
          CONVERT(varchar(10), INSERTED.fechaNacimiento, 23) AS fechaNacimiento,
          INSERTED.telefono,
          INSERTED.email
        VALUES (@nombre, @dni, @fechaNacimiento, @telefono, @email)
      `);
    res.status(201).json(result.recordset[0]);
  } catch (error) {
    if (error.number === 2627 || error.number === 2601) {
      return res.status(409).json({ error: 'El DNI ya está registrado' });
    }
    next(error);
  }
});

app.delete('/api/pacientes/:id', async (req, res, next) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'id inválido' });
  }

  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .query('DELETE FROM dbo.pacientes WHERE id = @id');

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ error: 'Paciente no encontrado' });
    }
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// --- Rutas: Citas ---

const CITA_COLUMNS = `
  id,
  pacienteId,
  CONVERT(varchar(19), fechaCita, 126) AS fechaCita,
  motivo,
  medico,
  estado,
  CONVERT(varchar(23), creadoEn, 126) AS creadoEn
`;

app.get('/api/citas', async (_req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(
      `SELECT ${CITA_COLUMNS} FROM dbo.citas ORDER BY fechaCita`
    );
    res.json(result.recordset);
  } catch (error) {
    next(error);
  }
});

app.post('/api/citas', async (req, res, next) => {
  const { pacienteId, fechaCita, motivo, medico } = req.body;

  if (!pacienteId || !fechaCita || !motivo) {
    return res.status(400).json({ error: 'pacienteId, fechaCita y motivo son obligatorios' });
  }

  if (!esFechaFutura(fechaCita)) {
    return res.status(400).json({ error: 'fechaCita debe ser una fecha futura válida' });
  }

  try {
    const pool = await getPool();

    const paciente = await pool
      .request()
      .input('id', sql.Int, pacienteId)
      .query('SELECT 1 AS existe FROM dbo.pacientes WHERE id = @id');

    if (paciente.recordset.length === 0) {
      return res.status(404).json({ error: 'Paciente no encontrado' });
    }

    const result = await pool
      .request()
      .input('pacienteId', sql.Int, pacienteId)
      .input('fechaCita', sql.NVarChar(19), normalizarFechaHora(fechaCita))
      .input('motivo', sql.NVarChar(200), motivo.trim())
      .input('medico', sql.NVarChar(120), (medico || '').trim())
      .query(`
        INSERT INTO dbo.citas (pacienteId, fechaCita, motivo, medico)
        OUTPUT
          INSERTED.id,
          INSERTED.pacienteId,
          CONVERT(varchar(19), INSERTED.fechaCita, 126) AS fechaCita,
          INSERTED.motivo,
          INSERTED.medico,
          INSERTED.estado
        VALUES (@pacienteId, @fechaCita, @motivo, @medico)
      `);
    res.status(201).json(result.recordset[0]);
  } catch (error) {
    next(error);
  }
});

app.delete('/api/citas/:id', async (req, res, next) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'id inválido' });
  }

  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .query('DELETE FROM dbo.citas WHERE id = @id');

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ error: 'Cita no encontrada' });
    }
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// --- Rutas: Atenciones ---

const ATENCION_COLUMNS = `
  id,
  citaId,
  diagnostico,
  tratamiento,
  observaciones,
  CONVERT(varchar(19), fechaAtencion, 126) AS fechaAtencion
`;

app.get('/api/atenciones', async (_req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(
      `SELECT ${ATENCION_COLUMNS} FROM dbo.atenciones ORDER BY fechaAtencion DESC`
    );
    res.json(result.recordset);
  } catch (error) {
    next(error);
  }
});

app.post('/api/atenciones', async (req, res, next) => {
  const { citaId, diagnostico, tratamiento, observaciones } = req.body;

  if (!citaId || !diagnostico) {
    return res.status(400).json({ error: 'citaId y diagnostico son obligatorios' });
  }

  try {
    const pool = await getPool();

    const cita = await pool
      .request()
      .input('id', sql.Int, citaId)
      .query('SELECT 1 AS existe FROM dbo.citas WHERE id = @id');

    if (cita.recordset.length === 0) {
      return res.status(404).json({ error: 'Cita no encontrada' });
    }

    const result = await pool
      .request()
      .input('citaId', sql.Int, citaId)
      .input('diagnostico', sql.NVarChar(300), diagnostico.trim())
      .input('tratamiento', sql.NVarChar(300), (tratamiento || '').trim())
      .input('observaciones', sql.NVarChar(1000), (observaciones || '').trim())
      .query(`
        INSERT INTO dbo.atenciones (citaId, diagnostico, tratamiento, observaciones)
        OUTPUT
          INSERTED.id,
          INSERTED.citaId,
          INSERTED.diagnostico,
          INSERTED.tratamiento,
          INSERTED.observaciones,
          CONVERT(varchar(19), INSERTED.fechaAtencion, 126) AS fechaAtencion
        VALUES (@citaId, @diagnostico, @tratamiento, @observaciones)
      `);
    res.status(201).json(result.recordset[0]);
  } catch (error) {
    next(error);
  }
});

// --- Middleware de error global (después de las rutas) ---
app.use((err, req, res, next) => {
  console.error(err.message);
  res.status(500).json({ error: 'Error interno del servidor' });
});

initialize()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`API Centro de Salud San Gabriel escuchando en puerto ${PORT}`);
    });
  })
  .catch(error => {
    console.error('No se pudo inicializar la base de datos:', error.message);
    process.exit(1);
  });

module.exports = app;
