import { Router } from 'express';
import Ball from '../models/Ball.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { getState, bowl, MATCH_ID, TEAMS } from '../services/simulator.js';

const router = Router();

router.param('id', (req, res, next, id) =>
  id === MATCH_ID ? next() : res.status(404).json({ error: 'Match not found' }));

router.get('/', async (req, res) => {
  const { score, innings, target, seq } = await getState();
  res.json({ matches: [{
    id: MATCH_ID, status: 'live', teams: TEAMS.map(t => t.name),
    innings, battingTeam: TEAMS[innings - 1].name, target, lastSeq: seq,
    runs: score.runs, wickets: score.wickets, overs: score.overs, runRate: score.runRate,
  }] });
});

router.get('/:id/balls', async (req, res) => {
  const since = Number(req.query.since) || 0;
  const balls = await Ball.find({ matchId: req.params.id, seq: { $gt: since } }).sort({ seq: 1 }).lean();
  res.json({ balls: balls.map(b => ({ type: 'ball', ...b })) });
});

router.post('/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
  res.json({ ball: await bowl() });
});

export default router;