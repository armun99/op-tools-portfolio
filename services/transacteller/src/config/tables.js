/**
 * Transacteller product table names (shared with dashboard-op via env).
 *
 * Production defaults:
 *   transacteller_addresses      — monitored wallets (encrypted)
 *   transacteller_addressbook    — address labels (encrypted)
 *   transacteller_huge_transfers — large transfers → Telegram (partial encryption)
 *   transacteller_limits         — per-token alert thresholds
 */
import '../bootstrap/loadEnv.js';

const USE_TEST_TABLES = process.env.USE_TEST_ADDRESS_TABLES === 'true';

/** Map old env/table names to current production names */
const TABLE_ALIASES = Object.freeze({
    TransactellerAddresses: 'transacteller_addresses',
    addressbook: 'transacteller_addressbook',
    hugetransfers1: 'transacteller_huge_transfers',
    transactellerlimits: 'transacteller_limits',
    TestAddresses: 'transacteller_addresses_test',
    TestAddressBook: 'transacteller_addressbook_test',
});

function resolveTableName(envValue, fallback) {
    if (!envValue) return fallback;
    return TABLE_ALIASES[envValue] || envValue;
}

export const TABLES = Object.freeze({
    monitoringAddresses: resolveTableName(
        process.env.ADDRESS_MONITORING_TABLE,
        USE_TEST_TABLES ? 'transacteller_addresses_test' : 'transacteller_addresses'
    ),

    addressBook: resolveTableName(
        process.env.ADDRESS_BOOK_TABLE,
        USE_TEST_TABLES ? 'transacteller_addressbook_test' : 'transacteller_addressbook'
    ),

    hugeTransfers: resolveTableName(
        process.env.HUGE_TRANSFERS_TABLE,
        'transacteller_huge_transfers'
    ),

    transferLimits: resolveTableName(
        process.env.TRANSFER_LIMITS_TABLE,
        'transacteller_limits'
    ),

    specialMonitors: resolveTableName(
        process.env.SPECIAL_MONITORS_TABLE,
        USE_TEST_TABLES ? 'transacteller_special_monitors_test' : 'transacteller_special_monitors'
    ),

    /** Native TRX transfers below alert limit */
    tronTrxTransfers: resolveTableName(
        process.env.TRON_TRX_TRANSFERS_TABLE,
        'transacteller_tron_trx_transfers'
    ),

    /** TRC20 token transfers below alert limit */
    tronTokenTransfers: resolveTableName(
        process.env.TRON_TOKEN_TRANSFERS_TABLE,
        'transacteller_tron_token_transfers'
    ),

    monitorHealth:
        process.env.TRANSACTELLER_MONITOR_HEALTH_TABLE?.trim() ||
        '',

    inputWatchAddresses: resolveTableName(
        process.env.INPUT_WATCH_ADDRESSES_TABLE,
        USE_TEST_TABLES
            ? 'transacteller_input_watch_addresses_test'
            : 'transacteller_input_watch_addresses',
    ),

    inputTransfers: resolveTableName(
        process.env.INPUT_TRANSFERS_TABLE,
        USE_TEST_TABLES
            ? 'transacteller_input_transfers_test'
            : 'transacteller_input_transfers',
    ),
});

/** Legacy names — used only by migration/rename script */
export const LEGACY_TABLES = Object.freeze({
    monitoringAddresses: 'TransactellerAddresses',
    addressBook: 'addressbook',
    hugeTransfers: 'hugetransfers1',
    transferLimits: 'transactellerlimits',
    testMonitoringAddresses: 'TestAddresses',
    testAddressBook: 'TestAddressBook',
});

export const {
    monitoringAddresses: MONITORING_ADDRESSES_TABLE,
    addressBook: ADDRESS_BOOK_TABLE,
    hugeTransfers: HUGE_TRANSFERS_TABLE,
    transferLimits: TRANSFER_LIMITS_TABLE,
    specialMonitors: SPECIAL_MONITORS_TABLE,
    tronTrxTransfers: TRON_TRX_TRANSFERS_TABLE,
    tronTokenTransfers: TRON_TOKEN_TRANSFERS_TABLE,
    monitorHealth: MONITOR_HEALTH_TABLE,
    inputWatchAddresses: INPUT_WATCH_ADDRESSES_TABLE,
    inputTransfers: INPUT_TRANSFERS_TABLE,
} = TABLES;

console.log(
    `[tables] limits=${TRANSFER_LIMITS_TABLE}, huge_transfers=${HUGE_TRANSFERS_TABLE}, special_monitors=${SPECIAL_MONITORS_TABLE}, tron_trx=${TRON_TRX_TRANSFERS_TABLE}, tron_tokens=${TRON_TOKEN_TRANSFERS_TABLE}, monitor_health=${MONITOR_HEALTH_TABLE}, input_watch=${INPUT_WATCH_ADDRESSES_TABLE}, input_transfers=${INPUT_TRANSFERS_TABLE}`
);
