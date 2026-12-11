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
  echo "Usage: $0 {backup|restore [--yes] <backup_file>|list}"
  exit 1
}

backup() {
  local target_file="${BACKUP_DIR}/yourmart_db_${TIMESTAMP}.sql.gz"
  local tmp_file="${target_file}.tmp"
  echo "==> Starting database backup for '${POSTGRES_DB}'..."

  # Do NOT pass -t to docker exec; a pseudo-TTY corrupts binary/SQL streams with \r\n
  set +e
  docker exec "${POSTGRES_CONTAINER}" pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" --clean --if-exists | gzip > "${tmp_file}"
  local pipe_status=("${PIPESTATUS[@]}")
  set -e

  if [[ "${pipe_status[0]}" -ne 0 || "${pipe_status[1]}" -ne 0 ]]; then
    rm -f "${tmp_file}"
    echo "ERROR: Backup pipeline failed (pg_dump=${pipe_status[0]}, gzip=${pipe_status[1]})." >&2
    exit 1
  fi

  if [[ ! -s "${tmp_file}" ]] || ! gzip -t "${tmp_file}" 2>/dev/null; then
    rm -f "${tmp_file}"
    echo "ERROR: Backup archive is empty or corrupted." >&2
    exit 1
  fi

  mv "${tmp_file}" "${target_file}"
  local size
  size=$(du -h "${target_file}" | cut -f1)
  echo "==> Backup complete! File: ${target_file} (Size: ${size})"
}

restore() {
  local auto_confirm=false
  local source_file=""

  for arg in "$@"; do
    case "${arg}" in
      --yes|-y)
        auto_confirm=true
        ;;
      *)
        if [[ -z "${source_file}" ]]; then
          source_file="${arg}"
        fi
        ;;
    esac
  done

  if [[ -z "${source_file}" || ! -f "${source_file}" ]]; then
    echo "ERROR: Valid backup file path required." >&2
    usage
  fi

  if [[ ! -s "${source_file}" ]] || ! gzip -t "${source_file}" 2>/dev/null; then
    echo "ERROR: Backup file '${source_file}' is empty or not a valid gzip archive." >&2
    exit 1
  fi

  if [[ "${auto_confirm}" != true ]]; then
    echo "WARNING: Restoring will overwrite existing data in '${POSTGRES_DB}'."
    read -r -p "Type 'yes' to proceed: " confirm
    if [[ "${confirm}" != "yes" ]]; then
      echo "Restore cancelled."
      exit 0
    fi
  fi

  echo "==> Restoring database from '${source_file}'..."
  set +e
  gunzip -c "${source_file}" | docker exec -i "${POSTGRES_CONTAINER}" psql -v ON_ERROR_STOP=1 -U "${POSTGRES_USER}" -d "${POSTGRES_DB}"
  local pipe_status=("${PIPESTATUS[@]}")
  set -e

  if [[ "${pipe_status[0]}" -ne 0 || "${pipe_status[1]}" -ne 0 ]]; then
    echo "ERROR: Restore pipeline failed (gunzip=${pipe_status[0]}, psql=${pipe_status[1]})." >&2
    exit 1
  fi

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
    shift
    restore "$@"
    ;;
  list)
    list_backups
    ;;
  *)
    usage
    ;;
esac
