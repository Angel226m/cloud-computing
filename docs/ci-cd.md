# CI/CD — Centro de Salud San Gabriel

Pipeline en GitHub Actions que construye una imagen Docker con el backend (Node.js/Express) y el frontend estático, la publica en **Azure Container Registry** y la despliega en **Azure App Service** (contenedor Linux).

| Job | Cuándo corre | Qué hace |
|---|---|---|
| `build-backend` | Push o pull request a `main` | Construye y publica la imagen con el SHA del commit |
| `deploy` | Solo push a `main` | Actualiza App Service con esa imagen |

El despliegue está bloqueado para pull requests: un PR valida la construcción, pero no toca producción. La condición está en `.github/workflows/deploy.yml`:

```yaml
if: github.event_name == 'push' && github.ref == 'refs/heads/main'
```

El frontend y la API comparten dominio (`https://sangabriel-api.azurewebsites.net`), por lo que no se necesita Static Web Apps ni configuración CORS adicional.

---

## 1. Recursos que usa el pipeline

| Recurso | Valor |
|---|---|
| Repositorio | `Lasa-lasagna/health-center-cloud-azure` |
| Rama de despliegue | `main` |
| Registro | `sangabrielacr.azurecr.io` |
| Imagen | `sangabriel-api` |
| App Service | `sangabriel-api` |
| Grupo de recursos | `sangabriel-rg-prod` |
| Región | `brazilsouth` |

## 2. Secretos de GitHub

Configurados en **Settings → Secrets and variables → Actions**:

| Secreto | Uso |
|---|---|
| `AZURE_CREDENTIALS` | Login del service principal para desplegar |
| `REGISTRY_LOGIN_SERVER` | `sangabrielacr.azurecr.io` |
| `REGISTRY_USERNAME` | Usuario del ACR |
| `REGISTRY_PASSWORD` | Contraseña del ACR |

`GITHUB_TOKEN` lo provee GitHub automáticamente. Ningún secreto se guarda en el repositorio.

## 3. Flujo de despliegue

```text
push a main
    │
    ├─► build-backend
    │     docker build ./src
    │     tag: <sha> y latest
    │     docker push a ACR
    │
    └─► deploy
          azure/webapps-deploy
          imagen: sangabrielacr.azurecr.io/sangabriel-api:<sha>
```

Cada despliegue usa el SHA completo del commit, no solo `latest`. Eso permite identificar exactamente qué código está en producción y volver a una imagen anterior si hace falta.

## 4. Verificación

1. GitHub → **Actions** → workflow **CI/CD — Centro de Salud San Gabriel**.
2. Confirmar que `build-backend` y `deploy` terminaron en verde.
3. Comprobar la aplicación:

```bash
curl https://sangabriel-api.azurewebsites.net/api/health
# {"status":"ok","database":"connected"}

curl https://sangabriel-api.azurewebsites.net/api/pacientes
```

4. Confirmar la imagen activa:

```bash
az webapp config show -g sangabriel-rg-prod -n sangabriel-api \
  --query linuxFxVersion -o tsv
```

Debe mostrar `DOCKER|sangabrielacr.azurecr.io/sangabriel-api:<sha>`.

El pipeline **no ejecuta un smoke test automático** contra producción. La verificación posterior es manual; agregar un job que consulte `/api/health` y falle si no responde es una mejora pendiente.

## 5. Rollback

Desplegar una imagen anterior identificada por su SHA:

```bash
az webapp config container set -g sangabriel-rg-prod -n sangabriel-api \
  --docker-custom-image-name sangabrielacr.azurecr.io/sangabriel-api:<sha-anterior> \
  --docker-registry-server-url https://sangabrielacr.azurecr.io
az webapp restart -g sangabriel-rg-prod -n sangabriel-api
```

Luego verificar `/api/health` y los datos. Un rollback de código no revierte cambios de esquema; por eso las migraciones deben ser compatibles hacia atrás.

## 6. Comandos útiles

```bash
# Logs del contenedor
az webapp log tail -g sangabriel-rg-prod -n sangabriel-api

# Reiniciar
az webapp restart -g sangabriel-rg-prod -n sangabriel-api

# Configuración del contenedor
az webapp config container show -g sangabriel-rg-prod -n sangabriel-api

# Imágenes publicadas
az acr repository show-tags --name sangabrielacr --repository sangabriel-api --orderby time_desc
```

## 7. Limitaciones

- **ACR con usuario administrador:** el pipeline usa usuario y contraseña de larga duración. La alternativa recomendada es federación OIDC entre GitHub y Azure, sin secretos de registro.
- **Sin aprobación manual:** el deploy corre automáticamente al hacer push a `main`. El environment `production` de GitHub puede configurarse con revisores si se requiere aprobación.
- **Sin tests en el pipeline:** la suite E2E se ejecuta manualmente contra producción. Faltan tests unitarios/de integración y un smoke test automático.
- **Sin escaneo de imagen:** no se ejecuta Trivy, Dependabot ni análisis de vulnerabilidades antes de publicar.
- **Service principal de larga duración:** `AZURE_CREDENTIALS` no expira por sí solo; conviene rotarlo o migrar a OIDC.

Estas limitaciones no bloquean la demo, pero deben resolverse antes de operar con datos reales.
