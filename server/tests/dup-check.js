const API = process.env.API_URL || 'http://localhost:5000';
const { matches } = await (await fetch(`${API}/api/matches`)).json();
const since = Math.max(0, matches[0].lastSeq - 300);
const { balls } = await (await fetch(`${API}/api/matches/demo/balls?since=${since}`)).json();

const gaps = [];
const dups = [];
const seen = new Map();
balls.forEach((b, i) => {
  if (i && b.seq !== balls[i - 1].seq + 1) gaps.push(`${balls[i - 1].seq} -> ${b.seq}`);
  if (!b.extra) {
    const key = `game ${b.game}, innings ${b.innings}, ${b.over}.${b.ball}`;
    if (seen.has(key)) dups.push(`${key} (seq ${seen.get(key)} and ${b.seq})`);
    else seen.set(key, b.seq);
  }
});
console.log(`Balls checked: ${balls.length}`);
console.log('Seq gaps:', gaps.length ? gaps.slice(0, 10) : 'none');
console.log('Duplicate legal-ball positions:', dups.length ? dups.slice(0, 10) : 'none');