import {
    decryptAddress,
    encryptAddress,
    isEncryptedAddress,
} from './addressCrypto.js';
import {
    decryptSensitive,
    encryptSensitive,
    isEncrypted,
    isEncryptionConfigured,
} from './sensitiveCrypto.js';

const HASH_DOMAIN = 'tx-hash';
const CONTRACT_DOMAIN = 'tx-contract';

/** BEP-20 USDT on BSC — handled by startUsdtOnBscCheck (fee=0, dedicated Telegram path) */
export const USDT_BSC_CONTRACT = '0x55d398326f99059ff775485246999027b3197955';

export function isUsdtBscContract(contractAddress) {
    if (!contractAddress) return false;
    return contractAddress.toLowerCase() === USDT_BSC_CONTRACT.toLowerCase();
}

/** Encrypted + legacy plaintext values for SQL matching during/after migration */
export function usdtBscContractDbValues() {
    return [encryptContract(USDT_BSC_CONTRACT), USDT_BSC_CONTRACT.toLowerCase()];
}

const SKIP_ADDRESS_VALUES = new Set(['', 'Multiple', 'Unknown', ' ']);

export function encryptHash(hash) {
    if (!hash) return hash;
    return encryptSensitive(hash, HASH_DOMAIN, (v) => v.toLowerCase());
}

export function decryptHash(value) {
    return decryptSensitive(value);
}

export function encryptContract(value) {
    if (!value) return value;
    return encryptSensitive(value, CONTRACT_DOMAIN, (v) => v.toLowerCase());
}

export function decryptContract(value) {
    return decryptSensitive(value);
}

export function encryptTxParty(address, network = 'TX') {
    if (address == null) return address;
    const trimmed = String(address).trim();
    if (SKIP_ADDRESS_VALUES.has(trimmed)) {
        return trimmed;
    }
    return encryptAddress(trimmed, network);
}

export function decryptTxParty(value) {
    if (value == null) return value;
    if (!isEncryptedAddress(value) && !isEncrypted(value)) {
        return value;
    }
    return decryptAddress(value);
}

export function encryptHugeTransferRow({
    hash,
    from,
    to,
    network,
    contract_type,
    amount,
    tokenSymbol,
    fee,
}) {
    return [
        encryptHash(hash),
        amount,
        encryptTxParty(from, network),
        encryptTxParty(to, network),
        tokenSymbol,
        encryptContract(contract_type),
        fee,
        network,
    ];
}

export function encryptStandardTxRow({
    hash,
    from,
    to,
    fromAddress,
    toAddress,
    network,
    contract_type,
    contractAddress,
    ...amountFields
}) {
    const net = network || 'TX';
    const row = { hash: encryptHash(hash), ...amountFields };

    if (from !== undefined) row.from = encryptTxParty(from, net);
    if (to !== undefined) row.to = encryptTxParty(to, net);
    if (fromAddress !== undefined) row.fromAddress = encryptTxParty(fromAddress, net);
    if (toAddress !== undefined) row.toAddress = encryptTxParty(toAddress, net);
    if (contract_type !== undefined) row.contract_type = encryptContract(contract_type);
    if (contractAddress !== undefined) row.contractAddress = encryptContract(contractAddress);

    return row;
}

export function decryptHugeTransferRow(row) {
    if (!row) return row;

    return {
        ...row,
        hash: decryptHash(row.hash),
        from: decryptTxParty(row.from),
        to: decryptTxParty(row.to),
        contract_type: decryptContract(row.contract_type),
    };
}

export function decryptTxRow(row) {
    if (!row) return row;

    const decrypted = { ...row };
    if (row.hash != null) decrypted.hash = decryptHash(row.hash);
    if (row.from != null) decrypted.from = decryptTxParty(row.from);
    if (row.to != null) decrypted.to = decryptTxParty(row.to);
    if (row.fromAddress != null) decrypted.fromAddress = decryptTxParty(row.fromAddress);
    if (row.toAddress != null) decrypted.toAddress = decryptTxParty(row.toAddress);
    if (row.contract_type != null) decrypted.contract_type = decryptContract(row.contract_type);
    if (row.contractAddress != null) decrypted.contractAddress = decryptContract(row.contractAddress);

    return decrypted;
}

export function encryptedHashParam(hash) {
    return encryptHash(hash);
}

export { isEncryptionConfigured };
