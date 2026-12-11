/* IT Library V5 - client app (all data comes from our own server; no keys here) */
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const post = (url, body) => fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }).then(async r => ({ status: r.status, json: await r.json().catch(() => ({})) }));

  // ---------- theme ----------
  const saved = localStorage.getItem('v5-theme') || 'light';
  document.documentElement.dataset.theme = saved;
  const flipTheme = () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('v5-theme', next);
    const b = $('#themeBtn'); if (b) b.textContent = next === 'dark' ? 'Light mode' : 'Dark mode';
  };
  $('#themeBtn')?.addEventListener('click', flipTheme);
  $('#themeBtn') && ($('#themeBtn').textContent = saved === 'dark' ? 'Light mode' : 'Dark mode');

  document.querySelectorAll('[data-go]').forEach(b =>
    b.addEventListener('click', () => location.href = b.dataset.go));

  // ---------- brand logo (shield + NT + gold stud) ----------
  const LOGO = `
    <span class="logo">
      <svg viewBox="0 0 44 50" aria-hidden="true">
        <path d="M22 3.5 39.5 10v15.5c0 10.5-7.6 17.6-17.5 21-9.9-3.4-17.5-10.5-17.5-21V10z"
              fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M14 19.5 10.5 24 14 28.5M30 19.5 33.5 24 30 28.5"
              fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity=".75"/>
        <text x="22" y="28.6" text-anchor="middle" font-size="12.5" font-weight="700"
              letter-spacing=".5" fill="currentColor" font-family="Segoe UI, system-ui, sans-serif">NT</text>
        <path d="M22 7.4 24.4 10.4 22 13.4 19.6 10.4z" fill="#d9b56a"/>
      </svg>
    </span>
    <span class="brand-name">IT Library<small>V5</small></span>`;
  document.querySelectorAll('.brand').forEach(b => { b.innerHTML = LOGO; });

  // ---------- sales / early-access section (before the footer) ----------
  const IC = {
    book: 'M12 6.2C10.3 5 8 4.5 4 4.7v13c4-.2 6.3.3 8 1.5 1.7-1.2 4-1.7 8-1.5v-13c-4-.2-6.3.3-8 1.5zm0 1.6v11.4',
    web: 'M3 5.5h18v13H3zM3 9.5h18M6 7.5h.01M8.5 7.5h.01M11 7.5h.01',
    phone: 'M7.5 2.5h9v19h-9zM10.5 18.8h3',
    layers: 'M12 3.2 3 7.6l9 4.4 9-4.4zM3 12.4l9 4.4 9-4.4M3 16.9l9 4.4 9-4.4',
    file: 'M6.5 2.8h7.7L18.5 7v14.2H6.5zM14 2.8V7h4.5M9.2 11.5h5.6M9.2 15h5.6M9.2 18h3.4',
  };
  const ROWS = [
    ['book', 'Courses', 'IT and CS, from the ground up', '/catalog.html'],
    ['web', 'Web projects', 'Build it, then show it off', '/catalog.html#fullstack/courses'],
    ['phone', 'Mobile projects', 'Hands-on builds for phones', '/catalog.html#mobile/projects'],
    ['layers', 'Full stack projects', 'Front to back, start to finish', '/catalog.html#fullstack/projects'],
    ['file', 'Word and PowerPoint materials', 'Clean, ready to use', '/docs.html'],
  ];
  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const SALES = `
    <section class="sales">
      <div class="sales-copy">
        <span class="launch-badge">Launching December 2026</span>
        <h2>Stop Watching Tutorials.<br>Start Building <span class="mint">Real Web and Mobile Projects.</span></h2>
        <p class="lead">Courses, full stack projects and ready-made Word and PowerPoint materials,
           all in one library for IT and CS students.</p>
        <div class="sales-cta">
          <button class="btn" data-go="/payment.html">Get Early Access &rarr;</button>
          <span class="note">or DM <b>LIBRARY</b> on Instagram</span>
        </div>
        <div class="sales-tags">
          <span class="tagpill">Courses</span>
          <span class="tagpill">Web &amp; Mobile</span>
          <span class="tagpill hot">Full Stack</span>
          <span class="tagpill">Word &amp; PPT</span>
        </div>
      </div>
      <aside class="panel">
        <div class="panel-dots"><i></i><i></i><i></i></div>
        <div class="panel-title">Inside the library</div>
        ${ROWS.map(([ic, t, s, href]) => `<a class="srow" href="${href}">${svg(IC[ic])}<div><strong>${t}</strong><span>${s}</span></div></a>`).join('')}
        <div class="panel-foot"><span>5 collections</span></div>
      </aside>
    </section>`;
  const foot = document.querySelector('footer');
  if (foot) foot.insertAdjacentHTML('beforebegin', SALES);
  document.querySelectorAll('[data-go]').forEach(b =>
    b.addEventListener('click', () => location.href = b.dataset.go));

  document.querySelectorAll('.topbar a.link').forEach(a => {
    const href = a.getAttribute('href');
    const here = location.pathname.replace(/\/index\.html$/, '/');
    if (href === here || (href === '/' && here === '/')) a.classList.add('active');
  });

  // ---------- auth state in navbar ----------
  let me = null;
  const meReady = fetch('/api/me').then(r => r.json()).then(u => {
    me = u;
    if (u) {
      const w = $('#who'); if (w) w.textContent = u.fullName;
      const a = $('#authLink'); if (a) { a.textContent = 'Sign out'; a.href = '#'; a.onclick = (e) => {
        e.preventDefault(); fetch('/api/signout', { method: 'POST' }).then(() => location.reload());
      }; }
    }
    return u;
  }).catch(() => null);

  const needSignIn = (msgBox) => {
    if (me) return true;
    if (msgBox) msgBox.innerHTML = '<div class="notice err">Please <a href="/signin.html">sign in</a> first.</div>';
    return false;
  };

  // ---------- page: signin ----------
  if (document.body.dataset.page === 'signin') {
    $('#signinForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = $('#signinMsg');
      const { status, json } = await post('/api/signin', {
        fullName: $('#fullName').value, email: $('#email').value, phone: $('#phone').value,
      });
      box.innerHTML = status === 200
        ? '<div class="notice ok">Welcome! Redirecting...</div>'
        : `<div class="notice err">${esc(json.error || 'Failed')}</div>`;
      if (status === 200) setTimeout(() => location.href = '/catalog.html', 800);
    });
  }

  // ---------- page: catalog ----------
  const STACKS = {
    fullstack: [
      ['html-css', 'HTML + CSS'], ['html-css-js', 'HTML + CSS + JS'],
      ['html-bootstrap', 'HTML + Bootstrap'], ['react', 'React'],
    ],
    mobile: [
      ['flutter', 'Flutter'], ['java-sqlite', 'Java + SQLite'],
    ],
    csharp: [
      ['csharp-console', 'C# Console'], ['csharp-winforms', 'WinForms'], ['csharp-aspnet', 'ASP.NET Core'],
    ],
  };
  if (document.body.dataset.page === 'catalog') {
    let catalog = { courses: [], projects: [] };
    const [hashTrack, hashGrid] = location.hash.replace('#', '').split('/');
    let track = STACKS[hashTrack] ? hashTrack : 'fullstack';
    let grid = ['courses', 'projects'].includes(hashGrid) ? hashGrid : '';
    let stack = STACKS[track][0][0];

    const jumpToGrid = () => {
      if (!grid) return;
      const el = grid === 'courses' ? $('#courseGrid') : $('#projectGrid');
      grid = '';
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.classList.add('flash');
      setTimeout(() => el.classList.remove('flash'), 1500);
    };

    fetch('/api/catalog').then(r => r.json()).then(d => { catalog = d; render(); jumpToGrid(); });

    window.addEventListener('hashchange', () => {
      const [t, g] = location.hash.replace('#', '').split('/');
      if (!STACKS[t]) return;
      track = t; stack = STACKS[track][0][0];
      grid = ['courses', 'projects'].includes(g) ? g : '';
      render(); jumpToGrid();
    });

    const cardHtml = (x, kind) => `
      <div class="card">
        <h3>${esc(x.title)}</h3>
        <p class="muted">${esc(x.description || '')}</p>
        <p><span class="badge">${esc(x.level)}</span> <span class="price">$${Number(x.price).toFixed(2)}</span></p>
        <button class="btn" data-buy="${esc(x.title)}" data-kind="${kind}" data-price="${esc(x.price)}">Buy / pay for this</button>
      </div>`;

    function render() {
      document.querySelectorAll('#trackTabs .tab').forEach(t =>
        t.classList.toggle('active', t.dataset.track === track));
      const side = $('#stackSide');
      side.innerHTML = '<h4>Tracks</h4>' + STACKS[track].map(([id, name]) =>
        `<button class="item ${id === stack ? 'active' : ''}" data-stack="${id}">${esc(name)}</button>`).join('');
      side.querySelectorAll('[data-stack]').forEach(b =>
        b.addEventListener('click', () => { stack = b.dataset.stack; render(); }));

      const f = (arr) => arr.filter(x => x.track === track && x.stack === stack);
      $('#courseGrid').innerHTML = f(catalog.courses).map((x) => cardHtml(x, 'course')).join('') || '<p class="muted">Nothing here yet.</p>';
      $('#projectGrid').innerHTML = f(catalog.projects).map((x) => cardHtml(x, 'project')).join('') || '<p class="muted">Nothing here yet.</p>';
      document.querySelectorAll('[data-buy]').forEach(b =>
        b.addEventListener('click', () => {
          sessionStorage.setItem('buy', JSON.stringify({
            item: b.dataset.buy, amount: b.dataset.price, kind: b.dataset.kind,
          }));
          location.href = '/payment.html';
        }));
    }
    document.querySelectorAll('#trackTabs .tab').forEach(t =>
      t.addEventListener('click', () => {
        track = t.dataset.track; stack = STACKS[track][0][0];
        history.replaceState(null, '', '#' + track + (grid ? '/' + grid : '')); render();
      }));

    $('#requestForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = $('#reqMsg');
      if (!needSignIn(box)) return;
      const { status, json } = await post('/api/requests', {
        kind: $('#reqKind').value, title: $('#reqTitle').value, details: $('#reqDetails').value, stack,
      });
      box.innerHTML = `<div class="notice ${status === 200 ? 'ok' : 'err'}">${esc(json.message || json.error)}</div>`;
      if (status === 200) e.target.reset();
    });
  }

  // ---------- page: payment ----------
  if (document.body.dataset.page === 'payment') {
    const pre = JSON.parse(sessionStorage.getItem('buy') || 'null');
    if (pre) {
      if (pre.kind === 'course' || pre.kind === 'project') $('#plan').value = pre.kind;
      $('#item').value = pre.item; $('#amount').value = pre.amount;
    }
    $('#payForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = $('#payMsg');
      if (!needSignIn(box)) return;
      const { status, json } = await post('/api/payments', {
        plan: $('#plan').value, item: $('#item').value, amount: Number($('#amount').value),
        method: $('#method').value, reference: $('#reference').value,
      });
      box.innerHTML = `<div class="notice ${status === 200 ? 'ok' : 'err'}">${esc(json.message || json.error)}</div>`;
      if (status === 200) { sessionStorage.removeItem('buy'); e.target.reset(); }
    });
  }

  // ---------- page: microsoft 360 materials ----------
  if (document.body.dataset.page === 'docs') {
    const hint = $('#dlHint');
    fetch('/api/docs/links').then((r) => r.status === 200 ? r.json() : null).then((d) => {
      if (!d) return;                                   // guests keep the sign-in links
      document.querySelectorAll('[data-dl]').forEach((a) => {
        const url = (d.links || {})[a.dataset.dl];
        if (!url) return;
        a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
        a.textContent = 'Download ' + a.dataset.dl;
        a.classList.add('unlocked');
      });
      const pack = $('#dlPack');
      if (pack && d.pack) {
        pack.href = d.pack; pack.target = '_blank'; pack.rel = 'noopener noreferrer';
        pack.textContent = 'Install Microsoft 365';
        pack.classList.add('unlocked');
      }
      if (hint) hint.textContent = 'Unlocked - each button opens Microsoft\'s own page for that app.';
    }).catch(() => {});
  }

  // ---------- page: AI chat ----------
  if (document.body.dataset.page === 'ai') {
    const log = $('#chatlog'), quota = $('#quota');
    const turns = [];
    const refreshQuota = () => fetch('/api/ai/status').then(r => r.json()).then(s => {
      if (!s || s.error) { quota.textContent = 'Sign in to use the AI helper.'; return; }
      quota.textContent = s.subscribed ? 'Subscribed - unlimited questions'
        : `Free questions left in this window: ${s.remaining} / ${s.limit}`;
    }).catch(() => {});
    refreshQuota();

    /* answer arrives HTML-escaped by the server, so only <pre>/<code> wrappers are added */
    const unesc = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    const format = (t) => t
      .replace(/```[a-z]*\n?([\s\S]*?)```/gi, (_, c) => `<pre>${c.replace(/^\n+|\n+$/g, '')}</pre>`)
      .replace(/`([^`\n]+)`/g, '<code>$1</code>');

    const add = (who, text, html) => {
      const d = document.createElement('div');
      d.className = 'msg ' + who;
      if (html) d.innerHTML = html; else d.textContent = text;
      log.appendChild(d); log.scrollTop = log.scrollHeight;
    };
    $('#askForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = $('#question').value.trim(); if (!q) return;
      const btn = $('#sendBtn'); btn.disabled = true;
      add('user', q); $('#question').value = '';
      const box = $('#aiMsg'); box.innerHTML = '';
      try {
        const { status, json } = await post('/api/ask', { question: q, history: turns.slice(-8) });
        if (status === 200) {
          add('bot', null, format(json.answer));
          turns.push({ role: 'user', content: q }, { role: 'assistant', content: unesc(json.answer) });
          if (typeof json.remaining === 'number')
            quota.textContent = `Free questions left in this window: ${json.remaining} / 10`;
        } else if (status === 429) {
          add('bot', json.message);
          box.innerHTML = '<div class="notice err">Chatbot is closed for now. ' +
            '<a href="/payment.html">Pay for the AI subscription</a> to reopen instantly.</div>';
        } else {
          add('bot', json.error || 'Something went wrong.');
        }
      } catch { add('bot', 'Network error - is the server running?'); }
      btn.disabled = false;
    });
  }

  // ---------- page: dashboard ----------
  if (document.body.dataset.page === 'dashboard') {
    const money = (n) => '$' + Number(n || 0).toFixed(2);
    const day = (d) => (d ? new Date(d).toLocaleDateString() : '-');
    const json = (url) => fetch(url).then(r => r.json()).catch(() => ({}));

    meReady.then(async (u) => {
      if (!u) { $('#dashGuest').hidden = false; return; }
      $('#dashBody').hidden = false;
      $('#dashName').textContent = u.fullName;
      $('#dashEmail').textContent = u.email;
      $('#dashPhone').textContent = u.phone || 'no phone saved';
      $('#dashJoined').textContent = day(u.joinedAt);
      $('#pfName').value = u.fullName;
      $('#pfPhone').value = u.phone || '';
      $('#pfEmail').value = u.email;

      const badge = $('#dashPlan');
      badge.textContent = u.aiSubscribed
        ? `AI member${u.subscriptionUntil ? ' - until ' + day(u.subscriptionUntil) : ''}`
        : 'Free plan - 10 AI questions every 5 hours';
      badge.classList.add(u.aiSubscribed ? 'on' : 'off');

      const [pay, req, ai, cat] = await Promise.all([
        json('/api/me/payments'), json('/api/me/requests'), json('/api/ai/status'), json('/api/catalog'),
      ]);
      const payments = pay.payments || [], requests = req.requests || [];
      const spent = payments.filter(p => p.status === 'approved').reduce((s, p) => s + Number(p.amount || 0), 0);

      $('#dashStats').innerHTML = [
        ['AI questions left', ai.subscribed ? 'Unlimited' : `${ai.remaining ?? 0} / ${ai.limit ?? 10}`, '/ai.html'],
        ['Spent on the library', money(spent), '/payment.html'],
        ['Payments recorded', String(payments.length), '/payment.html'],
        ['Requests in progress', `${requests.filter(r => r.status !== 'delivered').length} of ${requests.length}`, '/catalog.html'],
        ['Library size', `${(cat.courses || []).length} courses, ${(cat.projects || []).length} projects`, '/catalog.html'],
      ].map(([t, v, href]) => `<a class="stat" href="${href}"><span>${t}</span><strong>${esc(v)}</strong></a>`).join('');

      $('#dashPayments').innerHTML = payments.length
        ? `<tr><th>Date</th><th>Item</th><th>Amount</th><th>Method</th><th>Ref</th><th>Status</th></tr>` +
          payments.map(p => `<tr>
            <td data-label="Date">${day(p.created_at)}</td>
            <td data-label="Item">${esc(p.item || p.plan)}</td>
            <td data-label="Amount">${money(p.amount)}</td>
            <td data-label="Method">${esc(p.method)}</td>
            <td data-label="Ref">${esc(p.reference)}</td>
            <td data-label="Status" class="status-${esc(p.status)}">${esc(p.status)}</td>
          </tr>`).join('')
        : '<tr><td class="muted">No payments yet. Pick something from the catalog.</td></tr>';

      $('#dashRequests').innerHTML = requests.length
        ? requests.map(r => `<div class="req-row">
            <span class="badge">${esc(r.kind)}</span>
            <div><strong>${esc(r.title)}</strong>
              <p class="muted">${esc(r.details || '')}</p></div>
            <span class="req-status s-${esc(r.status)}">${esc(r.status.replace('_', ' '))}</span>
          </div>`).join('')
        : '<p class="muted">No requests yet. Ask for a course or project from the catalog page.</p>';
    });

    $('#profileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = $('#pfMsg');
      const r = await fetch('/api/me', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName: $('#pfName').value, phone: $('#pfPhone').value }),
      });
      const status = r.status;
      const d = await r.json().catch(() => ({}));
      box.innerHTML = status === 200
        ? '<div class="notice ok">Profile saved.</div>'
        : `<div class="notice err">${esc(d.error || 'Could not save')}</div>`;
      if (status === 200) {
        $('#dashName').textContent = d.student.fullName;
        $('#dashPhone').textContent = d.student.phone;
        $('#who').textContent = d.student.fullName;
      }
    });

    const seg = document.querySelectorAll('#setTheme button');
    const paintSeg = () => seg.forEach(b => b.classList.toggle('on', b.dataset.theme === document.documentElement.dataset.theme));
    seg.forEach(b => b.addEventListener('click', () => {
      if (b.dataset.theme !== document.documentElement.dataset.theme) flipTheme();
      paintSeg();
    }));
    paintSeg();

    const motion = $('#setMotion');
    motion.checked = localStorage.getItem('v5-motion') === 'reduce';
    motion.addEventListener('change', () => {
      localStorage.setItem('v5-motion', motion.checked ? 'reduce' : 'full');
      location.reload();
    });

    $('#signOutBtn').addEventListener('click', () => {
      fetch('/api/signout', { method: 'POST' }).then(() => location.href = '/');
    });
  }

  // ---------- page: hints (cheat sheets) ----------
  if (document.body.dataset.page === 'hints') renderHints();

  function renderHints() {
    const L = {
      'Java': {
        'if / else': 'if (score >= 50) {\n    System.out.println("Pass");\n} else {\n    System.out.println("Fail");\n}',
        'switch': 'switch (day) {\n    case 1: System.out.println("Mon"); break;\n    case 2: System.out.println("Tue"); break;\n    default: System.out.println("Other");\n}',
        'for': 'for (int i = 0; i < 10; i++) {\n    System.out.println(i);\n}',
        'while': 'while (x > 0) {\n    x--;\n}',
        'do-while': 'do {\n    x++;\n} while (x < 10);',
        'method': 'static int add(int a, int b) {\n    return a + b;\n}',
        'array': 'int[] nums = {1, 2, 3};\nfor (int n : nums) System.out.println(n);',
      },
      'JavaScript': {
        'if / else': 'if (score >= 50) {\n  console.log("Pass");\n} else {\n  console.log("Fail");\n}',
        'switch': 'switch (day) {\n  case 1: console.log("Mon"); break;\n  case 2: console.log("Tue"); break;\n  default: console.log("Other");\n}',
        'for': 'for (let i = 0; i < 10; i++) {\n  console.log(i);\n}',
        'while': 'while (x > 0) {\n  x--;\n}',
        'do-while': 'do {\n  x++;\n} while (x < 10);',
        'function': 'function add(a, b) {\n  return a + b;\n}\nconst sub = (a, b) => a - b;',
        'array': 'const nums = [1, 2, 3];\nnums.forEach(n => console.log(n));',
      },
      'Python': {
        'if / else': 'if score >= 50:\n    print("Pass")\nelse:\n    print("Fail")',
        'switch (match)': 'match day:\n    case 1:\n        print("Mon")\n    case 2:\n        print("Tue")\n    case _:\n        print("Other")',
        'for': 'for i in range(10):\n    print(i)',
        'while': 'while x > 0:\n    x -= 1',
        'do-while': 'while True:\n    x += 1\n    if x >= 10:\n        break',
        'function': 'def add(a, b):\n    return a + b',
        'list': 'nums = [1, 2, 3]\nfor n in nums:\n    print(n)',
      },
      'C': {
        'if / else': 'if (score >= 50) {\n    printf("Pass");\n} else {\n    printf("Fail");\n}',
        'switch': 'switch (day) {\n    case 1: printf("Mon"); break;\n    case 2: printf("Tue"); break;\n    default: printf("Other");\n}',
        'for': 'for (int i = 0; i < 10; i++) {\n    printf("%d\\n", i);\n}',
        'while': 'while (x > 0) {\n    x--;\n}',
        'do-while': 'do {\n    x++;\n} while (x < 10);',
        'function': 'int add(int a, int b) {\n    return a + b;\n}',
        'array': 'int nums[3] = {1, 2, 3};\nfor (int i = 0; i < 3; i++) printf("%d\\n", nums[i]);',
      },
      'C++': {
        'if / else': 'if (score >= 50) {\n    cout << "Pass";\n} else {\n    cout << "Fail";\n}',
        'switch': 'switch (day) {\n    case 1: cout << "Mon"; break;\n    case 2: cout << "Tue"; break;\n    default: cout << "Other";\n}',
        'for': 'for (int i = 0; i < 10; i++) {\n    cout << i << endl;\n}',
        'while': 'while (x > 0) {\n    x--;\n}',
        'do-while': 'do {\n    x++;\n} while (x < 10);',
        'function': 'int add(int a, int b) {\n    return a + b;\n}',
        'vector': 'vector<int> nums = {1, 2, 3};\nfor (int n : nums) cout << n << endl;',
      },
        'C#': {
        'if / else': 'if (score >= 50) {\n    Console.WriteLine("Pass");\n} else {\n    Console.WriteLine("Fail");\n}',
        'switch': 'switch (day) {\n    case 1: Console.WriteLine("Mon"); break;\n    case 2: Console.WriteLine("Tue"); break;\n    default: Console.WriteLine("Other"); break;\n}',
        'for': 'for (int i = 0; i < 10; i++) {\n    Console.WriteLine(i);\n}',
        'while': 'while (x > 0) {\n    x--;\n}',
        'do-while': 'do {\n    x++;\n} while (x < 10);',
        'method': 'static int Add(int a, int b) {\n    return a + b;\n}',
        'array': 'int[] nums = {1, 2, 3};\nforeach (int n in nums) Console.WriteLine(n);',
      },
      'Dart (Flutter)': {
        'if / else': 'if (score >= 50) {\n  print("Pass");\n} else {\n  print("Fail");\n}',
        'switch': 'switch (day) {\n  case 1: print("Mon"); break;\n  case 2: print("Tue"); break;\n  default: print("Other");\n}',
        'for': 'for (var i = 0; i < 10; i++) {\n  print(i);\n}',
        'while': 'while (x > 0) {\n  x--;\n}',
        'do-while': 'do {\n  x++;\n} while (x < 10);',
        'function': 'int add(int a, int b) {\n  return a + b;\n}',
        'list': 'var nums = [1, 2, 3];\nfor (var n in nums) print(n);',
      },
    };

    const pick = $('#langPick'), topics = $('#topics');
    let lang = 'JavaScript';
    const draw = () => {
      pick.innerHTML = Object.keys(L).map(k =>
        `<button class="tab ${k === lang ? 'active' : ''}">${esc(k)}</button>`).join('');
      pick.querySelectorAll('.tab').forEach(b =>
        b.addEventListener('click', () => { lang = b.textContent; draw(); }));
      topics.innerHTML = Object.entries(L[lang]).map(([t, code]) => `
        <details class="card" open>
          <summary style="cursor:pointer;font-weight:600">${esc(t)} in ${esc(lang)}</summary>
          <pre class="snippet">${esc(code)}</pre>
        </details>`).join('');
    };
    draw();
  }
})();
