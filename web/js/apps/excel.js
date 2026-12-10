// Excel: Arbeitsmappen mit Formeln, Sortieren/Filtern, Diagrammen und „Daten abrufen“ aus den Programmen der Wache
import { App, api, esc, $ } from '../lib.js';
import '../formel.js';
const F = globalThis.Formel;

const ZH = 22, KOPF = 22, RK = 46, STD_B = 90;
const FARBEN = ['#4e9bf5', '#f0883e', '#9aa0a6', '#f5c542', '#5b9bd5', '#70ad47', '#b07cd8', '#e06666'];
const GRUPPEN = {
  'Mathematik': ['SUMME', 'RUNDEN', 'ABRUNDEN', 'AUFRUNDEN', 'ABS', 'GANZZAHL', 'REST', 'PRODUKT', 'SUMMEWENN', 'SUMMEWENNS'],
  'Statistik': ['MITTELWERT', 'MEDIAN', 'MIN', 'MAX', 'ANZAHL', 'ANZAHL2', 'ANZAHLLEEREZELLEN', 'ZÄHLENWENN', 'ZÄHLENWENNS', 'MITTELWERTWENN', 'MITTELWERTWENNS'],
  'Logisch': ['WENN', 'WENNFEHLER', 'UND', 'ODER', 'NICHT'],
  'Text': ['VERKETTEN', 'LINKS', 'RECHTS', 'LÄNGE', 'GROSS', 'KLEIN', 'GLÄTTEN'],
  'Datum': ['HEUTE', 'DATUM', 'TAG', 'MONAT', 'JAHR'],
  'Nachschlagen': ['SVERWEIS'],
};
const HILFE = { SUMME: 'SUMME(Zahl1; [Zahl2]; …)', MITTELWERT: 'MITTELWERT(Zahl1; [Zahl2]; …)', 'ZÄHLENWENN': 'ZÄHLENWENN(Bereich; Suchkriterien)', 'ZÄHLENWENNS': 'ZÄHLENWENNS(Kriterienbereich1; Kriterien1; …)', SUMMEWENN: 'SUMMEWENN(Bereich; Suchkriterien; [Summe_Bereich])', SUMMEWENNS: 'SUMMEWENNS(Summe_Bereich; Kriterienbereich1; Kriterien1; …)', MITTELWERTWENN: 'MITTELWERTWENN(Bereich; Kriterien; [Mittelwert_Bereich])', MITTELWERTWENNS: 'MITTELWERTWENNS(Mittelwert_Bereich; Kriterienbereich1; Kriterien1; …)', WENN: 'WENN(Prüfung; [Dann_Wert]; [Sonst_Wert])', SVERWEIS: 'SVERWEIS(Suchkriterium; Matrix; Spaltenindex; [Bereich_Verweis])', RUNDEN: 'RUNDEN(Zahl; Anzahl_Stellen)', ANZAHL: 'ANZAHL(Wert1; [Wert2]; …)', ANZAHL2: 'ANZAHL2(Wert1; [Wert2]; …)', WENNFEHLER: 'WENNFEHLER(Wert; Wert_falls_Fehler)' };
const leereMappe = () => ({ blaetter: [{ name: 'Tabelle1', z: {}, fmt: {}, fett: {}, breite: {}, filter: null, dia: [] }] });

export default class Excel extends App {
  constructor(shell, opt) {
    super(shell);
    this.tab = 'start'; this.backstage = true; this.d = null; this.b = 0; this.sel = { c: 0, r: 0, c2: 0, r2: 0 }; this.edit = null; this.undo = []; this.redo = []; this.status = '';
    this.el.tabIndex = -1;
    this.el.addEventListener('mousedown', e => this.maus(e));
    window.addEventListener('mousemove', this._mm = e => this.mausBewegt(e));
    window.addEventListener('mouseup', this._mu = e => this.mausLos(e));
    this.el.addEventListener('dblclick', e => this.doppel(e));
    this.el.addEventListener('copy', e => this.kopieren(e));
    this.el.addEventListener('cut', e => { this.kopieren(e); this.ausschneiden = true; });
    this.el.addEventListener('paste', e => this.einfuegen(e));
    this.el.addEventListener('scroll', e => { if (e.target.classList && e.target.classList.contains('xe-grid')) this.raster(); }, true);
    this.ladeListe().then(() => { if (opt) this.oeffnen(opt); else this.render(); });
  }
  sigKey() { return 'excel'; }
  async aktualisieren() { if (this.backstage) { await this.ladeListe(); this.render(); } }
  async ladeListe() { const r = await api.get('/api/xl'); this.dateien = r.dateien || []; Formel.heute = null; }
  async oeffnen(opt) {
    if (opt && opt.id) return this.dateiOeffnen(opt.id);
    if (opt && opt.anhang) { const d = await api.get('/api/xl/anhang', opt.anhang); if (d.fehler) return this.shell.hinweis(d.fehler); this.setze({ id: null, name: d.name.replace(/\.xlsx$/i, ''), blaetter: d.blaetter }, true); return; }
    if (opt && opt.neu) return this.neueMappe();
    this.render();
  }
  async dateiOeffnen(id) { const d = await api.get('/api/xl/datei', { id }); if (d.fehler) return this.shell.hinweis(d.fehler); this.setze(d, false); }
  neueMappe() { let n = 1; while ((this.dateien || []).some(d => d.name === 'Mappe' + n)) n++; this.setze({ id: null, name: 'Mappe' + n, ...leereMappe() }, false); }
  setze(d, nurLesen) {
    for (const b of d.blaetter) { b.z = b.z || {}; b.fmt = b.fmt || {}; b.fett = b.fett || {}; b.breite = b.breite || {}; b.dia = b.dia || []; }
    this.d = d; this.nurLesen = nurLesen; this.b = 0; this.backstage = false; this.sel = { c: 0, r: 0, c2: 0, r2: 0 }; this.edit = null; this.undo = []; this.redo = []; this.diaSel = null;
    this.M = new F.Mappe(this.d); this.status = nurLesen ? '' : (d.id ? 'Gespeichert' : '');
    this.render(); setTimeout(() => this.fokus(), 0);
  }
  get bl() { return this.d.blaetter[this.b]; }
  fokus() { const g = $('.xe-grid', this.el); if (g) g.focus({ preventScroll: true }); }

  // ---------- Speichern (automatisch, wie OneDrive-AutoSpeichern)
  geaendert() {
    this.M.geaendert(); if (this.nurLesen) return;
    this.status = 'Wird gespeichert …'; this.kopf();
    clearTimeout(this._sp); this._sp = setTimeout(() => this.speichern(), 700);
  }
  async speichern() {
    const r = await api.aktion('xl_speichern', { id: this.d.id, name: this.d.name, blaetter: this.d.blaetter.map(b => ({ name: b.name, z: b.z, fmt: b.fmt, fett: b.fett, breite: b.breite, filter: b.filter, dia: b.dia })) });
    if (r.fehler) { this.status = 'Nicht gespeichert'; this.shell.hinweis(r.fehler); } else { this.d.id = r.id; this.status = 'Gespeichert'; }
    this.kopf();
  }
  merke() { this.undo.push(JSON.stringify(this.d.blaetter)); if (this.undo.length > 60) this.undo.shift(); this.redo = []; }
  rueck(von, nach) { if (!von.length) return; nach.push(JSON.stringify(this.d.blaetter)); this.d.blaetter = JSON.parse(von.pop()); this.M = new F.Mappe(this.d); if (this.b >= this.d.blaetter.length) this.b = 0; this.geaendert(); this.render(); }

  // ---------- Geometrie
  breite(c) { return +(this.bl.breite[c] || STD_B); }
  maxZeile() { return this.M.maxZeile(this.b); }
  maxSpalte() { let m = -1; for (const k of Object.keys(this.bl.z)) { const a = F.adr(k); if (a && a.c > m) m = a.c; } return m; }
  versteckt() { // Zeilen, die der Filter ausblendet
    const f = this.bl.filter; const out = new Set(); if (!f || !f.aus) return out;
    for (let r = f.r1 + 1; r <= f.r2; r++) for (const [c, werte] of Object.entries(f.aus)) { if (!werte || !werte.length) continue; const t = F.anzeige(this.M.wert(this.b, +c, r), this.M.format(this.b, +c, r)); if (werte.includes(t)) { out.add(r); break; } }
    return out;
  }
  zeilenListe() { const n = Math.max(this.maxZeile() + 60, 120); const v = this.versteckt(); const l = []; for (let r = 0; r < n; r++) if (!v.has(r)) l.push(r); return l; }
  spaltenAnz() { return Math.max(this.maxSpalte() + 6, 26); }
  xVon(c) { let x = RK; for (let i = 0; i < c; i++) x += this.breite(i); return x; }
  yVon(r) { const i = this._zl ? this._zl.indexOf(r) : r; return KOPF + Math.max(0, i) * ZH; }
  bereich() { const s = this.sel; return { c1: Math.min(s.c, s.c2), c2: Math.max(s.c, s.c2), r1: Math.min(s.r, s.r2), r2: Math.max(s.r, s.r2) }; }
  bereichName(b = this.bereich()) { return b.c1 === b.c2 && b.r1 === b.r2 ? F.name(b.c1, b.r1) : F.name(b.c1, b.r1) + ':' + F.name(b.c2, b.r2); }

  // ---------- Zeichnen
  render() {
    if (this.backstage || !this.d) return this.zeichneBackstage();
    this.titelSetzen && this.titelSetzen(`${this.d.name}.xlsx - Excel`);
    this.zeichne(`<div class="xe">
      <div class="xe-kopf"></div>
      <div class="xe-tabs">${[['datei', 'Datei'], ['start', 'Start'], ['einfuegen', 'Einfügen'], ['formeln', 'Formeln'], ['daten', 'Daten'], ['ansicht', 'Ansicht']].map(([k, t]) => `<span class="${k === 'datei' ? 'dt' : ''} ${this.tab === k ? 'on' : ''}" data-a="reiter" data-v="${k}">${t}</span>`).join('')}</div>
      <div class="xe-rib">${this.band()}</div>
      ${this.nurLesen ? `<div class="xe-gesch"><b>GESCHÜTZTE ANSICHT</b> Diese Datei ist ein Anhang aus Outlook und schreibgeschützt.<span class="b" data-a="kopie">Als eigene Datei speichern</span></div>` : ''}
      <div class="xe-fx"><input class="nb" data-k="nb" value="${this.bereichName()}"><span class="ic">✕</span><span class="ic">✓</span><span class="ic fxi">fx</span><input class="fxin" data-k="fxin" autocomplete="off" spellcheck="false"></div>
      <div class="xe-grid" tabindex="0"><div class="xe-in"></div></div>
      <div class="xe-blaetter"><span class="pf">◀</span><span class="pf">▶</span>${this.d.blaetter.map((b, i) => `<span class="bt ${i === this.b ? 'on' : ''}" data-a="blatt" data-v="${i}">${esc(b.name)}</span>`).join('')}${this.nurLesen ? '' : '<span class="plus" data-a="blattNeu" title="Neues Blatt">⊕</span>'}</div>
      <div class="xe-status"><span>Bereit</span><span class="fi"></span><span class="sum"></span><span class="zoom">▦ ▣ ▤ &nbsp; — ——●—— + 100 %</span></div>
      <div class="xe-pop"></div>
    </div>`);
    this.kopf(); this.raster(); this.fxSetzen();
  }
  kopf() { const k = $('.xe-kopf', this.el); if (!k) return; k.innerHTML = `<span class="lg">X</span><span class="as">AutoSpeichern <i class="${this.nurLesen ? '' : 'an'}"></i></span><span class="nm">${esc(this.d.name)}.xlsx${this.status ? ' · ' + esc(this.status) : ''}</span>`; }
  band() {
    const g = (titel, inhalt) => `<div class="g"><div class="gi">${inhalt}</div><div class="gt">${titel}</div></div>`;
    const gr = (a, ic, t, v = '') => `<span class="gb" data-a="${a}" data-v="${v}"><i>${ic}</i>${t}</span>`;
    const kl = (a, t, v = '') => `<span class="kb" data-a="${a}" data-v="${v}">${t}</span>`;
    const b = this.bereich(); const fmt = this.bl.fmt[F.name(b.c1, b.r1)] || 'std';
    if (this.tab === 'start') return g('Zwischenablage', gr('paste', '📋', 'Einfügen') + `<div class="col">${kl('cut', '✂ Ausschneiden')}${kl('copy', '⧉ Kopieren')}</div>`)
      + g('Schriftart', `<div class="col"><span class="dd">Aptos Narrow ▾</span><span class="row">${kl('fett', '<b>F</b>')}<span class="kb"><i>K</i></span><span class="kb"><u>U</u></span></span></div>`)
      + g('Ausrichtung', `<div class="col">${kl('', '≡ ≡ ≡')}${kl('', '↵ Textumbruch')}</div>`)
      + g('Zahl', `<div class="col"><select class="dd" data-k="zfmt" data-neu>${[['std', 'Standard'], ['dez2', 'Zahl'], ['ganz', 'Ganzzahl'], ['pct', 'Prozent'], ['datum', 'Datum']].map(([k, t]) => `<option value="${k}" ${k === fmt ? 'selected' : ''}>${t}</option>`).join('')}</select><span class="row">${kl('format', '%', 'pct')}${kl('format', '000', 'dez2')}${kl('format', ',0', 'dez1')}</span></div>`)
      + g('Zellen', `<div class="col">${kl('zeileEin', '⊕ Zeile einfügen')}${kl('zeileWeg', '⊖ Zeile löschen')}</div>`)
      + g('Bearbeiten', `<div class="col">${kl('autosumme', 'Σ AutoSumme')}${kl('fuellen', '↓ Ausfüllen')}${kl('leeren', '⌫ Löschen')}</div>` + gr('sortMenue', '⇅', 'Sortieren und<br>Filtern'));
    if (this.tab === 'einfuegen') return g('Tabellen', gr('', '▦', 'PivotTable') + gr('filter', '▤', 'Tabelle'))
      + g('Diagramme', gr('diagramm', '📊', 'Säule', 'saeule') + gr('diagramm', '▤', 'Balken', 'balken') + gr('diagramm', '📈', 'Linie', 'linie') + gr('diagramm', '◕', 'Kreis', 'kreis'))
      + `<div class="hinweis">Markieren Sie zuerst die Daten (erste Spalte = Beschriftungen, erste Zeile = Reihennamen).</div>`;
    if (this.tab === 'formeln') return g('Funktionsbibliothek', gr('fnListe', 'fx', 'Funktion<br>einfügen', 'alle') + gr('autosumme', 'Σ', 'AutoSumme') + Object.keys(GRUPPEN).map(k => gr('fnListe', k === 'Mathematik' ? 'θ' : k === 'Statistik' ? '📈' : k === 'Logisch' ? '?' : k === 'Text' ? 'A' : k === 'Datum' ? '📅' : '🔍', k, k)).join(''))
      + g('Formelüberwachung', gr('formelnZeigen', '⨍', 'Formeln<br>anzeigen'));
    if (this.tab === 'daten') return g('Daten abrufen und transformieren', gr('navigator', '⇩', 'Daten<br>abrufen') + `<div class="col">${kl('navigator', 'Aus Wachprogrammen')}${kl('', 'Aus Text/CSV')}${kl('', 'Aus Tabelle/Bereich')}</div>`)
      + g('Sortieren und Filtern', gr('sort', '↑A', 'A–Z', 'auf') + gr('sort', '↓Z', 'Z–A', 'ab') + gr('filter', '▼', 'Filtern') + gr('filterWeg', '⊘', 'Löschen'))
      + g('Datentools', gr('duplikate', '⊟', 'Duplikate<br>entfernen'));
    if (this.tab === 'ansicht') return g('Anzeigen', `<div class="col">${kl('', '☑ Gitternetzlinien')}${kl('', '☑ Überschriften')}${kl('formelnZeigen', (this.zeigeFormeln ? '☑' : '☐') + ' Formeln')}</div>`);
    return '';
  }
  zeichneBackstage() {
    this.titelSetzen && this.titelSetzen('Excel');
    const l = this.dateien || [];
    this.zeichne(`<div class="xe-bs"><div class="nav"><div class="z" data-a="zurueck">${this.d ? '⟵' : ''}</div><div class="h on">⌂ Start</div><div class="h" data-a="neu">🗋 Neu</div><div class="h">📂 Öffnen</div>${this.d && !this.nurLesen ? '<div class="h" data-a="umbenennen">✎ Umbenennen</div>' : ''}${this.d && this.d.id ? '<div class="h" data-a="dateiWeg">🗑 Löschen</div>' : ''}</div>
      <div class="main"><h2>Guten Abend</h2><div class="neu"><div class="kachel" data-a="neu"><div class="blank"></div>Leere Arbeitsmappe</div></div>
      <h3>Zuletzt verwendet</h3><div class="liste" data-s="bs"><div class="kz"><span>Name</span><span>Geändert</span></div>${l.length ? l.map(d => `<div class="zl" data-a="oeffne" data-v="${d.id}"><span><b class="xi">X</b>${esc(d.name)}.xlsx<small>OneDrive – Polizei NRW › Dokumente</small></span><span>${esc(d.geaendertText)}</span></div>`).join('') : '<div class="leer">Noch keine Arbeitsmappen. Legen Sie eine leere Arbeitsmappe an und holen Sie sich Daten über Daten › Daten abrufen.</div>'}</div></div></div>`);
  }
  fxSetzen() {
    const fx = $('[data-k="fxin"]', this.el); const nb = $('[data-k="nb"]', this.el); if (!fx) return;
    if (nb && document.activeElement !== nb) nb.value = this.bereichName();
    if (this.edit) { if (document.activeElement !== fx) fx.value = this.edit.text; return; }
    const r = this.bl.z[F.name(this.sel.c, this.sel.r)]; fx.value = r == null ? '' : typeof r === 'number' ? F.anzeige(r) : String(r);
    this.statusLeiste();
  }
  statusLeiste() {
    const s = $('.xe-status .sum', this.el); const fi = $('.xe-status .fi', this.el); if (!s) return;
    const b = this.bereich(); let n = 0, z = 0, sum = 0;
    if ((b.r2 - b.r1 + 1) * (b.c2 - b.c1 + 1) > 1 && (b.r2 - b.r1 + 1) * (b.c2 - b.c1 + 1) < 50000) for (let r = b.r1; r <= Math.min(b.r2, this.maxZeile()); r++) for (let c = b.c1; c <= b.c2; c++) { const v = this.M.wert(this.b, c, r); if (v != null && v !== '') n++; if (typeof v === 'number') { z++; sum += v; } }
    s.textContent = n > 1 ? (z ? `Mittelwert: ${F.anzeige(Math.round(sum / z * 1e4) / 1e4)}   Anzahl: ${n}   Summe: ${F.anzeige(sum)}` : `Anzahl: ${n}`) : '';
    const f = this.bl.filter; fi.textContent = f && f.aus && Object.values(f.aus).some(x => x && x.length) ? `${(f.r2 - f.r1) - this.versteckt().size} von ${f.r2 - f.r1} Datensätzen gefunden` : '';
  }

  // Raster: nur sichtbare Zeilen werden gezeichnet
  raster() {
    const g = $('.xe-grid', this.el); const inn = $('.xe-in', this.el); if (!g || !inn) return;
    const zl = this._zl = this.zeilenListe(); const nc = this.spaltenAnz();
    const hoehe = KOPF + zl.length * ZH; let breite = RK; for (let c = 0; c < nc; c++) breite += this.breite(c);
    const von = Math.max(0, Math.floor((g.scrollTop) / ZH) - 4), bis = Math.min(zl.length, von + Math.ceil(g.clientHeight / ZH) + 10);
    const b = this.bereich(); const f = this.bl.filter; const ver = new Set(zl.length < this._zlAlle ? [] : []);
    void ver;
    let h = `<table style="width:${breite}px"><colgroup><col style="width:${RK}px">${Array.from({ length: nc }, (_, c) => `<col style="width:${this.breite(c)}px">`).join('')}</colgroup>`;
    h += `<thead><tr><th class="ecke"></th>${Array.from({ length: nc }, (_, c) => `<th class="sk ${c >= b.c1 && c <= b.c2 ? 'hl' : ''}" data-sp="${c}">${F.BUCH(c)}<i class="rs" data-rs="${c}"></i></th>`).join('')}</tr></thead><tbody>`;
    if (von > 0) h += `<tr style="height:${von * ZH}px"><td colspan="${nc + 1}" class="sp"></td></tr>`;
    for (let i = von; i < bis; i++) {
      const r = zl[i];
      h += `<tr><th class="zk ${r >= b.r1 && r <= b.r2 ? 'hl' : ''} ${this.bl.filter && zl[i + 1] !== r + 1 && i + 1 < zl.length && r >= f.r1 && r < f.r2 ? 'gef' : ''}" data-zk="${r}">${r + 1}</th>`;
      for (let c = 0; c < nc; c++) {
        const n = F.name(c, r); const roh = this.bl.z[n];
        const imSel = r >= b.r1 && r <= b.r2 && c >= b.c1 && c <= b.c2; const akt = r === this.sel.r && c === this.sel.c;
        let inhalt = '', kl = '';
        if (this.edit && this.edit.c === c && this.edit.r === r) { inhalt = `<input class="xe-ed" data-k="ed" value="${esc(this.edit.text)}" spellcheck="false" autocomplete="off">`; kl = 'ed'; }
        else if (roh != null && roh !== '') {
          if (this.zeigeFormeln && typeof roh === 'string' && roh[0] === '=') inhalt = esc(roh);
          else { const v = this.M.wert(this.b, c, r); inhalt = esc(F.anzeige(v, this.M.format(this.b, c, r))); kl = typeof v === 'number' ? 'n' : F.istF(v) ? 'err' : typeof v === 'boolean' ? 'bo' : ''; }
        }
        if (this.bl.fett[n]) kl += ' f';
        const fk = f && r === f.r1 && c >= f.c1 && c <= f.c2 ? `<i class="fp ${f.aus && f.aus[c] && f.aus[c].length ? 'akt' : ''}" data-fp="${c}">${f.aus && f.aus[c] && f.aus[c].length ? '⏷' : '▾'}</i>` : '';
        h += `<td class="${kl}${imSel ? ' s' : ''}${akt ? ' a' : ''}" data-z="${c},${r}">${inhalt}${fk}</td>`;
      }
      h += '</tr>';
    }
    if (bis < zl.length) h += `<tr style="height:${(zl.length - bis) * ZH}px"><td colspan="${nc + 1}" class="sp"></td></tr>`;
    h += '</tbody></table>';
    // Auswahlrahmen + Ausfüllkästchen
    if (!this.edit) {
      const x1 = this.xVon(b.c1), x2 = this.xVon(b.c2 + 1), y1 = this.yVon(b.r1), y2 = this.yVon(b.r2) + ZH;
      if (zl.includes(b.r1)) h += `<div class="xe-rahmen" style="left:${x1 - 1}px;top:${y1 - 1}px;width:${x2 - x1 - 1}px;height:${y2 - y1 - 1}px"></div>${this.nurLesen ? '' : `<div class="xe-griff" style="left:${x2 - 4}px;top:${y2 - 4}px"></div>`}`;
      if (this.fill) { const fb = this.fillBereich(); if (fb) { const a = this.xVon(fb.c1), bb = this.xVon(fb.c2 + 1), c = this.yVon(fb.r1), d = this.yVon(fb.r2) + ZH; h += `<div class="xe-fillr" style="left:${a - 1}px;top:${c - 1}px;width:${bb - a - 1}px;height:${d - c - 1}px"></div>`; } }
    }
    if (this.clip && this.clip.b === this.b && !this.clip.erledigt) { const cb = this.clip.ber; const a = this.xVon(cb.c1), bb = this.xVon(cb.c2 + 1), c = this.yVon(cb.r1), d = this.yVon(cb.r2) + ZH; h += `<div class="xe-ameisen" style="left:${a - 1}px;top:${c - 1}px;width:${bb - a - 1}px;height:${d - c - 1}px"></div>`; }
    h += this.bl.dia.map((d, i) => this.diagramm(d, i)).join('');
    inn.style.width = breite + 'px'; inn.style.height = hoehe + 'px';
    inn.innerHTML = h;
    const ed = $('.xe-ed', inn); if (ed && this.edit && this.edit.fokus !== 'fx') { if (document.activeElement !== ed) { ed.focus(); const p = this.edit.cursor != null ? this.edit.cursor : ed.value.length; ed.setSelectionRange(p, p); } }
    this.statusLeiste();
  }

  // ---------- Diagramme (SVG)
  diaDaten(d) {
    const B = /^([A-Z]+\d+):([A-Z]+\d+)$/.exec(d.ber || ''); if (!B) return null;
    const a = F.adr(B[1]), e = F.adr(B[2]); const kopfZeile = typeof this.M.wert(this.b, e.c, a.r) === 'string' || typeof this.M.wert(this.b, a.c + (e.c > a.c ? 1 : 0), a.r) === 'string';
    const ersteSpalteText = []; for (let r = a.r + (kopfZeile ? 1 : 0); r <= e.r; r++) ersteSpalteText.push(this.M.wert(this.b, a.c, r));
    const labelSpalte = e.c > a.c && ersteSpalteText.some(v => typeof v === 'string');
    const kats = [], reihen = [];
    for (let r = a.r + (kopfZeile ? 1 : 0); r <= e.r; r++) kats.push(labelSpalte ? F.anzeige(this.M.wert(this.b, a.c, r), this.M.format(this.b, a.c, r)) : String(r - a.r));
    for (let c = a.c + (labelSpalte ? 1 : 0); c <= e.c; c++) { const w = []; for (let r = a.r + (kopfZeile ? 1 : 0); r <= e.r; r++) { const v = this.M.wert(this.b, c, r); w.push(typeof v === 'number' ? v : 0); } reihen.push({ name: kopfZeile ? F.anzeige(this.M.wert(this.b, c, a.r)) : 'Reihe ' + (reihen.length + 1), w }); }
    return { kats, reihen };
  }
  diagramm(d, i) {
    const dd = this.diaDaten(d); const W = d.w || 480, H = d.h || 300; const sel = this.diaSel === i;
    let svg = '';
    if (dd && dd.kats.length) {
      const L = 44, R = 12, T = 44, U = 58; const iw = W - L - R, ih = H - T - U;
      if (d.typ === 'kreis') {
        const r0 = dd.reihen[0] || { w: [] }; const sum = r0.w.reduce((a, b) => a + Math.max(0, b), 0) || 1; let w0 = -Math.PI / 2; const cx = W / 2, cy = T + ih / 2 + 6, rr = Math.min(iw, ih) / 2;
        svg += r0.w.map((v, k) => { const w1 = w0 + Math.max(0, v) / sum * Math.PI * 2; const gr = w1 - w0 > Math.PI ? 1 : 0; const p = `M${cx},${cy} L${cx + rr * Math.cos(w0)},${cy + rr * Math.sin(w0)} A${rr},${rr} 0 ${gr} 1 ${cx + rr * Math.cos(w1)},${cy + rr * Math.sin(w1)} Z`; w0 = w1; return `<path d="${p}" fill="${FARBEN[k % FARBEN.length]}" stroke="#262626" stroke-width="1.5"/>`; }).join('');
        svg += `<g font-size="11" fill="#cfcfcf">${dd.kats.map((k, j) => `<rect x="${12 + (j % 4) * (W - 24) / 4}" y="${H - 40 + Math.floor(j / 4) * 14}" width="9" height="9" fill="${FARBEN[j % FARBEN.length]}"/><text x="${25 + (j % 4) * (W - 24) / 4}" y="${H - 32 + Math.floor(j / 4) * 14}">${esc(k).slice(0, 14)}</text>`).join('')}</g>`;
      } else {
        const alle = dd.reihen.flatMap(r => r.w); let mx = Math.max(0, ...alle), mn = Math.min(0, ...alle); if (mx === mn) mx = mn + 1;
        const stufe = (() => { const roh = (mx - mn) / 5; const p = Math.pow(10, Math.floor(Math.log10(roh))); return [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= roh) || roh; })();
        mx = Math.ceil(mx / stufe) * stufe; mn = Math.floor(mn / stufe) * stufe;
        const bal = d.typ === 'balken';
        const pos = v => bal ? L + (v - mn) / (mx - mn) * iw : T + ih - (v - mn) / (mx - mn) * ih;
        for (let v = mn; v <= mx + 1e-9; v += stufe) svg += bal ? `<line x1="${pos(v)}" x2="${pos(v)}" y1="${T}" y2="${T + ih}" stroke="#3a3a3a"/><text x="${pos(v)}" y="${T + ih + 14}" fill="#aaa" font-size="10" text-anchor="middle">${F.anzeige(Math.round(v * 100) / 100)}</text>` : `<line x1="${L}" x2="${L + iw}" y1="${pos(v)}" y2="${pos(v)}" stroke="#3a3a3a"/><text x="${L - 6}" y="${pos(v) + 3}" fill="#aaa" font-size="10" text-anchor="end">${F.anzeige(Math.round(v * 100) / 100)}</text>`;
        const n = dd.kats.length, slot = (bal ? ih : iw) / n, nr = dd.reihen.length, bw = slot * 0.7 / nr;
        dd.reihen.forEach((re, k) => {
          if (d.typ === 'linie') { svg += `<polyline fill="none" stroke="${FARBEN[k % FARBEN.length]}" stroke-width="2.2" points="${re.w.map((v, j) => `${L + slot * (j + 0.5)},${pos(v)}`).join(' ')}"/>` + re.w.map((v, j) => `<circle cx="${L + slot * (j + 0.5)}" cy="${pos(v)}" r="3" fill="${FARBEN[k % FARBEN.length]}"/>`).join(''); return; }
          re.w.forEach((v, j) => { const s0 = slot * (j + 0.15) + bw * k; if (bal) { const x0 = pos(Math.min(0, v)), x1 = pos(Math.max(0, v)); svg += `<rect x="${x0}" y="${T + s0}" width="${Math.max(0, x1 - x0)}" height="${bw}" fill="${FARBEN[k % FARBEN.length]}"><title>${esc(re.name)} · ${esc(dd.kats[j])}: ${F.anzeige(v)}</title></rect>`; } else { const y0 = pos(Math.max(0, v)), y1 = pos(Math.min(0, v)); svg += `<rect x="${L + s0}" y="${y0}" width="${bw}" height="${Math.max(0, y1 - y0)}" fill="${FARBEN[k % FARBEN.length]}"><title>${esc(re.name)} · ${esc(dd.kats[j])}: ${F.anzeige(v)}</title></rect>`; } });
        });
        svg += dd.kats.map((k, j) => bal ? `<text x="${L - 6}" y="${T + slot * (j + 0.5) + 3}" fill="#cfcfcf" font-size="10.5" text-anchor="end">${esc(k).slice(0, 10)}</text>` : `<text x="${L + slot * (j + 0.5)}" y="${T + ih + 15}" fill="#cfcfcf" font-size="10.5" text-anchor="middle">${esc(k).slice(0, Math.max(3, Math.floor(slot / 6)))}</text>`).join('');
        svg += `<g font-size="11" fill="#cfcfcf">${dd.reihen.map((r, k) => `<rect x="${W / 2 - dd.reihen.length * 50 + k * 100}" y="${H - 22}" width="9" height="9" fill="${FARBEN[k % FARBEN.length]}"/><text x="${W / 2 - dd.reihen.length * 50 + k * 100 + 13}" y="${H - 14}">${esc(r.name).slice(0, 13)}</text>`).join('')}</g>`;
      }
    } else svg = `<text x="${W / 2}" y="${H / 2}" fill="#999" font-size="12" text-anchor="middle">Keine Daten im Bereich ${esc(d.ber)}</text>`;
    return `<div class="xe-dia ${sel ? 'sel' : ''}" data-dia="${i}" style="left:${d.x}px;top:${d.y}px;width:${W}px;height:${H}px"><svg width="${W}" height="${H}"><text x="${W / 2}" y="24" fill="#e6e6e6" font-size="15" text-anchor="middle">${esc(d.titel || 'Diagrammtitel')}</text>${svg}</svg>${sel ? '<i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i>' : ''}</div>`;
  }

  // ---------- Maus
  zelleAus(t) { const td = t.closest && t.closest('td[data-z]'); if (!td) return null; const [c, r] = td.dataset.z.split(',').map(Number); return { c, r }; }
  maus(e) {
    if (!this.d || this.backstage || e.button !== 0) return;
    const t = e.target;
    if (t.closest('.xe-pop') || t.closest('.xe-nav')) return;
    if (t.classList.contains('fp')) { e.preventDefault(); return this.filterMenue(+t.dataset.fp, t); }
    this.popZu();
    const dia = t.closest('.xe-dia');
    if (dia) { e.preventDefault(); this.diaSel = +dia.dataset.dia; const d = this.bl.dia[this.diaSel]; if (!this.nurLesen) { this.ziehDia = { x: e.clientX, y: e.clientY, x0: d.x, y0: d.y, w0: d.w || 480, h0: d.h || 300, groesse: t.tagName === 'I' }; this.merke(); } this.raster(); this.fokus(); return; }
    if (this.diaSel != null) { this.diaSel = null; }
    if (t.classList.contains('rs')) { e.preventDefault(); const c = +t.dataset.rs; this.ziehB = { c, x: e.clientX, b0: this.breite(c) }; this.merke(); return; }
    if (t.classList.contains('xe-griff')) { e.preventDefault(); this.fill = { ...this.bereich(), zc: this.sel.c2, zr: this.sel.r2 }; return; }
    const sk = t.closest('th[data-sp]'); if (sk) { e.preventDefault(); this.commitEdit(); const c = +sk.dataset.sp; const mr = Math.max(this.maxZeile(), 0); this.sel = e.shiftKey ? { ...this.sel, c2: c, r: 0, r2: mr } : { c, r: 0, c2: c, r2: mr }; this.ziehSel = 'sp'; this.raster(); this.fxSetzen(); this.fokus(); return; }
    const zk = t.closest('th[data-zk]'); if (zk) { e.preventDefault(); this.commitEdit(); const r = +zk.dataset.zk; const mc = Math.max(this.maxSpalte(), 0); this.sel = e.shiftKey ? { ...this.sel, r2: r, c: 0, c2: mc } : { c: 0, r, c2: mc, r2: r }; this.ziehSel = 'zk'; this.raster(); this.fxSetzen(); this.fokus(); return; }
    const z = this.zelleAus(t); if (!z) return;
    if (t.classList.contains('xe-ed')) return;
    // Beim Formel-Bearbeiten: Klick fügt Bezug ein
    if (this.edit && /^=/.test(this.edit.text) && /[=(;:+\-*/&<>^]\s*$/.test(this.edit.text.slice(0, this.edit.cursor != null ? this.edit.cursor : this.edit.text.length)) || (this.edit && this.edit.refStart != null)) {
      e.preventDefault(); this.refEinfuegen(z, z); this.ziehRef = z; return;
    }
    e.preventDefault(); this.commitEdit();
    if (e.shiftKey) this.sel = { ...this.sel, c2: z.c, r2: z.r }; else this.sel = { c: z.c, r: z.r, c2: z.c, r2: z.r };
    this.ziehSel = 'z'; this.raster(); this.fxSetzen(); this.fokus();
  }
  mausBewegt(e) {
    if (this.ziehDia) { const d = this.bl.dia[this.diaSel]; if (!d) return; const dx = e.clientX - this.ziehDia.x, dy = e.clientY - this.ziehDia.y; if (this.ziehDia.groesse) { d.w = Math.max(240, this.ziehDia.w0 + dx); d.h = Math.max(160, this.ziehDia.h0 + dy); } else { d.x = Math.max(RK, this.ziehDia.x0 + dx); d.y = Math.max(KOPF, this.ziehDia.y0 + dy); } this.raster(); return; }
    if (this.ziehB) { this.bl.breite[this.ziehB.c] = Math.max(24, Math.round(this.ziehB.b0 + e.clientX - this.ziehB.x)); this.raster(); return; }
    const el = document.elementFromPoint(e.clientX, e.clientY); if (!el || !this.el.contains(el)) return;
    if (this.fill) { const z = this.zelleAus(el); if (z) { this.fill.zc = z.c; this.fill.zr = z.r; this.raster(); } return; }
    if (this.ziehRef) { const z = this.zelleAus(el); if (z) this.refEinfuegen(this.ziehRef, z); return; }
    if (!this.ziehSel) return;
    if (this.ziehSel === 'z') { const z = this.zelleAus(el); if (z && (z.c !== this.sel.c2 || z.r !== this.sel.r2)) { this.sel.c2 = z.c; this.sel.r2 = z.r; this.raster(); this.fxSetzen(); } }
    else if (this.ziehSel === 'sp') { const th = el.closest('th[data-sp]'); if (th) { this.sel.c2 = +th.dataset.sp; this.raster(); this.fxSetzen(); } }
    else if (this.ziehSel === 'zk') { const th = el.closest('th[data-zk]'); if (th) { this.sel.r2 = +th.dataset.zk; this.raster(); this.fxSetzen(); } }
  }
  mausLos() {
    if (this.ziehDia) { this.ziehDia = null; this.geaendert(); }
    if (this.ziehB) { this.ziehB = null; this.geaendert(); }
    if (this.fill) { const fb = this.fillBereich(); const q = this.fill; this.fill = null; if (fb) this.ausfuellen(q, fb); else this.raster(); }
    this.ziehSel = null; this.ziehRef = null;
  }
  doppel(e) {
    if (!this.d || this.nurLesen) return;
    const dia = e.target.closest('.xe-dia'); if (dia) { const i = +dia.dataset.dia; return this.diaTitel(i); }
    if (e.target.classList.contains('rs')) { const c = +e.target.dataset.rs; this.merke(); this.autoBreite(c); this.geaendert(); this.raster(); return; }
    const z = this.zelleAus(e.target); if (!z || this.edit) return;
    this.startEdit(this.rohText(z.c, z.r));
  }
  async diaTitel(i) {
    const d = this.bl.dia[i]; const r = await this.shell.dialog({ titel: 'Diagramm', html: `<label>Diagrammtitel</label><input name="t" value="${esc(d.titel || '')}"><label>Datenbereich</label><input name="b" value="${esc(d.ber)}">`, knoepfe: [['OK', 'pri'], ['Diagramm löschen'], ['Abbrechen']] });
    if (r.knopf === 0) { this.merke(); d.titel = r.werte.t; if (/^[A-Z]+\d+:[A-Z]+\d+$/i.test(r.werte.b)) d.ber = r.werte.b.toUpperCase(); this.geaendert(); this.raster(); }
    if (r.knopf === 1) { this.merke(); this.bl.dia.splice(i, 1); this.diaSel = null; this.geaendert(); this.raster(); }
  }
  rohText(c, r) { const v = this.bl.z[F.name(c, r)]; if (v == null) return ''; if (typeof v === 'number') { const f = this.bl.fmt[F.name(c, r)]; return f === 'datum' ? F.datumText(v) : F.anzeige(v); } return String(v); }
  refEinfuegen(a, b) {
    const ed = this.edit; if (ed.refStart == null) { ed.refStart = ed.cursor != null ? ed.cursor : ed.text.length; ed.refEnde = ed.refStart; }
    const ref = a.c === b.c && a.r === b.r ? F.name(a.c, a.r) : F.name(Math.min(a.c, b.c), Math.min(a.r, b.r)) + ':' + F.name(Math.max(a.c, b.c), Math.max(a.r, b.r));
    ed.text = ed.text.slice(0, ed.refStart) + ref + ed.text.slice(ed.refEnde); ed.refEnde = ed.refStart + ref.length; ed.cursor = ed.refEnde;
    this.raster(); this.fxSetzen();
  }

  // ---------- Bearbeiten
  startEdit(text, fokus) { if (this.nurLesen) return; this.diaSel = null; this.edit = { c: this.sel.c, r: this.sel.r, text, fokus }; this.sel = { c: this.sel.c, r: this.sel.r, c2: this.sel.c, r2: this.sel.r }; this.raster(); this.fxSetzen(); this.vorschlag(); }
  commitEdit() {
    if (!this.edit) return false; const { c, r, text } = this.edit; this.edit = null; this.popZu();
    const n = F.name(c, r); const alt = this.bl.z[n] == null ? '' : this.bl.z[n];
    let t = text; if (/^=/.test(t)) { const offen = (t.match(/\(/g) || []).length - (t.match(/\)/g) || []).length; if (offen > 0) t += ')'.repeat(offen); t = t.replace(/^=\s*/, '='); }
    if (String(alt) === t) return true;
    this.merke();
    if (t === '') delete this.bl.z[n]; else this.bl.z[n] = t;
    const d = F.deute(t); if (d.fmt && !this.bl.fmt[n]) this.bl.fmt[n] = d.fmt;
    this.geaendert(); return true;
  }
  eingabe(e) {
    const k = e.target.dataset.k;
    if ((k === 'ed' || k === 'fxin') && this.d) {
      if (!this.edit) { if (k !== 'fxin') return; this.edit = { c: this.sel.c, r: this.sel.r, text: '', fokus: 'fx' }; }
      this.edit.text = e.target.value; this.edit.cursor = e.target.selectionStart; this.edit.refStart = null; this.edit.fokus = k === 'fxin' ? 'fx' : null;
      const andere = k === 'ed' ? $('[data-k="fxin"]', this.el) : $('.xe-ed', this.el);
      if (andere) andere.value = e.target.value; else if (k === 'fxin') this.raster();
      this.vorschlag();
    }
  }
  aenderung(e) { if (e.target.dataset.k === 'zfmt') this.a_format(e.target.value); }
  vorschlag() {
    const pop = $('.xe-pop', this.el); if (!pop || !this.edit) return;
    const m = /^=.*?([A-ZÄÖÜa-zäöü]{2,})$/.exec(this.edit.text) || /^=([A-ZÄÖÜa-zäöü]+)$/.exec(this.edit.text);
    const fn = /([A-ZÄÖÜ]+)\([^()]*$/.exec(this.edit.text.toUpperCase());
    if (m) { const p = m[1].toUpperCase(); const l = F.FUNKTIONEN.filter(f => f.startsWith(p)).slice(0, 8); if (l.length) { this.popAn(`<div class="xe-auto">${l.map((f, i) => `<div class="${i === 0 ? 'on' : ''}" data-a="fnWahl" data-v="${f}"><b>fx</b> ${f}</div>`).join('')}</div>`, 'auto'); this._auto = l; return; } }
    this._auto = null;
    if (fn && (HILFE[fn[1]] || F.FUNKTIONEN.includes(fn[1]))) return this.popAn(`<div class="xe-tip">${esc(HILFE[fn[1]] || fn[1] + '(…)')}</div>`, 'auto');
    this.popZu();
  }
  popAn(html, art) {
    const pop = $('.xe-pop', this.el); pop.innerHTML = html; pop.style.display = 'block'; pop.dataset.art = art;
    const ziel = art === 'auto' ? ($('.xe-ed', this.el) || $('[data-k="fxin"]', this.el)) : this._popZiel;
    if (ziel) { const r = ziel.getBoundingClientRect(), o = this.el.getBoundingClientRect(); pop.style.left = Math.min(r.left - o.left, o.width - 300) + 'px'; pop.style.top = (r.bottom - o.top + 2) + 'px'; }
  }
  popZu() { const pop = $('.xe-pop', this.el); if (pop) { pop.style.display = 'none'; pop.innerHTML = ''; } this._auto = null; }
  a_fnWahl(v) { if (!this.edit) this.startEdit('='); this.edit.text = this.edit.text.replace(/[A-ZÄÖÜa-zäöü]*$/, '') + v + '('; this.edit.cursor = this.edit.text.length; this.edit.refStart = null; this.popZu(); this.raster(); this.fxSetzen(); this.vorschlag(); }

  taste(e) {
    if (!this.d || this.backstage) return;
    const t = e.target; const k = t.dataset && t.dataset.k;
    if (k === 'nb') { if (e.key === 'Enter') { e.preventDefault(); this.gehe(t.value); } return; }
    if (t.closest('.xe-nav') || t.closest('.xe-pop') && t.tagName === 'INPUT') return;
    if (this._auto && (e.key === 'Tab' || e.key === 'Enter') && this.edit) { e.preventDefault(); return this.a_fnWahl(this._auto[0]); }
    if (this.edit) {
      if (e.key === 'Escape') { e.preventDefault(); this.edit = null; this.popZu(); this.raster(); this.fxSetzen(); this.fokus(); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); this.commitEdit(); this.bewege(e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0, e.key === 'Enter' ? (e.shiftKey ? -1 : 1) : 0, false); this.fokus(); return; }
      if (k === 'ed' && /^Arrow/.test(e.key) && this.edit.einfach) { e.preventDefault(); this.commitEdit(); const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; this.bewege(d[0], d[1], false); this.fokus(); return; }
      if (k === 'ed' || k === 'fxin') { setTimeout(() => { if (this.edit) this.edit.cursor = t.selectionStart; }, 0); if (this.edit.refStart != null && !/^(Shift|Control)/.test(e.key)) this.edit.refStart = null; }
      return;
    }
    if (k === 'fxin' || (t.tagName === 'INPUT' && k !== 'nb') || t.tagName === 'SELECT') return;
    const strg = e.ctrlKey || e.metaKey;
    if (this.diaSel != null && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); this.merke(); this.bl.dia.splice(this.diaSel, 1); this.diaSel = null; this.geaendert(); this.raster(); return; }
    const pfeil = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (pfeil) { e.preventDefault(); if (strg) return this.springe(pfeil, e.shiftKey); return this.bewege(pfeil[0], pfeil[1], e.shiftKey); }
    if (e.key === 'Enter') { e.preventDefault(); return this.bewege(0, e.shiftKey ? -1 : 1, false); }
    if (e.key === 'Tab') { e.preventDefault(); return this.bewege(e.shiftKey ? -1 : 1, 0, false); }
    if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); return this.bewege(0, e.key === 'PageDown' ? 25 : -25, e.shiftKey); }
    if (e.key === 'Home') { e.preventDefault(); this.sel = { ...this.sel, c: 0, c2: 0, r2: this.sel.r }; if (strg) this.sel.r = this.sel.r2 = 0; this.sichtbar(); return; }
    if (e.key === 'F2') { e.preventDefault(); return this.startEdit(this.rohText(this.sel.c, this.sel.r)); }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return this.a_leeren(); }
    if (e.key === 'Escape') { if (this.clip) { this.clip = null; this.raster(); } return; }
    if (strg) {
      const x = e.key.toLowerCase();
      if (x === 'z') { e.preventDefault(); return this.rueck(this.undo, this.redo); }
      if (x === 'y') { e.preventDefault(); return this.rueck(this.redo, this.undo); }
      if (x === 'd') { e.preventDefault(); return this.a_fuellen('unten'); }
      if (x === 'r') { e.preventDefault(); return this.a_fuellen('rechts'); }
      if (x === 'b' || x === 'f') { e.preventDefault(); return this.a_fett(); }
      if (x === 'a') { e.preventDefault(); this.sel = { c: 0, r: 0, c2: Math.max(0, this.maxSpalte()), r2: Math.max(0, this.maxZeile()) }; this.raster(); this.fxSetzen(); return; }
      if (x === 's') { e.preventDefault(); this.speichern(); return; }
      return;
    }
    if (e.key.length === 1 && !e.altKey && !this.nurLesen) { e.preventDefault(); this.startEdit(e.key); this.edit.einfach = e.key !== '='; this.edit.cursor = 1; this.raster(); }
  }
  gehe(t) { const m = /^\s*([A-Za-z]+\d+)(?::([A-Za-z]+\d+))?\s*$/.exec(t); if (!m) return; const a = F.adr(m[1]), b = m[2] ? F.adr(m[2]) : a; this.sel = { c: a.c, r: a.r, c2: b.c, r2: b.r }; this.sichtbar(); this.fokus(); }
  bewege(dc, dr, erweitern) {
    const zl = this._zl || this.zeilenListe();
    const schritt = (r, d) => { if (!d) return r; let i = zl.indexOf(r); if (i < 0) i = 0; return zl[Math.max(0, Math.min(zl.length - 1, i + d))]; };
    if (erweitern) { this.sel.c2 = Math.max(0, this.sel.c2 + dc); this.sel.r2 = schritt(this.sel.r2, dr); }
    else { const c = Math.max(0, this.sel.c + dc), r = schritt(this.sel.r, dr); this.sel = { c, r, c2: c, r2: r }; }
    this.sichtbar();
  }
  springe([dc, dr], erw) { // Strg+Pfeil: zum Rand des Datenblocks
    let c = erw ? this.sel.c2 : this.sel.c, r = erw ? this.sel.r2 : this.sel.r; const voll = (c, r) => this.bl.z[F.name(c, r)] != null;
    const max = Math.max(this.maxZeile(), this.maxSpalte()) + 2;
    const n = (c, r) => [c + dc, r + dr]; let [nc, nr] = n(c, r);
    if (nc < 0 || nr < 0) return;
    if (voll(c, r) && voll(nc, nr)) { while (nc >= 0 && nr >= 0 && voll(nc, nr)) { c = nc; r = nr;[nc, nr] = n(c, r); } }
    else { c = nc; r = nr; let i = 0; while (!voll(c, r) && c + dc >= 0 && r + dr >= 0 && i++ < max) { c += dc; r += dr; } if (!voll(c, r)) { c = Math.max(0, c); r = Math.max(0, r); } }
    if (erw) { this.sel.c2 = c; this.sel.r2 = r; } else this.sel = { c, r, c2: c, r2: r };
    this.sichtbar();
  }
  sichtbar() {
    const g = $('.xe-grid', this.el); if (g) {
      const zl = this._zl || this.zeilenListe(); const i = Math.max(0, zl.indexOf(this.sel.r2)); const y = i * ZH; const x = this.xVon(this.sel.c2) - RK;
      if (y < g.scrollTop) g.scrollTop = y; if (y + ZH + KOPF + 4 > g.scrollTop + g.clientHeight) g.scrollTop = y + ZH + KOPF + 4 - g.clientHeight;
      if (x < g.scrollLeft) g.scrollLeft = x; const xr = x + this.breite(this.sel.c2) + RK; if (xr > g.scrollLeft + g.clientWidth) g.scrollLeft = xr - g.clientWidth + 4;
    }
    this.raster(); this.fxSetzen();
  }

  // ---------- Kopieren, Einfügen, Ausfüllen
  kopieren(e) {
    if (!this.d || this.edit || (e.target.tagName === 'INPUT' && e.target.dataset.k !== undefined && e.target.closest('.xe-fx'))) return;
    const b = this.bereich(); const zeilen = [];
    for (let r = b.r1; r <= Math.min(b.r2, Math.max(b.r1, this.maxZeile())); r++) { const z = []; for (let c = b.c1; c <= b.c2; c++) z.push(F.anzeige(this.M.wert(this.b, c, r), this.M.format(this.b, c, r))); zeilen.push(z.join('\t')); }
    const text = zeilen.join('\r\n');
    const zellen = {}; for (let r = b.r1; r <= b.r2; r++) for (let c = b.c1; c <= b.c2; c++) { const n = F.name(c, r); if (this.bl.z[n] != null) zellen[`${c - b.c1},${r - b.r1}`] = { v: this.bl.z[n], f: this.bl.fmt[n], fe: this.bl.fett[n] }; }
    this.clip = { b: this.b, ber: b, text, zellen }; this.ausschneiden = false;
    e.clipboardData.setData('text/plain', text); e.preventDefault(); this.raster();
  }
  einfuegen(e) {
    if (!this.d || this.edit || this.nurLesen || (e.target.tagName === 'INPUT' && e.target.closest('.xe-fx'))) return;
    e.preventDefault(); const text = e.clipboardData.getData('text/plain'); const b = this.bereich(); this.merke();
    if (this.clip && text.replace(/\r/g, '') === this.clip.text.replace(/\r/g, '')) {
      const q = this.clip; const qb = this.d.blaetter[q.b] || this.bl; const dr = b.r1 - q.ber.r1, dc = b.c1 - q.ber.c1;
      if (this.ausschneiden) { for (let r = q.ber.r1; r <= q.ber.r2; r++) for (let c = q.ber.c1; c <= q.ber.c2; c++) { const n = F.name(c, r); delete qb.z[n]; delete qb.fmt[n]; delete qb.fett[n]; } }
      for (const [k, x] of Object.entries(q.zellen)) { const [c, r] = k.split(',').map(Number); const n = F.name(b.c1 + c, b.r1 + r); this.bl.z[n] = this.ausschneiden ? x.v : F.verschieben(x.v, dr, dc); if (x.f) this.bl.fmt[n] = x.f; if (x.fe) this.bl.fett[n] = 1; }
      const h = q.ber.r2 - q.ber.r1, w = q.ber.c2 - q.ber.c1; this.sel = { c: b.c1, r: b.r1, c2: b.c1 + w, r2: b.r1 + h };
      if (this.ausschneiden) { this.clip = null; this.ausschneiden = false; }
    } else {
      const zeilen = text.replace(/\r/g, '').replace(/\n$/, '').split('\n');
      zeilen.forEach((z, r) => z.split('\t').forEach((v, c) => { const n = F.name(b.c1 + c, b.r1 + r); if (v === '') delete this.bl.z[n]; else { this.bl.z[n] = v; const d = F.deute(v); if (d.fmt) this.bl.fmt[n] = d.fmt; } }));
      this.sel = { c: b.c1, r: b.r1, c2: b.c1 + Math.max(...zeilen.map(z => z.split('\t').length)) - 1, r2: b.r1 + zeilen.length - 1 };
    }
    this.geaendert(); this.raster(); this.fxSetzen();
  }
  a_copy() { this.fokus(); document.execCommand('copy'); }
  a_cut() { this.fokus(); document.execCommand('cut'); }
  a_paste() { this.shell.hinweis('Zum Einfügen bitte Strg+V verwenden.'); }
  fillBereich() {
    const f = this.fill; if (!f) return null;
    if (f.zr > f.r2) return { c1: f.c1, c2: f.c2, r1: f.r2 + 1, r2: f.zr, richtung: 'unten' };
    if (f.zc > f.c2) return { c1: f.c2 + 1, c2: f.zc, r1: f.r1, r2: f.r2, richtung: 'rechts' };
    return null;
  }
  ausfuellen(q, z) {
    this.merke();
    if (z.richtung === 'unten') {
      const h = q.r2 - q.r1 + 1;
      for (let c = q.c1; c <= q.c2; c++) {
        // Zahlenreihe fortsetzen (1, 2, 3 …), sonst wiederholen
        const quell = []; for (let r = q.r1; r <= q.r2; r++) quell.push(this.bl.z[F.name(c, r)]);
        const zahlen = quell.every(v => v != null && !String(v).startsWith('=') && F.deute(v).v != null && typeof F.deute(v).v === 'number');
        const schritt = zahlen && h > 1 ? F.deute(quell[h - 1]).v - F.deute(quell[h - 2]).v : null;
        for (let r = z.r1; r <= z.r2; r++) {
          const i = (r - q.r1) % h; const src = q.r1 + i; const n = F.name(c, r); const v = this.bl.z[F.name(c, src)];
          if (v == null) { delete this.bl.z[n]; continue; }
          if (schritt != null) { const w = F.deute(quell[h - 1]).v + schritt * (r - q.r2); this.bl.z[n] = this.bl.fmt[F.name(c, src)] === 'datum' ? F.datumText(w) : w; }
          else this.bl.z[n] = F.verschieben(v, r - src, 0);
          if (this.bl.fmt[F.name(c, src)]) this.bl.fmt[n] = this.bl.fmt[F.name(c, src)]; if (this.bl.fett[F.name(c, src)]) this.bl.fett[n] = 1;
        }
      }
    } else {
      const w = q.c2 - q.c1 + 1;
      for (let r = q.r1; r <= q.r2; r++) for (let c = z.c1; c <= z.c2; c++) { const src = q.c1 + (c - q.c1) % w; const v = this.bl.z[F.name(src, r)]; const n = F.name(c, r); if (v == null) delete this.bl.z[n]; else this.bl.z[n] = F.verschieben(v, 0, c - src); if (this.bl.fmt[F.name(src, r)]) this.bl.fmt[n] = this.bl.fmt[F.name(src, r)]; }
    }
    this.sel = { c: q.c1, r: q.r1, c2: Math.max(q.c2, z.c2), r2: Math.max(q.r2, z.r2) };
    this.geaendert(); this.raster(); this.fxSetzen();
  }
  a_fuellen(v) {
    if (this.nurLesen) return; const b = this.bereich();
    if (v === 'rechts') { if (b.c2 === b.c1) return; return this.ausfuellen({ c1: b.c1, c2: b.c1, r1: b.r1, r2: b.r2 }, { c1: b.c1 + 1, c2: b.c2, r1: b.r1, r2: b.r2, richtung: 'rechts' }); }
    if (b.r2 === b.r1) return this.shell.hinweis('Markieren Sie die Zelle mit der Formel und die Zellen darunter, die gefüllt werden sollen (oder ziehen Sie am kleinen Quadrat unten rechts an der Markierung).');
    this.ausfuellen({ c1: b.c1, c2: b.c2, r1: b.r1, r2: b.r1 }, { c1: b.c1, c2: b.c2, r1: b.r1 + 1, r2: b.r2, richtung: 'unten' });
  }
  a_leeren() { if (this.nurLesen) return; const b = this.bereich(); this.merke(); for (const k of Object.keys(this.bl.z)) { const a = F.adr(k); if (a.c >= b.c1 && a.c <= b.c2 && a.r >= b.r1 && a.r <= b.r2) { delete this.bl.z[k]; delete this.bl.fmt[k]; } } this.geaendert(); this.raster(); this.fxSetzen(); }
  a_fett() { if (this.nurLesen) return; const b = this.bereich(); this.merke(); const an = !this.bl.fett[F.name(b.c1, b.r1)]; for (let r = b.r1; r <= Math.min(b.r2, b.r1 + 5000); r++) for (let c = b.c1; c <= b.c2; c++) { const n = F.name(c, r); if (an) this.bl.fett[n] = 1; else delete this.bl.fett[n]; } this.geaendert(); this.raster(); }
  a_format(v) { if (this.nurLesen) return; const b = this.bereich(); this.merke(); for (let r = b.r1; r <= Math.min(b.r2, b.r1 + 5000); r++) for (let c = b.c1; c <= b.c2; c++) { const n = F.name(c, r); if (v === 'std') delete this.bl.fmt[n]; else this.bl.fmt[n] = v; } this.geaendert(); this.raster(); }
  verschiebeZeilen(ab, um) { // Zeilen einfügen (+1) / löschen (-1): Inhalte und Bezüge darunter mitziehen
    this.merke(); const z = {}, f = {}, fe = {};
    const neuR = r => r < ab ? r : (um < 0 && r === ab ? null : r + um);
    for (const [k, v] of Object.entries(this.bl.z)) { const a = F.adr(k); const r = neuR(a.r); if (r == null) continue; z[F.name(a.c, r)] = typeof v === 'string' && v[0] === '=' ? v.replace(/(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\w(])/g, (m, d1, sp, d2, n) => { const rr = neuR(+n - 1); return rr == null ? '#BEZUG!' : d1 + sp + d2 + (rr + 1); }) : v; if (this.bl.fmt[k]) f[F.name(a.c, r)] = this.bl.fmt[k]; if (this.bl.fett[k]) fe[F.name(a.c, r)] = 1; }
    this.bl.z = z; this.bl.fmt = f; this.bl.fett = fe; if (this.bl.filter) this.bl.filter = null;
    this.geaendert(); this.raster(); this.fxSetzen();
  }
  a_zeileEin() { if (!this.nurLesen) this.verschiebeZeilen(this.bereich().r1, 1); }
  a_zeileWeg() { if (this.nurLesen) return; const b = this.bereich(); for (let r = b.r2; r >= b.r1; r--) { this.verschiebeZeilen(r, -1); this.undo.pop(); } this.merke(); }
  a_autosumme() {
    if (this.nurLesen) return; const b = this.bereich();
    if (b.r1 === b.r2 && b.c1 === b.c2) {
      let r = b.r1 - 1; while (r >= 0 && typeof this.M.wert(this.b, b.c1, r) !== 'number') r--; const ende = r; while (r >= 0 && typeof this.M.wert(this.b, b.c1, r) === 'number') r--;
      const t = ende >= 0 ? `=SUMME(${F.name(b.c1, r + 1)}:${F.name(b.c1, ende)})` : '=SUMME()';
      this.startEdit(t); this.edit.cursor = t.length - 1; this.raster(); return;
    }
    this.merke(); for (let c = b.c1; c <= b.c2; c++) this.bl.z[F.name(c, b.r2 + 1)] = `=SUMME(${F.name(c, b.r1)}:${F.name(c, b.r2)})`;
    this.geaendert(); this.raster();
  }
  autoBreite(c) { let m = 4; const mr = Math.min(this.maxZeile(), 3000); for (let r = 0; r <= mr; r++) { const n = F.name(c, r); if (this.bl.z[n] == null) continue; m = Math.max(m, F.anzeige(this.M.wert(this.b, c, r), this.M.format(this.b, c, r)).length); } this.bl.breite[c] = Math.min(380, Math.max(48, Math.round(m * 7.4 + 18))); }

  // ---------- Sortieren und Filtern
  region() { // zusammenhängender Datenblock um die aktive Zelle
    const f = this.bl.filter; if (f && this.sel.r >= f.r1 && this.sel.r <= f.r2 && this.sel.c >= f.c1 && this.sel.c <= f.c2) return { ...f, kopf: true };
    const b = this.bereich(); if (b.r2 > b.r1) return { c1: b.c1, c2: b.c2, r1: b.r1, r2: Math.min(b.r2, this.maxZeile()), kopf: typeof this.M.wert(this.b, b.c1, b.r1) === 'string' };
    const voll = (c, r) => this.bl.z[F.name(c, r)] != null;
    let c1 = this.sel.c, c2 = this.sel.c, r1 = this.sel.r, r2 = this.sel.r;
    for (let i = 0; i < 4; i++) {
      while (c1 > 0 && [...Array(r2 - r1 + 1)].some((_, k) => voll(c1 - 1, r1 + k))) c1--;
      while ([...Array(r2 - r1 + 1)].some((_, k) => voll(c2 + 1, r1 + k))) c2++;
      while (r1 > 0 && [...Array(c2 - c1 + 1)].some((_, k) => voll(c1 + k, r1 - 1))) r1--;
      while ([...Array(c2 - c1 + 1)].some((_, k) => voll(c1 + k, r2 + 1))) r2++;
    }
    const kopf = [...Array(c2 - c1 + 1)].every((_, k) => { const v = this.M.wert(this.b, c1 + k, r1); return v == null || typeof v === 'string'; }) && r2 > r1;
    return { c1, c2, r1, r2, kopf };
  }
  sortiere(reg, c, auf) {
    if (this.nurLesen) return; this.merke();
    const von = reg.r1 + (reg.kopf ? 1 : 0); const zeilen = [];
    for (let r = von; r <= reg.r2; r++) { const z = { r, s: this.M.wert(this.b, c, r), d: [] }; for (let cc = reg.c1; cc <= reg.c2; cc++) { const n = F.name(cc, r); z.d.push([this.bl.z[n], this.bl.fmt[n], this.bl.fett[n]]); } zeilen.push(z); }
    const rang = v => v == null || v === '' ? 3 : typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2;
    zeilen.sort((a, b) => { const ra = rang(a.s), rb = rang(b.s); if (ra === 3 || rb === 3) return ra - rb; if (ra !== rb) return auf ? ra - rb : rb - ra; const x = ra === 0 ? a.s - b.s : String(a.s).localeCompare(String(b.s), 'de', { numeric: true }); return (auf ? x : -x) || a.r - b.r; });
    zeilen.forEach((z, i) => { const r = von + i; z.d.forEach(([v, f, fe], k) => { const n = F.name(reg.c1 + k, r); if (v == null) delete this.bl.z[n]; else this.bl.z[n] = F.verschieben(v, r - z.r, 0); if (f) this.bl.fmt[n] = f; else delete this.bl.fmt[n]; if (fe) this.bl.fett[n] = 1; else delete this.bl.fett[n]; }); });
    this.geaendert(); this.raster(); this.fxSetzen();
  }
  a_sort(v) { const reg = this.region(); if (reg.r2 <= reg.r1) return; this.sortiere(reg, this.sel.c, v !== 'ab'); }
  a_sortMenue(v, t) { this._popZiel = t; this.popAn(`<div class="xe-menu"><div data-a="sort" data-v="auf">↑ Von A bis Z sortieren</div><div data-a="sort" data-v="ab">↓ Von Z bis A sortieren</div><hr><div data-a="filter">▼ Filtern</div><div data-a="filterWeg">⊘ Filter löschen</div></div>`, 'menu'); }
  a_filter() {
    if (this.nurLesen) return; this.popZu();
    if (this.bl.filter) { this.merke(); this.bl.filter = null; this.geaendert(); return this.raster(); }
    const reg = this.region(); if (reg.r2 <= reg.r1 && !reg.kopf) return this.shell.hinweis('Markieren Sie eine Zelle in Ihrer Tabelle (mit Überschriften in der ersten Zeile).');
    this.merke(); this.bl.filter = { c1: reg.c1, c2: reg.c2, r1: reg.r1, r2: reg.r2, aus: {} }; this.geaendert(); this.raster();
  }
  a_filterWeg() { this.popZu(); if (!this.bl.filter) return; this.merke(); this.bl.filter.aus = {}; this.geaendert(); this.raster(); }
  filterMenue(c, t) {
    const f = this.bl.filter; const werte = new Map();
    for (let r = f.r1 + 1; r <= f.r2; r++) { const x = F.anzeige(this.M.wert(this.b, c, r), this.M.format(this.b, c, r)); werte.set(x, (werte.get(x) || 0) + 1); }
    const aus = (f.aus && f.aus[c]) || []; const l = [...werte.keys()].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
    this._fc = c; this._popZiel = t;
    this.popAn(`<div class="xe-fm"><div data-a="fSort" data-v="auf">↑ Von A bis Z sortieren</div><div data-a="fSort" data-v="ab">↓ Von Z bis A sortieren</div><hr><div data-a="fLeer" class="${aus.length ? '' : 'dis'}">⊘ Filter löschen aus „${esc(F.anzeige(this.M.wert(this.b, c, f.r1)))}“</div><div class="mu">Textfilter</div>
      <input class="such" placeholder="Suchen" data-fsuch><div class="werte">${[`<label><input type="checkbox" data-falle ${aus.length ? '' : 'checked'}> (Alles auswählen)</label>`, ...l.map(x => `<label><input type="checkbox" data-fw="${esc(x)}" ${aus.includes(x) ? '' : 'checked'}> ${esc(x === '' ? '(Leere)' : x)}</label>`)].join('')}</div>
      <div class="kn"><span class="pri" data-a="fOk">OK</span><span data-a="fAbbr">Abbrechen</span></div></div>`, 'filter');
    const pop = $('.xe-pop', this.el);
    pop.querySelector('[data-falle]').addEventListener('change', e => pop.querySelectorAll('[data-fw]').forEach(x => { x.checked = e.target.checked; }));
    pop.querySelector('[data-fsuch]').addEventListener('input', e => { const q = e.target.value.toLowerCase(); pop.querySelectorAll('[data-fw]').forEach(x => { x.parentElement.style.display = x.dataset.fw.toLowerCase().includes(q) ? '' : 'none'; }); });
  }
  a_fSort(v) { const f = this.bl.filter; this.popZu(); this.sortiere({ ...f, kopf: true }, this._fc, v === 'auf'); }
  a_fLeer() { this.merke(); delete this.bl.filter.aus[this._fc]; this.popZu(); this.geaendert(); this.raster(); }
  a_fOk() { const pop = $('.xe-pop', this.el); const aus = [...pop.querySelectorAll('[data-fw]')].filter(x => !x.checked).map(x => x.dataset.fw); this.merke(); this.bl.filter.aus = this.bl.filter.aus || {}; this.bl.filter.aus[this._fc] = aus; this.popZu(); this.geaendert(); this.raster(); }
  a_fAbbr() { this.popZu(); }
  a_duplikate() {
    if (this.nurLesen) return; const reg = this.region(); const von = reg.r1 + (reg.kopf ? 1 : 0); const gesehen = new Set(); const bleiben = [];
    for (let r = von; r <= reg.r2; r++) { const key = []; for (let c = reg.c1; c <= reg.c2; c++) key.push(String(this.bl.z[F.name(c, r)] ?? '')); const k = key.join('\u0001'); if (!gesehen.has(k)) { gesehen.add(k); bleiben.push(r); } }
    const weg = reg.r2 - von + 1 - bleiben.length; if (!weg) return this.shell.hinweis('Es wurden keine doppelten Werte gefunden.');
    this.merke(); const alt = {}; for (let r = von; r <= reg.r2; r++) for (let c = reg.c1; c <= reg.c2; c++) { const n = F.name(c, r); alt[n] = this.bl.z[n]; delete this.bl.z[n]; }
    bleiben.forEach((r, i) => { for (let c = reg.c1; c <= reg.c2; c++) { const v = alt[F.name(c, r)]; if (v != null) this.bl.z[F.name(c, von + i)] = v; } });
    this.geaendert(); this.raster(); this.shell.hinweis(`${weg} doppelte Werte gefunden und entfernt; ${bleiben.length} eindeutige Werte bleiben erhalten.`);
  }

  // ---------- Diagramm einfügen
  a_diagramm(v) {
    if (this.nurLesen) return; let b = this.bereich();
    if (b.r1 === b.r2 && b.c1 === b.c2) { const reg = this.region(); b = reg; }
    if (b.r2 <= b.r1) return this.shell.hinweis('Markieren Sie zuerst die Daten für das Diagramm, z. B. eine kleine Auswertungstabelle mit Beschriftungen in der ersten Spalte.');
    if (b.r2 - b.r1 > 60) return this.shell.hinweis('Das sind sehr viele Zeilen für ein Diagramm. Erstellen Sie zuerst eine Zusammenfassung (z. B. mit ZÄHLENWENNS) und markieren Sie diese.');
    this.merke();
    const titel = typeof this.M.wert(this.b, b.c1 + 1, b.r1) === 'string' && b.c2 === b.c1 + 1 ? this.M.wert(this.b, b.c1 + 1, b.r1) : 'Diagrammtitel';
    this.bl.dia.push({ typ: v, ber: F.name(b.c1, b.r1) + ':' + F.name(b.c2, b.r2), titel, x: this.xVon(b.c2 + 2), y: this.yVon(b.r1), w: 480, h: 300 });
    this.diaSel = this.bl.dia.length - 1; this.geaendert(); this.raster();
  }

  // ---------- Formeln
  a_fnListe(v, t) {
    const l = v === 'alle' ? F.FUNKTIONEN : GRUPPEN[v]; this._popZiel = t;
    this.popAn(`<div class="xe-menu fn">${l.map(f => `<div data-a="fnEin" data-v="${f}" title="${esc(HILFE[f] || '')}"><b>${f}</b><small>${esc(HILFE[f] || '')}</small></div>`).join('')}</div>`, 'menu');
  }
  a_fnEin(v) { this.popZu(); if (this.nurLesen) return; if (!this.edit) this.startEdit('=' + v + '('); else { this.edit.text += v + '('; } this.edit.cursor = this.edit.text.length; this.raster(); this.fxSetzen(); this.vorschlag(); }
  a_formelnZeigen() { this.zeigeFormeln = !this.zeigeFormeln; this.render(); }

  // ---------- Reiter, Blätter, Datei
  a_reiter(v) { if (v === 'datei') { this.commitEdit(); this.backstage = true; return this.ladeListe().then(() => this.render()); } this.tab = v; this.render(); }
  a_blatt(v) { this.commitEdit(); this.b = +v; this.sel = { c: 0, r: 0, c2: 0, r2: 0 }; this.diaSel = null; this.render(); }
  async a_blattNeu() { this.merke(); let n = this.d.blaetter.length + 1; while (this.d.blaetter.some(b => b.name === 'Tabelle' + n)) n++; this.d.blaetter.push({ name: 'Tabelle' + n, z: {}, fmt: {}, fett: {}, breite: {}, filter: null, dia: [] }); this.b = this.d.blaetter.length - 1; this.geaendert(); this.render(); }
  async blattMenue(i) {
    const r = await this.shell.dialog({ titel: 'Blatt', html: `<label>Name</label><input name="n" value="${esc(this.d.blaetter[i].name)}" maxlength="31">`, knoepfe: [['Umbenennen', 'pri'], ...(this.d.blaetter.length > 1 ? [['Blatt löschen']] : []), ['Abbrechen']] });
    if (r.knopf === 0 && r.werte.n.trim()) { this.merke(); this.d.blaetter[i].name = r.werte.n.trim().replace(/[\\/?*[\]:]/g, ''); this.geaendert(); this.render(); }
    if (r.knopf === 1 && this.d.blaetter.length > 1) { this.merke(); this.d.blaetter.splice(i, 1); this.b = 0; this.geaendert(); this.render(); }
  }
  a_neu() { this.neueMappe(); }
  a_oeffne(v) { this.dateiOeffnen(+v); }
  a_zurueck() { if (this.d) { this.backstage = false; this.render(); } }
  async a_umbenennen() { const r = await this.shell.dialog({ titel: 'Umbenennen', html: `<label>Dateiname</label><input name="n" value="${esc(this.d.name)}">`, knoepfe: [['OK', 'pri'], ['Abbrechen']] }); if (r.knopf === 0 && r.werte.n.trim()) { this.d.name = r.werte.n.trim().replace(/\.xlsx$/i, ''); await this.speichern(); await this.ladeListe(); this.render(); } }
  async a_dateiWeg() { const r = await this.shell.dialog({ titel: 'Datei löschen', html: `<p>„${esc(this.d.name)}.xlsx“ wirklich löschen?</p>`, knoepfe: [['Löschen', 'pri'], ['Abbrechen']] }); if (r.knopf === 0) { await api.aktion('xl_loeschen', { id: this.d.id }); this.d = null; await this.ladeListe(); this.render(); } }
  async a_kopie() { this.nurLesen = false; this.d.id = null; this.d.name = this.d.name.replace(/\.xlsx$/i, '') + ' (Kopie)'; await this.speichern(); await this.ladeListe(); this.render(); }

  // ---------- Daten abrufen (Navigator)
  async a_navigator() {
    if (this.nurLesen) return; this.popZu();
    if (!this.qu) this.qu = await api.get('/api/xl/quellen');
    this.nav = { q: (this.nav && this.nav.q) || 'vertretung', von: (this.nav && this.nav.von) || this.qu.sjBeginn, bis: (this.nav && this.nav.bis) || this.qu.heute, klasse: (this.nav && this.nav.klasse) || 'alle', aus: [] };
    this.navZeichnen(); this.navLaden();
  }
  navZeichnen() {
    let o = $('.xe-nav', this.el); if (!o) { o = document.createElement('div'); o.className = 'xe-nav'; $('.xe', this.el).appendChild(o); }
    const n = this.nav; const q = this.qu.quellen.find(x => x.id === n.q); const p = n.daten;
    const gruppen = [...new Set(this.qu.quellen.map(x => x.gruppe))];
    o.innerHTML = `<div class="dlg"><div class="hd">Navigator · Daten der Wache <span data-nav="zu">✕</span></div><div class="bd">
      <div class="li">${gruppen.map(g => `<div class="g">⌄ ${esc(g)}</div>${this.qu.quellen.filter(x => x.gruppe === g).map(x => `<div class="s ${x.id === n.q ? 'on' : ''}" data-nq="${x.id}">▦ ${esc(x.name)}</div>`).join('')}`).join('')}</div>
      <div class="pv"><h4>${esc(q.name)}</h4><div class="opt">
        ${q.zeitraum ? `<label>Von<input data-nv="von" value="${esc(n.von)}"></label><label>Bis<input data-nv="bis" value="${esc(n.bis)}"></label>` : ''}
        ${q.klasse ? `<label>Klasse/Jahrgang<select data-nv="klasse">${q.klassePflicht ? '' : '<option value="alle">alle</option>'}${q.klassePflicht ? '' : this.qu.jahrgaenge.map(j => `<option value="${j}" ${String(n.klasse) === String(j) ? 'selected' : ''}>Jahrgang ${j}</option>`).join('')}${this.qu.klassen.map(k => `<option ${n.klasse === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></label>` : ''}
        ${q.zeitraum || q.klasse ? '<span class="kb" data-nav="aktual">⟳ Vorschau aktualisieren</span>' : ''}</div>
        ${p && p.spalten ? `<div class="sp">${p.spalten.map((s, i) => `<label><input type="checkbox" data-ns="${i}" ${n.aus.includes(i) ? '' : 'checked'}> ${esc(s)}</label>`).join('')}</div>` : ''}
        <div class="tb">${!p ? '<div class="mu">Wird geladen …</div>' : p.fehler ? `<div class="mu">${esc(p.fehler)}</div>` : `<table><tr>${p.spalten.map((s, i) => n.aus.includes(i) ? '' : `<th>${esc(s)}</th>`).join('')}</tr>${p.zeilen.slice(0, 14).map(z => `<tr>${z.map((v, i) => n.aus.includes(i) ? '' : `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table><div class="mu">${p.zeilen.length} Zeilen${p.zeilen.length > 14 ? ' · Vorschau der ersten 14' : ''}${p.von ? ` · Zeitraum ${esc(p.von)} bis ${esc(p.bis)}` : ''}</div>`}</div>
      </div></div><div class="ft"><span class="pri" data-nav="laden">Laden</span><span data-nav="ladenIn">Laden in aktive Zelle</span><span data-nav="zu">Abbrechen</span></div></div>`;
    o.onclick = e => this.navKlick(e);
    o.onchange = e => { const t = e.target; if (t.dataset.nv) { n[t.dataset.nv] = t.value; if (t.tagName === 'SELECT') this.navLaden(); } if (t.dataset.ns != null) { const i = +t.dataset.ns; n.aus = t.checked ? n.aus.filter(x => x !== i) : [...n.aus, i]; this.navZeichnen(); } };
    o.onkeydown = e => { if (e.key === 'Enter' && e.target.dataset.nv) { n[e.target.dataset.nv] = e.target.value; this.navLaden(); } };
  }
  async navLaden() { const n = this.nav; n.daten = null; this.navZeichnen(); const q = this.qu.quellen.find(x => x.id === n.q); n.daten = await api.get('/api/xl/quelle', { q: n.q, von: n.von, bis: n.bis, klasse: q.klassePflicht && n.klasse === 'alle' ? this.qu.klassen[0] : n.klasse }); if (q.klassePflicht && n.klasse === 'alle') n.klasse = this.qu.klassen[0]; this.navZeichnen(); }
  navKlick(e) {
    const t = e.target; const n = this.nav;
    if (t.dataset.nq) { n.q = t.dataset.nq; n.aus = []; return this.navLaden(); }
    const a = t.dataset.nav; if (!a) return;
    if (a === 'zu') { const o = $('.xe-nav', this.el); if (o) o.remove(); this.nav.daten = null; return; }
    if (a === 'aktual') { for (const x of this.el.querySelectorAll('[data-nv]')) n[x.dataset.nv] = x.value; return this.navLaden(); }
    if ((a === 'laden' || a === 'ladenIn') && n.daten && !n.daten.fehler) { const o = $('.xe-nav', this.el); if (o) o.remove(); this.datenEinfuegen(n.daten, a === 'ladenIn'); }
  }
  datenEinfuegen(p, hier) {
    this.merke(); const sp = p.spalten.map((s, i) => i).filter(i => !this.nav.aus.includes(i));
    let bl = this.bl, c0 = 0, r0 = 0;
    const leer = !Object.keys(bl.z).length;
    if (hier) { c0 = this.sel.c; r0 = this.sel.r; }
    else if (!leer) { let nm = p.name.slice(0, 28), k = 2; while (this.d.blaetter.some(b => b.name === nm)) nm = p.name.slice(0, 26) + ' ' + k++; bl = { name: nm, z: {}, fmt: {}, fett: {}, breite: {}, filter: null, dia: [] }; this.d.blaetter.push(bl); this.b = this.d.blaetter.length - 1; }
    else if (/^Tabelle\d+$/.test(bl.name) && this.d.blaetter.length === 1) bl.name = p.name.slice(0, 31);
    sp.forEach((i, k) => { const n = F.name(c0 + k, r0); bl.z[n] = p.spalten[i]; bl.fett[n] = 1; });
    p.zeilen.forEach((z, r) => sp.forEach((i, k) => { const v = z[i]; if (v === '' || v == null) return; const n = F.name(c0 + k, r0 + r + 1); if (typeof v === 'number') bl.z[n] = v; else { const s = String(v); const d = F.deute(s); if (d.fmt === 'datum') { bl.z[n] = s; bl.fmt[n] = 'datum'; } else if (typeof d.v === 'number' && !/^0\d/.test(s)) bl.z[n] = s; else bl.z[n] = "'" === s[0] || d.formel ? "'" + s : s; } }));
    bl.filter = { c1: c0, c2: c0 + sp.length - 1, r1: r0, r2: r0 + p.zeilen.length, aus: {} };
    this.M = new F.Mappe(this.d); this.M.geaendert();
    sp.forEach((i, k) => this.autoBreite(c0 + k));
    this.sel = { c: c0, r: r0, c2: c0, r2: r0 };
    this.geaendert(); this.render();
  }
  a_kopieWeg() { }
}

// Doppelklick auf Blattreiter: umbenennen/löschen
Excel.prototype._klickOrig = Excel.prototype._klick;
Excel.prototype._klick = function (e) {
  const bt = e.target.closest && e.target.closest('.xe-blaetter .bt');
  if (bt && e.detail === 2 && !this.nurLesen) return this.blattMenue(+bt.dataset.v);
  return this._klickOrig(e);
};
