/**
 * One-shot seed of snapshot-watch addresses from provided lists.
 * Run: node scripts/seed-snapshot-watch-addresses.js
 */
import '../services/snapshot-watch/src/bootstrap/loadEnv.js';

const BASE = process.env.SNAPSHOT_WATCH_URL?.trim() || 'http://127.0.0.1:3106';
const KEY = process.env.SNAPSHOT_WATCH_API_KEY?.trim();
if (!KEY) {
  console.error('SNAPSHOT_WATCH_API_KEY missing');
  process.exit(1);
}

/** @type {{ network: string, address: string, label: string }[]} */
const ROWS = [
  // —— Sheet 1 (labeled wallets) ——
  { label: 'FX-2-BNB-S2C', address: '0xf24145a496E048e3b29f72FC6433433AbF2Bc864', network: 'BSC' },
  { label: 'ST-2-BNB-S2-D', address: '0x6602c59358579aa2479699C4599D609B15344e36', network: 'BSC' },
  { label: 'ST-1-BNB-S3-1', address: '0xc5C3209Bc27c0955CAa9C20c6697838b7C5Fdf41', network: 'BSC' },
  { label: 'LR-2-BNB-S3', address: '0xF678a501B9166B4A4cFE58B6fCbBB179D4435A30', network: 'BSC' },
  { label: 'ST-2-BNB-S2-2', address: '0x779B9E3ddbc21F2fb9AB576cf862aEFA005e340c', network: 'BSC' },
  { label: 'ST-2-BNB-S1', address: '0x874e7D02e91059D4841e6cfDF3017aF95E06D1E7', network: 'BSC' },
  { label: 'ST-2-BNB-S1-B', address: '0x83328213cd8D3E73Caf38811e742C6FC98beB93D', network: 'BSC' },
  { label: 'ST-2-BNB-S1-5', address: '0x09D3A822eED02294068446669a5247D9725B7A94', network: 'BSC' },
  { label: 'LR-2-Matic-S3', address: '0x2A3CAAC4A4aBdBCDbb3c518eff31BD8f4D7FbD88', network: 'POL' },
  { label: 'ST-2-Ton-S3', address: '0:63b56f08a4e3d060efaa77ca0a5e591964dac7ee3ea4f51678dfe2c24051ac67', network: 'TON' },
  { label: 'LR-2-Arb-S3', address: '0x1B82df0b7771733B6A6bf226DD3f87CdC22C3Df5', network: 'ARB' },
  { label: 'ST-2-Avax-S1', address: '0x874e7D02e91059D4841e6cfDF3017aF95E06D1E7', network: 'AVAX' },
  { label: 'ST-2-ETH-S1-2', address: '0x83328213cd8D3E73Caf38811e742C6FC98beB93D', network: 'ETH' },
  { label: 'LR-2-Arb-S2', address: '0xF678a501B9166B4A4cFE58B6fCbBB179D4435A30', network: 'ARB' },
  { label: 'ST-2-SOL-S2', address: '6wMU2MJUUKgrQjtNtApwCixi9qyyvxu9BVLFTVVWW9oE', network: 'SOL' },
  { label: 'SP-2-Avax-S2', address: '0x84a6517497050Ef784D8Fbc591B8437906cc443b', network: 'AVAX' },
  { label: 'TR-6-TRX', address: 'TSXvLYgMLeXeN95uBemCZqPw8LobMjiept', network: 'TRX' },
  { label: 'ST-2-POL-S1', address: '0x874e7D02e91059D4841e6cfDF3017aF95E06D1E7', network: 'POL' },
  { label: 'SP-1-TRX', address: 'TLbJ752tNpT43sp6W75JGHZYoN7trC6vtk', network: 'TRX' },
  { label: 'SP-2-Matic-S2', address: '0x84a6517497050Ef784D8Fbc591B8437906cc443b', network: 'POL' },
  { label: 'LR-2-Pol-U3', address: '0x975F25d7a50c49790Aa441736368feDAD71933cc', network: 'POL' },
  { label: 'LR-2-Avax-S3', address: '0xD5D2883DAB80F96Aef96Cf2514Ace3aE8639B95d', network: 'AVAX' },
  { label: 'FX-1-ETH-Invops', address: '0x86EeA7F2C37d0d3c8afBE5FCDA5a2743Ea24Dff6', network: 'ETH' },
  { label: 'LR-2-BNB-U3', address: '0xA3d33AB7a4AE4f6595487CD99de4Aa0fDFE82bfa', network: 'BSC' },
  { label: 'TZ-2-ETH-S2', address: '0xC8308Ee6993b02D892BC4b660a9262d7b4a1ec86', network: 'ETH' },
  { label: 'TZ-2-BNB-S2', address: '0xC8308Ee6993b02D892BC4b660a9262d7b4a1ec86', network: 'BSC' },
  { label: 'LR-2-OP-s3', address: '0x246dA24d937d9C47208D49c19D14ACB2E098Cb40', network: 'OP' },
  { label: 'LR-2-TRX-U2', address: 'TQ8DDAQVcof3BRDmuBW7F8evCeJ6XMpVro', network: 'TRX' },
  { label: 'LR-2-Avax-U3', address: '0x6ea0e8Bf60Ce3aed915b3e9E1898a0ECC419DF71', network: 'AVAX' },
  { label: 'LR-2-ETH-S3', address: '0x0595DB3a47bF1A0D34D1FC23Cc4e69f0D01672F9', network: 'ETH' },

  // —— Sheet 2 (hw / hot) — full addresses resolved from codebase ——
  { label: 'hw', address: '0xe4FB46B495A859C864907b3053DC1ef6094bF122', network: 'BSC' },
  { label: 'hw', address: '0x25164C8e19BEFabD4eB8D3B5855E6b725Ee658E7', network: 'POL' },
  { label: 'hw', address: '9uq8arGk62WvkqPUSHyymJvLWQAUYSdjcvkS2c6rdu5B', network: 'SOL' },
  { label: 'hw', address: '0xC3eE39A29E5Cca63324a8ea1137d895514810E03', network: 'ARB' },
  { label: 'hw', address: 'TLCum5EYREphGN41VBuknkxw4wTHBxpGKB', network: 'TRX' },
  { label: 'hw', address: '0xc85C49179afed076353284d75a128bff6315098c', network: 'OP' },
  { label: 'hw', address: '0xdEC723FFD070d8896482b1caE15F1fB295b91c2c', network: 'ETH' },
  { label: 'hw', address: 'TSmFUFCFt6ZuqgFNDG7HTBaSMDzPihCGFM', network: 'TRX' },
  { label: 'hw', address: '0x3c280749c8ec306810d7a0520ec94d73d4c28fdd', network: 'OP' },
  { label: 'hw', address: 'TP9NpQYMJC8e3jvboJKJcLSsx7ZY6E69U2', network: 'TRX' },
  { label: 'hw', address: '0:ceed630f513b0996d7307c14d4950b7e08c06d569d1334c809a6736866f3016e', network: 'TON' },
];

let ok = 0;
let skip = 0;
let fail = 0;

for (const row of ROWS) {
  const res = await fetch(`${BASE}/api/snapshot-watch/addresses`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': KEY,
    },
    body: JSON.stringify({
      network: row.network,
      address: row.address,
      label: row.label,
      asset: 'USDT',
      enabled: true,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok && data.success) {
    ok += 1;
    console.log('OK', row.network, row.label, row.address.slice(0, 12) + '…');
  } else if (String(data.error || '').includes('already exists')) {
    skip += 1;
    console.log('SKIP', row.network, row.label);
  } else {
    fail += 1;
    console.error('FAIL', row.network, row.label, data.error || res.status);
  }
}

console.log(`\nDone: ${ok} added, ${skip} already existed, ${fail} failed (of ${ROWS.length})`);
