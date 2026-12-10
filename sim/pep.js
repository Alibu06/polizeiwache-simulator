'use strict';
// Personaleinsatzplanung (PEP): Schichtplan der fünf Dienstgruppen, Abwesenheiten, Ersatz aus dem Frei, Gerechtigkeitsliste.
// Wahrheit und Plan sind getrennt: Was nicht im PEP steht, weiß die Dienstgruppe nicht – bis jemand fehlt.
const K = require('./kalender.js');
const D = require('./daten.js');
const C = require('./kern.js');

const fehler = t => ({ fehler: t });
const pep = S => S.pep || (S.pep = { zu: [], anfragen: [], hist: [], log: [] });

function schichtVon(dgr, tag) { if (!dgr) return ''; return D.RHYTHMUS[((K.tagIndex(tag) + D.VERSATZ[dgr]) % 10 + 10) % 10]; }
function gruppeIn(tag, schicht) { return D.DGR.find(g => schichtVon(g, tag) === schicht); }
const schichtBeamte = S => S.welt.beamte.filter(b => b.dgr);

// Abwesenheit an einem Tag (nur eingetragene, wenn plan=true)
function abwesenheit(S, bid, tag, plan) { tag = K.tagBeginn(tag); return S.abw.find(a => a.b === bid && !a.storniert && (plan ? a.eingetragen && (a.planVon != null ? a.planVon : a.von) <= tag && (a.planBis != null ? a.planBis : a.bis) > tag : !a.nurPlan && a.von <= tag && a.bis > tag)) || null; }
// Wo arbeitet jemand an einem Tag? Eigene Schicht oder Zuteilung (Ersatz)
function dienstAm(S, bid, tag, plan) {
  tag = K.tagBeginn(tag); const b = C.beamter(S, bid);
  const zu = pep(S).zu.filter(z => z.b === bid && z.tag === tag && (!plan || z.status !== 'abgesagt'));
  const weg = zu.find(z => z.art === 'tausch');
  if (abwesenheit(S, bid, tag, plan)) return { schicht: '', abw: abwesenheit(S, bid, tag, plan) };
  if (weg) return { schicht: weg.schicht, zu: weg };
  const eigen = schichtVon(b.dgr, tag);
  const extra = zu.find(z => z.art === 'frei' && z.status !== 'abgesagt');
  if (extra) return { schicht: extra.schicht, zu: extra, eigen };
  return { schicht: eigen };
}
// Besetzung einer Schicht. plan=true: so wie es im PEP steht; sonst die Wirklichkeit
function besetzung(S, tag, schicht, plan = true) {
  tag = K.tagBeginn(tag); const g = gruppeIn(tag, schicht);
  const leute = [];
  for (const b of schichtBeamte(S)) {
    const d = dienstAm(S, b.id, tag, plan);
    if (d.schicht === schicht) leute.push({ b, zu: d.zu || null });
  }
  // Wirklichkeit: zugesagte Ersatzkräfte kommen, offene Anfragen nicht
  const fehlen = schichtBeamte(S).filter(b => b.dgr === g && dienstAm(S, b.id, tag, plan).abw).map(b => ({ b, abw: dienstAm(S, b.id, tag, plan).abw }));
  const def = D.SCHICHTEN[schicht];
  return { tag, schicht, dgr: g, ist: leute.length, soll: def.soll, min: def.min, leute, fehlen };
}

// Kandidaten für Ersatz: frei an dem Tag, Ruhezeit 11 h eingehalten, nicht abwesend
function ruhezeitOk(S, bid, tag, schicht) {
  const s = D.SCHICHTEN[schicht]; const beginn = tag + s.von, ende = tag + s.bis;
  for (const dt of [-1, 0, 1]) {
    const t = tag + dt * K.TAG; if (dt === 0) continue;
    const d = dienstAm(S, bid, t, true); if (!d.schicht) continue;
    const x = D.SCHICHTEN[d.schicht]; const b2 = t + x.von, e2 = t + x.bis;
    if (dt < 0 && beginn - e2 < 11 * 60) return false;
    if (dt > 0 && b2 - ende < 11 * 60) return false;
  }
  return true;
}
function kandidaten(S, tag, schicht) {
  tag = K.tagBeginn(tag);
  const liste = [];
  for (const b of schichtBeamte(S)) {
    if (b.fkt === 'DGL') continue;
    const d = dienstAm(S, b.id, tag, true);
    if (d.schicht || d.abw) continue;
    const anfrage = pep(S).anfragen.find(a => a.b === b.id && a.tag === tag && a.schicht === schicht && a.status === 'offen');
    const hinweise = [];
    const ruhe = ruhezeitOk(S, b.id, tag, schicht); if (!ruhe) hinweise.push('Ruhezeit unter 11 Stunden');
    if (b.tz) hinweise.push('Teilzeit');
    const gestern = dienstAm(S, b.id, tag - K.TAG, true).schicht, morgen = dienstAm(S, b.id, tag + K.TAG, true).schicht;
    if (gestern) hinweise.push(`am Vortag ${D.SCHICHTEN[gestern].name}`); if (morgen) hinweise.push(`am Folgetag ${D.SCHICHTEN[morgen].name}`);
    const urlaubBald = S.abw.find(a => a.b === b.id && a.art === 'urlaub' && a.eingetragen && a.von > tag && a.von - tag <= 2 * K.TAG); if (urlaubBald) hinweise.push('Urlaub ab ' + K.datumKurz(urlaubBald.von));
    liste.push({ id: b.id, name: `${b.n}, ${b.v}`, dg: b.dg, dgr: b.dgr, frei: b.frei, ueber: b.ueber, ruhe, hinweise, anfrage: anfrage ? anfrage.id : null, abgelehnt: pep(S).anfragen.some(a => a.b === b.id && a.tag === tag && a.schicht === schicht && a.status === 'abgelehnt') });
  }
  return liste.sort((a, b) => (b.ruhe - a.ruhe) || a.frei - b.frei || a.ueber - b.ueber);
}

// ---------- Aktionen im PEP
// Abwesenheit eintragen (Krankmeldung, Urlaub, Gericht …)
function eintragen(S, { b, art, von, bis, notiz }) {
  const be = C.beamter(S, b); if (!be) return fehler('Person nicht gefunden');
  if (!D.ABW[art]) return fehler('Unbekannte Abwesenheitsart');
  const v = K.tagBeginn(+von), e = K.tagBeginn(+bis) + K.TAG; if (!(e > v)) return fehler('Das Bis-Datum liegt vor dem Von-Datum.');
  // passende echte Meldung übernehmen, sonst neue Abwesenheit (z. B. Urlaub, den der Spieler genehmigt hat)
  const echt = S.abw.find(a => a.b === b && a.art === art && !a.eingetragen && a.von < e && a.bis > v && !a.storniert);
  if (echt) { echt.eingetragen = true; echt.planVon = v; echt.planBis = e; echt.notiz = notiz || ''; echt.eingetragenAm = S.zeit; }
  else S.abw.push({ id: C.nid(S), b, art, von: v, bis: e, eingetragen: true, quelle: 'spieler', notiz: notiz || '', eingetragenAm: S.zeit, nurPlan: true });
  protokoll(S, `${D.ABW[art].name}: ${be.n}, ${be.v} ${K.datumKurz(v)}–${K.datumKurz(e - 1)}`);
  require('./faelle.js').ereignis(S, { typ: 'pep_abw', b, art, von: v, bis: e });
  return { ok: true };
}
function austragen(S, { id }) {
  const a = S.abw.find(x => x.id === +id); if (!a) return fehler('Eintrag nicht gefunden');
  if (a.nurPlan) S.abw.splice(S.abw.indexOf(a), 1); else a.eingetragen = false;
  protokoll(S, `Abwesenheit gelöscht: ${C.beamter(S, a.b).n} (${D.ABW[a.art].kurz})`);
  return { ok: true };
}
// Ersatz anfragen: Kollegin/Kollege antwortet per Teams (kann ablehnen)
function anfragen(S, { b, tag, schicht }) {
  tag = K.tagBeginn(+tag); const be = C.beamter(S, b); if (!be) return fehler('Person nicht gefunden');
  if (!kandidaten(S, tag, schicht).some(k => k.id === b)) return fehler(`${be.n} ist für diese Schicht nicht verfügbar.`);
  if (pep(S).anfragen.some(a => a.b === b && a.tag === tag && a.schicht === schicht && a.status === 'offen')) return fehler('Die Anfrage läuft schon.');
  const a = { id: C.nid(S), b, tag, schicht, status: 'offen', z: S.zeit };
  pep(S).anfragen.push(a);
  C.teamsIch(S, b, `Hi ${be.v}, kannst du am ${K.WT_LANG[K.wochentag(tag)]}, ${K.datumKurz(tag)} den ${D.SCHICHTEN[schicht].name} (DGr ${gruppeIn(tag, schicht)}) übernehmen? Ist aus dem Frei, Ausgleich wie üblich.`);
  const r = C.R(S);
  // Bereitschaft: je öfter schon geholt und je schlechter die Stimmung, desto eher ein Nein
  const p = 0.85 - be.frei * 0.09 - (65 - be.stimmung) * 0.01 - (be.kinder && schicht === 'N' ? 0.15 : 0) - (kandidaten(S, tag, schicht).find(k => k.id === b).ruhe ? 0 : 0.3);
  a.ja = r() < Math.max(0.1, Math.min(0.95, p));
  C.um(S, S.zeit + r.int(4, 35), 'pep', { was: 'antwort', id: a.id });
  protokoll(S, `Anfrage an ${be.n}, ${be.v}: ${K.datumKurz(tag)} ${schicht}`);
  return { ok: true };
}
// Anordnen: geht immer, kostet aber Stimmung (und fällt auf, wenn es sich häuft)
function anordnen(S, { b, tag, schicht, grund }) {
  tag = K.tagBeginn(+tag); const be = C.beamter(S, b); if (!be) return fehler('Person nicht gefunden');
  const k = kandidaten(S, tag, schicht).find(x => x.id === b); if (!k) return fehler(`${be.n} ist für diese Schicht nicht verfügbar.`);
  if (!k.ruhe) return fehler('Anordnung nicht möglich: Die Ruhezeit von 11 Stunden wäre unterschritten.');
  zuteilen(S, be, tag, schicht, 'angeordnet');
  be.stimmung = Math.max(10, be.stimmung - 8);
  C.teamsIch(S, b, `${be.v}, ich muss dich leider für ${K.WT[K.wochentag(tag)]} ${K.datumKurz(tag)} in den ${D.SCHICHTEN[schicht].name} einplanen (angeordnet${grund ? ': ' + grund : ''}). Sorry, es ging nicht anders.`);
  C.spaeter(S, C.R(S).int(3, 20), 'teams', { von: b, text: be.stimmung < 40 ? 'Ernsthaft? Das ist jetzt schon das ' + (be.frei) + '. Mal. Ich komme, aber das spreche ich bei Steinbach an.' : 'Okay. Begeistert bin ich nicht, aber ich komme.' });
  const ang = pep(S).zu.filter(z => z.status === 'angeordnet' && z.z > S.zeit - 30 * K.TAG).length;
  if (ang >= 3 && !(S.pep.prGewarnt > S.zeit - 60 * K.TAG)) { S.pep.prGewarnt = S.zeit; C.um(S, K.naechsterDiensttag(S.zeit) + 9 * 60 + 20, 'mail', { von: 'x:pr', betreff: 'Häufung angeordneter Dienste PW Siegburg', text: `Sehr geehrter Herr Milovanovic,\n\nuns haben mehrere Kolleginnen und Kollegen der PW Siegburg angesprochen: In den letzten Wochen wurden auffällig oft Dienste aus dem Frei angeordnet statt angefragt. Nach der Dienstvereinbarung zur Arbeitszeit soll eine Anordnung die Ausnahme bleiben, und die Gerechtigkeitsliste ist zu beachten.\n\nBitte schildern Sie uns kurz, wie Sie die Vertretung derzeit organisieren.\n\nMit freundlichen Grüßen\nJörg Wiemer\nPersonalrat` }); C.wert(S, { kollegen: -2 }, 'Personalrat: zu viele Anordnungen'); }
  return { ok: true };
}
function zuteilen(S, be, tag, schicht, status) {
  const z = { id: C.nid(S), b: be.id, tag, schicht, art: 'frei', status, z: S.zeit };
  pep(S).zu.push(z); be.frei++; be.ueber += 8; be.letztesFrei = S.zeit;
  protokoll(S, `${be.n}, ${be.v} ${status === 'angeordnet' ? 'angeordnet' : 'zugesagt'}: ${K.datumKurz(tag)} ${schicht}`);
  fairness(S, be, tag, schicht);
  require('./faelle.js').ereignis(S, { typ: 'pep_zu', b: be.id, tag, schicht });
  return z;
}
// Gerechtigkeit: wer schon viel öfter geholt wurde als andere Verfügbare, beschwert sich
function fairness(S, be, tag, schicht) {
  const andere = kandidaten(S, tag, schicht).filter(k => k.id !== be.id && k.ruhe);
  const min = andere.length ? Math.min(...andere.map(k => k.frei)) : be.frei;
  if (be.frei - 1 >= min + 3) {
    C.spaeter(S, C.R(S).int(30, 120), 'teams', { von: be.id, text: `Mal ehrlich: Ich bin jetzt ${be.frei}× dieses Jahr aus dem Frei geholt worden. Laut Liste sind andere deutlich seltener dran. Schau da bitte nochmal drauf.` });
    C.wert(S, { kollegen: -1.2 }, 'Gerechtigkeitsliste nicht beachtet');
    pep(S).unfair = (pep(S).unfair || 0) + 1;
  } else if (andere.length && be.frei - 1 <= min) C.wert(S, { kollegen: 0.3 }, 'Gerechtigkeitsliste beachtet');
}
function zuteilungLoeschen(S, { id }) {
  const z = pep(S).zu.find(x => x.id === +id); if (!z) return fehler('Zuteilung nicht gefunden');
  if (z.tag + D.SCHICHTEN[z.schicht].von <= S.zeit) return fehler('Die Schicht hat schon begonnen.');
  z.status = 'abgesagt'; const be = C.beamter(S, z.b); be.frei = Math.max(0, be.frei - 1); be.ueber -= 8;
  C.teamsIch(S, z.b, `${be.v}, Entwarnung: Du wirst am ${K.datumKurz(z.tag)} doch nicht gebraucht. Danke trotzdem!`);
  protokoll(S, `Zuteilung zurückgenommen: ${be.n} ${K.datumKurz(z.tag)} ${z.schicht}`);
  return { ok: true };
}
function protokoll(S, text) { const p = pep(S); p.log.push({ z: S.zeit, text }); if (p.log.length > 200) p.log.shift(); }

// ---------- Termine
function termin(S, d) {
  if (d.was === 'antwort') {
    const a = pep(S).anfragen.find(x => x.id === d.id); if (!a || a.status !== 'offen') return;
    const be = C.beamter(S, a.b);
    // inzwischen anderweitig verplant oder krank?
    const k = kandidaten(S, a.tag, a.schicht).find(x => x.id === a.b);
    if (a.ja && k) { a.status = 'zugesagt'; zuteilen(S, be, a.tag, a.schicht, 'zugesagt'); C.teams(S, { von: a.b, text: C.R(S).pick(['Ja, geht klar. Trag mich ein.', 'Okay, mache ich. Aber dann will ich den Ausgleich vor Weihnachten 😉', 'Passt, bin da.', 'Ja, kein Problem.']) }); }
    else { a.status = 'abgelehnt'; C.teams(S, { von: a.b, text: C.R(S).pick(['Sorry, da kann ich nicht. Familienkram.', 'Nee, diesmal nicht. Ich war die letzten Male schon dran.', 'Geht leider nicht, ich bin da gar nicht in der Stadt.', 'Puh, nein. Frag bitte jemand anderen.']) }); }
  }
  if (d.was === 'schicht') schichtbeginn(S, d.tag, d.schicht);
}

// Jede Schicht beginnt: Wirklichkeit gegen Mindeststärke prüfen
function schichtbeginn(S, tag, schicht) {
  const w = besetzung(S, tag, schicht, false); const p = besetzung(S, tag, schicht, true);
  const beginn = tag + D.SCHICHTEN[schicht].von;
  const ohne = w.fehlen.filter(f => !abwesenheit(S, f.b.id, tag, true));
  // Erst nach Schichtbeginn bekannt geworden (z. B. nachts krank gemeldet): die DGL fängt das ab, nicht dein Fehler
  const spaetGemeldet = ohne.filter(f => (f.abw.gemeldet || 0) > beginn - 30);
  const nichtEingetragen = ohne.filter(f => !spaetGemeldet.includes(f));
  w.ist += spaetGemeldet.length;
  const h = { tag, schicht, dgr: w.dgr, ist: w.ist, min: w.min, soll: w.soll, ohnePlan: nichtEingetragen.map(f => f.b.id) };
  pep(S).hist.push(h); if (pep(S).hist.length > 400) pep(S).hist.shift();
  const dgl = S.welt.beamte.find(b => b.dgr === w.dgr && b.fkt === 'DGL');
  const name = `${D.SCHICHTEN[schicht].name} ${K.WT[K.wochentag(tag)]} ${K.datumKurz(tag)} (DGr ${w.dgr})`;
  if (nichtEingetragen.length) {
    const n = nichtEingetragen.map(f => `${f.b.n}`).join(', ');
    C.um(S, Math.max(S.zeit, nachDienstbeginn(S)), 'mail', { von: dgl.id, betreff: `Fehlende Einträge im PEP: ${name}`, text: `Moin Aleksandar,\n\nbei Dienstbeginn ${name} standen ${n} im PEP als im Dienst, ${nichtEingetragen.length > 1 ? 'sind' : 'ist'} aber gar nicht gekommen (${nichtEingetragen.map(f => D.ABW[f.abw.art].name).join(', ')}). Die Meldung lag bei dir. Ich musste kurzfristig umplanen. Bitte trag sowas sofort ein, sonst planen wir mit Leuten, die nicht da sind.\n\nGruß\n${dgl.v}`, wichtig: true });
    C.wert(S, { kollegen: -1.5, wachleitung: -1 }, 'Abwesenheit nicht im PEP');
  }
  if (w.ist < w.min) {
    h.unter = true;
    C.wert(S, { wachleitung: -2.5, kollegen: -1, buerger: -1 }, `Mindeststärke unterschritten: ${name}`);
    C.um(S, Math.max(S.zeit, nachDienstbeginn(S)) + 5, 'mail', { von: 'steinbach', betreff: `Mindeststärke unterschritten – ${name}`, text: `Herr Milovanovic,\n\nim ${name} waren nur ${w.ist} statt mindestens ${w.min} Kolleginnen und Kollegen im Dienst. Wir hatten dadurch nur einen Streifenwagen draußen, die Leitstelle musste Einsätze an die Nachbarwachen abgeben.\n\nDie Personalplanung ist Ihre Aufgabe. Ich erwarte, dass solche Lücken vorher erkannt und geschlossen werden – notfalls rufen Sie mich an.\n\nSteinbach`, wichtig: true });
  } else if (w.ist > w.soll + 1 && w.leute.some(l => l.zu)) {
    C.wert(S, { wachleitung: -0.5 }, 'unnötig aus dem Frei geholt');
    h.ueber = true;
  } else C.wert(S, { wachleitung: 0.15 }, 'Schicht ausreichend besetzt');
}
// Mails aus der Nacht kommen morgens an
function nachDienstbeginn(S) { const m = K.minDesTages(S.zeit); if (K.istDiensttag(S.zeit) && m >= 7 * 60 && m < 15 * 60 + 30) return S.zeit + 5; const t = K.istDiensttag(S.zeit) && m < 7 * 60 ? K.tagBeginn(S.zeit) : K.naechsterDiensttag(S.zeit); return t + 6 * 60 + 40; }

// Tageswechsel: Schichtbeginne des Tages einplanen
function tagPlanen(S, tag) { for (const s of ['F', 'S', 'N']) C.um(S, tag + D.SCHICHTEN[s].von, 'pep', { was: 'schicht', tag, schicht: s }); }

// ---------- Ansicht (Edge › PEP)
function ansicht(S, q = {}) {
  const heute = K.tagBeginn(S.zeit);
  const start = q.woche ? K.montagDerWoche(+q.woche) : K.montagDerWoche(heute);
  const tage = Array.from({ length: 7 }, (_, i) => start + i * K.TAG);
  const gruppen = D.DGR.map(g => ({ g, leute: S.welt.beamte.filter(b => b.dgr === g).map(b => ({ id: b.id, name: `${b.n}, ${b.v}`, dg: b.dg, fkt: b.fkt, frei: b.frei, tage: tage.map(t => { const d = dienstAm(S, b.id, t, true); return { s: d.schicht, abw: d.abw ? { id: d.abw.id, art: d.abw.art, kurz: D.ABW[d.abw.art].kurz } : null, zu: d.zu ? { id: d.zu.id, status: d.zu.status } : null, eigen: d.eigen || null }; }) })) }));
  const stärke = tage.map(t => ['F', 'S', 'N'].map(s => { const b = besetzung(S, t, s, true); return { s, ist: b.ist, min: b.min, soll: b.soll, dgr: b.dgr, vergangen: t + D.SCHICHTEN[s].von <= S.zeit }; }));
  let detail = null;
  if (q.tag && q.schicht) { const t = K.tagBeginn(+q.tag); const b = besetzung(S, t, q.schicht, true); detail = { tag: t, schicht: q.schicht, name: D.SCHICHTEN[q.schicht].name, dgr: b.dgr, ist: b.ist, min: b.min, soll: b.soll, leute: b.leute.map(l => ({ id: l.b.id, name: `${l.b.n}, ${l.b.v}`, dg: l.b.dg, zu: l.zu ? { id: l.zu.id, status: l.zu.status } : null })), fehlen: b.fehlen.map(f => ({ id: f.b.id, name: `${f.b.n}, ${f.b.v}`, art: D.ABW[f.abw.art].name })), kand: kandidaten(S, t, q.schicht), vergangen: t + D.SCHICHTEN[q.schicht].von <= S.zeit, anfragen: pep(S).anfragen.filter(a => a.tag === t && a.schicht === q.schicht).map(a => ({ id: a.id, b: a.b, name: C.beamter(S, a.b).n, status: a.status })) }; }
  return {
    heute, start, tage: tage.map(t => ({ t, wt: K.WT[K.wochentag(t)], d: K.datumKurz(t), heute: t === heute, feiertag: K.feiertag(t) })), kw: K.kw(start), gruppen, staerke: stärke, detail,
    abwArten: Object.entries(D.ABW).map(([k, v]) => ({ k, name: v.name, kurz: v.kurz })), schichten: D.SCHICHTEN,
    alle: S.welt.beamte.filter(b => b.dgr).map(b => ({ id: b.id, name: `${b.n}, ${b.v}`, dgr: b.dgr })),
    log: pep(S).log.slice(-12).reverse().map(l => ({ ...l, uhr: K.uhr(l.z), datum: K.datumKurz(l.z) })),
    liste: S.welt.beamte.filter(b => b.dgr && b.fkt !== 'DGL').map(b => ({ id: b.id, name: `${b.n}, ${b.v}`, dgr: b.dgr, frei: b.frei, ueber: b.ueber })).sort((a, b) => b.frei - a.frei),
    abw: S.abw.filter(a => a.eingetragen && a.bis > heute - 7 * K.TAG && a.von < heute + 60 * K.TAG).map(a => ({ id: a.id, b: a.b, name: C.beamter(S, a.b).n + ', ' + C.beamter(S, a.b).v, art: D.ABW[a.art].name, kurz: D.ABW[a.art].kurz, von: K.datum(a.planVon || a.von), bis: K.datum((a.planBis || a.bis) - 1) })).sort((a, b) => a.von.localeCompare(b.von)),
  };
}

module.exports = { pep, schichtVon, gruppeIn, abwesenheit, dienstAm, besetzung, kandidaten, eintragen, austragen, anfragen, anordnen, zuteilungLoeschen, termin, schichtbeginn, tagPlanen, ansicht, ruhezeitOk };
