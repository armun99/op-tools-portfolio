# OP Tools (Portfolio)

A **monorepo** of crypto operations tools: a shared dashboard plus independent backend services.

This public repository is a **sanitized portfolio / architecture showcase**.  
It is **not** a production deployment dump — secrets, private exchange integrations, and internal infrastructure have been removed or replaced with placeholders.

## What’s inside

| Area | Description |
|------|-------------|
| `apps/web` | TanStack Start dashboard (auth, modules, server functions) |
| `services/*` | Workers: chain monitors, balance checks, exchange price spreads, snapshots, … |
| `packages/shared-crypto` | Shared address encryption helpers |
| Docker Compose files | Optional local/prod-style orchestration examples |

### Highlight modules

- **ExDiff** — compare prices across *public* exchanges (KuCoin used as reference market)
- **Snapshot Watch** — periodic wallet/token balance snapshots with whitelist filtering
- **BalanceGuard / Transacteller** — multi-chain monitoring patterns (API keys via env only)
- **Conflict / deposit-check tooling** — operational workflows exposed through the dashboard

## Quick start

```bash
cp .env.example .env
# fill placeholders only — never commit real keys

npm install
npm run dev                 # dashboard
npm run start:exdiff        # example worker
```

See each service’s README for ports and required env vars.

## Security notes (important)

- All API keys / Telegram tokens / DB passwords come from **environment variables**
- `.env` is gitignored
- No production hostnames, private exchange brands, or live credentials belong in this repo
- Treat any sample wallet addresses in docs as **fictional placeholders**

## License

MIT — feel free to explore the architecture for learning and interviews.
Use at your own risk; this is demo-oriented code.

## Author

Built as a personal engineering portfolio piece demonstrating:
monorepo design, multi-chain ops tooling, and production-minded Node/React structure.
