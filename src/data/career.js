// Career: five chapters of five levels. Each level names an event, its conditions and what earns one, two and three stars.
// stars: place = finish at least this high; time = seconds; score = points; margin = win a duel by this many metres.
const L = (title, mode, brief, stars, o = {}) => ({ title, mode, brief, stars, ...o });

export const CHAPTERS = [
  {
    title: 'Rookie Streets', track: 'city', intro: 'New in town, one borrowed supercar. Win over the Skyway and the city will learn your name.', outro: 'Mori throws you the keys to the coast road. "They race harder out there."',
    levels: [
      L('First Finish Line', 'sprint', 'One short dash. Get to the chequered line.', { place: [4, 2, 1] }, { skill: 0.56, sprint: 0.56 }),
      L('Full Circle', 'circuit', 'One lap of the Skyway against five rivals.', { place: [4, 2, 1] }, { skill: 0.6, laps: 1 }),
      L('Beat the Clock', 'time', 'Empty road. One lap, as fast as you dare.', { time: [90, 76, 66] }, { laps: 1, time: 'evening' }),
      L('Rush Hour', 'rush', 'Two-way traffic. Reach checkpoints for more time.', { score: [2500, 5500, 9500] }, { time: 'sunset' }),
      L('Boss: K. Mori', 'circuit', 'Two laps, one on one, with the King of the Skyway.', { margin: [0, 40, 110] }, { skill: 0.76, laps: 2, time: 'sunset', boss: 'K. Mori', bossCar: 'xz' }),
    ],
  },
  {
    title: 'Azure Run', track: 'coast', intro: 'Palms, sea air and long fast bends. The coast crew slide first and ask later.', outro: 'Silva nods at the mountains. "Up there, the road bites back."',
    levels: [
      L('Sea Breeze', 'sprint', 'Flat out along the shore to the finish line.', { place: [3, 2, 1] }, { skill: 0.66, sprint: 0.56 }),
      L('Sideways Sunset', 'drift', 'Seventy-five seconds. Brake into a bend and hold the slide.', { score: [1200, 3500, 7500] }, { clock: 75 }),
      L('Coast Classic', 'circuit', 'Two laps with traffic on the road.', { place: [3, 2, 1] }, { skill: 0.69, laps: 2, traffic: true, time: 'day' }),
      L('Last One Standing', 'elimination', 'Every 25 seconds the last car is out.', { place: [3, 2, 1] }, { skill: 0.7, time: 'evening' }),
      L('Boss: A. Silva', 'circuit', 'Two laps against the smoothest driver on the shore.', { margin: [0, 35, 90] }, { skill: 0.82, laps: 2, boss: 'A. Silva', bossCar: 'lf' }),
    ],
  },
  {
    title: 'Mountain King', track: 'mountain', intro: 'Climbs, blind crests and a tunnel under the summit. Brakes matter more than power.', outro: 'Vance points down at the lights below. "Midnight. Bring the car."',
    levels: [
      L('The Climb', 'sprint', 'Up the pass and through the summit tunnel.', { place: [3, 2, 1] }, { skill: 0.71, sprint: 0.56 }),
      L('Thin Air', 'time', 'One lap of the pass on your own.', { time: [118, 100, 87] }, { laps: 1, time: 'evening' }),
      L('Hairpin Dance', 'drift', 'Link the switchbacks into one long slide.', { score: [1500, 4500, 9000] }, { clock: 90, time: 'sunset' }),
      L('Alpine Knockout', 'elimination', 'Stay out of last place, all the way up.', { place: [3, 2, 1] }, { skill: 0.74 }),
      L('Boss: L. Vance', 'circuit', 'Two laps with the Mountain King.', { margin: [0, 30, 80] }, { skill: 0.85, laps: 2, time: 'sunset', boss: 'L. Vance', bossCar: 's8' }),
    ],
  },
  {
    title: 'Midnight Legends', track: 'midnight', intro: 'Wet asphalt and neon. Only invited cars line up here, and now yours is one.', outro: 'Haddad smiles for the first time. "One road left. No sky above it."',
    levels: [
      L('Neon Dash', 'sprint', 'Streetlights, one straight shot, one line.', { place: [3, 2, 1] }, { skill: 0.76, sprint: 0.56 }),
      L('Taxi Wars', 'rush', 'Night traffic, both directions. Near misses pay.', { score: [4000, 8000, 14000] }),
      L('Wet Slides', 'drift', 'The tightest corners in the game. Make smoke.', { score: [2000, 6000, 12000] }, { clock: 90 }),
      L('Legends Race', 'circuit', 'Three laps with traffic and five fast rivals.', { place: [3, 2, 1] }, { skill: 0.79, laps: 3, traffic: true }),
      L('Boss: T. Haddad', 'circuit', 'Two laps against the owner of the night.', { margin: [0, 25, 70] }, { skill: 0.86, laps: 2, boss: 'T. Haddad', bossCar: 'yg' }),
    ],
  },
  {
    title: 'The Last Tunnel', track: 'tunnel', intro: 'Three tunnels, full throttle, everyone you have beaten. This is for the title.', outro: 'The barrier lifts and the crowd is on its feet. You are the Zohran Racing champion.',
    levels: [
      L('Echo Chamber', 'sprint', 'Over a lap and a half to the line. Save some nitro.', { place: [3, 2, 1] }, { skill: 0.8, sprint: 1.56 }),
      L('Tunnel Vision', 'time', 'One perfect lap.', { time: [88, 75, 65] }, { laps: 1, time: 'night' }),
      L('Oncoming', 'rush', 'Two-way traffic with walls on both sides.', { score: [5000, 10000, 16000] }, { time: 'night' }),
      L('Final Knockout', 'elimination', 'Five rivals, none of them slow.', { place: [3, 2, 1] }, { skill: 0.83, time: 'sunset' }),
      L('Final: D. Novak', 'circuit', 'Three laps for the championship.', { margin: [0, 25, 60] }, { skill: 0.89, laps: 3, time: 'night', boss: 'D. Novak', bossCar: 'y7' }),
    ],
  },
];

export const levelId = (c, l) => `${c + 1}-${l + 1}`;
export const LEVEL_COUNT = CHAPTERS.reduce((n, c) => n + c.levels.length, 0);

/** Open when it is the first level, or the level before it has at least one star. */
export function unlocked(progress, c, l) {
  if (!c && !l) return true;
  return (l ? progress[levelId(c, l - 1)] : progress[levelId(c - 1, CHAPTERS[c - 1].levels.length - 1)]) > 0;
}
export function nextLevel(c, l) { return l + 1 < CHAPTERS[c].levels.length ? [c, l + 1] : c + 1 < CHAPTERS.length ? [c + 1, 0] : null; }

export function starsFor(level, r) {
  const s = level.stars, n = (list, ok) => list.filter(ok).length;
  if (s.place) return n(s.place, (p) => r.place <= p);
  if (s.time) return r.finished ? n(s.time, (t) => r.time <= t) : 0;
  if (s.score) return n(s.score, (p) => r.score >= p);
  return r.place === 1 ? n(s.margin, (m) => (r.table[1]?.gap ?? 0) >= m) : 0;
}
export function goalTexts(level) {
  const s = level.stars, nth = (n) => ['', 'Win', 'Finish 2nd', 'Finish 3rd', 'Finish 4th'][n];
  const t = (x) => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`;
  if (s.place) return s.place.map((p) => (p === 1 ? 'Win' : `${nth(p)} or better`));
  if (s.time) return s.time.map((x) => `Under ${t(x)}`);
  if (s.score) return s.score.map((x) => `${x.toLocaleString('en-US')} points`);
  return s.margin.map((m) => (m ? `Win by ${m} m` : 'Win'));
}
