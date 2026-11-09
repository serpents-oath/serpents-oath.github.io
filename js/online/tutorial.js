// BETA ONLINE: the interactive tutorial (Roy 26.10 18:21, spec-2610.md "Online start and interactive tutorial"). Online only.
// A new character wakes on the road by a small village near Elaia (play.js onlineSpawn). There Elder Kleon greets her and
// hands out two teaching quests, followed in the quest panel as a checklist (ui.js tracker: done ticked, the current step
// with its count):
//   1  walk to him (the move keys pop up), talk (the use key), walk a little, then the first quest: drive off the
//      wild boars close to the village (the gold arrow and the minimap's star point at them; the first time she nears them,
//      how to strike, shield and roll), pick up the hide one of them leaves, and back to him
//   2  he teaches Dash (the campaign's 'charge', her first skill) and sends her to defeat three more with a skill: a boar
//      counts when a skill struck it before it fell. Back to him: potions, some EXP and the next steps (map, satchel, party,
//      friends, Elaia up the road).
// Progress lives in the world save (g.flags.tut: the step and the count; tutDash: Dash was given, play.js onlineSave keeps it
// on the next load; tutDone: finished), so a reload picks up at the step she was on. The boars are her own (spawnEnemy, level 1,
// never aggressive under level 30: online/mobs.js), spawned again at their spot whenever a step needs them.
import * as THREE from '../three.module.min.js';
import * as T from '../terrain.js';
import { L } from '../text.js';
import { t, NAMES } from '../i18n.js';
import { actionKey, actionKeys } from '../keys.js';
import { ITEMS } from '../rpg.js';
import { makeElder } from '../cast.js';
import { onlineSpawn } from './play.js';
import { ONLINE_QUEST_EXP } from '../quests.js'; // (Roy 27.10: quests give x1.5 EXP online)
import { questExp } from '../pacing.js';
import { statueSpot, WORSHIP } from './statue.js';
import { ctlMode, openCtlPicker } from '../controls.js';

const WHO = 'tutElder';
NAMES[WHO] = { n: L('הזקן קלאון', 'Elder Kleon'), c: '#d9c08a' };
const HIDE = 'm_hide';
const KILLS1 = 4, KILLS2 = 3;
// Roy 31.10: (1) Kleon stands in the village, in front of the statue its people pray to (statue.js), facing out over the
// green; (2) the tutorial's own boars are weak: a fifth of a boar's health, and every blow takes at least half of it (one or
// two blows), and they barely scratch her (BOAR.dmg); (3) until she finishes, she stays inside BOUNDS: the fenced village
// (poi.js startFence) and the boars' field beside it, a soft wall she slides along (a toast the first time); a teleport
// out (staff /tp) lifts it until she walks back in, a fall wakes her inside, and it is gone once the lessons are done
export const ELDER_AT = { d: WORSHIP.r + 1.2 }; // m in front of the statue's middle (the worshippers kneel at WORSHIP.r, to the sides)
export const BOAR = { hp: .2, minHit: .55, dmg: 1.5 };
export const BOUNDS = { village: 27, field: 15, tp: 6 }; // m: round the village's middle, round the field, a jump this far past the edge is a teleport

const TX = {
  title: L('צעדים ראשונים', 'First Steps'),
  steps: [
    L('לכי אל הזקן בכפר', 'Walk to the elder in the village'),
    L('דברי איתו', 'Talk to him'),
    L('לכי קצת', 'Walk for a moment'),
    L('גרשי חזירי בר ליד הכפר', 'Drive off the wild boars by the village'),
    L('הרימי את העור שהשאירו', 'Pick up the hide they left'),
    L('חזרי אל הזקן', 'Go back to the elder'),
    L('הביסי חזירי בר בעזרת כישור', 'Defeat wild boars with a skill'),
    L('חזרי אל הזקן לפרס', 'Go back to the elder for your reward'),
  ],
  label: L('לדבר עם הזקן קלאון', 'Talk to Elder Kleon'),
  hello: [
    L('ברוכה הבאה, נוסעת! טוב לראות פנים חדשות בכפר הקטן שלנו.', 'Welcome, traveller! Good to see a new face in our little village.'),
    L('לפני שתצאי לדרכים, תני לזקן ללמד אותך כמה דברים. הדרכים כאן לא סלחניות.', 'Before you take to the roads, let an old man teach you a thing or two. The roads here are not forgiving.'),
    L('קודם, הרגליים. לכי קצת, שאראה שאת זריזה.', "First, your legs. Walk a little, let me see you're quick."),
  ],
  boars: L('יופי! עכשיו, חזירי בר הורסים לנו את השדות ממש כאן, מחוץ לכפר. גרשי ארבעה. החץ יראה לך איפה.', 'Good! Now, wild boars are wrecking our fields just outside the village. Drive off four. The arrow will show you where.'),
  back1: [
    L('כל הכבוד! ואת גם הבאת עור. ככה לומדים לאסוף שלל: מה שנופל, מרימים.', 'Well done! And you brought a hide too. That is how you gather spoils: what falls, you pick up.'),
    L('עכשיו משהו חשוב באמת: כישור. אלמד אותך את הזינוק, דהירה קדימה שפוגעת במי שבדרך.', 'Now something that really matters: a skill. I will teach you Dash, a rush forward that strikes whoever is in the way.'),
    L('לכי ותבסי עוד שלושה חזירים, אבל הפעם עם הכישור. רק ככה לומדים.', 'Go and defeat three more boars, but this time with the skill. That is the only way to learn.'),
  ],
  back2: [
    L('את מוכנה. קחי את השיקויים האלה לדרך.', 'You are ready. Take these potions for the road.'),
    L('אליאה במעלה הדרך. שם יש סוחרים, מקדש ומשימות. בהצלחה, נוסעת.', 'Elaia is up the road. There are merchants, a temple and quests there. Good luck, traveller.'),
  ],
  again: L('החזירים עוד שם. החץ מראה את הדרך.', 'The boars are still out there. The arrow shows the way.'),
  ctl: L('ועוד דבר: איך את מעדיפה להילחם? בחרי, ואלמד אותך את המקשים שלך.', 'One more thing: how do you like to fight? Choose, and I will teach you your own keys.', 'Una cosa más: ¿cómo prefieres luchar? Elige, y te enseñaré tus teclas.'),
  wall: L('קודם סיימי את השיעורים של הזקן קלאון.', "Finish Elder Kleon's lessons first.", 'Primero termina las lecciones del anciano Kleon.'),
};

// the hint lines: the keys she has bound (keys.js), the touch buttons, or the controller (gamepad.js)
const H = (o) => {
  const mode = ctlMode(), pad = mode === 'pad', touch = o.input?.touch, kbd = mode === 'keyboard'; // (the control mode, controls.js)
  return {
    move: pad ? L('<b>תנועה</b>: הסטיק השמאלי', '<b>Move</b>: the left stick') : touch ? L('<b>תנועה</b>: גררי באצבע בצד שמאל של המסך', '<b>Move</b>: drag a finger on the left of the screen')
      : L(`<b>תנועה</b>: ${actionKeys(['up', 'left', 'down', 'right'])}`, `<b>Move</b>: ${actionKeys(['up', 'left', 'down', 'right'])}`),
    talk: pad ? L('<b>לדבר</b>: X', '<b>Talk</b>: X') : touch ? L('<b>לדבר</b>: הכפתור שמופיע ליד', '<b>Talk</b>: the button that appears') : L(`<b>לדבר</b>: ${actionKey('interact')}`, `<b>Talk</b>: ${actionKey('interact')}`),
    // (combat57, Roy 09.11: no sprint online: the step asks her to walk a little)
    run: pad ? L('<b>תנועה</b>: הסטיק השמאלי, כמה צעדים', '<b>Move</b>: the left stick, a few steps') : touch ? L('<b>תנועה</b>: גררי באצבע בצד שמאל של המסך, כמה צעדים', '<b>Move</b>: drag a finger on the left of the screen, a few steps')
      : L(`<b>תנועה</b>: ${actionKeys(['up', 'left', 'down', 'right'])}, כמה צעדים`, `<b>Move</b>: ${actionKeys(['up', 'left', 'down', 'right'])}, a few steps`),
    fight: pad ? L('<b>מכה</b>: A (החזיקי למכה טעונה) · <b>מגן</b>: LT · <b>גלגול</b>: B', '<b>Strike</b>: A (hold for a charged blow) · <b>Shield</b>: LT · <b>Roll</b>: B')
      : touch ? L('<b>מכה</b>, <b>מגן</b> ו<b>גלגול</b>: הכפתורים בצד ימין', '<b>Strike</b>, <b>Shield</b> and <b>Roll</b>: the buttons on the right')
      : kbd ? L(`<b>מכה</b>: ${actionKey('attack')} (לכיוון שאת פונה; החזיקי למכה טעונה) · <b>מגן</b>: ${actionKey('block')} · <b>גלגול</b>: ${actionKey('dodge')}`, `<b>Strike</b>: ${actionKey('attack')} (where you face; hold for a charged blow) · <b>Shield</b>: ${actionKey('block')} · <b>Roll</b>: ${actionKey('dodge')}`, `<b>Golpe</b>: ${actionKey('attack')} (hacia donde miras; mantén para cargar) · <b>Escudo</b>: ${actionKey('block')} · <b>Rodar</b>: ${actionKey('dodge')}`)
      : L(`<b>מכה</b>: קליק לכיוון הסמן (החזיקי למכה טעונה) · <b>מגן</b>: קליק ימני · <b>גלגול</b>: ${actionKey('dodge')}`, `<b>Strike</b>: click toward the cursor (hold for a charged blow) · <b>Shield</b>: right-click · <b>Roll</b>: ${actionKey('dodge')}`, `<b>Golpe</b>: clic hacia el cursor (mantén para cargar) · <b>Escudo</b>: clic derecho · <b>Rodar</b>: ${actionKey('dodge')}`),
    loot: L('<b>שלל</b>: עברי מעל מה שנפל כדי להרים אותו', '<b>Loot</b>: walk over what fell to pick it up'),
    skill: (k) => pad ? L('<b>כישור</b>: Y. הוא עולה מאנה, הפס הכחול', '<b>Skill</b>: Y. It costs mana, the blue bar') : touch ? L('<b>כישור</b>: כפתור הכישור הראשון', '<b>Skill</b>: the first skill button')
      : L(`<b>כישור</b>: ${k || actionKey('skill0')}. הוא עולה מאנה, הפס הכחול`, `<b>Skill</b>: ${k || actionKey('skill0')}. It costs mana, the blue bar`),
    next: pad ? L('<b>מפה</b>: R3 · <b>תיק</b>: View · <b>הגדרות</b>: Menu', '<b>Map</b>: R3 · <b>Satchel</b>: View · <b>Settings</b>: Menu')
      : L(`<b>מפה</b>: ${actionKey('map')} · <b>תיק</b>: ${actionKey('inventory')} · <b>פארטי</b>: ${actionKey('party') || 'P'} · <b>חברים</b>: ${actionKey('friends') || 'B'}`, `<b>Map</b>: ${actionKey('map')} · <b>Satchel</b>: ${actionKey('inventory')} · <b>Party</b>: ${actionKey('party') || 'P'} · <b>Friends</b>: ${actionKey('friends') || 'B'}`),
  };
};

const free = (g, x, z) => !g.world.collide?.blocked?.(x, z, .6) && !(g.world.depthAt?.(x, z) > .3);
// the first free spot from (x, z) outwards along a few directions
function spotNear(g, x, z, dir, dist) {
  for (let k = 0; k < 16; k++) {
    const a = dir + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .35;
    const px = x + Math.sin(a) * dist, pz = z + Math.cos(a) * dist;
    if (free(g, px, pz)) return { x: px, z: pz };
  }
  return { x: x + Math.sin(dir) * dist, z: z + Math.cos(dir) * dist };
}

export function runTutorial(g, S, o = {}) {
  const F = g.flags;
  if (F.tutDone || g.hero.level > 5) return null; // (a character past the start never sees it)
  if (g.startIsle?.on && !g.startIsle.here()) return null; // (Roy 05.11: the lessons are on the starting island; one who is elsewhere, an older character, does not get them there)
  const st = F.tut ||= { s: 0, k: 0 };
  const hint = (h, ms = 7000) => g.ui?.toast?.(t(h), ms, 'centre');
  const save = () => g.autosave?.();

  // where: the spawn by the village (the same for every new character), the elder a few steps toward the houses, the boars
  // out past him on the far side of the road
  const sp = onlineSpawn(g, T);
  const toVillage = sp.facing;
  const HM = (g.poiHamlets || []).find((h) => h.id === sp.hamlet) || null, mid = HM ? { x: HM.cx, z: HM.cz } : { x: sp.x + Math.sin(toVillage) * 28, z: sp.z + Math.cos(toVillage) * 28 };
  const at = statueSpot(g, T); // in front of the statue, facing the way it faces (out over the green)
  const ePos = spotNear(g, at.x + Math.sin(at.ry) * ELDER_AT.d, at.z + Math.cos(at.ry) * ELDER_AT.d, at.ry, .01);
  const rig = makeElder();
  const elder = S.npc(WHO, rig, ePos, at.ry);
  g.extraRigs.push({ rig, anim: elder.anim });
  const field = spotNear(g, sp.x, sp.z, toVillage + Math.PI, 16); // (across the road from the village's way in)
  const bounds = confine(g, mid, field, sp, () => F.tutDone || g.hero.level > 5, () => { if (!st.walled) { st.walled = 1; hint(TX.wall, 4500); } });
  const ePt = new THREE.Vector3(ePos.x, 0, ePos.z);

  // the checklist in the quest panel
  const row = () => ({
    id: 'tut', title: TX.title, main: true, tracked: true,
    steps: TX.steps.map((text, i) => ({ text, done: i < st.s, cur: i === st.s,
      progress: i === 3 && st.s === 3 ? `${st.k}/${KILLS1}` : i === 6 && st.s === 6 ? `${st.k}/${KILLS2}` : null })),
  });
  const Q = g.quests, rows0 = Q?.trackerRows?.bind(Q);
  if (Q && rows0) Q.trackerRows = () => (F.tutDone ? rows0() : [row(), ...rows0()]);
  const refresh = () => g.ui?.setTracker?.(Q?.trackerRows?.() || [row()]);
  const step = (n) => { st.s = n; st.k = 0; refresh(); save(); };

  // the boars of a step: her own, level 1, at the field; each death counts if `ok(e)` says so
  let pack = [];
  function spawnPack(n, ok) {
    for (const e of pack) if (!e.dead) { e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); }
    pack = [];
    for (let i = 0; i < n + 1; i++) {
      const a = i / (n + 1) * Math.PI * 2, at = spotNear(g, field.x + Math.sin(a) * 3, field.z + Math.cos(a) * 3, a, .1);
      const e = g.spawnEnemy('boar', at.x, at.z, { level: 1, spawnFx: false });
      e.tut = true;
      e.hp = e.maxHp = Math.max(4, Math.round(e.maxHp * BOAR.hp)); e.dmg = BOAR.dmg; // (weak: one or two blows, a scratch each)
      const dmg = e.damage.bind(e);
      e.damage = (amt, from, opt = {}) => { if (opt?.skill) e.tutSkill = true; return dmg(Math.max(amt, e.maxHp * BOAR.minHit), from, opt); };
      const prev = e.onDeath;
      e.onDeath = (x) => { prev?.(x); if (ok(x)) { st.k++; refresh(); save(); } };
      pack.push(e);
    }
  }
  const alive = () => pack.filter((e) => !e.dead);
  const aim = () => { const a = alive(); if (!a.length) return; const p = g.player.pos; a.sort((x, y) => x.pos.distanceToSquared(p) - y.pos.distanceToSquared(p)); g.markTarget = a[0].pos; };
  const near = (p, r) => Math.hypot(g.player.pos.x - p.x, g.player.pos.z - p.z) < r;
  const talk = (lines) => S.talk(lines.map((l) => [WHO, l]));
  const meet = () => { S.face(elder, g.player.pos); return S.interact(ePt, t(TX.label), 2.6, 2.1, 'quest', { sign: '?' }); }; // (Roy 06.11: a person the step ends with: the gold '?')
  let hints = H(o);

  (async () => {
    await S.wait(1.2);
    // 0 walk to him
    if (st.s === 0) {
      hint(hints.move, 9000); g.markTarget = ePt;
      await S.reach(ePt, 4);
      step(1);
    }
    // 1 talk to him
    if (st.s === 1) {
      g.markTarget = ePt; hint(hints.talk, 7000);
      await meet(); g.markTarget = null;
      await talk(TX.hello.slice(0, 2));
      // the control mode (controls.js): he offers the choice the first time, and the hints from here on follow it
      if (!F.ctl && !o.noPicker) {
        await talk([TX.ctl]);
        F.ctl = await openCtlPicker(g.ui, t, { sfx: (n) => g.audio?.sfxPlay?.(n) });
        hints = H(o); save();
        hint(hints.fight, 9000); await S.wait(1.5);
      }
      await talk(TX.hello.slice(2));
      step(2);
    }
    // 2 run
    if (st.s === 2) {
      hint(hints.run, 8000);
      let ran = 0, last = performance.now();
      await S.until(() => { const now = performance.now(), dt = Math.min(.25, (now - last) / 1000); last = now; if (g.player && o.running?.()) ran += dt; return ran > 1.2; }); // (1.2 s of walking: combat57, there is no sprint online)
      step(3);
      await talk([TX.boars]);
    }
    // 3 the boars
    if (st.s === 3) {
      spawnPack(KILLS1, () => st.s === 3);
      let warned = false;
      await S.until(() => {
        aim();
        if (!warned && pack.some((e) => !e.dead && near(e.pos, 13))) { warned = true; hint(hints.fight, 10000); }
        if (!alive().length && st.k < KILLS1) spawnPack(KILLS1 - st.k, () => st.s === 3);
        return st.k >= KILLS1;
      });
      g.markTarget = null;
      if (ITEMS[HIDE] && !(g.hero.items?.[HIDE] > 0)) { const p = g.player.pos; g.dropLoot(HIDE, 1, p.x + 1.2, p.z + .6, true); }
      step(4);
    }
    // 4 the hide
    if (st.s === 4) {
      if (ITEMS[HIDE] && !(g.hero.items?.[HIDE] > 0)) {
        hint(hints.loot, 7000);
        const lt = g.pickups?.find((x) => x.id === HIDE);
        if (lt) g.markTarget = lt.pos;
        await S.until(() => g.hero.items?.[HIDE] > 0 || (lt && !g.pickups.includes(lt) && !(g.hero.items?.[HIDE] > 0) && (g.dropLoot(HIDE, 1, g.player.pos.x + 1, g.player.pos.z, true), false)));
        g.markTarget = null;
      }
      step(5);
    }
    // 5 back to him: Dash
    if (st.s === 5) {
      await S.reach(ePt, 3.4);
      await meet();
      await talk(TX.back1);
      if (!g.hero.skills.includes('charge')) g.learnSkill('charge');
      F.tutDash = 1;
      step(6);
      const slot = g.hero.slots.indexOf('charge');
      hint(hints.skill(slot >= 0 ? actionKey('skill' + slot) : null), 9000);
    } else if (F.tutDash && !g.hero.skills.includes('charge')) g.learnSkill('charge', true);
    // 6 three more, with a skill
    if (st.s === 6) {
      spawnPack(KILLS2, (e) => st.s === 6 && e.tutSkill);
      let told = 0;
      await S.until(() => {
        aim();
        // one fell to a plain blow: say it again, once in a while
        const plain = pack.filter((e) => e.dead && !e.tutSkill).length;
        if (plain > told) { told = plain; const slot = g.hero.slots.indexOf('charge'); hint(hints.skill(slot >= 0 ? actionKey('skill' + slot) : null), 6000); }
        if (!alive().length && st.k < KILLS2) spawnPack(KILLS2 - st.k, (e) => st.s === 6 && e.tutSkill);
        return st.k >= KILLS2;
      });
      g.markTarget = null;
      step(7);
    }
    // 7 the reward
    if (st.s === 7) {
      await S.reach(ePt, 3.4);
      await meet();
      await talk(g.startIsle?.on && g.startIsle.here() ? g.startIsle.kleonEnd : TX.back2); // (on the starting island: to the Circle of the Masters, online/startisle)
      S.give('potion_hp', 3); S.give('potion_mp', 2);
      S.exp(Math.round(questExp(1) * ONLINE_QUEST_EXP)); // (a level-1 quest by pacing.js questExp (Roy 2.11), x1.5 online as every quest: 473)
      F.tutDone = 1; delete F.tut;
      g.startIsle?.afterTutorial?.(); // (the island's first quest: the four masters)
      bounds.off();
      refresh(); save();
      hint(hints.next, 12000);
    }
  })().catch((e) => console.warn('[tutorial]', e));
  return { elder, field, bounds, mid, state: st, get pack() { return pack; } };
}

// the invisible bounds while the tutorial runs: inside a circle round the village OR one round the field OR the strip between
// them (a capsule from the village's middle to the field). After her own step each frame (main.js g.confine) she is put back
// on the edge, the nearest point inside, so she slides along it. done(): finished (or past the start), the bounds go.
// haven(): where a fall wakes her (the spawn, inside). A jump past the edge by more than BOUNDS.tp (a teleport, staff /tp)
// lifts them until she is back inside.
function confine(g, mid, field, sp, done, bump) {
  const R0 = BOUNDS.village, R1 = BOUNDS.field;
  let away = false, lastX = null, lastZ = null, on = true;
  // the signed distance outside the capsule from mid (radius R0) to field (radius R1), and the nearest point on its edge
  const near = (x, z) => {
    const dx = field.x - mid.x, dz = field.z - mid.z, L2 = dx * dx + dz * dz || 1;
    const u = Math.max(0, Math.min(1, ((x - mid.x) * dx + (z - mid.z) * dz) / L2));
    const cx = mid.x + dx * u, cz = mid.z + dz * u, r = R0 + (R1 - R0) * u, d = Math.hypot(x - cx, z - cz);
    return { out: d - r, x: d > 1e-6 ? cx + (x - cx) / d * r : cx, z: d > 1e-6 ? cz + (z - cz) / d * r : cz };
  };
  const B = {
    get on() { return on && !away && !done(); },
    inside: (x, z) => near(x, z).out <= 0,
    off() { on = false; if (g.confine === check) g.confine = null; },
    near,
  };
  function check(p) {
    if (!on || done()) { B.off(); return; }
    const x = p.pos.x, z = p.pos.z, n = near(x, z);
    const jump = lastX != null && Math.hypot(x - lastX, z - lastZ) > BOUNDS.tp;
    lastX = x; lastZ = z;
    if (away) { if (n.out <= 0) away = false; return; } // a teleport took her out: free until she walks back in
    if (n.out <= 0) return;
    if (jump && n.out > BOUNDS.tp) { away = true; return; }
    const k = .02 / (n.out + .02); p.pos.x = n.x + (n.x - x) * k; p.pos.z = n.z + (n.z - z) * k; // (on the edge, 2 cm in: the move along it stays)
    lastX = p.pos.x; lastZ = p.pos.z;
    bump();
  }
  check.haven = () => (on && !done() ? { x: sp.x, z: sp.z } : null);
  g.confine = check;
  return B;
}
