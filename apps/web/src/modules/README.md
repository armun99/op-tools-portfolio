# Frontend modules — one folder per product tool

| Module | Path | Backend | Status |
|--------|------|---------|--------|
| Transacteller | `transacteller/` | `services/transacteller` | active |
| BalanceGuard | `balanceguard/` | `services/balanceguard` | active |
| Conflict System | `conflict-system/` | `services/conflict-system` | active |
| Exchange Deposit Check | `exchange-deposit-check/` | `services/exchange-deposit-check` | active |
| USDT / Toman | `usdt-toman/` | `services/usdt-toman` | active |
| Snapshot Watch | `snapshot-watch/` | `services/snapshot-watch` | active |
| Currency Chronicle | `currency-history/` | `services/currency-history` | active |
| exdiffWatcher | `exdiff/` | `services/exdiff` | active |
| _(template)_ | `_template/` | `services/_template` | — |

**Registry:** all apps are listed in `src/config/apps.registry.ts` (nav + dashboard tiles).

## New module

1. Copy `_template/` → `<name>/`
2. Add `manifest.ts` with hub tiles (if multi-page)
3. Register in `src/config/apps.registry.ts`
4. Add `RoutePermission` in `src/lib/auth.tsx`
5. Add routes under `src/routes/`
6. Use `ToolHubLayout` from `@/components/layout/ToolHubLayout`

```
<name>/
├── manifest.ts          # hub tiles (optional)
├── api/functions.ts     # createServerFn
├── server/              # optional direct DB until HTTP API
├── components/
└── index.ts
```
