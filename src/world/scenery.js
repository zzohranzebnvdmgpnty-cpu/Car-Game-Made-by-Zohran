import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, fbm } from '../core/random.js';
import { WALL_LAT, HALF_WIDTH } from './track.js';
import { facadeTextures, signTexture, chevronTexture, glowTexture } from './textures.js';
import { loadModel } from '../core/assets.js';

// Places trees, rocks, buildings, street lights, gantries and signs around the circuit.
// Everything is merged or instanced per sector so that only what is in view gets drawn.

const SECTORS = 14;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** Collects placements by prop and sector, then emits InstancedMeshes with tight bounds. */
class Planter {
  constructor() { this.items = new Map(); }
  put(key, sector, x, y, z, scale, yaw, tint = 1, sy = scale) {
    const k = `${key}|${sector}`;
    if (!this.items.has(k)) this.items.set(k, []);
    this.items.get(k).push([x, y, z, scale, sy, yaw, tint]);
  }
  build(group, protos, { cast }) {
    const col = new THREE.Color();
    for (const [k, list] of this.items) {
      for (const { geometry, material } of protos[k.split('|')[0]]) {
        const im = new THREE.InstancedMesh(geometry, material, list.length);
        list.forEach(([x, y, z, s, sy, yaw, tint], i) => {
          im.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, yaw), S.set(s, sy, s)));
          im.setColorAt(i, col.setScalar(tint));
        });
        im.castShadow = cast; im.receiveShadow = false;
        im.computeBoundingSphere();
        group.add(im);
      }
    }
  }
}

async function natureProtos(night) {
  const gltf = await loadModel('assets/props/nature.glb');
  gltf.scene.updateMatrixWorld(true);
  const out = {}, mats = new Map();
  for (const n of gltf.scene.children) {
    out[n.name] = [];
    n.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry.clone();
      // Undo mesh quantisation so instances can share plain matrices.
      const p = g.attributes.position, f = new Float32Array(p.count * 3), v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); f.set([v.x, v.y, v.z], i * 3); }
      g.setAttribute('position', new THREE.BufferAttribute(f, 3));
      g.computeBoundingSphere();
      const name = o.material.name, leafy = o.material.alphaTest > 0;
      if (leafy) { // point leaf normals outwards: soft, full-looking crowns
        const c = g.boundingSphere.center, nn = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) { v.fromArray(f, i * 3).sub(c); v.y = Math.abs(v.y) * 0.6 + g.boundingSphere.radius * 0.45; v.normalize(); nn.set([v.x, v.y, v.z], i * 3); }
        g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
      }
      if (!mats.has(name)) {
        const m = new THREE.MeshLambertMaterial({ map: o.material.map, side: leafy ? THREE.DoubleSide : THREE.FrontSide, alphaTest: leafy ? 0.38 : 0 });
        if (/fir01/.test(name)) m.color.set(0xc4d6b4);
        if (/rock/.test(name)) m.color.setScalar(2.6);
        if (night) m.color.multiplyScalar(0.8);
        mats.set(name, m);
      }
      out[n.name].push({ geometry: g, material: mats.get(name) });
    });
  }
  return out;
}

export async function buildScenery(track, terrain, { theme, time, quality }) {
  const group = new THREE.Group(), r = rng(track.def.id.length * 977 + track.n), night = !!time.night;
  const ctx = { track, terrain, group, r, night, theme, density: quality === 'low' ? 0.55 : quality === 'medium' ? 0.8 : 1, sector: (i) => Math.floor((track.i(i) / track.n) * SECTORS) };
  if (theme === 'city') buildCity(ctx); 
  await plantNature(ctx, quality !== 'low');
  streetFurniture(ctx);
  return { group, lamps: ctx.lamps };
}

/** Distance from a point to the closest part of the road. */
function clearance(track, x, z) {
  let d = Infinity;
  for (let i = 0; i < track.n; i += 4) d = Math.min(d, (track.x[i] - x) ** 2 + (track.z[i] - z) ** 2);
  return Math.sqrt(d);
}

async function plantNature(c, cast) {
  const { track, terrain, r, theme, density } = c, planter = new Planter(), protos = await natureProtos(c.night);
  const tun = (i) => track.inTunnel[track.i(i)];
  const kinds = {
    mountain: { trees: ['fir_a', 'fir_b', 'fir_c'], n: 1050, min: 15, spread: 130, rocks: 170 },
    coast: { trees: ['palm_a', 'palm_b', 'palm_a', 'oak'], n: 330, min: 13, spread: 95, rocks: 190 },
    canyon: { trees: ['elm', 'fir_a', 'fir_c'], n: 260, min: 16, spread: 120, rocks: 230 },
  }[theme];
  if (kinds) {
    for (let k = 0; k < kinds.n * density; k++) {
      const i = Math.floor(r() * track.n), side = r() < 0.5 ? 1 : -1, off = kinds.min + r() ** 1.7 * kinds.spread;
      const f = track.point(i * track.step, side * off), x = f.px, z = f.pz;
      if (fbm(x / 55, z / 55, 3) < 0.4 || clearance(track, x, z) < kinds.min - 1.5) continue;
      const y = terrain.height(x, z);
      if (theme === 'coast' && y < 1.6) continue;
      const slope = Math.abs(terrain.height(x + 5, z) - y) + Math.abs(terrain.height(x, z + 5) - y);
      if (slope > 9 || (theme === 'mountain' && y > 118)) continue;
      const t = kinds.trees[Math.floor(r() * kinds.trees.length)], fir = t.startsWith('fir');
      const s = fir ? 0.075 + r() * 0.075 : t === 'oak' || t === 'elm' ? 0.42 + r() * 0.3 : 0.85 + r() * 0.45;
      planter.put(t, c.sector(i), x, y - 0.4, z, s, r() * 6.28, 0.72 + r() * 0.5);
    }
    if (theme === 'coast') for (let i = 0; i < track.n; i += 12) for (const side of [1, -1]) { // palm avenue
      if (tun(i) || tun(i + 6) || tun(i - 6)) continue;
      const f = track.point(i * track.step, side * (HALF_WIDTH + 4.6));
      planter.put(r() < 0.5 ? 'palm_a' : 'palm_b', c.sector(i), f.px, terrain.height(f.px, f.pz) - 0.3, f.pz, 0.8 + r() * 0.2, r() * 6.28, 0.9 + r() * 0.3);
    }
    for (let k = 0; k < kinds.rocks * density; k++) {
      const i = Math.floor(r() * track.n), f = track.point(i * track.step, (r() < 0.5 ? 1 : -1) * (15 + r() ** 1.5 * 80));
      if (clearance(track, f.px, f.pz) < 14) continue;
      const s = 0.5 + r() ** 3 * (theme === 'canyon' ? 2 : 3.2);
      if (clearance(track, f.px, f.pz) < 11 + s * 3) continue;
      planter.put(['rock_a', 'rock_b', 'rock_c'][Math.floor(r() * 3)], c.sector(i), f.px, terrain.height(f.px, f.pz) + 0.1 * s, f.pz, s, r() * 6.28, theme === 'canyon' ? 2 : 1.15);
    }
  } else { // street trees, planted at ground level beside the elevated road
    for (let i = 0; i < track.n; i += 5) for (const side of [1, -1]) {
      if (r() > 0.75 * density) continue;
      const f = track.point(i * track.step, side * (17 + r() * 4));
      if (clearance(track, f.px, f.pz) < 14) continue;
      planter.put(r() < 0.5 ? 'oak' : 'elm', c.sector(i), f.px, 0, f.pz, 0.4 + r() * 0.22, r() * 6.28, 0.7 + r() * 0.4);
    }
  }
  planter.build(c.group, protos, { cast });
}

// --- City ---------------------------------------------------------------------------------------------------------

function boxWalls(w, h, d, y0, cell, off) { // four walls with window-scaled UVs
  const g = new THREE.BufferGeometry(), pos = [], nor = [], uv = [], idx = [];
  const face = (ax, az, bx, bz, nx, nz, len) => {
    const o = pos.length / 3, u = Math.max(1, Math.round(len / cell)) / 8, v = Math.max(1, Math.round(h / cell)) / 8;
    pos.push(ax, y0, az, bx, y0, bz, bx, y0 + h, bz, ax, y0 + h, az);
    for (let i = 0; i < 4; i++) nor.push(nx, 0, nz);
    uv.push(off, off, off + u, off, off + u, off + v, off, off + v);
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const a = w / 2, b = d / 2;
  face(-a, b, a, b, 0, 1, w); face(a, -b, -a, -b, 0, -1, w); face(a, b, a, -b, 1, 0, d); face(-a, -b, -a, b, -1, 0, d);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

const plain = (g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };

function tower(r, style, H, w, d) {
  const walls = [], solid = [], off = Math.floor(r() * 8) / 8, cell = style === 'glass' ? 3.6 : 3.3;
  const slab = (x, y, z, a, b, c) => solid.push(plain(new THREE.BoxGeometry(a, b, c).translate(x, y, z)));
  let y = 0, W = w, D = d;
  slab(0, 2.4, 0, W + 1.6, 4.8, D + 1.6); // podium
  const tiers = H > 55 ? 2 + Math.floor(r() * 2) : 1;
  y = 4.8;
  for (let k = 0; k < tiers; k++) {
    const h = k === tiers - 1 ? H - y : (H - 4.8) * (0.45 + r() * 0.15) / (k + 1);
    walls.push(boxWalls(W, h, D, y, cell, off));
    y += h;
    slab(0, y + 0.35, 0, W + 0.5, 0.9, D + 0.5); // parapet
    if (style === 'office') for (const sx of [-1, 1]) for (const sz of [-1, 1]) slab(sx * W / 2, y - h / 2, sz * D / 2, 1.1, h, 1.1); // corner piers
    W *= 0.7 + r() * 0.12; D *= 0.7 + r() * 0.12;
  }
  slab(W * 0.12, y + 2, 0, W * 0.4, 3.2, D * 0.45); slab(-W * 0.3, y + 1.3, D * 0.2, 2.2, 1.8, 2.2);
  if (H > 85) solid.push(plain(new THREE.CylinderGeometry(0.12, 0.45, H * 0.2, 6).translate(0, y + H * 0.1 + 3, 0)));
  return { walls: mergeGeometries(walls), solid: mergeGeometries(solid) };
}

function buildCity(c) {
  const { track, r, night, group, density } = c, styles = ['glass', 'office', 'brick'];
  const mats = Object.fromEntries(styles.map((s, i) => {
    const t = facadeTextures(s, 41 + i);
    return [s, new THREE.MeshStandardMaterial({ map: t.map, roughnessMap: t.surfaceMap, metalnessMap: t.surfaceMap, roughness: 1, metalness: 1, vertexColors: true, envMapIntensity: night ? 0.6 : 1.25, emissive: night ? 0xffffff : 0, emissiveMap: night ? t.emissiveMap : null, emissiveIntensity: 0.95 })];
  }));
  const solidMat = new THREE.MeshStandardMaterial({ color: night ? 0x55585e : 0xa9a7a1, roughness: 0.85 });
  const buckets = new Map(), placed = [];
  const add = (k, g) => { if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(g); };
  const tryPlace = (i, side, off, big) => {
    const w = 16 + r() * 16, d = 16 + r() * 16, rad = Math.hypot(w, d) / 2;
    const f = track.point(i * track.step, side * (off + w / 2)), x = f.px, z = f.pz;
    if (clearance(track, x, z) < rad + 13) return;
    if (placed.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.rad + rad) ** 2 * 0.72)) return;
    placed.push({ x, z, rad });
    const H = big ? 60 + r() ** 1.6 * 130 : 22 + r() * 58, style = H > 75 ? (r() < 0.75 ? 'glass' : 'office') : styles[Math.floor(r() * 3)];
    const b = tower(r, style, H, w, d), m = new THREE.Matrix4().makeRotationY(f.yaw).setPosition(x, 0, z), sector = c.sector(i);
    const tint = new THREE.Color().setHSL(r(), 0.12, 0.62 + r() * 0.3), n = b.walls.attributes.position.count, col = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) tint.toArray(col, k * 3);
    b.walls.setAttribute('color', new THREE.BufferAttribute(col, 3));
    add(`${style}|${sector}`, b.walls.applyMatrix4(m));
    add(`solid|${sector}`, b.solid.applyMatrix4(m));
    if (r() < (night ? 0.42 : 0.16)) billboard(c, f, side, off, w, Math.min(H * 0.6, 16 + r() * 16), x, z);
  };
  for (let i = 0; i < track.n; i += 4) for (const side of [1, -1]) tryPlace(i, side, 15 + r() * 7, false);
  for (let i = 0; i < track.n; i += 6) for (const side of [1, -1]) if (r() < density) tryPlace(i, side, 48 + r() * 40, true);
  for (let i = 0; i < track.n; i += 12) for (const side of [1, -1]) if (r() < density) tryPlace(i, side, 120 + r() * 170, true);
  for (const [k, list] of buckets) {
    const kind = k.split('|')[0], mesh = new THREE.Mesh(mergeGeometries(list), kind === 'solid' ? solidMat : mats[kind]);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }
  // Piers under the elevated deck.
  const piers = [];
  for (let i = 0; i < track.n; i += 10) if (track.y[i] > 4) piers.push(i);
  if (piers.length) {
    const g = mergeGeometries([new THREE.CylinderGeometry(1.1, 1.3, 1, 12).translate(0, 0.5, 0), new THREE.BoxGeometry(12, 0.09, 1.9).translate(0, 0.96, 0)].map(plain));
    const im = new THREE.InstancedMesh(g, solidMat, piers.length);
    piers.forEach((i, k) => im.setMatrixAt(k, M.compose(P.set(track.x[i], 0, track.z[i]), Q.setFromAxisAngle(UP, track.yaw[i]), S.set(1, track.y[i] - 1.6, 1))));
    im.castShadow = im.receiveShadow = true;
    im.computeBoundingSphere();
    group.add(im);
  }
}

const ADS = [['ZOHRAN', 'RACING'], ['NITRO+'], ['VELENO SV'], ['APEX FUEL'], ['MIDNIGHT', 'MOTORS'], ['SAKURA 86'], ['REDLINE'], ['TURBO COLA']];
const ADBG = ['#c4060e', '#0b5cff', '#101318', '#e0218a', '#f2a100', '#0a7d5a', '#5a2bd6', '#0e7f9c'];
let adMats;
function billboard(c, f, side, off, w, y, x, z) {
  const { r, night, group } = c;
  adMats ??= ADS.map((t, i) => signTexture(t, { bg: ADBG[i], w: 512, h: 256, border: false }));
  const k = Math.floor(r() * ADS.length);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), night ? new THREE.MeshBasicMaterial({ map: adMats[k], color: new THREE.Color(1.7, 1.7, 1.7) }) : new THREE.MeshStandardMaterial({ map: adMats[k], roughness: 0.5 }));
  const toRoad = w / 2 + 0.45;
  m.position.set(x - f.lx * side * toRoad, y + 6, z - f.lz * side * toRoad);
  m.rotation.y = Math.atan2(-f.lx * side, -f.lz * side); // turned to face the road
  group.add(m);
}

// --- Street furniture ---------------------------------------------------------------------------------------------

function streetFurniture(c) {
  const { track, group, night, theme, r } = c, glow = glowTexture();
  const metal = new THREE.MeshStandardMaterial({ color: theme === 'city' ? 0x3a3f46 : 0x6c7278, metalness: 0.7, roughness: 0.45 });
  const every = theme === 'city' ? 11 : 16;
  const lit = night || theme === 'city' || theme === 'coast' || theme === 'canyon' || theme === 'mountain';
  const lamps = (c.lamps = []);
  const pole = mergeGeometries([
    new THREE.CylinderGeometry(0.07, 0.13, 8.4, 8).translate(0, 4.2, 0),
    new THREE.CylinderGeometry(0.05, 0.06, 2.9, 6).rotateZ(Math.PI / 2 - 0.12).translate(-1.4, 8.5, 0),
    new THREE.BoxGeometry(1.0, 0.13, 0.32).translate(-2.8, 8.62, 0),
  ].map(plain));
  if (lit) {
    const spots = [];
    for (let i = 4; i < track.n; i += every) {
      if (track.inTunnel[track.i(i)] || track.inTunnel[track.i(i + 3)] || track.inTunnel[track.i(i - 3)]) continue;
      const side = theme === 'city' ? 0 : (Math.floor(i / every) % 2 ? 1 : -1);
      for (const s of side ? [side] : [1, -1]) spots.push([i, s]);
    }
    const bySector = new Map();
    for (const sp of spots) { const k = c.sector(sp[0]); if (!bySector.has(k)) bySector.set(k, []); bySector.get(k).push(sp); }
    const headMat = new THREE.MeshBasicMaterial({ color: night ? new THREE.Color(0xffd9a0).multiplyScalar(4) : new THREE.Color(0xd8dadd) });
    const headGeo = new THREE.PlaneGeometry(0.86, 0.26).rotateX(Math.PI / 2).translate(-2.8, 8.54, 0);
    const poolMat = new THREE.MeshBasicMaterial({ map: glowTexture([[0, 0.8], [0.4, 0.45], [0.75, 0.12], [1, 0]]), color: 0xffb765, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    const poolGeo = new THREE.PlaneGeometry(17, 23).rotateX(-Math.PI / 2);
    const halo = [];
    for (const list of bySector.values()) {
      const im = new THREE.InstancedMesh(pole, metal, list.length), hd = new THREE.InstancedMesh(headGeo, headMat, list.length);
      const pools = night ? new THREE.InstancedMesh(poolGeo, poolMat, list.length) : null;
      list.forEach(([i, s], k) => {
        const f = track.point(i * track.step, s * (WALL_LAT + 0.62)), yaw = f.yaw + (s > 0 ? 0 : Math.PI);
        const y = theme === 'city' ? f.py + 0.7 : f.py - 0.9;
        M.compose(P.set(f.px, y, f.pz), Q.setFromAxisAngle(UP, yaw), S.set(1, 1, 1));
        im.setMatrixAt(k, M); hd.setMatrixAt(k, M);
        const hx = f.px - f.lx * s * 2.8, hz = f.pz - f.lz * s * 2.8;
        lamps.push({ s: i * track.step, x: hx, y: y + 8.4, z: hz });
        if (night) {
          halo.push(hx, y + 8.45, hz);
          const g = track.point(i * track.step, s * 4.1);
          Q.setFromEuler(new THREE.Euler(-Math.atan(g.slope), g.yaw, Math.atan(-g.bank), 'YXZ'));
          pools.setMatrixAt(k, M.compose(P.set(g.px, g.py + 0.09, g.pz), Q, S.set(1, 1, 1)));
        }
      });
      for (const m of [im, hd, pools]) if (m) { m.computeBoundingSphere(); group.add(m); }
      im.castShadow = true;
    }
    if (halo.length) {
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(halo, 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: glow, color: 0xffc98a, size: 5.5, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
      pts.frustumCulled = false;
      group.add(pts);
    }
  }
  gantry(c, 0, signTexture(['ZOHRAN RACING'], { bg: '#c4060e', border: false, h: 160 }), 1.9);
  const n = track.n, label = { city: 'DOWNTOWN  2 km', mountain: 'SUMMIT TUNNEL', coast: 'AZURE BAY', canyon: 'CANYON EXIT 7' }[theme];
  for (const [k, p] of [0.16, 0.5, 0.82].entries()) {
    let i = Math.round(p * n);
    while (track.inTunnel[track.i(i)] || track.inTunnel[track.i(i + 8)] || track.inTunnel[track.i(i - 8)]) i += 6;
    gantry(c, track.i(i), signTexture([[label, 'KEEP RIGHT', 'CENTRE  4 km'][k]], { bg: theme === 'city' ? '#0b4f8a' : '#0b5a3c', h: 200 }), 1.7);
  }
  // Red chevron boards on the outside of real corners.
  const chev = [];
  for (let i = 0; i < n; i += 5) if (Math.abs(track.curv[i]) > 1 / 135 && !track.inTunnel[i]) chev.push(i);
  if (chev.length) {
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.9, 0.95), new THREE.MeshStandardMaterial({ map: chevronTexture(), side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: chevronTexture(), emissiveIntensity: night ? 0.55 : 0.12, roughness: 0.6 }), chev.length);
    chev.forEach((i, k) => {
      const left = track.curv[i] > 0, f = track.point(i * track.step, (left ? -1 : 1) * (WALL_LAT + 0.5));
      // Mirrored for left-hand bends so that the arrows always point round the corner.
      im.setMatrixAt(k, M.compose(P.set(f.px, f.py + 1.75, f.pz), Q.setFromAxisAngle(UP, f.yaw + Math.PI + (left ? 0.5 : -0.5)), S.set(left ? -1 : 1, 1, 1)));
    });
    im.computeBoundingSphere();
    group.add(im);
  }
}

function gantry(c, i, map, h) {
  const { track, group, night } = c, f = track.point(i * track.step, 0), W = WALL_LAT + 0.9;
  const metal = new THREE.MeshStandardMaterial({ color: 0x8d949b, metalness: 0.8, roughness: 0.4 }), parts = [];
  for (const s of [1, -1]) parts.push(new THREE.BoxGeometry(0.42, 9, 0.42).translate(s * W, 3.2, 0), new THREE.BoxGeometry(0.9, 0.7, 0.9).translate(s * W, 0.2, 0));
  for (const [y, z] of [[7.4, 0.35], [7.4, -0.35], [6.2, 0.35], [6.2, -0.35]]) parts.push(new THREE.BoxGeometry(W * 2, 0.13, 0.13).translate(0, y, z));
  for (let k = -9; k < 9; k++) parts.push(new THREE.BoxGeometry(0.07, 1.6, 0.07).rotateZ(k % 2 ? 0.7 : -0.7).translate(k * 0.9 + 0.45, 6.8, 0.35));
  const g = new THREE.Group();
  const frame = new THREE.Mesh(mergeGeometries(parts.map(plain)), metal);
  frame.castShadow = true;
  const sign = new THREE.Mesh(new THREE.BoxGeometry(11, h + 0.35, 0.16), [0, 1, 2, 3, 4, 5].map((k) => k === 5 ? new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: night ? 0.9 : 0.12, roughness: 0.6 }) : metal));
  sign.position.set(0, 6.9, -0.52);
  g.add(frame, sign);
  g.position.set(f.x, f.y, f.z);
  g.rotation.y = f.yaw;
  group.add(g);
}
