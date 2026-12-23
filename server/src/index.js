import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import authRoutes from './routes/auth.js';
import matchRoutes from './routes/matches.js';
import Ball from './models/Ball.js';
import Prediction from './models/Prediction.js';
import { startSimulator } from './services/simulator.js';
import { startScoring } from './services/predictions.js';
import { startHub } from './ws/hub.js';
import { startCommentary } from './services/commentary.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '10kb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRoutes);
app.use('/api/matches', matchRoutes);

app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Server error' : err.message });
});

await mongoose.connect(process.env.MONGO_URI);
await Ball.init();
await Prediction.init();
startScoring();
startCommentary();

const server = http.createServer(app);
startHub(server);
server.listen(process.env.PORT || 5000, () => console.log('Server running'));
startSimulator();