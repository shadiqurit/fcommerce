#!/usr/bin/env bash
# PicoF-Commerce Automated MySQL 8 Backup Script (Asia/Dhaka)
# Recommended cron (03:00 AM daily):
#   0 3 * * * /opt/picof-commerce/deploy/backup-mysql.sh >> /var/log/picof-backup.log 2>&1

set -euo pipefail

export TZ="Asia/Dhaka"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/picof-commerce}"
DB_NAME="${DB_NAME:-picof_commerce}"
DB_USER="${DB_USER:-picof_user}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y-%m-%d_%H-%M-%S)"
OUT_FILE="${BACKUP_DIR}/${DB_NAME}_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

echo "[${TIMESTAMP}] Starting backup of ${DB_NAME}..."

# Store MySQL credentials securely in ~/.my.cnf (chmod 600) instead of passing -p on command line
mysqldump \
  --single-transaction \
  --quick \
  --routines \
  --triggers \
  --hex-blob \
  -u "${DB_USER}" \
  "${DB_NAME}" | gzip -9 > "${OUT_FILE}"

# Verify archive integrity
gzip -t "${OUT_FILE}"
echo "[${TIMESTAMP}] Backup verified: ${OUT_FILE} ($(du -h "${OUT_FILE}" | cut -f1))"

# Prune backups older than retention period
find "${BACKUP_DIR}" -type f -name "${DB_NAME}_*.sql.gz" -mtime +"${RETENTION_DAYS}" -delete
echo "[${TIMESTAMP}] Retention cleanup complete (kept last ${RETENTION_DAYS} days)."
