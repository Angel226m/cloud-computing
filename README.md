# Centro de Salud San Gabriel

Aplicación web para registrar pacientes, agendar citas y llevar el historial de atenciones de un centro de salud. Backend y frontend se sirven desde la misma Azure App Service; los datos se persisten en Azure SQL Database.

- **Aplicación en vivo:** <https://sangabriel-api-ajgt.azurewebsites.net/>
- **Informe técnico:** [`docs/informe-tecnico.md`](docs/informe-tecnico.md)
- **Arquitectura:** [`docs/diagrama-arquitectura.md`](docs/diagrama-arquitectura.md)
- **CI/CD:** [`docs/ci-cd.md`](docs/ci-cd.md)

## Arquitectura real

| Componente | Servicio | Estado |
|---|---|---|
| Frontend + API | App Service Linux B1, contenedor | Desplegado |
| Base de datos | Azure SQL Database Basic | Pacientes, citas y atenciones |
| Archivos clínicos | Blob Storage + Managed Identity | Provisionado; sin endpoints de archivos |
| Autenticación de usuarios | Entra ID | Pendiente; la app es pública |
| Escalabilidad | Escalado manual B1 | Verificado 1 → 2 → 1 |
| Respaldo | SQL PITR 7 días + Blob soft delete 7 días | Configurado |

## Estructura

```text
src/          API Express, acceso a SQL y frontend estático
infra/        Scripts de Azure CLI por fase
docs/         Informe, arquitectura, CI/CD y capturas
.github/      Pipeline de build y despliegue
```

## Ejecución local

Requiere Node.js 18 o superior (probado con Node 24) y una base SQL accesible.

```bash
cd src
npm install
# Definir la cadena de conexión en el entorno (no crear .env en el repo)
export DefaultConnection="Server=...;Database=...;User Id=...;Password=...;"
npm start
```

La aplicación queda en `http://localhost:3000`. Sin `DefaultConnection`, la API termina con error al no poder inicializar el esquema.

## Endpoints

| Método | Ruta |
|---|---|
| GET | `/api/health` |
| GET / POST | `/api/pacientes` |
| DELETE | `/api/pacientes/:id` |
| GET / POST | `/api/citas` |
| DELETE | `/api/citas/:id` |
| GET / POST | `/api/atenciones` |

El esquema se crea automáticamente al arrancar (`src/db.js`), con claves foráneas en cascada y DNI único.

## Despliegue

Un push a `main` dispara `.github/workflows/deploy.yml`: construye la imagen con el SHA del commit, la publica en `sangabrielacr.azurecr.io` y actualiza App Service. Los secretos del pipeline se configuran en GitHub, nunca en el repositorio.

## Límites conocidos

- Sin autenticación de usuarios: no apta para datos clínicos reales.
- Sin endpoints para subir o descargar historias clínicas.
- SQL con firewall para servicios de Azure; falta private endpoint.
- ACR con usuario administrador; migrar a OIDC.
- Sin autoscale: el plan B1 no lo soporta.
