const BASE = process.env.WS_URL || 'ws://localhost:5000';
const sleep = ms => new Promise(r => setTimeout(r, ms));

function listen(since) {
  const seqs = [];
  const ws = new WebSocket(`${BASE}/ws?matchId=demo&since=${since}`);
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.type === 'ball') seqs.push(m.seq); // commentary aur chat messages ignore
  };
  return { ws, seqs };
}
const inOrder = s => s.every((n, i) => i === 0 || n === s[i - 1] + 1);

const api = BASE.replace(/^ws/, 'http');
const { matches } = await (await fetch(`${api}/api/matches`)).json();
const start = matches[0].lastSeq;

const first = listen(start);
await sleep(8000);
first.ws.close();
const last = first.seqs.at(-1) ?? start;

await sleep(7000); // network gaya
const second = listen(last);
await sleep(6000);
second.ws.close();
console.log('Missed balls replayed:', second.seqs.length);
console.log('Reconnect:', second.seqs[0] === last + 1 && inOrder(second.seqs) ? 'PASS' : 'FAIL');

const clients = Array.from({ length: 50 }, () => listen(last));
await sleep(8000);
const everyone = clients.every(c => c.seqs.length > 0 && c.seqs[0] === last + 1 && inOrder(c.seqs));
console.log('50 clients:', everyone ? 'PASS' : 'FAIL');
clients.forEach(c => c.ws.close());