import { LAPS, RACERS } from './config.js';
import { createKart, updateKart, resetKart, collideKarts, collideHazards, NO_INPUT } from './kart.js';
import { updateProgress, updatePositions } from './race.js';
import { seededRandom, wrapDelta } from './math.js';
import { GHOST_INTERVAL, ghostAt, ghostFrame } from './ghost.js';

const MAX_STEP = 1 / 60;
// Every race rolls new hazards unless a seed is fixed.
const GRID = [[-24, 3], [-9, -3], [-12, 3], [-15, -3], [-18, 3], [-21, -3]];

/**
 * The whole race simulation, free of DOM and rendering so it can be tested headless.
 * state: 'menu' | 'countdown' | 'racing' | 'paused' | 'finished'
 */
export function createGame(track, { seed = null, opponents = RACERS.length - 1, controller = null, items = null, ghosts = null } = {}) {
  const game = {
    state: 'menu', track, karts: [], player: null, time: 0, countdown: 0, goTimer: 0,
    events: [], results: [], items: { boxes: [], projectiles: [], traps: [] },
    // best: the fastest finished race. ghost: where it is right now. record: how the last finish compared.
    best: ghosts?.load(track.length) ?? null, ghost: null, record: null,
  };
  let frames = [];
  let warnedLap = -1;				 
  let resumeTo = 'racing';
  let random = seededRandom(seed);

  let race = 0;

  function setup() {
    const roll = seed ?? Math.floor(Math.random() * 1e6) + race++;
    random = seededRandom(roll);
    track.time = 0;
    track.shuffle(roll);
    game.seed = roll;
    game.karts = RACERS.slice(0, opponents + 1).map((info, id) =>
      // Negative offsets put the grid just behind the start line.
      createKart(track, id, info, track.length + GRID[id][0], GRID[id][1]));
    for (const kart of game.karts) kart.dist = GRID[kart.id][0];
    game.player = game.karts[0];
    game.time = 0;
    game.goTimer = 0;
    game.events = [];
    game.results = [];
    game.items = items ? items.create(track) : { boxes: [], projectiles: [], traps: [] };
    controller?.reset(game.karts);
    updatePositions(game.karts);
    frames = [ghostFrame(game.player, 0)];
    game.ghost = null;
    game.record = null;
	warnedLap = -1;			   
  }

  /** The golden mushroom follows the player's lap, so everyone sees the same thing. */
  const shine = () => { track.golden = !game.player.finished && !!track.luck[game.player.lap]; };
  function record() {
    const { player } = game;
    if (player.finished || game.time - frames[frames.length - 1][0] >= GHOST_INTERVAL - 1e-6) frames.push(ghostFrame(player, game.time));
    game.ghost = game.best && ghostAt(game.best, game.time, track.length, track);
  }

  function keepIfFastest() {
    const time = game.player.finishTime;
    const previous = game.best?.time ?? null;
    const isNew = previous === null || time < previous;
    game.record = { isNew, previous };
    if (!isNew) return;
    game.best = { length: track.length, time, frames };
    ghosts?.save(game.best);
  }

  game.start = () => { setup(); game.ghost = game.best && ghostAt(game.best, 0, track.length, track); shine(); game.countdown = 3.5; game.state = 'countdown'; };
  game.toMenu = () => { setup(); game.state = 'menu'; };
  game.pause = () => {
    if (game.state === 'racing' || game.state === 'countdown') { resumeTo = game.state; game.state = 'paused'; }
  };
  game.resume = () => { if (game.state === 'paused') game.state = resumeTo; };

  function finishRace() {
    const remaining = LAPS * track.length;
    game.results = updatePositions(game.karts).map((k) => ({
      id: k.id, name: k.name, color: k.color, position: k.position,
      // Racers still on track get a projected time.
      time: k.finished ? k.finishTime : game.time + Math.max(1, remaining - k.dist) / 30,
      best: k.lapTimes.length ? Math.min(...k.lapTimes) : null,
      estimated: !k.finished, isPlayer: k.isPlayer,
    }));
    keepIfFastest();
    game.ghost = null;
    game.state = 'finished';
  }

  function tick(playerInput, dt) {
    if (game.state === 'countdown') {
      const before = Math.ceil(game.countdown);
      game.countdown -= dt;
      track.time = 0;
      if (Math.ceil(game.countdown) !== before && game.countdown > 0) game.events.push({ type: 'count' });
      if (game.countdown <= 0) {
        game.countdown = 0;
        game.goTimer = 1.2;
        game.state = 'racing';
        game.events.push({ type: 'go' });
      }
      return;
    }
    game.time += dt;
    track.time = game.time;
    game.goTimer = Math.max(0, game.goTimer - dt);

	shine();		
    for (const kart of game.karts) {
      let input = kart.isPlayer ? playerInput : controller?.drive(kart, game, dt, random) ?? NO_INPUT;
      if (input.reset && !kart.flight) { resetKart(kart, track); game.events.push({ type: 'reset', kart }); }
      if (kart.finished && kart.isPlayer) input = NO_INPUT;
      const speedScale = controller && !kart.isPlayer ? controller.speedScale(kart, game) : 1;
      const result = updateKart(kart, input, dt, track, speedScale);
      if (result.jetEvent) game.events.push({ type: result.jetEvent, kart, hits: result.hits });
      if (result.turboStarted) game.events.push({ type: 'boost', kart, level: result.turboStarted });
      if (result.hitWall > 6) game.events.push({ type: 'wall', kart });
      if (result.fell) game.events.push({ type: 'fall', kart });
      if (result.launched) game.events.push({ type: 'launch', kart });
      if (result.landed) game.events.push({ type: 'land', kart, quality: result.landed, leap: result.leapt });
      if (result.fuelled) game.events.push({ type: 'fuel', kart });
      if (result.hoop) game.events.push({ type: 'hoop', kart });
      const lane = track.lane(kart.s, kart.lateral);
      const route = lane && lane.k > 0.5 ? lane.type : null;
      if (route && route !== kart.route) game.events.push({ type: 'route', kart, route });
      kart.route = route;
      const progress = updateProgress(kart, result.travelled, track, game.time);
      if (progress) game.events.push({ type: progress, kart });
      if (items && input.useItem) items.use(game, kart);
    }
    collideKarts(game.karts);
    game.events.push(...collideHazards(game.karts, track));
    items?.update(game, dt, random);
   // Give the player time to line up for the golden mushroom.
    const { player } = game;
    const ahead = track.lucky ? wrapDelta(track.lucky.s - player.s, track.length) : -1;
    shine();
    if (track.golden && !player.flight && warnedLap !== player.lap && ahead > 0 && ahead < 140) {
      warnedLap = player.lap;
      game.events.push({ type: 'golden', kart: player });
    }
    updatePositions(game.karts);
    record();
    if (game.player.finished) finishRace();
  }

  /** Advance the race by a frame. Events produced during the frame are left in game.events. */
  game.step = (playerInput, frameDt) => {
    game.events = [];
    if (game.state !== 'countdown' && game.state !== 'racing') return;
    let left = Math.min(frameDt, 0.1);
    let input = playerInput;
    while (left > 1e-6 && (game.state === 'countdown' || game.state === 'racing')) {
      const dt = Math.min(left, MAX_STEP);
      tick(input, dt);
      left -= dt;
      // One-shot actions must only fire once per frame.
      if (input.reset || input.useItem) input = { ...input, reset: false, useItem: false };
    }
  };

  setup();
  return game;
}
