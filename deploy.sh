#!/usr/bin/env bash
set -Eeuo pipefail

# ============================================================================
# Futurist Meeting Bot - Production Deploy Script
# Server: 95.181.162.229
# Domains: meet.futurist-ai.ru, meetdata.futurist-ai.ru
# ============================================================================

SSH_HOST="${SSH_HOST:-95.181.162.229}"
SSH_USER="${SSH_USER:-root}"
SSH_PORT="${SSH_PORT:-22}"
SSH_IDENTITY="${SSH_IDENTITY:-}"
REMOTE_DIR="${REMOTE_DIR:-/root/futurist-meeting}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"

SSH_OPTS=(-p "${SSH_PORT}" -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=60 -o ServerAliveCountMax=10)
[[ -n "${SSH_IDENTITY}" ]] && { SSH_OPTS+=(-i "${SSH_IDENTITY}"); }

remote() { ssh "${SSH_OPTS[@]}" "${SSH_USER}@${SSH_HOST}" "bash -lc 'unset DOCKER_HOST; $*'"; }

echo "=== Futurist Meeting Bot Deploy ==="
echo "Target: ${SSH_USER}@${SSH_HOST}:${REMOTE_DIR}"
echo ""

echo "[1/8] Creating remote directory"
ssh "${SSH_OPTS[@]}" "${SSH_USER}@${SSH_HOST}" "mkdir -p '${REMOTE_DIR}'"

echo "[2/8] Syncing files -> ${REMOTE_DIR}"
rsync -az --delete \
  --exclude .git \
  --exclude node_modules \
  --exclude .next \
  --exclude .cache \
  --exclude dist \
  --exclude .idea \
  --exclude .DS_Store \
  --exclude .env \
  --exclude .env.local \
  --exclude "apps/meeting-bot-fork/.git" \
  --exclude "apps/meeting-bot-fork/node_modules" \
  --exclude "final-product/node_modules" \
  --exclude "final-product/.next" \
  -e "ssh ${SSH_OPTS[*]}" \
  ./ "${SSH_USER}@${SSH_HOST}:${REMOTE_DIR}/"

echo "[3/8] Setting up .env files"
remote "cd '${REMOTE_DIR}' && cp .env.prod .env"
remote "cd '${REMOTE_DIR}/final-product' && cp ../.env.prod .env"

echo "[4/8] Starting MinIO and setting up bucket"
remote "cd '${REMOTE_DIR}' && docker compose --env-file .env.prod -f '${COMPOSE_FILE}' up -d minio && sleep 8"
remote "cd '${REMOTE_DIR}' && source .env.prod && docker exec futurist-meeting-minio mc alias set local http://localhost:9000 \$MINIO_ROOT_USER \$MINIO_ROOT_PASSWORD 2>/dev/null || true"
remote "cd '${REMOTE_DIR}' && docker exec futurist-meeting-minio mc mb local/recordings --ignore-existing 2>/dev/null || true"
remote "cd '${REMOTE_DIR}' && docker exec futurist-meeting-minio mc anonymous set download local/recordings 2>/dev/null || true"

echo "[5/8] Building meeting-bot container"
remote "cd '${REMOTE_DIR}' && docker compose --env-file .env.prod -f '${COMPOSE_FILE}' build meeting-bot"

echo "[6/8] Building app container (with env vars from .env.prod)"
remote "cd '${REMOTE_DIR}' && docker compose --env-file .env.prod -f '${COMPOSE_FILE}' build app"

echo "[7/8] Starting all containers"
remote "cd '${REMOTE_DIR}' && docker compose --env-file .env.prod -f '${COMPOSE_FILE}' up -d"

echo "[8/8] Running database migrations"
sleep 5
remote "cd '${REMOTE_DIR}' && docker exec futurist-meeting-app npx prisma db push --skip-generate 2>/dev/null || echo 'Migration may need manual run'"

echo ""
echo "✅ Deploy complete!"
echo ""
echo "📋 Services running on ${SSH_HOST}:"
echo "   - App:           127.0.0.1:3003 → https://meet.futurist-ai.ru"
echo "   - MinIO API:     127.0.0.1:9002 → https://meetdata.futurist-ai.ru"
echo "   - MinIO Console: 127.0.0.1:9003 (internal)"
echo "   - Postgres:      127.0.0.1:5443 (internal)"
echo "   - Redis:         127.0.0.1:6380 (internal)"
echo ""
echo "📋 Check logs: docker compose --env-file .env.prod -f ${COMPOSE_FILE} logs -f"
