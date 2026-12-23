import { Router } from 'express';
import Chat from '../models/Chat.js';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { allow } from '../services/rateLimit.js';
import { isAbusive } from '../services/moderation.js';
import { events, MATCH_ID } from '../services/simulator.js';

const router = Router({ mergeParams: true });

router.get('/', async (req, res) => {
  if (req.params.id !== MATCH_ID) return res.status(404).json({ error: 'Match not found' });
  const rows = await Chat.find({ matchId: MATCH_ID }).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ messages: rows.reverse().map(m => ({ type: 'chat', id: m._id, name: m.name, text: m.text, createdAt: m.createdAt })) });
});

router.post('/', requireAuth, async (req, res) => {
  if (req.params.id !== MATCH_ID) return res.status(404).json({ error: 'Match not found' });

  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 300) return res.status(400).json({ error: 'text required (max 300 chars)' });

  const limit = allow(req.user.id);
  if (!limit.ok) {
    res.set('Retry-After', String(limit.retryAfter));
    return res.status(429).json({ error: 'Too many messages. Max 5 per 10 seconds.' });
  }

  if (await isAbusive(text)) return res.status(422).json({ error: 'Message blocked by moderation' });

  const user = await User.findById(req.user.id).select('name').lean();
  const saved = await Chat.create({ matchId: MATCH_ID, userId: req.user.id, name: user?.name || 'Fan', text });
  const message = { type: 'chat', id: saved.id, name: saved.name, text: saved.text, createdAt: saved.createdAt };
  events.emit('chat', message);
  res.status(201).json({ message });
});

export default router;