import { useCallback, useEffect, useRef, useState } from 'react';
import { request, wsUrl } from './api.js';

const FEED_SIZE = 60;
const parseLegal = overs => { const [o, b] = overs.split('.').map(Number); return o * 6 + b; };

export function useMatch() {
  const [state, setState] = useState({ phase: 'loading', error: '' });
  const [teams, setTeams] = useState([]);
  const [score, setScore] = useState(null);
  const [balls, setBalls] = useState([]);
  const [chat, setChat] = useState([]);
  const [nextOver, setNextOver] = useState(null);
  const [conn, setConn] = useState('connecting');
  const [alert, setAlert] = useState('');

  const seq = useRef(0);
  const scoreRef = useRef(null);
  const socket = useRef(null);
  const retries = useRef(0);
  const timer = useRef(null);
  const alive = useRef(true);
  const syncing = useRef(false);

  const addChat = useCallback(m => {
    setChat(list => (list.some(c => c.id === m.id) ? list : [...list, m].slice(-100)));
  }, []);

  const applyBall = useCallback(b => {
    const prev = scoreRef.current;
    const fresh = !prev || prev.innings !== b.innings || prev.game !== b.game;
    let next;
    if (fresh) {
      const target = prev && b.innings === 2 && b.game === prev.game ? prev.runs + 1 : null;
      next = { runs: 0, wickets: 0, legalBalls: 0, innings: b.innings, game: b.game, target };
    } else {
      next = { ...prev };
    }
    next.runs += b.runs + b.extraRuns;
    next.wickets += b.wicket ? 1 : 0;
    next.legalBalls += b.extra ? 0 : 1;
    scoreRef.current = next;
    setScore(next);
    setBalls(list => (fresh ? [b] : [...list, b].slice(-FEED_SIZE)));

    const over = next.wickets >= 10 || next.legalBalls >= 120 || (next.target !== null && next.runs >= next.target);
    if (!over) setNextOver({ innings: b.innings, over: b.over + 1 });
    else if (b.innings === 1) setNextOver({ innings: 2, over: 0 });
    else setNextOver({ innings: 1, over: 0 });

    if (b.wicket) setAlert(`Wicket. ${b.batter} is out.`);
  }, []);

  const resync = useCallback(async () => {
    if (syncing.current) return;
    syncing.current = true;
    try {
      const { balls: missed } = await request(`/matches/demo/balls?since=${seq.current}`);
      for (const b of missed) {
        if (b.seq === seq.current + 1) { seq.current = b.seq; applyBall(b); }
      }
    } catch { /* next ball ya reconnect par dobara try hoga */ }
    syncing.current = false;
  }, [applyBall]);

  const onBall = useCallback(b => {
    if (b.seq <= seq.current) return; // duplicate
    if (b.seq > seq.current + 1) { resync(); return; } // beech ki ball chhoot gayi
    seq.current = b.seq;
    applyBall(b);
  }, [applyBall, resync]);

  const connect = useCallback(() => {
    if (!alive.current) return;
    setConn(retries.current ? 'reconnecting' : 'connecting');
    const ws = new WebSocket(wsUrl(`matchId=demo&since=${seq.current}`)); // last seq bhejte hain
    socket.current = ws;
    ws.onopen = () => { retries.current = 0; setConn('live'); };
    ws.onmessage = e => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.type === 'ball') onBall(m);
      else if (m.type === 'commentary') setBalls(list => list.map(b => (b.seq === m.ballSeq ? { ...b, commentary: m.text } : b)));
      else if (m.type === 'chat') addChat(m);
    };
    ws.onclose = () => {
      if (!alive.current || socket.current !== ws) return;
      setConn('reconnecting');
      retries.current += 1;
      timer.current = setTimeout(connect, Math.min(1000 * retries.current, 5000));
    };
    ws.onerror = () => ws.close();
  }, [onBall, addChat]);

  const load = useCallback(async () => {
    setState({ phase: 'loading', error: '' });
    try {
      const { matches } = await request('/matches');
      const m = matches[0];
      const [{ balls: recent }, { messages }] = await Promise.all([
        request(`/matches/demo/balls?since=${Math.max(0, m.lastSeq - 30)}`),
        request('/matches/demo/chat'),
      ]);
      seq.current = m.lastSeq;
      const last = recent.at(-1);
      const game = last?.game ?? 1;
      // Sirf current innings ke balls feed mein
      const current = recent.filter(b => last && b.game === last.game && b.innings === last.innings);
      scoreRef.current = { runs: m.runs, wickets: m.wickets, legalBalls: parseLegal(m.overs), innings: m.innings, game, target: m.target };
      setTeams(m.teams);
      setScore(scoreRef.current);
      setBalls(current);
      setChat(messages);
      setNextOver(m.nextOver);
      setState({ phase: 'ready', error: '' });
      return true;
    } catch (e) {
      setState({ phase: 'error', error: e.message });
      return false;
    }
  }, []);

  const reload = useCallback(async () => {
    clearTimeout(timer.current);
    socket.current?.close();
    if (await load()) connect();
  }, [load, connect]);

  useEffect(() => {
    alive.current = true;
    load().then(ok => ok && connect());

    // Phone background se wapas aaye to turant reconnect
    const wake = () => {
      if (document.visibilityState === 'visible' && socket.current && socket.current.readyState > 1) {
        clearTimeout(timer.current);
        connect();
      }
    };
    document.addEventListener('visibilitychange', wake);
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
      document.removeEventListener('visibilitychange', wake);
      socket.current?.close();
    };
  }, [load, connect]);

  return { state, teams, score, balls, chat, addChat, nextOver, setNextOver, conn, alert, reload };
}