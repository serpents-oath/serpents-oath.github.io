// SKILLS V2, package A (the archer): the installer. Wires the 40 archer records (catalog/archer.js) into the v2 runtime
// (runtime.js overrideSkill: RUNTIME_API.md) with their own pose (bow.js: her body in the catalog language's five phases, the
// bow drawn, held and loosed on the plan's shots), their own look (skills.js, built from looks.js and fx.js) and their own
// sound (sfx.js cues 'arc.<id>.draw|loose|hit|end'). Roy 31.10: every archer skill is an arrow. Mechanics stay the
// runtime's (damage, timing, statuses, buffs): the hooks here only draw, sound and move the bow (and make the three moves the
// catalog asks for that the runtime does not: skills.js).
// The switch: ?skillsv2=1&sv2cls=archer (or sv2cls=all; remembered in localStorage 'so.sv2cls', sv2cls=0 clears it).
// Saves: her old archer skills map to the v2 records that carry them on (catalog legacy_ids): the v2 record takes the old
// one's bar slot (and ultimate), and the save keeps writing the old id in that slot, so a page without v2 loads it as before.
// Every frame (skillFx.update, after the runtime's poses): the pack's own particles, the bow of a cast still loosing after
// its pose ended (Rapid Fire: "she can walk while firing"), and fanned arrows nothing draws any more are hidden.
import { ArcherFx, STATS } from './fx.js';
import { toolkit } from './looks.js';
import { bowPlan, archerPose, driveBow, hideStaleFan, BOWSTATS } from './bow.js';
import { SPECS, PAL, bindGame, statusFx } from './skills.js';
import { cue, play, CUES, LOG, dryRun } from './sfx.js';

const KEY = 'so.sv2cls';
// the per-class switch (the page's URL first, then what she chose last time)
export function wanted(loc = globalThis.location) {
  let v = null;
  try { v = new URLSearchParams(loc?.search || '').get('sv2cls'); } catch { /* no URL */ }
  try {
    if (v === '0' || v === 'off') { localStorage.removeItem(KEY); return false; }
    if (v) localStorage.setItem(KEY, v); else v = localStorage.getItem(KEY);
  } catch { /* no storage */ }
  return !!v && /\b(archer|all)\b/.test(v);
}

export async function installArcher(g, api) {
  if (!wanted()) return null;
  const R = await api.runtimeReady; if (!R) return null;
  if (api.archer) return api.archer;
  const cat = api.catalog;
  const W = new ArcherFx(g), X = toolkit(W, g); bindGame(g);
  const recs = cat.SKILLS.filter((r) => r.class === 'archer');
  const plans = {}, specs = {}, fails = [];

  for (const rec of recs) {
    const id = rec.skill_id, make = SPECS[id];
    const s = R.ensure(id); if (!s || !make) { fails.push(id); continue; }
    const e = R.entryOf(id);
    let sp; try { sp = make(X, rec, e) || {}; } catch (err) { console.warn('archer spec', id, err); fails.push(id); continue; }
    specs[id] = sp;
    if (sp.base) s.anim = sp.base;
    const bo = { ...(sp.bow || {}) }; if (bo.turn == null && s.anim !== 'bowshot') bo.turn = -.9; // (the bow's own base pose turns her side-on; the others get it here)
    const plan = plans[id] = bowPlan(rec, e, bo);
    for (const part of ['draw', 'loose', 'hit', 'end']) cue(id, part, sp.sfx?.[part] || (() => {}), { rv: rec.slot === 'ult' ? .4 : .22, gap: part === 'hit' || part === 'loose' ? .03 : .05, loud: rec.slot === 'ult' });
    const pal = { ...(PAL[rec.job_tier] || PAL[1]), ...(sp.hue ? { a: sp.hue } : {}) }, tier = rec.job_tier; // (pass 2b: each skill's own hue leads its draw, flash, decal and motion)
    R.overrideSkill(id, {
      pose: archerPose(rec, plan, { lang: sp.lang, body: sp.body, base: s.anim }),
      sfx: { cast: () => play(id, 'draw'), impact: () => {}, end: () => play(id, 'end') },
      look: () => hooks(id, rec, e, sp, plan, pal, tier),
    });
  }

  // ---- the hooks of one cast (runStd's, every key set so nothing of the generic look is left)
  function hooks(id, rec, e, sp, plan, pal, tier) {
    const shot = sp.shot ? X.shoot(sp.shot) : null, leap = e.tgt === 'leap';
    return {
      windup(c) {
        const far = c.p !== g.player;
        if (c.p?.rig) c.p.rig._arcCast = c; // (the pose's bow keeps this cast's clock: bow.js)
        c._arc = { id, B: W.budget(rec), plan, fly: [], sfx: (part, o = {}) => play(id, part, far ? { ...o, pos: { x: c.p.pos.x, z: c.p.pos.z } } : o) };
        plan.shots.forEach((at, i) => c.at(at, null, () => { // (her own events: no phase, so the core's own timing is untouched)
          if (c.interrupted) return;
          X.muzzle(c, sp.muzzle || pal.a, { feathers: i % 3 ? 0 : 1, ring: sp.muzzleRing });
          c._arc.sfx('loose', { n: i }); BOWSTATS.released++;
          sp.release?.(c, i);
        }));
        if (sp.draw !== false) c._arc.gather = X.gather(c, { colors: [pal.a, pal.b], ...(sp.draw || {}), until: plan.first, wind: sp.draw?.wind || (plan.charge ? pal.sky : null) });
        sp.windup?.(c);
      },
      telegraph(c, pt, life) { if (sp.telegraph) sp.telegraph(c, pt, life); else X.telegraph(c, pt, life, pal.a, e.radius || 3); },
      launch: shot ? shot.launch : () => ({ obj: null, kill() {} }), // (a skill whose arrow is drawn by its release: the runner's bolt is invisible)
      fly: shot ? shot.fly : () => {},
      contact: shot ? shot.contact : () => {},
      impact(c, h, ctr, foes, i) {
        const shp = rec.vfx_spec.shape; // (pass 2: an area that struck the ground marks it, bold, in the skill's colours)
        if (!shot && i === 0 && sp.decal !== false && (h?.r || ['ground', 'circle', 'trap', 'cone'].includes(shp)) && !['zone', 'trap', 'summon'].includes(shp) && !(rec.duration > 0 && shp === 'ground')) X.decal(c, ctr, (h?.r || e.radius || 3), sp.decalColor || pal.a, 1.1, { col2: pal.c });
        try { sp.impact?.(c, h, ctr, foes, i); } catch (err) { console.warn('archer impact', id, err); }
        if (!shot && (i | 0) < 8) c._arc?.sfx('hit', { n: i | 0 });
      },
      dashStart(c) { if (c.e.back && !leap) c.p.facing += Math.PI; motion(c, pal, sp.motion); sp.dashStart?.(c); }, // (as the generic look turns a backward dash)
      dashStep(c, pos) { echo(c, pal, sp.motion); sp.dashStep?.(c, pos); },
      dashEnd(c, pos) { if (c.e.back && !leap) c.p.facing -= Math.PI; sp.dashEnd?.(c, pos); },
      land(c, pos) { sp.land?.(c, pos); },
      buff(c) { sp.buff?.(c); },
      zone(c, ctr, life) { if (sp.decal !== false) X.decal(c, ctr, e.radius || 3, sp.decalColor || pal.a, Math.min(8, life), { col2: pal.c, fill: rec.vfx_spec.shape === 'summon' ? .14 : undefined }); sp.zone?.(c, ctr, life); }, // (a summon's field stays faint: the figure is the read)
      end(c) { sp.end?.(c); },
    };
  }

  // ---- a move reads at a glance (pass 2): a broad ribbon of her colour behind her body and her echoes along the way
  function motion(c, pal, o = {}) { if (c._arc.mov) return; c._arc.mov = W.ribbon(() => (c.done || c.t > c.end ? null : { x: c.p.pos.x, y: c.p.pos.y + .95 + (c.p.lift || 0) + (c.p.fxLift || 0), z: c.p.pos.z }), { color: o.color || pal.a, width: o.width ?? 1.1, len: o.len ?? .4, hot: .5, alpha: .9, cast: c }); }
  function echo(c, pal, o = {}) { const A = c._arc; if (c.t - (A.echoT ?? -9) < (o.every ?? .06)) return; A.echoT = c.t; const kit = g.skillCore?.kit; if (kit?.afterimage && c.p.rig?.root) kit.afterimage(c.p.rig, { color: o.echo || pal.a, op: .45, life: .32 }); }
  X.motion = motion; X.echo = echo;
  // ---- every frame, after the game's skill effects and the runtime's poses
  function frame(dt) {
    W.update(dt);
    const core = g.skillCore, p = g.player;
    for (const c of core?.casts || []) {
      const A = c._arc; if (!A || c.done || c.interrupted || !c.p?.rig) continue;
      if (A.gather && c.t > A.plan.first + .05) A.gather = null;
      const posing = c.p === p ? p.skillT >= 0 && p.castSerial === c.serial : false;
      if (!posing && c.p === p && c.t < A.plan.end && !p.dead) driveBow(c.p.rig, A.plan, c.t); // (the pose is over, the channel looses on: she walks)
    }
    if (p?.rig) hideStaleFan(p.rig);
    const av = globalThis.__rt?.layer?.avatars; if (av && typeof av.forEach === 'function') av.forEach((a) => { if (a?.rig) hideStaleFan(a.rig); });
    if (g.hero && g.hero !== seen) { seen = g.hero; mapSave(g.hero); }
  }
  let seen = null;
  function wrap() {
    const fx = g.skillFx; if (!fx || fx._arcWrap) return;
    const u0 = fx.update; fx._arcWrap = true;
    fx.update = function (dt, cam) { const out = u0.call(this, dt, cam); try { frame(dt); } catch (err) { console.warn('archer frame', err); } return out; };
  }
  wrap(); g.updaters?.push({ fn: () => wrap() });

  // ---- saves: legacy ids <-> v2 records (catalog legacy_ids)
  const toV2 = (l) => { const r = cat.fromLegacy(l); return r && r.class === 'archer' && specs[r.skill_id] ? r.skill_id : null; };
  const toOld = (id, skills) => (recs.find((r) => r.skill_id === id)?.legacy_ids || []).find((l) => skills.includes(l)) || null;
  function mapSave(H) {
    if (!H?.skills) return 0;
    let n = 0;
    for (const l of [...H.skills]) { const v = toV2(l); if (v && !H.skills.includes(v)) { R.ensure(v); H.skills.push(v); n++; } }
    if (Array.isArray(H.slots)) H.slots.forEach((s, i) => { const v = s && toV2(s); if (v && !H.slots.includes(v)) H.slots[i] = v; });
    if (H.ult) { const v = toV2(H.ult); if (v) { H.ult = v; if (H.slots) H.slots[3] = v; } }
    if (!H._arcJSON && typeof H.toJSON === 'function') {
      const j0 = H.toJSON; H._arcJSON = true;
      H.toJSON = function () { // (the old id goes on standing in the slot: a page without v2 loads the save as it always did)
        const d = j0.call(this), sk = d.skills || [];
        if (Array.isArray(d.slots)) d.slots = d.slots.map((s) => (s && specs[s] ? toOld(s, sk) || s : s));
        if (d.ult && specs[d.ult]) d.ult = toOld(d.ult, sk) || d.ult;
        return d;
      };
    }
    return n;
  }

  const A = api.archer = { W, X, SPECS, specs, plans, fails, CUES, LOG, STATS, BOWSTATS, mapSave, dryRun, play, statusFx, ids: recs.map((r) => r.skill_id) };
  if (fails.length) console.warn('skillsv2 archer: not installed', fails);
  return A;
}
