import test from 'node:test';
import assert from 'node:assert/strict';
import { bucketIndex, pointsFor } from '../../src/services/rules.js';

test('bucket boundaries', () => {
  assert.deepEqual([0, 5, 6, 10, 11, 30].map(bucketIndex), [0, 0, 1, 1, 2, 2]);
});

test('right bucket earns 10', () => {
  assert.equal(pointsFor('6-10', 8), 10);
  assert.equal(pointsFor('11+', 14), 10);
});

test('neighbouring bucket earns 3', () => {
  assert.equal(pointsFor('0-5', 8), 3);
  assert.equal(pointsFor('11+', 8), 3);
});

test('far bucket and invalid bucket earn 0', () => {
  assert.equal(pointsFor('11+', 3), 0);
  assert.equal(pointsFor('0-5', 12), 0);
  assert.equal(pointsFor('nonsense', 8), 0);
});