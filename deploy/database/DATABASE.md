# Database server setup (MySQL + phpMyAdmin)

Run this on your **database server**. The app server connects over the network using `DB_HOST` / `EXDIFF_DB_*` in its `.env`.

## What gets created

| Database | Purpose |
|----------|---------|
| `trondatabase` (or your `DB_NAME`) | Transacteller, BalanceGuard, dashboard users, blockchain tx tables |
| `exdiff` | exdiffWatcher sources & excluded symbols |

On first start, Docker runs init scripts in `deploy/database/init/` plus `services/transacteller/trondatabase.sql` (chain / legacy table structures).

## 1. Install Docker (Ubuntu)

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-plugin
sudo usermod -aG docker $USER
# re-login
```

## 2. Copy project and configure

```bash
sudo mkdir -p /opt/op-tools
sudo chown $USER:$USER /opt/op-tools
cd /opt/op-tools
# git clone … OR scp from your PC

cd deploy/database
cp .env.example .env
nano .env   # set DB_PASSWORD and DB_ROOT_PASSWORD (strong, unique)
```

## 3. Start MySQL + phpMyAdmin

From repo root:

```bash
npm run docker:up:database
```

Or from this folder:

```bash
docker compose up -d
```

Check logs:

```bash
docker compose logs -f mysql
docker compose ps
```

## 4. Open phpMyAdmin

phpMyAdmin binds to **127.0.0.1:8080** by default (not public).

From your PC, SSH tunnel:

```bash
ssh -L 8080:127.0.0.1:8080 user@YOUR_DB_SERVER_IP
```

Then open [http://127.0.0.1:8080](http://127.0.0.1:8080)

- **Server:** `mysql` (pre-filled)
- **User:** `root` or `optools` (from `.env`)
- **Password:** `DB_ROOT_PASSWORD` or `DB_PASSWORD`

You should see databases `trondatabase` and `exdiff` with all tables.

## 5. Allow app server to connect

Open MySQL port **only** for your app server IP:

```bash
sudo ufw allow from YOUR_APP_SERVER_IP to any port 3306 proto tcp
sudo ufw enable
```

In the **app server** `.env` (production):

```env
DB_HOST=YOUR_DB_SERVER_IP
DB_USER=optools
DB_PASSWORD=same-as-deploy/database/.env
DB_NAME=trondatabase
DB_PORT=3306

EXDIFF_DB_HOST=YOUR_DB_SERVER_IP
EXDIFF_DB_USER=optools
EXDIFF_DB_PASSWORD=same-as-above
EXDIFF_DB_NAME=exdiff
```

Restart the app stack after updating `.env`:

```bash
bash deploy/production-up.sh
```

## Migrating from old server

If you have data on the old MySQL (e.g. `172.86.124.155`):

```bash
# On old server
mysqldump -u root -p --single-transaction trondatabase > trondatabase.sql
mysqldump -u root -p --single-transaction exdiff > exdiff.sql

# Copy to new server, then:
docker compose -f deploy/database/docker-compose.yml exec -T mysql \
  mysql -u root -p"$DB_ROOT_PASSWORD" trondatabase < trondatabase.sql
docker compose -f deploy/database/docker-compose.yml exec -T mysql \
  mysql -u root -p"$DB_ROOT_PASSWORD" exdiff < exdiff.sql
```

Keep the same `ADDRESS_ENCRYPTION_KEY` in app `.env` so encrypted addresses still decrypt.

## Reset database (empty install)

**This deletes all data:**

```bash
cd deploy/database
docker compose down -v
docker compose up -d
```

## Files

```
deploy/database/
├── docker-compose.yml
├── .env.example
├── DATABASE.md
└── init/
    ├── 02-transacteller-product.sql
    ├── 03-dashboard-auth.sql
    ├── 04-exdiff.sql
    ├── 05-grants.sh
    ├── 06-balanceguard-monitors.sql
    ├── 07-transacteller-input-txs.sql
    └── 08-small-tx-created-at.sql   # created_at on doge/ltc/avax/SOL/ftmtransfers
```

### Existing DB: add `created_at` for small-tx tables

Init SQL only runs on first empty volume. On a live database, open phpMyAdmin → select `trondatabase` → SQL → paste/run `init/08-small-tx-created-at.sql`. Safe to re-run.
