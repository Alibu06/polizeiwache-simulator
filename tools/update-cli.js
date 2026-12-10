'use strict';
// Update ohne Spiel: holt die neueste Version von GitHub (für „Update.cmd“). Spielstände bleiben erhalten.
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const UP = require('../server/update.js');

const ROOT = path.resolve(__dirname, '..');
const EINST = path.join(ROOT, 'einstellungen.json');
const lesen = () => { try { return JSON.parse(fs.readFileSync(EINST, 'utf8')); } catch { return { ki: true, ollama: 'http://127.0.0.1:11434', modell: '', token: '' }; } };
const frage = t => new Promise(r => { const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); rl.question(t, a => { rl.close(); r(a.trim()); }); });

(async () => {
  const e = lesen();
  if (!e.token) {
    console.log('\n  Für Updates braucht das Spiel einmalig einen GitHub-Token (nur „Contents: Read-only“).');
    e.token = await frage('  Token hier einfügen und Enter drücken: ');
    if (!e.token) { console.log('  Kein Token eingegeben, Abbruch.'); process.exit(1); }
    fs.writeFileSync(EINST, JSON.stringify(e, null, 1));
  }
  console.log('\n  Suche nach Updates ...');
  const info = await UP.pruefen(ROOT, e.token);
  if (info.fehler) { console.log('  Fehler: ' + info.fehler); process.exit(1); }
  if (!info.neu) { console.log(`  Du hast schon die neueste Version (${info.kurz}).`); process.exit(0); }
  console.log(`  Neue Version ${info.kurz}: ${info.nachricht}\n  Lade herunter und installiere ...`);
  const r = await UP.installieren(ROOT, e.token);
  if (r.fehler) { console.log('  Fehler: ' + r.fehler); process.exit(1); }
  console.log(`  Fertig: ${r.dateien} Dateien aktualisiert. Spielstände sind unverändert.`);
})().catch(err => { console.log('  Fehler: ' + err.message); process.exit(1); });
