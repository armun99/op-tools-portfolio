#!/usr/bin/env bash
# Build and start the full production Docker stack.
# Run from repo root on the server: bash deploy/production-up.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ ! -f .env ]]; then
  echo "Missing .env — copy from .env.example and fill values first."
  exit 1
fi

missing=()
for key in DB_HOST DB_PASSWORD DB_NAME SESSION_SECRET CONFLICT_SYSTEM_API_KEY EXCHANGE_DEPOSIT_CHECK_API_KEY ETH_SCAN_API_KEY; do
  if ! grep -qE "^${key}=.+" .env 2>/dev/null; then
    missing+=("$key")
  fi
done
if ((${#missing[@]})); then
  echo "Missing or empty in .env:"
  printf '  - %s\n' "${missing[@]}"
  echo ""
  echo "Generate API keys: openssl rand -hex 32"
  echo "If SESSION_SECRET contains \$, escape as \$\$ in .env"
  exit 1
fi

echo "==> Building and starting production stack (includes conflict-system + other extra-tools)..."
docker compose -f docker-compose.production.yml --profile extra-tools up -d --build

echo ""
echo "==> Container status:"
docker compose -f docker-compose.production.yml --profile extra-tools ps

echo ""
echo "==> Health check (web on localhost:3000):"
sleep 3
if curl -sf -o /dev/null -w "HTTP %{http_code}\n" http://127.0.0.1:3000/; then
  echo "Web is responding."
else
  echo "Web not ready yet — check logs:"
  echo "  docker compose -f docker-compose.production.yml logs -f web"
fi

echo ""
echo "==> Tip: conflict-system must be running for /conflictsystem uploads."
echo "  docker compose -f docker-compose.production.yml --profile extra-tools logs -f conflict-system"