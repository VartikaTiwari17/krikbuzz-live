export function summarize(balls) {
  const s = { runs: 0, wickets: 0, legalBalls: 0, striker: 0, nonStriker: 1, nextBatter: 2 };
  const swap = () => { [s.striker, s.nonStriker] = [s.nonStriker, s.striker]; };

  for (const b of balls) {
    s.runs += b.runs + b.extraRuns;
    if (!b.extra) s.legalBalls++;
    if (b.wicket) { s.wickets++; s.striker = s.nextBatter++; }
    else if (b.runs % 2) swap();
    if (!b.extra && s.legalBalls % 6 === 0) swap();
  }

  s.overs = `${Math.floor(s.legalBalls / 6)}.${s.legalBalls % 6}`;
  s.runRate = s.legalBalls ? Number((s.runs * 6 / s.legalBalls).toFixed(2)) : 0;
  return s;
}