# Transacteller service

Blockchain transaction monitoring worker: multi-chain pollers, Telegram alerts, encrypted MySQL storage.

## Run

From monorepo root:

```bash
npm run start:transacteller
```

Or from this directory (after `npm install` at root):

```bash
npm start
```

## Layout

- `index.js` — starts all chain monitors
- `src/services/blockchain/` — per-chain checkers
- `src/bot/` — outbound Telegram alerts (config via web dashboard)
- `src/services/database/` — address repo, transfer poller
- `db/` — SQL schemas

## Dashboard

Address/limit management UI lives in `apps/web/src/modules/transacteller/` (not in this service yet).

Future: expose REST API here; web module calls HTTP instead of direct DB.
