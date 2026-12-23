import { useEffect, useRef, useState } from 'react';
import { request } from './api.js';

const BUCKETS = ['0-5', '6-10', '11+'];

function chipFor(b) {
  if (b.wicket) return { t: 'W', c: 'w', label: 'wicket' };
  if (b.extra === 'wide') return { t: 'Wd', c: 'x', label: 'wide' };
  if (b.extra === 'noball') return { t: 'Nb', c: 'x', label: `no ball, ${b.runs} off the bat` };
  return { t: String(b.runs), c: b.runs === 6 ? 'six' : b.runs === 4 ? 'four' : '', label: `${b.runs} ${b.runs === 1 ? 'run' : 'runs'}` };
}

function Chip({ b }) {
  const k = chipFor(b);
  return <span className={`chip ${k.c}`} role="img" aria-label={k.label}>{k.t}</span>;
}

export function Scoreboard({ score, teams, balls }) {
  const lb = score.legalBalls;
  const overs = `${Math.floor(lb / 6)}.${lb % 6}`;
  const rr = lb ? ((score.runs * 6) / lb).toFixed(2) : '0.00';
  const last = balls.at(-1);
  const thisOver = last ? balls.filter(b => b.game === last.game && b.innings === last.innings && b.over === last.over) : [];
  const need = score.target ? score.target - score.runs : null;

  return (
    <div>
      <h2>{teams[score.innings - 1]}</h2>
      <p className="muted">Innings {score.innings}</p>
      <p className="total" aria-label={`${score.runs} for ${score.wickets}`}>{score.runs}<span>/{score.wickets}</span></p>
      <dl className="stats">
        <div><dt>Overs</dt><dd>{overs}</dd></div>
        <div><dt>Run rate</dt><dd>{rr}</dd></div>
        {score.target && <div><dt>Target</dt><dd>{score.target}</dd></div>}
      </dl>
      {need !== null && <p className="need">{need > 0 ? `Needs ${need} from ${120 - lb} balls` : 'Target reached'}</p>}
      <div className="over" role="group" aria-label="This over">{thisOver.map(b => <Chip key={b.seq} b={b} />)}</div>
    </div>
  );
}

export function Feed({ balls }) {
  if (!balls.length) return <p className="note">No balls yet. The next delivery will appear here.</p>;
  return (
    <ol className="feed" aria-label="Ball by ball">
      {[...balls].reverse().map(b => (
        <li key={b.seq}>
          <span className="ov">{b.over}.{b.ball}</span>
          <Chip b={b} />
          <div>
            <p className="who">{b.batter} vs {b.bowler}</p>
            <p className="line">{b.commentary || 'Commentary coming up'}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function SignIn({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = k => e => setF(v => ({ ...v, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const body = mode === 'signup' ? f : { email: f.email, password: f.password };
      onAuth(await request(`/auth/${mode}`, { method: 'POST', body }));
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <h2>{mode === 'login' ? 'Sign in to play' : 'Create your account'}</h2>
      {mode === 'signup' && <label>Name<input value={f.name} onChange={set('name')} autoComplete="name" required /></label>}
      <label>Email<input type="email" value={f.email} onChange={set('email')} autoComplete="email" required /></label>
      <label>Password<input type="password" value={f.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={6} required /></label>
      {err && <p className="error" role="alert">{err}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
      <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setErr(''); }}>
        {mode === 'login' ? 'New here? Create an account' : 'Have an account? Sign in'}
      </button>
    </form>
  );
}

export function Predict({ auth, gate, nextOver, setNextOver, onExpired }) {
  const [picked, setPicked] = useState({});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const key = nextOver ? `${nextOver.innings}-${nextOver.over}` : '';

  useEffect(() => { setMsg(null); }, [key]);

  if (gate) return gate;
  if (!nextOver) return <p className="note">Waiting for the next over.</p>;

  async function submit(bucket) {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      await request('/matches/demo/predictions', {
        method: 'POST', token: auth.token,
        body: { innings: nextOver.innings, over: nextOver.over, bucket },
      });
      setPicked(p => ({ ...p, [key]: bucket }));
      setMsg({ type: 'ok', text: `Locked in ${bucket} runs for over ${nextOver.over + 1}.` });
    } catch (e) {
      if (e.status === 401) return onExpired();
      if (e.status === 409 && e.data?.nextOver) {
        setNextOver(e.data.nextOver);
        setMsg({ type: 'error', text: `Over ${e.data.nextOver.over + 1} is now open. Pick again.` });
      } else if (e.status === 409) {
        setPicked(p => ({ ...p, [key]: p[key] || 'done' }));
        setMsg({ type: 'error', text: 'You already predicted this over.' });
      } else {
        setMsg({ type: 'error', text: e.message });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h2>Predict the next over</h2>
      <p>Over {nextOver.over + 1}, innings {nextOver.innings}. How many runs will it score? Right range earns 10 points, the neighbouring range earns 3.</p>
      <div className="buckets" role="group" aria-label="Runs in the next over">
        {BUCKETS.map(b => (
          <button key={b} aria-pressed={picked[key] === b} disabled={busy || Boolean(picked[key])} onClick={() => submit(b)}>{b}</button>
        ))}
      </div>
      <p role="status" className={msg?.type}>{msg?.text}</p>
    </div>
  );
}

export function Leaderboard() {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let on = true;
    const load = async () => {
      try {
        const d = await request('/matches/demo/leaderboard');
        if (on) { setRows(d.leaderboard); setErr(''); }
      } catch (e) {
        if (on) setErr(e.message);
      }
    };
    load();
    const id = setInterval(load, 10000);
    return () => { on = false; clearInterval(id); };
  }, []);

  return (
    <div>
      <h2>Leaderboard</h2>
      {err && <p className="error" role="alert">Could not load the leaderboard. {err}</p>}
      {!err && rows === null && <p className="note" role="status">Loading leaderboard…</p>}
      {rows && !rows.length && <p className="note">No scores yet. Predictions are scored when an over ends.</p>}
      {rows?.length > 0 && (
        <ol className="rank">
          {rows.map((r, i) => <li key={r.userId}><span>{i + 1}. {r.name}</span><b>{r.points} pts</b></li>)}
        </ol>
      )}
    </div>
  );
}

export function Chat({ auth, gate, messages, addChat, onExpired }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const box = useRef(null);

  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [messages.length]);

  async function send(e) {
    e.preventDefault();
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    setErr('');
    try {
      const d = await request('/matches/demo/chat', { method: 'POST', token: auth.token, body: { text: t } });
      addChat(d.message);
      setText('');
    } catch (e2) {
      if (e2.status === 401) return onExpired();
      setErr(e2.status === 422 ? 'That message was blocked. Keep the chat friendly.' : e2.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h2>Fan chat</h2>
      {!messages.length && <p className="note">No messages yet. Say something about the match.</p>}
      <ul className="log" role="log" aria-live="polite" aria-label="Fan chat messages" ref={box}>
        {messages.map(m => <li key={m.id}><b>{m.name}</b> {m.text}</li>)}
      </ul>
      {gate || (
        <form onSubmit={send}>
          <input aria-label="Message" value={text} onChange={e => setText(e.target.value)} maxLength={300} placeholder="Type a message" autoComplete="off" />
          <button className="primary" disabled={busy || !text.trim()}>Send</button>
          {err && <p className="error full" role="alert">{err}</p>}
        </form>
      )}
    </div>
  );
}

const EXAMPLES = ['Who is the top scorer?', 'Who has taken the most wickets?', 'What is the current score?'];

export function Ask({ auth, gate, onExpired }) {
  const [q, setQ] = useState('');
  const [answer, setAnswer] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  if (gate) return gate;

  async function ask(question) {
    const text = question.trim();
    if (!text || busy) return;
    setQ(text);
    setBusy(true);
    setErr('');
    setAnswer(null);
    try {
      const d = await request('/matches/demo/ask', { method: 'POST', token: auth.token, body: { question: text } });
      setAnswer(d.answer);
    } catch (e) {
      if (e.status === 401) return onExpired();
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h2>Ask the match</h2>
      <p className="muted">Answers come from this match's scorebook only.</p>
      <form onSubmit={e => { e.preventDefault(); ask(q); }}>
        <input aria-label="Your question" value={q} onChange={e => setQ(e.target.value)} maxLength={200} placeholder="Who is the top scorer?" />
        <button className="primary" disabled={busy || !q.trim()}>Ask</button>
      </form>
      <div className="chips">
        {EXAMPLES.map(x => <button key={x} type="button" disabled={busy} onClick={() => ask(x)}>{x}</button>)}
      </div>
      <div aria-live="polite">
        {busy && <p className="note">Checking the scorebook…</p>}
        {answer && <p className="answer">{answer}</p>}
        {err && <p className="error" role="alert">{err}</p>}
      </div>
    </div>
  );
}