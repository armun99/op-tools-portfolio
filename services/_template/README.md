# Template — new backend service

Copy this folder to `services/<your-service>/` and customize.

## Steps

1. Rename package to `@op-tools/<your-service>` in `package.json`
2. Implement `index.js` (worker loop or HTTP server)
3. Register in root `package.json`: `"start:<name>": "npm run start -w @op-tools/<name>"`
4. Add a compose file block or copy `docker-compose.transacteller.yml` pattern
5. Create matching `apps/web/src/modules/<name>/` and register in `apps.registry.ts`

## Layout

```
services/my-service/
├── package.json
├── index.js
├── Dockerfile              # build context = monorepo root
├── docker-compose.yml      # optional — service-only compose snippet
└── src/bootstrap/loadEnv.js
```

## Docker (external database)

```bash
docker compose -f docker-compose.<your-service>.yml up -d --build
```

Set `DB_HOST` in `.env` to your database host (`host.docker.internal` if MySQL runs on the same machine outside Docker).

See [ARCHITECTURE.md](../../ARCHITECTURE.md).
