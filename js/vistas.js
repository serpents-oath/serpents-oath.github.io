// Far scenes. Out in the wild, away from the roads, a column of smoke rises over the trees: a caravan set upon, a
// burial pyre the dead won't stay out of, a shepherd and his flock cornered, a wounded warrior at a ruin.
// When V first comes within sight of one the camera pulls far back and up to show it, the place goes on her map,
// and when she gets there the trouble is real: a frightened stranger, monsters round them, and a reward once they fall
// (drachmas, a weapon, sometimes a plot scroll or a treasure map). poi.js plans the places (g.vistas) and builds the
// props; this module owns the smoke, the reveal and the encounter.
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';
import { L } from './text.js';
import { t, NAMES } from './i18n.js';
import { regionLevel } from './rpg.js';
import { chestWeapon } from './drops.js';
import { makeTrader, makeShepherd, makeElder, makeVillager } from './cast.js';
import { audio } from './audio.js';

const SEE_R = 95, NEAR_R = 40, SMOKE_R = 250, STAGE_R = 75, LEAVE_R = 140;
const KINDS = {
  caravan: {
    title: L('שיירה מותקפת', 'A caravan under attack'), sub: L('עשן עולה מעגלות הסוחרים', 'Smoke rises from the merchants\' carts'),
    who: L('הסוחר מהשיירה', 'The caravan merchant'), color: '#e0a030', make: (n) => makeTrader(n + 3),
    foes: [['satyr', 3], ['centaur', 1, true]], smoke: '#4a4440',
    cry: L('עזרה! הם לוקחים את כל מה שיש לנו!', 'Help! They are taking everything we have!'),
    thanks: [L('הם ברחו... או מתו. מבחינתי שתי האפשרויות טובות.', 'They ran... or died. Either suits me.'), L('קחי את זה. שיירה שנשארה בחיים יכולה להרשות לעצמה להיות נדיבה.', 'Take this. A caravan that lives can afford to be generous.')],
  },
  pyre: {
    title: L('מדורת הקבורה', 'The burial pyre'), sub: L('המתים לא נשארים במקומם', 'The dead will not stay put'),
    who: L('המקונן הזקן', 'The old mourner'), color: '#b8b0a0', make: () => makeElder(),
    foes: [['skeleton', 3], ['shade', 1, true]], smoke: '#2a2628',
    cry: L('הם קמים מהאפר! תעזרי לי, בבקשה!', 'They are rising from the ashes! Help me, please!'),
    thanks: [L('עכשיו הם יכולים לנוח באמת. ואני אוכל לסיים את הקינה.', 'Now they can truly rest. And I can finish the lament.'), L('את זה הם השאירו אחריהם. למתים אין בזה עוד צורך.', 'They left this behind. The dead have no more use for it.')],
  },
  flock: {
    title: L('הרועה והעדר', 'The shepherd and the flock'), sub: L('משהו צד את הכבשים בגבעות', 'Something hunts the sheep in the hills'),
    who: L('הרועה', 'The shepherd'), color: '#c8b080', make: () => makeShepherd(),
    foes: [['wolf', 3], ['boar', 1, true]], smoke: '#6a625a',
    cry: L('הזאבים! הם מקיפים אותנו!', 'Wolves! They have us surrounded!'),
    thanks: [L('העדר שלם. כמעט. הם לא יחזרו בקרוב.', 'The flock is whole. Nearly. They won\'t be back soon.'), L('זה מה שיש לרועה לתת. וזה לא מעט.', 'It is what a shepherd has to give. It isn\'t little.')],
  },
  fallen: {
    title: L('הלוחם הפצוע', 'The wounded warrior'), sub: L('מישהו נלחם כאן לבד בין ההריסות', 'Someone fights alone among the ruins'),
    who: L('הלוחם הפצוע', 'The wounded warrior'), color: '#c05040', make: (n) => makeVillager(n * 31 + 7),
    foes: [['harpy', 3], ['harpy', 1, true]], smoke: '#3a3434',
    cry: L('הן לא מפסיקות לצלול! לא אחזיק מעמד עוד הרבה!', 'They keep diving! I can\'t hold much longer!'),
    thanks: [L('חשבתי שזה הסוף. בזכותך אני עדיין כאן.', 'I thought this was the end. I am still here because of you.'), L('את הנשק הזה כבר לא אוכל להחזיק כמו פעם. בידיים שלך הוא יעשה יותר.', 'I can\'t hold this weapon as I once did. In your hands it will do more.')],
  },
};

// a soft round puff, drawn once
let puffTex = null;
function puff() {
  if (puffTex) return puffTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.5, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  puffTex = new THREE.CanvasTexture(c); puffTex.colorSpace = THREE.SRGBColorSpace;
  return puffTex;
}
const N_PUFF = 16, COL_H = 42;

export class Vistas {
  constructor(g) {
    this.g = g; this.list = g.vistas || []; this.acc = 0; this.busy = false; this.stage = null; this.T = 0;
    for (const v of this.list) { v.smoke = null; if (this.flag(v) === 'seen') this.mark(v); }
    for (const [k, K] of Object.entries(KINDS)) NAMES['vista_' + k] = { n: K.who, c: K.color };
  }
  flag(v) { return this.g.flags['vista_' + v.id]; }
  mark(v) {
    const g = this.g; g.hiddenMarks = (g.hiddenMarks || []).filter((m) => m.id !== v.id);
    g.hiddenMarks.push({ id: v.id, kind: 'quest', x: v.x, z: v.z, name: t(KINDS[v.kind].title), until: Infinity, known: true });
  }
  unmark(v) { this.g.hiddenMarks = (this.g.hiddenMarks || []).filter((m) => m.id !== v.id); }
  // ------------------------------------------------------------ the smoke column
  makeSmoke(v) {
    const K = KINDS[v.kind], grp = new THREE.Group(), y0 = T.heightAt(v.x, v.z) + .6;
    grp.position.set(v.x, y0, v.z);
    const puffs = [];
    for (let i = 0; i < N_PUFF; i++) {
      const m = new THREE.SpriteMaterial({ map: puff(), color: K.smoke, transparent: true, depthWrite: false, fog: false, opacity: .6 });
      const s = new THREE.Sprite(m); s.userData.ph = i / N_PUFF; s.userData.sw = Math.random() * 6.28; grp.add(s); puffs.push(s);
    }
    // the fire under it: a glow that shows far off at night
    const gm = new THREE.SpriteMaterial({ map: puff(), color: '#ff8a30', transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: .8 });
    const glow = new THREE.Sprite(gm); glow.scale.setScalar(5); glow.position.y = .8; grp.add(glow);
    this.g.scene.add(grp);
    return { grp, puffs, glow };
  }
  dropSmoke(v) {
    if (!v.smoke) return;
    v.smoke.grp.removeFromParent();
    for (const s of v.smoke.puffs) s.material.dispose(); v.smoke.glow.material.dispose();
    v.smoke = null;
  }
  animSmoke(v, dt) {
    const S = v.smoke, night = this.g.world.sky?.night || 0;
    for (const s of S.puffs) {
      const u = s.userData; u.ph = (u.ph + dt * .045) % 1;
      const k = u.ph, wind = k * k * 9;
      s.position.set(Math.sin(u.sw + k * 3) * (1 + k * 3) + wind, k * COL_H, Math.cos(u.sw + k * 2) * (1 + k * 2) + wind * .4);
      s.scale.setScalar(2.4 + k * 9);
      s.material.opacity = Math.min(1, k * 8) * (1 - k) * (.75 - night * .35);
    }
    S.glow.material.opacity = (.35 + night * .6) * (.85 + Math.sin(this.T * 9) * .1 + Math.sin(this.T * 23) * .05);
  }
  // ------------------------------------------------------------ the reveal: pull far back and up, look at it
  async reveal(v) {
    const g = this.g, S = g.S, p = g.player, K = KINDS[v.kind];
    this.busy = true; g.flags['vista_' + v.id] = 'seen';
    const prev = g.cutscene; g.cutscene = true;
    try {
      const dx = v.x - p.pos.x, dz = v.z - p.pos.z, d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d;
      const gy = T.heightAt(v.x, v.z);
      const cx = p.pos.x - ux * 16 - uz * 10, cz = p.pos.z - uz * 16 + ux * 10;
      const cy = Math.max(T.heightAt(cx, cz), p.pos.y) + 26 + d * .22;
      S.camTo(S.V3(cx, cy, cz), S.V3(v.x - ux * 6, gy + 5, v.z - uz * 6), 1.1);
      audio.sfxPlay('discover');
      await S.wait(1.4);
      S.card(K.sub, K.title);
      await S.wait(3);
      S.camFollow(2.2);
      await S.wait(.9);
    } finally { g.cutscene = prev; this.busy = false; }
    this.mark(v);
    S.toast(L('המקום סומן במפה.', 'The place is marked on your map.'), 3500);
  }
  // ------------------------------------------------------------ the encounter
  stageAt(v) {
    const g = this.g, K = KINDS[v.kind], lvl = Math.max(1, Math.round(regionLevel(v.x, v.z)));
    const rig = K.make(v.n || 1), name = 'vista_' + v.kind;
    const ox = v.x + Math.sin(v.ry + 2.2) * 3, oz = v.z + Math.cos(v.ry + 2.2) * 3;
    const npc = g.S.npc(name, rig, { x: ox, z: oz }, v.ry);
    npc.anim = { moving: false, cower: true };
    const foes = [];
    let i = 0;
    for (const [type, n, elite] of K.foes) for (let k = 0; k < n; k++, i++) {
      const a = v.ry + i * 1.7 + .4, r = 7 + (i % 2) * 3;
      const e = g.spawnEnemy(type, ox + Math.sin(a) * r, oz + Math.cos(a) * r, { level: lvl + (elite ? 1 : 0), elite: !!elite, aggroBonus: 14 });
      g.netAuth?.spawned(e); // BETA ONLINE (Roy 28.10): the players near see them too (online/authority.js)
      foes.push(e);
    }
    this.stage = { v, npc, name, foes, lvl, cried: false, cleared: false };
  }
  unstage(keepNpc) {
    const st = this.stage; if (!st) return;
    const g = this.g;
    for (const e of st.foes) if (!e.dead) e.dispose();
    g.enemies = g.enemies.filter((e) => !st.foes.includes(e));
    if (!keepNpc) g.S.removeNpc(st.name);
    this.stage = null;
  }
  async reward(st) {
    const g = this.g, S = g.S, K = KINDS[st.v.kind], p = g.player;
    st.cleared = true; this.busy = true;
    g.flags['vista_' + st.v.id] = 'done'; this.unmark(st.v);
    S.face(st.npc, p.pos); st.npc.anim.cower = false;
    try {
      await S.say(st.name, K.thanks[0]);
      await S.say(st.name, K.thanks[1]);
    } finally { this.busy = false; }
    const lv = st.lvl;
    g.give('drachma', 20 + lv * 6);
    { const w = chestWeapon(lv + 1, Math.random, g.hero.level, st.v.kind === 'fallen'); if (w) g.give(w, 1); } // (BETA ONLINE: null more often than not, drops.js DROPS.online)
    g.give('potion_hp', 1);
    const r = Math.random();
    if (r < .5) g.give('lore_scroll', 1); else if (r < .85) g.give('treasure_map', 1);
    S.exp(40 + lv * 12);
    g.autosave?.();
  }
  update(dt) {
    const g = this.g, p = g.player;
    if (!p || g.state !== 'play') return;
    this.T += dt;
    for (const v of this.list) if (v.smoke) this.animSmoke(v, dt);
    // the stranger shies from the fight while it lasts
    const st = this.stage;
    if (st && st.npc.rig) {
      if (!st.cleared) { const e = st.foes.find((q) => !q.dead); if (e) g.S.face(st.npc, e.pos); }
    }
    this.acc += dt; if (this.acc < .4) return; this.acc = 0;
    const realm = !!g.world.realm;
    for (const v of this.list) {
      const d = Math.hypot(v.x - p.pos.x, v.z - p.pos.z), done = this.flag(v) === 'done';
      const want = !realm && !done && d < SMOKE_R;
      if (want && !v.smoke) v.smoke = this.makeSmoke(v); else if (!want && v.smoke) this.dropSmoke(v);
      if (realm || done || this.busy) continue;
      const free = !g.cutscene && !g.storyFight && !g.ui.modal && !p.dead;
      const storyHeld = v.story && !g.story?.done?.has('c2_vista'); // the road scene waits for its moment in the story
      if (!this.flag(v) && !storyHeld && free && d < SEE_R && d > NEAR_R && !g.nearestEnemy(p.pos, 16)) { this.reveal(v); return; }
      if (!this.stage && free && d < STAGE_R) { if (!this.flag(v)) { g.flags['vista_' + v.id] = 'seen'; } this.stageAt(v); }
    }
    if (!this.stage) return;
    const s = this.stage, d = Math.hypot(s.v.x - p.pos.x, s.v.z - p.pos.z);
    if (realm || (d > LEAVE_R)) { this.unstage(false); return; }
    if (!s.cleared) {
      if (!s.cried && d < 28) { s.cried = true; g.S.toast(`<b>${t(KINDS[s.v.kind].who)}:</b> ${t(KINDS[s.v.kind].cry)}`, 4500); }
      if (p.dead) { this.unstage(false); return; }
      if (s.foes.every((e) => e.dead) && !g.cutscene && !g.ui.modal) {
        if (d < 20) this.reward(s);
      }
    }
  }
}
