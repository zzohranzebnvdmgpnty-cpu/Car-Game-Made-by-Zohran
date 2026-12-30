import { CARS, PAINTS, FINISHES, RIMS, GLOWS, carById } from '../data/cars.js';
import { TRACKS, TIMES, trackById } from '../data/tracks.js';
import { MODES, modeById, DRIFT_MEDALS, RUSH_MEDALS } from '../race/race.js';
import { CHAPTERS, LEVEL_COUNT, levelId, unlocked, nextLevel, starsFor, goalTexts } from '../data/career.js';
import { WHEELS } from './wheels.js';
import { store, save, record, fmtTime, fmtNum } from '../core/store.js';

// All screens outside the race itself. Each screen is plain markup; clicks are routed through data-act attributes.
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const STATS = { 'Top speed': (p) => (p.top - 200) / 160, Acceleration: (p) => (p.power / p.mass - 0.22) / 0.32, Handling: (p) => (p.grip - 0.85) / 0.32, Drift: (p) => p.drift };
const MEDAL = ['No medal', 'Bronze', 'Silver', 'Gold'];

export class Menu {
  /** @param host callbacks: start, resume, restart, quit, lookChanged, carChanged, settingChanged, frame, click */
  constructor(host) {
    this.host = host;
    this.root = document.querySelector('#menu'); this.over = document.querySelector('#overlay');
    for (const el of [this.root, this.over]) {
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (!b || b.disabled) return;
        host.click();
        this[b.dataset.act](b.dataset.v, b);
      });
      el.addEventListener('input', (e) => { const n = e.target.dataset.range; if (n) this.range(n, +e.target.value); });
    }
  }

  look(id = store.car) { return { color: carById(id).color, finish: 'gloss', rim: '#ffffff', tint: 0.5, glow: 'none', ...store.looks[id] }; }

  show(name) {
    this.name = name; this.over.hidden = true; this.root.hidden = false;
    document.body.dataset.screen = name;
    const y = this.root.querySelector('.scroll')?.scrollTop || 0, same = this.root.dataset.name === name;
    this.root.dataset.name = name;
    this.root.innerHTML = this[`$${name}`]();
    const strip = this.root.querySelector('.chapters'), sel = strip?.querySelector('[aria-pressed="true"]');
    if (sel) strip.scrollLeft = sel.offsetLeft - (strip.clientWidth - sel.offsetWidth) / 2;
    if (same) { const s = this.root.querySelector('.scroll'); if (s) s.scrollTop = y; }
    this.host.frame(name);
  }
  go(v) { if (this.name === 'garage') this.pickCar(store.car, true); this.show(v); }

  // --- Home
  $home() {
    const c = carById(store.car), best = TRACKS.map((t) => record(`lap:${t.id}`)).filter(Boolean).length;
    return `<div class="home"><h1>ZOHRAN<em>RACING</em></h1>
      <nav><button class="cta" data-act="go" data-v="career">Career<small>${this.#total()} of ${LEVEL_COUNT * 3} stars</small></button><button data-act="go" data-v="setup">Quick race</button><button data-act="go" data-v="garage">Garage</button><button data-act="go" data-v="settings">Settings</button><button class="quiet" data-act="go" data-v="credits">Credits</button></nav>
      <div class="plate"><span>${c.maker}</span><strong>${c.name}</strong><p>${c.perf.power} hp &nbsp; ${c.perf.top} km/h &nbsp; ${c.drive}</p>${best ? `<p class="dim">Lap records set on ${best} of ${TRACKS.length} circuits</p>` : ''}</div></div>`;
  }

  // --- Career
  #total() { return Object.values(store.career).reduce((a, b) => a + b, 0); }
  $career() {
    const [c, l] = store.at, ch = CHAPTERS[c], lv = ch.levels[l], P = store.career;
    const open = (i, k = 0) => unlocked(P, i, k), sum = (i) => CHAPTERS[i].levels.reduce((n, _, k) => n + (P[levelId(i, k)] || 0), 0);
    return `<header><button class="back" data-act="go" data-v="home" aria-label="Back">‹</button><h2>Career</h2><p class="note">${this.#total()} of ${LEVEL_COUNT * 3} stars</p><button class="cta" data-act="play">Start level ${levelId(c, l)}</button></header>
      <div class="scroll career">
        <div class="chapters">${CHAPTERS.map((x, i) => `<button data-act="chapter" data-v="${i}" aria-pressed="${i === c}" ${open(i) ? '' : 'disabled'}><img src="assets/ui/${x.track}.webp" alt="" draggable="false"><span><small>Chapter ${i + 1}</small><strong>${x.title}</strong><small>${open(i) ? `${sum(i)} of ${x.levels.length * 3} stars` : `Beat ${CHAPTERS[i - 1].levels.at(-1).boss} to open`}</small></span></button>`).join('')}</div>
        <p class="story">${ch.intro}</p>
        <div class="levels">${ch.levels.map((x, k) => `<button data-act="level" data-v="${k}" class="${x.boss ? 'boss' : ''}" aria-pressed="${k === l}" ${open(c, k) ? '' : 'disabled'}><b>${levelId(c, k)}</b><strong>${x.title}</strong>${open(c, k) ? this.#stars(P[levelId(c, k)] || 0) : '<small>Locked</small>'}</button>`).join('')}</div>
        <div class="brief"><p><strong>${modeById(lv.mode).name}${lv.laps ? `, ${lv.laps} lap${lv.laps > 1 ? 's' : ''}` : ''}.</strong> ${lv.brief}</p>${this.#goals(lv)}</div>
      </div>`;
  }
  #stars(n) { return `<span class="stars" role="img" aria-label="${n} of 3 stars">${[1, 2, 3].map((k) => `<svg viewBox="0 0 24 24" class="${k <= n ? 'on' : ''}"><path d="m12 2 3 6.6 7.2.8-5.4 4.8 1.5 7.1L12 17.7 5.7 21.3l1.5-7.1L1.8 9.4 9 8.6z"/></svg>`).join('')}</span>`; }
  #goals(lv, got = -1) { return `<ul class="goals">${goalTexts(lv).map((t, i) => `<li class="${got > i ? 'met' : ''}">${this.#stars(i + 1)}${t}</li>`).join('')}</ul>`; }
  chapter(v) { const c = +v, k = CHAPTERS[c].levels.findIndex((_, i) => unlocked(store.career, c, i) && !store.career[levelId(c, i)]); store.at = [c, k < 0 ? 0 : k]; save(); this.show('career'); }
  level(v) { store.at = [store.at[0], +v]; save(); this.show('career'); }
  play() { this.over.hidden = true; this.host.start(store.at); }
  next() { const [c, l] = this.done, nx = nextLevel(c, l); store.at = nx; save(); this.host.quit('career'); this.play(); }

  /** Asked once on a phone: the tap also lets iOS show its motion prompt. */
  chooseSteering() {
    const card = (v, name, text, art) => `<button data-act="steer" data-v="${v}">${art}<strong>${name}</strong><small>${text}</small></button>`;
    this.overlay('choose', `<div class="sheet cards"><h2>How do you want to steer?</h2>
      ${card('tilt', 'Turn the phone', 'Hold it like a steering wheel and turn.', '<svg viewBox="0 0 64 64" class="turn"><rect x="8" y="20" width="48" height="24" rx="4"/><path d="M12 12Q32 2 52 12M52 12l-2-7M52 12l-7 2"/></svg>')}
      ${card('wheel', 'Steering wheel', 'Spin the wheel on the screen.', WHEELS[0].svg)}
      ${card('buttons', 'Buttons', 'Tap left and right.', '<svg viewBox="0 0 64 64"><rect x="4" y="18" width="26" height="28" rx="5"/><rect x="34" y="18" width="26" height="28" rx="5"/><path d="M20 26l-6 6 6 6M44 26l6 6-6 6"/></svg>')}
      <p>You can change this at any time in Settings.</p></div>`);
  }
  async steer(v) { store.settings.steering = v; store.settings.chosen = true; save(); this.over.hidden = true; await this.host.settingChanged('steering', v); }

  // --- Race setup
  $setup() {
    const r = store.race, m = modeById(r.mode), t = trackById(r.track), time = r.time || t.time;
    const seg = (act, list, cur) => `<div class="seg">${list.map(([v, l]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join('')}</div>`;
    return `<header><button class="back" data-act="go" data-v="home" aria-label="Back">‹</button><h2>Choose your race</h2><p class="note">${m.blurb}</p><button class="cta" data-act="start">Start</button></header>
      <div class="scroll setup">
        <div class="modes" role="group" aria-label="Mode">${MODES.map((x) => `<button data-act="mode" data-v="${x.id}" aria-pressed="${x === m}">${x.name}</button>`).join('')}</div>
        <div class="tracks">${TRACKS.map((x) => `<button class="track" data-act="track" data-v="${x.id}" aria-pressed="${x === t}"><img src="assets/ui/${x.id}.webp" alt="" draggable="false"><span><strong>${x.name}</strong><small>${x.place}</small><small class="rec">${this.#rec(x.id, m.id)}</small></span></button>`).join('')}</div>
        <div class="opts"><label>Time of day</label>${seg('time', Object.entries(TIMES).map(([k, v]) => [k, v.label]), time)}
          ${m.laps ? `<label>Laps</label>${seg('laps', [[1, 1], [2, 2], [3, 3], [5, 5]], r.laps)}` : ''}
          ${m.rivals ? `<label>Rivals</label>${seg('difficulty', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], r.difficulty)}` : ''}
          ${m.laps ? `<label>Traffic</label>${seg('traffic', [[true, 'On'], [false, 'Off']], r.traffic)}` : ''}</div>
      </div>`;
  }
  #rec(t, m) { if (m === 'drift' || m === 'rush') { const v = record(`${m}:${t}`); return v ? `Best ${fmtNum(v)}` : 'No score yet'; } const v = record(`lap:${t}`); return v ? `Best lap ${fmtTime(v)}` : 'No lap yet'; }
  #set(k, v) { store.race[k] = v; save(); this.show('setup'); }
  mode(v) { this.#set('mode', v); }
  track(v) { store.race.time = null; this.#set('track', v); }
  time(v) { this.#set('time', v); }
  laps(v) { this.#set('laps', +v); }
  difficulty(v) { this.#set('difficulty', v); }
  traffic(v) { this.#set('traffic', v === 'true'); }
  start() { this.host.start(null); }

  // --- Garage
  $garage() {
    const id = this.view || store.car, c = carById(id), l = this.look(id), mine = id === store.car;
    const dots = (act, list, cur, label) => `<div class="swatches" role="group" aria-label="${label}">${list.map((v) => `<button class="sw ${v === 'none' ? 'none' : ''}" data-act="${act}" data-v="${v}" style="--c:${v === 'none' ? 'transparent' : v}" aria-pressed="${v === cur}" aria-label="${label} ${v}"></button>`).join('')}</div>`;
    return `<header><button class="back" data-act="go" data-v="home" aria-label="Back">‹</button><h2>Garage</h2><button class="cta" data-act="go" data-v="setup">Race</button></header>
      <aside class="info"><span class="maker">${c.maker}</span><h3>${c.name}</h3><p>${c.desc}</p>
        <dl>${Object.entries(STATS).map(([k, f]) => `<dt>${k}</dt><dd><i style="width:${Math.round(12 + 88 * Math.max(0, Math.min(1, f(c.perf))))}%"></i></dd>`).join('')}</dl>
        <p class="spec">${c.perf.power} hp &nbsp; ${c.perf.mass} kg &nbsp; ${c.perf.top} km/h &nbsp; ${c.drive}</p></aside>
      <div class="picker"><button data-act="nextCar" data-v="-1" aria-label="Previous car">‹</button><span>${CARS.map((x) => `<i class="${x.id === id ? 'on' : ''}"></i>`).join('')}</span><button data-act="nextCar" data-v="1" aria-label="Next car">›</button>
        <button class="use" data-act="pickCar" data-v="${id}" ${mine ? 'disabled' : ''}>${mine ? 'Selected' : 'Select'}</button></div>
      <aside class="tune scroll"><h4>Paint</h4>${dots('paint', PAINTS, l.color, 'Paint')}
        <h4>Finish</h4><div class="seg wrap">${FINISHES.map((f) => `<button data-act="finish" data-v="${f}" aria-pressed="${f === l.finish}">${cap(f)}</button>`).join('')}</div>
        <h4>Rims</h4>${dots('rim', RIMS, l.rim, 'Rims')}
        <h4>Underglow</h4>${dots('glow', GLOWS, l.glow, 'Underglow')}
        <h4>Window tint</h4><input type="range" min="0" max="1" step="0.05" value="${l.tint}" data-range="tint" aria-label="Window tint">
        <button class="quiet" data-act="stock">Reset to factory look</button></aside>`;
  }
  nextCar(v) { const i = CARS.findIndex((c) => c.id === (this.view || store.car)); this.view = CARS[(i + +v + CARS.length) % CARS.length].id; this.host.carChanged(this.view, this.look(this.view)); this.show('garage'); }
  pickCar(id, back) { if (back !== true) store.car = id; save(); if (back === true && this.view && this.view !== store.car) this.host.carChanged(store.car, this.look()); this.view = null; if (back !== true) { this.view = id; this.show('garage'); } }
  #style(k, v) { const id = this.view || store.car; store.looks[id] = { ...store.looks[id], [k]: v }; save(); this.host.lookChanged(this.look(id)); if (k !== 'tint') this.show('garage'); }
  paint(v) { this.#style('color', v); }
  finish(v) { this.#style('finish', v); }
  rim(v) { this.#style('rim', v); }
  glow(v) { this.#style('glow', v); }
  stock() { const id = this.view || store.car; delete store.looks[id]; save(); this.host.lookChanged(this.look(id)); this.show('garage'); }

  // --- Settings (also reachable from the pause screen)
  $settings() { return `<header><button class="back" data-act="go" data-v="home" aria-label="Back">‹</button><h2>Settings</h2></header><div class="scroll">${this.#settings()}</div>`; }
  #settings() {
    const s = store.settings;
    const row = (label, hint, body) => `<div class="row"><div><strong>${label}</strong>${hint ? `<small>${hint}</small>` : ''}</div>${body}</div>`;
    const seg = (k, list) => `<div class="seg">${list.map(([v, l]) => `<button data-act="set" data-v="${k}:${v}" aria-pressed="${String(s[k]) === String(v)}">${l}</button>`).join('')}</div>`;
    return `<div class="rows">
      ${row('Steering', { buttons: 'Left and right touch buttons.', wheel: 'Turn the on-screen wheel with your thumb.', tilt: 'Hold the phone like a steering wheel and turn it.' }[s.steering], seg('steering', [['buttons', 'Buttons'], ['wheel', 'Wheel'], ['tilt', 'Turn phone']]))}
      ${row('Steering wheel', 'The wheel shown on screen.', `<div class="wheels">${WHEELS.map((w) => `<button data-act="set" data-v="wheel:${w.id}" aria-pressed="${w.id === s.wheel}" aria-label="${w.name} wheel">${w.svg}<small>${w.name}</small></button>`).join('')}</div>`)}
      ${row('Steering sensitivity', '', `<input type="range" min="0" max="1" step="0.05" value="${s.sensitivity}" data-range="sensitivity" aria-label="Steering sensitivity">`)}
      ${row('Steering assist', 'Gently follows the road when you let go.', seg('assist', [[true, 'On'], [false, 'Off']]))}
      ${row('Automatic throttle', 'Accelerates for you. Brake and reverse still work.', seg('autoGas', [[true, 'On'], [false, 'Off']]))}
      ${row('Graphics', 'Applies from the next race. Medium suits most iPhones.', seg('quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]))}
      ${row('Sound', '', seg('sound', [[true, 'On'], [false, 'Off']]))}
      ${row('Volume', '', `<input type="range" min="0" max="1" step="0.05" value="${s.volume}" data-range="volume" aria-label="Volume">`)}
      ${row('Speed', '', seg('units', [['kmh', 'km/h'], ['mph', 'mph']]))}</div>`;
  }
  async set(v) {
    const [k, raw] = v.split(':'), val = raw === 'true' ? true : raw === 'false' ? false : raw;
    store.settings[k] = val; save();
    await this.host.settingChanged(k, val);
    this.refresh();
  }
  refresh() { if (!this.over.hidden && this.overName === 'options') this.options(); else if (this.name === 'settings' && !this.root.hidden) this.show('settings'); }
  range(k, v) {
    if (k === 'tint') this.#style('tint', v); else { store.settings[k] = v; save(); this.host.settingChanged(k, v); }
  }

  // --- Credits
  $credits() {
    return `<header><button class="back" data-act="go" data-v="home" aria-label="Back">‹</button><h2>Credits</h2></header><div class="scroll prose">
      <p>A game by Zohran. Cars, circuits and brands in the game are fictional. It is built with open 3D and audio work by the people below; full licence details are in <a href="CREDITS.md" target="_blank" rel="noopener">CREDITS.md</a>.</p>
      <h4>Cars</h4><p>Concept Z: Eric Chadwick, © Darmstadt Graphics Group (CC BY 4.0). Raiden GT: MasterLife (CC BY). Veleno SV: hasapeta (CC BY). Bavaria GT3: Neubi (CC0). Sakura 86: Socksthecat (CC BY 4.0). Goblin V12: ollitei (CC BY). Rally STX: lubomircenovsky (CC BY-SA 3.0). Traffic: VeTi, scrawl, Neubi (CC BY-SA), ANDREO12 (CC BY 4.0). Several were prepared for Stunt Rally by CryHam. All were converted and optimised for this game.</p>
      <h4>World</h4><p>Trees: LordSamueliSolo and LadyLionStudios (CC BY 4.0), Christian Herzog. Rocks and ground: yughues, arikel (CC0). Skies: ambientCG and Poly Haven (CC0).</p>
      <h4>Sound</h4><p>Engines: CryHam (CC BY 4.0). Impacts and gear shift: Halleck, edited by CryHam (CC BY 4.0).</p>
      <h4>Code and type</h4><p>three.js (MIT). Barlow Condensed by Jeremy Tribby (OFL).</p></div>`;
  }

  // --- Overlays during a race
  overlay(name, html) { this.overName = name; this.over.className = name; this.over.innerHTML = html; this.over.hidden = false; }
  pause() {
    this.overlay('pause', `<div class="sheet"><h2>Paused</h2><button class="cta" data-act="resume">Resume</button><button data-act="restart">Restart</button><button data-act="options">Settings</button><button data-act="quit">Leave race</button></div>`);
  }
  options() { const y = this.over.querySelector('.scroll')?.scrollTop || 0; this.overlay('options', `<header><button class="back" data-act="pause" aria-label="Back">‹</button><h2>Settings</h2></header><div class="scroll">${this.#settings()}</div>`); this.over.querySelector('.scroll').scrollTop = y; }
  resume() { this.over.hidden = true; this.host.resume(); }
  restart() { this.over.hidden = true; this.host.restart(); }
  quit(v) { this.over.hidden = true; this.host.quit(v || 'home'); }

  results(r, cfg = {}) {
    if (cfg.career) return this.levelDone(r, cfg.career);
    const nth = (n) => n + (['th', 'st', 'nd', 'rd'][n] || 'th'), m = modeById(r.mode), goals = r.mode === 'drift' ? DRIFT_MEDALS : RUSH_MEDALS;
    const title = r.table ? (r.place === 1 ? 'You win' : `${nth(r.place)} place`) : r.medal !== null ? MEDAL[r.medal] : 'Finished';
    const row = (k, v) => `<dt>${k}</dt><dd>${v}</dd>`;
    this.overlay('results', `<div class="sheet wide"><div class="lead p${r.table ? r.place : r.medal === null ? 0 : 4 - r.medal}"><span>${m.name}, ${trackById(store.race.track).name}</span><h2>${title}</h2>
      <dl>${r.medal !== null ? row('Score', fmtNum(r.score) + (r.record ? ' (record)' : '')) + (r.medal < 3 ? row(`${MEDAL[r.medal + 1]} at`, fmtNum(goals[r.medal])) : '') : row('Race time', fmtTime(r.time))}${r.best ? row('Best lap', fmtTime(r.best)) : ''}${r.bestDrift ? row('Best drift', fmtNum(r.bestDrift)) : ''}</dl></div>
      ${r.table ? `<ol>${r.table.map((x) => `<li class="${x.you ? 'you' : ''}"><b>${x.place}</b><span>${x.name}<small>${x.car}</small></span><i>${x.time !== null ? fmtTime(x.time) : r.mode === 'elimination' && x.place > 1 ? 'Out' : x.gap ? `+${x.gap.toFixed(0)} m` : ''}</i></li>`).join('')}</ol>` : ''}
      <div class="acts"><button class="cta" data-act="restart">Race again</button><button data-act="quit" data-v="setup">Change race</button><button data-act="quit" data-v="garage">Garage</button></div></div>`);
  }
  levelDone(r, [c, l]) {
    this.done = [c, l];
    const ch = CHAPTERS[c], lv = ch.levels[l], id = levelId(c, l), n = starsFor(lv, r), old = store.career[id] || 0, nx = nextLevel(c, l);
    if (n > old) store.career[id] = n;
    if (n && nx) store.at = nx; else store.at = [c, l];
    save();
    const last = l === ch.levels.length - 1, open = (store.career[id] || 0) > 0;
    const facts = lv.stars.score ? `Score ${fmtNum(r.score)}` : lv.stars.time ? `Time ${fmtTime(r.time)}` : `${['', '1st', '2nd', '3rd', '4th', '5th', '6th'][r.place]} place${lv.stars.margin && r.place === 1 ? `, won by ${r.table[1].gap.toFixed(0)} m` : ''}`;
    this.overlay('results', `<div class="sheet wide level"><div class="lead"><span>Level ${id}, ${lv.title}</span><h2>${n ? (last ? (nx ? 'Chapter complete' : 'Champion') : 'Level complete') : 'Not this time'}</h2><p class="fact">${facts}</p>${n && last ? `<p>${ch.outro}</p>` : ''}</div>
      <div>${this.#stars(n)}${this.#goals(lv, n)}</div>
      <div class="acts">${open && nx ? `<button class="cta" data-act="next">${last ? `Chapter ${nx[0] + 1}` : 'Next level'}</button><button data-act="restart">Race again</button>` : '<button class="cta" data-act="restart">Try again</button>'}<button data-act="quit" data-v="career">Career</button><button data-act="quit" data-v="garage">Garage</button></div></div>`);
  }
  message(title, text, act = 'reload', label = 'Reload') { this.overlay('pause', `<div class="sheet"><h2>${title}</h2><p>${text}</p><button class="cta" data-act="${act}">${label}</button></div>`); }
  reload() { location.reload(); }
}
