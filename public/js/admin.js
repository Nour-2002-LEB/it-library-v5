/* IT Library V5 - admin dashboard */
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

  const saved = localStorage.getItem('v5-theme') || 'light';
  document.documentElement.dataset.theme = saved;
  $('#themeBtn').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('v5-theme', next);
    $('#themeBtn').textContent = next === 'dark' ? 'Light mode' : 'Dark mode';
  });
  $('#themeBtn').textContent = saved === 'dark' ? 'Light mode' : 'Dark mode';

  const send = (url, body, method = 'POST') => fetch(url, {
    method, headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).then(async r => ({ status: r.status, json: await r.json().catch(() => ({})) }));
  const post = (url, body) => send(url, body || {});

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { status } = await post('/api/admin/login', { password: $('#pw').value });
    if (status === 200) { $('#loginForm').hidden = true; $('#dash').hidden = false; load(); }
    else $('#loginMsg').innerHTML = '<div class="notice err">Wrong password.</div>';
  });

  let payRows = [], payFilter = 'all';

  const matchPay = (p) => payFilter === 'all' ? true
    : payFilter === 'pending' ? p.status === 'pending'
    : p.plan === payFilter;

  function totals() {
    const pending = payRows.filter(p => p.status === 'pending').length;
    const got = payRows.filter(p => p.status === 'approved')
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const when = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    $('#adminSum').textContent = `${pending} pending - $${got.toFixed(2)} approved - checked ${when}`;
  }

  async function load() {
    const payments = await fetch('/api/admin/payments').then(r => r.json()).catch(() => ({ payments: [] }));
    const requests = await fetch('/api/admin/requests').then(r => r.json()).catch(() => ({ requests: [] }));
    payRows = payments.payments || [];

    const list = payRows.filter(matchPay);
    $('#payTable').innerHTML = `<tr><th>Date</th><th>Student</th><th>Plan</th><th>Item</th><th>Amount</th><th>Method</th><th>Ref</th><th>Status</th><th></th></tr>` +
      (list.map(p => `
        <tr>
          <td data-label="Date">${esc(new Date(p.created_at).toLocaleString())}</td>
          <td data-label="Student">${esc(p.students?.full_name || '')}<br><span class="muted">${esc(p.students?.email || '')}</span></td>
          <td data-label="Plan">${esc(p.plan)}</td><td data-label="Item">${esc(p.item || '')}</td>
          <td data-label="Amount">$${esc(p.amount)}</td><td data-label="Method">${esc(p.method)}</td>
          <td data-label="Ref">${esc(p.reference)}</td>
          <td data-label="Status" class="status-${esc(p.status)}">${esc(p.status)}</td>
          <td data-label="Action">
            ${p.status === 'pending' ? `
              <button class="btn" data-ap="${p.id}" style="margin:0;padding:6px 12px">Approve</button>
              <button class="btn" data-rj="${p.id}" style="margin:0;padding:6px 12px">Reject</button>` : ''}
          </td>
        </tr>`).join('') || `<tr><td colspan="9">No ${payFilter === 'all' ? '' : esc(payFilter) } payments here.</td></tr>`);

    $('#reqTable').innerHTML = `<tr><th>Date</th><th>Student</th><th>Kind</th><th>Stack</th><th>Title</th><th>Details</th><th>Status</th><th></th></tr>` +
      (requests.requests || []).map(r => `
        <tr>
          <td data-label="Date">${esc(new Date(r.created_at).toLocaleString())}</td>
          <td data-label="Student">${esc(r.students?.full_name || '')}<br><span class="muted">${esc(r.students?.email || '')}</span></td>
          <td data-label="Kind">${esc(r.kind)}</td><td data-label="Stack">${esc(r.stack || '')}</td>
          <td data-label="Title">${esc(r.title)}</td><td data-label="Details">${esc(r.details || '')}</td>
          <td data-label="Status">${esc(r.status)}</td>
          <td data-label="Set status"><select data-rs="${r.id}">
            ${['new', 'in_progress', 'delivered'].map(s => `<option ${s === r.status ? 'selected' : ''}>${s}</option>`).join('')}
          </select></td>
        </tr>`).join('') || '<tr><td colspan="8">No messages yet.</td></tr>';

    totals();
    document.querySelectorAll('[data-ap]').forEach(b => b.addEventListener('click', async () => {
      await post(`/api/admin/payments/${b.dataset.ap}/approve`); load();
    }));
    document.querySelectorAll('[data-rj]').forEach(b => b.addEventListener('click', async () => {
      await post(`/api/admin/payments/${b.dataset.rj}/reject`); load();
    }));
    document.querySelectorAll('[data-rs]').forEach(s => s.addEventListener('change', async () => {
      await post(`/api/admin/requests/${s.dataset.rs}/status`, { status: s.value }); load();
    }));
    loadCatalog();
  }

  $('#payFilter').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-pf]');
    if (!chip || chip.dataset.pf === payFilter) return;
    payFilter = chip.dataset.pf;
    document.querySelectorAll('#payFilter .chip').forEach(c => c.classList.toggle('active', c === chip));
    load();
  });
  $('#refreshBtn').addEventListener('click', load);

  // ---------- library content editor ----------
  const STACKS = {
    fullstack: [['html-css', 'HTML + CSS'], ['html-css-js', 'HTML + CSS + JS'],
      ['html-bootstrap', 'HTML + Bootstrap'], ['react', 'React']],
    mobile: [['flutter', 'Flutter'], ['java-sqlite', 'Java + SQLite']],
    csharp: [['csharp-console', 'C# Console'], ['csharp-winforms', 'WinForms'], ['csharp-aspnet', 'ASP.NET Core']],
  };
  const LEVELS = ['beginner', 'intermediate', 'advanced'];
  let kind = 'courses', rows = [], editId = null;

  const fillStacks = (keep) => {
    const list = STACKS[$('#fTrack').value] || [];
    $('#fStack').innerHTML = list.map(([id, n]) => `<option value="${id}">${n}</option>`).join('');
    if (keep && !list.some(([id]) => id === keep)) {
      $('#fStack').insertAdjacentHTML('beforeend', `<option value="${esc(keep)}">${esc(keep)} (custom)</option>`);
    }
    if (keep) $('#fStack').value = keep;
  };

  const showMsg = (ok, text) => { $('#catMsg').innerHTML = text ? `<div class="notice${ok ? '' : ' err'}">${esc(text)}</div>` : ''; };

  function openForm(row) {
    editId = row ? row.id : null;
    $('#fTrack').value = row ? row.track : 'fullstack';
    fillStacks(row && row.stack);
    $('#fTitle').value = (row && row.title) || '';
    $('#fLevel').value = row && LEVELS.includes(row.level) ? row.level : 'beginner';
    $('#fPrice').value = row ? row.price : '';
    $('#fDesc').value = (row && row.description) || '';
    $('#catSave').textContent = row ? 'Save changes' : 'Add entry';
    $('#catForm').hidden = false;
    $('#fTitle').focus();
  }

  async function loadCatalog() {
    const d = await fetch('/api/admin/catalog').then(r => r.json()).catch(() => ({}));
    rows = d[kind] || [];
    $('#catTable').innerHTML = `<tr><th>Track</th><th>Stack</th><th>Title</th><th>Level</th><th>Price</th><th>Description</th><th></th></tr>` +
      (rows.map(r => `
        <tr>
          <td data-label="Track">${esc(r.track)}</td><td data-label="Stack">${esc(r.stack)}</td>
          <td data-label="Title">${esc(r.title)}</td>
          <td data-label="Level">${esc(r.level)}</td><td data-label="Price">$${esc(r.price)}</td>
          <td data-label="Description" class="muted">${esc(r.description || '')}</td>
          <td data-label="Action">
            <button class="btn" data-ce="${r.id}" style="margin:0;padding:6px 12px">Edit</button>
            <button class="btn" data-cd="${r.id}" style="margin:0;padding:6px 12px">Delete</button>
          </td>
        </tr>`).join('') || '<tr><td colspan="7">Nothing here yet.</td></tr>');

    document.querySelectorAll('[data-ce]').forEach(b => b.addEventListener('click', () => {
      openForm(rows.find(r => String(r.id) === b.dataset.ce));
    }));
    document.querySelectorAll('[data-cd]').forEach(b => b.addEventListener('click', async () => {
      const row = rows.find(r => String(r.id) === b.dataset.cd);
      if (!confirm(`Delete "${row.title}" from ${kind}?`)) return;
      const { status, json } = await send(`/api/admin/catalog/${kind}/${row.id}`, undefined, 'DELETE');
      if (editId === row.id) { $('#catForm').hidden = true; editId = null; }
      showMsg(status === 200, status === 200 ? 'Entry deleted.' : (json.error || 'Delete failed.'));
      loadCatalog();
    }));
  }

  $('#catTabs').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-ck]');
    if (!tab || tab.dataset.ck === kind) return;
    kind = tab.dataset.ck;
    document.querySelectorAll('#catTabs .tab').forEach(t => t.classList.toggle('active', t === tab));
    $('#catForm').hidden = true; editId = null; showMsg(true, '');
    loadCatalog();
  });
  $('#catNew').addEventListener('click', () => openForm(null));
  $('#catCancel').addEventListener('click', () => { $('#catForm').hidden = true; editId = null; });
  $('#fTrack').addEventListener('change', () => fillStacks());
  $('#catForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = {
      track: $('#fTrack').value, stack: $('#fStack').value, title: $('#fTitle').value.trim(),
      level: $('#fLevel').value, price: Number($('#fPrice').value), description: $('#fDesc').value.trim(),
    };
    const r = editId === null
      ? await send(`/api/admin/catalog/${kind}`, body)
      : await send(`/api/admin/catalog/${kind}/${editId}`, body, 'PATCH');
    if (r.status === 200) {
      showMsg(true, editId === null ? 'Entry added.' : 'Entry saved.');
      $('#catForm').hidden = true; editId = null;
      loadCatalog();
    } else showMsg(false, r.json.error || 'Could not save the entry.');
  });

  // auto-enter if already logged in
  fetch('/api/admin/payments').then(async r => {
    if (r.status === 200) { $('#loginForm').hidden = true; $('#dash').hidden = false; load(); }
  }).catch(() => {});
})();
