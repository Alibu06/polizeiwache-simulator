// Neues Outlook: Kategorien, Kennzeichnung (Nachverfolgung), Anheften, Relevanter Posteingang,
// Zurückstellen, einfache Regeln sowie Cc/Wichtigkeit/Kategorie beim Senden.
const C = require('./kern.js');
const K = require('./kalender.js');
const F = require('./faelle.js');

const KAT_START = [['Krankmeldung', '#e05252'], ['Wachleitung', '#e8a33a'], ['Justiz', '#c9a227'], ['IuK', '#4f9bea'], ['Bürger', '#56b06a'], ['Rückläufer', '#b07de0'], ['Personal', '#3aa6a0'], ['Statistik', '#8a7fd6']];
// Absender, deren Post ohne Vorgang in „Sonstige“ landet (Rundschreiben, Infos)
const SONST_VON = ['x:portal', 'x:alle'];
const SONST_BETREFF = /newsletter|rundbrief|rundschreiben|fortbildungsangebot|angebot|werbung|veranstaltungshinweis|info-?post/i;

function kats(S) { if (!S.olKat) S.olKat = KAT_START.map(([n, f]) => ({ n, f })); return S.olKat; }
function regeln(S) { return S.olRegeln || []; }

function faellig(S, art) {
  const t0 = K.tagBeginn(S.zeit); let t = t0;
  const naechsterWerktag = z => { do z += K.TAG; while ([0, 6].includes(K.wochentag(z))); return z; };
  if (art === 'heute') t = t0;
  else if (art === 'morgen') t = naechsterWerktag(t0);
  else if (art === 'woche') { t = t0; while (K.wochentag(t) !== 5) t += K.TAG; }
  else if (art === 'naechste') { t = t0 + K.TAG; while (K.wochentag(t) !== 1) t += K.TAG; }
  else return 0;
  return t + 17 * 60;
}

function markieren(S, { id, kat, flag, pin, relevant, immer, zurueck }) {
  const m = S.mails.find(x => x.id === +id); if (!m) return { fehler: 'Mail nicht gefunden' };
  if (kat !== undefined) {
    if (kat === null) delete m.kat;
    else { const k = (m.kat || []).slice(); const i = k.indexOf(kat); if (i >= 0) k.splice(i, 1); else k.push(kat); if (k.length) m.kat = k; else delete m.kat; }
  }
  if (flag !== undefined) {
    if (flag === null || flag === 'loeschen') delete m.flag;
    else if (flag === 'erledigt') m.flag = { ...(m.flag || { f: 0 }), ok: S.zeit };
    else m.flag = { f: faellig(S, flag), ok: 0 };
  }
  if (pin !== undefined) { if (pin) m.pin = S.zeit; else delete m.pin; }
  if (relevant !== undefined) {
    m.sonst = !relevant;
    if (immer && m.von !== 'MIL') { S.olRegeln = regeln(S).filter(r => !(r.von === m.von && r.relevant !== undefined)); S.olRegeln.push({ id: C.nid(S), von: m.von, relevant: !!relevant }); }
  }
  if (zurueck !== undefined) { if (zurueck) { m.zurueck = +zurueck; m.gelesen = false; } else delete m.zurueck; }
  return { ok: true };
}

function regel(S, { von, ordner, kat, loeschen }) {
  S.olRegeln = regeln(S);
  if (loeschen) { S.olRegeln = S.olRegeln.filter(r => r.id !== +loeschen); return { ok: true }; }
  if (!von) return { fehler: 'Absender fehlt' };
  const r = { id: C.nid(S), von }; if (ordner) r.ordner = ordner; if (kat) r.kat = kat;
  if (!r.ordner && !r.kat) return { fehler: 'Bitte eine Aktion wählen' };
  S.olRegeln.push(r);
  return { ok: true, id: r.id };
}

function kategorien(S, { neu, farbe, loeschen }) {
  const k = kats(S);
  if (neu) { const n = String(neu).trim().slice(0, 30); if (!n) return { fehler: 'Name fehlt' }; if (k.some(x => x.n.toLowerCase() === n.toLowerCase())) return { fehler: 'Diese Kategorie gibt es schon.' }; k.push({ n, f: farbe || '#7a8899' }); }
  if (loeschen) { S.olKat = k.filter(x => x.n !== loeschen); for (const m of S.mails) if (m.kat) { m.kat = m.kat.filter(x => x !== loeschen); if (!m.kat.length) delete m.kat; } }
  return { ok: true };
}

// Beim Senden: Cc (Personenschlüssel), Wichtigkeit, Kategorie
function zusatz(S, g, { cc, wichtig, kat }) {
  if (!g) return;
  const keys = (cc || []).filter(k => k && k !== g.an && k !== 'MIL');
  if (keys.length) { g.ccKeys = [...new Set(keys)]; g.cc = g.ccKeys.map(k => C.person(S, k).name); }
  if (wichtig) g.wichtig = true;
  if (kat) g.kat = [kat];
}
// Personen in Cc bekommen die Mail auch: Aufträge/Zusagen erkennen das wie eine direkte Mail
function ccEreignisse(S, g, { text, betreff, xl, geplant }) {
  if (!g || !g.ccKeys) return;
  for (const an of g.ccKeys) F.ereignis(S, { typ: 'mail_an', an, text, betreff, xl, geplant, cc: true });
}

// Sicht für /api/outlook
function sicht(S, m) {
  let ordner = m.ordner; const rs = regeln(S).filter(r => r.von === m.von);
  let kat = (m.kat || []).slice(); let sonst = m.sonst;
  for (const r of rs) {
    if (r.ordner && ordner === 'posteingang') ordner = r.ordner;
    if (r.kat && !kat.includes(r.kat)) kat.push(r.kat);
    if (r.relevant !== undefined && sonst === undefined) sonst = !r.relevant;
  }
  if (sonst === undefined) sonst = !m.fall && !m.optionen && !m.wichtig && (SONST_VON.includes(m.von) || SONST_BETREFF.test(m.betreff || ''));
  const zur = m.zurueck && m.zurueck > S.zeit;
  if (zur && ordner === 'posteingang') ordner = 'zurueckgestellt';
  const sortZ = m.zurueck && !zur ? Math.max(m.z, m.zurueck) : m.z;
  let flag = null;
  if (m.flag) {
    const f = m.flag.f; let txt = '';
    if (m.flag.ok) txt = 'Erledigt';
    else if (!f) txt = 'Zur Nachverfolgung';
    else { const t = K.tagBeginn(f), h = K.tagBeginn(S.zeit); txt = t === h ? 'Zur Nachverfolgung · Fällig heute' : t < h ? `Zur Nachverfolgung · Überfällig seit ${K.datum(f).slice(0, 6)}` : t === h + K.TAG ? 'Zur Nachverfolgung · Fällig morgen' : `Zur Nachverfolgung · Fällig am ${K.WT[K.wochentag(f)]} ${K.datum(f).slice(0, 6)}`; }
    flag = { ok: !!m.flag.ok, txt, ueber: !m.flag.ok && f && K.tagBeginn(f) < K.tagBeginn(S.zeit) };
  }
  return { ordner, kat, sonst: !!sonst && ordner === 'posteingang', flag, pin: !!m.pin, zurueck: zur ? m.zurueck : null, sortZ, ccKeys: m.ccKeys || null };
}

function meta(S) {
  return { kategorien: kats(S), regeln: regeln(S).map(r => ({ ...r, vonName: C.person(S, r.von).name })) };
}

module.exports = { markieren, regel, kategorien, zusatz, ccEreignisse, sicht, meta, faellig, kats };
