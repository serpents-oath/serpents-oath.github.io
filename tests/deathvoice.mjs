// Roy 06.11 (js/deathvoice.js): every monster has the MapleStory set of three sounds in its family's voice: a hit (no
// knockback), a knock (a blow that sends it back) and its kill, the family's pick in DV_PICK (B for all), +10%, bosses and
// giants ~+5.6 dB, with a fade-away; nothing generic plays over a death any more (no kill_blow and its kithara string, no
// SFX.die, no mon_voice 'die'). Runs the real game in headless Chromium, the campaign and the online dev start:
//   source   no kill_blow / sfxPlay('die') left in the game's code; the bosses (boss.js Kampe, isle_foes.js Echo) and the
//            Kraken (ferry.js) play their kill groan; DV_PICK covers every family with A, B or C
//   kill     a wolf, a boar, a cyclops and a stone hoplite die by the game's own damage: exactly their family's dv_die, and
//            none of kill_blow, die, mon_voice 'die'; those calls replayed on an offline engine schedule no kithara pluck
//   hits     a light blow plays dv_hit_<fam>, a heavy one dv_knock_<fam> (the weapon's own impact plays apart, hit_*)
//   remote   (online) a kill by another player (authority.js quietKill's flags, then die()) plays the same groan
//   levels   every family's hit / knock / kill rendered offline at its size: not silent, no NaN, and under the old death
//            sound (kill_blow + die + mon_voice), peak and loudest 50 ms RMS
//   PORT=12851 node tests/deathvoice.mjs   (serves this folder itself)
// Prints one line per check and "DEATHVOICE: n passed, m failed"; exits 1 on any failure.
import fs from 'node:fs';
import { ROOT, serve, browserUp, ok, tally } from './jobs_testkit.mjs';
import { DV_PICK, DV_FAMILIES, DEATH_VOICES } from '../js/deathvoice.js';

const PORT = +(process.env.PORT || 12851);
const src = (f) => fs.readFileSync(ROOT + '/js/' + f, 'utf8');
// ---- source
{
  const files = fs.readdirSync(ROOT + '/js', { recursive: true }).filter((f) => f.endsWith('.js'));
  const left = files.filter((f) => /sfx(Play)?\(\s*'kill_blow'|sfxPlay\(\s*'die'\s*[,)]/.test(src(f)));
  ok('source: nothing plays kill_blow or SFX.die any more', left.length === 0, left);
  ok('source: kill_blow keeps no kithara string', !/kill_blow:[\s\S]{0,400}A\.pl\(/.test(src('audio.js')));
  ok('source: Kampe and Echo play their own kill groan', /g\.sound\?\.enemyDie\?\.\(this\)/.test(src('boss.js')) && /g\.sound\?\.enemyDie\?\.\(this\)/.test(src('isle_foes.js')));
  ok('source: the Kraken and its arms play theirs', /deathAt\?\.\('boss'\)/.test(src('ferry.js')) && /deathAt\?\.\('marine'/.test(src('ferry.js')));
  ok('source: DV_PICK names A, B or C for every family', Object.keys(DV_FAMILIES).every((f) => DEATH_VOICES[f][DV_PICK[f]]), DV_PICK);
}

const srv = await serve(ROOT, PORT);
const browser = await browserUp();
async function open(q) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(180000);
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&${q}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && __g.sound, null, { timeout: 900000 });
  return { page, ctx, errors };
}
// spawns each type, kills it / hits it through Enemy.damage and returns what was played
const fight = (page, types, remote) => page.evaluate(async ({ types, remote }) => {
  const A = await import('./js/audio.js'), g = __g, p = g.player, out = {};
  g.godmode = true;
  const calls = [], sp0 = A.audio.sfxPlay; A.audio.sfxPlay = function (n, o) { calls.push([n, o?.kind || null, o ? { ...o, pos: undefined } : o]); return sp0.call(this, n, o); };
  try {
    for (const type of types) {
      const R = out[type] = {}, mk = () => { const e = g.spawnEnemy(type, p.pos.x + 6, p.pos.z + 6, { level: g.hero.level, spawnFx: false }); e.hidden = false; e.asleep = false; return e; };
      let e = mk(); R.fam = g.sound.dvFam(e).fam;
      calls.length = 0; e._hr && (e._hr.snd = -9); e.damage(Math.max(1, e.maxHp * .05), p.pos, { noLevel: true, style: 'blade' }); R.light = calls.map((c) => c[0]);
      calls.length = 0; if (e._hr) e._hr.snd = -9; A.audio.lastSfx = {}; e.damage(Math.max(1, e.maxHp * .05), p.pos, { noLevel: true, style: 'blade', heavy: true }); R.heavy = calls.map((c) => c[0]);
      calls.length = 0; A.audio.lastSfx = {};
      if (remote) { e._remoteKill = true; e._rewarded = true; e.boomed = true; e._netQuiet = true; e.hp = Math.min(e.hp, 0); e.die(); } // (authority.js quietKill)
      else e.damage(e.maxHp * 3, p.pos, { noLevel: true, style: 'blade' });
      R.dead = !!e.dead; R.kill = calls.map((c) => [c[0], c[1]]); R.killCalls = calls.filter((c) => !/^hit_|^wc_|^dot_/.test(c[0])).map((c) => [c[0], c[2]]);
      try { e.dispose?.(); } catch { /* */ } g.enemies = g.enemies.filter((x) => x !== e);
    }
  } finally { A.audio.sfxPlay = sp0; }
  // the kill's own calls replayed on an offline engine: does anything schedule a pluck (the kithara string)?
  for (const type of types) {
    const ctx = new OfflineAudioContext(2, 48000, 48000), E = new A.AudioEngine(); E.init({ ctx, offline: true, raw: true });
    let pl = 0; const pl0 = E.pl; E.pl = function (...a) { pl++; return pl0.apply(this, a); };
    for (const [n, o] of out[type].killCalls) E.sfxPlay(n, o);
    out[type].plucks = pl;
  }
  return out;
}, { types, remote });

const TYPES = { wolf: 'canine', boar: 'swine', cyclops: 'giant', stoneSoldier: 'stone' };
async function killChecks(tag, page, remote) {
  const R = await fight(page, Object.keys(TYPES), remote);
  for (const [type, fam] of Object.entries(TYPES)) {
    const r = R[type], die = 'dv_die_' + fam;
    ok(`${tag} ${type}: family ${fam}`, r.fam === fam, r.fam);
    ok(`${tag} ${type}: its death plays only ${die} (no kill_blow, die, mon_voice 'die')`, r.dead && r.kill.filter(([n]) => n === die).length === 1 && !r.kill.some(([n, k]) => n === 'kill_blow' || n === 'die' || (n === 'mon_voice' && k === 'die')), r.kill);
    ok(`${tag} ${type}: no kithara pluck scheduled at its death`, r.plucks === 0, r.plucks);
    if (!remote) {
      ok(`${tag} ${type}: a light blow plays dv_hit_${fam} over the weapon's impact`, r.light.includes('dv_hit_' + fam) && r.light.some((n) => /^hit_/.test(n)) && !r.light.includes('mon_hurt'), r.light);
      ok(`${tag} ${type}: a heavy blow plays dv_knock_${fam}`, r.heavy.includes('dv_knock_' + fam) || (type === 'cyclops' && r.heavy.includes('dv_hit_' + fam)), r.heavy); // (a heavy body is not thrown back)
    }
  }
}
// ---- levels
async function levelChecks(page) {
  const R = await page.evaluate(async () => {
    const AU = await import('./js/audio.js'), DV = await import('./js/deathvoice.js'), AD = await import('./js/audiodata.js'), SR = 48000, ORD = ['tiny', 'small', 'medium', 'large', 'huge', 'colossal'];
    AU.addSfx('t_old_kill', { rv: .45, f(A, t, o) { const big = !!o.heavy; // (kill_blow as it was, string and all)
      A.tone(t, { fc: [[0, big ? 110 : 150], [.35, big ? 28 : 38]], a: .002, d: big ? .6 : .4, v: big ? .7 : .55 }); A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 3000], [.5, 200]], a: .003, d: .45, v: .45 });
      A.nz(t + .02, { type: 'bandpass', q: 2, fc: [[0, 2400], [.3, 500]], d: .3, v: .22 }); A.pl(t + .03, 41, .3, 'kith'); } });
    const render = async (list) => {
      const ctx = new OfflineAudioContext(2, SR * 3.6, SR), E = new AU.AudioEngine(); E.init({ ctx, offline: true, raw: true });
      for (const [n, o] of list) E.sfxPlay(n, o);
      const b = await ctx.startRendering(), L = b.getChannelData(0), Rr = b.getChannelData(1); let pk = 0, best = 0, acc = 0, nan = false; const w = SR * .05, sq = new Float64Array(L.length);
      for (let i = 0; i < L.length; i++) { if (!Number.isFinite(L[i]) || !Number.isFinite(Rr[i])) nan = true; pk = Math.max(pk, Math.abs(L[i]), Math.abs(Rr[i])); sq[i] = (L[i] * L[i] + Rr[i] * Rr[i]) / 2; }
      for (let i = 0; i < L.length; i++) { acc += sq[i]; if (i >= w) acc -= sq[i - w]; best = Math.max(best, acc / w); }
      return { pk: 20 * Math.log10(pk + 1e-9), rms: 10 * Math.log10(best + 1e-18), nan };
    };
    const old = await render([['t_old_kill', {}], ['die', {}], ['mon_voice', { voice: 'growl', f0: 190, w: 1, kind: 'die', vol: .9 }]]), rows = [];
    for (const fam of Object.keys(DV.DV_FAMILIES)) {
      let size = DV.DV_TYPICAL[fam]; const m = DV.DV_MIN_SIZE[fam]; if (m && ORD.indexOf(size) < ORD.indexOf(m)) size = m;
      for (const sz of [size, 'colossal']) { const Z = AD.MONSTER_SIZES[sz];
        for (const kind of ['hit', 'knock', 'die']) { const n = 'dv_' + kind + '_' + fam, r = await render([[n, { k: Z.k, w: Z.w, vol: DV.DV_SFX[n].vol }]]); rows.push({ n, sz, pk: +r.pk.toFixed(1), rms: +r.rms.toFixed(1), nan: r.nan }); } }
    }
    return { old: { pk: +old.pk.toFixed(1), rms: +old.rms.toFixed(1) }, rows };
  });
  ok('levels: every hit / knock / kill renders (not silent, no NaN)', R.rows.every((r) => !r.nan && r.rms > -60), R.rows.filter((r) => r.nan || r.rms <= -60));
  ok(`levels: every one is under the old death sound (peak ${R.old.pk}, RMS ${R.old.rms} dBFS)`, R.rows.every((r) => r.pk < R.old.pk - 6 && r.rms < R.old.rms - 6), R.rows.filter((r) => !(r.pk < R.old.pk - 6 && r.rms < R.old.rms - 6)));
  const by = (k) => R.rows.filter((r) => r.n.startsWith('dv_' + k + '_')), mx = (a, f) => Math.max(...a.map(f));
  ok('levels: a hit is softer than a knock, a knock than a kill (loudest of each)', mx(by('hit'), (r) => r.rms) < mx(by('knock'), (r) => r.rms) && mx(by('knock'), (r) => r.rms) < mx(by('die'), (r) => r.rms));
  console.log('      loudest kill', mx(by('die'), (r) => r.pk), 'dBFS peak; loudest hit', mx(by('hit'), (r) => r.pk), '; knock', mx(by('knock'), (r) => r.pk));
}

try {
  { const { page, ctx, errors } = await open('');
    await killChecks('campaign', page, false); await levelChecks(page);
    ok('campaign: no page errors', errors.length === 0, errors.slice(0, 3)); await ctx.close(); }
  { const { page, ctx, errors } = await open('mode=online');
    await killChecks('online', page, false); await killChecks('online remote', page, true);
    ok('online: no page errors', errors.length === 0, errors.slice(0, 3)); await ctx.close(); }
} catch (e) { ok('ran to the end', false, String(e.stack || e).slice(0, 800)); }
await browser.close(); srv.close?.();
const { pass, fail } = tally();
console.log(`DEATHVOICE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
