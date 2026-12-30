import * as THREE from 'three';
import { HALF_WIDTH, WALL_LAT } from './track.js';
import { roadTextures, tunnelTexture, checkerTexture, grainNormal, signTexture } from './textures.js';
import { loadTexture } from '../core/assets.js';

// Builds everything that is extruded along the circuit: asphalt, verges, barriers, decks and tunnels.

const CHUNK = 48; // samples per mesh, so that off-screen road is culled

/**
 * Sweeps a cross-section along the lap. profile: [[lat, height, u], ...] left to right as seen from outside.
 * Consecutive points form a face; vScale = metres per texture repeat.
 */
export function sweep(track, profile, { from = 0, to = track.n, vScale = 12, follow = true, flat = false } = {}) {
  const geos = [];
  const P = profile.length, faces = flat ? (P - 1) : 0;
  for (let a = from; a < to; a += CHUNK) {
    const b = Math.min(to, a + CHUNK), rows = b - a + 1;
    const pts = [];
    for (let r = 0; r < rows; r++) {
      const i = track.i(a + r), lx = Math.cos(track.yaw[i]), lz = -Math.sin(track.yaw[i]);
      for (const [lat, h] of profile) pts.push(track.x[i] + lx * lat, (typeof h === 'function' ? h(i) : track.y[i] - (follow ? lat * track.bank[i] : 0) + h), track.z[i] + lz * lat);
    }
    const pos = [], uv = [], idx = [];
    const V = (a * track.step) / vScale;
    if (!flat) {
      for (let r = 0; r < rows; r++) for (let k = 0; k < P; k++) { const o = (r * P + k) * 3; pos.push(pts[o], pts[o + 1], pts[o + 2]); uv.push(profile[k][2] ?? k / (P - 1), V + (r * track.step) / vScale); }
      for (let r = 0; r < rows - 1; r++) for (let k = 0; k < P - 1; k++) { const q = r * P + k; idx.push(q, q + P, q + 1, q + 1, q + P, q + P + 1); }
    } else { // hard edges: every face gets its own vertices
      for (let k = 0; k < faces; k++) {
        const base = pos.length / 3;
        for (let r = 0; r < rows; r++) for (const e of [0, 1]) { const o = (r * P + k + e) * 3; pos.push(pts[o], pts[o + 1], pts[o + 2]); uv.push(profile[k + e][2] ?? 0, V + (r * track.step) / vScale); }
        for (let r = 0; r < rows - 1; r++) { const q = base + r * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    geos.push(g);
  }
  return geos;
}

export function addMeshes(group, geos, mat, { cast = false, receive = true } = {}) {
  for (const g of geos) {
    const m = new THREE.Mesh(g, mat);
    m.castShadow = cast; m.receiveShadow = receive;
    m.matrixAutoUpdate = false;
    group.add(m);
  }
}

const mirror = (profile) => profile.map(([l, h, u]) => [-l, h, u]).reverse();

/** Ranges of the lap outside tunnels. */
export function openRanges(track) {
  const out = [];
  let a = 0;
  for (const t of track.tunnels) { out.push([a, t.from]); a = t.to; }
  out.push([a, track.n]);
  return out;
}

export async function buildRoad(track, { night, theme }) {
  const group = new THREE.Group();
  const { map, roughnessMap } = roadTextures({ night });
  roughnessMap.repeat.set(2, 0.4);
  const normalMap = grainNormal();
  normalMap.repeat.set(7, 5.5);
  const road = new THREE.MeshStandardMaterial({ map, roughnessMap, roughness: 1, metalness: 0, normalMap, normalScale: new THREE.Vector2(0.45, 0.45), envMapIntensity: night ? 1.5 : 0.5 });
  // Left to right across the road; u runs right-to-left so that the texture reads correctly.
  const H = HALF_WIDTH;
  addMeshes(group, sweep(track, [[H, 0, 1], [H / 2, 0.03, 0.75], [0, 0.05, 0.5], [-H / 2, 0.03, 0.25], [-H, 0, 0]].reverse()), road);

  const concreteMap = await loadTexture('assets/tex/concrete.webp');
  const concrete = new THREE.MeshStandardMaterial({ map: concreteMap, color: night ? 0x8d9096 : 0xc9c7c0, roughness: 0.9 });
  const W = WALL_LAT;
  const ranges = openRanges(track);

  if (theme === 'city') {
    // Jersey barriers, bridge deck and glowing kerb strip.
    const wall = [[H, 0, -0.1], [W, 0, 0], [W + 0.08, 0.28, 0.12], [W + 0.22, 0.95, 0.4], [W + 0.42, 0.95, 0.5], [W + 0.5, -1.5, 1.2], [0, -1.7, 3.5]];
    for (const [a, b] of ranges) {
      addMeshes(group, sweep(track, wall, { from: a, to: b, vScale: 4, flat: true }), concrete, { cast: true });
      addMeshes(group, sweep(track, mirror(wall), { from: a, to: b, vScale: 4, flat: true }), concrete, { cast: true });
      if (night) for (const side of [1, -1]) {
        const strip = [[W + 0.12, 0.62], [W + 0.17, 0.72]];
        const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(side > 0 ? 0x27c7ff : 0xff2f9a).multiplyScalar(2.4), side: THREE.DoubleSide });
        addMeshes(group, sweep(track, side > 0 ? strip : mirror(strip), { from: a, to: b }), mat, { receive: false });
      }
    }
  } else {
    // Steel W-beam guard rail on both sides.
    const steel = new THREE.MeshStandardMaterial({ color: 0xb8bec4, metalness: 0.85, roughness: 0.38, side: THREE.DoubleSide });
    const rail = [[W, 0.42], [W + 0.09, 0.48], [W + 0.09, 0.55], [W, 0.6], [W, 0.64], [W + 0.09, 0.69], [W + 0.09, 0.76], [W, 0.82]];
    for (const [a, b] of ranges) {
      addMeshes(group, sweep(track, rail, { from: a, to: b, vScale: 3 }), steel, { cast: true });
      addMeshes(group, sweep(track, mirror(rail), { from: a, to: b, vScale: 3 }), steel, { cast: true });
    }
    const posts = [];
    for (const [a, b] of ranges) for (let i = a; i < b; i += 1) posts.push(i);
    const post = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 1.1, 0.16), new THREE.MeshStandardMaterial({ color: 0x7f868c, metalness: 0.7, roughness: 0.5 }), posts.length * 2);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
    posts.forEach((i, k) => [1, -1].forEach((side, e) => {
      const lat = side * (W + 0.17), f = track.point(i * track.step, lat);
      post.setMatrixAt(k * 2 + e, m.compose(v.set(f.px, f.py + 0.25, f.pz), q.setFromAxisAngle(up, f.yaw), one));
    }));
    post.frustumCulled = false;
    group.add(post);
  }

  // Start / finish line.
  const f = track.point(0, 0);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(H * 2, 3.4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: checkerTexture(), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }));
  line.position.set(f.x, f.y + 0.065, f.z);
  line.rotation.y = f.yaw;
  line.receiveShadow = true;
  group.add(line);

  const face = theme === 'city' ? concrete : new THREE.MeshStandardMaterial({ map: await loadTexture(`assets/tex/${theme === 'mountain' ? 'rockgray' : 'rock'}.webp`), color: theme === 'mountain' ? 0xd0d0cc : 0xe0a27a, roughness: 1 });
  buildTunnels(track, group, concrete, theme, face);
  return { group, road };
}

function buildTunnels(track, group, concrete, theme, face) {
  if (!track.tunnels.length) return;
  const tile = new THREE.MeshStandardMaterial({ map: tunnelTexture(), roughness: 0.55, color: 0xb4b2ae, emissive: 0xffd2a0, emissiveIntensity: 0.12, side: THREE.DoubleSide });
  tile.emissiveMap = tile.map;
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc37a).multiplyScalar(3.2), side: THREE.DoubleSide });
  const kerb = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe9f3ff).multiplyScalar(0.9), side: THREE.DoubleSide });
  const W = WALL_LAT, arch = [];
  for (let k = 0; k <= 14; k++) { const a = (k / 14) * Math.PI; arch.push([Math.cos(a) * (W + 0.5), 2.2 + Math.sin(a) * 5.2, k / 14 * 3]); }
  const section = [[HALF_WIDTH - 0.05, -0.02, -0.3], [W, 0.02, -0.2], [W + 0.5, 0.35, -0.1], ...arch, [-W - 0.5, 0.35, 3.1], [-W, 0.02, 3.2], [-HALF_WIDTH + 0.05, -0.02, 3.3]];
  for (const t of track.tunnels) {
    addMeshes(group, sweep(track, section, { from: t.from, to: t.to, vScale: 6 }), tile, { cast: true, receive: false });
    for (const side of [1, -1]) {
      const l = [[side * 4.0, 6.72], [side * 3.3, 6.95]];
      for (let i = t.from + 1; i + 2 < t.to; i += 5) addMeshes(group, sweep(track, l, { from: i, to: i + 2 }), lamp, { receive: false });
      const s = [[side * (W + 0.32), 1.05], [side * (W + 0.34), 1.13]];
      addMeshes(group, sweep(track, s, { from: t.from, to: t.to }), kerb, { receive: false });
    }
    portal(track, t.from, group, concrete, 1, theme, face);
    portal(track, t.to, group, concrete, -1, theme, face);
  }
}

function portal(track, i, group, concrete, dir, theme, face) {
  const W = WALL_LAT + 0.5, hw = theme === 'city' ? 15 : 30, top = theme === 'city' ? 10.5 : 17;
  const shape = new THREE.Shape([[-hw, -6], [hw, -6], [hw, top - 5], [hw - 6, top], [-hw + 6, top], [-hw, top - 5]].map((p) => new THREE.Vector2(...p)));
  const hole = new THREE.Path();
  hole.moveTo(W, -6.1 + 0.2); hole.lineTo(W, 2.2);
  hole.absellipse(0, 2.2, W, 5.2, 0, Math.PI, false);
  hole.lineTo(-W, -5.9);
  shape.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1.2, bevelEnabled: true, bevelSize: 0.18, bevelThickness: 0.18, bevelSegments: 2, curveSegments: 20 });
  const uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) / 7, uv.getY(k) / 7);
  const f = track.frame(track.i(i) * track.step), m = new THREE.Mesh(g, face);
  m.position.set(f.x, f.y, f.z);
  m.rotation.y = f.yaw + (dir > 0 ? Math.PI : 0);
  m.castShadow = m.receiveShadow = true;
  group.add(m);
  // Cornice, pilasters and an illuminated name board.
  const out = -dir * 1.55, trim = [];
  const box = (x, y, a, b, c) => { const q = new THREE.BoxGeometry(a, b, c).translate(x, y, 0); trim.push(q); };
  box(0, 9.35, 25, 0.7, 1.1);
  for (const sx of [-12.2, -9.6, 9.6, 12.2]) box(sx, 3.6, 0.9, 11.4, 0.9);
  box(0, 7.7, 25, 3, 0.35); for (const sx of [-10.9, 10.9]) box(sx, 2, 3, 9, 0.35);
  for (const q of trim) { const t = new THREE.Mesh(q, concrete); t.position.set(f.x + Math.sin(f.yaw) * out, f.y, f.z + Math.cos(f.yaw) * out); t.rotation.y = f.yaw; t.castShadow = true; group.add(t); }
  const board = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.1), new THREE.MeshBasicMaterial({ map: signTexture([track.def.name.toUpperCase()], { bg: '#101418', fg: '#ffd9a0', h: 128, border: false }) }));
  board.position.set(f.x + Math.sin(f.yaw) * out * 1.4, f.y + 8.5, f.z + Math.cos(f.yaw) * out * 1.4);
  board.rotation.y = f.yaw + (dir > 0 ? Math.PI : 0);
  group.add(board);
  // Warning stripes round the mouth.
  const ring = new THREE.Mesh(new THREE.TorusGeometry(W + 0.12, 0.16, 8, 32, Math.PI).scale(1, 5.2 / W, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa94a).multiplyScalar(1.6) }));
  ring.position.copy(m.position).add(new THREE.Vector3(0, 2.2, 0));
  ring.rotation.y = f.yaw;
  ring.position.x -= Math.sin(f.yaw) * dir * 1.45; ring.position.z -= Math.cos(f.yaw) * dir * 1.45;
  group.add(ring);
}
