// Microsoft Teams (neu, dunkel): Chats mit Wachleitung, Dienstgruppenleitungen und Kolleginnen/Kollegen
import { App, api, esc, absatz, av, $ } from '../lib.js';
import { ic, avatar, kontaktKarten } from '../kontakt.js';
import { planenDialog, zeitText } from './outlook.js';
const ANGEHEFTET = ['steinbach', 'lohmar'];

export default class Teams extends App {
  constructor(shell, opt) { super(shell); kontaktKarten(this.el, shell); this.filter = 'alle'; this.sel = null; this.ansicht = 'chat'; this.entwurf = {}; this.opt = {}; this.neuChat = false; this.personen = null; this.start = opt; }
  sigKey() { return ['teams', 'anruf']; }
  async aktualisieren() {
    this.daten = await api.get('/api/teams');
    if (this.ansicht === 'anrufe') this.anrufe = await api.get('/api/anrufe');
    if (this.start) { const o = this.start; this.start = null; return this.oeffnen(o); }
    if (!this.sel && this.daten.length) this.sel = this.daten[0].id;
    this.render();
  }
  oeffnen(opt) { if (opt.chat) { this.sel = opt.chat; this.ansicht = 'chat'; this.neuChat = false; this.gelesen(); } if (opt.mit) this.mitPerson(opt.mit); this.render(); }
  gelesen() { const c = this.daten && this.daten.find(x => x.id === this.sel); if (c && c.ungelesen) { c.ungelesen = 0; api.aktion('teams_gelesen', { chat: c.id }).then(() => this.shell.sofort()); } }
  render() {
    if (!this.daten) return;
    const unr = this.daten.reduce((a, c) => a + c.ungelesen, 0);
    const rail = [['aktivitaet', 'bell', 'Aktivität'], ['chat', this.ansicht === 'chat' ? 'chatf' : 'chat', 'Chat', unr], ['teams', 'teams', 'Teams'], ['kalender', 'cal', 'Kalender'], ['anrufe', 'phone', 'Anrufe']];
    const c = this.daten.find(x => x.id === this.sel);
    this.zeichne(`<div class="tm" style="display:flex;flex-direction:column;height:100%">
      <div class="tm-top"><span style="color:#bdbdbd">‹&nbsp;&nbsp;›</span><div class="sr" data-a="neuChat" style="cursor:text">${ic('search', 16)} Suchen (Strg+E)</div><span class="tm-ib">${ic('more', 18)}</span>${avatar('AM', 'MIL', 'g', 30)}</div>
      <div class="tm-main"><div class="tm-rail">${rail.map(([k, i, n, b]) => `<div class="${this.ansicht === k ? 'on' : ''}" data-a="rail" data-v="${k}">${ic(i, 22)}${n}${b ? `<b>${b}</b>` : ''}</div>`).join('')}<div class="mehr">${ic('more', 20)}</div></div>
      ${this.ansicht === 'anrufe' ? this.anrufHtml() : this.ansicht !== 'chat' ? `<div style="flex:1;display:flex;align-items:center;justify-content:center;color:#8a8a8a">Hier ist gerade nichts Neues.</div>` : `
        <div class="tm-list"><div class="h">Chat<span class="ics"><span class="tm-ib">${ic('more', 18)}</span><span class="tm-ib">${ic('filter', 18)}</span><span class="tm-ib" data-a="neuChat" title="Neuer Chat">${ic('edit', 18)}</span></span></div>
          <div class="tm-fl">${[['alle', 'Alle'], ['ungelesen', 'Ungelesen'], ['chats', 'Chats']].map(([k, t]) => `<span class="${this.filter === k ? 'on' : ''}" data-a="filter" data-v="${k}">${t}</span>`).join('')}</div><div style="flex:1;overflow:auto" data-s="chats">${this.listeHtml()}</div></div>
        <div class="tm-conv">${this.neuChat ? this.neuHtml() : c ? this.chatHtml(c) : this.neuKey ? this.leerHtml() : ''}</div>`}
      </div></div>`);
  }
  listeHtml() {
    let l = this.daten; if (this.filter === 'ungelesen') l = l.filter(x => x.ungelesen);
    const eintrag = x => { const n = x.nachrichten[x.nachrichten.length - 1]; return `<div class="tm-ch ${x.id === this.sel && !this.neuChat ? 'sel' : ''} ${x.ungelesen ? 'unr' : ''}" data-a="chat" data-v="${x.id}">${avatar(x.kurz, x.mit, x.st || 'o')}<div class="t"><div><span class="ell">${esc(x.name)}</span><small>${n ? (n.heute ? n.uhr : n.datum.slice(0, 5)) : ''}</small></div><p>${n ? (n.von === 'MIL' ? 'Sie: ' : '') + esc(n.text) : ''}</p></div></div>`; };
    const an = l.filter(x => ANGEHEFTET.includes(x.mit)), rest = l.filter(x => !ANGEHEFTET.includes(x.mit));
    return (an.length && this.filter === 'alle' ? `<div class="sec">⌄ Angeheftet</div>${an.map(eintrag).join('')}<div class="sec">⌄ Chats</div>${rest.map(eintrag).join('')}` : `<div class="sec">⌄ Chats</div>${l.map(eintrag).join('')}`) || '<div class="sec">Keine ungelesenen Chats</div>';
  }
  a_filter(v) { this.filter = v; this.render(); }
  chatHtml(c) {
    let tag = '';
    const msgs = c.nachrichten.map(n => { const d = n.heute ? 'Heute' : n.datum; const t = d !== tag ? `<div class="tm-day"><span>${d}</span></div>` : ''; tag = d; const ich = n.von === 'MIL';
      return t + `<div class="tm-m ${ich ? 'me' : ''}">${ich ? '' : avatar(c.kurz, c.mit)}<div class="bb"><div class="n">${ich ? '' : `<b data-karte="${esc(c.mit)}">${esc(c.name)}</b>`}${n.heute ? n.uhr : n.datum.slice(0, 6) + ' ' + n.uhr}</div>${absatz(n.text)}</div></div>`; }).join('');
    const opt = this.opt[c.id];
    return `<div class="ch">${avatar(c.kurz, c.mit, c.st || 'o')}<b data-karte="${esc(c.mit)}">${esc(c.name)}</b><div class="tabs"><u>Chat</u><span>Freigegeben</span><span>Planer</span><span class="pl">${ic('plus', 16)}</span></div><div class="r"><span class="tm-btn dis" title="Videoanrufe sind bei der Polizei NRW nicht freigeschaltet">${ic('video', 17)}</span><span class="tm-btn" data-a="anrufen" title="Anrufen">${ic('phone', 17)} Anrufen</span><span class="tm-ib" data-karte="${esc(c.mit)}" title="Kontaktkarte">${ic('people', 18)}</span><span class="tm-ib">${ic('more', 18)}</span></div></div>
      <div class="tm-msgs" style="overflow:auto;justify-content:flex-start" data-s="m${c.id}" data-unten>${msgs}</div>
      ${c.optionen ? `<div class="tm-sugg">${c.optionen.map(o => `<span class="${opt === o.id ? 'on' : ''}" data-a="vorschlag" data-v="${o.id}">${esc(o.label)}</span>`).join('')}</div>` : ''}
      <div class="tm-comp" style="display:block;color:#eee"><textarea data-k="t${c.id}" class="tm-ta" placeholder="Nachricht eingeben" rows="2">${esc(this.entwurf[c.id] || '')}</textarea><div class="tm-tl"><span class="tm-ib">${ic('fmt', 18)}</span><span class="tm-ib">${ic('smile', 18)}</span><span class="tm-ib">${ic('clip', 18)}</span><span class="tm-ib">${ic('plus', 18)}</span><span class="tm-ib" data-a="planen" title="Zustellung planen">${ic('clock', 18)}</span><span class="tm-ib snd" data-a="senden" title="Senden (Enter)">${ic('send', 18)}</span></div></div>`;
  }
  neuHtml() {
    return `<div class="ch"><b>Neuer Chat</b></div><div style="padding:16px 24px"><div class="tm-pw"><span class="tm-pw-an">An:</span><input class="ol-in" data-k="neuan" placeholder="Name, Kürzel oder Fach eingeben" autocomplete="off" value="${esc(this.neuQ || '')}" style="width:420px"></div><div class="tm-pw-l" data-pw>${this.treffer()}</div></div>`;
  }
  // Personensuche wie in Teams: Treffer mit Bild, Name und darunter Funktion/Fächer
  treffer() {
    const q = (this.neuQ || '').trim().toLowerCase(); if (!q) return '<div class="tm-pw-h">Gib einen Namen ein, z. B. „Steinbach“ oder „Kerkhoff“.</div>';
    const ws = q.split(/\s+/);
    const l = (this.personen || []).filter(p => p.typ !== 'extern').map(p => { const n = p.name.toLowerCase(); const name = ws.every(w => n.split(/\s+/).some(x => x.startsWith(w)) || n.includes(w)); const sonst = ws.every(w => n.includes(w) || String(p.key).toLowerCase() === w || (p.info || '').toLowerCase().includes(w) || (p.such || '').toLowerCase().includes(w)); return { p, rang: name ? 0 : sonst ? 1 : 9 }; })
      .filter(x => x.rang < 9).sort((a, b) => a.rang - b.rang || a.p.name.localeCompare(b.p.name, 'de')).slice(0, 8);
    if (!l.length) return '<div class="tm-pw-h">Keine Person gefunden.</div>';
    const ini = n => n.split(' ').filter(w => !/^Dr\.?$/.test(w)).map(w => w[0]).slice(0, 2).join('').toUpperCase();
    return l.map(({ p }, i) => `<div class="tm-pw-e ${i === 0 ? 'on' : ''}" data-a="neuWahl" data-v="${esc(String(p.key))}">${avatar(ini(p.name), p.key, null, 32).replace(/data-karte="[^"]*"/, '')}<div><b>${esc(p.name)}</b>${p.typ === 'lehrer' ? ` <span class="tm-pw-k">${esc(String(p.key))}</span>` : ''}<small>${esc(p.info || '')}</small></div></div>`).join('');
  }
  a_neuWahl(v) { this.neuQ = ''; this.mitPerson(v); }
  anrufHtml() {
    const l = this.anrufe ? this.anrufe.liste : [];
    return `<div class="tm-list" style="width:auto;flex:1"><div class="h">Anrufe<span><button class="btn pri" data-a="waehlen" style="letter-spacing:0;display:inline-flex;gap:6px;align-items:center">${ic('dialpad', 16)} Nummer wählen</button></span></div><div style="overflow:auto;flex:1" data-s="al"><table class="tm-tab"><tr><th>Name</th><th>Typ</th><th>Datum</th><th>Uhrzeit</th></tr>${l.map(a => `<tr><td><span data-karte="${esc(a.von || '')}">${esc(a.name)}</span></td><td style="color:${a.status === 'verpasst' ? '#ff8f8f' : '#bdbdbd'}">${a.ausgehend ? ic('out', 14) + ' Ausgehend' : a.status === 'verpasst' ? ic('in', 14) + ' Verpasst' : ic('in', 14) + ' Eingehend'}</td><td>${a.datum}</td><td>${a.uhr}</td></tr>`).join('')}</table></div></div>`;
  }
  async a_rail(v) { this.ansicht = v; if (v === 'anrufe') this.anrufe = await api.get('/api/anrufe'); this.render(); }
  a_waehlen() { this.shell.oeffne('anruf', { waehlen: true }); }
  a_chat(v) { this.sel = +v; this.neuChat = false; this.neuKey = null; this.gelesen(); this.render(); }
  async a_neuChat() { if (!this.personen) this.personen = await api.get('/api/personen'); this.ansicht = 'chat'; this.neuChat = true; this.render(); const i = $('[data-k="neuan"]', this.el); if (i) i.focus(); }
  async mitPerson(key) { if (!this.personen) this.personen = await api.get('/api/personen'); this.ansicht = 'chat'; this.neuChat = false; const c = this.daten.find(x => x.mit === key); if (c) { this.sel = c.id; } else { this.neuKey = key; this.sel = null; } this.render(); }
  a_neuStart() { const t = $('.tm-pw-e', this.el); if (t) this.a_neuWahl(t.dataset.v); }
  leerHtml() { const p = (this.personen || []).find(x => x.key === this.neuKey) || { name: this.neuKey }; return `<div class="ch">${avatar((p.name || '?').split(' ').filter(w => !/^Dr\.?$/.test(w)).map(w => w[0]).slice(0, 2).join('').toUpperCase(), this.neuKey)}<b data-karte="${esc(this.neuKey)}">${esc(p.name)}</b></div><div class="tm-msgs"><div class="tm-day"><span>Neue Unterhaltung</span></div></div><div class="tm-comp" style="display:block"><textarea data-k="tneu" class="tm-ta" placeholder="Nachricht eingeben" rows="2"></textarea><div class="tm-tl"><span class="tm-ib snd" data-a="senden">${ic('send', 18)}</span></div></div>`; }
  a_vorschlag(v) { const c = this.daten.find(x => x.id === this.sel); const o = c.optionen.find(x => x.id === v); this.opt[c.id] = o.id; this.entwurf[c.id] = o.text; this.render(); const t = $(`[data-k="t${c.id}"]`, this.el); if (t) { t.value = o.text; t.focus(); } }
  eingabe(e) { const k = e.target.dataset.k; if (k === 'neuan') { this.neuQ = e.target.value; const l = $('[data-pw]', this.el); if (l) l.innerHTML = this.treffer(); return; } if (k && k.startsWith('t') && this.sel) this.entwurf[this.sel] = e.target.value; }
  taste(e) { if (e.key === 'Enter' && e.target.dataset.k === 'neuan') { const t = $('.tm-pw-e', this.el); if (t) this.a_neuWahl(t.dataset.v); return; } if (e.key === 'Enter' && !e.shiftKey && e.target.tagName === 'TEXTAREA') { e.preventDefault(); this.a_senden(); } }
  async a_senden() {
    const t = $('.tm-ta', this.el); const text = t && t.value.trim(); if (!text) return;
    if (!this.sel && this.neuKey) { const r = await this.aktion('teams_senden', { an: this.neuKey, text }); this.neuKey = null; this.sel = r.chat; this.daten = await api.get('/api/teams'); this.render(); return; }
    const c = this.daten.find(x => x.id === this.sel);
    const opt = this.opt[c.id]; delete this.opt[c.id]; this.entwurf[c.id] = ''; t.value = '';
    const r = await this.aktion('teams_senden', { chat: c.id, text, opt, planen: this._planen || undefined });
    if (r && r.geplant) this.shell.hinweis('Zustellung geplant: ' + zeitText(r.um));
  }
  async a_planen() {
    const t = $('.tm-ta', this.el); if (!t || !t.value.trim() || !this.sel) return this.shell.hinweis('Erst eine Nachricht in einem Chat schreiben.');
    const g = await api.get('/api/geplant'); const z = await planenDialog(this.shell, g.vorschlag); if (!z) return;
    this._planen = z; await this.a_senden(); this._planen = null;
  }
  async a_anrufen() { const c = this.daten.find(x => x.id === this.sel); if (!c) return; const r = await this.aktion('anruf_starten', { an: c.mit }); if (r.anruf) this.shell.oeffne('anruf'); }
}
const PAL = ['#e8a0b4', '#9fc5e8', '#b6d7a8', '#f9cb9c', '#d5a6bd', '#a4c2f4', '#ffe599', '#b4a7d6'];
function farbeVon(k) { let h = 0; for (const c of String(k)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PAL[h % PAL.length]; }
function status(k) { let h = 0; for (const c of String(k)) h = (h * 17 + c.charCodeAt(0)) >>> 0; return ['#6bb700', '#6bb700', '#6bb700', '#c4314b', '#f8d22a'][h % 5]; }
