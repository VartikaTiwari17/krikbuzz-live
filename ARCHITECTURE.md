# Architecture

## Diagram
```mermaid
flowchart LR
  C[React client<br/>Vercel] -- HTTPS REST --> A[Express API<br/>Render]
  C -- WebSocket /ws --> H[WebSocket hub]
  S[Ball simulator<br/>1 ball / 2.5 s] -- store + emit --> DB[(MongoDB Atlas)]
  S -- event bus --> H
  S -- event bus --> P[Prediction scoring]
  S -- event bus --> M[Commentary worker]
  M -- prompt with one ball --> G[Groq LLM]
  A -- Ask / moderation --> G
  A --> DB
  P --> DB
  H -- ball, commentary, chat --> C
```
One Node process runs the API, the WebSocket hub and the simulator. Services talk through an in-process event emitter (`ball`, `commentary`, `chat`).

## Data model (MongoDB)
| Collection | Fields | Indexes |
|---|---|---|
| users | name, email, passwordHash, role (`fan` or `admin`) | unique email |
| balls | matchId, seq, game, innings, over, ball, batter, bowler, runs, extra (`wide`, `noball`, null), extraRuns, wicket, commentary | unique (matchId, seq); (matchId, game, innings, seq) |
| predictions | userId, matchId, game, innings, over, bucket (`0-5`, `6-10`, `11+`), points (null until scored) | unique (userId, matchId, game, innings, over) |
| chats | matchId, userId, name, text | (matchId, createdAt) |

Scoreboard values are never stored: they are computed from balls (`summarize`). Legal balls exclude wides and no-balls, so overs and run rate are correct to the ball.

## Key flows
- **Live feed:** the simulator takes a lock, writes ball `seq + 1`, emits `ball`; the hub sends the same JSON to every open socket. Commentary is generated afterwards and sent as a separate `commentary` message, so the feed never waits for the LLM.
- **Reconnect:** `/ws?matchId=demo&since=<seq>`. The server buffers live balls for that socket, replays `seq > since` from MongoDB in order, then flushes the buffer, skipping duplicates.
- **Predictions:** accepted only for the next over, inside the same lock the simulator uses, so a prediction cannot slip in after the over starts. A unique index enforces one per fan per over. After the over ends, 10 points for the right bucket and 3 for an adjacent one; a startup sweep scores anything missed.
- **Chat:** auth, then a per-user sliding window (5 per 10 s, HTTP 429), then moderation (local blocklist, then LLM; abuse gets HTTP 422), then save and broadcast.
- **AI grounding:** commentary sees only one ball's data and any line with a number outside it is replaced by a template. Ask answers common questions straight from MongoDB; otherwise the LLM gets a facts JSON and must refuse what it cannot answer, and numbers not in the facts cause a refusal.
- **Roles:** the JWT carries the role; admin routes check it on the server. Signup ignores any role in the body; the email in `ADMIN_EMAIL` becomes admin.

## Trade-offs
- Single process, in-memory event bus and rate limiter: simplest correct design for one instance. Scaling out needs Redis pub/sub and a shared limiter (G1, not built).
- Replay reads from MongoDB: always correct and in order, but a mass reconnect hits the database. A cache of recent balls would fix that.
- One simulator in the API process: no extra service to run, but it must run on exactly one instance.
- LLM on the free tier has a daily request cap, so commentary uses AI for wickets, boundaries and extras within a per-minute budget and templates otherwise. Moderation and Ask keep priority.
- Native WebSockets instead of Socket.IO: fewer moving parts and plain JSON messages match the required contract.

## What breaks first at 100,000 fans
The single Node process doing the fan-out (one send per socket per ball), then a reconnect storm against MongoDB. Fix: several hub instances behind a load balancer sharing balls through Redis pub/sub, a replay cache, and a Redis-based rate limiter.