import * as THREE from 'three';
import { store, save } from './core/store.js';
import { GameAudio } from './core/audio.js';
import { loadAll, loadCar } from './core/assets.js';
import { Controls } from './car/controls.js';
import { Hud } from './ui/hud.js';
import { Menu } from './ui/menu.js';
import { Showroom } from './ui/showroom.js';
import { Game } from './game.js';
import { trackById } from './data/tracks.js';
import { CHAPTERS } from './data/career.js';
import { wheelById } from './ui/wheels.js';

// Boot, screen flow and the frame loop.
const $ = (s) => document.querySelector(s);
const TIPS = ['Tap the brake while turning at speed to start a drift.', 'Drifting and near misses refill your nitro.', 'Hold R to reverse, or keep the brake pressed once you have stopped.', 'The camera button cycles chase, far, bonnet and cockpit views.', 'In Safari, tap Share and Add to Home Screen to play full screen.'];
const view = $('#view'), loading = $('#loading');

const renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, powerPreference: 'high-performance', stencil: false });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const audio = new GameAudio(store.settings), hud = new Hud(), controls = new Controls(document, store.settings);
const game = new Game(renderer, { audio, hud, controls }), room = new Showroom(renderer);
let state = 'loading', scale = 1;

function progress(p, text) {
  $('#loadBar').style.transform = `scaleX(${p})`; $('#loadPct').textContent = `${Math.round(p * 100)}%`;
  if (text) $('#loadText').textContent = text;
}
function setLoading(on) { if (on) { $('#loadTip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)]; progress(0, 'Loading'); } loading.hidden = !on; }

// --- Size and adaptive resolution
const cap = () => Math.min(devicePixelRatio || 1, { low: 1.25, medium: 1.75, high: 2 }[store.settings.quality]);
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(cap() * scale); renderer.setSize(w, h, false);
  if (game.world) game.resize(w, h);
}
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250));
let slow = 0, fast = 0;
function adapt(ms) {
  // Lower the render scale when frames run long; climb back only after a sustained smooth stretch.
  if (ms > 21) { slow++; fast = 0; } else { fast++; slow = Math.max(0, slow - 0.5); }
  if (slow > 45 && scale > 0.6) { scale = Math.max(0.6, scale - 0.1); slow = 0; resize(); } else if (fast > 900 && scale < 1) { scale = Math.min(1, scale + 0.05); fast = 0; resize(); }
}

function setSteering() { document.body.dataset.steer = store.settings.steering; document.body.classList.toggle('autogas', store.settings.autoGas); $('#wheel').innerHTML = wheelById(store.settings.wheel).svg; }
async function askTilt() {
  if (await controls.enableTilt()) return true;
  store.settings.steering = 'buttons'; save(); setSteering();
  hud.toast('Tilt is not available here. Using buttons.', 'bad');
  notice(controls.pagePerm ? 'Motion is blocked here. Open the game in Safari to steer by turning the phone.' : 'Tilt steering needs motion access. Buttons are on instead.');
  return false;
}
let noticeT;
function notice(text) { let n = $('#notice'); if (!n) { n = document.createElement('div'); n.id = 'notice'; n.setAttribute('role', 'status'); document.body.append(n); } n.textContent = text; n.classList.add('on'); clearTimeout(noticeT); noticeT = setTimeout(() => n.classList.remove('on'), 3600); }

// --- Screen flow
const menu = new Menu({
  click: () => { audio.unlock(); audio.click(); },
  frame: (n) => ({ home: () => room.frame(0.22, 0.62), garage: () => room.frame(-0.02, null, innerWidth < 900 ? 1.32 : 1.1), setup: () => room.frame(0, null) }[n] || (() => room.frame(0, null)))(),
  carChanged: (id, look) => room.show(id, look).catch(fail),
  lookChanged: (look) => room.setLook(look),
  async settingChanged(k, v) {
    if (k === 'steering') { setSteering(); if (v === 'tilt') await askTilt(); }
    if (k === 'autoGas' || k === 'wheel') setSteering();
    if (k === 'sound' || k === 'volume') audio.setVolume();
    if (k === 'quality') { scale = 1; resize(); }
    if (k === 'assist' && game.car) game.car.assist = v ? 0.35 : 0;
  },
  async start(level) {
    const r = store.race;
    if (store.settings.steering === 'tilt' && !controls.tiltSeen) await askTilt(); // first: iOS only asks straight after a tap
    fullscreen();
    menu.root.hidden = true; document.body.dataset.screen = 'loading'; state = 'loading'; setLoading(true);
    try {
      const ch = level && CHAPTERS[level[0]], lv = ch?.levels[level[1]];
      const cfg = lv ? { ...lv, stars: undefined, career: level, track: ch.track, time: lv.time || trackById(ch.track).time, laps: lv.laps || 1, car: store.car } : null;
      await game.load(cfg || { mode: r.mode, track: r.track, time: r.time || trackById(r.track).time, laps: r.laps, difficulty: r.difficulty, traffic: r.traffic, car: store.car }, progress);
      setLoading(false); race();
      if (store.settings.steering === 'tilt') controls.calibrate();
    } catch (e) { fail(e); }
  },
  resume() { game.pause(false); state = 'race'; wake(); },
  restart() { game.begin(); race(); },
  quit(to) { controls.active = false; hud.el.hud.hidden = true; game.dispose(); state = 'menu'; menu.show(to); },
});
function race() { state = 'race'; controls.active = true; hud.el.hud.hidden = false; document.body.dataset.screen = 'race'; last = 0; wake(); }
function pause() { if (state !== 'race' || game.race.phase === 'done') return; state = 'paused'; game.pause(true); menu.pause(); }
game.onFinish = (r) => { state = 'results'; controls.active = false; hud.el.hud.hidden = true; menu.results(r, game.cfg); };

function fail(e) { console.error(e); setLoading(false); state = 'error'; menu.message('Could not load', 'A game file did not arrive. Check your connection and try again.'); }
async function fullscreen() {
  try { if (!document.fullscreenElement && matchMedia('(pointer: coarse)').matches) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape'); } catch { /* not offered on this device */ }
}
let lock;
async function wake() { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* optional */ } }

$('#btnPause').addEventListener('click', pause);
$('#btnCam').addEventListener('click', () => camera());
$('#btnTiltZero').addEventListener('click', () => { controls.calibrate(); hud.toast('Tilt centred'); });
const camera = () => { if (state === 'race') hud.toast({ chase: 'Chase camera', far: 'Far camera', hood: 'Bonnet camera', cockpit: 'Cockpit camera' }[game.chase.next()]); };
controls.onAction = (a) => { if (a === 'camera') camera(); if (a === 'pause') state === 'paused' ? menu.resume() : pause(); if (a === 'respawn' && state === 'race') game.race.respawn(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else audio.ctx?.resume?.().catch(() => {}); });
['pointerdown', 'touchend', 'keydown'].forEach((t) => addEventListener(t, () => audio.unlock(), { passive: true }));
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('.scroll, input')) e.preventDefault(); }, { passive: false });
view.addEventListener('webglcontextlost', (e) => { e.preventDefault(); state = 'error'; menu.message('Graphics were interrupted', 'Your device paused the 3D view. Reload to carry on; your settings are saved.'); });
// Spin the car in the garage
let dragX = null;
$('#menu').addEventListener('pointerdown', (e) => { if (!e.target.closest('button, input, aside, .scroll, a')) dragX = e.clientX; });
addEventListener('pointermove', (e) => { if (dragX !== null) { room.drag((e.clientX - dragX) * 0.35); dragX = e.clientX; } });
addEventListener('pointerup', () => { dragX = null; }); addEventListener('pointercancel', () => { dragX = null; });

// --- Frame loop
let last = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const raw = last ? now - last : 16.7, dt = Math.min(0.05, Math.max(0.001, raw / 1000)); last = now;
  if (window.__hold) return; // set by the automated tests, which advance time themselves
  if (state === 'race' || state === 'results') { game.step(dt); game.draw(); if (raw < 250) adapt(raw); } else if (state === 'menu') room.render(dt, innerWidth, innerHeight);
}

// --- Boot
(async () => {
  setSteering(); resize(); setLoading(true);
  try {
    const fonts = Promise.all(['500 1em', '600 1em', 'italic 700 1em', 'italic 800 1em'].map((f) => document.fonts.load(`${f} "Barlow Condensed"`))).catch(() => {});
    await loadAll([fonts, loadCar(store.car), room.show(store.car, menu.look())], (p) => progress(p, 'Opening the garage'));
    state = 'menu'; room.render(0.016, innerWidth, innerHeight);
    setLoading(false); menu.show('home');
    if (!store.settings.chosen && matchMedia('(pointer: coarse)').matches) menu.chooseSteering();
  } catch (e) { fail(e); }
  requestAnimationFrame(loop);
})();
window.__zr = { game, room, menu, store, controls, renderer, audio, get state() { return state; }, get scale() { return scale; } };
