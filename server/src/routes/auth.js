import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const router = Router();
const adminEmail = () => (process.env.ADMIN_EMAIL || '').trim().toLowerCase();

const reply = (res, user, status = 200) => {
  const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.status(status).json({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  });
};

router.post('/signup', async (req, res) => {
  const { email, password, name } = req.body || {};
  if ([email, password, name].some(v => typeof v !== 'string' || !v.trim()) || password.length < 6 || password.length > 72) {
    return res.status(400).json({ error: 'name, email and password (6 to 72 characters) required' });
  }
  try {
    const passwordHash = await bcrypt.hash(password, 10);
    // Role body se kabhi nahi aata: sirf server ke ADMIN_EMAIL se match hone par admin
    const role = adminEmail() && email.trim().toLowerCase() === adminEmail() ? 'admin' : 'fan';
    const user = await User.create({ name, email, passwordHash, role });
    reply(res, user, 201);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'Email already registered' });
    throw err;
  }
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'email and password required' });
  }
  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  reply(res, user);
});

export default router;