import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import {
  isEtherscanRequest,
  etherscanMinGapMs,
  looksRateLimited,
  normalizeEtherscanPriority,
  normalizeEtherscanOwner,
  waitForEtherscanSlot,
  installAxiosEtherscanQueue,
} from './index.js';

describe('etherscan-queue helpers', () => {
  it('detects etherscan URLs', () => {
    assert.equal(
      isEtherscanRequest({ url: 'https://api.etherscan.io/v2/api' }),
      true,
    );
    assert.equal(
      isEtherscanRequest({
        baseURL: 'https://api.etherscan.io/v2/api',
        url: '/',
      }),
      true,
    );
    assert.equal(isEtherscanRequest({ url: 'https://api.trongrid.io/v1' }), false);
  });

  it('treats only explicit high as high priority', () => {
    assert.equal(normalizeEtherscanPriority('high'), 'high');
    assert.equal(normalizeEtherscanPriority('low'), 'low');
    assert.equal(normalizeEtherscanPriority(undefined), 'low');
  });

  it('treats only snapshot as snapshot owner', () => {
    assert.equal(normalizeEtherscanOwner('snapshot'), 'snapshot');
    assert.equal(normalizeEtherscanOwner('monitor'), 'monitor');
    assert.equal(normalizeEtherscanOwner(undefined), 'monitor');
  });

  it('default gap is under 30/sec', () => {
    const gap = etherscanMinGapMs();
    assert.ok(gap >= 50);
    assert.ok(1000 / gap <= 20);
  });

  it('does not treat numeric balances as rate limits', () => {
    assert.equal(looksRateLimited({ status: '1', result: '429000000' }), false);
    assert.equal(
      looksRateLimited({
        status: '0',
        result: 'Max calls per sec rate limit reached (30/sec)',
      }),
      true,
    );
  });

  it('spaces consecutive local slots', async () => {
    const prev = process.env.ETHERSCAN_MIN_GAP_MS;
    process.env.ETHERSCAN_MIN_GAP_MS = '80';
    try {
      const t0 = Date.now();
      await waitForEtherscanSlot();
      await waitForEtherscanSlot();
      const elapsed = Date.now() - t0;
      assert.ok(elapsed >= 70, `expected >=70ms, got ${elapsed}ms`);
    } finally {
      if (prev === undefined) delete process.env.ETHERSCAN_MIN_GAP_MS;
      else process.env.ETHERSCAN_MIN_GAP_MS = prev;
    }
  });

  it('axios.get interceptor spaces parallel Etherscan calls', async () => {
    const prev = process.env.ETHERSCAN_MIN_GAP_MS;
    process.env.ETHERSCAN_MIN_GAP_MS = '80';
    try {
      installAxiosEtherscanQueue(axios);
      const times = [];
      const client = axios.create({
        adapter: async (config) => {
          times.push(Date.now());
          return {
            data: { status: '1', result: '0' },
            status: 200,
            statusText: 'OK',
            headers: {},
            config,
          };
        },
      });
      await Promise.all([
        client.get('https://api.etherscan.io/v2/api'),
        client.get('https://api.etherscan.io/v2/api'),
        client.get('https://api.etherscan.io/v2/api'),
      ]);
      assert.equal(times.length, 3);
      const span = times[2] - times[0];
      assert.ok(span >= 140, `expected >=140ms between first and last get, got ${span}ms`);
    } finally {
      if (prev === undefined) delete process.env.ETHERSCAN_MIN_GAP_MS;
      else process.env.ETHERSCAN_MIN_GAP_MS = prev;
    }
  });
});
