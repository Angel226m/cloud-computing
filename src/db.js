const sql = require('mssql');

const connectionString =
  process.env.DefaultConnection || process.env.SQLAZURECONNSTR_DefaultConnection;

let poolPromise;

function getPool() {
  if (!connectionString) {
    return Promise.reject(new Error('Falta la cadena de conexión DefaultConnection'));
  }
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(connectionString)
      .connect()
      .catch(error => {
        poolPromise = null;
        throw error;
      });
  }
  return poolPromise;
}

const SCHEMA = `
IF OBJECT_ID(N'dbo.pacientes', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.pacientes (
    id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    nombre NVARCHAR(120) NOT NULL,
    dni NVARCHAR(12) NOT NULL,
    fechaNacimiento DATE NOT NULL,
    telefono NVARCHAR(40) NOT NULL CONSTRAINT DF_pacientes_telefono DEFAULT (N''),
    email NVARCHAR(160) NOT NULL CONSTRAINT DF_pacientes_email DEFAULT (N''),
    creadoEn DATETIME2 NOT NULL CONSTRAINT DF_pacientes_creado DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT UQ_pacientes_dni UNIQUE (dni)
  );
END;

IF OBJECT_ID(N'dbo.citas', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.citas (
    id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    pacienteId INT NOT NULL,
    fechaCita DATETIME2 NOT NULL,
    motivo NVARCHAR(200) NOT NULL,
    medico NVARCHAR(120) NOT NULL CONSTRAINT DF_citas_medico DEFAULT (N''),
    estado NVARCHAR(20) NOT NULL CONSTRAINT DF_citas_estado DEFAULT (N'programada'),
    creadoEn DATETIME2 NOT NULL CONSTRAINT DF_citas_creado DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT FK_citas_pacientes FOREIGN KEY (pacienteId) REFERENCES dbo.pacientes(id) ON DELETE CASCADE
  );
  CREATE INDEX IX_citas_paciente ON dbo.citas(pacienteId);
  CREATE INDEX IX_citas_fecha ON dbo.citas(fechaCita);
END;

IF OBJECT_ID(N'dbo.atenciones', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.atenciones (
    id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    citaId INT NOT NULL,
    diagnostico NVARCHAR(300) NOT NULL,
    tratamiento NVARCHAR(300) NOT NULL CONSTRAINT DF_atenciones_tratamiento DEFAULT (N''),
    observaciones NVARCHAR(1000) NOT NULL CONSTRAINT DF_atenciones_observaciones DEFAULT (N''),
    fechaAtencion DATETIME2 NOT NULL CONSTRAINT DF_atenciones_fecha DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT FK_atenciones_citas FOREIGN KEY (citaId) REFERENCES dbo.citas(id) ON DELETE CASCADE
  );
  CREATE INDEX IX_atenciones_cita ON dbo.atenciones(citaId);
END;
`;

async function initialize() {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const pool = await getPool();
      await pool.request().query(SCHEMA);
      return;
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  throw lastError;
}

module.exports = { getPool, initialize, sql };
