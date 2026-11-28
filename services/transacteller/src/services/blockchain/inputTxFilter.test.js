import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeEvmAddress,
  isInboundToWatched,
  isUnknownSender,
} from './inputTxFilter.js';

describe('inputTxFilter', () => {
  it('normalizes EVM addresses', () => {
    assert.equal(
      normalizeEvmAddress('0xAbCDEF0000000000000000000000000000000001'),
      '0xabcdef0000000000000000000000000000000001',
    );
  });

  it('detects inbound to watched wallet', () => {
    const watched = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    assert.equal(
      isInboundToWatched({
        from: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        to: watched,
        watchedAddress: watched,
      }),
      true,
    );
    assert.equal(
      isInboundToWatched({
        from: watched,
        to: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        watchedAddress: watched,
      }),
      false,
    );
  });

  it('treats address-book senders as known', () => {
    const book = {
      '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb': 'Known Desk',
    };
    assert.equal(
      isUnknownSender('0xBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB', book),
      false,
    );
    assert.equal(
      isUnknownSender('0xcccccccccccccccccccccccccccccccccccccccc', book),
      true,
    );
  });
});
