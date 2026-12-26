const BASE = process.env.WS_URL || 'ws://localhost:5000';
const CLIENTS = Number(process.env.CLIENTS || 50);
const DURATION = Number(process.env.DURATION || 30) * 1000;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const arrivals = new Map(); // seq -> har client ka arrival time
const sockets = [];
let opened = 0;
let failed = 0;

for (let i = 0; i < CLIENTS; i++) {
  const ws = new WebSocket(`${BASE}/ws?matchId=demo`);
  ws.onopen = () => { opened++; };
  ws.onerror = () => { failed++; };
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.type !== 'ball') return;
    if (!arrivals.has(m.seq)) arrivals.set(m.seq, []);
    arrivals.get(m.seq).push(Date.now());
  };
  sockets.push(ws);
}

// Render cold start ho to 30 second tak ruk lo
const deadline = Date.now() + 30000;
while (opened + failed < CLIENTS && Date.now() < deadline) await sleep(100);
console.log(`Connected: ${opened}/${CLIENTS}`);
const allOpenAt = Date.now();

await sleep(DURATION);
sockets.forEach(s => s.close());

const rows = [...arrivals.entries()]
  .filter(([, t]) => Math.min(...t) >= allOpenAt)
  .sort((a, b) => a[0] - b[0])
  .slice(0, -1) // aakhri ball close hote waqt adhoori ho sakti hai
  .map(([seq, t]) => ({ seq, received: t.length, spreadMs: Math.max(...t) - Math.min(...t) }));

console.table(rows);
const everyoneGotAll = rows.length > 0 && rows.every(r => r.received === opened);
const worst = Math.max(0, ...rows.map(r => r.spreadMs));
console.log(`Balls checked: ${rows.length} | Worst spread: ${worst} ms`);
console.log('Every client got every ball:', everyoneGotAll ? 'PASS' : 'FAIL');
console.log('Within 1 second:', worst < 1000 ? 'PASS' : 'FAIL');