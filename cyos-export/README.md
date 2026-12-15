# CY.OS: deploying on your own (Vercel + Supabase)

CY.OS then runs without Claude. Your data lives in your Supabase project, Stanley's brain is your own Anthropic API key, and the site is hosted on Vercel.

## What is in this folder
- `public/index.html`: the CY.OS page, unchanged apart from a sign-in gate and the connection to Supabase.
- `public/supabase-adapter.js`: login, database, private file storage, backup and restore.
- `api/stanley.js`: Stanley's AI calls. **Your Anthropic key lives only here, as a Vercel environment variable.**
- `api/blob.js`: hands out your private files, only to you, through 60-second links.
- `supabase/schema.sql`: the tables, the private file bucket, and the rules that stop anyone but you reading them.
- `build.py` + `cyos-source.html`: rebuild `public/index.html` if you change the page.

## Set-up (about 20 minutes)

**1. Supabase** (supabase.com, free plan is enough)
1. New project. Pick a region near you.
2. SQL Editor, New query, paste all of `supabase/schema.sql`, Run.
3. Authentication, Users, **Add user**: your email and a strong password (tick auto-confirm).
4. Authentication, Sign In / Providers, Email: **turn OFF "Allow new users to sign up"**. This keeps CY.OS single-user.
5. Project Settings, API: copy the **Project URL** and the **anon public** key. Do not use the service_role key anywhere.

**2. Vercel** (vercel.com)
1. Put this folder in a **private** GitHub repository and import it as a new Vercel project (framework: Other; no build command; output directory: leave empty).
2. Settings, Environment Variables, add: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `ANTHROPIC_API_KEY`, and `ALLOWED_EMAIL` (your login email). Optional: `STANLEY_MODEL`.
3. Deploy. Open the address Vercel gives you and sign in.

**3. Bring your data across**
1. In the current CY.OS inside Claude: Core page, bottom, **Download backup**.
2. On your new site: **ACCOUNT** (bottom left), **Restore from backup…**, choose that file.
3. Files uploaded inside the Claude version are not in the backup. Re-upload them on the new site.

## Security notes
- Row-level security is on for every table and for file storage: even with the public anon key, nobody can read your records or files without your login.
- No AI key or admin key is ever sent to the browser. `ALLOWED_EMAIL` means even a second Supabase user could not use Stanley or your files.
- Stanley asks you to confirm before he records money or shifts. The page asks before deleting.
- Backups: ACCOUNT, Download backup, saves all records as JSON (keep it somewhere private). Supabase's own dashboard also offers backups on paid plans. Uploaded files stay in Supabase Storage and are not inside the JSON.
- Reminders show only while CY.OS is open. There is no background push service.

## What has and has not been tested
Tested here against a stand-in for Supabase: sign-in gate, saving and loading records, restore, backup, private file upload, signed file links, the server-side AI route with a tool loop, refusal of signed-out requests, the Content-Security-Policy, and the whole CY.OS page.
**Not tested** (no access from where this was built): your real Supabase project, a real Vercel deploy, a real Anthropic key, realtime sync between devices, microphone on your own phone. Check those first when you deploy; if something fails, the browser console and the Vercel function logs say why.

## Voice
Speech in and out uses your browser (Chrome, Edge and Safari support it). Allow the microphone when asked. The voice code sits behind one small block (`VOICE` in the page) so a live conversational voice service can replace it later.
