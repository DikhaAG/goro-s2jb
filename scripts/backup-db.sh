#!/usr/bin/env bash
# Backup PostgreSQL GORO S2JB ke backups/db/goro_backup_<timestamp>.sql.gz (format plain SQL,
# --clean --if-exists, cocok untuk scripts/restore-db.sh). Keluar non-zero bila backup gagal.
#
# Mode docker (default bila Docker terpasang): pg_dump berjalan di dalam kontainer dan memakai
# POSTGRES_USER/POSTGRES_DB milik kontainer, jadi tidak bisa salah sasaran ke Postgres host.
# Mode native (tanpa Docker, atau BACKUP_MODE=native): pg_dump di host memakai DATABASE_URL.
#
# Opsional: BACKUP_DIR, BACKUP_MODE=docker|native, POSTGRES_CONTAINER, RETENTION_DAYS (0 = tanpa pembersihan).
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-${PROJECT_DIR}/backups/db}"
CONTAINER="${POSTGRES_CONTAINER:-goro-postgres}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
TIMESTAMP="$(date +"%Y%m%d_%H%M%S")"
BACKUP_FILE="${BACKUP_DIR}/goro_backup_${TIMESTAMP}.sql.gz"
TMP_FILE="${BACKUP_FILE}.partial"

die() {
  echo "❌ Error: $*" >&2
  exit 1
}

mkdir -p "${BACKUP_DIR}"
trap 'rm -f "${TMP_FILE}"' EXIT

if [ -z "${BACKUP_MODE:-}" ]; then
  if command -v docker >/dev/null 2>&1; then BACKUP_MODE="docker"; else BACKUP_MODE="native"; fi
fi

case "${BACKUP_MODE}" in
  docker)
    DOCKER=(docker)
    if ! docker info >/dev/null 2>&1; then DOCKER=(sudo docker); fi

    running="$("${DOCKER[@]}" inspect -f '{{.State.Running}}' "${CONTAINER}" 2>/dev/null || true)"
    [ "${running}" = "true" ] || die "kontainer ${CONTAINER} tidak berjalan. Jalankan 'docker compose up -d postgres' atau set BACKUP_MODE=native."

    DB_NAME="$("${DOCKER[@]}" exec "${CONTAINER}" printenv POSTGRES_DB)"
    echo "📦 Mencadangkan basis data ${DB_NAME} dari kontainer ${CONTAINER} (${TIMESTAMP})..."

    # Tanpa -t: TTY mengubah LF menjadi CRLF dan merusak dump yang di-pipe.
    if ! "${DOCKER[@]}" exec "${CONTAINER}" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' \
      | gzip > "${TMP_FILE}"; then
      die "pg_dump di kontainer ${CONTAINER} gagal."
    fi
    ;;
  native)
    command -v pg_dump >/dev/null 2>&1 || die "pg_dump tidak ditemukan di host."

    DB_URL="${DATABASE_URL:-}"
    if [ -z "${DB_URL}" ] && [ -f "${PROJECT_DIR}/.env" ]; then
      DB_URL="$(sed -n -E "s/^DATABASE_URL=[\"']?([^\"']*)[\"']?.*$/\1/p" "${PROJECT_DIR}/.env" | tail -n 1)"
    fi
    [ -n "${DB_URL}" ] || die "DATABASE_URL tidak ditemukan di environment maupun ${PROJECT_DIR}/.env."

    # libpq menolak parameter Prisma seperti ?schema=public.
    DB_URL="${DB_URL%%\?*}"
    echo "📦 Mencadangkan basis data ${DB_URL##*/} lewat pg_dump host (${TIMESTAMP})..."

    if ! pg_dump --clean --if-exists -d "${DB_URL}" | gzip > "${TMP_FILE}"; then
      die "pg_dump host gagal."
    fi
    ;;
  *)
    die "BACKUP_MODE tidak dikenal: ${BACKUP_MODE} (pakai docker atau native)."
    ;;
esac

gzip -t "${TMP_FILE}" 2>/dev/null || die "file backup rusak (gzip tidak valid)."
trailer="$(gunzip -c "${TMP_FILE}" | tail -n 5)"
case "${trailer}" in
  *"PostgreSQL database dump complete"*) ;;
  *) die "dump tidak lengkap: penanda akhir pg_dump tidak ditemukan." ;;
esac

mv "${TMP_FILE}" "${BACKUP_FILE}"

FILE_SIZE="$(ls -lh "${BACKUP_FILE}" | awk '{print $5}')"
echo "✅ Salinan basis data berhasil dibuat:"
echo "   File: ${BACKUP_FILE}"
echo "   Ukuran: ${FILE_SIZE}"

if [ "${RETENTION_DAYS}" -gt 0 ]; then
  echo "🧹 Membersihkan berkas cadangan lebih dari ${RETENTION_DAYS} hari..."
  find "${BACKUP_DIR}" -name "goro_backup_*.sql.gz" -type f -mtime "+${RETENTION_DAYS}" -delete
fi

echo "🎉 Proses backup selesai dengan sukses."
