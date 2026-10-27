// BETA ONLINE: the interactive tutorial (Roy 26.10 18:21, spec-2610.md "Online start and interactive tutorial"). Online only.
// A new character wakes on the road by a small village near Elaia (play.js onlineSpawn). There Elder Kleon greets her and
// hands out two teaching quests, followed in the quest panel as a checklist (ui.js tracker: done ticked, the current step
// with its count):
//   1  walk to him (the move keys pop up), talk (the use key), run (the sprint key), then the first quest: drive off the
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

const WHO = 'tutElder';
NAMES[WHO] = { n: L('הזקן קלאון', 'Elder Kleon'), c: '#d9c08a' };
const HIDE = 'm_hide';
const KILLS1 = 4, KILLS2 = 3;

const TX = {
  title: L('צעדים ראשונים', 'First Steps'),
  steps: [
    L('לכי אל הזקן בכפר', 'Walk to the elder in the village'),
    L('דברי איתו', 'Talk to him'),
    L('רוצי קצת', 'Run for a moment'),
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
    L('קודם, הרגליים. נסי לרוץ קצת, שאראה שאת זריזה.', "First, your legs. Run a little, let me see you're quick."),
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
};

// the hint lines: the keys she has bound (keys.js), the touch buttons, or the controller (gamepad.js)
const H = (o) => {
  const pad = o.input?.padUsed, touch = o.input?.touch;
  return {
    move: pad ? L('<b>תנועה</b>: הסטיק השמאלי', '<b>Move</b>: the left stick') : touch ? L('<b>תנועה</b>: גררי באצבע בצד שמאל של המסך', '<b>Move</b>: drag a finger on the left of the screen')
      : L(`<b>תנועה</b>: ${actionKeys(['up', 'left', 'down', 'right'])}`, `<b>Move</b>: ${actionKeys(['up', 'left', 'down', 'right'])}`),
    talk: pad ? L('<b>לדבר</b>: X', '<b>Talk</b>: X') : touch ? L('<b>לדבר</b>: הכפתור שמופיע ליד', '<b>Talk</b>: the button that appears') : L(`<b>לדבר</b>: ${actionKey('interact')}`, `<b>Talk</b>: ${actionKey('interact')}`),
    run: pad ? L('<b>ריצה</b>: לחצי על הסטיק השמאלי (L3)', '<b>Run</b>: click the left stick (L3)') : touch ? L('<b>ריצה</b>: כפתור הריצה', '<b>Run</b>: the run button')
      : L(`<b>ריצה</b>: החזיקי ${actionKey('sprint')} תוך כדי הליכה`, `<b>Run</b>: hold ${actionKey('sprint')} while you walk`),
    fight: pad ? L('<b>מכה</b>: A (החזיקי למכה טעונה) · <b>מגן</b>: LT · <b>גלגול</b>: B', '<b>Strike</b>: A (hold for a charged blow) · <b>Shield</b>: LT · <b>Roll</b>: B')
      : touch ? L('<b>מכה</b>, <b>מגן</b> ו<b>גלגול</b>: הכפתורים בצד ימין', '<b>Strike</b>, <b>Shield</b> and <b>Roll</b>: the buttons on the right')
      : L(`<b>מכה</b>: קליק (החזיקי למכה טעונה) · <b>מגן</b>: קליק ימני · <b>גלגול</b>: ${actionKey('dodge')}`, `<b>Strike</b>: click (hold for a charged blow) · <b>Shield</b>: right-click · <b>Roll</b>: ${actionKey('dodge')}`),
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
  const st = F.tut ||= { s: 0, k: 0 };
  const hint = (h, ms = 7000) => g.ui?.toast?.(t(h), ms, 'centre');
  const save = () => g.autosave?.();

  // where: the spawn by the village (the same for every new character), the elder a few steps toward the houses, the boars
  // out past him on the far side of the road
  const sp = onlineSpawn(g, T);
  const toVillage = sp.facing;
  const ePos = spotNear(g, sp.x, sp.z, toVillage, 4.5);
  const rig = makeElder();
  const elder = S.npc(WHO, rig, ePos, toVillage + Math.PI);
  g.extraRigs.push({ rig, anim: elder.anim });
  const field = spotNear(g, sp.x, sp.z, toVillage + Math.PI, 20);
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
      const dmg = e.damage.bind(e);
      e.damage = (amt, from, opt = {}) => { if (opt?.skill) e.tutSkill = true; return dmg(amt, from, opt); };
      const prev = e.onDeath;
      e.onDeath = (x) => { prev?.(x); if (ok(x)) { st.k++; refresh(); save(); } };
      pack.push(e);
    }
  }
  const alive = () => pack.filter((e) => !e.dead);
  const aim = () => { const a = alive(); if (!a.length) return; const p = g.player.pos; a.sort((x, y) => x.pos.distanceToSquared(p) - y.pos.distanceToSquared(p)); g.markTarget = a[0].pos; };
  const near = (p, r) => Math.hypot(g.player.pos.x - p.x, g.player.pos.z - p.z) < r;
  const talk = (lines) => S.talk(lines.map((l) => [WHO, l]));
  const meet = () => { S.face(elder, g.player.pos); return S.interact(ePt, t(TX.label), 2.6, 2.1, 'quest'); };
  const hints = H(o);

  (async () => {
    await S.wait(1.2);
    // 0 walk to him
    if (st.s === 0) {
      hint(hints.move, 9000);
      await S.reach(ePt, 4);
      step(1);
    }
    // 1 talk to him
    if (st.s === 1) {
      g.markTarget = ePt; hint(hints.talk, 7000);
      await meet(); g.markTarget = null;
      await talk(TX.hello);
      step(2);
    }
    // 2 run
    if (st.s === 2) {
      hint(hints.run, 8000);
      let ran = 0, last = performance.now();
      await S.until(() => { const now = performance.now(), dt = Math.min(.25, (now - last) / 1000); last = now; if (g.player && o.running?.()) ran += dt; return ran > 1.2; }); // (1.2 s of running)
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
      await talk(TX.back2);
      S.give('potion_hp', 3); S.give('potion_mp', 2);
      S.exp(Math.round(40 * ONLINE_QUEST_EXP)); // (Roy 27.10: quests x1.5 online, quests.js ONLINE_QUEST_EXP: 60)
      F.tutDone = 1; delete F.tut;
      refresh(); save();
      hint(hints.next, 12000);
    }
  })().catch((e) => console.warn('[tutorial]', e));
  return { elder, field, state: st, get pack() { return pack; } };
}
