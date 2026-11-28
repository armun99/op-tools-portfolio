#!/usr/bin/env bash
# Clean rebuild — no Docker build cache, recreate containers, reload .env.
# Run from repo root on the server after git pull.
#
#   bash deploy/rebuild.sh                    # web + transacteller (default stack)
#   bash deploy/rebuild.sh web                # dashboard / UI only
#   bash deploy/rebuild.sh --extra-tools      # default stack + all optional tools
#   bash deploy/rebuild.sh web exdiff         # specific services only
#   bash deploy/rebuild.sh --profile-chain-fee chain-fee   # only if running fee reporter here
# Prefer deploying chain-fee on its own host: see services/chain-fee/README.md
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

COMPOSE=(docker compose -f docker-compose.production.yml)
PROFILE=()
SERVICES=()

for arg in "$@"; do
  case "$arg" in
    --extra-tools)
      PROFILE+=(--profile extra-tools)
      ;;
    --profile-chain-fee)
      PROFILE+=(--profile chain-fee)
      ;;
    *)
      SERVICES+=("$arg")
      ;;
  esac
done

if [[ ! -f .env ]]; then
  echo "Missing .env — copy from .env.example and fill values first."
  exit 1
fi

echo "==> Building images (no cache)..."
if ((${#SERVICES[@]})); then
  "${COMPOSE[@]}" "${PROFILE[@]}" build --no-cache --pull "${SERVICES[@]}"
else
  "${COMPOSE[@]}" "${PROFILE[@]}" build --no-cache --pull
fi

echo ""
echo "==> Recreating containers..."
if ((${#SERVICES[@]})); then
  "${COMPOSE[@]}" "${PROFILE[@]}" up -d --force-recreate "${SERVICES[@]}"
else
  "${COMPOSE[@]}" "${PROFILE[@]}" up -d --force-recreate
fi

echo ""
echo "==> Container status:"
"${COMPOSE[@]}" "${PROFILE[@]}" ps

echo ""
echo "==> Health check (web on localhost:3000):"
sleep 3
if curl -sf -o /dev/null -w "HTTP %{http_code}\n" http://127.0.0.1:3000/; then
  echo "Web is responding."
else
  echo "Web not ready yet — check logs:"
  echo "  docker compose -f docker-compose.production.yml logs -f web"
fi
