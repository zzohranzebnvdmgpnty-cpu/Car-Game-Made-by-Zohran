import { fmtTime, fmtNum, store } from '../core/store.js';

// Race overlay: writes to the DOM only when a value actually changes.
const $ = (s) => document.querySelector(s);
const ORD = ['', 'ST', 'ND', 'RD', 'TH', 'TH', 'TH', 'TH'];

export class Hud {
  constructor() {
    this.el = { hud: $('#hud'), pos: $('#hudPos'), lap: $('#hudLap'), time: $('#hudTime'), sub: $('#hudSub'), map: $('#map'), board: $('#board'), toasts: $('#toasts'), big: $('#big'), combo: $('#combo'), wrong: $('#wrong'), rpm: $('#arcRpm'), nitro: $('#arcNitro'), speed: $('#speed'), gear: $('#gear'), dash: $('#dash'), btnNitro: $('#btnNitro') };
    this.cache = new Map();
  }
  #text(el, v) { if (this.cache.get(el) !== v) { this.cache.set(el, v); el.textContent = v; } }
  #stat(el, b, i) { this.#text(el.children[0], b); this.#text(el.children[1], i); }
  #hide(el, h) { if (el.hidden !== h) el.hidden = h; }

  start(race) {
    this.race = race; this.cache.clear(); this.el.toasts.textContent = ''; this.el.big.textContent = ''; this.boardT = 0;
    const t = race.track; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, d = '';
    for (let i = 0; i < t.n; i += 3) { const x = -t.x[i], z = -t.z[i]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); d += `${i ? 'L' : 'M'}${x.toFixed(0)} ${z.toFixed(0)}`; }
    const pad = 60, w = x1 - x0 + pad * 2, h = z1 - z0 + pad * 2, k = Math.max(w, h) / 100;
    this.el.map.setAttribute('viewBox', `${x0 - pad} ${z0 - pad} ${w} ${h}`);
    this.el.map.innerHTML = `<path d="${d}Z" stroke-width="${k * 7}" class="o"/><path d="${d}Z" stroke-width="${k * 3.4}"/>` + race.rivals.map(() => `<circle r="${k * 3.4}" class="r"/>`).join('') + `<circle r="${k * 4.8}" class="p"/>`;
    if (race.goal < Infinity) { // mark the finish line across the track
      const f = t.frame(race.goal), w2 = k * 7;
      this.el.map.insertAdjacentHTML('beforeend', `<path class="fl" stroke-width="${k * 3.2}" stroke-dasharray="${k * 2.4}" d="M${-f.x - f.lx * w2} ${-f.z - f.lz * w2}L${-f.x + f.lx * w2} ${-f.z + f.lz * w2}"/>`);
    }
    this.dots = [...this.el.map.querySelectorAll('circle')];
    this.#hide(this.el.board, !race.rivals.length);
    this.#hide(this.el.combo, true); this.#hide(this.el.wrong, true);
  }

  big(text, cls = '') { const e = this.el.big; e.className = cls; e.textContent = text; e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; }
  toast(text, tone = '') {
    const d = document.createElement('div'); d.className = `toast ${tone}`; d.textContent = text;
    while (this.el.toasts.children.length > 2) this.el.toasts.firstChild.remove();
    this.el.toasts.append(d); setTimeout(() => d.remove(), 1900);
  }

  update(dt) {
    const r = this.race, p = r.player, E = this.el, id = r.mode.id, mph = store.settings.units === 'mph';
    this.#text(E.speed, String(Math.round(p.kmh * (mph ? 0.6214 : 1))));
    this.#text(E.dash.querySelector('.unit'), mph ? 'MPH' : 'KM/H');
    this.#text(E.gear, p.reverse || p.gear < 0 ? 'R' : p.kmh < 1 && p.throttle < 0.05 ? 'N' : String(p.gear));
    E.rpm.style.strokeDashoffset = (100 - Math.min(100, (p.rpm / p.redline) * 100)).toFixed(1);
    E.nitro.style.strokeDashoffset = (100 - p.nitro).toFixed(1);
    E.dash.classList.toggle('hot', p.rpm > p.redline * 0.92);
    E.btnNitro.style.setProperty('--n', `${p.nitro.toFixed(0)}%`);
    document.body.classList.toggle('boost', p.nitroOn);
    // Mode-dependent read-outs
    const timed = r.clock !== undefined;
    if (r.rivals.length) this.#stat(E.pos, String(r.position), `${ORD[r.position]} / ${id === 'elimination' ? r.order.length : r.field}`);
    else if (id === 'time') this.#stat(E.pos, fmtTime(r.best), 'BEST LAP');
    else if (id === 'free') this.#stat(E.pos, String(Math.floor((r.player.prog + 8) / 100) / 10), 'KM DRIVEN');
    else this.#stat(E.pos, fmtNum(r.score), 'SCORE');
    if (r.mode.sprint) this.#stat(E.lap, (r.remaining / 1000).toFixed(1), 'KM TO FINISH');
    else this.#stat(E.lap, r.laps === Infinity ? String(r.lap) : `${r.lap}/${r.laps}`, 'LAP');
    this.#text(E.time, timed ? Math.max(0, r.clock).toFixed(1) : fmtTime(id === 'time' ? r.lapTime : r.time));
    E.time.classList.toggle('urgent', timed && r.clock < 6 && r.go);
    this.#text(E.sub, r.goal < Infinity && r.remaining < 900 && r.remaining > 0 && r.go ? `FINISH LINE ${Math.ceil(r.remaining / 10) * 10} M` : id === 'elimination' ? 'NEXT ELIMINATION' : id === 'rush' ? 'TO CHECKPOINT' : id === 'drift' ? 'TIME LEFT' : id === 'time' ? 'THIS LAP' : r.best && id === 'circuit' && r.lapTimes.length ? `BEST ${fmtTime(r.best)}` : '');
    this.#hide(E.wrong, !r.wrongWay);
    const c = r.chain;
    this.#hide(E.combo, !c || c.points < 60);
    if (c && c.points >= 60) { this.#text(E.combo.children[0], fmtNum(c.points)); this.#text(E.combo.children[1], `DRIFT ×${c.mult}`); }
    // Map and standings
    const put = (e, o) => { e.setAttribute('cx', (-o.x).toFixed(1)); e.setAttribute('cy', (-o.z).toFixed(1)); };
    r.rivals.forEach((o, i) => { put(this.dots[i], o); this.dots[i].style.display = o.active ? '' : 'none'; });
    put(this.dots[this.dots.length - 1], p);
    if (r.rivals.length && (this.boardT -= dt) <= 0) {
      this.boardT = 0.5;
      const html = r.order.map((o, i) => `<div class="${o === p ? 'you' : ''}"><b>${i + 1}</b>${o === p ? 'You' : o.name}<i>${o === p ? '' : `${o.prog > p.prog ? '+' : '−'}${Math.abs(o.prog - p.prog).toFixed(0)}m`}</i></div>`).join('');
      if (this.cache.get('b') !== html) { this.cache.set('b', html); E.board.innerHTML = html; }
    }
  }
}
