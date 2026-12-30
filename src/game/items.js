import { clamp, wrapDelta, mod } from './math.js';

export const ITEM_TYPES = ['boost', 'rocket', 'shield', 'trap'];
const BOX_RESPAWN = 4;
const COOLDOWN = 1;
const ROCKET_SPEED = 58;
const ROCKET_LIFE = 5;
const TRAP_LIFE = 14;
const SHIELD_TIME = 7;

export function createItems() {
  let nextId = 1;

  const place = (track, s, lateral, lift) => {
    const p = track.pointAt(s, lateral);
    return { x: p.x, y: track.frame(s).y + track.rampHeight(s, lateral) + lift, z: p.z, heading: p.heading };
  };

  function strike(game, kart) {
    if (kart.shield > 0) {
      kart.shield = 0;
      game.events.push({ type: 'blocked', kart });
      return;
    }
    if (kart.spin > 0) return;
    kart.spin = 1.2;
    kart.turbo = 0;
    kart.vx *= 0.4;
    kart.vz *= 0.4;
    game.events.push({ type: 'hit', kart });
  }

  return {
    create(track) {
      const spots = track.itemRows.filter((s) => !track.forkAt(s))
        .flatMap((s) => [-4.5, -1.5, 1.5, 4.5].map((lateral) => ({ s, lateral })))
        .concat(track.forkBoxes);
      const boxes = spots.map(({ s, lateral }) => ({ ...place(track, s, lateral, 0), s, lateral, active: true, timer: 0 }));
      return { boxes, projectiles: [], traps: [] };
    },

    use(game, kart) {
      if (!kart.item || kart.itemCooldown > 0 || kart.spin > 0 || kart.finished || kart.flight || kart.falling) return;
      const { track, items } = game;
      const type = kart.item;
      kart.item = null;
      kart.itemCooldown = COOLDOWN;
      if (type === 'boost') kart.turbo = Math.max(kart.turbo, 1.8);
      if (type === 'shield') kart.shield = SHIELD_TIME;
      if (type === 'rocket') {
        const s = mod(kart.s + 3, track.length);
        items.projectiles.push({ id: nextId++, owner: kart.id, s, lateral: kart.lateral, life: ROCKET_LIFE, ...place(track, s, kart.lateral, 0.8) });
      }
      // Slicks dropped over thin air are simply lost.
      if (type === 'trap' && track.hasDeck(kart.s - 3.5, kart.lateral)) {
        const s = mod(kart.s - 3.5, track.length);
        items.traps.push({ id: nextId++, owner: kart.id, s, lateral: kart.lateral, life: TRAP_LIFE, age: 0, ...place(track, s, kart.lateral, 0) });
      }
      game.events.push({ type: 'use', kart, item: type });
    },

    update(game, dt, random) {
      const { track, items, karts } = game;
      const near = (a, kart, along, across) =>
        Math.abs(wrapDelta(kart.s - a.s, track.length)) < along && Math.abs(kart.lateral - a.lateral) < across;

      for (const box of items.boxes) {
        if (!box.active) {
          box.timer -= dt;
          box.active = box.timer <= 0;
          continue;
        }
        const kart = karts.find((k) => !k.finished && !k.flight && !k.falling && near(box, k, 1.8, 1.7));
        if (!kart) continue;
        box.active = false;
        box.timer = BOX_RESPAWN;
        if (!kart.item) {
          kart.item = ITEM_TYPES[Math.floor(random() * ITEM_TYPES.length)];
          game.events.push({ type: 'pickup', kart });
        }
      }

      items.projectiles = items.projectiles.filter((rocket) => {
        rocket.life -= dt;
        rocket.s = mod(rocket.s + ROCKET_SPEED * dt, track.length);
        // Home in on the closest kart ahead.
        let target = null;
        let best = 60;
        for (const k of karts) {
          const ahead = wrapDelta(k.s - rocket.s, track.length);
          if (k.id !== rocket.owner && !k.finished && ahead > -2 && ahead < best) { best = ahead; target = k; }
        }
        if (target) rocket.lateral += clamp(target.lateral - rocket.lateral, -12 * dt, 12 * dt);
        rocket.lateral = track.keepOnRoad(rocket.s, rocket.lateral);
        Object.assign(rocket, place(track, rocket.s, rocket.lateral, 0.8));
        const victim = karts.find((k) => k.id !== rocket.owner && !k.finished && !k.flight && !k.falling && near(rocket, k, 2, 1.9));
        if (victim) strike(game, victim);
        return !victim && rocket.life > 0;
      });

      items.traps = items.traps.filter((trap) => {
        trap.life -= dt;
        trap.age += dt;
        const victim = karts.find((k) => !k.airborne && !k.finished && (k.id !== trap.owner || trap.age > 1.5) && near(trap, k, 1.6, 1.8));
        if (victim) strike(game, victim);
        return !victim && trap.life > 0;
      });
    },
  };
}
