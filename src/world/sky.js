import * as THREE from 'three';
import { loadTexture } from '../core/assets.js';

// Panoramic sky dome that follows the camera, sun placement read from the panorama, and reflection maps.

const VERT = 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.); gl_Position = p.xyww; }';
const FRAG = `
uniform sampler2D map; uniform vec3 gain; uniform vec3 fogColor; uniform float night; varying vec3 vDir;
float h31(vec3 p){ p = fract(p*.1031); p += dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
void main(){
  vec3 d = normalize(vDir);
  float el = clamp(asin(d.y)/1.5708, 0.002, .998);
  vec2 uv = vec2(atan(d.x,d.z)/6.28319+.5, el);
  vec3 c = textureGrad(map, uv, vec2(.0004,0.), vec2(0.,.0009)).rgb * gain;
  if(night>.5){
    vec3 q = d*190.; vec3 cell = floor(q); float s = h31(cell);
    float st = step(.9965,s) * smoothstep(.5,.1,length(fract(q)-.5));
    c += st * vec3(.8,.9,1.) * smoothstep(.05,.4,d.y) * fract(s*991.);
    c += vec3(.10,.055,.045) * exp(-max(d.y,0.)*7.);
  }
  c = mix(fogColor, c, smoothstep(-.005, .11, d.y));
  gl_FragColor = vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const analysed = new Map();
function analyse(texture, key) { // brightest spot = sun; average of the lowest rows = horizon colour
  if (analysed.has(key)) return analysed.get(key);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(texture.image, 0, 0, 256, 64);
  const d = g.getImageData(0, 0, 256, 64).data;
  let sx = 0, sy = 0, w = 0; const hz = [0, 0, 0];
  for (let y = 0; y < 64; y++) for (let x = 0; x < 256; x++) {
    const i = (y * 256 + x) * 4, l = d[i] + d[i + 1] + d[i + 2];
    if (l > 735) { sx += x; sy += y; w++; }
    if (y > 52 && y < 62) for (let k = 0; k < 3; k++) hz[k] += d[i + k] / (9 * 256);
  }
  const u = w ? sx / w / 256 : 0.5, el = w ? 1 - sy / w / 64 : 0.4;
  const out = { azimuth: (u - 0.5) * 2 * Math.PI, elevation: el * Math.PI / 2, horizon: new THREE.Color().setRGB(hz[0] / 255, hz[1] / 255, hz[2] / 255, THREE.SRGBColorSpace) };
  analysed.set(key, out);
  return out;
}

export async function createSky(renderer, time) {
  const map = await loadTexture(`assets/sky/${time.sky}.webp`, { repeat: false });
  map.wrapS = THREE.RepeatWrapping;
  const info = analyse(map, time.sky);
  const gain = new THREE.Vector3(...time.skyGain);
  const fog = info.horizon.clone().multiply(new THREE.Color(...time.skyGain));
  if (time.night) fog.add(new THREE.Color(0.02, 0.013, 0.014));
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { map: { value: map }, gain: { value: gain }, fogColor: { value: fog }, night: { value: time.night ? 1 : 0 } },
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), mat);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  const el = time.sunHeight ?? Math.max(0.35, info.elevation);
  const sunDir = new THREE.Vector3(Math.sin(info.azimuth) * Math.cos(el), Math.sin(el), Math.cos(info.azimuth) * Math.cos(el));

  const pm = new THREE.PMREMGenerator(renderer);
  const strip = (group, x, y, z, w, d, color, k) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) }));
    m.position.set(x, y, z);
    group.add(m);
  };
  const outdoor = new THREE.Scene();
  outdoor.add(new THREE.Mesh(dome.geometry, mat.clone()));
  outdoor.children[0].material.uniforms.map.value = map;
  outdoor.add(new THREE.Mesh(new THREE.CircleGeometry(90, 32).rotateX(-Math.PI / 2).translate(0, -1.5, 0), new THREE.MeshBasicMaterial({ color: fog.clone().multiplyScalar(time.night ? 0.5 : 0.3) })));
  if (time.night) for (let i = -3; i <= 3; i++) { strip(outdoor, 9, 9, i * 14, 1.2, 6, 0xffc98a, 14); strip(outdoor, -9, 9, i * 14, 1.2, 6, 0xffc98a, 14); strip(outdoor, i * 16, 3, 40, 6, 1, i % 2 ? 0xff3ea5 : 0x35c9ff, 4); strip(outdoor, i * 16, 3, -40, 6, 1, i % 2 ? 0x35c9ff : 0xff3ea5, 4); }
  const tunnel = new THREE.Scene();
  tunnel.background = new THREE.Color(0x1b1a18);
  for (let i = -5; i <= 5; i++) { strip(tunnel, 4, 6, i * 9, 0.7, 5, 0xffb765, 16); strip(tunnel, -4, 6, i * 9, 0.7, 5, 0xffb765, 16); }
  const env = pm.fromScene(outdoor, 0.01, 0.1, 200);
  const tunnelEnv = pm.fromScene(tunnel, 0.02, 0.1, 200);
  pm.dispose();
  for (const s of [outdoor, tunnel]) s.children.forEach((m) => { if (m.geometry !== dome.geometry) m.geometry.dispose(); m.material.dispose(); });
  return { dome, sunDir, fog, env: env.texture, tunnelEnv: tunnelEnv.texture, dispose() { env.dispose(); tunnelEnv.dispose(); mat.dispose(); dome.geometry.dispose(); } };
}
