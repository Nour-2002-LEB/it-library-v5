/* Hamburger menu: below 1080px the nav links collapse into a sheet you open by tapping the three bars.
   The real <nav> is reused, so anything app.js changes inside it (sign in / out, your name) stays in sync. */
(() => {
  const bar = document.querySelector('.topbar');
  const nav = bar && bar.querySelector('nav');
  if (!nav) return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'menuBtn';
  btn.id = 'menuBtn';
  btn.setAttribute('aria-controls', 'navSheet');
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-label', 'Open menu');
  btn.innerHTML = '<span></span><span></span><span></span>';
  bar.appendChild(btn);
  nav.id = nav.id || 'navSheet';

  const close = () => {
    bar.classList.remove('open');
    btn.setAttribute('aria-expanded', 'false');
  };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = bar.classList.toggle('open');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  nav.addEventListener('click', (e) => { if (e.target.closest('a,button')) close(); });
  document.addEventListener('click', (e) => { if (!bar.contains(e.target)) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  window.addEventListener('resize', () => { if (window.innerWidth > 1080) close(); });
})();
