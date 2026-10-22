// node tools/audio-check.mjs : checks every tune of js/music.js (step counts per channel, chord fit of the melodies)
import { buildMusic, REGION_TUNES, TOWN_THEMES, SHIP_TUNE, chordFit } from '../js/music.js';
const S = buildMusic();
const steps = (s) => s.trim().split(/\s+/).reduce((n, t) => n + parseInt(t.split(':')[1] || '1'), 0);
let bad = 0;
for (const [id, s] of Object.entries(S)) {
  const lens = s.ch.map((c) => (c.d != null ? c.d.length : steps(c.m)));
  const L = Math.max(...lens);
  if (lens.some((l) => l !== L) || L % s.bar) { bad++; console.log('LEN', id, lens.join(',')); }
}
const fits = [];
const fit = (id, mel, prog, m) => { const r = chordFit(mel, prog, m); fits.push([id, r.fit]); if (r.fit < .75) console.log('FIT', id, r.fit.toFixed(2), r.bad.slice(0, 6).join('; ')); };
for (const [id, R] of Object.entries(REGION_TUNES)) { fit('rx_' + id, R.x.mel, R.x.prog, R.x.meter || 16); fit('rc_' + id, R.c.riff, R.c.prog, R.x.meter || 16); }
for (const [id, T] of Object.entries(TOWN_THEMES)) { fit('tw_' + id, T.mel, T.prog, T.meter); fit('twc_' + id, T.c.riff, T.c.prog, T.meter); }
fit('ship', SHIP_TUNE.mel, SHIP_TUNE.prog, 12);
const avg = fits.reduce((a, b) => a + b[1], 0) / fits.length;
console.log(Object.keys(S).length, 'songs;', bad, 'length errors; mean chord fit', avg.toFixed(2), '; min', fits.sort((a, b) => a[1] - b[1]).slice(0, 4).map((f) => f[0] + ' ' + f[1].toFixed(2)).join(', '));
if (bad) process.exit(1);
// audiodata.js: every skill signature distinct, every region tune has its data, every city a theme that exists
const AD = await import('../js/audiodata.js');
const sig = new Map(); let dupes = 0;
for (const [id, a] of Object.entries(AD.SKILL_AUDIO)) { const k = [a.el, a.kind, a.root, a.motif.join(',')].join('|'); if (sig.has(k)) { dupes++; console.log('SAME SIGNATURE', id, sig.get(k)); } sig.set(k, id); }
const badReg = Object.keys(AD.REGION_MUSIC).filter((k) => !S['rx_' + k] || !S['rc_' + k] || !S['rn_' + k]);
const badCity = Object.entries(AD.CITY_MUSIC).filter(([, c]) => !TOWN_THEMES[c.theme]).map(([k]) => k);
console.log(Object.keys(AD.SKILL_AUDIO).length, 'skills,', dupes, 'shared signatures;', Object.keys(AD.REGION_MUSIC).length, 'regions,', badReg.length ? 'missing ' + badReg : 'all with tracks;', Object.keys(AD.CITY_MUSIC).length, 'cities', badCity.length ? 'bad ' + badCity : 'ok');
if (dupes || badReg.length || badCity.length) process.exit(1);
