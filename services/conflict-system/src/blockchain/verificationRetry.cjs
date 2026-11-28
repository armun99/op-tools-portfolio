const MAX_ATTEMPTS = Number(process.env.CONFLICT_VERIFY_MAX_ATTEMPTS || 10);
const BASE_DELAY_MS = Number(process.env.CONFLICT_VERIFY_BASE_DELAY_MS || 500);
const RATE_LIMIT_BASE_DELAY_MS = Number(
  process.env.CONFLICT_VERIFY_RATE_LIMIT_DELAY_MS || 2000,
);

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Only these outcomes mean we actually finished checking status.
 * Anything else (rate limit, API error, empty/bogus response) must be retried.
 */
function hasDefinitiveOnChainStatus(result) {
  if (!result || typeof result !== "object") return false;

  // Never treat rate-limit / mid-flight failures as done
  if (result.rateLimited === true) return false;
  if (result.couldNotVerify === true) return false;

  const status = String(result.transactionStatus || "");

  // Cannot check — no point retrying the same empty row
  if (status === "No Hash Provided" || status === "Invalid Hash") return true;

  // Confirmed missing on-chain
  if (result.definitiveNotFound === true) return true;
  if (
    result.exists === false &&
    (status === "Not Found" || status === "Transaction Not Found") &&
    !result.rateLimited
  ) {
    return true;
  }

  // Real Success / Failed only with receipt evidence
  if (result.exists === true && (status === "Success" || status === "Failed")) {
    if (result.definitive === true) return true;

    const hasReceiptEvidence =
      Number.isFinite(result.blockNumber) ||
      result.receiptStatus != null ||
      (typeof result.from === "string" && result.from.length > 0) ||
      (typeof result.to === "string" && result.to.length > 0);

    return hasReceiptEvidence;
  }

  // Everything else = status was not checked → retry
  return false;
}

/** @deprecated use !hasDefinitiveOnChainStatus — kept name for call sites */
function isRetryableVerificationResult(result) {
  return !hasDefinitiveOnChainStatus(result);
}

function formatFailureReason(lastError, attempts) {
  const reason = lastError || "Unknown error";
  return `Failed after ${attempts} attempts: ${reason}`;
}

function retryDelayMs(attempt, lastResult) {
  const errorText = String(lastResult?.error || lastResult?.transactionStatus || "");
  if (lastResult?.rateLimited || /rate limit|429|max calls/i.test(errorText)) {
    return RATE_LIMIT_BASE_DELAY_MS * attempt;
  }
  return BASE_DELAY_MS * attempt;
}

/**
 * Keep calling verifyFn until we get a definitive on-chain status, or attempts are exhausted.
 * Exhausted attempts → "Could Not Verify" (never a fake Success/Failed).
 * @param {() => Promise<object>} verifyFn
 * @param {string} txHash
 */
async function verifyWithRetry(verifyFn, txHash) {
  let lastError = "Unknown error";

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const result = await verifyFn();

      if (hasDefinitiveOnChainStatus(result)) {
        return result;
      }

      lastError =
        result?.error ||
        result?.transactionStatus ||
        "Status not checked yet (inconclusive response)";

      if (attempt < MAX_ATTEMPTS) {
        const waitMs = retryDelayMs(attempt, result);
        console.warn(
          `⚠️ Retry ${attempt}/${MAX_ATTEMPTS - 1} for ${txHash} (wait ${waitMs}ms): ${lastError}`,
        );
        await delay(waitMs);
        continue;
      }

      return {
        exists: false,
        success: false,
        couldNotVerify: true,
        transactionStatus: "Could Not Verify",
        verificationError: formatFailureReason(lastError, MAX_ATTEMPTS),
        error: formatFailureReason(lastError, MAX_ATTEMPTS),
        txHash,
      };
    } catch (error) {
      lastError = error?.message || String(error);

      if (attempt < MAX_ATTEMPTS) {
        const waitMs = retryDelayMs(attempt, {
          rateLimited: /429|rate limit|max calls/i.test(lastError),
          error: lastError,
        });
        console.warn(
          `⚠️ Retry ${attempt}/${MAX_ATTEMPTS - 1} for ${txHash} (exception, wait ${waitMs}ms): ${lastError}`,
        );
        await delay(waitMs);
        continue;
      }

      return {
        exists: false,
        success: false,
        couldNotVerify: true,
        transactionStatus: "Could Not Verify",
        verificationError: formatFailureReason(lastError, MAX_ATTEMPTS),
        error: formatFailureReason(lastError, MAX_ATTEMPTS),
        txHash,
      };
    }
  }

  return {
    exists: false,
    success: false,
    couldNotVerify: true,
    transactionStatus: "Could Not Verify",
    verificationError: formatFailureReason(lastError, MAX_ATTEMPTS),
    error: formatFailureReason(lastError, MAX_ATTEMPTS),
    txHash,
  };
}

function buildUnifiedVerificationResult(transaction, txHash, verificationResult) {
  if (verificationResult.couldNotVerify) {
    const reason =
      verificationResult.verificationError ||
      verificationResult.error ||
      "Unknown error";
    return {
      originalTransaction: transaction,
      txHash,
      exists: false,
      transactionStatus: "Could Not Verify",
      success: false,
      verificationError: reason,
      error: reason,
    };
  }

  let transactionStatus = verificationResult.transactionStatus;
  if (!transactionStatus) {
    if (!verificationResult.exists) {
      transactionStatus = "Not Found";
    } else if (verificationResult.success) {
      transactionStatus = "Success";
    } else {
      transactionStatus = "Failed";
    }
  }

  return {
    originalTransaction: transaction,
    txHash,
    exists: verificationResult.exists,
    transactionStatus,
    success: verificationResult.success || false,
    blockNumber: verificationResult.blockNumber,
    timestamp: verificationResult.timestamp,
    error: verificationResult.error,
  };
}

module.exports = {
  verifyWithRetry,
  buildUnifiedVerificationResult,
  hasDefinitiveOnChainStatus,
  isRetryableVerificationResult,
  MAX_ATTEMPTS,
};
