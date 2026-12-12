# Guion del video — Centro de Salud San Gabriel

**Duración objetivo:** 8 a 10 minutos  
**Formato:** grabación de pantalla con narración  
**Aplicación:** <https://sangabriel-api.azurewebsites.net>  
**Repositorio:** <https://github.com/Lasa-lasagna/health-center-cloud-azure>

---

## Antes de grabar

### Verificaciones técnicas

1. Abrir la app y confirmar que carga la lista de pacientes.
2. Abrir `https://sangabriel-api.azurewebsites.net/api/health` y verificar `{"status":"ok","database":"connected"}`.
3. Confirmar que hay 4 pacientes demo: María Ignacia Pérez, Juan Carlos Rojas, Camila Andrea Soto y Pedro Antonio Muñoz.
4. Tener iniciada la sesión de Azure Portal y de GitHub.
5. Cerrar pestañas con secretos: **Connection strings**, **Access keys**, **Export template** y cualquier blade con contraseñas.
6. Ocultar marcadores y notificaciones; usar zoom 100–110 %.
7. Grabar en 1920 × 1080 si es posible.

### Pestañas sugeridas, en orden

1. Aplicación desplegada.
2. `https://sangabriel-api.azurewebsites.net/api/health`.
3. `https://sangabriel-api.azurewebsites.net/api/pacientes`.
4. GitHub → Actions → última ejecución exitosa.
5. Azure Portal → grupo de recursos `sangabriel-rg-prod`.
6. Azure Portal → App Service `sangabriel-api` → Configuration.
7. Azure Portal → SQL Database `sangabriel-db`.
8. Azure Portal → Storage `sangabrielstorage` → contenedor `historias-clinicas`.
9. Azure Portal → Cost Management → presupuesto `sangabriel-presupuesto-mensual`.
10. `docs/diagrama-arquitectura.md` renderizado o el diagrama exportado.

### Datos para la demo

Usar un paciente nuevo para no alterar los registros existentes:

| Campo | Valor |
|---|---|
| Nombre | Valentina Rojas |
| DNI | 20123456-7 |
| Fecha de nacimiento | 1994-03-18 |
| Teléfono | +56 9 6666 4321 |
| Email | valentina.rojas@example.com |

Cita:

| Campo | Valor |
|---|---|
| Fecha y hora | 2027-04-15 10:00 |
| Motivo | Control de rutina |
| Médico | Dra. Sofía Vargas |

Atención:

| Campo | Valor |
|---|---|
| Diagnóstico | Control preventivo |
| Tratamiento | Educación y seguimiento |
| Observaciones | Sin hallazgos de riesgo; control en 6 meses. |

> Si se graba después de tomar las capturas, se puede dejar a Valentina en la base. Si se quiere dejar la demo con los 4 pacientes originales, eliminarla al final y mostrar que sus citas y atenciones se borran en cascada.

---

## 0:00 – 0:35 · Introducción

**Pantalla:** app cargada en el panel de pacientes.

**Narración:**

> “Buenos días. Este es el proyecto Centro de Salud San Gabriel, una aplicación web para registrar pacientes, agendar citas y llevar el historial de atenciones. Está desplegada en Azure App Service, persiste los datos en Azure SQL Database y se actualiza automáticamente con GitHub Actions. En los próximos minutos voy a mostrar el problema, la arquitectura, la aplicación funcionando y las configuraciones de Azure que la sostienen.”

---

## 0:35 – 1:20 · Problema y alcance

**Pantalla:** mantener el panel o mostrar el diagrama.

**Narración:**

> “El caso plantea seis necesidades: registrar y consultar pacientes, citas y atenciones; usar una base de datos relacional; almacenar archivos clínicos; controlar el acceso del personal; tener disponibilidad y respaldos; y mantener los costos bajo control.
>
> La solución cubre el núcleo operativo con una API REST y un frontend servido desde la misma App Service. Los datos clínicos están en Azure SQL. El storage de archivos está provisionado con identidad administrada y permisos RBAC, aunque la carga de archivos todavía no está expuesta en la API. La autenticación de usuarios con Entra ID queda como trabajo futuro; por eso esta versión es una demo y no un sistema listo para datos reales.”

---

## 1:20 – 2:10 · Arquitectura

**Pantalla:** diagrama de arquitectura.

**Narración:**

> “La arquitectura es PaaS. El navegador entra por HTTPS a `sangabriel-api`, que corre como contenedor Linux en un plan B1. La App Service sirve el frontend y la API desde el mismo origen, así que no hay CORS adicional.
>
> La API se conecta a `sangabriel-db`, una base Azure SQL Basic con tres tablas: pacientes, citas y atenciones. Las claves foráneas están en cascada: si se elimina un paciente, se eliminan sus citas y sus atenciones.
>
> El storage `sangabrielstorage` tiene un contenedor privado para historias clínicas, TLS 1.2 y soft delete de siete días. La App Service tiene una Managed Identity con el rol Storage Blob Data Contributor. La identidad y el permiso existen, pero la API todavía no tiene endpoints para subir archivos.
>
> El despliegue va desde GitHub Actions a Azure Container Registry y de ahí a App Service, usando el SHA del commit como etiqueta de la imagen.”

---

## 2:10 – 5:40 · Demostración de la aplicación

### 2:10 – 2:35 · Panel y ficha

**Acción:** seleccionar a María Ignacia Pérez.

**Narración:**

> “Este es el panel principal. A la izquierda está la lista de pacientes; a la derecha, la ficha del paciente seleccionado. La ficha muestra los datos de contacto, las citas próximas y las acciones para agendar, registrar una atención o eliminar.
>
> La selección es por nombre, y el DNI aparece como desambiguador cuando hay nombres parecidos.”

### 2:35 – 3:20 · Crear paciente

**Acción:** botón “Nuevo paciente” → completar Valentina Rojas → guardar.

**Narración:**

> “Voy a registrar un paciente nuevo. El formulario valida nombre, DNI chileno, fecha de nacimiento en el pasado, teléfono y email. Al guardar, la API inserta en SQL y la lista se actualiza sin recargar la página.
>
> El DNI es único: si intento registrar el mismo, la API responde 409 y la interfaz muestra el error.”

**Nota:** no es necesario provocar el error en el video; se puede mencionar.

### 3:20 – 4:05 · Agendar cita

**Acción:** seleccionar a Valentina → “Agendar cita” → fecha 2027-04-15 10:00 → motivo “Control de rutina” → médico “Dra. Sofía Vargas” → guardar.

**Narración:**

> “Desde la ficha del paciente agendo una cita. El paciente viene preseleccionado y los catálogos de motivos y médicos están definidos en la aplicación. La API valida que la fecha sea futura y que el paciente exista antes de insertar.
>
> La cita aparece en la agenda y en las citas próximas de la ficha.”

### 4:05 – 4:55 · Registrar atención

**Acción:** ir a “Agenda” → buscar la cita de Valentina → “Atender” → completar diagnóstico, tratamiento y observaciones → guardar → ir a “Atenciones”.

**Narración:**

> “Para registrar la atención, abro la cita desde la agenda. La cita viene preseleccionada. Completo diagnóstico, tratamiento y observaciones. Al guardar, la atención queda asociada a esa cita y aparece en el historial.
>
> El historial muestra paciente, diagnóstico, tratamiento, fecha y observaciones.”

### 4:55 – 5:20 · Búsqueda y móvil

**Acción:** usar la búsqueda global con “María”; luego reducir la ventana o mostrar la captura móvil.

**Narración:**

> “La búsqueda global filtra pacientes, citas y atenciones. La interfaz es responsive; en móvil la lista y la ficha se adaptan a una columna y los formularios se abren en diálogos de pantalla completa.”

### 5:20 – 5:40 · Eliminar y cascada

**Acción (opcional):** eliminar a Valentina y confirmar. Mostrar que desaparecen su cita y su atención.

**Narración:**

> “Si elimino el paciente, la base borra en cascada su cita y su atención. Eso lo garantiza la clave foránea, no solo el código de la interfaz.”

> Si se prefiere conservar a Valentina para las capturas, omitir esta acción y decir: “El borrado en cascada está configurado en la base y se verificó en las pruebas.”

---

## 5:40 – 6:30 · Persistencia y API

**Pantalla:** abrir `/api/health` y luego `/api/pacientes`.

**Narración:**

> “Este es el endpoint de salud. Devuelve `status: ok` y `database: connected` porque ejecuta un `SELECT 1` contra SQL. App Service usa este endpoint como health check.
>
> Este es el JSON de pacientes. Los datos vienen de Azure SQL, no de memoria. Para comprobar la persistencia, reinicié el App Service y los registros siguieron disponibles. La suite E2E contra producción aprobó las 20 comprobaciones.”

---

## 6:30 – 7:50 · Configuración en Azure

### 6:30 – 6:55 · Grupo de recursos

**Pantalla:** Azure Portal → `sangabriel-rg-prod`.

**Narración:**

> “Este es el grupo de recursos en Brazil South. Los recursos principales tienen las etiquetas `proyecto=sangabriel` y `entorno=prod`, que permiten atribuir costos.”

### 6:55 – 7:25 · App Service

**Pantalla:** App Service → Overview y Configuration.

**Narración:**

> “La App Service está Running. En Configuration se ve HTTPS Only, TLS 1.2, HTTP/2, AlwaysOn y el health check en `/api/health`. FTPS está deshabilitado porque el despliegue usa el registro de contenedores.
>
> El plan es B1 con un worker. B1 no soporta autoscale; verifiqué el escalado manual de 1 a 2 workers y la API siguió respondiendo. Para autoscale habría que subir a Standard o superior.”

### 7:25 – 7:50 · SQL y storage

**Pantalla:** SQL Database → Overview / Backups; Storage → Containers.

**Narración:**

> “La base está Online, en tier Basic, con 2 GB y backups point-in-time de 7 días. El backup es geo-redundante.
>
> El storage tiene el contenedor `historias-clinicas`, sin acceso público, con TLS 1.2 y soft delete de 7 días. El acceso está preparado con Managed Identity, pero la API todavía no sube archivos.”

---

## 7:50 – 8:30 · CI/CD

**Pantalla:** GitHub Actions → última ejecución exitosa.

**Narración:**

> “Cada push a `main` dispara el pipeline. El job `build-backend` construye la imagen con el SHA del commit y la publica en Azure Container Registry. El job `deploy` actualiza App Service con esa imagen.
>
> Los pull requests construyen la imagen, pero no despliegan: el job de deploy tiene una condición para ejecutarse solo en push a `main`. Los secretos están en GitHub, no en el repositorio.”

---

## 8:30 – 9:15 · Seguridad, respaldos y costos

**Pantalla:** portal → presupuesto; opcional, diagrama.

**Narración:**

> “En seguridad: HTTPS obligatorio, TLS 1.2, HTTP/2, FTPS deshabilitado, credenciales fuera del repositorio y contraseña SQL rotada. La Managed Identity evita claves de storage en el código.
>
> En respaldos: SQL PITR de 7 días, backup geo-redundante y Blob soft delete de 7 días. La restauración no se ensayó para no crear una base adicional con costo; queda como prueba pendiente.
>
> En costos: App Service B1 unos 14,60 dólares, SQL Basic unos 5,92, ACR Basic unos 5,07 y storage menos de 0,10. Total aproximado: 25,6 dólares al mes. Hay un presupuesto de 40 dólares con alertas al 80 % y al 100 %.”

---

## 9:15 – 10:00 · Limitaciones y cierre

**Pantalla:** app o diagrama.

**Narración:**

> “Las limitaciones principales son tres. Primero, no hay autenticación de usuarios: la app es pública, así que no debe usarse con datos reales. Segundo, el storage de historias clínicas está provisionado y con permisos, pero falta implementar la carga y descarga. Tercero, el plan B1 no soporta autoscale; el escalado es manual.
>
> El siguiente paso de mayor impacto es agregar Entra ID con roles y auditoría, y después completar los endpoints de archivos con validación y antivirus. También faltan private endpoint para SQL, Key Vault y alertas de disponibilidad.
>
> Con esto cierro: una demo funcional, con persistencia real en Azure SQL, despliegue automático y brechas documentadas. El código y el informe están en el repositorio. Gracias.”

---

## Después de grabar

1. Verificar que no aparezcan contraseñas, cadenas de conexión ni correos personales.
2. Confirmar que se vean el nombre de la app, el health check y el pipeline en verde.
3. Revisar que el audio sea claro y que la duración no exceda el límite del curso.
4. Guardar el video como `docs/video-demo.mp4` o subirlo a la plataforma indicada.
5. Si se eliminó a Valentina, confirmar que quedaron los 4 pacientes demo y sus registros.

## Versión corta (5 minutos)

Si el curso limita la duración:

- 0:00–0:30 Introducción y problema.
- 0:30–1:15 Arquitectura.
- 1:15–3:15 Demo: panel, crear paciente, agendar cita, registrar atención.
- 3:15–3:45 API y persistencia.
- 3:45–4:30 Azure: App Service, SQL, storage y pipeline.
- 4:30–5:00 Costos, limitaciones y cierre.

Omitir la vista móvil, el borrado en cascada y el detalle de backups.
