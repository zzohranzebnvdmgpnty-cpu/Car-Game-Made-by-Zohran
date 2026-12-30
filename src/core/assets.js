import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// Loads and caches every binary asset. A failed request is retried, then reported: nothing is silently replaced.
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// Decode embedded textures through <img>: works under strict content policies and on every iOS version.
gltf.register((parser) => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'img-textures' }; });
const tex = new THREE.TextureLoader();
const cache = new Map();

async function retry(fn, label) {
  let err;
  for (let i = 0; i < 3; i++) {
    try { return await fn(); } catch (e) { err = e; await new Promise((r) => setTimeout(r, 400 * (i + 1))); }
  }
  cache.delete(label);
  throw new Error(`Could not load ${label}: ${err?.message || err}`);
}

const once = (key, fn) => {
  if (!cache.has(key)) cache.set(key, retry(fn, key));
  return cache.get(key);
};

export const loadModel = (path) => once(path, () => gltf.loadAsync(path));
export const loadCar = (id, lod = false) => loadModel(`assets/cars/${id}${lod ? '_lod' : ''}.glb`);
export const loadTexture = (path, { srgb = true, repeat = true } = {}) => once(path, async () => {
  const t = await tex.loadAsync(path);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
});
export const loadBytes = (path) => once(path, async () => {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.arrayBuffer();
});

/** Runs loader promises while reporting progress 0..1. */
export async function loadAll(jobs, onProgress) {
  let done = 0;
  return Promise.all(jobs.map((j) => j.then((v) => { onProgress?.(++done / jobs.length); return v; })));
}
