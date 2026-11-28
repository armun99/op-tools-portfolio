import axios from 'axios';
import {db} from '../../config/database.js' ;
import { encryptHash, encryptTxParty, encryptContract, encryptedHashParam, encryptHugeTransferRow } from '../../utils/transactionCrypto.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const limitsPath = path.join(__dirname, '..', '..', '..', 'limits.json');
const tokenTransferLimits = JSON.parse(fs.readFileSync(limitsPath, 'utf8'));            
const ETHapiKey = process.env.ETH_API_KEY_FEE_WALLETS || '';
const ETHapiUrl = 'https://api.etherscan.io/v2/api';



async function GetEthTransactions(address) {
    const params = {
        chainid : 1 ,
        module: 'account',
        action: 'txlist',
        address: address,  
        page: 1,
        offset: 20,
        startblock: 0,
        endblock: 99999799,
        sort: 'desc',
        apikey: ETHapiKey
    };

    try {
        const response = await axios.get(ETHapiUrl, { params });
        const transactions = response.data.result;
        if (Array.isArray(transactions)) {
            transactions.forEach(transaction => {
                saveTransaction(transaction);
            });
        } else {
            // console.log('[ETH Coin] No transactions found or invalid response for address:', address);
        }
    } catch (error) {
        console.error('[ETH Coin] Error:', error.message);
    }
}

function saveTransaction(transaction){
    const realValue = transaction.value / Math.pow(10, 18);
    const fee = transaction.gasPrice * transaction.gasUsed;
    const fee_in_network = fee / Math.pow(10, 18);
    const tokenSymbol = 'ETH';
    const contract_type = 'none'; 
    const network = 'ERC20';


    const sql = `
    INSERT INTO ethspndwaltsmntr (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type ,fee, network)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;
    db.query(sql, [
        encryptHash(transaction.hash),
        realValue,
        encryptTxParty(transaction.from, network),
        encryptTxParty(transaction.to, network),
        tokenSymbol,
        encryptContract(contract_type),
        fee_in_network,
        network
    ], (err, result) => {
        if (err) {
           // console.log(err);
           console.error('Database error during insert tron transaction:', err.message);
            return;
        }
        // console.log('[ETH Coin] Transaction saved in ethspndwalts with ID:', result.insertId);
    });
    
    
}

//GetEthTransactions('0x5bc7dB693Cdcb06c81Fc4ff279929BD6e48F7cf9')
export const initEthFee = (address,cycle) => {
    setInterval(async () => {
        GetEthTransactions(address);
    }, cycle);
};