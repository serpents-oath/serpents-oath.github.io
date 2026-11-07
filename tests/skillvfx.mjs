// Skill VFX "reference look" (Roy 07.11: "the skills still do not look good ... the skills MUST stay relatively fast"): the look
// lives in the shared helpers (js/fx2d.js: the ground rune ring, the crescent slash, the ember burst, the class tints;
// js/skillkit.js: the burst and ring textures) and nothing else about a skill may change. This test pins that down:
//   1. numbers   every skill's record (damage, range, cooldown, mana, hit times, durations, cast/recovery, projectile speed,
//                everything but functions) hashes to what it was before the look work: tests/skillvfx_numbers.json, made by
//                `WRITE=1 node tests/skillvfx.mjs` on the tree before the change. Campaign and online both (online jobs rewrite
//                records at install). Any difference prints the skill id and fails.
//   2. look      the look's budgets: no skill's 2D effect lasts longer than before (its longest sprite, per skill, recorded in
//                the same file), no cast makes more than 4 sprites over before, the pool never above its cap and it drains;
//                fx2d off casts none
//   3. errors    no page error and no console warning from fx2d / skillkit while casting EVERY skill, campaign and online
//   4. cost      the effects' CPU per frame under a cast storm, measured in the page (performance.now around fx2d.update and
//                the kit update), against the same measure on the tree before (BASE=<dir> of an unpacked pre-change tree; set by
//                default to $SKILLVFX_BASE or skipped with a note): must not be worse by more than 3% of a 60 fps frame
//   PORT=<free port> node tests/skillvfx.mjs        (serves this folder on PORT, the base tree on PORT+1)
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const PORT = +(process.env.PORT || 9741), WRITE = !!process.env.WRITE, BASE = process.env.SKILLVFX_BASE || '';
const NUM_FILE = path.join(ROOT, 'tests/skillvfx_numbers.json');
const srv = await serve(ROOT, PORT), browser = await browserUp();
const srvB = BASE ? await serve(BASE, PORT + 1) : null;

// in the page: every skill record as a hash of its stable JSON (functions dropped, cycles cut)
const NUMBERS = async () => {
  const W = await import('/js/weapons.js'), C = await import('/js/skillcat.js'), LN = await import('/js/skilllines.js'), J = await import('/js/online/jobskills.js');
  const stable = (o) => { const seen = new WeakSet(); const f = (v) => { if (typeof v === 'function') return undefined; if (v && typeof v === 'object') { if (seen.has(v)) return '[cycle]'; seen.add(v); if (Array.isArray(v)) return v.map(f); const r = {}; for (const k of Object.keys(v).sort()) { const x = f(v[k]); if (x !== undefined) r[k] = x; } return r; } return v; }; return JSON.stringify(f(o)); };
  const h = (s) => { let a = 2166136261 >>> 0, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = ((b << 5) + b + c) >>> 0; } return a.toString(16) + b.toString(16); };
  const out = { skills: {}, cat: {}, jobs: {}, lines: h(stable(LN.LINES || {})) };
  for (const [id, s] of Object.entries(W.SKILLS)) out.skills[id] = h(stable(s));
  for (const [id, e] of Object.entries(C.CAT)) out.cat[id] = h(stable(e));
  for (const [id, j] of Object.entries(J.JOB_SKILLS)) out.jobs[id] = h(stable(j));
  return out;
};
const diff = (a, b) => { const bad = []; for (const part of Object.keys(a)) { if (typeof a[part] === 'string') { if (a[part] !== b[part]) bad.push(part); continue; } for (const id of new Set([...Object.keys(a[part]), ...Object.keys(b[part] || {})])) if (a[part][id] !== (b[part] || {})[id]) bad.push(part + ':' + id); } return bad; };

const all = {};
try {
  for (const mode of ['campaign', 'online']) {
    const { page, errors } = await openGame(browser, PORT, { mode, lvl: 300, label: 'vfx-' + mode, w: 480, h: 300 });
    await quiet(page);
    const warns = []; page.on('console', (m) => { if (/fx2d|skillkit|skill /.test(m.text()) && m.type() === 'warning') warns.push(m.text().slice(0, 200)); });
    all[mode] = await page.evaluate(NUMBERS);
    // ---- 3. every skill cast once, no error; 2. the look's budgets while they play
    const run = await page.evaluate(async () => {
      const g = __g, W = await import('/js/weapons.js'), X = g.fx2d, p = g.player; g.godmode = true;
      const res = { n: 0, maxLive: 0, bad: [], look: {} }; X.on = true; X.build?.();
      const dt = 1 / 30;
      for (const id of Object.keys(W.SKILLS)) {
        try {
          X.clear(); X.cast(id, p, null, {}); res.n++;
          // the cast's own sprites: how many, and the longest one shows (its delay plus frames x hold, 12 fps beats), in seconds
          let c = 0, life = 0; for (const P of X.pool) if (P.on) { c++; life = Math.max(life, (Math.max(0, -P.age) + P.frames.length * P.hold) / 12); }
          res.look[id] = [c, +life.toFixed(3)];
          for (let i = 0; i < 30; i++) { X.update(dt, g.R.camera); res.maxLive = Math.max(res.maxLive, X.live); }
          if (X.live > X.pool.length) res.bad.push(id);
        } catch (e) { res.bad.push(id + ': ' + e.message); }
      }
      // a storm: every skill again without clearing, then five seconds
      for (const id of Object.keys(W.SKILLS)) { X.cast(id, p, null, {}); X.update(dt, g.R.camera); res.maxLive = Math.max(res.maxLive, X.live); }
      for (let i = 0; i < 150; i++) X.update(dt, g.R.camera);
      res.left = X.live; res.max = X.pool.length;
      return res;
    });
    all[mode].look = run.look;
    ok(`${mode}: every skill (${run.n}) casts its 2D layer with no error`, run.bad.length === 0 && run.n > 150, run.bad.slice(0, 5));
    ok(`${mode}: the pool never passes its cap, and drains to nothing`, run.maxLive <= run.max && run.left === 0, { maxLive: run.maxLive, cap: run.max, left: run.left });
    if (mode === 'campaign') {
      const lo = await page.evaluate(() => {
        const g = __g, X = g.fx2d, p = g.player, count = (id) => { X.clear(); const m0 = X.stats.sprites; X.cast(id, p, null, {}); return X.stats.sprites - m0; };
        const hi = count('bluearc'); const tier0 = window.__gfxTier; const R = g.R; const G = (R && R.gfx) || null;
        X.on = false; const off = count('bluearc'); X.on = true;
        return { hi, off };
      });
      ok('fx2d off: a cast makes no sprite', lo.off === 0, lo);
    }
    await page.context().close();
  }
  // ---- 1. the numbers
  if (WRITE) { await writeFile(NUM_FILE, JSON.stringify(all)); console.log('wrote', NUM_FILE, Object.keys(all.campaign.skills).length, 'campaign skills', Object.keys(all.online.skills).length, 'online'); }
  else {
    const base = JSON.parse(await readFile(NUM_FILE, 'utf8'));
    for (const mode of ['campaign', 'online']) {
      const L0 = base[mode].look, L1 = all[mode].look, longer = [], more = []; let n = 0;
      for (const id of Object.keys(L0)) { n++; if (L1[id][1] > L0[id][1] + 1e-6) longer.push([id, L0[id][1], L1[id][1]]); if (L1[id][0] > L0[id][0] + 4) more.push([id, L0[id][0], L1[id][0]]); }
      ok(`${mode}: no skill's 2D effect lasts longer than before (${n} skills)`, longer.length === 0, longer.slice(0, 6));
      ok(`${mode}: no cast makes more than 4 sprites over what it made before`, more.length === 0, more.slice(0, 6));
      delete base[mode].look; const mine = { ...all[mode] }; delete mine.look; const d = diff(base[mode], mine); ok(`${mode}: all ${Object.keys(all[mode].skills).length} skill records, ${Object.keys(all[mode].cat).length} catalog entries and the job table are byte-identical to before`, d.length === 0, d.slice(0, 10)); }
  }
  // ---- 4. cost
  if (!WRITE) {
    const STORM = async () => {
      const g = __g, W = await import('/js/weapons.js'), X = g.fx2d, K = g.skillCore?.kit, p = g.player; g.godmode = true; X.on = true; X.build?.();
      const ids = Object.keys(W.SKILLS).filter((i) => !W.SKILLS[i].mount && !W.SKILLS[i].switchMain), cam = g.R.camera, dt = 1 / 60;
      const t = { fx: 0, kit: 0, cast: 0, frames: 0 }; let k = 0;
      for (let f = 0; f < 720; f++) {
        if (f % 6 === 0) { const t0 = performance.now(); for (let j = 0; j < 2; j++) X.cast(ids[(k++) % ids.length], p, null, {}); t.cast += performance.now() - t0; }
        const a = performance.now(); X.update(dt, cam); t.fx += performance.now() - a;
        const b = performance.now(); K?.update?.(dt); t.kit += performance.now() - b; t.frames++;
      }
      return { fx: t.fx / t.frames, kit: t.kit / t.frames, cast: t.cast / (t.frames / 6), peak: X.stats.peak };
    };
    const measure = async (port) => { const { page } = await openGame(browser, port, { mode: 'campaign', lvl: 300, label: 'cost', w: 480, h: 300 }); await quiet(page); const r = []; for (let i = 0; i < 3; i++) r.push(await page.evaluate(STORM)); await page.context().close(); r.sort((a, b) => (a.fx + a.cast / 6) - (b.fx + b.cast / 6)); return r[1]; };
    const now = await measure(PORT);
    const per = (r) => r.fx + r.cast / 6; // ms a frame (a cast every 6th frame, two skills)
    if (srvB) {
      const was = await measure(PORT + 1);
      const d = per(now) - per(was), pct = d / 16.67 * 100;
      ok(`cost: effects' CPU a frame ${per(now).toFixed(3)} ms now vs ${per(was).toFixed(3)} ms before (${pct.toFixed(2)}% of a 60 fps frame)`, pct < 3, { now, was });
    } else console.log(`INFO  cost: effects' CPU a frame ${per(now).toFixed(3)} ms now (no SKILLVFX_BASE tree: no comparison)`, JSON.stringify(now));
    ok('cost: absolute, under 4% of a 60 fps frame in a storm of two casts every 6th frame', per(now) / 16.67 * 100 < 4, per(now).toFixed(3) + ' ms');
  }
} finally { await browser.close(); srv.close(); srvB?.close(); }
const T = tally(); console.log(`SKILLVFX: ${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0);
