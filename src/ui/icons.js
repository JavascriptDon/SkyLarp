const svg = (body, box = '0 0 48 48') => `<svg viewBox="${box}" aria-hidden="true" focusable="false">${body}</svg>`;

export const ICONS = {
  boost: svg('<path d="M28 3 9 27h12l-3 18 21-26H26z" fill="#ffc928" stroke="#14304f" stroke-width="3" stroke-linejoin="round"/>'),
  rocket: svg('<g stroke="#14304f" stroke-width="3" stroke-linejoin="round"><path d="M13 27 6 32l5 2 1 6 6-6zM21 35l-1 8 9-8v-6z" fill="#ff5a4a"/><path d="M12 32C13 18 24 6 42 6c0 18-12 29-26 30z" fill="#fff6df"/><circle cx="29" cy="19" r="4.5" fill="#12b5cf"/></g>'),
  shield: svg('<g stroke="#14304f" stroke-width="3" stroke-linejoin="round"><path d="M24 4 41 10v13c0 11-7 17-17 21C14 40 7 34 7 23V10z" fill="#58e0c0"/><path d="M24 11v26c-7-3-11-7-11-14v-8z" fill="#fff6df"/></g>'),
  trap: svg('<g stroke="#14304f" stroke-width="3" stroke-linejoin="round"><path d="M9 32c-7-8 3-12 7-12 1-8 11-9 14-4 7-2 14 4 10 10 5 6-3 13-9 11-6 6-18 4-22-5z" fill="#ff7fb0"/><ellipse cx="22" cy="28" rx="6" ry="3.5" fill="#fff6df"/></g><path d="m34 6 2 5M42 10l-3 4M26 5v5" stroke="#14304f" stroke-width="3" stroke-linecap="round"/>'),
  sound: svg('<path d="M7 18h8l11-10v32L15 30H7z" fill="currentColor" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M32 17q6 7 0 14M37 11q12 13 0 26" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>'),
  muted: svg('<path d="M7 18h8l11-10v32L15 30H7z" fill="currentColor" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="m31 18 12 12M43 18 31 30" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>'),
  pause: svg('<rect x="11" y="9" width="9" height="30" rx="3" fill="currentColor"/><rect x="28" y="9" width="9" height="30" rx="3" fill="currentColor"/>'),
  left: svg('<path d="M30 9 14 24l16 15" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>'),
  right: svg('<path d="m18 9 16 15-16 15" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>'),
  reset: svg('<path d="M38 24a14 14 0 1 1-5-10.7M34 5v10H24" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'),
  turn: svg('<path d="M12 40V20a12 12 0 0 1 24 0v12M27 25l9 9 9-9" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'),
  play: svg('<path d="M14 7v34l28-17z" fill="currentColor" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>'),
};

const word = (attrs) => `<text x="300" y="148" text-anchor="middle" textLength="560" lengthAdjust="spacingAndGlyphs" ${attrs}>SKYLARP</text>`;
/** Logotype: winged lettering on a rising baseline with a kerb-striped ribbon. */
export const LOGO = `
<svg class="logo" viewBox="0 0 620 290" role="img" aria-label="Skylarp Kart Grand Prix">
  <defs><pattern id="kerb" width="44" height="60" patternUnits="userSpaceOnUse" patternTransform="skewX(-20)"><rect width="44" height="60" fill="#fff6df"/><rect width="22" height="60" fill="#ff5a4a"/></pattern></defs>
  <g transform="rotate(-5 310 150)">
    <g stroke="#14304f" stroke-width="7" stroke-linejoin="round">
      <path d="M428 62C462 18 520 4 600 8c-14 14-28 20-44 24 12 1 22 1 32-1-14 16-30 21-48 23 10 3 18 3 26 2-18 16-44 20-72 18z" fill="#fff6df"/>
      <path d="M428 62c30-25 68-37 112-39-26 14-44 26-58 45z" fill="#ffc928"/>
    </g>
    <g font-family="'Bowlby One', 'Lexend', sans-serif" font-size="124" transform="skewX(-8) translate(22 0)">
      ${word('transform="translate(4 11)" fill="#14304f" stroke="#14304f" stroke-width="30" stroke-linejoin="round"')}
      ${word('fill="#14304f" stroke="#14304f" stroke-width="26" stroke-linejoin="round"')}
      ${word('fill="#fff6df" stroke="#fff6df" stroke-width="11" stroke-linejoin="round"')}
      ${word('fill="#ff5a4a"')}
    </g>
    <path d="M68 184h486l-20 62H48z" fill="#14304f" stroke="#14304f" stroke-width="12" stroke-linejoin="round"/>
    <path d="M68 184h58l-20 62H48zM496 184h58l-20 62h-58z" fill="url(#kerb)"/>
    <text x="301" y="229" text-anchor="middle" textLength="340" lengthAdjust="spacingAndGlyphs" font-family="'Bowlby One', 'Lexend', sans-serif" font-size="36" fill="#ffc928">KART GRAND PRIX</text>
  </g>
</svg>`;
