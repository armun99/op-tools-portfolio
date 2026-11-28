# ExDiff Watcher

Compares cryptocurrency prices across **public** exchanges (MEXC, KuCoin, Gate, Bybit, LBank, BingX) and sends Telegram alerts when spreads exceed configured thresholds.

KuCoin is used as the neutral **reference market** for internal-vs-source checks. Sources are managed from the dashboard.

## Run

```bash
cp ../../.env.example ../../.env   # fill DB + Telegram placeholders
npm run start:exdiff
```

Price dump files (`*_prices.txt`) are generated at runtime and gitignored.
