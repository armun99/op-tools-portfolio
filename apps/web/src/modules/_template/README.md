# Web module template

Copy to `apps/web/src/modules/<name>/`.

```
<name>/
├── index.ts           # public exports + HUB_ITEMS
├── api/functions.ts   # createServerFn handlers
├── server/            # optional — direct DB until HTTP API exists
│   └── *.server.ts
├── components/        # module-specific UI
└── constants.ts
```

Use `ToolHubLayout` from `@/components/layout/ToolHubLayout` for hub pages.
Register the app in `src/config/apps.registry.ts`.
