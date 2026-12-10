'use strict';
// Lokaler Spielserver: liefert die Oberfläche aus, hält den Spielstand und lässt die Uhr laufen.
// Start: node server/main.js   (oder "Spiel starten.cmd")
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { exec } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const G = require('../sim/spiel.js');
const A = require('../sim/aktionen.js');
const K = require('../sim/kalender.js');
const C = require('../sim/kern.js');
const D = require('../sim/daten.js');
const T = require('../sim/tresen.js');
const VV = require('../sim/viva.js');
const P = require('../sim/pep.js');
const AN = require('./ansichten.js');
const { KI, zuordnenOhneKI } = require('./ki.js');
const UP = require('./update.js');

const PORT = +process.env.PORT || 4620;
const SPEICHER = process.env.SPEICHER || path.join(ROOT, 'spielstaende');
fs.mkdirSync(SPEICHER, { recursive: true });

// ---------- Einstellungen
const EINST_DATEI = process.env.EINSTELLUNGEN || path.join(ROOT, 'einstellungen.json');
const einst = { daten: {}, get() { return this.daten; }, set(d) { this.daten = { ...this.daten, ...d }; fs.writeFileSync(EINST_DATEI, JSON.stringify(this.daten, null, 1)); } };
try { einst.daten = JSON.parse(fs.readFileSync(EINST_DATEI, 'utf8')); } catch { einst.daten = { ki: true, ollama: 'http://127.0.0.1:11434', modell: '', token: '' }; }
const ki = new KI(einst);

// ---------- Spielstand
let S = null;
const datei = n => path.join(SPEICHER, n.replace(/[^\wäöüÄÖÜß -]/g, '') + '.json.gz');
function speichern(name = 'autosave') { const json = JSON.stringify(S); fs.writeFileSync(datei(name), zlib.gzipSync(json)); return { name, groesse: json.length }; }
function laden(name) { const S2 = JSON.parse(zlib.gunzipSync(fs.readFileSync(datei(name))).toString('utf8')); if (S2.version > G.VERSION || S2.version < 1) throw new Error('Spielstand aus einer anderen Version'); S = G.migriere(S2); S.pause = true; S.live = true; }
function liste() { return fs.readdirSync(SPEICHER).filter(f => f.endsWith('.json.gz')).map(f => { const st = fs.statSync(path.join(SPEICHER, f)); return { name: f.replace(/\.json\.gz$/, ''), z: st.mtimeMs, groesse: st.size }; }).sort((a, b) => b.z - a.z); }
try { laden('autosave'); console.log('Spielstand geladen:', K.datumLang(S.zeit), K.uhr(S.zeit)); } catch { S = G.neuesSpiel(); S.live = true; console.log('Neues Spiel angelegt.'); }

// ---------- Uhr: Tempo 1 = eine Spielminute pro Sekunde, 1/60 = Echtzeit
// Während eines Telefonats oder eines Gesprächs am Tresen steht die Uhr; jede Frage dort kostet eine Spielminute.
let akku = 0, letzte = Date.now(), letzteSicherung = Date.now();
setInterval(() => {
  const jetzt = Date.now(); const dt = jetzt - letzte; letzte = jetzt;
  if (!S || S.pause) { akku = 0; return; }
  const klingelt = S.anrufe.some(a => a.status === 'klingelt');
  const aktiv = S.anrufe.some(a => a.status === 'aktiv') || !!T.T(S).aktuell;
  if (aktiv) return;
  const tempo = klingelt ? Math.min(1, S.tempo) : S.tempo;
  akku += dt * tempo / 1000;
  let n = Math.floor(akku); akku -= n;
  if (n > 0) {
    try {
      // nach Dienstschluss bleibt die Uhr um 16:00 stehen, bis man Feierabend macht
      const m = K.minDesTages(S.zeit);
      if (K.istDiensttag(S.zeit) && m >= 16 * 60) { S.pause = true; return; }
      G.vorspulen(S, Math.min(n, 30));
    } catch (e) { console.error('Fehler im Spielablauf:', e); S.pause = true; S.fehler = String(e.stack || e); }
  }
  if (jetzt - letzteSicherung > 120000) { letzteSicherung = jetzt; try { speichern(); } catch (e) { console.error(e); } }
}, 200);

// ---------- KI-Abläufe nach Spieleraktionen
const kiLaeuft = new Set();
const HOEFLICH = /(gute besserung|werd(e|en) schnell gesund|danke|vielen dank|alles gute|viel erfolg|sch[öo]nes wochenende|frohe|gern geschehen|alles klar|in ordnung|^ok\b|passt|super|prima)/i;
function kernText(t) {
  const z = String(t || '').split('\n'); const i = z.findIndex(l => /^\s*(viele|liebe|beste|herzliche|freundliche) gr(ü|ue)(ß|ss)e|^\s*mit freundlichen|^\s*(lg|vg|gruß)\b/i.test(l));
  let k = (i >= 0 ? z.slice(0, i) : z); if (k.length && /,\s*$/.test(k[0]) && k[0].length < 60) k = k.slice(1);
  return k.join(' ').replace(/\s+/g, ' ').trim();
}
const nurHoeflich = t => { const k = kernText(t); return k.length < 140 && HOEFLICH.test(k) && !/\?|bitte|könntest|könnten|können sie|kannst du|würden|würdest/i.test(k); };
const ABSCHIED = /(wiederh[öo]ren|tsch[üu]ss|sch[öo]nen (tag|abend|nachmittag|wochenende|dienst)|bis (dann|bald|morgen|später)|auf wiedersehen|machen sie'?s gut|mach'?s gut|ich muss (jetzt )?(leider )?(auflegen|los|weiter)|ciao)/i;
function kontextFall(fallId) { const f = fallId && C.fall(S, fallId); return f ? `${f.titel}. Bisher: ${f.log.slice(-4).map(l => l.text).join('; ') || 'noch nichts'}` : ''; }
function rolleVon(p) {
  if (p.typ === 'kollege') return `${p.b.dg}, ${p.b.rolle}`;
  if (p.typ === 'buerger') return 'Bürgerin/Bürger';
  return p.rolle || p.name;
}
async function nachFreitext(typ, d, vorher) {
  const ref = typ === 'mail_antwort' ? d.id : typ === 'teams_senden' ? d.chat : d.id;
  const quelle = typ === 'mail_antwort' ? 'mail' : typ === 'teams_senden' ? 'teams' : 'anruf';
  const key = quelle + ref; if (kiLaeuft.has(key)) return; kiLaeuft.add(key);
  try {
    const st = await ki.pruefen();
    if (vorher && vorher.optionen && vorher.optionen.length) {
      let opt = null;
      if (st.ok) { try { opt = await ki.zuordnen(d.text, vorher.optionen, kontextFall(vorher.fall)); } catch (e) { console.error('KI:', e.message); } }
      if (!opt) opt = zuordnenOhneKI(d.text, vorher.optionen);
      if (opt) { A.aktion(S, 'ki_option', { quelle, ref, opt, text: d.text }); return; }
    }
    if (quelle === 'mail' && nurHoeflich(d.text)) return;
    const ziel = quelle === 'mail' ? S.mails.find(m => m.id === ref) : quelle === 'teams' ? S.chats.find(c => c.id === ref) : S.anrufe.find(a => a.id === ref);
    if (!ziel || ziel.skript) return;
    const key2 = quelle === 'mail' ? ziel.von : quelle === 'teams' ? ziel.mit : ziel.von;
    const p = C.person(S, key2);
    if (!p || p.typ === 'unbekannt') return;
    if ((p.typ === 'extern' || p.typ === 'buerger') && quelle === 'mail') {
      // Externe und Bürger antworten auf Mails nur, wenn eine Frage drinsteht
      if (!/\?/.test(d.text)) return;
    }
    let text = null;
    const abschied = quelle !== 'mail' && ABSCHIED.test(d.text);
    if (st.ok) {
      const runden = quelle === 'teams' ? ziel.nachrichten.slice(-10) : quelle === 'anruf' ? ziel.dialog.slice(-10) : null;
      const verlauf = runden ? runden.map(n => ({ ich: n.von !== 'MIL', text: n.text })) : null;
      const mailText = quelle === 'mail' ? ziel.text.slice(0, 1200) : '';
      const g = (S.gedaechtnis[key2] || []).slice(-6).map(x => '- ' + x.text).join('\n');
      const fakten = [kontextFall(ziel.fall), g ? 'Was du mit ihm schon zu tun hattest:\n' + g : '', p.b && p.b.stimmung < 40 ? 'Du bist gerade ziemlich unzufrieden mit der Dienstplanung.' : ''].filter(Boolean).join('\n');
      try { text = await ki.antwort({ person: p.name, rolle: rolleVon(p), art: p.art, kanal: quelle, verlauf, mailText, text: d.text, abschied, fakten, datum: K.datumLang(S.zeit) + ', ' + K.uhr(S.zeit), du: p.typ === 'kollege' && !['steinbach', 'brueck'].includes(p.key) }); } catch (e) { console.error('KI:', e.message); }
    }
    if (!text) {
      if (quelle === 'teams') text = C.R(S).pick(['Alles klar, danke!', 'Okay, mache ich.', 'Danke dir.', 'Verstanden.', 'Gut, dann so.']);
      else if (quelle === 'anruf') text = abschied ? C.R(S).pick(['Danke, Ihnen auch. Auf Wiederhören.', 'Ja, danke. Wiederhören.', 'Gut. Tschüss.']) : C.R(S).pick(['Verstehe. Danke.', 'Okay.', 'Gut, dann machen wir das so.']);
      else return;
    }
    A.aktion(S, 'npc_antwort', { kanal: quelle, ref, text });
    if (quelle === 'anruf' && abschied) setTimeout(() => { if (ziel.status !== 'aktiv') return; A.aktion(S, 'anruf_beenden', { id: ref }); }, 4000);
  } finally { kiLaeuft.delete(key); }
}

// ---------- Wachtresen: freie Frage -> die Simulation wählt die Fakten, die KI formuliert sie
async function nachTresen(r) {
  const v = T.besucher(S, r.id); if (!v) return;
  const e = v.dialog[r.eintrag]; if (!e || e.kiFertig) return;
  const st = await ki.pruefen(); if (!st.ok) return;
  const frage = (v.dialog[r.eintrag - 1] || {}).text || '';
  const fakten = e.keys.map(k => k === 'ausweis' || k === 'kontakt' ? null : v.fakten[k] && v.fakten[k].text).filter(Boolean);
  if (!fakten.length) return;
  const p = C.buerger(S, v.sprecher);
  try {
    const t = await ki.tresen({ person: `${p.v} ${p.n}`, alter: p.alter, art: p.art, stimmung: v.stimmung, anliegen: v.titel, frage, fakten, datum: K.datumLang(S.zeit) });
    // Sicherheitsnetz: alle Zahlen aus den Fakten müssen noch drinstehen
    const zahlen = fakten.join(' ').match(/\d[\d.,:]*/g) || [];
    if (t && t.length > 3 && zahlen.every(z => t.includes(z.replace(/[.,:]$/, '')))) { e.text = t; e.kiFertig = true; }
  } catch (err) { console.error('KI Tresen:', err.message); }
}

// ---------- HTTP
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.otf': 'font/otf', '.ttf': 'font/ttf', '.json': 'application/json', '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
const json = (res, obj, code = 200) => { const b = JSON.stringify(obj); res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(b); };
const body = req => new Promise(r => { let d = ''; req.on('data', c => d += c); req.on('end', () => { try { r(d ? JSON.parse(d) : {}); } catch { r({}); } }); });

const GET = {
  '/api/stand': () => ({ ...G.sicht(S), sig: AN.signaturen(S), fehler: S.fehler || null, ki: ki.status }),
  '/api/outlook': () => AN.outlook(S),
  '/api/outlookmeta': () => require('../sim/outlookneu.js').meta(S),
  '/api/signatur': () => AN.sigDaten(S, 'MIL'),
  '/api/teams': () => AN.teams(S),
  '/api/kontakt': q => AN.kontaktKarte(S, q.key),
  '/api/anrufe': () => ({ aktiv: AN.anrufe(S), liste: AN.anrufliste(S) }),
  '/api/personen': () => AN.personen(S),
  '/api/kalender': q => AN.kalender(S, q.von),
  '/api/word': () => AN.word(S),
  '/api/geplant': () => ({ liste: [], vorschlag: null, dienstzeit: true }),
  '/api/xl': () => ({ dateien: require('../sim/excel.js').liste(S), heute: S.zeit }),
  '/api/xl/datei': q => require('../sim/excel.js').datei(S, q.id) || { fehler: 'Datei nicht gefunden' },
  '/api/xl/quellen': () => require('../sim/excel.js').quellenAnsicht(S),
  '/api/xl/quelle': q => require('../sim/excel.js').quelle(S, q),
  '/api/xl/anhang': q => { const m = S.mails.find(x => x.id === +q.m); const d = m && m.xl && m.xl[+q.i || 0]; return d || { fehler: 'Anhang nicht gefunden' }; },
  '/api/tresen': () => T.ansicht(S),
  '/api/viva': q => VV.ansicht(S, q),
  '/api/pep': q => P.ansicht(S, q),
  '/api/spiel/liste': () => liste(),
  '/api/einstellungen': () => ({ ...einst.get(), token: einst.get().token ? '••••' + einst.get().token.slice(-4) : '', version: UP.lokaleVersion(ROOT), ki: ki.status, kiProtokoll: ki.protokoll.slice(-10) }),
};

const POST = {
  '/api/aktion': async (d) => {
    const { typ, daten = {} } = d;
    let vorher = null;
    const frei = ['mail_antwort', 'teams_senden', 'anruf_sagen'].includes(typ) && !daten.opt && daten.text;
    if (frei) {
      if (typ === 'mail_antwort') { const m = S.mails.find(x => x.id === daten.id); vorher = m && { optionen: m.optionen, fall: m.fall }; }
      if (typ === 'teams_senden') { const c = daten.chat ? S.chats.find(x => x.id === daten.chat) : S.chats.find(x => x.mit === daten.an); vorher = c && { optionen: c.optionen, fall: c.fall }; if (c && !daten.chat) daten.chat = c.id; }
      if (typ === 'anruf_sagen') { const a = S.anrufe.find(x => x.id === daten.id); vorher = a && { optionen: a.optionen, fall: a.fall }; }
    }
    // Am Tresen kostet jeder Schritt eine Minute (die Uhr steht sonst während des Gesprächs)
    if (/^tresen_(fragen|hinweis|verweis|ende)$/.test(typ) || /^viva_(neu|abschliessen|bescheinigung|fund)$/.test(typ)) { try { G.vorspulen(S, 1); } catch (e) { console.error(e); } }
    const r = A.aktion(S, typ, daten);
    if (typ === 'teams_senden' && !daten.chat && r.chat) daten.chat = r.chat;
    if (frei && !r.fehler) nachFreitext(typ, daten, vorher);
    if (typ === 'tresen_fragen' && r.ki) nachTresen({ id: daten.id || T.T(S).aktuell, eintrag: r.eintrag });
    if (typ === 'feierabend' && !r.fehler) { try { speichern(); } catch { } }
    return r;
  },
  '/api/spiel/neu': async d => { S = G.neuesSpiel(d.seed ? +d.seed : (Date.now() % 1e9)); S.live = true; speichern(); return { ok: true }; },
  '/api/spiel/speichern': async d => speichern(d.name || 'autosave'),
  '/api/spiel/laden': async d => { laden(d.name); return { ok: true }; },
  '/api/einstellungen': async d => { const x = { ...d }; if (x.token === '' || (x.token || '').startsWith('••••')) delete x.token; if (d.tokenLoeschen) x.token = ''; einst.set(x); ki.status.geprueft = 0; return { ok: true }; },
  '/api/ki/test': async () => { const st = await ki.pruefen(true); if (!st.ok) return st; try { const t = await ki.chat([{ role: 'user', content: 'Antworte mit genau einem kurzen deutschen Satz: Wie heißt die Kreisstadt des Rhein-Sieg-Kreises?' }], { temp: 0 }); return { ...st, probe: t }; } catch (e) { return { ...st, ok: false, fehler: e.message }; } },
  '/api/update/pruefen': async () => { try { return await UP.pruefen(ROOT, einst.get().token); } catch (e) { return { fehler: e.message }; } },
  '/api/update/installieren': async () => { try { speichern(); const r = await UP.installieren(ROOT, einst.get().token); if (r.ok) setTimeout(() => process.exit(3), 800); return r; } catch (e) { return { fehler: e.message }; } },
};

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname.startsWith('/api/')) {
      const q = Object.fromEntries(u.searchParams);
      if (req.method === 'GET' && GET[u.pathname]) return json(res, await GET[u.pathname](q));
      if (req.method === 'POST' && POST[u.pathname]) return json(res, await POST[u.pathname](await body(req)));
      return json(res, { fehler: 'unbekannt' }, 404);
    }
    let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
    const f = path.join(ROOT, 'web', path.normalize(p));
    if (!f.startsWith(path.join(ROOT, 'web')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('Nicht gefunden'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(f).pipe(res);
  } catch (e) { console.error(e); json(res, { fehler: String(e.message || e) }, 500); }
});

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://localhost:${PORT}`;
  console.log(`\n  Polizeiwache-Simulator läuft: ${url}\n  Zum Beenden dieses Fenster schließen.\n`);
  if (!process.argv.includes('--kein-browser')) { const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open ${url}` : `xdg-open ${url}`; exec(cmd, () => { }); }
});
const ende = () => { try { speichern(); } catch { } process.exit(0); };
process.on('SIGINT', ende); process.on('SIGTERM', ende);

module.exports = { server };
