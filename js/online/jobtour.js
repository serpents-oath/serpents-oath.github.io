// BETA ONLINE JOBS (Roy 3.11): "At level 1, with the village's people, all the job NPCs already stand together in a nice temple;
// you walk to each, he tells you about the job and shows a small video of it with its skills. No choosing yet, only for the
// SHOW. At level 10 you go and choose." ONLINE ONLY: jobplaces.js installs it (nothing of it exists in the campaign).
//   the temple   the Temple of the Four Paths, an open round colonnade just outside Elaia (the flattest dry spot ~130 m from its
//                square), its front toward the town: steps, 14 columns and an architrave, a flame of four colours on the altar
//                (one a job), four banners with their emblems, the four masters on their daises (the same four as the halls:
//                Hippolyta, Atalanta, Autolycus, Damnameneus (keys kallimachos .. circe), made again as tour_<job> so the halls' own people stay where they are)
//   the talk     from level 1: the master tells of his job (3 short lines), then "see the skills": a small looping reel in a
//                window (canvas 2D, no files): the job's first-tier skills one after the other, each with its own icon, name,
//                words, level and a little act of its effect (a cut, a thrust, a shot, a bolt, a ring...) in the skill's colour
//   no effect    no choosing, no stats, no quest: the visits are kept in g.flags.jp.tour, and once all four masters were
//                seen a small line says the choice waits at level 10 (Chiron, the masters' halls: jobplaces.js)
import * as THREE from '../three.module.min.js';
import * as T from '../terrain.js';
import { L } from '../text.js';
import { t, UI } from '../i18n.js';
import { audio } from '../audio.js';
import { box, cyl, tcyl, ball, cone } from '../models.js';
import { SKILLS, iconFor } from '../weapons.js';
import { PEOPLE } from './jobcast.js';
import { addAnchor } from './levels.js';
import { T1 } from './jobt1data.js';
import { JOB_SKILLS } from './jobskills.js';
import * as PR from '../props.js';

const TAU = Math.PI * 2, PI = Math.PI;
const sfx = (n, o) => { try { audio.sfxPlay(n, o); } catch { /* audio not started */ } };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const TOUR_JOBS = ['warrior', 'archer', 'rogue', 'mage'];
export const TOUR = { id: 'jobtour', pad: 16, r: 34, clear: 26, name: L('מקדש ארבע הדרכים', 'Temple of the Four Paths', 'Templo de los Cuatro Caminos'), sub: L('המדריכים של כל הדרכים, ביחד', 'The masters of every path, together', 'Los maestros de cada camino, juntos'), mk: 'jobtour' };
const COLOR = { warrior: '#9e1b1b', archer: '#3f6b3a', rogue: '#6a4a8a', mage: '#7a4ad8' };
const FIRE = { warrior: ['#ff3a1a', '#ff8a2e', '#fff2a8'], archer: ['#2fe060', '#a8ffb0', '#ffffff'], rogue: ['#a85cff', '#d8a8ff', '#ffffff'], mage: ['#3a98ff', '#a8e0ff', '#ffffff'] };
const RING = 6.3, COLR = 9.4, FACE = [-54, -18, 18, 54].map((a) => (180 + a) * PI / 180); // the masters' circle, the columns', their angles from the front (+z local)

// ------------------------------------------------------------------------------------------- the words
const TELL = {
  warrior: [
    L('נפלתי בשדה מרתון, כשהבאתי את האמזונות שלי לאטיקה, ומעולם לא עזבתי אותו. לוחם עומד מקדימה, כדי שהאחרים יוכלו לעמוד מאחוריו.', "I fell on the plain of Marathon, when I brought my Amazons into Attica, and never left it. A warrior stands in front, so that the others can stand behind.", 'Caí en la llanura de Maratón, cuando traje a mis amazonas al Ática, y nunca me fui. El guerrero se planta delante, para que los demás puedan plantarse detrás.'),
    L('חנית, חרב, גרזן ומגן. הכוח מכה, והאומץ מחזיק. כשהקו מתכופף, אני במקום שבו הוא מתכופף.', 'Spear, sword, axe and shield. Strength strikes, courage holds. When the line bends, I am where it bends.', 'Lanza, espada, hacha y escudo. La fuerza golpea, el valor aguanta. Cuando la línea se dobla, yo estoy donde se dobla.'),
    L('הסתכלי. כך נראה הדף הראשון של ההופליט.', "Watch. This is the first page of the Hoplite.", 'Mira. Esta es la primera página del hoplita.'),
  ],
  archer: [
    L('אף אחד לא עוקף אותי בריצה, ושום דבר לא בורח מהחץ שלי. קשתית מנצחת בקרב עוד לפני שהוא מתחיל.', 'Nobody outruns me, and nothing outruns my arrow. An archer wins the fight before it begins.', 'Nadie me alcanza corriendo, y nada escapa a mi flecha. Una arquera gana la pelea antes de que empiece.'),
    L('זריזות ועין חדה: DEX מכוון ו־STR מותח. מסמנים את החשוב באמת, ומדללים את העדר מרחוק.', 'Quickness and a sharp eye: DEX aims, STR draws. Mark the one that matters, then thin the herd from afar.', 'Rapidez y buen ojo: la DES apunta, la FUE tensa. Marca al que importa y aclara la manada desde lejos.'),
    L('הסתכלי על הצייד.', 'Watch the Hunter.', 'Mira a la cazadora.'),
  ],
  rogue: [
    L('מצאת את המשפחה עוד לפני שנגנבת. זה מבטיח.', 'You found the family before you were even robbed. That is promising.', 'Has encontrado a la familia antes de que te roben. Prometedor.'),
    L('מזל וידיים מהירות: LUK מכה ומתחמק, DEX מחזיק את הלהב. נוכלת אף פעם לא נמצאת איפה שהמכה נוחתת.', 'Luck and quick hands: LUK strikes and dodges, DEX holds the blade. A rogue is never where the blow lands.', 'Suerte y manos rápidas: la SUE golpea y esquiva, la DES empuña la hoja. Una pícara nunca está donde cae el golpe.'),
    L('תסתכלי על הידיים שלי. או לא, ותשמרי על הארנק.', 'Keep your eyes on my hands. Or do not, and keep your purse.', 'Mira mis manos. O no, y cuida tu bolsa.'),
  ],
  mage: [
    L('להקטה שלוש דרכים ושלושה פנים. אשפית לא מנפנפת על העולם: היא מבקשת ממנו להשתנות.', 'Hecate keeps three roads and three faces. A mage does not swing at the world: she asks it to change.', 'Hécate guarda tres caminos y tres rostros. Una maga no golpea al mundo: le pide que cambie.'),
    L('תבונה ומזל: INT מעצב את הכישוף ו־LUK מעקם את הסיכויים. אש, קרח וברק, ובהמשך גם דרכו של אסקלפיוס המרפא.', 'Wisdom and luck: INT shapes the spell, LUK bends the odds. Fire, frost and lightning, and later the healer\'s way of Asclepius.', 'Sabiduría y suerte: la INT da forma al hechizo, la SUE tuerce las probabilidades. Fuego, escarcha y rayo, y más tarde el camino sanador de Asclepio.'),
    L('הסתכלי על המילים הראשונות של האומנות.', 'Watch the first words of the craft.', 'Mira las primeras palabras del arte.'),
  ],
};
const BYE = L('וזה רק הדף הראשון. ברמה 10 תבואי להיכל שלי ותבחרי מי שתהיי. עד אז, תסתכלי גם אצל האחרים.', 'And that is only the first page. At level 10 come to my hall and choose what you will become. Until then, look at the others too.', 'Y eso es solo la primera página. A nivel 10 ven a mi sala y elige en qué te convertirás. Hasta entonces, mira también a los demás.');
const TX = {
  ask: L('מה תרצי?', 'What would you like?', '¿Qué deseas?'),
  see: L('לראות את הסקילים', 'See the skills', 'Ver las habilidades'),
  bye: L('להתראות', 'Goodbye', 'Hasta luego'),
  again: L('לראות שוב', 'See them again', 'Verlos otra vez'),
  sub: L('הצצה לדף הראשון. רק להצגה: אין צורך לבחור עכשיו.', 'A glimpse of the first page. Just a show: no need to choose now.', 'Un vistazo a la primera página. Solo una muestra: no hay que elegir ahora.'),
  foot: L('הבחירה, בהיכל של המדריך, ברמה 10.', "The choice is made at the master's hall, at level 10.", 'La elección se hace en la sala del maestro, a nivel 10.'),
  lvl: L('רמת מקצוע', 'Job level', 'Nivel de clase'),
  close: L('סגירה', 'Close', 'Cerrar'),
  all: L('פגשת את ארבעת המדריכים. ברמה 10 תבחרי דרך, בהיכל של זה שתבחרי.', 'You have met all four masters. At level 10 you choose your path, at the hall of the one you pick.', 'Has conocido a los cuatro maestros. A nivel 10 eliges camino, en la sala del que elijas.'),
  pad: L('מקדש ארבע הדרכים', 'Temple of the Four Paths', 'Templo de los Cuatro Caminos'),
};
// the masters of the temple: the halls' four, made again under their own keys (the halls' people stay in their halls)
for (const [job, src] of [['warrior', 'kallimachos'], ['archer', 'atalanta'], ['rogue', 'autolycus'], ['mage', 'circe']]) PEOPLE['tour_' + job] = { ...PEOPLE[src], role: 'tour_master', job, shifts: false };

// ------------------------------------------------------------------------------------------- the site
const flat = (x, z, r) => { const c = T.heightAt(x, z); let lo = c, hi = c; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, h = T.heightAt(x + Math.cos(a) * r, z + Math.sin(a) * r); lo = Math.min(lo, h); hi = Math.max(hi, h); } return hi - lo; };
// the flattest dry spot ~130 m from Elaia's square (siteSpot: jobplaces.js), before the land streams in
export function installTourSite(g, siteSpot) {
  const W = g.world, E = T.PLACES.elaia; if (!E) return null;
  let best = null, bs = Infinity;
  for (let k = 0; k < 16; k++) {
    const a = k / 16 * TAU, s = siteSpot({ x: E.x + Math.cos(a) * 130, z: E.z + Math.sin(a) * 130, pad: TOUR.pad });
    const d = Math.hypot(s.x - E.x, s.z - E.z); if (d < 105 || d > 190) continue;
    const sc = flat(s.x, s.z, TOUR.pad * .8) + Math.abs(d - 130) * .02; if (sc < bs) { bs = sc; best = s; }
  }
  const s = best || siteSpot({ x: E.x + 130, z: E.z, pad: TOUR.pad });
  TOUR.x = s.x; TOUR.z = s.z; TOUR.y = Math.max(1.6, T.heightAt(s.x, s.z));
  TOUR.ry = Math.atan2(E.x - s.x, E.z - s.z); // the front looks at Elaia
  T.addFlat(TOUR.x, TOUR.z, TOUR.pad, 16, TOUR.y);
  W.chunks.reserve(TOUR.x, TOUR.z, TOUR.clear);
  g.claims.push({ x: TOUR.x, z: TOUR.z, r: TOUR.clear + 6 });
  TOUR.place = { id: TOUR.id, u: TOUR.x / T.HALF, v: TOUR.z / T.HALF, x: TOUR.x, z: TOUR.z, kind: 'landmark', r: TOUR.r, name: TOUR.name, sub: TOUR.sub, mk: TOUR.mk };
  T.PLACES[TOUR.id] ||= TOUR.place;
  addAnchor(TOUR.id, 4); // (Elaia's own level: the place does not change the area's levels)
  UI.mk[TOUR.mk] ||= TOUR.name;
  return TOUR;
}
const C0 = () => Math.cos(TOUR.ry), S0 = () => Math.sin(TOUR.ry);
export const toWorld = (lx, lz) => ({ x: TOUR.x + lx * C0() + lz * S0(), z: TOUR.z - lx * S0() + lz * C0() });
// where the four masters stand (the circle behind the altar), in order
export const masterSpot = (job) => { const a = FACE[TOUR_JOBS.indexOf(job)]; return toWorld(Math.sin(a) * RING, Math.cos(a) * RING); };

// ------------------------------------------------------------------------------------------- the temple
export function buildTemple(g) {
  const root = new THREE.Group(), stat = new THREE.Group(), dyn = new THREE.Group(); root.name = 'jobtour'; root.add(stat); root.add(dyn);
  const tp = new THREE.Group(); tp.position.set(TOUR.x, TOUR.y, TOUR.z); tp.rotation.y = TOUR.ry; stat.add(tp);
  const cols = [], lamps = [], fires = [], R = PR.rng(31);
  const M1 = '#e8e2d2', M2 = '#ddd5c0', M3 = '#cfc6ae', GOLD = '#d9a83a', Y0 = .75;
  // the steps and the floor: three marble rings, a gold ring, the daises
  cyl(tp, 12.4, .25, M3, 0, .125, 0, 28); cyl(tp, 11.6, .25, M2, 0, .375, 0, 28); cyl(tp, 10.8, .25, M1, 0, .625, 0, 28);
  cyl(tp, 7.6, .03, GOLD, 0, Y0 + .015, 0, 28); cyl(tp, 7.3, .04, '#efe9da', 0, Y0 + .02, 0, 28);
  box(tp, 6, .25, 1.4, M2, 0, .125, 12.9); box(tp, 5, .25, 1.2, M1, 0, .375, 12.3); // the way in
  // the columns: a ring of 14 with the entrance left open, and the architrave over them
  for (let i = 0; i < 14; i++) {
    const a = (i + .5) / 14 * TAU, x = Math.sin(a) * COLR, z = Math.cos(a) * COLR;
    if (Math.abs(Math.atan2(x, z)) < .26) continue; // (the two beside the front are the gap)
    box(tp, 1.1, .3, 1.1, M3, x, Y0 + .15, z); tcyl(tp, .34, .42, 4.4, M1, x, Y0 + 2.5, z, 10); box(tp, 1.15, .3, 1.15, M2, x, Y0 + 4.85, z);
    const w = toWorld(x, z); cols.push({ type: 'circle', x: w.x, z: w.z, r: .55 });
  }
  const all = []; for (let i = 0; i < 14; i++) { const a = (i + .5) / 14 * TAU; all.push([Math.sin(a) * COLR, Math.cos(a) * COLR]); }
  for (let i = 0; i < 14; i++) {
    const [x0, z0] = all[i], [x1, z1] = all[(i + 1) % 14], mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, len = Math.hypot(x1 - x0, z1 - z0) + .5, ang = Math.atan2(x1 - x0, z1 - z0);
    const b = box(tp, .95, .5, len, M1, mx, Y0 + 5.25, mz); b.rotation.y = ang;
    const c = box(tp, 1.1, .14, len + .1, M2, mx, Y0 + 5.6, mz); c.rotation.y = ang;
    const gd = box(tp, .12, .1, len, GOLD, mx + Math.sin(ang + PI / 2) * .53, Y0 + 5.3, mz + Math.cos(ang + PI / 2) * .53); gd.rotation.y = ang;
    if (i % 2 === 0) { const a = cone(tp, .26, .6, GOLD, mx * 1.04, Y0 + 5.95, mz * 1.04, 4); a.rotation.y = ang; } // (acroteria)
  }
  // the banners and emblems of the four paths, the daises, the masters' fires
  TOUR_JOBS.forEach((job, i) => {
    const a = FACE[i], sx = Math.sin(a), cz = Math.cos(a), col = COLOR[job];
    const bn = new THREE.Group(); bn.position.set(sx * (COLR - .6), Y0 + 3.3, cz * (COLR - .6)); bn.rotation.y = a; tp.add(bn);
    box(bn, 2.3, 3.0, .08, col, 0, 0, 0); box(bn, 2.4, .14, .12, GOLD, 0, 1.5, 0); box(bn, 2.4, .14, .12, GOLD, 0, -1.5, 0);
    for (let k = 0; k < 6; k++) box(bn, .08, .35, .05, GOLD, -1.0 + k * .4, -1.75, 0);
    emblem(bn, job);
    cyl(tp, 1.4, .05, GOLD, sx * RING, Y0 + .03, cz * RING, 16); cyl(tp, 1.25, .08, col, sx * RING, Y0 + .06, cz * RING, 16);
  });
  // the altar: a drum of marble with a bowl of four flames, one a path's
  const al = new THREE.Group(); al.position.set(0, Y0, 0); tp.add(al);
  cyl(al, 1.5, .5, M3, 0, .25, 0, 16); cyl(al, 1.1, .6, M1, 0, .8, 0, 16); tcyl(al, 1.35, .8, .5, GOLD, 0, 1.35, 0, 16); cyl(al, 1.25, .04, '#2a1a10', 0, 1.62, 0, 16);
  const wa = toWorld(0, 0); cols.push({ type: 'circle', x: wa.x, z: wa.z, r: 1.6 });
  const fire = (par, x, y, z, s, C, lamp) => {
    const f = new THREE.Group(); f.position.set(x, y, z); par.add(f);
    const a = cone(f, .16 * s, .5 * s, C[0], 0, .25 * s, 0, 6, { basic: true, noShadow: true }), b = cone(f, .1 * s, .36 * s, C[1], .02 * s, .2 * s, 0, 5, { basic: true, noShadow: true }), c = cone(f, .05 * s, .22 * s, C[2], 0, .14 * s, 0, 4, { basic: true, noShadow: true });
    fires.push({ a, b, c, ph: R() * 9 });
    if (lamp) { const w = toWorld(x + (par.position?.x || 0), z + (par.position?.z || 0)); lamps.push({ x: w.x, y: TOUR.y + y + (par.position?.y || 0) + .5, z: w.z, color: lamp, r: 15, i: 2.4, flicker: true }); }
  };
  dyn.position.set(TOUR.x, TOUR.y, TOUR.z); dyn.rotation.y = TOUR.ry;
  const da = new THREE.Group(); da.position.set(0, Y0, 0); dyn.add(da);
  TOUR_JOBS.forEach((job, i) => { const a = i / 4 * TAU + .4; fire(da, Math.cos(a) * .55, 1.66, Math.sin(a) * .55, 1.2, FIRE[job], i === 0 ? '#ffc880' : null); });
  // the two braziers of the way in, the cypresses outside, laurels
  for (const sx of [-1, 1]) {
    const bz = new THREE.Group(); bz.position.set(sx * 3.6, Y0 + .12, 11.2); dyn.add(bz);
    for (let k = 0; k < 3; k++) { const a = k / 3 * TAU, l = tcyl(bz, .03, .03, 1.2, '#3a3640', Math.cos(a) * .2, .6, Math.sin(a) * .2, 4); l.rotation.z = Math.cos(a) * .15; l.rotation.x = Math.sin(a) * .15; }
    cyl(bz, .3, .12, '#4a4650', 0, 1.2, 0, 10); fire(bz, 0, 1.26, 0, 1.1, ['#ff6a1a', '#ffb02e', '#fff2a8'], '#ff9a4a');
  }
  for (const [ang, d, h] of [[-.55, 15.5, 7], [.55, 15.5, 7.4], [2.3, 15.8, 6.4], [-2.3, 15.8, 6.8], [PI, 16.2, 7.6], [1.2, 16, 5.6], [-1.2, 16, 5.8]]) {
    const x = Math.sin(ang) * d, z = Math.cos(ang) * d, gy = g.world.ground(toWorld(x, z).x, toWorld(x, z).z) - TOUR.y;
    tcyl(tp, .1, .16, 1.2, '#4a3220', x, gy + .6, z, 5); cone(tp, 1.0, h, '#2f5a36', x, gy + 1.1 + h / 2, z, 7); cone(tp, .7, h * .6, '#3c6e42', x + .08, gy + 1.6 + h * .4, z, 7);
  }
  PR.bake(stat, { keepGeo: true });
  let tt = 0;
  return {
    root, colliders: cols, lamps,
    update: (dt) => { tt += dt; for (const f of fires) { const k = Math.sin(tt * 13 + f.ph) * .12 + Math.sin(tt * 7.3 + f.ph * 2) * .08; f.a.scale.set(1 + k, 1 + k * 1.6, 1 + k); f.b.scale.set(1 - k, 1 + k, 1 - k); f.c.rotation.y = tt * 3; } },
    dispose: () => {},
  };
}
// the emblem of each path on its banner: a shield (warrior), a bow (archer), crossed daggers (rogue), a crescent and a star (mage)
function emblem(bn, job) {
  const G = '#e8c25a', z = -.09;
  if (job === 'warrior') { const s = cyl(bn, .75, .06, G, 0, .2, z, 16); s.rotation.x = PI / 2; const s2 = cyl(bn, .58, .08, COLOR.warrior, 0, .2, z - .02, 16); s2.rotation.x = PI / 2; const b = ball(bn, .16, G, 0, .2, z - .08, 1); b.scale.z = .5; }
  else if (job === 'archer') { const m = new THREE.Mesh(new THREE.TorusGeometry(.8, .06, 5, 18, PI), new THREE.MeshToonMaterial({ color: G })); m.position.set(0, .2, z); m.rotation.z = -PI / 2; bn.add(m); box(bn, .03, 1.6, .03, '#efe6d6', .02, .2, z); box(bn, .04, 1.5, .04, '#c8a878', -.8, .2, z - .04).rotation.z = 0; }
  else if (job === 'rogue') { for (const sx of [-1, 1]) { const d = new THREE.Group(); d.position.set(0, .2, z); d.rotation.z = sx * .7; bn.add(d); box(d, .1, 1.5, .04, '#d8dce4', 0, .1, 0); box(d, .4, .1, .06, G, 0, -.55, 0); } }
  else { const m = new THREE.Mesh(new THREE.TorusGeometry(.7, .09, 6, 20, PI * 1.35), new THREE.MeshToonMaterial({ color: '#e0d8ff' })); m.position.set(-.1, .2, z); m.rotation.z = PI * .8; bn.add(m); ball(bn, .17, '#fff6c8', .35, .35, z - .04, 1); }
}

// ------------------------------------------------------------------------------------------- the talk
export async function tourTalk(g, ui, p) {
  const S = g.S, job = p.def.job, key = p.key, F = (g.flags.jp ||= {}), seen = (F.tour ||= {});
  const first = !seen[job];
  if (first) await S.talk(TELL[job].map((l) => [key, l]));
  else await S.say(key, TELL[job][2]);
  seen[job] = 1;
  const c = await S.choose(key, TX.ask, [seen[job + '_shown'] ? TX.again : TX.see, TX.bye]);
  if (c === 0) { await showSkills(g, ui, job); seen[job + '_shown'] = 1; await S.say(key, BYE); }
  if (TOUR_JOBS.every((j) => seen[j]) && !seen.all) { seen.all = 1; ui?.toast?.(t(TX.all), 7000); }
  g.autosave?.();
}

// ------------------------------------------------------------------------------------------- the reel
let styled = false;
function addStyle() {
  if (styled) return; styled = true;
  const s = document.createElement('style'); s.id = 'jobtour-css';
  s.textContent = `
#jobtour .frame { width: min(600px, calc(100vw - 24px)); max-height: calc(100vh - 24px); overflow: auto; direction: ltr; text-align: start; }
#jobtour h2 { margin: 0; font: 700 22px/1.1 var(--font-title); color: var(--gold); letter-spacing: .03em; text-shadow: 0 2px 0 #000; }
#jobtour .sub { margin: 2px 0 8px; font: 500 13px/1.3 var(--font-body); color: var(--parch-3); }
#jobtour canvas { display: block; width: 100%; height: auto; aspect-ratio: 2 / 1; border-radius: 10px; box-shadow: 0 0 0 2px #150c11, 0 0 0 4px rgba(226, 173, 72, .55); background: #1a1226; }
#jobtour .cap { display: flex; gap: 10px; align-items: flex-start; margin-top: 10px; min-height: 76px; }
#jobtour .cap img { flex: none; width: 56px; height: 56px; image-rendering: pixelated; }
#jobtour .cap .tx { flex: 1; min-width: 0; }
#jobtour .cap b { display: block; font: 700 16px/1.2 var(--font-body); color: var(--parch-hi); }
#jobtour .cap small { display: block; margin: 2px 0; font: 600 12px/1.2 var(--font-body); color: var(--gold); }
#jobtour .cap p { margin: 2px 0 0; font: 500 13px/1.4 var(--font-body); color: var(--parch-hi); display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
#jobtour .strip { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; justify-content: center; }
#jobtour .strip button { width: 44px; height: 44px; padding: 2px; border: 0; border-radius: 8px; background: rgba(0, 0, 0, .3); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .3); cursor: pointer; }
#jobtour .strip button img { width: 100%; height: 100%; image-rendering: pixelated; }
#jobtour .strip button.on { box-shadow: inset 0 0 0 2px var(--gold), 0 0 10px rgba(246, 214, 122, .5); }
#jobtour .strip button:focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }
#jobtour .foot { margin: 10px 0 0; font: 500 12px/1.3 var(--font-body); color: var(--parch-3); text-align: center; }
#jobtour .row { display: flex; gap: 10px; justify-content: center; margin-top: 10px; }
`;
  document.head.appendChild(s);
}

// which act a skill gets: from its numbers (jobt1data.js T1: shape, cost, damage 0 = a buff) and its record (tgt, tags, arrow)
export function kindOf(id, job) {
  const T = T1[id] || {}, S = SKILLS[id] || {}, tags = S.tags || [], shape = T.shape;
  if (id === 'heal') return 'heal';
  if (id === 'mag_blink') return 'blink';
  if (id === 'dash' && T.beu) return 'dash'; // (Roy 09.11: Hermes' Stride is a speed blessing now: T1.dash.beu is 0, so it plays as a buff)
  if (id === 'leap') return 'leap';
  if (S.tgt === 'mark' || tags.includes('mark')) return 'mark';
  if (!T.beu || S.tgt === 'self') return 'buff';
  if ((job === 'archer' || S.arrow || T.needs === 'bow') && shape === 'multi' && tags.includes('ricochet')) return 'ricochet'; // (Roy 05.11: Ricochet Arrow)
  if (job === 'archer' || S.arrow || T.needs === 'bow') return shape === 'line' ? 'pierceArrow' : shape === 'cone' ? 'volley' : shape === 'aoe' ? 'rain' : 'arrow';
  if (job === 'mage' || T.needs === 'magic') return shape === 'cone' ? 'fan' : shape === 'multi' ? 'chain' : shape === 'aoe' ? 'quake' : 'orb';
  if (job === 'rogue' && shape === 'aoe') return 'cloud';
  return shape === 'line' ? 'thrust' : shape === 'cone' ? 'sweep' : shape === 'aoe' ? 'quake' : 'slash';
}
export const reelOf = (job) => Object.keys(T1).filter((id) => T1[id].job === job && T1[id].lvl < 40).sort((a, b) => T1[a].lvl - T1[b].lvl);

const GY = 188, HX = 92, TX_ = [300, 352, 404];
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), seg = (u, a, b) => cl((u - a) / (b - a)), eo = (x) => 1 - (1 - x) * (1 - x), eio = (x) => (x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
const rgba = (hex, a) => { const n = parseInt(String(hex).replace('#', '').padStart(6, '0').slice(0, 6), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };

// one frame of the act `kind` at u (0..1), in the colour col; returns true once a blow has landed (for the sound)
export function drawAct(c, W, H, kind, u, col, job, id = '') {
  c.clearRect(0, 0, W, H);
  // the stage: dusk sky, far hills, the temple's floor
  const sky = c.createLinearGradient(0, 0, 0, GY); sky.addColorStop(0, '#1b1530'); sky.addColorStop(.7, rgba(COLOR[job], .55)); sky.addColorStop(1, '#e8a860'); c.fillStyle = sky; c.fillRect(0, 0, W, GY);
  c.fillStyle = 'rgba(20,14,30,.55)'; c.beginPath(); c.moveTo(0, GY - 30); for (let x = 0; x <= W; x += 40) c.lineTo(x, GY - 38 - Math.sin(x * .021) * 16 - Math.cos(x * .047) * 8); c.lineTo(W, GY); c.lineTo(0, GY); c.fill();
  for (let i = 0; i < 6; i++) { const x = 40 + i * 78; c.fillStyle = 'rgba(232,226,210,.18)'; c.fillRect(x - 6, 40, 12, GY - 40); c.fillRect(x - 10, 36, 20, 6); }
  const fl = c.createLinearGradient(0, GY, 0, H); fl.addColorStop(0, '#d8cfb8'); fl.addColorStop(1, '#8a8068'); c.fillStyle = fl; c.fillRect(0, GY, W, H - GY);
  c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, GY, W, 3);
  const st = { hx: HX, arm: -.5, lift: 0, fade: 1, lean: 0 };
  const rec = [0, 0, 0], up = [0, 0, 0]; // each dummy's recoil and hop
  let hit = false, back = () => {}, front = () => {};
  const hitAt = (i, t0) => { const k = seg(u, t0, t0 + .25); if (k > 0 && k < 1) { rec[i] = Math.sin(k * PI) * 12; hit = hit || k < .2; } };
  const glow = (fn) => { c.save(); c.globalCompositeOperation = 'lighter'; fn(); c.restore(); };
  const sparks = (x, y, t0, n = 8, r = 34) => { const k = seg(u, t0, t0 + .3); if (k <= 0 || k >= 1) return; glow(() => { for (let i = 0; i < n; i++) { const a = i / n * TAU + .3, d = eo(k) * r; c.strokeStyle = rgba(i % 2 ? '#ffffff' : col, 1 - k); c.lineWidth = 2; c.beginPath(); c.moveTo(x + Math.cos(a) * d * .5, y + Math.sin(a) * d * .5); c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); c.stroke(); } }); };
  const ringAt = (x, y, t0, R, d = .35) => { const k = seg(u, t0, t0 + d); if (k <= 0 || k >= 1) return; glow(() => { c.strokeStyle = rgba(col, (1 - k) * .9); c.lineWidth = 5 * (1 - k) + 1; c.beginPath(); c.ellipse(x, y, eo(k) * R, eo(k) * R * .3, 0, 0, TAU); c.stroke(); c.fillStyle = rgba(col, (1 - k) * .18); c.fill(); }); };
  const bolt = (x0, y0, x1, y1, a, w = 3) => { glow(() => { c.strokeStyle = rgba('#ffffff', a); c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); for (let i = 1; i < 7; i++) { const f = i / 7; c.lineTo(x0 + (x1 - x0) * f + Math.sin(i * 12.9 + u * 40) * 7, y0 + (y1 - y0) * f + Math.cos(i * 7.7 + u * 40) * 7); } c.lineTo(x1, y1); c.stroke(); c.strokeStyle = rgba(col, a * .8); c.lineWidth = w + 4; c.stroke(); }); };
  const arrow = (x0, y0, x1, y1, k, big = 1) => { if (k <= 0 || k > 1) return; const x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k - Math.sin(k * PI) * 10, a = Math.atan2(y1 - y0, x1 - x0); c.save(); c.translate(x, y); c.rotate(a); c.strokeStyle = '#efe6d6'; c.lineWidth = 2 * big; c.beginPath(); c.moveTo(-22, 0); c.lineTo(0, 0); c.stroke(); c.fillStyle = col; c.beginPath(); c.moveTo(7, 0); c.lineTo(-2, -4 * big); c.lineTo(-2, 4 * big); c.fill(); glow(() => { c.strokeStyle = rgba(col, .6); c.lineWidth = 5 * big; c.beginPath(); c.moveTo(-40, 0); c.lineTo(0, 0); c.stroke(); }); c.restore(); };
  const slashAt = (x, y, t0, ang, len = 70) => { const k = seg(u, t0, t0 + .22); if (k <= 0 || k >= 1) return; glow(() => { c.lineCap = 'round'; c.save(); c.translate(x, y); c.rotate(ang); c.strokeStyle = rgba('#ffffff', 1 - k); c.lineWidth = 6 * (1 - k) + 2; c.beginPath(); c.arc(0, 0, len, -1.1 + eo(k) * .4, -1.1 + eo(k) * 2.2); c.stroke(); c.strokeStyle = rgba(col, (1 - k) * .8); c.lineWidth = 12 * (1 - k); c.stroke(); c.restore(); }); };
  switch (kind) {
    case 'slash': {
      const cuts = id === 'flurry' ? 5 : 1; st.hx = HX + eo(seg(u, .12, .3)) * 128 * (1 - seg(u, .72, .95));
      st.arm = -1.2 + seg(u, .2, .4) * 2.2 - seg(u, .7, .95) * 1;
      for (let i = 0; i < cuts; i++) { const t0 = .3 + i * (cuts > 1 ? .08 : 0); slashAt(TX_[0] - 6, GY - 56, t0, (i % 2 ? -.5 : .3) + i * .3, 60); hitAt(0, t0); sparks(TX_[0], GY - 55, t0 + .02, 6, 26); }
      break;
    }
    case 'sweep': {
      st.hx = HX + eo(seg(u, .12, .3)) * 90 * (1 - seg(u, .75, .95)); st.arm = -1.3 + seg(u, .25, .5) * 2.6;
      const k = seg(u, .3, .55); if (k > 0) glow(() => { const o = st.hx + 28; c.fillStyle = rgba(col, (1 - seg(u, .5, .85)) * .55); c.beginPath(); c.moveTo(o, GY - 52); c.arc(o, GY - 52, 120, -1.1, -1.1 + eo(k) * 2.2); c.closePath(); c.fill(); c.strokeStyle = rgba('#ffffff', (1 - seg(u, .5, .85))); c.lineWidth = 3; c.beginPath(); c.arc(o, GY - 52, 120, -1.1, -1.1 + eo(k) * 2.2); c.stroke(); });
      hitAt(0, .42); sparks(TX_[0], GY - 52, .44, 8, 30); break;
    }
    case 'thrust': {
      st.hx = HX + eo(seg(u, .15, .3)) * 120 * (1 - seg(u, .7, .95)); st.arm = -.1;
      const k = seg(u, .28, .5); if (k > 0) glow(() => { c.fillStyle = rgba(col, (1 - seg(u, .5, .85)) * .75); c.fillRect(st.hx + 30, GY - 60, (440 - st.hx - 30) * eo(k), 8); c.fillStyle = rgba('#ffffff', (1 - seg(u, .5, .85))); c.fillRect(st.hx + 30, GY - 58, (440 - st.hx - 30) * eo(k), 3); });
      [0, 1, 2].forEach((i) => { hitAt(i, .36 + i * .04); sparks(TX_[i], GY - 58, .38 + i * .04, 5, 22); }); break;
    }
    case 'leap': {
      const k = seg(u, .1, .5); st.hx = HX + eio(k) * 150; st.lift = Math.sin(k * PI) * 70; st.arm = -2.4 + k * 2.6;
      ringAt(st.hx, GY, .5, 150, .45); [0, 1].forEach((i) => hitAt(i, .52)); sparks(st.hx + 30, GY - 10, .5, 10, 40); break;
    }
    case 'quake': {
      st.hx = HX + 70; st.arm = -2.5 + seg(u, .25, .42) * 2.9 - seg(u, .7, .95) * .6; const k = seg(u, .4, .8);
      if (k > 0 && k < 1) glow(() => { c.strokeStyle = rgba(col, 1 - k); c.lineWidth = 4; c.beginPath(); c.moveTo(st.hx + 40, GY); for (let i = 1; i <= 8; i++) c.lineTo(st.hx + 40 + eo(k) * (300 / 8) * i, GY + Math.sin(i * 5.1) * 4); c.stroke(); });
      ringAt(st.hx + 130, GY, .42, 170, .5); [0, 1, 2].forEach((i) => { hitAt(i, .46 + i * .05); const kk = seg(u, .46 + i * .05, .8); up[i] = Math.sin(kk * PI) * 22; }); break;
    }
    case 'arrow': case 'volley': case 'pierceArrow': {
      st.arm = -.1; st.lean = .1; const n = kind === 'volley' ? 5 : id === 'arc_double_shot' ? 2 : 1, tg = (i) => (kind === 'volley' ? i % 3 : 0);
      for (let i = 0; i < n; i++) { const t0 = .28 + i * (kind === 'volley' ? .02 : .12), k = seg(u, t0, t0 + .22); const dst = TX_[tg(i)] - 8, dy = kind === 'volley' ? (i - 2) * 8 : 0; arrow(HX + 36, GY - 54, kind === 'pierceArrow' ? 460 : dst, GY - 56 + dy, kind === 'pierceArrow' ? seg(u, .28, .5) : k, kind === 'pierceArrow' ? 1.7 : 1); if (k >= 1) { hitAt(tg(i), t0 + .22); sparks(dst, GY - 56 + dy, t0 + .22, 5, 18); } }
      if (kind === 'pierceArrow') [0, 1, 2].forEach((i) => { hitAt(i, .36 + i * .03); sparks(TX_[i], GY - 56, .38 + i * .03, 5, 20); });
      break;
    }
    case 'ricochet': { // Roy 05.11: one arrow to the first foe, then two glancing bounces on to the others
      st.arm = -.1; st.lean = .1; const k0 = seg(u, .28, .44); arrow(HX + 36, GY - 54, TX_[0] - 8, GY - 56, k0, 1);
      if (k0 >= 1) { hitAt(0, .44); sparks(TX_[0], GY - 56, .44, 6, 20); }
      for (let i = 1; i < 3; i++) { const t0 = .44 + (i - 1) * .1, k = seg(u, t0, t0 + .12); if (k > 0) arrow(TX_[i - 1], GY - 56, TX_[i] - 8, GY - 60, k, .8); if (k >= 1) { hitAt(i, t0 + .12); sparks(TX_[i], GY - 58, t0 + .12, 4, 16); } }
      break;
    }
    case 'rain': {
      st.arm = -2.2; st.lean = -.1; glow(() => { for (let i = 0; i < 18; i++) { const x = 270 + (i % 9) * 18 + (i > 8 ? 9 : 0), k = seg(u, .3 + (i % 6) * .04, .5 + (i % 6) * .04); if (k <= 0 || k >= 1) continue; const y = -20 + k * (GY - 50 + 20); c.strokeStyle = rgba(i % 3 ? '#efe6d6' : col, 1); c.lineWidth = 2; c.beginPath(); c.moveTo(x, y - 24); c.lineTo(x, y); c.stroke(); } });
      ringAt(350, GY, .5, 120, .4); [0, 1, 2].forEach((i) => hitAt(i, .5)); break;
    }
    case 'orb': {
      st.arm = -.2 + seg(u, .15, .3) * -1; const k = seg(u, .3, .55), x = HX + 40 + (TX_[0] - HX - 50) * eio(k), y = GY - 70 + Math.sin(k * PI) * -10;
      if (k > 0 && k < 1) glow(() => { const gd = c.createRadialGradient(x, y, 0, x, y, 22); gd.addColorStop(0, '#ffffff'); gd.addColorStop(.35, rgba(col, .9)); gd.addColorStop(1, rgba(col, 0)); c.fillStyle = gd; c.beginPath(); c.arc(x, y, 22, 0, TAU); c.fill(); });
      if (st.arm < -.4 && seg(u, .15, .3) < 1) glow(() => { c.fillStyle = rgba(col, .6); c.beginPath(); c.arc(HX + 36, GY - 74, 7 + seg(u, .15, .3) * 5, 0, TAU); c.fill(); });
      ringAt(TX_[0], GY - 50, .55, 70, .35); sparks(TX_[0], GY - 54, .55, 10, 42); hitAt(0, .55); hitAt(1, .6); break;
    }
    case 'chain': {
      st.arm = -.8; const pts = [[HX + 40, GY - 74], [TX_[0], GY - 60], [TX_[1], GY - 60], [TX_[2], GY - 60]];
      for (let i = 0; i < 3; i++) { const t0 = .3 + i * .1, k = seg(u, t0, t0 + .1); if (k > 0 && u < t0 + .3) bolt(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], k >= 1 ? Math.max(0, 1 - seg(u, t0 + .1, t0 + .3)) : 1, 3); if (k >= 1) { hitAt(i, t0 + .1); sparks(pts[i + 1][0], pts[i + 1][1], t0 + .1, 6, 24); } } break;
    }
    case 'fan': {
      st.arm = -.7; const k = seg(u, .28, .6); if (k > 0) glow(() => { const o = HX + 44, a = 1 - seg(u, .6, .9); c.fillStyle = rgba(col, a * .45); c.beginPath(); c.moveTo(o, GY - 70); c.arc(o, GY - 70, 380 * eo(k), -.5, .75); c.closePath(); c.fill(); for (let i = 0; i < 16; i++) { const f = (i * .37 + k * 2) % 1, an = -.5 + ((i * 7) % 13) / 13 * 1.25; c.fillStyle = rgba(i % 2 ? '#ffffff' : col, a); c.beginPath(); c.arc(o + Math.cos(an) * 330 * f * eo(k), GY - 70 + Math.sin(an) * 330 * f * eo(k), 3, 0, TAU); c.fill(); } });
      [0, 1, 2].forEach((i) => { hitAt(i, .4 + i * .05); }); break;
    }
    case 'cloud': {
      st.arm = -.3 + seg(u, .15, .3) * -.8; const k = seg(u, .3, .55);
      if (k > 0) glow(() => { const a = 1 - seg(u, .7, 1); for (let i = 0; i < 12; i++) { const x = 270 + (i % 6) * 28 + Math.sin(u * 6 + i) * 4, y = GY - 24 - Math.floor(i / 6) * 22 - eo(k) * 18; c.fillStyle = rgba(i % 2 ? col : '#8affb0', a * .38); c.beginPath(); c.arc(x, y, 14 + eo(k) * 14, 0, TAU); c.fill(); } });
      const f = seg(u, .25, .4); if (f > 0 && f < 1) arrow(HX + 40, GY - 60, 300, GY - 30, f, .8); [0, 1, 2].forEach((i) => hitAt(i, .56 + i * .03)); break;
    }
    case 'dash': {
      const k = seg(u, .2, .5); st.hx = HX + eio(k) * 370 * (1 - seg(u, .7, 1)); st.arm = -.1; st.lean = .3;
      glow(() => { for (let i = 1; i < 6; i++) { c.fillStyle = rgba(col, (1 - i / 6) * .35 * (k > 0 && k < 1 ? 1 : 0)); c.fillRect(st.hx - i * 26, GY - 78, 22, 66); } });
      [0, 1, 2].forEach((i) => { if (st.hx > TX_[i] - 20) hitAt(i, .2 + (TX_[i] - 100) / 370 * .3); }); break;
    }
    case 'blink': {
      const k = seg(u, .25, .5); st.hx = k < .5 ? HX : HX + 150; st.fade = k < .5 ? 1 - k * 2 : (k - .5) * 2; if (k <= 0) st.fade = 1; if (k >= 1) st.fade = 1; st.arm = -.6;
      ringAt(HX, GY, .25, 60, .3); ringAt(HX + 150, GY, .48, 60, .3); sparks(HX + 150, GY - 40, .48, 8, 30); break;
    }
    case 'heal': {
      st.arm = -2.2 + seg(u, .1, .3) * .8; glow(() => { const k = seg(u, .25, .9); for (let i = 0; i < 9; i++) { const f = (i / 9 + k) % 1, x = st.hx + Math.sin(i * 2.1) * 34, y = GY - 20 - f * 110; c.fillStyle = rgba(i % 2 ? '#ffffff' : col, (1 - f) * (k > 0 ? 1 : 0)); c.fillRect(x - 6, y - 2, 12, 4); c.fillRect(x - 2, y - 6, 4, 12); } });
      ringAt(st.hx, GY, .3, 70, .5); break;
    }
    case 'mark': {
      st.arm = -.2; arrow(HX + 40, GY - 64, TX_[0] - 4, GY - 62, seg(u, .2, .38)); const k = seg(u, .4, .6);
      if (k > 0) glow(() => { const r = 26 - (1 - eo(k)) * 12 + Math.sin(u * 30) * (k >= 1 ? 1.5 : 0); c.strokeStyle = rgba(col, 1); c.lineWidth = 3; c.beginPath(); c.arc(TX_[0], GY - 70, r, 0, TAU); c.stroke(); for (let i = 0; i < 4; i++) { const a = i * PI / 2; c.beginPath(); c.moveTo(TX_[0] + Math.cos(a) * (r - 6), GY - 70 + Math.sin(a) * (r - 6)); c.lineTo(TX_[0] + Math.cos(a) * (r + 8), GY - 70 + Math.sin(a) * (r + 8)); c.stroke(); } });
      hitAt(0, .4); break;
    }
    default: { // buff: a ring of light rising round her and a dome
      st.arm = -2.3 + seg(u, .15, .35) * .6; const k = seg(u, .25, .9);
      glow(() => { for (let i = 0; i < 3; i++) { const f = (k * 1.2 + i / 3) % 1, y = GY - f * 110; c.strokeStyle = rgba(col, (1 - f) * (k > 0 ? 1 : 0)); c.lineWidth = 4; c.beginPath(); c.ellipse(st.hx, y, 40 - f * 6, 11, 0, 0, TAU); c.stroke(); } const a = Math.sin(seg(u, .3, .9) * PI) * .35; c.fillStyle = rgba(col, a); c.beginPath(); c.arc(st.hx, GY - 52, 62, PI, 0); c.fill(); });
      if (/challenge|taunt/.test(id)) [0, 1, 2].forEach((i) => { rec[i] = seg(u, .4, .9) * Math.sin(u * 40 + i) * 3; }); ringAt(st.hx, GY, .25, 80, .5);
    }
  }
  // the dummies
  TX_.forEach((x, i) => {
    const px = x + rec[i], py = GY - up[i]; c.save(); c.translate(px, py);
    c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(0, up[i] + 1, 22, 6, 0, 0, TAU); c.fill();
    c.strokeStyle = '#6a4a2a'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -70); c.stroke(); c.fillStyle = '#d2b062'; c.beginPath(); c.roundRect(-14, -78, 28, 40, 6); c.fill();
    c.fillStyle = '#a98a43'; for (const y of [-68, -56, -44]) c.fillRect(-14, y, 28, 3); c.fillStyle = '#c8b080'; c.beginPath(); c.arc(0, -90, 11, 0, TAU); c.fill(); c.strokeStyle = '#7a5230'; c.lineWidth = 5; c.beginPath(); c.moveTo(-26, -70); c.lineTo(26, -70); c.stroke();
    if (rec[i] > 2) { c.fillStyle = rgba(col, .35); c.beginPath(); c.roundRect(-14, -78, 28, 40, 6); c.fill(); }
    c.restore();
  });
  hero(c, job, st);
  back(); front();
  return hit;
}
// the hero: a small figure in the job's colours (a body, a head, the weapon of the path in her hand)
function hero(c, job, st) {
  const x = st.hx, y = GY - st.lift, col = COLOR[job]; c.save(); c.globalAlpha = st.fade; c.translate(x, y);
  c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(0, st.lift + 1, 20, 5, 0, 0, TAU); c.fill();
  c.rotate(st.lean);
  c.strokeStyle = '#3a2a1e'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(-6, -30); c.lineTo(-9, 0); c.moveTo(6, -30); c.lineTo(10, 0); c.stroke();
  c.fillStyle = col; c.beginPath(); c.moveTo(-14, -32); c.lineTo(14, -32); c.lineTo(11, -68); c.lineTo(-11, -68); c.fill(); c.fillStyle = '#e8c25a'; c.fillRect(-13, -42, 26, 4);
  c.fillStyle = '#e8c8a0'; c.beginPath(); c.arc(0, -78, 10, 0, TAU); c.fill(); c.fillStyle = job === 'mage' ? '#e0d8ff' : job === 'rogue' ? '#2a2030' : job === 'archer' ? '#8a5a34' : '#9e1b1b'; c.beginPath(); c.arc(0, -81, 10, PI, 0); c.fill();
  // the arm and the weapon (st.arm: the angle of the arm from straight down, forwards positive)
  c.save(); c.translate(8, -62); c.rotate(st.arm + PI / 2 - .2); c.strokeStyle = '#e8c8a0'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 0); c.lineTo(22, 0); c.stroke(); c.translate(22, 0);
  if (job === 'warrior') { c.strokeStyle = '#6a4a2a'; c.lineWidth = 3; c.beginPath(); c.moveTo(-14, 0); c.lineTo(52, 0); c.stroke(); c.fillStyle = '#d8dce4'; c.beginPath(); c.moveTo(52, -4); c.lineTo(66, 0); c.lineTo(52, 4); c.fill(); }
  else if (job === 'archer') { c.strokeStyle = '#8a5a34'; c.lineWidth = 3; c.beginPath(); c.arc(8, 0, 24, -PI / 2, PI / 2); c.stroke(); c.strokeStyle = '#efe6d6'; c.lineWidth = 1; c.beginPath(); c.moveTo(8, -24); c.lineTo(8, 24); c.stroke(); }
  else if (job === 'rogue') { c.fillStyle = '#c8ccd4'; c.beginPath(); c.moveTo(0, -3); c.lineTo(30, 0); c.lineTo(0, 3); c.fill(); c.fillStyle = '#d9a83a'; c.fillRect(-3, -5, 4, 10); }
  else { c.strokeStyle = '#6a4a2a'; c.lineWidth = 3; c.beginPath(); c.moveTo(-18, 0); c.lineTo(40, 0); c.stroke(); c.fillStyle = '#9ff0ff'; c.beginPath(); c.arc(44, 0, 6, 0, TAU); c.fill(); }
  c.restore();
  // the off hand: a shield for the warrior
  if (job === 'warrior') { c.fillStyle = '#b07a3a'; c.beginPath(); c.arc(-14, -52, 13, 0, TAU); c.fill(); c.fillStyle = '#9e1b1b'; c.beginPath(); c.arc(-14, -52, 8, 0, TAU); c.fill(); }
  c.restore();
}

// the window: the reel of a job's skills, looping; icons below jump to any; Esc or the button closes it. Resolves when closed
export function showSkills(g, ui, job) {
  addStyle();
  const ids = reelOf(job), J = g.jobs, name = J?.jobName?.(job) || job;
  const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const strip = ids.map((id, i) => `<button type="button" data-i="${i}" title="${esc(skillName(id))}" aria-label="${esc(skillName(id))}"><img alt="" data-id="${id}"></button>`).join('');
  const o = ui.overlay('jobtour', `<h2>${esc(name)}</h2><div class="sub">${esc(t(TX.sub))}</div><canvas width="480" height="240" aria-hidden="true"></canvas>
    <div class="cap" aria-live="polite"><img alt="" data-cap><div class="tx"><b></b><small></small><p></p></div></div><div class="strip">${strip}</div><div class="foot">${esc(t(TX.foot))}</div>
    <div class="row"><button type="button" class="slab" data-a="close">${esc(t(TX.close))}</button></div>`);
  const cv = o.querySelector('canvas'), c = cv.getContext('2d'), capImg = o.querySelector('[data-cap]'), nm = o.querySelector('.cap b'), lv = o.querySelector('.cap small'), ds = o.querySelector('.cap p');
  const icons = {}; for (const id of ids) Promise.resolve(iconFor(id)).then((u) => { icons[id] = u; for (const im of o.querySelectorAll(`img[data-id="${id}"]`)) im.src = u; if (cur === id) capImg.src = u; }).catch(() => {});
  let cur = ids[0], idx = 0, t0 = performance.now(), raf = 0, played = false, done;
  const DUR = 3000;
  const set = (i) => {
    idx = (i + ids.length) % ids.length; cur = ids[idx]; t0 = performance.now(); played = false;
    const S = SKILLS[cur], N = skillName(cur);
    nm.textContent = N; lv.textContent = `${t(TX.lvl)} ${T1[cur]?.lvl ?? ''}`; ds.textContent = S?.desc ? t(S.desc) : '';
    if (icons[cur]) capImg.src = icons[cur]; else capImg.removeAttribute('src');
    for (const b of o.querySelectorAll('.strip button')) b.classList.toggle('on', +b.dataset.i === idx);
  };
  const col = (id) => SKILLS[id]?.color || COLOR[job];
  const frame = (now) => {
    if (!o.isConnected) return;
    let u = (now - t0) / DUR; if (u >= 1) { set(idx + 1); u = 0; }
    if (reduce) u = .62; // (no motion asked: one still frame of the act, the icons below to step)
    const h = drawAct(c, 480, 240, kindOf(cur, job), u, col(cur), job, cur);
    if (h && !played) { played = true; sfx('hit', { vol: .22 }); }
    raf = requestAnimationFrame(frame);
  };
  const close = () => { cancelAnimationFrame(raf); removeEventListener('keydown', key, true); ui.closeOverlay('jobtour'); done?.(); };
  const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } else if (e.key === 'ArrowRight') { e.preventDefault(); set(idx + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); set(idx - 1); } };
  addEventListener('keydown', key, true);
  o.querySelector('[data-a=close]').onclick = () => { sfx('ui'); close(); };
  for (const b of o.querySelectorAll('.strip button')) b.onclick = () => { sfx('ui'); set(+b.dataset.i); };
  set(0); raf = requestAnimationFrame(frame);
  setTimeout(() => o.querySelector('[data-a=close]')?.focus(), 30);
  g.jobTourState = { job, ids, get cur() { return cur; }, get idx() { return idx; }, set, close };
  return new Promise((res) => { done = () => { g.jobTourState = null; res(); }; });
}
function skillName(id) { const S = SKILLS[id], J = JOB_SKILLS[id]; return t(S?.name || J?.name || id); }
