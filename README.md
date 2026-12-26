# Krikbuzz Live

A real-time cricket match centre: ball-by-ball scoreboard, over predictions with a leaderboard, fan chat with AI moderation, grounded AI commentary and "Ask the match".

- **App:** https://krikbuzz-live-flax.vercel.app
- **API:** https://krikbuzz-live-9uyg.onrender.com (health: `/api/health`)
- **Repo:** https://github.com/VartikaTiwari17/krikbuzz-live

## Stack
React (Vite) client, Node + Express API, native WebSockets (`ws`), MongoDB Atlas, Groq LLM (`openai/gpt-oss-20b`, falling back to `openai/gpt-oss-120b`).

## Architecture
```
React client ──HTTP──▶ Express API ──▶ MongoDB (users, balls, predictions, chat)
      ▲                    │
      └──── WebSocket ◀── Hub ◀── events ◀── Ball simulator (match "demo", 1 ball / 2.5 s, loops forever)
                                   └── commentary, scoring, chat events
```
Every delivery is stored with an increasing `seq`, then emitted on an internal event bus. The WebSocket hub fans the same message to every connected fan.

## Run locally
```bash
cd server && cp .env.example .env   # fill in MONGO_URI, JWT_SECRET, GROQ_API_KEY
npm install && npm run dev          # http://localhost:5000
cd ../client && npm install && npm run dev   # http://localhost:5173 (proxies /api and /ws)
```
Server env: `MONGO_URI`, `JWT_SECRET`, `GROQ_API_KEY`, `GROQ_MODELS`, `ADMIN_EMAIL`, optional `COMMENTARY_ALL`, `COMMENTARY_PER_MIN`. Client env: `VITE_API_URL`.

## API contract
| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | `{ "status": "ok" }` |
| POST | `/api/auth/signup`, `/api/auth/login` | `{ token, user }`, Bearer auth |
| GET | `/api/matches` | live score, next over open for predictions |
| GET | `/api/matches/:id/balls?since=<seq>` | every ball after `seq`, ordered |
| WS | `/ws?matchId=<id>&since=<seq>` | `{ "type": "ball", "seq": n, ... }`; also `commentary` and `chat` messages |
| POST | `/api/matches/:id/predictions` | `{ innings, over, bucket }`, bucket `0-5`, `6-10`, `11+` |
| GET | `/api/matches/:id/leaderboard` | top 20 |
| GET, POST | `/api/matches/:id/chat` | 5 messages / 10 s per user, abuse gets 422 |
| POST | `/api/matches/:id/ask` | `{ answer }` |
| POST | `/api/matches/:id/simulate` | admin only, bowls one extra ball |

## Roles
`fan` and `admin` are enforced on the server from the JWT. The signup body can never set a role: the account whose email equals the server's `ADMIN_EMAIL` becomes admin.

## Walkthrough answers

**How does a reconnecting fan get missed balls?** The client remembers the last `seq` it applied and reconnects with `/ws?matchId=demo&since=<seq>`. On connect the server starts buffering live balls for that socket, reads every ball after `seq` from MongoDB in order, sends them, then flushes the buffered live balls, skipping any `seq` already sent. The client also ignores duplicates, and if it ever sees a gap it re-fetches `GET /balls?since=`.

**How do we stop the AI inventing stats?**
- Commentary gets only the single delivery's data (batter, bowler, runs, extras, wicket), never over numbers or totals. Any generated line containing a number not in that data is discarded and replaced by a template line.
- "Ask the match" first answers common questions (top scorer, most wickets, score) directly from MongoDB with no LLM. Other questions go to the LLM with a facts JSON built from the database and instructions to refuse if the facts cannot answer. Any number in the reply that is not in the facts or the question causes a refusal.
- Commentary never blocks the feed: the ball is broadcast first, the line arrives afterwards as a separate `commentary` message.

**What breaks first at 100,000 fans?** The single Node process doing all the fan-out (one send per socket per ball, file descriptors, memory), and the free-tier instance behind it. Next, a reconnect storm: 100k clients each running a replay query against MongoDB after a deploy. Fixes: several hub instances behind a load balancer sharing balls through Redis pub/sub, an in-memory/Redis cache of the last few hundred balls for replay, and moving the rate limiter to Redis.

## Product rules and assumptions
- Overs count legal balls only; wides and no-balls add runs but not balls. Run rate is runs × 6 / legal balls.
- Over numbers in data are zero-based; the UI shows them 1-based on the prediction card.
- A prediction is accepted only for the next over, so an over is locked as soon as its first ball is bowled. One prediction per fan per over (unique index). Scoring: 10 points for the right bucket, 3 for an adjacent bucket.
- Matches are retained for the latest 10 games of the looping demo.

## AI usage and limits
The Groq free tier allows about 100 requests per day per model, so AI commentary is used for wickets, boundaries and extras within a per-minute budget; every other delivery gets a template line. Moderation and Ask have priority on the quota. With a paid key set `COMMENTARY_ALL=1` and `COMMENTARY_PER_MIN=24` for AI on every ball. If the LLM is down, the chat stays open (a local abuse filter still applies) and commentary falls back to templates.

## Tests
```bash
cd server
npm test                  # unit tests: scorecard, scoring rules, rate limit, moderation filter
npm run test:contract     # API contract tests against a running server (API_URL to override)
set WS_URL=wss://krikbuzz-live-9uyg.onrender.com&& node tests/live-test.js   # 50 clients, every ball, spread in ms
set WS_URL=wss://krikbuzz-live-9uyg.onrender.com&& node tests/ws-test.js     # reconnect replay
```
Latest live run: 50/50 clients received every ball with a worst arrival spread of 16 ms.

## Not done
Redis scale-out across two instances (G1), innings summary (G2) and the bonus features. The rate limiter is in memory, so it is per instance. The simulator assumes a single instance.