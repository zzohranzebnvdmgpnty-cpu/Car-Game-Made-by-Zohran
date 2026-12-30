// Headless vehicle-dynamics checks: node --import ./tests/hooks.mjs tests/physics.mjs
import { CarPhysics } from '../src/car/physics.js';
import { Track } from '../src/world/track.js';
import { TRACKS } from '../src/data/tracks.js';
import { CARS } from '../src/data/cars.js';
let bad = 0;
const ok = (c, m) => { console.log(c ? '  ok  ' : ' FAIL ', m); if (!c) bad++; };
// Straight, flat test strip with the same interface as a Track.
const strip = { n: 4000, step: 6, length: 24000, i: (k) => ((k % 4000) + 4000) % 4000, frame: (s) => ({ i: Math.floor(s / 6), x: 0, y: 0, z: s, yaw: 0, curv: 0, bank: 0, slope: 0, lx: 1, lz: 0 }), point(s, l) { return { ...this.frame(s), px: l, py: 0, pz: s }; }, locate(x, z) { return { i: Math.floor(z / 6), s: z, lat: 0, frame: this.frame(z) }; } };
const I = (o) => ({ steer: 0, throttle: 0, brake: 0, handbrake: false, nitro: false, reverse: false, ...o });
const run = (p, inp, t, f) => { for (let k = 0; k < t * 60; k++) { p.update(1 / 60, I(inp)); if (f?.(k / 60)) return k / 60; } return NaN; };
for (const spec of CARS) {
  const p = new CarPhysics(spec, strip);
  const t100 = run(p, { throttle: 1 }, 20, () => p.kmh >= 100); const t200 = t100 + run(p, { throttle: 1 }, 30, () => p.kmh >= 200);
  run(p, { throttle: 1 }, 45); const top = p.kmh, g = p.gear;
  p.vf = 100 / 3.6; const z0 = p.z; run(p, { brake: 1 }, 6, () => p.vf < 0.3); const stop = p.z - z0;
  run(p, { brake: 1 }, 3); const rev = p.vf;
  const q = new CarPhysics(spec, strip); q.vf = 30; run(q, { steer: 1, throttle: 0.6 }, 1.5); const lat = Math.abs(q.yawRate * q.vf) / 9.81, slipN = Math.abs(q.slip);
  const d = new CarPhysics(spec, strip); d.vf = 32; let mx = 0, dt = 0; run(d, { steer: 1, throttle: 1, handbrake: true }, 0.4); run(d, { steer: 1, throttle: 1 }, 2, () => { mx = Math.max(mx, Math.abs(d.slip)); if (d.drifting) dt += 1 / 60; }); run(d, { steer: 0, throttle: 0.5 }, 1.6); 
  console.log(`${spec.id} 0-100 ${t100.toFixed(1)}s 0-200 ${t200.toFixed(1)}s top ${top.toFixed(0)}/${spec.perf.top} g${g} stop100 ${stop.toFixed(0)}m rev ${(rev * 3.6).toFixed(0)} lat ${lat.toFixed(2)}g slip ${slipN.toFixed(2)} | drift ${dt.toFixed(1)}s max ${(mx * 57.3).toFixed(0)}° after ${(d.slip * 57.3).toFixed(1)}° v ${(d.vf*3.6).toFixed(0)}`);
  ok(t100 > 2 && t100 < 5.5 && Math.abs(top - spec.perf.top) < 12, 'acceleration and top speed'); ok(stop > 20 && stop < 45 && rev < -5, 'brakes, then reverses');
  ok(slipN < 0.12, 'grips in a normal corner'); ok(dt > 0.8 && mx > 0.2 && mx < 1.1 && Math.abs(d.slip) < 0.1, 'drift starts, stays bounded, recovers');
}
// A simple driver must be able to lap every circuit without leaving it.
for (const def of TRACKS) {
  const t = new Track(def), spec = CARS[4], p = new CarPhysics(spec, t); p.assist = 0; let walls = 0, lap = 0, last = 0, air = 0, T = 0;
  for (; T < 200 && lap < 2; T += 1 / 60) {
    const a = t.point(p.s + 8 + p.speed * 0.45, t.line[t.i(Math.floor((p.s + 8 + p.speed * 0.45) / t.step))]);
    const want = Math.atan2(a.px - p.x, a.pz - p.z), e = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)), v = t.cornerSpeed[t.i(Math.floor(p.s / t.step))] * 0.95;
    p.update(1 / 60, I({ steer: Math.max(-1, Math.min(1, e * 4)), throttle: p.speed < v ? 1 : 0, brake: p.speed > v + 3 ? 0.8 : 0 }));
    walls += p.events.filter((x) => x.type === 'wall').length; p.events.length = 0; if (!p.grounded) air += 1 / 60;
    if (last > t.length * 0.8 && p.s < t.length * 0.2) lap++; last = p.s;
  }
  console.log(def.id, 'lap', (T / 2).toFixed(1), 's walls', walls, 'air', air.toFixed(1)); ok(lap === 2 && walls < 4 && Number.isFinite(p.x), 'lapped cleanly');
}
process.exit(bad ? 1 : 0);
