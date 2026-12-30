import { loadBytes } from './assets.js';

// Web Audio mixer. Engines crossfade between recorded loops at 1k, 3k, 5k and 7k rpm; tyres, wind, nitro and UI are synthesised.
const BANDS = [1000, 3000, 5000, 7000];
const HITS = ['crash1', 'crash2', 'crash3', 'scrape', 'shift'];

export class GameAudio {
  constructor(settings) { this.settings = settings; this.buffers = {}; }

  /** Must be called from a tap: iOS starts every audio context suspended. */
  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      this.ctx = new C({ latencyHint: 'interactive' });
      if (navigator.audioSession) navigator.audioSession.type = 'playback'; // play even with the ring switch on silent
      const c = this.ctx;
      this.master = c.createGain();
      const limiter = c.createDynamicsCompressor();
      limiter.threshold.value = -12; limiter.ratio.value = 8;
      this.master.connect(limiter).connect(c.destination);
      this.bus = c.createGain(); this.bus.connect(this.master);
      // Tunnel reverb: a generated impulse, faded in underground.
      const n = c.sampleRate * 1.7, ir = c.createBuffer(2, n, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; }
      const rv = c.createConvolver(); rv.buffer = ir;
      this.wet = c.createGain(); this.wet.gain.value = 0;
      this.bus.connect(rv).connect(this.wet).connect(this.master);
      const nb = (this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)), d = nb.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.setVolume();
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  setVolume() { if (this.master) this.master.gain.value = this.settings.sound ? this.settings.volume : 0; }

  async #buffer(name) {
    this.buffers[name] ??= loadBytes(`assets/audio/${name}.wav`).then((b) => this.ctx.decodeAudioData(b.slice(0)));
    return this.buffers[name];
  }

  async loadEngine(type) {
    if (!this.ctx) return;
    const loops = await Promise.all(BANDS.map((b) => this.#buffer(`${type}_${b / 1000}`)));
    this.hits = Object.fromEntries(await Promise.all(HITS.map(async (h) => [h, await this.#buffer(h)])));
    this.stop();
    const c = this.ctx;
    this.nodes = [];
    const loop = (buffer, out, rate = 1) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate; g.gain.value = 0; s.connect(g).connect(out); s.start(0, Math.random() * buffer.duration); this.nodes.push(s); return { s, g }; };
    this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 1500; this.tone.Q.value = 0.4;
    this.engineGain = c.createGain(); this.engineGain.gain.value = 0;
    this.tone.connect(this.engineGain).connect(this.bus);
    this.loops = loops.map((b) => loop(b, this.tone));
    const filt = (type2, f, q) => { const n = c.createBiquadFilter(); n.type = type2; n.frequency.value = f; n.Q.value = q; n.connect(this.bus); return n; };
    this.skidF = filt('bandpass', 1150, 5.5); this.skid = loop(this.noise, this.skidF);
    this.skidF2 = filt('bandpass', 2150, 9); this.skid2 = loop(this.noise, this.skidF2);
    this.windF = filt('lowpass', 500, 0.3); this.wind = loop(this.noise, this.windF, 0.7);
    this.nitF = filt('bandpass', 2600, 0.6); this.nit = loop(this.noise, this.nitF);
    this.rivalPan = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    this.rivalPan.connect(this.bus);
    this.rival = loop(loops[2], this.rivalPan);
  }

  stop() { this.nodes?.forEach((n) => { try { n.stop(); n.disconnect(); } catch { /* already stopped */ } }); this.nodes = null; }

  suspend(on) { if (this.nodes && this.bus) this.bus.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.05); }

  update(car, { rival, tunnel }) {
    if (!this.nodes) return;
    const t = this.ctx.currentTime, set = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k);
    // Spread each engine's own rev range across the recorded bands.
    const rpm = Math.max(800, (car.rpm / car.redline) * 7400), load = car.shift > 0 ? 0.15 : car.throttle;
    this.loops.forEach((l, i) => {
      const b = BANDS[i], lo = BANDS[i - 1] ?? 0, hi = BANDS[i + 1] ?? 1e5;
      const w = rpm < b ? (i === 0 ? 1 : (rpm - lo) / (b - lo)) : i === BANDS.length - 1 ? 1 : 1 - (rpm - b) / (hi - b);
      set(l.g.gain, Math.sqrt(Math.max(0, Math.min(1, w)))); set(l.s.playbackRate, Math.max(0.4, Math.min(2.2, rpm / b)), 0.03);
    });
    set(this.tone.frequency, 900 + load * 6500 + rpm * 0.35, 0.06);
    set(this.engineGain.gain, 0.4 + 0.42 * load + (car.nitroOn ? 0.12 : 0), 0.05);
    const slide = car.grounded ? Math.max(car.drifting ? Math.min(1, Math.abs(car.slip) * 2.4 + 0.15) : 0, car.wheelspin * 0.6, car.scrub > 0.05 ? 0.35 : 0, car.brake > 0.8 && car.speed > 12 ? 0.3 : 0) : 0;
    set(this.skid.g.gain, slide * 0.85, 0.05); set(this.skid2.g.gain, slide * 0.7, 0.05);
    set(this.skidF.frequency, 950 + car.speed * 8 + Math.random() * 60); set(this.skidF2.frequency, 1900 + car.speed * 11 + Math.random() * 90);
    set(this.wind.g.gain, Math.min(0.5, (car.speed / 95) ** 2 * 0.55), 0.1); set(this.windF.frequency, 260 + car.speed * 13, 0.1);
    set(this.nit.g.gain, car.nitroOn ? 0.42 : 0, 0.08);
    set(this.wet.gain, tunnel ? 0.5 : 0, 0.25);
    if (rival) { set(this.rival.g.gain, 0.5 / (1 + (rival.dist / 9) ** 1.6), 0.08); set(this.rival.s.playbackRate, 0.75 + rival.speed / 95, 0.1); if (this.rivalPan.pan) set(this.rivalPan.pan, Math.max(-0.9, Math.min(0.9, rival.pan))); } else set(this.rival.g.gain, 0);
  }

  hit(name, gain = 1, rate = 1) {
    if (!this.hits || !this.ctx) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = this.hits[name]; s.playbackRate.value = rate * (0.93 + Math.random() * 0.14); g.gain.value = gain;
    s.connect(g).connect(this.bus); s.start();
  }

  blip(freq = 880, dur = 0.12, type = 'sine', gain = 0.22, slide = 0) {
    if (!this.ctx || !this.settings.sound) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq + slide, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  click() { this.blip(1250, 0.045, 'triangle', 0.12, 500); }
  fanfare(win) { (win ? [523, 659, 784, 1047] : [440, 392, 349]).forEach((f, i) => setTimeout(() => this.blip(f, 0.3, 'triangle', 0.22), i * 130)); }
}
