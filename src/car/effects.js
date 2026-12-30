import * as THREE from 'three';
import { glowTexture } from '../world/textures.js';

// Tyre smoke, sparks, skid marks and nitro flames. All pools are fixed-size, so nothing is allocated while racing.

const PVERT = `attribute float size; attribute vec4 tint; varying vec4 vT; uniform float px;
void main(){ vT = tint; vec4 m = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix*m; gl_PointSize = min(320., size*px/max(.1,-m.z)); }`;
const PFRAG = `uniform sampler2D map; varying vec4 vT; void main(){ float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(vT.rgb, a*vT.a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

class Pool {
  constructor(n, blending, map) {
    this.n = n; this.next = 0;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.size = new Float32Array(n); this.tint = new Float32Array(n * 4);
    this.life = new Float32Array(n); this.max = new Float32Array(n); this.grow = new Float32Array(n); this.a0 = new Float32Array(n);
    const g = (this.g = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(this.tint, 4).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({ vertexShader: PVERT, fragmentShader: PFRAG, transparent: true, depthWrite: false, blending, uniforms: { map: { value: map }, px: { value: 600 } } });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 5;
  }
  emit(x, y, z, vx, vy, vz, size, grow, life, r, g, b, a) {
    const i = this.next; this.next = (i + 1) % this.n;
    this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.size[i] = size; this.grow[i] = grow;
    this.life[i] = this.max[i] = life; this.a0[i] = a; this.tint.set([r, g, b, a], i * 4);
  }
  update(dt, gravity, dragK) {
    const k = Math.exp(-dragK * dt);
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.size[i] = 0; continue; }
      this.life[i] -= dt;
      const j = i * 3;
      this.v[j] *= k; this.v[j + 2] *= k; this.v[j + 1] = this.v[j + 1] * k - gravity * dt;
      this.p[j] += this.v[j] * dt; this.p[j + 1] += this.v[j + 1] * dt; this.p[j + 2] += this.v[j + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      this.tint[i * 4 + 3] = this.a0[i] * Math.max(0, this.life[i] / this.max[i]);
    }
    for (const a of Object.values(this.g.attributes)) a.needsUpdate = true;
  }
}

export class Effects {
  constructor(scene, { night }) {
    this.night = night;
    const soft = glowTexture([[0, 0.55], [0.4, 0.32], [0.75, 0.09], [1, 0]]);
    this.smoke = new Pool(170, THREE.NormalBlending, soft);
    this.sparks = new Pool(150, THREE.AdditiveBlending, glowTexture());
    this.group = new THREE.Group();
    const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(2, 4, 12, 8);
    this.confetti = new Pool(260, THREE.NormalBlending, new THREE.CanvasTexture(c));
    this.confetti.points.visible = false;
    this.group.add(this.smoke.points, this.sparks.points, this.confetti.points);
    this.#skids(); this.#flames();
    scene.add(this.group);
    this.t = 0;
  }

  #skids() {
    const Q = (this.quads = 700), g = new THREE.BufferGeometry(), idx = [];
    this.sp = new Float32Array(Q * 12); this.sa = new Float32Array(Q * 4);
    for (let i = 0; i < Q; i++) idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.sp, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('a', new THREE.BufferAttribute(this.sa, 1).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: 'attribute float a; varying float v; void main(){ v=a; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v; void main(){ gl_FragColor=vec4(.012,.012,.014,v);}' });
    this.skid = new THREE.Mesh(g, m); this.skid.frustumCulled = false; this.skid.renderOrder = 1;
    this.group.add(this.skid);
    this.qi = 0; this.lastSkid = [null, null];
  }

  #mark(w, x, y, z, lx, lz, a) {
    const last = this.lastSkid[w];
    if (!a) { this.lastSkid[w] = null; return; }
    const cur = [x + lx * 0.13, y, z + lz * 0.13, x - lx * 0.13, y, z - lz * 0.13, a];
    if (!last) { this.lastSkid[w] = cur; return; }
    if (Math.hypot(cur[0] - last[0], cur[2] - last[2]) < 0.45) return;
    const i = this.qi; this.qi = (i + 1) % this.quads;
    this.sp.set([last[0], last[1], last[2], last[3], last[4], last[5], cur[0], cur[1], cur[2], cur[3], cur[4], cur[5]], i * 12);
    this.sa.set([last[6], last[6], a, a], i * 4);
    this.skid.geometry.attributes.position.needsUpdate = this.skid.geometry.attributes.a.needsUpdate = true;
    this.lastSkid[w] = cur;
  }

  #flames() {
    const mk = (r, l, color, k) => new THREE.Mesh(new THREE.ConeGeometry(r, l, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -l / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.flames = [1, -1].map((side) => { const g = new THREE.Group(); g.add(mk(0.11, 1.15, 0x2f7bff, 1.8), mk(0.06, 0.6, 0xdff2ff, 3)); g.userData.side = side; g.visible = false; return g; });
  }

  attach(visual) {
    const [x, y, z] = visual.spec.exhaust;
    this.flames.forEach((f) => { f.position.set(f.userData.side * Math.max(x, 0.09), y, z); visual.sprung.add(f); });
  }

  dispose() { for (const f of this.flames) f.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }

  /** Paper cannons on both sides of the finish line. */
  celebrate(track, s) {
    this.confetti.points.visible = true; this.party = 9;
    const col = [[0.9, 0.05, 0.06], [1, 0.62, 0.05], [0.1, 0.65, 1], [0.95, 0.95, 0.95], [0.2, 0.8, 0.3]];
    for (let i = 0; i < 260; i++) {
      const side = i % 2 ? 1 : -1, f = track.point(s + 4 + (i % 7) * 6, side * 7), r = Math.random;
      this.confetti.emit(f.px, f.py + 1 + r() * 3, f.pz, -f.lx * side * (3 + r() * 9) + Math.sin(f.yaw) * r() * 26, 5 + r() * 8, -f.lz * side * (3 + r() * 9) + Math.cos(f.yaw) * r() * 26, 0.22 + r() * 0.2, 0, 3 + r() * 3.5, ...col[i % 5], 1);
    }
  }

  burst(x, y, z, vx, vz, n) {
    for (let i = 0; i < n; i++) this.sparks.emit(x + (Math.random() - 0.5) * 0.5, y + Math.random() * 0.5, z + (Math.random() - 0.5) * 0.5, vx * 0.6 + (Math.random() - 0.5) * 9, 1 + Math.random() * 5, vz * 0.6 + (Math.random() - 0.5) * 9, 0.09 + Math.random() * 0.13, -0.08, 0.25 + Math.random() * 0.45, 5, 2.4 + Math.random(), 0.7, 1);
  }

  update(dt, car, visual, viewH, fov) {
    this.t += dt;
    const px = viewH / (2 * Math.tan((fov * Math.PI) / 360));
    this.smoke.mat.uniforms.px.value = this.sparks.mat.uniforms.px.value = this.confetti.mat.uniforms.px.value = px;
    if (this.party > 0) { this.party -= dt; this.confetti.update(dt, 3.4, 0.9); if (this.party <= 0) this.confetti.points.visible = false; }
    const lock = car.brake > 0.85 && car.speed > 9 && !car.reverse;
    const slide = car.grounded ? Math.max(car.drifting ? Math.min(1, Math.abs(car.slip) * 2.6) : 0, car.wheelspin * 0.8, lock ? 0.3 : 0) : 0;
    const c = this.night ? 0.16 : 0.62, v = car.velocity();
    for (const w of [2, 3]) {
      const p = visual.wheelWorld(w);
      this.#mark(w - 2, p.x, p.y + 0.02, p.z, Math.cos(car.yaw), -Math.sin(car.yaw), slide > 0.12 ? Math.min(0.62, slide * 0.75) : 0);
      if (slide > 0.2 && Math.random() < slide * 55 * dt) this.smoke.emit(p.x, p.y + 0.2, p.z, v.x * 0.25 + (Math.random() - 0.5), 0.7 + Math.random() * 0.8, v.z * 0.25 + (Math.random() - 0.5), 0.8, 2.7, 0.75 + Math.random() * 0.7, c, c, c * 1.04, 0.42 * slide);
    }
    if (car.scraping > 0 && car.speed > 8) {
      car.scraping -= dt;
      const side = Math.sign(car.lat);
      if (Math.random() < 34 * dt) this.burst(car.x + Math.cos(car.yaw) * side, car.y + 0.5, car.z - Math.sin(car.yaw) * side, v.x, v.z, 2);
    }
    for (const f of this.flames) { f.visible = car.nitroOn; if (car.nitroOn) { const k = 0.8 + Math.random() * 0.5; f.scale.set(0.9 + Math.random() * 0.3, 0.9 + Math.random() * 0.3, k * (1 + car.speed / 110)); } }
    this.smoke.update(dt, -0.35, 1.3);
    this.sparks.update(dt, 12, 0.7);
  }
}
