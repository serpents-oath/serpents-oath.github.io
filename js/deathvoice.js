// Roy 06.11: "Get rid of that string sound every time a monster dies. Every monster should get its own sound that suggests a
// really, really soft 'groan' of how that monster would sound (wolf, boar and so on). Bigger beasts can get a deeper groan,
// but again super soft. Send me a few options and I'll choose."
//
// PHASE 1 (options only): nothing imports this file yet. Each family has three candidates (A / B / C) for Roy to audition
// (the audition page inlines this file). Once he picks, the chosen ones are wired in (audio.js addSfx + sound.js enemyDie)
// and the kithara pluck in audio.js SFX.kill_blow goes.
//
// The string sound today: audio.js SFX.kill_blow layers A.pl(t + .03, 38|45|41, .3, 'kith'), a low Karplus-Strong kithara
// string that rings ~3 s, on every kill (entities.js Enemy.hit when hp <= 0; boss.js / isle_foes.js / ferry.js at a boss's
// end). Each death also plays SFX.die and sound.js enemyDie's mon_voice 'die'.
//
// Every candidate is a pure scheduling function f(A, t, o) in the game's own SFX style: it only calls the audio.js engine's
// A.tone / A.nz / A.crinkle (WebAudio synthesis, no samples) at time t, and returns nothing. o (all optional):
//   k  pitch factor (audiodata.js MONSTER_SIZES k: tiny 1.9 ... colossal .34; 1 = medium)
//   w  weight (MONSTER_SIZES w: tiny .35 ... colossal 2.1): bigger = deeper, a little longer, a touch fuller (still soft)
// Rules for all of them: soft attacks (>= 25 ms), smooth exponential releases, no clicks or bright transients, well under a
// second (the biggest ~0.9 s), and quieter than the current death sound (tools: the audition page's offline check).

const cl = (x, a, b) => Math.max(a, Math.min(b, x));
// size -> pitch, length and level factors
const sz = (o = {}) => { const w = cl(o.w ?? 1, .3, 2.4), k = cl(o.k ?? 1, .3, 2); return { k, w, L: cl(.78 + .22 * w, .8, 1.3), V: 2 * (.85 + .15 * Math.min(w, 2)) }; };
// a breath: filtered noise gliding from f0 to f1 (pink by default), soft in and out
function breath(A, t, { f0, f1 = f0, q = 1, a = .05, d = .4, v = .1, buf = 'pink', type = 'bandpass', am }) {
  A.nz(t, { buf, type, q, fc: [[0, f0], [a + d, f1]], a, d, v, am });
}
// a voice: one source pitch (fc) through a few parallel formant bands ([F, q, gain]); w = wave, a soft low-pass on top
function vox(A, t, { fc, a = .04, h = 0, d = .4, v = .05, w = 'sawtooth', form = [[500, 2, 1]], vib, am }) {
  for (const [F, q, g] of form) A.tone(t, { w, fc, a, h, d, v: v * g, filt: ['bandpass', F, q], vib, am });
}
// a plain soft tone (sine / triangle)
const hum = (A, t, o) => A.tone(t, { w: 'sine', a: .04, ...o });

export const DV_FAMILIES = {
  canine: { he: 'כלבים וזאבים', en: 'Canines' },
  feline: { he: 'חתולים גדולים', en: 'Big cats' },
  swine: { he: 'חזירי בר', en: 'Boars and swine' },
  hoofed: { he: 'בעלי פרסה', en: 'Hoofed beasts' },
  bear: { he: 'דובים וגיריות', en: 'Bears and badgers' },
  critter: { he: 'יצורים קטנים', en: 'Small critters' },
  avian: { he: 'ציפורים והרפיות', en: 'Birds and harpies' },
  serpent: { he: 'נחשים וזוחלים', en: 'Serpents and reptiles' },
  chitin: { he: 'חרקים, עכבישים וסרטנים', en: 'Bugs, spiders and crabs' },
  marine: { he: 'יצורי ים', en: 'Sea creatures' },
  slime: { he: 'רפש וצפרדעים', en: 'Oozes and frogs' },
  plant: { he: 'צמחים ופטריות', en: 'Plants and fungi' },
  fire: { he: 'יצורי אש', en: 'Fire creatures' },
  undead: { he: 'מתים-חיים ושלדים', en: 'Undead and skeletons' },
  spirit: { he: 'צללים ורוחות', en: 'Shades and spirits' },
  humanoid: { he: 'דמויי אדם', en: 'Humanoid foes' },
  stone: { he: 'אבן וברונזה', en: 'Stone and bronze' },
  giant: { he: 'ענקים', en: 'Giants' },
  boss: { he: 'בוסים', en: 'Bosses' },
};

// DEATH_VOICES[family][A|B|C] = { he, en (what it is), rv (reverb send, as audio.js SFX defs), vol (the level to play it at:
// sfxPlay(name, { vol, k, w }); measured so each family sits at its soft target, see DV_TARGET), f(A, t, o) }
export const DEATH_VOICES = {
  canine: {
    A: { he: 'נשיפה עם יבבה דקה', en: 'huff and faint whine', rv: .2, vol: 1.06, f(A, t, o) { const s = sz(o);
      breath(A, t, { f0: 1100 * s.k, f1: 500 * s.k, q: 1.2, a: .03, d: .32 * s.L, v: .09 * s.V });
      hum(A, t + .04, { fc: [[0, 760 * s.k], [.3 * s.L, 470 * s.k]], a: .05, d: .3 * s.L, v: .018 * s.V }); } },
    B: { he: 'יבבה נמוכה', en: 'low whimper', rv: .22, vol: 1.27, f(A, t, o) { const s = sz(o), d = .42 * s.L;
      vox(A, t, { w: 'triangle', fc: [[0, 520 * s.k], [d * .35, 560 * s.k], [d, 300 * s.k]], a: .05, d, v: .03 * s.V, form: [[900 * s.k, 1.5, 1], [1700 * s.k, 2, .4]], vib: [6, 25, .1] }); } },
    C: { he: 'נהמה רכה שדועכת', en: 'soft dying growl', rv: .18, vol: 1.86, f(A, t, o) { const s = sz(o), d = .45 * s.L;
      vox(A, t, { fc: [[0, 150 * s.k], [d, 92 * s.k]], a: .045, d, v: .035 * s.V, form: [[420 * s.k, 1.4, 1], [900 * s.k, 2.5, .35]], am: [26, .45] });
      breath(A, t, { f0: 700 * s.k, f1: 380 * s.k, q: 1, a: .05, d: d * .9, v: .05 * s.V }); } },
  },
  feline: {
    A: { he: 'נשיפת "הָה" עם גרגור', en: 'chuff and fading purr', rv: .2, vol: 2, f(A, t, o) { const s = sz(o), d = .45 * s.L;
      breath(A, t, { f0: 1300 * s.k, f1: 600 * s.k, q: .9, a: .035, d: d * .7, v: .085 * s.V });
      vox(A, t + .06, { fc: [[0, 95 * s.k], [d, 70 * s.k]], a: .06, d, v: .03 * s.V, form: [[300 * s.k, 1, 1]], am: [24, .7] }); } },
    B: { he: 'יללה חרישית "מְרָאו"', en: 'soft "mrrow" moan', rv: .24, vol: 1.6, f(A, t, o) { const s = sz(o), d = .5 * s.L;
      vox(A, t, { w: 'triangle', fc: [[0, 340 * s.k], [d * .3, 440 * s.k], [d, 250 * s.k]], a: .06, d, v: .03 * s.V, form: [[700 * s.k, 1.4, 1], [1300 * s.k, 2, .45]] }); } },
    C: { he: 'נהמת גרון נמוכה', en: 'low throat groan', rv: .18, vol: 2, f(A, t, o) { const s = sz(o), d = .5 * s.L;
      vox(A, t, { fc: [[0, 120 * s.k], [d, 72 * s.k]], a: .05, d, v: .035 * s.V, form: [[380 * s.k, 1.2, 1], [800 * s.k, 2.4, .3]], am: [19, .35] });
      breath(A, t + .02, { f0: 600 * s.k, f1: 300 * s.k, a: .06, d: d * .8, v: .04 * s.V }); } },
  },
  swine: {
    A: { he: 'נחרת אף רכה', en: 'soft snort-out', rv: .16, vol: 2, f(A, t, o) { const s = sz(o);
      breath(A, t, { f0: 800 * s.k, f1: 450 * s.k, q: 1.6, a: .025, d: .12, v: .08 * s.V, am: [34, .5] });
      breath(A, t + .14, { f0: 650 * s.k, f1: 300 * s.k, q: 1.2, a: .04, d: .3 * s.L, v: .07 * s.V }); } },
    B: { he: 'גניחת "אוֹנְק" נמוכה', en: 'low "oink" groan', rv: .18, vol: 0.99, f(A, t, o) { const s = sz(o), d = .36 * s.L;
      vox(A, t, { fc: [[0, 170 * s.k], [d, 105 * s.k]], a: .035, d, v: .04 * s.V, form: [[450 * s.k, 2, 1], [950 * s.k, 3, .35]], am: [20, .4] });
      breath(A, t, { f0: 500, f1: 300, buf: 'brown', type: 'lowpass', a: .04, d: d * .8, v: .06 * s.V }); } },
    C: { he: 'צווחה חלשה שנגמרת', en: 'faint squeal-sigh', rv: .2, vol: 1.35, f(A, t, o) { const s = sz(o), d = .32 * s.L;
      vox(A, t, { w: 'triangle', fc: [[0, 620 * s.k], [d, 360 * s.k]], a: .04, d, v: .025 * s.V, form: [[1100 * s.k, 2, 1], [600 * s.k, 1.5, .5]] });
      breath(A, t + .06, { f0: 900 * s.k, f1: 400 * s.k, a: .05, d: d * .9, v: .045 * s.V }); } },
  },
  hoofed: {
    A: { he: 'נשיפת נחיריים ארוכה', en: 'long nostril exhale', rv: .2, vol: 2, f(A, t, o) { const s = sz(o), d = .5 * s.L;
      breath(A, t, { f0: 900 * s.k, f1: 320 * s.k, q: 1.1, a: .05, d, v: .09 * s.V, am: [11, .25] }); } },
    B: { he: 'געייה נמוכה ודועכת', en: 'low fading low (moo / bleat)', rv: .22, vol: 2, f(A, t, o) { const s = sz(o), d = .55 * s.L;
      vox(A, t, { fc: [[0, 130 * s.k], [d * .3, 138 * s.k], [d, 85 * s.k]], a: .06, d, v: .035 * s.V, form: [[400 * s.k, 2, 1], [820 * s.k, 2.5, .45]], vib: [6.5, 18, .15] }); } },
    C: { he: 'גניחה קצרה מהבטן', en: 'short belly groan', rv: .16, vol: 1.13, f(A, t, o) { const s = sz(o), d = .38 * s.L;
      vox(A, t, { fc: [[0, 105 * s.k], [d, 62 * s.k]], a: .04, d, v: .04 * s.V, form: [[330 * s.k, 1.3, 1]], am: [17, .35] });
      breath(A, t, { f0: 500, f1: 250, buf: 'brown', type: 'lowpass', a: .05, d, v: .07 * s.V }); } },
  },
  bear: {
    A: { he: 'נשיפה עמוקה', en: 'deep exhale', rv: .2, vol: 0.46, f(A, t, o) { const s = sz(o), d = .6 * s.L;
      breath(A, t, { f0: 480 * s.k, f1: 170 * s.k, buf: 'brown', type: 'lowpass', q: .8, a: .07, d, v: .14 * s.V });
      breath(A, t + .03, { f0: 900 * s.k, f1: 400 * s.k, q: 1, a: .07, d: d * .7, v: .04 * s.V }); } },
    B: { he: 'גניחת "אוּהְ" נמוכה', en: 'low "ohh" moan', rv: .22, vol: 1.64, f(A, t, o) { const s = sz(o), d = .6 * s.L;
      vox(A, t, { fc: [[0, 92 * s.k], [d * .3, 98 * s.k], [d, 58 * s.k]], a: .07, d, v: .04 * s.V, form: [[320 * s.k, 1.8, 1], [620 * s.k, 2.2, .5]] }); } },
    C: { he: 'רטינה מתגלגלת', en: 'rolling grumble', rv: .18, vol: 0.41, f(A, t, o) { const s = sz(o), d = .55 * s.L;
      vox(A, t, { fc: [[0, 80 * s.k], [d, 52 * s.k]], a: .06, d, v: .045 * s.V, form: [[260 * s.k, 1.1, 1]], am: [15, .5] });
      hum(A, t, { fc: [[0, 45 * s.k], [d, 34 * s.k]], a: .08, d, v: .05 * s.V }); } },
  },
  critter: {
    A: { he: 'ציוץ-אנחה זעיר', en: 'tiny squeak-sigh', rv: .18, vol: 0.88, f(A, t, o) { const s = sz(o), d = .2 * s.L;
      hum(A, t, { fc: [[0, 1500 * s.k], [d, 900 * s.k]], a: .03, d, v: .02 * s.V });
      breath(A, t + .02, { f0: 3000 * s.k, f1: 1800 * s.k, q: 1.5, a: .03, d: d * 1.2, v: .04 * s.V }); } },
    B: { he: 'צפצוף רועד', en: 'trembling peep', rv: .18, vol: 1.12, f(A, t, o) { const s = sz(o), d = .25 * s.L;
      vox(A, t, { w: 'triangle', fc: [[0, 1100 * s.k], [d, 750 * s.k]], a: .03, d, v: .07 * s.V, form: [[1800 * s.k, 1.5, 1]], am: [28, .55] }); } },
    C: { he: 'נשיפונת קטנה', en: 'little huff', rv: .15, vol: 1, f(A, t, o) { const s = sz(o);
      breath(A, t, { f0: 2400 * s.k, f1: 1200 * s.k, q: 1.2, a: .03, d: .2 * s.L, v: .16 * s.V }); } },
  },
  avian: {
    A: { he: 'הומייה יורדת', en: 'falling coo', rv: .24, vol: 0.64, f(A, t, o) { const s = sz(o), d = .38 * s.L;
      hum(A, t, { fc: [[0, 620 * s.k], [d * .3, 660 * s.k], [d, 380 * s.k]], a: .05, d, v: .025 * s.V, vib: [9, 20, .08] });
      breath(A, t, { f0: 1600 * s.k, f1: 900 * s.k, a: .05, d: d * .7, v: .03 * s.V }); } },
    B: { he: 'קריאה שנחלשת', en: 'fading caw-sigh', rv: .22, vol: 0.88, f(A, t, o) { const s = sz(o), d = .3 * s.L;
      vox(A, t, { w: 'triangle', fc: [[0, 850 * s.k], [d, 480 * s.k]], a: .035, d, v: .07 * s.V, form: [[1400 * s.k, 2.5, 1], [2300 * s.k, 3, .3]] }); } },
    C: { he: 'נשימת נוצות', en: 'feathery exhale', rv: .25, vol: 1.43, f(A, t, o) { const s = sz(o), d = .34 * s.L;
      breath(A, t, { f0: 3200 * s.k, f1: 1300 * s.k, q: .9, a: .04, d, v: .06 * s.V });
      hum(A, t + .05, { fc: [[0, 1250 * s.k], [d * .6, 850 * s.k]], a: .04, d: d * .6, v: .012 * s.V }); } },
  },
  serpent: {
    A: { he: 'לחישה ארוכה שדועכת', en: 'long fading hiss', rv: .2, vol: 2, f(A, t, o) { const s = sz(o), d = .55 * s.L;
      breath(A, t, { f0: 2300, f1: 1500, q: 1.3, a: .08, d, v: .07 * s.V }); } },
    B: { he: 'לחישה עם גרון נמוך', en: 'hiss over a low throat', rv: .2, vol: 0.44, f(A, t, o) { const s = sz(o), d = .5 * s.L;
      breath(A, t, { f0: 1400, f1: 900, q: 1, a: .06, d, v: .055 * s.V });
      hum(A, t, { fc: [[0, 120 * s.k], [d, 80 * s.k]], a: .07, d, v: .04 * s.V }); } },
    C: { he: 'אנחת-לחישה יורדת', en: 'sighing hiss, falling tone', rv: .22, vol: 2, f(A, t, o) { const s = sz(o), d = .5 * s.L;
      breath(A, t, { f0: 2600, f1: 1100, q: 1.6, a: .05, d, v: .05 * s.V });
      vox(A, t + .04, { w: 'triangle', fc: [[0, 300 * s.k], [d, 170 * s.k]], a: .06, d, v: .02 * s.V, form: [[600 * s.k, 1.2, 1]] }); } },
  },
  chitin: {
    A: { he: 'רשרוש יבש ורך', en: 'soft dry rustle', rv: .14, vol: 2, f(A, t, o) { const s = sz(o), d = .3 * s.L;
      A.crinkle(t, d, .035 * s.V, 1800 * s.k, 1.2, .012, .03);
      breath(A, t, { f0: 2200 * s.k, f1: 1400 * s.k, q: 1.4, a: .04, d, v: .035 * s.V }); } },
    B: { he: 'צירוץ זעיר יורד', en: 'tiny falling chirr', rv: .16, vol: 0.9, f(A, t, o) { const s = sz(o), d = .26 * s.L;
      vox(A, t, { w: 'triangle', fc: [[0, 2000 * s.k], [d, 1200 * s.k]], a: .03, d, v: .06 * s.V, form: [[2400 * s.k, 2, 1]], am: [42, .7] }); } },
    C: { he: 'נקישות שנרגעות', en: 'clicks settling to a sigh', rv: .14, vol: 1.75, f(A, t, o) { const s = sz(o);
      for (let i = 0; i < 4; i++) A.nz(t + i * .055 * s.L, { type: 'bandpass', f: (1700 - i * 180) * s.k, q: 3, a: .014, d: .04, v: (.05 - i * .008) * s.V });
      breath(A, t + .1, { f0: 1500 * s.k, f1: 800 * s.k, a: .05, d: .25 * s.L, v: .08 * s.V }); } },
  },
  marine: {
    A: { he: 'אנחת בועות', en: 'bubbly sigh', rv: .22, vol: 0.73, f(A, t, o) { const s = sz(o), d = .45 * s.L;
      for (let i = 0; i < 4; i++) A.tone(t + .04 + i * d / 5, { fc: [[0, (420 - i * 40) * s.k], [.07, (620 - i * 50) * s.k]], a: .015, d: .07, v: .018 * s.V });
      breath(A, t, { f0: 500, f1: 250, buf: 'brown', type: 'lowpass', a: .06, d, v: .07 * s.V }); } },
    B: { he: 'אנקה מימית נמוכה', en: 'low watery moan', rv: .25, vol: 0.56, f(A, t, o) { const s = sz(o), d = .55 * s.L;
      hum(A, t, { fc: [[0, 190 * s.k], [d, 120 * s.k]], a: .07, d, v: .04 * s.V, am: [6, .4] });
      breath(A, t, { f0: 700 * s.k, f1: 350 * s.k, a: .07, d: d * .8, v: .03 * s.V }); } },
    C: { he: 'נשיפה דרך מים', en: 'breath through water', rv: .2, vol: 1.37, f(A, t, o) { const s = sz(o), d = .45 * s.L;
      breath(A, t, { f0: 650 * s.k, f1: 300 * s.k, type: 'lowpass', a: .05, d, v: .08 * s.V, am: [13, .6] }); } },
  },
  slime: {
    A: { he: 'בעבוע רטוב שדועך', en: 'wet fading gurgle', rv: .16, vol: 0.61, f(A, t, o) { const s = sz(o), d = .4 * s.L;
      for (let i = 0; i < 5; i++) A.tone(t + .03 + i * d / 6, { fc: [[0, (260 + (i % 2) * 70) * s.k], [.06, (380 + (i % 2) * 90) * s.k]], a: .014, d: .06, v: (.022 - i * .003) * s.V });
      breath(A, t, { f0: 450, f1: 200, buf: 'brown', type: 'lowpass', a: .05, d, v: .07 * s.V }); } },
    B: { he: 'גרגור נמוך', en: 'low burble', rv: .18, vol: 0.77, f(A, t, o) { const s = sz(o), d = .45 * s.L;
      hum(A, t, { fc: [[0, 150 * s.k], [d, 95 * s.k]], a: .05, d, v: .045 * s.V, am: [11, .7] }); } },
    C: { he: 'קרקור-אנחה', en: 'croaking sigh', rv: .16, vol: 1.17, f(A, t, o) { const s = sz(o), d = .32 * s.L;
      vox(A, t, { fc: [[0, 210 * s.k], [d, 140 * s.k]], a: .04, d, v: .09 * s.V, form: [[600 * s.k, 2.5, 1]], am: [30, .6] }); } },
  },
  plant: {
    A: { he: 'חריקת עץ רכה', en: 'soft wood creak', rv: .16, vol: 1.76, f(A, t, o) { const s = sz(o), d = .45 * s.L;
      vox(A, t, { fc: [[0, 170 * s.k], [d, 115 * s.k]], a: .05, d, v: .08 * s.V, form: [[520 * s.k, 3, 1]], am: [32, .7] }); } },
    B: { he: 'נשיפת עלים', en: 'leafy exhale', rv: .2, vol: 2, f(A, t, o) { const s = sz(o), d = .4 * s.L;
      breath(A, t, { f0: 2600 * s.k, f1: 1000 * s.k, q: .8, a: .05, d, v: .06 * s.V });
      A.crinkle(t + .03, d * .8, .02 * s.V, 2600 * s.k, 1, .012, .035); } },
    C: { he: 'גניחת עץ עמוקה', en: 'deep woody groan', rv: .2, vol: 0.49, f(A, t, o) { const s = sz(o), d = .55 * s.L;
      hum(A, t, { w: 'triangle', fc: [[0, 95 * s.k], [d, 66 * s.k]], a: .07, d, v: .045 * s.V });
      breath(A, t, { f0: 320 * s.k, f1: 220 * s.k, q: 1.2, a: .07, d, v: .05 * s.V }); } },
  },
  fire: {
    A: { he: 'אנחת גחלים', en: 'ember sigh', rv: .18, vol: 0.61, f(A, t, o) { const s = sz(o), d = .45 * s.L;
      breath(A, t, { f0: 1500 * s.k, f1: 400 * s.k, type: 'lowpass', a: .05, d, v: .08 * s.V });
      A.crinkle(t + .05, d * .7, .018 * s.V, 2400, .8, .02, .05); } },
    B: { he: 'גניחה עם לחישת אש', en: 'moan with a fiery hiss', rv: .2, vol: 1.7, f(A, t, o) { const s = sz(o), d = .5 * s.L;
      vox(A, t, { fc: [[0, 115 * s.k], [d, 72 * s.k]], a: .05, d, v: .03 * s.V, form: [[380 * s.k, 1.2, 1]] });
      breath(A, t, { f0: 2000, f1: 1300, q: 1.2, a: .06, d: d * .8, v: .035 * s.V }); } },
    C: { he: 'נשימה שכבתה', en: 'a breath going out', rv: .22, vol: 1.32, f(A, t, o) { const s = sz(o), d = .55 * s.L;
      breath(A, t, { f0: 700 * s.k, f1: 260 * s.k, q: .7, a: .07, d, v: .09 * s.V }); } },
  },
  undead: {
    A: { he: 'אנחה יבשה עם קשקוש עצמות', en: 'dry sigh, faint bone rattle', rv: .2, vol: 2, f(A, t, o) { const s = sz(o), d = .42 * s.L;
      breath(A, t, { f0: 1300 * s.k, f1: 700 * s.k, q: 1.3, a: .05, d, v: .06 * s.V });
      A.crinkle(t + .08, d * .6, .025 * s.V, 1500, 1.5, .025, .05); } },
    B: { he: 'גניחה חלולה', en: 'hollow moan', rv: .26, vol: 1.13, f(A, t, o) { const s = sz(o), d = .55 * s.L;
      vox(A, t, { w: 'triangle', fc: [[0, 165 * s.k], [d * .3, 172 * s.k], [d, 110 * s.k]], a: .07, d, v: .08 * s.V, form: [[450 * s.k, 2.2, 1], [800 * s.k, 3, .4]] }); } },
    C: { he: 'נשיפת "הָאָה" מנשימה אחרונה', en: 'last rasping "haah"', rv: .2, vol: 1.89, f(A, t, o) { const s = sz(o), d = .4 * s.L;
      breath(A, t, { f0: 1900 * s.k, f1: 1200 * s.k, q: 1.6, a: .04, d, v: .05 * s.V, buf: 'white' });
      breath(A, t, { f0: 750 * s.k, f1: 500 * s.k, q: 2, a: .05, d, v: .04 * s.V }); } },
  },
  spirit: {
    A: { he: 'יללה אוורירית שנמוגה', en: 'airy fading wail', rv: .35, vol: 0.79, f(A, t, o) { const s = sz(o), d = .5 * s.L;
      hum(A, t, { fc: [[0, 480 * s.k], [d * .35, 520 * s.k], [d, 300 * s.k]], a: .08, d, v: .022 * s.V, vib: [5, 22, .2] });
      breath(A, t, { f0: 1800 * s.k, f1: 900 * s.k, q: 1.5, a: .08, d: d * .8, v: .03 * s.V }); } },
    B: { he: 'אנחת רפאים שורקת', en: 'whistling ghost sigh', rv: .35, vol: 1.46, f(A, t, o) { const s = sz(o), d = .5 * s.L;
      breath(A, t, { f0: 1600 * s.k, f1: 500 * s.k, q: 4, a: .08, d, v: .2 * s.V }); } },
    C: { he: 'שני צלילים יורדים', en: 'two falling tones', rv: .4, vol: 1.01, f(A, t, o) { const s = sz(o), d = .5 * s.L;
      hum(A, t, { fc: [[0, 440 * s.k], [d, 330 * s.k]], a: .08, d, v: .016 * s.V });
      hum(A, t + .03, { fc: [[0, 660 * s.k], [d, 440 * s.k]], a: .1, d: d * .9, v: .01 * s.V }); } },
  },
  humanoid: {
    A: { he: 'נשיפת "הְהְה" אחרונה', en: 'last breathy "hhh"', rv: .18, vol: 2, f(A, t, o) { const s = sz(o), d = .4 * s.L;
      breath(A, t, { f0: 1300 * s.k, f1: 800 * s.k, q: 1.1, a: .04, d, v: .07 * s.V });
      breath(A, t, { f0: 600 * s.k, f1: 450 * s.k, q: 2.5, a: .05, d: d * .8, v: .04 * s.V }); } },
    B: { he: 'גניחת "אֶהְ" רכה', en: 'soft "uhh" groan', rv: .2, vol: 2, f(A, t, o) { const s = sz(o), d = .42 * s.L;
      vox(A, t, { fc: [[0, 135 * s.k], [d * .25, 140 * s.k], [d, 95 * s.k]], a: .05, d, v: .03 * s.V, form: [[620 * s.k, 3, 1], [1150 * s.k, 4, .55], [2400, 5, .15]] });
      breath(A, t, { f0: 900 * s.k, f1: 600 * s.k, q: 1.3, a: .05, d: d * .9, v: .03 * s.V }); } },
    C: { he: 'גניחת "אוּף" קצרה', en: 'short "oof"', rv: .16, vol: 2, f(A, t, o) { const s = sz(o), d = .26 * s.L;
      vox(A, t, { fc: [[0, 160 * s.k], [d, 110 * s.k]], a: .03, d, v: .035 * s.V, form: [[420 * s.k, 2.5, 1], [850 * s.k, 3, .4]] });
      breath(A, t + .02, { f0: 700 * s.k, f1: 400 * s.k, a: .04, d: d * 1.3, v: .045 * s.V }); } },
  },
  stone: {
    A: { he: 'שקיעת אבן רכה', en: 'stone settling', rv: .2, vol: 0.7, f(A, t, o) { const s = sz(o), d = .55 * s.L;
      breath(A, t, { f0: 260 * s.k, f1: 180 * s.k, buf: 'brown', q: 1.2, a: .07, d, v: .16 * s.V });
      A.crinkle(t + .05, d * .7, .02 * s.V, 1200, 1.2, .02, .045); } },
    B: { he: 'זמזום חלול שכבה', en: 'hollow hum dying out', rv: .3, vol: 0.51, f(A, t, o) { const s = sz(o), d = .6 * s.L;
      hum(A, t, { fc: [[0, 95 * s.k], [d, 62 * s.k]], a: .08, d, v: .04 * s.V });
      vox(A, t, { w: 'triangle', fc: [[0, 190 * s.k], [d, 124 * s.k]], a: .08, d: d * .8, v: .018 * s.V, form: [[380 * s.k, 3, 1]] }); } },
    C: { he: 'אנחת אבק', en: 'dusty sigh', rv: .22, vol: 0.55, f(A, t, o) { const s = sz(o), d = .5 * s.L;
      breath(A, t, { f0: 420 * s.k, f1: 200 * s.k, buf: 'brown', type: 'lowpass', a: .06, d, v: .14 * s.V });
      breath(A, t + .04, { f0: 3500, f1: 2500, type: 'highpass', a: .06, d: d * .7, v: .012 * s.V }); } },
  },
  giant: {
    A: { he: 'נשיפה עמוקה מאוד', en: 'very deep exhale', rv: .22, vol: 0.46, f(A, t, o) { const s = sz(o), d = .65 * s.L;
      breath(A, t, { f0: 320 * s.k, f1: 120 * s.k, buf: 'brown', type: 'lowpass', a: .09, d, v: .16 * s.V });
      breath(A, t + .04, { f0: 700 * s.k, f1: 350 * s.k, q: 1, a: .09, d: d * .7, v: .03 * s.V }); } },
    B: { he: 'גניחת "אוּהְהְ" עמוקה', en: 'deep "uhhh" groan', rv: .25, vol: 2, f(A, t, o) { const s = sz(o), d = .65 * s.L;
      vox(A, t, { fc: [[0, 74 * s.k], [d * .3, 78 * s.k], [d, 46 * s.k]], a: .08, d, v: .04 * s.V, form: [[360 * s.k, 2.2, 1], [700 * s.k, 3, .45]] }); } },
    C: { he: 'רעם-גרון נמוך', en: 'low throat rumble', rv: .2, vol: 0.45, f(A, t, o) { const s = sz(o), d = .62 * s.L;
      vox(A, t, { fc: [[0, 58 * s.k], [d, 40 * s.k]], a: .08, d, v: .045 * s.V, form: [[240 * s.k, 1.1, 1]], am: [13, .4] });
      hum(A, t, { fc: [[0, 42 * s.k], [d, 32 * s.k]], a: .1, d, v: .05 * s.V }); } },
  },
  boss: {
    A: { he: 'אנחה אחרונה ארוכה ועמוקה', en: 'long deep last sigh', rv: .3, vol: 0.37, f(A, t, o) { const s = sz(o), d = .72 * cl(s.L, .9, 1.1);
      breath(A, t, { f0: 380 * s.k, f1: 110 * s.k, buf: 'brown', type: 'lowpass', a: .12, d, v: .17 * s.V });
      hum(A, t + .05, { fc: [[0, 48 * s.k], [d, 32 * s.k]], a: .12, d, v: .055 * s.V }); } },
    B: { he: 'גניחת "אוֹהְ" עמוקה', en: 'deep "ohh" groan', rv: .3, vol: 2, f(A, t, o) { const s = sz(o), d = .72 * cl(s.L, .9, 1.1);
      vox(A, t, { fc: [[0, 62 * s.k], [d * .3, 66 * s.k], [d, 38 * s.k]], a: .1, d, v: .042 * s.V, form: [[300 * s.k, 2, 1], [640 * s.k, 2.6, .45]], vib: [4.5, 15, .25] }); } },
    C: { he: 'רטט עמוק וגניחה מרחוק', en: 'deep rumble, distant moan', rv: .4, vol: 1.17, f(A, t, o) { const s = sz(o), d = .72 * cl(s.L, .9, 1.1);
      breath(A, t, { f0: 220 * s.k, f1: 120 * s.k, buf: 'brown', q: 1, a: .12, d, v: .14 * s.V });
      vox(A, t + .08, { w: 'triangle', fc: [[0, 110 * s.k], [d, 70 * s.k]], a: .12, d: d * .85, v: .022 * s.V, form: [[330 * s.k, 2, 1]] }); } },
  },
};

// how loud each size class sits (dBFS, the loudest 50 ms RMS, raw sfx bus at full sliders): the current kill sound is
// about -11 (its string alone -24.5), so even a boss's groan stays 18 dB under it and a medium beast's about 24 dB under
export const DV_TARGET = { tiny: -38, small: -37, medium: -35, large: -33, huge: -31, colossal: -29 };

// the typical size of each family (sound.js would pass the species' own sizeOf / MONSTER_SIZES instead)
export const DV_TYPICAL = { canine: 'medium', feline: 'large', swine: 'medium', hoofed: 'large', bear: 'large', critter: 'tiny', avian: 'small', serpent: 'medium',
  chitin: 'small', marine: 'medium', slime: 'small', plant: 'medium', fire: 'medium', undead: 'medium', spirit: 'medium', humanoid: 'medium', stone: 'large', giant: 'huge', boss: 'colossal' };

// audiodata.js familyOf (the voice families) -> death-voice family. Two of them split by name: a 'beast' is a boar / swine or
// a hoofed beast; 'rodent' is the small critters; 'insect' and 'shell' are both chitin.
// species whose voice family (audiodata.js familyOf) does not fit a death groan: their own death family
export const DV_OVERRIDE = {
  obNemeaCub: 'feline', obPelionBear: 'bear', lernaSnake: 'serpent', obLernaSnake: 'serpent', obAmphis: 'serpent', obGorAmph: 'serpent', obTyphonSpawn: 'serpent',
  obLetoFrog: 'slime', obGadfly: 'chitin', obScolo: 'chitin', obNRScolo: 'chitin', obMyrmex: 'chitin', obHenThief: 'critter', obBeaver: 'critter',
  obChimera: 'fire', obEnceBrood: 'fire', obPelionCent: 'humanoid', obLotus: 'plant', obGoldLotus: 'plant', sporeling: 'plant', obCorycian: 'plant',
  obSporeGhoul: 'plant', obDrownedGuard: 'undead', obAtlantean: 'spirit',
};
export function deathFamilyOf(fam, type = '', T = {}) {
  if (T.boss || T.bossScale || T.giant) return 'boss';
  if (DV_OVERRIDE[type]) return DV_OVERRIDE[type];
  const nm = (String(type) + ' ' + String((T.name && (T.name.en || T.name)) || '')).toLowerCase();
  if (fam === 'beast') return /boar|swine|pig|tusk/.test(nm) ? 'swine' : 'hoofed';
  return { rodent: 'critter', insect: 'chitin', shell: 'chitin' }[fam] || (DV_FAMILIES[fam] ? fam : 'humanoid');
}
