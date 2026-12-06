// Campaign chapters 5-20 (Roy 25.11): what runs a chapter. story.js calls runChapter(story, S, g, n) for ch5..ch20; each
// chapter is one file (ch05.js ...) that exports { n, title, stage(g), async run(C) } and plays in its own stage (stage.js).
// The chapter's script gets a context C:
//   C.g, C.S (the story API; whatever it waits for holds still while she is out of the stage), C.st (the stage), C.PT (its points),
//   C.p (the player), C.story, C.done(id), C.beat(id, fn) (a saved step: a reload resumes at the first unfinished one),
//   C.lv(off) (the chapter's foe level: follows the hero, never under the chapter's floor, campttk.js floorFor), C.checkpoint('point'),
//   C.npc(key, rig, pt, facing) / C.removeNpc(key), C.follower(key, rig) (walks behind her; Roye also strikes ordinary foes lightly),
//   C.scene(async fn) (cutscene on, fn, camera back, cutscene off), C.shot(look, dx, dy, dz, k) (Roy 05.12: taken from the side the
//   camera already is on: the offset's length and height, turned to the camera's bearing on `look`), C.reach(pt, r, objective),
//   C.use(pt, label, objective) (an interact she must use), C.side(id, {at, label, run}) (an optional errand, saved once done),
//   C.fight(spawns) (a story fight, flow.js), C.boss({...}) (the boss loop: retries, reset, yield), C.flag(k, v) (campaign flags),
//   C.card(sub) (the chapter card).
// Saves: beats go in story.done (ids 'c5_...'), flags in g.flags under 'cf_'; nothing else is written. No online code is touched.
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { t, NAMES } from '../i18n.js';
import { MAX_LEVEL } from '../progress.js';
import { animateRig } from '../models.js';
import { batchRig } from '../rigbatch.js';
import { buildStage, V3, off, angOf, dist } from './stage.js';
import { installCBoss, DEFS } from './cboss.js';
import { floorFor } from '../campttk.js'; // Roy 04.12: the chapter's level floor

export const ACT2 = L('מערכה שנייה · האש האחרונה', 'Act Two · The Last Fire');
export const FLOOR_LV = 14; // (before Roy 04.12: one floor for chapters 5-20; now campttk.js floorFor(n): 10 at chapter 5, +1 every three chapters, 15 at chapter 20)
const FILES = { 5: './ch05.js', 6: './ch06.js', 7: './ch07.js', 8: './ch08.js', 9: './ch09.js', 10: './ch10.js', 11: './ch11.js', 12: './ch12.js',
  13: './ch13.js', 14: './ch14.js', 15: './ch15.js', 16: './ch16.js', 17: './ch17.js', 18: './ch18.js', 19: './ch19.js', 20: './ch20.js' };
export const LAST = 20;

export async function runChapter(story, S0, g, n) {
  if (story.done.has('c' + n + '_end')) return; // (a save from after this chapter's last step, the last chapter's above all: nothing to play again)
  let mod;
  try { mod = (await import(FILES[n])).default; } catch (e) { console.warn('campaign chapter', n, e); mod = null; }
  if (!mod) { // a chapter that is not in this build yet: the story waits here
    story.setGoal(null); S0.toast(L('הפרק הבא יגיע בעדכון הקרוב. עד אז, העולם שלך.', 'The next chapter drops in the next update. Till then, the world is yours.'), 9000);
    return new Promise(() => {});
  }
  story.chTitle = mod.title; // (Roy 01.12: the quests window's Story section names the chapter)
  const id = 'c' + n, p = g.player, W = g.world, done = (k) => story.done.has(k);
  mod.setup?.(g); installCBoss(g);
  const st = buildStage(g, { id, ...mod.stage(g) }), PT = st.points, here = st.here;
  // ---- the story door in the overworld: where the chapter starts from, and the way back in if she steps out
  const gate = () => { const f = g.flags.cf_gate; return f ? { x: f[0], z: f[1] } : { x: p.pos.x, z: p.pos.z }; };
  if (!g.flags.cf_gate) g.flags.cf_gate = [Math.round(p.pos.x * 10) / 10, Math.round(p.pos.z * 10) / 10];
  const S = Object.create(S0), C = { g, S, S0, st, PT, p, story, done, n, id, V3, off, angOf, dist, L, THREE };
  let obj = null, mark = null;
  S.objective = (txt) => { obj = txt; if (here()) S0.objective(txt); };
  S.until = (fn) => S0.until(() => here() && fn());
  // (a main step's wait does not end while a side errand runs: the errand's own waits, started after it began, do)
  let sideEp = 0; const mineOk = (ep) => !C.busy || ep === sideEp;
  S.reach = async (pos, r = 2.5) => { const ep = sideEp; mark = g.markTarget = pos; await S.until(() => mineOk(ep) && S0.near(pos, r) && !p.dead); mark = g.markTarget = null; };
  S.goTo = async (pos, cond) => { const ep = sideEp; mark = g.markTarget = pos; await S.until(() => mineOk(ep) && cond()); mark = g.markTarget = null; };
  S.interact = (pos, label, r = 2.4, h, kind) => new Promise((res) => { const it = g.addInteract({ pos, label, r, h, kind: kind || 'story', cond: () => here() && !g.storyFight, onUse: () => { g.removeInteract(it); res(); } }); });
  // ---- people of the chapter: in the stage only
  const npcs = new Map(), followers = [];
  const attach = () => { for (const [k, nn] of npcs) { g.npcs[k] = nn; g.speakers[k] = nn.rig; if (!nn.rig.root.parent) g.scene.add(nn.rig.root); } };
  const detach = () => { for (const [k, nn] of npcs) { if (g.npcs[k] === nn) delete g.npcs[k]; nn.rig.root.removeFromParent(); } };
  C.npc = (key, rig, pt, facing = 0) => {
    C.removeNpc(key);
    rig.root.position.set(pt.x, st.realm.ground(pt.x, pt.z), pt.z); rig.root.rotation.y = facing;
    const nn = { rig, pos: rig.root.position, facing, anim: { moving: false }, name: key }; npcs.set(key, nn);
    if (!rig.root.userData.rb) batchRig(rig); // (drawn merged from its first frame in view: rigbatch.js)
    if (here()) { g.npcs[key] = nn; g.scene.add(rig.root); } g.speakers[key] = rig; return nn;
  };
  C.removeNpc = (key) => { const nn = npcs.get(key); if (!nn) return; nn.rig.root.removeFromParent(); if (g.npcs[key] === nn) delete g.npcs[key]; npcs.delete(key); const i = followers.indexOf(nn); if (i >= 0) followers.splice(i, 1); };
  // someone who walks with her (Roye from chapter 13): keeps a few steps behind, stands still in a cutscene or where a chapter holds him
  C.follower = (key, rig, o = {}) => { const nn = C.npc(key, rig, off(p.pos, p.facing + Math.PI, 2)); nn.gap = o.gap || 2.6; nn.hold = false; nn.fights = o.fights ?? key === 'rain'; nn.atk = -1; nn.foe = null; followers.push(nn); return nn; };
  // Roy 26.11: Roye fights beside her in the campaign, he just does not take much off: he goes for the nearest ordinary foe
  // by her (never a boss: the chapters stand him aside for those), a light blow about every 1.3 s for 2% of the foe's life,
  // and he never lands the last one. Foes do not target him.
  const fight = (f, dt) => {
    let e = f.foe; if (e && (e.dead || e.yielded || e.hp <= 1 || Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > 16)) e = f.foe = null;
    if (!e) { let bd = 13; for (const q of g.enemies) { if (q.dead || q.yielded || q.D || q.T?.boss || q.hp <= 1) continue; const d = Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z); if (d < bd) { bd = d; e = q; } } f.foe = e; }
    if (!e) { if (f.atk >= 0) { f.atk = -1; f.anim.attackT = -1; } return false; }
    const dx = e.pos.x - f.pos.x, dz = e.pos.z - f.pos.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz), reach = 1.5 + (e.T?.radius || .5);
    f.rig.root.rotation.y = a; f.cool = (f.cool || 0) - dt;
    if (f.atk >= 0) { // the blow: lands at .45 of its half second
      const was = f.atk; f.atk += dt / .5; f.anim.attackT = Math.min(1, f.atk); f.anim.moving = false;
      if (was < .45 && f.atk >= .45 && d < reach + .8 && !e.dead) { const amt = Math.min(e.maxHp * .02, e.hp - 1); if (amt > 0) e.damage(amt, f.pos, {}); }
      if (f.atk >= 1) { f.atk = -1; f.anim.attackT = -1; f.cool = .8; }
    } else if (d > reach) { const s = Math.min(5.6 * dt, d - reach + .1), nx = f.pos.x + Math.sin(a) * s, nz = f.pos.z + Math.cos(a) * s;
      if (!st.realm.blocked(nx, nz)) { f.pos.x = nx; f.pos.z = nz; } f.pos.y = st.realm.ground(f.pos.x, f.pos.z); f.anim.moving = true; f.anim.speed = 1.1; f.anim.run = true;
    } else { f.anim.moving = false; if (f.cool <= 0) f.atk = 0; }
    return true;
  };
  const fu = { fn: (dt) => {
    if (fu.dead) return false; if (!here()) return true;
    for (const f of followers) {
      if (f.hold || g.cutscene) { f.anim.moving = false; f.anim.attackT = -1; f.atk = -1; continue; }
      if (f.fights && fight(f, dt)) continue;
      const d = Math.hypot(p.pos.x - f.pos.x, p.pos.z - f.pos.z);
      if (d > 30) { const q = off(p.pos, p.facing + Math.PI, 2); f.pos.x = q.x; f.pos.z = q.z; }
      if (d > f.gap) { const a = Math.atan2(p.pos.x - f.pos.x, p.pos.z - f.pos.z), sp = Math.min(d - f.gap + .5, d > 7 ? 8.5 : 5.2) * 1, s = Math.min(sp * dt, d - f.gap), nx = f.pos.x + Math.sin(a) * s, nz = f.pos.z + Math.cos(a) * s;
        if (!st.realm.blocked(nx, nz)) { f.pos.x = nx; f.pos.z = nz; } f.pos.y = st.realm.ground(f.pos.x, f.pos.z); f.rig.root.rotation.y = a; f.anim.moving = true; f.anim.speed = sp / 5; f.anim.run = sp > 6;
      } else f.anim.moving = false;
    }
    return true;
  } }; g.updaters.push(fu);
  // ---- helpers
  C.lv = (o = 0) => Math.max(1, Math.min(MAX_LEVEL, Math.max(floorFor(n), g.hero.level) + o)); // Roy 04.12: the chapter's floor (campttk.js), so a level-10 hero after chapter 4 meets level-11 foes, not 15
  C.flag = (k, v) => { if (v === undefined) return g.flags['cf_' + k]; g.flags['cf_' + k] = v; return v; };
  C.beat = async (k, fn) => { if (done(k)) return false; await fn(); story.done.add(k); g.autosave(); return true; };
  C.checkpoint = (name) => { g.realmCheckpoint = PT[name] || PT.start; g.flags['cf_cp' + n] = name; };
  C.card = (sub) => S0.card(ACT2, sub || L(`פרק ${n}: ${mod.title.he}`, `Chapter ${n}: ${mod.title.en}`));
  // Roy 05.12 ("in dialogues the camera jumps from one side to the other to set itself; take the dialogue from the side the
  // character comes from, so it only has to centre them"): the shot's offset (dx, dz) was fixed to the world, so a talk she
  // walked up to from the other side swung the camera half round her. Now the same length and height, turned to the bearing
  // the camera already has on the spot (then a little either way, then the written side, if something solid is in the way)
  C.shot = (look, dx = 5, dy = 4, dz = 7, k = 1.5) => {
    const gy = st.realm.ground(look.x, look.z), at = V3(look.x, gy + (look.y ?? 1.5), look.z), h = Math.hypot(dx, dz);
    const cp = g.cam.mode === 'manual' ? g.cam.tPos : g.R?.camera?.position, a0 = cp ? Math.atan2(cp.x - look.x, cp.z - look.z) : Math.atan2(dx, dz);
    const rigs = [g.player?.rig, ...Object.values(g.speakers || {}).filter((r) => r?.root?.parent && r.root.position.distanceTo(at) < 8)].filter(Boolean);
    const put = (a) => V3(look.x + Math.sin(a) * h, gy + dy, look.z + Math.cos(a) * h);
    const open = (q) => st.realm.ground(q.x, q.z) < q.y - 1 && (!g.shotClear || g.shotClear(rigs, q) === Infinity);
    let pos = null;
    if (cp && h > .5) for (const da of [0, .35, -.35, .7, -.7]) { const q = put(a0 + da); if (open(q)) { pos = q; break; } }
    return S0.camTo(pos || V3(look.x + dx, gy + dy, look.z + dz), at, k);
  };
  C.scene = async (fn) => { S0.objective(null); S0.setCutscene(true); try { await fn(); } finally { S0.camFollow(3); S0.setCutscene(false); if (obj && here()) S0.objective(obj); } };
  C.reach = async (pt, r = 3, objective) => { if (objective) S.objective(objective); await S.reach(pt, r); if (objective) S.objective(null); };
  C.use = async (pt, label, objective, r = 2.6) => { if (objective) S.objective(objective); mark = g.markTarget = pt; await S.interact(pt, label, r, 1.6); mark = g.markTarget = null; if (objective) S.objective(null); };
  C.fight = (spawns, o) => S.fight(spawns, o);
  // an optional errand: an interact that waits; done once (saved), never holds the chapter up
  const sides = [];
  C.side = (k, o) => {
    if (done(k)) return;
    const it = g.addInteract({ pos: o.at, label: o.label, r: o.r || 2.6, h: 1.6, kind: 'quest', cond: () => here() && !g.storyFight && !g.cutscene && !C.busy && (!o.cond || o.cond()),
      onUse: async () => { g.removeInteract(it); const o0 = obj, m0 = mark || g.markTarget; sideEp++; C.busy = true; try { await o.run(C); } finally { C.busy = false; obj = o0; mark = m0; if (here()) { S0.objective(obj); g.markTarget = mark; } } story.done.add(k); g.autosave(); } });
    sides.push(it);
  };
  // the boss loop. o: { type, at, center?, gate?, inside (where she stands when the gate shuts), intro(b), hint (after two falls),
  //   reset() (put the arena back for a retry), onPhase(b, n), lvl (level offset) } -> the boss (yielded, or dead and gone)
  C.boss = async (o) => {
    const D = DEFS[o.type], inside = o.inside || PT.bossIn || PT.boss;
    g.realmCheckpoint = inside;
    const spawn = () => { const b = g.spawnEnemy(o.type, o.at.x, o.at.z, { story: true, level: C.lv(o.lvl ?? 1), night: false, facing: o.facing ?? 0, frozen: true, center: o.center }); b.holdDeath = !!o.holdDeath; return b; };
    let b = spawn(), falls = 0; g.speakers[o.type] = b.rig;
    if (o.gate) st.gate(o.gate, true);
    if (o.intro) await C.scene(() => o.intro(b));
    g.onCBossPhase = (bb, ph) => o.onPhase?.(bb, ph);
    g.respawned = false;
    for (;;) {
      g.storyFight = true; b.frozen = false; S0.music(o.music || 'boss');
      await S0.until(() => b.dead || b.yielded || (p.dead && !b.dead));
      if (b.dead || b.yielded) break;
      await S0.until(() => g.respawned && !p.dead); g.respawned = false; falls++;
      for (const e of g.enemies) { try { e.dispose(); } catch (err) { e.dead = true; e.rig?.root?.removeFromParent(); } }
      g.enemies = []; g.proj?.clear?.(); g.markTarget = null;
      try { o.reset?.(); } catch (err) { console.warn('boss reset', err); }
      if (!here()) await st.enter(inside, { dark: true });
      await g.teleport(inside.x, inside.z); if (o.gate) st.gate(o.gate, true);
      S0.setCutscene(false); S0.camFollow(3); g.fade(0, .6);
      if (falls === 2 && o.hint) S0.toast(o.hint, 9000);
      b = spawn(); g.speakers[o.type] = b.rig;
      await S0.wait(1);
    }
    if (p.dead) { await S0.until(() => g.respawned && !p.dead); g.respawned = false; }
    g.storyFight = false; g.onCBossPhase = null; g.musicAuto = true; S0.music(null);
    for (const e of g.enemies) if (e !== b && !e.dead) { try { e.die(); } catch (err) { /* */ } }
    if (o.gate) st.gate(o.gate, false);
    g.campGear?.bossDone?.(n, { x: b.pos.x, z: b.pos.z }); // Roy 03.12 (campgear): the chapter's boss-drop weapon and set, once per save
    void D;
    return b;
  };
  // ---- in: the first time through the chapter's opening (mod.open, in the overworld), afterwards straight back to her checkpoint
  if (mod.open && !done(id + '_open')) { await mod.open(C); story.done.add(id + '_open'); g.autosave(); }
  const cp = () => PT[g.flags['cf_cp' + n]] || PT.start;
  const leaveUse = g.addInteract({ pos: PT.start, r: 2.4, h: 1.4, kind: 'quiet', label: L('לצאת מכאן (הסיפור יחכה)', 'Leave this place (the story waits here)'),
    cond: () => here() && !g.storyFight && !g.cutscene && !C.busy, onUse: async () => { detach(); await st.leave(gate()); S0.objective(L(`חזרי אל הסימן המוזהב, שם הסיפור מחכה: פרק ${n}, ${mod.title.he}`, `Go back to the gold mark, where the story waits: Chapter ${n}, ${mod.title.en}`)); story.setGoal(gate(), mod.title, n); } });
  const backUse = g.addInteract({ pos: gate(), r: 3.2, h: 2, kind: 'story', label: L(`להמשיך: ${mod.title.he}`, `Continue: ${mod.title.en}`),
    cond: () => !W.realm && story.ch === 'ch' + n && !g.cutscene, onUse: async () => { await st.enter(cp(), { back: gate() }); attach(); story.setGoal(null); S0.objective(obj); if (mark) g.markTarget = mark; } });
  if (!here()) { await st.enter(cp(), { back: gate(), slow: true }); attach(); }
  story.setGoal(null);
  try { await mod.run(C); } finally {
    fu.dead = true; g.removeInteract(leaveUse); g.removeInteract(backUse); for (const it of sides) g.removeInteract(it);
  }
  // ---- out: back in the world at the chapter's own place if it names one (mod.exit(g) -> {x, z}), else where she came in
  S0.objective(null); g.markTarget = null;
  const ex = mod.exit?.(g) || gate();
  S0.setCutscene(true); detach(); for (const k of [...npcs.keys()]) C.removeNpc(k);
  await st.leave(ex, { dark: true });
  g.flags.cf_gate = [Math.round(ex.x * 10) / 10, Math.round(ex.z * 10) / 10]; delete g.flags['cf_cp' + n];
  g.checkpoint = { x: ex.x, z: ex.z };
  S0.camFollow(50); await g.fade(0, 1.2); S0.setCutscene(false);
}
// a dry spot by a place's waystone (a chapter's exit into the world): null when the place has none
export function placeSpot(g, placeId) { const w = (g.waystones || []).find((x) => x.place === placeId); return w ? { x: w.x + 2.5, z: w.z + 2.5 } : null; }
export { L, NAMES, t, animateRig };
