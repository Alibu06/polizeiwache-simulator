// PEP – Personaleinsatzplanung der Polizeiwache (Web-App im Edge)
import { App, esc, $, $$ } from '../../lib.js';

const P = {
  cal: 'M2 3.5h12v10H2zM2 6.5h12M5 1.5v3M11 1.5v3', chev: 'M6 4l4 4-4 4', print: 'M4 6V2h8v4M4 12H2V6h12v6h-2M4 10h8v4H4z', send: 'M2 8l12-5-5 12-2-5z',
  err: 'M8 14.5A6.5 6.5 0 1 0 8 1.5a6.5 6.5 0 0 0 0 13zM5.5 5.5l5 5M10.5 5.5l-5 5', warn: 'M8 2l6.5 11.5h-13zM8 6.5v3.5M8 12v.01', check: 'M3 8.5l3 3 7-7', bell: 'M4 11V7a4 4 0 0 1 8 0v4l1.5 1.5h-11zM6.5 14h3',
  plus: 'M8 3v10M3 8h10', x: 'M4 4l8 8M12 4l-8 8',
};
const I = (n, s = 16, c = 'currentColor', w = 1.4) => `<svg width="${s}" height="${s}" viewBox="0 0 16 16" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" style="flex:none;display:inline-block;vertical-align:-3px">${(P[n] || '').split('M').filter(Boolean).map(d => `<path d="M${d}"/>`).join('')}</svg>`;
const BASIS = Date.UTC(2026, 7, 31);
const zeitVon = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - BASIS) / 60000);
const isoVon = z => new Date(BASIS + Math.floor(z / 1440) * 86400000).toISOString().slice(0, 10);
const ABW_KL = { krank: 'k', kindkrank: 'k', urlaub: 'u', fortbildung: 'fb', gericht: 'g', ausgleich: 'u', sonder: 'u' };
const kurz = n => n.split(', ').reverse().map(x => x[0]).join('');

export default class Pep extends App {
  constructor(shell, opt = {}) { super(shell); this.seite = opt.seite || 'plan'; this.woche = null; this.sel = null; this.dgr = new Set(['A', 'B', 'C', 'D', 'E']); }
  url() { return `pep.polizei.nrw.de/rsk/pw-siegburg/${this.seite === 'plan' ? 'dienstplan' : this.seite}`; }
  tabTitel() { return 'PEP – Personaleinsatzplanung'; }
  sigKey() { return ['pep']; }
  oeffnen(opt) { if (opt.seite) this.seite = opt.seite; if (opt.tag) { this.woche = +opt.tag; this.sel = opt.schicht ? { tag: +opt.tag, schicht: opt.schicht } : null; } this.aktualisieren(); }
  async aktualisieren() {
    const q = new URLSearchParams(); if (this.woche) q.set('woche', this.woche); if (this.sel) { q.set('tag', this.sel.tag); q.set('schicht', this.sel.schicht); }
    this.d = await (await fetch('/api/pep?' + q)).json();
    this.zeichne(this.html());
  }
  html() {
    const d = this.d;
    const nav = [['plan', 'Dienstplan'], ['abw', 'Abwesenheiten'], ['gerecht', 'Gerechtigkeitsliste'], ['log', 'Protokoll']];
    const top = `<div class="pp-top"><div class="pp-brand"><span class="pp-lg">${I('cal', 18, '#fff', 1.6)}</span><b>PEP</b><span>Personaleinsatzplanung · PW Siegburg</span></div><div class="pp-tn">${nav.map(([k, l]) => `<span class="${this.seite === k ? 'on' : ''}" data-a="seite" data-v="${k}">${l}</span>`).join('')}</div><div class="pp-tr">${I('bell', 17, '#5b6b78')}<span class="pp-av">AM</span></div></div>`;
    let body = '';
    if (this.seite === 'plan') body = this.planHtml();
    if (this.seite === 'abw') body = this.abwHtml();
    if (this.seite === 'gerecht') body = this.gerechtHtml();
    if (this.seite === 'log') body = `<div class="pp-body" style="display:block;padding:16px 20px;overflow:auto"><h3 style="margin:0 0 10px">Änderungsprotokoll</h3>${d.log.map(l => `<div class="pp-why" style="margin:0 0 6px"><div><b>${esc(l.datum)} ${esc(l.uhr)}</b> · ${esc(l.text)}</div></div>`).join('') || '<p>Noch keine Änderungen.</p>'}</div>`;
    return `<div class="pp" style="flex:1;display:flex;flex-direction:column;min-height:0">${top}${body}</div>`;
  }
  planHtml() {
    const d = this.d;
    const zelle = (b, t, i) => {
      if (t.abw) return `<span class="pp-c ${ABW_KL[t.abw.art] || 'u'}" title="${esc(t.abw.kurz)}" data-a="abwZelle" data-v="${t.abw.id}">${esc(t.abw.kurz)}</span>${t.s ? `<span class="pp-c x" style="opacity:.5;text-decoration:line-through">${t.s}</span>` : ''}`;
      if (t.zu) return `<span class="pp-c ${({ F: 'f', S: 's', N: 'n' })[t.s] || 'f'}" style="outline:2px dashed #b8860b" title="Zusatzdienst (${t.zu.status})" data-a="zuZelle" data-v="${t.zu.id}">${t.s}+</span>`;
      if (t.s) return `<span class="pp-c ${({ F: 'f', S: 's', N: 'n' })[t.s]}">${t.s}</span>`;
      return `<span class="pp-c x" data-a="eintragenZelle" data-v="${b.id}|${d.tage[i].t}"></span>`;
    };
    const cov = ['F', 'S', 'N'].map((s, si) => `<tr class="pp-cov"><td class="pp-nm" style="display:block"><b>${d.schichten[s].name}</b><small style="display:block;color:#5b6b78">Ist/Soll · min. ${d.staerke[0][si].min}</small></td>${d.staerke.map((tag, i) => { const x = tag[si]; const bad = x.ist < x.min; const knapp = !bad && x.ist < x.soll; const on = this.sel && this.sel.tag === d.tage[i].t && this.sel.schicht === s; return `<td class="${bad ? 'bad' : ''} ${on ? 'sel' : ''}" style="cursor:pointer;${knapp ? 'color:#9a6200;font-weight:600' : ''}" data-a="schicht" data-v="${d.tage[i].t}|${s}">${x.ist}/${x.soll}<small style="display:block;font-size:10px;color:#5b6b78">DGr ${x.dgr}</small></td>`; }).join('')}<td></td></tr>`).join('');
    const rows = d.gruppen.filter(g => this.dgr.has(g.g)).map(g => `<tr class="pp-g"><td colspan="9">Dienstgruppe ${g.g} <span>${g.leute.length} Personen</span></td></tr>` + g.leute.map(b => `<tr><td class="pp-nm"><span class="pp-pa">${kurz(b.name)}</span><div><b>${esc(b.name)}</b><small>${esc(b.dg)}${b.fkt === 'DGL' ? ' · DGL' : ''}</small></div></td>${b.tage.map((t, i) => `<td class="${d.tage[i].heute ? 'heute' : ''}">${zelle(b, t, i)}</td>`).join('')}<td class="pp-num ${b.frei >= 4 ? 'hot' : ''}">${b.frei}</td></tr>`).join('')).join('');
    const bar = `<div class="pp-bar"><span class="pp-btn" data-a="woche" data-v="-1" style="transform:scaleX(-1)">${I('chev', 14, '#1d2833')}</span><b>KW ${d.kw} · ${esc(d.tage[0].d)} – ${esc(d.tage[6].d)}</b><span class="pp-btn" data-a="woche" data-v="1">${I('chev', 14, '#1d2833')}</span><span class="pp-btn" data-a="woche" data-v="0">Heute</span><span class="pp-sep"></span>${['A', 'B', 'C', 'D', 'E'].map(g => `<span class="pp-fc ${this.dgr.has(g) ? 'on' : ''}" data-a="dgr" data-v="${g}">DGr ${g}</span>`).join('')}<span class="pp-sep"></span>
      <span class="pp-leg"><span class="pp-c f">F</span>Früh <span class="pp-c s">S</span>Spät <span class="pp-c n">N</span>Nacht <span class="pp-c k">K</span>krank <span class="pp-c u">U</span>Urlaub <span class="pp-c g">G</span>Gericht <span class="pp-c fb">FB</span>Fortb.</span><span class="pp-btn p" style="margin-left:auto" data-a="neuAbw">${I('plus', 14, '#fff')} Abwesenheit eintragen</span></div>`;
    return `${bar}<div class="pp-body"><div class="pp-grid" data-s="grid"><table><tr><th class="pp-nm">Beamtin / Beamter</th>${d.tage.map(t => `<th class="${t.heute ? 'heute' : ''}">${t.wt} ${t.d}${t.feiertag ? `<br><small style="color:#c4314b">${esc(t.feiertag)}</small>` : ''}</th>`).join('')}<th>aus Frei<br>geholt</th></tr>${cov}${rows}</table></div>${this.seiteHtml()}</div>`;
  }
  seiteHtml() {
    const x = this.d.detail;
    if (!x) return `<div class="pp-side"><div class="pp-sh"><div><small>Schicht</small><b>Keine ausgewählt</b></div></div><div class="pp-why"><div>Klicken Sie in der Zeile „Besetzung“ auf eine Schicht, um Lücken zu sehen und Ersatz anzufragen.</div><div>Krankmeldungen, Urlaub und Gerichtstermine tragen Sie selbst ein. Was nicht im PEP steht, sieht die Dienstgruppe nicht.</div></div></div>`;
    const t = this.d.tage.find(y => y.t === x.tag) || { wt: '', d: '' };
    const knapp = x.ist < x.min;
    return `<div class="pp-side"><div class="pp-sh"><div><small>${knapp ? 'Lücke' : 'Schicht'}</small><b>${esc(x.name)} ${esc(t.wt)} ${esc(t.d)} · DGr ${x.dgr}</b></div><span class="pp-badge" style="${knapp ? '' : 'background:#dff6dd;color:#0e7a0d'}">${x.ist} von ${x.soll}</span></div>
      <div class="pp-why">${x.fehlen.map(f => `<div>${I('err', 15, '#c4314b', 1.6)} ${esc(f.name)}: ${esc(f.art)}</div>`).join('')}${x.leute.filter(l => l.zu).map(l => `<div>${I('check', 15, '#0e7a0d', 1.8)} ${esc(l.name)} (Zusatzdienst)</div>`).join('')}${!x.fehlen.length && !x.leute.some(l => l.zu) ? '<div>Keine Ausfälle eingetragen.</div>' : ''}<div style="color:#5b6b78">Mindeststärke ${x.min}, Soll ${x.soll}.</div></div>
      ${x.vergangen ? '<div class="pp-why"><div>Die Schicht hat schon begonnen oder ist vorbei.</div></div>' : `<div class="pp-st">Mögliche Besetzung <span>freie Kolleginnen und Kollegen</span></div>
      <div style="overflow:auto;flex:1">${x.kand.map(k => `<div class="pp-k"><div class="pp-kt"><span class="pp-pa sm">${kurz(k.name)}</span><div><b>${esc(k.name)}</b><small>DGr ${k.dgr} · ${esc(k.dg)}</small></div><span class="pp-kn ${k.frei >= 4 ? 'er' : k.frei >= 2 ? 'wa' : 'ok'}" title="aus Frei geholt">${k.frei}×</span></div>
        <div class="pp-kh ${!k.ruhe ? 'er' : k.hinweise.length ? 'wa' : 'ok'}">${!k.ruhe ? I('err', 13, '#c4314b', 1.6) : k.hinweise.length ? I('warn', 13, '#9a6200', 1.6) : I('check', 13, '#0e7a0d', 2)} ${esc(k.hinweise.join(' · ') || 'keine Bedenken')}${k.abgelehnt ? ' · hat schon abgesagt' : ''}</div>
        <div style="display:flex;gap:6px;margin-top:6px">${k.anfrage ? '<span style="font-size:12px;color:#5b6b78">Anfrage läuft …</span>' : `<span class="pp-btn" data-a="anfragen" data-v="${k.id}">${I('send', 13)} Per Teams anfragen</span>`}<span class="pp-btn" data-a="anordnen" data-v="${k.id}">Anordnen …</span></div></div>`).join('') || '<div class="pp-why"><div>Niemand frei.</div></div>'}</div>`}
      ${x.anfragen.length ? `<div class="pp-st">Anfragen</div><div class="pp-why">${x.anfragen.map(a => `<div>${esc(a.name)}: ${esc(a.status)}</div>`).join('')}</div>` : ''}</div>`;
  }
  abwHtml() {
    const d = this.d;
    return `<div class="pp-bar"><b>Abwesenheiten (letzte 7 Tage und nächste 60 Tage)</b><span class="pp-btn p" style="margin-left:auto" data-a="neuAbw">${I('plus', 14, '#fff')} Abwesenheit eintragen</span></div>
     <div class="pp-body" style="display:block;overflow:auto;padding:0 16px 16px"><table class="pp-tab"><tr><th>Name</th><th>Art</th><th>von</th><th>bis</th><th></th></tr>${d.abw.map(a => `<tr><td>${esc(a.name)}</td><td><span class="pp-c ${ABW_KL[Object.keys(ABW_KL).find(k => d.abwArten.find(x => x.k === k && x.kurz === a.kurz))] || 'u'}">${esc(a.kurz)}</span> ${esc(a.art)}</td><td>${esc(a.von)}</td><td>${esc(a.bis)}</td><td><span class="pp-btn" data-a="austragen" data-v="${a.id}">${I('x', 12)} löschen</span></td></tr>`).join('') || '<tr><td colspan="5">Keine Einträge.</td></tr>'}</table></div>`;
  }
  gerechtHtml() {
    const l = this.d.liste;
    return `<div class="pp-bar"><b>Gerechtigkeitsliste</b><span style="color:#5b6b78;font-size:12.5px">Wie oft wurde jemand aus dem Frei geholt? Wer oben steht, ist zuletzt dran.</span></div>
     <div class="pp-body" style="display:block;overflow:auto;padding:0 16px 16px"><table class="pp-tab"><tr><th>Name</th><th>DGr</th><th>aus Frei geholt</th><th>Mehrarbeit (Std.)</th></tr>${l.map(b => `<tr><td>${esc(b.name)}</td><td>${b.dgr}</td><td class="${b.frei >= 4 ? 'hot' : ''}"><div style="display:flex;align-items:center;gap:8px"><div style="width:${b.frei * 18 + 4}px;height:10px;border-radius:5px;background:${b.frei >= 4 ? '#c4314b' : b.frei >= 2 ? '#d29200' : '#0e7a0d'}"></div>${b.frei}</div></td><td>${Math.round(b.ueber)}</td></tr>`).join('')}</table></div>`;
  }
  // ---------- Aktionen
  a_seite(v) { this.seite = v; this.edge && this.edge.leiste(); this.aktualisieren(); }
  a_woche(v) { const n = +v; this.woche = n === 0 ? null : (this.woche || this.d.start) + n * 7 * 1440; this.sel = null; this.aktualisieren(); }
  a_dgr(g) { this.dgr.has(g) ? this.dgr.delete(g) : this.dgr.add(g); this.zeichne(this.html()); }
  a_schicht(v) { const [t, s] = v.split('|'); this.sel = { tag: +t, schicht: s }; this.aktualisieren(); }
  async a_anfragen(b) { await this.aktion('pep_anfragen', { b, tag: this.sel.tag, schicht: this.sel.schicht }); this.aktualisieren(); }
  async a_anordnen(b) {
    const r = await this.shell.dialog({ titel: 'Dienst anordnen', html: '<p>Eine Anordnung gegen den Willen belastet die Stimmung. Häufige Anordnungen prüft der Personalrat.</p><label>Begründung (geht an die Person)</label><textarea name="grund" rows="3" placeholder="z. B. Mindeststärke Nachtdienst nicht erreicht, keine Freiwilligen"></textarea>', knoepfe: [['Anordnen', 'pri'], ['Abbrechen']] });
    if (r.knopf !== 0) return; await this.aktion('pep_anordnen', { b, tag: this.sel.tag, schicht: this.sel.schicht, grund: r.werte.grund }); this.aktualisieren();
  }
  async a_austragen(id) { await this.aktion('pep_austragen', { id: +id }); this.aktualisieren(); }
  async a_zuZelle(id) { const r = await this.shell.dialog({ titel: 'Zusatzdienst', html: '<p>Zusatzdienst wieder absagen? Die Person bekommt Bescheid.</p>', knoepfe: [['Absagen', 'pri'], ['Abbrechen']] }); if (r.knopf === 0) { await this.aktion('pep_zu_loeschen', { id: +id }); this.aktualisieren(); } }
  async a_abwZelle(id) { const a = this.d.abw.find(x => x.id === +id); const r = await this.shell.dialog({ titel: 'Abwesenheit', html: `<p>${a ? `${esc(a.name)}: ${esc(a.art)} vom ${esc(a.von)} bis ${esc(a.bis)}` : 'Eintrag'}</p>`, knoepfe: [['Löschen'], ['Schließen', 'pri']] }); if (r.knopf === 0) { await this.aktion('pep_austragen', { id: +id }); this.aktualisieren(); } }
  a_eintragenZelle(v) { const [b, t] = v.split('|'); this.a_neuAbw(null, null, null, { b, t: +t }); }
  async a_neuAbw(_v, _t, _e, vor = {}) {
    const d = this.d; const heute = isoVon(vor.t || d.heute);
    const r = await this.shell.dialog({ titel: 'Abwesenheit eintragen', breite: 520, html: `<label>Beamtin / Beamter</label><select name="b">${d.alle.map(b => `<option value="${b.id}" ${vor.b === b.id ? 'selected' : ''}>${esc(b.name)} (DGr ${b.dgr})</option>`).join('')}</select>
      <label>Art</label><select name="art">${d.abwArten.map(a => `<option value="${a.k}">${esc(a.name)}</option>`).join('')}</select>
      <div style="display:flex;gap:10px"><div style="flex:1"><label>von</label><input type="date" name="von" value="${heute}"></div><div style="flex:1"><label>bis einschließlich</label><input type="date" name="bis" value="${heute}"></div></div>
      <label>Notiz</label><input name="notiz" placeholder="z. B. AU bis Fr, laut Mail DGL">`, knoepfe: [['Eintragen', 'pri'], ['Abbrechen']] });
    if (r.knopf !== 0) return;
    await this.aktion('pep_eintragen', { b: r.werte.b, art: r.werte.art, von: zeitVon(r.werte.von), bis: zeitVon(r.werte.bis), notiz: r.werte.notiz }); this.aktualisieren();
  }
}
