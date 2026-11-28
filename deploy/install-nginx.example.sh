# Install example nginx site (portfolio)
# sudo bash deploy/install-nginx.example.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cp "$ROOT/deploy/nginx/sites-available/example.com.conf" /etc/nginx/sites-available/example.com.conf
ln -sf /etc/nginx/sites-available/example.com.conf /etc/nginx/sites-enabled/example.com.conf
nginx -t && systemctl reload nginx
