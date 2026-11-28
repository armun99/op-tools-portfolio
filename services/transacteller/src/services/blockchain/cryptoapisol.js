/**
 * @deprecated Use solanaCryptoapi.js (initSolCryptoAPI) — native SOL + SPL via cryptoApiClient.
 */
import { cryptoApiClient } from './cryptoApiClient.js';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import { db } from '../../config/database.js';
import { encryptHash, encryptTxParty, encryptContract, encryptedHashParam, encryptHugeTransferRow } from '../../utils/transactionCrypto.js';

// Define your contract address mapping at the top of your file
const CONTRACTS = {
    "HeLp6NuQkmYB4pYWo2zYs22mESHXPQYzXbB8n4V98jwC": { name: "ai16z", limit: 1 },
    "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN": { name: "jupiter", limit: 1 },
    "DF8PTmxCBXLGo7iCUe8BwWxTPf2fYBQR4Xm1z4jMZqW2": { name: "TRUMP", limit: 1 },
    "DzPYCL9R5Ht4AFX6PY1NdjasKoKVp6XcrBvwbNs8etQe": { name: "MEW", limit: 1 },
    "6LA8hRnXNQcGqKwY5oTFVBRPZRgRL7578HV465jsqBiX": { name: "PNUT", limit: 1 },
    "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv": { name: "PENGU", limit: 1 },
    "ED5nyyWEzpPPiWimP8vYm7sD7TD3LAt3Q3gRTWHzPJBY": { name: "MOODENG", limit: 1 },
    "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263": { name: "bonk", limit: 1 },
    "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm": { name: "WIF", limit: 1 },
    "7i5KKsX2weiTkry7jA4ZwSuXGhs5eJBEjY8vVxR4pfRx": { name: "GMT", limit: 1 },
    "PAWSxhjTyNJELywYiYTxCN857utnYmWXu7Q59Vgn6ZQ": { name: "PAWS", limit: 1 },
    "BZLbGTNCSFfoth2GYDtwr7e4imWzpR5jqcUuGEwr646K": { name: "IO", limit: 1 },
    "ukHH6c7mMyiWCf1b9pnWe25TSpkDDt3H5pQZgZ74J82": { name: "BOME", limit: 1 },
    "WENWENvqqNya429ubCdR81ZmD69brwQaaBYY6p3LCpk": { name: "WEN", limit: 1 }

};

async function getAddressData(address) {
    const path = `/addresses-latest/solana/mainnet/${address}/transactions`;
    try {
        const response = await cryptoApiClient.get(path);
        const items = response.data.data.items;

        for (const item of items) {
            try {
                const logEntry = JSON.stringify(item, null, 2) + "\n- - - - - - - - - - - - -\n";
                //fs.appendFileSync("solana_transactions.log", logEntry, "utf8");

                if (item.tokenMovements && item.tokenMovements.length > 0) {
                    // console.log('sol token trx');
                    saveSolTokenTransaction(item, address);
                   // fs.appendFileSync("solana_transactions.log", "sol token trx\n", "utf8");
                }
                if (item.nativeMovements && item.nativeMovements.length > 0) {
                    // console.log('sol native trx');
                    saveSolTransaction(item, address);
                   // fs.appendFileSync("solana_transactions.log", "sol trx\n", "utf8");
                }
            } catch (err) {
               // console.log("solana_transactions.log", `Error processing item: ${err}\n`, "utf8");
            }
        }

    } catch (error) {
        const errMsg = 'Error: ' + (error.response ? JSON.stringify(error.response.data) : error.message) + "\n";
        // console.log("solana_transactions.log", errMsg, "utf8");
        return null;
    }
}

function saveSolTransaction(item, currentaddress) {
    //const transferLimit = tokenTransferLimits.SOL;
    const network = 'SOL';
    const tokenSymbol = 'SOL';
    const contract_type = 'native';
    const senderAddress = item.nativeMovements[0].senderAddress;
    const receiverAddress = item.nativeMovements[0].recipientAddress;
    const amount = item.nativeMovements[0].amount;
    const transaction = item.signature;
    // console.log('transaction', transaction);
    // console.log('amount', amount);  
    // console.log('receiverAddress', receiverAddress);
    // console.log('senderAddress', senderAddress);
    // console.log(' - - - - - - - - - - ')
    const fee = item.fee.amount || 0; // Default to 0 if fee is not provided
    if (senderAddress !== currentaddress){
        // console.log(`[SOL] Skipping transaction: sender address does not match current address. Sender: ${senderAddress}, Current: ${currentaddress}`);
        return; // Skip this case and continue
    }
    if (amount > 2) {
        const sql = `
        INSERT INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;

        db.query(sql, encryptHugeTransferRow({
            hash: transaction,
            from: senderAddress,
            to: receiverAddress,
            network,
            contract_type,
            amount,
            tokenSymbol,
            fee,
        }), (err, result) => {
            if (err) {
                console.error('[SOL] Database error during insert SOL transaction into hugetransfers:', err.message);
                return;
            }
            // console.log('[SOL] Native transaction saved in hugetransfers with ID:', result.insertId);
        });
    } else if (amount > 0.00001) {
        const normalSql = `
        INSERT INTO SOL (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;

        db.query(normalSql, [
            encryptHash(transaction),
            amount,
            encryptTxParty(senderAddress, network),
            encryptTxParty(receiverAddress, network),
            tokenSymbol,
            encryptContract(contract_type),
            fee,
            network
        ], (err, result) => {
            if (err) {
                console.error('[SOL] Database error during insert SOL transaction:', err.message);
                return;
            }
            // console.log('[SOL] Native transaction saved in SOL table with ID:', result.insertId);
        });
    }
}
function saveSolTokenTransaction(item, currentaddress) {
    const network = 'SOL';
    const tokenMovement = item.tokenMovements[0];
    const amount = tokenMovement.amount;
    const hash = item.signature;
    const receiverAddress = tokenMovement.recipientAddress;
    const senderAddress = tokenMovement.senderAddress;
    const contractAddress = tokenMovement.contractAddress;

    // Lookup contract info
    const contractInfo = CONTRACTS[contractAddress] || { name: contractAddress, limit: 1 }; // fallback if not found
    const tokenSymbol = contractInfo.name;
    const contract_type = 'native';
    const limit = contractInfo.limit;
    const fee = item.fee.amount || 0; // Default to 0 if fee is not provided
    if (senderAddress !== currentaddress){
        // console.log(`[SOL] Skipping transaction: sender address does not match current address. Sender: ${senderAddress}, Current: ${currentaddress}`);
        return; // Skip this case and continue
    }
    // Check for missing addresses
    if (!senderAddress || !receiverAddress) {
        // console.log(`[SOL] Skipping token transaction: sender or receiver address is missing. Hash: ${hash}`);
        return; // Skip this case and continue
    }

    // console.log('tokenSymbol', tokenSymbol);
    // console.log('amount', amount);
    // console.log('receiverAddress', receiverAddress);
    // console.log('senderAddress', senderAddress);
    // console.log(' - - - - - - - - - - ');

    if (amount > limit) {
        const sql = `
        INSERT INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;

        db.query(sql, encryptHugeTransferRow({
            hash,
            from: receiverAddress,
            to: senderAddress,
            network,
            contract_type,
            amount,
            tokenSymbol,
            fee,
        }), (err, result) => {
            if (err) {
                console.error('[SOL] Database error during insert SOL token transaction into hugetransfers:', err.message);
                return;
            }
            // console.log('[SOL] token transaction saved in hugetransfers with ID:', result.insertId);
        });
    } else {
        const normalSql = `
        INSERT INTO SOL (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;

        db.query(normalSql, [
            encryptHash(hash),
            amount,
            encryptTxParty(senderAddress, network),
            encryptTxParty(receiverAddress, network),
            tokenSymbol,
            encryptContract(contract_type),
            fee,
            network
        ], (err, result) => {
            if (err) {
                console.error('[SOL] Database error during insert SOL transaction:', err.message);
                return;
            }
            // console.log('[SOL] Native transaction saved in SOL table with ID:', result.insertId);
        });
    }
}
export const initSolV2 = (address, cycle ) => {
    //startMonitoring();
    setInterval(async () => {
        await getAddressData(address);
    }, cycle);
}

//getAddressData('HyAHMkTXVNnM1AQAD7NJtvQmQPNpYtUtRzMDWjZ1p9iS');