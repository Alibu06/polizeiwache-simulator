// Wachtresen: gezeichnete Szene (Wartebereich hinter der Scheibe) und Gesprächsmodus
import { App, esc, av, farbe, $, $$ } from '../lib.js';

const HAUT = ['#f0c7a5', '#e0b28f', '#c99573', '#a8714f', '#f3d2b8', '#8d5a3b'];
const HAAR = ['#3a2a1e', '#8b5a2b', '#1f1b18', '#c9a45c', '#6b4a2f', '#9a9a9a'];
const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

function stehend(cx, y, p, s = 1) {
  const h = hash(p.key); const alt = p.alter >= 65;
  const haut = HAUT[h % HAUT.length], haar = alt ? '#d8d8d8' : HAAR[(h >> 3) % HAAR.length], kl = farbe(p.key);
  const lang = p.g === 'w' ? (h >> 6) % 3 !== 0 : false;
  const brille = alt || (h >> 9) % 4 === 0; const glatze = !lang && alt && (h >> 11) % 2 === 0;
  const muetze = (h >> 13) % 5 === 0 ? '#a33' : null; const schal = (h >> 15) % 3 === 0 ? ['#8a2b2b', '#2b5a8a', '#4a6b2b'][h % 3] : null;
  return `<g transform="translate(${cx} ${y}) scale(${s})">
    ${lang ? `<rect x="-24" y="-8" width="48" height="44" rx="14" fill="${haar}"/>` : ''}
    <circle cx="0" cy="0" r="22" fill="${haut}"/>${glatze ? `<path d="M-23 2 q-2 -10 4 -12 M23 2 q2 -10 -4 -12" stroke="${haar}" stroke-width="6" fill="none"/>` : `<path d="M-23 -4 q23 -40 46 0 q-10 -14 -23 -14 q-13 0 -23 14z" fill="${haar}"/>`}
    ${brille ? '<g fill="none" stroke="#333" stroke-width="2"><circle cx="-8" cy="2" r="6"/><circle cx="8" cy="2" r="6"/><path d="M-2 2h4"/></g>' : ''}
    <circle cx="-8" cy="2" r="2.2" fill="#333"/><circle cx="8" cy="2" r="2.2" fill="#333"/><path d="M-7 ${p.sorge ? 15 : 12} q7 ${p.sorge ? -4 : 5} 14 0" stroke="#a0524a" stroke-width="2" fill="none"/>
    ${muetze ? `<path d="M-23 -6 q23 -36 46 0z" fill="${muetze}"/><circle cx="0" cy="-26" r="6" fill="#fff"/>` : ''}
    <rect x="-28" y="22" width="56" height="120" rx="14" fill="${kl}" filter="url(#dunkler)"/>${schal ? `<rect x="-20" y="22" width="40" height="12" rx="5" fill="${schal}"/><rect x="6" y="30" width="10" height="34" rx="4" fill="${schal}"/>` : ''}
    <rect x="-22" y="138" width="18" height="100" fill="#2b2b33"/><rect x="4" y="138" width="18" height="100" fill="#2b2b33"/></g>`;
}
function sitzend(cx, y, p) {
  const h = hash(p.key); const haut = HAUT[h % HAUT.length], haar = p.alter >= 65 ? '#d0d0d0' : HAAR[(h >> 3) % HAAR.length];
  return `<circle cx="${cx}" cy="${y}" r="15" fill="${haut}"/><path d="M${cx - 14} ${y - 7} q14 -24 28 0" fill="${haar}"/><rect x="${cx - 19}" y="${y + 15}" width="38" height="34" rx="8" fill="${farbe(p.key)}" filter="url(#dunkler)"/>`;
}
const textBreite = t => String(t).replace(/<[^>]+>/g, '').length * 6.6 + 26;
function pille(x, y, html, { rot, a, v } = {}) {
  const w = Math.round(textBreite(html));
  return `<g class="bu-lbl ${a ? 'klick' : ''}" ${a ? `data-a="${a}" data-v="${v || ''}"` : ''}><rect x="${x}" y="${y}" width="${w}" height="24" rx="12" fill="${rot ? '#5a1414e8' : '#000000c8'}" stroke="#ffffff30"/><text x="${x + 11}" y="${y + 16.5}" font-size="12.5" fill="#fff">${html}</text></g>`;
}
const lichter = (x1, x2, y, n) => { let s = `<path d="M${x1} ${y} ${Array.from({ length: n }, (_, i) => `Q${x1 + (i + .5) * (x2 - x1) / n} ${y + 14} ${x1 + (i + 1) * (x2 - x1) / n} ${y}`).join(' ')}" stroke="#2d3a2a" stroke-width="2" fill="none"/>`; const F = ['#ffd75e', '#ff6b6b', '#7bdcff', '#9dff8a', '#ffb3f0']; for (let i = 0; i < n * 2; i++) { const x = x1 + (i + .5) * (x2 - x1) / (n * 2); s += `<circle cx="${x}" cy="${y + 8}" r="4.2" fill="${F[i % F.length]}"/><circle cx="${x}" cy="${y + 8}" r="9" fill="${F[i % F.length]}" opacity=".18"/>`; } return s; };

function szene(d) {
  const [hh, mm] = d.uhr.split(':').map(Number);
  const wartend = d.wartend.slice(0, 5);
  const sitzplaetze = [120, 190, 260, 330, 400];
  const amTresen = d.gespraech ? d.gespraech.personen : [];
  // Kerzen: 4. Advent ist der 20.12.2026; ab dann vier
  const tag = +d.datum.match(/(\d+)\./)[1]; const monatDez = /Dezember/.test(d.datum);
  const kerzen = monatDez ? (tag >= 20 ? 4 : tag >= 13 ? 3 : tag >= 6 ? 2 : 1) : 0;
  return `<svg viewBox="0 0 1240 746" preserveAspectRatio="xMidYMid slice" class="bu-svg">
 <defs>
  <linearGradient id="tw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfd6d0"/><stop offset="1" stop-color="#b3bbb3"/></linearGradient>
  <linearGradient id="tf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8c8f86"/><stop offset="1" stop-color="#6e7168"/></linearGradient>
  <linearGradient id="tg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".16"/><stop offset=".45" stop-color="#ffffff" stop-opacity=".04"/><stop offset=".5" stop-color="#ffffff" stop-opacity=".14"/><stop offset="1" stop-color="#ffffff" stop-opacity=".03"/></linearGradient>
  <linearGradient id="tt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a6a4a"/><stop offset="1" stop-color="#6b4f35"/></linearGradient>
  <linearGradient id="tsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hh < 8 || hh >= 16 ? '#1c2438' : '#5d7393'}"/><stop offset="1" stop-color="${hh < 8 || hh >= 16 ? '#3d4a63' : '#a9b9cc'}"/></linearGradient>
  <filter id="dunkler"><feColorMatrix type="matrix" values=".55 0 0 0 0  0 .55 0 0 0  0 0 .55 0 0  0 0 0 1 0"/></filter>
  <radialGradient id="glow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
 </defs>
 <rect width="1240" height="746" fill="#2c313c"/>
 <rect x="40" y="70" width="1160" height="420" fill="url(#tw)"/>
 <rect x="40" y="380" width="1160" height="110" fill="url(#tf)"/><rect x="40" y="376" width="1160" height="6" fill="#5f625a"/>
 <rect x="930" y="130" width="190" height="250" fill="#5a6470"/><rect x="942" y="142" width="166" height="238" fill="url(#tsky)"/>
 <g fill="#fff" opacity=".85"><circle cx="960" cy="170" r="2"/><circle cx="1000" cy="210" r="2.4"/><circle cx="1050" cy="160" r="2"/><circle cx="1090" cy="230" r="2.3"/><circle cx="975" cy="270" r="2"/><circle cx="1070" cy="300" r="2.2"/><circle cx="1020" cy="330" r="2"/></g>
 <path d="M942 350 q60 -22 166 -6 v36 h-166z" fill="#eef2f6"/>
 <rect x="1024" y="142" width="4" height="238" fill="#4a535e"/><rect x="1002" y="250" width="16" height="5" rx="2" fill="#c9ced4"/><rect x="1034" y="250" width="16" height="5" rx="2" fill="#c9ced4"/>
 <circle cx="1026" cy="196" r="30" fill="none" stroke="#2f6b3a" stroke-width="12"/><circle cx="1026" cy="196" r="30" fill="none" stroke="#3f8a4c" stroke-width="5" stroke-dasharray="3 6"/>
 <g fill="#c62828"><circle cx="1004" cy="180" r="4"/><circle cx="1046" cy="214" r="4"/><circle cx="1040" cy="172" r="3.5"/><circle cx="1008" cy="218" r="3.5"/></g><path d="M1018 226 l8 10 l8 -10z" fill="#c62828"/>
 <rect x="948" y="112" width="156" height="16" rx="2" fill="#0d2d4a"/><text x="1026" y="124" font-size="10.5" fill="#fff" text-anchor="middle" font-weight="700" letter-spacing="1.5">AUSGANG · EXIT</text>
 <rect x="458" y="120" width="120" height="160" fill="#fdfbf6" stroke="#c9c2b0"/><rect x="458" y="120" width="120" height="34" fill="#00568d"/><text x="518" y="135" font-size="10" fill="#fff" text-anchor="middle" font-weight="700">VORSICHT</text><text x="518" y="148" font-size="10" fill="#fff" text-anchor="middle" font-weight="700">SCHOCKANRUF!</text>
 <g fill="#5c6670"><rect x="470" y="166" width="96" height="5"/><rect x="470" y="177" width="80" height="5"/><rect x="470" y="188" width="90" height="5"/></g><text x="518" y="222" font-size="11" fill="#102c43" text-anchor="middle" font-weight="700">Die Polizei</text><text x="518" y="236" font-size="11" fill="#102c43" text-anchor="middle" font-weight="700">holt nie Geld ab.</text><text x="518" y="266" font-size="10" fill="#00568d" text-anchor="middle" font-weight="700">Notruf 110</text>
 <circle cx="300" cy="128" r="30" fill="#f3f3f0" stroke="#222" stroke-width="4"/><line x1="300" y1="128" x2="300" y2="111" stroke="#222" stroke-width="3.5" stroke-linecap="round" transform="rotate(${(hh % 12) * 30 + mm / 2} 300 128)"/><line x1="300" y1="128" x2="300" y2="103" stroke="#222" stroke-width="2.5" stroke-linecap="round" transform="rotate(${mm * 6} 300 128)"/><circle cx="300" cy="128" r="2.5" fill="#c62828"/>
 <g transform="translate(830 150)"><rect x="-8" y="200" width="16" height="30" fill="#6b4a2f"/><rect x="-26" y="222" width="52" height="16" rx="3" fill="#b23a3a"/>
  <path d="M0 0 L-70 210 H70z" fill="#245c33"/><path d="M0 0 L-54 150 H54z" fill="#2e6e3e"/><path d="M0 0 L-38 90 H38z" fill="#37804a"/>
  <path d="M-55 170 q55 22 110 -6 M-42 115 q42 18 84 -6 M-28 62 q28 14 56 -4" stroke="#ffd75e" stroke-width="3" fill="none"/>
  <g><circle cx="-30" cy="178" r="7" fill="#d84343"/><circle cx="22" cy="168" r="7" fill="#3f7fd8"/><circle cx="-12" cy="128" r="6.5" fill="#ffd75e"/><circle cx="28" cy="112" r="6" fill="#d84343"/><circle cx="-18" cy="72" r="5.5" fill="#3f7fd8"/><circle cx="12" cy="66" r="5" fill="#ffd75e"/><circle cx="45" cy="190" r="6" fill="#ffd75e"/></g>
  <path d="M0 -14 l4 9 l10 1 l-8 6 l3 10 l-9 -5 l-9 5 l3 -10 l-8 -6 l10 -1z" fill="#ffd75e"/><circle cx="0" cy="-4" r="26" fill="url(#glow)"/>
  <rect x="38" y="214" width="26" height="20" fill="#3f7fd8"/><path d="M51 214v20 M38 224h26" stroke="#ffd75e" stroke-width="3"/><rect x="-66" y="216" width="22" height="18" fill="#d84343"/><path d="M-55 216v18" stroke="#fff" stroke-width="3"/></g>
 <rect x="80" y="306" width="360" height="14" fill="#6b5a45"/><rect x="92" y="320" width="8" height="56" fill="#4a3d2f"/><rect x="420" y="320" width="8" height="56" fill="#4a3d2f"/>
 ${wartend.map((w, i) => `<g class="klick" data-a="ansprechen" data-v="${w.id}">${sitzend(sitzplaetze[i], 262, w.personen[0])}</g>`).join('')}
 ${lichter(40, 1200, 74, 14)}
 <rect x="40" y="70" width="1160" height="420" fill="url(#tg)"/>
 <rect x="28" y="58" width="1184" height="14" fill="#3a3f48"/><rect x="28" y="58" width="12" height="440" fill="#3a3f48"/><rect x="1200" y="58" width="12" height="440" fill="#3a3f48"/>
 <rect x="436" y="70" width="10" height="420" fill="#3a3f48"/><rect x="796" y="70" width="10" height="420" fill="#3a3f48"/>
 ${amTresen.map((p, i) => stehend(amTresen.length > 1 ? 650 + i * 90 : 690, 262 - (p.g === 'w' ? 14 : 0), p, 1.12)).join('')}
 <rect x="590" y="404" width="200" height="14" rx="7" fill="#1e2228" opacity=".55"/><g stroke="#9aa3ad" stroke-width="2" opacity=".7"><line x1="610" y1="411" x2="770" y2="411" stroke-dasharray="6 6"/></g>
 <rect x="0" y="470" width="1240" height="42" fill="url(#tt)"/><rect x="0" y="508" width="1240" height="16" fill="#5a422c"/>
 <rect x="0" y="524" width="1240" height="222" fill="#353a44"/>
 <rect x="30" y="560" width="240" height="186" rx="4" fill="#2b2f37"/><g fill="#3a404a"><rect x="42" y="574" width="216" height="48" rx="3"/><rect x="42" y="630" width="216" height="48" rx="3"/><rect x="42" y="686" width="216" height="48" rx="3"/></g><g fill="#8a919c"><rect x="130" y="594" width="40" height="6" rx="3"/><rect x="130" y="650" width="40" height="6" rx="3"/><rect x="130" y="706" width="40" height="6" rx="3"/></g>
 <rect x="470" y="590" width="140" height="110" rx="4" fill="#5a6270" stroke="#2a2e35" stroke-width="3"/><g fill="#c9a24a">${[0, 1, 2, 3].map(r => [0, 1, 2, 3, 4].map(c => `<circle cx="${492 + c * 24}" cy="${612 + r * 22}" r="3"/><rect x="${489 + c * 24}" y="${615 + r * 22}" width="6" height="10" rx="2"/>`).join('')).join('')}</g>
 <g><rect x="700" y="590" width="200" height="160" rx="30" fill="#24272d"/><rect x="712" y="602" width="176" height="130" rx="22" fill="#2c3038"/></g>
 <rect x="1000" y="600" width="170" height="146" rx="4" fill="#2b2f37"/><g fill="#d9b44a"><rect x="1014" y="612" width="22" height="70"/><rect x="1040" y="612" width="22" height="70"/></g><g fill="#2463A6"><rect x="1066" y="612" width="22" height="70"/></g><g fill="#e8e3d6"><rect x="1092" y="616" width="18" height="66"/><rect x="1114" y="616" width="18" height="66"/></g><text x="1085" y="712" font-size="11" fill="#9aa3ad" text-anchor="middle">Vorgänge Wiedervorlage</text>
 <rect x="470" y="452" width="300" height="22" rx="3" fill="#4a5058"/><rect x="480" y="440" width="280" height="14" rx="3" fill="#5b616a"/>
 <g class="klick" data-a="viva" transform="translate(0 20)"><rect x="100" y="300" width="250" height="160" rx="6" fill="#111"/><rect x="108" y="308" width="234" height="140" fill="#1f2a36"/>
  <rect x="108" y="308" width="234" height="16" fill="#00568d"/><rect x="114" y="332" width="60" height="110" fill="#273444"/><g fill="#3c4b5d"><rect x="180" y="332" width="154" height="10"/><rect x="180" y="348" width="120" height="10"/><rect x="180" y="364" width="140" height="10"/><rect x="180" y="380" width="154" height="44"/></g>
  ${d.vivaAus ? '<rect x="150" y="380" width="150" height="34" rx="4" fill="#3b2a12" stroke="#f2b84b"/><text x="225" y="394" font-size="9" fill="#f2b84b" text-anchor="middle">Verbindung zum Anwendungs-</text><text x="225" y="406" font-size="9" fill="#f2b84b" text-anchor="middle">server wird hergestellt …</text>' : ''}
  <rect x="210" y="460" width="30" height="12" fill="#222"/></g>
 <rect x="150" y="482" width="150" height="12" rx="3" fill="#202326"/>
 <rect x="320" y="478" width="40" height="18" rx="3" fill="#222"/><rect x="330" y="468" width="22" height="14" rx="2" fill="#e6eef6" stroke="#00568d"/>
 ${kerzen ? `<g transform="translate(860 486)"><ellipse cx="0" cy="0" rx="70" ry="18" fill="#2f6b3a"/><ellipse cx="0" cy="-3" rx="56" ry="11" fill="#3f8a4c"/>
  ${[[-46, -2], [-16, -10], [18, -10], [48, -2]].map(([x, y], i) => `<rect x="${x - 7}" y="${y - 38}" width="14" height="38" rx="2" fill="#c62828"/>${i < kerzen ? `<path d="M${x} ${y - 52} q6 8 0 14 q-6 -6 0 -14z" fill="#ffcf4d"/><circle cx="${x}" cy="${y - 46}" r="16" fill="url(#glow)"/>` : ''}<line x1="${x}" y1="${y - 38}" x2="${x}" y2="${y - 42}" stroke="#222" stroke-width="2"/>`).join('')}
  <circle cx="-30" cy="6" r="4" fill="#d4a017"/><circle cx="30" cy="8" r="4" fill="#d4a017"/></g>` : ''}
 <g class="${d.klingelt ? 'bu-ring' : ''} klick" data-a="telefon"><rect x="990" y="466" width="96" height="34" rx="6" fill="#2a2a2a"/><rect x="998" y="456" width="80" height="16" rx="8" fill="#3a3a3a"/><circle cx="1072" cy="483" r="5" fill="${d.klingelt ? '#ff3b3b' : '#555'}"/></g>
 <g class="klick" data-a="fund"><rect x="1110" y="430" width="110" height="64" fill="#b48a52" stroke="#7a5a32"/><rect x="1104" y="424" width="122" height="12" fill="#9a7440"/><rect x="1130" y="452" width="70" height="20" fill="#f1efe8"/><text x="1165" y="466" font-size="10" text-anchor="middle" fill="#333" font-weight="700">FUNDSACHEN</text></g>
 <g><rect x="20" y="436" width="60" height="60" fill="#4b525c"/><rect x="24" y="444" width="52" height="8" fill="#f1efe8"/><rect x="24" y="462" width="52" height="8" fill="#e8f0fa"/><rect x="24" y="480" width="52" height="8" fill="#fbe9c8"/></g>
 <rect x="400" y="470" width="30" height="24" rx="3" fill="#e5e7eb"/><path d="M430 476 q10 0 10 8 q0 8 -10 8" fill="none" stroke="#e5e7eb" stroke-width="3"/><path d="M410 466 q4 -8 0 -14 M420 466 q4 -8 0 -14" stroke="#ffffff60" stroke-width="2" fill="none"/>
 <g transform="translate(0 20)"><path d="M300 300 q30 -40 60 -6 l-8 8 q-20 -16 -44 6z" fill="#c62828"/><rect x="296" y="296" width="56" height="10" rx="5" fill="#fff"/><circle cx="360" cy="292" r="7" fill="#fff"/></g>
 ${amTresen.length ? pille(590, 210, `🧍 <tspan fill="#FFCC00" font-weight="700">${esc(amTresen.map(p => p.name).join(', '))}</tspan> am Tresen`) : ''}
 ${wartend.length ? pille(70, 224, `🪑 Wartet: ${esc(d.wartend.map(w => w.personen[0].name.split(' ').slice(-1)[0]).join(', '))}`) : pille(70, 224, '🪑 Wartebereich leer')}
 ${d.vivaAus ? pille(110, 300, '🖥 ViVA · <tspan fill="#ff8a80" font-weight="700">keine Verbindung</tspan>', { rot: 1, a: 'viva' }) : ''}
 ${d.klingelt ? pille(960, 424, `☎ klingelt: ${esc(d.klingelt)}`, { rot: 1, a: 'telefon' }) : ''}
 ${pille(1040, 392, `📦 Fundsachen · ${d.fundOffen} in Verwahrung`, { a: 'fund' })}
 ${pille(14, 530, '📋 Vordrucke (Notverfahren)')}
 ${pille(1000, 570, '🗂 Vorgänge', { a: 'viva' })}
 ${d.gewahrsam ? pille(452, 556, `🔑 Gewahrsam Zelle 2 · ${d.gewahrsam.ueberfaellig ? '<tspan fill="#ff8a80" font-weight="700">Kontrolle überfällig</tspan>' : 'Kontrolle ' + d.gewahrsam.faellig}`, { a: 'gewahrsam', rot: d.gewahrsam.ueberfaellig }) : pille(452, 556, '🔑 Gewahrsam · frei')}
</svg>`;
}

export default class Tresen extends App {
  constructor(shell) {
    super(shell); this.d = null; this.tab = 'notizen'; this.notizen = {}; this.chips = 'fragen';
    this.el.addEventListener('keydown', e => { if (e.target.dataset.k === 'frage' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.a_sagen(); } });
    this.el.addEventListener('input', e => { if (e.target.dataset.k === 'notiz' && this.d && this.d.gespraech) this.notizen[this.d.gespraech.id] = e.target.value; });
  }
  sigKey() { return ['tresen']; }
  async aktualisieren() {
    this.d = await (await fetch('/api/tresen')).json();
    const g = this.d.gespraech;
    this.titelSetzen && this.titelSetzen(g ? `Gespräch · Wachtresen · ${g.personen.map(p => p.name).join(', ')} · ${this.d.uhr} Uhr` : `Wachtresen · Polizeiwache Siegburg · ${this.d.datum} · ${this.d.uhr}`);
    this.zeichne(g ? this.gespraechHtml(g) : this.szeneHtml());
  }
  szeneHtml() {
    const d = this.d; const w = d.wartend[0];
    const bar = w ? `<div class="bu-bar">${w.personen.map(p => av(p.kurz, p.key)).join('')}<div style="flex:1;min-width:0"><b>${esc(w.personen.map(p => p.name).join(', '))}</b> <small>· ${w.zurueck ? 'wartet wieder' : 'wartet'} seit ${w.seit} Min.${w.ungeduldig ? ' · <span style="color:#ff8a80">wird ungeduldig</span>' : ''}${d.wartend.length > 1 ? ` · im Wartebereich ${d.wartend.length - 1} weitere` : ''}</small><br>„${esc(w.satz)}“</div>
      <button class="btn pri" data-a="ansprechen" data-v="${w.id}">Ansprechen</button></div>`
      : `<div class="bu-bar leer"><small>${d.imDienst ? 'Niemand wartet am Tresen.' : 'Die Wache ist für Publikum geschlossen (Tresen Mo–Fr 07:00–15:30).'} Heute ${d.heute} Besucher.</small></div>`;
    return `<div class="bu-wrap">${szene(d)}${bar}</div>`;
  }
  gespraechHtml(g) {
    const d = this.d; const stimmung = g.stimmung;
    const sLabel = stimmung < 35 ? ['verärgert', '#e05252'] : stimmung < 55 ? ['angespannt', '#f2a24b'] : ['kooperativ', '#6ccb5f'];
    const pers = g.personen.map(p => `<div class="gs-p">${av(p.kurz, p.key)}<div style="flex:1"><b>${esc(p.name)}</b><small>${p.sprecher ? 'spricht' : 'begleitet'}${p.alter ? ', ' + p.alter + ' Jahre' : ''}</small>${p.sprecher ? `<div class="gs-bar"><i style="width:${Math.max(5, Math.min(100, stimmung))}%;background:${sLabel[1]}"></i></div><small style="color:${sLabel[1]}">${sLabel[0]}</small>` : ''}</div></div>`).join('');
    const status = [g.vorgang ? '✓ Vorgang in ViVA angelegt' : '', g.fund ? '✓ Fundsache angenommen' : '', g.bescheinigung ? '✓ Bescheinigung ausgehändigt' : '', g.verweis ? '✓ ' + (d.verweise.find(v => v.k === g.verweis) || {}).label : '', ...g.gegeben.map(h => '✓ Hinweis: ' + (d.hinweise.find(x => x.k === h) || {}).label)].filter(Boolean);
    const verlauf = g.dialog.map(x => { const ich = x.von === 'MIL'; const p = g.personen.find(y => y.key === 'b:' + x.von); return `<div class="gs-b ${ich ? 'me' : ''}">${ich ? '' : av(p ? p.kurz : '?', 'b:' + x.von)}<div class="tx"><b>${esc(x.name)}</b>${esc(x.text)}</div></div>`; }).join('');
    const chipListe = this.chips === 'fragen' ? d.fragen.map(f => `<span class="gs-ch" data-a="frage" data-v="${f.k}">${esc(f.label)}</span>`).join('')
      : this.chips === 'hinweise' ? d.hinweise.map(h => `<span class="gs-ch ${g.gegeben.includes(h.k) ? 'on' : ''}" data-a="hinweis" data-v="${h.k}">${esc(h.label)}</span>`).join('')
        : d.verweise.map(h => `<span class="gs-ch ${g.verweis === h.k ? 'on' : ''}" data-a="verweis" data-v="${h.k}">${esc(h.label)}</span>`).join('');
    const pers2 = g.personalien;
    const erfahren = `${pers2 ? `<div class="gs-vb"><b>Personalien</b><br>${esc(pers2.name)}, geb. ${esc(pers2.geb)}<br>${esc(pers2.anschrift)}${pers2.tel ? `<br>${esc(pers2.tel)} · ${esc(pers2.mail)}` : ''}</div>` : '<div class="gs-vb" style="color:#9ba1aa">Personalien noch nicht aufgenommen.</div>'}${g.fakten.map(f => `<div class="gs-vb"><b>${esc(f.label)}</b><br>${esc(f.text)}</div>`).join('')}`;
    return `<div class="gs"><div class="gs-l"><div class="gs-k">AM TRESEN</div>${pers}<div class="gs-p ich">${av('AM', 'MIL')}<div><b>Sie</b><small>Empfang und Geschäftszimmer</small></div></div>
      <div class="gs-k" style="margin-top:8px">ERLEDIGT</div>${status.length ? status.map(s => `<div style="font-size:12.5px;color:#9fdcae">${esc(s)}</div>`).join('') : '<div style="font-size:12.5px;color:#9ba1aa">noch nichts</div>'}
      <div style="flex:1"></div><div class="gs-k">UHR</div><div style="font-size:12px;color:#9ba1aa">Die Uhr steht während des Gesprächs. Jede Frage kostet eine Minute. Wer im Wartebereich sitzt, wartet weiter.</div>${d.wartend.length ? `<div class="gs-hin">🪑 ${d.wartend.length} ${d.wartend.length === 1 ? 'Person wartet' : 'Personen warten'}</div>` : ''}</div>
     <div class="gs-m"><div class="gs-tr" data-s="tr" data-unten>${verlauf}</div>
      <div class="gs-in"><div class="gs-an"><span class="gs-ch ${this.chips === 'fragen' ? 'on' : ''}" data-a="chips" data-v="fragen">Fragen</span><span class="gs-ch ${this.chips === 'hinweise' ? 'on' : ''}" data-a="chips" data-v="hinweise">Hinweise</span><span class="gs-ch ${this.chips === 'verweise' ? 'on' : ''}" data-a="chips" data-v="verweise">Verweisen an</span></div>
       <div class="gs-an" style="max-height:62px;overflow:auto">${chipListe}</div>
       <textarea class="gs-ta" rows="2" data-k="frage" placeholder="Was fragen oder sagen Sie? (Enter = sagen, Umschalt+Enter = neue Zeile)"></textarea>
       <div class="gs-knopf"><button class="btn pri" data-a="sagen">Sagen</button><button class="btn" data-a="anzeige">${g.vorgang ? 'Vorgang in ViVA öffnen' : 'Anzeige in ViVA aufnehmen'}</button><button class="btn" data-a="fundsache" ${g.fund ? 'disabled' : ''}>Fundsache annehmen</button><button class="btn" data-a="bescheinigung" ${!g.vorgang || g.bescheinigung ? 'disabled' : ''}>Bescheinigung drucken</button><span style="flex:1"></span><button class="btn" data-a="warten">Kurz warten lassen</button><button class="btn warn" data-a="ende">Verabschieden</button></div></div></div>
     <div class="gs-r"><div class="gs-tabs"><span class="${this.tab === 'notizen' ? 'on' : ''}" data-a="tab" data-v="notizen">Notizen</span><span class="${this.tab === 'erfahren' ? 'on' : ''}" data-a="tab" data-v="erfahren">Erfahren</span></div>
      ${this.tab === 'notizen' ? `<div class="gs-vbl"><textarea class="gs-no" data-k="notiz" data-neu placeholder="Eigene Notizen …">${esc(this.notizen[g.id] || '')}</textarea></div>` : `<div class="gs-vbl">${erfahren}</div>`}</div></div>`;
  }
  async a_ansprechen(id) { await this.aktion('tresen_ansprechen', { id: +id }); await this.aktualisieren(); }
  async a_frage(k) { await this.aktion('tresen_fragen', { frage: k }); await this.aktualisieren(); }
  async a_sagen() {
    const ta = $('[data-k="frage"]', this.el); const t = ta.value.trim(); if (!t) return; ta.value = '';
    await this.aktion('tresen_fragen', { text: t }); await this.aktualisieren();
    // KI formuliert die Antwort nach: kurz danach noch einmal laden
    setTimeout(() => this.aktualisieren(), 2500); setTimeout(() => this.aktualisieren(), 7000);
  }
  async a_hinweis(k) { await this.aktion('tresen_hinweis', { hinweis: k }); await this.aktualisieren(); }
  async a_verweis(k) { await this.aktion('tresen_verweis', { ziel: k }); await this.aktualisieren(); }
  a_chips(v) { this.chips = v; this.zeichne(this.gespraechHtml(this.d.gespraech)); }
  a_tab(v) { this.tab = v; this.zeichne(this.gespraechHtml(this.d.gespraech)); }
  async a_anzeige() {
    const g = this.d.gespraech; let id = g.vorgang;
    if (!id) { const r = await this.aktion('viva_neu', { besucher: g.id }); id = r.id; }
    if (id) this.shell.oeffne('viva', { id });
  }
  async a_fundsache() {
    const r = await this.shell.dialog({ titel: 'Fundsache annehmen', breite: 520, html: `<label>Bezeichnung und Beschreibung</label><input name="bez" placeholder="z. B. schwarze Geldbörse Leder, darin …"><label>Fundort und Fundzeit</label><input name="fundort" placeholder="z. B. Bushaltestelle Bahnhof, heute 07:30"><label>Wert (geschätzt)</label><input name="wert" placeholder="z. B. 40 €"><label><input type="checkbox" name="finderlohn" style="width:auto"> Finder verlangt Finderlohn / Rechte als Finder</label>`, knoepfe: [['Annehmen', 'pri'], ['Abbrechen']] });
    if (r.knopf !== 0) return;
    await this.aktion('viva_fund', { besucher: this.d.gespraech.id, ...r.werte }); await this.aktualisieren();
  }
  async a_bescheinigung() { await this.aktion('viva_bescheinigung', { id: this.d.gespraech.vorgang }); await this.aktualisieren(); }
  async a_warten() { await this.aktion('tresen_warten', {}); await this.aktualisieren(); }
  async a_ende() {
    const r = await this.aktion('tresen_ende', {}); await this.aktualisieren();
  }
  async a_gewahrsam() {
    const g = this.d.gewahrsam; if (!g) return;
    const r = await this.shell.dialog({ titel: 'Gewahrsamsbuch · Zelle 2', breite: 560, html: `<p><b>${esc(g.name)}</b> · seit ${esc(g.seit)} Uhr<br><span class="mu">${esc(g.grund)}</span></p>
      <p class="mu">Durch die Klappe gesehen: ${esc(g.eindruck)}.</p>
      <table style="width:100%;font-size:12.5px;margin:6px 0">${g.kontrollen.slice(-6).map(k => `<tr><td style="width:50px">${esc(k.uhr)}</td><td>${esc(k.zustand)}</td><td>${esc(k.bemerkung)}</td></tr>`).join('') || '<tr><td class="mu">Noch keine Kontrolle eingetragen.</td></tr>'}</table>
      <label>Zustand</label><select name="zustand"><option>ruhig</option><option>schläft</option><option>unruhig</option><option>aggressiv</option><option>auffällig – Arzt/RTW nötig</option></select>
      <label>Was haben Sie geprüft und gesehen?</label><input name="bemerkung" placeholder="z. B. angesprochen, reagiert, Atmung ruhig">`, knoepfe: [['Kontrolle eintragen', 'pri'], ['Abbrechen']] });
    if (r.knopf !== 0) return; await this.aktion('gewahrsam_kontrolle', r.werte); await this.aktualisieren();
  }
  a_viva() { this.shell.oeffne('viva'); }
  a_fund() { this.shell.oeffne('viva', { bereich: 'fund' }); }
  a_telefon() { this.shell.oeffne('anruf'); }
}
