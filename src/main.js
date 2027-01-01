import './ui/styles.css';
import { createTrack } from './game/track.js';
import { createGame } from './game/game.js';
import { createAI } from './game/ai.js';
import { createItems } from './game/items.js';
import { createGhostStore } from './game/ghost.js';
import { createInput } from './input.js';
import { createSfx } from './audio/sfx.js';
import { createRaceAudio } from './audio/race-audio.js';
import { createView } from './render/view.js';
import { createUI } from './ui/ui.js';

const sessions = new Map();
function courseSession(id) {
  if (!sessions.has(id)) {
    sessions.set(id, createGame(createTrack(id), {
      // The airborne detour adds distance. Keep earlier road-only records intact.
      controller: createAI(), items: createItems(), ghosts: createGhostStore(undefined, 'jet.' + id),
    }));
  }
  return sessions.get(id);
}
let game = courseSession('ring');
const canvas = document.getElementById('game-canvas');
let view = createView(canvas, game.track);

const audio = createRaceAudio(createSfx());
// Browsers, iPhones especially, only allow sound to start from a tap, click or key press.
const gestures = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
const unlock = () => audio.unlock();
for (const type of gestures) window.addEventListener(type, unlock, { capture: true });

const input = createInput({
  onPause: () => (game.state === 'paused' ? game.resume() : game.pause()),
});
const start = () => {
  view ??= createView(canvas, game.track);
  if (!view) return;
  input.clear();
  game.start();
};
const ui = createUI(document.getElementById('ui'), {
  track: game.track,
  onSelectCourse: (id) => {
    if (game.state !== 'menu') return;
    game = courseSession(id);
    view?.setTrack(game.track);
    ui.setTrack(game.track);
    if (import.meta.env.DEV) window.__race = game;
  },
  onStart: start,
  onRestart: start,
  onResume: () => game.resume(),
  onPause: () => game.pause(),
  onMenu: () => game.toMenu(),
  setTouch: input.setTouch,
  press: input.press,
  sound: audio,
});

const resize = () => view?.resize();
const hide = () => {
  if (document.hidden) game.pause();
  // Frames stop in a background tab, so the audio is told directly.
  audio.setHidden(document.hidden);
};
window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', hide);

let last = performance.now();
let frameId = 0;
function frame(now) {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  game.step(input.read(), dt);
  audio.update(game);
  ui.update(game, dt);
  view?.update(game, dt);
  frameId = requestAnimationFrame(frame);
}
frameId = requestAnimationFrame(frame);

// Lets automated checks read race state during development.
if (import.meta.env.DEV) window.__race = game;

import.meta.hot?.dispose(() => {
  cancelAnimationFrame(frameId);
  window.removeEventListener('resize', resize);
  document.removeEventListener('visibilitychange', hide);
  input.dispose();
  ui.dispose();
  view?.dispose();
  for (const type of gestures) window.removeEventListener(type, unlock, { capture: true });
  audio.dispose();
});
