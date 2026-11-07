// BETA ONLINE JOBS (Roy 31.10: "all the archer's skills must be connected one way or another to arrows, even if it looks
// completely magical. The visuals matter"): the archer skills that showed no arrow get one. archer.js installs it after its
// packs, ONLINE ONLY (the campaign's records are never touched: zephyr and chain change online only, through the cast table).
//   the names and words   ARROW_TEXT: each reworked skill's online name and description (he / en / es), its numbers the record's
//   the looks             leaps and dashes (Tempest Vault, Windstrider Leap, Icarus' Ascent, Lightning Step, Tempest Wings)
//                         loose an arrow at every foe they strike and drive a ring of arrows into the ground where they land;
//                         Steady Aim circles her with three golden arrows; Silver Trap is an arrow shot into the ground;
//                         Constellation Lock is four star arrows that circle the foe, line up and strike; Zephyr's gust is a
//                         ring of wind-fletched arrows flying out of her; Chain Lightning charges her quiver (lightning arrows
//                         spin into it); the new skills' own packs (archer.js RUN: Caltrops, Eagle Eye, the Hound, Laurel
//                         Wreath, Sirius, Marked by the Stars) loose their arrows there
// Every arrow is a jobmodels.js arrowMesh (userData.kind 'arrow': the tests find them in the scene).
import { L } from '../../text.js';
import { SKILLS } from '../../weapons.js';
import { PACKS } from '../../skillpacks/index.js';
import { addCast, castOf } from '../../skills.js';
import { runStd } from '../../skillstd.js';
import { audio } from '../../audio.js';
import { arrowMesh } from '../jobmodels.js';

const PI = Math.PI, TAU = PI * 2;
const play = (n, o) => { try { audio.sfxPlay(n, typeof o === 'number' ? { vol: o } : o); } catch { /* audio not started */ } };
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const chest = (e) => ({ x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) * .55, z: e.pos.z });
const handOf = (p) => { const h = p.rig?.handR; if (h?.getWorldPosition) { const v = h.getWorldPosition(h.position.clone()); return { x: v.x, y: v.y, z: v.z }; } return { x: p.pos.x + Math.sin(p.facing) * .4, y: p.pos.y + 1.25 + (p.lift || 0), z: p.pos.z + Math.cos(p.facing) * .4 }; };
const groundY = (g, x, z, y0 = 0) => { const y = g.world?.ground?.(x, z); return Number.isFinite(y) ? y : y0; };

export const LOOK = {
  wind: { shaft: '#d8f4ff', head: '#ffffff', fl: '#7ad8f0', glow: '#bff0ff' },
  bolt: { shaft: '#bfe4ff', head: '#ffffff', fl: '#6aa8ff', glow: '#bfe4ff' },
  gold: { shaft: '#ffd24a', head: '#ffffff', fl: '#ffe9a0', glow: '#fff2c0' },
  silver: { shaft: '#dfe8ff', head: '#ffffff', fl: '#bfd0ff', glow: '#cfe0ff' },
  star: { shaft: '#e8f0ff', head: '#ffffff', fl: '#9fc8ff', glow: '#bfe4ff' },
  laurel: { shaft: '#c8e070', head: '#fff2c0', fl: '#6a9a3a', glow: '#e8ff9a' },
};

// ------------------------------------------------------------------------------------------- arrows (kit pieces)
// one arrow from `from` to `to`: after `delay` s, at `speed` m/s, `arc` m of rise at mid-flight; `stay` s stuck where it lands
export function flyArrow(kit, from, to, o = {}) {
  const m = arrowMesh(o.look || LOOK.wind); if (o.scale) m.scale.setScalar(o.scale);
  const d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z), T = Math.max(.06, d / (o.speed || 60)), D = o.delay || 0, A = o.arc || 0;
  const at = (k) => ({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k + Math.sin(k * PI) * A, z: from.z + (to.z - from.z) * k });
  m.position.set(from.x, from.y, from.z); m.lookAt(to.x, to.y, to.z); m.visible = !D;
  let trailed = false;
  const ent = kit.add(m, D + T + (o.stay || 0), (en) => {
    const tt = en.t - D; if (tt < 0) return true;
    if (!m.visible) m.visible = true;
    if (o.trail && !trailed) { trailed = true; kit.trail(() => (ent.dead || en.t - D > T ? null : m.position), { color: o.trail, size: o.size || .07, life: .22, dur: T + .15, every: .012 }); }
    const k = Math.min(1, tt / T), q = at(k), q2 = at(Math.min(1, k + .03));
    m.position.set(q.x, q.y, q.z); if (k < 1) m.lookAt(q2.x, q2.y, q2.z);
    if (k >= 1 && !en.landed) { en.landed = true; o.onLand?.(q); }
    return true;
  });
  ent.launched = true;
  return ent;
}
// n arrows falling from the sky into a ring of radius r round `ctr` (a landing's or a burst's arrowfall)
export function arrowRing(kit, g, ctr, n, r, o = {}) {
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + (o.rot || 0), x = ctr.x + Math.sin(a) * r, z = ctr.z + Math.cos(a) * r, gy = groundY(g, x, z, ctr.y);
    flyArrow(kit, { x: x - Math.sin(a) * .8, y: gy + (o.h ?? 5), z: z - Math.cos(a) * .8 }, { x, y: gy + .25, z }, { look: o.look, speed: o.speed || 40, delay: (o.delay || 0) + i * (o.every ?? .015), stay: o.stay ?? .6, trail: o.trail });
  }
}
// n arrows flying out of `ctr` to radius r, level (Zephyr's ring)
export function arrowNova(kit, ctr, n, r, o = {}) {
  for (let i = 0; i < n; i++) { const a = i / n * TAU + (o.rot || 0), y = ctr.y + (o.y ?? .9) + (i % 3) * .15; flyArrow(kit, { x: ctr.x + Math.sin(a) * .6, y, z: ctr.z + Math.cos(a) * .6 }, { x: ctr.x + Math.sin(a) * r, y, z: ctr.z + Math.cos(a) * r }, { look: o.look, speed: o.speed || 30, delay: o.delay || 0, trail: o.trail }); }
}
// k arrows circling her (or a foe) for `life` s (a blessing's look); `onEnd(pos, i)` as each one leaves
export function arrowOrbit(kit, who, k, life, o = {}) {
  for (let i = 0; i < k; i++) {
    const m = arrowMesh(o.look || LOOK.gold); m.scale.setScalar(o.scale || .9);
    kit.add(m, life, (en, q) => {
      const P = who.pos || who, a = en.t * (o.spin || 7) + i * TAU / k, r = (o.r || 1.1) * (o.shrink ? 1 - q * .6 : 1), y = P.y + (o.y ?? 1.3) + (who.lift || 0) + Math.sin(en.t * 5 + i) * .08;
      m.position.set(P.x + Math.sin(a) * r, y, P.z + Math.cos(a) * r);
      if (o.inward) m.lookAt(P.x, y, P.z); else m.lookAt(P.x + Math.sin(a + .3) * r, y, P.z + Math.cos(a + .3) * r);
      if (q >= .999) o.onEnd?.(m.position.clone(), i);
    }).launched = true;
  }
}

// ------------------------------------------------------------------------------------------- the online words
const T3 = (he, en, es) => L(he, en, es);
export const ARROW_TEXT = {
  zephyr: { name: T3('טבעת חיצי הזפיר', "Zephyr's Arrow Ring", 'Anillo de flechas del Céfiro'),
    desc: (s) => T3(`טבעת של חיצים עם נוצות רוח נורית ממך לכל הכיוונים ומתפרצת לרוח המערב: כל מי שבטווח ${s.radius} מטרים נהדף, והרוח נושאת אותך: מהירות גבוהה ב־${Math.round(s.speed * 100)}% ל־${s.time} שניות.`,
      `A ring of wind-fletched arrows flies out of you in every direction and bursts into the west wind: everyone within ${s.radius} m is blown back, and the wind carries you: ${Math.round(s.speed * 100)}% faster for ${s.time} s.`,
      `Un anillo de flechas con plumas de viento sale de ti en todas direcciones y estalla en el viento del oeste: todos a ${s.radius} m salen despedidos, y el viento te lleva: ${Math.round(s.speed * 100)}% más rápida durante ${s.time} s.`) },
  chain: { name: T3('חיצי שרשרת ברק', 'Chain-Lightning Arrows', 'Flechas de rayo encadenado'),
    desc: (s) => T3(`שלושה חיצי ברק מסתחררים סביבך וצוללים לאשפה: החץ הבא שלך, וכל חץ במשך ${s.window} שניות אחריו, שולח ברק שקופץ מהאויב לעוד עד ${s.jumps} אויבים ומהמם כל אחד לרגע; אויבים מסומנים ב־12 מטרים נפגעים גם הם.`,
      `Three lightning arrows spin round you and dive into your quiver: your next arrow, and every arrow for ${s.window} s after it, sends lightning leaping from the foe to up to ${s.jumps} more, stunning each for a moment; marked foes within 12 m are struck too.`,
      `Tres flechas de rayo giran a tu alrededor y se hunden en tu carcaj: tu próxima flecha, y cada flecha durante ${s.window} s, lanza un rayo que salta del enemigo a hasta ${s.jumps} más y aturde a cada uno un instante; los enemigos marcados a 12 m también reciben el golpe.`) },
  arc_caltrops: { name: T3('חץ דרדרים', 'Caltrop Arrow', 'Flecha de abrojos'),
    desc: () => T3('חץ טעון בדרדרי ברונזה ננעץ באדמה ומתפוצץ, ומפזר אותם על שטח של 5 מטרים ל־6 שניות: מי שעובר בו מואט ב־30% ונפצע קצת בכל צעד.', 'An arrow packed with bronze caltrops strikes the ground and bursts, scattering them over a 5 m field for 6 s: whoever crosses it is slowed by 30% and wounded a little with every step.', 'Una flecha cargada de abrojos de bronce se clava en el suelo y estalla, esparciéndolos en un campo de 5 m durante 6 s: quien lo cruza se ralentiza un 30% y se hiere un poco a cada paso.') },
  arc_eagle_eye: { name: T3('חץ עין הנשר', 'Eagle-Eye Arrow', 'Flecha de ojo de águila') },
  arc_artemis_hound: { name: T3('כלב הציד של ארטמיס', 'Hound of Artemis', 'Sabueso de Artemisa') },
  arc_laurel_wreath: { name: T3('חץ זר הדפנה', 'Laurel Arrow', 'Flecha de laurel') },
  arc_sirius_strike: { name: T3('חץ סיריוס', 'Sirius Arrow', 'Flecha de Sirio') },
  arc_star_mark: { name: T3('סימן הכוכבים', 'Marked by the Stars', 'Marcado por las estrellas') },
  skill_006: { name: T3('כיוון יציב', 'Steady Aim', 'Puntería firme'),
    desc: () => T3('את דורכת חץ זהב ונושמת לאט: שלושה חיצי זהב מקיפים את הכתפיים שלך ונכנסים לקשת. 8 שניות של 12% יותר נזק ו־8% תנועה מהירה יותר. הטלה חוזרת מחדשת את הזמן; לא מצטבר עם עצמו, וברכת התקפה חזקה יותר מחליפה אותו.', 'You nock a golden arrow and slow your breath: three golden arrows circle your shoulders and slip into the bow. 8 seconds of 12% more damage and 8% faster movement. Casting it again refreshes the time; it never stacks with itself, and a stronger offense blessing replaces it.', 'Colocas una flecha dorada y calmas la respiración: tres flechas doradas rodean tus hombros y entran en el arco. 8 segundos de 12% más daño y 8% más velocidad. Lanzarla de nuevo renueva el tiempo; no se acumula consigo misma y una bendición ofensiva más fuerte la reemplaza.') },
  skill_080: { name: T3('חץ מלכודת הכסף', 'Silver Trap Arrow', 'Flecha trampa de plata'),
    desc: () => T3('חץ כסף ננעץ באדמה עד 8 מטרים ממך ודורך מלכודת של סהר אחרי 0.8 שניות: היא מתפוצצת בגשם חצי כסף כשאויב נכנס אליה, או אחרי 5 שניות.', 'A silver arrow strikes the ground up to 8 m away and arms a crescent trap after 0.8 seconds: it bursts into a rain of silver arrows when a foe steps in, or after 5 seconds.', 'Una flecha de plata se clava en el suelo hasta a 8 m y arma una trampa creciente tras 0,8 segundos: estalla en una lluvia de flechas de plata cuando un enemigo entra, o tras 5 segundos.') },
  skill_084: { name: T3('נעילת כוכבים', 'Constellation Lock', 'Bloqueo de constelación'),
    desc: () => T3('ארבעה חיצי כוכב מקיפים את היעד שנייה, מתיישרים ופוגעים בו יחד. נגד יעד מסומן: 10% יותר. יעד שמסתתר מאחורי מחסה: החיצים פוגעים במקום האחרון שבו נראה, אף פעם לא דרך קירות.', 'Four star arrows circle the foe for a second, line up and strike it together. Against a marked foe: 10% more. A foe that slips behind cover: the arrows strike where it was last seen, never through walls.', 'Cuatro flechas estelares rodean al enemigo un segundo, se alinean y lo golpean juntas. Contra un enemigo marcado: 10% más. Si se esconde tras una cobertura, las flechas golpean donde se le vio por última vez, nunca a través de muros.') },
  skill_011: { name: T3('קפיצת הסערה', 'Tempest Vault', 'Salto de tempestad'),
    desc: () => T3('ספירלת רוח מרימה אותך בקפיצה שאפשר לכוון; באוויר את יורה טבעת חיצים לאדמה, והם פוגעים סביב מקום הנחיתה. לא עוברת דרך קירות.', 'A wind spiral lifts you in a steerable leap; in the air you loose a ring of arrows into the ground, and they strike all round where you land. It never passes through walls.', 'Una espiral de viento te eleva en un salto dirigible; en el aire disparas un anillo de flechas al suelo que golpea alrededor de donde aterrizas. Nunca atraviesa muros.') },
  skill_023: { name: T3('זינוק פוסעת הרוח', 'Windstrider Leap', 'Salto del caminante del viento'),
    desc: () => T3('קפיצה ארוכה שאפשר לתקן באוויר; בשיא שלה את יורה חיצים לכל אויב שמתחתייך, ובנחיתה טבעת חיצים פוגעת סביבך ומעניקה 10% מהירות ל־2 שניות.', 'A long leap you can correct in mid-air; at its top you loose an arrow at every foe below you, and on landing a ring of arrows strikes around you and grants 10% speed for 2 seconds.', 'Un salto largo que puedes corregir en el aire; en su punto más alto disparas una flecha a cada enemigo debajo de ti, y al aterrizar un anillo de flechas golpea a tu alrededor y da 10% de velocidad durante 2 segundos.') },
  skill_039: { name: T3('צעד הברק', 'Lightning Step', 'Paso del rayo'),
    desc: () => T3('זינוק קצר ומהיר שבו את יורה חיצי ברק לצדדים: רק בזמן התנועה (0.25 שניות) את חסינה לנזק, והאויב הראשון שאת חוצה נפגע מחץ. אף פעם לא עובר דרך קירות.', 'A fast short dash in which you loose lightning arrows to both sides: only during the travel (0.25 seconds) you avoid damage, and the first foe you cross is struck by an arrow. It never blinks through solid walls.', 'Un esprint corto y veloz en el que disparas flechas de rayo a ambos lados: solo durante el trayecto (0,25 segundos) evitas el daño, y el primer enemigo que cruzas recibe una flecha. Nunca atraviesa muros.') },
  skill_062: { name: T3('כנפי הסערה', 'Tempest Wings', 'Alas de tempestad'),
    desc: () => T3('שתי כנפי סערה נפרשות לזינוק ארוך באוויר: מניפת חיצים יוצאת לפנייך, והאויב הראשון בדרך נפגע מחץ פעם אחת. אף פעם לא חוצה פערים שהעולם לא מרשה.', 'Two storm wings unfold for a long aerial dash: a fan of arrows flies out ahead of you, and the first foe along the way is struck once by an arrow. It never crosses gaps the world does not allow.', 'Dos alas de tormenta se despliegan para un largo esprint aéreo: un abanico de flechas sale delante de ti y el primer enemigo en el camino recibe una flecha una vez. Nunca cruza huecos que el mundo no permite.') },
  skill_056: { name: T3('עליית איקרוס', "Icarus' Ascent", 'Ascenso de Ícaro'),
    desc: () => T3('כנפי זהב נפרשות ואת ממריאה: בהמראה טבעת חיצים קלה סביבך, ואז ירידה שאת מכוונת באוויר (כוונת מראה איפה תנחתי) וגשם חיצי זהב חזק יותר במקום הנחיתה.', 'Gold wing plates unfold and you launch upward: a light ring of arrows on take-off, then a descent you steer while airborne (a reticle shows where you will land) and a stronger rain of golden arrows where you land.', 'Se despliegan alas doradas y te elevas: un anillo ligero de flechas al despegar, luego un descenso que diriges en el aire (una retícula muestra dónde aterrizarás) y una lluvia de flechas doradas más fuerte donde aterrizas.') },
};
// the new skills' words (archer.js NEW keeps the numbers; these say where the arrows are)
const NEW_DESC = {
  arc_eagle_eye: (d) => T3('את יורה חץ אור לשמיים והוא הופך לנשר שחג מעלייך: אויבים מוסתרים ב־15 מטרים נחשפים, וחיצי אור יורדים מהנשר על עד 5 אויבים ומסמנים אותם (+5%).', 'You loose a bright arrow skyward and it becomes an eagle wheeling over you: hidden foes within 15 m are revealed, and arrows of light fall from the eagle on up to 5 foes, marking them (+5%).', 'Disparas una flecha de luz al cielo y se convierte en un águila que planea sobre ti: los enemigos ocultos a 15 m quedan al descubierto y flechas de luz caen del águila sobre hasta 5 enemigos, marcándolos (+5%).', d),
  arc_artemis_hound: (d) => T3('את יורה חץ כסף לאדמה לידך, והכלב של ארטמיס קופץ מתוכו: הוא רודף אחרי הטרף שלך ונושך אותו כמה פעמים; כל נשיכה חושפת את היעד לחיצים שלך.', "You loose a silver arrow into the ground beside you and Artemis' hound leaps out of it: it runs down your prey and bites it several times; every bite lays the foe open to your arrows.", 'Disparas una flecha de plata al suelo junto a ti y el sabueso de Artemisa salta de ella: persigue a tu presa y la muerde varias veces; cada mordisco deja al enemigo expuesto a tus flechas.', d),
  arc_laurel_wreath: (d) => T3('את יורה חץ עם נוצות דפנה ישר למעלה; העלים שלו נושרים לזר זהב מעל הראש שלך: +10% קריטי ל־10 שניות.', 'You loose a laurel-fletched arrow straight up; its leaves fall into a golden wreath over your head: +10% crit for 10 s.', 'Disparas hacia arriba una flecha con plumas de laurel; sus hojas caen en una corona dorada sobre tu cabeza: +10% de crítico durante 10 s.', d),
  arc_sirius_strike: (d) => T3('את יורה חץ לכוכב הכלב, והוא נופל בחזרה על הטרף שלך כחץ ענק של אש לבנה עם כלב של אור סביבו: מכה כבדה, והיעד חשוף לחיצים שלך.', 'You loose an arrow at the Dog Star and it falls back on your prey as a giant arrow of white fire with a hound of light around it: a heavy blow, and the foe is laid open to your arrows.', 'Disparas una flecha a la Estrella del Perro y cae de vuelta sobre tu presa como una flecha gigante de fuego blanco envuelta en un sabueso de luz: un golpe fuerte, y el enemigo queda expuesto a tus flechas.', d),
  arc_star_mark: (d) => T3('חיצי אור כוכבים נופלים מהשמיים על עד כמה אויבים סביבך ומסמנים אותם: +12% נזק ו־10% קריטי נגדם (במקום סימן הצייד).', 'Arrows of starlight fall from the sky on several foes around you and mark them: +12% damage and 10% crit against them (in place of the Hunter\'s Mark).', 'Flechas de luz estelar caen del cielo sobre varios enemigos a tu alrededor y los marcan: +12% de daño y 10% de crítico contra ellos (en lugar de la Marca del cazador).', d),
};

// ------------------------------------------------------------------------------------------- the looks on the cores' casts
// a pack's run, wrapped: the original runs, then `more(c)` adds its arrows (on the hooks runStd left on c, or on its timers)
function wrapRun(id, more) {
  const P = PACKS[id]; if (!P?.run || P._arrows) return false;
  const run0 = P.run;
  PACKS[id] = { ...P, _arrows: true, run(c) { const r = run0.call(this, c); try { more(c); } catch (e) { console.warn('archer arrows', id, e); } return r; } };
  return true;
}
// after the original run: every foe a blow lands on gets an arrow from her hand; a landing gets an arrowfall
function arrowsOnHooks(c, o = {}) {
  const H = c.hooks; if (!H) return;
  const imp0 = H.impact;
  H.impact = (cc, h, ctr, foes, i) => {
    imp0?.(cc, h, ctr, foes, i);
    const from = handOf(c.p);
    for (const f of foes || []) if (alive(f) || f) flyArrow(c.kit, from, chest(f), { look: o.look, speed: 80, trail: o.trail });
    if (foes?.length) play('bow_twang', .5);
  };
  if (o.land) { const land0 = H.land; H.land = (cc, pos) => { land0?.(cc, pos); arrowRing(c.kit, c.g, pos, o.land.n || 10, o.land.r || 2.2, { look: o.look, trail: o.trail, h: 4.5 }); play('arrow_hit', .6); }; }
}

export function installArcherArrows(g) {
  // ---- names and words
  for (const [id, X] of Object.entries(ARROW_TEXT)) {
    const s = SKILLS[id]; if (!s) continue;
    s.name = X.name; if (s.cat) s.cat.name = X.name;
    const d = X.desc?.(s) || NEW_DESC[id]?.(s); if (d) { s.desc = d; if (s.cat) s.cat.desc = d; }
    if (s.cat?.tags && !s.cat.tags.includes('arrow')) { s.cat.tags = [...s.cat.tags, 'arrow']; s.tags = s.cat.tags; }
  }
  for (const [id, f] of Object.entries(NEW_DESC)) { const s = SKILLS[id]; if (s) { const d = f(s); s.desc = d; if (s.cat) s.cat.desc = d; } }

  // ---- leaps and dashes: an arrow at every foe struck; the leaps' landings an arrowfall
  wrapRun('skill_011', (c) => arrowsOnHooks(c, { look: LOOK.wind, trail: '#d8f4ff', land: { n: 10, r: 2.2 } }));
  wrapRun('skill_023', (c) => {
    arrowsOnHooks(c, { look: LOOK.wind, trail: '#bff0ff', land: { n: 12, r: 2.4 } });
    c.at(.42, null, () => { const p = c.p, from = handOf(p); for (const f of c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: 7, cap: 4 })) flyArrow(c.kit, from, chest(f), { look: LOOK.wind, speed: 60, trail: '#bff0ff' }); play('bow_twang', .7); });
  });
  wrapRun('skill_056', (c) => {
    arrowsOnHooks(c, { look: LOOK.gold, trail: '#ffe9a0', land: { n: 14, r: 2.6 } });
    c.at(.1, null, () => arrowNova(c.kit, c.p.pos, 8, 2.6, { look: LOOK.gold, trail: '#ffe9a0', y: .5, speed: 22 }));
  });
  wrapRun('skill_039', (c) => {
    arrowsOnHooks(c, { look: LOOK.bolt, trail: '#a8d8ff' });
    c.at(.02, null, () => { const p = c.p, f = p.facing, from = handOf(p); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const a = f + s * (1.2 + i * .25); flyArrow(c.kit, from, { x: p.pos.x + Math.sin(a) * 6, y: from.y - .3, z: p.pos.z + Math.cos(a) * 6 }, { look: LOOK.bolt, speed: 55, delay: i * .06, trail: '#a8d8ff' }); } play('bow_twang', .6); });
  });
  wrapRun('skill_062', (c) => {
    arrowsOnHooks(c, { look: LOOK.wind, trail: '#bff0ff' });
    c.at(.03, null, () => { const p = c.p, f = p.facing, from = handOf(p); for (let i = -2; i <= 2; i++) { const a = f + i * .14; flyArrow(c.kit, from, { x: p.pos.x + Math.sin(a) * 13, y: from.y, z: p.pos.z + Math.cos(a) * 13 }, { look: LOOK.wind, speed: 45, delay: Math.abs(i) * .03, trail: '#bff0ff' }); } play('bow_twang', .9); });
  });
  // ---- Steady Aim: three golden arrows circle her shoulders, then slip into her bow
  wrapRun('skill_006', (c) => {
    play('bow_draw', { sp: .9 });
    arrowOrbit(c.kit, c.p, 3, 1.1, { look: LOOK.gold, r: .85, y: 1.45, spin: 6, shrink: true, onEnd: (at) => c.kit.flash(at, { color: '#fff2c0', r: .5, life: .12 }) });
  });
  // ---- Silver Trap: a silver arrow shot into the ground arms it; its burst is a rain of silver arrows
  wrapRun('skill_080', (c) => {
    const pt = c.point || c.aimPoint?.(c.e.range || 8); if (!pt) return;
    const gy = groundY(g, pt.x, pt.z, pt.y);
    flyArrow(c.kit, handOf(c.p), { x: pt.x, y: gy + .25, z: pt.z }, { look: LOOK.silver, speed: 38, arc: 1.2, trail: '#dfe8ff', delay: .12, stay: 1.3 });
    play('bow_twang', .9);
    const imp0 = c.hooks?.impact; if (c.hooks) c.hooks.impact = (cc, h, ctr, foes, i) => { imp0?.(cc, h, ctr, foes, i); arrowRing(c.kit, g, ctr, 12, (c.e.radius || 3) * .7, { look: LOOK.silver, trail: '#dfe8ff', h: 6, stay: .5 }); };
  });
  // ---- Constellation Lock: four star arrows circle the foe, line up and strike (the blow is the runner's, at its own time)
  wrapRun('skill_084', (c) => {
    const f = c.markTgt; if (!f) return;
    const at = (c.e.hits?.[0]?.at ?? 1) - .12;
    arrowOrbit(c.kit, { get pos() { return alive(f) ? f.pos : c.point || f.pos; } }, 4, at, { look: LOOK.star, r: 1.5, y: 1.3, spin: 5, inward: true,
      onEnd: (pos) => { const to = chest(f); flyArrow(c.kit, pos, to, { look: LOOK.star, speed: 30, trail: '#bfe4ff' }); } });
    play('bow_draw', { sp: 1.2 });
  });

  // ---- the old casts (online only: the campaign never runs this file)
  // Zephyr's ring: the gust's burst (skillbook.js zephyr, at .45 s) is a ring of wind arrows flying out of her
  const z0 = castOf('zephyr');
  if (z0 && !z0._arrows) {
    const z1 = (gg, p, s, tgt) => { const kit = gg.skillCore?.kit; if (kit) { arrowNova(kit, p.pos, 12, s.radius || 4.5, { look: LOOK.wind, trail: '#bff0d8', delay: .4, speed: 26 }); setTimeout(() => play('bow_twang', .8), 380); } return z0(gg, p, s, tgt); };
    z1._arrows = true; addCast('zephyr', z1);
  }
  // Chain-Lightning Arrows: three lightning arrows spin round her and dive into her quiver as the charge takes
  const c0 = castOf('chain');
  if (c0 && !c0._arrows) {
    const c1 = (gg, p, s, tgt) => {
      const kit = gg.skillCore?.kit;
      if (kit) arrowOrbit(kit, p, 3, .7, { look: LOOK.bolt, r: .9, y: 1.4, spin: 9, shrink: true, onEnd: (at) => { flyArrow(kit, at, { x: p.pos.x - Math.sin(p.facing) * .25, y: p.pos.y + 1.3, z: p.pos.z - Math.cos(p.facing) * .25 }, { look: LOOK.bolt, speed: 20, trail: '#a8d8ff' }); } });
      return c0(gg, p, s, tgt);
    };
    c1._arrows = true; addCast('chain', c1);
  }
  return { flyArrow, arrowRing, arrowNova, arrowOrbit };
}
export { runStd };
