import axios from "axios";
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import { db } from "../../config/database.js";
import { getMonitoringAddresses } from '../database/addressRepository.js';
import { evmCycleGapMs, forEachMonitoredAddress, startMonitorLoop } from '../monitoring/monitorRunner.js';
import { encryptHash, encryptTxParty, encryptContract, encryptedHashParam, encryptHugeTransferRow } from '../../utils/transactionCrypto.js';
import { getEtherscanTxList } from './etherscanTxList.js';
const baseapikey = process.env.BASE_API_KEY || "";
const baseApiUrl = "https://api.etherscan.io/v2/api";

// Fetch BASE limit from ${TRANSFER_LIMITS_TABLE} table
async function fetchBaseLimit() {
  return new Promise((resolve, reject) => {
    db.query(`SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE} WHERE symbol = ?`, ['ETH'], (err, results) => {
      if (err) {
        reject(err);
      } else if (results.length === 0) {
        resolve(0.2); // fallback default
      } else {
        resolve(results[0].limit_value);
      }
    });
  });
}

// Function to get BASE addresses from database
async function getBaseAddresses() {
  return getMonitoringAddresses('BASE');
}

// Function to process addresses with delay
async function processAddressesWithDelay(baseLimit) {
  await forEachMonitoredAddress(
    { network: 'BASE', checker: 'base', delayMs: 4000 },
    async (address) => {
      await GetBaseTransactions(address, baseLimit);
    },
  );
}

// Main function to start monitoring
async function startMonitoring() {
  try {
    const addresses = await getBaseAddresses();
    if (addresses.length === 0) {
      // console.log(`No BASE addresses found in database`);
      return;
    }
    const baseLimit = await fetchBaseLimit();
    // console.log(`Monitoring ${addresses.length} BASE addresses with limit: ${baseLimit}`);
    await processAddressesWithDelay(baseLimit);
    // console.log('Processed BASE addresses:', addresses);
  } catch (error) {
    console.error('Error in BASE monitoring cycle:', error);
  }
}

async function GetBaseTransactions(address, baseLimit = 0.2) {
  const params = {
    chainid: 8453, // Base mainnet chain ID
    module: "account",
    action: "txlist",
    address: address,
    page: 1,
    offset: 20,
    startblock: 0,
    endblock: 99999999,
    sort: "desc",
    apikey: baseapikey,
  };

  try {
    const response = await axios.get(baseApiUrl, { params });
    const transactions = getEtherscanTxList(response.data, { label: 'BASE' });
    for (const transaction of transactions) {
      saveTransaction(transaction, address, baseLimit);
    }
  } catch (error) {
    console.error('Error fetching transactions for address', address, ':', error.message);
    if (error.response) {
      console.error('Response status:', error.response.status);
      console.error('Response data:', error.response.data);
    }
    throw error;
  }
}

function saveTransaction(transaction, currentAddress, baseLimit) {
  const realValue = transaction.value / Math.pow(10, 18);
  const fee = transaction.gasPrice * transaction.gasUsed;
  const fee_in_network = fee / Math.pow(10, 18);
  const tokenSymbol = "ETH";
  const contract_type = "none";
  const network = "BASE";
  if (transaction.to.toLowerCase() === currentAddress.toLowerCase()) {
    // console.log("Transaction is income to the address:", transaction.to);
    return;
  }

  if (realValue > baseLimit) {
    const sql = `
        INSERT INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type ,fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
    db.query(
      sql,
      encryptHugeTransferRow({
        hash: transaction.hash,
        from: transaction.from.toLowerCase(),
        to: transaction.to.toLowerCase(),
        network,
        contract_type,
        amount: realValue,
        tokenSymbol,
        fee: fee_in_network,
      }),
      (err, result) => {
        if (err) {
          console.error(
            "[BASE]Database error during insert BASE transaction into hugetransfers:",
            err.message
          );
          return;
        }
        // console.log(
        //   "BASE Transaction saved in hugetransfers with ID:",
        //   result.insertId
        // );
      }
    );
  }
}

//GetBaseTransactions('0x8474a27Be561b8E40c874810D6435a345619ac34');
export const initbaseTX = (gapMs = evmCycleGapMs('BASE', 30000)) => {
    startMonitorLoop({
        name: 'BASE',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 12000,
    });
};
//startMonitoring();
