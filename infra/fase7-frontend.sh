#!/usr/bin/env bash
# Fase 7 — Frontend servido desde App Service (mismo contenedor que el backend)
# Centro de Salud San Gabriel
#
# El frontend estático (HTML/CSS/JS) se sirve desde el mismo App Service
# que el backend (sangabriel-api), empaquetado en la misma imagen Docker.
# No se crea Static Web App.
#
# Uso: bash infra/fase7-frontend.sh
# Ejemplo: bash infra/fase7-frontend.sh

set -euo pipefail

RG_NAME="sangabriel-rg-prod"
APP_NAME="sangabriel-api"
LOCATION="brazilsouth"
API_URL="https://$APP_NAME.azurewebsites.net"

echo "=== Fase 7 — Frontend (servido desde App Service) ==="
echo "El frontend se incluye en la misma imagen Docker del backend."
echo "No se crea Static Web App (ahorra recursos y cuota)."

# Verificar grupo de recursos
if ! az group show --name "$RG_NAME" >/dev/null 2>&1; then
  echo "ERROR: El grupo de recursos '$RG_NAME' no existe. Ejecute primero la Fase 0."
  exit 1
fi

# Verificar que el App Service existe
if ! az webapp show --name "$APP_NAME" --resource-group "$RG_NAME" >/dev/null 2>&1; then
  echo "ERROR: La web app '$APP_NAME' no existe. Ejecute primero la Fase 3."
  exit 1
fi

echo ""
echo "URL del frontend (mismo dominio que la API): $API_URL"
echo "URL de la API: $API_URL/api/..."
echo ""
echo "El frontend se despliega automáticamente con cada push a main"
echo "vía GitHub Actions CI/CD (ver .github/workflows/deploy.yml)."
echo ""
echo "Siguiente: Fase 8 — Pruebas y evidencias"
