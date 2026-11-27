# IT Library V5

Online library for IT & Computer Science students: buy courses and projects, get beginner hints,
and ask an AI helper (Claude Haiku) that answers questions and fixes bugs in YOUR code - it never
builds projects for you.

## Pages
| Page | Path | Background |
|---|---|---|
| Home | `/` | white + light blue (dark: black + purple) |
| Student sign-in (full name, email, phone) | `/signin.html` | plain |
| Catalog - glassy nav tabs: Full Stack Web (HTML+CSS, HTML+CSS+JS, HTML+Bootstrap, React) / Mobile Apps (Flutter, Java+SQLite) / C# | `/catalog.html` | mirror hall |
| Beginner hints + syntax cheat sheets (Java, JS, Python, C, C++, C#, Dart) | `/hints.html` | colonnade |
| AI Helper chatbot | `/ai.html` | plain |
| Pricing & payment record | `/payment.html` | plain |
| Admin (payments + student requests) | `/admin.html` | plain |

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and fill:
   - `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (Supabase dashboard -> Project Settings -> API)
   - `ANTHROPIC_API_KEY` (from https://console.anthropic.com), optionally `ANTHROPIC_MODEL`
   - `SESSION_SECRET` (any long random string), `ADMIN_PASSWORD`
3. Open your Supabase project -> **SQL Editor** -> paste and run `supabase/schema.sql`
   (creates tables, RLS policies, and seeds the catalog).
4. `npm start` -> http://localhost:3000
5. Admin: open `/admin.html` and login with `ADMIN_PASSWORD`.

## AI rules
- Free students: **10 questions per rolling 5-hour window**; when used up the chatbot closes and
  shows the exact reopen time, or the student can pay for the subscription.
- Admin approves a payment -> student gets unlimited AI for 30 days.

## Security
- **API keys are server-only** (`.env`); the browser never sees the Anthropic or service-role keys.
  It talks only to our own `/api/*` routes. Inspect view shows plain client code but no secrets;
  run `npm install -D esbuild && npm run build` to ship minified JS if you want the browser
  files unreadable (note: honest minification, not real protection - see below).
- **XSS**: all inputs are stripped of HTML tags on the server (`sanitize-html`) and HTML-encoded
  on output; Helmet CSP blocks inline scripts (`script-src 'self'`).
- **Rate limiting**: 120 req/15min per IP on `/api`, stricter on sign-in, admin login, and AI.
- **Sessions**: HMAC-signed HttpOnly cookies, timing-safe admin password check.
- **Supabase RLS**: tables are locked; only catalog reads are public, all writes go through the server.
- Cookie flags HttpOnly + SameSite; helmet adds X-Content-Type-Options, X-Frame-Options etc.

> Reality check: anything downloaded to a browser can eventually be read. The real protection is
> that every secret and every trusted action (payments, AI quota, admin) lives on the server.

## Structure
```
server.js            Express app: security, Claude proxy, Supabase data layer
supabase/schema.sql  Tables, RLS, seed data
public/              HTML, css/style.css, js/app.js, js/admin.js, assets/ (backgrounds)
.env.example         All secrets to copy into .env
```
