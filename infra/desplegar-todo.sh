#!/usr/bin/env bash
# Despliegue completo en Azure Cloud Shell (Bash) — Centro de Salud San Gabriel
# Autor: Angel Junior Garay Torres · Cloud Computing · Ciclo X · Sección A2
#
# Uso (desde la raíz del repo clonado en Cloud Shell):
#   bash infra/desplegar-todo.sh <sufijo> <contraseña-sql>
# Ejemplo: bash infra/desplegar-todo.sh ajgt 'MiClave#2026Segura'
#
# <sufijo>: 3-6 letras/números en minúscula; vuelve únicos los nombres globales.
# La contraseña SQL: 12+ caracteres con mayúscula, minúscula, número y símbolo.
set -euo pipefail

SUF="${1:?Falta el sufijo (ej. ajgt)}"
SQLPASS="${2:?Falta la contraseña de SQL}"
REGION="${REGION:-brazilsouth}"      # cambia con: REGION=eastus2 bash ...
RG="sangabriel-rg-$SUF"
SQL="sangabriel-sql-$SUF"
DB="sangabriel-db"
ST="sangabriel${SUF}st"
ACR="sangabriel${SUF}acr"
PLAN="sangabriel-plan-$SUF"
APP="sangabriel-api-$SUF"
SQLUSER="sgadmin"

echo "== 1/7 Grupo de recursos"
az group create -n "$RG" -l "$REGION" --tags proyecto=sangabriel entorno=prod -o none

echo "== 2/7 Azure SQL (Basic)"
az sql server create -n "$SQL" -g "$RG" -l "$REGION" -u "$SQLUSER" -p "$SQLPASS" -o none
az sql db create -g "$RG" -s "$SQL" -n "$DB" --service-objective Basic -o none
az sql server firewall-rule create -g "$RG" -s "$SQL" -n AllowAzureServices \
  --start-ip-address 0.0.0.0 --end-ip-address 0.0.0.0 -o none

echo "== 3/7 Blob Storage"
az storage account create -n "$ST" -g "$RG" -l "$REGION" --sku Standard_LRS \
  --kind StorageV2 --min-tls-version TLS1_2 --allow-blob-public-access false -o none
az storage account blob-service-properties update --account-name "$ST" -g "$RG" \
  --enable-delete-retention true --delete-retention-days 7 -o none
az storage container create --account-name "$ST" -n historias-clinicas --auth-mode login -o none || true

echo "== 4/7 Container Registry y construcción de la imagen"
az acr create -n "$ACR" -g "$RG" -l "$REGION" --sku Basic --admin-enabled true -o none
az acr build -r "$ACR" -t sangabriel-api:latest ./src

echo "== 5/7 App Service (B1, contenedor)"
az appservice plan create -n "$PLAN" -g "$RG" -l "$REGION" --sku B1 --is-linux -o none
ACRUSER=$(az acr credential show -n "$ACR" --query username -o tsv)
ACRPASS=$(az acr credential show -n "$ACR" --query "passwords[0].value" -o tsv)
az webapp create -n "$APP" -g "$RG" -p "$PLAN" \
  --container-image-name "$ACR.azurecr.io/sangabriel-api:latest" \
  --container-registry-url "https://$ACR.azurecr.io" \
  --container-registry-user "$ACRUSER" --container-registry-password "$ACRPASS" -o none

echo "== 6/7 Configuración y seguridad"
CONN="Server=tcp:$SQL.database.windows.net,1433;Initial Catalog=$DB;User Id=$SQLUSER;Password=$SQLPASS;Encrypt=True;TrustServerCertificate=False;Connection Timeout=30;"
az webapp config connection-string set -n "$APP" -g "$RG" \
  --connection-string-type SQLAzure --settings DefaultConnection="$CONN" -o none
az webapp config appsettings set -n "$APP" -g "$RG" --settings WEBSITES_PORT=8080 -o none
az webapp update -n "$APP" -g "$RG" --https-only true -o none
az webapp config set -n "$APP" -g "$RG" --always-on true --min-tls-version 1.2 \
  --http20-enabled true --ftps-state Disabled --generic-configurations '{"healthCheckPath":"/api/health"}' -o none
az webapp identity assign -n "$APP" -g "$RG" -o none
PID=$(az webapp identity show -n "$APP" -g "$RG" --query principalId -o tsv)
SID=$(az storage account show -n "$ST" -g "$RG" --query id -o tsv)
az role assignment create --assignee-object-id "$PID" --assignee-principal-type ServicePrincipal \
  --role "Storage Blob Data Contributor" --scope "$SID" -o none

echo "== 7/7 Verificación (espera el arranque)"
az webapp restart -n "$APP" -g "$RG"
sleep 90
curl -s "https://$APP.azurewebsites.net/api/health"; echo
echo "Listo: https://$APP.azurewebsites.net"
echo "Para borrar todo y no gastar crédito: az group delete -n $RG --yes --no-wait"
