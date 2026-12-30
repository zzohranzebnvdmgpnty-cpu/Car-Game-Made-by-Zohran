// Can a slide be held through real corners? A steering-only driver aims down the road while drifting.
// node --import ./tests/hooks.mjs tests/drift.mjs
import { CarPhysics } from '../src/car/physics.js';
import { Track } from '../src/world/track.js';
import { TRACKS } from '../src/data/tracks.js';
import { carById } from '../src/data/cars.js';
import { Race } from '../src/race/race.js';
import { autopilot } from '../src/race/driver.js';
let bad = 0;
for (const id of ['sx', 'xz', 's8', 'y7']) for (const t of [1, 3]) {
  const track = new Track(TRACKS[t]), p = new CarPhysics(carById(id), track), r = new Race({ track, player: p, mode: 'drift', seed: 1 }), i = {}; let dt = 0, walls = 0, maxS = 0, spins = 0;
  while (r.phase !== 'done') {
    autopilot(p, track, 0.7, i);
    const c = track.curv[track.i(p.idx + 3)];
    if (p.drifting && p.driftT > 0.45) { // countersteer from the slip, aim at the road ahead: what a player does by eye
      const a = track.point(p.s + 22, 0), want = Math.atan2(a.px - p.x, a.pz - p.z), dir = p.yaw + p.slip, e = Math.atan2(Math.sin(want - dir), Math.cos(want - dir));
      i.steer = Math.max(-1, Math.min(1, e * 3.5)); i.throttle = p.speed < 29 ? 1 : 0.3; i.brake = 0;
    } else if (Math.abs(c) > 0.006 && p.speed > 18) { i.steer = Math.sign(c); i.brake = 0.8; i.throttle = 0; }
    r.update(1 / 60, i); walls += r.events.filter((x) => x.type === 'wall').length; r.events.length = 0;
    if (p.drifting) dt += 1 / 60; maxS = Math.max(maxS, Math.abs(p.slip)); if (Math.cos(p.yaw - p.frame.yaw) < 0) spins++;
  }
  console.log(id, track.def.id, 'score', r.result.score, 'drifting', dt.toFixed(0) + 's of 120', 'best', r.result.bestDrift, 'walls', walls, 'max slip', (maxS * 57.3).toFixed(0) + '°', 'spin frames', spins);
  if (r.result.score < 4000 || spins > 60 || walls > 12) { bad++; console.log(' FAIL'); }
}
process.exit(bad ? 1 : 0);
