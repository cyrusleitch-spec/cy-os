// Shared helpers for the serverless functions. Nothing here ever reaches the browser.
const url = () => (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const anon = () => process.env.SUPABASE_ANON_KEY || '';

exports.configured = () => !!(url() && anon());
exports.supabaseUrl = url;
exports.anonKey = anon;

// Returns {id,email} for a valid Supabase access token, otherwise null.
exports.userFor = async (token) => {
  if (!token || !url()) return null;
  try {
    const r = await fetch(url() + '/auth/v1/user', { headers: { apikey: anon(), Authorization: 'Bearer ' + token } });
    if (!r.ok) return null;
    const u = await r.json();
    if (!u || !u.id) return null;
    const only = (process.env.ALLOWED_EMAIL || '').trim().toLowerCase();
    if (only && String(u.email || '').toLowerCase() !== only) return null;
    return { id: u.id, email: u.email };
  } catch (e) { return null; }
};

exports.bearer = (req) => {
  const h = req.headers['authorization'] || '';
  return h.startsWith('Bearer ') ? h.slice(7) : '';
};

exports.cookie = (req, name) => {
  const m = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(name + '='));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : '';
};
