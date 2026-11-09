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

  // ---------- auth state in navbar ----------
  let me = null;
  fetch('/api/me').then(r => r.json()).then(u => {
    me = u;
    if (u) {
      const w = $('#who'); if (w) w.textContent = u.fullName;
      const a = $('#authLink'); if (a) { a.textContent = 'Sign out'; a.href = '#'; a.onclick = (e) => {
        e.preventDefault(); fetch('/api/signout', { method: 'POST' }).then(() => location.reload());
      }; }
    }
  }).catch(() => {});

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
    let track = location.hash.replace('#', '') || 'fullstack';
    if (!STACKS[track]) track = 'fullstack';
    let stack = STACKS[track][0][0];

    fetch('/api/catalog').then(r => r.json()).then(d => { catalog = d; render(); });

    const cardHtml = (x) => `
      <div class="card">
        <h3>${esc(x.title)}</h3>
        <p class="muted">${esc(x.description || '')}</p>
        <p><span class="badge">${esc(x.level)}</span> <span class="price">$${Number(x.price).toFixed(2)}</span></p>
        <button class="btn" data-buy="${esc(x.title)}" data-price="${esc(x.price)}">Buy / pay for this</button>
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
      $('#courseGrid').innerHTML = f(catalog.courses).map(cardHtml).join('') || '<p class="muted">Nothing here yet.</p>';
      $('#projectGrid').innerHTML = f(catalog.projects).map(cardHtml).join('') || '<p class="muted">Nothing here yet.</p>';
      document.querySelectorAll('[data-buy]').forEach(b =>
        b.addEventListener('click', () => {
          sessionStorage.setItem('buy', JSON.stringify({ item: b.dataset.buy, amount: b.dataset.price }));
          location.href = '/payment.html';
        }));
    }
    document.querySelectorAll('#trackTabs .tab').forEach(t =>
      t.addEventListener('click', () => {
        track = t.dataset.track; stack = STACKS[track][0][0];
        history.replaceState(null, '', '#' + track); render();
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
      $('#plan').value = /^\d+(\.\d+)?$/.test(String(pre.amount)) && Number(pre.amount) >= 15 ? 'project' : 'course';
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

  // ---------- page: AI chat ----------
  if (document.body.dataset.page === 'ai') {
    const log = $('#chatlog'), quota = $('#quota');
    const refreshQuota = () => fetch('/api/ai/status').then(r => r.json()).then(s => {
      if (!s || s.error) { quota.textContent = 'Sign in to use the AI helper.'; return; }
      quota.textContent = s.subscribed ? 'Subscribed - unlimited questions'
        : `Free questions left in this window: ${s.remaining} / ${s.limit}`;
    }).catch(() => {});
    refreshQuota();

    const add = (who, text) => {
      const d = document.createElement('div');
      d.className = 'msg ' + who; d.textContent = text;
      log.appendChild(d); log.scrollTop = log.scrollHeight;
    };
    $('#askForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = $('#question').value.trim(); if (!q) return;
      const btn = $('#sendBtn'); btn.disabled = true;
      add('user', q); $('#question').value = '';
      const box = $('#aiMsg'); box.innerHTML = '';
      try {
        const { status, json } = await post('/api/ask', { question: q });
        if (status === 200) {
          add('bot', json.answer);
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
