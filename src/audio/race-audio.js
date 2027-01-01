import { driftLevel } from '../game/kart.js';

/** The sound for one race event, or null. Only the player's kart is heard. */
export function soundFor(event, player) {
  if (event.type === 'count' || event.type === 'go') return event.type;
  if (event.kart !== player) return null;
  switch (event.type) {
    case 'jet': return 'cannon';
    case 'ring': return 'blocked';
    case 'miss': return 'wall';
    case 'touchdown': return 'smooth';
    case 'hoop': return 'turbo2';
    case 'boost': return event.level === 2 ? 'turbo2' : 'turbo1';
    case 'use': return `use-${event.item}`;
    case 'land': return event.quality === 'ok' ? 'land' : event.quality;
    case 'lap': return player.lap === 2 ? 'finalLap' : 'lap';
    case 'pickup': case 'fuel': case 'bounce': case 'cannon': case 'finish':
    case 'golden': case 'leap': case 'wall': case 'hit': case 'blocked': case 'fall': case 'reset':
      return event.type;
    default: return null;
  }
}

/** Which tune suits this moment. The countdown stays clear for its beeps. */
export function musicFor(game) {
  if (game.state === 'countdown') return null;
  if (game.state === 'menu' || game.state === 'finished') return 'menu';
  return 'race';
}

/** Watches the race each frame and turns what happens into effects. The simulation knows nothing of this. */
export function createRaceAudio(sfx) {
  let state = '';
  let countdown = 0;
  let level = 0;
  let boosting = false;
  let hidden = false;

  return {
    get muted() { return sfx.muted; },
    unlock: () => sfx.unlock(),
    toggle() {
      sfx.unlock();
      sfx.setMuted(!sfx.muted);
      sfx.play('on');
      return sfx.muted;
    },
    setHidden(value) {
      hidden = value;
      sfx.setPaused(hidden || state === 'paused');
    },
    update(game) {
      // A new race or a trip to the menu cuts off whatever was still ringing.
      const restarted = game.state === 'countdown' && game.countdown > countdown;
      if (restarted || (game.state === 'menu' && state !== 'menu')) {
        sfx.stop();
        level = 0;
        boosting = false;
      }
      countdown = game.countdown;
      state = game.state;
      sfx.setPaused(hidden || state === 'paused');
      if (state === 'paused') return;
      sfx.music(musicFor(game), game.player.boosting || game.player.turbo > 0);
      if (state === 'menu') return;

      const k = game.player;
      for (const event of game.events) {
        const name = soundFor(event, k);
        if (name) sfx.play(name);
      }
      if (state !== 'racing') return;
      // Two cues the race has no event for: a charged drift, and lighting the boost button.
      const next = k.drifting ? driftLevel(k) : 0;
      if (next > level) sfx.play(`turboReady${next}`);
      level = next;
      if (k.boosting && !boosting) sfx.play('boost');
      boosting = k.boosting;
    },
    dispose: () => sfx.dispose(),
  };
}
