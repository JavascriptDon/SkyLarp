const HELD = {
  KeyW: 'throttle', ArrowUp: 'throttle', KeyS: 'brake', ArrowDown: 'brake',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'drift', ShiftLeft: 'boost', ShiftRight: 'boost',
};
const PRESSED = { KeyE: 'useItem', KeyR: 'reset' };

/** Merges keyboard and touch input into the per-frame input object used by the game. */
export function createInput({ onPause }) {
  const keys = new Set();
  const touch = new Set();
  const pending = new Set();

  const keydown = (e) => {
    if (e.code === 'Escape') {
      if (!e.repeat) onPause();
      return;
    }
    const held = HELD[e.code];
    const pressed = PRESSED[e.code];
    if (!held && !pressed) return;
    // Leave Space/Enter alone on focused menu buttons.
    if (e.code === 'Space' && e.target instanceof HTMLButtonElement && e.target.offsetParent) return;
    e.preventDefault();
    if (held) keys.add(e.code);
    else if (!e.repeat) pending.add(pressed);
  };
  const keyup = (e) => keys.delete(e.code);
  const clear = () => { keys.clear(); touch.clear(); pending.clear(); };

  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', clear);

  return {
    setTouch(name, down) { if (down) touch.add(name); else touch.delete(name); },
    press(name) { pending.add(name); },
    clear,
    read() {
      const down = new Set([...keys].map((code) => HELD[code]).concat([...touch]));
      const input = {
        throttle: down.has('throttle') ? 1 : 0,
        brake: down.has('brake') ? 1 : 0,
        steer: (down.has('right') ? 1 : 0) - (down.has('left') ? 1 : 0),
        drift: down.has('drift'),
        boost: down.has('boost'),
        useItem: pending.has('useItem'),
        reset: pending.has('reset'),
      };
      pending.clear();
      return input;
    },
    dispose() {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', clear);
    },
  };
}
