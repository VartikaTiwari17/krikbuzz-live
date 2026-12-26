import Ball from '../models/Ball.js';
import { events } from './simulator.js';
import { complete, llmAvailable } from './llm.js';

const SYSTEM = `You are a cricket commentator. Write ONE line (max 20 words) about this single delivery using ONLY the facts in the JSON.
Do not mention over numbers, ball numbers or positions in the innings; the data labels them with a zero-based counter. Never mention any number, score, statistic, player or team that is not in the JSON. No hashtags, no emojis.`;

// Free tier par: sirf khaas balls par AI, minute mein kam calls. Paid tier par COMMENTARY_ALL=1 aur COMMENTARY_PER_MIN=24
const ALL_BALLS = process.env.COMMENTARY_ALL === '1';
const PER_MIN = Number(process.env.COMMENTARY_PER_MIN) || 4;
const calls = [];

function wantsAI(b) {
  if (!ALL_BALLS && !(b.wicket || b.extra || b.runs >= 4)) return false;
  if (!llmAvailable('commentary')) return false;
  const now = Date.now();
  while (calls.length && now - calls[0] > 60_000) calls.shift();
  if (calls.length >= PER_MIN) return false;
  calls.push(now);
  return true;
}

// LLM na chale ya budget khatam ho, tab bhi har ball ko ek sahi line milti hai
function fallback(b) {
  if (b.wicket) return `OUT! ${b.bowler} gets ${b.batter}.`;
  if (b.extra === 'wide') return `Wide from ${b.bowler}, ${b.extraRuns} extra.`;
  if (b.extra === 'noball') return `No ball from ${b.bowler}, ${b.runs} off the bat.`;
  if (b.runs === 0) return `Dot ball, ${b.batter} defends ${b.bowler}.`;
  if (b.runs === 4) return `FOUR! ${b.batter} finds the boundary off ${b.bowler}.`;
  if (b.runs === 6) return `SIX! ${b.batter} sends ${b.bowler} over the rope.`;
  return `${b.batter} takes ${b.runs} off ${b.bowler}.`;
}

// Line mein sirf wahi numbers ho sakte hain jo is ball ke data mein hain
function grounded(text, b) {
  const allowed = new Set([b.runs, b.extraRuns, b.runs + b.extraRuns].map(String));
  return (text.match(/\d+(?:\.\d+)?/g) || []).every(n => allowed.has(n));
}

async function lineFor(b) {
  if (!wantsAI(b)) return fallback(b);
  const raw = await complete({
    kind: 'commentary',
    system: SYSTEM,
    user: JSON.stringify({
      batter: b.batter, bowler: b.bowler,
      runsOffBat: b.runs, extra: b.extra, extraRuns: b.extraRuns, wicket: b.wicket,
    }),
    maxTokens: 250, timeoutMs: 4000, temperature: 0.7,
  });
  const text = raw?.split('\n')[0].replace(/^["']|["']$/g, '').trim();
  return text && text.length <= 160 && grounded(text, b) ? text : fallback(b);
}

export function startCommentary() {
  events.on('ball', ball => {
    // await nahi: live feed kabhi nahi rukta
    lineFor(ball)
      .then(async text => {
        await Ball.updateOne({ matchId: ball.matchId, seq: ball.seq }, { commentary: text });
        events.emit('commentary', { type: 'commentary', ballSeq: ball.seq, text });
      })
      .catch(err => console.error('Commentary:', err.message));
  });
}