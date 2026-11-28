# Transacteller DB access for agents (read-only + decrypt)

You have **read-only** MySQL access. Many sensitive columns are encrypted at rest. Plain `SELECT` returns ciphertext that looks like `enc:v1:...`. You must decrypt those fields with our key before summarizing.

## 1. Connection

| Field | Value |
|--------|--------|
| Engine | MySQL |
| Host | *(provided separately)* |
| Port | `3306` (unless told otherwise) |
| Database | `trondatabase` (or the name you were given) |
| User | `agent_readonly` |
| Password | *(provided separately)* |
| Privilege | `SELECT` only |

Do **not** attempt INSERT/UPDATE/DELETE. Do **not** ask for the app write user or root.

## 2. What the data is

- **Main monitoring tables** store mostly **withdrawals** (outbound from our monitored wallets). Incoming deposits are **not** in those tables by default.
- **Optional inbound** data (if present) lives in tables like `transacteller_input_transfers` — only for wallets on the input watchlist.
- Useful plaintext columns for reports: amounts, token symbols, fees, network labels, timestamps.
- Encrypted columns (when present): **hash**, **from** / **to** (and sometimes `fromAddress` / `toAddress`), **contract** fields (`contract_type`, `contractAddress`).

Encrypted values always start with the prefix:

```text
enc:v1:
```

If a value does **not** start with `enc:v1:`, treat it as **legacy plaintext** and use it as-is.

## 3. Secret you need to decrypt

| Env var | Required | Purpose |
|---------|----------|---------|
| `ADDRESS_ENCRYPTION_KEY` | **Yes** | Primary AES key material |
| `ADDRESS_ENCRYPTION_KEY_LEGACY` | Optional | Only if some old rows fail with the primary key |

You will be given the key string out of band (same key the Transacteller / dashboard app uses). Keep it secret. Never log it. Never commit it.

## 4. Decrypt algorithm (all `enc:v1:` fields)

Hash, address, and contract ciphertext use the **same decrypt routine**. IV and auth tag are embedded in the payload; you do not need domain/context to decrypt.

1. Confirm value starts with `enc:v1:`.
2. Base64-decode the part **after** the prefix.
3. Split bytes:
   - `iv` = bytes `[0 .. 12)`
   - `authTag` = bytes `[12 .. 28)`
   - `ciphertext` = bytes `[28 .. end)`
4. `key` = `SHA-256(ADDRESS_ENCRYPTION_KEY)` as raw 32 bytes (UTF-8 secret string → hash).
5. Decrypt with **AES-256-GCM** using `key`, `iv`, `authTag`.
6. Result is UTF-8 plaintext (tx hash, address, or contract address).

If decrypt fails and `ADDRESS_ENCRYPTION_KEY_LEGACY` is set, retry with that secret.

## 5. Reference implementation (Node.js)

```js
import crypto from 'crypto';
import mysql from 'mysql2/promise';

const PREFIX = 'enc:v1:';

function deriveKey(secret) {
  return crypto.createHash('sha256').update(secret).digest();
}

function decryptEncV1(value, secrets) {
  if (value == null || value === '') return value;
  if (typeof value !== 'string' || !value.startsWith(PREFIX)) return value;

  let lastError;
  for (const secret of secrets) {
    try {
      const key = deriveKey(secret);
      const payload = Buffer.from(value.slice(PREFIX.length), 'base64');
      const iv = payload.subarray(0, 12);
      const authTag = payload.subarray(12, 28);
      const encrypted = payload.subarray(28);
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(authTag);
      return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

function decryptRow(row, secrets) {
  const out = { ...row };
  for (const col of [
    'hash',
    'from',
    'to',
    'fromAddress',
    'toAddress',
    'contract_type',
    'contractAddress',
  ]) {
    if (out[col] != null) out[col] = decryptEncV1(out[col], secrets);
  }
  return out;
}

const secrets = [
  process.env.ADDRESS_ENCRYPTION_KEY,
  process.env.ADDRESS_ENCRYPTION_KEY_LEGACY,
].filter(Boolean);

const pool = await mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,       // agent_readonly
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,   // trondatabase
});

const [rows] = await pool.query(
  `SELECT * FROM hugetransfers1
   WHERE created_at >= NOW() - INTERVAL 1 HOUR
   ORDER BY created_at DESC
   LIMIT 500`,
);

const plain = rows.map((r) => decryptRow(r, secrets));
console.log(plain.slice(0, 3));
```

Python / other languages: same steps (SHA-256 key, AES-256-GCM, layout `iv|tag|ciphertext` after Base64).

## 6. How to query for hourly reports

1. Pick the time window (`created_at` / timestamp column for that table).
2. `SELECT` only what you need; prefer recent windows (e.g. last 1 hour).
3. Decrypt hash / from / to / contract fields.
4. Aggregate by `tokenSymbol`, network, hour, etc.
5. Amounts and symbols are usually already plaintext — do not “decrypt” them.

**Important:** you generally **cannot** `WHERE from = '0xabc...'` on encrypted columns without encrypting the search value the same way the app does. Prefer time-range scans + decrypt in the agent, or ask the team for a reporting API if you need heavy filtered search.

## 7. Suggested tables to start with

Exact names can vary slightly by environment; list tables with `SHOW TABLES LIKE '%transfer%';` / `%transaction%`. Common ones:

- Huge / alert transfers (`hugetransfers1`) — has `created_at` (best for hourly windows)
- Per-network transaction tables (ETH, BSC, TRON, …)
- Small-tx UTXO / alt tables: `doge`, `ltc`, `avax`, `SOL`, `ftmtransfers` (SONIC) — these also have `created_at` after migration `08-small-tx-created-at.sql` (older rows may be `NULL`)
- `transacteller_input_transfers` — inbound only if that feature is in use

## 8. Security rules for the agent

- Use the read-only DB user only.
- Use `ADDRESS_ENCRYPTION_KEY` only to decrypt in memory for analysis.
- Do not write decrypted addresses/hashes into public logs or third-party tools unless the human operator approved it.
- Do not rotate or change the encryption key.
- If decrypt fails for many rows, stop and report — wrong key or wrong DB.

## 9. One-sentence mental model

**MySQL holds the truth (encrypted). `ADDRESS_ENCRYPTION_KEY` unlocks addresses/hashes. You (the agent) only summarize after decrypt.**
