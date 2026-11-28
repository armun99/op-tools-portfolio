import fs from 'fs';

const csvPath =
  'services/transacteller/src/services/blockchain/networks_contracts_2026_10_07_14_00_12_744371+00_00_51nxhy1caifcjgjkcaak6bdxeo.csv';
const lines = fs.readFileSync(csvPath, 'utf8').trim().split(/\r?\n/).slice(1);
const csv = { ETH: new Map(), BSC: new Map() };
for (const line of lines) {
  const parts = line.split(',');
  if (parts.length < 3) continue;
  const net = parts[0].trim().toUpperCase();
  const sym = parts[1].trim();
  const addr = parts[2].trim().toLowerCase();
  if (!/^0x[a-f0-9]{40}$/.test(addr)) continue;
  if (net === 'ETH') csv.ETH.set(addr, sym);
  if (net === 'BSC') csv.BSC.set(addr, sym);
}

function extractAddrs(block) {
  const addrs = new Set();
  for (const m of block.matchAll(/'(0x[a-fA-F0-9]{40})'/g)) {
    addrs.add(m[1].toLowerCase());
  }
  return addrs;
}

function patchFile(filePath, csvMap, networkLabel) {
  const src = fs.readFileSync(filePath, 'utf8');
  const re = /(const whitelistedContracts\s*=\s*\[)([\s\S]*?)(\];)/;
  const m = src.match(re);
  if (!m) {
    console.log('SKIP (no list):', filePath);
    return { added: 0, missing: [] };
  }
  const before = m[1];
  const block = m[2];
  const after = m[3];
  const existing = extractAddrs(block);
  const missing = [...csvMap.entries()].filter(([a]) => !existing.has(a));
  if (!missing.length) {
    console.log('OK already complete:', filePath.split(/[\\/]/).pop(), 'have', existing.size);
    return { added: 0, missing: [] };
  }

  let insert = '';
  if (!block.endsWith('\n')) insert += '\n';
  insert += `    // --- added from networks_contracts CSV (${networkLabel}) 2026-10-14 ---\n`;
  for (const [addr, sym] of missing.sort((a, b) => a[1].localeCompare(b[1]))) {
    const safe = String(sym).replace(/\*\//g, '').slice(0, 40);
    insert += `    '${addr}', // ${safe}\n`;
  }

  const newSrc = src.replace(re, before + block + insert + after);
  const newBlock = newSrc.match(re)[2];
  const newAddrs = [...extractAddrs(newBlock)];
  const dupCheck = new Set();
  let dups = 0;
  for (const a of newAddrs) {
    if (dupCheck.has(a)) dups += 1;
    dupCheck.add(a);
  }
  fs.writeFileSync(filePath, newSrc);
  console.log(
    'UPDATED',
    filePath.split(/[\\/]/).pop(),
    'was',
    existing.size,
    'added',
    missing.length,
    'now unique',
    dupCheck.size,
    'dupLines',
    dups,
  );
  return { added: missing.length, missing };
}

const results = [];
results.push(
  patchFile(
    'services/transacteller/src/services/blockchain/checkEthHW.js',
    csv.ETH,
    'ETH',
  ),
);
results.push(
  patchFile(
    'services/transacteller/src/services/blockchain/ethcollectwallets.js',
    csv.ETH,
    'ETH',
  ),
);
results.push(
  patchFile(
    'services/transacteller/src/services/blockchain/ethterminalwallet.js',
    csv.ETH,
    'ETH',
  ),
);
results.push(
  patchFile(
    'services/transacteller/src/services/blockchain/checkBscToken.js',
    csv.BSC,
    'BSC',
  ),
);
results.push(
  patchFile(
    'services/transacteller/src/services/blockchain/bnbcollectwallets.js',
    csv.BSC,
    'BSC',
  ),
);

console.log('TOTAL added', results.reduce((s, r) => s + r.added, 0));

// verify pass
for (const [file, map, label] of [
  ['services/transacteller/src/services/blockchain/checkEthHW.js', csv.ETH, 'ETH'],
  ['services/transacteller/src/services/blockchain/ethcollectwallets.js', csv.ETH, 'ETH'],
  ['services/transacteller/src/services/blockchain/ethterminalwallet.js', csv.ETH, 'ETH'],
  ['services/transacteller/src/services/blockchain/checkBscToken.js', csv.BSC, 'BSC'],
  ['services/transacteller/src/services/blockchain/bnbcollectwallets.js', csv.BSC, 'BSC'],
]) {
  const src = fs.readFileSync(file, 'utf8');
  const block = src.match(/const whitelistedContracts\s*=\s*\[([\s\S]*?)\];/)[1];
  const addrs = extractAddrs(block);
  const stillMissing = [...map.keys()].filter((a) => !addrs.has(a));
  console.log(
    'VERIFY',
    file.split(/[\\/]/).pop(),
    label,
    'unique',
    addrs.size,
    'stillMissing',
    stillMissing.length,
  );
}
