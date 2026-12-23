import { WebSocketServer, WebSocket } from 'ws';
import Ball from '../models/Ball.js';
import { events, MATCH_ID } from '../services/simulator.js';

export function startHub(server) {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 });

  events.on('ball', ball => {
    const message = JSON.stringify(ball);
    for (const ws of wss.clients) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      if (ws.buffer) ws.buffer.push(ball); // replay chal raha hai
      else ws.send(message);
    }
  });

  events.on('chat', chat => {
    const message = JSON.stringify(chat);
    for (const ws of wss.clients) {
      if (ws.readyState === WebSocket.OPEN) ws.send(message);
    }
  });

    events.on('commentary', line => {
    const message = JSON.stringify(line);
    for (const ws of wss.clients) {
      if (ws.readyState === WebSocket.OPEN) ws.send(message);
    }
  });

  wss.on('connection', async (ws, req) => {
    ws.on('error', () => {});
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });

    const params = new URL(req.url, 'http://localhost').searchParams;
    if (params.get('matchId') !== MATCH_ID) return ws.close(1008, 'Match not found');
    if (params.get('since') === null) return; // sirf live balls

    let lastSent = Number(params.get('since')) || 0;
    ws.buffer = []; // DB query se pehle, taaki koi ball miss na ho
    try {
      const missed = await Ball.find({ matchId: MATCH_ID, seq: { $gt: lastSent } }).sort({ seq: 1 }).lean();
      for (const ball of [...missed.map(b => ({ type: 'ball', ...b })), ...ws.buffer]) {
        if (ball.seq <= lastSent) continue; // duplicate skip
        ws.send(JSON.stringify(ball));
        lastSent = ball.seq;
      }
      ws.buffer = null;
    } catch {
      ws.close(1011, 'Replay failed');
    }
  });

  setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30000);
}