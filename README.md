# IT Library V5

Online library for IT & Computer Science students: buy courses and projects, get beginner hints,
and ask an AI helper (Claude Haiku) that answers questions and fixes bugs in YOUR code - it never
builds projects for you.

## Pages
Every page shares the shield/NT logo, the animated background layer (`js/bg.js`) and the
early-access sales block that is mounted just above the footer.
| Page | Path | Extra background layer |
|---|---|---|
| Home | `/` | - (light: white + light blue, dark: navy + mint) |
| Student sign-in (full name, email, phone) | `/signin.html` | - |
| Catalog - glassy nav tabs: Full Stack Web (HTML+CSS, HTML+CSS+JS, HTML+Bootstrap, React) / Mobile Apps (Flutter, Java+SQLite) / C# | `/catalog.html` | mirror hall (faded) |
| Beginner hints + syntax cheat sheets (Java, JS, Python, C, C++, C#, Dart) | `/hints.html` | colonnade (faded) |
| AI Helper chatbot | `/ai.html` | - |
| Pricing & payment record | `/payment.html` | - |
| Admin (payments + student requests) | `/admin.html` | - |

## Live site (Netlify)
https://it-library-v5.netlify.app - the Express app runs as one Netlify Function.

- `netlify/functions/api.js` wraps `server.js` with `serverless-http`, so `/api/*` is served by the
  same code as `npm start`. `netlify.toml` publishes `public/` as static files, routes `/api/*` to
  the function, maps `/admin` to `admin.html`, and copies the Helmet security headers onto static pages.
- `node_bundler = "esbuild"` is required: `sanitize-html` depends on `htmlparser2`, which is ESM-only,
  and the function runtime fails to `require()` it otherwise.
- Set these in Netlify (Project configuration -> Environment variables -> Values): `SUPABASE_URL`,
  `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `SESSION_SECRET`,
  `ADMIN_PASSWORD`, `AI_FREE_LIMIT`, `AI_LOCKOUT_HOURS`.
  `SESSION_SECRET` must be a fixed value - if it is missing, each cold start signs cookies with a new
  key and everyone gets logged out.
- Deploy a new version: `netlify deploy --prod`.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and fill:
   - `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (Supabase dashboard -> Project Settings -> API)
   - `ANTHROPIC_API_KEY` (from https://console.anthropic.com), optionally `ANTHROPIC_MODEL`
   - `SESSION_SECRET` (any long random string), `ADMIN_PASSWORD`
3. Open your Supabase project -> **SQL Editor** -> paste and run `supabase/schema.sql`
   (creates tables, RLS policies, and seeds the catalog).
4. `npm start` -> http://localhost:3000
5. Admin: open `/admin.html` and login with `ADMIN_PASSWORD`. The admin area is private - no student
   page links to it, and the footer's "Owner area" row only appears in a browser that already holds
   an admin session (`GET /api/admin/whoami`).

## AI rules
- Free students: **10 questions per rolling 5-hour window**; when used up the chatbot closes and
  shows the exact reopen time, or the student can pay for the subscription.
- Admin approves a payment -> student gets unlimited AI for 30 days.
- The last 8 chat turns are sent along with each question, so follow-ups like "still broken" work
  (`AI_HISTORY_TURNS` in `.env` changes this).

## Testing the AI without a key
`npm run test:ai` runs `scripts/test-ai.js`, which boots the real Express app against
`scripts/mock-supabase.js` (an in-memory stand-in for the Supabase REST API) and a stubbed Claude
endpoint. It checks sign-in, quota counting, lockout and reopen time, subscription lift, that
pasted HTML code survives to the model, and that provider failures turn into readable messages.
No `.env` secrets and no live Supabase project are needed.

## Security
- **API keys are server-only** (`.env`); the browser never sees the Anthropic or service-role keys.
  It talks only to our own `/api/*` routes. Inspect view shows plain client code but no secrets;
  run `npm install -D esbuild && npm run build` to ship minified JS if you want the browser
  files unreadable (note: honest minification, not real protection - see below).
- **XSS**: stored/displayed inputs are stripped of HTML tags on the server (`sanitize-html`) and
  HTML-encoded on output; AI answers are HTML-encoded before the chat bubble adds `<pre>`/`<code>`
  wrappers. Questions and pasted code keep their angle brackets (a student debugging HTML must be
  able to paste `<div>`), are length-capped, and never reach the page unescaped.
  Helmet CSP blocks inline scripts (`script-src 'self'`).
- **Rate limiting**: 120 req/15min per IP on `/api`, stricter on sign-in, admin login, and AI.
- **Sessions**: HMAC-signed HttpOnly cookies, timing-safe admin password check.
- **Supabase RLS**: tables are locked; only catalog reads are public, all writes go through the server.
- Cookie flags HttpOnly + SameSite; helmet adds X-Content-Type-Options, X-Frame-Options etc.

> Reality check: anything downloaded to a browser can eventually be read. The real protection is
> that every secret and every trusted action (payments, AI quota, admin) lives on the server.

## Structure
```
server.js              Express app: security, Claude proxy, Supabase data layer
supabase/schema.sql    Tables, RLS, seed data
public/                HTML, css/style.css, js/app.js, js/bg.js, js/admin.js, assets/ (backgrounds)
scripts/               mock-supabase.js + test-ai.js (offline AI test harness)
netlify.toml           publish dir, function routing, security headers
netlify/functions/     api.js - serverless-http wrapper around server.js
.env.example           All secrets to copy into .env
```
