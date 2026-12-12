#!/usr/bin/env bash
# Fase 5 — Escalabilidad (escalado manual)
# Centro de Salud San Gabriel
#
# El plan B1 no soporta autoscale: Azure exige Standard o superior.
# Se verificó escalado manual de 1 a 2 workers y vuelta a 1 sin cortar el health check.
#
# Uso: bash infra/fase5-escalado.sh [numero-de-workers]
# Ejemplo: bash infra/fase5-escalado.sh 2

set -euo pipefail

RG_NAME="sangabriel-rg-prod"
APP_SERVICE_PLAN="sangabriel-plan"
APP_NAME="sangabriel-api"
WORKERS="${1:-1}"

echo "=== Fase 5 — Escalado manual ==="

if ! az group show --name "$RG_NAME" >/dev/null 2>&1; then
  echo "ERROR: El grupo de recursos '$RG_NAME' no existe. Ejecute primero la Fase 0."
  exit 1
fi

if ! [[ "$WORKERS" =~ ^[1-3]$ ]]; then
  echo "ERROR: B1 permite entre 1 y 3 workers. Recibido: $WORKERS"
  exit 1
fi

echo "Ajustando '$APP_SERVICE_PLAN' a $WORKERS worker(s)..."
az appservice plan update --resource-group "$RG_NAME" \
  --name "$APP_SERVICE_PLAN" --number-of-workers "$WORKERS" --output none

sleep 10
echo "Health check:"
curl -fsS "https://$APP_NAME.azurewebsites.net/api/health" || {
  echo "ERROR: el health check no respondió después del cambio."
  exit 1
}

echo ""
echo "=== Fase 5 completada ==="
echo "Para autoscale automático hay que subir el plan a Standard (S1) o superior."
echo "Siguiente: Fase 6 — Respaldo (SQL PITR + Blob soft delete)"
