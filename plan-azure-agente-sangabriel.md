# Plan de implementación Azure — Centro de Salud San Gabriel

> **Estado (11/12/2026):** documento de planificación histórico. La implementación real, sus límites y las evidencias están en [`docs/informe-tecnico.md`](docs/informe-tecnico.md).

*Plan operativo para un agente de código (ej. Claude Code) con acceso a Azure CLI. Incluye instalación de una skill de Azure CLI y lineamientos de diseño de interfaz.*

## 0. Advertencia de precisión (leer antes de ejecutar)

No tengo acceso en este momento a una sesión real de Azure CLI, así que no puedo confirmar en vivo que cada parámetro siga vigente. Antes de correr cualquier comando de este plan, el agente debe:

- Verificar sintaxis actual con `az <comando> --help` o `az find "<tarea>"`.
- Confirmar nombres de SKU/tiers disponibles con comandos de listado (ej. `az sql db list-editions`) en vez de asumir los de este documento.
- Confirmar con el usuario la suscripción, región y presupuesto antes de crear recursos que generan costo real.
- Nunca ejecutar comandos destructivos (`az group delete`, `az resource delete`, `az sql db delete`, etc.) sin confirmación explícita del usuario en ese momento.

## 1. Objetivo

Implementar, mediante Azure CLI, la arquitectura cloud del caso "Centro de Salud San Gabriel": registro de pacientes, gestión de citas y atenciones, almacenamiento de archivos, seguridad, disponibilidad, escalabilidad, respaldo y control de costos — y producir los entregables pedidos (informe, diagrama, código, evidencias, video).

## 2. Instalar la skill de Azure CLI para el agente

El agente debe trabajar con una skill dedicada en vez de improvisar comandos sueltos, para mantener consistencia y evitar operaciones riesgosas.

**Cómo crearla:** usar la skill `skill-creator` (disponible en este entorno) para scaffoldear una nueva skill llamada `azure-cli-ops` en el directorio de skills del agente (p. ej. `.claude/skills/azure-cli-ops/` en un proyecto de Claude Code).

**Contenido mínimo que debe tener su `SKILL.md`:**

- **Prerrequisitos:** verificar `az --version` y `az account show` antes de cualquier operación; si no hay sesión activa, pedir `az login` al usuario (el agente no debe intentar loguearse por su cuenta).
- **Convención de nombres:** prefijo del proyecto + recurso + entorno, ej. `sangabriel-rg-prod`, `sangabriel-sql-prod`, `sangabriel-app-prod`.
- **Idempotencia:** antes de crear un recurso, comprobar si ya existe (`az <recurso> show`) para no duplicar ni fallar silenciosamente.
- **Registro de evidencia:** cada comando ejecutado y su salida se guarda en `evidencias/log-<fecha>.txt`, ya que el entregable "Evidencias" del examen pide capturas auténticas.
- **Etiquetado (tags):** todo recurso creado debe llevar tags `proyecto=sangabriel`, `entorno=prod|dev`.
- **Manejo de secretos:** contraseñas y cadenas de conexión nunca se escriben en código fuente ni se imprimen en logs; se guardan en variables de entorno o en Azure Key Vault.
- **Confirmación obligatoria** antes de cualquier comando que elimine o modifique recursos existentes.
- **Regla "no slop":** ver sección 6.

## 3. Arquitectura y mapeo a requerimientos

| Requerimiento del caso | Servicio de Azure |
|---|---|
| Registrar/consultar pacientes, citas, atenciones | Azure App Service (API) |
| Base de datos relacional | Azure SQL Database |
| Almacenamiento de archivos | Azure Blob Storage |
| Seguridad / control de acceso | Microsoft Entra ID + Managed Identity + RBAC |
| Disponibilidad | Redundancia de storage (LRS/ZRS/GRS), App Service con health checks |
| Escalabilidad | Azure Monitor + Autoscale |
| Respaldo y recuperación | Backups automáticos de Azure SQL (point-in-time restore) + soft delete en Blob |
| Costos | Azure Cost Management + Budgets |

## 4. Variables de entorno sugeridas

```
RESOURCE_GROUP=sangabriel-rg-prod
LOCATION=brazilsouth   # confirmar regiones disponibles con az account list-locations
APP_NAME=sangabriel-api
APP_SERVICE_PLAN=sangabriel-plan
SQL_SERVER=sangabriel-sql-srv
SQL_DB=sangabriel-db
STORAGE_ACCOUNT=sangabrielstorage
CONTAINER_NAME=historias-clinicas
```

## 5. Fases de ejecución (comandos ilustrativos — verificar flags antes de correr)

**Fase 0 — Preparación**
```
az login
az account set --subscription "<id-suscripción>"
az group create --name $RESOURCE_GROUP --location $LOCATION
```

**Fase 1 — Base de datos**
```
az sql server create --name $SQL_SERVER --resource-group $RESOURCE_GROUP \
  --location $LOCATION --admin-user <admin> --admin-password <password-seguro>
az sql db create --resource-group $RESOURCE_GROUP --server $SQL_SERVER \
  --name $SQL_DB --service-objective Basic
az sql server firewall-rule create --resource-group $RESOURCE_GROUP \
  --server $SQL_SERVER --name AllowAzureServices \
  --start-ip-address 0.0.0.0 --end-ip-address 0.0.0.0
```

**Fase 2 — Almacenamiento**
```
az storage account create --name $STORAGE_ACCOUNT --resource-group $RESOURCE_GROUP \
  --location $LOCATION --sku Standard_LRS
az storage container create --account-name $STORAGE_ACCOUNT --name $CONTAINER_NAME
```

**Fase 3 — Backend (App Service)**
```
az appservice plan create --name $APP_SERVICE_PLAN --resource-group $RESOURCE_GROUP \
  --sku B1 --is-linux
az webapp create --resource-group $RESOURCE_GROUP --plan $APP_SERVICE_PLAN \
  --name $APP_NAME --runtime "<stack-y-versión-a-confirmar>"
az webapp config connection-string set --resource-group $RESOURCE_GROUP \
  --name $APP_NAME --settings DefaultConnection="<cadena-de-conexión>" \
  --connection-string-type SQLAzure
```
Despliegue del código: usar `az webapp up`, GitHub Actions o `az webapp deployment source config`, según cómo esté organizado el repositorio.

**Fase 4 — Identidad y seguridad**
```
az webapp identity assign --resource-group $RESOURCE_GROUP --name $APP_NAME
az role assignment create --assignee <identity-principal-id> \
  --role "Storage Blob Data Contributor" --scope <id-del-storage-account>
```
Configurar autenticación de usuarios finales (médicos/personal) en el App Service: Authentication → proveedor Microsoft Entra ID.

**Fase 5 — Escalabilidad**
```
az monitor autoscale create --resource-group $RESOURCE_GROUP \
  --resource $APP_SERVICE_PLAN --resource-type Microsoft.Web/serverfarms \
  --min-count 1 --max-count 3 --count 1
```

**Fase 6 — Respaldo**
Confirmar que Azure SQL tiene PITR activo por defecto; documentar el período de retención real que muestre el recurso (no asumir un número fijo). Activar soft delete en el storage account desde el portal o `az storage blob service-properties delete-policy update`.

**Fase 7 — Frontend**
Ver sección 7 (diseño). Si se despliega como sitio estático: `az staticwebapp create`; si es parte del mismo backend, servirlo desde el App Service.

**Fase 8 — Pruebas y evidencias**
Probar cada endpoint (curl/Postman), guardar capturas reales del portal y de las pruebas en `evidencias/`. Grabar el video demostrativo mostrando el sistema funcionando, no solo el código.

**Fase 9 — Costos**
```
az consumption budget create ...   # nombre de comando y parámetros a confirmar, varían según API vigente
```
Usar la calculadora de precios de Azure (pública, en el sitio de Microsoft) para estimar costo antes de dejar recursos corriendo.

**Fase 10 — Limpieza (solo con confirmación explícita del usuario)**
```
az group delete --name $RESOURCE_GROUP --yes --no-wait
```

## 6. Estándares "no slop" para el código que genere el agente

- Nada de `TODO`, texto de relleno, datos ficticios sin marcar como tales, ni funciones vacías dejadas "para después".
- Validación real de entradas (DNI/documento del paciente, fechas de citas, etc.), no solo happy path.
- Manejo de errores real (try/catch con mensajes útiles), no bloques vacíos.
- Nombres de variables y commits descriptivos del cambio real hecho.
- Pruebas que efectivamente se ejecuten contra los recursos creados, no pruebas simuladas que siempre pasan.
- README real con pasos de instalación y ejecución verificados por el propio agente antes de darlos por buenos.

## 7. Diseño de la interfaz

Antes de construir cualquier pantalla, el agente debe leer `/mnt/skills/public/frontend-design/SKILL.md` (guía de diseño de Claude) y aplicar sus criterios: tipografía y paleta con intención propia (no defaults genéricos tipo Bootstrap sin personalizar), jerarquía visual clara para listas de pacientes/citas, diseño responsive y accesible (contraste adecuado, tamaños de toque en móvil). Evitar plantillas de UI kit sin adaptar al contexto de un centro de salud real.

## 8. Checklist final ligado a la rúbrica del examen

| Criterio | Evidencia que debe producir el agente |
|---|---|
| Análisis del problema | Resumen escrito de los 5 problemas del caso y cómo los resuelve cada servicio |
| Dominio conceptual de Cloud Computing | Explicación de por qué se eligió PaaS (App Service, SQL Database) vs. alternativas |
| Diseño de arquitectura | Diagrama de componentes y conexiones |
| Implementación y configuraciones | Repositorio de código + scripts de az cli usados |
| Pruebas y demostración funcional | Video + capturas de pruebas reales |
| Disponibilidad, escalabilidad, recuperación | Configuración de autoscale + backups documentada |
| Seguridad, redes y gestión de datos | Managed Identity, RBAC, firewall rules documentados |
| Costos y optimización | Reporte de Cost Management / calculadora |
| Pensamiento crítico y decisiones técnicas | Justificación escrita de cada elección de servicio/tier |
| Evidencias, documentación y dominio individual | Carpeta `evidencias/` + informe técnico final |

## 9. Cosas que el agente debe verificar antes de dar algo por hecho

- Sintaxis exacta y parámetros vigentes de cada comando `az` (cambian entre versiones de la CLI).
- Tiers y SKUs realmente disponibles en la suscripción y región del usuario.
- Período de retención de backups del tier elegido (no asumir un número).
- Nombre del comando de presupuestos (`az consumption budget` puede haber cambiado de superficie de API).
- Regiones habilitadas para la cuenta del usuario.
