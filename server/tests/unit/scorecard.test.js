import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../../src/services/scorecard.js';

const ball = (o = {}) => ({ runs: 0, extra: null, extraRuns: 0, wicket: false, ...o });

test('wides and no-balls add runs but are not legal balls', () => {
  const s = summarize([
    ball({ runs: 4 }),
    ball({ extra: 'wide', extraRuns: 1 }),
    ball({ extra: 'noball', runs: 1, extraRuns: 1 }),
    ball({ wicket: true }),
    ball({ runs: 6 }),
  ]);
  assert.equal(s.runs, 13);
  assert.equal(s.wickets, 1);
  assert.equal(s.legalBalls, 3);
  assert.equal(s.overs, '0.3');
  assert.equal(s.runRate, 26);
});

test('overs roll over after six legal balls', () => {
  assert.equal(summarize(Array.from({ length: 6 }, () => ball())).overs, '1.0');
  assert.equal(summarize(Array.from({ length: 7 }, () => ball())).overs, '1.1');
});

test('empty innings is 0/0 with run rate 0', () => {
  const s = summarize([]);
  assert.deepEqual([s.runs, s.wickets, s.overs, s.runRate], [0, 0, '0.0', 0]);
});

test('run rate is rounded to two decimals', () => {
  const balls = [ball({ runs: 6 }), ball({ runs: 1 }), ...Array.from({ length: 7 }, () => ball())];
  assert.equal(summarize(balls).runRate, 4.67); // 7 runs in 9 balls
});