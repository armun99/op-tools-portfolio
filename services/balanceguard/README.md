# BalanceGuard

Multi-chain wallet balance monitoring worker. Reads custom monitor rules from MySQL and sends Telegram alerts when a balance drops below its threshold.

## Run locally

From monorepo root:

```bash
npm run start:balanceguard
```

## Docker (external database)

```bash
npm run docker:up:balanceguard
```

Or with the full production stack:

```bash
docker compose -f docker-compose.production.yml up -d --build balanceguard
```

## Custom monitors

Each row in `balanceguard_monitors` defines one check:

| Field | Description |
|-------|-------------|
| `label` | Display name in alerts |
| `network` | TRX, ETH, BNB, SOL, TON, ARB, MATIC, OP, SONIC, SUI, XRP |
| `address` | Wallet address (encrypted in DB) |
| `asset_type` | `native` or `token` |
| `contract_address` | Token/jetton/mint contract (required for tokens) |
| `symbol` | ETH, USDT, etc. |
| `decimals` | Token decimals |
| `threshold` | Alert when balance falls below this value |
| `poll_interval_ms` | Check interval (min 60000) |
| `enabled` | 1 = active |

Configure monitors in the dashboard: **BalanceGuard → Monitors** (`/dashboard/balancecheck/monitors`).

The worker reloads enabled monitors every ~60 seconds — no restart needed after adding or editing rules.

## Database tables

| Table | Purpose |
|-------|---------|
| `balanceguard_monitors` | Custom per-address balance rules (primary) |
| `wallet_addresses` | Legacy wallet store |
| `currency_limits` | Legacy threshold store |

SQL: `db/schema.sql`, `db/balanceguard-monitors.sql`

## Env

See root `.env.example`:

- `BALANCEGUARD_TELEGRAM_*` or shared `TELEGRAM_*`
- `ETHERSCAN_KEY` — EVM chains
- `TRONSCAN_API_KEYS` — comma-separated TronScan keys
- `SONICSCAN_API_KEY`, `SUI_API_KEY`, `SOLANA_RPC_URL`

Addresses are encrypted with `ADDRESS_ENCRYPTION_KEY` (same as Transacteller).
