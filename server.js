require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const sanitizeHtml = require('sanitize-html');
const { createClient } = require('@supabase/supabase-js');

const PORT = process.env.PORT || 3000;
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const FREE_LIMIT = Number(process.env.AI_FREE_LIMIT || 10);
const LOCKOUT_HOURS = Number(process.env.AI_LOCKOUT_HOURS || 5);
const HISTORY_TURNS = Number(process.env.AI_HISTORY_TURNS || 8);

const PROVIDER_ERRORS = {
  401: 'The AI key was rejected. The site owner must fix ANTHROPIC_API_KEY in .env.',
  403: 'This AI key is not allowed to use the configured model.',
  404: `The configured AI model was not found (ANTHROPIC_MODEL = ${process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5'}).`,
  429: 'The AI provider is rate limited right now, try again in a minute.',
  500: 'The AI provider had a server error, try again in a minute.',
  503: 'The AI provider is overloaded, try again in a minute.',
  529: 'The AI provider is overloaded, try again in a minute.',
};

if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.warn('[warn] Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env');
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.warn('[warn] Set ANTHROPIC_API_KEY in .env - AI endpoint will reject questions');
}

const supabase = createClient(
  process.env.SUPABASE_URL || 'http://localhost',
  process.env.SUPABASE_SERVICE_ROLE_KEY || 'missing-key'
);

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

// ---- Security headers (XSS protection / output encoding at the HTTP level) ----
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'img-src': ["'self'", 'data:'],
      'style-src': ["'self'", "'unsafe-inline'"],
      'connect-src': ["'self'"],
      'script-src': ["'self'"],
    },
  },
  referrerPolicy: { policy: 'no-referrer' },
}));

app.use(express.json({ limit: '64kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---- Rate limiting ----
const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 120, standardHeaders: true, legacyHeaders: false });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 15 });
const aiLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 20 });
app.use('/api/', apiLimiter);

// ---- Input sanitization helper (strip all tags, then HTML-encode on output) ----
const clean = (v) => sanitizeHtml(String(v ?? ''), { allowedTags: [], allowedAttributes: {} }).slice(0, 4000);
const enc = (v) => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// ---- Signed session cookies (no secrets ever sent to the browser) ----
function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${mac}`;
}
function verify(token) {
  if (!token || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  const expect = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  const a = Buffer.from(mac), b = Buffer.from(expect);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try { return JSON.parse(Buffer.from(body, 'base64url').toString()); } catch { return null; }
}
function readCookie(name, req) {
  const raw = (req.headers.cookie || '').split('; ').find(c => c.startsWith(name + '='));
  return raw ? decodeURIComponent(raw.split('=')[1]) : null;
}

async function student(req) {
  const s = verify(readCookie('sid', req));
  if (!s) return null;
  const { data } = await supabase.from('students').select('*').eq('id', s.id).maybeSingle();
  return data || null;
}
function requireStudent(req, res, next) {
  student(req).then(st => {
    if (!st) return res.status(401).json({ error: 'Please sign in first.' });
    req.student = st; next();
  }).catch(() => res.status(500).json({ error: 'Server error' }));
}
function requireAdmin(req, res, next) {
  const a = verify(readCookie('admin', req));
  if (!a || a.role !== 'admin') return res.status(401).json({ error: 'Admin login required.' });
  next();
}

// ================= AUTH =================
app.post('/api/signin', authLimiter, async (req, res) => {
  const fullName = clean(req.body.fullName), email = clean(req.body.email), phone = clean(req.body.phone);
  if (!fullName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !/^[+0-9 -]{7,15}$/.test(phone)) {
    return res.status(400).json({ error: 'Check your full name, email and phone number.' });
  }
  let { data: st } = await supabase.from('students').select('*').eq('email', email).single();
  if (!st) {
    const r = await supabase.from('students').insert({ full_name: fullName, email, phone }).select().single();
    if (r.error) return res.status(500).json({ error: 'Could not save your account.' });
    st = r.data;
  }
  res.setHeader('Set-Cookie', `sid=${sign({ id: st.id })}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800`);
  res.json({ ok: true, student: { fullName: enc(st.full_name), email: enc(st.email), aiSubscribed: st.ai_subscribed } });
});

const activeSub = (st) => !!st.ai_subscribed &&
  (!st.subscription_until || new Date(st.subscription_until) > new Date());

app.get('/api/me', async (req, res) => {
  const st = await student(req);
  res.json(st ? {
    fullName: enc(st.full_name), email: enc(st.email), phone: enc(st.phone),
    aiSubscribed: activeSub(st), subscriptionUntil: st.subscription_until || null,
    joinedAt: st.created_at || null,
  } : null);
});

app.patch('/api/me', requireStudent, async (req, res) => {
  const fullName = clean(req.body.fullName), phone = clean(req.body.phone);
  if (!fullName || !/^[+0-9 -]{7,15}$/.test(phone)) {
    return res.status(400).json({ error: 'Check your full name and phone number.' });
  }
  const { data, error } = await supabase.from('students')
    .update({ full_name: fullName, phone }).eq('id', req.student.id).select().single();
  if (error || !data) return res.status(500).json({ error: 'Could not save your details.' });
  res.json({ ok: true, student: { fullName: enc(data.full_name), email: enc(data.email), phone: enc(data.phone) } });
});

app.get('/api/me/payments', requireStudent, async (req, res) => {
  const { data } = await supabase.from('payments')
    .select('id, plan, item, amount, method, reference, status, created_at')
    .eq('student_id', req.student.id).order('created_at', { ascending: false });
  res.json({ payments: data || [] });
});

app.get('/api/me/requests', requireStudent, async (req, res) => {
  const { data } = await supabase.from('requests')
    .select('id, kind, stack, title, details, status, created_at')
    .eq('student_id', req.student.id).order('created_at', { ascending: false });
  res.json({ requests: data || [] });
});

const DOC_LINKS = {
  Word: 'https://www.microsoft.com/en-us/microsoft-365/word',
  Excel: 'https://www.microsoft.com/en-us/microsoft-365/excel',
  PowerPoint: 'https://www.microsoft.com/en-us/microsoft-365/powerpoint',
  Outlook: 'https://www.microsoft.com/en-us/microsoft-365/outlook',
  OneNote: 'https://www.microsoft.com/en-us/microsoft-365/onenote',
  Teams: 'https://www.microsoft.com/en-us/microsoft-teams/download-app',
  OneDrive: 'https://www.microsoft.com/en-us/microsoft-365/onedrive/download',
  Forms: 'https://forms.cloud.microsoft/',
  Sway: 'https://sway.cloud.microsoft/',
  Access: 'https://www.microsoft.com/en-us/microsoft-365/access',
  Publisher: 'https://www.microsoft.com/en-us/microsoft-365/publisher',
  Copilot: 'https://copilot.com/',
};

app.get('/api/docs/links', requireStudent, (req, res) => res.json({ links: DOC_LINKS, pack: 'https://setup.office.com/' }));

app.post('/api/signout', (req, res) => {
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  res.json({ ok: true });
});

// ================= CATALOG =================
app.get('/api/catalog', async (req, res) => {
  const [c, p] = await Promise.all([
    supabase.from('courses').select('track,stack,title,level,price,description'),
    supabase.from('projects').select('track,stack,title,level,price,description'),
  ]);
  res.json({ courses: c.data || [], projects: p.data || [] });
});

// ================= PAYMENTS =================
app.post('/api/payments', requireStudent, async (req, res) => {
  const plan = clean(req.body.plan), method = clean(req.body.method);
  const reference = clean(req.body.reference);
  const amount = Number(req.body.amount);
  if (!['ai-subscription', 'course', 'project'].includes(plan) || !reference || !(amount > 0)) {
    return res.status(400).json({ error: 'Invalid payment details.' });
  }
  const { error } = await supabase.from('payments').insert({
    student_id: req.student.id, plan, amount, method: method || 'bank_transfer',
    reference, item: clean(req.body.item) || null,
  });
  if (error) return res.status(500).json({ error: 'Could not record payment.' });
  res.json({ ok: true, message: 'Payment recorded. The admin will verify and activate it.' });
});

// ================= COURSE/PROJECT REQUESTS =================
app.post('/api/requests', requireStudent, aiLimiter, async (req, res) => {
  const kind = clean(req.body.kind), title = clean(req.body.title), details = clean(req.body.details);
  if (!['course', 'project'].includes(kind) || !title) {
    return res.status(400).json({ error: 'Choose course or project and give a title.' });
  }
  const { error } = await supabase.from('requests').insert({
    student_id: req.student.id, kind, title, details, stack: clean(req.body.stack) || null,
  });
  if (error) return res.status(500).json({ error: 'Could not save your request.' });
  res.json({ ok: true, message: 'Request sent to the admin.' });
});

// ================= AI CHATBOT (Claude proxy) =================
const SYSTEM_PROMPT = `You are the IT Library helper for IT and computer science students.
Rules:
- Answer questions about programming concepts, syntax, debugging, fixing bugs and explaining errors.
- Help students understand THEIR existing code and how to solve problems in it.
- You must NEVER write complete projects or full course assignments for a student. If asked to build a project from scratch, politely refuse, explain that the library sells ready projects instead, and suggest the catalog page.
- Keep answers short, practical, with small code snippets when useful.`;

// Text for the AI path keeps HTML/CSS code intact: length-capped here, escaped on output.
const plain = (v) => String(v ?? '').slice(0, 4000);

app.post('/api/ask', aiLimiter, requireStudent, async (req, res) => {
  const question = plain(req.body.question);
  if (!question.trim()) return res.status(400).json({ error: 'Type a question first.' });

  // 1) Subscription / quota check: free students get AI_FREE_LIMIT questions per rolling LOCKOUT_HOURS window
  let subscribed = req.student.ai_subscribed &&
    (!req.student.subscription_until || new Date(req.student.subscription_until) > new Date());

  let used = 0, windowStart = null;
  if (!subscribed) {
    windowStart = new Date(Date.now() - LOCKOUT_HOURS * 3600 * 1000);
    const { count } = await supabase.from('ai_usage')
      .select('*', { count: 'exact', head: true })
      .eq('student_id', req.student.id).gte('created_at', windowStart.toISOString());
    used = count || 0;
    if (used >= FREE_LIMIT) {
      const { data: last } = await supabase.from('ai_usage')
        .select('created_at').eq('student_id', req.student.id)
        .gte('created_at', windowStart.toISOString()).order('created_at').limit(1).maybeSingle();
      const unlock = new Date(new Date(last?.created_at || Date.now()).getTime() + LOCKOUT_HOURS * 3600 * 1000);
      return res.status(429).json({
        locked: true, used, limit: FREE_LIMIT,
        message: `You used all ${FREE_LIMIT} free questions. Pay for the AI subscription to continue, or the chatbot reopens at ${unlock.toLocaleString()}.`,
      });
    }
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'AI is not configured yet (missing ANTHROPIC_API_KEY in .env).' });
  }

  // 2) Prior turns give the model context for follow-up questions
  const history = (Array.isArray(req.body.history) ? req.body.history : [])
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && String(m.content).trim())
    .slice(-HISTORY_TURNS)
    .map(m => ({ role: m.role, content: plain(m.content) }));

  // 3) Ask Claude - key stays on the server only
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
        max_tokens: 1024,
        system: SYSTEM_PROMPT,
        messages: [...history, { role: 'user', content: question }],
        temperature: 0.4,
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) {
      const body = await r.text();
      console.error('Claude error', r.status, body.slice(0, 300));
      return res.status(502).json({ error: PROVIDER_ERRORS[r.status] || 'The AI service is busy, try again in a minute.' });
    }
    const json = await r.json();
    const answer = (json.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n') || 'No answer returned.';

    // 4) Log usage for the quota
    await supabase.from('ai_usage').insert({ student_id: req.student.id, question: question.slice(0, 500) });
    const remaining = subscribed ? null : FREE_LIMIT - used - 1;
    res.json({ answer: enc(answer), remaining, subscribed });
  } catch (e) {
    console.error(e.name === 'TimeoutError' ? 'Claude request timed out' : e);
    res.status(502).json({ error: e.name === 'TimeoutError'
      ? 'The AI took too long to answer, try again.' : 'Could not reach the AI service.' });
  }
});

app.get('/api/ai/status', requireStudent, async (req, res) => {
  if (activeSub(req.student)) return res.json({ subscribed: true, remaining: Infinity });
  const windowStart = new Date(Date.now() - LOCKOUT_HOURS * 3600 * 1000);
  const { count } = await supabase.from('ai_usage')
    .select('*', { count: 'exact', head: true })
    .eq('student_id', req.student.id).gte('created_at', windowStart.toISOString());
  res.json({ subscribed: false, remaining: Math.max(0, FREE_LIMIT - (count || 0)), limit: FREE_LIMIT });
});

// ================= ADMIN =================
app.post('/api/admin/login', authLimiter, (req, res) => {
  const pw = String(req.body.password || '');
  const expected = String(process.env.ADMIN_PASSWORD || '');
  const h = (s) => crypto.createHash('sha256').update(s).digest();
  if (!expected || !crypto.timingSafeEqual(h(pw), h(expected))) {
    return res.status(401).json({ error: 'Wrong admin password.' });
  }
  res.setHeader('Set-Cookie', `admin=${sign({ role: 'admin' })}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`);
  res.json({ ok: true });
});

app.get('/api/admin/whoami', requireAdmin, (req, res) => res.json({ ok: true }));

app.get('/api/admin/payments', requireAdmin, async (req, res) => {
  const { data } = await supabase.from('payments')
    .select('id, plan, item, amount, method, reference, status, created_at, students(full_name, email)')
    .order('created_at', { ascending: false }).limit(200);
  res.json({ payments: (data || []).map(p => ({ ...p, students: p.students && { full_name: enc(p.students.full_name), email: enc(p.students.email) } })) });
});

app.post('/api/admin/payments/:id/approve', requireAdmin, async (req, res) => {
  const { data: pay } = await supabase.from('payments').select('*').eq('id', req.params.id).single();
  if (!pay) return res.status(404).json({ error: 'Payment not found.' });
  await supabase.from('payments').update({ status: 'approved' }).eq('id', pay.id);
  if (pay.plan === 'ai-subscription') {
    const until = new Date(Date.now() + 30 * 86400 * 1000);
    await supabase.from('students').update({ ai_subscribed: true, subscription_until: until.toISOString() }).eq('id', pay.student_id);
  }
  res.json({ ok: true });
});

app.post('/api/admin/payments/:id/reject', requireAdmin, async (req, res) => {
  await supabase.from('payments').update({ status: 'rejected' }).eq('id', req.params.id);
  res.json({ ok: true });
});

app.get('/api/admin/requests', requireAdmin, async (req, res) => {
  const { data } = await supabase.from('requests')
    .select('id, kind, stack, title, details, status, created_at, students(full_name, email)')
    .order('created_at', { ascending: false }).limit(200);
  res.json({ requests: (data || []).map(r => ({ ...r, students: r.students && { full_name: enc(r.students.full_name), email: enc(r.students.email) } })) });
});

app.post('/api/admin/requests/:id/status', requireAdmin, async (req, res) => {
  const status = clean(req.body.status);
  if (!['new', 'in_progress', 'delivered'].includes(status)) return res.status(400).json({ error: 'Bad status.' });
  await supabase.from('requests').update({ status }).eq('id', req.params.id);
  res.json({ ok: true });
});

// ---- Library content: courses and projects, edited from the admin page ----
const catalogTable = (kind) => (kind === 'courses' || kind === 'projects' ? kind : null);

function catalogValues(body) {
  const v = {
    track: clean(body.track), stack: clean(body.stack), title: clean(body.title),
    level: clean(body.level) || 'beginner', price: Number(body.price), description: clean(body.description),
  };
  if (!v.track || !v.stack || !v.title) return { error: 'Track, stack and title are required.' };
  if (!Number.isFinite(v.price) || v.price < 0) return { error: 'Price must be a number of 0 or more.' };
  return { values: v };
}

app.get('/api/admin/catalog', requireAdmin, async (req, res) => {
  const [courses, projects] = await Promise.all([
    supabase.from('courses').select('*').order('track').order('title'),
    supabase.from('projects').select('*').order('track').order('title'),
  ]);
  res.json({ courses: courses.data || [], projects: projects.data || [] });
});

app.post('/api/admin/catalog/:kind', requireAdmin, async (req, res) => {
  const table = catalogTable(req.params.kind);
  if (!table) return res.status(404).json({ error: 'Unknown list.' });
  const { values, error } = catalogValues(req.body);
  if (error) return res.status(400).json({ error });
  const { data, error: dbError } = await supabase.from(table).insert(values).select().single();
  if (dbError) return res.status(500).json({ error: 'Could not save the entry.' });
  res.json({ ok: true, item: data });
});

app.patch('/api/admin/catalog/:kind/:id', requireAdmin, async (req, res) => {
  const table = catalogTable(req.params.kind);
  if (!table) return res.status(404).json({ error: 'Unknown list.' });
  const { values, error } = catalogValues(req.body);
  if (error) return res.status(400).json({ error });
  const { data, error: dbError } = await supabase.from(table).update(values).eq('id', req.params.id).select().single();
  if (dbError || !data) return res.status(404).json({ error: 'Entry not found.' });
  res.json({ ok: true, item: data });
});

app.delete('/api/admin/catalog/:kind/:id', requireAdmin, async (req, res) => {
  const table = catalogTable(req.params.kind);
  if (!table) return res.status(404).json({ error: 'Unknown list.' });
  const { data, error } = await supabase.from(table).delete().eq('id', req.params.id).select();
  if (error) return res.status(500).json({ error: 'Could not delete the entry.' });
  if (!data || !data.length) return res.status(404).json({ error: 'Entry not found.' });
  res.json({ ok: true });
});

app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

module.exports = app;

if (require.main === module) {
  app.listen(PORT, () => console.log(`IT Library V5 running at http://localhost:${PORT}`));
}
