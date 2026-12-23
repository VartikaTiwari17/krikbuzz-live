const model = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';
if (!process.env.GROQ_API_KEY) {
  console.log('GROQ_API_KEY nahi mili: server\\.env check karo');
  process.exit(1);
}
const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
  body: JSON.stringify({
    model,
    max_tokens: 400,
    reasoning_effort: 'low',
    messages: [{ role: 'user', content: 'Reply with only: OK' }],
  }),
});
console.log('Model:', model, '| Status:', res.status);
const data = await res.json();
console.log(data.choices?.[0]?.message?.content ?? JSON.stringify(data).slice(0, 300));