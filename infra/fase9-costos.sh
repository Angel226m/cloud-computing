#!/usr/bin/env bash
# Fase 9 — Costos (Azure Cost Management + Budgets)
# Centro de Salud San Gabriel
#
# Uso: bash infra/fase9-costos.sh

set -euo pipefail

RG_NAME="sangabriel-rg-prod"

echo "=== Fase 9 — Control de costos ==="

echo "1. Ver regiones disponibles: az account list-locations --output table"
echo "2. Usar la calculadora de precios de Azure (sitio público de Microsoft) para estimar costo mensual."
echo "3. Crear presupuesto en Cost Management (nombre y parámetros a confirmar según API vigente):"
echo "   az consumption budget create ..."
echo ""
echo "Recursos creados con tags: proyecto=sangabriel, entorno=prod"
echo "Revisar el grupo de recursos '$RG_NAME' para monitoreo de costos."
echo ""
echo "=== Fase 9 completada ==="
echo "Siguiente: Fase 10 — Limpieza (solo con confirmación explícita del usuario)"
