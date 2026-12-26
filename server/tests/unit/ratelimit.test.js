import test from 'node:test';
import assert from 'node:assert/strict';
import { allow } from '../../src/services/rateLimit.js';

test('allows 5 messages then blocks the 6th', () => {
  for (let i = 0; i < 5; i++) assert.equal(allow('user-a').ok, true);
  const sixth = allow('user-a');
  assert.equal(sixth.ok, false);
  assert.ok(sixth.retryAfter >= 1);
});

test('limits are per user', () => {
  for (let i = 0; i < 5; i++) allow('user-b');
  assert.equal(allow('user-c').ok, true);
});

test('window slides: allowed again after it passes', async () => {
  assert.equal(allow('user-d', 2, 50).ok, true);
  assert.equal(allow('user-d', 2, 50).ok, true);
  assert.equal(allow('user-d', 2, 50).ok, false);
  await new Promise(r => setTimeout(r, 70));
  assert.equal(allow('user-d', 2, 50).ok, true);
});