/**
 * Build src/data/known-contracts.json from Transacteller whitelist files.
 * Run from the monorepo (not inside the snapshot-watch image).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectContractsFromSources } from '../src/knownContracts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.join(__dirname, '../src/data/known-contracts.json');

const collected = collectContractsFromSources();
const json = {};
for (const [net, set] of Object.entries(collected)) {
  json[net] = [...set].sort();
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, `${JSON.stringify(json, null, 2)}\n`, 'utf8');
const summary = Object.entries(json)
  .map(([net, addrs]) => `${net} ${addrs.length}`)
  .join(', ');
console.log(`[snapshot-watch] wrote ${outPath}`);
console.log(`[snapshot-watch] known token contracts: ${summary}`);
