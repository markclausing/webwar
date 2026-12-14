// The campaign menu (#60): a map on parchment per act, the missions on it as medallions along a dotted road. Won
// missions get a tick and stars for the difficulty, the next one glows, the rest is still on lock.
import { ACTS, loadProgress, isOpen, current } from './campaign.js';
import { MISSIONS, CAMPAIGN } from './missions/index.js';

const DIFF_NAME = { easy: 'Makkelijk', normal: 'Normaal', hard: 'Moeilijk' };
const STARS = { easy: 1, normal: 2, hard: 3 };
const ROMAN = ['', 'I', 'II', 'III'];
// where an act's three missions lie on its map (viewBox 300 × 132), and the road between them
const SPOTS = [[48, 86], [150, 44], [252, 84]];
const ROAD = 'M18,108 C30,96 36,92 48,86 C86,66 104,40 150,44 C196,48 214,96 252,84 C268,79 276,70 284,58';
const STAR = 'M0,-3.6 L1.1,-1.1 L3.6,-1.1 L1.6,0.6 L2.3,3.2 L0,1.7 L-2.3,3.2 L-1.6,0.6 L-3.6,-1.1 L-1.1,-1.1z';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// a few drawings in the margin, per act (in ink, like on an old map)
const tree = (x, y, s = 1) => `<path d="M${x},${y - 9 * s} l${5 * s},${9 * s} h${-10 * s}z" class="ink-tree"/><path d="M${x},${y} v${2.5 * s}" class="ink"/>`;
const house = (x, y) => `<path d="M${x - 5},${y} v-5 l5,-4 l5,4 v5z" class="ink-house"/>`;
const DECOR = {
  1: () => [
    house(14, 78), house(25, 72), house(22, 88), // Emberdal
    tree(84, 100), tree(94, 106, 0.8), tree(112, 28), tree(122, 22, 0.8), tree(176, 20), tree(188, 26, 0.8), tree(120, 104), tree(272, 112, 0.9), tree(286, 104, 0.7),
    '<circle cx="182" cy="40" r="6" class="ink-moon"/><circle cx="185" cy="38" r="5" class="ink-moonbite"/>', // the full moon over Emberdal
    '<path d="M198,6 C210,34 196,60 214,82 C228,100 216,118 224,132" class="ink-river"/>', // the great river, and Grommel's bridge
    '<path d="M209,76 h12 M209,81 h12" class="ink-bridge"/>',
    tree(286, 26, 0.9), tree(276, 34, 0.8), tree(292, 40, 0.7), // het Oerwoud begins
  ].join(''),
  2: () => [tree(40, 40), tree(52, 34, 0.8), tree(64, 44), tree(240, 30), tree(250, 38, 0.8), '<circle cx="150" cy="100" r="7" class="ink-moon"/>'].join(''),
  3: () => ['<path d="M200,110 l22,-40 l22,40z" class="ink-tree"/><path d="M216,76 q6,-10 12,0" class="ink"/>', tree(50, 40), tree(62, 46, 0.8)].join(''),
};

export class CampaignMenu {
  // root: the #campaignMenu panel; start(id, diff) starts a mission; all: every mission open (?proef)
  constructor(root, { start, getDiff, all = false }) {
    this.root = root; this.start = start; this.getDiff = getDiff; this.all = all;
    this.act = 1; this.sel = null; this.p = { done: {} };
    this.$ = (s) => root.querySelector(s);
    this.$('#campActs').onclick = (e) => { const b = e.target.closest('button'); if (b) { this.act = +b.dataset.act; this.sel = this.firstOf(this.act); this.render(); } };
    const pick = (e) => { const n = e.target.closest('.node'); if (n) { this.sel = n.dataset.id; this.render(); } };
    this.$('#campMap').onclick = pick;
    this.$('#campMap').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { pick(e); e.preventDefault(); } };
    this.$('#btnCampPlay').onclick = () => { if (this.playable()) this.start(this.sel, this.getDiff()); };
  }
  open() {
    this.p = loadProgress(localStorage);
    this.sel = current(this.p, this.all);
    this.act = (ACTS.find((a) => a.missions.includes(this.sel)) || ACTS[0]).n;
    this.render();
  }
  firstOf(n) { const a = ACTS[n - 1]; return a.missions.find((id) => isOpen(this.p, id, this.all) && !this.p.done[id]) || a.missions[0] || `soon:${n}:0`; }
  playable() { return !!this.sel && !!MISSIONS[this.sel] && isOpen(this.p, this.sel, this.all); }
  state(id) { return this.p.done[id] ? 'done' : isOpen(this.p, id, this.all) ? 'open' : 'locked'; }

  render() {
    const act = ACTS[this.act - 1];
    // the acts: one tab each; an act without missions yet can be looked at, not played
    this.$('#campActs').innerHTML = ACTS.map((a) => `<button data-act="${a.n}" class="${a.n === this.act ? 'on' : ''}">Akte ${ROMAN[a.n]}</button>`).join('');
    // the map
    // the missions that are there, then the ones still to come
    const items = [...act.missions.map((id) => ({ id, m: MISSIONS[id], st: this.state(id) })),
      ...(act.soon || []).slice(act.missions.length).map((name, j) => { const k = act.missions.length + j; return { id: `soon:${act.n}:${k}`, m: { title: name, place: name, n: (act.n - 1) * 3 + k + 1 }, st: 'soon' }; })];
    const nodes = items.map(({ id, m, st }, k) => {
      const [x, y] = SPOTS[k], sel = id === this.sel ? ' sel' : '';
      // stars above a won mission: one for every step of difficulty it was won on
      const ns = st === 'done' ? STARS[this.p.done[id]] : 0;
      const pips = Array.from({ length: ns }, (_, i) => `<path transform="translate(${x - (ns - 1) * 4.5 + i * 9},${y - 21})" d="${STAR}" class="star"/>`).join('');
      const mark = st === 'done' ? `<path d="M${x - 5},${y} l3.5,4 l7,-8" class="tick"/>`
        : st === 'open' ? `<text x="${x}" y="${y + 4.5}" class="num">${m.n}</text>`
          : `<path d="M${x - 4},${y - 1} h8 v7 h-8z M${x - 2.5},${y - 1} v-3 a2.5,2.5 0 0 1 5,0 v3" class="lock"/>`;
      return `<g class="node ${st}${sel}" data-id="${esc(id)}" role="button" tabindex="0" aria-label="Missie ${m.n}: ${esc(m.title)}">
        ${st === 'open' ? `<circle cx="${x}" cy="${y}" r="17" class="glow"/>` : ''}
        <circle cx="${x}" cy="${y}" r="13" class="medal"/>${mark}${pips}
        <text x="${x}" y="${y + 27}" class="place">${esc(m.place || m.title)}</text></g>`;
    }).join('');
    this.$('#campMap').innerHTML = `<svg viewBox="0 0 300 132" aria-label="De kaart van Akte ${ROMAN[act.n]}">
      <text x="150" y="14" class="acttitle">Akte ${ROMAN[act.n]} · ${esc(act.title)}</text>
      ${(DECOR[act.n] || (() => ''))()}
      <path d="${ROAD}" class="road"/>${nodes}
      ${act.missions.length ? '' : '<text x="150" y="126" class="soon">Komt eraan</text>'}</svg>`;
    // the chosen mission
    const id = this.sel, m = MISSIONS[id], soon = !m, k = soon ? +id.split(':')[2] : CAMPAIGN.indexOf(id);
    const title = soon ? act.soon[k] : m.title, n = soon ? (act.n - 1) * 3 + k + 1 : m.n;
    this.$('#campTitle').textContent = `Missie ${n} · ${title}`;
    const st = soon ? 'soon' : this.state(id);
    this.$('#campState').textContent = st === 'done' ? `Gewonnen op ${DIFF_NAME[this.p.done[id]]}` : st === 'open' ? 'Nog niet gewonnen'
      : st === 'locked' ? `Op slot: win eerst missie ${n - 1}` : 'Dit deel van het verhaal komt eraan.';
    this.$('#campState').className = `cstate ${st}`;
    this.$('#campBlurb').textContent = soon ? '' : m.blurb || '';
    const play = this.$('#btnCampPlay');
    play.disabled = !this.playable();
    play.textContent = soon ? 'Komt eraan' : st === 'locked' ? 'Op slot' : st === 'done' ? `Speel missie ${n} nog een keer` : `Speel missie ${n}`;
  }
}
