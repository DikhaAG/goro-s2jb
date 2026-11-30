#!/usr/bin/env bash
# ==============================================================================
# GORO S2JB - Production Automated Deployment Script (Ubuntu Server)
# Melakukan backup database, pull kode terbaru, build kontainer, dan healthcheck.
# ==============================================================================

set -euo pipefail

# Warna output terminal
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${PROJECT_DIR}"

echo -e "${CYAN}==================================================================${NC}"
echo -e "${BOLD}${CYAN}   🚀 GORO S2JB - OTOMASI DEPLOYMENT PRODUKSI DOCKER             ${NC}"
echo -e "${CYAN}==================================================================${NC}"
echo -e "${BLUE}Waktu Eksekusi : $(date '+%Y-%m-%d %H:%M:%S')${NC}"
echo -e "${BLUE}Direktori Proyek: ${PROJECT_DIR}${NC}\n"

# Dicek sebelum backup agar tidak ada yang tersentuh bila salah posisi. Di branch lain, `git pull origin main`
# mencampur main ke branch itu; perubahan lokal pada berkas ter-track bisa menggagalkan pull di tengah deploy.
CURRENT_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
if [ "${CURRENT_BRANCH}" != "main" ]; then
    echo -e "${RED}❌ Error: branch aktif adalah '${CURRENT_BRANCH}', bukan 'main'. Deployment dibatalkan.${NC}"
    echo -e "${YELLOW}Pindah dulu dengan: git fetch origin && git checkout main${NC}"
    exit 1
fi
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    echo -e "${RED}❌ Error: ada perubahan lokal pada berkas ter-track. Deployment dibatalkan.${NC}"
    git status --short --untracked-files=no
    echo -e "${YELLOW}Periksa perubahan di atas, salin bila perlu, lalu kembalikan dengan: git checkout -- <berkas>${NC}"
    exit 1
fi
# Bila main di server punya commit sendiri, pull akan membuat merge commit diam-diam; berhenti di sini saja.
git fetch origin main
if ! git merge-base --is-ancestor HEAD origin/main; then
    echo -e "${RED}❌ Error: main di server punya commit yang tidak ada di origin/main. Deployment dibatalkan.${NC}"
    echo -e "${YELLOW}Lihat commit itu dengan: git log --oneline origin/main..main${NC}"
    exit 1
fi
PREVIOUS_COMMIT="$(git rev-parse --short HEAD)"

# 1. Pengecekan Ketersediaan Docker & Docker Compose
if ! command -v docker >/dev/null 2>&1; then
    echo -e "${RED}❌ Error: Docker belum terpasang di sistem ini.${NC}"
    exit 1
fi

DOCKER_CMD="docker compose"
if ! docker compose version >/dev/null 2>&1; then
    if command -v docker-compose >/dev/null 2>&1; then
        DOCKER_CMD="docker-compose"
    else
        echo -e "${RED}❌ Error: Docker Compose plugin tidak ditemukan.${NC}"
        exit 1
    fi
fi

# 2. Pencadangan Basis Data Otomatis Sebelum Pembaruan (Pre-Deploy Backup)
if [ -f "${PROJECT_DIR}/scripts/backup-db.sh" ]; then
    echo -e "${YELLOW}[1/5] Melakukan pencadangan basis data otomatis sebelum pembaruan...${NC}"
    if [ "$(sudo docker inspect -f '{{.State.Running}}' goro-postgres 2>/dev/null || true)" = "true" ]; then
        if ! BACKUP_MODE=docker bash "${PROJECT_DIR}/scripts/backup-db.sh"; then
            echo -e "${RED}❌ Backup database gagal. Deployment dibatalkan agar migrasi tidak berjalan tanpa cadangan.${NC}"
            exit 1
        fi
    else
        echo -e "${YELLOW}⚠️ Kontainer goro-postgres belum berjalan (instalasi baru). Backup dilewati.${NC}"
    fi
fi

# 3. Menarik Kode Sumber Terbaru dari Git
echo -e "\n${YELLOW}[2/5] Menarik pembaruan kode dari branch main...${NC}"
if ! git pull --ff-only origin main; then
    echo -e "${RED}❌ Error: git pull --ff-only gagal. Deployment dibatalkan; kontainer lama tetap berjalan.${NC}"
    exit 1
fi
CURRENT_COMMIT="$(git rev-parse --short HEAD)"
echo -e "${BLUE}Kode: ${PREVIOUS_COMMIT} -> ${CURRENT_COMMIT}${NC}"

# 4. Memastikan Berkas Lingkungan (.env) Tersedia
if [ ! -f "${PROJECT_DIR}/.env" ]; then
    echo -e "${YELLOW}⚠️ Berkas .env tidak ditemukan. Menyalin dari .env.example...${NC}"
    cp "${PROJECT_DIR}/.env.example" "${PROJECT_DIR}/.env"
fi

# Port yang benar-benar dipakai compose (`${PORT:-3000}`), supaya healthcheck memeriksa kontainer yang baru jalan.
APP_PORT="$(grep -E '^PORT=' .env | tail -n 1 | cut -d '=' -f2 | tr -d "\"'" || true)"
if [ -z "${APP_PORT}" ]; then
    APP_PORT="3000"
    echo -e "${YELLOW}⚠️ PORT tidak di-set di .env, jadi compose memakai 3000. Pastikan nginx juga mengarah ke port ini.${NC}"
fi

# 5. Membangun dan Menjalankan Kontainer dengan Docker Compose
echo -e "\n${YELLOW}[3/5] Membangun image dan menyalakan kontainer (situs tidak bisa diakses sebentar saat kontainer diganti)...${NC}"
sudo ${DOCKER_CMD} up -d --build

# 6. Menunggu Layanan Siap & Melakukan Health Check Otomatis
# Waktu tunggu 2 menit: web-app menjalankan migrasi Prisma sebelum server Next.js menyala.
echo -e "\n${YELLOW}[4/5] Menunggu inisialisasi kontainer dan healthcheck...${NC}"
MAX_RETRIES=30
RETRY_COUNT=0
HEALTHY=false

while [ "${RETRY_COUNT}" -lt "${MAX_RETRIES}" ]; do
    RETRY_COUNT=$((RETRY_COUNT + 1))
    echo -e "${BLUE}  Pemeriksaan kesehatan [${RETRY_COUNT}/${MAX_RETRIES}] ke port ${APP_PORT}...${NC}"

    if curl -s -f --max-time 5 "http://127.0.0.1:${APP_PORT}/api/health" >/dev/null 2>&1; then
        HEALTHY=true
        break
    fi
    sleep 4
done

if [ "${HEALTHY}" != true ]; then
    echo -e "\n${RED}==================================================================${NC}"
    echo -e "${BOLD}${RED}   ❌ DEPLOYMENT GAGAL: /api/health tidak merespons di port ${APP_PORT}${NC}"
    echo -e "${RED}==================================================================${NC}"
    sudo ${DOCKER_CMD} ps || true
    echo -e "\n${YELLOW}50 baris log terakhir web-app:${NC}"
    sudo ${DOCKER_CMD} logs --tail=50 web-app || true
    echo -e "\n${YELLOW}Untuk kembali ke versi sebelumnya (${PREVIOUS_COMMIT}):${NC}"
    echo -e "  git checkout ${PREVIOUS_COMMIT} && sudo ${DOCKER_CMD} up -d --build"
    echo -e "${YELLOW}Bila migrasi database ikut bermasalah, pulihkan cadangan terbaru:${NC}"
    echo -e "  bash scripts/restore-db.sh backups/db/\$(ls -t backups/db | head -n 1)"
    # Image lama tidak di-prune agar rollback tidak perlu build ulang dari nol.
    exit 1
fi
echo -e "${GREEN}✓ Healthcheck BERHASIL! Aplikasi merespons di port ${APP_PORT}.${NC}"

# 7. Pembersihan Image Gantung (Prune Dangling Images)
echo -e "\n${YELLOW}[5/5] Membersihkan image cache yang tidak lagi digunakan...${NC}"
sudo docker image prune -f >/dev/null 2>&1 || true

# 8. Status Akhir
echo -e "\n${CYAN}==================================================================${NC}"
echo -e "${BOLD}${GREEN}   🎉 DEPLOYMENT SELESAI DENGAN SUKSES!                           ${NC}"
echo -e "${CYAN}==================================================================${NC}"
sudo ${DOCKER_CMD} ps
echo -e "\n${GREEN}🌐 Aplikasi siap digunakan di: http://127.0.0.1:${APP_PORT}${NC}\n"
