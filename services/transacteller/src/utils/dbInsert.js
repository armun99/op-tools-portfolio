/** MySQL duplicate-key (1062 / ER_DUP_ENTRY) — expected when re-scanning known txs. */
export function isDuplicateKeyError(err) {
    if (!err) return false;
    return err.code === 'ER_DUP_ENTRY' || err.errno === 1062;
}

/** Log insert failures except duplicate-key (already stored). */
export function logInsertError(err, context) {
    if (isDuplicateKeyError(err)) return;
    console.error(context, err.message);
}
