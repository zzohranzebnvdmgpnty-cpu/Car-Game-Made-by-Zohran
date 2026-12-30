import { WALL_LAT } from '../world/track.js';

// Player car dynamics: engine and gearbox, tyre grip with a proper slide model, nitro, slopes and barriers.
// Runs in sub-steps of at most 1/120 s. Units are SI. Local frame: forward along yaw, + lateral = left.

const G = 9.81, STEP = 1 / 120;
const GEARS = [3.2, 2.15, 1.6, 1.25, 1.0, 0.82];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));

export class CarPhysics {
  constructor(spec, track, tuning = {}) {
    const p = spec.perf;
    this.spec = spec; this.track = track;
    this.mass = p.mass;
    this.power = p.power * 745.7 * 0.92 * (1 + 0.12 * (tuning.power || 0));
    this.top = (p.top / 3.6) * (1 + 0.04 * (tuning.power || 0));
    this.drag = this.power / this.top ** 3;
    this.grip = p.grip * (1 + 0.06 * (tuning.grip || 0));
    this.brakeForce = p.brake;
    this.driftiness = p.drift;
    this.awd = p.drive === 'AWD';
    this.wheelbase = spec.wheels.fz - spec.wheels.rz;
    this.redline = p.redline; this.idle = 950;
    // Final drive chosen so that top gear reaches the redline just past top speed.
    this.final = (this.redline / 60 * 2 * Math.PI * spec.wheels.rr) / (this.top * 1.06) / GEARS[GEARS.length - 1];
    this.assist = 0.35;
    this.events = [];
    this.reset(0, 0);
  }

  reset(s, lat) {
    const f = this.track.point(s, lat);
    Object.assign(this, {
      x: f.px, z: f.pz, y: f.py, vy: 0, yaw: f.yaw, yawRate: 0, vf: 0, vl: 0, steer: 0, gear: 1, rpm: this.idle, shift: 0,
      nitro: this.nitro ?? 60, nitroOn: false, drifting: false, slip: 0, grounded: true, accelLong: 0, accelLat: 0,
      idx: f.i, s, lat, frame: f, wheelspin: 0, throttle: 0, brake: 0, reverse: false, offT: 0,
    });
  }

  get speed() { return Math.hypot(this.vf, this.vl); }
  get kmh() { return Math.abs(this.vf) * 3.6; }

  /** @param input {steer -1..1 (+ = left), throttle, brake, handbrake, nitro, reverse} */
  update(dt, input) {
    // Whole sub-steps of at most 1/120 s, so motion always matches the frame that is about to be drawn.
    const n = Math.max(1, Math.ceil(Math.min(dt, 0.12) / STEP - 0.01)), h = Math.min(dt, 0.12) / n;
    for (let i = 0; i < n; i++) this.#step(h, input);
  }

  #step(h, inp) {
    this.throttle = approach(this.throttle, inp.throttle, h * 5);
    this.brake = approach(this.brake, inp.brake, h * 7);
    const v = this.vf, av = Math.abs(v);
    // Reverse: held with the R button, or by keeping the brake pressed once stopped.
    const wantReverse = inp.reverse || (this.brake > 0.5 && this.throttle < 0.1 && v < 0.6);
    this.reverse = wantReverse && v < 1.5;

    // --- Engine, gearbox, nitro
    this.nitroOn = inp.nitro && this.nitro > 0 && !this.reverse && this.throttle > 0.1 && this.grounded;
    if (this.nitroOn) this.nitro = Math.max(0, this.nitro - 21 * h);
    else this.nitro = Math.min(100, this.nitro + (1.6 + (this.drifting ? 13 : 0)) * h);
    const boost = this.nitroOn ? 1.6 : 1;
    this.#gearbox(h, av);
    const rev = clamp(this.rpm / this.redline, 0, 1), torque = 0.72 + 0.28 * Math.sin(Math.min(1, rev * 1.12) * Math.PI * 0.62);
    const downforce = 1 + (v * v) / 9000;
    const mu = 1.28 * this.grip * downforce;
    const traction = mu * G * (this.awd ? 0.92 : 0.7);
    let a = 0; // longitudinal acceleration
    if (this.shift <= 0 || this.nitroOn) {
      const drive = Math.min((this.power * torque * boost) / this.mass / Math.max(av, 6), traction);
      if (this.reverse) a -= (inp.reverse ? Math.max(inp.throttle, 0.9) : this.brake) * 5.5 * clamp(1 + v / 13, 0, 1);
      else a += drive * this.throttle;
    }
    this.wheelspin = !this.awd && this.throttle > 0.8 && av < 14 && av > 0.5 && !this.reverse ? 1 - av / 14 : 0;
    const top = this.nitroOn ? 0.68 : 1;
    if (this.grounded) a -= (this.drag * top * v * av) / this.mass + Math.sign(v) * 0.16 + (this.throttle < 0.05 ? v * 0.035 : 0);
    if (!this.reverse && this.brake > 0) a -= Math.sign(v) * Math.min(this.brake * 11.8 * this.brakeForce * (0.75 + 0.25 * downforce), av / h);
    if (inp.handbrake) a -= Math.sign(v) * Math.min(4.2, av / h);
    a -= G * this.frame.slope * Math.cos(this.yaw - this.frame.yaw);

    // --- Steering: less lock and slower response as speed builds
    const lock = 0.56 / (1 + av * 0.05 + av * av * 0.00125);
    let want = inp.steer * lock;
    // Gentle help following the road, only while the player is not fighting it.
    if (this.assist && !this.drifting && av > 8 && v > 0) {
      const off = Math.atan2(Math.sin(this.frame.yaw - this.yaw), Math.cos(this.frame.yaw - this.yaw));
      want += this.assist * clamp(1 - Math.abs(inp.steer) * 0.8, 0, 1) * clamp(this.frame.curv * this.wheelbase * 0.8 + off * 0.16, -lock, lock);
    }
    this.steer += (want - this.steer) * Math.min(1, h * 13);

    // --- Drift state
    const slipAngle = av > 3 ? Math.atan2(this.vl, av) : 0;
    this.slip = slipAngle;
    const trigger = av > 13 && Math.abs(inp.steer) > 0.45 && v > 0 && (inp.handbrake || (this.brake > 0.35 && Math.abs(inp.steer) > 0.55) || (this.driftiness > 0.85 && this.throttle > 0.9 && Math.abs(inp.steer) > 0.9 && av < 38));
    if (trigger && !this.drifting && this.grounded) { this.drifting = true; this.driftDir = Math.sign(inp.steer); this.driftT = 0; }
    if (this.drifting) {
      this.driftT += h;
      if (av < 8 || (this.driftT > 0.5 && Math.abs(slipAngle) < 0.07 && !trigger)) this.drifting = false;
    }

    // --- Yaw and lateral grip
    const latMax = mu * G * (this.awd ? 1.02 : 1);
    let yawTarget = (v * Math.tan(this.steer)) / this.wheelbase;
    if (this.drifting) {
      const hold = 1.95 + 0.35 * this.driftiness;
      yawTarget = inp.steer * Math.min(hold * latMax / Math.max(av, 9), 1.7) + this.driftDir * 0.08;
      // Past a certain angle the car resists rotating further, so slides stay catchable.
      const over = clamp((Math.abs(slipAngle) - 0.42) / 0.3, 0, 1);
      if (Math.sign(yawTarget) === -Math.sign(slipAngle)) yawTarget *= 1 - over;
      yawTarget += slipAngle * 1.15; // self-aligning torque
    } else {
      const lim = (latMax * 0.97) / Math.max(av, 4);
      if (Math.abs(yawTarget) > lim) { this.scrub = Math.abs(yawTarget) - lim; yawTarget = Math.sign(yawTarget) * lim; } else this.scrub = 0;
    }
    if (this.grounded) this.yawRate += (yawTarget - this.yawRate) * Math.min(1, h * (this.drifting ? 5.5 : 9));
    const dyaw = this.yawRate * h;
    this.yaw += dyaw;
    // Velocity keeps its world direction while the body turns under it.
    const c = Math.cos(dyaw), sn = Math.sin(dyaw);
    let vf = this.vf * c + this.vl * sn, vl = -this.vf * sn + this.vl * c;
    if (this.grounded) {
      const grip = latMax * (this.drifting ? 1.0 - 0.08 * this.driftiness : 1.35);
      // Gripping: sideways motion dies at once. Sliding: the bigger the angle, the tighter the line, so the angle steers the car.
      const dv = (this.drifting ? -grip * 1.1 * clamp(slipAngle / 0.4, -1, 1) : clamp(-vl * 14, -grip, grip)) * h;
      vl += dv;
      this.accelLat += (this.yawRate * v - this.accelLat) * Math.min(1, h * 10);
      if (this.drifting) a += this.throttle * 2.6 - Math.abs(slipAngle) * 2.2;
      if (this.scrub > 0.02) a -= Math.min(2.5, this.scrub * 5);
      vl += 0; vf += a * h;
    }
    if (!wantReverse && Math.abs(vf) < 0.25 && this.throttle < 0.05) vf = 0;
    this.vf = vf; this.vl = vl;
    this.accelLong += ((this.grounded ? a : 0) - this.accelLong) * Math.min(1, h * 9);

    // --- Integrate and follow the ground
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    this.x += (sy * vf + cy * vl) * h;
    this.z += (cy * vf - sy * vl) * h;
    const loc = this.track.locate(this.x, this.z, this.idx);
    this.idx = loc.i; this.s = loc.s; this.lat = loc.lat; this.frame = loc.frame;
    this.#ground(h);
    this.#walls(h);
  }

  #gearbox(h, av) {
    if (this.reverse) { this.gear = -1; this.rpm += (this.idle + av * 420 - this.rpm) * Math.min(1, h * 8); return; }
    if (this.gear < 1) this.gear = 1;
    this.shift = Math.max(0, this.shift - h);
    const wheel = (av / this.spec.wheels.rr) * (60 / (2 * Math.PI)) * this.final;
    let rpm = wheel * GEARS[this.gear - 1];
    if (this.shift <= 0) {
      if (rpm > this.redline * 0.965 && this.gear < GEARS.length) { this.gear++; this.shift = 0.16; this.events.push({ type: 'shift', up: true }); }
      else if (this.gear > 1 && wheel * GEARS[this.gear - 2] < this.redline * (this.throttle > 0.6 ? 0.8 : 0.62)) { this.gear--; this.shift = 0.1; this.events.push({ type: 'shift', up: false }); }
      rpm = wheel * GEARS[this.gear - 1];
    }
    // Clutch slip off the line, free revving while airborne.
    const target = Math.max(rpm, this.idle + this.throttle * (av < 9 ? 3800 * (1 - av / 9) + 900 : 0), this.grounded ? 0 : this.rpm + this.throttle * 900);
    this.rpm += (Math.min(target, this.redline * 1.01) - this.rpm) * Math.min(1, h * (this.shift > 0 ? 14 : 22));
  }

  #ground(h) {
    const f = this.frame, gy = f.y - this.lat * f.bank;
    const climb = f.slope * (this.vf * Math.cos(this.yaw - f.yaw));
    if (this.grounded) {
      if (gy < this.y + (this.vy - 14 * h) * h - 0.05) { this.grounded = false; this.offT = 0; } else { this.y = gy; this.vy = climb; return; }
    }
    this.vy -= 14 * h; this.y += this.vy * h; this.offT += h;
    if (this.y <= gy) {
      if (this.offT > 0.18) this.events.push({ type: 'land', force: Math.min(1, -(this.vy - climb) / 6) });
      this.y = gy; this.vy = climb; this.grounded = true;
    }
  }

  #walls() {
    const f = this.frame, rel = this.yaw - f.yaw;
    // The car is longer than it is wide: allow for its angle to the barrier.
    const half = 0.98 * Math.abs(Math.cos(rel)) + 2.1 * Math.abs(Math.sin(rel)), lim = WALL_LAT - half;
    if (Math.abs(this.lat) <= lim) return;
    const side = Math.sign(this.lat), push = Math.abs(this.lat) - lim;
    this.x -= f.lx * side * push; this.z -= f.lz * side * push; this.lat = side * lim;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    let vx = sy * this.vf + cy * this.vl, vz = cy * this.vf - sy * this.vl;
    const vn = (vx * f.lx + vz * f.lz) * side;
    if (vn > 0) {
      vx -= f.lx * side * vn * 1.22; vz -= f.lz * side * vn * 1.22;
      const keep = 1 - Math.min(0.5, vn * 0.022) - 0.0012;
      vx *= keep; vz *= keep;
      if (vn > 1.2) this.events.push({ type: 'wall', force: Math.min(1, vn / 14), side });
      // Rotate along the wall instead of digging in.
      const off = Math.atan2(Math.sin(rel), Math.cos(rel));
      if (Math.abs(off) < 1.4 && Math.sign(off) === side) this.yaw -= off * Math.min(0.5, 0.05 + vn * 0.02);
      this.yawRate *= 0.6; this.drifting = false;
    }
    const y2 = Math.sin(this.yaw), c2 = Math.cos(this.yaw);
    this.vf = y2 * vx + c2 * vz; this.vl = c2 * vx - y2 * vz;
    this.scraping = 0.12;
  }

  /** Impulse in world space (used by car-to-car contact). */
  kick(ix, iz, spin = 0) {
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    this.vf += sy * ix + cy * iz; this.vl += cy * ix - sy * iz; this.yawRate += spin;
  }

  velocity() {
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    return { x: sy * this.vf + cy * this.vl, z: cy * this.vf - sy * this.vl };
  }
}
