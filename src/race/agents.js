import { HALF_WIDTH } from '../world/track.js';

// Computer-controlled cars. They live in track coordinates (distance, lateral offset), which keeps them on the road at any
// frame rate, and expose the same world-space state as the player so that contact works between everyone.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const HALF = 0.98;

class Agent {
  constructor(track, spec) {
    this.track = track; this.spec = spec; this.mass = spec.perf?.mass || 1450;
    this.v = 0; this.latV = 0; this.steer = 0; this.brake = 0; this.accelLong = 0; this.accelLat = 0; this.spin = 0; this.active = true; this.frame = {}; this.dir = 1;
  }
  place(s, lat) { this.s = ((s % this.track.length) + this.track.length) % this.track.length; this.lat = lat; this.sync(); }
  sync() {
    const f = this.track.point(this.s, this.lat, this.frame);
    this.x = f.px; this.y = f.py; this.z = f.pz;
    this.yaw = f.yaw + (this.dir < 0 ? Math.PI : 0) + Math.atan2(this.latV * this.dir, Math.max(8, this.v)) * 0.9 + this.spin;
    const sy = Math.sin(f.yaw), cy = Math.cos(f.yaw);
    this.vx = sy * this.v * this.dir + f.lx * this.latV; this.vz = cy * this.v * this.dir + f.lz * this.latV;
  }
  /** World-space impulse from contact. */
  kick(ix, iz, spin = 0) {
    const f = this.frame;
    this.v = Math.max(0, this.v + (ix * Math.sin(f.yaw) + iz * Math.cos(f.yaw)) * this.dir);
    this.latV = clamp(this.latV + ix * f.lx + iz * f.lz, -9, 9); this.spin = clamp(this.spin + spin, -0.6, 0.6); this.stun = 0.5;
  }
  move(dt) {
    this.spin *= Math.exp(-dt * 3.2);
    this.stun = Math.max(0, (this.stun || 0) - dt);
    this.lat = clamp(this.lat + this.latV * dt, -HALF_WIDTH + HALF, HALF_WIDTH - HALF);
    this.s = (this.s + this.v * this.dir * dt + this.track.length) % this.track.length;
    this.sync();
    this.steer = damp(this.steer, clamp(this.frame.curv * this.dir * 2.7 + (this.latV * this.dir) / Math.max(12, this.v) * 0.7, -0.4, 0.4), 8, dt);
    this.accelLat = this.v * this.v * this.frame.curv * this.dir;
  }
}

export class Rival extends Agent {
  constructor(track, spec, name, skill, seed, ease = 0.12) {
    super(track, spec);
    this.name = name; this.skill = skill; this.seed = seed; this.ease = ease; this.t = seed * 7;
    this.power = spec.perf.power * 745.7 * 0.9; this.top = spec.perf.top / 3.6; this.nitro = 3 + seed;
  }
  /** @param cars everyone else on the road @param gap metres ahead of the player (+) */
  update(dt, cars, gap, go) {
    this.t += dt;
    const T = this.track, i = T.i(Math.floor(this.s / T.step));
    // Rivals wait for a player who drops back and push harder when left behind, but never lets a rival corner beyond what its tyres could do.
    const band = clamp(-Math.max(gap, 0) * 0.0016 - Math.min(gap, 0) * 0.0006, -this.ease, 0.08);
    const wobble = Math.sin(this.t * 0.37 + this.seed * 5) * 0.02;
    let want = Math.min(T.cornerSpeed[i] * (this.skill + band + wobble), this.top * (0.93 + band));
    // Racing line with a personal offset, then steer around anything slower ahead.
    let lat = T.line[T.i(i + 5)] * 0.8 + Math.sin(this.t * 0.21 + this.seed * 9) * 1.1, block = null;
    for (const o of cars) {
      if (o === this || o.active === false) continue;
      const d = T.delta(this.s, o.s), ov = o.vAlong ?? o.v * (o.dir || 1), closing = this.v - ov;
      const reach = 9 + Math.max(0, closing) * 1.5;
      if (d > -4.6 && d < reach && Math.abs(o.lat - this.lat) < 2.5) {
        if (!block || d < block.d) block = { d, o, ov };
      }
    }
    if (block) {
      const room = (sgn) => (HALF_WIDTH - 1) - sgn * block.o.lat; // space on that side of the obstacle
      const cur = Math.sign(this.lat - block.o.lat) || 1, side = room(cur) > 2.4 ? cur : -cur;
      lat = block.o.lat + side * 2.75;
      if (block.d > 0 && block.d < 9 && Math.abs(block.o.lat - this.lat) < 1.9) want = Math.min(want, Math.max(2, block.ov + (block.d - 6) * 0.8));
    }
    lat = clamp(lat, -HALF_WIDTH + 1.3, HALF_WIDTH - 1.3);
    if (!go) want = 0;
    const boost = this.nitro > 0 && go && gap < -25 ? 1.35 : 1; if (boost > 1) this.nitro -= dt;
    const acc = Math.min((this.power * boost) / this.mass / Math.max(this.v, 7), 9.6) * (1 - (this.v / (this.top * 1.02)) ** 3);
    const a = this.v < want ? Math.min(acc, (want - this.v) * 4) : Math.max(-11.5, (want - this.v) * 3);
    this.v = Math.max(0, this.v + a * dt); this.accelLong = damp(this.accelLong, a, 8, dt); this.brake = a < -2.5 ? 1 : 0;
    const lv = clamp((lat - this.lat) * 1.5, -5.5, 5.5) * clamp(this.v / 14, 0, 1);
    this.latV = damp(this.latV, lv, this.stun ? 1.2 : 4, dt);
    this.move(dt);
  }
}

export const LANES = [-5.3, -1.85, 1.85, 5.3]; // right to left

export class TrafficCar extends Agent {
  constructor(track, spec, seed) { super(track, spec); this.seed = seed; this.rand = seed * 9301 + 7; }
  rnd() { this.rand = (this.rand * 16807 + 11) % 2147483647; return (this.rand % 10007) / 10007; }
  spawn(s, twoWay) {
    const lane = Math.floor(this.rnd() * 4);
    this.dir = twoWay && LANES[lane] > 0 ? -1 : 1;
    this.lane = lane; this.cruise = 19 + this.rnd() * 9 - (lane === 0 ? 3 : 0);
    this.v = this.cruise; this.latV = 0; this.spin = 0; this.passed = false; this.wait = 4 + this.rnd() * 9; this.signal = 0;
    this.place(s, LANES[lane]);
  }
  update(dt, cars) {
    const T = this.track;
    let want = this.cruise;
    for (const o of cars) { // keep a safe distance
      if (o === this || o.active === false || Math.abs(o.lat - this.lat) > 2) continue;
      const d = T.delta(this.s, o.s) * this.dir;
      if (d > 0 && d < 26) want = Math.min(want, Math.max(0, (o.vAlong ?? o.v * (o.dir || 1)) * this.dir + (d - 11) * 0.7));
    }
    this.wait -= dt;
    if (this.wait < 0 && this.dir > 0) { // indicate, then change to the neighbouring lane if it is clear
      const to = this.lane + (this.rnd() < 0.5 ? -1 : 1), ok = to >= 0 && to < (this.twoWay ? 2 : 4) && !cars.some((o) => o !== this && Math.abs(o.lat - LANES[to]) < 2.2 && Math.abs(T.delta(this.s, o.s)) < 24);
      if (ok) { this.next = to; this.signal = 1.3; }
      this.wait = 5 + this.rnd() * 9;
    }
    if (this.signal > 0) { this.signal -= dt; if (this.signal <= 0) this.lane = this.next; }
    const a = clamp((want - this.v) * 1.6, -8, 2.6);
    this.v = Math.max(0, this.v + a * dt); this.accelLong = a; this.brake = a < -1.6 ? 1 : 0;
    this.latV = damp(this.latV, clamp((LANES[this.lane] - this.lat) * 0.9, -2, 2), this.stun ? 1 : 3, dt);
    this.move(dt);
  }
}

/** Resolves contact between two cars, each approximated by two circles. Returns the impact speed (0 = no contact). */
export function collide(a, b) {
  const dx = a.x - b.x, dz = a.z - b.z;
  if (dx * dx + dz * dz > 25 || Math.abs((a.y || 0) - (b.y || 0)) > 2) return 0;
  const R = 1.0, O = 1.2;
  let best = 0, nx = 0, nz = 0, arm = 0;
  for (const p of [O, -O]) for (const q of [O, -O]) {
    const ex = dx + Math.sin(a.yaw) * p - Math.sin(b.yaw) * q, ez = dz + Math.cos(a.yaw) * p - Math.cos(b.yaw) * q, d = Math.hypot(ex, ez), pen = 2 * R - d;
    if (pen > best) { best = pen; nx = d > 1e-3 ? ex / d : 1; nz = d > 1e-3 ? ez / d : 0; arm = p; }
  }
  if (!best) return 0;
  const va = a.velocity ? a.velocity() : { x: a.vx, z: a.vz }, vb = { x: b.vx, z: b.vz };
  const rel = (va.x - vb.x) * nx + (va.z - vb.z) * nz, ma = a.mass, mb = b.mass, k = mb / (ma + mb);
  // Separate, then exchange momentum.
  if (a.velocity) { a.x += nx * best * k; a.z += nz * best * k; } else a.lat += (nx * a.frame.lx + nz * a.frame.lz) * best * k;
  b.lat = clamp(b.lat - (nx * b.frame.lx + nz * b.frame.lz) * best * (1 - k), -HALF_WIDTH + HALF, HALF_WIDTH - HALF);
  if (rel < 0) {
    const j = -1.25 * rel, turn = (nx * Math.cos(a.yaw) - nz * Math.sin(a.yaw)) * Math.sign(arm);
    a.kick(nx * j * k, nz * j * k, clamp(turn * j * 0.03, -0.35, 0.35));
    b.kick(-nx * j * (1 - k), -nz * j * (1 - k), clamp(-turn * j * 0.02, -0.25, 0.25));
  }
  return Math.max(0.01, -rel);
}
