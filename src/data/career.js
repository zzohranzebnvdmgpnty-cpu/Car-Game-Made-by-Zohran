// Career: ten chapters of ten levels. Each row is [title, kind, brief, options]; a kind sets the event and what earns the stars.
// stars: place = finish at least this high; time = seconds; score = points; margin = win a duel by this many metres.

// Lap of each circuit from a standing start by a very good driver without nitro, in seconds. Time trial targets come from it.
const PAR = { city: 61, coast: 60.5, mountain: 75.5, midnight: 68, tunnel: 60.5, harbour: 63, cape: 68, glacier: 70.5, redrock: 73, skyline: 73.5 };

const KINDS = {
  sprint: (e) => ({ mode: 'sprint', sprint: 0.56, stars: { place: e.place } }),
  long: (e) => ({ mode: 'sprint', sprint: 1.56, stars: { place: e.place } }),
  race: (e) => ({ mode: 'circuit', laps: 2, stars: { place: e.place } }),
  busy: (e) => ({ mode: 'circuit', laps: 2, traffic: true, stars: { place: e.place } }),
  knockout: (e) => ({ mode: 'elimination', stars: { place: [3, 2, 1] } }),
  time: (e) => ({ mode: 'time', laps: 1, stars: { time: [1.55 - e.c * 0.012, 1.28 - e.c * 0.008, 1.1].map((k) => Math.round(PAR[e.track] * k)) } }),
  rush: (e) => ({ mode: 'rush', stars: { score: [2500 + e.c * 220, 5000 + e.c * 320, 9500 + e.c * 480] } }),
  drift: (e) => ({ mode: 'drift', clock: 90, stars: { score: [1000 + e.c * 150, 3000 + e.c * 350, 6500 + e.c * 600] } }),
  duel: (e) => ({ mode: 'circuit', laps: 1, stars: { margin: [0, 15, 40] } }),
  boss: (e) => ({ mode: 'circuit', laps: 2, stars: { margin: [0, 25, 60] } }),
};

const CHAPTER_LIST = [
  ['Rookie Streets', 'city', 'New in town, one borrowed supercar. Win over the Skyway and the city will learn your name.', 'Mori throws you the keys to the coast road. "They race harder out there."', [
    ['First Finish Line', 'sprint', 'One short dash. Get to the chequered line.'],
    ['Full Circle', 'race', 'One lap of the Skyway against five rivals.', { laps: 1 }],
    ['Beat the Clock', 'time', 'Empty road. One lap, as fast as you dare.', { time: 'evening' }],
    ['Rush Hour', 'rush', 'Two-way traffic. Reach checkpoints for more time.', { time: 'sunset' }],
    ['Street Duel', 'duel', 'One lap, one rival, one winner.', { boss: 'R. Osei', bossCar: 'sx' }],
    ['First Smoke', 'drift', 'Brake into a bend, turn in and hold the slide.'],
    ['Double Lap', 'race', 'Two laps. Save nitro for the second.', { time: 'sunset' }],
    ['Last Car Out', 'knockout', 'Every 25 seconds the last car is out.'],
    ['City Lights', 'sprint', 'The same dash after dark.', { time: 'night' }],
    ['Boss: K. Mori', 'boss', 'Two laps with the King of the Skyway.', { time: 'sunset', boss: 'K. Mori', bossCar: 'xz' }],
  ]],
  ['Azure Run', 'coast', 'Palms, sea air and long fast bends. The coast crew slide first and ask later.', 'Silva nods at the mountains. "Up there, the road bites back."', [
    ['Sea Breeze', 'sprint', 'Flat out along the shore to the finish line.'],
    ['Sideways Sunset', 'drift', 'Ninety seconds of long sliding bends.'],
    ['Coast Classic', 'busy', 'Two laps with holiday traffic on the road.', { time: 'day' }],
    ['Salt and Speed', 'time', 'One clean lap beside the sea.', { time: 'day' }],
    ['Beach Knockout', 'knockout', 'Stay off the bottom of the list.', { time: 'evening' }],
    ['Tourist Season', 'rush', 'Hire cars everywhere, in both directions.', { time: 'day' }],
    ['Cliff Duel', 'duel', 'One lap against a rally car that never lifts.', { boss: 'J. Lindqvist', bossCar: 's8' }],
    ['Moon over Water', 'race', 'Two laps by headlight.', { time: 'night' }],
    ['The Long Shore', 'long', 'A lap and a half to the line.'],
    ['Boss: A. Silva', 'boss', 'The smoothest driver on the shore.', { boss: 'A. Silva', bossCar: 'lf' }],
  ]],
  ['Mountain King', 'mountain', 'Climbs, blind crests and a tunnel under the summit. Brakes matter more than power.', 'Vance points down at the lights below. "Midnight. Bring the car."', [
    ['The Climb', 'sprint', 'Up the pass and through the summit tunnel.'],
    ['Thin Air', 'time', 'One lap of the pass on your own.', { time: 'evening' }],
    ['Hairpin Dance', 'drift', 'Link the switchbacks into one long slide.', { time: 'sunset' }],
    ['Alpine Knockout', 'knockout', 'Stay out of last place, all the way up.'],
    ['Timber Road', 'busy', 'Two laps, with slow cars in the forest.'],
    ['Summit Duel', 'duel', 'One lap. The tunnel is the place to pass.', { boss: 'E. Berg', bossCar: 'cc' }],
    ['Wrong Side of the Hill', 'rush', 'Oncoming cars over blind crests.', { time: 'evening' }],
    ['Pine Circuit', 'race', 'Two laps, five rivals, no traffic.', { time: 'sunset' }],
    ['Night Descent', 'long', 'Down the pass in the dark, then up again.', { time: 'night' }],
    ['Boss: L. Vance', 'boss', 'Two laps with the Mountain King.', { time: 'sunset', boss: 'L. Vance', bossCar: 's8' }],
  ]],
  ['Midnight Legends', 'midnight', 'Wet asphalt and neon. Only invited cars line up here, and now yours is one.', 'Haddad smiles for the first time. "Next road has no sky above it."', [
    ['Neon Dash', 'sprint', 'Streetlights, one straight shot, one line.'],
    ['Taxi Wars', 'rush', 'Night traffic, both directions. Near misses pay.'],
    ['Wet Slides', 'drift', 'The tightest corners in town. Make smoke.'],
    ['Back Alley Duel', 'duel', 'One lap against a drift car that owns these corners.', { boss: 'S. Tanaka', bossCar: 'sx' }],
    ['Empty Streets', 'time', 'Three in the morning. Just you and the clock.'],
    ['Block Party', 'knockout', 'Six cars go in. One comes out.'],
    ['Night Shift', 'busy', 'Two laps around delivery vans and taxis.'],
    ['Before Sunrise', 'race', 'Two laps as the sky turns.', { time: 'evening' }],
    ['Legends Race', 'race', 'Three laps with the fastest five in town.', { laps: 3 }],
    ['Boss: T. Haddad', 'boss', 'Two laps against the owner of the night.', { boss: 'T. Haddad', bossCar: 'yg' }],
  ]],
  ['Echoes', 'tunnel', 'Three tunnels at full throttle. You hear the others before you see them.', 'Osei shakes your hand. "The harbour crew asked who you are."', [
    ['Echo Chamber', 'sprint', 'Through the first two tunnels to the line.'],
    ['Tunnel Vision', 'time', 'One perfect lap.', { time: 'night' }],
    ['Oncoming', 'rush', 'Two-way traffic with walls on both sides.', { time: 'day' }],
    ['Loud Duel', 'duel', 'V12 against you, one lap.', { boss: 'M. Costa', bossCar: 'yg' }],
    ['Desert Wind', 'race', 'Two laps, flat out most of the way.', { time: 'day' }],
    ['Sand Slides', 'drift', 'Fast bends mean fast drifts.', { time: 'sunset' }],
    ['Underground Knockout', 'knockout', 'Overtake in the tunnels or go home.'],
    ['Convoy', 'busy', 'Two laps, with trucking hours in full swing.', { time: 'sunset' }],
    ['The Long Echo', 'long', 'Over a lap and a half. Save some nitro.', { time: 'night' }],
    ['Boss: R. Osei', 'boss', 'Your first duel rival has been practising.', { boss: 'R. Osei', bossCar: 'cc' }],
  ]],
  ['Harbour Crew', 'harbour', 'A twisting S through the towers behind the docks. The crew protects its road.', 'The crew opens the gate. "There is an island. Take the ferry."', [
    ['Dockside Dash', 'sprint', 'Through the S and out to the line.'],
    ['High Tide', 'race', 'Two laps of the ring.'],
    ['Customs Check', 'time', 'One lap before the gates close.', { time: 'day' }],
    ['Container Duel', 'duel', 'One lap with the crew\'s enforcer.', { boss: 'V. Petrov', bossCar: 'xz' }],
    ['Loading Bay', 'drift', 'Slide the S without touching a wall.', { time: 'night' }],
    ['Ferry Traffic', 'rush', 'The boat is in and everyone is driving.'],
    ['Overboard', 'knockout', 'Last car swims.', { time: 'evening' }],
    ['Night Watch', 'busy', 'Two laps in the dark with late lorries.', { time: 'night' }],
    ['Ring Road', 'long', 'A lap and a half around the harbour.', { time: 'day' }],
    ['Boss: V. Petrov', 'boss', 'The crew stands behind Petrov. All of it.', { boss: 'V. Petrov', bossCar: 'y7' }],
  ]],
  ['Island Heat', 'cape', 'Blue water on one side, rolling cliffs on the other. Holiday makers race for pride.', 'Moreau looks up at the snow line. "Too warm here for you now."', [
    ['Ferry Landing', 'sprint', 'Off the boat and straight into a race.'],
    ['Lagoon Lap', 'time', 'One lap with a sea view.'],
    ['Palm Slalom', 'rush', 'Weave through two-way beach traffic.', { time: 'sunset' }],
    ['Surf Drift', 'drift', 'The inland bends are made for it.'],
    ['Island Duel', 'duel', 'One lap against the local hero.', { boss: 'K. Nalu', bossCar: 's8' }],
    ['Regatta', 'race', 'Two laps, five rivals.', { time: 'evening' }],
    ['Storm Warning', 'knockout', 'The road empties one car at a time.', { time: 'evening' }],
    ['Market Day', 'busy', 'Two laps past everyone going shopping.'],
    ['Island Tour', 'long', 'A lap and a half, coast and country.', { time: 'sunset' }],
    ['Boss: C. Moreau', 'boss', 'Never lost a race on the island. Yet.', { time: 'sunset', boss: 'C. Moreau', bossCar: 'cc' }],
  ]],
  ['Snow Line', 'glacier', 'Higher, steeper and colder than the pass. The bends hide until you are in them.', 'Berg hands over a dusty map. "From ice to sand. Good luck."', [
    ['Base Camp', 'sprint', 'Up from the valley to the top line.'],
    ['Cold Tyres', 'race', 'Two laps. Be gentle on the first corner.', { time: 'day' }],
    ['Ice Clock', 'time', 'One lap against the stopwatch.', { time: 'day' }],
    ['Powder', 'drift', 'Slide the switchbacks in one go.', { time: 'sunset' }],
    ['Ridge Duel', 'duel', 'One lap on the edge of the mountain.', { boss: 'N. Frost', bossCar: 'lf' }],
    ['Ski Traffic', 'rush', 'Everyone is leaving the slopes at once.'],
    ['Avalanche', 'knockout', 'Do not be the one at the back.', { time: 'day' }],
    ['Cabin Road', 'busy', 'Two laps with locals who know the road.', { time: 'sunset' }],
    ['Northern Night', 'long', 'A lap and a half by headlight.', { time: 'night' }],
    ['Boss: E. Berg', 'boss', 'Berg grew up on this road.', { boss: 'E. Berg', bossCar: 'xz' }],
  ]],
  ['Red Rock', 'redrock', 'Heat, dust and the fastest corners in the game. Lift and you lose.', 'Costa points to the horizon. "The Grand Prix is tomorrow night. You are on the list."', [
    ['Mirage', 'sprint', 'Is that the finish line? Yes. Go.'],
    ['Full Throttle', 'race', 'Two laps, hardly any braking.'],
    ['Sundial', 'time', 'One lap before the sun drops.', { time: 'sunset' }],
    ['Road Train', 'rush', 'Highway traffic in both directions.'],
    ['Canyon Duel', 'duel', 'One lap against a hypercar.', { boss: 'D. Rivera', bossCar: 'y7' }],
    ['Dust Devil', 'drift', 'High speed slides between the rocks.', { time: 'evening' }],
    ['Last One Standing', 'knockout', 'Five rivals, none of them slow.', { time: 'sunset' }],
    ['Truck Stop', 'busy', 'Two laps through desert traffic.', { time: 'evening' }],
    ['Coyote Hour', 'long', 'A lap and a half under the stars.', { time: 'night' }],
    ['Boss: M. Costa', 'boss', 'Costa has never seen anyone\'s tail lights here.', { time: 'sunset', boss: 'M. Costa', bossCar: 'yg' }],
  ]],
  ['Grand Prix', 'skyline', 'The Skyline Grand Prix. Every road you have driven led to this one.', 'The barrier lifts and the crowd is on its feet. You are the Zohran Racing champion.', [
    ['Opening Night', 'sprint', 'The first event under the big lights.'],
    ['Qualifying', 'time', 'One lap to earn your grid slot.'],
    ['Heat One', 'race', 'Two laps to get noticed.', { time: 'evening' }],
    ['Show Drift', 'drift', 'Entertain the stands.', { time: 'sunset' }],
    ['Semi-final Duel', 'duel', 'One lap. The loser goes home.', { boss: 'S. Tanaka', bossCar: 'lf' }],
    ['Road Not Closed', 'rush', 'Somebody forgot to stop the traffic.'],
    ['Final Knockout', 'knockout', 'Only the winner takes three stars.'],
    ['Heat Two', 'busy', 'Two laps, traffic and pressure.', { time: 'day' }],
    ['Endurance', 'race', 'Four laps. Keep it clean.', { laps: 4 }],
    ['Final: D. Novak', 'boss', 'Three laps for the championship.', { laps: 3, boss: 'D. Novak', bossCar: 'y7' }],
  ]],
];

// Rival pace per chapter, as a share of the grip limit. It climbs a little through each chapter; bosses are quicker.
const SKILL = [0.5, 0.54, 0.58, 0.615, 0.645, 0.67, 0.695, 0.72, 0.745, 0.77];

export const CHAPTERS = CHAPTER_LIST.map(([title, track, intro, outro, rows], c) => ({
  title, track, intro, outro,
  levels: rows.map(([name, kind, brief, o = {}], l) => ({
    title: name, brief, skill: SKILL[c] + l * 0.003 + (kind === 'boss' ? 0.04 : kind === 'duel' ? 0.02 : 0), ease: 0.2 - c * 0.012,
    ...KINDS[kind]({ c, track, place: c < 3 ? [4, 2, 1] : [3, 2, 1] }), ...o,
  })),
}));

export const levelId = (c, l) => `${c + 1}-${l + 1}`;
export const LEVEL_COUNT = CHAPTERS.reduce((n, c) => n + c.levels.length, 0);

/** Open when it is the first level, already has stars, or the level before it has at least one star. */
export function unlocked(progress, c, l) {
  if ((!c && !l) || progress[levelId(c, l)] > 0) return true;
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
