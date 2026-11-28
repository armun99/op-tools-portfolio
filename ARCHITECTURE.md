# Architecture — OP Tools Super App

## Layers

```
┌─────────────────────────────────────────────────────────┐
│  apps/web (TanStack Start)                              │
│  • Single dashboard, auth, permissions                  │
│  • src/modules/<tool>/ — UI + createServerFn handlers   │
└───────────────────────┬─────────────────────────────────┘
                        │
          Phase 1       │  direct MySQL / shared-crypto
          Phase 2       │  HTTP → service REST API
                        ▼
┌─────────────────────────────────────────────────────────┐
│  services/<tool>/                                       │
│  • Long-running workers (transacteller monitors)        │
│  • Future: REST API per service                         │
└───────────────────────┬─────────────────────────────────┘
                        │
                        ▼
                   MySQL / external APIs
```

## Monorepo conventions

### `apps/web`

- **Only** user-facing UI and server functions that orchestrate calls.
- One folder per product module under `src/modules/<name>/`:

```
modules/transacteller/
├── api/functions.ts      # createServerFn — exposed to routes
├── server/               # DB / external IO (server-only)
│   ├── env.server.ts
│   ├── db.server.ts
│   └── addresses.server.ts
└── index.ts              # public exports for routes
```

- Routes stay in `src/routes/` and import from `@/modules/<name>`.

### `services/<name>/`

- Independent Node process (or future HTTP server).
- Own `package.json`, `@op-tools/<name>` scope.
- Loads `.env` from monorepo root (`../../../../.env` from `src/bootstrap`).

### `packages/`

- Shared code with **no** business logic tied to one tool.
- `@op-tools/shared-crypto` — AES address encryption (used by transacteller worker + web).

## Transacteller today

| Component | Location |
|-----------|----------|
| Chain monitors, Telegram bot | `services/transacteller` |
| Address CRUD in dashboard | `apps/web/src/modules/transacteller` |
| Encrypted storage | MySQL `transacteller_addresses` |

**Migration path:** replace `modules/transacteller/server/*` with an HTTP client calling `services/transacteller/api` when you add REST endpoints.

## BalanceGuard today

| Component | Location |
|-----------|----------|
| Multi-chain balance monitors, Telegram bot | `services/balanceguard` |
| Wallet addresses + limits | MySQL `wallet_addresses`, `currency_limits` |
| Dashboard UI | `apps/web` route `/dashboard/balancecheck` _(planned)_ |

## Conflict System today

| Component | Location |
|-----------|----------|
| Blockchain verify + Excel report | `services/conflict-system` |
| Upload UI + auth proxy | `apps/web/src/modules/conflict-system` |

## Exchange Deposit Check today

| Component | Location |
|-----------|----------|
| Exchange API calls | `services/exchange-deposit-check` |
| Dashboard UI | `apps/web/src/modules/exchange-deposit-check` |

## USDT / Toman today

| Component | Location |
|-----------|----------|
| Public price + depth APIs (BP / Nobitex / Ramzinex / Wallex) | `services/usdt-toman` |
| Compare dashboard | `apps/web/src/modules/usdt-toman` |

Adapted from Aizen-Arbitrage public clients (no trading secrets). Docker profile `extra-tools`; web talks to `http://usdt-toman:3103`. Price history is polled into MySQL `usdt_toman_price_logs` (uses `DB_*`).

## Currency Chronicle today

| Component | Location |
|-----------|----------|
| REST API + MySQL timeline tables | `services/currency-history` |
| Dashboard UI | `apps/web/src/modules/currency-history` |

Manual ops history book per currency (list / maintenance / rebrand / hack / delist). Default port `3104`.

## ExDiff today

| Component | Location |
|-----------|----------|
| Price watcher worker | `services/exdiff` |
| Sources / excluded symbols UI | `apps/web/src/modules/exdiff` |

## Adding a new service (checklist)

1. Copy `services/_template/` → `services/my-tool/`
2. Copy `apps/web/src/modules/_template/` → `apps/web/src/modules/my-tool/`
3. Register in `apps/web/src/config/apps.registry.ts`
4. Add `RoutePermission` in `apps/web/src/lib/auth.tsx`
5. Add dashboard route(s) + `PermissionGate`
6. Root script: `"start:my-tool": "npm run start -w @op-tools/my-tool"`
7. Docker: copy `docker-compose.transacteller.yml` → `docker-compose.my-tool.yml`

### Web layout conventions

| Piece | Location |
|-------|----------|
| App registry (nav + home) | `apps/web/src/config/apps.registry.ts` |
| Hub page (tile grid) | `ToolHubLayout` + module `manifest.ts` |
| Shared UI primitives | `apps/web/src/components/ui/` |
| Product module | `apps/web/src/modules/<name>/` |

## Environment

Single `.env` at repo root for local dev. Production: inject per-service via Docker/K8s secrets.

Shared keys: `DB_*`, `ADDRESS_ENCRYPTION_KEY`, tool-specific API keys prefixed by tool name when possible (`TRANSACTELLER_*`, `BALANCECHECK_*`, …).
