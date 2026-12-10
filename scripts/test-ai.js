/* Offline test for the AI helper: quota, lockout, subscription, history, error mapping.
   Runs against a mock Supabase and a stubbed Claude endpoint - no API key needed.
   Usage: node scripts/test-ai.js */
const assert = require('assert');
const { startMockSupabase } = require('./mock-supabase');

const realFetch = global.fetch;
const claudeCalls = [];
let claudeReply = () => ({ status: 200, body: { content: [{ type: 'text', text: 'Try `let` instead of `int` here.' }] } });

global.fetch = async (url, opts = {}) => {
  if (!String(url).includes('api.anthropic.com')) return realFetch(url, opts);
  claudeCalls.push({ headers: opts.headers, payload: JSON.parse(opts.body) });
  const { status, body } = claudeReply();
  return new Response(status === 200 ? JSON.stringify(body) : JSON.stringify({ error: { message: 'stub' } }), {
    status, headers: { 'Content-Type': 'application/json' },
  });
};

(async () => {
  const mock = await startMockSupabase();
  Object.assign(process.env, {
    SUPABASE_URL: mock.url,
    SUPABASE_SERVICE_ROLE_KEY: 'mock-service-key',
    ANTHROPIC_API_KEY: 'stub-key',
    ANTHROPIC_MODEL: 'claude-haiku-5-5',
    SESSION_SECRET: 'stub-session-secret',
    ADMIN_PASSWORD: 'admin-test',
    AI_FREE_LIMIT: '5',
    AI_LOCKOUT_HOURS: '5',
  });

  const app = require('../server.js');
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;

  let cookie = '';
  const call = async (method, path, body) => {
    const r = await realFetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = r.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: r.status, json: await r.json().catch(() => ({})) };
  };
  const ask = (question, extra) => call('POST', '/api/ask', { question, ...extra });

  let failed = 0;
  const check = async (name, fn) => {
    try { await fn(); console.log(`  PASS  ${name}`); }
    catch (e) { failed++; console.log(`  FAIL  ${name}\n        ${e.message.split('\n')[0]}`); }
  };

  console.log('\nAI helper - offline test\n');

  await check('signing in creates a student and a session cookie', async () => {
    const r = await call('POST', '/api/signin', { fullName: 'Test Student', email: 'test@student.com', phone: '+9611234567' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    assert.ok(cookie.startsWith('sid='), 'no session cookie issued');
  });

  await check('answering is refused without a signed-in student', async () => {
    const saved = cookie; cookie = '';
    assert.strictEqual((await ask('hi')).status, 401);
    cookie = saved;
  });

  await check('status reports the free quota before any question', async () => {
    const r = await call('GET', '/api/ai/status');
    assert.deepStrictEqual([r.json.subscribed, r.json.remaining, r.json.limit], [false, 5, 5]);
  });

  await check('an empty question is refused before the quota is spent', async () => {
    assert.strictEqual((await ask('   ')).status, 400);
    assert.strictEqual(claudeCalls.length, 0);
  });

  await check('free questions answer and the counter walks down', async () => {
    for (const [i, q] of ['why is my loop infinite?', 'what does <div class="box"> mean?'].entries()) {
      const r = await ask(q);
      assert.strictEqual(r.status, 200, JSON.stringify(r.json));
      assert.strictEqual(r.json.remaining, 4 - i);
      assert.ok(r.json.answer.includes('let'), 'answer text missing');
    }
  });

  await check('pasted HTML code reaches the model untouched', async () => {
    const sent = claudeCalls[1].payload.messages.at(-1).content;
    assert.ok(sent.includes('<div class="box">'), `tags were stripped: ${sent}`);
  });

  await check('the outbound call uses the configured model and guard rules', async () => {
    const last = claudeCalls.at(-1);
    assert.strictEqual(last.payload.model, 'claude-haiku-5-5');
    assert.match(last.payload.system, /NEVER write complete projects/);
    assert.strictEqual(last.headers['x-api-key'], 'stub-key');
    assert.strictEqual(last.headers['anthropic-version'], '2023-06-01');
  });

  await check('history is forwarded so follow-ups keep context', async () => {
    const before = claudeCalls.length;
    const r = await ask('still broken', {
      history: [
        { role: 'user', content: 'first question' },
        { role: 'assistant', content: 'check the semicolon' },
        { role: 'bogus', content: 'ignored' },
      ],
    });
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    assert.deepStrictEqual(claudeCalls[before].payload.messages.map(m => m.role), ['user', 'assistant', 'user']);
  });

  await check('a rejected key is explained instead of a generic failure', async () => {
    claudeReply = () => ({ status: 401 });
    const r = await ask('hi');
    assert.strictEqual(r.status, 502);
    assert.match(r.json.error, /key was rejected/);
    claudeReply = () => ({ status: 200, body: { content: [{ type: 'text', text: 'ok' }] } });
  });

  await check('a missing key is reported as configuration, not as a crash', async () => {
    const saved = process.env.ANTHROPIC_API_KEY;
    process.env.ANTHROPIC_API_KEY = '';
    const r = await ask('hi');
    assert.strictEqual(r.status, 500);
    assert.match(r.json.error, /ANTHROPIC_API_KEY/);
    process.env.ANTHROPIC_API_KEY = saved;
  });

  await check('the chatbot locks after the free questions run out', async () => {
    while ((await ask('burn a question')).status === 200) { /* spend what is left */ }
    const callsAtLock = claudeCalls.length;
    const r = await ask('one question too many');
    assert.strictEqual(r.status, 429);
    assert.strictEqual(r.json.locked, true);
    assert.ok(!/Invalid Date/.test(r.json.message), `unlock time not rendered: ${r.json.message}`);
    assert.strictEqual(claudeCalls.length, callsAtLock, 'locked question still reached the provider');
  });

  await check('an approved payment lifts the lockout', async () => {
    const pay = await call('POST', '/api/payments', {
      plan: 'ai-subscription', amount: 5, method: 'bank_transfer', reference: 'TRX-1',
    });
    assert.strictEqual(pay.status, 200, JSON.stringify(pay.json));
    const paymentId = mock.store.rows('payments').at(-1).id;

    const studentCookie = cookie;
    const login = await call('POST', '/api/admin/login', { password: 'admin-test' });
    assert.strictEqual(login.status, 200);
    cookie = `${cookie}; ${studentCookie}`;

    const approve = await call('POST', `/api/admin/payments/${paymentId}/approve`, {});
    assert.strictEqual(approve.status, 200, JSON.stringify(approve.json));

    const status = await call('GET', '/api/ai/status');
    assert.strictEqual(status.json.subscribed, true, JSON.stringify(status.json));
    const r = await ask('back again');
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    assert.strictEqual(r.json.remaining, null, 'subscribed students get no countdown');
  });

  console.log(failed ? `\n${failed} check(s) failed\n` : '\nall checks passed\n');

  global.fetch = realFetch;
  server.closeAllConnections?.();
  server.close();
  await mock.close();
  process.exitCode = failed ? 1 : 0;
})();
