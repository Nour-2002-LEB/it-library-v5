/* Cinematic animated background: drifting glow orbs + fine particle drift.
   Painted behind all content; never intercepts clicks. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches ||
    localStorage.getItem('v5-motion') === 'reduce';
  const canvas = document.createElement('canvas');
  canvas.id = 'bgfx';
  canvas.setAttribute('aria-hidden', 'true');
  (document.body || document.documentElement).appendChild(canvas);
  const ctx = canvas.getContext('2d');

  const PALETTES = {
    dark: {
      orbs: [
        ['rgba(124,245,196,0.16)', 0.62],
        ['rgba(70,130,255,0.11)', 0.78],
        ['rgba(124,245,196,0.07)', 0.9],
        ['rgba(150,120,255,0.07)', 0.85],
      ],
      dust: 'rgba(190,225,215,0.55)',
    },
    light: {
      orbs: [
        ['rgba(124,245,196,0.34)', 0.6],
        ['rgba(129,212,250,0.30)', 0.75],
        ['rgba(33,150,243,0.12)', 0.85],
        ['rgba(186,140,255,0.12)', 0.8],
      ],
      dust: 'rgba(70,110,150,0.35)',
    },
  };

  let w = 0, h = 0, dpr = 1, orbs = [], dust = [];

  const theme = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

  function seed() {
    const p = PALETTES[theme()];
    orbs = p.orbs.map(([color, depth], i) => ({
      color, depth,
      r: (0.28 + i * 0.09) * Math.max(w, h),
      x: Math.random() * w, y: Math.random() * h,
      ax: (0.02 + i * 0.012) * w, ay: (0.03 + i * 0.008) * h,
      sx: 0.00006 + i * 0.00002, sy: 0.000045 + i * 0.000017,
      ph: Math.random() * Math.PI * 2,
    }));
    dust = Array.from({ length: Math.round((w * h) / 26000) }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: Math.random() * 1.3 + 0.35,
      vy: -(Math.random() * 0.16 + 0.04),
      vx: (Math.random() - 0.5) * 0.06,
      a: Math.random() * 0.5 + 0.15,
    }));
  }

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth; h = innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
    draw(performance.now());
  }

  function draw(t) {
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = theme() === 'dark' ? 'lighter' : 'source-over';

    for (const o of orbs) {
      const x = o.x + Math.sin(t * o.sx + o.ph) * o.ax;
      const y = o.y + Math.cos(t * o.sy + o.ph * 1.7) * o.ay;
      const g = ctx.createRadialGradient(x, y, 0, x, y, o.r);
      g.addColorStop(0, o.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, o.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = PALETTES[theme()].dust;
    for (const d of dust) {
      ctx.globalAlpha = d.a;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      if (reduce) continue;
      d.y += d.vy; d.x += d.vx;
      if (d.y < -4) { d.y = h + 4; d.x = Math.random() * w; }
      if (d.x < -4) d.x = w + 4;
      if (d.x > w + 4) d.x = -4;
    }
    ctx.globalAlpha = 1;
  }

  let running = !reduce;
  function loop(t) {
    if (!running) return;
    draw(t);
    requestAnimationFrame(loop);
  }

  addEventListener('resize', resize, { passive: true });
  new MutationObserver(() => { seed(); draw(performance.now()); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', () => {
    if (reduce) return;
    const shouldRun = !document.hidden;
    if (shouldRun && !running) { running = true; requestAnimationFrame(loop); }
    else if (!shouldRun) running = false;
  });

  resize();
  if (running) requestAnimationFrame(loop);
})();
