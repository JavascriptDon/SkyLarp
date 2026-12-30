/** The soundtrack: a bright four-bar loop, written out one sixteenth note at a time. */
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

export const MODES = { menu: { bpm: 108 }, race: { bpm: 148 }, final: { bpm: 168 } };
export const LOOP = 64;

// C, G, A minor, F: one chord per bar.
const CHORDS = [[48, 64, 67, 72], [43, 62, 67, 71], [45, 64, 69, 72], [41, 65, 69, 72]];
// Lead melody in eighth notes; 0 is a rest.
const TUNE = [
  76, 0, 79, 81, 84, 0, 81, 79, 74, 0, 79, 81, 83, 0, 81, 79,
  76, 0, 81, 84, 88, 0, 86, 84, 81, 0, 79, 76, 77, 79, 81, 83,
];

/** Plays sixteenth number `step`. Hype adds a sparkle on top while the player is boosting. */
export function playStep({ tone, noise }, mode, step, sixteenth, hype = false) {
  const i = step % LOOP;
  const beat = i % 16;
  const [root, ...chord] = CHORDS[Math.floor(i / 16)];
  const calm = mode === 'menu';
  const note = (type, midi, length, gain) => tone({ type, freq: hz(midi), dur: sixteenth * length, gain });

  if (i % 2 === 0) note('triangle', root + (i % 4 === 2 ? 12 : 0), 1.7, calm ? 0.26 : 0.3);
  if (!calm || i % 2 === 0) note('square', chord[i % 3], 0.9, calm ? 0.06 : 0.045);
  if (calm) return;

  if (beat % 4 === 0) tone({ type: 'sine', freq: 150, to: 45, dur: 0.13, gain: 0.5 });
  if (beat === 4 || beat === 12) noise({ from: 2200, to: 1200, dur: 0.11, gain: 0.16 });
  if (beat % 4 === 2 || (mode === 'final' && beat % 2 === 1)) noise({ from: 8000, to: 7000, dur: 0.04, gain: 0.07 });
  const lead = i % 2 === 0 ? TUNE[i / 2] : 0;
  if (lead) note('square', lead, 1.8, 0.075);
  if (hype) note('sine', chord[i % 3] + 24, 0.8, 0.05);
}
