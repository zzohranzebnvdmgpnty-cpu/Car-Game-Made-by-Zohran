// Merges touch buttons, the virtual steering wheel, tilt, keyboard and gamepad into one input state.
// steer: + = left, matching the physics frame.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const STEER_MODES = ['buttons', 'wheel', 'tilt'];

export class Controls {
  constructor(root, settings) {
    this.root = root; this.settings = settings;
    this.state = { steer: 0, throttle: 0, brake: 0, handbrake: false, nitro: false, reverse: false };
    this.held = new Map(); // element -> set of pointer ids
    this.keys = new Set();
    this.wheelAngle = 0; this.tilt = 0; this.tiltZero = 0; this.smooth = 0;
    this.onAction = () => {};
    const $ = (id) => root.querySelector(id);
    this.el = { left: $('#btnLeft'), right: $('#btnRight'), gas: $('#btnGas'), brake: $('#btnBrake'), nitro: $('#btnNitro'), reverse: $('#btnReverse'), wheel: $('#wheel') };
    for (const [k, el] of Object.entries(this.el)) if (k !== 'wheel') this.#button(el);
    this.#wheel(this.el.wheel);
    this.#keyboard();
    this.orient = (e) => this.#onTilt(e);
    this.permReady = this.findPagePermission();
  }

  #button(el) {
    const ids = new Set();
    this.held.set(el, ids);
    const off = (e) => { ids.delete(e.pointerId); el.classList.toggle('on', ids.size > 0); };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      ids.add(e.pointerId); el.classList.add('on');
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointers cannot be captured */ }
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => el.addEventListener(t, off));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  #wheel(el) {
    let id = null, last = 0;
    const angle = (e) => { const r = el.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); if (id !== null) return; id = e.pointerId; last = angle(e); try { el.setPointerCapture(id); } catch { /* ignore */ } });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      let d = angle(e) - last; last = angle(e);
      if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
      this.wheelAngle = clamp(this.wheelAngle + d, -2.1, 2.1);
    });
    const end = (e) => { if (e.pointerId === id) id = null; };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => el.addEventListener(t, end));
    this.wheelHeld = () => id !== null;
  }

  #keyboard() {
    const map = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'hand', ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyN: 'nitro', KeyR: 'reverse' };
    addEventListener('keydown', (e) => {
      if (map[e.code]) { this.keys.add(map[e.code]); if (this.active) e.preventDefault(); }
      if (!e.repeat) this.onAction({ KeyC: 'camera', Escape: 'pause', KeyP: 'pause', Backspace: 'respawn' }[e.code]);
    });
    addEventListener('keyup', (e) => { if (map[e.code]) this.keys.delete(map[e.code]); });
    addEventListener('blur', () => this.release());
  }

  release() {
    this.keys.clear();
    for (const [el, ids] of this.held) { ids.clear(); el.classList.remove('on'); }
  }

  async findPagePermission() {
    try {
      this.pagePerm = await window.claude?.use?.('permissions');
      if (this.pagePerm) this.pageMotion = await this.pagePerm.state('motion');
    } catch { this.pagePerm = null; }
  }

  /** iOS only grants motion access from inside a tap handler. Resolves to true when tilt data can be read. */
  async enableTilt() {
    // Inside a hosted claude.ai page, the page itself must be granted motion first. Granting reloads it.
    if (this.pagePerm === undefined && window.claude?.use) await Promise.race([this.permReady, new Promise((r) => setTimeout(r, 1500))]);
    if (this.pagePerm && this.pageMotion !== 'granted') {
      if (this.pageMotion === 'unavailable') return false;
      try { await this.pagePerm.request(['motion']); this.pageMotion = await this.pagePerm.state('motion'); } catch { return false; }
      if (this.pageMotion !== 'granted') return false;
      await new Promise((r) => setTimeout(r, 2500)); // the reload lands in here; the choice of tilt is already saved
    }
    const D = window.DeviceOrientationEvent;
    if (!D) return false;
    try {
      if (typeof D.requestPermission === 'function' && (await D.requestPermission()) !== 'granted') return false;
    } catch { return false; }
    removeEventListener('deviceorientation', this.orient);
    addEventListener('deviceorientation', this.orient);
    this.tiltSeen = false;
    // Browsers without a sensor accept the listener but never send data.
    const ok = await new Promise((res) => { const t0 = performance.now(), id = setInterval(() => { if (this.tiltSeen || performance.now() - t0 > 1200) { clearInterval(id); res(this.tiltSeen); } }, 60); });
    if (ok) this.calibrate();
    return ok;
  }

  calibrate() { this.tiltZero = this.tilt; }

  #onTilt(e) {
    if (e.beta === null || e.gamma === null) return;
    this.tiltSeen = true;
    const b = (e.beta * Math.PI) / 180, g = (e.gamma * Math.PI) / 180;
    // Direction of "up" in device axes (x = short edge, y = long edge), then along the screen's horizontal axis.
    const ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b);
    let sx = ux; // portrait
    if (innerWidth > innerHeight) {
      // Which way round the phone is held: gravity tells, except when it lies nearly flat.
      if (Math.abs(ux) > 0.3) this.flip = Math.sign(ux);
      this.flip ??= (window.orientation ?? screen.orientation?.angle ?? 90) === 90 ? 1 : -1;
      sx = -uy * this.flip;
    }
    this.tilt = Math.asin(clamp(sx, -1, 1));
  }

  update(dt) {
    const s = this.state, mode = this.settings.steering, on = (el) => this.held.get(el).size > 0, K = this.keys;
    const sens = 0.6 + this.settings.sensitivity * 0.8; // 0..1 slider
    const dig = (on(this.el.left) || K.has('left') ? 1 : 0) - (on(this.el.right) || K.has('right') ? 1 : 0);
    let steer;
    if (dig || mode === 'buttons') {
      // Digital inputs are ramped: quick to turn in, quicker to centre.
      const rate = dig === 0 ? 7.5 : Math.sign(dig) !== Math.sign(this.smooth) ? 9 : 3.6 * sens;
      const d = dig - this.smooth;
      this.smooth += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
      steer = this.smooth;
    } else {
      this.smooth = 0;
      if (mode === 'wheel') {
        if (!this.wheelHeld()) this.wheelAngle *= Math.exp(-dt * 9);
        steer = clamp((-this.wheelAngle / 1.75) * sens, -1, 1);
      } else {
        // Rotating the phone clockwise tips "up" towards the screen's left: that is a right turn.
        const t = (this.tilt - this.tiltZero) * (180 / Math.PI), dead = 1.6;
        steer = clamp((Math.sign(t) * Math.max(0, Math.abs(t) - dead)) / (30 - 13 * this.settings.sensitivity), -1, 1);
      }
      steer = Math.sign(steer) * Math.abs(steer) ** 1.25;
    }
    let gas = on(this.el.gas) || K.has('gas') ? 1 : 0, brake = on(this.el.brake) || K.has('brake') ? 1 : 0;
    s.handbrake = K.has('hand');
    s.nitro = on(this.el.nitro) || K.has('nitro');
    s.reverse = on(this.el.reverse) || K.has('reverse');
    const pad = navigator.getGamepads?.().find?.((p) => p && p.connected);
    if (pad) {
      if (Math.abs(pad.axes[0]) > 0.12) steer = -pad.axes[0];
      gas = Math.max(gas, pad.buttons[7]?.value || 0); brake = Math.max(brake, pad.buttons[6]?.value || 0);
      s.nitro ||= pad.buttons[0]?.pressed; s.handbrake ||= pad.buttons[1]?.pressed; s.reverse ||= pad.buttons[2]?.pressed;
    }
    if (this.settings.autoGas && !brake && !s.reverse) gas = 1;
    s.steer = steer; s.throttle = gas; s.brake = brake;
    if (s.reverse) s.throttle = 0;
    this.el.wheel.style.transform = `rotate(${mode === 'wheel' && this.wheelHeld() ? this.wheelAngle : -steer * 1.75}rad)`;
    return s;
  }
}
