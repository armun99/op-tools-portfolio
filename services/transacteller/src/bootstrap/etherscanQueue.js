import axios from 'axios';
import {
  initEtherscanQueue,
  installAxiosEtherscanQueue,
} from '@op-tools/etherscan-queue';

installAxiosEtherscanQueue(axios, {
  owner: 'monitor',
  priority: 'high',
});

/** Resolves once the shared MySQL slot table exists (or local fallback is ready). */
export const etherscanQueueReady = initEtherscanQueue();
