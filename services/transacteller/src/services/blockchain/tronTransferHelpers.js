import { encryptHash, encryptTxParty } from '../../utils/transactionCrypto.js';

/** Build encrypted INSERT params for TRON huge-transfer rows. */
export function tronHugeTransferParams({ hash, from, to, contract_type, amount, tokenSymbol, fee }) {
    return [
        encryptHash(hash),
        amount,
        encryptTxParty(from, 'TRON'),
        encryptTxParty(to || '', 'TRON'),
        tokenSymbol,
        contract_type || '',
        fee,
        'TRON',
    ];
}
