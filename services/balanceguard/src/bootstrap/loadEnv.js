import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const candidates = [
    path.resolve(__dirname, '../../../../.env'),
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '../../.env'),
];

export const ENV_PATH = candidates.find((p) => fs.existsSync(p)) ?? candidates[0];

const result = dotenv.config({ path: ENV_PATH, override: true });

if (result.error && result.error.code !== 'ENOENT') {
    console.error('[balanceguard/env] Failed to load .env:', result.error.message);
    console.error(`[balanceguard/env] Tried: ${ENV_PATH}`);
}
