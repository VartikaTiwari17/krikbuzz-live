import { Router } from 'express';
import Ball from '../models/Ball.js';
import Prediction from '../models/Prediction.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { getState, bowl, withLock, MATCH_ID, TEAMS } from '../services/simulator.js';
import { BUCKETS, nextOver, leaderboard } from '../services/predictions.js';
import chatRoutes from './chat.js';
import { allow } from '../services/rateLimit.js';
import { answerQuestion } from '../services/ask.js';

const router = Router();

router.param('id', (req, res, next, id) =>
  id === MATCH_ID ? next() : res.status(404).json({ error: 'Match not found' }));

router.get('/', async (req, res) => {
  const { score, innings, target, seq } = await getState();
  res.json({ matches: [{
    id: MATCH_ID, status: 'live', teams: TEAMS.map(t => t.name),
    innings, battingTeam: TEAMS[innings - 1].name, target, lastSeq: seq,
    nextOver: await nextOver(),
    runs: score.runs, wickets: score.wickets, overs: score.overs, runRate: score.runRate,
  }] });
});
router.use('/:id/chat', chatRoutes);
router.get('/:id/balls', async (req, res) => {
  const since = Number(req.query.since) || 0;
  const balls = await Ball.find({ matchId: req.params.id, seq: { $gt: since } }).sort({ seq: 1 }).lean();
  res.json({ balls: balls.map(b => ({ type: 'ball', ...b })) });
});

router.post('/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
  res.json({ ball: await bowl() });
});

router.post('/:id/predictions', requireAuth, async (req, res) => {
  const { innings, over, bucket } = req.body || {};
  if (![1, 2].includes(innings) || !Number.isInteger(over) || !BUCKETS.includes(bucket)) {
    return res.status(400).json({ error: 'innings, over and bucket (0-5, 6-10, 11+) required' });
  }
  // Lock ke andar: check aur save ke beech koi ball nahi aa sakti
  await withLock(async () => {
    const next = await nextOver();
    if (innings !== next.innings || over !== next.over) {
      return res.status(409).json({ error: 'Predictions are open only for the next over', nextOver: next });
    }
    try {
      const prediction = await Prediction.create({
        userId: req.user.id, matchId: req.params.id, game: next.game, innings, over, bucket,
      });
      res.status(201).json({ prediction });
    } catch (err) {
      if (err.code !== 11000) throw err;
      res.status(409).json({ error: 'Already predicted for this over' });
    }
  });
});

router.get('/:id/leaderboard', async (req, res) => {
  res.json({ leaderboard: await leaderboard(req.params.id) });
});

router.post('/:id/ask', requireAuth, async (req, res) => {
  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  if (!question || question.length > 200) return res.status(400).json({ error: 'question required (max 200 chars)' });
  const limit = allow(`ask:${req.user.id}`);
  if (!limit.ok) {
    res.set('Retry-After', String(limit.retryAfter));
    return res.status(429).json({ error: 'Too many questions. Max 5 per 10 seconds.' });
  }
  res.json({ answer: await answerQuestion(question) });
});

export default router;