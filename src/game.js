import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { World } from './world/world.js';
import { CarVisual } from './car/carVisual.js';
import { CarPhysics } from './car/physics.js';
import { ChaseCamera } from './car/chaseCamera.js';
import { Effects } from './car/effects.js';
import { Race } from './race/race.js';
import { autopilot } from './race/driver.js';
import { RaceArch } from './world/finishLine.js';
import { loadCar } from './core/assets.js';
import { carById, PAINTS } from './data/cars.js';
import { store, setRecord, record, save, fmtTime, fmtNum } from './core/store.js';

const GHOST_HZ = 10;

/** Puts a car on the road surface: heading, gradient and camber. */
function place(root, o) {
  const f = o.frame, rel = o.yaw - f.yaw, c = Math.cos(rel), s = Math.sin(rel), slope = f.slope, bank = f.bank;
  root.position.set(o.x, o.y, o.z);
  root.rotation.set(-Math.atan(slope * c - bank * s), o.yaw, -Math.atan(slope * s + bank * c), 'YXZ');
}

export class Game {
  constructor(renderer, { audio, hud, controls }) {
    Object.assign(this, { renderer, audio, hud, controls });
    this.camera = new THREE.PerspectiveCamera(60, 2, 0.12, 2600);
    this.chase = new ChaseCamera(this.camera);
    this.focus = new THREE.Vector3(); this.ahead = new THREE.Vector3();
    this.paused = false; this.ready = false; this.t = 0;
  }

  async load(cfg, progress) {
    this.dispose();
    this.cfg = cfg;
    const q = (this.quality = store.settings.quality);
    this.world = await World.create(this.renderer, { trackId: cfg.track, timeId: cfg.time, quality: q }, (p) => progress(p * 0.55, 'Building the circuit'));
    const spec = (this.spec = carById(cfg.car)), look = store.looks[cfg.car] || {};
    const audioReady = this.audio.loadEngine(spec.engine).catch((e) => console.warn('Sound unavailable:', e.message));
    this.race = this.#newRace();
    const need = new Set([...this.race.rivals, ...this.race.traffic].map((o) => o.spec.id));
    let done = 0;
    const [hero, ...lods] = await Promise.all([loadCar(cfg.car), ...[...need].map((id) => loadCar(id, true).then((g) => { progress(0.55 + (0.3 * ++done) / need.size, 'Lining up the grid'); return [id, g]; }))]);
    this.#arches();
    this.lods = new Map(lods); this.hero = hero;
    this.me = new CarVisual(hero, spec, { hero: true, look, shadows: q !== 'low', coat: 0.3 });
    this.world.scene.add(this.me.root);
    this.fx = new Effects(this.world.scene, { night: this.world.night });
    this.fx.attach(this.me);
    if (this.world.night || this.world.def.tunnels.length) this.#headlights();
    this.#others();
    progress(0.9, 'Warming the tyres');
    await audioReady;
    this.resize(innerWidth, innerHeight);
    this.begin();
    this.#sync(0.016);
    // Compile every shader now, instead of stuttering on first sight.
    this.renderer.toneMappingExposure = this.world.time.exposure;
    await this.renderer.compileAsync(this.world.scene, this.camera).catch(() => {});
    this.draw();
    progress(1, 'Ready');
    this.ready = true;
  }

  #newRace() {
    const { cfg, world } = this, q = this.quality;
    const best = record(`lap:${cfg.track}:${cfg.car}`) ?? null;
    this.car = new CarPhysics(this.spec, world.track);
    this.car.assist = store.settings.assist ? 0.35 : 0;
    this.car.nitro = 60;
    return new Race({ track: world.track, player: this.car, mode: cfg.mode, laps: cfg.laps, difficulty: cfg.difficulty, traffic: cfg.traffic && cfg.mode === 'circuit', trafficCount: q === 'low' ? 6 : q === 'medium' ? 8 : 10, best, skill: cfg.skill, ease: cfg.ease, sprint: cfg.sprint, clock: cfg.clock, boss: cfg.boss, bossCar: cfg.bossCar, finite: !!cfg.career && cfg.mode === 'time', seed: this.seed ??= Math.floor(Math.random() * 1e5) });
  }

  #arches() {
    const r = this.race, T = this.world.track, make = (s, l) => { const a = new RaceArch(T, s, l, this.world.night); this.world.scene.add(a.group); return a; };
    const endless = r.goal === Infinity;
    this.start = make(0, endless ? 'ZOHRAN RACING' : 'START');
    this.arches = [this.start];
    if (r.mode.sprint) this.arches.push(make(r.goal % T.length, 'FINISH'));
    if (r.gates) for (let k = 1; k < r.gates; k++) this.arches.push(make((k * T.length) / r.gates, 'CHECKPOINT'));
  }

  #others() {
    this.others?.forEach((o) => o.v.dispose());
    const add = (o, look) => { const v = new CarVisual(this.lods.get(o.spec.id), o.spec, { look, shadows: this.quality === 'high' }); this.world.scene.add(v.root); return { o, v }; };
    const mine = store.looks[this.cfg.car]?.color || this.spec.color, paints = PAINTS.filter((c) => c !== mine);
    const greys = ['#e8eaec', '#23262b', '#7d858d', '#7a1016', '#1d3a63', '#b9b3a4', '#3c4a3e', '#c9cdd2'];
    this.others = [
      ...this.race.rivals.map((r, i) => add(r, { color: i === 0 && r.spec.color !== mine ? r.spec.color : paints[(i * 5 + this.seed) % paints.length], finish: i % 2 ? 'metallic' : 'gloss' })),
      ...this.race.traffic.map((t, i) => add(t, { color: greys[(i + this.seed) % greys.length] })),
    ];
  }

  #headlights() {
    const l = (this.beam = new THREE.SpotLight(0xe6efff, 0, 95, 0.46, 0.75, 1.25));
    l.position.set(0, 0.85, 1.7); l.target.position.set(0, 0.0, 26);
    this.me.root.add(l, l.target);
  }

  /** (Re)starts the event on the current circuit. */
  begin() {
    if (this.began) { this.race = this.#newRace(); this.#others(); }
    this.began = true;
    this.chase.snap = true; this.chase.head = undefined; this.chase.shake = 0;
    this.finishT = null; this.slow = 0; this.trace = []; this.traceT = 0;
    this.controls.release();
    this.hud.start(this.race);
    this.#loadGhost();
    this.paused = false; this.audio.suspend(false);
  }

  #loadGhost() {
    this.ghost?.v.dispose(); this.ghost = null;
    if (this.cfg.mode !== 'time') return;
    const g = store.records[`ghost:${this.cfg.track}`];
    if (!g) return;
    const v = new CarVisual(this.hero, this.spec, { look: { color: '#8fdcff' }, shadows: false });
    Object.values(v.mats).forEach((m) => { m.transparent = true; m.opacity = 0.26; m.depthWrite = false; });
    v.blob.visible = false; v.headGlow.concat(v.tailGlow).forEach((s) => { s.visible = false; });
    v.root.visible = false;
    this.world.scene.add(v.root);
    this.ghost = { v, d: g.d, t: g.t };
  }

  pause(on) { this.paused = on; this.audio.suspend(on); this.controls.release(); this.controls.active = !on; }

  /** Advances the simulation. */
  step(dt) {
    if (this.slow > 0) { this.slow -= dt; dt *= 0.3; } // slow motion as the car crosses the line
    const input = this.controls.update(dt), r = this.race;
    // The lap arch turns into the finish line for the last lap.
    if (r.goal < Infinity && !r.mode.sprint) this.start.label(r.phase === 'done' || (r.remaining < this.world.track.length - 60) ? 'FINISH' : 'START');
    this.arches.forEach((a) => a.update(this.t, this.car));
    this.t += dt;
    r.update(dt, r.phase === 'done' ? autopilot(this.car, this.world.track, 0.55) : input);
    for (const e of r.events) this.#event(e);
    r.events.length = 0;
    if (this.cfg.mode === 'time' && r.phase === 'race' && (this.traceT -= dt) <= 0) {
      this.traceT += 1 / GHOST_HZ;
      this.trace.push(+this.car.x.toFixed(1), +this.car.y.toFixed(1), +this.car.z.toFixed(1), +this.car.yaw.toFixed(2));
    }
    if (this.finishT !== null && (this.finishT -= dt) <= 0) { this.finishT = null; this.onFinish?.(r.result); }
    this.#sync(dt);
  }

  #sync(dt) {
    const c = this.car, W = this.world;
    place(this.me.root, c);
    const bump = c.grounded ? Math.sin(c.s * 2.1) * Math.sin(c.s * 0.73) * Math.min(0.009, c.speed * 0.00018) : 0;
    this.me.update(dt, { speed: c.vf * (1 + c.wheelspin * 0.6), steer: c.steer * 1.1 - (c.drifting ? c.slip * 0.8 : 0) * -1, accelLong: c.accelLong, accelLat: c.accelLat, bump, grounded: c.grounded });
    const dusk = W.night || W.inside;
    this.me.setLights({ night: dusk, brake: c.reverse ? 0 : Math.max(c.brake, this.controls.state.handbrake ? 1 : 0), reverse: c.reverse });
    if (this.beam) this.beam.intensity = W.night ? 110 : 45 * W.dark;
    this.me.root.updateMatrixWorld(true);
    let near = null;
    for (const { o, v } of this.others) {
      const d = Math.hypot(o.x - c.x, o.z - c.z);
      v.root.visible = o.active !== false && d < 330;
      if (!v.root.visible) continue;
      place(v.root, o);
      v.update(dt, { speed: o.v, steer: o.steer, accelLong: o.accelLong, accelLat: o.accelLat });
      const blink = o.signal > 0 && Math.floor(this.t * 5) % 2 ? 0.6 : 0;
      v.setLights({ night: dusk, brake: Math.max(o.brake, blink), reverse: false });
      if (!near || d < near.dist) near = { dist: d, speed: o.v, pan: -((o.x - c.x) * Math.cos(c.yaw) - (o.z - c.z) * Math.sin(c.yaw)) / 9 };
    }
    if (this.ghost) this.#ghost();
    W.focusFrame = c.frame;
    this.focus.set(c.x, c.y, c.z); this.ahead.set(Math.sin(c.yaw), 0, Math.cos(c.yaw));
    this.chase.update(dt, c, this.me, !!W.inside);
    W.update(dt, this.t, this.camera, this.focus, c.s, this.ahead);
    this.fx.update(dt, c, this.me, this.renderer.domElement.height, this.camera.fov);
    this.audio.update(c, { rival: near && near.dist < 90 ? near : null, tunnel: W.inside });
    this.hud.update(dt);
  }

  #ghost() {
    const { d, v } = this.ghost, k = this.race.lapTime * GHOST_HZ, i = Math.floor(k), n = d.length / 4, u = k - i;
    v.root.visible = this.race.go && i + 1 < n;
    if (!v.root.visible) return;
    const a = i * 4, b = a + 4, m = (j) => d[a + j] + (d[b + j] - d[a + j]) * u;
    v.root.position.set(m(0), m(1), m(2)); v.root.rotation.y = d[a + 3];
    // Fade the ghost out where it would cover the player's own car.
    const near = Math.min(1, Math.max(0.15, (v.root.position.distanceTo(this.me.root.position) - 2) / 8));
    Object.values(v.mats).forEach((mt) => { mt.opacity = 0.28 * near; });
  }

  #event(e) {
    const { hud, audio, chase, fx, car } = this;
    switch (e.type) {
      case 'count': if (e.n) { hud.big(String(e.n), 'count'); audio.blip(520, 0.18, 'square', 0.13); } else { hud.big('GO', 'go'); audio.blip(1040, 0.55, 'square', 0.15); } break;
      case 'shift': audio.hit('shift', 0.3, e.up ? 1 : 0.85); break;
      case 'wall': case 'hit': {
        chase.hit(e.force * 0.9);
        audio.hit(`crash${1 + Math.floor(Math.random() * 3)}`, 0.25 + e.force * 0.8, 1.1 - e.force * 0.25);
        const v = car.velocity(), side = e.side || 0;
        fx.burst(e.x ?? car.x + Math.cos(car.yaw) * side, (e.y ?? car.y + 0.5), e.z ?? car.z - Math.sin(car.yaw) * side, v.x, v.z, 6 + Math.round(e.force * 22));
        break;
      }
      case 'land': chase.hit(e.force * 0.4); audio.hit('scrape', 0.15 + e.force * 0.3); break;
      case 'lap': {
        const key = `lap:${this.cfg.track}:${this.cfg.car}`, isRec = setRecord(key, +e.time.toFixed(3), true), track = setRecord(`lap:${this.cfg.track}`, +e.time.toFixed(3), true);
        if (this.cfg.mode === 'time' && (track || !store.records[`ghost:${this.cfg.track}`])) { store.records[`ghost:${this.cfg.track}`] = { d: this.trace, t: e.time }; if (!save()) console.warn('Ghost not saved: storage is full or blocked'); }
        if (this.cfg.mode === 'time') { this.trace = []; this.traceT = 0; this.#loadGhost(); }
        hud.toast(`Lap ${e.n}  ${fmtTime(e.time)}${isRec ? '  Record' : ''}`, isRec ? 'good' : '');
        if (e.final) hud.big('FINAL LAP', 'word');
        audio.blip(880, 0.15, 'triangle', 0.2, 300); break;
      }
      case 'tick': audio.blip(700, 0.08, 'square', 0.1); break;
      case 'checkpoint': hud.toast(`Checkpoint  +${e.add}s`, 'good'); audio.blip(660, 0.2, 'triangle', 0.22, 500); break;
      case 'near': hud.toast(`${e.oncoming ? 'Oncoming near miss' : 'Near miss'}${e.chain > 1 ? ` ×${e.chain}` : ''}  +${this.cfg.mode === 'rush' ? fmtNum(e.points) : 'nitro'}`, 'nitro'); audio.blip(980, 0.09, 'sine', 0.14, 400); break;
      case 'drift': hud.toast(`Drift  ${fmtNum(e.points)}`, 'nitro'); break;
      case 'toast': hud.toast(e.text, e.tone); break;
      case 'eliminated': hud.toast(`${e.name} is out`, 'bad'); audio.blip(300, 0.4, 'sawtooth', 0.12, -120); break;
      case 'respawn': chase.snap = true; hud.toast('Back on track'); break;
      case 'finish': {
        const r = e, win = r.table ? r.place === 1 : r.medal === null || r.medal > 0;
        if (r.medal !== null) r.record = setRecord(`${r.mode}:${this.cfg.track}`, r.score, false);
        hud.big(r.mode === 'elimination' && r.place > 1 ? 'ELIMINATED' : r.medal !== null ? 'TIME UP' : 'FINISH', 'word');
        if (r.finished) { fx.celebrate(this.world.track, this.race.goal); this.slow = 1.3; }
        audio.fanfare(win); this.finishT = 2.6; this.controls.release(); break;
      }
    }
  }

  resize(w, h) {
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.composer?.dispose(); this.composer = null;
    if (this.quality === 'high' && this.world) {
      const dpr = this.renderer.getPixelRatio();
      const rt = new THREE.WebGLRenderTarget(w * dpr, h * dpr, { type: THREE.HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(this.renderer, rt);
      this.composer.setPixelRatio(dpr); this.composer.setSize(w, h);
      this.composer.addPass(new RenderPass(this.world.scene, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), this.world.night ? 0.32 : 0.14, 0.5, 1.05));
      this.composer.addPass(new OutputPass());
    }
  }

  draw() {
    this.renderer.toneMappingExposure = this.world.time.exposure;
    if (this.composer) this.composer.render(); else this.renderer.render(this.world.scene, this.camera);
  }

  dispose() {
    this.ready = false; this.began = false;
    this.audio.stop();
    if (!this.world) return;
    [this.me, this.ghost?.v, ...(this.others || []).map((o) => o.v)].forEach((v) => v?.dispose());
    this.arches?.forEach((a) => a.dispose()); this.arches = [];
    this.fx?.dispose(); this.fx = null;
    this.beam?.dispose(); this.beam = null; this.ghost = null; this.others = [];
    this.composer?.dispose(); this.composer = null;
    this.world.dispose(); this.world = null;
  }
}
