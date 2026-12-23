const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';
const pausedUntil = {}; // har kaam ka apna pause: commentary fail ho to Ask na ruke

export async function complete({ kind = 'default', system, user, maxTokens = 400, timeoutMs = 5000, temperature = 0 }) {
  if (!process.env.GROQ_API_KEY || Date.now() < (pausedUntil[kind] || 0)) return null;
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model: MODEL,
        temperature,
        max_tokens: maxTokens,
        reasoning_effort: 'low',
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      console.warn(`LLM[${kind}] status ${res.status}:`, body.slice(0, 200)); // kaunsi limit lagi, ye yahan dikhega
      if (res.status === 429 || res.status >= 500) {
        const fromHeader = Number(res.headers.get('retry-after'));
        const wait = fromHeader || (kind === 'commentary' ? 20 : 5);
        pausedUntil[kind] = Date.now() + Math.min(wait, 120) * 1000;
      }
      return null;
    }
    const data = await res.json();
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch (err) {
    console.warn(`LLM[${kind}] failed:`, err.message);
    if (kind === 'commentary') pausedUntil[kind] = Date.now() + 5000;
    return null;
  }
}