import * as THREE from 'three';

// Chase, bonnet and cockpit cameras. The chase view swings with the direction of travel, so drifts show the car's flank.
export const VIEWS = ['chase', 'far', 'hood', 'cockpit'];
const damp = THREE.MathUtils.damp;

export class ChaseCamera {
  constructor(camera) {
    this.cam = camera; this.view = 'chase';
    this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.tmp = new THREE.Vector3();
    this.shake = 0; this.t = 0; this.snap = true; this.roll = 0;
  }

  next() { this.view = VIEWS[(VIEWS.indexOf(this.view) + 1) % VIEWS.length]; this.snap = true; return this.view; }
  hit(f) { this.shake = Math.min(1, this.shake + f); }

  update(dt, car, visual, ceiling) {
    this.t += dt;
    const sp = car.speed, k = Math.min(1, sp / 85), nitro = car.nitroOn ? 1 : 0, c = this.cam;
    this.shake = Math.max(0, this.shake - dt * 2.2);
    const jig = this.shake * 0.22 + (nitro * 0.018 + k * k * 0.008);
    const jx = Math.sin(this.t * 61) * jig, jy = Math.cos(this.t * 53) * jig;
    const root = visual.root;
    if (this.view === 'hood' || this.view === 'cockpit') {
      const e = visual.spec.eye;
      const at = this.view === 'cockpit' ? this.tmp.set(e[0], e[1], e[2]) : this.tmp.set(0, 1.02, visual.spec.wheels.fz - 0.15);
      (this.view === 'cockpit' ? visual.sprung : root).updateWorldMatrix(true, false);
      const m = this.view === 'cockpit' ? visual.sprung.matrixWorld : root.matrixWorld;
      c.position.copy(at.applyMatrix4(m));
      const q = root.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.035, Math.PI + car.steer * 0.35, visual.roll.x * 0.4, 'YXZ')));
      c.quaternion.copy(q);
      c.position.y += jy * 0.3;
      c.fov = damp(c.fov, (this.view === 'cockpit' ? 66 : 68) + k * 10 + nitro * 8, 5, dt);
    } else {
      const far = this.view === 'far';
      const dist = (far ? 7.6 : 5.6) + k * 1.1 + nitro * 0.7, height = far ? 2.7 : 1.85;
      // Blend between the car's heading and its velocity: the tail steps out of frame in a slide.
      const slide = car.drifting ? 0.72 : 0.25;
      const head = car.yaw + (car.vf > 1 ? car.slip * slide : 0);
      this.head ??= head;
      const d = Math.atan2(Math.sin(head - this.head), Math.cos(head - this.head));
      this.head += this.snap ? d : d * (1 - Math.exp(-dt * (car.drifting ? 4.2 : 7.5)));
      const y = root.position.y, sx = Math.sin(this.head), sz = Math.cos(this.head);
      this.tmp.set(root.position.x - sx * dist, y + height + car.frame.slope * -dist * 0.8, root.position.z - sz * dist);
      if (this.snap) this.pos.copy(this.tmp);
      this.pos.x = this.tmp.x; this.pos.z = this.tmp.z;
      this.pos.y = damp(this.pos.y, this.tmp.y, 9, dt);
      if (ceiling) this.pos.y = Math.min(this.pos.y, y + 4.6);
      this.look.set(root.position.x + sx * 5, y + 1.0 + car.frame.slope * 5, root.position.z + sz * 5);
      c.position.set(this.pos.x + jx, this.pos.y + jy, this.pos.z);
      c.lookAt(this.look);
      this.roll = damp(this.roll, THREE.MathUtils.clamp(-car.yawRate * 0.035 - (car.drifting ? car.slip * 0.07 : 0), -0.07, 0.07), 4, dt);
      c.rotateZ(this.roll);
      c.fov = damp(c.fov, 56 + k * 17 + nitro * 11, 4, dt);
    }
    this.snap = false;
    visual.setCockpitView(this.view === 'cockpit');
    c.updateProjectionMatrix();
  }
}
