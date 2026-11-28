# Snapshot Watch — hourly balance snapshots
#
# Watch-list is synced from transacteller_addresses each run.
# EVM: Pro addresstokenbalance → keep Transacteller whitelist contracts
#   (bundled src/data/known-contracts.json; refresh: npm run contracts:sync -w @op-tools/snapshot-watch).
# TRX / SOL / TON: USDT only.
# BTC/BCH/DOGE/LTC/DASH: CryptoAPIs native balance.
# ADA: Cardanoscan. XRP: ripple RPC. SONIC/KCC: Etherscan native.
# DOT: Subscan. FIL: Filfox. SUI: Blockberry.
#
# Local:
#   SNAPSHOT_WATCH_API_KEY=... npm run start:snapshot-watch
#   npm run docker:up:snapshot-watch
#
# Env:
#   SNAPSHOT_WATCH_API_KEY (required)
#   SNAPSHOT_WATCH_PORT (default 3106)
#   SNAPSHOT_WATCH_TZ (default Asia/Tehran)
#   SNAPSHOT_WATCH_SCHEDULE_MINUTE (default 58 — runs at **:58 each hour)
#   SNAPSHOT_WATCH_FETCH_RETRIES (default 3 — non-rate-limit errors)
#   SNAPSHOT_WATCH_RETRY_DELAY_MS (default 10000)
#   SNAPSHOT_WATCH_RATELIMIT_RETRIES (default 60 — keep trying through TronGrid 429s)
#   SNAPSHOT_WATCH_RATELIMIT_DELAY_MS (default 10000 — cool-down after rate limit)
#   SNAPSHOT_WATCH_TRONGRID_API_KEY — required for TRX USDT (TronGrid; snapshot only)
#   SNAPSHOT_WATCH_TRON_GAP_MS (default 500 — delay between TronGrid calls)
#   SNAPSHOT_WATCH_TON_GAP_MS (default 800 — delay between TonCenter calls)
#   SNAPSHOT_WATCH_TONCENTER_API_KEY — optional TonCenter key
#   ETH_SCAN_API_KEY — EVM USDT (Etherscan v2)
#   SOLANA_RPC_URL — optional Solana RPC
#
# TRX = TronGrid. TON USDT = TonCenter jetton API (same as BalanceGuard). Transacteller unchanged.
# Addresses are stored AES-256-GCM encrypted (`enc:v1:…`) via `@op-tools/shared-crypto`.
# The API/dashboard returns decrypted addresses; the worker decrypts only in memory for fetches.
#
# Watch-list is synced from Transacteller each run. Extra wallets can still be added via dashboard.

## Endpoints
| Method | Path | Auth |
|--------|------|------|
| GET | `/health` | none |
| GET | `/api/snapshot-watch/meta` | `X-API-Key` |
| GET/POST | `/api/snapshot-watch/addresses` | `X-API-Key` |
| PATCH/DELETE | `/api/snapshot-watch/addresses/:id` | `X-API-Key` |
| GET | `/api/snapshot-watch/diff?changesOnly=1` | `X-API-Key` |
| GET | `/api/snapshot-watch/totals?runId=` | `X-API-Key` |
| GET | `/api/snapshot-watch/runs` | `X-API-Key` |
| POST | `/api/snapshot-watch/run` | `X-API-Key` |
