#!/usr/bin/env bash
# Fase 8 — Pruebas y evidencias
# Centro de Salud San Gabriel
#
# Uso: bash infra/fase8-pruebas.sh <api-url>
# Ejemplo: bash infra/fase8-pruebas.sh https://sangabriel-api.azurewebsites.net

set -euo pipefail

API_URL="${1:-}"

if [ -z "$API_URL" ]; then
  echo "ERROR: Debe proporcionar la URL de la API."
  echo "Uso: bash infra/fase8-pruebas.sh <api-url>"
  exit 1
fi

EVIDENCIA_DIR="../evidencias"
FECHA=$(date +%Y%m%d-%H%M%S)
LOG_FILE="$EVIDENCIA_DIR/log-pruebas-$FECHA.txt"

mkdir -p "$EVIDENCIA_DIR"

echo "=== Fase 8 — Pruebas y evidencias ==="
echo "API URL: $API_URL"
echo "Log de pruebas: $LOG_FILE"

{
  echo "=== Pruebas API Centro de Salud San Gabriel ==="
  echo "Fecha: $(date)"
  echo "API: $API_URL"
  echo ""

  echo "--- Prueba 1: Listar pacientes (GET /api/pacientes) ---"
  curl -s -o /dev/null -w "HTTP %{http_code}\n" "$API_URL/api/pacientes" || echo "FALLO: endpoint no disponible"

  echo ""
  echo "--- Prueba 2: Registrar paciente (POST /api/pacientes) ---"
  curl -s -o /dev/null -w "HTTP %{http_code}\n" -X POST "$API_URL/api/pacientes" \
    -H "Content-Type: application/json" \
    -d '{"nombre":"Paciente Prueba","dni":"12345678-9","fechaNacimiento":"1990-01-01"}' || echo "FALLO"

  echo ""
  echo "--- Prueba 3: Agendar cita (POST /api/citas) ---"
  curl -s -o /dev/null -w "HTTP %{http_code}\n" -X POST "$API_URL/api/citas" \
    -H "Content-Type: application/json" \
    -d '{"pacienteId":1,"fechaCita":"2026-12-15T10:00:00","motivo":"Consulta general"}' || echo "FALLO"

  echo ""
  echo "--- Prueba 4: Registrar atención (POST /api/atenciones) ---"
  curl -s -o /dev/null -w "HTTP %{http_code}\n" -X POST "$API_URL/api/atenciones" \
    -H "Content-Type: application/json" \
    -d '{"citaId":1,"diagnostico":"Control","tratamiento":"Reposo"}' || echo "FALLO"

  echo ""
  echo "=== Fin de pruebas ==="
} | tee "$LOG_FILE"

echo ""
echo "Evidencia guardada en: $LOG_FILE"
echo "Siguiente: Fase 9 — Costos"
