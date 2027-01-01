# SKYLARP

A browser-based 3D kart racer built with vanilla JavaScript and Three.js. Use the footer circuit switcher to choose Kepler Ring, Kepler Velocity, or Kepler Loop, then race five opponents over three laps. Velocity opens with a 250-metre straight and wider banked turns, while Loop adds a 48-metre vertical loop. Each circuit keeps its own record and personal ghost.

## Features

Each lap includes a jet run. Launch arrows automatically deploy the wings. Steer with A/D, the arrow keys or the touch controls to line up with the next cyan ring. Altitude and landing are automatic. Boost for speed or brake to buy time between rings. Each hit restores fuel and adds speed. Each miss slows the jet. A perfect six earns a landing turbo. The results show your total out of 18. Flight records are saved separately from older road-only runs.

[!Gameplay](./SKYLARP_Gameplay_Trailer.mp4)

Open **SkyLarp.html** directly to play offline. To rebuild it from source, run `npm run standalone`.

- Three orbital circuits: Kepler Ring, Kepler Velocity, and Kepler Loop
- Banked turns, jumps, ice, moving hazards, wobbly and collapsing road sections, and a vertical loop
- Drifting, chargeable mini-turbos, fuel boosts, ramps, and clean-landing bonuses
- Four race items: **boost**, **rocket**, **shield**, and **slick trap**
- Five opponents with lightweight AI
- A launch piston that can send racers over the causeway; the golden mushroom leap is selected per lap
- A timed cannon shortcut and accelerator gates that provide a one-time turbo and boost-fuel refill
- Three route forks that offer different tradeoffs:
  - **Express Line** — a raised, fast route
  - **Cargo Lane** — a railed route with extra item opportunities
  - **Transfer Lane** — a lower, springy route
- Seeded fork spans and elevations, hazard patterns, accelerator positions, and cannon timing for every race
- Lap times, best times, race positions, race results, and a saved personal ghost for each circuit
- Procedurally synthesized music and sound effects
- Race events, countdown cues, drift charge feedback, and sound-effect mute controls
- Keyboard and touch controls
- Responsive HUD, course switcher, minimap, pause menu, race results, and the launch-piston and route notifications

## Controls

| Action | Keyboard |
| --- | --- |
| Accelerate | `W` or `Up Arrow` |
| Brake / reverse | `S` or `Down Arrow` |
| Steer | `A` / `D` or `Left Arrow` / `Right Arrow` |
| Drift | Hold `Space` while steering |
| Boost | Hold `Shift` |
| Use item | `E` |
| Reset kart | `R` |
| Pause / resume | `Esc` |

On touch devices, on-screen steering, pedal, drift, boost, item, and reset controls appear while racing.

On small screens, your position appears on a dark badge above the lap counter. The countdown, route notices, and wrong-way warnings appear directly below the race clock, keeping the road ahead visible. Lap and best times reappear when the message clears.

### Driving tips

- Release drift after charging it to earn a mini-turbo.
- Hold boost only when the boost gauge has fuel.
- Build extra speed from downhills and smooth landings.
- Fuel is required to clear the broken section of the mega jump.
- When “Launch piston active” appears, follow its left or right cue to take the shortcut over the causeway.
- Use `R` to return to the track after a difficult fall or reset.

## Getting started

Node.js 20 or newer is recommended.

```bash
npm install
npm run dev
```

Vite will print the local development URL, usually `http://localhost:5173`.

Create a production build with:

```bash
npm run build
npm run serve
```

## Testing

```bash
npm test
```

The Node test suite covers driving physics, laps and race state, AI, ghost data, audio, items, seeded layouts, accelerator gates, cannon shortcuts, and launch-piston/leap behavior.

## Project structure

```text
src/
├── audio/       Synthesized race music, sound effects, and race-event audio
├── game/        DOM-free race simulation, physics, AI, track, items, and state
├── render/      Three.js scene, camera, karts, scenery, effects, and hazards
├── ui/          Menus, HUD, minimap, results, icons, styles, and touch controls
├── input.js     Keyboard and touch input
└── main.js      Application setup and animation loop

test/           Headless Node tests
public/         Static public assets
```

Key modules:

- `src/game/game.js` — race state and frame loop
- `src/game/kart.js` — kart movement and physics
- `src/game/track.js` — circuit geometry, route forks, and randomized hazards
- `src/game/race.js` — lap progress and race positions
- `src/game/items.js` — item boxes, projectiles, and traps
- `src/render/view.js` — Three.js scene and camera integration
- `src/ui/ui.js` — menus, HUD, minimap, and results

## Technology

- Vanilla JavaScript ES modules
- Three.js
- Vite
- Node.js test runner
