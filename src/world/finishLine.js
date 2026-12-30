import * as THREE from 'three';
import { HALF_WIDTH, WALL_LAT } from './track.js';
import { toTexture, checkerTexture } from './textures.js';

// The arch over the start, finish and checkpoints: chequered tarmac, wrapped pillars, a lit header and waving flags.
const STYLE = {
  START: { bg: '#c4060e', fg: '#fff' }, 'ZOHRAN RACING': { bg: '#c4060e', fg: '#fff' }, FINISH: { bg: '#f4f5f7', fg: '#0b0d10' }, CHECKPOINT: { bg: '#0a86b8', fg: '#fff' },
};

// Big letters between two chequered ends, readable from a few hundred metres.
function board(text, { bg, fg }) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 2048; c.height = 200;
  g.fillStyle = bg; g.fillRect(0, 0, 2048, 200);
  if (text !== 'CHECKPOINT') for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) for (const x of [0, 1648]) { g.fillStyle = (i + j) % 2 ? '#f2f2f2' : '#111'; g.fillRect(x + i * 50, j * 50, 50, 50); }
  g.fillStyle = fg; g.font = 'italic 800 190px "Barlow Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  if ('letterSpacing' in g) g.letterSpacing = '14px';
  g.fillText(text, 1024, 110, 1200);
  return toTexture(c, { repeat: false });
}

export class RaceArch {
  constructor(track, s, label, night) {
    this.group = new THREE.Group(); this.night = night; this.s = s; this.flags = []; this.signs = {};
    const f = track.point(s, 0), W = WALL_LAT + 1, check = checkerTexture();
    this.group.position.set(f.x, f.y, f.z); this.group.rotation.y = f.yaw;
    check.wrapS = check.wrapT = THREE.RepeatWrapping;
    const add = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); this.group.add(o); return o; };
    const lit = (o) => new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide, ...o, ...(o.map ? { emissive: 0xffffff, emissiveMap: o.map, emissiveIntensity: night ? 0.75 : 0.15 } : {}) });
    const cp = label === 'CHECKPOINT', chequer = lit({ map: check });
    const paint = add(new THREE.PlaneGeometry(HALF_WIDTH * 2, cp ? 0.9 : 4).rotateX(-Math.PI / 2), cp ? new THREE.MeshBasicMaterial({ color: 0x35d3ff, polygonOffset: true, polygonOffsetFactor: -3 }) : new THREE.MeshStandardMaterial({ map: check, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3 }), 0, 0.07, 0);
    paint.receiveShadow = true;
    const i = track.i(Math.floor(s / track.step));
    if ([-3, 0, 3].some((k) => track.inTunnel[track.i(i + k)])) return; // no room for an arch: the painted line has to do
    const dark = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.45, metalness: 0.6 });
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(cp ? 0x35d3ff : 0xffffff).multiplyScalar(night ? 2.4 : 1.2) });
    for (const x of [W, -W]) {
      add(new THREE.BoxGeometry(1.1, 10.2, 1.1), dark, x, 3.3, 0).castShadow = true;
      const panel = new THREE.PlaneGeometry(0.95, 3.8); // chequers turned upright so the squares stay square
      const uv = panel.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getY(k), uv.getX(k));
      add(panel, cp ? glow : chequer, x, 3, -0.57).rotation.y = Math.PI;
      add(new THREE.BoxGeometry(0.1, 7.4, 0.1), glow, x - Math.sign(x) * 0.6, 4, -0.5);
    }
    add(new THREE.BoxGeometry(W * 2 + 1.1, 2.3, 1.1), dark, 0, 7.6, 0).castShadow = true;
    if (!cp) for (const [y, z, r] of [[6.3, -0.57, Math.PI], [8.9, -0.57, Math.PI]]) add(new THREE.PlaneGeometry(W * 2 + 1.1, 0.42), chequer, 0, y, z).rotation.y = r;
    this.board = add(new THREE.PlaneGeometry(W * 2 + 1.1, 2.2), lit({}), 0, 7.6, -0.58); this.board.rotation.y = Math.PI;
    this.lit = lit;
    if (!cp) for (const x of [W, W - 1.8, -W + 1.8, -W]) {
      add(new THREE.CylinderGeometry(0.04, 0.05, 3, 6), dark, x, 10.2, 0);
      const g = new THREE.PlaneGeometry(1.7, 1.05, 8, 1).translate(0.85, 0, 0), m = add(g, chequer, x, 11.1, 0);
      this.flags.push({ m, base: g.attributes.position.array.slice() });
    }
    this.label(label);
  }

  label(text) {
    if (!this.board || this.text === text) return;
    this.text = text;
    const st = STYLE[text];
    this.board.material = this.signs[text] ??= this.lit({ map: board(text, st) });
  }

  update(t, car) {
    const d = Math.hypot(car.x - this.group.position.x, car.z - this.group.position.z);
    this.group.visible = d < 420;
    if (d > 160) return; // flags are too small to see moving
    for (const [k, { m, base }] of this.flags.entries()) {
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) p.array[i * 3 + 2] = Math.sin(t * 7 + base[i * 3] * 3.4 + k) * 0.17 * base[i * 3];
      p.needsUpdate = true;
    }
  }
  dispose() { Object.values(this.signs).forEach((m) => { m.map.dispose(); m.dispose(); }); }
}
