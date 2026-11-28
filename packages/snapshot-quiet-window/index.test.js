import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { etherscanQueuePriority } from './index.js';

describe('etherscanQueuePriority', () => {
  it('gives monitors high priority outside the quiet window', () => {
    const prev = process.env.SNAPSHOT_QUIET_WINDOW;
    process.env.SNAPSHOT_QUIET_WINDOW = '0';
    try {
      assert.equal(etherscanQueuePriority('monitor'), 'high');
      assert.equal(etherscanQueuePriority('snapshot'), 'low');
    } finally {
      if (prev === undefined) delete process.env.SNAPSHOT_QUIET_WINDOW;
      else process.env.SNAPSHOT_QUIET_WINDOW = prev;
    }
  });
});
