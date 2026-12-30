import * as THREE from 'three';

// A closed circuit sampled at even arc length. Track coordinates: s = distance along the lap,
// lat = metres left (+) or right (-) of the centre line. yaw 0 faces +Z and grows to the left.
export const HALF_WIDTH = 7.6;
export const WALL_LAT = HALF_WIDTH + 0.45;
const STEP = 3;

const wrap = (v, m) => ((v % m) + m) % m;
const mix = (a, b, t) => a + (b - a) * t;

export class Track {
  constructor(def) {
    this.def = def;
    const curve = new THREE.CatmullRomCurve3(def.points.map(([x, z, y]) => new THREE.Vector3(x, y, z)), true, 'centripetal');
    curve.arcLengthDivisions = 3000;
    const L = curve.getLength();
    const n = (this.n = Math.round(L / STEP));
    this.length = L;
    this.step = L / n;
    const p = curve.getSpacedPoints(n);
    const f = () => new Float32Array(n);
    Object.assign(this, { x: f(), y: f(), z: f(), yaw: f(), curv: f(), bank: f(), slope: f(), inTunnel: new Uint8Array(n) });
    for (let i = 0; i < n; i++) { this.x[i] = p[i].x; this.y[i] = p[i].y; this.z[i] = p[i].z; }
    this.y = this.#smooth(this.y, 6);
    for (let i = 0; i < n; i++) {
      const a = this.i(i - 1), b = this.i(i + 1);
      this.yaw[i] = Math.atan2(this.x[b] - this.x[a], this.z[b] - this.z[a]);
      this.slope[i] = (this.y[b] - this.y[a]) / (2 * this.step);
    }
    for (let i = 0; i < n; i++) {
      let d = this.yaw[this.i(i + 2)] - this.yaw[this.i(i - 2)];
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.curv[i] = d / (4 * this.step); // + = bends left
    }
    this.curv = this.#smooth(this.curv, 4);
    // Left bends are higher on the right-hand (outer) side: height = y - lat * bank.
    const bank = this.curv.map((c) => THREE.MathUtils.clamp(c * 6, -0.085, 0.085));
    this.bank = this.#smooth(bank, 8);
    this.tunnels = def.tunnels.map(([a, b]) => ({ from: Math.round(a * n), to: Math.round(b * n) }));
    for (const t of this.tunnels) for (let i = t.from; i <= t.to; i++) this.inTunnel[this.i(i)] = 1;
    this.#racingLine();
  }

  i(k) { return wrap(k, this.n); }

  #smooth(a, r) {
    const n = a.length, out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += a[wrap(i + k, n)];
      out[i] = s / (2 * r + 1);
    }
    return out;
  }

  #racingLine() {
    const n = this.n;
    const target = this.curv.map((c) => THREE.MathUtils.clamp(c * 420, -4.6, 4.6)); // hug the inside
    this.line = this.#smooth(this.#smooth(target, 12), 10);
    // Corner speed, then a backwards pass so that braking starts early enough.
    const v = (this.cornerSpeed = new Float32Array(n));
    for (let i = 0; i < n; i++) v[i] = Math.min(110, Math.sqrt(15 / Math.max(Math.abs(this.curv[i]), 1e-4)));
    for (let k = 2 * n; k >= 0; k--) {
      const i = wrap(k, n), j = wrap(k + 1, n);
      v[i] = Math.min(v[i], Math.sqrt(v[j] ** 2 + 2 * 10 * this.step));
    }
  }

  /** Interpolated centre-line frame at distance s. */
  frame(s, out = {}) {
    const f = wrap(s, this.length) / this.step, a = Math.floor(f) % this.n, b = (a + 1) % this.n, t = f - Math.floor(f);
    let dy = this.yaw[b] - this.yaw[a];
    if (dy > Math.PI) dy -= 2 * Math.PI; else if (dy < -Math.PI) dy += 2 * Math.PI;
    out.i = a;
    out.x = mix(this.x[a], this.x[b], t);
    out.y = mix(this.y[a], this.y[b], t);
    out.z = mix(this.z[a], this.z[b], t);
    out.yaw = this.yaw[a] + dy * t;
    out.curv = mix(this.curv[a], this.curv[b], t);
    out.bank = mix(this.bank[a], this.bank[b], t);
    out.slope = mix(this.slope[a], this.slope[b], t);
    out.lx = Math.cos(out.yaw); // unit vector to the left
    out.lz = -Math.sin(out.yaw);
    return out;
  }

  /** World point at (s, lat); returns the frame with px, py, pz filled in. */
  point(s, lat, out = {}) {
    this.frame(s, out);
    out.px = out.x + out.lx * lat;
    out.pz = out.z + out.lz * lat;
    out.py = out.y - lat * out.bank;
    return out;
  }

  /** Projects a world position to track coordinates, searching near a known index when one is given. */
  locate(x, z, hint = -1) {
    let best = -1, bd = Infinity;
    const test = (i) => {
      const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
      if (d < bd) { bd = d; best = i; }
    };
    if (hint < 0) for (let i = 0; i < this.n; i++) test(i);
    else for (let k = -10; k <= 10; k++) test(this.i(hint + k));
    const yaw = this.yaw[best], dx = x - this.x[best], dz = z - this.z[best];
    const along = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    const s = wrap(best * this.step + along, this.length);
    const f = this.frame(s);
    return { i: best, s, lat: (x - f.x) * f.lx + (z - f.z) * f.lz, frame: f };
  }

  delta(a, b) { // signed shortest distance from a to b along the lap
    let d = wrap(b - a, this.length);
    if (d > this.length / 2) d -= this.length;
    return d;
  }
}
