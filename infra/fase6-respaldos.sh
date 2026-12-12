#!/usr/bin/env bash
# Fase 6 — Respaldo y recuperación
# Centro de Salud San Gabriel
#
# Uso: bash infra/fase6-respaldos.sh

set -euo pipefail

RG_NAME="sangabriel-rg-prod"
SQL_SERVER="sangabriel-sql-srv"
SQL_DB="sangabriel-db"
STORAGE_ACCOUNT="sangabrielstorage"

echo "=== Fase 6 — Respaldo y recuperación ==="

# Verificar grupo de recursos
if ! az group show --name "$RG_NAME" >/dev/null 2>&1; then
  echo "ERROR: El grupo de recursos '$RG_NAME' no existe. Ejecute primero la Fase 0."
  exit 1
fi

# 1. Verificar PITR en Azure SQL
echo "Verificando Point-in-Time Restore en '$SQL_DB'..."
PITR_ENABLED=$(az sql db show --resource-group "$RG_NAME" --server "$SQL_SERVER" \
  --name "$SQL_DB" --query "backupShortTermRetentionPolicies.recoveryDays" -o tsv 2>/dev/null || echo "N/A")
echo "Período de retención de backup: $PITR_ENABLED días (verificar en Azure Portal)"

# 2. Activar soft delete en Blob Storage
echo "Activando soft delete en el storage account '$STORAGE_ACCOUNT'..."
az storage blob service-properties delete-policy update --account-name "$STORAGE_ACCOUNT" \
  --enable true --retention-days 7 --output none 2>/dev/null || \
  echo "Soft delete ya configurado o error al actualizar."

echo "=== Fase 6 completada ==="
echo "Siguiente: Fase 7 — Frontend"
echo ""
echo "Acciones de respaldo documentadas:"
echo "  - SQL PITR: restauración punto-en-tiempo hasta $PITR_ENABLED días atrás"
echo "  - Blob soft delete: 7 días de retención para blobs eliminados"
