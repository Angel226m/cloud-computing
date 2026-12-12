#!/usr/bin/env bash
# Fase 2 — Almacenamiento (Azure Blob Storage)
# Centro de Salud San Gabriel
#
# Uso: bash infra/fase2-storage.sh

set -euo pipefail

RG_NAME="sangabriel-rg-prod"
STORAGE_ACCOUNT="sangabrielstorage"
CONTAINER_NAME="historias-clinicas"
LOCATION="brazilsouth"

echo "=== Fase 2 — Almacenamiento Azure Blob ==="

# Verificar que el grupo de recursos existe
if ! az group show --name "$RG_NAME" >/dev/null 2>&1; then
  echo "ERROR: El grupo de recursos '$RG_NAME' no existe. Ejecute primero la Fase 0."
  exit 1
fi

# 1. Crear storage account (idempotente, SKU Standard_LRS)
if az storage account show --name "$STORAGE_ACCOUNT" --resource-group "$RG_NAME" >/dev/null 2>&1; then
  echo "La cuenta de almacenamiento '$STORAGE_ACCOUNT' ya existe."
else
  echo "Creando cuenta de almacenamiento '$STORAGE_ACCOUNT' (Standard_LRS)..."
  az storage account create --name "$STORAGE_ACCOUNT" --resource-group "$RG_NAME" \
    --location "$LOCATION" --sku Standard_LRS --kind StorageV2
  echo "Cuenta de almacenamiento creada."
fi

# 2. Crear contenedor para historias clínicas
echo "Creando contenedor '$CONTAINER_NAME'..."
az storage container create --account-name "$STORAGE_ACCOUNT" \
  --name "$CONTAINER_NAME" --fail-on-existing 2>/dev/null || \
  echo "El contenedor '$CONTAINER_NAME' ya existe."

echo "=== Fase 2 completada ==="
echo "Siguiente: Fase 3 — Backend (App Service)"
echo ""
echo "NOTA: Active soft delete en el storage account desde el portal o con:"
echo "az storage blob service-properties delete-policy update --account-name $STORAGE_ACCOUNT --enable true --retention-days 7"
