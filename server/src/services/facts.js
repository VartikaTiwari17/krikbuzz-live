import Ball from '../models/Ball.js';
import { summarize } from './scorecard.js';
import { getState, MATCH_ID, TEAMS } from './simulator.js';

// Database se nikle hue facts: AI aur rule-based jawab dono yahin se
export async function buildFacts() {
  const state = await getState();
  const all = await Ball.find({ matchId: MATCH_ID, game: state.game }).sort({ seq: 1 }).lean();

  const innings = [1, 2].map(n => {
    const balls = all.filter(b => b.innings === n);
    if (!balls.length) return null;
    const sc = summarize(balls);
    const batters = {};
    const bowlers = {};
    for (const b of balls) {
      const bat = (batters[b.batter] ??= { name: b.batter, runs: 0, balls: 0, fours: 0, sixes: 0, out: false });
      const bowl = (bowlers[b.bowler] ??= { name: b.bowler, runs: 0, wickets: 0, legalBalls: 0 });
      if (b.extra !== 'wide') bat.balls++;
      bat.runs += b.runs;
      if (!b.extra && b.runs === 4) bat.fours++;
      if (!b.extra && b.runs === 6) bat.sixes++;
      if (b.wicket) { bat.out = true; bowl.wickets++; }
      bowl.runs += b.runs + b.extraRuns;
      if (!b.extra) bowl.legalBalls++;
    }
    return {
      innings: n, team: TEAMS[n - 1].name,
      runs: sc.runs, wickets: sc.wickets, overs: sc.overs, runRate: sc.runRate,
      batters: Object.values(batters),
      bowlers: Object.values(bowlers).map(({ legalBalls, ...r }) => ({
        ...r, overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
      })),
    };
  }).filter(Boolean);

  return { match: `${TEAMS[0].name} vs ${TEAMS[1].name}`, currentInnings: state.innings, target: state.target, innings };
}