// Microsoft Edge mit Tabs: PEP (Personaleinsatzplanung) und weitere Webanwendungen der Polizei NRW
import { App, esc, $ } from '../lib.js';
import { APP } from '../icons.js';

export const SEITEN = {
  pep: { titel: 'PEP – Personaleinsatzplanung', url: 'pep.polizei.nrw.de/rsk/pw-siegburg/dienstplan', modul: './web/pep.js', fav: 'pep' },
};

export default class Edge extends App {
  constructor(shell, opt) {
    super(shell); this.tabs = []; this.aktiv = null; this.seiten = {};
    this.el.innerHTML = `<div class="ed" style="display:flex;flex-direction:column;height:100%"><div class="ed-tabs"></div><div class="ed-bar"><span class="nv">‹ › ⟳</span><div class="url"><i>🔒</i><span class="u"></span></div><span style="color:#bdbdbd;letter-spacing:10px">☆ ⋯</span></div><div class="ed-page"></div></div>`;
    this.el.addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (!t) return; if (e.target.classList.contains('x')) this.schliesseTab(t.dataset.tab); else this.zeige(t.dataset.tab); }, true);
    this.start = opt && opt.tab ? opt : { tab: 'pep' };
  }
  sigKey() { const s = this.seiten[this.aktiv]; return s && s.sigKey ? s.sigKey() : null; }
  async aktualisieren() { if (this.start) { const o = this.start; this.start = null; return this.oeffnen(o); } const s = this.seiten[this.aktiv]; if (s) await s.aktualisieren(); }
  async oeffnen(opt) { const tab = opt.tab || 'pep'; await this.zeige(tab, opt); }
  async zeige(tab, opt = {}) {
    if (!this.seiten[tab]) {
      if (!this.tabs.includes(tab)) this.tabs.push(tab);
      const Mod = (await import(SEITEN[tab].modul)).default; const s = new Mod(this.shell, opt); s.edge = this; this.seiten[tab] = s;
      s.el.style.position = 'absolute'; s.el.style.inset = '0';
      $('.ed-page', this.el).appendChild(s.el); this.aktiv = tab; this.leiste(); await s.aktualisieren();
    } else if (Object.keys(opt).length && this.seiten[tab].oeffnen) this.seiten[tab].oeffnen(opt);
    this.aktiv = tab;
    for (const [k, s] of Object.entries(this.seiten)) s.el.style.display = k === tab ? 'flex' : 'none';
    this.leiste(); if (this.seiten[tab]) this.seiten[tab].aktualisieren();
  }
  schliesseTab(tab) { const s = this.seiten[tab]; if (s) s.el.remove(); delete this.seiten[tab]; this.tabs = this.tabs.filter(t => t !== tab); if (!this.tabs.length) return this.shell.schliesse('edge'); if (this.aktiv === tab) this.zeige(this.tabs[this.tabs.length - 1]); else this.leiste(); }
  leiste() {
    $('.ed-tabs', this.el).innerHTML = this.tabs.map(t => `<div class="ed-tab ${t === this.aktiv ? 'on' : ''}" data-tab="${t}"><span class="fv">${APP[SEITEN[t].fav]}</span><span class="ell">${esc(SEITEN[t].titel)}</span><span class="x">✕</span></div>`).join('') + `<div class="ed-tab" style="width:auto" data-neu>＋</div>`;
    $('.ed-tabs [data-neu]', this.el).onclick = () => this.neuerTab();
    $('.url .u', this.el).textContent = 'https://' + ((this.seiten[this.aktiv] && this.seiten[this.aktiv].url && this.seiten[this.aktiv].url()) || (SEITEN[this.aktiv] || {}).url);
    this.titelSetzen && this.titelSetzen(((this.seiten[this.aktiv] && this.seiten[this.aktiv].tabTitel && this.seiten[this.aktiv].tabTitel()) || (SEITEN[this.aktiv] || {}).titel) + ' – Microsoft Edge');
  }
  neuerTab() {
    this.shell.dialog({ titel: 'Neuer Tab', html: `<div class="ed-ntp">${Object.entries(SEITEN).map(([k, s]) => `<div data-i="${Object.keys(SEITEN).indexOf(k) + 1}">${APP[s.fav]}<span>${esc(s.titel.split(' – ')[0])}</span></div>`).join('')}</div>`, knoepfe: [['Abbrechen']] }).then(r => { const k = Object.keys(SEITEN)[r.knopf - 1]; if (k) this.zeige(k); });
  }
}
