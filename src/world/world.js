import * as THREE from 'three';
import { Track } from './track.js';
import { buildRoad } from './road.js';
import { Terrain, buildCityGround } from './terrain.js';
import { buildScenery } from './scenery.js';
import { createSky } from './sky.js';
import { trackById, TIMES } from '../data/tracks.js';

// Assembles one playable circuit: sky, light rig, road, landscape and scenery.
export class World {
  static async create(renderer, { trackId, timeId, quality }, progress = () => {}) {
    const w = new World();
    const def = trackById(trackId), time = (w.time = TIMES[timeId || def.time]);
    const pause = () => new Promise((r) => setTimeout(r)); // lets the loading bar repaint
    w.def = def;
    w.scene = new THREE.Scene();
    w.track = new Track(def);
    w.night = !!time.night;
    w.sky = await createSky(renderer, time);
    progress(0.25); await pause();
    w.scene.add(w.sky.dome);
    w.scene.environment = w.sky.env;
    w.scene.environmentIntensity = time.env;
    w.scene.fog = new THREE.FogExp2(w.sky.fog, time.fog);
    w.#lights(quality);
    const opts = { theme: def.theme, night: w.night, time, quality };
    const road = await buildRoad(w.track, opts);
    w.scene.add(road.group);
    progress(0.45); await pause();
    w.terrain = new Terrain(w.track, def.theme);
    if (def.theme === 'city') w.scene.add(buildCityGround(w.track, w.night));
    else w.scene.add(await w.terrain.build());
    progress(0.7); await pause();
    const sc = await buildScenery(w.track, w.terrain, opts);
    w.lamps = sc.lamps;
    w.scene.add(sc.group);
    progress(1);
    return w;
  }

  #lights(quality) {
    const t = this.time;
    this.sun = new THREE.DirectionalLight(t.sunColor, t.sun);
    this.sunBase = t.sun;
    this.hemi = new THREE.HemisphereLight(this.sky.fog.clone().lerp(new THREE.Color(0xfff4e6), 0.75), this.night ? 0x1a1a24 : 0x6b6355, t.hemi * (this.night ? 1.6 : 1.8));
    this.hemiBase = this.hemi.intensity;
    this.scene.add(this.sun, this.sun.target, this.hemi);
    if (quality !== 'low') {
      const s = this.sun.shadow, R = 46;
      this.sun.castShadow = true;
      s.mapSize.setScalar(quality === 'high' ? 2048 : 1024);
      Object.assign(s.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 260 });
      s.bias = -0.0006; s.normalBias = 0.06;
      this.shadowTexel = (2 * R) / s.mapSize.x;
    }
    // Two roaming point lights stand in for the lamps nearest the player.
    this.lampLights = [0, 1].map(() => { const l = new THREE.PointLight(0xffc88a, 0, 34, 1.6); this.scene.add(l); return l; });
    this.dark = 0;
  }

  /** focus = player position, s = lap distance, ahead = unit forward vector */
  update(dt, t, camera, focus, s, ahead) {
    this.sky.dome.position.copy(camera.position);
    this.terrain?.update(t);
    // Tunnels swallow daylight.
    const i = this.track.frame(s).i, inside = !!this.track.inTunnel[i];
    this.dark = THREE.MathUtils.damp(this.dark, inside ? 1 : 0, 6, dt);
    if (inside !== this.inside) { this.inside = inside; this.scene.environment = inside ? this.sky.tunnelEnv : this.sky.env; }
    this.sun.intensity = this.sunBase * (1 - this.dark);
    this.hemi.intensity = THREE.MathUtils.lerp(this.hemiBase, 0.55, this.dark);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(this.time.env, 0.75, this.dark);

    // Keep the shadow frustum ahead of the car and snapped to texels, which stops shadow edges shimmering.
    const c = this.sun.target.position.copy(focus).addScaledVector(ahead, 24), q = this.shadowTexel ? this.shadowTexel * 4 : 1;
    c.set(Math.round(c.x / q) * q, Math.round(c.y / q) * q, Math.round(c.z / q) * q);
    this.sun.position.copy(c).addScaledVector(this.sky.sunDir, 130);

    if (inside) {
      const base = Math.round(s / 15) * 15;
      this.lampLights.forEach((l, k) => { const f = this.track.point(base + k * 15, 0); l.position.set(f.px, f.py + 4.2, f.pz); l.color.set(0xffc78a); l.intensity = 42; });
    } else if (this.night && this.lamps.length) {
      const near = this.lamps.map((L) => [Math.abs(this.track.delta(s + 5, L.s)), L]).sort((a, b) => a[0] - b[0]);
      this.lampLights.forEach((l, k) => { const L = near[k][1]; l.position.set(L.x, L.y, L.z); l.color.set(0xffc88a); l.intensity = 130 * Math.max(0, 1 - near[k][0] / 40); });
    } else this.lampLights.forEach((l) => { l.intensity = 0; });
  }

  dispose() {
    this.scene.traverse((o) => {
      if (!o.isMesh && !o.isPoints) return;
      o.geometry?.dispose();
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
        if (!m) return;
        // Canvas textures belong to this world; cached files are simply uploaded again when next used.
        for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
        for (const u of Object.values(m.uniforms || {})) if (u.value?.isTexture) u.value.dispose();
        m.dispose();
      });
      if (o.isInstancedMesh) o.dispose();
    });
    this.sun.shadow.map?.dispose();
    this.sky.dispose();
    this.scene.clear();
  }
}
