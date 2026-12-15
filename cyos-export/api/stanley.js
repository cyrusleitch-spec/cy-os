// Stanley's brain. The Anthropic key lives ONLY here, as a Vercel environment variable.
const { userFor, bearer } = require('./_lib');

const hits = new Map(); // best-effort per-instance rate limit
const limited = (id) => {
  const now = Date.now(), list = (hits.get(id) || []).filter(t => now - t < 60000);
  list.push(now); hits.set(id, list);
  return list.length > 30;
};

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const user = await userFor(bearer(req));
  if (!user) return res.status(401).json({ error: 'not_signed_in' });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: 'not_configured' });
  if (limited(user.id)) return res.status(429).json({ error: 'rate_limited' });

  const b = req.body && typeof req.body === 'object' ? req.body : {};
  const messages = Array.isArray(b.messages) ? b.messages : null;
  if (!messages || !messages.length || messages.length > 80 || JSON.stringify(messages).length > 400000)
    return res.status(400).json({ error: 'bad_request' });
  const tools = (Array.isArray(b.tools) ? b.tools : []).slice(0, 12).map(t => ({
    name: String(t.name).slice(0, 64), description: String(t.description || '').slice(0, 1500),
    input_schema: t.input_schema && typeof t.input_schema === 'object' ? t.input_schema : { type: 'object', properties: {} }
  }));
  const main = process.env.STANLEY_MODEL || 'claude-sonnet-5-5';
  const model = b.tier === 'quick' ? (process.env.STANLEY_MODEL_QUICK || main) : main;

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 1800, messages, ...(tools.length ? { tools } : {}) })
    });
    if (r.status === 429) return res.status(429).json({ error: 'rate_limited' });
    if (!r.ok) { console.error('anthropic', r.status, (await r.text()).slice(0, 300)); return res.status(502).json({ error: 'upstream' }); }
    const out = await r.json();
    res.status(200).json({ content: out.content, stop_reason: out.stop_reason });
  } catch (e) { console.error('stanley', e && e.message); res.status(502).json({ error: 'upstream' }); }
};
