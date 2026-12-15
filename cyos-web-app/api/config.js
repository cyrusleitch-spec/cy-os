// Public settings only. The anon key is designed to be public; data is protected by row-level security.
const { configured, supabaseUrl, anonKey } = require('./_lib');
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!configured()) return res.status(503).json({ error: 'not_configured' });
  res.status(200).json({ url: supabaseUrl(), anonKey: anonKey(), bucket: 'cyos-files' });
};
