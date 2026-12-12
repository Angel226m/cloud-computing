#!/usr/bin/env bash
# Fase 10 — Limpieza (SOLO con confirmación explícita del usuario)
# Centro de Salud San Gabriel
#
# ⚠️  ESTE SCRIPT ELIMINA TODOS LOS RECURSOS DEL GRUPO. No ejecutar sin confirmación.
#
# Uso: bash infra/fase10-limpieza.sh --confirmar

set -euo pipefail

CONFIRMAR="${1:-}"

RG_NAME="sangabriel-rg-prod"

if [ "$CONFIRMAR" != "--confirmar" ]; then
  echo "⚠️  ADVERTENCIA: Este script eliminará EL GRUPO DE RECURSOS '$RG_NAME' y TODOS sus recursos."
  echo "   Esto incluye: App Service, SQL Database, Storage Account, y todos los datos."
  echo ""
  echo "   Para ejecutar, debe proporcionar --confirmar explícitamente:"
  echo "   bash infra/fase10-limpieza.sh --confirmar"
  exit 1
fi

echo "=== Fase 10 — Limpieza ==="
echo "Eliminando grupo de recursos '$RG_NAME' y todos sus recursos..."
az group delete --name "$RG_NAME" --yes --no-wait
echo "Eliminación iniciada (--no-wait). Verificar en Azure Portal."
