# Exchange Deposit Check API

Checks deposit/withdraw status across MEXC, KuCoin, Gate, Bybit, CoinEx, and LBank.

## Run locally

```bash
npm run start:exchange-deposit-check
```

Default: `http://127.0.0.1:3102`

## Env

| Variable | Description |
|----------|-------------|
| `EXCHANGE_DEPOSIT_CHECK_PORT` | HTTP port (default `3102`) |
| `EXCHANGE_DEPOSIT_CHECK_API_KEY` | Shared secret for web app proxy |
| `EXCHANGE_DEPOSIT_*` | Exchange API credentials (see `.env.example`). **LBank is public** — no keys needed. |
