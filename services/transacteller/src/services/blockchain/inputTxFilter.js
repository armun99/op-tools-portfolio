export function normalizeEvmAddress(addr) {
  return String(addr || '').trim().toLowerCase();
}

/**
 * True when `to` is the watched wallet and `from` is someone else.
 */
export function isInboundToWatched({ from, to, watchedAddress }) {
  const watched = normalizeEvmAddress(watchedAddress);
  const toN = normalizeEvmAddress(to);
  const fromN = normalizeEvmAddress(from);
  if (!watched || !toN) return false;
  if (toN !== watched) return false;
  if (fromN === watched) return false;
  return true;
}

/**
 * Unknown = sender not present in address-book lookup map (lowercased keys).
 */
export function isUnknownSender(from, addressBookLookup) {
  const key = normalizeEvmAddress(from);
  if (!key) return false;
  return !Object.prototype.hasOwnProperty.call(addressBookLookup || {}, key);
}
