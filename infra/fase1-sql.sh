#!/usr/bin/env bash
# Fase 1 — Base de datos (Azure SQL Database)
# Centro de Salud San Gabriel
#
# Uso: bash infra/fase1-sql.sh <admin-user> <admin-password>
# Ejemplo: bash infra/fase1-sql.sh admin_sangabriel <password-seguro>

set -euo pipefail

ADMIN_USER="${1:-}"
ADMIN_PASSWORD="${2:-}"

if [ -z "$ADMIN_USER" ] || [ -z "$ADMIN_PASSWORD" ]; then
  echo "ERROR: Debe proporcionar admin-user y admin-password."
  echo "Uso: bash infra/fase1-sql.sh <admin-user> <admin-password>"
  exit 1
fi

RG_NAME="sangabriel-rg-prod"
SQL_SERVER="sangabriel-sql-srv"
SQL_DB="sangabriel-db"
LOCATION="brazilsouth"

echo "=== Fase 1 — Base de datos Azure SQL ==="

# Verificar que el grupo de recursos existe
if ! az group show --name "$RG_NAME" >/dev/null 2>&1; then
  echo "ERROR: El grupo de recursos '$RG_NAME' no existe. Ejecute primero la Fase 0."
  exit 1
fi

# 1. Crear SQL Server (idempotente)
if az sql server show --name "$SQL_SERVER" --resource-group "$RG_NAME" >/dev/null 2>&1; then
  echo "El servidor SQL '$SQL_SERVER' ya existe."
else
  echo "Creando servidor SQL '$SQL_SERVER'..."
  az sql server create --name "$SQL_SERVER" --resource-group "$RG_NAME" \
    --location "$LOCATION" --admin-user "$ADMIN_USER" --admin-password "$ADMIN_PASSWORD"
  echo "Servidor SQL creado."
fi

# 2. Crear base de datos (idempotente)
if az sql db show --resource-group "$RG_NAME" --server "$SQL_SERVER" --name "$SQL_DB" >/dev/null 2>&1; then
  echo "La base de datos '$SQL_DB' ya existe."
else
  echo "Creando base de datos '$SQL_DB' (service-objective Basic)..."
  az sql db create --resource-group "$RG_NAME" --server "$SQL_SERVER" \
    --name "$SQL_DB" --service-objective Basic
  echo "Base de datos creada."
fi

# 3. Regla de firewall para permitir servicios de Azure
echo "Configurando regla de firewall (Acceso a servicios de Azure)..."
az sql server firewall-rule create --resource-group "$RG_NAME" \
  --server "$SQL_SERVER" --name AllowAzureServices \
  --start-ip-address 0.0.0.0 --end-ip-address 0.0.0.0 \
  --output none 2>/dev/null || echo "Regla de firewall ya existe o se actualizó."

echo "=== Fase 1 completada ==="
echo "Siguiente: Fase 2 — Almacenamiento (Blob Storage)"
echo ""
echo "NOTA: La cadena de conexión se configura en la Fase 3 (App Service)."
echo "No imprimir ni guardar la contraseña en logs ni en código fuente."
