import * as THREE from 'three';
import { CarVisual } from '../car/carVisual.js';
import { loadCar } from '../core/assets.js';
import { carById } from '../data/cars.js';

// The live 3D garage behind the menus: a dark studio with light bars and a mirror floor.
export class Showroom {
  constructor(renderer) {
    this.renderer = renderer;
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color(0x0b0d10);
    s.fog = new THREE.Fog(0x0b0d10, 9, 26);
    this.camera = new THREE.PerspectiveCamera(32, 2, 0.1, 60);
    this.#studio();
    this.turn = 0.7; this.vel = 0.12; this.turnTo = null; this.shift = 0; this.shiftTo = 0; this.lift = 0; this.liftTo = 0;
  }

  #studio() {
    // Reflections come from a small light-box scene baked into an environment map.
    const box = new THREE.Scene(), pm = new THREE.PMREMGenerator(this.renderer);
    box.background = new THREE.Color(0x0a0c10);
    const panel = (x, y, z, w, h, k, c = 0xffffff) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); box.add(m); };
    panel(0, 7, 0, 3.2, 11, 7); panel(-4.2, 6, 0, 0.7, 12, 9); panel(4.2, 6, 0, 0.7, 12, 9);
    panel(-9, 2.5, 3, 7, 1.1, 5, 0xdfe9ff); panel(9, 2.5, -2, 8, 1.1, 5, 0xffeedd); panel(0, 2, 10, 9, 1.4, 3); panel(0, 2.4, -10, 9, 1, 1.2, 0xffc8c0);
    this.env = pm.fromScene(box, 0.02);
    this.scene.environment = this.env.texture; this.scene.environmentIntensity = 0.95;
    pm.dispose();
    const key = new THREE.SpotLight(0xffffff, 130, 20, 0.6, 0.8); key.position.set(3, 7.5, 4); key.castShadow = true; key.shadow.mapSize.setScalar(1024); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.03;
    this.scene.add(key, key.target);
    // Floor: semi-transparent, over a mirrored copy of the car.
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), gr = g.createRadialGradient(256, 256, 20, 256, 256, 256);
    gr.addColorStop(0, '#3a3f47'); gr.addColorStop(0.4, '#23272d'); gr.addColorStop(1, '#0b0d10'); g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: 0.35, metalness: 0, transparent: true, opacity: 0.86, envMapIntensity: 0.15 }));
    floor.receiveShadow = true; floor.renderOrder = -1;
    this.scene.add(floor);
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.3, 3.34, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe5262c })); ring.position.y = 0.004;
    this.scene.add(ring);
    // Visible light bars and ribs on the back wall.
    const bar = new THREE.BoxGeometry(0.06, 4.4, 0.06), mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdfe8f5).multiplyScalar(1.4) }), red = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe5262c).multiplyScalar(1.3) });
    for (let k = 0; k < 16; k++) { // only behind the car, never between it and the camera
      const a = (k / 16) * Math.PI * 2;
      if (Math.cos(a) > 0.3) continue;
      const m = new THREE.Mesh(bar, k % 4 ? mat : red); m.position.set(Math.sin(a) * 10.5, 2.4, Math.cos(a) * 10.5); this.scene.add(m);
    }
    this.pivot = new THREE.Group(); this.mirror = new THREE.Group(); this.mirror.scale.y = -1;
    this.scene.add(this.pivot, this.mirror);
  }

  async show(id, look) {
    const token = (this.token = {});
    const gltf = await loadCar(id);
    if (token !== this.token) return;
    this.car?.dispose(); this.refl?.dispose();
    const spec = carById(id);
    this.car = new CarVisual(gltf, spec, { hero: true, look }); this.refl = new CarVisual(gltf, spec, { hero: false, look, shadows: false });
    this.refl.blob.visible = this.refl.under.visible = false;
    this.pivot.add(this.car.root); this.mirror.add(this.refl.root);
    for (const v of [this.car, this.refl]) v.setLights({ night: false, brake: 0.25, reverse: false });
    this.pop = 1;
  }
  setLook(look) { this.car?.setLook(look); this.refl?.setLook(look); if (this.refl) this.refl.under.visible = false; }

  /** side: how far the car sits from the centre (-1..1); angle: preferred turntable angle or null to keep rotating */
  frame(side, angle = null, room = 1) { this.shiftTo = side; this.roomTo = room; this.turnTo = angle; }
  drag(dx) { this.vel = dx * 1.4; this.turnTo = null; }

  render(dt, w, h) {
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    if (this.turnTo !== null) this.turn += wrap(this.turnTo - this.turn) * (1 - Math.exp(-dt * 4));
    else { this.vel += (0.16 - this.vel) * Math.min(1, dt * 1.5); this.turn += this.vel * dt; }
    this.pivot.rotation.y = this.mirror.rotation.y = this.turn;
    this.shift += (this.shiftTo - this.shift) * (1 - Math.exp(-dt * 5));
    this.pop = Math.max(0, (this.pop || 0) - dt * 2.6);
    const c = this.camera, a = w / h, z = (a > 1.9 ? 9.2 : 9.2 * Math.min(1.5, 1.9 / a)) * (this.room = (this.room || 1) + ((this.roomTo || 1) - (this.room || 1)) * (1 - Math.exp(-dt * 5))) + this.pop ** 2 * 0.7;
    c.aspect = a; c.position.set(0, 1.55, z); c.lookAt(0, 0.62, 0);
    // Shift the picture rather than the car, so perspective on the car never changes.
    c.setViewOffset(w, h, -this.shift * w * 0.5, 0, w, h);
    const idle = { speed: 0, steer: this.turnTo !== null ? 0.32 : 0.0, accelLong: 0, accelLat: 0 };
    this.car?.update(dt, idle); this.refl?.update(dt, idle);
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.render(this.scene, c);
  }
}
