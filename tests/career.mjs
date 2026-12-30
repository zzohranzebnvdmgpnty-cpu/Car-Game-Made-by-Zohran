// Plays every career level at three driving standards and reports the stars earned.
// node --import ./tests/hooks.mjs tests/career.mjs [chapter 1-10]
import { CarPhysics } from '../src/car/physics.js';
import { Track } from '../src/world/track.js';
import { trackById } from '../src/data/tracks.js';
import { carById } from '../src/data/cars.js';
import { CHAPTERS, starsFor, levelId, unlocked, nextLevel } from '../src/data/career.js';
import { Race } from '../src/race/race.js';
import { autopilot } from '../src/race/driver.js';
let bad = 0; const totals = [0, 0, 0];
const only = +process.argv[2] || 0;
CHAPTERS.forEach((ch, c) => { if (only && only !== c + 1) return; ch.levels.forEach((lv, l) => {
  const out = [];
  for (const pace of [0.62, 0.78, 0.95]) {
    const track = new Track(trackById(ch.track)), p = new CarPhysics(carById(lv.mode === 'drift' ? 'sx' : 'xz'), track), i = {};
    const r = new Race({ track, player: p, ...lv, laps: lv.laps || 1, finite: lv.mode === 'time', seed: 4 });
    let T = 0;
    for (; T < 500 && r.phase !== 'done'; T += 1 / 60) {
      autopilot(p, track, pace, i);
      if (lv.mode === 'drift') { // slides by eye, as in drift.mjs; weaker drivers let go sooner
        const k = track.curv[track.i(p.idx + 3)];
        if (p.drifting && p.driftT > 0.45 && p.driftT < pace * pace * 6) { const a = track.point(p.s + 22, 0), w = Math.atan2(a.px - p.x, a.pz - p.z), d = p.yaw + p.slip, e = Math.atan2(Math.sin(w - d), Math.cos(w - d)); i.steer = Math.max(-1, Math.min(1, e * 3.5)); i.throttle = p.speed < 29 ? 1 : 0.3; i.brake = 0; }
        else if (Math.abs(k) > 0.006 && p.speed > 18 && !p.drifting) { i.steer = Math.sign(k); i.brake = 0.8; i.throttle = 0; }
      }
      r.update(1 / 60, i); r.events.length = 0;
    }
    const e = r.result; out.push(e ? { n: starsFor(lv, e), t: `${T.toFixed(0)}s ${lv.stars.score ? e.score : lv.stars.time ? e.time.toFixed(1) : 'P' + e.place + (lv.stars.margin && e.place === 1 ? ' +' + e.table[1].gap.toFixed(0) : '')}` } : { n: -1, t: 'never ended' });
  }
  out.forEach((o, k) => { totals[k] += o.n; });
  const best = Math.max(...out.map((o) => o.n)), ok = best >= 2 && out.every((o) => o.n >= 0); if (!ok) bad++;
  console.log(ok ? '  ok  ' : ' FAIL ', levelId(c, l), lv.title.padEnd(18), out.map((o) => `${o.n}* ${o.t}`.padEnd(18)).join(' '));
}); });
{ const P = {}; let c = 0, l = 0, n = 0, locked = true; for (;;) { if (!unlocked(P, c, l)) bad++; const nx = nextLevel(c, l); if (nx && unlocked(P, ...nx)) locked = false; P[levelId(c, l)] = 1; n++; if (!nx) break; [c, l] = nx; } console.log(n === 100 && locked ? '  ok  ' : (bad++, ' FAIL '), 'levels unlock one after another', n); }
console.log('stars by standard', totals.join(' / '));
process.exit(bad ? 1 : 0);
