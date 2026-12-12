# Capturas del proyecto

## Capturas de la aplicación (ya incluidas)

| Archivo | Contenido |
|---|---|
| `app-panel-pacientes.png` | Panel principal con lista y ficha |
| `app-ficha-paciente.png` | Detalle de paciente |
| `app-formulario-paciente.png` | Alta de paciente |
| `app-agenda-citas.png` | Agenda |
| `app-formulario-cita.png` | Formulario de cita |
| `app-historial-atenciones.png` | Historial de atenciones |
| `app-panel-movil.png` | Vista móvil 390 × 844 |
| `api-respuesta-pacientes.png` | JSON de `/api/pacientes` |
| `github-actions-exitoso.png` | Pipeline en verde |

## Capturas del portal que debe tomar el usuario

Guardar en esta misma carpeta con estos nombres exactos:

| Archivo | Qué debe mostrar | Dónde |
|---|---|---|
| `portal-grupo-recursos.png` | Lista de recursos y etiquetas `proyecto=sangabriel`, `entorno=prod` | Resource Group `sangabriel-rg-prod` |
| `portal-app-service.png` | Estado Running y URL | App Service `sangabriel-api` → Overview |
| `portal-app-service-config.png` | HTTPS Only, TLS 1.2, HTTP/2, AlwaysOn y health check `/api/health` | App Service → Configuration → General settings |
| `portal-sql.png` | Base Online, tier Basic y retención PITR de 7 días | SQL Database `sangabriel-db` → Overview / Backups |
| `portal-storage.png` | Contenedor `historias-clinicas`, TLS 1.2 y soft delete 7 días | Storage `sangabrielstorage` → Containers / Data protection |
| `portal-costos.png` | Presupuesto `sangabriel-presupuesto-mensual` con alertas | Cost Management → Budgets |

**No capturar:** Connection strings, Access keys, Export template, correos personales ni datos de facturación.
