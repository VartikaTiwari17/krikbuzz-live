const MODELS = (process.env.GROQ_MODELS || process.env.GROQ_MODEL || 'openai/gpt-oss-20b,openai/gpt-oss-120b')
  .split(',').map(s => s.trim()).filter(Boolean);
const RESERVE = Number(process.env.LLM_RESERVE ?? 60); // commentary itne daily requests Ask/moderation ke liye chhodti hai

const state = {}; // model -> { until, remaining }
const st = m => (state[m] ??= { until: 0, remaining: null });

function usable(model, kind) {
  const s = st(model);
  if (Date.now() < s.until) return false;
  if (kind === 'commentary' && s.remaining !== null && s.remaining <= RESERVE) return false;
  return true;
}

export function llmAvailable(kind) {
  return Boolean(process.env.GROQ_API_KEY) && MODELS.some(m => usable(m, kind));
}

export async function complete({ kind = 'default', system, user, maxTokens = 400, timeoutMs = 5000, temperature = 0 }) {
  if (!process.env.GROQ_API_KEY) return null;

  for (const model of MODELS) {
    if (!usable(model, kind)) continue;
    const s = st(model);
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
        body: JSON.stringify({
          model,
          temperature,
          max_tokens: maxTokens,
          reasoning_effort: 'low',
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      const left = res.headers.get('x-ratelimit-remaining-requests');
      if (left !== null && Number.isFinite(Number(left))) s.remaining = Number(left);

      if (res.ok) {
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content?.trim();
        if (text) return text;
        continue;
      }

      const body = await res.text().catch(() => '');
      console.warn(`LLM[${kind}] ${model} status ${res.status}:`, body.slice(0, 160));
      if (res.status === 429) {
        const wait = Number(res.headers.get('retry-after')) || 600;
        s.until = Date.now() + Math.min(wait, 86_400) * 1000;
      } else if (res.status === 404 || res.status === 400) {
        s.until = Date.now() + 3_600_000; // model hi nahi mila ya request galat: ghante bhar chhodo
      } else {
        s.until = Date.now() + 10_000;
      }
    } catch (err) {
      console.warn(`LLM[${kind}] ${model} failed:`, err.message);
      s.until = Date.now() + 5000;
    }
  }
  return null;
}