// SKILLS V2, package W (Documentation/skills-v2/IMPLEMENTATION_PLAN.md "W"; MIGRATION.md step 3): the WARRIOR's class pack.
// Roy 05.11 (skills-redesign-brief.md 11, "critical, the most professional level"): each of the warrior's 49 records (8 core
// skills in each of the 5 jobs, the 5 mobility moves, the 4 ultimates) plays its own animation, VFX and sound, from its
// animation_spec, vfx_spec and sfx_spec, in the class's language (IDENTITY.md: heavy, grounded, bronze and blood red; dust,
// stone and hot sparks; shockwaves along the ground; hit-stop and weight on every blow).
//   looks.js   the look of each skill (runtime.js overrideSkill { look }: runStd hooks over the runtime's mechanics)
//   fx.js      the warrior's VFX pieces: soft ribbons, rings, dust, sparks, stone shards, decals, glyphs, her ghost, meshes
//              (no cube or square particle anywhere; every soft dot counted against the record's particle budget; no lights)
//   poses.js   one pose per skill, registered in the shared registry (POSES.SV2 registerPose, overrideSkill { pose: id });
//              the multi-blow skills strike once per blow, on the blow's own time
//   sfx.js     three cues per skill (cast, impact, end) synthesised from the record's sfx_spec words (audio.js addSfx)
//   saves.js   the save mapping from legacy_ids, only when the warrior is live alone (?sv2cls=warrior)
// Installed by install.js (one line) once the runtime is in place; with the switch off nothing here is loaded. The looks,
// poses and sounds take over the warrior's v2 casts as soon as v2 is on (they only touch v2 ids); the save mapping and the
// v2 kit on her bar wait for the per-class switch: ?skillsv2=1&sv2cls=warrior (remembered as 'so.sv2cls'; sv2cls=0 forgets).
// Blow timing: a multi-blow record's blows are fitted inside its own cast (the runtime spaces them .3 s, which ran past the
// cast: Myrmidon Drill's third beat fell after her pose had ended); a channel whose blows cannot fit at .1 s apart (Titan's
// Chainbreaker, Cyclone of Spears, the Twelve Labours) holds her pose until its last blow instead. Budgets per foe unchanged.
import { lookFor, LOOK_IDS } from './looks.js';
import { registerWarriorPoses } from './poses.js';
import { registerCues, play, PLAYED, CUES } from './sfx.js';
import { STATS } from './fx.js';
import { applyHero, mapSave, legacySave, successor, REMOVED } from './saves.js';

export const KEY = 'so.sv2cls';
// the per-class switch: ?sv2cls=warrior (or a list: warrior,rogue), remembered on this browser; ?sv2cls=0 forgets it
export function classLive(cls = 'warrior', loc = typeof location !== 'undefined' ? location : null) {
  let q = null, store = null;
  try { store = typeof localStorage !== 'undefined' ? localStorage : null; } catch { store = null; }
  try { q = loc ? new URLSearchParams(loc.search || '').get('sv2cls') : null; } catch { q = null; }
  if (q === '0' || q === 'off') { try { store?.removeItem(KEY); } catch { /* private window */ } return false; }
  if (q) { try { store?.setItem(KEY, q); } catch { /* private window */ } }
  let v = q; if (!v) { try { v = store?.getItem(KEY) || ''; } catch { v = ''; } }
  return String(v || '').split(',').map((s) => s.trim()).includes(cls);
}

// a multi-blow record's blows inside its cast (see the header); returns { every, dur, beats } or null
export function timingOf(rec, R) {
  const e = R.toEntry(rec), h = e.hits?.[0], ct = Math.max(.3, rec.cast_time);
  if (!h || !(h.n > 1) || e.tgt === 'proj' || e.tgt === 'dash' || e.tgt === 'leap') return null;
  const every = Math.max(.1, Math.min(.3, (ct - h.at - .08) / (h.n - 1)));
  const last = h.at + (h.n - 1) * every, dur = Math.max(ct, +(last + .15).toFixed(3));
  return { every, dur, beats: Array.from({ length: h.n }, (_, i) => ({ at: h.at + i * every, side: i % 2 ? -1 : 1 })) };
}

export function installWarrior(g, api = g.skillsV2) {
  const R = api?.runtime, C = api?.catalog; if (!R || !C) return null;
  if (api.warrior) return api.warrior;
  const recs = C.SKILLS.filter((r) => r.class === 'warrior');
  const timing = {}; for (const r of recs) { const t = timingOf(r, R); if (t) timing[r.skill_id] = t; }
  const poses = registerWarriorPoses(recs, R, timing);
  const casts = {}, cues = {};
  // the runtime's made records: a warrior id made castable gets its blow timing and its pose length (made.set is the one
  // moment every record passes, from learn, ensure or a cast arriving from another page; runtime.js is not edited)
  const tune = (id, m) => {
    const T = timing[id]; if (!T || !m?.e || !m?.s || m._war) return; m._war = true;
    const h = m.e.hits?.[0]; if (h) h.every = T.every;
    m.s.dur = T.dur; m.e.dur = Math.max(m.e.dur || 0, T.dur);
  };
  const made = R.made, set0 = made.set;
  if (!made._war) { made.set = function (k, v) { const out = set0.call(this, k, v); try { tune(k, v); } catch (err) { console.warn('skillsv2 warrior', err); } return out; }; made._war = true; }
  for (const [k, v] of made) tune(k, v);
  for (const rec of recs) {
    const id = rec.skill_id, cue = cues[id] = registerCues(rec), L = lookFor(id, { dur: (x) => timing[x]?.dur });
    R.overrideSkill(id, {
      pose: poses[id]?.pose || id,
      look: (ctx) => {
        if (!ctx.remote) casts[id] = (casts[id] || 0) + 1;
        const H = L(ctx), imp = H.impact;
        // each later blow of a multi-blow skill rings too (the runtime sounds the first)
        H.impact = (c, h, ctr, foes, i) => { if (i > 0 && h && !c.remote) play(cue.impact, id, 'impact'); return imp(c, h, ctr, foes, i); };
        return H;
      },
      sfx: { cast: () => play(cue.cast, id, 'cast'), impact: () => play(cue.impact, id, 'impact'), end: () => play(cue.end, id, 'end') },
    });
  }
  const live = classLive('warrior');
  const W = api.warrior = { ids: recs.map((r) => r.skill_id), live, timing, poses, cues, casts, stats: STATS, played: PLAYED, cueNames: CUES, looks: LOOK_IDS, mapSave: (d) => mapSave(d, C), legacySave: (o) => legacySave(o, C), successor: (id) => successor(id, C), REMOVED, applied: null };
  // the class live alone: her old warrior kit carries on as the v2 skills (her Hero, once, whenever a new one is made)
  if (live) {
    const toast = (x) => { try { g.S?.toast?.(x, 4200); } catch { /* no HUD */ } };
    let acc = 0;
    g.updaters?.push({ fn: (dt) => { if ((acc -= dt) > 0) return; acc = .5; if (g.hero && !g.hero._sv2war && g.state === 'play') W.applied = applyHero(g, R, C, { toast }); } });
  }
  return W;
}
