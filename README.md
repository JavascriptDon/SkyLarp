# Skylarp Kart Grand Prix

A browser-based 3D kart racer set in deep space, built with vanilla JavaScript and Three.js. Race six karts across a three-lap floating circuit with no backend or external assets at runtime.

## Features

- Full 3D racing circuit with hills, banks, jumps, ice, collapsing sections, bouncy roads, and other hazards
- Drifting, chargeable mini-turbos, fuel boosts, ramps, and clean-landing bonuses
- Four race items: **boost**, **rocket**, **shield**, and **slick trap**
- Five opponents with lightweight AI
- Three route forks that offer different tradeoffs:
  - **Turbo Sky Road** — a raised, fast route
  - **Prize Road** — a railed route with extra item opportunities
  - **Bouncy Dip** — a lower, springy route
- Randomized hazards and track variants for each race
- Lap times, best times, race positions, race results, and a saved personal ghost
- Procedurally synthesized music and sound effects
- Keyboard and touch controls
- Responsive HUD, minimap, pause menu, and race-state screens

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

### Driving tips

- Release drift after charging it to earn a mini-turbo.
- Hold boost only when the boost gauge has fuel.
- Build extra speed from downhills and smooth landings.
- Fuel is required to clear the broken section of the mega jump.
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

The Node test suite covers driving physics, laps and race state, AI, ghost data, audio, and items.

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
