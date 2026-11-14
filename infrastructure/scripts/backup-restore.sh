#!/usr/bin/env bash
# ==============================================================================
# YourMart PostgreSQL + PostGIS Automated Backup and Restore Script
# ==============================================================================
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
POSTGRES_CONTAINER="${POSTGRES_CONTAINER:-yourmart-postgres}"
POSTGRES_USER="${POSTGRES_USER:-yourmart}"
POSTGRES_DB="${POSTGRES_DB:-yourmart_dev}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")

mkdir -p "${BACKUP_DIR}"

usage() {
  echo "Usage: $0 {backup|restore <backup_file>|list}"
  exit 1
}

backup() {
  local target_file="${BACKUP_DIR}/yourmart_db_${TIMESTAMP}.sql.gz"
  echo "==> Starting database backup for '${POSTGRES_DB}'..."
  docker exec -t "${POSTGRES_CONTAINER}" pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" --clean --if-exists | gzip > "${target_file}"
  local size=$(du -h "${target_file}" | cut -f1)
  echo "==> Backup complete! File: ${target_file} (Size: ${size})"
}

restore() {
  local source_file="${1:-}"
  if [[ -z "${source_file}" || ! -f "${source_file}" ]]; then
    echo "ERROR: Valid backup file path required."
    usage
  fi

  echo "WARNING: Restoring will overwrite existing data in '${POSTGRES_DB}'."
  read -p "Type 'yes' to proceed: " confirm
  if [[ "${confirm}" != "yes" ]]; then
    echo "Restore cancelled."
    exit 0
  fi

  echo "==> Restoring database from '${source_file}'..."
  gunzip -c "${source_file}" | docker exec -i "${POSTGRES_CONTAINER}" psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}"
  echo "==> Database restore completed successfully."
}

list_backups() {
  echo "==> Existing backups in '${BACKUP_DIR}':"
  ls -lh "${BACKUP_DIR}"/*.sql.gz 2>/dev/null || echo "No backups found."
}

case "${1:-}" in
  backup)
    backup
    ;;
  restore)
    restore "${2:-}"
    ;;
  list)
    list_backups
    ;;
  *)
    usage
    ;;
esac
