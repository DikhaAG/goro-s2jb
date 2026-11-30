#!/usr/bin/env bash
# Pulihkan basis data GORO S2JB dari file goro_backup_*.sql.gz buatan scripts/backup-db.sh.
#
# Database tujuan dihapus dan dibuat ulang sebelum diisi, jadi hasilnya persis isi backup: tabel
# dari migrasi yang lebih baru ikut hilang dan tidak mengganggu `prisma migrate deploy` berikutnya.
# Kondisi saat ini dibackup dulu kecuali --no-backup. Mode docker/native sama seperti backup-db.sh.
#
# Opsional: BACKUP_MODE=docker|native, POSTGRES_CONTAINER, BACKUP_DIR (lokasi backup pengaman).
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTAINER="${POSTGRES_CONTAINER:-goro-postgres}"
ASSUME_YES=false
SAFETY_BACKUP=true
BACKUP_FILE=""

usage() {
  echo "Penggunaan: $0 [--yes] [--no-backup] <file.sql.gz>"
  echo "Contoh:     $0 ./backups/db/goro_backup_20261028_120000.sql.gz"
  echo "  --yes        lewati konfirmasi (wajib untuk eksekusi non-interaktif)"
  echo "  --no-backup  jangan backup kondisi database saat ini sebelum dihapus"
}

die() {
  echo "❌ Error: $*" >&2
  exit 1
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    -y|--yes) ASSUME_YES=true ;;
    --no-backup) SAFETY_BACKUP=false ;;
    -h|--help) usage; exit 0 ;;
    -*) usage >&2; die "opsi tidak dikenal: $1" ;;
    *)
      [ -z "${BACKUP_FILE}" ] || { usage >&2; die "hanya satu berkas backup yang diterima."; }
      BACKUP_FILE="$1"
      ;;
  esac
  shift
done

[ -n "${BACKUP_FILE}" ] || { usage >&2; exit 1; }
[ -f "${BACKUP_FILE}" ] || die "berkas backup tidak ditemukan di '${BACKUP_FILE}'."

echo "🔎 Memeriksa berkas backup ${BACKUP_FILE}..."
gzip -t "${BACKUP_FILE}" 2>/dev/null || die "berkas backup rusak (gzip tidak valid)."
trailer="$(gunzip -c "${BACKUP_FILE}" | tail -n 5)"
case "${trailer}" in
  *"PostgreSQL database dump complete"*) ;;
  *) die "berkas backup tidak lengkap: penanda akhir pg_dump tidak ditemukan." ;;
esac

if [ -z "${BACKUP_MODE:-}" ]; then
  if command -v docker >/dev/null 2>&1; then BACKUP_MODE="docker"; else BACKUP_MODE="native"; fi
fi

case "${BACKUP_MODE}" in
  docker)
    DOCKER=(docker)
    if ! docker info >/dev/null 2>&1; then DOCKER=(sudo docker); fi

    running="$("${DOCKER[@]}" inspect -f '{{.State.Running}}' "${CONTAINER}" 2>/dev/null || true)"
    [ "${running}" = "true" ] || die "kontainer ${CONTAINER} tidak berjalan. Jalankan 'docker compose up -d postgres' dulu."

    # Aplikasi yang masih jalan bisa menulis ke database di tengah restore.
    app_running="$("${DOCKER[@]}" ps --format '{{.Names}}' --filter name=goro-web-app --filter name=goro-worker | tr '\n' ' ')"
    [ -z "${app_running// /}" ] || die "kontainer aplikasi masih berjalan (${app_running% }). Hentikan dulu: docker compose stop web-app worker-ocr worker-import"

    DB_NAME="$("${DOCKER[@]}" exec "${CONTAINER}" printenv POSTGRES_DB)"
    TARGET_DESC="${DB_NAME} di kontainer ${CONTAINER}"

    recreate_db() {
      "${DOCKER[@]}" exec "${CONTAINER}" sh -c \
        'dropdb -U "$POSTGRES_USER" --if-exists --force "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
    }
    load_dump() {
      gunzip -c "${BACKUP_FILE}" | "${DOCKER[@]}" exec -i "${CONTAINER}" sh -c \
        'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -q -o /dev/null -v ON_ERROR_STOP=1 --single-transaction'
    }
    ;;
  native)
    command -v psql >/dev/null 2>&1 || die "psql tidak ditemukan di host."

    DB_URL="${DATABASE_URL:-}"
    if [ -z "${DB_URL}" ] && [ -f "${PROJECT_DIR}/.env" ]; then
      DB_URL="$(sed -n -E "s/^DATABASE_URL=[\"']?([^\"']*)[\"']?.*$/\1/p" "${PROJECT_DIR}/.env" | tail -n 1)"
    fi
    [ -n "${DB_URL}" ] || die "DATABASE_URL tidak ditemukan di environment maupun ${PROJECT_DIR}/.env."

    # libpq menolak parameter Prisma seperti ?schema=public.
    DB_URL="${DB_URL%%\?*}"
    DB_NAME="${DB_URL##*/}"
    ADMIN_URL="${DB_URL%/*}/postgres"
    TARGET_DESC="${DB_NAME} (host)"

    recreate_db() {
      psql -q -v ON_ERROR_STOP=1 -d "${ADMIN_URL}" \
        -c "DROP DATABASE IF EXISTS \"${DB_NAME}\" WITH (FORCE)" \
        -c "CREATE DATABASE \"${DB_NAME}\""
    }
    load_dump() {
      gunzip -c "${BACKUP_FILE}" | psql -q -o /dev/null -v ON_ERROR_STOP=1 --single-transaction -d "${DB_URL}"
    }
    ;;
  *)
    die "BACKUP_MODE tidak dikenal: ${BACKUP_MODE} (pakai docker atau native)."
    ;;
esac

echo "⚠️  PERINGATAN: database ${TARGET_DESC} akan DIHAPUS lalu diisi ulang dari ${BACKUP_FILE}."
if [ "${ASSUME_YES}" != true ]; then
  [ -t 0 ] || die "butuh konfirmasi interaktif. Jalankan ulang dengan --yes bila memang disengaja."
  read -r -p "Ketik nama database (${DB_NAME}) untuk melanjutkan: " answer
  [ "${answer}" = "${DB_NAME}" ] || die "nama tidak cocok, restore dibatalkan."
fi

if [ "${SAFETY_BACKUP}" = true ]; then
  echo "📦 Membackup kondisi database saat ini sebelum dihapus..."
  # RETENTION_DAYS=0 agar backup lama yang sedang dipulihkan tidak ikut terhapus.
  BACKUP_MODE="${BACKUP_MODE}" RETENTION_DAYS=0 bash "${PROJECT_DIR}/scripts/backup-db.sh" \
    || die "backup pengaman gagal, restore dibatalkan. Pakai --no-backup bila kondisi saat ini memang tidak perlu disimpan."
fi

echo "🗑️  Membuat ulang database ${DB_NAME}..."
recreate_db || die "gagal menghapus atau membuat ulang database ${DB_NAME}."

echo "♻️  Memulihkan isi backup..."
load_dump || die "restore gagal dan database ${DB_NAME} kini kosong. Ulangi restore, atau pulihkan dari backup pengaman di atas."

echo "✅ Pemulihan database selesai dengan sukses."
echo "ℹ️  web-app menjalankan 'prisma migrate deploy' saat start, jadi pastikan versi kode sudah sesuai backup sebelum menyalakan aplikasi."
