/* Minimal in-memory stand-in for the Supabase REST (PostgREST) API.
   Lets the AI flow be tested on a machine with no reachable Supabase project. */
const http = require('http');

function createStore(seed = {}) {
  const tables = {};
  let nextId = 1;
  const ensure = (t) => (tables[t] ||= []);
  for (const [t, rows] of Object.entries(seed)) {
    ensure(t);
    for (const r of rows) tables[t].push({ id: nextId++, ...r });
  }
  return {
    tables,
    rows: (t) => ensure(t),
    insert(t, values) {
      const row = { id: nextId++, created_at: new Date().toISOString(), ...values };
      ensure(t).push(row);
      return row;
    },
  };
}

const OPS = {
  eq: (a, b) => String(a) === b,
  neq: (a, b) => String(a) !== b,
  gte: (a, b) => String(a) >= b,
  gt: (a, b) => String(a) > b,
  lte: (a, b) => String(a) <= b,
  lt: (a, b) => String(a) < b,
  is: (a, b) => (b === 'null' ? a === null || a === undefined : a === b),
};

function parse(pathname, search) {
  const q = new URLSearchParams(search);
  const filters = [];
  let order = null, limit = Infinity, offset = 0;
  for (const [k, v] of q) {
    if (k === 'order') order = v;
    else if (k === 'limit') limit = Number(v);
    else if (k === 'offset') offset = Number(v);
    else if (k !== 'select' && v.includes('.')) {
      const [op, ...rest] = v.split('.');
      filters.push({ col: k, op, val: rest.join('.') });
    }
  }
  return { table: pathname.split('/').pop(), filters, order, limit, offset, select: q.get('select') };
}

function apply(rows, spec) {
  let out = rows.filter(r => spec.filters.every(f => (OPS[f.op] || (() => false))(r[f.col], f.val)));
  if (spec.order) {
    const [col, dir] = spec.order.split('.');
    out = [...out].sort((a, b) => String(a[col]).localeCompare(String(b[col])) * (dir === 'desc' ? -1 : 1));
  }
  return out.slice(spec.offset, spec.offset + spec.limit);
}

function pick(row, select) {
  if (!select || select === '*' || row === undefined) return row;
  const cols = select.split(',').map(c => c.trim().split(':').pop());
  return Object.fromEntries(cols.map(c => [c, row[c]]));
}

const wantsObject = (req) => (req.headers.accept || '').includes('pgrst.object');

function startMockSupabase(port = 0) {
  const store = createStore();

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (!url.pathname.startsWith('/rest/v1/')) {
      res.writeHead(404).end(JSON.stringify({ message: 'not found' }));
      return;
    }
    const spec = parse(url.pathname, url.search);
    let body = '';
    req.on('data', c => { body += c; if (body.length > 1e6) req.destroy(); });
    req.on('end', () => {
      const all = store.rows(spec.table);
      const matched = apply(all, spec);
      // Mark matches so PATCH updates only the filtered rows.
      all.forEach(r => { r.__match = matched.includes(r); });
      const rep = (req.headers.prefer || '').includes('return=representation');
      const send = (code, payload, extra = {}) => {
        res.writeHead(code, { 'Content-Type': 'application/json', ...extra });
        res.end(payload === undefined ? '' : JSON.stringify(payload));
      };

      if (req.method === 'GET' || req.method === 'HEAD') {
        const rows = matched.map(r => pick(r, spec.select));
        const range = `${spec.offset}-${spec.offset + Math.max(rows.length - 1, 0)}/${matched.length}`;
        if (req.method === 'HEAD') return send(200, undefined, { 'Content-Range': range });
        if (wantsObject(req)) {
          if (!rows.length) return send(404, { code: 'PGRST116', message: '0 rows' });
          return send(200, rows[0], { 'Content-Range': '0-0/1' });
        }
        return send(200, rows, { 'Content-Range': range });
      }

      if (req.method === 'POST') {
        const values = Array.isArray(JSON.parse(body || 'null')) ? JSON.parse(body) : [JSON.parse(body || '{}')];
        const rows = values.map(v => store.insert(spec.table, v));
        all.forEach(r => { r.__match = false; });
        return send(201, rep ? (wantsObject(req) ? pick(rows[0], spec.select) : rows.map(r => pick(r, spec.select))) : undefined);
      }

      if (req.method === 'PATCH') {
        const patch = JSON.parse(body || '{}');
        const updated = matched.map(r => Object.assign(r, patch)).map(r => pick(r, spec.select));
        all.forEach(r => { r.__match = false; });
        return send(204, rep ? (wantsObject(req) ? updated[0] : updated) : undefined);
      }

      send(405, { message: 'method not allowed' });
    });
  });

  return new Promise(resolve => {
    server.listen(port, '127.0.0.1', () => {
      resolve({
        url: `http://127.0.0.1:${server.address().port}`,
        store,
        close: () => new Promise(r => server.close(r)),
      });
    });
  });
}

module.exports = { startMockSupabase };
