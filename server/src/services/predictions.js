import Ball from '../models/Ball.js';
import Prediction from '../models/Prediction.js';
import { events, getState, MATCH_ID } from './simulator.js';

export const BUCKETS = ['0-5', '6-10', '11+'];

export async function nextOver() {
  const { game, innings, inningsOver } = await getState();
  const last = await Ball.findOne({ matchId: MATCH_ID, game, innings }).sort({ seq: -1 }).lean();
  const over = last ? last.over + 1 : 0;
  if (!inningsOver && over < 20) return { game, innings, over };
  return innings === 1 ? { game, innings: 2, over: 0 } : { game: game + 1, innings: 1, over: 0 };
}

async function scoreOver({ matchId, game, innings, over }) {
  const balls = await Ball.find({ matchId, game, innings, over }).lean();
  if (balls.filter(b => !b.extra).length < 6 && !(await getState()).inningsOver) return;

  const runs = balls.reduce((sum, b) => sum + b.runs + b.extraRuns, 0);
  const actual = runs <= 5 ? 0 : runs <= 10 ? 1 : 2;
  for (const [i, bucket] of BUCKETS.entries()) {
    const distance = Math.abs(i - actual);
    const points = distance === 0 ? 10 : distance === 1 ? 3 : 0;
    await Prediction.updateMany({ matchId, game, innings, over, bucket, points: null }, { points });
  }
}

export function startScoring() {
  events.on('ball', ball => scoreOver(ball).catch(err => console.error('Scoring:', err.message)));
}

export function leaderboard(matchId) {
  return Prediction.aggregate([
    { $match: { matchId, points: { $ne: null } } },
    { $group: { _id: '$userId', points: { $sum: '$points' }, predictions: { $sum: 1 } } },
    { $sort: { points: -1, _id: 1 } },
    { $limit: 20 },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
    { $project: { _id: 0, userId: '$_id', name: { $first: '$user.name' }, points: 1, predictions: 1 } },
  ]);
}