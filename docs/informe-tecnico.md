# Informe Técnico — Centro de Salud San Gabriel

**Análisis, arquitectura, implementación y conclusiones**

| | |
|---|---|
| Fecha | 11 de diciembre de 2026 |
| Repositorio | <https://github.com/Lasa-lasagna/health-center-cloud-azure> |
| Aplicación desplegada | <https://sangabriel-api.azurewebsites.net> |
| Suscripción | Azure for Students |
| Región | Brazil South (`brazilsouth`) |
| Grupo de recursos | `sangabriel-rg-prod` |

---

## Resumen ejecutivo

Se implementó una aplicación web para el registro de pacientes, la gestión de citas y el historial de atenciones del Centro de Salud San Gabriel. La solución corre en **Azure App Service** (contenedor Linux, plan B1), persiste los datos en **Azure SQL Database** (Basic) y mantiene un storage de archivos clínicos con **Managed Identity** y RBAC. El despliegue es automático desde GitHub Actions hacia Azure Container Registry y App Service.

Resultados verificados al 11 de diciembre de 2026:

- API y frontend disponibles por HTTPS en `https://sangabriel-api.azurewebsites.net`.
- CRUD de pacientes, citas y atenciones contra Azure SQL, con claves foráneas en cascada.
- Persistencia comprobada tras reiniciar el App Service.
- Suite E2E de interfaz: **20 de 20 comprobaciones aprobadas** contra producción.
- Configuración de seguridad y disponibilidad: HTTPS obligatorio, TLS 1.2, HTTP/2, FTPS deshabilitado, AlwaysOn y health check en `/api/health`.
- Respaldos: SQL PITR con 7 días de retención y backup geo-redundante; Blob soft delete de 7 días.
- Escalado manual verificado de 1 a 2 workers y vuelta a 1, sin interrupción del health check.
- Costo estimado: **USD 25,6 al mes**, con presupuesto de USD 40 y alertas al 80 % y 100 %.

**Nivel de madurez:** prototipo funcional y demostrable. No está habilitado para datos clínicos reales porque la aplicación no tiene autenticación de usuarios ni auditoría, y el storage de archivos aún no está integrado con la API. Estas brechas se detallan en la sección 10.

---

## 1. Análisis del problema

El caso plantea seis necesidades concretas. La tabla siguiente las relaciona con el servicio de Azure elegido y con el estado real de implementación.

| Necesidad | Servicio / mecanismo | Estado |
|---|---|---|
| Registrar y consultar pacientes, citas y atenciones | API REST en App Service + frontend estático | Implementado y en producción |
| Base de datos relacional para información clínica | Azure SQL Database Basic | Implementado; CRUD y persistencia verificados |
| Almacenar archivos de historias clínicas | Azure Blob Storage + contenedor `historias-clinicas` | Provisionado; sin endpoints de carga/descarga |
| Controlar el acceso del personal | Microsoft Entra ID | No implementado; documentado como trabajo futuro |
| Acceso sin secretos a los archivos | Managed Identity + RBAC | Implementado para storage; la API aún no lo usa |
| Disponibilidad, respaldo y recuperación | AlwaysOn, health check, SQL PITR, Blob soft delete | Configurado y verificado |
| Escalabilidad | Escalado manual del App Service Plan | Verificado 1 → 2 → 1; autoscale no disponible en B1 |
| Control de costos | Presupuesto mensual + etiquetas | Implementado |

### 1.1 Supuestos del análisis

- Un solo centro de salud, con bajo tráfico (decenas de usuarios y miles de registros, no millones).
- Presupuesto acotado de estudiante; se prioriza costo bajo sobre redundancia geográfica.
- Los datos usados en la demostración son ficticios. No se cargaron datos reales de pacientes.
- La aplicación debe ser demostrable en un video y quedar reproducible desde el repositorio.

### 1.2 Alcance

El alcance implementado cubre el núcleo operativo: pacientes, agenda de citas y registro de atenciones. Quedan fuera del alcance actual la autenticación de usuarios, la subida de archivos clínicos, la facturación, la interoperabilidad con sistemas externos y el cumplimiento formal de normativa de datos de salud.

---

## 2. Dominio conceptual de Cloud Computing

### 2.1 PaaS en lugar de IaaS

Se eligió **Platform as a Service** porque el problema es una aplicación web con una base de datos relacional, no la operación de servidores.

| Criterio | IaaS (VM + SQL en VM) | PaaS (App Service + Azure SQL) |
|---|---|---|
| Gestión del sistema operativo | A cargo del equipo | A cargo de Azure |
| Parches de seguridad | Manuales | Gestionados por la plataforma |
| Escalado | Configurar balanceador y máquinas | Cambio de worker o regla de autoscale |
| Backups de base de datos | Diseñar y operar | PITR automático |
| Costo operativo | Alto en tiempo | Bajo; se paga por el servicio |
| Control | Total | Limitado a la configuración del servicio |

Para un centro de salud pequeño, el tiempo del equipo debe invertirse en la aplicación y en la protección de los datos, no en administrar un sistema operativo. Por eso se descartó IaaS.

### 2.2 Servicios elegidos

- **App Service Linux con contenedor:** permite empaquetar backend y frontend en una sola imagen, servir ambos desde el mismo origen y desplegar de forma reproducible.
- **Azure SQL Database:** el dominio tiene relaciones claras (paciente → citas → atenciones) y se beneficia de transacciones, claves foráneas, restricciones de unicidad y consultas SQL.
- **Blob Storage:** almacenamiento de objetos adecuado para archivos clínicos, con soft delete y acceso privado.
- **Managed Identity + RBAC:** evita guardar credenciales de storage en el código o en variables de entorno.
- **GitHub Actions + ACR:** automatiza la construcción y el despliegue con una imagen identificada por el SHA del commit.

### 2.3 Región

Se usó **Brazil South** porque es la región disponible en la suscripción utilizada y mantiene los datos en Sudamérica. La alternativa es **Chile Central**, que reduciría la latencia para usuarios chilenos; no se migró para no reabrir la provisión completa dentro del plazo del proyecto. La región es un parámetro de despliegue y puede cambiarse sin modificar el código.

### 2.4 Alternativas descartadas

| Alternativa | Motivo de descarte |
|---|---|
| Máquinas virtuales con SQL Server instalado | Mayor costo operativo y de administración |
| Azure Cosmos DB | El modelo es relacional; Cosmos DB agrega complejidad y costo innecesarios |
| Table Storage | Sin claves foráneas ni consultas relacionales |
| Static Web Apps + Function App | Más piezas móviles; el frontend y la API se sirven bien desde App Service |
| Autoscale en App Service | El plan B1 no lo soporta; exigiría subir a Standard o superior |

---

## 3. Diseño de arquitectura

El diagrama completo, con inventario de recursos y modelo de datos, está en [`docs/diagrama-arquitectura.md`](diagrama-arquitectura.md).

```mermaid
flowchart TB
    NAV["Navegador<br/>médicos y personal"] -->|HTTPS| APP

    subgraph RG["sangabriel-rg-prod · Brazil South"]
        APP["sangabriel-api<br/>App Service Linux B1<br/>Node.js + frontend<br/>AlwaysOn · health check"]
        SQLDB["sangabriel-db<br/>Azure SQL Basic<br/>pacientes · citas · atenciones"]
        ST["sangabrielstorage<br/>StorageV2 · LRS<br/>TLS 1.2 · privado"]
        MI["Managed Identity"] --> RBAC["Storage Blob<br/>Data Contributor"] --> ST
        ACR["sangabrielacr<br/>ACR Basic"]
        BUD["Presupuesto<br/>USD 40/mes"]
    end

    APP -->|"TDS 1433"| SQLDB
    APP -.->|"permisos listos<br/>sin endpoints aún"| ST
    ACR -->|imagen SHA| APP
    RG -.->|consumo| BUD
```

### 3.1 Componentes

| Componente | Función | Configuración verificada |
|---|---|---|
| `sangabriel-api` | Sirve frontend y API REST | Linux container, B1, 1 worker, AlwaysOn, HTTPS only, TLS 1.2, HTTP/2, FTPS deshabilitado |
| `sangabriel-db` | Persistencia relacional | Basic, 2 GB, Online, PITR 7 días, backup geo-redundante |
| `sangabriel-sql-srv` | Servidor SQL lógico | Firewall con regla `AllowAzureServices` |
| `sangabrielstorage` | Archivos clínicos | StorageV2, Standard_LRS, TLS 1.2, sin acceso público |
| `historias-clinicas` | Contenedor de blobs | Soft delete 7 días; actualmente vacío |
| Managed Identity | Identidad de la App Service | Rol `Storage Blob Data Contributor` sobre el storage |
| `sangabrielacr` | Registro de imágenes | Basic; admin habilitado para el pipeline |
| `sangabriel-presupuesto-mensual` | Control de costos | USD 40/mes; alertas al 80 % (real) y 100 % (pronosticado) |

### 3.2 Flujo de datos

1. El navegador descarga el frontend desde la misma App Service que expone la API.
2. El frontend consume `/api/pacientes`, `/api/citas` y `/api/atenciones` por HTTPS.
3. Express valida los datos y ejecuta consultas parametrizadas contra Azure SQL.
4. La base aplica integridad referencial: al borrar un paciente se eliminan sus citas y atenciones.
5. App Service consulta `/api/health`; el endpoint ejecuta `SELECT 1` y responde `503` si SQL no está disponible.
6. GitHub Actions construye la imagen, la publica en ACR y actualiza el contenedor.

### 3.3 Modelo de datos

Tres tablas con claves foráneas en cascada:

- `pacientes`: `id`, `nombre`, `dni` único, `fechaNacimiento`, `telefono`, `email`, `creadoEn`.
- `citas`: `id`, `pacienteId`, `fechaCita`, `motivo`, `medico`, `estado`, `creadoEn`.
- `atenciones`: `id`, `citaId`, `diagnostico`, `tratamiento`, `observaciones`, `fechaAtencion`.

El esquema se crea al iniciar la API con `IF OBJECT_ID(...) IS NULL`, por lo que el despliegue no requiere ejecutar migraciones manuales. Incluye `UNIQUE(dni)` e índices por paciente y fecha de cita.

---

## 4. Implementación y configuraciones

### 4.1 Estructura del repositorio

```text
src/
  server.js          API Express y servido del frontend
  db.js              pool mssql, esquema e inicialización con reintentos
  Dockerfile         imagen node:24-alpine
  frontend/          HTML, CSS y módulos JS
.github/workflows/   pipeline de build y deploy
docs/                informe, diagrama, CI/CD y capturas
infra/               scripts de Azure CLI por fase
```

### 4.2 Backend

- **Node.js 24 + Express + `mssql`.** La imagen parte de `node:24-alpine` y ejecuta `node server.js`.
- **Consultas parametrizadas:** todos los valores ingresados por el usuario se envían como parámetros (`sql.NVarChar`, `sql.Int`), no por concatenación.
- **Validaciones:** nombre, DNI y fecha de nacimiento obligatorios; DNI chileno con 7 u 8 dígitos y verificador; fecha de nacimiento en el pasado; cita en el futuro; paciente y cita existentes antes de crear registros dependientes.
- **Errores:** `400` para datos inválidos, `404` para recurso inexistente, `409` para DNI duplicado y `500` genérico para fallos no controlados. Los errores SQL se registran en el servidor, no se exponen al cliente.
- **Fechas:** se almacenan como `DATETIME2` y se devuelven como texto ISO (`CONVERT(..., 126)`) para conservar la hora local del centro de salud sin desplazamientos de zona horaria. Es una decisión deliberada para esta demo; un sistema multipaís debería usar `DATETIMEOFFSET`.
- **Salud:** `/api/health` consulta la base y responde `{ status: "ok", database: "connected" }`.
- **Arranque:** si la base no responde tras tres intentos, el proceso termina con error para no quedar en un estado aparentemente sano.

### 4.3 Frontend

- Aplicación de una sola página servida por Express, sin Static Web Apps ni CORS adicional.
- Interfaz master-detail: lista de pacientes, ficha con citas próximas y acciones de agendar, atender y eliminar.
- Selección de paciente por nombre en el formulario de cita, con DNI como desambiguador.
- Catálogos cerrados de médicos y motivos, definidos en `src/frontend/js/store.js`.
- Diálogos nativos (`<dialog>`), mensajes de estado y diseño responsive; se verificó en escritorio y en 390 × 844 px.

### 4.4 Endpoints

| Método | Ruta | Función |
|---|---|---|
| GET | `/api/health` | Estado de la API y de SQL |
| GET | `/api/pacientes` | Listar pacientes |
| POST | `/api/pacientes` | Crear paciente |
| DELETE | `/api/pacientes/:id` | Eliminar paciente y sus registros en cascada |
| GET | `/api/citas` | Listar citas |
| POST | `/api/citas` | Agendar cita |
| DELETE | `/api/citas/:id` | Eliminar cita |
| GET | `/api/atenciones` | Listar atenciones |
| POST | `/api/atenciones` | Registrar atención |

No se implementaron `PUT/PATCH`: la demo no requiere edición y agregarla sin una bitácora de cambios sería riesgoso para datos clínicos.

### 4.5 Configuración verificada en Azure

| Elemento | Valor verificado |
|---|---|
| Estado de App Service | Running |
| Imagen | `sangabrielacr.azurecr.io/sangabriel-api:<SHA del commit>` |
| HTTPS only | `true`; HTTP responde `301` hacia HTTPS |
| TLS mínimo | `1.2` |
| HTTP/2 | Habilitado |
| FTPS | Deshabilitado |
| AlwaysOn | `true` |
| Health check | `/api/health` |
| Workers | 1 (B1) |
| SQL Database | Basic, Online, 2 GB |
| Retención PITR | 7 días |
| Backup storage | Geo-redundante |
| Storage TLS | `TLS1_2` |
| Acceso público a blobs | Deshabilitado |
| Soft delete | 7 días |
| Managed Identity | Rol `Storage Blob Data Contributor` sobre `sangabrielstorage` |
| Etiquetas | `proyecto=sangabriel`, `entorno=prod` en los recursos principales |
| Presupuesto | USD 40/mes, alertas 80 % real y 100 % pronosticado |

Las cadenas de conexión y contraseñas no se imprimen en este informe ni se guardan en el repositorio. La contraseña del administrador SQL fue rotada durante el cierre de configuración y la cadena de conexión de App Service se actualizó en el mismo cambio.

---

## 5. Pruebas y demostración funcional

### 5.1 Pruebas locales contra Azure SQL

Con una regla de firewall temporal para la IP de desarrollo se ejecutaron pruebas directas contra la base real:

- `/api/health` devolvió `database: connected`.
- Alta de paciente, cita y atención con fechas y acentos correctos.
- Listado de los tres recursos y verificación de los registros creados.
- Borrado de paciente con eliminación en cascada de su cita y atención.
- Limpieza total de los datos de prueba y eliminación de la regla temporal de firewall.

### 5.2 Suite E2E en producción

Se ejecutó una suite automatizada sobre la aplicación desplegada, con navegador headless y CDP. Resultado: **20/20 comprobaciones aprobadas**.

| Grupo | Comprobaciones |
|---|---|
| Carga y conectividad | Shell, estado de API, paciente semilla, master-detail |
| Drawers | Apertura/cierre de paciente, apertura de cita, preselección de paciente |
| Catálogos | Motivos y médicos cargados |
| Alta de paciente | Creación por formulario y toast de confirmación |
| Agenda | Creación de cita y vista de agenda |
| Atención | Apertura desde cita, preselección, creación y visibilidad en historial |
| Búsqueda | Estado sin resultados |
| Borrado | Eliminación del paciente de prueba |

La suite crea y elimina sus propios registros; no deja datos de prueba en producción.

### 5.3 Persistencia y escalado

- Se reinició el App Service con `az webapp restart` y los pacientes y registros asociados siguieron disponibles.
- Se cambió el plan de 1 a 2 workers: el health check siguió respondiendo `200` y la base permaneció conectada. Luego se volvió a 1 worker.
- El tráfico HTTP sin cifrar responde `301` hacia HTTPS.
- El pipeline de GitHub Actions del commit `92cf3d4` terminó en verde: jobs `build-backend` y `deploy`.

### 5.4 Evidencias de la aplicación

| | |
|---|---|
| **Panel de pacientes**<br/>![Panel de pacientes](capturas/app-panel-pacientes.png) | **Ficha de paciente**<br/>![Ficha de paciente](capturas/app-ficha-paciente.png) |
| **Formulario de paciente**<br/>![Formulario de paciente](capturas/app-formulario-paciente.png) | **Agenda de citas**<br/>![Agenda de citas](capturas/app-agenda-citas.png) |
| **Formulario de cita**<br/>![Formulario de cita](capturas/app-formulario-cita.png) | **Historial de atenciones**<br/>![Historial de atenciones](capturas/app-historial-atenciones.png) |
| **Vista móvil (390 × 844)**<br/>![Panel móvil](capturas/app-panel-movil.png) | **Respuesta JSON de la API**<br/>![API de pacientes](capturas/api-respuesta-pacientes.png) |

![Pipeline de GitHub Actions exitoso](capturas/github-actions-exitoso.png)

*Figura: ejecución exitosa del pipeline `build-backend` + `deploy` del commit `92cf3d4`.*

### 5.5 Capturas del portal pendientes

El informe se complementa con capturas auténticas de Azure Portal, que deben guardarse en `docs/capturas/` con estos nombres:

| Archivo | Qué debe mostrar |
|---|---|
| `portal-grupo-recursos.png` | Lista de recursos de `sangabriel-rg-prod` y sus etiquetas |
| `portal-app-service.png` | Vista general de `sangabriel-api` en estado Running |
| `portal-app-service-config.png` | AlwaysOn, HTTPS Only, TLS 1.2, HTTP/2 y health check |
| `portal-sql.png` | Base `sangabriel-db` Online, tier Basic y retención PITR |
| `portal-storage.png` | Storage, contenedor `historias-clinicas`, TLS y soft delete |
| `portal-costos.png` | Presupuesto `sangabriel-presupuesto-mensual` y consumo |

No se incluyen capturas de llaves, contraseñas ni cadenas de conexión.

---

## 6. Disponibilidad, escalabilidad y recuperación

### 6.1 Disponibilidad

- **AlwaysOn** mantiene el contenedor activo y evita el arranque en frío.
- **Health check** en `/api/health`: si SQL no responde, App Service retira la instancia de rotación.
- **HTTPS obligatorio** y TLS 1.2 reducen el riesgo de exposición en tránsito.
- **Métricas de plataforma** de App Service y SQL están disponibles en Azure Monitor.

No se configuraron alertas de disponibilidad ni Application Insights. Es una brecha de observabilidad, no de funcionamiento.

### 6.2 Escalabilidad

El plan **B1 no soporta autoscale**; Azure exige Standard o superior para reglas automáticas. Se mantuvo B1 por costo y se verificó el escalado manual:

1. Cambio de 1 a 2 workers.
2. Health check y API respondiendo con normalidad.
3. Vuelta a 1 worker.

Si el tráfico creciera, la ruta es subir a S1 y crear reglas por CPU (por ejemplo, escalar out sobre 70 % y scale in bajo 30 %, con mínimo 1 y máximo 3). No se dejó una regla inactiva ni se documentó un autoscale inexistente.

### 6.3 Respaldos y recuperación

| Mecanismo | Configuración | Verificación |
|---|---|---|
| SQL PITR | 7 días | Retención consultada en la base |
| Backup SQL | Geo-redundante | Redundancia consultada |
| LTR | No configurado | Retención semanal/mensual/anual en 0 |
| Blob soft delete | 7 días | Política habilitada |
| Redundancia de storage | LRS (una región) | Consultada |

**Prueba pendiente:** no se ejecutó una restauración PITR completa para no crear una base adicional con costo. La configuración está verificada, pero un plan de recuperación serio debe incluir un ensayo de restauración y medir el RTO/RPO real.

### 6.4 Continuidad

La arquitectura es de una sola región. No hay failover automático ni réplica activa. Para un centro de salud real se debería evaluar:

- SQL geo-réplica o grupo de failover.
- Storage RA-GRS o GZRS.
- App Service redundante en otra región con Traffic Manager o Front Door.
- Ensayos periódicos de restauración.

Estas mejoras aumentan el costo y no se justifican para la demo académica.

---

## 7. Seguridad, redes y gestión de datos

### 7.1 Medidas implementadas

- **HTTPS only:** HTTP devuelve `301` a HTTPS.
- **TLS 1.2 mínimo** en App Service y storage.
- **HTTP/2** habilitado.
- **FTPS deshabilitado:** el despliegue usa ACR, no FTP.
- **Credenciales fuera del repositorio:** `.env` está en `.gitignore`; la cadena de conexión vive en la configuración de App Service, cifrada en reposo por la plataforma.
- **Contraseña SQL rotada** después de la puesta en marcha; no se documenta en el informe.
- **Managed Identity + RBAC:** la App Service tiene identidad propia y el rol `Storage Blob Data Contributor` sobre el storage. No hay claves de storage en el código.
- **Blob privado:** acceso público deshabilitado; el contenedor no permite lectura anónima.
- **Consultas parametrizadas** y validación de entrada para reducir inyección SQL y datos inválidos.
- **Datos ficticios** en la demo; no se usaron datos reales de pacientes.

### 7.2 Brechas y riesgos

| Brecha | Riesgo | Mitigación futura |
|---|---|---|
| Sin autenticación de usuarios | Cualquiera con la URL puede leer y modificar datos | Entra ID + Easy Auth, roles y auditoría |
| Firewall SQL `AllowAzureServices` | Permite conexiones desde cualquier servicio de Azure, no solo desde esta app | Private endpoint + VNet integration; deshabilitar acceso público |
| Sin Key Vault | La cadena de conexión se administra como app setting | Key Vault + referencia administrada; autenticación SQL con Managed Identity |
| ACR con usuario administrador | Credencial de larga duración para el pipeline | Federación OIDC de GitHub Actions |
| Sin WAF ni rate limiting | Exposición a abuso y fuerza bruta | Front Door/WAF y límites de peticiones |
| Sin bitácora de auditoría | No se puede reconstruir quién cambió un dato clínico | Tabla de auditoría y registro de eventos |
| Sin cifrado a nivel de columna | Datos sensibles protegidos solo por el cifrado de la plataforma | Always Encrypted o Data Classification según normativa |
| Sin alertas de seguridad | Incidentes detectados tarde | Microsoft Defender for Cloud y alertas |

### 7.3 Cumplimiento

La aplicación usa datos ficticios y no constituye un sistema clínico. Antes de operar con datos reales en Chile se debe evaluar el tratamiento de datos sensibles conforme a la Ley 19.628 y la normativa sanitaria aplicable, definir base de licitud, plazos de conservación, derechos de los titulares y un proceso de respuesta a incidentes. Este informe no constituye asesoría legal.

---

## 8. Costos y optimización

### 8.1 Estimación mensual

Precios consultados en la **Azure Retail Prices API** para Brazil South el 11 de diciembre de 2026, en USD, sin impuestos:

| Recurso | SKU | Precio unitario | Cálculo | Mensual |
|---|---|---|---|---:|
| App Service | B1 Linux | USD 0,02/hora | 0,02 × 730 h | 14,60 |
| Azure SQL Database | Basic (B DTU) | USD 0,1948/día | 0,1948 × 30,4 días | 5,92 |
| Container Registry | Basic | USD 0,1666/día | 0,1666 × 30,4 días | 5,07 |
| Storage | Standard_LRS Hot | USD 0,0326/GB-mes | < 1 GB | 0,03 |
| **Total estimado** | | | | **25,62** |

El total ronda los **USD 25,6 al mes**. No incluye IVA, transferencia de datos de salida ni posibles cargos por transacciones de storage. Los precios pueden variar; la estimación debe repetirse si cambia la región o el tier.

### 8.2 Control de costos

- Presupuesto mensual de **USD 40** sobre el grupo de recursos, con alertas al 80 % del gasto real y al 100 % del gasto pronosticado.
- Etiquetas `proyecto=sangabriel` y `entorno=prod` para atribuir consumo.
- Un solo worker y tiers Basic para el tráfico de la demo.
- Sin Application Insights, Log Analytics dedicado ni réplicas geográficas.
- Frontend servido desde la misma App Service, sin Static Web Apps.
- Storage LRS y contenedor vacío, sin costos relevantes de capacidad.

### 8.3 Optimizaciones posibles

| Acción | Ahorro / efecto | Costo de oportunidad |
|---|---|---|
| Detener la App Service fuera del horario de demo | Hasta ~65 % del costo de App Service | No hay acceso continuo |
| Bajar SQL a free tier si estuviera disponible | Elimina el cargo de SQL | Límites de almacenamiento y suspensión |
| Eliminar ACR si se despliega con `az webapp up` | USD 5/mes | Se pierde la imagen inmutable por SHA |
| Usar almacenamiento frío para archivos antiguos | Menor costo por GB | Mayor latencia de acceso |

No se aplicaron porque la consigna prioriza una demo disponible y reproducible, no el mínimo absoluto.

---

## 9. Pensamiento crítico y decisiones técnicas

| Decisión | Alternativa | Por qué se eligió | Contrapartida |
|---|---|---|---|
| App Service con contenedor | VM, Static Web Apps + Functions | Una sola imagen, mismo origen, despliegue simple | Menos control del sistema operativo |
| Azure SQL Basic | SQL Server en VM, Cosmos DB | Relaciones, integridad referencial, PITR incluido | Límite de 2 GB y 5 DTU |
| Esquema creado al arrancar | Migraciones formales | Menos pasos para la demo | No hay historial de migraciones; en producción se usaría Flyway/Prisma |
| Fechas como texto ISO | `DATETIMEOFFSET` | Evita desfases de hora local en la demo | No modela zonas horarias ni horario de verano |
| Blob privado + Managed Identity | SAS o claves de storage | Sin secretos en el código | Falta implementar los endpoints |
| Sin Entra ID en la demo | Easy Auth desde el inicio | No bloquea la automatización ni el video | La app no es apta para datos reales |
| B1 sin autoscale | Subir a S1 | Mantiene el costo bajo | Escalado manual; no hay elasticidad automática |
| Tags y presupuesto | Solo revisar la factura | Control proactivo y atribución | Requiere disciplina de etiquetado |
| ACR admin | OIDC federado | Menos configuración inicial | Credencial de larga duración |
| Sin Application Insights | Observabilidad completa | Evita costo y configuración | Diagnóstico limitado a logs y métricas de plataforma |

La decisión más importante es explícita: **se priorizó una demo funcional y de bajo costo sobre una arquitectura lista para producción sanitaria**. Presentar la app como sistema clínico real sería incorrecto; presentarla como prototipo con brechas identificadas es honesto y verificable.

---

## 10. Limitaciones y trabajo futuro

| Prioridad | Trabajo | Por qué |
|---|---|---|
| Alta | Autenticación y autorización con Entra ID | Sin esto no se puede proteger información clínica |
| Alta | Endpoints de archivos clínicos en Blob | El storage está provisionado pero sin uso funcional |
| Alta | Private endpoint para SQL y VNet integration | El firewall actual es amplio |
| Alta | Auditoría de accesos y cambios | Requisito para datos sensibles |
| Media | Key Vault y autenticación SQL con Managed Identity | Elimina la cadena de conexión con contraseña |
| Media | Alertas de disponibilidad y errores | Detecta caídas antes que el usuario |
| Media | Plan de restauración probado | La configuración existe; falta el ensayo |
| Media | Subir a S1 y autoscale | Elasticidad real ante demanda |
| Baja | OIDC en lugar de ACR admin | Reduce credenciales de larga duración |
| Baja | Migraciones versionadas y tests de API | Mantenibilidad |
| Baja | WAF, rate limiting y Defender for Cloud | Endurecimiento perimetral |

---

## 11. Conclusiones

El proyecto logró una aplicación funcional de punta a punta: frontend responsive, API REST, persistencia real en Azure SQL, despliegue automatizado y configuración de seguridad y respaldo verificable. La migración desde datos en memoria a SQL fue el cambio más relevante: permitió comprobar que la información sobrevive a reinicios y que la integridad referencial se aplica en la base, no solo en el código.

También quedó claro qué falta para un sistema real. La aplicación no tiene autenticación, el storage de historias clínicas no está integrado y la red de SQL es pública dentro de Azure. Son brechas conocidas, priorizadas y documentadas; no se ocultaron en el informe. Esa distinción entre “demo que funciona” y “sistema clínico listo para producción” es parte del aprendizaje del proyecto.

En términos de costos, la solución se mantiene en torno a **USD 25,6 mensuales**, con un presupuesto de USD 40 y alertas. Es un costo razonable para una demo académica y permite explicar con números por qué se eligieron tiers básicos y por qué el autoscale se reemplazó por escalado manual verificado.

El siguiente paso con mayor impacto no es agregar funcionalidades, sino **proteger el acceso** y **completar la integración de archivos**. Sin esas dos piezas, la aplicación no debería recibir datos de pacientes reales.

---

## 12. Referencias

- Repositorio del proyecto: <https://github.com/Lasa-lasagna/health-center-cloud-azure>
- Aplicación: <https://sangabriel-api.azurewebsites.net>
- Azure App Service: <https://learn.microsoft.com/azure/app-service/>
- Azure SQL Database: <https://learn.microsoft.com/azure/azure-sql/database/>
- Azure Blob Storage: <https://learn.microsoft.com/azure/storage/blobs/>
- Managed Identity: <https://learn.microsoft.com/entra/identity/managed-identities-azure-resources/>
- Azure Retail Prices API: <https://learn.microsoft.com/rest/api/cost-management/retail-prices/azure-retail-prices>
- GitHub Actions para Azure: <https://learn.microsoft.com/azure/developer/github/>

---

## Anexo A. Índice de evidencias

| Archivo | Contenido |
|---|---|
| `capturas/app-panel-pacientes.png` | Panel principal con lista y ficha de paciente |
| `capturas/app-ficha-paciente.png` | Detalle de paciente y citas próximas |
| `capturas/app-formulario-paciente.png` | Formulario de alta de paciente |
| `capturas/app-agenda-citas.png` | Agenda de citas |
| `capturas/app-formulario-cita.png` | Formulario de cita con catálogos |
| `capturas/app-historial-atenciones.png` | Historial de atenciones |
| `capturas/app-panel-movil.png` | Vista responsive en 390 × 844 |
| `capturas/api-respuesta-pacientes.png` | Respuesta JSON de `/api/pacientes` |
| `capturas/github-actions-exitoso.png` | Pipeline de GitHub Actions exitoso |
| `capturas/portal-*.png` | Capturas del portal (ver sección 5.5) |

## Anexo B. Comandos de verificación reproducibles

```bash
# Estado de la API y de la base
curl https://sangabriel-api.azurewebsites.net/api/health

# Configuración de App Service (sin secretos)
az webapp config show -g sangabriel-rg-prod -n sangabriel-api \
  --query "{alwaysOn:alwaysOn, httpsOnly:httpsOnly, tls:minTlsVersion, http2:http20Enabled, health:healthCheckPath}"

# Base de datos y respaldo
az sql db show -g sangabriel-rg-prod -s sangabriel-sql-srv -n sangabriel-db \
  --query "{status:status, sku:sku.name}"

# Storage
az storage account show -g sangabriel-rg-prod -n sangabrielstorage \
  --query "{tls:minimumTlsVersion, publico:allowBlobPublicAccess}"
```

Los comandos no incluyen contraseñas ni cadenas de conexión.
