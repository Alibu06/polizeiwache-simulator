// Word: Schreiben auf dem Briefbogen der Polizeiwache Siegburg (DIN 5008), Vorlagen des Geschäftszimmers
import { App, api, esc, $ } from '../lib.js';

const GRUSS = '<p>Mit freundlichen Grüßen<br>Im Auftrag</p><p style="margin-top:12mm">Milovanovic<br><span style="color:#4b5563">Polizeikommissar</span></p>';
const anrede = p => p && (p.typ === 'buerger' || p.typ === 'kollege') ? (p.anrede === 'Frau' ? 'Sehr geehrte Frau ' : 'Sehr geehrter Herr ') + p.name.split(' ').slice(-1)[0] + ',' : 'Sehr geehrte Damen und Herren,';

export const VORLAGEN = {
  sachstand: { titel: 'Sachstandsmitteilung', info: 'Antwort an Bürgerin/Bürger: Stand des Verfahrens, Aktenzeichen, zuständige Stelle',
    betreff: () => 'Ihre Anzeige vom [Datum]<br>Tagebuchnummer [Vorgangsnummer]', body: p => `<p>${anrede(p)}</p><p>Ihre Anzeige wurde unter der oben genannten Tagebuchnummer aufgenommen und an [zuständige Stelle] zur weiteren Bearbeitung abgegeben.</p><p>[Sachstand]</p><p>Bitte geben Sie bei Rückfragen immer die Tagebuchnummer an.</p>${GRUSS}` },
  vorladung: { titel: 'Vorladung (Zeuge)', info: 'Zeugin oder Zeuge zur Vernehmung auf die Wache bitten',
    betreff: () => 'Vorladung zur Zeugenvernehmung<br>Ermittlungsverfahren [Vorgangsnummer]', body: p => `<p>${anrede(p)}</p><p>in einem Ermittlungsverfahren kommen Sie als Zeugin oder Zeuge in Betracht. Ich bitte Sie deshalb, am</p><p style="margin-left:10mm"><b>[Datum], um [Uhrzeit] Uhr</b><br>Polizeiwache Siegburg, Frankfurter Str. 12–18, Wachtresen</p><p>zu erscheinen. Bitte bringen Sie Ihren Personalausweis mit. Falls Sie den Termin nicht wahrnehmen können, rufen Sie bitte unter 02241 541-3140 an.</p>${GRUSS}` },
  fund: { titel: 'Benachrichtigung Fundsache', info: 'Eigentümerin/Eigentümer über eine Fundsache informieren',
    betreff: () => 'Fundsache [Fundbuchnummer]', body: p => `<p>${anrede(p)}</p><p>bei der Polizeiwache Siegburg wurde ein Gegenstand abgegeben, der Ihnen gehören könnte: [Beschreibung].</p><p>Sie können die Fundsache zu den Öffnungszeiten des Wachtresens gegen Vorlage Ihres Personalausweises abholen. Nach Ablauf von vier Wochen geben wir nicht abgeholte Fundsachen an das Fundbüro der Stadt Siegburg ab.</p>${GRUSS}` },
  sta: { titel: 'Schreiben an Staatsanwaltschaft/Gericht', info: 'Erledigung eines Ersuchens, Rücksendung, Sachstand',
    betreff: () => 'Ihr Zeichen [Aktenzeichen]<br>[Betreff]', body: () => `<p>Sehr geehrte Damen und Herren,</p><p>[Text]</p>${GRUSS}` },
  leer: { titel: 'Leeres Dokument (Briefbogen)', info: 'Freies Schreiben mit Briefkopf', betreff: () => '[Betreff]', body: () => `<p>Sehr geehrte Damen und Herren,</p><p></p>${GRUSS}` },
};

export function briefHtml({ an = [], info = [], betreff = '', body = '', edit = false }) {
  const ce = edit ? ' contenteditable="true" spellcheck="true"' : '';
  return `<div class="pbr"><div class="pbr-kopf"><img src="img/logo.jpg" alt="Polizei NRW Rhein-Sieg-Kreis"><div><b>Polizeiwache Siegburg</b><span>Empfang und Geschäftszimmer</span></div></div>
  <div class="pbr-abs">Kreispolizeibehörde Rhein-Sieg-Kreis · PW Siegburg · Frankfurter Str. 12–18 · 53721 Siegburg</div>
  <div class="pbr-an" data-f="an"${ce}>${an.join('<br>')}</div>
  <div class="pbr-info"><table>${info.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</table></div>
  <div class="pbr-txt"><p class="pbr-betr" data-f="betreff"${ce}>${betreff}</p><div data-f="body"${ce}>${body}</div></div>
  <div class="pbr-fuss"><div><b>Kreispolizeibehörde Rhein-Sieg-Kreis</b><br>Der Landrat als Kreispolizeibehörde<br>Frankfurter Str. 12–18 · 53721 Siegburg</div><div>Tel. 02241 541-0<br>poststelle.rhein-sieg-kreis@polizei.nrw.de<br>rhein-sieg-kreis.polizei.nrw</div><div>Wachtresen<br>Mo–Fr 07:00–15:30 Uhr<br>Notruf 110</div></div></div>`;
}

class Word extends App {
  constructor(shell, opt) { super(shell); this.dok = null; this.start = opt; this.el.addEventListener('mousedown', e => { if (e.target.closest('.wd-b')) e.preventDefault(); }); }
  sigKey() { return 'word'; }
  async aktualisieren() { this.daten = await api.get('/api/word'); if (this.start && Object.keys(this.start).length) { const o = this.start; this.start = null; return this.oeffnen(o); } this.render(); }
  async oeffnen(opt) { if (!this.daten) this.daten = await api.get('/api/word'); if (opt.dok) return this.a_oeffneDok(opt.dok); if (opt.vorlage) return this.a_vorlage(opt.vorlage); }
  titel() { this.titelSetzen && this.titelSetzen(this.dok ? `${this.dok.titel} – Word` : 'Word'); }
  render() {
    if (!this.daten) return;
    this.titel();
    if (!this.dok) return this.zeichne(this.startHtml());
    if (this.gezeichnet === this.dok) return;
    this.gezeichnet = this.dok; const d = this.dok;
    this.zeichne(`<div class="wd" style="display:flex;flex-direction:column;height:100%"><div class="wd-qa">💾 ↶ ↷ <span style="margin-left:auto;margin-right:auto;color:#cfcfcf">${esc(d.titel)}${d.status === 'versendet' ? ' · versendet' : ''}</span></div>
      <div class="wd-rib"><div class="tabs"><span data-a="zurueck" style="cursor:pointer">Datei</span><b>Start</b><span>Einfügen</span><span>Layout</span><span>Sendungen</span><span>Überprüfen</span><span>Ansicht</span></div>
      <div class="bar"><span class="f">Calibri</span><span class="f">11</span><span class="sep"></span><button class="wd-b" data-a="fett"><b>F</b></button><button class="wd-b" data-a="kursiv"><i>K</i></button><button class="wd-b" data-a="unter"><u>U</u></button><span class="sep"></span>
      ${d.status === 'versendet' ? '' : '<button class="btn" data-a="speichern">Speichern</button><button class="btn pri" data-a="senden">Unterschreiben und zur Post</button>'}<button class="btn" data-a="zurueck">Schließen</button></div></div>
      <div class="wd-doc" style="overflow:auto;padding:18px 0 40px;display:block" data-s="doc"><div class="druck" style="width:210mm;margin:0 auto;box-shadow:0 2px 12px rgba(0,0,0,.6)">${d.html}</div></div>
      <div class="wd-st"><span>Seite 1 von 1</span><span>Deutsch (Deutschland)</span><span style="margin-left:auto">${esc(d.vorlageName || '')} · Vorlage KPB_RSK_Brief.dotx</span><span>100 %</span></div></div>`);
  }
  startHtml() {
    const v = Object.entries(VORLAGEN);
    return `<div class="wd-bs"><div class="wd-bsn"><b>Word</b><div class="on">⌂ Start</div><div>📄 Neu</div><div>📂 Öffnen</div></div><div class="wd-bsm"><h2>Guten Tag, Aleksandar</h2><div class="k">Neu aus Vorlage (Geschäftszimmer)</div>
      <div class="wd-tpl">${v.map(([k, t]) => `<div data-a="vorlage" data-v="${k}"><div class="pv"><div class="pbr-mini"><img src="img/logo.jpg"><i></i><i></i><i></i></div></div><b>${esc(t.titel)}</b><small>${esc(t.info)}</small></div>`).join('')}</div>
      <div class="k">Zuletzt verwendet</div><table class="wd-rec"><tr><th>Name</th><th>Status</th><th>Geändert</th></tr>${this.daten.dokumente.map(d => `<tr data-a="oeffneDok" data-v="${d.id}"><td>📄 ${esc(d.titel)}</td><td>${d.status === 'versendet' ? 'versendet' : 'Entwurf'}</td><td>${esc(d.datum)}</td></tr>`).join('') || '<tr><td colspan="3" class="mu">Noch keine Dokumente.</td></tr>'}</table></div></div>`;
  }
  async a_vorlage(v) {
    const t = VORLAGEN[v]; const personen = await api.get('/api/personen');
    const r = await this.shell.dialog({ titel: t.titel, breite: 500, html: `<label>Empfängerin / Empfänger</label><input name="an" list="wd-p" autocomplete="off" placeholder="Name eingeben"><datalist id="wd-p">${personen.map(p => `<option value="${esc(p.name)} #${esc(p.key)}">${esc(p.info)}</option>`).join('')}</datalist><p class="mu">Anschrift wird aus den Vorgangsdaten übernommen, soweit bekannt.</p>`, knoepfe: [['Weiter', 'pri'], ['Ohne Empfänger'], ['Abbrechen']] });
    if (r.knopf === 2) return;
    const m = /#(\S+)$/.exec(r.werte.an || ''); const key = r.knopf === 0 && m ? m[1] : null;
    const p = key ? personen.find(x => x.key === key) : null;
    const k = key ? await api.get('/api/kontakt', { key }) : null;
    const an = p ? (p.typ === 'buerger' ? [k && k.anschrift ? '' : '', p.name, ...(p.anschrift ? p.anschrift.split(', ') : ['[Straße Nr.]', '[PLZ Ort]'])].filter(Boolean) : [p.name, '[Anschrift]']) : ['[Empfänger]', '[Straße Nr.]', '[PLZ Ort]'];
    const info = [['Tagebuchnummer', '[ ]'], ['Bearbeiter', 'PK Milovanovic'], ['Telefon', this.daten.wache.vorwahl + this.daten.ich.dw], ['E-Mail', this.daten.ich.mail], ['Datum', this.daten.heute]];
    const html = briefHtml({ an, info, betreff: t.betreff(), body: t.body(p ? { ...p, anrede: p.anrede } : null), edit: true });
    this.dok = { id: null, titel: p ? `${t.titel} ${p.name}` : t.titel, vorlage: v, vorlageName: t.titel, an: key, html, status: 'entwurf' }; this.gezeichnet = null; this.render();
  }
  a_oeffneDok(v) { const d = this.daten.dokumente.find(x => x.id === +v); if (!d) return; this.dok = { id: d.id, titel: d.titel, vorlage: d.vorlage, vorlageName: (VORLAGEN[d.vorlage] || {}).titel, an: d.an, html: d.inhalt, status: d.status }; this.gezeichnet = null; this.render(); }
  a_zurueck() { this.sichern(); this.dok = null; this.gezeichnet = null; this.render(); }
  a_fett() { document.execCommand('bold'); } a_kursiv() { document.execCommand('italic'); } a_unter() { document.execCommand('underline'); }
  sichern() { const p = $('.druck', this.el); if (p && this.dok) this.dok.html = p.innerHTML; }
  async a_speichern() { this.sichern(); const r = await this.aktion('dokument', { id: this.dok.id, titel: this.dok.titel, vorlage: this.dok.vorlage, an: this.dok.an, inhalt: this.dok.html }); this.dok.id = r.id; }
  async a_senden() {
    this.sichern(); const html = this.dok.html;
    if (/\[[^\]]*\]/.test(html.replace(/<[^>]+>/g, ''))) { const r = await this.shell.dialog({ titel: 'Platzhalter', html: '<p>Im Dokument stehen noch Platzhalter in eckigen Klammern. Trotzdem versenden?</p>', knoepfe: [['Trotzdem versenden', 'pri'], ['Zurück']] }); if (r.knopf !== 0) return; }
    const r = await this.aktion('dokument', { id: this.dok.id, titel: this.dok.titel, vorlage: this.dok.vorlage, an: this.dok.an, inhalt: html, senden: true });
    this.dok.id = r.id; this.dok.status = 'versendet'; this.dok.html = html.replace(/ contenteditable="true"/g, ''); this.gezeichnet = null; this.render();
    this.shell.hinweis('Unterschrieben. Das Schreiben geht mit der Tagespost über die Poststelle raus.');
  }
}
export default Word;
