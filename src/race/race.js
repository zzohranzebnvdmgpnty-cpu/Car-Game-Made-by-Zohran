import { Rival, TrafficCar, collide } from './agents.js';
import { CARS, TRAFFIC_CARS } from '../data/cars.js';

// Rules of the game: grid, countdown, laps, positions, scoring and results for every mode. No rendering in here.

export const MODES = [
  { id: 'circuit', name: 'Circuit', blurb: 'Laps against five rivals. First across the line wins.', rivals: 5, laps: true },
  { id: 'sprint', name: 'Sprint', blurb: 'No laps. One dash from the start to the finish line.', rivals: 5, sprint: 0.56 },
  { id: 'elimination', name: 'Elimination', blurb: 'Every 25 seconds the car in last place is out.', rivals: 5 },
  { id: 'time', name: 'Time Trial', blurb: 'Empty road, your best lap, and its ghost to chase.', rivals: 0 },
  { id: 'rush', name: 'Traffic Rush', blurb: 'Beat the clock through two-way traffic. Near misses pay.', rivals: 0, traffic: true },
  { id: 'drift', name: 'Drift', blurb: 'Two minutes to score. Hold the slide, stay off the walls.', rivals: 0 },
  { id: 'free', name: 'Free Drive', blurb: 'No clock, light traffic. Just drive.', rivals: 0, traffic: true },
];
export const modeById = (id) => MODES.find((m) => m.id === id) || MODES[0];
export const DIFFICULTY = { easy: 0.57, normal: 0.71, hard: 0.84 };
// How much a rival far ahead eases off, so that a slower driver still has someone to race.
const EASE = { easy: 0.2, normal: 0.15, hard: 0.09 };
export const DRIFT_MEDALS = [8000, 18000, 32000], RUSH_MEDALS = [6000, 12000, 20000];
const NAMES = ['K. Mori', 'L. Vance', 'A. Silva', 'D. Novak', 'R. Osei', 'J. Lindqvist', 'T. Haddad'];
const ELIM = 25, DRIFT_TIME = 120;

export class Race {
  constructor({ track, player, mode, laps = 3, difficulty = 'normal', traffic = false, trafficCount = 9, best = null, skill = null, ease = null, sprint = null, clock = null, boss = null, bossCar = null, finite = false, seed = Math.floor(Math.random() * 1e6) }) {
    this.track = track; this.player = player; this.mode = modeById(mode); this.events = [];
    this.laps = this.mode.laps || finite ? laps : Infinity;
    // Distance to the finish line; endless modes have none.
    this.goal = this.mode.sprint ? (sprint ?? this.mode.sprint) * track.length : this.laps * track.length;
    this.phase = 'grid'; this.count = 3.6; this.beep = 4; this.time = 0; this.total = 0;
    this.score = 0; this.chain = null; this.nearChain = 0; this.nearT = 0; this.out = []; this.finished = [];
    this.lapTimes = []; this.lapStart = 0; this.best = best; this.wrongT = 0; this.stuckT = 0;
    this.traffic = []; this.rivals = [];
    const pool = CARS, n = boss ? 1 : this.mode.rivals;
    for (let k = 0; k < n; k++) {
      const spec = (boss && pool.find((c) => c.id === bossCar)) || pool[(k * 3 + seed) % pool.length];
      this.rivals.push(new Rival(track, spec, boss || NAMES[(k + seed) % NAMES.length], (skill ?? DIFFICULTY[difficulty]) + (n - 1 - k) * 0.012, k + 1, ease ?? EASE[difficulty]));
    }
    // Two-by-two grid with the player at the back; time-based modes start on the line.
    this.rivals.forEach((r, k) => { r.place(-9 - k * 8, k % 2 ? 2.6 : -2.6); r.prog = -9 - k * 8; });
    const back = n ? -9 - n * 8 : -8;
    player.reset(back, n % 2 ? 2.6 : n ? -2.6 : 0);
    player.prog = back; this.prevS = player.s;
    if (this.mode.traffic || traffic) {
      const two = this.mode.id === 'rush';
      for (let k = 0; k < trafficCount; k++) {
        const c = new TrafficCar(track, TRAFFIC_CARS[k % TRAFFIC_CARS.length], k + 1 + (seed % 97));
        c.twoWay = two; c.spawn(n ? 260 + k * 75 : 90 + k * 62, two);
        this.traffic.push(c);
      }
    }
    if (this.mode.id === 'elimination') this.clock = ELIM;
    if (this.mode.id === 'drift') this.clock = clock ?? DRIFT_TIME;
    if (this.mode.id === 'rush') { this.clock = 32; this.gates = 6; this.nextGate = track.length / 6; }
    this.remaining = this.goal - player.prog;
    this.#rank();
  }

  get length() { return this.track.length; }
  get lap() { return Math.max(1, Math.min(this.laps, Math.floor(this.player.prog / this.length) + 1)); }
  get go() { return this.phase !== 'grid'; }
  get lapTime() { return this.time - this.lapStart; }
  emit(type, data = {}) { this.events.push({ type, ...data }); }

  update(dt, input) {
    const p = this.player;
    if (this.phase === 'grid') {
      this.count -= dt;
      const b = Math.ceil(this.count);
      if (b < this.beep && b <= 3) { this.beep = b; this.emit('count', { n: Math.max(0, b) }); }
      // Revving on the line is allowed; moving is not.
      p.throttle += (input.throttle - p.throttle) * Math.min(1, dt * 6);
      p.rpm += (p.idle + p.throttle * p.redline * 0.62 - p.rpm) * Math.min(1, dt * 7);
      if (this.count <= 0) { this.phase = 'race'; if (input.throttle > 0.5 && this.count > -0.2 && p.rpm > p.redline * 0.4) p.vf = 3; }
      return;
    }
    this.time += this.phase === 'race' ? dt : 0; this.total += dt;
    p.update(dt, input);
    p.vAlong = p.vf * Math.cos(p.yaw - p.frame.yaw); p.v = p.vAlong; p.dir = 1;
    const cars = [p, ...this.rivals.filter((r) => r.active), ...this.traffic];
    for (const r of this.rivals) if (r.active) { const s0 = r.s; r.update(dt, cars, r.prog - p.prog, true); r.prog += this.track.delta(s0, r.s); }
    for (const c of this.traffic) c.update(dt, cars);
    this.#contacts(cars);
    p.prog += this.track.delta(this.prevS, p.s); this.prevS = p.s;
    this.#recycle();
    for (const e of p.events) this.#carEvent(e);
    p.events.length = 0;
    this.#rank();
    if (this.phase === 'race') { this.#laps(); this.#rules(dt); this.#drift(dt); this.#nearMiss(dt); }
    this.#help(dt, input);
  }

  #contacts(cars) {
    const p = this.player;
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const hit = collide(cars[i], cars[j]);
      if (hit > 0 && i === 0) {
        const o = cars[j]; o.passed = true;
        if (hit > 1.2 && this.total - (this.lastHit || -1) > 0.18) { this.lastHit = this.total; this.emit('hit', { force: Math.min(1, hit / 16), x: (p.x + o.x) / 2, y: p.y + 0.5, z: (p.z + o.z) / 2 }); this.#break(); }
      }
    }
  }

  #carEvent(e) {
    if (e.type === 'wall') { this.emit('wall', e); if (e.force > 0.12) this.#break(); } else this.emit(e.type, e);
  }

  #break() { // a crash ends combos
    if (this.chain && this.mode.id === 'drift') this.emit('toast', { text: 'Drift lost', tone: 'bad' });
    this.chain = null; this.nearChain = 0;
  }

  #recycle() {
    const p = this.player, two = this.mode.id === 'rush';
    for (const c of this.traffic) {
      const d = this.track.delta(p.s, c.s);
      if (d < -70 || d > 640) {
        const s = p.s + 330 + c.rnd() * 230;
        if (!this.traffic.some((o) => o !== c && Math.abs(this.track.delta(o.s, s)) < 16)) c.spawn(s, two);
      }
    }
  }

  #rank() {
    this.order = [this.player, ...this.rivals.filter((r) => r.active)].sort((a, b) => (a.done ?? 99) - (b.done ?? 99) || b.prog - a.prog);
    this.position = this.order.indexOf(this.player) + 1;
    this.field = this.rivals.length + 1;
  }

  #laps() {
    const p = this.player, n = Math.floor(p.prog / this.length);
    for (const r of this.rivals) if (r.active && r.done === undefined && r.prog >= this.goal) { r.done = this.finished.length; r.time = this.time; this.finished.push(r); }
    this.remaining = Math.max(0, this.goal - p.prog);
    if (this.mode.sprint) { if (p.prog >= this.goal) this.#cross(); return; }
    if (n > (this.lapN ?? 0)) {
      const t = this.time - this.lapStart, first = !this.best, better = first || t < this.best;
      this.lapN = n; this.lapStart = this.time; this.lapTimes.push(t);
      if (better) this.best = t;
      this.emit('lap', { n, time: t, best: better, final: n + 1 === this.laps });
      if (n >= this.laps) this.#cross();
    }
  }

  #cross() { // the player takes the flag
    const p = this.player;
    p.done = this.finished.length; p.time = this.time; this.finished.push(p); this.crossed = true; this.#rank(); this.finish();
  }

  #rules(dt) {
    const p = this.player, id = this.mode.id;
    if (this.clock !== undefined) {
      const before = Math.ceil(this.clock);
      this.clock -= dt;
      if (before <= 5 && Math.ceil(this.clock) < before && this.clock > 0) this.emit('tick');
    }
    if (id === 'elimination' && this.clock <= 0) {
      const last = this.order[this.order.length - 1];
      this.clock = ELIM; this.out.unshift(last);
      if (last === p) { this.place = this.order.length; this.finish(); return; }
      last.active = false;
      this.emit('eliminated', { name: last.name, rival: last });
      this.#rank();
      if (this.order.length === 1) { this.place = 1; this.finish(); }
    } else if (id === 'rush') {
      this.score = Math.max(this.score, 0) + Math.max(0, p.vAlong) * dt * 1.0;
      if (p.prog >= this.nextGate) { const add = Math.max(5, 13 - Math.floor(this.nextGate / this.length) * 2.5); this.clock += add; this.nextGate += this.length / this.gates; this.score += 500; this.emit('checkpoint', { add }); }
      if (this.clock <= 0) { this.clock = 0; this.finish(); }
    } else if (id === 'drift' && this.clock <= 0) { this.clock = 0; this.#bank(); this.finish(); }
  }

  #drift(dt) {
    const p = this.player;
    if (p.drifting && Math.abs(p.slip) > 0.1 && p.speed > 11) {
      const c = (this.chain ??= { points: 0, time: 0, mult: 1, idle: 0 });
      c.idle = 0; c.time += dt; c.mult = 1 + Math.min(4, Math.floor(c.time / 1.5) * 0.5);
      c.points += Math.abs(p.slip) * p.speed * dt * 42 * c.mult;
    } else if (this.chain && (this.chain.idle += dt) > 0.9) this.#bank(); // a short gap links one drift to the next
  }

  #bank() {
    const c = this.chain; this.chain = null;
    if (!c || c.points < 60) return;
    const pts = Math.round(c.points);
    if (this.mode.id === 'drift') this.score += pts;
    this.bestDrift = Math.max(this.bestDrift || 0, pts);
    this.emit('drift', { points: pts });
  }

  #nearMiss(dt) {
    const p = this.player;
    this.nearT -= dt; if (this.nearT < 0) this.nearChain = 0;
    if (p.speed < 22) return;
    for (const c of this.traffic) {
      const d = this.track.delta(p.s, c.s);
      if (c.passed || d > 1.5 || d < -9) continue;
      c.passed = true;
      const gap = Math.abs(c.lat - p.lat) - 1.95;
      if (gap > 0 && gap < 1.35) {
        this.nearChain++; this.nearT = 5; p.nitro = Math.min(100, p.nitro + 9);
        const pts = (c.dir < 0 ? 300 : 150) * this.nearChain;
        if (this.mode.id === 'rush') this.score += pts;
        this.emit('near', { points: pts, chain: this.nearChain, oncoming: c.dir < 0 });
      }
    }
  }

  #help(dt, input) {
    const p = this.player, facing = Math.cos(p.yaw - p.frame.yaw);
    this.wrongT = facing < -0.3 && p.vf > 3 ? this.wrongT + dt : 0;
    this.wrongWay = this.wrongT > 0.7;
    this.stuckT = p.speed < 1.2 && input.throttle > 0.5 ? this.stuckT + dt : 0;
    if (this.stuckT > 2.6) this.respawn();
  }

  respawn() {
    const p = this.player, keep = p.nitro;
    p.reset(p.s, Math.max(-3, Math.min(3, p.lat))); p.nitro = keep; this.prevS = p.s; this.stuckT = this.wrongT = 0; this.#break();
    this.emit('respawn');
  }

  finish() {
    if (this.phase === 'done') return;
    this.phase = 'done';
    const id = this.mode.id, medals = id === 'drift' ? DRIFT_MEDALS : id === 'rush' ? RUSH_MEDALS : null;
    // Anyone still on track is classified by distance covered.
    const table = id === 'elimination' ? [...new Set([...this.order, ...this.out])] : this.order;
    this.result = {
      mode: id, finished: !!this.crossed, place: this.place ?? this.position, field: this.field, time: this.time, best: this.lapTimes.length ? Math.min(...this.lapTimes) : null, laps: this.lapTimes.slice(), score: Math.round(this.score), bestDrift: this.bestDrift || 0,
      medal: medals ? medals.filter((m) => this.score >= m).length : null,
      table: this.rivals.length ? table.map((c, i) => ({ place: i + 1, name: c === this.player ? 'You' : c.name, car: c.spec.name, you: c === this.player, time: c.time ?? null, gap: Math.max(0, table[0].prog - c.prog) })) : null,
    };
    this.emit('finish', this.result);
  }
}
