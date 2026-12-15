// Serves a private file: checks who you are, then redirects to a 60-second signed link.
const { userFor, cookie, supabaseUrl, anonKey } = require('./_lib');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const id = String(req.query.id || '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).end('bad id');
  const token = cookie(req, 'cyos_at');
  const user = await userFor(token);
  if (!user) return res.status(401).end('sign in first');
  try {
    const r = await fetch(`${supabaseUrl()}/storage/v1/object/sign/cyos-files/${user.id}/${id}`, {
      method: 'POST',
      headers: { apikey: anonKey(), Authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({ expiresIn: 60 })
    });
    if (!r.ok) return res.status(404).end('not found');
    const { signedURL } = await r.json();
    res.writeHead(302, { Location: `${supabaseUrl()}/storage/v1${signedURL}` }).end();
  } catch (e) { res.status(502).end('storage unavailable'); }
};
