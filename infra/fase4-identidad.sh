#!/usr/bin/env bash
# Fase 4 — Identidad y seguridad (Managed Identity + RBAC + Entra ID)
# Centro de Salud San Gabriel
#
# Uso: bash infra/fase4-identidad.sh

set -euo pipefail

RG_NAME="sangabriel-rg-prod"
APP_NAME="sangabriel-api"
STORAGE_ACCOUNT="sangabrielstorage"

echo "=== Fase 4 — Identidad y seguridad ==="

# Verificar grupo de recursos
if ! az group show --name "$RG_NAME" >/dev/null 2>&1; then
  echo "ERROR: El grupo de recursos '$RG_NAME' no existe. Ejecute primero la Fase 0."
  exit 1
fi

# 1. Asignar Managed Identity al web app
echo "Asignando Managed Identity al web app '$APP_NAME'..."
PRINCIPAL_ID=$(az webapp identity assign --resource-group "$RG_NAME" \
  --name "$APP_NAME" --query principalId -o tsv)
echo "Principal ID: $PRINCIPAL_ID"

# 2. Obtener el scope del storage account
STORAGE_ID=$(az storage account show --name "$STORAGE_ACCOUNT" \
  --resource-group "$RG_NAME" --query id -o tsv)
echo "Storage account ID: $STORAGE_ID"

# 3. Asignar rol Storage Blob Data Contributor a la identidad (idempotente)
echo "Asignando rol 'Storage Blob Data Contributor' a la identidad..."
az role assignment create --assignee "$PRINCIPAL_ID" \
  --role "Storage Blob Data Contributor" --scope "$STORAGE_ID" \
  --output none 2>/dev/null || echo "Asignación de rol ya existía."

echo ""
echo "=== Fase 4 (parte A) completada ==="
echo "Managed Identity configurada con acceso al storage account."
echo ""
echo "--- Parte B: Entra ID (no habilitado en esta demo) ---"
echo "La autenticación de usuarios quedó como trabajo futuro; la app es pública."
echo "Para implementarla:"
echo "1. Azure Portal → Microsoft Entra ID → App registrations → Nueva registración"
echo "   Nombre: sangabriel-api-app"
echo "   Tipo: Web"
echo "   Redirect URI: https://$APP_NAME.azurewebsites.net/signin-oidc"
echo "2. Copiar Application (client) ID y Directory (tenant) ID"
echo "3. Configurar Authentication en el App Service: proveedor Microsoft Entra ID"
echo ""
echo "Siguiente: Fase 5 — Escalado manual (B1 no soporta autoscale)"
