// Linien-Symbole (wie Fluent UI) und die Kontaktkarte, die beim Überfahren/Klicken von Namen und Bildern erscheint
import { api, esc, farbe } from './lib.js';

const P = {
  bell: '<path d="M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6zM9.5 19a2.5 2.5 0 0 0 5 0" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  chat: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H9l-5 4V5.5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  chatf: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H9l-5 4V5.5z" fill="currentColor"/>',
  teams: '<circle cx="9" cy="8" r="3" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="17" cy="9" r="2.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5M15 14.5c3 0 5.5 1.5 5.5 4.5" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.5"/>',
  phone: '<path d="M6.5 3.5l3 .5 1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5.5 3c-.5 2-2 3-4 2.5A16 16 0 0 1 4 7.5C3.5 5.5 4.5 4 6.5 3.5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  video: '<rect x="3" y="6" width="12.5" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M15.5 10.5 21 7.5v9l-5.5-3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="m3.5 7 8.5 6 8.5-6" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  more: '<circle cx="6" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="18" cy="12" r="1.4" fill="currentColor"/>',
  search: '<circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="m15 15 5 5" stroke="currentColor" stroke-width="1.5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4" stroke="currentColor" stroke-width="1.5"/>',
  people: '<circle cx="12" cy="8" r="3.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  fmt: '<path d="M5 18 10 5h1l5 13M7 13.5h7" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M15 19h5" stroke="currentColor" stroke-width="1.5"/>',
  smile: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8.5 14a4.5 4.5 0 0 0 7 0" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="9.5" cy="10" r="1" fill="currentColor"/><circle cx="14.5" cy="10" r="1" fill="currentColor"/>',
  clip: '<path d="M19 11.5 12 18.5a4.5 4.5 0 0 1-6.4-6.4l7.4-7.4a3 3 0 0 1 4.2 4.2l-7.3 7.3a1.5 1.5 0 0 1-2.1-2.1L14.5 7.5" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="1.5"/>',
  send: '<path d="M4 4l17 8-17 8 3-8-3-8zM7 12h8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  build: '<path d="M4 20V6l8-3 8 3v14M9 20v-5h6v5M8 9h1M12 9h1M16 9h1" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  clock: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  book: '<path d="M5 4.5h10a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3V4.5zM5 17a3 3 0 0 1 3-3h10" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  mobile: '<rect x="7" y="3" width="10" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M11 18h2" stroke="currentColor" stroke-width="1.5"/>',
  child: '<circle cx="12" cy="7" r="3" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 21v-5l-2-3 3-1.5h6L18 13l-2 3v5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  dialpad: '<circle cx="7" cy="5" r="1.3" fill="currentColor"/><circle cx="12" cy="5" r="1.3" fill="currentColor"/><circle cx="17" cy="5" r="1.3" fill="currentColor"/><circle cx="7" cy="10" r="1.3" fill="currentColor"/><circle cx="12" cy="10" r="1.3" fill="currentColor"/><circle cx="17" cy="10" r="1.3" fill="currentColor"/><circle cx="7" cy="15" r="1.3" fill="currentColor"/><circle cx="12" cy="15" r="1.3" fill="currentColor"/><circle cx="17" cy="15" r="1.3" fill="currentColor"/><circle cx="12" cy="20" r="1.3" fill="currentColor"/>',
  out: '<path d="M7 17 17 7M9 7h8v8" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  in: '<path d="M17 7 7 17M15 17H7V9" fill="none" stroke="currentColor" stroke-width="1.5"/>',
};
export const ic = (n, gr) => `<svg class="fi" viewBox="0 0 24 24"${gr ? ` style="width:${gr}px;height:${gr}px"` : ''}>${P[n] || ''}</svg>`;
export const ST = { g: '#6bb700', y: '#fcd116', r: '#c4314b', o: '#8a8a8a' };

// Avatar mit Statuspunkt; data-karte macht ihn zur Kontaktkarte
export const avatar = (kurz, key, st, gr = 32) => `<span class="kk-av" data-karte="${esc(key)}" style="width:${gr}px;height:${gr}px;font-size:${Math.round(gr / 2.7)}px;background:${farbe(key || kurz)}">${esc(kurz)}${st ? `<i style="background:${ST[st] || ST.o}"></i>` : ''}</span>`;

const cache = new Map();
async function laden(key) { const c = cache.get(key); if (c && Date.now() - c.t < 20000) return c.k; const k = await api.get('/api/kontakt', { key }); cache.set(key, { t: Date.now(), k }); return k; }

function karteHtml(k) {
  if (k.fehler) return `<div class="kk-hd"><div class="kk-nm">${esc(k.fehler)}</div></div>`;
  return `<div class="kk-hd">${avatar(k.kurz, '', k.st, 64).replace('data-karte=""', '')}<div style="min-width:0"><div class="kk-nm">${esc(k.name)}${k.extern ? '<span class="kk-ext">Extern</span>' : ''}</div><div class="kk-st"><i style="background:${ST[k.st]}"></i>${esc(k.text)}</div>${k.titel.map(t => `<div class="kk-ti">${esc(t)}</div>`).join('')}</div></div>
    <div class="kk-acts">${k.typ !== 'extern' || k.key !== 'x:kollegium' ? `<span data-kk="chat" title="Chat">${ic('chat')}</span>` : ''}<span class="dis" title="Videoanruf">${ic('video')}</span><span data-kk="anruf" title="Anrufen">${ic('phone')}</span><span data-kk="mail" title="E-Mail senden">${ic('mail')}</span><span class="dis" title="Weitere Optionen">${ic('more')}</span></div>
    <div class="kk-blk"><h4>Kontakt</h4>${k.kontakt.map(([i, l, v, link]) => `<div class="kk-row">${ic(i)}<div><small>${esc(l)}</small>${link ? `<a data-kk="mail">${esc(v)}</a>` : esc(v)}</div></div>`).join('')}</div>
    ${k.org && k.org.length ? `<div class="kk-blk"><h4>Organisation</h4>${k.org.map((o, i) => `${i ? '<div class="kk-ln"></div>' : ''}<div class="kk-org ${o.ich ? 'ich' : ''}">${avatar(o.kurz, o.ich ? '' : o.key, o.st, 28).replace(o.ich ? 'data-karte=""' : '§', '')}<div>${esc(o.name)}<small>${esc(o.rolle)}</small></div></div>`).join('')}</div>` : ''}
    ${k.hinweis ? `<div class="kk-blk kk-hw">${esc(k.hinweis)}</div>` : ''}`;
}

// Bindet die Kontaktkarte an alle [data-karte]-Elemente innerhalb von root
export function kontaktKarten(root, shell) {
  let el = null, offen = null, fest = false, tZeig = 0, tWeg = 0;
  const zu = () => { clearTimeout(tZeig); clearTimeout(tWeg); if (el) el.remove(); el = null; offen = null; fest = false; };
  const zeige = async (ziel, festhalten) => {
    const key = ziel.dataset.karte; if (!key) return;
    if (offen === key && el) { if (festhalten) fest = true; return; }
    const k = await laden(key); if (!ziel.isConnected) return;
    if (el) el.remove();
    el = document.createElement('div'); el.className = 'kk'; el.innerHTML = karteHtml(k); offen = key; fest = !!festhalten;
    document.body.appendChild(el);
    const r = ziel.getBoundingClientRect(); const h = el.offsetHeight, w = el.offsetWidth;
    let top = r.bottom + 6; if (top + h > innerHeight - 50) top = Math.max(8, r.top - h - 6);
    let left = Math.min(r.left, innerWidth - w - 10);
    el.style.top = top + 'px'; el.style.left = Math.max(8, left) + 'px';
    el.addEventListener('mouseenter', () => clearTimeout(tWeg));
    el.addEventListener('mouseleave', () => { if (!fest) tWeg = setTimeout(zu, 300); });
    el.addEventListener('click', e => {
      const a = e.target.closest('[data-kk]'); const kk = e.target.closest('[data-karte]');
      if (kk && kk.dataset.karte && kk.dataset.karte !== key) { e.stopPropagation(); return zeige(kk, true); }
      if (!a) return; e.stopPropagation(); const was = a.dataset.kk; zu();
      if (was === 'chat') shell.oeffne('teams', { mit: k.key });
      if (was === 'anruf') shell.oeffne('anruf', { an: k.key });
      if (was === 'mail') shell.oeffne('outlook', { neu: { an: k.key, name: k.name, mail: (k.kontakt.find(x => x[0] === 'mail') || [])[2] || '' } });
    });
  };
  root.addEventListener('mouseover', e => {
    const z = e.target.closest('[data-karte]'); if (!z || !z.dataset.karte || !root.contains(z)) return;
    clearTimeout(tWeg); clearTimeout(tZeig); if (fest) return;
    tZeig = setTimeout(() => zeige(z, false), 450);
  });
  root.addEventListener('mouseout', e => {
    const z = e.target.closest('[data-karte]'); if (!z) return; clearTimeout(tZeig);
    if (el && !fest && !(e.relatedTarget && el.contains(e.relatedTarget))) tWeg = setTimeout(zu, 300);
  });
  root.addEventListener('click', e => {
    const z = e.target.closest('[data-karte]');
    if (z && z.dataset.karte && root.contains(z) && !z.closest('[data-a]')) { e.stopPropagation(); clearTimeout(tZeig); zeige(z, true); }
  }, true);
  document.addEventListener('mousedown', e => { if (el && !el.contains(e.target) && !(e.target.closest && e.target.closest('[data-karte]'))) zu(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && el) zu(); });
}
