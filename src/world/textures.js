import * as THREE from 'three';
import { rng, noise2 } from '../core/random.js';

// Procedural surface textures drawn once to canvases (road, facades, tunnel tiles, signs, normals).

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export function toTexture(c, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

/** One 12 m stretch of four-lane road, plus a matching roughness map. */
export function roadTextures({ night }) {
  const W = 1024, H = 1024, [c, g] = canvas(W, H), [rc, rg] = canvas(256, 256), r = rng(7);
  const im = g.createImageData(W, H), d = im.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const lane = ((x / W) * 15.2 - 0.6) / 3.5, inLane = lane - Math.floor(lane);
    const wear = Math.exp(-(((inLane - 0.24) / 0.1) ** 2)) + Math.exp(-(((inLane - 0.76) / 0.1) ** 2));
    const big = (Math.sin((y / H) * 6.283) * noise2(x / 90, 3) + noise2(x / 60, 40 + Math.abs(y - H / 2) / 60)) * 9;
    const v = (night ? 46 : 74) + (r() - 0.5) * 30 + big - wear * 9;
    const i = (y * W + x) * 4;
    d[i] = v; d[i + 1] = v * 1.005; d[i + 2] = v * 1.03; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const px = (m) => (m / 15.2) * W, X = (lat) => W / 2 + px(lat);
  const line = (lat, w, col, dash) => {
    g.fillStyle = col;
    if (dash) g.fillRect(X(lat) - px(w) / 2, 0, px(w), H * 0.4);
    else g.fillRect(X(lat) - px(w) / 2, 0, px(w), H);
  };
  line(-7.05, 0.17, 'rgba(236,238,240,.9)'); line(7.05, 0.17, 'rgba(236,238,240,.9)');
  line(-3.5, 0.15, 'rgba(236,238,240,.88)', true); line(3.5, 0.15, 'rgba(236,238,240,.88)', true);
  line(-0.16, 0.12, 'rgba(240,186,60,.92)'); line(0.16, 0.12, 'rgba(240,186,60,.92)');
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(30,30,32,${r() * 0.35})`; g.fillRect(r() * W, r() * H, 2, 2); } // worn paint
  g.strokeStyle = 'rgba(16,16,18,.55)'; g.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    let x = r() * W, y = r() * H * 0.8;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 9; k++) { x += (r() - 0.5) * 60; y += r() * 26; g.lineTo(x, y); }
    g.stroke();
  }
  const ri = rg.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const n = noise2(x / 26, 5 + Math.sin((y / 256) * 6.283) * 2.2) * 0.6 + noise2(x / 12 + 40, Math.cos((y / 256) * 6.283) * 4 + 9) * 0.4;
    const v = night ? 70 + 150 * n : 205 + 50 * (n - 0.5);
    const i = (y * 256 + x) * 4;
    ri.data[i] = 0; ri.data[i + 1] = v; ri.data[i + 2] = 0; ri.data[i + 3] = 255;
  }
  rg.putImageData(ri, 0, 0);
  return { map: toTexture(c, { aniso: 16 }), roughnessMap: toTexture(rc, { srgb: false }) };
}

export function noiseNormal(size = 256, scale = 24, strength = 2.2) {
  const [c, g] = canvas(size, size), h = new Float32Array(size * size), P = 6.28318 / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { // sampled on a torus so that it tiles
    const a = Math.cos(x * P), b = Math.sin(x * P), e = Math.cos(y * P), f = Math.sin(y * P), k = size / scale / 6.28318;
    h[y * size + x] = noise2(a * k * 3 + e * 2.1 + 20, b * k * 3 + f * 2.1 + 20) * 0.5 + noise2(e * k * 3 + b * 1.7 + 50, f * k * 3 + a * 1.7 + 70) * 0.5;
  }
  const im = g.createImageData(size, size), at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const n = new THREE.Vector3((at(x - 1, y) - at(x + 1, y)) * strength * 4, (at(x, y - 1) - at(x, y + 1)) * strength * 4, 1).normalize(), i = (y * size + x) * 4;
    im.data[i] = n.x * 127 + 128; im.data[i + 1] = n.y * 127 + 128; im.data[i + 2] = n.z * 127 + 128; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return toTexture(c, { srgb: false });
}

/** Fine stone grain for asphalt. */
export function grainNormal(size = 256) {
  const [c, g] = canvas(size, size), r = rng(5), h = Float32Array.from({ length: size * size }, () => r()), im = g.createImageData(size, size);
  const raw = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  const at = (x, y) => raw(x, y) * 0.5 + (raw(x + 1, y) + raw(x - 1, y) + raw(x, y + 1) + raw(x, y - 1)) * 0.125;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const n = new THREE.Vector3((at(x - 1, y) - at(x + 1, y)) * 1.6, (at(x, y - 1) - at(x, y + 1)) * 1.6, 1).normalize(), i = (y * size + x) * 4;
    im.data[i] = n.x * 127 + 128; im.data[i + 1] = n.y * 127 + 128; im.data[i + 2] = n.z * 127 + 128; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return toTexture(c, { srgb: false });
}

/** Building facade: 8 bays by 8 floors. style: glass | office | brick */
export function facadeTextures(style, seed) {
  const S = 512, [c, g] = canvas(S, S), [ec, eg] = canvas(S, S), [mc, mg] = canvas(S, S), r = rng(seed), cell = S / 8;
  const wall = { glass: '#5b6b7a', office: '#b9b3a7', brick: '#8d6a56' }[style];
  g.fillStyle = wall; g.fillRect(0, 0, S, S);
  eg.fillStyle = '#000'; eg.fillRect(0, 0, S, S);
  mg.fillStyle = 'rgb(0,210,0)'; mg.fillRect(0, 0, S, S);
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.08})`; g.fillRect(r() * S, r() * S, 3, 3); }
  const warm = ['#ffd9a0', '#ffe9c8', '#cfe3ff', '#ffc77a'];
  for (let y = 0; y < 8; y++) {
    const floorLit = r() < 0.3;
    for (let x = 0; x < 8; x++) {
      const m = { glass: [2, 5], office: [12, 14], brick: [17, 12] }[style];
      const X = x * cell + m[0], Y = y * cell + m[1], w = cell - m[0] * 2, h = cell - m[1] * 2;
      const t = r(), gr = g.createLinearGradient(X, Y, X + w * 0.4, Y + h);
      const base = style === 'glass' ? [46, 74, 98] : [32, 42, 54];
      gr.addColorStop(0, `rgb(${base.map((v) => v + t * 34 + 26).join()})`);
      gr.addColorStop(1, `rgb(${base.map((v) => v + t * 18).join()})`);
      g.fillStyle = gr; g.fillRect(X, Y, w, h);
      if (style !== 'glass') { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(X, Y, w, 4); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(X - 2, Y + h, w + 4, 4); }
      else { g.fillStyle = 'rgba(20,28,36,.8)'; g.fillRect(X + w / 2 - 1, Y, 2, h); }
      mg.fillStyle = 'rgb(0,26,150)'; mg.fillRect(X, Y, w, h);
      if (r() < (floorLit ? 0.85 : 0.26)) {
        eg.globalAlpha = 0.35 + r() * 0.65; eg.fillStyle = warm[(r() * 4) | 0]; eg.fillRect(X, Y, w, h);
        eg.globalAlpha = 0.35; eg.fillStyle = '#000'; if (r() < 0.6) eg.fillRect(X, Y, w * r(), h);
        eg.globalAlpha = 1;
      }
    }
  }
  return { map: toTexture(c, { aniso: 4 }), emissiveMap: toTexture(ec, { aniso: 4 }), surfaceMap: toTexture(mc, { srgb: false, aniso: 2 }) };
}

export function tunnelTexture() {
  const [c, g] = canvas(512, 512), r = rng(3);
  g.fillStyle = '#8f9290'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { const v = 150 + r() * 34; g.fillStyle = `rgb(${v},${v + 2},${v - 2})`; g.fillRect(i * 32 + 1, j * 32 + 1, 30, 30); }
  g.fillStyle = 'rgba(30,32,34,.5)'; g.fillRect(0, 0, 8, 512);
  for (let i = 0; i < 26; i++) { const x = r() * 512, h = 60 + r() * 260, gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(40,36,30,.35)'); gr.addColorStop(1, 'rgba(40,36,30,0)'); g.fillStyle = gr; g.fillRect(x, 0, 4 + r() * 16, h); }
  return toTexture(c);
}

export function signTexture(lines, { bg = '#0b5a3c', fg = '#fff', w = 1024, h = 256, border = true, font = 'italic 700' } = {}) {
  const [c, g] = canvas(w, h);
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  if (border) { g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(14, 14, w - 28, h - 28); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((t, i) => { const size = (h * 0.62) / lines.length; g.font = `${font} ${size}px "Barlow Condensed", "Avenir Next Condensed", sans-serif`; g.fillText(t, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.06, w - 60); });
  return toTexture(c, { repeat: false });
}

export function chevronTexture() {
  const [c, g] = canvas(256, 128);
  g.fillStyle = '#e9ebee'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#d3131f';
  for (let i = 0; i < 2; i++) { const x = 24 + i * 116; g.beginPath(); g.moveTo(x, 8); g.lineTo(x + 44, 8); g.lineTo(x + 92, 64); g.lineTo(x + 44, 120); g.lineTo(x, 120); g.lineTo(x + 48, 64); g.fill(); }
  return toTexture(c, { repeat: false });
}

export function checkerTexture() {
  const [c, g] = canvas(256, 64);
  for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#f2f2f2' : '#111'; g.fillRect(i * 16, j * 16, 16, 16); }
  return toTexture(c, { repeat: false });
}

export function glowTexture(stops = [[0, 1], [0.12, 0.7], [0.35, 0.22], [0.7, 0.04], [1, 0]]) {
  const [c, g] = canvas(128, 128), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, a]) => r.addColorStop(o, `rgba(255,255,255,${a})`));
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return toTexture(c, { repeat: false });
}

/** Ground seen from the elevated highway: streets, plazas and parks. */
export function cityGroundTexture(night) {
  const [c, g] = canvas(1024, 1024), r = rng(11);
  g.fillStyle = night ? '#1b1d22' : '#8a8c8b'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = i * 256 + 26, y = j * 256 + 26, k = r();
    g.fillStyle = k < 0.3 ? (night ? '#16231a' : '#5f7a49') : (night ? '#24262b' : ['#a6a49d', '#9a9994', '#b0aca2'][(r() * 3) | 0]);
    g.fillRect(x, y, 204, 204);
    for (let n = 0; n < 60; n++) { g.fillStyle = `rgba(${k < 0.3 ? '30,60,24' : '60,60,60'},${r() * 0.35})`; const s = 6 + r() * 22; g.fillRect(x + r() * 180, y + r() * 180, s, s); }
  }
  g.fillStyle = night ? '#3a3b3f' : '#dcdcd6';
  for (let i = 0; i < 4; i++) for (let k = 0; k < 1024; k += 28) { g.fillRect(i * 256 - 1, k, 3, 14); g.fillRect(k, i * 256 - 1, 14, 3); }
  return toTexture(c, { aniso: 8 });
}
