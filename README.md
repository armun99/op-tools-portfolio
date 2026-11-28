# OP Tools

**An operations dashboard for crypto teams** — one web app, many independent backend workers.

Crypto ops work usually means juggling explorers, exchange UIs, spreadsheets, and Telegram chats. OP Tools pulls those workflows into a **single authenticated dashboard**, while long-running monitors keep watching chains and markets in the background.

> This public repo is a **sanitized portfolio build** of a real ops platform.  
> Secrets, private exchange integrations, and production hostnames were removed. Treat it as an architecture / product showcase.

---

## What problem it solves

For a team that moves and watches crypto across many networks and exchanges, you need answers like:

- Did a large transfer hit one of our wallets?
- Did a wallet balance jump or drop since the last hour?
- Is our listed price out of line with other exchanges?
- Can users deposit/withdraw this asset on exchange X right now?
- Can we prove a disputed on-chain transfer from an Excel case file?

OP Tools is built so **operators use the dashboard**, while **workers do the polling, alerting, and heavy lifting**.

---

## Product overview

```
┌──────────────────────────────────────────────────────────┐
│  Dashboard (apps/web)                                    │
│  Login · permissions · tool hubs · reports / charts      │
└───────────────────────────┬──────────────────────────────┘
                            │ server functions / HTTP
┌───────────────────────────▼──────────────────────────────┐
│  Independent services                                    │
│  chain monitors · balance watchers · price comparators   │
│  deposit checkers · snapshot jobs · conflict reports     │
└───────────────────────────┬──────────────────────────────┘
                            │
              MySQL · explorer APIs · exchange APIs · Telegram
```

**Design idea:** each tool is a module in the UI + (usually) its own Node service. You can run one worker without bringing the whole stack up.

---

## Tools in the dashboard

### 1. Transacteller — on-chain transfer monitoring
Watches configured wallets across many networks (EVM, TRON, BTC/UTXO family, SOL, TON, …).  
When a transfer crosses a threshold, it can raise an alert (e.g. Telegram).  
The dashboard manages monitored addresses, labels, limits, and monitor health.

### 2. BalanceGuard — balance anomaly monitoring
Tracks wallet balances over time and alerts when balances move outside expected ranges.  
Useful for hot wallets / fee wallets where “unexpected drain” matters more than every single tx.

### 3. Snapshot Watch — scheduled balance snapshots
Takes periodic snapshots of wallet holdings (native + known token contracts on EVM).  
Operators compare **previous vs current** runs (hourly report), filter by asset, and see totals.  
Also supports denser short-interval samples for charts.

### 4. ExDiff — exchange price spread watcher
Pulls prices from public exchanges (MEXC, KuCoin, Gate, Bybit, LBank, BingX).  
Compares a configured source price against peers / a reference market (KuCoin in this portfolio build).  
When the spread exceeds a threshold, it can notify Telegram. Sources are edited from the dashboard.

### 5. Exchange deposit / withdrawal status
Checks whether deposit and withdrawal are open for assets on supported exchanges — a common support / ops question that shouldn’t require logging into every venue by hand.

### 6. Conflict System
Ops upload case data (e.g. Excel); the service helps verify disputed crypto transfers against chain data and produce a report for resolution workflows.

### 7. Admin — users & permissions
Role/permission gated access so not every operator can change monitors or upload cases.

---

## Repo layout

```
op-tools/
├── apps/web/                 # TanStack Start dashboard (UI + server functions)
│   └── src/modules/<tool>/   # one folder per product tool
├── services/                 # long-running Node workers
│   ├── transacteller/
│   ├── balanceguard/
│   ├── snapshot-watch/
│   ├── exdiff/
│   ├── exchange-deposit-check/
│   ├── conflict-system/
│   └── …
├── packages/shared-crypto/   # shared address encryption helpers
├── docker-compose*.yml
└── .env.example              # placeholders only
```

---

## Tech stack

| Layer | Choices |
|-------|---------|
| Dashboard | React, TanStack Start / Router, server functions, permissioned routes |
| Workers | Node.js services (npm workspaces) |
| Data | MySQL |
| Chains / markets | Explorer APIs (Etherscan-style v2, etc.), exchange public APIs |
| Alerts | Telegram bots (optional, env-configured) |
| Ops | Docker Compose examples, nginx sample reverse proxy |

---

## Quick start

```bash
cp .env.example .env
# fill placeholders — never commit real keys

npm install
npm run dev                 # dashboard (typically :3000)
npm run start:exdiff        # example background worker
# npm run start:snapshot-watch
# npm run start:transacteller
```

Each service documents its own port / env needs in its folder README when present.

---

## Security notes

- Secrets live in **environment variables** only (`.env` is gitignored)
- Wallet addresses can be stored encrypted via `@op-tools/shared-crypto`
- This public copy has **no live credentials**, no private exchange branding, and no production hostnames
- Sample data / addresses in docs are placeholders

---

## Why this is a portfolio piece

It demonstrates:

- building a **multi-product “super app”** instead of one-off scripts  
- separating **UI orchestration** from **long-running workers**  
- multi-chain / multi-exchange integrations with rate limits and alerts  
- practical ops concerns: permissions, encrypted addresses, scheduled jobs, diffs & totals  

---

## License

MIT — explore freely for learning and interviews.  
Use at your own risk; this is demo-oriented code, not a turnkey production deploy.
