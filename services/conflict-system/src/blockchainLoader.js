import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serviceRoot = path.resolve(__dirname, '..');
const blockchainDir = path.join(serviceRoot, 'src/blockchain');

const require = createRequire(path.join(serviceRoot, 'package.json'));

export function loadXlsx() {
  return require('xlsx');
}

export function loadBlockchainModules() {
  if (!fs.existsSync(blockchainDir)) {
    throw new Error(`Blockchain modules directory not found: ${blockchainDir}`);
  }

  const NetworkRegistry = require(path.join(blockchainDir, 'NetworkRegistry.cjs'));
  const EthereumService = require(path.join(blockchainDir, 'EthereumService.cjs'));
  const TonService = require(path.join(blockchainDir, 'TonService.cjs'));
  const ArbitrumService = require(path.join(blockchainDir, 'ArbitrumeService.cjs'));
  const BinanceService = require(path.join(blockchainDir, 'BinanceService.cjs'));
  const PolygonService = require(path.join(blockchainDir, 'PolygonService.cjs'));
  const TronService = require(path.join(blockchainDir, 'TronService.cjs'));

  const registry = new NetworkRegistry();
  registry.registerNetwork('ethereum', EthereumService);
  registry.registerNetwork('ton', TonService);
  registry.registerNetwork('arbitrum', ArbitrumService);
  registry.registerNetwork('binance', BinanceService);
  registry.registerNetwork('polygon', PolygonService);
  registry.registerNetwork('tron', TronService);
  return registry;
}
