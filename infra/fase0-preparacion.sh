#!/usr/bin/env bash
# Fase 0 — Preparación
# Centro de Salud San Gabriel
# Requiere: az login previo (el agente no se loguea por cuenta propia)
#
# Uso: bash infra/fase0-preparacion.sh <region> <suscripcion-id>
# Ejemplo: bash infra/fase0-preparacion.sh brazilsouth <id-suscripcion>

set -euo pipefail

REGION="${1:-brazilsouth}"
SUBSCRIPTION_ID="${2:-}"

echo "=== Fase 0 — Preparación ==="
echo "Región: $REGION"
echo "ADVERTENCIA CUOTA: Azure for Students tiene créditos limitados. No crear recursos duplicados."

# 1. Verificar sesión de Azure activa
if ! az account show >/dev/null 2>&1; then
  echo "ERROR: No hay sesión de Azure activa. Ejecute 'az login' y vuelva a intentar."
  exit 1
fi

# 2. Establecer suscripción si se proporciona
if [ -n "$SUBSCRIPTION_ID" ]; then
  echo "Estableciendo suscripción: $SUBSCRIPTION_ID"
  az account set --subscription "$SUBSCRIPTION_ID"
fi

SUB_ID=$(az account show --query id -o tsv)
echo "Suscripción activa: $SUB_ID"

# 3. Crear grupo de recursos (idempotente: comprobar si ya existe)
RG_NAME="sangabriel-rg-prod"
if az group show --name "$RG_NAME" >/dev/null 2>&1; then
  echo "El grupo de recursos '$RG_NAME' ya existe. Saltando creación."
else
  echo "Creando grupo de recursos '$RG_NAME' en $REGION..."
  az group create --name "$RG_NAME" --location "$REGION" \
    --tag proyecto=sangabriel entorno=prod
  echo "Grupo de recursos creado."
fi

echo "=== Fase 0 completada ==="
echo "Siguiente: Fase 1 — Base de datos (Azure SQL)"
