/* Runs the whole site with no external services.
   Data comes from the seed inserts in supabase/schema.sql, held in memory, so
   restarting clears every sign-in and payment. The AI endpoint answers from a
   stub, which is enough to watch quota, lockout and the chat UI behave.
   Usage: npm run dev:mock */
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const { startMockSupabase } = require('./mock-supabase');

// ---- Seed the mock database from schema.sql ----
const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'schema.sql'), 'utf8');

const splitTuple = (src) => {
  const out = [];
  let cur = '', quote = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "'" ) {
      if (quote && src[i + 1] === "'") { cur += "'"; i++; continue; }
      quote = !quote; continue;
    }
    if (c === ',' && !quote) { out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  out.push(cur.trim());
  return out;
};

const seed = {};
for (const block of sql.match(/insert into (\w+)[\s\S]*?values([\s\S]*?)(on conflict|;)/gi) || []) {
  const table = block.match(/insert into (\w+)/i)[1];
  const values = block.slice(block.toLowerCase().indexOf('values') + 6);
  const cols = /insert into \w+ \(([^)]+)\)/i.exec(block)?.[1]
    .split(',').map(c => c.trim()) ?? [];
  for (const line of values.split('\n')) {
    const tuple = /^\s*\((.*)\)\s*,?\s*$/.exec(line);
    if (!tuple) continue;
    const row = {};
    cols.forEach((col, i) => {
      const raw = splitTuple(tuple[1])[i] ?? '';
      row[col] = /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw;
    });
    (seed[table] ||= []).push(row);
  }
}

// ---- Stub the Claude endpoint so /api/ask works without a key ----
const realFetch = global.fetch;
global.fetch = async (url, opts = {}) => {
  if (!String(url).includes('api.anthropic.com')) return realFetch(url, opts);
  const question = JSON.parse(opts.body).messages.at(-1).content;
  return new Response(JSON.stringify({
    content: [{ type: 'text', text: `Stubbed answer for: ${String(question).slice(0, 120)}\n\nTry \`let\` instead of \`int\` in JavaScript.` }],
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-key';
process.env.ANTHROPIC_API_KEY = 'mock-key';
process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'mock-session-secret';
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin-mock';
const port = Number(process.env.PORT || 3000);

(async () => {
  const mock = await startMockSupabase();
  process.env.SUPABASE_URL = mock.url;
  for (const [table, rows] of Object.entries(seed)) {
    for (const r of rows) mock.store.insert(table, r);
  }

  console.log(`
Mock backend: ${mock.url}
  courses ${mock.store.rows('courses').length}, projects ${mock.store.rows('projects').length} (from supabase/schema.sql)
  data is in memory only - restarting clears students, payments and requests
Admin password: the ADMIN_PASSWORD value in .env`);

  require('../server.js').listen(port, () => {
    console.log(`IT Library V5 (offline data) running at http://localhost:${port}\n`);
  });
})();
