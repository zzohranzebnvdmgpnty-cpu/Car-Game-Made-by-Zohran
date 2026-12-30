// Circuit definitions. points: [x, z, height] control points of a closed loop, driven in array order.
// tunnels: [from, to] as fractions of the lap. Times of day are selectable; `time` is the default.
export const TRACKS = [
  {
    id: 'city', name: 'Metro Skyway', place: 'Modern city highway', theme: 'city', time: 'day', lanes: 4,
    blurb: 'Elevated expressway through glass towers. Flat out, then hard on the brakes.',
    points: [[0, 0, 9], [0, 260, 9], [50, 480, 11], [200, 610, 13], [390, 590, 12], [510, 470, 10], [550, 320, 9], [660, 215, 9], [820, 190, 11], [920, 70, 13], [880, -100, 12], [740, -195, 10], [570, -205, 9], [420, -290, 9], [240, -320, 9], [70, -220, 9]],
    tunnels: [],
  },
  {
    id: 'mountain', name: 'Alpine Pass', place: 'Mountain road', theme: 'mountain', time: 'day', lanes: 4,
    blurb: 'Climbing switchbacks, fir forest and a tunnel under the summit.',
    points: [[0, 0, 10], [20, 200, 14], [-60, 370, 24], [-220, 430, 36], [-330, 550, 47], [-280, 710, 58], [-100, 770, 64], [90, 700, 60], [200, 560, 50], [340, 450, 42], [510, 470, 35], [640, 360, 28], [620, 190, 21], [490, 80, 17], [440, -70, 15], [500, -220, 17], [420, -360, 21], [240, -380, 21], [110, -280, 17], [20, -150, 12]],
    tunnels: [[0.375, 0.452]],
  },
  {
    id: 'coast', name: 'Azure Coast', place: 'Coastal road', theme: 'coast', time: 'sunset', lanes: 4,
    blurb: 'Palms, cliffs and open sea. Long sweepers reward a brave right foot.',
    points: [[0, 0, 10], [-35, 250, 13], [30, 480, 18], [-25, 720, 15], [60, 940, 12], [240, 1040, 15], [420, 960, 22], [470, 770, 29], [390, 580, 26], [420, 380, 21], [520, 200, 21], [490, 10, 16], [350, -120, 13], [170, -170, 11], [40, -120, 10]],
    coastSamples: [0, 0.42],
    tunnels: [[0.6, 0.655]],
  },
  {
    id: 'midnight', name: 'Midnight City', place: 'Night street circuit', theme: 'city', time: 'night', lanes: 4,
    blurb: 'Neon, wet asphalt and tight 90s between the skyscrapers.',
    points: [[0, 0, 3], [0, 290, 3], [70, 430, 3], [220, 470, 3], [390, 450, 4], [500, 540, 6], [640, 620, 7], [790, 560, 7], [840, 400, 6], [780, 250, 4], [630, 180, 3], [570, 50, 3], [640, -90, 3], [590, -240, 3], [430, -290, 3], [260, -240, 3], [120, -260, 3], [20, -160, 3]],
    tunnels: [[0.2, 0.26]],
  },
  {
    id: 'tunnel', name: 'Tunnel Run', place: 'Mountain tunnels', theme: 'canyon', time: 'evening', lanes: 4,
    blurb: 'Three long tunnels at full throttle. Hold the nitro for the echoes.',
    points: [[0, 0, 9], [10, 300, 7], [130, 520, 5], [340, 600, 6], [560, 540, 10], [760, 600, 14], [960, 520, 18], [1040, 320, 16], [960, 120, 12], [780, 20, 10], [690, -140, 8], [530, -260, 7], [300, -280, 7], [80, -190, 8]],
    tunnels: [[0.075, 0.2], [0.33, 0.47], [0.66, 0.8]],
  },
];
export const trackById = (id) => TRACKS.find((t) => t.id === id) || TRACKS[0];

export const TIMES = {
  day: { sky: 'day', label: 'Day', sun: 3.2, sunColor: 0xfff1dc, hemi: 0.55, env: 0.75, exposure: 0.85, skyGain: [1, 1, 1], fog: 0.00135 },
  sunset: { sky: 'sunset', label: 'Sunset', sun: 3.6, sunColor: 0xffb070, hemi: 0.95, env: 1.1, exposure: 1.15, skyGain: [1.15, 1.0, 0.92], fog: 0.0016, sunHeight: 0.2 },
  evening: { sky: 'evening', label: 'Evening', sun: 2.0, sunColor: 0xffc9b0, hemi: 0.75, env: 0.9, exposure: 1.0, skyGain: [0.95, 0.88, 1.0], fog: 0.0018, sunHeight: 0.28 },
  night: { sky: 'evening', label: 'Night', night: true, sun: 0.35, sunColor: 0x9db8ff, hemi: 0.32, env: 0.55, exposure: 1.1, skyGain: [0.035, 0.045, 0.09], fog: 0.0022, sunHeight: 0.8 },
};
