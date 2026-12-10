'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

test('Server liefert alle Ansichten', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-'));
  const port = 4700 + Math.floor(Math.random() * 200);
  const p = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'main.js')], { env: { ...process.env, PORT: port, SPEICHER: dir, EINSTELLUNGEN: path.join(dir, 'e.json'), OLLAMA: 'http://127.0.0.1:1' }, stdio: 'ignore' });
  try {
    let ok = false; for (let i = 0; i < 50 && !ok; i++) { try { ok = (await fetch(`http://127.0.0.1:${port}/api/stand`)).ok; } catch { await new Promise(r => setTimeout(r, 100)); } }
    assert.ok(ok, 'Server startet');
    for (const a of ['stand', 'outlook', 'teams', 'kontakt', 'anrufe', 'personen', 'kalender', 'tresen', 'viva', 'pep', 'signatur', 'einstellungen']) {
      const r = await fetch(`http://127.0.0.1:${port}/api/${a}`); assert.strictEqual(r.status, 200, a); await r.json();
    }
    const h = await fetch(`http://127.0.0.1:${port}/`); assert.ok((await h.text()).includes('Polizeiwache'));
  } finally { p.kill(); }
});
