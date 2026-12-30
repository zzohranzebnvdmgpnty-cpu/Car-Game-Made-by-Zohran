// Settings, garage look and records, kept on the device. Private browsing can refuse storage, so failures are tolerated.
const KEY = 'zohran-racing-v1';
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const DEFAULTS = {
  settings: { steering: 'buttons', sensitivity: 0.5, assist: true, autoGas: false, quality: touch ? 'medium' : 'high', sound: true, volume: 0.8, units: 'kmh', wheel: 'sport', chosen: false },
  car: 'y7', looks: {}, race: { mode: 'circuit', track: 'city', time: null, laps: 3, difficulty: 'easy', traffic: true }, records: {}, career: {}, at: [0, 0],
};
let data = structuredClone(DEFAULTS);
try {
  const d = JSON.parse(localStorage.getItem(KEY) || '{}');
  data = { ...data, ...d, settings: { ...data.settings, ...d.settings }, race: { ...data.race, ...d.race } };
  if (data.car === 'f4') data.car = 'y7'; // retired from the garage
} catch { /* first run or blocked storage */ }
export const store = data;
export function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch { return false; } }
export const record = (key) => data.records[key];
export function setRecord(key, value, lower) {
  const old = data.records[key];
  if (old !== undefined && (lower ? value >= old : value <= old)) return false;
  data.records[key] = value; save(); return true;
}
export const fmtTime = (t) => { if (t === null || t === undefined || !Number.isFinite(t)) return '–'; const c = Math.floor(t * 100 + 1e-6); return `${Math.floor(c / 6000)}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };
export const fmtNum = (n) => Math.round(n).toLocaleString('en-US');
