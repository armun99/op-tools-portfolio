import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ENV_PATH = path.resolve(__dirname, '../../../../.env');

const keyBeforeEnvFile = process.env.ADDRESS_ENCRYPTION_KEY;

const result = dotenv.config({ path: ENV_PATH, override: true });

// In Docker, env vars come from compose `env_file` / `environment` — no .env on disk is fine.
if (result.error && result.error.code !== 'ENOENT') {
    console.error('Error loading .env file:', result.error.message);
    console.error(`   Looking for .env at: ${ENV_PATH}`);
}

if (
    keyBeforeEnvFile
    && process.env.ADDRESS_ENCRYPTION_KEY
    && keyBeforeEnvFile !== process.env.ADDRESS_ENCRYPTION_KEY
    && !process.env.ADDRESS_ENCRYPTION_KEY_LEGACY
) {
    process.env.ADDRESS_ENCRYPTION_KEY_LEGACY = keyBeforeEnvFile;
}

if (!process.env.ADDRESS_ENCRYPTION_KEY_LEGACY) {
    console.warn(
        '[env] ADDRESS_ENCRYPTION_KEY_LEGACY is not set. Older encrypted transfer rows may fail to decrypt.'
    );
    console.warn('[env] Add the previous key to .env as ADDRESS_ENCRYPTION_KEY_LEGACY=<old-key>');
}
