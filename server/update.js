'use strict';
// Update-Knopf: lädt den neuesten Stand von GitHub (Branch main) als tar.gz und entpackt ihn über die Installation.
// Spielstände und Einstellungen bleiben unberührt. Braucht ein GitHub-Token mit Lesezugriff (Contents: Read-only).
const https = require('https');
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

const REPO = 'Alibu06/polizeiwache-simulator';
const GESCHUETZT = [/^spielstaende\//, /^einstellungen\.json$/, /^version\.json$/, /^\.git\//];

function holen(url, token, binaer, tiefe = 0) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const headers = { 'User-Agent': 'polizeiwache-simulator-updater', Accept: u.hostname === 'api.github.com' ? 'application/vnd.github+json' : '*/*', 'X-GitHub-Api-Version': '2022-11-28' };
    if (token && u.hostname === 'api.github.com') headers.Authorization = 'Bearer ' + token;
    https.get(u, { headers }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && tiefe < 5) { res.resume(); return resolve(holen(new URL(res.headers.location, url).toString(), token, binaer, tiefe + 1)); }
      const teile = []; res.on('data', c => teile.push(c)); res.on('end', () => {
        const buf = Buffer.concat(teile);
        if (res.statusCode >= 400) return reject(new Error(res.statusCode === 404 ? 'Repository nicht gefunden oder Token ohne Zugriff (404)' : res.statusCode === 401 ? 'Token ungültig (401)' : `GitHub antwortet ${res.statusCode}`));
        resolve(binaer ? buf : JSON.parse(buf.toString('utf8')));
      });
    }).on('error', reject);
  });
}

function lokaleVersion(root) { try { return JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')); } catch { return { sha: null }; } }

async function pruefen(root, token) {
  if (!token) return { fehler: 'Kein GitHub-Token hinterlegt (Einstellungen › Update).' };
  const c = await holen(`https://api.github.com/repos/${REPO}/commits/main`, token);
  const lokal = lokaleVersion(root);
  return { neu: c.sha !== lokal.sha, sha: c.sha, kurz: c.sha.slice(0, 7), lokal: lokal.sha ? lokal.sha.slice(0, 7) : 'unbekannt', datum: c.commit.committer.date, nachricht: c.commit.message.split('\n')[0] };
}

// Minimaler tar-Leser (ustar + pax)
function* tarEintraege(buf) {
  let off = 0, paxName = null;
  while (off + 512 <= buf.length) {
    const kopf = buf.subarray(off, off + 512);
    if (kopf.every(b => b === 0)) break;
    const str = (a, l) => kopf.subarray(a, a + l).toString('utf8').replace(/\0.*$/s, '');
    let name = str(0, 100); const prefix = str(345, 155); if (prefix) name = prefix + '/' + name;
    const groesse = parseInt(str(124, 12).trim() || '0', 8); const typ = String.fromCharCode(kopf[156] || 48);
    const daten = buf.subarray(off + 512, off + 512 + groesse);
    off += 512 + Math.ceil(groesse / 512) * 512;
    if (typ === 'x') { const m = daten.toString('utf8').match(/\d+ path=([^\n]+)\n/); paxName = m ? m[1] : null; continue; }
    if (typ === 'g') continue;
    if (paxName) { name = paxName; paxName = null; }
    yield { name, typ, daten };
  }
}

async function installieren(root, token) {
  const info = await pruefen(root, token); if (info.fehler) return info;
  const gz = await holen(`https://api.github.com/repos/${REPO}/tarball/${info.sha}`, token, true);
  const tar = zlib.gunzipSync(gz);
  let n = 0;
  for (const e of tarEintraege(tar)) {
    const rel = e.name.split('/').slice(1).join('/');
    if (!rel || GESCHUETZT.some(r => r.test(rel))) continue;
    const ziel = path.join(root, rel);
    if (!ziel.startsWith(path.resolve(root))) continue;
    if (e.typ === '5') { fs.mkdirSync(ziel, { recursive: true }); continue; }
    if (e.typ !== '0' && e.typ !== '\0') continue;
    fs.mkdirSync(path.dirname(ziel), { recursive: true });
    fs.writeFileSync(ziel, e.daten); n++;
  }
  fs.writeFileSync(path.join(root, 'version.json'), JSON.stringify({ sha: info.sha, datum: info.datum, nachricht: info.nachricht }, null, 1));
  return { ok: true, dateien: n, ...info };
}

module.exports = { pruefen, installieren, lokaleVersion, tarEintraege, REPO };
