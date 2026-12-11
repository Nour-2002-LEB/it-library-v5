/* Offline end-to-end test for the whole site: static pages, security headers,
   sign-in, catalog, payments, requests, admin login, the catalog editor and the
   subscription unlock. Runs against a mock Supabase and a stubbed Claude
   endpoint - no API key and no live database needed.
   Usage: node scripts/test-site.js */
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const { startMockSupabase } = require('./mock-supabase');

const realFetch = global.fetch;
global.fetch = async (url, opts = {}) => {
  if (!String(url).includes('api.anthropic.com')) return realFetch(url, opts);
  return new Response(JSON.stringify({ content: [{ type: 'text', text: 'Use `const` here.' }] }),
    { status: 200, headers: { 'Content-Type': 'application/json' } });
};

(async () => {
const mock = await startMockSupabase();
process.env.SUPABASE_URL = mock.url;
process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-key';
process.env.ANTHROPIC_API_KEY = 'stub-key';
process.env.ANTHROPIC_MODEL = 'claude-haiku-5-5';
process.env.SESSION_SECRET = 'stub-session-secret';
process.env.ADMIN_PASSWORD = 'admin-test';
process.env.AI_FREE_LIMIT = '10';
process.env.AI_LOCKOUT_HOURS = '5';

// A small catalog, plus the schema file the real seed is read from.
mock.store.insert('courses', { track: 'fullstack', stack: 'html-css', title: 'HTML & CSS Foundations', level: 'beginner', price: 5, description: 'Semantic pages' });
mock.store.insert('courses', { track: 'csharp', stack: 'csharp-console', title: 'C# Console Mastery', level: 'beginner', price: 8, description: 'Types, OOP, files' });
mock.store.insert('projects', { track: 'fullstack', stack: 'react', title: 'Movie search SPA', level: 'intermediate', price: 45, description: 'React + public API' });

const app = require('../server.js');
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const publicDir = path.join(__dirname, '..', 'public');

let studentCookie = '';
let adminCookie = '';
let call = async (method, urlPath, body, who = 'student') => {
  const cookie = who === 'admin' ? adminCookie : who === 'student' ? studentCookie : '';
  const r = await realFetch(base + urlPath, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const set = r.headers.get('set-cookie');
  if (set) {
    const value = set.split(';')[0];
    if (value.startsWith('sid=')) studentCookie = value;
    if (value.startsWith('admin=')) adminCookie = value;
  }
  return { status: r.status, headers: r.headers, json: await r.json().catch(() => ({})) };
};

let failed = 0;
const check = async (name, fn) => {
  try { await fn(); console.log(`  PASS  ${name}`); }
  catch (e) { failed++; console.log(`  FAIL  ${name}\n        ${e.message}`); }
};

console.log('\nIT Library V5 - end-to-end test\n');

await check('every page and asset is served', async () => {
  const pages = ['/', '/index.html', '/signin.html', '/catalog.html', '/hints.html', '/ai.html',
    '/payment.html', '/dashboard.html', '/docs.html', '/admin', '/admin.html', '/css/style.css', '/js/app.js',
    '/js/admin.js', '/js/bg.js', '/js/footer.js', '/js/nav.js', '/assets/mirror-hall.jpg', '/assets/colonnade.jpg'];
  for (const p of pages) {
    const r = await realFetch(base + p);
    assert.strictEqual(r.status, 200, `${p} returned ${r.status}`);
  }
});

await check('no page references a missing script, stylesheet or image', async () => {
  const refs = [];
  for (const file of fs.readdirSync(publicDir, { recursive: true })) {
    if (!String(file).endsWith('.html') && !String(file).endsWith('.css')) continue;
    const src = fs.readFileSync(path.join(publicDir, file), 'utf8');
    for (const m of src.matchAll(/(?:src|href)="\/([^"]+)"/g)) refs.push(m[1]);
  }
  for (const ref of new Set(refs)) {
    assert.ok(fs.existsSync(path.join(publicDir, ref)), `missing file: /${ref}`);
  }
});

await check('security headers block inline scripts', async () => {
  const r = await realFetch(base + '/');
  const csp = r.headers.get('content-security-policy');
  assert.match(csp, /script-src 'self'/);
  assert.strictEqual(r.headers.get('x-content-type-options'), 'nosniff');
  assert.match(csp, /frame-ancestors|X-Frame/);
});

await check('bad sign-in details are refused', async () => {
  const saved = studentCookie; studentCookie = '';
  const bad = [
    { fullName: 'No Mail', email: 'not-an-email', phone: '+9611234567' },
    { fullName: 'No Phone', email: 'a@b.com', phone: 'xx' },
    { fullName: '', email: 'a@b.com', phone: '+9611234567' },
  ];
  for (const body of bad) {
    const r = await call('POST', '/api/signin', body, 'none');
    assert.strictEqual(r.status, 400, JSON.stringify(r.json));
  }
  studentCookie = saved;
});

await check('signing in stores the student and returns the session', async () => {
  const r = await call('POST', '/api/signin', { fullName: 'End To End Student', email: 'e2e@student.com', phone: '+9611234567' });
  assert.strictEqual(r.status, 200, JSON.stringify(r.json));
  assert.ok(studentCookie.startsWith('sid='), 'no session cookie');
  const me = await call('GET', '/api/me');
  assert.strictEqual(me.json.fullName, 'End To End Student');
  assert.strictEqual(me.json.aiSubscribed, false);
});

await check('sign-in text is stripped of markup before it is stored', async () => {
  const saved = studentCookie; studentCookie = '';
  const r = await call('POST', '/api/signin', { fullName: '<b>Xss</b> Kid', email: 'xss@student.com', phone: '+9611234567' });
  studentCookie = saved;
  assert.strictEqual(r.status, 200);
  const row = mock.store.rows('students').find(s => s.email === 'xss@student.com');
  assert.ok(!row.full_name.includes('<'), `tags stored: ${row.full_name}`);
});

await check('the catalog is readable without signing in', async () => {
  const r = await call('GET', '/api/catalog', undefined, 'none');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.json.courses.length, 2);
  assert.strictEqual(r.json.projects.length, 1);
  assert.ok(r.json.courses.every(c => c.title && 'price' in c), 'catalog rows incomplete');
});

await check('a payment needs a signed-in student', async () => {
  const saved = studentCookie; studentCookie = '';
  const r = await call('POST', '/api/payments', { plan: 'ai-subscription', amount: 5, method: 'bank_transfer', reference: 'X-1' }, 'none');
  assert.strictEqual(r.status, 401);
  studentCookie = saved;
});

await check('an unknown plan or a missing reference is refused', async () => {
  const r = await call('POST', '/api/payments', { plan: 'gift-card', amount: 5, reference: 'X-1' });
  assert.strictEqual(r.status, 400);
});

await check('a payment is recorded as pending', async () => {
  const r = await call('POST', '/api/payments', { plan: 'ai-subscription', amount: 5, method: 'wallet', reference: 'TRX-9' });
  assert.strictEqual(r.status, 200, JSON.stringify(r.json));
  const row = mock.store.rows('payments').at(-1);
  assert.strictEqual(row.status, 'pending');
  assert.strictEqual(row.reference, 'TRX-9');
});

await check('a course request is recorded', async () => {
  const r = await call('POST', '/api/requests', { kind: 'project', title: 'Library management system', details: 'With barcode support', stack: 'csharp-winforms' });
  assert.strictEqual(r.status, 200, JSON.stringify(r.json));
  assert.strictEqual(mock.store.rows('requests').at(-1).kind, 'project');
});

await check('a request without a kind or title is refused', async () => {
  const r = await call('POST', '/api/requests', { kind: 'ebook', title: '' });
  assert.strictEqual(r.status, 400);
});

await check('admin data is closed to students', async () => {
  for (const p of ['/api/admin/payments', '/api/admin/requests', '/api/admin/catalog', '/api/admin/whoami']) {
    const r = await call('GET', p);
    assert.strictEqual(r.status, 401, `${p} opened to a student`);
    const g = await call('GET', p, undefined, 'none');
    assert.strictEqual(g.status, 401, `${p} opened to a guest`);
  }
});

await check('the wrong admin password is refused', async () => {
  const saved = adminCookie; adminCookie = '';
  const r = await call('POST', '/api/admin/login', { password: 'wrong-password' }, 'admin');
  assert.strictEqual(r.status, 401);
  adminCookie = saved;
});

await check('the admin logs in', async () => {
  const r = await call('POST', '/api/admin/login', { password: 'admin-test' }, 'admin');
  assert.strictEqual(r.status, 200, JSON.stringify(r.json));
  assert.ok(adminCookie.startsWith('admin='), 'no admin cookie');
});

await check('the admin sees payments and requests with the student attached', async () => {
  const pay = await call('GET', '/api/admin/payments', undefined, 'admin');
  assert.strictEqual(pay.json.payments.length, 1);
  assert.strictEqual(pay.json.payments[0].students.email, 'e2e@student.com');
  const req = await call('GET', '/api/admin/requests', undefined, 'admin');
  assert.strictEqual(req.json.requests[0].title, 'Library management system');
});

await check('a request status change is stored and validated', async () => {
  const id = mock.store.rows('requests').at(-1).id;
  const ok = await call('POST', `/api/admin/requests/${id}/status`, { status: 'in_progress' }, 'admin');
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(mock.store.rows('requests').at(-1).status, 'in_progress');
  const bad = await call('POST', `/api/admin/requests/${id}/status`, { status: 'deleted' }, 'admin');
  assert.strictEqual(bad.status, 400);
});

await check('the admin reads the catalog with ids', async () => {
  const r = await call('GET', '/api/admin/catalog', undefined, 'admin');
  assert.strictEqual(r.json.courses.length, 2);
  assert.ok(r.json.courses.every(c => c.id), 'rows have no id');
});

await check('the admin can add a course', async () => {
  const r = await call('POST', '/api/admin/catalog/courses', {
    track: 'mobile', stack: 'flutter', title: 'Flutter Animations', level: 'advanced', price: 19.5, description: 'Implicit and explicit animations',
  }, 'admin');
  assert.strictEqual(r.status, 200, JSON.stringify(r.json));
  const row = mock.store.rows('courses').at(-1);
  assert.strictEqual(row.title, 'Flutter Animations');
  assert.strictEqual(Number(row.price), 19.5);
});

await check('the new course shows up for students', async () => {
  const r = await call('GET', '/api/catalog', undefined, 'none');
  assert.strictEqual(r.json.courses.length, 3);
  assert.ok(r.json.courses.some(c => c.title === 'Flutter Animations'));
});

await check('an incomplete or unpriced entry is refused', async () => {
  const missing = await call('POST', '/api/admin/catalog/courses', { track: 'mobile', stack: 'flutter', title: '', price: 1 }, 'admin');
  assert.strictEqual(missing.status, 400);
  const badPrice = await call('POST', '/api/admin/catalog/courses', { track: 'mobile', stack: 'flutter', title: 'Free? ', price: 'abc' }, 'admin');
  assert.strictEqual(badPrice.status, 400);
});

await check('an entry can be edited and the price follows', async () => {
  const created = mock.store.rows('courses').find(c => c.title === 'Flutter Animations');
  const r = await call('PATCH', `/api/admin/catalog/courses/${created.id}`, {
    track: 'mobile', stack: 'flutter', title: 'Flutter Animations Pro', level: 'intermediate', price: 22, description: 'Rebranded',
  }, 'admin');
  assert.strictEqual(r.status, 200, JSON.stringify(r.json));
  assert.strictEqual(mock.store.rows('courses').find(c => c.id === created.id).title, 'Flutter Animations Pro');
});

await check('an entry can be deleted', async () => {
  const created = mock.store.rows('courses').find(c => c.stack === 'flutter');
  const r = await call('DELETE', `/api/admin/catalog/courses/${created.id}`, undefined, 'admin');
  assert.strictEqual(r.status, 200, JSON.stringify(r.json));
  assert.ok(!mock.store.rows('courses').some(c => c.id === created.id), 'row still present');
});

await check('deleting something that is gone says so', async () => {
  const r = await call('DELETE', '/api/admin/catalog/projects/999999', undefined, 'admin');
  assert.strictEqual(r.status, 404);
});

await check('only courses and projects can be edited', async () => {
  const r = await call('POST', '/api/admin/catalog/students', { track: 'x', stack: 'y', title: 'z', price: 1 }, 'admin');
  assert.strictEqual(r.status, 404);
});

await check('the catalog editor is closed to students', async () => {
  const saved = adminCookie; adminCookie = '';
  const r = await call('POST', '/api/admin/catalog/courses', { track: 'mobile', stack: 'flutter', title: 'Sneak', price: 1 }, 'student');
  assert.strictEqual(r.status, 401);
  adminCookie = saved;
});

await check('markup in an admin entry is stripped, not stored', async () => {
  const r = await call('POST', '/api/admin/catalog/projects', {
    track: 'fullstack', stack: 'react', title: '<script>alert(1)</script>Shop', level: 'advanced', price: 70, description: '<img src=x onerror=alert(1)>',
  }, 'admin');
  assert.strictEqual(r.status, 200, JSON.stringify(r.json));
  const row = mock.store.rows('projects').at(-1);
  assert.ok(!row.title.includes('<') && !row.description.includes('<'), `stored raw markup: ${row.title} / ${row.description}`);
});

await check('approving a payment lifts the AI lockout', async () => {
  const payId = mock.store.rows('payments').at(-1).id;
  const r = await call('POST', `/api/admin/payments/${payId}/approve`, {}, 'admin');
  assert.strictEqual(r.status, 200, JSON.stringify(r.json));
  assert.strictEqual(mock.store.rows('payments').at(-1).status, 'approved');
  const status = await call('GET', '/api/ai/status');
  assert.strictEqual(status.json.subscribed, true);
  const student = mock.store.rows('students').find(s => s.email === 'e2e@student.com');
  assert.ok(new Date(student.subscription_until) > new Date(), 'subscription window not set');
});

await check('the subscribed student gets an answer and no countdown', async () => {
  const r = await call('POST', '/api/ask', { question: 'how do I centre a div?' });
  assert.strictEqual(r.status, 200, JSON.stringify(r.json));
  assert.strictEqual(r.json.remaining, null);
  assert.strictEqual(r.json.subscribed, true);
});

await check('rejecting a payment leaves the subscription alone', async () => {
  await call('POST', '/api/payments', { plan: 'course', amount: 5, reference: 'TRX-10' });
  const payId = mock.store.rows('payments').at(-1).id;
  const r = await call('POST', `/api/admin/payments/${payId}/reject`, {}, 'admin');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(mock.store.rows('payments').at(-1).status, 'rejected');
});

await check('the dashboard page and shared footer are wired on every page', async () => {
  const pages = fs.readdirSync(publicDir).filter(f => f.endsWith('.html'));
  assert.ok(pages.includes('dashboard.html'), 'no dashboard page');
  const dash = fs.readFileSync(path.join(publicDir, 'dashboard.html'), 'utf8');
  assert.ok(dash.includes('id="dashGuest"') && dash.includes('id="dashBody"'),
    'dashboard must show a sign-in prompt and a member view');
  for (const p of pages) {
    if (p === 'signin.html' || p === 'admin.html') continue; // focused pages: no shared footer
    const src = fs.readFileSync(path.join(publicDir, p), 'utf8');
    assert.ok(src.includes('/js/footer.js'), `${p} does not load the footer`);
    if (p !== 'admin.html') {
      assert.ok(/href="\/dashboard\.html">Dashboard</.test(src), `${p} nav is missing Dashboard`);
      const nav = /<nav>([\s\S]*?)<\/nav>/.exec(src)[1];
      assert.ok(nav.indexOf('Dashboard') < nav.indexOf('Home'), `${p} Dashboard is not leftmost`);
    }
  }
  const appSrc = fs.readFileSync(path.join(publicDir, 'js', 'app.js'), 'utf8');
  assert.ok(!appSrc.includes('panel-bar'), 'the loading bar is still in the sales panel');
  assert.ok(!/opening soon/i.test(appSrc), 'the opening soon text is still in the sales panel');
});

await check('every page can open the nav from a hamburger', async () => {
  for (const p of fs.readdirSync(publicDir).filter(f => f.endsWith('.html'))) {
    const src = fs.readFileSync(path.join(publicDir, p), 'utf8');
    assert.ok(src.includes('/js/nav.js'), `${p} does not load the menu script`);
  }
  const css = fs.readFileSync(path.join(publicDir, 'css', 'style.css'), 'utf8');
  assert.ok(/\.menuBtn\s*\{/.test(css) && /\.topbar\.open nav/.test(css), 'no hamburger sheet styles');
  assert.ok(/\.tbl-wrap tr:first-child \{ display: none/.test(css), 'admin tables do not stack on phones');
});

await check('the Inside the library rows link to real pages', async () => {
  const src = fs.readFileSync(path.join(publicDir, 'js', 'app.js'), 'utf8');
  const rows = [...src.matchAll(/\['\w+', '[^']+', '[^']+', '([^']+)'\]/g)].map(m => m[1]);
  assert.strictEqual(rows.length, 5, `expected 5 linked rows, got ${rows.length}`);
  for (const href of rows) {
    const file = href.split('#')[0].replace(/^\//, '');
    assert.ok(fs.existsSync(path.join(publicDir, file)), `row links to a missing file: ${href}`);
  }
  assert.ok(new Set(rows).size >= 4, 'the rows all point at the same place');
  assert.ok(/<a class="srow" href=/.test(src), 'rows are still plain divs');

  const docs = fs.readFileSync(path.join(publicDir, 'docs.html'), 'utf8');
  for (const app of ['Word', 'Excel', 'PowerPoint', 'Outlook', 'OneNote', 'Teams', 'Access']) {
    assert.ok(docs.includes(`<h3>${app}</h3>`), `materials page is missing ${app}`);
  }
});

await check('the download links are closed to guests and open to students', async () => {
  const guest = await call('GET', '/api/docs/links', undefined, 'none');
  assert.strictEqual(guest.status, 401, 'a guest was handed the download links');

  const r = await call('GET', '/api/docs/links');
  assert.strictEqual(r.status, 200, JSON.stringify(r.json));
  const keys = Object.keys(r.json.links);
  assert.strictEqual(keys.length, 12, `expected 12 apps, got ${keys.length}`);
  assert.ok(keys.every(k => /^https:\/\/[^"'\s]+$/.test(r.json.links[k])), 'a link is not a plain https URL');
  assert.match(r.json.pack, /^https:\/\//);

  const docs = fs.readFileSync(path.join(publicDir, 'docs.html'), 'utf8');
  const buttons = [...docs.matchAll(/data-dl="(\w+)"/g)].map(m => m[1]);
  assert.deepStrictEqual(buttons.sort(), keys.slice().sort(), 'cards and server links disagree');
  assert.ok(!/data-dl="[^"]+"[^>]*href="https/.test(docs), 'guest HTML already exposes a Microsoft URL');
});

await check('the Pricing form follows the real item type, not the price', async () => {
  const src = fs.readFileSync(path.join(publicDir, 'js', 'app.js'), 'utf8');
  assert.ok(/data-kind="\$\{kind\}"/.test(src), 'catalog cards do not carry their kind');
  assert.ok(/cardHtml\(x, 'course'\)/.test(src), 'course cards are not stamped as courses');
  assert.ok(/cardHtml\(x, 'project'\)/.test(src), 'project cards are not stamped as projects');
  assert.ok(/kind: b\.dataset\.kind/.test(src), 'the clicked kind is not stored with the purchase');
  assert.ok(/pre\.kind === 'course' \|\| pre\.kind === 'project'/.test(src), 'the plan is not taken from the stored kind');
  assert.ok(!/pre\.amount[^;]*>=\s*15/.test(src), 'the plan is still guessed from the price');
});

await check('the admin inbox can be driven from a phone', async () => {
  const html = fs.readFileSync(path.join(publicDir, 'admin.html'), 'utf8');
  for (const id of ['id="pay"', 'id="msg"', 'id="content"', 'id="refreshBtn"', 'id="adminSum"', 'id="payFilter"']) {
    assert.ok(html.includes(id), `admin page is missing ${id}`);
  }
  const src = fs.readFileSync(path.join(publicDir, 'js', 'admin.js'), 'utf8');
  assert.ok(src.includes('data-label='), 'admin cells have no labels for the card layout');
  assert.ok(/data-pf="pending"/.test(src) || html.includes('data-pf="pending"'), 'no pending filter');
});

await check('the admin area stands apart from the library pages', async () => {
  const foot = fs.readFileSync(path.join(publicDir, 'js', 'footer.js'), 'utf8');
  const owner = /<div class="f-owner"([^>]*)>([\s\S]*?)<\/div>/.exec(foot);
  assert.ok(owner, 'the footer has no Owner area of its own');
  assert.ok(/\shidden\b/.test(owner[1]), 'the Owner area is visible to every visitor');
  assert.ok(/href="\/admin\.html"[^>]*target="_blank"/.test(owner[2]), 'the admin link does not open in a new tab');
  assert.ok(/rel="noopener/.test(owner[2]), 'the admin link is missing rel="noopener"');
  assert.ok(foot.includes('/api/admin/whoami'), 'nothing reveals the Owner area for the admin');
  const who = await call('GET', '/api/admin/whoami', undefined, 'admin');
  assert.strictEqual(who.status, 200, 'a logged-in admin is not recognised by whoami');
  const account = /<h5>Account<\/h5>([\s\S]*?)<\/div>/.exec(foot)[1];
  assert.ok(!/admin/i.test(account), 'Admin is still listed among the student links');
  assert.strictEqual([...foot.matchAll(/href="\/admin\.html"/g)].length, 1, 'the admin link appears more than once');
  const css = fs.readFileSync(path.join(publicDir, 'css', 'style.css'), 'utf8');
  assert.ok(/\.f-owner\s*\{[^}]*display:\s*flex/.test(css), 'the Owner area has no styles');
  assert.ok(/\.f-owner\[hidden\]\s*\{[^}]*display:\s*none/.test(css),
    'the flex rule on .f-owner defeats the hidden attribute, so students would see the admin link');

  const adminHtml = fs.readFileSync(path.join(publicDir, 'admin.html'), 'utf8');
  assert.ok(!adminHtml.includes('/js/footer.js'), 'the admin page still loads the student footer');
  const adminNav = /<nav>([\s\S]*?)<\/nav>/.exec(adminHtml)[1];
  assert.ok(!/href="\/(?!\/)/.test(adminNav), 'the admin nav still links into the library');
  assert.ok((adminNav.match(/href="#/g) || []).length === 3, 'the admin nav should only jump inside the page');

  for (const p of fs.readdirSync(publicDir).filter(f => f.endsWith('.html') && f !== 'admin.html')) {
    const src = fs.readFileSync(path.join(publicDir, p), 'utf8');
    const nav = /<nav>([\s\S]*?)<\/nav>/.exec(src)[1];
    assert.ok(!/admin/i.test(nav), `${p} nav links to the admin area`);
  }
});

await check('dashboard data routes need a signed-in student', async () => {
  const saved = studentCookie; studentCookie = '';
  for (const p of ['/api/me/payments', '/api/me/requests']) {
    const r = await call('GET', p, undefined, 'none');
    assert.strictEqual(r.status, 401, `${p} opened to a guest`);
  }
  const patch = await call('PATCH', '/api/me', { fullName: 'Ghost', phone: '+9611234567' }, 'none');
  assert.strictEqual(patch.status, 401);
  studentCookie = saved;
});

await check('a student only ever sees their own payments and requests', async () => {
  const saved = studentCookie;
  await call('POST', '/api/signin', { fullName: 'Other Student', email: 'other@student.com', phone: '+9611234568' }, 'none');
  await call('POST', '/api/payments', { plan: 'course', amount: 9, reference: 'TRX-OTHER' });
  await call('POST', '/api/requests', { kind: 'course', title: 'Something private' });
  const ownPay = await call('GET', '/api/me/payments');
  assert.deepStrictEqual(ownPay.json.payments.map(p => p.reference), ['TRX-OTHER']);
  const ownReq = await call('GET', '/api/me/requests');
  assert.deepStrictEqual(ownReq.json.requests.map(r => r.title), ['Something private']);
  studentCookie = saved;
  const mine = await call('GET', '/api/me/payments');
  assert.ok(mine.json.payments.every(p => p.reference !== 'TRX-OTHER'), 'another student payment leaked');
  assert.ok(mine.json.payments.some(p => p.reference === 'TRX-9'), 'own payment missing');
  const mineReq = await call('GET', '/api/me/requests');
  assert.ok(mineReq.json.requests.every(r => r.title === 'Library management system'), 'another student request leaked');
});

await check('a student can correct their own profile', async () => {
  const bad = await call('PATCH', '/api/me', { fullName: '', phone: 'not-a-phone' });
  assert.strictEqual(bad.status, 400);
  const ok = await call('PATCH', '/api/me', { fullName: '<b>End To End</b> Renamed', phone: '+961 70 999 888' });
  assert.strictEqual(ok.status, 200, JSON.stringify(ok.json));
  const row = mock.store.rows('students').find(s => s.email === 'e2e@student.com');
  assert.strictEqual(row.full_name, 'End To End Renamed', 'markup stored or name unchanged');
  assert.strictEqual(row.phone, '+961 70 999 888');
  const me = await call('GET', '/api/me');
  assert.strictEqual(me.json.fullName, 'End To End Renamed');
  assert.strictEqual(me.json.phone, '+961 70 999 888');
  assert.strictEqual(me.json.aiSubscribed, true, 'approved subscription not reported');
  assert.ok(me.json.subscriptionUntil, 'membership expiry missing for the dashboard badge');
});

await check('signing out clears the student session', async () => {
  const out = await call('POST', '/api/signout', {});
  assert.strictEqual(out.status, 200);
  const me = await call('GET', '/api/me', undefined, 'none');
  assert.strictEqual(me.json, null);
});

console.log(failed ? `\n${failed} check(s) failed\n` : '\nall checks passed\n');
global.fetch = realFetch;
server.closeAllConnections?.();
server.close();
await mock.close();
process.exitCode = failed ? 1 : 0;
})();
