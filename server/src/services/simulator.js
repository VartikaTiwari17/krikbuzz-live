import { EventEmitter } from 'node:events';
import Ball from '../models/Ball.js';
import { summarize } from './scorecard.js';

export const events = new EventEmitter();
export const MATCH_ID = 'demo';
export const TEAMS = [
  { name: 'Mumbai Mavericks', players: ['Arjun', 'Kabir', 'Rohan', 'Ishaan', 'Vivaan', 'Aditya', 'Neel', 'Yash', 'Dev', 'Om', 'Tanish'] },
  { name: 'Pune Panthers', players: ['Aarav', 'Reyansh', 'Atharv', 'Krish', 'Dhruv', 'Parth', 'Soham', 'Veer', 'Ansh', 'Rudra', 'Laksh'] },
];

export async function getState() {
  const last = await Ball.findOne({ matchId: MATCH_ID }).sort({ seq: -1 }).lean();
  const game = last?.game ?? 1;
  const innings = last?.innings ?? 1;
  const balls = await Ball.find({ matchId: MATCH_ID, game, innings }).sort({ seq: 1 }).lean();
  const score = summarize(balls);

  let target = null;
  if (innings === 2) {
    const first = await Ball.find({ matchId: MATCH_ID, game, innings: 1 }).lean();
    target = summarize(first).runs + 1;
  }
  const over = score.wickets >= 10 || score.legalBalls >= 120 || (target !== null && score.runs >= target);
  return { seq: last?.seq ?? 0, game, innings, score, target, inningsOver: over };
}

function randomOutcome() {
  const r = Math.random();
  if (r < 0.05) return { runs: 0, extra: null, extraRuns: 0, wicket: true };
  if (r < 0.09) return { runs: 0, extra: 'wide', extraRuns: 1, wicket: false };
  if (r < 0.11) return { runs: 1, extra: 'noball', extraRuns: 1, wicket: false };
  const options = [0, 0, 0, 1, 1, 1, 1, 2, 2, 3, 4, 4, 6];
  return { runs: options[Math.floor(Math.random() * options.length)], extra: null, extraRuns: 0, wicket: false };
}

async function bowlOne() {
  let { seq, game, innings, score, inningsOver } = await getState();
  if (inningsOver) {
    if (innings === 1) innings = 2;
    else {
      game++;
      innings = 1;
      await Ball.deleteMany({ matchId: MATCH_ID, game: { $lt: game - 10 } });
    }
    score = summarize([]);
  }
  const batting = TEAMS[innings - 1];
  const bowling = TEAMS[2 - innings];
  const over = Math.floor(score.legalBalls / 6);

  const ball = await Ball.create({
    matchId: MATCH_ID, seq: seq + 1, game, innings, over,
    ball: (score.legalBalls % 6) + 1,
    batter: batting.players[score.striker],
    bowler: bowling.players[6 + (over % 5)],
    ...randomOutcome(),
  });
  const data = { type: 'ball', ...ball.toObject() };
  events.emit('ball', data);
  return data;
}

// Ek time par ek hi kaam (ball ya prediction), taaki seq aur over clash na ho
let queue = Promise.resolve();
export function withLock(fn) {
  const next = queue.then(fn);
  queue = next.catch(() => {});
  return next;
}
export const bowl = () => withLock(bowlOne);

export function startSimulator() {
  const tick = async () => {
    try { await bowl(); } catch (err) { console.error('Simulator:', err.message); }
    setTimeout(tick, 2000);
  };
  tick();
}