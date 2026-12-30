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
  {
    id: 'harbour', name: 'Harbour Ring', place: 'Dockland expressway', theme: 'city', time: 'sunset', lanes: 4,
    blurb: 'A tight S through the towers, then a long blast home.',
    points: [[0, 0, 6], [0, 240, 6], [-40, 430, 7], [40, 590, 9], [220, 620, 12], [330, 520, 13], [330, 370, 11], [430, 270, 9], [600, 300, 9], [740, 230, 8], [760, 60, 7], [650, -70, 6], [480, -90, 6], [380, -200, 6], [220, -250, 6], [60, -180, 6]],
    tunnels: [],
  },
  {
    id: 'glacier', name: 'Glacier Climb', place: 'High mountain road', theme: 'mountain', time: 'evening', lanes: 4,
    blurb: 'Steeper than the pass, with blind bends on the way down.',
    points: [[0, 0, 12], [-30, 210, 18], [60, 390, 28], [30, 560, 40], [130, 710, 52], [320, 720, 60], [420, 600, 56], [380, 440, 48], [460, 310, 42], [640, 330, 38], [770, 230, 32], [750, 50, 25], [600, -20, 21], [560, -170, 18], [420, -280, 16], [230, -260, 14], [70, -170, 12]],
    tunnels: [[0.29, 0.345]],
  },
  {
    id: 'cape', name: 'Palm Cape', place: 'Island coast road', theme: 'coast', time: 'day', lanes: 4,
    blurb: 'Rolling cliffs over blue water, then a twisting run inland.',
    points: [[0, 0, 9], [-40, 200, 11], [10, 400, 16], [-50, 620, 20], [0, 830, 15], [150, 950, 13], [340, 920, 16], [410, 770, 21], [350, 600, 24], [440, 460, 22], [590, 400, 18], [650, 240, 14], [560, 80, 12], [390, 60, 11], [300, -80, 10], [150, -150, 9], [30, -110, 9]],
    coastSamples: [0, 0.36],
    tunnels: [],
  },
  {
    id: 'redrock', name: 'Red Rock Canyon', place: 'Desert highway', theme: 'canyon', time: 'day', lanes: 4,
    blurb: 'Wide, fast and hot. The quickest corners in the game.',
    points: [[0, 0, 8], [30, 280, 10], [-70, 500, 14], [10, 720, 19], [210, 800, 22], [400, 700, 20], [560, 760, 17], [760, 700, 15], [850, 520, 14], [760, 350, 12], [800, 160, 10], [700, -20, 9], [500, -40, 9], [380, -180, 8], [180, -230, 8], [40, -150, 8]],
    tunnels: [[0.42, 0.49]],
  },
  {
    id: 'skyline', name: 'Skyline Grand Prix', place: 'Championship night circuit', theme: 'city', time: 'night', lanes: 4,
    blurb: 'The title decider. Every kind of corner, all under lights.',
    points: [[0, 0, 12], [0, 300, 12], [90, 470, 13], [280, 480, 14], [360, 600, 15], [540, 660, 15], [690, 570, 13], [680, 400, 11], [800, 270, 10], [960, 210, 10], [1010, 40, 10], [890, -90, 10], [700, -70, 11], [590, -190, 12], [430, -300, 12], [210, -310, 12], [50, -200, 12]],
    tunnels: [[0.555, 0.62]],
  },
];
export const trackById = (id) => TRACKS.find((t) => t.id === id) || TRACKS[0];

export const TIMES = {
  day: { sky: 'day', label: 'Day', sun: 3.2, sunColor: 0xfff1dc, hemi: 0.55, env: 0.75, exposure: 0.85, skyGain: [1, 1, 1], fog: 0.00135 },
  sunset: { sky: 'sunset', label: 'Sunset', sun: 3.6, sunColor: 0xffb070, hemi: 0.95, env: 1.1, exposure: 1.15, skyGain: [1.15, 1.0, 0.92], fog: 0.0016, sunHeight: 0.2 },
  evening: { sky: 'evening', label: 'Evening', sun: 2.0, sunColor: 0xffc9b0, hemi: 0.75, env: 0.9, exposure: 1.0, skyGain: [0.95, 0.88, 1.0], fog: 0.0018, sunHeight: 0.28 },
  night: { sky: 'evening', label: 'Night', night: true, sun: 0.35, sunColor: 0x9db8ff, hemi: 0.32, env: 0.55, exposure: 1.1, skyGain: [0.035, 0.045, 0.09], fog: 0.0022, sunHeight: 0.8 },
};
