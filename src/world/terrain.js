import * as THREE from 'three';
import { fbm, noise2, smoothstep } from '../core/random.js';
import { loadTexture } from '../core/assets.js';
import { HALF_WIDTH } from './track.js';
import { cityGroundTexture, noiseNormal } from './textures.js';

// Height-field landscape shaped around the road, plus the sea. City circuits get a street-level ground plane.

const THEMES = {
  mountain: { ground: 'grass', cliff: 'rockgray', margin: 420, tint: 0xdfe8cf, cliffTint: 0xd6d6d0, snow: 105 },
  coast: { ground: 'grass', cliff: 'rock', margin: 420, tint: 0xf0e2b0, cliffTint: 0xe9d9c0, beach: true },
  canyon: { ground: 'sand', cliff: 'rock', margin: 380, tint: 0xb99576, cliffTint: 0xe0a27a },
};

export class Terrain {
  constructor(track, theme) { this.track = track; this.theme = theme; }

  /** Signed distance inland from the shoreline (coast theme): negative = sea. */
  inland(x, z) {
    const pts = this.track.def.points;
    // The shoreline shadows the first five control points, 34 m seaward of the road.
    const c = pts.slice(0, 5);
    let i = 0;
    while (i < c.length - 2 && z > c[i + 1][1]) i++;
    const [x0, z0] = c[i], [x1, z1] = c[i + 1];
    const t = (z - z0) / (z1 - z0), tc = Math.max(-0.0, Math.min(1, t));
    return x - (x0 + (x1 - x0) * tc) + 44 + (fbm(z / 60, 4, 3) - 0.5) * 34;
  }

  base(x, z, d, roadY) {
    const far = smoothstep(16, 230, d);
    if (this.theme === 'mountain') {
      const ridge = 1 - Math.abs(fbm(x / 210 + 3, z / 210 + 8, 5) * 2 - 0.94) * 1.9;
      return roadY * (1 - far * 0.35) - 5 + Math.max(0, ridge) * (12 + 150 * far) + (fbm(x / 45, z / 45, 3) - 0.45) * 16;
    }
    if (this.theme === 'coast') {
      const land = this.inland(x, z);
      const hill = 5 + far * 58 * fbm(x / 170, z / 170, 4) + (fbm(x / 40, z / 40, 3) - 0.4) * 9 + roadY * 0.6 * (1 - far);
      return land < 0 ? -5 + land * 0.05 : THREE.MathUtils.lerp(-5, hill, smoothstep(0, 40, land));
    }
    const mesa = smoothstep(0.42, 0.52, fbm(x / 160 + 31, z / 160 + 12, 4));
    return roadY - 3 + mesa * (18 + 46 * far) + (fbm(x / 34, z / 34, 3) - 0.45) * 9 + far * 22 * fbm(x / 80, z / 80, 3);
  }

  /** Nearest road sample to a point (coarse, for shaping only). */
  near(x, z) {
    const t = this.track; let bd = Infinity, bi = 0;
    for (let i = 0; i < t.n; i += 3) { const d = (t.x[i] - x) ** 2 + (t.z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    return { i: bi, d: Math.sqrt(bd) };
  }

  sample(x, z) {
    const { i, d } = this.near(x, z), t = this.track, y = t.y[i];
    let h = this.base(x, z, d, y);
    const deep = t.tunnels.some((q) => i >= q.from + 5 && i <= q.to - 5);
    const beside = t.tunnels.some((q) => i > q.from && i < q.to);
    if (deep) {
      const cover = y + 13 + fbm(x / 30, z / 30, 3) * 9 + (this.theme === 'mountain' ? 8 : 2);
      h = THREE.MathUtils.lerp(cover, Math.max(h, cover - 4), smoothstep(26, 90, d));
    } else {
      // Close to the road the land sits just under the shoulder; cut and fill blend out from there.
      const w = smoothstep(beside ? 18 : HALF_WIDTH + 9, 58, d);
      h = THREE.MathUtils.lerp(y - 1.35, h, w);
    }
    return { h, d, i };
  }

  async build() {
    const group = new THREE.Group(), T = THEMES[this.theme], t = this.track;
    const [ground, cliff] = await Promise.all([loadTexture(`assets/tex/${T.ground}.webp`), loadTexture(`assets/tex/${T.cliff}.webp`)]);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < t.n; i++) { x0 = Math.min(x0, t.x[i]); x1 = Math.max(x1, t.x[i]); z0 = Math.min(z0, t.z[i]); z1 = Math.max(z1, t.z[i]); }
    x0 -= T.margin; z0 -= T.margin; x1 += T.margin; z1 += T.margin;
    const cell = 8.5, nx = Math.ceil((x1 - x0) / cell), nz = Math.ceil((z1 - z0) / cell);
    const H = new Float32Array((nx + 1) * (nz + 1)), D = new Float32Array(H.length);
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const s = this.sample(x0 + i * cell, z0 + j * cell), k = j * (nx + 1) + i;
      H[k] = s.h; D[k] = s.d;
    }
    this.grid = { H, nx, nz, x0, z0, cell };
    this.mat = this.#material(ground, cliff, T);
    const CH = 28, tint = new THREE.Color();
    for (let cj = 0; cj < nz; cj += CH) for (let ci = 0; ci < nx; ci += CH) {
      const w = Math.min(CH, nx - ci), h = Math.min(CH, nz - cj), pos = [], nor = [], col = [], idx = [];
      const at = (i, j) => H[Math.max(0, Math.min(nz, j)) * (nx + 1) + Math.max(0, Math.min(nx, i))];
      for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
        const I = ci + i, J = cj + j, x = x0 + I * cell, z = z0 + J * cell, y = at(I, J);
        const n = new THREE.Vector3(at(I - 1, J) - at(I + 1, J), 2 * cell, at(I, J - 1) - at(I, J + 1)).normalize();
        pos.push(x, y, z); nor.push(n.x, n.y, n.z);
        const v = 0.78 + noise2(x / 38, z / 38) * 0.42;
        tint.set(T.tint).multiplyScalar(v);
        // Alpha channel = how rocky this vertex is.
        col.push(tint.r, tint.g, tint.b, smoothstep(0.9, 0.72, n.y));
      }
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i, b = a + w + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('land', new THREE.Float32BufferAttribute(col, 4));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, this.mat);
      m.receiveShadow = true; m.matrixAutoUpdate = false;
      group.add(m);
    }
    if (this.theme === 'coast') group.add(this.#sea(x0, z0, z1));
    return group;
  }

  #material(ground, cliff, T) {
    const m = new THREE.MeshLambertMaterial();
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { tG: { value: ground }, tC: { value: cliff }, cT: { value: new THREE.Color(T.cliffTint) }, snow: { value: T.snow || 9999 }, beach: { value: T.beach ? 1 : 0 } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 land; varying vec4 vLand; varying vec3 vW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = land; vW = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tG,tC; uniform vec3 cT; uniform float snow,beach; varying vec4 vLand; varying vec3 vW;')
        .replace('#include <map_fragment>', `
          vec3 g1 = texture2D(tG, vW.xz/7.).rgb, g2 = texture2D(tG, vW.xz/43.).rgb;
          vec3 g = g1 * (0.55 + 0.9*g2.g) * vLand.rgb * 1.5;
          vec3 c = (texture2D(tC, vec2(vW.x+vW.z, vW.y*1.3)/19.).rgb*.65 + texture2D(tC, vW.xz/27.).rgb*.45) * cT * 1.7;
          float k = smoothstep(.25,.75, vLand.a + (g1.g-.35)*.5);
          vec3 col = mix(g, c, k);
          col = mix(col, vec3(.80,.70,.52)*(.7+.5*g2.g), beach*smoothstep(3.2,1.2,vW.y));
          col = mix(col, vec3(.92,.95,1.), smoothstep(snow, snow+22., vW.y + (g2.g-.4)*40.) * (1.-k*.6));
          diffuseColor.rgb = mix(vec3(dot(col, vec3(.3,.59,.11))), col, .78);`);
    };
    return m;
  }

  #sea(x0, z0, z1) {
    const n = noiseNormal(256, 14, 2.6);
    n.repeat.set(150, 150);
    this.water = n;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(4200, 4200, 1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x0c4a5e, roughness: 0.12, metalness: 0.15, normalMap: n, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 1.1 }),
    );
    m.position.set(x0 - 1200, -0.6, (z0 + z1) / 2);
    return m;
  }

  height(x, z) { // bilinear lookup used when planting trees
    if (!this.grid) return 0;
    const { H, nx, nz, x0, z0, cell } = this.grid;
    const fx = Math.max(0, Math.min(nx - 1.001, (x - x0) / cell)), fz = Math.max(0, Math.min(nz - 1.001, (z - z0) / cell));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * (nx + 1) + i;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + nx + 1] * (1 - u) + H[k + nx + 2] * u) * v;
  }

  update(t) { if (this.water) this.water.offset.set(t * 0.012, t * 0.02); }
}

export function buildCityGround(track, night) {
  const map = cityGroundTexture(night);
  map.repeat.set(20, 20);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: night ? 0.6 : 0.95 }));
  m.position.set(450, -0.05, 150);
  m.receiveShadow = true;
  return m;
}
