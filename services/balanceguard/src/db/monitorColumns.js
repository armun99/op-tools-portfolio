const MONITOR_COLUMN_ALIASES = {
    threshold: ['threshold', 'limit_value'],
    poll_interval_ms: ['poll_interval_ms', 'cycle_ms'],
    enabled: ['enabled', 'is_active'],
    asset_type: ['asset_type', 'asset'],
};

async function getMonitorTableColumns(database, tableName) {
    const [rows] = await database.query(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
        [tableName],
    );
    return new Set(rows.map((row) => row.COLUMN_NAME));
}

function pickColumn(columns, aliases, fallback) {
    const present = aliases.filter((name) => columns.has(name));
    if (present.length === 0) return fallback;
    return present[0];
}

function normalizeMonitorRow(row) {
    if (!row) return null;

    const threshold = row.threshold ?? row.limit_value ?? 0;
    const poll_interval_ms = row.poll_interval_ms ?? row.cycle_ms ?? 300000;
    const enabled = row.enabled != null ? Boolean(row.enabled) : Boolean(row.is_active ?? 1);
    const asset_type = row.asset_type ?? row.asset ?? 'native';
    const symbol = row.symbol || row.network;
    const decimals = row.decimals ?? 18;

    return {
        ...row,
        threshold,
        poll_interval_ms,
        enabled,
        asset_type,
        symbol,
        decimals,
    };
}

export {
    MONITOR_COLUMN_ALIASES,
    getMonitorTableColumns,
    normalizeMonitorRow,
    pickColumn,
};
