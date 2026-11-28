# Conflict System API

Blockchain transaction verification for the crypto conflict checker.

## Run locally

```bash
# from monorepo root — set CONFLICT_SYSTEM_API_KEY in .env first
npm run start:conflict-system
```

Default: `http://127.0.0.1:3101`

## Env

| Variable | Description |
|----------|-------------|
| `CONFLICT_SYSTEM_PORT` | HTTP port (default `3101`) |
| `CONFLICT_SYSTEM_API_KEY` | Shared secret for web app proxy |
| `ETH_SCAN_API_KEY` | Etherscan v2 API for EVM chains |

Data files: `services/conflict-system/.data/`
