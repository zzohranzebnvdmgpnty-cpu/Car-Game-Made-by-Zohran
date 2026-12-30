# ZOHRAN RACING

A 3D racing game for iPhone Safari (landscape), also playable on desktop. Built with Three.js and WebGL. No build step.

## Play it

Serve the folder with any static web server and open `index.html`:

```
python3 -m http.server 8000
```

For an iPhone, host the folder on any HTTPS static host (for example GitHub Pages: Settings, Pages, deploy from a branch). HTTPS is needed because iOS only gives tilt data to secure pages. In Safari use Share, Add to Home Screen to play full screen. Needs iOS 16.4 or newer.

## What is in it

- 7 playable cars with modelled cockpits, and a garage with paint, finish, rims, window tint and underglow
- 10 circuits across city, mountain, coast and desert (Metro Skyway, Alpine Pass, Azure Coast, Midnight City, Tunnel Run, Harbour Ring, Glacier Climb, Palm Cape, Red Rock Canyon, Skyline Grand Prix); each at day, sunset, evening or night
- 100-level career in ten chapters, with stars, duels and bosses
- 6 modes: Circuit Race, Elimination, Time Trial (with ghost), Traffic Rush, Drift Challenge, Free Drive
- 3 steering options: touch buttons, on-screen wheel, iPhone tilt. Plus accelerator, brake, nitro, reverse, optional automatic throttle
- 4 cameras: chase, far, bonnet, cockpit

| Action | Touch | Keyboard | Gamepad |
| --- | --- | --- | --- |
| Steer | buttons, wheel or tilt | arrows / A D | left stick |
| Accelerate, brake | GAS, BRAKE | up / down, W / S | triggers |
| Drift | brake while turning at speed | Space | B |
| Nitro | bolt | Shift or N | A |
| Reverse | R, or hold brake at rest | R | X |
| Camera, pause | top right | C, Esc | |

## Code

| Folder | Contents |
| --- | --- |
| `src/car` | physics, controls, camera, car model, effects |
| `src/world` | track, road, terrain, scenery, sky, textures |
| `src/race` | rules and modes, rivals and traffic |
| `src/ui` | menus, garage, HUD |
| `src/core` | asset loading, audio, saved settings |
| `src/data` | cars and circuits |

## Tests

```
node --import ./tests/hooks.mjs tests/physics.mjs
node --import ./tests/hooks.mjs tests/race.mjs
node --import ./tests/hooks.mjs tests/drift.mjs
```

Browser tests need Playwright and the folder served on port 8123: `node tests/browser/controls.cjs buttons` (or `wheel`, `tilt`), `node tests/browser/event.cjs circuit city day y7`, `node tests/browser/memory.cjs`, `node tests/browser/career.cjs`, `node tests/browser/hosted-tilt.cjs`.

Needs Node 22.15 or newer. `tests/viewer.html` and `tests/world.html` are visual checks for models and circuits.

Third-party work and licences: [CREDITS.md](CREDITS.md).

## Career

Ten chapters of ten levels, each worth up to three stars. Levels, story text and star targets are in `src/data/career.js`; the start, finish and checkpoint arches are in `src/world/finishLine.js`; the steering wheel designs are in `src/ui/wheels.js`. `node --import ./tests/hooks.mjs tests/career.mjs` plays every level at three driving standards (add a chapter number to run one).
