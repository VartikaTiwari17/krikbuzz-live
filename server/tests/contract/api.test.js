import test from 'node:test';
import assert from 'node:assert/strict';

const API = `${process.env.API_URL || 'http://localhost:5000'}/api`;

async function call(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

const email = `contract${Date.now()}@test.com`;
const password = 'secret123';
let token;

test('GET /health', async () => {
  const { status, data } = await call('/health');
  assert.equal(status, 200);
  assert.deepEqual(data, { status: 'ok' });
});

test('signup returns token and a fan, even if the body asks for admin', async () => {
  const { status, data } = await call('/auth/signup', { method: 'POST', body: { name: 'Contract', email, password, role: 'admin' } });
  assert.equal(status, 201);
  assert.equal(typeof data.token, 'string');
  assert.equal(data.user.role, 'fan');
  token = data.token;
});

test('duplicate signup is rejected with 409', async () => {
  const { status } = await call('/auth/signup', { method: 'POST', body: { name: 'Contract', email, password } });
  assert.equal(status, 409);
});

test('login works, wrong password is 401', async () => {
  const ok = await call('/auth/login', { method: 'POST', body: { email, password } });
  assert.equal(ok.status, 200);
  assert.equal(typeof ok.data.token, 'string');
  const bad = await call('/auth/login', { method: 'POST', body: { email, password: 'wrong-password' } });
  assert.equal(bad.status, 401);
});

test('GET /matches lists the live demo match', async () => {
  const { status, data } = await call('/matches');
  assert.equal(status, 200);
  assert.equal(data.matches[0].id, 'demo');
});

test('balls?since returns only newer balls, in order', async () => {
  const { data: { matches } } = await call('/matches');
  const since = Math.max(0, matches[0].lastSeq - 5);
  const { status, data } = await call(`/matches/demo/balls?since=${since}`);
  assert.equal(status, 200);
  assert.ok(data.balls.length >= 1);
  data.balls.forEach((b, i) => {
    assert.equal(b.type, 'ball');
    assert.ok(b.seq > since);
    if (i) assert.equal(b.seq, data.balls[i - 1].seq + 1);
  });
});

test('predictions need auth and a valid bucket', async () => {
  const body = { innings: 1, over: 1, bucket: '6-10' };
  assert.equal((await call('/matches/demo/predictions', { method: 'POST', body })).status, 401);
  const bad = await call('/matches/demo/predictions', { method: 'POST', token, body: { ...body, bucket: '99+' } });
  assert.equal(bad.status, 400);
});

test('simulate is admin only', async () => {
  assert.equal((await call('/matches/demo/simulate', { method: 'POST' })).status, 401);
  assert.equal((await call('/matches/demo/simulate', { method: 'POST', token })).status, 403);
});

test('chat needs auth and moderation blocks abuse with 422', async () => {
  assert.equal((await call('/matches/demo/chat', { method: 'POST', body: { text: 'hi' } })).status, 401);
  const abuse = await call('/matches/demo/chat', { method: 'POST', token, body: { text: 'you are a stupid idiot' } });
  assert.equal(abuse.status, 422);
});

test('ask answers from stored data', async () => {
  const { status, data } = await call('/matches/demo/ask', { method: 'POST', token, body: { question: 'Who is the top scorer?' } });
  assert.equal(status, 200);
  assert.equal(typeof data.answer, 'string');
});

test('unknown match is 404', async () => {
  assert.equal((await call('/matches/nope/balls')).status, 404);
});