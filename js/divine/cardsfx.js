// Roy 06.12 (CAMPAIGN ONLY, DIVINE PATHS: the skill-pick window): "did we give the card a proper animation, that it turns? You can also
// add a sound when they appear and a sound when they turn, a selection sound and so on. Be creative, this part must be really
// captivating. All the sounds should make you want more and more."
// The window's sounds, synthesized like every sound of the game (audio.js: lyre plucks, bronze partials, filtered noise; no files),
// played on the sfx bus through audio.sfxPlay, so the Sound effects volume and mute of the Settings rule them:
//   dp_open     the window opens: a soft swell and three quiet rising strings
//   dp_deal     a card is dealt: a short whoosh and a soft thud, a little higher for each card (o.i = 0..2)
//   dp_flip     a card turns: a crisp sweep of air, then as it lands a tap and a lyre note with a bronze ring: D, F sharp, A for the
//               cards 1, 2, 3, so the three turns make one small rising phrase (o.ult: a slower, deeper turn)
//   dp_ult      an ULTIMATE lands face up: a run up the lyre, a low bronze bell, a shimmer, a breath of choir
//   dp_hover    the pointer comes onto a card: a very quiet tick
//   dp_mark     a card is marked: two warm lyre notes and a bell, the interval is the element's (o.el; MARK_INT)
//   dp_confirm  the pick is confirmed: a strummed, resolved chord over a low impact
//   dp_leave    the cards not picked leave: a soft falling whoosh
// All short and soft (the 20th pick must still be pleasant). One call per event (never per frame); CARD_SFX_LOG counts the calls
// (tests/divine_paths.mjs reads it; it counts with the sound off too).
import { audio, addSfx } from '../audio.js';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const PHRASE = [74, 78, 81]; // D5, F#5, A5: the three turns
// the marked card's interval over D4, by element: fire a bright fifth, water a soft major third, earth a grounded fourth (a fifth
// lower), wind an airy sixth, lightning a ninth, light the octave and fifth, dark a minor third, neutral the octave
export const MARK_INT = { neutral: [62, 12], fire: [62, 7], water: [62, 4], earth: [57, 5], wind: [62, 9], lightning: [62, 14], light: [62, 19], dark: [62, 3] };
const bell = (A, t, f, v, long = 1) => A.metal(t, f, [1, 2.01, 2.76, 4.07, 5.4], [.5, .3, .16, .08, .04], [1.4 * long, 1 * long, .7 * long, .45 * long, .3 * long], v);

addSfx('dp_open', { rv: .6, gap: .2, f(A, t) {
  A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 280], [.45, 1900], [.9, 500]], q: .7, a: .3, h: .1, d: .5, v: .05 });
  for (const [m, v] of [[50, .05], [57, .04]]) A.tone(t, { f: mtof(m), a: .3, h: .15, d: .9, v });
  [62, 69, 74].forEach((m, i) => A.pl(t + .16 + i * .09, m, .13 + i * .02));
} });
addSfx('dp_deal', { rv: .15, gap: 0, f(A, t, o) {
  const k = 1 + (o.i || 0) * .09;
  A.nz(t, { type: 'bandpass', fc: [[0, 520 * k], [.07, 1700 * k], [.18, 420 * k]], q: 1.1, a: .03, d: .13, v: .1, pan: ((o.i ?? 1) - 1) * .35 });
  A.tone(t + .13, { fc: [[0, 150 * k], [.09, 72 * k]], a: .003, d: .1, v: .2 });
  A.nz(t + .13, { type: 'highpass', f: 2600, d: .014, v: .07 });
} });
addSfx('dp_flip', { rv: .5, gap: 0, f(A, t, o) {
  const i = Math.min(2, o.i || 0), m = PHRASE[i], land = o.ult ? .76 : .5 /* (the card comes face on: cards.js dpflip / dpflipu) */, pan = (i - 1) * .3;
  A.nz(t, { type: 'bandpass', fc: [[0, o.ult ? 600 : 900], [land * .5, o.ult ? 2600 : 3300], [land, 1200]], q: 1.4, a: .02, h: land * .3, d: .1, v: .075, pan });
  const t2 = t + land;
  A.tone(t2, { fc: [[0, 190], [.06, 95]], a: .002, d: .08, v: .14 });
  A.nz(t2, { type: 'highpass', f: 3200, d: .012, v: .06 });
  A.pl(t2 - .045, m - 7, .16); A.pl(t2, m, .34);
  bell(A, t2, mtof(m), .07);
  A.tone(t2 + .02, { f: mtof(m + 12), a: .01, d: .5, v: .022, am: [7, .4] });
} });
addSfx('dp_ult', { rv: .8, gap: .3, duck: [.6, 1.6], f(A, t) {
  [62, 66, 69, 74, 78, 81, 86].forEach((m, i) => A.pl(t + i * .055, m, .34 - i * .02));
  A.metal(t, mtof(50), [.5, 1, 1.19, 1.5, 2, 2.5, 3], [.25, .4, .25, .18, .3, .1, .06], [2.6, 2.2, 1.8, 1.4, 1.2, .8, .6], .16);
  for (const [f, dt] of [[1760, .1], [2217.5, .18], [2637, .26], [3520, .34]]) A.tone(t + dt, { f, a: .2, d: 1.3, v: .026, am: [8 + dt * 10, .5] });
  A.choir(t + .12, [62, 69, 74], .3, .45, .9, .035);
} });
addSfx('dp_hover', { gap: .07, f(A, t) { A.tone(t, { f: 1568, a: .002, d: .04, v: .035 }); A.nz(t, { type: 'highpass', f: 4200, d: .008, v: .025 }); } });
addSfx('dp_mark', { rv: .55, gap: .05, f(A, t, o) {
  const [root, iv] = MARK_INT[o.el] || MARK_INT.neutral;
  A.pl(t, root, .36); A.pl(t + .075, root + iv, .38);
  bell(A, t + .075, mtof(root + iv), .075, 1.2);
  A.tone(t, { f: mtof(root - 12), a: .01, d: .35, v: .06 });
} });
addSfx('dp_confirm', { rv: .7, gap: .3, duck: [.6, 1.2], f(A, t) {
  [50, 57, 62, 66, 69, 74].forEach((m, i) => A.pl(t + i * .028, m, .4 - i * .025));
  A.tone(t, { fc: [[0, 112], [.26, 46]], a: .004, d: .4, v: .3 });
  A.nz(t, { buf: 'brown', type: 'lowpass', f: 240, a: .004, d: .16, v: .22 });
  bell(A, t + .03, mtof(62), .1, 1.5);
  A.tone(t + .2, { f: mtof(86), a: .1, d: .9, v: .02, am: [6, .4] });
} });
addSfx('dp_leave', { rv: .2, gap: .1, f(A, t) { A.nz(t, { type: 'bandpass', fc: [[0, 1500], [.3, 280]], q: .9, a: .05, d: .24, v: .06 }); } });

export const CARD_SFX_LOG = {};
// play one of the window's sounds: name without the dp_ prefix; o: { i, el, ult, delay }
export function cardSfx(name, o) {
  CARD_SFX_LOG[name] = (CARD_SFX_LOG[name] || 0) + 1;
  try { audio.sfxPlay('dp_' + name, o); } catch (e) { /* a sound never breaks the pick */ }
}
