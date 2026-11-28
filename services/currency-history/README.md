# Currency History API (Currency Chronicle)

Ops timeline per currency: listing, maintenance, rebrand, hacks, delisting, notes.

## Run locally

```bash
npm run start:currency-history
```

Default: `http://127.0.0.1:3104`

## Env

| Variable | Description |
|----------|-------------|
| `CURRENCY_HISTORY_PORT` | HTTP port (default `3104`) |
| `CURRENCY_HISTORY_API_KEY` | Shared secret for web app proxy |
| `DB_HOST` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` | Shared MySQL |
