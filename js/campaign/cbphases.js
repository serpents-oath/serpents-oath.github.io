// Roy 10.12 (CAMPAIGN ONLY): "every boss gets phases, it is boring and repetitive". The chapter bosses already switch an attack in at 70% and
// 35% of their health; this plan lays what makes a boss fight feel like a story over each of those phases (cboss.js reads it at registration).
// What a good boss fight has, and where it is here:
//   1. a calm opening that teaches the boss's one idea             -> phase 0 is left as the chapter wrote it
//   2. each phase a new verb, shown at once                        -> `focus`: the phase's new attack is chosen far more often for its first 28 s
//   3. a change you can see, hear and read                         -> `name` + `color`: the roar, the ring, the coloured aura, "PHASE II: ..." under the bar and a tick on the bar
//   4. a breath, then a reward for having got this far             -> the transition (1.7 s, she cannot be hurt, the player repositions) then `exposed` seconds open to a free flurry (x1.3)
//   5. rising tempo, never unfair                                  -> `rate` (a shorter tell, never under the floor of campdiff.js windFor), `gap` (a shorter recovery), `combo` (the next blow at once)
//   6. the arena fights back                                       -> `rain`: telegraphed blasts near her (full wind-up, at most 5 up), `adds`: a small wave of the boss's own kind
//   7. a last stand that asks for everything learned               -> the final phase holds all of the above
// Every number is kept mild: the tiers (campdiff.js) still scale wind-up and recovery on top, and MORTAL halves the waves.
import { L } from '../text.js';

const rain = (every, n, r, delay, mul, color) => ({ every, n, r, delay, mul, color });
// phase index -> overlay (index 0 is the opening and carries only its name: it is not announced)
export const PHASE_PLAN = {
  c5_hound: [
    { name: L('הציד', 'The Hunt') },
    { name: L('אדים בוערים', 'Venting'), color: '#ffb040', focus: 'vent', rate: .95, rain: rain(6, 1, 2.2, 1.6, .55, '#ffb040') },
    { name: L('כלב נטול רסן', 'Unleashed'), color: '#ff6a2a', focus: 'recall', rate: .9, gap: .8, combo: .3, rain: rain(5, 2, 2.2, 1.5, .5, '#ff6a2a'), exposed: 2.6 },
  ],
  c6_warden: [
    { name: L('הנמל', 'The Harbour') },
    { name: L('הגאות עולה', 'Rising Tide'), color: '#6fd0e0', focus: 'undertow', rate: .95, rain: rain(6, 1, 2.4, 1.6, .55, '#6fd0e0'), adds: { type: 'crab', n: 2, max: 2, r: 6, under: 3 } },
    { name: L('שיטפון', 'Flood'), color: '#2f9fc8', focus: 'sluice', rate: .9, gap: .85, combo: .3, rain: rain(5, 2, 2.4, 1.5, .5, '#2f9fc8') },
  ],
  c7_oracle: [
    { name: L('המבט', 'The Gaze') },
    { name: L('החותם', 'The Seal'), color: '#b07aff', focus: 'seal', rate: .95, rain: rain(6.5, 1, 2.2, 1.6, .55, '#b07aff') },
    { name: L('ההיפוך', 'Inversion'), color: '#ff7ad0', focus: 'invert', rate: .92, gap: .85, combo: .25, rain: rain(5.5, 2, 2.2, 1.5, .5, '#ff7ad0'), exposed: 2.6 },
  ],
  c8_asterion: [
    { name: L('המבוך', 'The Maze') },
    { name: L('הפנייה', 'The Turn'), color: '#d8a848', focus: 'turn', rate: .95, rain: rain(6, 1, 2.4, 1.6, .55, '#d8a848') },
    { name: L('הפרה', 'Breaking Free'), color: '#ff5a3a', focus: 'cut', rate: .9, gap: .8, combo: .35, rain: rain(5, 2, 2.4, 1.5, .5, '#ff5a3a') },
  ],
  c9_charon: [
    { name: L('המעבורת', 'The Ferry') },
    { name: L('החוב והזרם', 'Debt and Current'), color: '#7ad0c0', focus: 'current', rate: .95, rain: rain(6, 1, 2.2, 1.6, .55, '#7ad0c0') },
    { name: L('המעבר האחרון', 'The Last Crossing'), color: '#c0f0e8', rate: .88, gap: .8, combo: .3, rain: rain(5, 2, 2.2, 1.5, .5, '#c0f0e8'), exposed: 2.6 },
  ],
  c10_cerberus: [
    { name: L('ראש אחד', 'One Head') },
    { name: L('שלושה ראשים', 'Three Heads'), color: '#ff8a3a', focus: 'relay', rate: .95, rain: rain(6, 1, 2.3, 1.6, .55, '#ff8a3a'), adds: { type: 'hound', n: 2, max: 2, r: 6, under: 3 } },
    { name: L('הקולר נשבר', 'The Collar Breaks'), color: '#ff3a2a', focus: 'watch', rate: .9, gap: .8, combo: .3, rain: rain(5, 2, 2.3, 1.5, .5, '#ff3a2a') },
  ],
  c11_erinyes: [
    { name: L('כתב האישום', 'The Charge') },
    { name: L('המשפט', 'The Trial'), color: '#e04a4a', focus: 'verdict', rate: .95, rain: rain(6, 1, 2.2, 1.6, .55, '#e04a4a') },
    { name: L('גזר הדין', 'The Sentence'), color: '#a02020', focus: 'evidence', rate: .9, gap: .85, combo: .3, rain: rain(5, 2, 2.2, 1.5, .5, '#a02020'), exposed: 2.6 },
  ],
  c12_hades: [
    { name: L('המלך', 'The King') },
    { name: L('השכבות', 'The Layers'), color: '#8a6ad8', focus: 'layer', rate: .95, rain: rain(6, 1, 2.4, 1.6, .55, '#8a6ad8'), adds: { type: 'lostsoul', n: 2, max: 2, r: 6, under: 3 } },
    { name: L('הצו', 'The Decree'), color: '#c8a8ff', focus: 'decree', rate: .9, gap: .85, combo: .25, rain: rain(5, 2, 2.4, 1.5, .5, '#c8a8ff'), exposed: 2.8 },
  ],
  c13_deucalion: [
    { name: L('הגשם', 'The Rain') },
    { name: L('הלחץ', 'Pressure'), color: '#5aa8e8', focus: 'pressure', rate: .95, rain: rain(6, 1, 2.3, 1.6, .55, '#5aa8e8') },
    { name: L('המבול', 'The Deluge'), color: '#2a78d8', focus: 'echo', rate: .88, gap: .8, combo: .3, rain: rain(5, 2, 2.3, 1.5, .5, '#2a78d8') },
  ],
  c14_sentinel: [
    { name: L('למידה', 'Learning') },
    { name: L('תגובת נגד', 'Counter'), color: '#7ad8d8', focus: 'counter', rate: .95, rain: rain(6, 1, 2.2, 1.6, .55, '#7ad8d8') },
    { name: L('גרסה מתוקנת', 'Revised Edition'), color: '#e0f8a0', focus: 'revised', rate: .9, gap: .85, combo: .3, rain: rain(5, 2, 2.2, 1.5, .5, '#e0f8a0'), exposed: 2.6 },
  ],
  c15_hermes: [
    { name: L('המסירה', 'The Delivery') },
    { name: L('הסיבוב', 'The Relay'), color: '#ffe070', focus: 'relay', rate: .95, rain: rain(6, 1, 2.2, 1.6, .55, '#ffe070') },
    { name: L('מירוץ אחרון', 'The Final Run'), color: '#ffffa0', focus: 'feint', rate: .9, gap: .8, combo: .35, rain: rain(5, 2, 2.2, 1.5, .5, '#ffffa0') },
  ],
  c16_colossus: [
    { name: L('הנפחייה', 'The Forge') },
    { name: L('החום עולה', 'Rising Heat'), color: '#ff8a2a', focus: 'vent', rate: .95, rain: rain(5.5, 1, 2.5, 1.6, .55, '#ff8a2a') },
    { name: L('נתך', 'Meltdown'), color: '#ff4a1a', focus: 'channels', rate: .9, gap: .85, combo: .3, rain: rain(4.5, 2, 2.5, 1.5, .5, '#ff4a1a'), exposed: 2.8 },
  ],
  c17_hera: [
    { name: L('הנול', 'The Loom') },
    { name: L('זוג שקרי', 'False Pair'), color: '#e8a0ff', focus: 'falsepair', rate: .95, rain: rain(6, 1, 2.2, 1.6, .55, '#e8a0ff') },
    { name: L('ההסכמה', 'Consent'), color: '#ffd0ff', focus: 'consent', rate: .9, gap: .85, combo: .25, rain: rain(5, 2, 2.2, 1.5, .5, '#ffd0ff'), exposed: 2.8 },
  ],
  c18_ares: [
    { name: L('החזית', 'The Front') },
    { name: L('הדגל', 'The Banner'), color: '#ff5a4a', focus: 'banner', rate: .95, rain: rain(6, 1, 2.4, 1.6, .55, '#ff5a4a') },
    { name: L('השבועה', 'The Oath'), color: '#c01818', focus: 'oath', rate: .9, gap: .8, combo: .35, rain: rain(5, 2, 2.4, 1.5, .5, '#c01818') },
  ],
  c19_eagle: [
    { name: L('הצל', 'The Shadow') },
    { name: L('השברים', 'Fractures'), color: '#a8c8ff', focus: 'fracture', rate: .95, rain: rain(6, 1, 2.3, 1.6, .55, '#a8c8ff') },
    { name: L('הקריאה', 'The Recall'), color: '#e8f0ff', focus: 'recall', rate: .9, gap: .85, combo: .3, rain: rain(5, 2, 2.3, 1.5, .5, '#e8f0ff'), exposed: 2.6 },
  ],
  c20_zeus: [
    { name: L('הכתר', 'The Crown') },
    { name: L('השתקפות', 'Reflection'), color: '#ffe890', focus: 'reflect', rate: .95, rain: rain(6.5, 1, 2.4, 1.7, .5, '#ffe890') },
    { name: L('השמיים', 'The Heavens'), color: '#a8d8ff', focus: 'heaven', rate: .92, gap: .9, combo: .2, rain: rain(5.5, 2, 2.4, 1.6, .5, '#a8d8ff'), exposed: 2.6 },
    { name: L('הפסק האחרון', 'The Last Verdict'), color: '#ffffff', focus: 'last', rate: .88, gap: .8, combo: .3, rain: rain(4.5, 2, 2.4, 1.5, .5, '#ffffff'), exposed: 3 },
  ],
};

// Roy 10.12: "Zeus can take 15 minutes, but a lot has to happen in it, not a 20-minute grind": three more phases split his fight in six
// stretches of about two minutes, each with its own weather and, from the middle on, waves of storm spirits every 40 s (cboss.js `waves`)
const wave = (n, every, say) => ({ every, first: 14, say, spec: { type: 'harpy', n, max: 3, r: 7, under: 2 } });
export const PHASE_EXTRA = {
  c20_zeus: [
    { hp: .88, name: L('הסערה מתכנסת', 'The Storm Gathers'), color: '#cfe0ff', focus: 'crown', rate: .97, rain: rain(5.5, 1, 2.4, 1.6, .5, '#cfe0ff') },
    { hp: .62, name: L('רעם הדין', 'Thunder of Judgment'), color: '#fff0a0', focus: 'reflect', rate: .94, combo: .2, rain: rain(5, 2, 2.4, 1.5, .5, '#fff0a0'), waves: wave(2, 40, L('רוחות הסערה!', 'Storm spirits!')) },
    { hp: .38, name: L('חמת אולימפוס', 'Wrath of Olympus'), color: '#ffd0a0', focus: 'judgment', rate: .9, combo: .3, rain: rain(4.5, 2, 2.4, 1.5, .5, '#ffd0a0'), waves: wave(2, 36, L('רוחות הסערה!', 'Storm spirits!')) },
  ],
};
