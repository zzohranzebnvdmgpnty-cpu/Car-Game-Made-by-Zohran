// Car catalogue. Geometry frame: +Z forward, +X left, ground at y = 0, metres.
// wheels: x = half track, z = axle position, r = radius (front / rear). bodyY nudges the shell onto its wheels.
// lights: [x, y, z] of the left lamp; the right one is mirrored. eye = driver's eye point.
export const CARS = [
  {
    id: 'f4', name: 'Rosso 458', maker: 'Zohran Corsa', cls: 'Supercar', engine: 'v8', drive: 'RWD',
    desc: 'Mid-engined V8. Sharp turn-in, screams to 9,000 rpm.',
    color: '#c4060e', bodyY: 0, wheels: { fx: 0.84, fz: 1.16, fr: 0.36, rx: 0.82, rz: -1.5, rr: 0.36 },
    head: [0.72, 0.66, 1.78], tail: [0.66, 0.79, -2.02], exhaust: [0.1, 0.34, -2.2], eye: [0.36, 1.03, -0.1],
    perf: { power: 570, mass: 1420, top: 325, grip: 1.08, brake: 1.1, drift: 0.5, redline: 9000 },
  },
  {
    id: 'y7', name: 'Veleno SV', maker: 'Zohran Corsa', cls: 'Hypercar', engine: 'v12', drive: 'AWD',
    desc: 'V12 hypercar with real downforce. Fastest car in the garage.',
    color: '#ff8a00', bodyY: -0.05, wheels: { fx: 0.93, fz: 1.5, fr: 0.33, rx: 0.9, rz: -1.17, rr: 0.355 },
    head: [0.8, 0.62, 1.95], tail: [0.72, 0.75, -2.1], exhaust: [0.0, 0.42, -2.2], eye: [0.36, 0.98, 0.42],
    perf: { power: 750, mass: 1450, top: 355, grip: 1.14, brake: 1.15, drift: 0.3, redline: 8600 },
  },
  {
    id: 'cc', name: 'Zohran Concept Z', maker: 'Zohran Design', cls: 'Concept', engine: 'v12', drive: 'AWD',
    desc: 'The studio concept: huge grip, instant response.',
    color: '#0b5cff', bodyY: 0, wheels: { fx: 0.98, fz: 1.49, fr: 0.38, rx: 0.98, rz: -1.31, rr: 0.38 },
    head: [0.72, 0.6, 2.1], tail: [0.72, 0.74, -1.86], exhaust: [0.2, 0.36, -1.95], eye: [0.0, 0.99, 0.5],
    perf: { power: 680, mass: 1380, top: 340, grip: 1.12, brake: 1.12, drift: 0.4, redline: 8800 },
  },
  {
    id: 'lf', name: 'Raiden GT', maker: 'Zohran Motorsport', cls: 'GT Race', engine: 'v8', drive: 'RWD',
    desc: 'Wide-body GT racer. Planted at speed, happy to slide.',
    color: '#d9dde2', bodyY: 0, wheels: { fx: 0.93, fz: 1.33, fr: 0.355, rx: 0.93, rz: -1.52, rr: 0.355 },
    head: [0.78, 0.66, 1.78], tail: [0.7, 0.86, -2.3], exhaust: [0.45, 0.34, -2.45], eye: [0.36, 1.08, 0.0],
    perf: { power: 620, mass: 1360, top: 318, grip: 1.12, brake: 1.12, drift: 0.55, redline: 8200 },
  },
  {
    id: 'xz', name: 'Bavaria GT3', maker: 'Zohran Motorsport', cls: 'Touring', engine: 'v8', drive: 'RWD',
    desc: 'Balanced touring car. Forgiving, quick everywhere.',
    color: '#1746b8', bodyY: -0.07, wheels: { fx: 0.82, fz: 1.54, fr: 0.33, rx: 0.82, rz: -1.15, rr: 0.33 },
    head: [0.68, 0.72, 2.1], tail: [0.7, 0.86, -1.95], exhaust: [0.45, 0.28, -2.15], eye: [0.36, 1.12, 0.2],
    perf: { power: 500, mass: 1400, top: 296, grip: 1.06, brake: 1.06, drift: 0.6, redline: 8400 },
  },
  {
    id: 'yg', name: 'Goblin V12', maker: 'Zohran Corsa', cls: 'Supercar', engine: 'v12', drive: 'RWD',
    desc: 'Rear-drive V12. All power, less patience.',
    color: '#16a34a', bodyY: -0.08, wheels: { fx: 0.78, fz: 1.15, fr: 0.34, rx: 0.8, rz: -1.25, rr: 0.358 },
    head: [0.72, 0.62, 1.78], tail: [0.66, 0.78, -1.98], exhaust: [0.3, 0.34, -2.05], eye: [0.34, 1.02, 0.15],
    perf: { power: 650, mass: 1480, top: 335, grip: 1.05, brake: 1.06, drift: 0.65, redline: 8300 },
  },
  {
    id: 'sx', name: 'Sakura 86', maker: 'Zohran Street', cls: 'Drift', engine: 'flat4', drive: 'RWD',
    desc: 'Light, tail-happy coupe built for drift events.',
    color: '#6d3bd6', bodyY: -0.12, wheels: { fx: 0.83, fz: 1.275, fr: 0.33, rx: 0.86, rz: -1.275, rr: 0.33 },
    head: [0.7, 0.72, 1.9], tail: [0.68, 0.86, -1.9], exhaust: [0.45, 0.3, -2.05], eye: [0.34, 1.1, 0.05],
    perf: { power: 430, mass: 1210, top: 272, grip: 1.0, brake: 1.0, drift: 1.0, redline: 7800 },
  },
  {
    id: 's8', name: 'Rally STX', maker: 'Zohran Street', cls: 'Rally', engine: 'flat4', drive: 'AWD',
    desc: 'All-wheel-drive hatch. Explosive launch, sure-footed.',
    color: '#1583e0', bodyY: -0.06, wheels: { fx: 0.77, fz: 1.267, fr: 0.33, rx: 0.77, rz: -1.336, rr: 0.33 },
    head: [0.7, 0.76, 1.9], tail: [0.68, 0.95, -1.95], exhaust: [0.45, 0.3, -2.1], eye: [0.36, 1.18, 0.1],
    perf: { power: 410, mass: 1380, top: 262, grip: 1.07, brake: 1.04, drift: 0.7, redline: 7600 },
  },
];

// Traffic-only vehicles.
export const TRAFFIC_CARS = [
  { id: 'es', color: '#8a9099', wheels: { fx: 0.75, fz: 1.43, fr: 0.31, rx: 0.75, rz: -1.21, rr: 0.31 }, head: [0.65, 0.7, 2.05], tail: [0.65, 0.88, -2.0], bodyY: -0.15 },
  { id: 'fn', color: '#c8ccd2', wheels: { fx: 0.75, fz: 1.38, fr: 0.302, rx: 0.75, rz: -1.22, rr: 0.302 }, head: [0.62, 0.72, 1.9], tail: [0.66, 0.95, -1.75], bodyY: -0.13 },
  { id: 'hi', color: '#6b7280', wheels: { fx: 0.9, fz: 1.275, fr: 0.32, rx: 0.9, rz: -1.275, rr: 0.32 }, head: [0.72, 0.74, 1.75], tail: [0.75, 0.95, -1.75], bodyY: -0.24 },
];

export const PAINTS = ['#c4060e', '#ff8a00', '#ffd60a', '#16a34a', '#0b5cff', '#19b5c9', '#6d3bd6', '#e0218a', '#f4f5f7', '#9aa3ad', '#30343a', '#08090b'];
export const FINISHES = ['gloss', 'metallic', 'pearl', 'matte', 'chrome'];
export const RIMS = ['#ffffff', '#5b6068', '#c79a3a', '#c4060e', '#0b5cff', '#16a34a'];
export const GLOWS = ['none', '#00e5ff', '#ff2bd6', '#7cff00', '#ff5a00', '#6a5cff'];

export const carById = (id) => CARS.find((c) => c.id === id) || TRAFFIC_CARS.find((c) => c.id === id) || CARS[0];
