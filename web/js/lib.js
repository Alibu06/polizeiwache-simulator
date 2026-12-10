// Hilfsfunktionen für alle Programme
export const api = {
  get: (p, q = {}) => fetch(p + (Object.keys(q).length ? '?' + new URLSearchParams(q) : '')).then(r => r.json()),
  post: (p, d = {}) => fetch(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }).then(r => r.json()),
  aktion: (typ, daten = {}) => api.post('/api/aktion', { typ, daten }),
};
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const absatz = t => esc(t).split(/\n\n+/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
const PAL = ['#e8a0b4', '#9fc5e8', '#b6d7a8', '#f9cb9c', '#d5a6bd', '#a4c2f4', '#ffe599', '#b4a7d6', '#d9ead3', '#c9daf8', '#f6b26b', '#d9d2e9', '#c27ba0', '#8fd6e6', '#e6b8af'];
export const farbe = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PAL[h % PAL.length]; };
export const av = (kurz, key, cls = 'av') => `<span class="${cls}" style="background:${farbe(key || kurz)}">${esc(kurz)}</span>`;
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

// Basisklasse: rendert in this.el, behält Eingaben und Scrollpositionen über Neuzeichnen hinweg
export class App {
  constructor(shell) { this.shell = shell; this.el = document.createElement('div'); this.el.className = 'app'; this.el.style.cssText = 'display:flex;flex-direction:column;height:100%'; this.daten = null; this.el.addEventListener('click', e => this._klick(e)); this.el.addEventListener('input', e => this.eingabe && this.eingabe(e)); this.el.addEventListener('keydown', e => this.taste && this.taste(e)); this.el.addEventListener('change', e => this.aenderung && this.aenderung(e)); }
  _klick(e) { const t = e.target.closest('[data-a]'); if (!t || !this.el.contains(t)) return; const fn = this['a_' + t.dataset.a]; if (fn) { e.preventDefault(); fn.call(this, t.dataset.v, t, e); } }
  zeichne(html) {
    const keep = {}; let fokus = null, selS = 0, selE = 0;
    for (const x of this.el.querySelectorAll('[data-k]')) keep[x.dataset.k] = x.type === 'checkbox' ? x.checked : x.isContentEditable ? x.innerHTML : x.value;
    const ae = document.activeElement; if (ae && this.el.contains(ae) && ae.dataset.k) { fokus = ae.dataset.k; try { selS = ae.selectionStart; selE = ae.selectionEnd; } catch { } }
    const scroll = {}; for (const x of this.el.querySelectorAll('[data-s]')) scroll[x.dataset.s] = x.scrollTop;
    this.el.innerHTML = html;
    for (const x of this.el.querySelectorAll('[data-k]')) if (keep[x.dataset.k] != null && !x.hasAttribute('data-neu')) { if (x.type === 'checkbox') x.checked = keep[x.dataset.k]; else if (x.isContentEditable) x.innerHTML = keep[x.dataset.k]; else x.value = keep[x.dataset.k]; }
    for (const x of this.el.querySelectorAll('[data-s]')) if (scroll[x.dataset.s] != null && !x.hasAttribute('data-unten')) x.scrollTop = scroll[x.dataset.s];
    for (const x of this.el.querySelectorAll('[data-unten]')) x.scrollTop = x.scrollHeight;
    if (fokus) { const f = this.el.querySelector(`[data-k="${fokus}"]`); if (f) { f.focus(); try { f.setSelectionRange(selS, selE); } catch { } } }
  }
  async aktion(typ, daten) { const r = await api.aktion(typ, daten); if (r && r.fehler) this.shell.hinweis(r.fehler); await this.shell.sofort(); return r; }
}
