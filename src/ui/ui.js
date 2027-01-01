import { COURSES, ROUTES } from '../game/track.js';
import { LAPS, PHYSICS } from '../game/config.js';
import { ICONS } from './icons.js';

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
  <div class="poster">
    <header class="poster-head">
      <span class="club"><svg viewBox="0 0 48 40" aria-hidden="true"><circle cx="24" cy="20" r="15" fill="currentColor"/><ellipse cx="24" cy="20" rx="24" ry="6" transform="rotate(-27 24 20)" fill="none" stroke="#091328" stroke-width="4"/><ellipse cx="24" cy="20" rx="24" ry="6" transform="rotate(-27 24 20)" fill="none" stroke="#60efff" stroke-width="2"/></svg>SKYLARP Motorsport</span>
      <button type="button" class="round sound" data-ref="menuSound"></button>
    </header>
    <div class="poster-copy">
      <div class="series"><i aria-hidden="true"></i> Orbital Grand Prix</div>
      <h1 aria-label="SKYLARP">
        <svg viewBox="0 0 496 78" aria-hidden="true" fill="currentColor" fill-rule="evenodd">
          <g transform="translate(19 2) skewX(-14)">
            <path d="M63 0H12L1 11V34L10 43H43V56H0V73H51L63 61V37L54 28H21V17H63Z"/>
            <path d="M69 0H90V28H98L115 0H138L114 36L137 73H113L98 45H90V73H69Z"/>
            <path d="M140 0H163L175 28L188 0H210L185 47V73H164V47Z"/>
            <path fill="var(--race-orange)" d="M214 0H235V55H263L257 73H214Z"/>
            <path fill="var(--race-orange)" d="M263 73L286 0H319L341 73H319L316 60H288L284 73ZM292 44H311L304 17H300Z"/>
            <path fill="var(--race-orange)" d="M345 0H396L407 11V38L397 48L411 73H388L376 50H366V73H345ZM366 17V34H386V17Z"/>
            <path fill="var(--race-orange)" d="M416 0H465L476 11V41L465 52H437V73H416ZM437 17V35H455V17Z"/>
          </g>
        </svg>
      </h1>
      <p class="race-intro" data-ref="intro"></p>
      <div class="launch-actions">
        <button type="button" class="launch" data-ref="start">Start race <svg viewBox="0 0 26 20" aria-hidden="true"><path fill="currentColor" d="M0 1h7l7 9-7 9H0l7-9zm11 0h7l7 9-7 9h-7l7-9z"/></svg></button>
        <button type="button" class="guide-button" data-ref="toggle" aria-haspopup="dialog" aria-controls="controls">Controls</button>
      </div>
    </div>
  </div>
  <footer class="race-strip">
    <div><small>Circuit</small><b data-ref="courseName" aria-live="polite"></b></div>
    <div><small>Distance</small><b>${LAPS} laps</b></div><div><small>Starting grid</small><b>6 racers</b></div>
    <button type="button" class="course-switch" data-ref="courseSwitch">
      <span class="course-count" data-ref="courseCount" aria-hidden="true"></span>
      <svg class="course-outline" data-ref="courseOutline" aria-hidden="true"></svg><span aria-hidden="true">⇄</span>
    </button>
  </footer>
  <dialog class="pilot-guide" id="controls" data-ref="controls" aria-labelledby="guide-title">
    <header><h2 id="guide-title">Controls</h2><button type="button" class="guide-close" data-ref="closeGuide" aria-label="Close controls">×</button></header>
    <dl>${KEYS.map(([keys, label]) => `<div><dt>${keys.map((k) => `<kbd>${k}</kbd>`).join('')}</dt><dd>${label}</dd></div>`).join('')}</dl>
    <p>Release a charged drift for a mini-turbo. Hold boost after the fuel gate to clear the broken road. An active launch piston can send you over the causeway.</p>
    <p>At the launch arrows your kart becomes a jet. Steer through six rings as you fly through the planet. Each hit adds speed. Miss a ring and you slow down.</p>
    <p>On touchscreens, use the steering and pedal buttons on the race display.</p>
  </dialog>
</section>

<section class="hud" data-ref="hud" aria-label="Race display">
  <div class="standing">
    <div class="place" data-ref="place"><b data-ref="position">1</b><span><i data-ref="suffix">st</i><small data-ref="field">of 6</small></span></div>
    <div class="lap">Lap <b data-ref="lap">1</b><span>/${LAPS}</span></div>
  </div>
  <div class="race-timing">
    <div class="times">
      <b class="clock" data-ref="time">0:00.00</b>
      <div class="flight-panel" data-ref="flightPanel" hidden>
        <strong data-ref="flightTitle"></strong>
        <div data-ref="ringLights"></div>
      </div>
      <span class="splits"><span>Lap <em data-ref="current">0:00.00</em></span><span>Best <em data-ref="best">-:--.--</em></span></span>
    </div>
    <div class="count" data-ref="count" aria-live="assertive">
      <div class="lights" aria-hidden="true"><i></i><i></i><i></i></div>
      <b data-ref="number"></b>
    </div>
    <div class="wrong" data-ref="wrong" role="alert">${ICONS.turn}<span>Wrong way</span></div>
    <div class="banner" data-ref="banner" role="status"><b data-ref="bannerTitle"></b><span data-ref="bannerText"></span></div>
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
    <h2 id="pause-title">Race paused</h2>
    <button type="button" class="button primary" data-ref="resume">Resume</button>
    <button type="button" class="button plain" data-ref="restart">Restart race</button>
    <button type="button" class="button plain" data-ref="pauseMenu">Main menu</button>
  </div>
</section>

<section class="overlay results" data-ref="results" role="dialog" aria-modal="true" aria-labelledby="results-title">
  <div class="card">
    <header><p class="medal" data-ref="medal"></p><h2 id="results-title" data-ref="resultTitle"></h2></header>
    <div class="totals"><p>Race time <b data-ref="total"></b></p><p>Best lap <b data-ref="fastest"></b></p><p>Rings <b data-ref="rings"></b></p></div>
    <p class="record" data-ref="record"></p>
    <table><thead><tr><th>Pos</th><th>Driver</th><th>Best lap</th><th>Time</th></tr></thead><tbody data-ref="rows"></tbody></table>
    <p class="note" data-ref="note">Times marked "est." belong to racers who were still on track.</p>
    <footer><button type="button" class="button primary" data-ref="again">Race again</button><button type="button" class="button plain" data-ref="resultMenu">Main menu</button></footer>
  </div>
</section>`;

export function createUI(root, { track, onSelectCourse, onStart, onRestart, onResume, onPause, onMenu, setTouch, press, sound }) {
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
  const courses = Object.keys(COURSES);
  const otherCourse = () => courses[(courses.indexOf(track.id) + 1) % courses.length];
  el.courseSwitch.addEventListener('click', () => onSelectCourse(otherCourse()), { signal });
  click(el.pause, onPause);
  click(el.resume, onResume);
  click(el.restart, onRestart);
  click(el.again, onRestart);
  click(el.pauseMenu, onMenu);
  click(el.resultMenu, onMenu);
  click(el.toggle, () => el.controls.showModal());
  click(el.closeGuide, () => el.controls.close());
  el.controls.addEventListener('close', () => el.toggle.focus(), { signal });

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
  const shape = (tag, attrs) => { const n = document.createElementNS(SVG, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); el.map.append(n); return n; };
  const outline = document.createElementNS(SVG, 'path');
  el.courseOutline.append(outline);
  const base = [shape('path', { class: 'map-edge' }), shape('path', { class: 'map-road' })];
  const gap = shape('path', { fill: 'none', stroke: '#ff2d55', 'stroke-width': 16 });
  const flightPath = shape('path', { fill: 'none', stroke: '#50e9ff', 'stroke-width': 12 });
  const startLine = shape('line', { class: 'map-line' });
  function setTrack(next) {
    track = next;
    text('courseName', track.name);
    text('courseCount', `${courses.indexOf(track.id) + 1}/${courses.length}`);
    text('intro', track.intro);
    el.ringLights.replaceChildren(...track.jet.gates.map(() => document.createElement('i')));
    el.courseSwitch.title = `Switch to ${COURSES[otherCourse()].name}`;
    el.courseSwitch.setAttribute('aria-label', el.courseSwitch.title);
    const { from, to } = track.jet;
    const arc = Array.from({ length: 121 }, (_, i) => track.jetPoint(from + (to - from) * i / 120));
    const points = [...track.samples, ...arc];
    const xs = points.map(p => -p.x), ys = points.map(p => -p.z);
    const minX = Math.min(...xs) - 24, minY = Math.min(...ys) - 24;
    const bounds = `${minX} ${minY} ${Math.max(...xs) + 24 - minX} ${Math.max(...ys) + 24 - minY}`;
    el.map.setAttribute('viewBox', bounds);
    el.courseOutline.setAttribute('viewBox', bounds);
    const path = points => 'M' + points.map(p => `${(-p.x).toFixed(1)} ${(-p.z).toFixed(1)}`).join('L');
    flightPath.setAttribute('d', path(arc));
    outline.setAttribute('d', path(track.samples.filter((_, i) => i % 4 === 0)) + 'Z' + path(arc));
    gap.setAttribute('d', path(track.samples.filter(p => p.s > track.jump.lip && p.s < track.jump.end)));
    const start = track.samples[0];
    for (const [key, value] of Object.entries({ x1: -start.x + start.rx * 17, y1: -start.z + start.rz * 17,
      x2: -start.x - start.rx * 17, y2: -start.z - start.rz * 17 })) startLine.setAttribute(key, value);
  }
  setTrack(track);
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
    text('resultTitle', place === 1 ? 'Race won' : 'Race results');
    text('total', formatTime(me?.time));
    text('fastest', formatTime(me?.best));
    text('rings', `${game.player.rings} / ${track.jet.gates.length * LAPS}`);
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
    if (next === 'menu') { bannerLeft = 0; if (previous) el.start.focus({ preventScroll: true }); }
    if (next === 'paused') el.resume.focus({ preventScroll: true });
    if (next === 'countdown' && previous !== 'paused') bannerLeft = 0;
    if (next === 'finished') { fillResults(game); resultsDelay = 1.6; bannerLeft = 0; }
    flag(el.results, 'open', false);
    if (document.activeElement instanceof HTMLButtonElement && (next === 'racing' || next === 'countdown')) document.activeElement.blur();
  }

  function updateHud(game, dt) {
    const k = game.player;
    const flight = k.flight?.jet ? k.flight : null;
    const approach = !k.flight && track.jet.from > k.s && track.jet.from - k.s < 110;
    el.flightPanel.hidden = !flight && !approach;
    if (!el.flightPanel.hidden) {
      const gate = flight && track.jet.gates[flight.next];
      const aim = !gate ? 'Landing' : Math.abs(gate.lateral - k.lateral) < gate.radius * .7
        ? 'Aligned' : gate.lateral < k.lateral ? '← Left' : 'Right →';
      text('flightTitle', flight ? `${aim}  ·  ${flight.hits} / ${track.jet.gates.length} rings` : 'Launch ahead · Steer through rings');
      el.ringLights.hidden = !flight;
      if (!flight || !flight.next) {
        for (const light of el.ringLights.children) light.className = '';
      } else {
        for (const event of game.events) {
          if (event.kart === k && (event.type === 'ring' || event.type === 'miss')) {
            el.ringLights.children[flight.next - 1].className = event.type;
          }
        }
      }
    }
    const speed = Math.round(Math.abs(k.speed) * 3.6);
    text('speed', String(speed));
    const dial = (Math.min(1, speed / 300) * 100).toFixed(1);
    if (changed('dial', dial)) el.dial.style.strokeDashoffset = String(100 - dial);
    fill('boost', k.boostMeter);
    flag(el.dash, 'fast', k.boosting || k.turbo > 0);
    flag(el.rush, 'on', game.state === 'racing' && (k.boosting || k.turbo > 0 || k.speed > PHYSICS.maxSpeed + 5));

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
    setTrack,
    update(game, dt) {
      if (game.state !== state) enter(game.state, game);
      if (state !== 'menu') updateHud(game, dt);
      updateCount(game);
      for (const e of game.events) {
        if (e.kart === game.player) {
          if (e.type === 'fall') banner('Back on track', 'Go for the next checkpoint', 2);
          if (e.type === 'cannon') banner('Launch assist', 'Shortcut engaged', 1.6);
          if (e.type === 'route') banner(ROUTES[e.route].name, { turbo: 'No rails. Hold your line', loot: 'Grab the boxes', bouncy: 'Piston section' }[e.route], 1.4);
          if (e.type === 'fuel') banner('Fuel full', 'Hold boost to clear the gap', 1.6);
          if (e.type === 'hoop') banner('Gate boost', 'Fuel replenished', 1.2);
		  if (e.type === 'golden') banner('Launch piston active', `Keep ${track.lucky.lateral > 0 ? 'right' : 'left'} for the shortcut`, 1.6);
          if (e.type === 'leap') banner('Orbital transfer', 'Over the zero-g causeway', 2);
          if (e.type === 'land' && e.leap) banner('Touchdown', 'Bridge skipped', 1.4);
          else if (e.type === 'land' && e.quality === 'smooth') banner('Smooth landing', 'Speed bonus', 1.1);
        }
        if (e.type !== 'lap' || e.kart !== game.player || e.kart.finished) continue;
        const times = e.kart.lapTimes;
        const latest = times[times.length - 1];
        const isBest = times.length > 1 && latest <= Math.min(...times);
        banner(e.kart.lap === LAPS - 1 ? 'Final lap' : `Lap ${e.kart.lap + 1}`, `${isBest ? 'Best yet' : 'Last lap'} ${formatTime(latest)}`);
      }
      if (state !== 'paused' && bannerLeft > 0) bannerLeft -= dt;
      if (!el.flightPanel.hidden || game.goTimer > 0) bannerLeft = 0;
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
