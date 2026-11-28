/**
 * Shared helpers for Etherscan-style explorer APIs (v2 unified + legacy).
 */

function isRateLimitMessage(value) {
  const text = String(value || "").toLowerCase();
  return (
    text.includes("rate limit") ||
    text.includes("max calls") ||
    text.includes("max rate") ||
    text.includes("too many requests") ||
    text.includes("429")
  );
}

/**
 * Detect API responses that are NOT a real transaction receipt.
 * Rate limits often come back as:
 *   { status: '0', message: 'NOTOK', result: 'Max calls per sec rate limit reached (30/sec)' }
 */
function parseExplorerReceiptResponse(data) {
  if (!data || typeof data !== "object") {
    return { kind: "error", error: "Empty explorer response" };
  }

  const result = data.result;
  const message = data.message;
  const status = data.status;

  if (isRateLimitMessage(result) || isRateLimitMessage(message)) {
    return {
      kind: "rate_limited",
      error: String(result || message || "Rate limit reached"),
    };
  }

  if (status === "0" || String(message || "").toUpperCase() === "NOTOK") {
    // NOTOK without a real receipt object — inconclusive / API error
    if (typeof result === "string" || result == null) {
      return {
        kind: "error",
        error: String(result || message || "Explorer NOTOK"),
      };
    }
  }

  // Real receipt is an object with hex fields
  if (result && typeof result === "object" && !Array.isArray(result)) {
    return { kind: "receipt", receipt: result };
  }

  if (result == null || result === "") {
    return { kind: "not_found", error: "Transaction not found" };
  }

  return {
    kind: "error",
    error: typeof result === "string" ? result : "Unexpected explorer response",
  };
}

function receiptToVerificationResult(receipt, txHash) {
  if (!receipt) {
    return {
      exists: false,
      success: false,
      definitiveNotFound: true,
      error: "Transaction not found",
      txHash,
    };
  }

  const isSuccess = receipt.status === "0x1" || receipt.status === "0x01";
  return {
    exists: true,
    success: isSuccess,
    definitive: true,
    transactionStatus: isSuccess ? "Success" : "Failed",
    blockNumber: receipt.blockNumber ? parseInt(receipt.blockNumber, 16) : undefined,
    gasUsed: receipt.gasUsed ? parseInt(receipt.gasUsed, 16) : undefined,
    gasPrice: receipt.effectiveGasPrice
      ? parseInt(receipt.effectiveGasPrice, 16)
      : null,
    from: receipt.from,
    to: receipt.to,
    txHash,
  };
}

function rateLimitedResult(error, txHash) {
  return {
    exists: false,
    success: false,
    rateLimited: true,
    transactionStatus: "Verification Error",
    error: error || "Rate limit reached",
    txHash,
  };
}

function explorerErrorResult(error, txHash) {
  return {
    exists: false,
    success: false,
    transactionStatus: "Verification Error",
    error: error || "Explorer API error",
    txHash,
  };
}

function verificationFromReceiptApi(data, txHash) {
  const parsed = parseExplorerReceiptResponse(data);
  if (parsed.kind === "rate_limited") {
    return rateLimitedResult(parsed.error, txHash);
  }
  if (parsed.kind === "not_found") {
    return {
      exists: false,
      success: false,
      definitiveNotFound: true,
      error: "Transaction not found",
      txHash,
    };
  }
  if (parsed.kind === "receipt") {
    return receiptToVerificationResult(parsed.receipt, txHash);
  }
  // Inconclusive NOTOK / string error — retryable, do not mark as on-chain Failed
  return explorerErrorResult(parsed.error || "Inconclusive explorer response", txHash);
}

module.exports = {
  isRateLimitMessage,
  parseExplorerReceiptResponse,
  receiptToVerificationResult,
  rateLimitedResult,
  explorerErrorResult,
  verificationFromReceiptApi,
};
