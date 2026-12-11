/* Site-wide footer, shown on every page.
   ============ PUT YOUR OWN LINKS HERE ============
   Replace YOUR_... with your real account. Leave a line as it is (or empty) and that
   icon disappears from the footer, so no visitor ever clicks a dead link.
   Phone numbers for WhatsApp use country code without + or spaces, e.g. 96170123456 */
const SOCIAL = [
  { key: 'instagram', label: 'Instagram', handle: '@YOUR_HANDLE', url: 'https://instagram.com/YOUR_USERNAME' },
  { key: 'tiktok', label: 'TikTok', handle: '@YOUR_HANDLE', url: 'https://tiktok.com/@YOUR_USERNAME' },
  { key: 'whatsapp', label: 'WhatsApp', handle: 'Order by chat', url: 'https://wa.me/YOUR_PHONE_NUMBER' },
  { key: 'facebook', label: 'Facebook', handle: 'YOUR_PAGE_NAME', url: 'https://facebook.com/YOUR_PAGE_NAME' },
  { key: 'youtube', label: 'YouTube', handle: 'YOUR_CHANNEL', url: 'https://youtube.com/@YOUR_CHANNEL' },
  { key: 'x', label: 'X', handle: '@YOUR_HANDLE', url: 'https://x.com/YOUR_USERNAME' },
  { key: 'github', label: 'GitHub', handle: 'Nour-2002-LEB', url: 'https://github.com/Nour-2002-LEB' },
  { key: 'linkedin', label: 'LinkedIn', handle: 'your-name', url: 'https://linkedin.com/in/YOUR_USERNAME' },
  { key: 'gmail', label: 'Email', handle: 'YOUR@gmail.com', url: 'mailto:YOUR@gmail.com' },
];

const ICONS = {
  instagram: '<rect x="3.6" y="3.6" width="16.8" height="16.8" rx="5"/><circle cx="12" cy="12" r="4.1"/><circle cx="17.1" cy="6.9" r="1.05" fill="currentColor" stroke="none"/>',
  tiktok: '<path d="M14.2 3.5v10.2a3.4 3.4 0 1 1-3.4-3.4"/><path d="M14.2 3.5c.4 2.6 2.1 4.3 4.7 4.6"/>',
  whatsapp: '<path d="M12 3.8a8.2 8.2 0 0 0-7 12.5l-.9 4.6 4.7-1A8.2 8.2 0 1 0 12 3.8z"/><path d="M9.1 8.4h.9c.4 0 .7.3.7.7l-.2 1.5 1.2 1.2 1.5-.2c.4 0 .7.3.7.7v.9c0 1-1.4 1.4-2.6.6-1.9-1.2-3.4-2.9-3.6-4.9 0-.7.2-1.4 1-1.4z"/>',
  facebook: '<rect x="3.6" y="3.6" width="16.8" height="16.8" rx="4.5"/><path d="M15.3 8.3h-1.4a1.9 1.9 0 0 0-1.9 1.9v9.3M10.2 13.2h4.4"/>',
  youtube: '<rect x="2.6" y="5.6" width="18.8" height="12.8" rx="4"/><path d="m10.4 9.3 5 2.7-5 2.7z" fill="currentColor" stroke="none"/>',
  x: '<path d="M4.2 3.8h3.3l4.1 5.6 4.6-5.6h2.1l-5.8 6.9 6.3 8.5h-3.3l-4.4-6-4.9 6H4.1l6.1-7.3z" fill="currentColor" stroke="none"/>',
  github: '<path d="M12 3.2a8.8 8.8 0 0 0-2.8 17.1c.4.1.6-.2.6-.5v-1.6c-2.5.5-3.1-1.2-3.1-1.2-.4-1.1-1-1.4-1-1.4-.9-.5 0-.5 0-.5 1 .1 1.4.9 1.4.9.9 1.4 2.2 1 2.8.8.1-.6.3-1 .6-1.3-2.1-.2-4.3-1-4.3-4.5 0-1 .3-1.8.9-2.4-.1-.3-.4-1.2.1-2.5 0 0 .8-.2 2.5.9a8.3 8.3 0 0 1 4.6 0c1.7-1.1 2.5-.9 2.5-.9.5 1.3.2 2.2.1 2.5.6.6.9 1.4.9 2.4 0 3.5-2.2 4.3-4.3 4.5.3.3.6.9.6 1.8v2.7c0 .3.2.6.6.5A8.8 8.8 0 0 0 12 3.2z" fill="currentColor" stroke="none"/>',
  linkedin: '<rect x="3.6" y="3.6" width="16.8" height="16.8" rx="3.6"/><path d="M7.9 10.6v6.1M7.9 7.4v.1M11.6 16.7v-3.6a2.2 2.2 0 0 1 4.4 0v3.6"/>',
  gmail: '<rect x="3" y="5.6" width="18" height="12.8" rx="2.6"/><path d="m4.2 7.2 7.8 5.9 7.8-5.9"/>',
};

/* ============ Footer text you may want to tune ============ */
const TAGLINE = 'Courses, full projects and ready-made study files for IT and CS students - ' +
  'built by a student who got tired of watching tutorials.';
const PAY_NOTE = 'Pay by Whish, OMT, BLOM or bank transfer - we never ask for your card number.';

(() => {
  const footer = document.querySelector('footer');
  if (!footer) return;

  const live = (s) => !/YOUR|example\.com/i.test(s) && /^https?:|^mailto:/.test(s);
  const mark = document.querySelector('.topbar .brand .logo');
  const brand = `${mark ? mark.outerHTML : ''}<span class="brand-name">IT Library<small>V5</small></span>`;
  const icons = SOCIAL.filter((s) => live(s.url));
  const iconRow = icons.length
    ? icons.map((s) => `
        <a class="soc" href="${s.url}" target="_blank" rel="noopener me" title="${s.label}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
               stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[s.key] || ''}</svg>
          <span>${s.label}<small>${s.handle}</small></span>
        </a>`).join('')
    : '<p class="f-note">Follow the library - links are being added.</p>';

  footer.className = 'site-footer';
  footer.innerHTML = `
    <div class="f-top">
      <div class="f-brand">
        <span class="brand">${brand}</span>
        <p class="f-tag">${TAGLINE}</p>
        <p class="f-live" id="fLive"></p>
      </div>

      <div class="f-col">
        <h5>Library</h5>
        <a href="/catalog.html#fullstack">Full stack web</a>
        <a href="/catalog.html#mobile">Mobile apps</a>
        <a href="/catalog.html#csharp">C# &amp; desktop</a>
        <a href="/hints.html">Beginner hints</a>
        <a href="/docs.html">Microsoft 360 files</a>
        <a href="/ai.html">AI helper</a>
      </div>

      <div class="f-col">
        <h5>Account</h5>
        <a href="/dashboard.html">My dashboard</a>
        <a href="/payment.html">Pricing &amp; early access</a>
        <a href="/signin.html">Sign in / register</a>
      </div>

      <div class="f-col f-social">
        <h5>Connect</h5>
        ${iconRow}
      </div>
    </div>

    <div class="f-bottom">
      <span>&copy; <span id="fYear"></span> IT Library - built for students, by a student.</span>
      <span class="f-note">${PAY_NOTE}</span>
      <a class="f-up" href="#top">Back to top &uarr;</a>
    </div>

    <div class="f-owner" id="fOwner" hidden>
      <span class="f-owner-label">Owner area</span>
      <a href="/admin.html" target="_blank" rel="noopener noreferrer">Admin dashboard &nearr;</a>
      <span class="f-note">Staff only - opens in its own tab.</span>
    </div>`;

  const year = footer.querySelector('#fYear');
  if (year) year.textContent = new Date().getFullYear();
  footer.id = footer.id || 'site-footer';

  fetch('/api/catalog').then(r => r.json()).then((d) => {
    const box = footer.querySelector('#fLive');
    if (!box || !d) return;
    const c = (d.courses || []).length, p = (d.projects || []).length;
    if (!c && !p) return;
    box.innerHTML = `<b>${c}</b> courses &middot; <b>${p}</b> projects &middot; updated ${new Date().toLocaleDateString()}`;
  }).catch(() => {});

  // Only a browser with an admin session ever sees the link to the admin page.
  fetch('/api/admin/whoami').then(r => (r.status === 200 ? r.json() : null)).then((d) => {
    const owner = footer.querySelector('#fOwner');
    if (owner && d && d.ok) owner.hidden = false;
  }).catch(() => {});
})();
