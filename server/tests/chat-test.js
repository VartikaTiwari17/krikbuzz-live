const API = 'http://localhost:5000/api';
const post = async (path, body, token) => {
  const res = await fetch(API + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  return res.status;
};

const signup = await fetch(API + '/auth/signup', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: 'Chatter', email: `c${Date.now()}@test.com`, password: 'secret123' }),
});
const { token } = await signup.json();

console.log('Clean message:', await post('/matches/demo/chat', { text: 'What a six!' }, token), '(expect 201)');
console.log('Abusive:', await post('/matches/demo/chat', { text: 'you are a stupid idiot' }, token), '(expect 422)');

const burst = [];
for (let i = 0; i < 6; i++) burst.push(await post('/matches/demo/chat', { text: `Burst ${i}` }, token));
console.log('Burst:', burst.join(' '), '(429 aana chahiye)');