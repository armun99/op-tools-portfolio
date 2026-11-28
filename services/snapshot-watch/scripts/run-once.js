import '../src/bootstrap/loadEnv.js';
import { initEtherscanQueue } from '@op-tools/etherscan-queue';
import { runSnapshotOnce } from '../src/worker.js';

await initEtherscanQueue();
const result = await runSnapshotOnce();
console.log(JSON.stringify(result, null, 2));
process.exit(0);
