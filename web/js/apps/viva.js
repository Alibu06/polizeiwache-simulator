// ViVA – Vorgangsbearbeitung (dunkles Fluent-Design): Vorgänge, Rückläufer, Internetwache, Fundbuch
import { App, esc, $, $$ } from '../lib.js';

const P = {
  plus: 'M8 3v10M3 8h10', save: 'M3 3h8l2 2v8H3zM5 3v4h5V3M5 13v-4h6v4', check: 'M3 8.5l3 3 7-7', search: 'M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM11 11l3 3',
  person: 'M8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 14c.6-2.8 2.8-4 5.5-4s4.9 1.2 5.5 4', doc: 'M4 1.5h5l3 3v10H4zM9 1.5v3h3M6 8h4M6 10.5h4', print: 'M4 6V2h8v4M4 12H2V6h12v6h-2M4 10h8v4H4z',
  send: 'M2 8l12-5-5 12-2-5z', folder: 'M1.5 4h5l1.5 1.5h6.5v8h-13z', warn: 'M8 2l6.5 11.5h-13zM8 6.5v3.5M8 12v.01', err: 'M8 14.5A6.5 6.5 0 1 0 8 1.5a6.5 6.5 0 0 0 0 13zM5.5 5.5l5 5M10.5 5.5l-5 5',
  home: 'M2 7.5L8 2l6 5.5V14H10V10H6v4H2z', box: 'M2 5l6-3 6 3v6l-6 3-6-3zM2 5l6 3 6-3M8 8v6', shield: 'M8 1.5l5.5 2v4.5c0 3.3-2.4 5.8-5.5 6.5C4.9 13.8 2.5 11.3 2.5 8V3.5z',
  edit: 'M2 14l1-4 8-8 3 3-8 8zM9.5 3.5l3 3', arrow: 'M3 8h10M9 4l4 4-4 4', list: 'M5 4h9M5 8h9M5 12h9M2 4h.01M2 8h.01M2 12h.01', swap: 'M3 5h9l-2.5-2.5M13 11H4l2.5 2.5',
  mail: 'M1.5 3.5h13v9h-13zM1.5 4l6.5 5 6.5-5', card: 'M1.5 4h13v8h-13zM1.5 6.5h13M4 10h3', info: 'M8 14.5A6.5 6.5 0 1 0 8 1.5a6.5 6.5 0 0 0 0 13zM8 7v4.5M8 4.8v.01',
};
const I = (n, s = 16, c = 'currentColor', w = 1.4) => `<svg width="${s}" height="${s}" viewBox="0 0 16 16" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" style="flex:none;display:inline-block;vertical-align:-3px">${(P[n] || '').split('M').filter(Boolean).map(d => `<path d="M${d}"/>`).join('')}</svg>`;
const STATUS = { entwurf: ['In Bearbeitung', 'a'], abgeschlossen: ['Abgegeben', ''], zurueck: ['Rückläufer', 'r'] };

export default class Viva extends App {
  constructor(shell, opt = {}) {
    super(shell); this.bereich = opt.bereich || 'vorgaenge'; this.id = opt.id ? +opt.id : null; this.offen = this.id ? [this.id] : []; this.eingangSel = null; this.fundSel = null;
    this.el.addEventListener('change', e => { if (e.target.dataset.f) this.speichernBald(); });
    this.el.addEventListener('input', e => { if (e.target.dataset.f) this.speichernBald(1500); });
  }
  oeffnen(opt) { if (opt.bereich) this.bereich = opt.bereich; if (opt.id) { this.id = +opt.id; this.bereich = 'vorgaenge'; if (!this.offen.includes(this.id)) this.offen.push(this.id); } this.aktualisieren(); }
  sigKey() { return ['viva']; }
  async aktualisieren() {
    await this.speichernJetzt();
    this.d = await (await fetch('/api/viva' + (this.id ? '?id=' + this.id : ''))).json();
    this.titelSetzen && this.titelSetzen('ViVA – Vorgangsbearbeitung · KPB Rhein-Sieg-Kreis');
    this.zeichne(this.html());
  }
  // ---------- Speichern der Formularfelder (gesammelt)
  speichernBald(ms = 300) { clearTimeout(this.tSp); this.tSp = setTimeout(() => this.speichernJetzt(), ms); }
  async speichernJetzt() {
    clearTimeout(this.tSp); const felder = $$('[data-f]', this.el); if (!felder.length || !this.d || !this.d.sel) return;
    const id = this.d.sel.id; if (this.d.sel.status === 'abgeschlossen') return;
    const f = {}; for (const x of felder) { if (x.dataset.f.startsWith('sache')) continue; f[x.dataset.f] = x.type === 'checkbox' ? x.checked : x.value; }
    f.sachen = $$('.vv-sache', this.el).map(r => ({ bez: $('[data-f="sache_bez"]', r).value, nummer: $('[data-f="sache_nr"]', r).value, wert: $('[data-f="sache_wert"]', r).value })).filter(s => s.bez || s.nummer || s.wert);
    const sig = JSON.stringify(f); if (sig === this.letzteSig) return; this.letzteSig = sig;
    await fetch('/api/aktion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ typ: 'viva_aendern', daten: { id, f } }) });
    this.gespeichert = this.shell.stand ? this.shell.stand.uhr : '';
  }
  html() {
    const d = this.d; const z = d.zaehler;
    const nav = [['h', 'Arbeitsbereich'], ['list', 'Meine Vorgänge', 'vorgaenge', z.offen], ['swap', 'Rückläufer', 'rueck', z.zurueck, 'er'], ['mail', 'Internetwache (Eingang)', 'eingang', z.eingang, 'wn'], ['box', 'Fundbuch', 'fund', z.fund], ['h', 'Recherche'], ['search', 'POLAS / INPOL', 'polas']];
    const navHtml = nav.map(n => n[0] === 'h' ? `<div class="vf-nh">${n[1]}</div>` : `<div class="vf-ni ${this.bereich === n[2] && !(n[2] === 'vorgaenge' && this.id) ? 'on' : ''}" data-a="bereich" data-v="${n[2]}">${I(n[0], 16, '#c8c8c8')}<span>${n[1]}</span>${n[3] ? `<span class="vf-bd ${n[4] || ''}">${n[3]}</span>` : ''}</div>`).join('');
    const tabs = this.offen.map(id => { const v = d.liste.find(x => x.id === id); if (!v) return ''; return `<span class="${this.id === id && this.bereich === 'vorgaenge' ? 'on' : ''}" data-a="tab" data-v="${id}"><i class="dot"></i>…${esc(v.nr.slice(7))} · ${esc(v.delikt || v.art)}<em data-a="tabzu" data-v="${id}">✕</em></span>`; }).join('');
    const cmd = [['plus', 'Neu', 'neu'], ['save', 'Speichern', 'speichern'], ['|'], ['check', 'Prüfen', 'pruefen'], ['print', 'Bescheinigung', 'bescheinigung'], ['|']].map(b => b[0] === '|' ? '<span class="vf-sep"></span>' : `<span class="vf-cb2" data-a="${b[2]}">${I(b[0], 16, '#d6d6d6')}${b[1]}</span>`).join('');
    const kannAbschluss = d.sel && d.sel.status !== 'abgeschlossen';
    let main = '', side = '';
    if (this.bereich === 'vorgaenge' && d.sel) [main, side] = this.vorgangHtml(d.sel);
    else if (this.bereich === 'eingang') [main, side] = this.eingangHtml();
    else if (this.bereich === 'fund') [main, side] = this.fundHtml();
    else if (this.bereich === 'polas') main = `<div class="vf-main"><div class="vf-card"><div class="vf-ch">POLAS / INPOL</div><div style="padding:0 16px 16px;color:#bdbdbd;font-size:13px">Personen- und Sachfahndung werden im Vorgang über „Sachfahndung (INPOL) anstoßen“ veranlasst. Eine freie Recherche ohne dienstlichen Anlass ist nicht zulässig und wird protokolliert.</div></div></div>`;
    else main = this.listeHtml(this.bereich === 'rueck');
    return `<div class="vf"><div class="vf-cmd">${cmd}<span class="vf-cb2 ${kannAbschluss ? 'pri' : ''}" data-a="abschliessen" style="${kannAbschluss ? '' : 'opacity:.45'}">${I('send', 16, '#fff', 1.8)}Abschließen und abgeben</span><span class="vf-sr">${I('search', 15, '#9d9d9d')}<span>Vorgang, Person, Kennzeichen …</span><kbd>Strg+K</kbd></span></div>
      ${d.gestoert ? `<div class="vf-ib" style="margin:8px 12px 0">${I('warn', 16, '#fce100', 1.6)}<div><b>Störung: Verbindung zum Anwendungsserver unterbrochen.</b> Erfassen ist eingeschränkt, Abschluss und Abgabe sind nicht möglich. Notverfahren: Vordruck auf Papier, später nacherfassen.</div></div>` : ''}
      <div class="vf-dt">${tabs || '<span style="opacity:.6">Kein Vorgang geöffnet</span>'}</div>
      <div class="vf-body"><div class="vf-nav">${navHtml}${d.tresen ? `<div class="vf-nh">Am Tresen</div><div class="vf-ni" data-a="tresenvorgang">${I('person', 16, '#ffcc00')}<span>${esc(d.tresen.titel)}</span></div>` : ''}</div>${main}${side ? `<div class="vf-side">${side}</div>` : ''}</div>
      <div class="vf-sb"><span><i class="dot ${d.gestoert ? '' : 'g'}" style="${d.gestoert ? 'background:#e0a030' : ''}"></i>${d.gestoert ? 'viva-app-03 · keine Verbindung' : 'viva-app-03 · verbunden'}</span><span>WA-SIE-02 · Wachtresen</span><span>${I('card', 13, '#cfcfcf')} Milovanovic, Aleksandar</span><span class="r">ViVA 26.4 · Mandant KPB Rhein-Sieg-Kreis</span></div></div>`;
  }
  listeHtml(nurRueck) {
    const l = this.d.liste.filter(v => !nurRueck || v.status === 'zurueck');
    return `<div class="vf-main"><div class="vf-card"><div class="vf-ch">${nurRueck ? 'Rückläufer (von sachbearbeitenden Stellen zurückgegeben)' : 'Meine Vorgänge'}</div>
      <table class="vv-t"><tr><th>Vorgangsnummer</th><th>Art / Delikt</th><th>Person</th><th>Angelegt</th><th>Abgabe</th><th>Status</th></tr>
      ${l.map(v => `<tr data-a="tab" data-v="${v.id}"><td>${esc(v.nr)}</td><td>${esc(v.delikt || v.art)}</td><td>${esc(v.name)}</td><td>${esc(v.angelegt)}</td><td>${esc(v.abgabe || '–')}</td><td><span class="vf-chip ${STATUS[v.status][1]}">${STATUS[v.status][0]}${v.rueck ? ' · ' + v.rueck + '× zurück' : ''}</span></td></tr>`).join('') || '<tr><td colspan="6" style="color:#9d9d9d">Keine Vorgänge.</td></tr>'}</table></div></div>`;
  }
  vorgangHtml(v) {
    const d = this.d; const f = v.f; const zu = v.status === 'abgeschlossen'; const dis = zu ? 'disabled' : '';
    const k = n => `v${v.id}_${n}`;
    const inp = (lab, feld, o = {}) => `<div class="vf-f ${o.w2 ? 'w2' : ''}"><label>${lab}${o.req ? ' <i>*</i>' : ''}</label>${o.ta ? `<textarea class="vv-in" rows="${o.rows || 5}" data-f="${feld}" data-k="${k(feld)}" ${dis} placeholder="${esc(o.ph || '')}">${esc(f[feld])}</textarea>` : o.sel ? `<select class="vv-in" data-f="${feld}" data-k="${k(feld)}" ${dis}><option value="">– bitte wählen –</option>${o.sel.map(x => `<option value="${x.k}" ${f[feld] === x.k ? 'selected' : ''}>${esc(x.name)}${x.par ? ' · ' + esc(x.par) : ''}</option>`).join('')}</select>` : `<input class="vv-in" data-f="${feld}" data-k="${k(feld)}" value="${esc(f[feld])}" ${dis} placeholder="${esc(o.ph || '')}">`}${(v.pruefung.find(p => p.feld === feld && p.s === 'f') || null) ? `<div class="vf-em">${I('err', 13, '#ff99a4')} ${esc(v.pruefung.find(p => p.feld === feld && p.s === 'f').text)}</div>` : ''}</div>`;
    const chk = (lab, feld) => `<label class="vf-cb ${f[feld] ? 'on' : ''}" style="cursor:pointer"><input type="checkbox" data-f="${feld}" data-k="${k(feld)}" ${f[feld] ? 'checked' : ''} ${dis} style="width:auto;margin-right:6px">${lab}</label>`;
    const sachen = (f.sachen.length ? f.sachen : []).concat([{ bez: '', nummer: '', wert: '' }]).slice(0, 6);
    const pers = v.personalien;
    const main = `<div class="vf-main"><div class="vf-head"><div><div class="vf-vn">${esc(v.nr)}</div><div class="vf-kb">${esc(v.art)}${f.delikt ? ' · ' + esc((d.delikte.find(x => x.k === f.delikt) || {}).name || '') : ''}${f.tatort ? ' · ' + esc(f.tatort) : ''}</div></div>
       <div class="vf-chips"><span class="vf-chip ${STATUS[v.status][1]}">${STATUS[v.status][0]}</span>${v.notverfahren ? '<span class="vf-chip r">Nacherfassung Notverfahren</span>' : ''}<span class="vf-chip">Aufnahme ${esc(v.angelegtText)} · Milovanovic</span>${v.bescheinigung ? '<span class="vf-chip">Bescheinigung gedruckt</span>' : ''}</div></div>
      ${v.rueck.filter(r => !r.erledigt).slice(-1).map(r => `<div class="vf-ib">${I('swap', 16, '#ff99a4', 1.6)}<div><b>Rückläufer vom ${esc(r.datum)} (${esc(r.vonName)}):</b><br>${r.punkte.map(p => '– ' + esc(p)).join('<br>')}</div></div>`).join('')}
      <div class="vf-card"><div class="vf-ch">Personen</div><div class="vf-grid"><div class="vf-f w2"><label>Anzeigende / geschädigte Person <i>*</i></label><div class="vf-in">${pers ? `${esc(pers.name)}, geb. ${esc(pers.geb)} · ${esc(pers.anschrift)}${pers.tel ? ` · ${esc(pers.tel)}` : ' · <span style="color:#fce100">keine Erreichbarkeit erfasst</span>'}` : '<span style="color:#ff99a4">Personalien nicht aufgenommen (am Tresen Ausweis zeigen lassen)</span>'}</div></div>
        ${inp('Tatverdächtige Person / Beschreibung', 'tv', { w2: 1, ph: 'unbekannt, oder Name / Beschreibung' })}${inp('Zeugen', 'zeugen', { w2: 1, ph: 'Name, Erreichbarkeit' })}</div></div>
      <div class="vf-card"><div class="vf-ch">Straftat</div><div class="vf-grid">${inp('Delikt', 'delikt', { req: 1, sel: d.delikte, w2: 1 })}${inp('Tatzeit', 'tatzeit', { req: 1, ph: 'z. B. 13.12.2026, 18:00 bis 14.12.2026, 07:00' })}${inp('Tatort', 'tatort', { req: 1, ph: 'Ort, Straße, Hausnummer' })}
        <div class="vf-f w2"><label>Maßnahmen</label><div class="vf-cbs">${chk('Sachfahndung (INPOL) angestoßen', 'fahndung')}${chk('Strafantrag unterschrieben', 'strafantrag')}</div></div></div></div>
      <div class="vf-card"><div class="vf-ch">Sachen und Schaden</div><div style="padding:0 16px 8px">${sachen.map((s, i) => `<div class="vv-sache"><input class="vv-in" data-f="sache_bez" data-k="${k('sb' + i)}" value="${esc(s.bez)}" placeholder="Bezeichnung (Marke, Modell, Farbe)" ${dis}><input class="vv-in" data-f="sache_nr" data-k="${k('sn' + i)}" value="${esc(s.nummer)}" placeholder="Rahmen-/Serien-Nr., IMEI, Kennzeichen, IBAN" ${dis}><input class="vv-in" data-f="sache_wert" data-k="${k('sw' + i)}" value="${esc(s.wert)}" placeholder="Wert €" ${dis}></div>`).join('')}</div>
        <div class="vf-grid">${inp('Schaden gesamt', 'schaden', { ph: 'z. B. 1.250 €' })}</div></div>
      <div class="vf-card"><div class="vf-ch">Sachverhalt <i>*</i></div><div style="padding:0 16px 16px">${inp('', 'sachverhalt', { ta: 1, rows: 7, w2: 1, ph: 'Tathergang in eigenen Worten: wer, was, wann, wo, wie, Schaden, Hinweise …' })}</div></div>
      <div class="vf-card"><div class="vf-ch">Abschluss</div><div class="vf-grid">${inp('Abgabe an', 'abgabe', { req: 1, sel: d.stellen })}</div></div></div>`;
    const side = `<div class="vf-sh">Prüfung <span>${v.pruefung.filter(p => p.s === 'f').length} Fehler · ${v.pruefung.filter(p => p.s === 'w').length} Hinweise</span></div>
      ${v.pruefung.map(p => `<div class="vf-pi">${I(p.s === 'f' ? 'err' : 'warn', 16, p.s === 'f' ? '#ff99a4' : '#fce100', 1.6)}<div><div>${esc(p.text)}</div></div></div>`).join('') || `<div class="vf-pi">${I('check', 16, '#6ccb5f', 1.8)}<div>Keine Fehler gefunden. ViVA prüft nur Pflichtfelder, nicht, ob es stimmt.</div></div>`}
      <div class="vf-sh" style="margin-top:14px">${v.notizen.length && v.notizen[0].k === 'text' ? 'Internetanzeige' : 'Aus dem Gespräch'}</div>
      ${v.notizen.map(n => `<div class="vf-hit"><b>${esc(n.label)}</b><br>${esc(n.text)}</div>`).join('') || '<div class="vf-hit" style="color:#9d9d9d">Noch nichts erfragt.</div>'}
      <div style="flex:1"></div><div class="vf-ls">${I('save', 14, '#9d9d9d')} ${zu ? 'Abgegeben, schreibgeschützt' : this.gespeichert ? 'Zuletzt gespeichert ' + this.gespeichert : 'Änderungen werden automatisch gespeichert'}</div>`;
    return [main, side];
  }
  eingangHtml() {
    const l = this.d.eingang; const e = l.find(x => x.id === this.eingangSel) || l.find(x => x.status === 'neu') || l[0];
    if (e) this.eingangSel = e.id;
    const main = `<div class="vf-main"><div class="vf-card"><div class="vf-ch">Internetwache · Eingang</div><table class="vv-t"><tr><th>Eingang</th><th>Betreff</th><th>Absender</th><th>Status</th></tr>${l.map(x => `<tr class="${e && x.id === e.id ? 'sel' : ''}" data-a="eingangsel" data-v="${x.id}"><td>${esc(x.z)}</td><td>${esc(x.titel)}</td><td>${esc(x.name)}</td><td><span class="vf-chip ${x.status === 'neu' ? 'a' : ''}">${esc(x.status)}${x.nachgefragt ? ' · nachgefragt' : ''}</span></td></tr>`).join('') || '<tr><td colspan="4" style="color:#9d9d9d">Kein Eingang.</td></tr>'}</table></div>
      ${e ? `<div class="vf-card"><div class="vf-ch">${esc(e.titel)} <span style="font-weight:400;color:#9d9d9d">· ${esc(e.name)} · ${esc(e.mail)}</span></div><div style="padding:0 16px 16px;white-space:pre-wrap;font-size:13.5px;line-height:1.5">${esc(e.text)}</div>
        ${e.status === 'neu' ? `<div style="padding:0 16px 16px;display:flex;flex-direction:column;gap:8px"><textarea class="vv-in" rows="3" data-k="eg_${e.id}" placeholder="Rückfrage an die Person (geht per Mail) oder Begründung für eine Ablehnung"></textarea><div style="display:flex;gap:8px"><button class="btn pri" data-a="eingangUebernehmen" data-v="${e.id}">Als Vorgang übernehmen</button><button class="btn" data-a="eingangNachfragen" data-v="${e.id}">Rückfrage senden</button><button class="btn warn" data-a="eingangAblehnen" data-v="${e.id}">Ablehnen (keine Straftat)</button></div></div>` : e.vorgang ? `<div style="padding:0 16px 16px"><button class="btn" data-a="tab" data-v="${e.vorgang}">Vorgang öffnen</button></div>` : ''}</div>` : ''}</div>`;
    return [main, `<div class="vf-sh">Hinweis</div><div class="vf-hit">Schriftliche Anzeigen sind oft lückenhaft. Was fehlt, fragen Sie per Mail nach, bevor Sie den Vorgang abgeben. Keine Straftat (z. B. Nachbarstreit ohne Tatbestand): ablehnen und begründen.</div>`];
  }
  fundHtml() {
    const l = this.d.fund;
    const main = `<div class="vf-main"><div class="vf-card"><div class="vf-ch">Fundbuch</div><table class="vv-t"><tr><th>Nr.</th><th>Sache</th><th>Fundort</th><th>Finder</th><th>Angenommen</th><th>Status</th></tr>${l.map(f => `<tr data-a="fundsel" data-v="${f.id}" class="${this.fundSel === f.id ? 'sel' : ''}"><td>${esc(f.nr)}</td><td>${esc(f.bez)}</td><td>${esc(f.fundort)}</td><td>${esc(f.finder)}${f.finderlohn ? ' · Finderlohn' : ''}</td><td>${esc(f.z)}</td><td><span class="vf-chip ${f.status === 'verwahrt' ? 'a' : ''}">${esc(f.status)}</span></td></tr>`).join('') || '<tr><td colspan="6" style="color:#9d9d9d">Keine Fundsachen.</td></tr>'}</table></div></div>`;
    const f = l.find(x => x.id === this.fundSel);
    const side = f ? `<div class="vf-sh">${esc(f.nr)}</div><div class="vf-hit">${esc(f.bez)}<br><small>${esc(f.fundort)}</small></div>${f.log.map(x => `<div class="vf-hit"><b>${esc(x.datum)}</b> ${esc(x.text)}</div>`).join('')}${f.status === 'verwahrt' ? `<div style="display:flex;flex-direction:column;gap:6px;margin-top:8px"><button class="btn" data-a="fundAktion" data-v="eigentuemer">Eigentümer ermitteln / benachrichtigen</button><button class="btn" data-a="fundAktion" data-v="ausgabe">An Eigentümer ausgeben</button><button class="btn" data-a="fundAktion" data-v="fundbuero">An Fundbüro der Stadt abgeben</button></div>` : ''}` : '<div class="vf-sh">Fundsache</div><div class="vf-hit" style="color:#9d9d9d">Eine Fundsache auswählen.</div>';
    return [main, side];
  }
  // ---------- Aktionen
  a_bereich(v) { this.bereich = v; if (v !== 'vorgaenge') this.id = null; else this.id = null; this.aktualisieren(); }
  a_tab(v) { this.speichernJetzt(); this.id = +v; this.bereich = 'vorgaenge'; if (!this.offen.includes(this.id)) this.offen.push(this.id); this.aktualisieren(); }
  a_tabzu(v, t, e) { e.stopPropagation(); this.offen = this.offen.filter(x => x !== +v); if (this.id === +v) this.id = this.offen[this.offen.length - 1] || null; this.aktualisieren(); }
  async a_neu() {
    const r = await this.shell.dialog({ titel: 'Neuer Vorgang', html: '<label>Vorgangsart</label><select name="art"><option>Strafanzeige</option><option>Ordnungswidrigkeit</option><option>Sonstiger Vorgang</option></select><p class="mu">Für eine Anzeige am Tresen den Vorgang besser direkt aus dem Gespräch anlegen, dann übernimmt ViVA die Person.</p>', knoepfe: [['Anlegen', 'pri'], ['Abbrechen']] });
    if (r.knopf !== 0) return; const x = await this.aktion('viva_neu', { art: r.werte.art }); if (x.id) this.a_tab(x.id);
  }
  async a_speichern() { this.letzteSig = null; await this.speichernJetzt(); this.aktualisieren(); }
  async a_pruefen() { await this.speichernJetzt(); this.aktualisieren(); }
  async a_bescheinigung() { if (!this.d.sel) return; await this.speichernJetzt(); await this.aktion('viva_bescheinigung', { id: this.d.sel.id }); this.aktualisieren(); }
  async a_abschliessen() {
    if (!this.d.sel || this.d.sel.status === 'abgeschlossen') return; await this.speichernJetzt();
    const r = await this.aktion('viva_abschliessen', { id: this.d.sel.id }); if (r.ok) this.aktualisieren();
  }
  async a_tresenvorgang() { const t = this.d.tresen; let id = t.vorgang; if (!id) { const r = await this.aktion('viva_neu', { besucher: t.id }); id = r.id; } if (id) this.a_tab(id); }
  a_eingangsel(v) { this.eingangSel = +v; this.zeichne(this.html()); }
  a_fundsel(v) { this.fundSel = +v; this.zeichne(this.html()); }
  async a_eingangUebernehmen(v) { const r = await this.aktion('viva_neu', { eingang: +v }); if (r.id) this.a_tab(r.id); }
  async a_eingangNachfragen(v) { const t = $(`[data-k="eg_${v}"]`, this.el).value.trim(); if (t.length < 10) return this.shell.hinweis('Bitte die Rückfrage ausformulieren.'); await this.aktion('viva_eingang_nachfragen', { id: +v, text: t }); this.aktualisieren(); }
  async a_eingangAblehnen(v) { const t = $(`[data-k="eg_${v}"]`, this.el).value.trim(); if (t.length < 20) return this.shell.hinweis('Bitte die Ablehnung kurz begründen (geht als Mail an die Person).'); await this.aktion('viva_eingang_ablehnen', { id: +v, grund: t }); this.aktualisieren(); }
  async a_fundAktion(v) {
    let daten = { id: this.fundSel, was: v };
    if (v === 'ausgabe') { const r = await this.shell.dialog({ titel: 'Fundsache ausgeben', html: '<label>An wen (Name laut Ausweis)?</label><input name="an"><label>Woran als Eigentümer erkannt?</label><input name="nachweis" placeholder="z. B. Ausweis in der Börse, Beschreibung, Kaufbeleg">', knoepfe: [['Ausgeben', 'pri'], ['Abbrechen']] }); if (r.knopf !== 0) return; daten = { ...daten, ...r.werte }; }
    await this.aktion('viva_fund_aktion', daten); this.aktualisieren();
  }
}
