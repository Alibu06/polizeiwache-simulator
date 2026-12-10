// Teams-Anruf: laufendes Gespräch mit Live-Untertiteln, Antwortvorschläge, freie Antwort, Wählen
import { App, api, esc, $ } from '../lib.js';

export default class Anruf extends App {
  constructor(shell, opt) { super(shell); this.waehlen = !!(opt && opt.waehlen); this.ziel = opt && opt.an; this.opt = null; this.wartet = 0; this.personen = null; this.suche = ''; this.timer = setInterval(() => this.tick(), 1000); }
  sigKey() { return 'anruf'; }
  oeffnen(opt) { if (opt.waehlen) this.waehlen = true; if (opt.an) this.anrufen(opt.an); this.render(); }
  async aktualisieren() {
    this.daten = await api.get('/api/anrufe');
    const a = this.aktiv(); if (a) { this.waehlen = false; if (this.id !== a.id) { this.id = a.id; this.seit = Date.now(); this.opt = null; } if (a.dialog.length !== this.laenge) { this.laenge = a.dialog.length; if (a.dialog[a.dialog.length - 1].von !== 'MIL') this.wartet = 0; } }
    if (this.waehlen && !this.personen) this.personen = await api.get('/api/personen');
    if (this.ziel) { const z = this.ziel; this.ziel = null; return this.anrufen(z); }
    this.render();
  }
  aktiv() { return this.daten && this.daten.aktiv.find(a => a.status === 'aktiv'); }
  tick() { const t = $('.tmr', this.el); if (t && this.seit) { const s = Math.floor((Date.now() - this.seit) / 1000); t.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; } }
  render() {
    if (!this.daten) return;
    const a = this.aktiv();
    this.titelSetzen && this.titelSetzen(a ? `Anruf · ${a.name}` : 'Anruf');
    if (a) return this.zeichne(this.gespraech(a));
    if (this.waehlen) return this.zeichne(this.waehl());
    const letzt = this.daten.aktiv[this.daten.aktiv.length - 1];
    this.zeichne(`<div class="call" style="display:flex;flex-direction:column;height:100%;align-items:center;justify-content:center;gap:14px;color:#bdbdbd"><div style="font-size:40px">📞</div><div>${letzt ? `Anruf mit ${esc(letzt.name)} beendet.` : 'Kein laufendes Gespräch.'}</div><div style="display:flex;gap:8px"><button class="btn" data-a="neu">Nummer wählen</button><button class="btn" data-a="zu">Schließen</button></div></div>`);
  }
  gespraech(a) {
    const zeilen = a.dialog.map(d => `<div class="l ${d.von === 'MIL' ? 'me' : ''}"><b>${d.von === 'MIL' ? 'Sie' : esc(a.name)}</b>${esc(d.text)}</div>`).join('');
    return `<div class="call" style="display:flex;flex-direction:column;height:100%">
      <div class="hd"><span class="av">${esc((a.karte && a.karte.kurz) || '?')}</span><div><b>${esc(a.name)}</b><small>${esc(a.nummer || '')}${a.karte && a.karte.kind ? ' · ' + esc(a.karte.kind) : a.karte && a.karte.rolle ? ' · ' + esc(a.karte.rolle) : ''}</small></div><span class="tmr">00:00</span></div>
      <div class="tr" style="overflow:auto;justify-content:flex-start" data-s="tr" data-unten><div class="l typ">Live-Untertitel sind aktiviert.</div>${zeilen}${this.wartet ? `<div class="l typ">${esc(a.name)} spricht …</div>` : ''}</div>
      ${a.optionen && a.optionen.length ? `<div class="tm-sugg" style="padding:0 20px 8px">${a.optionen.map(o => `<span class="${this.opt === o.id ? 'on' : ''}" data-a="vorschlag" data-v="${o.id}">${esc(o.label)}</span>`).join('')}</div>` : ''}
      <textarea class="call-in" data-k="sag${a.id}" placeholder="Was sagen Sie? (Enter = sagen)" rows="3"></textarea>
      <div class="ctl"><span data-a="sagen">🗨 Sagen</span><span>🎤 Stumm</span><span>⏸ Halten</span><span class="end" data-a="auflegen">✆ Auflegen</span></div></div>`;
  }
  waehl() {
    const q = this.suche.toLowerCase(); const l = (this.personen || []).filter(p => !q || (p.name + ' ' + p.info).toLowerCase().includes(q)).slice(0, 60);
    return `<div class="call" style="display:flex;flex-direction:column;height:100%"><div class="hd"><b style="font-size:16px">Anrufen</b></div><div style="padding:12px 20px"><input class="ol-in" data-k="wsuche" placeholder="Name, Rolle oder Behörde suchen" value="${esc(this.suche)}" style="width:100%"></div><div style="flex:1;overflow:auto;padding:0 12px" data-s="wl">${l.map(p => `<div class="call-p" data-a="waehle" data-v="${esc(p.key)}"><b>${esc(p.name)}</b><small>${esc(p.info)}</small><span>📞</span></div>`).join('')}</div><div class="mu" style="padding:8px 20px 14px;font-size:11.5px">Eltern rufen Sie aus dem SVWS-Client (Schülerakte › Erziehungsberechtigte) an.</div></div>`;
  }
  eingabe(e) { if (e.target.dataset.k === 'wsuche') { this.suche = e.target.value; clearTimeout(this._t); this._t = setTimeout(() => this.render(), 200); } }
  taste(e) { if (e.key === 'Enter' && !e.shiftKey && e.target.classList.contains('call-in')) { e.preventDefault(); this.a_sagen(); } }
  a_vorschlag(v) { const a = this.aktiv(); const o = a.optionen.find(x => x.id === v); this.opt = o.id; this.render(); const t = $('.call-in', this.el); t.value = o.text; t.focus(); }
  async a_sagen() {
    const a = this.aktiv(); const t = $('.call-in', this.el); const text = t.value.trim(); if (!a || !text) return;
    const opt = this.opt; this.opt = null; t.value = ''; this.wartet = Date.now();
    await this.aktion('anruf_sagen', { id: a.id, text, opt: opt || undefined });
  }
  async a_auflegen() { const a = this.aktiv(); if (a) await this.aktion('anruf_beenden', { id: a.id }); this.seit = null; }
  async a_neu() { this.waehlen = true; this.personen = this.personen || await api.get('/api/personen'); this.render(); }
  a_zu() { clearInterval(this.timer); this.shell.schliesse('anruf'); }
  a_waehle(v) { this.anrufen(v); }
  async anrufen(key) { const r = await this.aktion('anruf_starten', { an: key }); this.waehlen = false; if (r && r.anruf) { this.daten = await api.get('/api/anrufe'); const a = this.daten.aktiv.find(x => x.id === r.anruf); if (a && a.status !== 'aktiv') this.shell.hinweis(`${a.name} ist nicht erreichbar.`); } this.aktualisieren(); }
}
