import { useState } from 'react';
import { useMatch } from './useMatch.js';
import { Scoreboard, Feed, Predict, Leaderboard, Chat, Ask, SignIn } from './Panels.jsx';

const TABS = [['match', 'Match'], ['predict', 'Predict'], ['chat', 'Chat'], ['ask', 'Ask']];

function loadAuth() {
  try { return JSON.parse(localStorage.getItem('kk_auth')); } catch { return null; }
}
function saveAuth(a) {
  try { a ? localStorage.setItem('kk_auth', JSON.stringify(a)) : localStorage.removeItem('kk_auth'); } catch { /* private mode */ }
}

export default function App() {
  const [auth, setAuthState] = useState(loadAuth);
  const [tab, setTab] = useState('match');
  const m = useMatch();

  const setAuth = a => { saveAuth(a); setAuthState(a); };
  const gate = auth ? null : <SignIn onAuth={setAuth} />;
  const expire = () => setAuth(null);
  const connLabel = { live: 'Live', connecting: 'Connecting', reconnecting: 'Reconnecting' }[m.conn];

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header>
        <h1>Krikbuzz Live</h1>
        <span className="badge" data-s={m.conn} role="status">{connLabel}</span>
        {auth && (
          <span className="who-am-i">
            {auth.user.name} <button className="link" onClick={() => setAuth(null)}>Sign out</button>
          </span>
        )}
      </header>

      <nav className="tabs" aria-label="Sections">
        {TABS.map(([id, label]) => (
          <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>{label}</button>
        ))}
      </nav>

      <main id="main">
        {m.state.phase === 'loading' && <p className="note" role="status">Loading match…</p>}
        {m.state.phase === 'error' && (
          <div className="note" role="alert">
            <p className="error">Could not load the match. {m.state.error}</p>
            <button className="primary" onClick={m.reload}>Try again</button>
          </div>
        )}
        {m.state.phase === 'ready' && (
          <div className="grid">
            <section className="panel" data-active={tab === 'match'} aria-label="Match">
              <Scoreboard score={m.score} teams={m.teams} balls={m.balls} />
              <Feed balls={m.balls} />
            </section>
            <section className="panel" data-active={tab === 'predict'} aria-label="Predictions">
              <Predict auth={auth} gate={gate} nextOver={m.nextOver} setNextOver={m.setNextOver} onExpired={expire} />
              <Leaderboard />
            </section>
            <section className="panel" data-active={tab === 'chat'} aria-label="Fan chat">
              <Chat auth={auth} gate={gate} messages={m.chat} addChat={m.addChat} onExpired={expire} />
            </section>
            <section className="panel" data-active={tab === 'ask'} aria-label="Ask the match">
              <Ask auth={auth} gate={gate} onExpired={expire} />
            </section>
          </div>
        )}
        <div className="sr" role="status" aria-live="polite">{m.alert}</div>
      </main>
    </>
  );
}