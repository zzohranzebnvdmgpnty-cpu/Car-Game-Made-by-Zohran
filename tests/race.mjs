// Headless race rules check: every mode is driven to its end by the autopilot. node --import ./tests/hooks.mjs tests/race.mjs
import { CarPhysics } from '../src/car/physics.js';
import { Track } from '../src/world/track.js';
import { TRACKS } from '../src/data/tracks.js';
import { CARS, carById } from '../src/data/cars.js';
import { Race, MODES } from '../src/race/race.js';
import { autopilot } from '../src/race/driver.js';
let bad = 0;
const ok = (c, m) => { console.log(c ? '  ok  ' : ' FAIL ', m); if (!c) bad++; };
const drive = (mode, opts = {}, pace = 0.95, limit = 400) => {
  const track = new Track(TRACKS[opts.t || 0]), p = new CarPhysics(carById(opts.car || 'xz'), track), r = new Race({ track, player: p, mode, seed: 5, ...opts }), n = {}, inp = {};
  let T = 0, overlap = 0, minV = 1e9; const start = r.position;
  for (; T < limit && r.phase !== 'done'; T += 1 / 60) {
    autopilot(p, track, pace, inp); opts.drive?.(inp, p, T);
    r.update(1 / 60, inp);
    for (const e of r.events) n[e.type] = (n[e.type] || 0) + 1; r.events.length = 0;
    const cs = [p, ...r.rivals, ...r.traffic]; if (cs.some((c) => !Number.isFinite(c.x + c.z + c.prog || 0))) { ok(false, 'NaN state'); break; }
    if (r.go && T > 15) for (const a of r.rivals) minV = Math.min(minV, a.v);
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) if (cs[i].active !== false && cs[j].active !== false && Math.hypot(cs[i].x - cs[j].x, cs[i].z - cs[j].z) < 1.2) overlap++;
  }
  console.log(mode, JSON.stringify(opts), 'T', T.toFixed(0), 'start', start, JSON.stringify(n), 'overlap', overlap, 'slowest rival', minV.toFixed(1));
  if (r.result) console.log('   ', JSON.stringify({ ...r.result, table: r.result.table?.map((x) => `${x.place} ${x.name} ${x.time?.toFixed(1) ?? x.gap.toFixed(0) + 'm'}`) }));
  return { r, n, overlap, T };
};
for (const d of ['easy', 'normal', 'hard']) { const { r, n } = drive('circuit', { laps: 2, difficulty: d }); ok(r.phase === 'done' && r.lapTimes.length === 2 && n.lap === 2 && r.result.table.length === 6, 'circuit finishes'); }
for (let t = 1; t < 5; t++) { const { r } = drive('circuit', { laps: 1, t, traffic: true }); ok(r.phase === 'done', 'race with traffic finishes on ' + TRACKS[t].id); }
{ const { r, n } = drive('elimination'); ok(r.phase === 'done' && r.result.place >= 1, 'elimination ends'); }
{ const { r } = drive('elimination', {}, 0.5); ok(r.result?.place === 6, 'slow driver is eliminated first'); }
{ const { r, n } = drive('time', {}, 0.95, 140); ok(n.lap >= 2 && r.best > 40, 'time trial counts laps'); }
{ const { r, n } = drive('rush'); ok(r.phase === 'done' && n.checkpoint > 1, 'rush runs on checkpoints'); }
{ const { r, n } = drive('drift', { car: 'sx', t: 3, drive: (i, p, T) => { if (Math.abs(p.frame.curv) > 0.004 && p.speed > 15) { i.steer = Math.sign(p.frame.curv) * (Math.abs(p.slip) > 0.4 ? 0.2 : 1); i.handbrake = !p.drifting; i.throttle = 1; } } }); ok(r.phase === 'done' && r.score > 500, 'drift scores ' + Math.round(r.score)); }
{ const { r } = drive('free', {}, 0.9, 100); ok(r.phase === 'race' && r.traffic.length > 0, 'free drive keeps going'); }
process.exit(bad ? 1 : 0);
