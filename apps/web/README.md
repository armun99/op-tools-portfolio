# Web app — OP Tools dashboard

TanStack Start super-app frontend (formerly op-fluence).

## Dev

From monorepo root:

```bash
npm run dev
```

Runs on Vite dev server (default port in terminal output).

## Module layout

Each product tool has a folder under `src/modules/<name>/`:

- `api/functions.ts` — `createServerFn` handlers
- `server/*.server.ts` — server-only DB/API code
- `index.ts` — exports for routes

Routes: `src/routes/_authed.dashboard.*.tsx`

## Env

Reads monorepo root `.env` (see `modules/transacteller/server/env.server.ts`).

## Demo mode

Without `VITE_API_URL`, auth runs in demo mode (localStorage). Production auth API is separate.
