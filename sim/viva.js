'use strict';
// ViVA (Vorgangsbearbeitung): Vorgänge anlegen, Felder selbst ausfüllen, Prüfung, Abschluss und Abgabe.
// Was falsch oder unvollständig erfasst wird, kommt Tage später als Rückläufer von der sachbearbeitenden Stelle zurück.
const K = require('./kalender.js');
const D = require('./daten.js');
const C = require('./kern.js');

const fehler = t => ({ fehler: t });
const V = S => S.viva || (S.viva = { vorgaenge: [], fund: [], eingang: [], n: 317, fn: 41 });
const vorgang = (S, id) => V(S).vorgaenge.find(v => v.id === +id);
const norm = s => String(s || '').toLowerCase().replace(/[\s\-./]/g, '');

function nummer(S) { const x = V(S); x.n++; const lfd = String(x.n).padStart(6, '0'); const pruef = (x.n * 7 + 3) % 9 + 1; return `${D.WACHE.dienststellennr}-${lfd}-${String(K.jahr(S.zeit)).slice(2)}/${pruef}`; }
const leer = () => ({ delikt: '', tatzeit: '', tatort: '', tv: '', sachen: [], schaden: '', sachverhalt: '', abgabe: '', fahndung: false, strafantrag: false, zeugen: '' });

// ---------- Anlegen
function neu(S, { besucher, art = 'Strafanzeige', eingang }) {
  const T = require('./tresen.js');
  const b = besucher ? T.besucher(S, besucher) : null;
  if (b && b.vorgang) return { ok: true, id: b.vorgang };
  const v = { id: C.nid(S), nr: nummer(S), art, status: 'entwurf', angelegt: S.zeit, geaendert: S.zeit, besucher: b ? b.id : null, eingang: eingang || null, bid: b ? b.bid : null, f: leer(), rueck: [], abschluesse: 0, notverfahren: !!S.it && S.it.vivaAus };
  if (b) b.vorgang = v.id;
  const e = eingang && V(S).eingang.find(x => x.id === +eingang); if (e) { e.vorgang = v.id; e.status = 'übernommen'; v.bid = e.bid; v.f.sachverhalt = ''; }
  V(S).vorgaenge.push(v); if (V(S).vorgaenge.length > 600) V(S).vorgaenge.splice(0, 100);
  return { ok: true, id: v.id };
}
function aendern(S, { id, f }) {
  const v = vorgang(S, id); if (!v) return fehler('Vorgang nicht gefunden');
  if (v.status === 'abgeschlossen') return fehler('Der Vorgang ist abgeschlossen und abgegeben.');
  const erlaubt = Object.keys(leer());
  for (const [k, w] of Object.entries(f || {})) if (erlaubt.includes(k)) v.f[k] = k === 'sachen' ? (Array.isArray(w) ? w.slice(0, 6).map(s => ({ bez: String(s.bez || '').slice(0, 120), nummer: String(s.nummer || '').slice(0, 60), wert: String(s.wert || '').slice(0, 20) })) : []) : typeof v.f[k] === 'boolean' ? !!w : String(w).slice(0, k === 'sachverhalt' ? 4000 : 300);
  v.geaendert = S.zeit;
  return { ok: true };
}

// ---------- Prüfung (was ViVA selbst sieht: Pflichtfelder und Plausibilität, nicht die Wahrheit)
function pruefung(S, v) {
  const p = []; const f = v.f;
  if (v.art === 'Strafanzeige') {
    if (!f.delikt) p.push({ s: 'f', text: 'Delikt fehlt', feld: 'delikt' });
    if (!f.tatzeit.trim()) p.push({ s: 'f', text: 'Tatzeit fehlt', feld: 'tatzeit' });
    if (!f.tatort.trim()) p.push({ s: 'f', text: 'Tatort fehlt', feld: 'tatort' });
    if (!v.bid) p.push({ s: 'f', text: 'Anzeigende/geschädigte Person fehlt (Personalien)', feld: 'personen' });
    else if (!personalienBekannt(S, v)) p.push({ s: 'f', text: 'Personalien nicht geprüft (Ausweis)', feld: 'personen' });
    if (f.sachverhalt.trim().length < 80) p.push({ s: 'f', text: 'Sachverhalt zu kurz (mind. 80 Zeichen)', feld: 'sachverhalt' });
    if (!f.abgabe) p.push({ s: 'f', text: 'Abgabe an sachbearbeitende Stelle fehlt', feld: 'abgabe' });
    const del = D.DELIKTE[f.delikt];
    if (del && ['Diebstahl', 'Vermögen', 'Sachbeschädigung'].includes(del.gruppe) && !f.schaden.trim() && !f.sachen.some(s => s.wert)) p.push({ s: 'w', text: 'Schadenshöhe nicht angegeben', feld: 'schaden' });
    if (f.sachen.some(s => s.nummer.trim()) && !f.fahndung && del && del.gruppe === 'Diebstahl') p.push({ s: 'w', text: 'Individualnummer erfasst, aber keine Sachfahndung (INPOL) angestoßen', feld: 'sachen' });
    if (del && f.abgabe && del.abgabe !== f.abgabe) p.push({ s: 'w', text: `Für „${del.name}“ ist üblicherweise ${D.STELLEN[del.abgabe]} zuständig`, feld: 'abgabe' });
    if (del && ['beleidigung', 'sachbeschaedigung', 'koerperverletzung'].includes(f.delikt) && !f.strafantrag) p.push({ s: 'w', text: 'Antragsdelikt: Strafantrag nicht vermerkt', feld: 'delikt' });
  }
  return p;
}
function personalienBekannt(S, v) { if (v.besucher) { const b = require('./tresen.js').besucher(S, v.besucher); return !!(b && b.personalien); } return !!v.eingang; }

// ---------- Abschluss gegen die Wahrheit messen
function wahrheit(S, v) {
  if (v.besucher) { const b = require('./tresen.js').besucher(S, v.besucher); return b && b.wahr; }
  if (v.eingang) { const e = V(S).eingang.find(x => x.id === v.eingang); return e && e.wahr; }
  return null;
}
function bekannt(S, v, k) { if (v.besucher) { const b = require('./tresen.js').besucher(S, v.besucher); return !!(b && b.fakten[k] && b.fakten[k].bekannt); } return true; }
function messen(S, v) {
  const w = wahrheit(S, v); if (!w) return [];
  const f = v.f; const m = [];
  if (w.kein) { m.push({ k: 'kein', text: 'Kein Straftatbestand erkennbar – Vorgang hätte nicht als Strafanzeige aufgenommen werden dürfen.' }); return m; }
  if (f.delikt !== w.delikt && !(w.deliktOk || []).includes(f.delikt)) m.push({ k: 'delikt', text: `Delikt falsch erfasst („${(D.DELIKTE[f.delikt] || {}).name || f.delikt}“). Nach dem Sachverhalt liegt ${D.DELIKTE[w.delikt].name} (${D.DELIKTE[w.delikt].par}) vor.` });
  const zust = D.DELIKTE[w.delikt].abgabe; if (f.abgabe !== zust) m.push({ k: 'abgabe', text: `Falsch abgegeben. Zuständig ist ${D.STELLEN[zust]}.`, weiter: zust });
  const ort = norm(f.tatort); if (w.ortStich && !w.ortStich.some(s => ort.includes(norm(s)))) m.push({ k: 'tatort', text: 'Tatort ungenau oder falsch. Bitte genaue Örtlichkeit nachtragen.', frage: 'wo' });
  if (w.tag != null) { const d = K.datum(w.tag); const tz = f.tatzeit.replace(/\s/g, ''); if (!tz.includes(d.slice(0, 6)) && !tz.includes(d.slice(0, 5)) && !tz.includes(`${+d.slice(0, 2)}.${+d.slice(3, 5)}.`)) m.push({ k: 'tatzeit', text: `Tatzeit fehlt oder passt nicht (Datum).`, frage: 'wann' }); }
  if (w.nummer) { const ok = f.sachen.some(s => norm(s.nummer).includes(norm(w.nummer))) || norm(f.sachverhalt).includes(norm(w.nummer)) || norm(f.tv).includes(norm(w.nummer)); if (!ok) m.push({ k: 'nummer', text: w.nummerArt === 'iban' ? 'Empfängerkonto (IBAN) des Täters fehlt – ohne das keine Kontoermittlung.' : w.nummerArt === 'kennzeichen' ? 'Kennzeichen fehlt oder ist falsch erfasst.' : 'Rahmen-/Seriennummer fehlt oder ist falsch – keine Sachfahndung möglich.', frage: 'nummer' }); }
  if (w.fahndung && !f.fahndung) m.push({ k: 'fahndung', text: 'Sachfahndung (INPOL) nicht veranlasst.' });
  if (w.wert) { const ang = zahl(f.schaden) || f.sachen.reduce((a, s) => a + (zahl(s.wert) || 0), 0); if (!ang || Math.abs(ang - w.wert) / w.wert > (w.wertTol || 0.15)) m.push({ k: 'wert', text: `Schadenshöhe fehlt oder passt nicht zu den Angaben.`, frage: 'wert' }); }
  const sv = f.sachverhalt.toLowerCase(); const treffer = (w.stich || []).filter(s => sv.includes(s)).length; if (sv.length < 120 || treffer < 2) m.push({ k: 'sachverhalt', text: 'Sachverhalt zu dünn. Der Tathergang ist so nicht nachvollziehbar.', frage: 'was' });
  if (w.antrag && !f.strafantrag) m.push({ k: 'strafantrag', text: 'Strafantrag fehlt. Ohne Antrag wird das Verfahren voraussichtlich eingestellt.' });
  return m;
}
const zahl = s => { const t = String(s || '').replace(/\./g, '').replace(',', '.').match(/\d+(\.\d+)?/); return t ? +t[0] : 0; };

function abschliessen(S, { id }) {
  const v = vorgang(S, id); if (!v) return fehler('Vorgang nicht gefunden');
  if (v.status === 'abgeschlossen') return fehler('Schon abgeschlossen.');
  if (S.it && S.it.vivaAus) return fehler('ViVA ist gestört: Abschluss und Abgabe sind gerade nicht möglich. Bitte im Notverfahren auf Papier weiterarbeiten.');
  const fehlt = pruefung(S, v).filter(p => p.s === 'f'); if (fehlt.length) return fehler('Abschluss nicht möglich: ' + fehlt.map(p => p.text).join('; '));
  v.status = 'abgeschlossen'; v.abgeschlossen = S.zeit; v.abschluesse++;
  const m = messen(S, v); v.mangel = m;
  const stelle = v.f.abgabe; const r = C.R(S);
  if (m.length) C.um(S, K.inDiensttagen(S.zeit, r.int(1, 3)) + r.int(8 * 60, 13 * 60), 'viva', { was: 'rueck', id: v.id });
  else { C.wert(S, { justiz: v.abschluesse === 1 ? 0.6 : 0.2 }, `Vorgang sauber erfasst: ${v.nr}`); if (v.rueck.length) v.rueck[v.rueck.length - 1].erledigt = S.zeit; }
  require('./faelle.js').ereignis(S, { typ: 'viva_abschluss', id: v.id, mangel: m.length });
  return { ok: true, nr: v.nr };
}
// Bescheinigung über die Anzeigenerstattung (nach dem Speichern/Abschließen)
function bescheinigung(S, { id }) {
  const v = vorgang(S, id); if (!v) return fehler('Vorgang nicht gefunden');
  if (v.status === 'entwurf' && pruefung(S, v).some(p => p.s === 'f')) return fehler('Erst Pflichtfelder ausfüllen, dann lässt sich die Bescheinigung drucken.');
  v.bescheinigung = S.zeit;
  const T = require('./tresen.js'); const b = v.besucher && T.besucher(S, v.besucher);
  if (b && b.status === 'gespraech') { b.bescheinigung = S.zeit; b.dialog.push({ von: 'MIL', text: `Hier ist Ihre Bescheinigung über die Anzeigenerstattung mit dem Aktenzeichen ${v.nr}.`, z: S.zeit }); b.dialog.push({ von: b.sprecher, text: 'Danke, die brauche ich für die Versicherung.', z: S.zeit }); }
  require('./faelle.js').ereignis(S, { typ: 'viva_bescheinigung', id: v.id });
  return { ok: true };
}

// ---------- Rückläufer
function termin(S, d) {
  if (d.was === 'rueck') {
    const v = vorgang(S, d.id); if (!v || v.status !== 'abgeschlossen' || !v.mangel || !v.mangel.length) return;
    const m = v.mangel; const stelle = v.f.abgabe;
    const vonKey = stelle === 'ET' ? (S.welt.beamte.find(b => b.fkt === 'ET') || {}).id : 'x:' + (C.STELLE_X[stelle] || 'kk21');
    v.status = 'zurueck'; v.rueck.push({ z: S.zeit, von: vonKey, punkte: m.map(x => x.text) });
    const nachfragen = m.filter(x => x.frage && !bekannt(S, v, x.frage));
    const p = C.person(S, vonKey);
    if (m.some(x => x.k === 'kein')) { C.mail(S, { von: vonKey, betreff: `Rückläufer ${v.nr}`, text: `Hallo,\n\nzum Vorgang ${v.nr}: ${m[0].text} Die StA wird das sofort einstellen. Wir haben ihn als „kein Anfangsverdacht“ zurückgestellt. Bitte künftig vorher prüfen – das bindet bei uns Zeit.\n\nGruß\n${p.vname || p.name}`, kat: 'Rückläufer' }); C.wert(S, { justiz: -1.5 }, 'Anzeige ohne Straftat'); v.status = 'abgeschlossen'; v.mangel = []; return; }
    C.mail(S, { von: vonKey, betreff: `Rückläufer ${v.nr} – bitte nachbessern`, text: `Hallo,\n\nden Vorgang ${v.nr} (${(D.DELIKTE[v.f.delikt] || {}).name || v.art}) geben wir zur Nachbearbeitung zurück:\n\n${m.map(x => '– ' + x.text).join('\n')}\n\n${nachfragen.length ? 'Die fehlenden Angaben bitte bei der anzeigenden Person nachfragen (Telefon steht hoffentlich im Vorgang). ' : ''}Danach bitte korrigiert erneut abgeben.\n\nDanke und Gruß\n${p.vname || p.name}`, kat: 'Rückläufer', wichtig: m.length > 2 });
    C.wert(S, { justiz: -0.5 * m.length }, `Rückläufer ${v.nr}`);
    C.um(S, K.inDiensttagen(S.zeit, 5) + 9 * 60, 'viva', { was: 'mahnung', id: v.id, n: v.rueck.length });
  }
  if (d.was === 'mahnung') {
    const v = vorgang(S, d.id); if (!v || v.status !== 'zurueck' || v.rueck.length !== d.n) return;
    C.mail(S, { von: 'steinbach', betreff: `Offener Rückläufer ${v.nr}`, text: `Herr Milovanovic,\n\nder Rückläufer zu ${v.nr} liegt seit einer Woche bei Ihnen. Die Kollegen warten. Bitte heute erledigen.\n\nSteinbach` }); C.wert(S, { wachleitung: -1.5, justiz: -1 }, 'Rückläufer liegen gelassen');
  }
  if (d.was === 'eingang') onlinewache(S, d.typ);
  if (d.was === 'eigentuemer') require('./faelle/wache.js').eigentuemerTermin(S, d);
}

// ---------- Onlinewache (Internetwache): schriftliche Anzeigen, die übernommen oder abgelehnt werden
const ONLINE = ['fahrrad', 'warenbetrug', 'zerkratzt', 'taschendieb', 'beleidigung', 'hecke'];
function onlinewache(S, typ) {
  const T = require('./tresen.js'); const r = C.R(S); typ = typ || r.pick(ONLINE);
  const b = T.neuerBuerger(S, r); const x = T.ANLIEGEN[typ](S, r, b);
  // Schriftlich fehlt oft etwas: ein Fakt bleibt weg und muss per Rückfrage geholt werden
  const keys = Object.keys(x.fakten).filter(k => ['was', 'wann', 'wo', 'sache', 'nummer', 'wert', 'wer', 'beweise'].includes(k));
  const fehlt = x.wahr.nummer && r.chance(0.5) ? 'nummer' : r.chance(0.4) ? r.pick(['wann', 'wo', 'wert']) : null;
  const text = keys.filter(k => k !== fehlt && x.fakten[k] && x.fakten[k] !== '—').map(k => x.fakten[k]).join(' ');
  const e = { id: C.nid(S), z: S.zeit, bid: b.id, typ, titel: x.titel, text: `${x.eroeffnung} ${text}`, fakten: x.fakten, fehlt, wahr: x.wahr, erwartet: x.erwartet, status: 'neu', nachgefragt: false };
  if (fehlt === 'wert' && x.wahr.wert) e.wahrWertFehlt = true;
  V(S).eingang.push(e); if (V(S).eingang.length > 200) V(S).eingang.shift();
  C.toast(S, 'viva', 'ViVA · Onlinewache', `Neue Internetanzeige: ${x.titel}`, { viva: 'eingang' });
  return e;
}
function eingangAblehnen(S, { id, grund }) {
  const e = V(S).eingang.find(x => x.id === +id); if (!e || e.status !== 'neu') return fehler('Eingang nicht gefunden');
  e.status = 'abgelehnt'; e.grund = String(grund || '').slice(0, 300);
  const p = C.person(S, 'b:' + e.bid);
  if (e.wahr.kein) { C.wert(S, { buerger: 0.3, justiz: 0.5 }, 'Onlineanzeige ohne Straftat richtig abgelehnt'); C.gesendet(S, { an: 'b:' + e.bid, betreff: `Ihre Internetanzeige: ${e.titel}`, text: `${C.anredeZeile(p)},\n\n${e.grund || 'nach Prüfung liegt keine Straftat vor.'}\n\nMit freundlichen Grüßen\n${D.ICH.name}\n${D.WACHE.name}` }); }
  else { C.wert(S, { buerger: -2, wachleitung: -1.5 }, 'Onlineanzeige zu Unrecht abgelehnt'); C.um(S, K.inDiensttagen(S.zeit, 2) + 10 * 60, 'mail', { von: 'steinbach', betreff: `Beschwerde ${p.name}: Internetanzeige abgelehnt`, text: `Herr Milovanovic,\n\n${p.name} beschwert sich, dass die Internetanzeige „${e.titel}“ abgelehnt wurde. Das ist eine Straftat und gehört aufgenommen. Bitte holen Sie das nach.\n\nSteinbach` }); }
  return { ok: true };
}
// Rückfrage per Mail an die anzeigende Person: Antwort enthält die erfragten Fakten
function eingangNachfragen(S, { id, text }) {
  const e = V(S).eingang.find(x => x.id === +id); if (!e) return fehler('Eingang nicht gefunden');
  const T = require('./tresen.js'); const keys = T.zuordnen(text); const p = C.person(S, 'b:' + e.bid);
  C.gesendet(S, { an: 'b:' + e.bid, betreff: `Rückfrage zu Ihrer Internetanzeige (${e.titel})`, text });
  const antworten = keys.map(k => e.fakten[k]).filter(Boolean);
  e.nachgefragt = true;
  C.spaeter(S, C.R(S).int(25, 180), 'mail', { von: 'b:' + e.bid, betreff: `AW: Rückfrage zu Ihrer Internetanzeige (${e.titel})`, text: `Guten Tag,\n\n${antworten.length ? antworten.join('\n\n') : 'ich verstehe nicht ganz, was Sie noch brauchen. Ich habe doch alles geschrieben.'}\n\nViele Grüße\n${p.name}` });
  return { ok: true };
}

// ---------- Fundsachen
function fundAnnehmen(S, { besucher, bez, fundort, finderlohn, wert }) {
  const T = require('./tresen.js'); const b = T.besucher(S, besucher); if (!b || b.status !== 'gespraech') return fehler('Kein laufendes Gespräch.');
  if (!b.wahr.fund) return fehler('Hier wird nichts abgegeben.');
  if (!bez || bez.trim().length < 5) return fehler('Bitte die Fundsache beschreiben.');
  const x = V(S); x.fn++;
  const fs = { id: C.nid(S), nr: `F-${String(K.jahr(S.zeit)).slice(2)}-${String(x.fn).padStart(4, '0')}`, bez: bez.slice(0, 200), fundort: String(fundort || '').slice(0, 160), finder: b.bid, finderPersonalien: b.personalien, finderlohn: !!finderlohn, wert: String(wert || ''), z: S.zeit, status: 'verwahrt', wahr: b.wahr, log: [{ z: S.zeit, text: 'Angenommen am Wachtresen' }] };
  x.fund.push(fs); b.fund = fs.id;
  b.dialog.push({ von: 'MIL', text: `Ich nehme das an und trage es ins Fundbuch ein, Nummer ${fs.nr}. Hier ist Ihre Quittung.`, z: S.zeit }); b.bescheinigung = S.zeit;
  const ok = (b.wahr.ausweis ? /ausweis/i.test(bez) : true) && (b.wahr.wert ? zahl(fs.wert) === b.wahr.wert || zahl(bez) === b.wahr.wert : true);
  if (!b.personalien) fs.mangel = 'Finder ohne Personalien';
  else if (!ok) fs.mangel = 'Beschreibung unvollständig';
  // Eigentümer meldet sich (oder lässt sich über Ausweis ermitteln)
  if (b.wahr.ausweis) fs.ermittelbar = true;
  else C.um(S, K.inDiensttagen(S.zeit, C.R(S).int(1, 4)) + C.R(S).int(8 * 60, 14 * 60), 'viva', { was: 'eigentuemer', id: fs.id });
  return { ok: true, id: fs.id };
}

function ansicht(S, q = {}) {
  const x = V(S); const T = require('./tresen.js');
  const liste = x.vorgaenge.slice(-120).reverse().map(v => ({ id: v.id, nr: v.nr, art: v.art, status: v.status, delikt: (D.DELIKTE[v.f.delikt] || {}).name || '', name: v.bid ? C.person(S, 'b:' + v.bid).name : '', angelegt: K.datum(v.angelegt) + ' ' + K.uhr(v.angelegt), rueck: v.rueck.length, abgabe: v.f.abgabe, heute: K.tagBeginn(v.angelegt) === K.tagBeginn(S.zeit) }));
  let sel = null;
  if (q.id) {
    const v = vorgang(S, q.id);
    if (v) {
      const b = v.besucher && T.besucher(S, v.besucher); const e = v.eingang && x.eingang.find(y => y.id === v.eingang);
      const pers = v.bid ? (b ? T.personalien(S, b) : (() => { const p = C.buerger(S, v.bid); return { name: `${p.n}, ${p.v}`, geb: p.geb, anschrift: T.adr(p), tel: p.tel, mail: p.mail }; })()) : null;
      sel = { ...v, wahr: undefined, mangel: undefined, angelegtText: K.datum(v.angelegt) + ' ' + K.uhr(v.angelegt), personalien: pers, notizen: b ? Object.entries(b.fakten).filter(([, f]) => f.bekannt).map(([k, f]) => ({ k, label: (T.FRAGEN[k] || {}).label || k, text: f.text })) : e ? [{ k: 'text', label: 'Text der Internetanzeige', text: e.text }] : [], pruefung: pruefung(S, v), rueck: v.rueck.map(r => ({ ...r, datum: K.datum(r.z), vonName: C.person(S, r.von).name })) };
    }
  }
  return {
    liste, sel, delikte: Object.entries(D.DELIKTE).map(([k, d]) => ({ k, name: d.name, par: d.par })), stellen: Object.entries(D.STELLEN).map(([k, n]) => ({ k, name: n })),
    eingang: x.eingang.filter(e => e.status === 'neu' || S.zeit - e.z < 3 * K.TAG).slice(-30).reverse().map(e => ({ id: e.id, titel: e.titel, text: e.text, status: e.status, z: K.datum(e.z) + ' ' + K.uhr(e.z), name: C.person(S, 'b:' + e.bid).name, mail: C.buerger(S, e.bid).mail, vorgang: e.vorgang || null, nachgefragt: e.nachgefragt })),
    fund: x.fund.slice(-60).reverse().map(f => ({ id: f.id, nr: f.nr, bez: f.bez, fundort: f.fundort, status: f.status, z: K.datum(f.z), finder: C.person(S, 'b:' + f.finder).name, finderlohn: f.finderlohn, log: f.log.map(l => ({ ...l, datum: K.datum(l.z) })) })),
    zaehler: { offen: x.vorgaenge.filter(v => v.status !== 'abgeschlossen').length, zurueck: x.vorgaenge.filter(v => v.status === 'zurueck').length, eingang: x.eingang.filter(e => e.status === 'neu').length, fund: x.fund.filter(f => f.status === 'verwahrt').length },
    tresen: (() => { const a = T.aktiv(S); return a ? { id: a.id, titel: a.titel, vorgang: a.vorgang, fund: a.wahr.fund } : null; })(),
    gestoert: !!(S.it && S.it.vivaAus),
  };
}

module.exports = { V, vorgang, neu, aendern, pruefung, messen, abschliessen, bescheinigung, termin, onlinewache, eingangAblehnen, eingangNachfragen, fundAnnehmen, ansicht, nummer };
