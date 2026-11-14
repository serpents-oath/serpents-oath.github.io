// BETA ONLINE JOBS: the duel with the master at the end of the road to job 4 (Roy 06.11: "the final part of the quest to become job
// number 4 should be a fight against the master, really hard and crazy, with insane skills for each one"). ONLINE ONLY (main.js
// installs it in online play; the campaign never loads it).
//   where       the last step of q_job_war_4, q_job_arc_4, q_job_rog_4 and q_job_mag_4_<path> stays 'back' (the server's job_advance
//               reads only that step, private.job_quest: nothing changes there). Taking that step's option with the master (or
//               with Iphigenia, the archer's) now starts the duel first (gate below); a win sets the quest's own mark (act[id].x.mb)
//               and runs the step as before (the quest ends, the master raises her to job 4). A loss: the game's own death, and the
//               option is there again (no other cost)
//   the boss    the master's own body (jobcast.js PEOPLE[key].make(), so a new body or name there is the boss's too), a fifth
//               bigger, with the boss bar, the "boss" music, three phases by health (PHASE_AT) and that path's skills cranked up.
//               Every blow is marked on the ground first (g.proj lanes, circles, cones; rings here). The moves, by job:
//     warrior   spear thrust · spear charge (a long lane, three in a row in phase 3) · shield bash and its shockwaves · a leaping slam
//               · war cry (phase 2: faster and harder, the shades of Marathon rise) · rage (phase 3: the Wrath of Ares, a leap
//               chain onto her, then a ring with one safe gap)
//     archer    a fan of arrows (5 / 7 / 9) · rain of arrows · silver traps · a backflip dash with a shot · the golden-apple shot
//               (a huge charged lane) · the race (phase 2: she runs the ring and drops golden apples that burst) · Artemis' moon
//               (phase 3: half the arena in moonlight, then the other half)
//     rogue     a fan of knives · poison flasks (pools) · the backstab (gone in smoke, a mark behind her, the stab) · smoke clones
//               (phase 2: two copies of him; one hit pops a copy, the real one bleeds) · the shadow flurry (phase 3: five dashes
//               across the arena, one lane after another, in Hermes' night)
//     mage      homing hexes · meteors · the arcane beam (sweeping; two crossed in phase 2) · glyph circles that burst in turn · a
//               blink · time-slow (a field that drags her, and a meteor in its heart) · starfall (phase 3: the sky falls
//               in rings with gaps). Damnameneus' are violet fire, Iaso's green and gold (the path's master, PATH_KEY)
//   the arena   arenaOf(job, path): g.masterBossArena?.(job, path) when a place gives one ({x, z, r}: since 07.11 the master's own
//               map, mastervil.js duelArena: enter() takes her in through the village's entrance first, rig() is the master standing
//               there (hidden while the boss fights), back: out again after a win (the archer's, asked by Iphigenia)), else the
//               flattest open spot near the master's hall (nothing standing in it; the healer's path, Iaso). A ring of columns and
//               braziers rises round it while the duel lasts; she cannot leave it (a soft wall) and wild things inside are gone
//   party       a solo instance: the duel is hers alone (a story boss: online/authority.js never shares it); a party member near
//               sees her fight, not the master
//   numbers     TUNE (hit points x, blows x, speed) per job; the boss's level is hers (at least 150), so the level rule (spec 5.1)
//               never helps or hurts either side. Tuned against a job-3 character of 150-160 in on-level gear (tests/masterboss.mjs
//               prints what it measures)
//   dev         ?mode=online&play=1&masterboss=warrior|archer|rogue|mage[&mbpath=asclepius][&mblvl=155]: a character of that path at
//               job 3 and that level, in on-level gear, the quest on its last step, and the duel at once (shots, tests)
import * as THREE from '../../three.module.min.js';
import * as T from '../../terrain.js';
import { L } from '../../text.js';
import { t, LANG } from '../../i18n.js';
import { audio } from '../../audio.js';
import { ETYPES, angTo, lerpAng, Enemy } from '../../entities.js';
import { Boss, BOSSES } from '../../boss.js';
import { animateRig, box, ball } from '../../models.js';
import { TELE_K } from '../../projectiles.js';
import { PEOPLE } from '../jobcast.js';
import { dotTicks } from '../../dotticks.js'; // dmg155 (Roy 13.11): a damage-over-time in 4 ticks, one every half second

const TAU = Math.PI * 2, tmp = new THREE.Vector3(), V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const angDiff = (a, b) => { let d = Math.abs(a - b) % TAU; return d > Math.PI ? TAU - d : d; };
const sfx = (n, alt, o) => { try { if (audio.has ? audio.has(n) : true) audio.sfxPlay(n, o); else if (alt) audio.sfxPlay(alt, o); } catch { /* audio not started */ } };

// ------------------------------------------------------------------------------------------- the table
export const MB_QUEST = { warrior: 'q_job_war_4', archer: 'q_job_arc_4', rogue: 'q_job_rog_4', mage: 'q_job_mag_4_hecate' };
export const questOf = (job, path) => (job === 'mage' ? 'q_job_mag_4_' + (path === 'asclepius' ? 'asclepius' : 'hecate') : MB_QUEST[job]);
export const PATH_KEY = { hecate: 'circe', asclepius: 'iaso' };
export const keyOf = (job, path) => (job === 'mage' ? PATH_KEY[path] || 'circe' : { warrior: 'kallimachos', archer: 'atalanta', rogue: 'autolycus' }[job]);
// hp / dmg: x the boss's own scaling (pacing.js monsterStats, a named boss of her level); speed m/s; want: the distance she keeps.
// Tuned against a level-155 character of the path at job 3 in on-level gear (gearUp; tests/masterboss.mjs prints the numbers):
// her hit points come to about 230 of that character's plain blows (78 at x1: about 3-4 minutes with skills, between dodges), and a
// x1 blow takes 12-14% of her life after guard (the warrior's guard and shield are higher: x2.3 there; a big one: 30-35%), so standing in four or five marks ends the try
export const TUNE = {
  warrior: { hp: 3, dmg: 2.3, speed: 4.4, want: 2.6, radius: .9 },
  archer: { hp: 3, dmg: 1.6, speed: 5.2, want: 11, radius: .8 },
  rogue: { hp: 3, dmg: 2, speed: 5.6, want: 2.4, radius: .8 },
  mage: { hp: 2.6, dmg: 2, speed: 3.6, want: 10, radius: .8 },
};
export const PHASE_AT = { warrior: [.66, .33], archer: [.66, .33], rogue: [.66, .33], mage: [.6, .3] };
// the authored base the scaling starts from (as BOSSES.kampe's): hp and the blow all her moves are multiples of
const BASE = { hp: 900, dmg: 24 };
export const ARENA_R = 17;
const COLORS = {
  warrior: { main: '#ff8a3a', hot: '#ffe0a0', dark: '#5a1a12' },
  archer: { main: '#ffd24a', hot: '#fff6c0', dark: '#3f6b3a', moon: '#cfe8ff' },
  rogue: { main: '#b48cff', hot: '#e8d8ff', dark: '#2a1a3a', venom: '#8fe05a' },
  hecate: { main: '#b07aff', hot: '#ffd0ff', dark: '#2a1040', fire: '#ff6a3a' },
  asclepius: { main: '#7aff9a', hot: '#fff0a0', dark: '#1a3a24', fire: '#ffd24a' },
};

// ------------------------------------------------------------------------------------------- the words
// [f|m]: the player's form (her body, g.onlineChar.body; f when unknown, as the game speaks to her); <f|m>: the master's (the model's
// own flag, femaleRig: so a new body in jobcast.js brings its own Hebrew); {n}: the master's name
const W = (he, en, es) => ({ he, en, es });
export const LINES = {
  warrior: {
    intro: W('המילים נגמרו. את התואר [אלופת|אלוף] ארס לא נותנים: לוקחים אותו ממי שמחזיק בו. [הרימי|הרם] מגן, ו[בואי|בוא] לקחת אותו ממני.', 'Words are done. No one is given the title Champion of Ares: you take it from the one who holds it. Raise your shield, and come take it from me.', 'Se acabaron las palabras. Nadie recibe el título de Campeón de Ares: se le arrebata a quien lo tiene. Alza tu escudo y ven a quitármelo.'),
    defeat: W('די! אני <מניחה|מניח> את החנית. ארס ראה את זה, וגם אני: מהיום [את אלופת|אתה אלוף] ארס.', 'Enough! I lay down my spear. Ares saw it, and so did I: from today you are Champion of Ares.', '¡Basta! Bajo mi lanza. Ares lo vio, y yo también: desde hoy eres Campeón de Ares.'),
    p2: W('{n} <משמיעה|משמיע> קריאת מלחמה! הצללים של מרתון קמים.', '{n} lets out a war cry! The shades of Marathon rise.', '¡{n} lanza un grito de guerra! Las sombras de Maratón se alzan.'),
    p3: W('{n} <משתוללת|משתולל>! הזעם של ארס בוער.', '{n} is enraged! The Wrath of Ares burns.', '¡{n} enfurece! Arde la ira de Ares.'),
  },
  archer: {
    intro: W('אף אחד לא ניצח אותי בריצה, והחצים שלי לא מפספסים. [רוצה|רוצה] את העין של אפולו? [תפסי|תפוס] אותי.', 'No one ever beat me in a race, and my arrows do not miss. You want the Eye of Apollo? Catch me.', 'Nadie me ganó nunca en una carrera, y mis flechas no fallan. ¿Quieres el Ojo de Apolo? Atrápame.'),
    defeat: W('די. זאת הפעם הראשונה שעצרתי באמצע ריצה. אפולו רואה דרך העיניים שלך עכשיו.', 'Enough. That is the first time I have stopped in the middle of a race. Apollo sees through your eyes now.', 'Basta. Es la primera vez que me detengo a mitad de una carrera. Apolo ve ahora a través de tus ojos.'),
    p2: W('{n} <פותחת|פותח> בריצה סביב הזירה. תפוחי הזהב נופלים!', '{n} breaks into a run round the arena. Golden apples fall!', '¡{n} echa a correr alrededor de la arena. Caen manzanas de oro!'),
    p3: W('{n} <מותחת|מותח> את הקשת עד הסוף. הירח של ארטמיס עולה.', "{n} draws the bow to its full. Artemis' moon rises.", '{n} tensa el arco al máximo. Sale la luna de Artemisa.'),
  },
  rogue: {
    intro: W('אבא שלי הוא הרמס. אני גונב סוסים, בקר ושמות. היום אני <גונבת|גונב> ממך את הדרגה, אלא אם [תתפסי|תתפוס] אותי.', 'My father is Hermes. I steal horses, cattle and names. Today I steal your rank, unless you catch me.', 'Mi padre es Hermes. Robo caballos, ganado y nombres. Hoy te robo el rango, a menos que me atrapes.'),
    defeat: W('טוב, טוב! אני <נכנעת|נכנע>. לקחת ממני משהו ולא ראיתי איך. מהיום [את צל|אתה צל] ארבוס.', 'All right, all right! I yield. You took something from me and I never saw how. From today you are a Shade of Erebus.', '¡Vale, vale! Me rindo. Me quitaste algo y ni vi cómo. Desde hoy eres una Sombra de Érebo.'),
    p2: W('{n} <מתפצלת|מתפצל> לשלושה! רק אחד מהם אמיתי.', '{n} splits into three! Only one is real.', '¡{n} se divide en tres! Solo uno es real.'),
    p3: W('{n} <מכבה|מכבה> את האור. הלילה של הרמס יורד.', "{n} puts out the light. Hermes' night falls.", '{n} apaga la luz. Cae la noche de Hermes.'),
  },
  mage: {
    intro: W('הקטה עומדת בפרשת הדרכים ושואלת כל מי שעובר שאלה אחת. השאלה שלי: [תעמדי|תעמוד] מול האש?', 'Hecate stands at the crossroads and asks everyone who passes one question. Mine: will you stand against the fire?', 'Hécate está en la encrucijada y hace a cada viajero una pregunta. La mía: ¿resistirás el fuego?'),
    introA: W('מי שמרפא צריך לדעת גם לשרוד. היום אני לא <מחזיקה|מחזיק> לך את היד. [שרדי|שרוד].', 'One who heals must also know how to survive. Today I will not hold your hand. Survive.', 'Quien sana también debe saber sobrevivir. Hoy no te tomaré de la mano. Sobrevive.'),
    defeat: W('די. אין לי עוד כישוף שלא ראית. הדרגה שלך, ו[את ראויה|אתה ראוי] לה.', 'Enough. I have no spell left you have not seen. The rank is yours, and you are worthy of it.', 'Basta. No me queda un hechizo que no hayas visto. El rango es tuyo, y lo mereces.'),
    p2: W('{n} <עוצרת|עוצר> את הזמן! המעגלים נדלקים.', '{n} stops time! The circles kindle.', '¡{n} detiene el tiempo! Los círculos se encienden.'),
    p3: W('{n} <קוראת|קורא> לכוכבים. השמיים נופלים!', '{n} calls down the stars. The sky is falling!', '¡{n} invoca las estrellas. El cielo se cae!'),
  },
  win: W('{n} <כורעת|כורע> על ברך.', '{n} goes down on one knee.', '{n} hinca una rodilla.'),
  lose: W('נפלת. [חזרי|חזור] אל {n} כדי לנסות שוב.', 'You fell. Go back to {n} to try again.', 'Caíste. Vuelve con {n} para intentarlo de nuevo.'),
  left: W('[יצאת|יצאת] מהזירה, והדו־קרב נגמר. [חזרי|חזור] אל {n} כדי לנסות שוב.', 'You left the arena and the duel is off. Go back to {n} to try again.', 'Saliste de la arena y el duelo terminó. Vuelve con {n} para intentarlo de nuevo.'),
  title: W('הניסיון האחרון של עבודה 4', 'The last trial of job 4', 'La última prueba del trabajo 4'),
  opening: W('חשופה!', 'Opening!', '¡Expuesto!'),
  fight: W('להילחם', 'Fight', 'Luchar'), later: W('עוד לא', 'Not yet', 'Todavía no'),
  ask: W('מוכנה? מכאן אין דרך חזרה עד שאחת מאיתנו כורעת.', 'Ready? There is no way back from here until one of us kneels.', '¿Listo? No hay vuelta atrás hasta que uno de los dos se arrodille.'),
};
// the master's sex, read off her model (godBody({female}) and the villagers' info; a liner on the eyes is a woman's face, models.js)
export const femaleRig = (r) => !!(r?.s?.female ?? r?.s?.fem ?? r?.info?.female ?? r?.s?.liner);
export function say(line, { mf = false, pf = true, n = '' } = {}) {
  const fill = (s) => String(s ?? '').replace(/\[([^|\]]*)\|([^\]]*)\]/g, (_, f, m) => (pf ? f : m)).replace(/<([^|>]*)\|([^>]*)>/g, (_, f, m) => (mf ? f : m)).replace(/\{n\}/g, n);
  return { he: fill(line.he), en: fill(line.en), es: fill(line.es ?? line.en) };
}

// ------------------------------------------------------------------------------------------- telegraphs
const RING_MAT = () => new THREE.MeshBasicMaterial({ color: '#ff3a2a', transparent: true, opacity: .25 * TELE_K, depthWrite: false, fog: false, side: THREE.DoubleSide });
// a red band from r0 to r1 round (x, z), the grow from its outer edge in (a shockwave coming out); gap: [angle, half] left open
function teleBand(g, x, z, r0, r1, gap = null) {
  const grp = new THREE.Group(), segs = 56, th0 = gap ? gap[0] + gap[1] : 0, len = gap ? TAU - gap[1] * 2 : TAU;
  const geo = (a, b) => new THREE.RingGeometry(a, b, segs, 1, th0 - Math.PI / 2, len); // (RingGeometry's angle 0 is +x: turned so 0 is +z)
  const mk = (a, b, op) => { const m = new THREE.Mesh(geo(a, b), RING_MAT()); m.rotation.x = -Math.PI / 2; m.material.opacity = op * TELE_K; m.renderOrder = 5; grp.add(m); return m; };
  const fill = mk(r0, r1, .12), e0 = mk(r0, Math.min(r1, r0 + .22), .55), e1 = mk(Math.max(r0, r1 - .22), r1, .55); let grow = null;
  grp.position.set(x, g.world.ground(x, z) + .1, z); grp.scale.x = -1; g.scene.add(grp); // (scale.x -1: the ring's angles run like angTo's, x = sin)
  return {
    grp, set(k) { k = clamp01(k); if (grow) { grp.remove(grow); grow.geometry.dispose(); grow.material.dispose(); } grow = mk(Math.max(r0, r1 - (r1 - r0) * Math.max(.02, k)), r1, .3); fill.material.opacity = (.08 + k * .1) * TELE_K; },
    kill() { grp.removeFromParent(); grp.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } }); },
  };
}

// ------------------------------------------------------------------------------------------- the boss
let G = null; // (the game, for the moves' helpers)
export class MasterBoss extends Boss {
  constructor(g, type, x, z, opts = {}) {
    super(g, type, x, z, { ...opts, frozen: true });
    const job = this.job = this.T.mbJob, U = this.U = TUNE[job];
    this.path = opts.path || null; this.key = opts.key; this.C = COLORS[job === 'mage' ? (this.path === 'asclepius' ? 'asclepius' : 'hecate') : job];
    this.arena = opts.arena; this.center = { x: opts.arena.x, z: opts.arena.z }; this.arenaR = opts.arena.r;
    this.maxHp = this.hp = Math.round(this.maxHp * U.hp * (opts.hpMul || 1)); this._dmg *= U.dmg; this.noExp = true; this.exp = 0;
    this.phase = 1; this.hz = []; this.traps = []; this.clones = []; this.buffT = 0; this.sigT = 9; this.trans = 0; this.hop = 0; this.hidden2 = false;
    this.mf = femaleRig(this.rig); this.ast = { moving: false, speed: 1, look: null }; this.radius = U.radius;
    this.aura = this.makeAura(); g.scene.add(this.aura);
  }
  makeAura() {
    const grp = new THREE.Group(), c = new THREE.Color(this.C.main);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.45, 36), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; grp.add(ring); this.auraRing = ring; return grp;
  }
  lift() { return .08; }
  get dmg() { const k = this.buffT > 0 ? 1.2 : 1; return super.dmg * k; }
  set dmg(v) { this._dmg = v; }
  inArena(x, z, m = 1.5) { const C = this.center, dx = x - C.x, dz = z - C.z, d = Math.hypot(dx, dz), R = this.arenaR - m; return d <= R ? { x, z } : { x: C.x + dx / d * R, z: C.z + dz / d * R }; }
  // ---- every blow lands through here: her blow x mul on whoever the test takes (her, her allies); marked attacks are `ground`
  hurt(test, mul, o = {}) {
    const g = this.g, hit = [];
    for (const v of [g.player, ...(g.allies || [])]) {
      if (!v || v.dead || !test(v) || (v === g.player && g.playerVeiled)) continue;
      const r = v.damage(this.dmg * mul, o.from || this.pos, { heavy: o.heavy, ground: o.ground !== false, tick: o.tick });
      if (r === true) { hit.push(v); if (o.slow && v.slowBy) v.slowBy(...o.slow); if (o.knock && v.knock) { const a = angTo(o.from || this.pos, v.pos); v.knock.set?.(Math.sin(a) * o.knock, 0, Math.cos(a) * o.knock); } }
    }
    return hit;
  }
  inR(v, x, z, r) { return v && !v.dead && Math.hypot(v.pos.x - x, v.pos.z - z) < r + (v.radius || .4); }
  inLane(v, x, z, a, len, w) { const fx = Math.sin(a), fz = Math.cos(a), dx = v.pos.x - x, dz = v.pos.z - z, al = dx * fx + dz * fz, r = v.radius || .4; return al > -r && al < len + r && Math.abs(dx * fz - dz * fx) < w / 2 + r; }
  // ---- hazards: a mark on the ground, then what it does when it is full (delay: before the mark shows)
  hazard(o) { this.hz.push({ t: -(o.delay || 0), ...o }); }
  zone(x, z, r, dur, mul, o = {}) {
    const q = this.inArena(x, z, .5); x = q.x; z = q.z;
    this.hazard({ dur, delay: o.delay, x, z, mk: () => this.g.proj.circle(x, z, r), boom: () => { this.hurt((v) => this.inR(v, x, z, r), mul, { from: V(x, 0, z), heavy: mul >= 1.2, slow: o.slow }); o.fx ? o.fx(x, z, r) : this.boomFx(x, z, r); }, fall: o.fall });
  }
  laneAt(x, z, a, len, w, dur, mul, o = {}) {
    this.hazard({ dur, delay: o.delay, x, z, mk: () => this.g.proj.lane(x, z, a, len, w, { end: 'cap' }), boom: () => { this.hurt((v) => this.inLane(v, x, z, a, len, w), mul, { from: V(x, 0, z), heavy: true }); (o.fx || ((xx, zz) => this.laneFx(xx, zz, a, len, w)))(x, z); } });
  }
  band(x, z, r0, r1, dur, mul, o = {}) {
    const gap = o.gap || null;
    this.hazard({ dur, delay: o.delay, x, z, mk: () => teleBand(this.g, x, z, r0, r1, gap), boom: () => {
      this.hurt((v) => { const d = Math.hypot(v.pos.x - x, v.pos.z - z), r = v.radius || .4; if (d < r0 - r || d > r1 + r) return false; return !gap || angDiff(angTo({ x, z }, v.pos), gap[0]) > gap[1]; }, mul, { from: V(x, 0, z), heavy: true, knock: o.knock });
      this.g.skillFx?.ring?.({ x, y: this.g.world.ground(x, z) + .15, z }, { r0: r0, r1: r1 + .4, color: this.C.main, life: .5 }); this.g.shake?.(.3);
    } });
  }
  updHz(dt) {
    for (let i = this.hz.length - 1; i >= 0; i--) {
      const H = this.hz[i]; H.t += dt; if (H.t < 0) continue;
      if (!H.tele) { H.tele = H.mk(); if (H.fall) H.ball = H.fall.mk?.(H) || null; }
      const k = clamp01(H.t / H.dur); H.tele.set(k);
      if (H.ball) { const y = this.g.world.ground(H.x, H.z); H.ball.position.set(H.x, y + .4 + (H.fall.h || 16) * (1 - k * k), H.z); H.ball.rotation.x += dt * 5; }
      if (k < 1) continue;
      H.tele.kill(); H.ball?.removeFromParent(); this.hz.splice(i, 1); H.boom();
    }
    for (let i = this.traps.length - 1; i >= 0; i--) { // the archer's silver traps: shut on whoever steps in, then gone
      const P = this.traps[i]; P.t -= dt; P.m.rotation.y += dt * .8;
      const p = this.g.player;
      if (P.t > 0 && P.arm <= 0 && p && this.inR(p, P.x, P.z, .9)) { P.t = 0; this.hurt((v) => v === p, .7, { from: V(P.x, 0, P.z), slow: [.85, 1.6, '#e8eef8'] }); sfx('crack', 'hit'); this.g.fx.spawn(tmp.set(P.x, this.g.world.ground(P.x, P.z) + .3, P.z), 12, { colors: ['#e8eef8', '#ffffff', '#9aa4b0'], speed: 4, life: .4, gravity: 6 }); }
      P.arm -= dt;
      if (P.t <= 0) { P.m.removeFromParent(); P.m.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } }); this.traps.splice(i, 1); }
    }
  }
  boomFx(x, z, r, col = this.C.main) { const g = this.g, y = g.world.ground(x, z); g.skillFx?.ring?.({ x, y: y + .1, z }, { r0: .3, r1: r + .3, color: col, life: .4 }); g.fx.spawn(tmp.set(x, y + .4, z), 14, { colors: [col, this.C.hot, '#ffffff'], speed: 5, life: .45, gravity: 6 }); }
  laneFx(x, z, a, len, w, col = this.C.main) { const g = this.g, fx = Math.sin(a), fz = Math.cos(a); for (let s = 1; s < len; s += 1.6) { const px = x + fx * s, pz = z + fz * s; g.fx.spawn(tmp.set(px, g.world.ground(px, pz) + .4, pz), 3, { colors: [col, this.C.hot], speed: 3, life: .35, gravity: 4, spread: w * .3 }); } }
  // ---- the moves: begin(kind) lays them out, step(dt) plays them; MOVES[job] holds each job's
  choose(d) {
    const M = MOVES[this.job], ok = (k) => !(this.history.length >= 2 && this.history.at(-1) === k && this.history.at(-2) === k);
    if (this.sigT <= 0) { this.sigT = M.sigEvery[this.phase - 1]; return M.sig[this.phase - 1]; }
    const list = M.pick(this, d).filter(([k]) => ok(k)); let r = Math.random() * list.reduce((s, x) => s + x[1], 0);
    for (const [k, w] of list) { r -= w; if (r <= 0) return k; }
    return list[0]?.[0] || M.pick(this, d)[0][0];
  }
  begin(kind) {
    const A = { kind, t: 0, struck: false, wind: .8, end: 1.6 };
    this.act = A; this.history.push(kind); if (this.history.length > 4) this.history.shift();
    if (kind === 'phase') this.beginPhase(A); else MOVES[this.job][kind].begin(this, A);
    if (A.tele) this.teles.push(A.tele);
  }
  beginPhase(A) {
    const g = this.g; A.wind = 1.6; A.end = 2.6; this.trans = A.end; this.clearFx(true);
    sfx('boss_roar', 'rumble', { vol: 1 }); g.shake?.(.7); g.flash?.(.3, this.C.main);
    g.ui?.toast?.(t(say(LINES[this.job]['p' + this.phase], { mf: this.mf, pf: pfem(g), n: t(PEOPLE[this.key].n).split(/[,،]/)[0] })), 4200);
    g.onMasterPhase?.(this, this.phase);
  }
  stepPhase(A, dt) {
    const g = this.g, st = this.ast;
    st.windup = A.t < A.wind ? 1 : undefined;
    if (!A.struck && A.t >= A.wind) {
      A.struck = true; const c = { x: this.pos.x, y: g.world.ground(this.pos.x, this.pos.z), z: this.pos.z };
      g.skillFx?.ring?.(c, { r0: .5, r1: 9, color: this.C.main, life: .7 }); g.skillFx?.ring?.(c, { r0: .3, r1: 5, color: this.C.hot, life: .5 });
      this.hurt((v) => this.inR(v, c.x, c.z, 4.5), .4, { knock: 14, ground: false });
      g.fx.spawn(tmp.set(c.x, c.y + 1.5, c.z), 40, { colors: [this.C.main, this.C.hot, '#ffffff'], speed: 8, life: .9, gravity: -1, spread: 1.5 });
      MOVES[this.job].onPhase?.(this, this.phase);
    }
  }
  step(dt) {
    const A = this.act, st = this.st; A.t += dt; st.act = A.kind;
    if (A.t < A.wind) { st.ph = 'wind'; st.p = A.t / A.wind; } else if (A.t < A.wind + .3) { st.ph = 'strike'; st.p = (A.t - A.wind) / .3; } else { st.ph = 'recover'; st.p = 0; }
    if (A.kind === 'phase') this.stepPhase(A, dt); else MOVES[this.job][A.kind].step(this, A, dt);
    if (A.t >= A.end) {
      A.done?.(); this.act = null; st.act = 'idle'; st.ph = 'idle'; this.rig.root.visible = true; this.hidden2 = false; this.ast.windup = undefined; this.ast.attackT = undefined; this.hop = 0;
      const P = this.phase; this.recoverT = [.75, .55, .4][P - 1] + Math.random() * [.5, .4, .3][P - 1] + (A.rest || 0);
    }
  }
  damage(amount, from, o = {}) {
    if (this.trans > 0 || this.hidden2 || this.dying >= 0) { if (this.trans > 0 && !this._immT) { this._immT = .5; this.g.floatAt?.(this.pos, t(L('חסין', 'Immune', 'Inmune')), 'miss', 3.4); } return false; }
    return super.damage(amount, from, o);
  }
  update(dt) {
    const g = this.g, st = this.st;
    if (this.dead) return;
    this.keepOut(); this.flashT > 0 && (this.flashT -= dt) <= 0 && this.restoreMats();
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 0; }
    for (let i = this.dots.length - 1; i >= 0; i--) {
      const d = this.dots[i]; d.t -= dt; // dmg155: the old stacks keep their time (who reads them); the damage comes in dotticks.js's 4 ticks
      if (d.t <= 0) this.dots.splice(i, 1);
    }
    for (const d of dotTicks(this, dt)) { const n = d.n; this.hp -= n; g.floatAt?.(this.pos, n, d.kind === 'burn' ? 'burn' : 'poison', this.T.height); if (this.hp <= 0) { this.die(); return; } }
    this.vuln = Math.max(0, this.vuln - dt); this.trans = Math.max(0, this.trans - dt); this._immT = Math.max(0, (this._immT || 0) - dt); this.buffT = Math.max(0, this.buffT - dt);
    st.flinch = Math.max(0, st.flinch - dt * 1.2); this.ast.moving = false; this.ast.speed = 1 - this.slow;
    if (this.knock.lengthSq() > .001) { this.moveBy(this.knock.x * dt * .3, this.knock.z * dt * .3); this.knock.multiplyScalar(Math.pow(.003, dt)); }
    this.adds = this.adds.filter((a) => !a.dead);
    this.updHz(dt);
    const p = g.player;
    if (this.frozen || g.cutscene || !p || p.dead) { this.finish(dt); return; }
    if (this.stunT > 0 && !this.act) { this.stunT -= dt; this.finish(dt); return; }
    this.stunT = 0; this.sigT -= dt;
    const at = PHASE_AT[this.job];
    if (!this.act && this.phase < 3 && this.hp < this.maxHp * at[this.phase - 1]) { this.phase++; this.begin('phase'); }
    if (this.act) this.step(dt);
    else {
      const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      this.faceTo(p.pos, 1 - Math.pow(.02, dt));
      const want = MOVES[this.job].want?.(this) ?? this.U.want, ax = this.pos.x - p.pos.x, az = this.pos.z - p.pos.z, al = Math.hypot(ax, az) || 1;
      const goal = this.inArena(p.pos.x + ax / al * want, p.pos.z + az / al * want, 2), gd = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z);
      const sp = this.U.speed * [1, 1.12, 1.25][this.phase - 1] * (this.buffT > 0 ? 1.3 : 1) * (1 - this.slow);
      if (gd > .7) { const a = Math.atan2(goal.x - this.pos.x, goal.z - this.pos.z); this.moveBy(Math.sin(a) * sp * dt, Math.cos(a) * sp * dt); this.ast.moving = true; this.ast.speed = sp / 3.4; }
      this.recoverT -= dt;
      if (this.recoverT <= 0) this.begin(this.choose(d));
    }
    this.finish(dt);
  }
  finish(dt) {
    const g = this.g, st = this.ast, A = this.act;
    st.look = g.player?.pos; st.flinch = this.st.flinch; st.kneel = this.dying >= 0;
    // her pose from the move: arms up while a big one winds up ('raise'), a blow after a short wind-up ('swing'), or a stab
    // at a moment of the move's own (swingAt)
    let wu, at;
    if (A) {
      if (A.kind === 'phase' || A.pose === 'raise') { if (A.t < A.wind) wu = 1; }
      else if (A.pose === 'swing') { if (A.t < A.wind) wu = A.t > A.wind * .35 ? 1 : undefined; else if (A.t < A.wind + .6) at = A.t - A.wind; }
      if (A.swingAt != null && A.t - A.swingAt < .6) { at = A.t - A.swingAt; wu = undefined; }
    }
    st.windup = wu; st.attackT = at; st.combo = A?.combo ?? 2;
    animateRig(this.rig, dt, st);
    if (this.buffT > 0 || this.phase === 3) { const k = .5 + Math.sin(g.time * 12) * .2; this.auraRing.material.opacity = k; }
    this.aura.position.set(this.pos.x, g.world.ground(this.pos.x, this.pos.z) + .07, this.pos.z); this.aura.visible = this.rig.root.visible && this.dying < 0;
    this.markSafe(); this.sync(); this.drawHp();
  }
  clearFx(keep) {
    super.clearFx();
    for (const H of this.hz) { H.tele?.kill(); H.ball?.removeFromParent(); } this.hz = [];
    if (!keep) { for (const P of this.traps) P.m.removeFromParent(); this.traps = []; for (const c of [...this.clones]) c.die(); this.clones = []; }
  }
  // she does not fall: she goes down on one knee, and stays there for her last words (the duel's end takes her away)
  die() {
    if (this.dead || this.dying >= 0) return;
    const g = this.g; this.hp = 0; this.dying = 0; this.act = null; this.clearFx(); this.flashT = 0; this.restoreMats(); this.rig.root.visible = true; this.hop = 0;
    for (const a of this.adds) if (!a.dead) a.die();
    sfx('boss_roar', 'rumble', { vol: .6 }); g.shake?.(.5); g.flash?.(.35, '#ffffff');
    this.drawHp(); this.hideBar(); this.dead = true; this.bar.removeFromParent();
    g.fx.spawn(tmp.set(this.pos.x, this.pos.y + 1.6, this.pos.z), 50, { colors: [this.C.main, this.C.hot, '#ffffff'], speed: 6, life: 1.2, gravity: -1, spread: 2 });
    g.updaters.push({ fn: (dt) => { if (this.gone) return false; this.dying = Math.min(1, this.dying + dt / 1.2); this.ast.kneel = true; this.ast.moving = false; this.ast.windup = this.ast.attackT = undefined; animateRig(this.rig, dt, this.ast); this.sync(); return this.dying < 1 || !this.gone; } });
  }
  dispose() { this.clearFx(); this.aura?.removeFromParent(); this.gone = true; super.dispose(); }
}
// the rogue's copies: his body, see-through and violet, with a few hit points; they throw knives and chase her, one hit pops one
class MasterClone extends Enemy {
  constructor(g, type, x, z, opts = {}) {
    super(g, type, x, z, { ...opts, story: true, spawnFx: false });
    this.boss2 = opts.boss2; this.maxHp = this.hp = 1; this.noExp = true; this.exp = 0; this.bar.visible = false; this.radius = .7; this.cd = 1 + Math.random() * 1.2; this.ast = { moving: false };
    this.rig.root.scale.setScalar(this.baseScale * 1.2);
    this.rig.root.traverse((o) => { if (o.isMesh && o.material && !Array.isArray(o.material)) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = .7; o.material.color?.lerp(new THREE.Color('#b48cff'), .35); } });
    this.mats = []; this.rig.root.traverse((o) => { if (o.isMesh) this.mats.push([o, o.material]); });
  }
  updateBar() { this.bar.visible = false; }
  damage(amount, from) { if (this.dead) return false; this.g.fx.spawn(tmp.set(this.pos.x, this.pos.y + 1.2, this.pos.z), 22, { colors: ['#b48cff', '#2a1a3a', '#e8d8ff'], speed: 4, life: .6, gravity: -1 }); sfx('smoke', 'magic'); this.die(); return true; }
  die() { if (this.dead) return; this.dead = true; this.remove(); this.bar.removeFromParent(); const B = this.boss2; if (B) B.clones = B.clones.filter((c) => c !== this); }
  update(dt) {
    if (this.dead) return; const g = this.g, p = g.player, B = this.boss2; if (!p || p.dead || !B || B.dead) { this.die(); return; }
    const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z); this.faceTo(p.pos, 1 - Math.pow(.02, dt)); this.ast.moving = false;
    if (d > 6) { const a = angTo(this.pos, p.pos), sp = 4.2; const q = B.inArena(this.pos.x + Math.sin(a) * sp * dt, this.pos.z + Math.cos(a) * sp * dt, 1); this.moveBy(q.x - this.pos.x, q.z - this.pos.z); this.ast.moving = true; }
    this.cd -= dt; if (this.cd <= 0) { this.cd = 2.4 + Math.random() * 1.4; MOVES.rogue.fan(B, this.pos, angTo(this.pos, p.pos), 3, .5); }
    this.ast.look = p.pos; animateRig(this.rig, dt, this.ast); this.sync();
  }
}

// ------------------------------------------------------------------------------------------- the four masters' moves
const pfem = (g) => g.onlineChar?.body !== 'm';
const shot = (B, kind, from, a, mul, o = {}) => { const g = B.g, f = V(from.x, (from.y ?? g.world.ground(from.x, from.z)) + 1.3, from.z), far = { x: from.x + Math.sin(a) * 40, z: from.z + Math.cos(a) * 40 }; return g.proj.fire(kind, f, far, B.dmg * mul, o); };
const lob = (B, kind, from, to, mul) => { const g = B.g; return g.proj.fire(kind, V(from.x, g.world.ground(from.x, from.z) + 2, from.z), to, B.dmg * mul, {}); };
const meteorBall = (col, hot) => (H) => { const m = ball(G.scene, .6, col, 0, -100, 0, 1, { basic: true, noShadow: true }); ball(m, .3, hot, 0, 0, 0, 0, { basic: true, noShadow: true }); return m; };
export const MOVES = {
  // ======================================================================== warrior: spear and shield
  warrior: {
    sig: ['leap', 'warcry', 'wrath'], sigEvery: [16, 14, 13],
    pick: (B, d) => B.phase === 1
      ? (d < 5 ? [['thrust', 3], ['bash', 2], ['charge', .6]] : [['charge', 3], ['leap', 1.2], ['thrust', .8]])
      : (d < 5 ? [['thrust', 2.5], ['bash', 3], ['charge', 1]] : [['charge', 3], ['leap', 2], ['spears', B.phase === 3 ? 2 : 1]]),
    onPhase(B, ph) { if (ph === 2) { B.buffT = 9; MOVES.warrior.shades(B, 3); } if (ph === 3) { B.buffT = 999; B.auraRing.material.color.set('#ff2a1a'); } },
    shades(B, n) {
      const g = B.g, C = B.center;
      for (let i = 0; i < n; i++) { const a = i / n * TAU + Math.random() * .5, x = C.x + Math.sin(a) * B.arenaR * .7, z = C.z + Math.cos(a) * B.arenaR * .7;
        const e = g.spawnEnemy('heroWraith', x, z, { story: true, level: Math.max(1, B.level - 8), spawnFx: true, aggroBonus: 40 }); if (e) { e.maxHp = e.hp = Math.round(e.maxHp * .5); e.name = L('צל של מרתון', 'Shade of Marathon', 'Sombra de Maratón'); e.lairGuard = true; e.state = 'chase'; B.adds.push(e); } }
    },
    thrust: {
      begin(B, A) { const p = B.g.player; A.a = angTo(B.pos, p.pos); A.wind = B.phase > 1 ? .55 : .7; A.end = A.wind + .45; A.pose = 'swing'; A.combo = 0; A.len = 7.5; A.tele = B.g.proj.lane(B.pos.x, B.pos.z, A.a, A.len, 1.8, { end: 'cap' }); sfx('heavy_swing', 'swing3'); },
      step(B, A, dt) { const k = clamp01(A.t / A.wind); if (A.t < A.wind * .5) { A.a = lerpAng(A.a, angTo(B.pos, B.g.player.pos), 1 - Math.pow(.05, dt)); } B.facing = A.a; if (!A.struck) { A.tele.move(B.pos.x, B.pos.z, A.a); A.tele.set(k); }
        if (!A.struck && A.t >= A.wind) { A.struck = true; A.tele.kill(); B.moveBy(Math.sin(A.a) * 1.4, Math.cos(A.a) * 1.4); sfx('hit_spear', 'hit'); this_hit(B, (v) => B.inLane(v, B.pos.x, B.pos.z, A.a, A.len, 1.8), 1.0); B.laneFx(B.pos.x, B.pos.z, A.a, A.len, 1.8); } },
    },
    charge: {
      begin(B, A) { const p = B.g.player; A.n = B.phase === 3 ? 3 : 1; A.i = 0; MOVES.warrior.charge.aim(B, A); A.pose = 'raise'; },
      aim(B, A) { const g = B.g, p = g.player; A.a = angTo(B.pos, p.pos); const C = B.center; let len = 4; for (; len < 26; len += .5) { const x = B.pos.x + Math.sin(A.a) * len, z = B.pos.z + Math.cos(A.a) * len; if (Math.hypot(x - C.x, z - C.z) > B.arenaR - 1.2) break; } A.len = len; A.t0 = A.t; A.wind0 = A.i ? .65 : (B.phase > 1 ? .9 : 1.1); A.wind = A.t0 + A.wind0; A.end = A.wind + .55 + (A.i < A.n - 1 ? 0 : .7); A.from = { x: B.pos.x, z: B.pos.z }; A.struck = false; A.tele?.kill(); A.tele = g.proj.lane(B.pos.x, B.pos.z, A.a, A.len, 2.4, { end: 'cap' }); if (A.i) B.teles.push(A.tele); sfx('boss_roar', 'snort', { vol: .5 }); },
      step(B, A, dt) {
        const g = B.g, k = clamp01((A.t - A.t0) / A.wind0); B.facing = A.a;
        if (!A.struck) { if (k < .45) { A.a = lerpAng(A.a, angTo(B.pos, g.player.pos), 1 - Math.pow(.04, dt)); A.tele.move(B.pos.x, B.pos.z, A.a); } A.tele.set(k); }
        if (!A.struck && A.t >= A.wind) { A.struck = true; A.tele.kill(); A.hit = new Set(); sfx('charge', 'swing3', { heavy: true }); }
        if (A.struck && A.t < A.wind + .45) { const u = clamp01((A.t - A.wind) / .45); const x = A.from.x + Math.sin(A.a) * A.len * u, z = A.from.z + Math.cos(A.a) * A.len * u; B.pos.x = x; B.pos.z = z; B.snapGround(); B.ast.moving = true; B.ast.speed = 3;
          if (Math.random() < .8) g.fx.spawn(tmp.set(x, B.pos.y + .3, z), 3, { colors: ['#8a7058', B.C.main], speed: 3, life: .4, gravity: 6 });
          for (const v of B.hurt((v) => !A.hit.has(v) && B.inR(v, x, z, 1.6), 1.35, { heavy: true, knock: 16 })) A.hit.add(v); }
        if (A.struck && A.t >= A.wind + .45 && A.i < A.n - 1) { A.i++; MOVES.warrior.charge.aim(B, A); }
      },
    },
    bash: {
      begin(B, A) { const g = B.g; A.wind = B.phase > 1 ? .7 : .85; A.end = A.wind + 1.2; A.pose = 'swing'; A.combo = 1; A.a = angTo(B.pos, g.player.pos); A.tele = g.proj.cone(B.pos.x, B.pos.z, A.a, 5, .7); sfx('block_shield', 'clang'); },
      step(B, A, dt) { const g = B.g, k = clamp01(A.t / A.wind); B.facing = A.a; if (!A.struck) { if (k < .5) { A.a = lerpAng(A.a, angTo(B.pos, g.player.pos), 1 - Math.pow(.05, dt)); A.tele.move(B.pos.x, B.pos.z, A.a); } A.tele.set(k); }
        if (!A.struck && A.t >= A.wind) { A.struck = true; A.tele.kill(); g.shake?.(.5); sfx('quake_slam', 'rumble', { heavy: true }); this_hit(B, (v) => B.inR(v, B.pos.x, B.pos.z, 5) && angDiff(angTo(B.pos, v.pos), A.a) < .75, 1.2, { knock: 14 }); g.skillFx?.cone?.({ pos: B.pos, facing: A.a }, 5, 1.4, B.C.main, .4);
          // the shockwaves: bands that run out from her shield, one after another (phase 2: three, phase 3: four)
          const n = B.phase === 1 ? 1 : B.phase + 1; for (let i = 0; i < n; i++) B.band(B.pos.x, B.pos.z, 3 + i * 3.4, 5.2 + i * 3.4, .7 + i * .38, .85); }
      },
    },
    leap: {
      begin(B, A) { const g = B.g, p = g.player; A.to = B.inArena(p.pos.x, p.pos.z, 1.5); A.from = { x: B.pos.x, z: B.pos.z }; A.wind = 1.25; A.end = A.wind + .9; A.r = B.phase === 3 ? 5.2 : 4.4; A.pose = 'raise'; A.tele = g.proj.circle(A.to.x, A.to.z, A.r); sfx('jump', 'swing3'); },
      step(B, A, dt) { const g = B.g, k = clamp01(A.t / A.wind); A.tele.set(k);
        if (A.t > .25 && A.t < A.wind) { const u = clamp01((A.t - .25) / (A.wind - .25)); B.pos.x = A.from.x + (A.to.x - A.from.x) * u; B.pos.z = A.from.z + (A.to.z - A.from.z) * u; B.snapGround(); B.hop = Math.sin(u * Math.PI) * 7; B.facing = angTo(A.from, A.to); }
        if (!A.struck && A.t >= A.wind) { A.struck = true; A.tele.kill(); B.hop = 0; g.shake?.(.9); sfx('quake_slam', 'rumble', { heavy: true }); this_hit(B, (v) => B.inR(v, A.to.x, A.to.z, A.r), 1.8, { knock: 18 });
          g.skillFx?.smash?.(V(A.to.x, g.world.ground(A.to.x, A.to.z), A.to.z), A.r); B.boomFx(A.to.x, A.to.z, A.r);
          if (B.phase > 1) B.band(A.to.x, A.to.z, A.r, A.r + 3, .55, .8);
          B.vuln = 1.4; g.floatAt?.(B.pos, t(LINES.opening), 'crit', 4.4); }
      },
    },
    spears: { // spears from the sky: a field of circles, some on her, in two waves
      begin(B, A) { A.wind = .6; A.end = 3.2; A.pose = 'raise'; sfx('warcry', 'boss_roar'); },
      step(B, A) { if (!A.struck && A.t >= A.wind) { A.struck = true; const p = B.g.player, n = B.phase === 3 ? 9 : 6;
        for (let w = 0; w < 2; w++) for (let i = 0; i < n; i++) { const a = Math.random() * TAU, d = i ? 2 + Math.random() * 7 : 0; B.zone(p.pos.x + Math.sin(a) * d, p.pos.z + Math.cos(a) * d, 1.7, 1.0, .9, { delay: w * .9 + i * .06, fall: { mk: () => spearMesh(B), h: 14 } }); } } },
    },
    warcry: {
      begin(B, A) { A.wind = .8; A.end = 2.0; A.pose = 'raise'; sfx('warcry', 'boss_roar', { vol: 1 }); B.g.shake?.(.4); },
      step(B, A) { if (!A.struck && A.t >= A.wind) { A.struck = true; B.buffT = 8; B.g.flash?.(.2, '#ff6a3a'); const c = { x: B.pos.x, y: B.g.world.ground(B.pos.x, B.pos.z), z: B.pos.z }; B.g.skillFx?.ring?.(c, { r0: .5, r1: 7, color: '#ff6a3a', life: .6 }); B.band(B.pos.x, B.pos.z, 0, 4.5, .5, .9); if (B.adds.length < 2) MOVES.warrior.shades(B, 2); } },
    },
    wrath: { // phase 3's signature: three leaps onto her, then a ring of fire with one gap in it
      begin(B, A) { A.wind = 999; A.end = 999; A.i = 0; A.pose = 'raise'; A.lt = 0; A.next = true; sfx('boss_roar', 'rumble', { vol: 1 }); },
      step(B, A, dt) {
        const g = B.g, p = g.player;
        if (A.next) { A.next = false; if (A.i < 3) { A.to = B.inArena(p.pos.x, p.pos.z, 1.5); A.from = { x: B.pos.x, z: B.pos.z }; A.lt = 0; A.tele = g.proj.circle(A.to.x, A.to.z, 4.6); B.teles.push(A.tele); } else { const gap = Math.random() * TAU; B.band(B.center.x, B.center.z, 2.5, B.arenaR, 1.6, 1.6, { gap: [gap, .55] }); A.t = 0; A.wind = 1.6; A.end = 2.6; A.struck = true; return; } }
        if (A.i >= 3) return;
        A.lt += dt; const LW = .95, u = clamp01((A.lt - .15) / (LW - .15)); A.tele.set(A.lt / LW);
        B.pos.x = A.from.x + (A.to.x - A.from.x) * u; B.pos.z = A.from.z + (A.to.z - A.from.z) * u; B.snapGround(); B.hop = Math.sin(u * Math.PI) * 6;
        if (A.lt >= LW) { A.tele.kill(); B.hop = 0; g.shake?.(.7); sfx('quake_slam', 'rumble', { heavy: true }); this_hit(B, (v) => B.inR(v, A.to.x, A.to.z, 4.6), 1.5, { knock: 16 }); B.boomFx(A.to.x, A.to.z, 4.6, '#ff3a1a'); A.i++; A.next = true; }
      },
    },
  },
  // ======================================================================== archer: the bow of Atalanta
  archer: {
    sig: ['apple', 'race', 'moon'], sigEvery: [15, 13, 12],
    want: (B) => (B.phase === 3 ? 13 : 11),
    pick: (B, d) => d < 5 ? [['dash', 3], ['volley', 1], ['traps', 1]]
      : [['volley', 3], ['rain', 2.2], ['traps', B.traps.length < 6 ? 1.2 : 0], ['apple', B.phase > 1 ? 1 : .5], ['dash', .6]],
    onPhase(B, ph) { if (ph === 3) B.auraRing.material.color.set('#cfe8ff'); },
    volley: {
      begin(B, A) { const g = B.g; A.n = [5, 7, 9][B.phase - 1]; A.sp = .2; A.a = angTo(B.pos, g.player.pos); A.fan = Array.from({ length: A.n }, (_, i) => (i - (A.n - 1) / 2) * A.sp); A.wind = .8; A.end = A.wind + (B.phase === 3 ? 1.1 : .5); A.pose = 'swing'; A.combo = 0; A.tele = g.proj.lane(B.pos.x, B.pos.z, A.a, 18, .7, { fan: A.fan }); sfx('bow_draw', 'proj_bow'); },
      step(B, A, dt) { const k = clamp01(A.t / A.wind); B.facing = A.a; if (!A.struck) { if (k < .5) { A.a = lerpAng(A.a, angTo(B.pos, B.g.player.pos), 1 - Math.pow(.05, dt)); A.tele.move(B.pos.x, B.pos.z, A.a); } A.tele.set(k); }
        if (!A.struck && A.t >= A.wind) { A.struck = true; A.tele.kill(); for (const da of A.fan) shot(B, 'arrow', B.pos, A.a + da, .8); }
        if (B.phase === 3 && A.struck && !A.second && A.t >= A.wind + .45) { A.second = true; const a = angTo(B.pos, B.g.player.pos); for (const da of A.fan) shot(B, 'arrow', B.pos, a + da + A.sp / 2, .8); } },
    },
    rain: {
      begin(B, A) { A.wind = .7; A.end = 2.6; A.pose = 'raise'; sfx('bow_draw', 'proj_bow'); },
      step(B, A) { if (!A.struck && A.t >= A.wind) { A.struck = true; const p = B.g.player, n = [6, 8, 10][B.phase - 1]; sfx('proj_bow');
        for (let i = 0; i < n; i++) { const a = Math.random() * TAU, d = i ? 2.2 + Math.random() * 6 : 0; B.zone(p.pos.x + Math.sin(a) * d, p.pos.z + Math.cos(a) * d, 1.9, 1.05, .8, { delay: i * .1, fall: { mk: () => arrowMesh(B), h: 18 } }); } } },
    },
    traps: {
      begin(B, A) { A.wind = .5; A.end = 1.3; A.pose = 'swing'; A.combo = 1; },
      step(B, A) { if (!A.struck && A.t >= A.wind) { A.struck = true; const g = B.g, p = g.player; for (let i = 0; i < 3; i++) { const a = angTo(B.pos, p.pos) + (i - 1) * .9, d = 3 + Math.random() * 4; const q = B.inArena(p.pos.x + Math.sin(a) * d * (i === 1 ? .3 : 1), p.pos.z + Math.cos(a) * d * (i === 1 ? .3 : 1), 1); trap(B, q.x, q.z); } sfx('crack', 'swing'); } },
    },
    dash: {
      begin(B, A) { const g = B.g, p = g.player, a = angTo(p.pos, B.pos) + (Math.random() - .5) * 1.4; A.to = B.inArena(B.pos.x + Math.sin(a) * 9, B.pos.z + Math.cos(a) * 9, 2); A.from = { x: B.pos.x, z: B.pos.z }; A.wind = .3; A.end = 1.35; A.pose = 'swing'; A.combo = 2; sfx('dash', 'swing'); },
      step(B, A) { const u = clamp01(A.t / .45); if (A.t < .45) { B.pos.x = A.from.x + (A.to.x - A.from.x) * u; B.pos.z = A.from.z + (A.to.z - A.from.z) * u; B.snapGround(); B.hop = Math.sin(u * Math.PI) * 1.8; if (Math.random() < .5) B.g.skillFx?.ghost?.(B.rig, '#ffd24a', .3, .35); }
        else B.hop = 0;
        if (!A.struck && A.t >= .5) { A.struck = true; const a = angTo(B.pos, B.g.player.pos); for (const da of [-.12, 0, .12]) shot(B, 'arrow', B.pos, a + da, .9); } },
    },
    apple: { // the golden-apple shot: a great lane that follows her, holds, and lets go (phase 3: a second from the other side)
      begin(B, A) { const g = B.g; A.a = angTo(B.pos, g.player.pos); A.wind = B.phase === 3 ? 1.6 : 1.9; A.end = A.wind + .9; A.pose = 'raise'; A.len = 34; A.w = 3.6; A.tele = g.proj.lane(B.pos.x, B.pos.z, A.a, A.len, A.w); sfx('charge', 'bow_draw', { vol: 1 }); g.ui?.toast?.(t(L('תפוח הזהב!', 'The golden apple!', '¡La manzana de oro!')), 1500); },
      step(B, A, dt) {
        const g = B.g, k = clamp01(A.t / A.wind); B.facing = A.a;
        if (!A.struck) { if (k < .7) { A.a = lerpAng(A.a, angTo(B.pos, g.player.pos), 1 - Math.pow(.12, dt)); A.tele.move(B.pos.x, B.pos.z, A.a); } A.tele.set(k);
          const hand = B.rig.handL?.getWorldPosition?.(tmp); if (hand && Math.random() < .7) g.fx.spawn(hand, 2, { colors: ['#ffd24a', '#fff6c0'], speed: 1.5 * k, life: .4, gravity: -2, size: .14 }); }
        if (!A.struck && A.t >= A.wind) { A.struck = true; A.tele.kill(); g.shake?.(.7); g.flash?.(.2, '#ffe890'); sfx('skill_thunder', 'lightning', { vol: 1 });
          this_hit(B, (v) => B.inLane(v, B.pos.x, B.pos.z, A.a, A.len, A.w), 2.4, { knock: 12 });
          const a0 = V(B.pos.x, B.pos.y + 1.3, B.pos.z), a1 = V(B.pos.x + Math.sin(A.a) * A.len, B.pos.y + 1.3, B.pos.z + Math.cos(A.a) * A.len);
          g.skillFx?.bolt?.(a0, a1, { color: '#ffd24a', width: .35, life: .45, jag: .15, segs: 6 }); B.laneFx(B.pos.x, B.pos.z, A.a, A.len, A.w, '#ffd24a');
          if (B.phase === 3 && !A.twin) { A.twin = true; const p = g.player, b = angTo(p.pos, B.center), sx = p.pos.x + Math.sin(b) * 14, sz = p.pos.z + Math.cos(b) * 14, q = B.inArena(sx, sz, 1); B.laneAt(q.x, q.z, angTo(q, p.pos), 30, 3.2, 1.2, 2.0); }
          B.vuln = 1.2; }
      },
    },
    race: { // she runs the ring of the arena, shooting in, and golden apples fall behind her and burst
      begin(B, A) { A.wind = .3; A.end = 7.5; A.pose = null; A.th = angTo(B.center, B.pos); A.dir = Math.random() < .5 ? 1 : -1; A.drop = 0; A.fire = .6; A.rest = .6; },
      step(B, A, dt) { const g = B.g, C = B.center, R = B.arenaR - 2.5;
        if (A.t < A.wind) return; A.th += A.dir * dt * 9 / R;
        const x = C.x + Math.sin(A.th) * R, z = C.z + Math.cos(A.th) * R; B.facing = angTo(B.pos, { x, z }); B.pos.x += (x - B.pos.x) * Math.min(1, dt * 8); B.pos.z += (z - B.pos.z) * Math.min(1, dt * 8); B.snapGround(); B.ast.moving = true; B.ast.speed = 2.2;
        A.drop -= dt; if (A.drop <= 0) { A.drop = .55; B.zone(B.pos.x, B.pos.z, 2.2, 1.3, .9, { fx: (xx, zz, r) => B.boomFx(xx, zz, r, '#ffd24a'), fall: { mk: () => appleMesh(B), h: 2 } }); }
        A.fire -= dt; if (A.fire <= 0) { A.fire = B.phase === 3 ? .7 : .95; const a = angTo(B.pos, g.player.pos); for (const da of [-.1, .1]) shot(B, 'arrow', B.pos, a + da, .7); } },
    },
    moon: { // Artemis' moon: half the arena goes pale, then the other half; stand where the moon is not
      begin(B, A) { A.wind = .8; A.end = 4.6; A.pose = 'raise'; A.a = angTo(B.center, B.g.player.pos); sfx('glyph', 'magic', { vol: 1 }); },
      step(B, A) { if (!A.struck && A.t >= A.wind) { A.struck = true; const C = B.center;
        for (const [i, a] of [[0, A.a], [1, A.a + Math.PI]]) B.hazard({ delay: i * 1.5, dur: 1.4, x: C.x, z: C.z, mk: () => teleBand(B.g, C.x, C.z, 0, B.arenaR, [a + Math.PI, Math.PI / 2]), boom: () => { this_hit(B, (v) => angDiff(angTo(C, v.pos), a) < Math.PI / 2 && B.inR(v, C.x, C.z, B.arenaR), 1.7); moonFx(B, a); } }); } },
    },
  },
  // ======================================================================== rogue: knives, poison and smoke
  rogue: {
    sig: ['backstab', 'clones', 'flurry'], sigEvery: [12, 15, 13],
    pick: (B, d) => d < 4.5 ? [['slash', 3], ['backstab', 1.4], ['poison', 1], ['knives', 1]]
      : [['knives', 3], ['poison', 2], ['backstab', 2], ['slash', .3]],
    onPhase(B, ph) { if (ph === 2) MOVES.rogue.split(B); if (ph === 3) { B.g.flash?.(.6, '#000000'); B.night = true; } },
    fan(B, from, a, n, mul = .7) { const sp = .17; for (let i = 0; i < n; i++) shot(B, 'bronze', from, a + (i - (n - 1) / 2) * sp, mul); },
    split(B) { const g = B.g, C = B.center; for (let i = 0; i < 2; i++) { const a = i * Math.PI + Math.random(), x = C.x + Math.sin(a) * 7, z = C.z + Math.cos(a) * 7; const c = new MasterClone(g, B.type, x, z, { level: B.level, boss2: B }); g.enemies.push(c); B.clones.push(c); g.fx.spawn(tmp.set(x, c.pos.y + 1, z), 30, { colors: ['#b48cff', '#2a1a3a', '#e8d8ff'], speed: 4, life: .8, gravity: -1 }); } sfx('smoke', 'magic'); },
    slash: {
      begin(B, A) { A.wind = B.phase > 1 ? .45 : .55; A.end = A.wind + .5; A.pose = 'swing'; A.combo = Math.random() < .5 ? 0 : 1; A.a = angTo(B.pos, B.g.player.pos); A.tele = B.g.proj.cone(B.pos.x, B.pos.z, A.a, 3.6, .9); },
      step(B, A) { B.facing = A.a; if (!A.struck) A.tele.set(A.t / A.wind); if (!A.struck && A.t >= A.wind) { A.struck = true; A.tele.kill(); sfx('swing3', 'swing'); this_hit(B, (v) => B.inR(v, B.pos.x, B.pos.z, 3.6) && angDiff(angTo(B.pos, v.pos), A.a) < .95, .95); B.g.skillFx?.cone?.({ pos: B.pos, facing: A.a }, 3.6, 1.8, '#e8d8ff', .25); } },
    },
    knives: {
      begin(B, A) { const g = B.g; A.n = [5, 7, 7][B.phase - 1]; A.a = angTo(B.pos, g.player.pos); A.fan = Array.from({ length: A.n }, (_, i) => (i - (A.n - 1) / 2) * .17); A.wind = .6; A.end = A.wind + (B.phase === 3 ? .9 : .45); A.pose = 'swing'; A.combo = 1; A.tele = g.proj.lane(B.pos.x, B.pos.z, A.a, 16, .6, { fan: A.fan }); },
      step(B, A, dt) { B.facing = A.a; if (!A.struck) { if (A.t < A.wind * .5) { A.a = lerpAng(A.a, angTo(B.pos, B.g.player.pos), 1 - Math.pow(.05, dt)); A.tele.move(B.pos.x, B.pos.z, A.a); } A.tele.set(A.t / A.wind); }
        if (!A.struck && A.t >= A.wind) { A.struck = true; A.tele.kill(); MOVES.rogue.fan(B, B.pos, A.a, A.n); }
        if (B.phase === 3 && A.struck && !A.two && A.t >= A.wind + .4) { A.two = true; MOVES.rogue.fan(B, B.pos, angTo(B.pos, B.g.player.pos) + .085, A.n); } },
    },
    poison: {
      begin(B, A) { A.wind = .55; A.end = 1.4; A.pose = 'swing'; A.combo = 2; },
      step(B, A) { if (!A.struck && A.t >= A.wind) { A.struck = true; const p = B.g.player, n = B.phase === 1 ? 2 : 3;
        for (let i = 0; i < n; i++) { const a = Math.random() * TAU, d = i ? 2.5 + Math.random() * 3 : 0, q = B.inArena(p.pos.x + Math.sin(a) * d, p.pos.z + Math.cos(a) * d, 1); B.zone(q.x, q.z, 2.2, 1.0, .6, { delay: i * .15, fx: (x, z) => { B.puddles.push(B.puddle(x, z, 7)); B.boomFx(x, z, 2.2, '#8fe05a'); sfx('venom_splash', 'poison'); }, fall: { mk: () => flaskMesh(B), h: 6 } }); } } },
    },
    backstab: { // gone in smoke; a mark appears behind her; he comes out of it with the stab
      begin(B, A) { const g = B.g; A.wind = .35; A.end = (B.phase === 3 ? 1.55 : 1.75); A.pose = null; A.mark = null; A.n = B.phase === 3 ? 2 : 1; A.i = 0; smoke(B); sfx('smoke', 'magic'); },
      step(B, A) { const g = B.g, p = g.player;
        if (A.t > .2) { B.rig.root.visible = false; B.hidden2 = true; }
        if (!A.mark && A.t >= A.wind) { const a = p.facing + Math.PI; A.at = B.inArena(p.pos.x + Math.sin(a) * 1.6, p.pos.z + Math.cos(a) * 1.6, 1); A.mark = g.proj.circle(A.at.x, A.at.z, 2.3); B.teles.push(A.mark); A.mt = A.t; }
        if (A.mark && !A.struck) { const k = (A.t - A.mt) / .8; A.mark.set(k);
          if (k >= 1) { A.struck = true; A.mark.kill(); B.pos.x = A.at.x; B.pos.z = A.at.z; B.snapGround(); B.faceTo(p.pos, 1); B.rig.root.visible = true; B.hidden2 = false; smoke(B); A.swingAt = A.t; A.combo = 2; sfx('hit_dagger', 'hit', { vol: 1 });
            this_hit(B, (v) => B.inR(v, A.at.x, A.at.z, 2.3), 1.6); B.vuln = .9;
            if (++A.i < A.n) { A.struck = false; A.mark = null; A.wind = A.t + .45; A.end = A.wind + 1.2; smoke(B); } } } },
    },
    clones: {
      begin(B, A) { A.wind = .6; A.end = 1.4; A.pose = 'raise'; },
      step(B, A) { if (!A.struck && A.t >= A.wind) { A.struck = true; if (B.clones.length < 2) MOVES.rogue.split(B); else MOVES.rogue.fan(B, B.pos, angTo(B.pos, B.g.player.pos), 9); } },
    },
    flurry: { // Hermes' night: five dashes across the arena, each shown as a lane a beat before
      begin(B, A) { A.wind = .5; A.end = 999; A.i = 0; A.n = 5; A.pose = null; A.next = .5; smoke(B); B.hidden2 = true; sfx('smoke', 'magic'); },
      step(B, A, dt) { const g = B.g, p = g.player; B.rig.root.visible = false;
        if (A.i < A.n && A.t >= A.next) { const a = Math.random() * TAU; const sx = p.pos.x - Math.sin(a) * 12, sz = p.pos.z - Math.cos(a) * 12, s = B.inArena(sx, sz, 1.5), b = angTo(s, p.pos);
          B.laneAt(s.x, s.z, b, 24, 2.2, .85, 1.2, { fx: (x, z) => { B.laneFx(x, z, b, 24, 2.2, '#b48cff'); dashGhosts(B, x, z, b); sfx('dash', 'swing3'); } }); A.i++; A.next = A.t + .5; }
        if (A.i >= A.n && !A.fin) { A.fin = true; A.end = A.t + 1.4; A.done = () => { const q = B.inArena(p.pos.x + 5, p.pos.z + 5, 2); B.pos.x = q.x; B.pos.z = q.z; B.snapGround(); smoke(B); B.vuln = 1.5; g.floatAt?.(B.pos, t(LINES.opening), 'crit', 4.4); }; } },
    },
  },
  // ======================================================================== mage: Damnameneus' fire (Hecate) or Iaso's light (Asclepius)
  mage: {
    sig: ['meteors', 'timeslow', 'starfall'], sigEvery: [14, 13, 12],
    want: (B) => (B.phase === 2 ? 9 : 10),
    pick: (B, d) => d < 5 ? [['blink', 3], ['nova', 2], ['hex', 1]]
      : [['hex', 2.5], ['meteors', 2], ['beam', B.phase > 1 ? 2 : 1.2], ['glyphs', 1.5], ['blink', .5]],
    onPhase(B, ph) { if (ph === 2) { const C = B.center; B.pos.x = C.x; B.pos.z = C.z; B.snapGround(); MOVES.mage.glyphRing(B); } },
    glyphRing(B) { const C = B.center; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, x = C.x + Math.sin(a) * 9, z = C.z + Math.cos(a) * 9; B.zone(x, z, 3.2, 1.3, 1.0, { delay: .8 + i * .35, fx: (xx, zz, r) => glyphFx(B, xx, zz, r) }); } },
    hex: {
      begin(B, A) { A.wind = .6; A.end = 1.5; A.pose = 'swing'; A.combo = 0; sfx('proj_cast', 'magic'); },
      step(B, A) { if (!A.struck && A.t >= A.wind) { A.struck = true; const a = angTo(B.pos, B.g.player.pos), n = [3, 4, 5][B.phase - 1]; for (let i = 0; i < n; i++) shot(B, 'hex', B.pos, a + (i - (n - 1) / 2) * .45, .75); } },
    },
    nova: {
      begin(B, A) { A.wind = .75; A.end = 1.5; A.pose = 'raise'; B.band(B.pos.x, B.pos.z, 0, 4.8, .75, 1.2); },
      step(B, A) { if (!A.struck && A.t >= A.wind) { A.struck = true; B.g.flash?.(.12, B.C.main); } },
    },
    meteors: {
      begin(B, A) { A.wind = .7; A.end = 2.4; A.pose = 'raise'; sfx('skill_fireball', 'fire_boom'); },
      step(B, A) { if (!A.struck && A.t >= A.wind) { A.struck = true; const p = B.g.player, n = [4, 6, 7][B.phase - 1];
        for (let i = 0; i < n; i++) { const a = Math.random() * TAU, d = i ? 2.5 + Math.random() * 5 : 0; B.zone(p.pos.x + Math.sin(a) * d, p.pos.z + Math.cos(a) * d, 2.6, 1.15, 1.15, { delay: i * .22, fall: { mk: meteorBall(B.C.fire, B.C.hot), h: 20 }, fx: (x, z, r) => { B.g.skillFx?.explosion?.(V(x, B.g.world.ground(x, z) + .6, z), r); B.g.shake?.(.25); } }); } } },
    },
    beam: { // the arcane beam: a lane from her that sweeps round (phase 2+: two, back to back)
      begin(B, A) { const g = B.g; A.a = angTo(B.pos, g.player.pos) - .9 * (A.dir = Math.random() < .5 ? 1 : -1); A.wind = 1.0; A.end = A.wind + 2.4; A.pose = 'raise'; A.len = 22; A.w = 2; A.two = B.phase > 1;
        A.teleA = g.proj.lane(B.pos.x, B.pos.z, A.a, A.len, A.w); B.teles.push(A.teleA); if (A.two) { A.teleB = g.proj.lane(B.pos.x, B.pos.z, A.a + Math.PI, A.len, A.w); B.teles.push(A.teleB); } sfx('glyph', 'magic', { vol: 1 }); },
      step(B, A, dt) { const g = B.g, k = clamp01(A.t / A.wind);
        if (A.t < A.wind) { A.teleA.set(k); A.teleB?.set(k); return; }
        const sw = (B.phase === 3 ? 1.25 : 1) * A.dir; A.a += sw * dt; B.facing = A.a;
        for (const [T0, off] of [[A.teleA, 0], [A.teleB, Math.PI]]) { if (!T0) continue; T0.move(B.pos.x, B.pos.z, A.a + off); T0.set(1);
          const a0 = V(B.pos.x, B.pos.y + 1.2, B.pos.z), a1 = V(B.pos.x + Math.sin(A.a + off) * A.len, B.pos.y + 1, B.pos.z + Math.cos(A.a + off) * A.len);
          if (Math.random() < .5) g.skillFx?.bolt?.(a0, a1, { color: B.C.main, width: .22, life: .09, jag: .2, segs: 6 });
          A.tick = (A.tick || 0) - dt; if (A.tick <= 0) this_hit(B, (v) => B.inLane(v, B.pos.x, B.pos.z, A.a + off, A.len, A.w), .55, { tick: true }); }
        if (A.tick <= 0) A.tick = .3;
        if (A.t >= A.end - .05) { A.teleA.kill(); A.teleB?.kill(); } },
    },
    glyphs: {
      begin(B, A) { A.wind = .5; A.end = 1.2; A.pose = 'swing'; A.combo = 2; },
      step(B, A) { if (!A.struck && A.t >= A.wind) { A.struck = true; const p = B.g.player, a0 = Math.random() * TAU, n = B.phase === 1 ? 3 : 4;
        for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, d = i ? 3.4 : 0; B.zone(p.pos.x + Math.sin(a) * d, p.pos.z + Math.cos(a) * d, 2.6, 1.1, 1.0, { delay: i * .4, fx: (x, z, r) => glyphFx(B, x, z, r) }); } } },
    },
    blink: {
      begin(B, A) { const p = B.g.player, a = angTo(p.pos, B.center) + (Math.random() - .5) * 1.6; A.to = B.inArena(p.pos.x + Math.sin(a) * 10, p.pos.z + Math.cos(a) * 10, 2); A.wind = .4; A.end = 1.0; A.pose = null; sfx('magic'); },
      step(B, A) { const gone = A.t > A.wind - .1 && A.t < A.wind + .2; B.rig.root.visible = !gone; if (!A.moved && A.t >= A.wind) { A.moved = true; burst(B); B.pos.x = A.to.x; B.pos.z = A.to.z; B.snapGround(); burst(B); if (B.phase > 1) B.band(A.to.x, A.to.z, 0, 3.2, .6, .8); } },
    },
    timeslow: { // a field that drags her (slow) round where she stands, and a great meteor into its heart
      begin(B, A) { const p = B.g.player; A.at = { x: p.pos.x, z: p.pos.z }; A.wind = .6; A.end = 3.2; A.pose = 'raise'; A.r = 6.5; sfx('glyph', 'magic', { vol: 1 }); B.g.ui?.toast?.(t(L('הזמן נעצר סביבך!', 'Time stops round you!', '¡El tiempo se detiene a tu alrededor!')), 1600); },
      step(B, A, dt) { const g = B.g, p = g.player;
        if (A.t >= A.wind && A.t < 2.6) { if (B.inR(p, A.at.x, A.at.z, A.r)) p.slowBy?.(.55, .35, '#cfe8ff'); A.fxT = (A.fxT || 0) - dt; if (A.fxT <= 0) { A.fxT = .5; g.skillFx?.ring?.({ x: A.at.x, y: g.world.ground(A.at.x, A.at.z) + .1, z: A.at.z }, { r0: A.r, r1: A.r * .2, color: '#cfe8ff', life: .5 }); } }
        if (!A.struck && A.t >= A.wind) { A.struck = true; B.zone(A.at.x, A.at.z, 3.4, 2.0, 2.0, { fall: { mk: meteorBall(B.C.fire, B.C.hot), h: 24 }, fx: (x, z, r) => { g.skillFx?.explosion?.(V(x, g.world.ground(x, z) + .8, z), r * 1.2); g.shake?.(.6); } }); } },
    },
    starfall: { // phase 3: the sky falls in rings, each ring with a gap
      begin(B, A) { A.wind = .8; A.end = 5.4; A.pose = 'raise'; sfx('boss_roar', 'rumble', { vol: .8 }); B.pos.x = B.center.x; B.pos.z = B.center.z; B.snapGround(); },
      step(B, A) { if (!A.struck && A.t >= A.wind) { A.struck = true; const C = B.center, R = B.arenaR;
        const rings = [[0, 4.5], [4.5, 9.5], [9.5, R]];
        rings.forEach(([r0, r1], i) => B.band(C.x, C.z, r0, r1, 1.3, 1.5, { delay: i * 1.05, gap: r0 > 0 ? [Math.random() * TAU, .6] : null }));
        for (let i = 0; i < 3; i++) B.band(C.x, C.z, rings[2 - i][0], rings[2 - i][1], 1.2, 1.3, { delay: 3.2 + i * .5, gap: rings[2 - i][0] > 0 ? [Math.random() * TAU, .7] : null }); } },
    },
  },
};
const this_hit = (B, test, mul, o = {}) => B.hurt(test, mul, { heavy: mul >= 1.2, ...o });
// the bits that fly and land
const spearMesh = (B) => { const r = new THREE.Group(); box(r, .08, 2.2, .08, '#6a4a2a', 0, 1.1, 0); box(r, .16, .4, .05, '#d0a040', 0, -.1, 0); G.scene.add(r); return r; };
const arrowMesh = (B) => { const r = new THREE.Group(); box(r, .05, 1.2, .05, '#6e4a30', 0, .6, 0); box(r, .1, .25, .03, '#e8e0cc', 0, 1.2, 0); G.scene.add(r); return r; };
const appleMesh = (B) => { const m = ball(G.scene, .3, '#e5b43a', 0, -100, 0, 1, { basic: true, noShadow: true }); return m; };
const flaskMesh = (B) => { const m = ball(G.scene, .25, '#8fe05a', 0, -100, 0, 1, { basic: true, noShadow: true }); return m; };
function trap(B, x, z) {
  const g = B.g, m = new THREE.Group(), y = g.world.ground(x, z);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.6, .9, 18), new THREE.MeshBasicMaterial({ color: '#e8eef8', transparent: true, opacity: .85, depthWrite: false, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; m.add(ring);
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, tth = new THREE.Mesh(new THREE.ConeGeometry(.07, .3, 4), new THREE.MeshBasicMaterial({ color: '#c8d0dc' })); tth.position.set(Math.sin(a) * .75, .15, Math.cos(a) * .75); m.add(tth); }
  m.position.set(x, y + .06, z); g.scene.add(m); B.traps.push({ x, z, m, t: 14, arm: .6 });
}
function smoke(B) { B.g.fx.spawn(tmp.set(B.pos.x, B.pos.y + 1, B.pos.z), 30, { colors: ['#2a1a3a', '#5a4a6a', '#b48cff'], speed: 3.5, life: .8, gravity: -1.5, size: .3, spread: 1 }); }
function burst(B) { B.g.fx.spawn(tmp.set(B.pos.x, B.pos.y + 1.4, B.pos.z), 26, { colors: [B.C.main, B.C.hot, '#ffffff'], speed: 4, life: .6, gravity: -1, spread: 1 }); }
function glyphFx(B, x, z, r) { const g = B.g, y = g.world.ground(x, z); g.skillFx?.ring?.({ x, y: y + .1, z }, { r0: r, r1: .2, color: B.C.main, life: .3 }); g.skillFx?.beam?.(V(x, y, z), .6, B.C.main); g.fx.spawn(tmp.set(x, y + .5, z), 18, { colors: [B.C.main, B.C.hot], speed: 5, life: .5, gravity: -3 }); }
function moonFx(B, a) { const g = B.g, C = B.center; g.flash?.(.18, '#cfe8ff'); for (let i = 0; i < 14; i++) { const b = a + (Math.random() - .5) * Math.PI, d = Math.random() * B.arenaR, x = C.x + Math.sin(b) * d, z = C.z + Math.cos(b) * d; g.skillFx?.skyBolt?.(V(x, g.world.ground(x, z), z)); } }
function dashGhosts(B, x, z, a) { for (let s = 0; s < 24; s += 3) { const px = x + Math.sin(a) * s, pz = z + Math.cos(a) * s; B.g.fx.spawn(tmp.set(px, B.g.world.ground(px, pz) + 1, pz), 4, { colors: ['#b48cff', '#2a1a3a'], speed: 2, life: .5, gravity: -1 }); } }

// ------------------------------------------------------------------------------------------- the arena
// the flattest open spot near the master's hall where nothing stands inside r: rings out from the hall's edge. The land and
// the water are known everywhere (terrain.js); the trees and rocks only once their chunk is built, so the best few spots
// by the land are built (world.preload, under the fade) and the first one with no tree or stone in the ring is taken
export function findArena(g, hall, r = ARENA_R) {
  const land = (x, z) => {
    const c = T.heightAt(x, z); if (c < 1.6 || T.waterAt(x, z, c, T.coastDist(x, z)) != null) return null;
    let lo = c, hi = c, bad = 0;
    for (let ring = 1; ring <= 3; ring++) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, d = r * ring / 3, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, h = g.world.ground(px, pz); lo = Math.min(lo, h); hi = Math.max(hi, h); if (T.waterAt(px, pz, h, T.coastDist(px, pz)) != null) bad += 3; }
    return bad > 1 ? null : hi - lo + bad * 2;
  };
  const things = (x, z) => { let n = 0; for (let k = 0; k <= 5; k++) { const d = (r + 1) * k / 5, m = k ? 8 + k * 6 : 1; for (let i = 0; i < m; i++) { const a = i / m * TAU; if (g.world.collide?.blocked?.(x + Math.sin(a) * d, z + Math.cos(a) * d, 1.1)) n++; } } return n; };
  const list = []; const base = (hall.r || 40) * .7 + r;
  for (let d = base; d <= base + 90; d += 10) for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, x = hall.x + Math.sin(a) * d, z = hall.z + Math.cos(a) * d; const v = land(x, z); if (v != null) list.push({ x, z, r, s: v + (d - base) * .04 }); }
  list.sort((a, b) => a.s - b.s);
  let best = null, bn = Infinity;
  for (const c of list.slice(0, 8)) { g.world.preload?.(c.x, c.z); const n = things(c.x, c.z); if (n < bn) { bn = n; best = c; } if (n === 0) break; }
  return best ? { x: best.x, z: best.z, r } : { x: hall.x + base, z: hall.z, r };
}
function makeRing(g, A, col) {
  const root = new THREE.Group(), stone = new THREE.MeshLambertMaterial({ color: '#c8bca4' }), fire = new THREE.MeshBasicMaterial({ color: col }), R = A.r + 1.2;
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * TAU, x = A.x + Math.sin(a) * R, z = A.z + Math.cos(a) * R, gy = g.world.ground(x, z);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(.42, .52, 3.6, 8), stone); c.position.set(x, gy + 1.8, z); root.add(c);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.1, .3, 1.1), stone); cap.position.set(x, gy + 3.75, z); root.add(cap);
    if (i % 2 === 0) { const f = new THREE.Mesh(new THREE.ConeGeometry(.3, .7, 6), fire); f.position.set(x, gy + 4.25, z); root.add(f); }
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(A.r - .35, A.r, 72), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .45, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(A.x, g.world.ground(A.x, A.z) + .12, A.z); root.add(ring);
  g.scene.add(root); return root;
}

// ------------------------------------------------------------------------------------------- install: the duel's run
export function installMasterBoss(g, { ui } = {}) {
  if (g.masterBoss) return g.masterBoss;
  G = g;
  const toast = (x, ms = 4000) => (ui || g.ui)?.toast?.(t(x), ms);
  for (const job of ['warrior', 'archer', 'rogue', 'mage']) for (const path of job === 'mage' ? ['hecate', 'asclepius'] : [null]) {
    const id = 'mb_' + job + (path ? '_' + path : ''), key = keyOf(job, path);
    const def = { name: PEOPLE[key].n, title: LINES.title, hp: BASE.hp, dmg: BASE.dmg, speed: TUNE[job].speed, range: 3, windup: .8, lunge: 0, radius: TUNE[job].radius, recover: 1, color: COLORS[job]?.main || '#b07aff', height: 2.4, hy: 1.3,
      splash: ['#ffffff', '#c8323c', '#e8d9a0'], make: () => PEOPLE[key].make(), animate: () => {}, expMul: 0, heavy: true, noStagger: true, boss: true, aggro: 60, mbJob: job, mbPath: path };
    BOSSES[id] = def; ETYPES[id] = def;
    g.enemyClass = Object.assign(g.enemyClass || {}, { [id]: MasterBoss });
  }
  let F = null; // the duel on now
  const Q = () => g.quests, hallOf = (job) => g.jobPlaces?.ctx?.hall?.(job);
  const npcOf = (key) => g.jobPlaces?.people?.list?.find?.((p) => p.key === key);
  const arenas = {}; // (found once a session: the same ground for every try)
  const arenaOf = (job, path) => { const own = g.masterBossArena?.(job, path); if (own && isFinite(own.x)) return { r: ARENA_R, ...own }; const k = job + (path || ''); if (arenas[k]) return arenas[k]; const h = hallOf(job) || { x: g.player.pos.x, z: g.player.pos.z, r: 40 }; return (arenas[k] = findArena(g, h)); };
  const won = (qid) => !!Q()?.act?.[qid]?.x?.mb;
  const nameOf = (key) => t(PEOPLE[key].n).split(/[,،]/)[0];
  // the master's sex for her lines: the hall NPC has no rig while she keeps her own map (mastervil.js), so her own body is asked once
  const mfC = {}, mfOf = (key) => (mfC[key] ??= femaleRig(npcOf(key)?.rig || (() => { try { return PEOPLE[key].make(); } catch { return null; } })()));
  async function start(job, { path = null, onWin = null, arena = null, hpMul = 1 } = {}) {
    if (F) return F; const p = g.player, H = g.hero; if (!p || !H) return null;
    path = job === 'mage' ? (path || g.jobs?.path || 'hecate') : null;
    const key = keyOf(job, path), qid = questOf(job, path);
    F = { job, path, key, qid, arena: null, onWin, t: 0, state: 'start' };
    for (let i = 0; i < 600 && g.cutscene; i++) await frames(1); // (the talk that asked for it closes first)
    // the master's own map (mastervil.js duelArena, Roy 07.11): in through its entrance first when she is not in there yet
    // (the archer, asked in the village by Iphigenia), the way the game enters its maps (its own fade)
    const own = !arena && g.masterBossArena?.(job, path);
    if (own?.enter && !(await own.enter().catch((e) => { console.warn('masterboss map', e); return false; }))) { F = null; return null; }
    await g.fade?.(1, .45);
    const A = F.arena = arena || arenaOf(job, path); // (under the black: finding it may build the ground round a few spots)
    g.world.preload?.(A.x, A.z);
    const sa = Math.PI, sx = A.x + Math.sin(sa) * (A.r - 4), sz = A.z + Math.cos(sa) * (A.r - 4);
    await g.teleport(sx, sz); p.facing = angTo(p.pos, A);
    for (const e of g.enemies) if (!e.dead && !e.story && !e.boss && Math.hypot(e.pos.x - A.x, e.pos.z - A.z) < A.r + 12) e.dispose?.();
    g.enemies = g.enemies.filter((e) => !e.dead);
    const C = COLORS[job === 'mage' ? (path === 'asclepius' ? 'asclepius' : 'hecate') : job];
    F.ring = makeRing(g, A, C.main);
    const id = 'mb_' + job + (path ? '_' + path : ''), B = new MasterBoss(g, id, A.x, A.z + 3, { level: Math.max(150, H.level), arena: A, key, path, facing: Math.PI, hpMul });
    B.facing = angTo(B.pos, p.pos); g.enemies.push(B); F.boss = B;
    const npc = npcOf(key); if (npc?.rig) { F.npc = npc; npc.rig.root.visible = false; }
    const mrig = A.rig?.(); if (mrig?.root) { F.mrig = mrig; mrig.root.visible = false; } // (the master standing in her own map: the boss is her)
    g.storyFight = true; g.musicAuto = false; try { audio.play('boss', { fade: 1.5 }); } catch { /* */ }
    await g.fade?.(0, .6);
    const intro = job === 'mage' && path === 'asclepius' ? LINES.mage.introA : LINES[job].intro;
    toast(say(intro, { mf: B.mf, pf: pfem(g), n: nameOf(key) }), 6500);
    sfx('boss_roar', 'rumble', { vol: .8 }); g.shake?.(.4);
    F.state = 'intro'; F.t = 0;
    return F;
  }
  function end(why) {
    if (!F) return; const f = F; F = null;
    g.storyFight = false; g.musicAuto = true;
    if (f.boss && !f.boss.gone) { f.boss.dispose(); g.enemies = g.enemies.filter((e) => e !== f.boss); }
    for (const e of [...(f.boss?.adds || [])]) if (!e.dead) e.dispose?.();
    g.enemies = g.enemies.filter((e) => !e.dead);
    f.ring?.removeFromParent(); f.ring?.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose?.(); } });
    if (f.npc?.rig) f.npc.rig.root.visible = true;
    if (f.mrig?.root) f.mrig.root.visible = true;
    g.onMasterDuelEnd?.(f, why);
  }
  async function win(f) {
    const B = f.boss; f.state = 'won';
    const st = Q()?.act?.[f.qid]; if (st) { (st.x ||= {}).mb = 1; g.autosave?.(); }
    toast(say(LINES.win, { mf: B.mf, pf: pfem(g), n: nameOf(f.key) }), 3500); sfx('quest_done');
    await frames(90);
    try { await g.S?.say?.(f.key, say(LINES[f.job].defeat, { mf: B.mf, pf: pfem(g), n: nameOf(f.key) })); } catch { /* */ }
    end('won');
    if (f.arena?.back) await f.arena.leave?.(); // (the archer: out again to Iphigenia's village, who asked for it)
    if (f.onWin) await f.onWin();
  }
  g.updaters.push({ fn: (dt) => {
    if (!F || F.state === 'start') return;
    const f = F, p = g.player, B = f.boss, A = f.arena; f.t += dt;
    if (f.state === 'intro') { if (f.t > 1.6) { B.frozen = false; f.state = 'fight'; } return; }
    if (f.state !== 'fight') return;
    if (B.dead) { win(f); return; }
    if (p.dead) { f.state = 'lost'; toast(say(LINES.lose, { pf: pfem(g), n: nameOf(f.key) }), 6000); end('lost'); g.storyFight = false; return; }
    const d = Math.hypot(p.pos.x - A.x, p.pos.z - A.z);
    if (d > A.r + 25) { f.state = 'lost'; toast(say(LINES.left, { pf: pfem(g), n: nameOf(f.key) }), 6000); end('left'); return; } // (a teleport or a fall out of it)
    if (d > A.r - .5) { const k = (A.r - .5) / d; p.pos.x = A.x + (p.pos.x - A.x) * k; p.pos.z = A.z + (p.pos.z - A.z) * k; p.snapGround?.(); }
    for (const e of g.enemies) if (!e.dead && !e.story && e !== B && !e.boss && Math.hypot(e.pos.x - A.x, e.pos.z - A.z) < A.r + 6) e.dispose?.();
    g.fightAt = g.time;
  } });
  // frame-based waits (the game's own frames)
  const waiters = []; g.updaters.push({ fn: () => { for (let i = waiters.length - 1; i >= 0; i--) if (--waiters[i].n <= 0) { waiters[i].r(); waiters.splice(i, 1); } } });
  const frames = (n) => new Promise((r) => waiters.push({ n, r }));

  // ---- the gate: the last step's option asks for the duel first; run() is the step as it was (the master raises her)
  async function gate({ job, path = null, sayKey = null }, run) {
    const qid = questOf(job, path);
    if (won(qid) || !Q()?.act?.[qid]) return run();
    const key = keyOf(job, path), mf = mfOf(key);
    const intro = job === 'mage' && path === 'asclepius' ? LINES.mage.introA : LINES[job].intro;
    try { await g.S?.say?.(key, say(intro, { mf, pf: pfem(g), n: nameOf(key) })); } catch { /* */ }
    let c = 0; try { c = await g.S?.choose?.(sayKey || key, say(LINES.ask, { pf: pfem(g) }), [say(LINES.fight), say(LINES.later)]); } catch { /* */ }
    if (c !== 0) return null;
    setTimeout(() => start(job, { path, onWin: run }), 0); // (after the talk closes)
    return 'duel';
  }
  // ---- dev: ?masterboss=warrior|archer|rogue|mage[&mbpath=asclepius][&mblvl=155]: a job-3 character of that path, the quest on its
  // last step, the duel at once
  async function prep(job, { path = null, lvl = 155 } = {}) {
    path = job === 'mage' ? (path === 'asclepius' ? 'asclepius' : 'hecate') : null;
    for (let i = 0; i < 6000 && !(g.state === 'play' && g.jobs && g.quests && g.jobPlaces && g.onlineStats && g.player?.rig && !g.cutscene); i++) await frames(5);
    const { devServer } = await import('../jobsdev.js'), { JOB_STATS, pointsTotal, TIER_LEVEL } = await import('../balance.js'), { JOB_SKILLS } = await import('../jobskills.js');
    const J0 = JOB_STATS[job], pts = pointsTotal(lvl), alloc = { [J0.primary]: Math.round(pts * .78), [J0.secondary]: Math.round(pts * .17) };
    const dv = devServer(g, { level: lvl, exp: 0, alloc, jobs: { [job]: { level: lvl, exp: 0, tier: 3, path, alloc, frac: 0 } }, active: job, lethe: 1 });
    g.onlineStats.useClient(dv); await g.onlineStats.bind('local'); const H = g.hero; H.level = lvl; H.exp = 0; H.clamp?.(); g.jobs.refresh?.();
    // the skills of tiers 1-3 of the path (and its job-3 ultimate), the first on the bar
    const ids = Object.entries(JOB_SKILLS).filter(([id, s]) => s.job === job && s.exists && (s.tier || 1) <= 3 && (!s.path || s.path === path) && !s.needs).map(([id]) => id);
    for (const id of ids) if (!H.skills.includes(id)) H.skills.push(id);
    const ult = ids.filter((id) => JOB_SKILLS[id].ult).pop(), bar = ids.filter((id) => !JOB_SKILLS[id].ult).slice(-5);
    H.slots = [...bar, null, null, null, null, null].slice(0, 6); if (ult) { H.ult = ult; H.setUlt?.(ult); }
    await gearUp(g, job, lvl);
    H.hp = H.maxHp; H.mp = H.maxMp; g.jobT1?.refresh?.(true); g.syncHud?.(true);
    const qid = questOf(job, path), Qs = g.quests; if (!Qs.act[qid]) Qs.begin(qid, PEOPLE[keyOf(job, path)].n);
    const q = Qs.act[qid] && (await import('../../quests.js')).QUESTS.find?.((x) => x.id === qid);
    for (let i = 0; i < 12 && Qs.extStep(qid) !== 'back'; i++) Qs.advance(q || { id: qid });
    return { qid, path };
  }
  async function dev(job, o = {}) {
    const { qid, path } = await prep(job, o);
    return start(job, { path, onWin: async () => { g.quests.advanceExt(qid, 'back'); await g.jobs.chiron.advance(null); } });
  }
  const api = g.masterBoss = { start, end, gate, dev, prep, won, arenaOf, questOf, keyOf, LINES, TUNE, PHASE_AT,
    get fight() { return F; }, state: () => F && { job: F.job, path: F.path, state: F.state, phase: F.boss?.phase, hp: F.boss?.hp, maxHp: F.boss?.maxHp, act: F.boss?.act?.kind || null, arena: F.arena } };
  const q = new URLSearchParams(location.search), want = q.get('masterboss');
  if (want && ['warrior', 'archer', 'rogue', 'mage'].includes(want)) dev(want, { path: q.get('mbpath'), lvl: +(q.get('mblvl') || 155) }).catch((e) => console.warn('masterboss dev', e));
  return api;
}
// on-level gear for the dev start and the tests: the path's weapon (and off hand) and a whole armour set, from the catalog's
// own bases at her level (what a character of that level wears from the shops and drops)
const STYLE = { warrior: ['spear2', 'sword1'], archer: ['bow'], rogue: ['dagger', 'dual'], mage: ['staff', 'wand'] };
export async function gearUp(g, job, lvl) {
  const C = await import('../../catalog.js'), H = g.hero, p = g.player, out = { weapon: null, armour: [] };
  const fits = (b) => b.lvl <= lvl && b.max >= lvl;
  const ids = C.BASE_IDS.filter((id) => fits(C.BASES[id]));
  const cats = STYLE[job] || [];
  let wid = null; for (const c of cats) { wid = ids.find((id) => C.BASES[id].cat === c || C.CATS[C.BASES[id].cat]?.style === c); if (wid) break; }
  if (wid) { const id = C.makeId(wid, lvl); C.resolve(id); if (!H.weapons.includes(id)) H.weapons.push(id); p.equip?.(id); out.weapon = id; }
  for (const slot of ['helmet', 'body', 'boots', 'gloves', 'legs']) {
    const b = ids.find((id) => C.BASES[id].cat === slot || C.BASES[id].slot === slot); if (!b) continue;
    const id = C.makeId(b, lvl); C.resolve(id); if (!H.gearOwned.includes(id)) H.gearOwned.push(id); try { H.wear(id); out.armour.push(id); } catch { /* */ }
  }
  // the off hand the weapon takes (a warrior's shield, an archer's arrows, a wand's focus): without arrows a bow is only a club
  const offs = job === 'warrior' ? ['shield'] : (C.CATS[C.BASES[wid]?.cat]?.offs || []);
  for (const oc of offs) { const s = ids.find((id) => C.BASES[id].cat === oc); if (!s) continue; const id = C.makeId(s, lvl); C.resolve(id); if (!H.gearOwned.includes(id)) H.gearOwned.push(id); try { H.wear(id); out.off = id; } catch { /* */ } break; }
  p.wearGear?.(); return out;
}
