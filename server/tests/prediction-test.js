const API = 'http://localhost:5000/api';
const call = async (path, body, token) => {
  const res = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
};

const { data: { token } } = await call('/auth/signup', { name: 'Predictor', email: `p${Date.now()}@test.com`, password: 'secret123' });
const { innings, over } = (await call('/matches')).data.matches[0].nextOver;
const body = { innings, over, bucket: '6-10' };

console.log('First:', (await call('/matches/demo/predictions', body, token)).status, '(expect 201)');
console.log('Duplicate:', (await call('/matches/demo/predictions', body, token)).status, '(expect 409)');
console.log('35 second wait...');
await new Promise(r => setTimeout(r, 35000));
console.log((await call('/matches/demo/leaderboard')).data.leaderboard);