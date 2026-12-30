import * as THREE from 'three';

// Turns a loaded car GLB into an animated car: steerable, spinning wheels, sprung body, lights, custom paint.

const V = new THREE.Vector3();

function radialTexture(stops, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => r.addColorStop(o, col));
  g.fillStyle = r;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let shared;
function sharedAssets() {
  if (shared) return shared;
  const glow = radialTexture([[0, 'rgba(255,255,255,1)'], [0.18, 'rgba(255,255,255,.55)'], [0.5, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']]);
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.filter = 'blur(9px)';
  g.fillStyle = '#000';
  g.fillRect(14, 14, 36, 100);
  const im = g.getImageData(0, 0, 64, 128);
  // Canvas filters are missing on older Safari: build the soft edge by hand there.
  if (im.data[(64 * 14 + 14) * 4 + 3] > 250) {
    for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
      const dx = Math.max(0, Math.abs(x - 32) - 12), dy = Math.max(0, Math.abs(y - 64) - 44);
      im.data[(y * 64 + x) * 4 + 3] = 255 * Math.max(0, 1 - Math.hypot(dx, dy) / 18) ** 1.5;
    }
    g.putImageData(im, 0, 0);
  }
  shared = { glow, blob: new THREE.CanvasTexture(c), quad: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2) };
  return shared;
}

export const FINISH = {
  gloss: { metalness: 0.12, roughness: 0.32, clearcoat: 1, iridescence: 0 },
  metallic: { metalness: 0.62, roughness: 0.34, clearcoat: 1, iridescence: 0 },
  pearl: { metalness: 0.45, roughness: 0.3, clearcoat: 1, iridescence: 1 },
  matte: { metalness: 0.25, roughness: 0.68, clearcoat: 0, iridescence: 0 },
  chrome: { metalness: 1, roughness: 0.06, clearcoat: 1, iridescence: 0 },
};

export class CarVisual {
  /** @param gltf loaded GLB @param spec entry from data/cars.js @param opts {hero, look} hero = full physical paint */
  constructor(gltf, spec, { hero = false, look = {}, shadows = true, coat = 1 } = {}) {
    this.spec = spec;
    this.hero = hero;
    this.coat = coat; // lacquer strength: lower outdoors, where the open-sky reflection would wash the colour out
    this.root = new THREE.Group();
    this.sprung = new THREE.Group(); // everything carried by the suspension
    this.root.add(this.sprung);
    this.mats = {};
    this.wheels = [];
    this.spin = 0;
    this.pitch = { x: 0, v: 0 };
    this.roll = { x: 0, v: 0 };
    this.heave = { x: 0, v: 0 };
    this.interiorParts = [];

    const nodes = {};
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.children.forEach((n) => { nodes[n.name] = n; });

    const body = this.#instance(nodes.body, shadows);
    body.position.y += spec.bodyY || 0;
    this.sprung.add(body);
    this.#addWheels(nodes, shadows);
    this.#addLights();
    this.setLook({ color: spec.color, finish: 'gloss', rim: '#ffffff', tint: 0.5, glow: 'none', ...look });
  }

  #instance(node, shadows) {
    const g = new THREE.Group();
    const copy = node.clone(true);
    copy.traverse((o) => {
      if (!o.isMesh) return;
      const src = o.material.name;
      o.material = this.#material(src, o.material, o.geometry);
      // Cabin, lights and bright trim never shape the shadow: leaving them out halves the shadow pass.
      o.castShadow = shadows && !/glass|interior|light|chrome/i.test(src) && o.geometry.index.count < 3e5;
      o.receiveShadow = this.hero && src !== 'glass';
      if (src === 'glass') o.renderOrder = 2;
    });
    g.add(copy);
    return g;
  }

  #material(name, src, geo) {
    if (this.mats[name]) return this.mats[name];
    let m;
    const map = src.map || null;
    if (map) map.anisotropy = this.hero ? 8 : 2;
    const vertexColors = !!geo.attributes.color;
    if (name === 'paint') {
      m = this.hero
        ? new THREE.MeshPhysicalMaterial({ map, clearcoatRoughness: 0.04, specularIntensity: 0.55 })
        : new THREE.MeshStandardMaterial({ map });
    } else if (name === 'glass') {
      m = new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.03, metalness: 0.1, transparent: true, depthWrite: false });
    } else if (name === 'headlight') {
      m = new THREE.MeshStandardMaterial({ color: 0xbfc8d0, roughness: 0.1, metalness: 0.4, emissive: 0xdfeaff, emissiveIntensity: 0.6 });
    } else if (name === 'taillight') {
      m = new THREE.MeshStandardMaterial({ color: 0x5a0004, roughness: 0.15, emissive: 0xff0a10, emissiveIntensity: 0.35 });
    } else if (name === 'chrome') {
      m = new THREE.MeshStandardMaterial({ vertexColors, metalness: 1, roughness: 0.22 });
    } else if (name === 'trim2') {
      m = new THREE.MeshStandardMaterial({ vertexColors, metalness: 0.7, roughness: 0.3 });
    } else if (name === 'trim') {
      m = new THREE.MeshStandardMaterial({ vertexColors, metalness: 0.05, roughness: 0.6 });
    } else if (/wheel|tire/i.test(name)) {
      m = new THREE.MeshStandardMaterial({ map, metalness: 0.35, roughness: 0.45 });
      m.userData.rim = true;
    } else {
      m = new THREE.MeshStandardMaterial({ map, metalness: 0.15, roughness: 0.5 });
      if (this.hero && map) { m.emissiveMap = map; m.emissive.set(0xffffff); m.emissiveIntensity = 0.04; }
    }
    if (name === 'chrome') m.userData.rim = true;
    m.name = name;
    this.mats[name] = m;
    return m;
  }

  #addWheels(nodes, shadows) {
    const w = this.spec.wheels;
    const front = nodes.wheel_f, rear = nodes.wheel_r || nodes.wheel_f;
    for (const [isFront, side] of [[true, 1], [true, -1], [false, 1], [false, -1]]) {
      const hub = new THREE.Group(); // steer + suspension travel
      const r = isFront ? w.fr : w.rr;
      hub.position.set(side * (isFront ? w.fx : w.rx), r, isFront ? w.fz : w.rz);
      const axle = new THREE.Group(); // spin
      const facing = new THREE.Group();
      facing.rotation.y = side > 0 ? 0 : Math.PI;
      facing.add(this.#instance(isFront ? front : rear, shadows));
      axle.add(facing);
      hub.add(axle);
      if (nodes.caliper) {
        const cal = new THREE.Group();
        cal.rotation.y = side > 0 ? 0 : Math.PI;
        cal.add(this.#instance(nodes.caliper, false));
        hub.add(cal);
      }
      this.root.add(hub);
      this.wheels.push({ hub, axle, r, isFront, side, baseY: r, travel: 0 });
    }
  }

  #addLights() {
    const s = sharedAssets();
    const sprite = (hex, size) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: s.glow, color: hex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
      sp.scale.setScalar(size);
      return sp;
    };
    this.headGlow = []; this.tailGlow = [];
    const { head, tail } = this.spec;
    for (const side of [1, -1]) {
      const h = sprite(0xcfe0ff, 0.9); h.position.set(side * head[0], head[1], head[2] + 0.14); this.headGlow.push(h);
      const t = sprite(0xff1a18, 0.8); t.position.set(side * tail[0], tail[1], tail[2] - 0.14); this.tailGlow.push(t);
      this.sprung.add(h, t);
    }
    const blob = new THREE.Mesh(s.quad, new THREE.MeshBasicMaterial({ map: s.blob, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    blob.scale.set(3, 1, 6);
    blob.position.y = 0.025;
    this.blob = blob;
    this.under = new THREE.Mesh(s.quad, new THREE.MeshBasicMaterial({ map: s.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    this.under.scale.set(4.6, 1, 7.4);
    this.under.position.y = 0.035;
    this.under.visible = false;
    this.root.add(blob, this.under);
    this.setLights({ night: false, brake: 0, reverse: false });
  }

  setLook(look) {
    this.look = { ...this.look, ...look };
    const { color, finish, rim, tint, glow } = this.look;
    const p = this.mats.paint, f = FINISH[finish] || FINISH.gloss;
    p.color.set(color);
    p.metalness = f.metalness;
    p.roughness = this.hero ? f.roughness : Math.min(0.6, f.roughness * 0.8);
    if (this.hero) {
      p.clearcoat = f.clearcoat * this.coat;
      p.iridescence = f.iridescence;
      p.iridescenceIOR = 1.6;
      p.needsUpdate = true;
    }
    for (const m of Object.values(this.mats)) if (m.userData.rim) m.color.set(rim).multiplyScalar(m.name === 'chrome' ? 1 : 1.5);
    this.glassOpacity = 0.35 + 0.6 * tint;
    if (this.mats.glass) this.mats.glass.opacity = this.glassOpacity;
    this.under.visible = glow !== 'none';
    if (glow !== 'none') this.under.material.color.set(glow);
  }

  setLights({ night, brake, reverse }) {
    const on = night ? 1 : 0.25;
    this.headGlow.forEach((s) => { s.material.opacity = night ? 0.95 : 0.22; });
    this.tailGlow.forEach((s) => {
      s.material.color.set(reverse ? 0xffffff : 0xff1a18);
      s.material.opacity = Math.min(1, on * 0.45 + brake * 0.9 + (reverse ? 0.5 : 0));
      s.scale.setScalar(0.55 + brake * 0.6 + (night ? 0.2 : 0));
    });
    if (this.mats.headlight) this.mats.headlight.emissiveIntensity = night ? 3 : 0.7;
    if (this.mats.taillight) this.mats.taillight.emissiveIntensity = 0.25 + on * 0.6 + brake * 3;
  }

  setCockpitView(on) {
    this.cockpit = on;
    if (this.mats.glass) this.mats.glass.opacity = on ? 0.06 : this.glassOpacity;
    this.headGlow.concat(this.tailGlow).forEach((s) => { s.visible = !on; });
  }

  /**
   * @param s {speed, steer (rad, + = left), accelLong, accelLat, bump, grounded}
   */
  update(dt, s) {
    this.spin += (s.speed / this.wheels[0].r) * dt;
    const spring = (o, target, k, d) => {
      const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
      for (let i = 0; i < n; i++) { o.v += ((target - o.x) * k - o.v * d) * h; o.x += o.v * h; }
    };
    const clamp = THREE.MathUtils.clamp;
    // Nose lifts under power, dives on the brakes; body leans out of the corner.
    spring(this.pitch, clamp(-s.accelLong * 0.0034, -0.045, 0.05), 130, 13);
    spring(this.roll, clamp(s.accelLat * 0.0042, -0.075, 0.075), 120, 12);
    spring(this.heave, (s.bump || 0) + (s.grounded === false ? 0.06 : 0), 260, 16);
    this.sprung.rotation.set(this.pitch.x, 0, this.roll.x);
    this.sprung.position.y = this.heave.x;
    for (const w of this.wheels) {
      w.axle.rotation.x = this.spin * (this.wheels[0].r / w.r);
      if (w.isFront) w.hub.rotation.y = s.steer;
      w.hub.position.y = w.baseY - (s.grounded === false ? 0.07 : 0);
    }
  }

  wheelWorld(i, out = V) {
    const w = this.wheels[i];
    return out.set(w.hub.position.x, 0.02, w.hub.position.z).applyMatrix4(this.root.matrixWorld);
  }

  dispose() {
    this.root.removeFromParent();
    Object.values(this.mats).forEach((m) => m.dispose());
  }
}
