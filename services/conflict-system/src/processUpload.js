import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBlockchainModules, loadXlsx } from './blockchainLoader.js';
import { completeProgress, updateProgress } from './progress.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serviceRoot = path.resolve(__dirname, '..');
const DATA_DIR = path.join(serviceRoot, '.data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const VERIFIED_DIR = path.join(DATA_DIR, 'verified');

function ensureDirs() {
  for (const dir of [DATA_DIR, UPLOAD_DIR, VERIFIED_DIR]) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }
}

function parseExcelBuffer(buffer) {
  const XLSX = loadXlsx();
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetNames = workbook.SheetNames;
  if (!sheetNames.length) throw new Error('No sheets found in Excel file');
  const worksheet = workbook.Sheets[sheetNames[0]];
  const jsonData = XLSX.utils.sheet_to_json(worksheet);
  return { sheetName: sheetNames[0], rows: jsonData };
}

function parseJsonBuffer(buffer) {
  const parsed = JSON.parse(buffer.toString('utf8'));
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object' && Array.isArray(parsed.data)) {
    return parsed.data;
  }
  throw new Error('JSON file must contain an array of transactions');
}

function cleanupOldVerifiedFiles() {
  setTimeout(() => {
    try {
      const files = fs
        .readdirSync(VERIFIED_DIR)
        .filter((f) => f.endsWith('.xlsx'))
        .map((f) => ({
          name: f,
          path: path.join(VERIFIED_DIR, f),
          time: fs.statSync(path.join(VERIFIED_DIR, f)).mtimeMs,
        }))
        .sort((a, b) => b.time - a.time);

      for (const file of files.slice(10)) {
        fs.unlinkSync(file.path);
      }
    } catch {
      // ignore cleanup errors
    }
  }, 2000);
}

export function getVerifiedFilePath(filename) {
  ensureDirs();
  const safeName = path.basename(filename);
  const filePath = path.join(VERIFIED_DIR, safeName);
  if (!filePath.startsWith(VERIFIED_DIR) || !fs.existsSync(filePath)) return null;
  return filePath;
}

export async function processConflictUpload(fileBuffer, originalName, sessionId) {
  ensureDirs();

  updateProgress(sessionId, 0, 'File uploaded successfully, starting processing...');

  const ext = path.extname(originalName).toLowerCase();
  const allowed = ['.xlsx', '.xls', '.json'];
  if (!allowed.includes(ext)) {
    throw new Error('Only .xlsx, .xls, and .json files are allowed');
  }
  if (fileBuffer.length > 10 * 1024 * 1024) {
    throw new Error('File size exceeds 10MB limit');
  }

  const tempPath = path.join(UPLOAD_DIR, `${Date.now()}-${originalName}`);
  fs.writeFileSync(tempPath, fileBuffer);

  try {
    updateProgress(sessionId, 5, 'Reading and parsing file...');

    let originalData;
    if (ext === '.json') {
      originalData = parseJsonBuffer(fileBuffer);
    } else {
      const parsed = parseExcelBuffer(fileBuffer);
      originalData = parsed.rows;
      console.log(`Using sheet ${parsed.sheetName} with ${originalData.length} rows`);
    }

    if (!Array.isArray(originalData)) {
      throw new Error('Parsed data is not an array');
    }

    updateProgress(sessionId, 10, `File parsing completed - ${originalData.length} transactions found`);
    updateProgress(sessionId, 15, 'Initializing blockchain verification system...');

    const networkRegistry = loadBlockchainModules();
    updateProgress(sessionId, 20, 'Categorizing transactions by network...');
    const categorizedTransactions = networkRegistry.categorizeTransactionsByNetwork(originalData);

    const combinedResults = {
      success: false,
      message: '',
      sessionId,
      networkCounts: {},
    };

    const unifiedData = [];
    let totalProcessedTransactions = 0;

    const networksToProcess = Object.entries(categorizedTransactions).filter(
      ([networkName, txs]) =>
        networkName !== 'unknown' && txs.length > 0 && networkRegistry.getService(networkName),
    );

    let processedNetworks = 0;
    const baseProgress = 25;
    const processingProgress = 65;

    for (const [networkName, networkTransactions] of Object.entries(categorizedTransactions)) {
      const txs = networkTransactions;
      if (networkName === 'unknown' || txs.length === 0) continue;

      const service = networkRegistry.getService(networkName);
      if (!service) continue;

      const currentProgress =
        baseProgress + (processedNetworks / Math.max(networksToProcess.length, 1)) * processingProgress;
      updateProgress(
        sessionId,
        currentProgress,
        `Processing ${networkName.toUpperCase()} network - ${txs.length} transactions`,
      );

      const results = await service.processTransactionsUnified(txs);

      for (const result of results) {
        const unifiedRow = {
          ...result.originalTransaction,
          Network: networkName.toUpperCase(),
          'Transaction Hash': result.txHash,
        };

        if (result.transactionStatus === 'Could Not Verify') {
          const reason = result.verificationError || result.error || 'Unknown error';
          unifiedRow.Status = '⚠️ Could Not Verify';
          unifiedRow['Verification Error'] = reason;
        } else {
          unifiedRow.Status = result.transactionStatus || 'Not Found';
        }

        if (result.blockNumber) unifiedRow['Block Number'] = result.blockNumber;
        if (result.timestamp) unifiedRow.Timestamp = result.timestamp;
        unifiedData.push(unifiedRow);
      }

      totalProcessedTransactions += results.length;
      combinedResults.networkCounts[networkName] = results.length;

      processedNetworks++;
      const completedProgress =
        baseProgress + (processedNetworks / Math.max(networksToProcess.length, 1)) * processingProgress;
      updateProgress(
        sessionId,
        completedProgress,
        `${networkName.toUpperCase()} network completed - ${results.length} transactions processed`,
      );
    }

    combinedResults.totalCount = totalProcessedTransactions;

    if (totalProcessedTransactions === 0) {
      const supported = networkRegistry.getRegisteredNetworks().join(', ').toUpperCase();
      combinedResults.message = `No transactions found for supported networks (${supported})`;
      completeProgress(sessionId, combinedResults.message, { completed: true });
      return combinedResults;
    }

    updateProgress(sessionId, 90, 'Generating final report file...');

    let successfulCount = 0;
    let unverifiedCount = 0;
    const unverifiedRows = [];

    for (const row of unifiedData) {
      if (row.Status === '⚠️ Could Not Verify') {
        unverifiedCount++;
        unverifiedRows.push(row);
        continue;
      }
      if (row.Status === 'Success') {
        successfulCount++;
        row.Status =
          '🚨 CRITICAL: Transaction marked as FAILED but is actually SUCCESSFUL on blockchain!';
        row._isCriticalDiscrepancy = true;
      }
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const baseFilename = originalName.replace(/\.[^/.]+$/, '');
    const unifiedFilename = `${baseFilename}_unified_verified_${timestamp}.xlsx`;
    const unifiedFilePath = path.join(VERIFIED_DIR, unifiedFilename);

    const XLSX = loadXlsx();
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(unifiedData);
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Unified Verification Report');

    if (successfulCount > 0) {
      const summaryData = [
        { Alert: '🚨 CRITICAL DISCREPANCIES FOUND', Count: successfulCount },
        { Alert: 'Transactions marked as FAILED in your system', Count: '' },
        { Alert: 'but are actually SUCCESSFUL on blockchain', Count: '' },
        { Alert: '', Count: '' },
        { Alert: 'These require immediate investigation!', Count: '' },
      ];
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(summaryData), '🚨 CRITICAL ALERTS');
    }

    if (unverifiedCount > 0) {
      const unverifiedSheetData = unverifiedRows.map((row, index) => ({
        '#': index + 1,
        Network: row.Network,
        'Transaction Hash': row['Transaction Hash'],
        Status: row.Status,
        'Verification Error': row['Verification Error'],
      }));
      XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.json_to_sheet(unverifiedSheetData),
        '⚠️ Unverified Transactions',
      );
    }

    XLSX.writeFile(workbook, unifiedFilePath);

    combinedResults.success = true;
    combinedResults.unifiedFilename = unifiedFilename;

    const networkBreakdown = Object.entries(combinedResults.networkCounts)
      .map(([network, count]) => `${count} ${network.toUpperCase()}`)
      .join(', ');

    const successfulMessage =
      successfulCount > 0
        ? ` Found ${successfulCount} successful transactions (critical discrepancies)!`
        : ' No successful transactions found in failed transaction list.';

    const unverifiedMessage =
      unverifiedCount > 0
        ? ` ⚠️ ${unverifiedCount} transaction(s) could not be verified after 3 attempts — see report for details.`
        : '';

    combinedResults.message = `Successfully processed ${totalProcessedTransactions} transactions (${networkBreakdown}) in unified report.${successfulMessage}${unverifiedMessage}`;

    if (successfulCount > 0) {
      combinedResults.criticalDiscrepancies = {
        count: successfulCount,
        message: `${successfulCount} failed transactions are actually successful on blockchain!`,
        requiresInvestigation: true,
      };
      combinedResults.discrepancyDetails = unifiedData
        .filter((row) => row._isCriticalDiscrepancy)
        .map((row, index) => ({
          hash: String(row['Transaction Hash'] ?? 'N/A'),
          network: String(row.Network ?? 'Unknown'),
          status: 'SUCCESSFUL (marked as failed in your system)',
          index: index + 1,
        }));
    }

    if (unverifiedCount > 0) {
      combinedResults.unverifiedTransactions = {
        count: unverifiedCount,
        message: `${unverifiedCount} transaction(s) could not be verified on blockchain after 3 attempts.`,
      };
      combinedResults.unverifiedDetails = unverifiedRows.map((row, index) => ({
        hash: String(row['Transaction Hash'] ?? 'N/A'),
        network: String(row.Network ?? 'Unknown'),
        reason: String(row['Verification Error'] ?? 'Unknown error'),
        index: index + 1,
      }));
    }

    completeProgress(sessionId, 'Processing completed successfully!', {
      sessionId,
      totalProcessed: totalProcessedTransactions,
      networkCounts: combinedResults.networkCounts,
      hasDiscrepancies: successfulCount > 0,
      unverifiedCount,
    });

    cleanupOldVerifiedFiles();
    return combinedResults;
  } finally {
    if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
  }
}
