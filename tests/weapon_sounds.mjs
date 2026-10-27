// Weapon sound sets (js/weaponsfx.js): the routing that lets a picked candidate take over V's swings and blows, and the
// default that keeps the game's own sound. Node only, no browser:  node tests/weapon_sounds.mjs
// (tools/weapon-sounds.mjs renders every set through the real engine; this checks which sfx each set answers for.)
import { weaponSoundDef, WEAPON_SOUND_VARIANTS, weaponSoundNames, CAL } from '../js/weaponsfx.js';
import { WEAPON_SOUND_PICK, WEAPON_AUDIO } from '../js/audiodata.js';
import fs from 'node:fs';
// catalog.js WEAPON_TYPES, read from its source (catalog.js pulls in the browser-only renderer)
const WEAPON_TYPES = JSON.parse(/WEAPON_TYPES = (\[[^\]]*\])/.exec(fs.readFileSync(new URL('../js/catalog.js', import.meta.url), 'utf8'))[1].replace(/'/g, '"'));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
// the routing is checked from a clean slate (every type on today's sound unless a check picks one), whatever the game ships
const eng = (pick = {}, offShield = false) => ({ offShield, weaponSoundOf: (c) => (pick[c] ?? 0) | 0 });
const STYLE = { sword1: 'blade', axe1: 'blade', sword2: 'twohand', axe2: 'twohand', spear2: 'polearm', dualSword: 'dual', dualAxe: 'dual' };
const NAMES = ['wh_blade', 'wh_twohand', 'wh_polearm', 'wh_spear', 'wh_dual', 'wh_charge', 'charge_slam', 'wc_miss', 'hit_blade', 'hit_twohand', 'hit_polearm', 'hit_spear', 'hit_dual', 'hit_bash', 'swing', 'clang', 'block_shield'];

const ROY = { shield: 0, sword1: 1, axe1: 4, sword2: 1, axe2: 3, spear2: 4, dualSword: 1, dualAxe: 0 }; // Roy 27.10 04:30
ok('every weapon type has a pick, and the picks are Roy\'s', WEAPON_TYPES.every((t) => WEAPON_SOUND_PICK[t] === ROY[t]) && Object.keys(WEAPON_SOUND_PICK).length === WEAPON_TYPES.length, JSON.stringify(WEAPON_SOUND_PICK));
ok('every weapon type has five candidates with Hebrew and English names', WEAPON_TYPES.every((t) => [1, 2, 3, 4, 5].every((n) => WEAPON_SOUND_VARIANTS[t][n]?.he && WEAPON_SOUND_VARIANTS[t][n]?.en)));
ok('the candidates\' names are all different within a type', WEAPON_TYPES.every((t) => new Set(weaponSoundNames()[t].map((o) => o.en)).size === 5));
ok('every candidate has a level (CAL) for its swing, release, blow and slam', WEAPON_TYPES.every((t) => [1, 2, 3, 4, 5].every((n) => ['sw', 'ch', 'hit', 'sl'].every((k) => CAL[t]?.[n]?.[k] > 0))));
{ // the default: nothing is taken over, for any weapon in hand, with or without a shield
  let none = true; for (const wc of Object.keys(WEAPON_AUDIO)) for (const name of NAMES) for (const sh of [false, true]) if (weaponSoundDef(name, { wc, mat: 'flesh', step: 2 }, eng({}, sh))) none = false;
  ok('with every pick at 0 no sfx is replaced', none);
}
for (const [wc, st] of Object.entries(STYLE)) {
  const E = eng({ [wc]: 3 }), d = (name, o = {}) => weaponSoundDef(name, { wc, mat: 'flesh', ...o }, E);
  const sw = d('wh_' + st), hit = d('hit_' + st);
  ok(`${wc}: candidate 3 plays its own swing, blow, charge, slam, and silences the old miss tail`, sw && hit && d('wh_charge') && d('charge_slam') && d('wc_miss') && sw !== hit && typeof sw.f === 'function');
  const other = Object.values(STYLE).find((s) => s !== st);
  ok(`${wc}: another style's sfx (a skill's wh_${other}) keeps the game's own`, !d('wh_' + other) && !d('hit_' + other));
  ok(`${wc}: other sounds (clang, block) untouched`, !d('clang') && !d('block_shield') && !d('swing'));
  ok(`${wc}: the pick of another type does not reach it`, !weaponSoundDef('wh_' + st, { wc }, eng({ [wc === 'sword1' ? 'axe1' : 'sword1']: 2 })));
}
{ // the shield bash
  const E = eng({ shield: 2 }, true);
  ok('shield: a bash on a body plays the picked bash', !!weaponSoundDef('hit_bash', { wc: 'sword1', mat: 'flesh' }, E));
  ok('shield: a foe\'s bash on V (no body given) keeps the game\'s own', !weaponSoundDef('hit_bash', { wc: 'sword1' }, E));
  ok('shield: with a shield in the off hand the blade finisher\'s shove is the bash\'s swing', !!weaponSoundDef('wh_blade', { wc: 'sword1', step: 2 }, E));
  ok('shield: the blade\'s first two swings stay the sword\'s', !weaponSoundDef('wh_blade', { wc: 'sword1', step: 0 }, E) && !weaponSoundDef('wh_blade', { wc: 'sword1', step: 1 }, E));
  ok('shield: no shield in hand, the finisher stays the sword\'s', !weaponSoundDef('wh_blade', { wc: 'sword1', step: 2 }, eng({ shield: 2 }, false)));
}
console.log(`WEAPON SOUNDS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
