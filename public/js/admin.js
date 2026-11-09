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

  const post = (url, body) => fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}),
  }).then(async r => ({ status: r.status, json: await r.json().catch(() => ({})) }));

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { status } = await post('/api/admin/login', { password: $('#pw').value });
    if (status === 200) { $('#loginForm').hidden = true; $('#dash').hidden = false; load(); }
    else $('#loginMsg').innerHTML = '<div class="notice err">Wrong password.</div>';
  });

  async function load() {
    const payments = await fetch('/api/admin/payments').then(r => r.json()).catch(() => ({ payments: [] }));
    const requests = await fetch('/api/admin/requests').then(r => r.json()).catch(() => ({ requests: [] }));

    $('#payTable').innerHTML = `<tr><th>Date</th><th>Student</th><th>Plan</th><th>Item</th><th>Amount</th><th>Method</th><th>Ref</th><th>Status</th><th></th></tr>` +
      (payments.payments || []).map(p => `
        <tr>
          <td>${esc(new Date(p.created_at).toLocaleString())}</td>
          <td>${esc(p.students?.full_name || '')}<br><span class="muted">${esc(p.students?.email || '')}</span></td>
          <td>${esc(p.plan)}</td><td>${esc(p.item || '')}</td>
          <td>$${esc(p.amount)}</td><td>${esc(p.method)}</td><td>${esc(p.reference)}</td>
          <td class="status-${esc(p.status)}">${esc(p.status)}</td>
          <td>
            ${p.status === 'pending' ? `
              <button class="btn" data-ap="${p.id}" style="margin:0;padding:6px 12px">Approve</button>
              <button class="btn" data-rj="${p.id}" style="margin:0;padding:6px 12px">Reject</button>` : ''}
          </td>
        </tr>`).join('') || '<tr><td colspan="9">No payments yet.</td></tr>';

    $('#reqTable').innerHTML = `<tr><th>Date</th><th>Student</th><th>Kind</th><th>Stack</th><th>Title</th><th>Details</th><th>Status</th><th></th></tr>` +
      (requests.requests || []).map(r => `
        <tr>
          <td>${esc(new Date(r.created_at).toLocaleString())}</td>
          <td>${esc(r.students?.full_name || '')}<br><span class="muted">${esc(r.students?.email || '')}</span></td>
          <td>${esc(r.kind)}</td><td>${esc(r.stack || '')}</td>
          <td>${esc(r.title)}</td><td>${esc(r.details || '')}</td>
          <td>${esc(r.status)}</td>
          <td><select data-rs="${r.id}">
            ${['new', 'in_progress', 'delivered'].map(s => `<option ${s === r.status ? 'selected' : ''}>${s}</option>`).join('')}
          </select></td>
        </tr>`).join('') || '<tr><td colspan="8">No requests yet.</td></tr>';

    document.querySelectorAll('[data-ap]').forEach(b => b.addEventListener('click', async () => {
      await post(`/api/admin/payments/${b.dataset.ap}/approve`); load();
    }));
    document.querySelectorAll('[data-rj]').forEach(b => b.addEventListener('click', async () => {
      await post(`/api/admin/payments/${b.dataset.rj}/reject`); load();
    }));
    document.querySelectorAll('[data-rs]').forEach(s => s.addEventListener('change', async () => {
      await post(`/api/admin/requests/${s.dataset.rs}/status`, { status: s.value }); load();
    }));
  }

  // auto-enter if already logged in
  fetch('/api/admin/payments').then(async r => {
    if (r.status === 200) { $('#loginForm').hidden = true; $('#dash').hidden = false; load(); }
  }).catch(() => {});
})();
