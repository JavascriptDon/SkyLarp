import { ROUTES } from '../game/track.js';
import { ICONS, LOGO } from './icons.js';

const LAPS = 3;
const SVG = 'http://www.w3.org/2000/svg';
const ITEM_NAMES = { boost: 'Boost', rocket: 'Rocket', shield: 'Shield', trap: 'Slick' };
const KEYS = [
  [['W', 'Up'], 'Accelerate'], [['S', 'Down'], 'Brake, reverse'], [['A', 'D'], 'Steer, or use arrows'], [['Space'], 'Hold to drift'],
  [['Shift'], 'Boost'], [['E'], 'Use item'], [['R'], 'Reset kart'], [['Esc'], 'Pause'],
];
const suffix = (n) => ['th', 'st', 'nd', 'rd'][n] ?? 'th';

export function formatTime(t) {
  if (t == null || !Number.isFinite(t)) return '-:--.--';
  const c = Math.floor(Math.max(0, t) * 100 + 1e-6);
  return `${Math.floor(c / 6000)}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`;
}

const TEMPLATE = `
<section class="menu" data-ref="menu" aria-label="Main menu">
  <button type="button" class="round sound menu-sound" data-ref="menuSound"></button>
  <div class="menu-column">
    <h1>${LOGO}</h1>
    <p class="pitch">Three laps in deep space. Keep your speed up, or fall.</p>
    <div class="menu-actions">
      <button type="button" class="button primary big" data-ref="start">${ICONS.play}<span>Start race</span></button>
      <button type="button" class="button plain controls-toggle" data-ref="toggle" aria-expanded="false" aria-controls="controls">Controls</button>
    </div>
    <div class="controls" id="controls" data-ref="controls">
      <h2>Controls</h2>
      <dl>${KEYS.map(([keys, label]) => `<div><dt>${keys.map((k) => `<kbd>${k}</kbd>`).join('')}</dt><dd>${label}</dd></div>`).join('')}</dl>
      <p>Downhills, drifts and clean landings build speed. Grab the boost fuel and hold Shift to clear the broken road. On a touch screen, driving buttons appear when the race begins.</p>
    </div>
  </div>
</section>

<section class="hud" data-ref="hud" aria-label="Race display">
  <div class="standing">
    <div class="place" data-ref="place"><b data-ref="position">1</b><span><i data-ref="suffix">st</i><small data-ref="field">of 6</small></span></div>
    <div class="lap">Lap <b data-ref="lap">1</b><span>/${LAPS}</span></div>
  </div>
  <div class="times">
    <b class="clock" data-ref="time">0:00.00</b>
    <span class="splits"><span>Lap <em data-ref="current">0:00.00</em></span><span>Best <em data-ref="best">-:--.--</em></span></span>
  </div>
  <div class="corner">
    <div class="corner-buttons">
      <button type="button" class="round" data-ref="pause" aria-label="Pause">${ICONS.pause}</button>
      <button type="button" class="round sound" data-ref="sound"></button>
    </div>
    <svg class="map" data-ref="map" aria-label="Circuit map" role="img"></svg>
  </div>
  <div class="slot" data-ref="slot"><div class="slot-icon" data-ref="slotIcon"></div><span data-ref="slotName">No item</span><kbd>E</kbd></div>
  <div class="dash" data-ref="dash">
    <svg class="dial" viewBox="0 0 200 128" aria-hidden="true">
      <path d="M22 116A80 80 0 1 1 178 116" class="dial-back"/><path d="M22 116A80 80 0 1 1 178 116" class="dial-fill" pathLength="100" data-ref="dial"/>
    </svg>
    <div class="speed"><b data-ref="speed">0</b><span>km/h</span></div>
    <div class="gauge boost"><span>Boost</span><div><i data-ref="boost"></i></div></div>
    <div class="gauge drift" data-ref="drift"><span data-ref="driftText">Drift</span><div><i data-ref="driftFill"></i><u></u></div></div>
  </div>
  <div class="rush" data-ref="rush"></div>
</section>

<div class="count" data-ref="count" aria-live="assertive">
  <div class="lights" aria-hidden="true"><i></i><i></i><i></i></div>
  <b data-ref="number"></b>
</div>
<div class="wrong" data-ref="wrong" role="alert">${ICONS.turn}<span>Wrong way</span></div>
<div class="banner" data-ref="banner" role="status"><b data-ref="bannerTitle"></b><span data-ref="bannerText"></span></div>

<section class="touch" data-ref="touch" aria-label="Touch controls">
  <div class="pad steer">
    <button type="button" data-hold="left" aria-label="Steer left">${ICONS.left}</button>
    <button type="button" data-hold="right" aria-label="Steer right">${ICONS.right}</button>
  </div>
  <button type="button" class="reset" data-press="reset" aria-label="Reset kart">${ICONS.reset}</button>
  <div class="pad pedals">
    <button type="button" class="item" data-press="useItem" aria-label="Use item" data-ref="touchItem"></button>
    <button type="button" class="turbo" data-hold="boost">Boost</button>
    <button type="button" class="slide" data-hold="drift">Drift</button>
    <button type="button" class="brake" data-hold="brake">Brake</button>
    <button type="button" class="go" data-hold="throttle">Go</button>
  </div>
</section>

<section class="overlay pause" data-ref="paused" role="dialog" aria-modal="true" aria-labelledby="pause-title">
  <div class="card">
    <h2 id="pause-title">Pit stop</h2>
    <p>The race is holding right where you left it.</p>
    <button type="button" class="button primary" data-ref="resume">Resume</button>
    <button type="button" class="button plain" data-ref="restart">Restart race</button>
    <button type="button" class="button plain" data-ref="pauseMenu">Main menu</button>
  </div>
</section>

<section class="overlay results" data-ref="results" role="dialog" aria-modal="true" aria-labelledby="results-title">
  <div class="card">
    <header><p class="medal" data-ref="medal"></p><h2 id="results-title" data-ref="resultTitle"></h2></header>
    <div class="totals"><p>Race time <b data-ref="total"></b></p><p>Best lap <b data-ref="fastest"></b></p></div>
    <p class="record" data-ref="record"></p>
    <table><thead><tr><th>Pos</th><th>Driver</th><th>Best lap</th><th>Time</th></tr></thead><tbody data-ref="rows"></tbody></table>
    <p class="note" data-ref="note">Times marked "est." belong to racers who were still on track.</p>
    <footer><button type="button" class="button primary" data-ref="again">Race again</button><button type="button" class="button plain" data-ref="resultMenu">Main menu</button></footer>
  </div>
</section>`;

export function createUI(root, { track, onStart, onRestart, onResume, onPause, onMenu, setTouch, press, sound }) {
  root.innerHTML = TEMPLATE;
  const el = Object.fromEntries([...root.querySelectorAll('[data-ref]')].map((n) => [n.dataset.ref, n]));
  const listeners = new AbortController();
  const { signal } = listeners;

  // Writes reach the DOM only when a value really changes.
  const memo = new Map();
  const changed = (key, value) => { if (memo.get(key) === value) return false; memo.set(key, value); return true; };
  const text = (name, value) => { if (changed(`t:${name}`, value)) el[name].textContent = value; };
  const flag = (node, name, on) => { if (changed(`c:${node.dataset.ref ?? 'root'}:${name}`, on)) node.classList.toggle(name, on); };
  const fill = (name, value) => { const v = value.toFixed(3); if (changed(`f:${name}`, v)) el[name].style.transform = `scaleX(${v})`; };

  // Buttons
  const click = (node, run) => node.addEventListener('click', () => { node.blur(); run(); }, { signal });
  click(el.start, onStart);
  click(el.pause, onPause);
  click(el.resume, onResume);
  click(el.restart, onRestart);
  click(el.again, onRestart);
  click(el.pauseMenu, onMenu);
  click(el.resultMenu, onMenu);
  click(el.toggle, () => { const open = el.controls.classList.toggle('open'); el.toggle.setAttribute('aria-expanded', String(open)); });

  function showSound() {
    for (const node of [el.sound, el.menuSound]) {
      node.innerHTML = sound.muted ? ICONS.muted : ICONS.sound;
      node.setAttribute('aria-label', sound.muted ? 'Turn sound on' : 'Turn sound off');
      node.title = sound.muted ? 'Sound off' : 'Sound on';
    }
  }
  for (const node of [el.sound, el.menuSound]) click(node, () => { sound.toggle(); showSound(); });
  showSound();

  // Touch controls: every hold button tracks the pointers resting on it.
  const setTouchMode = () => root.classList.add('is-touch');
  if (window.matchMedia('(pointer: coarse)').matches) setTouchMode();
  window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') setTouchMode(); }, { signal });
  const releases = [];
  for (const button of root.querySelectorAll('[data-hold]')) {
    const pointers = new Set();
    const name = button.dataset.hold;
    const release = (e) => {
      if (!pointers.delete(e.pointerId) || pointers.size) return;
      button.classList.remove('down');
      setTouch(name, false);
    };
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { button.setPointerCapture(e.pointerId); } catch { /* the pointer has already gone */ }
      pointers.add(e.pointerId);
      button.classList.add('down');
      setTouch(name, true);
    }, { signal });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, release, { signal });
    releases.push(() => { pointers.clear(); button.classList.remove('down'); setTouch(name, false); });
  }
  for (const button of root.querySelectorAll('[data-press]')) {
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      button.classList.add('down');
      press(button.dataset.press);
    }, { signal });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(type, () => button.classList.remove('down'), { signal });
  }
  el.touch.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  const releaseAll = () => releases.forEach((r) => r());
  window.addEventListener('blur', releaseAll, { signal });

  // Minimap. North is +z and east is -x, matching what the driver sees from the grid.
  const xs = track.samples.map((p) => -p.x);
  const ys = track.samples.map((p) => -p.z);
  const pad = 24;
  const [minX, minY] = [Math.min(...xs) - pad, Math.min(...ys) - pad];
  el.map.setAttribute('viewBox', `${minX} ${minY} ${Math.max(...xs) + pad - minX} ${Math.max(...ys) + pad - minY}`);
  const shape = (tag, attrs) => { const n = document.createElementNS(SVG, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); el.map.append(n); return n; };
  const d = `M${track.samples.filter((_, i) => i % 4 === 0).map((p) => `${(-p.x).toFixed(1)} ${(-p.z).toFixed(1)}`).join('L')}Z`;
  const base = [shape('path', { d, class: 'map-edge' }), shape('path', { d, class: 'map-road' })];
  const broken = track.samples.filter((p) => p.s > track.jump.lip && p.s < track.jump.end);
  shape('path', { d: `M${broken.map((p) => `${(-p.x).toFixed(1)} ${(-p.z).toFixed(1)}`).join('L')}`, fill: 'none', stroke: '#ff2d55', 'stroke-width': 16 });
  const start = track.samples[0];
  shape('line', { x1: -(start.x - start.rx * 17), y1: -(start.z - start.rz * 17), x2: -(start.x + start.rx * 17), y2: -(start.z + start.rz * 17), class: 'map-line' });
  // Forks are redrawn each race: the gap between the routes, then each route in its own colour.
  const routes = document.createElementNS(SVG, 'g');
  el.map.append(routes);
  function drawForks() {
    routes.replaceChildren();
    // The single road stops where it splits, and carries on where the routes rejoin.
    let gapped = '';
    let pen = 'M';
    for (let i = 0; i <= track.samples.length; i += 2) {
      const p = track.samples[i % track.samples.length];
      if (track.forkAt(p.s)) { pen = 'M'; continue; }
      gapped += `${pen}${(-p.x).toFixed(1)} ${(-p.z).toFixed(1)}`;
      pen = 'L';
    }
    for (const path of base) path.setAttribute('d', gapped);
    for (const fork of track.forks.filter((f) => f.open)) {
      const line = (side) => {
        const pts = [];
        for (let s = fork.from; s <= fork.to; s += 4) {
          // Spread wider than the road itself so the split is readable at this size.
          const lane = track.lane(Math.max(fork.from + 0.01, Math.min(s, fork.to - 0.01)), side || 1);
          const p = track.pointAt(s, side ? side * lane.k * 34 : 0);
          pts.push(`${(-p.x).toFixed(1)} ${(-p.z).toFixed(1)}`);
        }
        return `M${pts.join('L')}`;
      };
      for (const side of [-1, 1]) {
        const path = document.createElementNS(SVG, 'path');
        for (const [name, value] of Object.entries({ d: line(side), fill: 'none', stroke: ROUTES[fork.lanes[side]].colour, 'stroke-width': 13, 'stroke-linecap': 'round' })) path.setAttribute(name, value);
        routes.append(path);
      }
    }
  }
  let drawn = null;

  const dots = [];
  const ghostDot = shape('circle', { r: 10, class: 'dot ghost' });
  function updateMap(karts, ghost) {
    ghostDot.style.display = ghost ? '' : 'none';
    if (ghost) ghostDot.setAttribute('transform', `translate(${(-ghost.x).toFixed(1)} ${(-ghost.z).toFixed(1)})`);
    if (drawn !== track.boostPads) { drawn = track.boostPads; drawForks(); }
    for (let i = karts.length - 1; i >= 0; i--) {
      const k = karts[i];
      // Created back to front so the player's marker is always on top.
      dots[i] ??= shape('circle', { r: k.isPlayer ? 13 : 9, class: k.isPlayer ? 'dot you' : 'dot' });
      if (changed(`dc:${i}`, k.color)) dots[i].setAttribute('fill', k.color);
      const where = `translate(${(-k.x).toFixed(1)} ${(-k.z).toFixed(1)})`;
      if (changed(`d:${i}`, where)) dots[i].setAttribute('transform', where);
    }
    dots.forEach((dot, i) => { if (changed(`dv:${i}`, i < karts.length)) dot.style.display = i < karts.length ? '' : 'none'; });
  }

  let state = '';
  let bannerLeft = 0;
  let resultsDelay = 0;
  let wrongFor = 0;
  let lastItem;

  function banner(title, detail, seconds = 2.4) {
    text('bannerTitle', title);
    text('bannerText', detail);
    bannerLeft = seconds;
    // Restart the entrance animation when banners follow each other closely.
    el.banner.classList.remove('show');
    void el.banner.offsetWidth;
    el.banner.classList.add('show');
  }

  function fillResults(game) {
    const me = game.results.find((r) => r.isPlayer);
    const place = me?.position ?? 1;
    text('medal', `${place}${suffix(place)}`);
    text('resultTitle', ['You win the Grand Prix', 'So close to the top step', 'On the podium', 'Good drive'][place - 1] ?? 'You made it home');
    text('total', formatTime(me?.time));
    text('fastest', formatTime(me?.best));
    const { record } = game;
    el.record.hidden = !record;
    if (record) {
      const gap = record.previous === null ? 0 : Math.abs(record.previous - me.time).toFixed(2);
      text('record', !record.isNew ? `${gap}s behind your record of ${formatTime(record.previous)}`
        : record.previous === null ? 'First record set. Race its ghost next time.' : `New record, ${gap}s faster. Race its ghost next time.`);
    }
    el.medal.dataset.place = String(Math.min(place, 4));
    el.rows.replaceChildren(...game.results.map((r, i) => {
      const row = document.createElement('tr');
      row.className = r.isPlayer ? 'you' : '';
      row.style.setProperty('--i', String(i));
      const cells = [String(r.position), r.name, formatTime(r.best), formatTime(r.time)].map((value, j) => {
        const cell = document.createElement('td');
        if (j === 1) { const swatch = document.createElement('i'); swatch.style.background = r.color; cell.append(swatch); }
        cell.append(value);
        if (j === 3 && r.estimated) { const est = document.createElement('small'); est.textContent = 'est.'; cell.append(' ', est); }
        return cell;
      });
      row.append(...cells);
      return row;
    }));
    el.note.hidden = !game.results.some((r) => r.estimated);
  }

  function enter(next, game) {
    const previous = state;
    state = next;
    root.dataset.state = next;
    if (next !== 'racing') releaseAll();
    if (next === 'menu') { bannerLeft = 0; el.start.focus({ preventScroll: true }); }
    if (next === 'paused') el.resume.focus({ preventScroll: true });
    if (next === 'countdown' && previous !== 'paused') bannerLeft = 0;
    if (next === 'finished') { fillResults(game); resultsDelay = 1.6; bannerLeft = 0; }
    flag(el.results, 'open', false);
    if (document.activeElement instanceof HTMLButtonElement && (next === 'racing' || next === 'countdown')) document.activeElement.blur();
  }

  function updateHud(game, dt) {
    const k = game.player;
    const speed = Math.round(Math.abs(k.speed) * 3.6);
    text('speed', String(speed));
    const dial = (Math.min(1, speed / 195) * 100).toFixed(1);
    if (changed('dial', dial)) el.dial.style.strokeDashoffset = String(100 - dial);
    fill('boost', k.boostMeter);
    flag(el.dash, 'fast', k.boosting || k.turbo > 0);
    flag(el.rush, 'on', game.state === 'racing' && (k.boosting || k.turbo > 0 || k.speed > 37));

    const level = k.drifting ? (k.driftCharge >= 1.7 ? 2 : k.driftCharge >= 0.75 ? 1 : 0) : -1;
    fill('driftFill', k.drifting ? Math.min(1, k.driftCharge / 1.7) : 0);
    if (changed('level', level)) {
      el.drift.dataset.level = String(level);
      text('driftText', ['Drift', 'Charging', 'Turbo ready', 'Big turbo ready'][level + 1]);
    }

    if (changed('place', k.position)) {
      text('position', String(k.position));
      text('suffix', suffix(k.position));
      el.place.animate?.([{ transform: 'scale(1.28)' }, { transform: 'scale(1)' }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    text('field', `of ${game.karts.length}`);
    text('lap', String(Math.min(k.lap + 1, LAPS)));
    text('time', formatTime(game.time));
    text('current', formatTime(k.finished ? k.lapTimes[k.lapTimes.length - 1] : game.time - k.lapStart));
    text('best', formatTime(k.lapTimes.length ? Math.min(...k.lapTimes) : null));

    if (k.item !== lastItem) {
      lastItem = k.item;
      el.slotIcon.innerHTML = ICONS[k.item] ?? '';
      el.touchItem.innerHTML = ICONS[k.item] ?? 'Item';
      text('slotName', k.item ? ITEM_NAMES[k.item] ?? k.item : 'No item');
      flag(el.slot, 'full', !!k.item);
      flag(el.touchItem, 'full', !!k.item);
    }

    wrongFor = k.wrongWay && game.state === 'racing' ? wrongFor + dt : 0;
    flag(el.wrong, 'show', wrongFor > 0.35);
    updateMap(game.karts, game.ghost);
  }

  function updateCount(game) {
    const counting = game.state === 'countdown';
    const go = game.state === 'racing' && game.goTimer > 0;
    const n = counting ? Math.ceil(game.countdown) : 0;
    flag(el.count, 'show', counting || go);
    const key = go ? 'go' : counting ? String(n) : '';
    if (!changed('count', key) || !key) return;
    el.count.dataset.lit = go ? 'go' : String(Math.max(0, 4 - n));
    text('number', go ? 'Go' : n > 3 ? 'Ready' : String(n));
    flag(el.number, 'word', go || n > 3);
    el.number.animate?.([{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.35 }, { transform: 'scale(.94)', opacity: 1 }], { duration: 620, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }

  return {
    update(game, dt) {
      if (game.state !== state) enter(game.state, game);
      if (state !== 'menu') updateHud(game, dt);
      updateCount(game);
      for (const e of game.events) {
        if (e.kart === game.player) {
          if (e.type === 'fall') banner('Lost in space', 'Build speed and try again', 2);
          if (e.type === 'cannon') banner('Kaboom!', 'Shortcut', 1.6);
          if (e.type === 'route') banner(ROUTES[e.route].name, { turbo: 'No rails. Hold your line', loot: 'Grab the boxes', bouncy: 'Boing!' }[e.route], 1.4);
          if (e.type === 'fuel') banner('Fuel full', 'Hold Shift and jump', 1.6);
		  if (e.type === 'golden') banner('Golden mushroom!', `Keep ${track.lucky.lateral > 0 ? 'right' : 'left'} and hit it`, 1.6);
          if (e.type === 'leap') banner('Mega leap!', 'Over the wobbly bridge', 2);
          if (e.type === 'land' && e.leap) banner('Nailed it!', 'Bridge skipped', 1.4);
          else if (e.type === 'land' && e.quality === 'smooth') banner('Smooth landing', 'Speed bonus', 1.1);
        }
        if (e.type !== 'lap' || e.kart !== game.player || e.kart.finished) continue;
        const times = e.kart.lapTimes;
        const latest = times[times.length - 1];
        const isBest = times.length > 1 && latest <= Math.min(...times);
        banner(e.kart.lap === LAPS - 1 ? 'Final lap' : `Lap ${e.kart.lap + 1}`, `${isBest ? 'Best yet' : 'Last lap'} ${formatTime(latest)}`);
      }
      if (state !== 'paused' && bannerLeft > 0) bannerLeft -= dt;
      if (bannerLeft <= 0) el.banner.classList.remove('show');
      if (state === 'finished') {
        resultsDelay -= dt;
        flag(el.results, 'open', resultsDelay <= 0);
      }
    },
    dispose() {
      releaseAll();
      listeners.abort();
      root.replaceChildren();
      root.classList.remove('is-touch');
      delete root.dataset.state;
    },
  };
}
