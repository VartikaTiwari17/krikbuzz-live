# Krikbuzz Live

A real-time cricket match centre: ball-by-ball scoreboard, over predictions with a leaderboard, fan chat with AI moderation, grounded AI commentary and "Ask the match".

- **Live app:** https://krikbuzz-live-flax.vercel.app
- **API:** https://krikbuzz-live-9uyg.onrender.com (health: `/api/health`)
- **Architecture:** see [ARCHITECTURE.md](ARCHITECTURE.md)

## Test logins
| Role | Email | Password |
|---|---|---|
| Admin | admin@krikbuzz.dev | KrikAdmin#2026 |
| Fan | fan@krikbuzz.dev | KrikFan#2026 |

Throwaway accounts for review. Anyone can also sign up as a fan. The admin can call `POST /api/matches/demo/simulate` (bowls one extra ball); a fan gets 403.

## Setup
Requires Node 20+ and a MongoDB Atlas database.
```bash
cd server
cp .env.example .env        # fill in MONGO_URI, JWT_SECRET, GROQ_API_KEY, ADMIN_EMAIL
npm install
npm run dev                 # http://localhost:5000

cd ../client
cp .env.example .env        # leave VITE_API_URL empty locally (Vite proxies /api and /ws)
npm install
npm run dev                 # http://localhost:5173
```
Environment variables are documented in `server/.env.example` and `client/.env.example`. The AI features degrade gracefully without `GROQ_API_KEY` (template commentary, local moderation filter, rule-based Ask answers).

## API contract
| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | `{ "status": "ok" }` |
| POST | `/api/auth/signup`, `/api/auth/login` | `{ token, user }`, Bearer auth |
| GET | `/api/matches` | live score and the next over open for predictions |
| GET | `/api/matches/:id/balls?since=<seq>` | every ball after `seq`, ordered |
| WS | `/ws?matchId=<id>&since=<seq>` | `{ "type": "ball", "seq": n, ... }`; also `commentary` and `chat` messages |
| POST | `/api/matches/:id/predictions` | `{ innings, over, bucket }` with bucket `0-5`, `6-10` or `11+` |
| GET | `/api/matches/:id/leaderboard` | top 20 |
| GET, POST | `/api/matches/:id/chat` | 5 messages per 10 s per user (429); abuse is blocked with 422 |
| POST | `/api/matches/:id/ask` | `{ answer }` |
| POST | `/api/matches/:id/simulate` | admin only |

## Feature status
| Item | Status |
|---|---|
| M1 Auth and roles (fan, admin, enforced on the server) | Done |
| M2 Live feed, sequenced balls, correct scorecard | Done |
| M3 Realtime fan-out and reconnect replay | Done, 50 clients on the live link: worst arrival spread 16 ms |
| M4 Predictions, locking, scoring, leaderboard | Done |
| M5 Fan chat, rate limit, AI moderation | Done |
| M6 AI commentary and Ask the match | Done, see AI limits below |
| M7 Responsive UI, loading/empty/error states, keyboard and screen-reader basics | Done |
| G1 Two hub instances with Redis pub/sub | Not done |
| G2 AI innings summary | Not done |
| Bonus (push, PWA, voice) | Not done |

## Walkthrough answers
**How does a reconnecting fan get missed balls?** The client remembers the last `seq` it applied and reconnects with `since=<seq>`. The server buffers live balls for that socket, replays everything after `seq` from MongoDB in order, then flushes the buffer, skipping any `seq` already sent. The client ignores duplicates and, if it ever sees a gap, re-fetches `GET /balls?since=`.

**How do we stop the AI inventing stats?** Commentary receives only one delivery's data, and any line containing a number outside that data is replaced by a template. Ask answers common questions (top scorer, most wickets, score) directly from MongoDB; other questions go to the LLM with a facts JSON and an instruction to refuse, and any number in the answer that is not in the facts causes a refusal. Commentary arrives as a separate message after the ball, so the feed never waits for the LLM.

**What breaks first at 100,000 fans?** The single Node process doing the fan-out, then a reconnect storm hitting MongoDB. Fixes: multiple hub instances with Redis pub/sub, a replay cache and a Redis rate limiter (see ARCHITECTURE.md).

## Rules and assumptions
- Overs count legal balls only; wides and no-balls add runs but not balls. Run rate = runs × 6 / legal balls.
- Over numbers in the data are zero-based; the UI shows them one-based on the prediction card.
- Predictions are accepted only for the next over, so an over is locked once its first ball is bowled. One prediction per fan per over. 10 points for the right bucket, 3 for an adjacent bucket.
- The demo match loops forever, keeping the latest 10 games.

## AI usage log
**At runtime (Groq, `openai/gpt-oss-20b`, falling back to `openai/gpt-oss-120b`):** ball commentary, chat moderation, and "Ask the match" for questions the rule-based answers do not cover. The free tier caps requests per day, so AI commentary is used for wickets, boundaries and extras within a per-minute budget and every other ball gets a template line. Moderation and Ask keep priority on the quota. If the LLM is down the chat stays open with a local abuse filter.

**While building:** I used Claude (Anthropic) as a pairing assistant for scaffolding, debugging deployment problems, and drafting tests and docs. I ran every command and test myself (13 unit tests, 11 contract tests, a 50-client live test and a reconnect test) and fixed what they showed: Groq retired a model mid-build, duplicate balls when two servers shared one database, and commentary naming the wrong over.

## Tests
```bash
cd server
npm test                  # unit tests
npm run test:contract     # API contract tests against a running server (API_URL to override)
set WS_URL=wss://krikbuzz-live-9uyg.onrender.com&& node tests/live-test.js   # 50 clients, every ball, arrival spread
set WS_URL=wss://krikbuzz-live-9uyg.onrender.com&& node tests/ws-test.js     # reconnect replay
```

## Known limitations
The rate limiter and event bus are in memory, so they work per instance. The simulator must run on one instance. The free Render instance can sleep without traffic; an uptime monitor pings `/api/health` to keep it awake.