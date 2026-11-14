// BETA ONLINE JOBS, phase 7 (Roy's jobs spec, SerpentsOath_Jobs.md 11 "job 2-5", 4.4, 12; Roy 28.10: "make it look good"): the
// mage's 37 new skills of tiers 2-5 (both paths) as catalog entries (skillcat.js format) with their own packs here: the look,
// the sound, the icon, and what each does past the blows the runner deals (heals, shields, fields, the party). js/online/jobs/
// mage.js registers them (SKILLS, the cast table, the packs, the icons) and fills MG, the live state they read. ONLINE ONLY.
// The budget a skill's blows share (7.1) is magedata.js MT[id].beu; mage.js scales the `hits` to it (and to the masteries) as
// she plays; a skill that deals its own blows (fields, torches, the ultimates' faces) reads MG.B(id) for its budget now.
import * as THREE from '../../three.module.min.js';
import { L } from '../../text.js';
import { audio } from '../../audio.js';
import { orbMesh } from '../jobmodels.js';
import { runStd } from '../../skillstd.js';
import { HEAL, PARTY } from './magedata.js';
import { hitR } from '../../hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)

const PI = Math.PI, TAU = PI * 2;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const play = (n, o) => { try { audio.sfxPlay(n, typeof o === 'number' ? { vol: o } : o); } catch { /* audio not started */ } };
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const topOf = (e, k = .6) => ({ x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) * k, z: e.pos.z });
const hand = (p) => { const h = p.rig?.handR; if (h) { const v = V3(); h.getWorldPosition(v); return v; } return V3(p.pos.x + Math.sin(p.facing) * .4, p.pos.y + 1.25, p.pos.z + Math.cos(p.facing) * .4); };
const own = (m) => { m.material.userData.own = true; m.geometry.userData.own = true; return m; };
const glow = (geo, color, op = .85) => own(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
const spawn = (g, pos, n, o) => g.fx?.spawn?.(V3(pos.x, pos.y, pos.z), n, o);

// the live state mage.js fills: { g, A (allies.js), B(id) budget now, kNow(), healK(h, o), elOn(e, el), chill(e), shock(e),
// mark(e, t), dot(c, e, spec), pseudo(c), party(r, fx, o), healPct(h, pct, o), leech(c, foes, beu, share, who), overloadOn(),
// echo, ...} (set at install)
export const MG = {};

// ------------------------------------------------------------------------------------------- the entries
// beu in hits: shares of 1 (mage.js scales them to MT[id].beu); custom blows read MG.B(id)
const H_ = (o) => o;
export const NEW = [
  // ---- tier 2, both paths
  H_({ id: 'mag_dispel', el: 'void', tags: ['utility', 'dispel'], tgt: 'self', anim: 'cast', dur: .5, hits: [], onMove: true,
    name: L('ביטול כישוף', 'Dispel'),
    desc: L('גל סגול ב־6 מטרים: מסיר חיזוק אחד מכל אויב (זעם, שריון, חומה) ומנקה החלשה אחת מכל בעל ברית (וממך): האטה, רעל או בעירה.', 'A violet wave out to 6 m: it strips one blessing from every foe (a rage, a shell, a wall) and clears one hindrance from every ally (and you): a slow, a poison or a burn.') }),
  H_({ id: 'mag_mana_font', el: 'water', tags: ['buff', 'party', 'mana'], tgt: 'self', anim: 'heal', dur: .5, hits: [], onMove: true,
    name: L('מעיין המאנה', 'Mana Font'),
    desc: L('מעיין של אור כחול עולה ממך: את ובעלי הברית ב־8 מטרים מקבלים בחזרה 25% מהמאנה על פני 4 שניות.', 'A spring of blue light rises from you: you and your allies within 8 m win back 25% of your mana over 4 s.') }),
  // ---- tier 2, Hecate
  H_({ id: 'mag_twin_bolt', el: 'void', tags: ['magic', 'basic', 'projectile', 'multi'], basic: true, tgt: 'self', anim: 'cast', dur: .3, hits: [], onMove: true,
    name: L('בריח כפול', 'Twin Bolt'),
    desc: L('הכישוף הבסיסי שלך (במקום המכה הרגילה, עם שרביט או מטה): שני בריחי קסם; הראשון ביעד, השני קופץ לאויב הקרוב אליו (אין כזה: שוב ביעד). היסוד שלהם הוא של הכישוף האחרון שהטלת, והם משאירים שכבה קטנה שלו.', 'Your basic spell (in place of the basic attack, with a wand or a staff): two magic bolts; the first at the foe, the second jumps to the foe nearest it (none: the same foe again). They take the element of the last spell you cast and leave a small layer of it.') }),
  // ---- tier 2, Asclepius
  H_({ id: 'heal_asclepius_touch', el: 'light', tags: ['heal', 'cleanse'], tgt: 'self', anim: 'heal', dur: .4, hits: [], onMove: true,
    name: L('מגע אסקלפיוס', "Asclepius' Touch"),
    desc: L('נחש של אור ירוק נכרך על בעל הברית הפצוע ביותר ב־15 מטרים (או עלייך): 25% מהחיים שלו מיד, עוד 10% על פני 4 שניות, ומנקה ממנו החלשה אחת.', "A serpent of green light coils round the most wounded ally within 15 m (or you): 25% of their health at once, 10% more over 4 s, and one hindrance cleared.") }),
  H_({ id: 'heal_serpent_dart', el: 'poison', tags: ['magic', 'basic', 'projectile', 'heal'], basic: true, tgt: 'self', anim: 'cast', dur: .3, hits: [], onMove: true,
    name: L('חץ הנחש', 'Serpent Dart'),
    desc: L('הכישוף הבסיסי של המרפאה: חץ ירוק בצורת נחש שפוגע, ובעל הברית עם הכי מעט חיים ב־10 מטרים (גם את) מתרפא ב־60% מהנזק.', "The healer's basic spell: a green serpent-shaped dart that strikes, and the ally with the least health within 10 m (you too) heals for 60% of the damage.") }),
  H_({ id: 'heal_aegis', el: 'light', tags: ['shield', 'party'], tgt: 'self', anim: 'aegis', dur: .4, hits: [], onMove: true,
    name: L('האגיס של אתנה', "Athena's Aegis"),
    desc: L('מגן הזהב של אתנה על בעל הברית הפצוע ביותר ב־15 מטרים (או עלייך): בולע נזק בשווי 12% מהחיים שלו ל־6 שניות.', "Athena's golden shield on the most wounded ally within 15 m (or you): it swallows damage worth 12% of their health for 6 s.") }),
  H_({ id: 'heal_winged_sandals', el: 'wind', tags: ['buff', 'party', 'speed'], tgt: 'self', anim: 'cast', dur: .4, hits: [], onMove: true,
    name: L('סנדלי הכנף', 'Winged Sandals'),
    desc: L('כנפיים קטנות של הרמס על הקרסוליים: את והפארטי ב־12 מטרים מקבלים 12% מהירות התקפה ו־15% מהירות תנועה ל־8 שניות.', "Hermes' little wings at the ankles: you and the party within 12 m gain 12% attack speed and 15% movement speed for 8 s.") }),
  H_({ id: 'heal_sun_dart', el: 'light', tags: ['magic', 'line', 'heal'], tgt: 'line', range: 9, width: 1.3, cap: 6, anim: 'cast', dur: .5, hits: [{ at: .22, beu: 1 }],
    name: L('חץ השמש של אפולו', "Apollo's Sun-Dart"),
    desc: L('חץ אור קצר בקו של 9 מטרים: פוגע באויבים, ובעל הברית הקרוב ביותר ליעד (גם את) מתרפא ב־50% מהנזק.', 'A short dart of light along a 9 m line: it strikes foes, and the ally nearest the target (you too) heals for 50% of the damage.') }),
  // ---- tier 3, Hecate
  H_({ id: 'mag_triad_bolt', el: 'void', tags: ['magic', 'basic', 'projectile', 'multi'], basic: true, tgt: 'self', anim: 'cast', dur: .3, hits: [], onMove: true,
    name: L('שלישיית הקטה', "Hecate's Triad"),
    desc: L('הכישוף הבסיסי שלך: שלושה בריחים במניפה, אש, קרח וברק. כל אחד מחפש אויב משלו (אין: את היעד) ומחיל את היסוד שלו.', 'Your basic spell: three bolts in a fan, fire, ice and lightning. Each seeks a foe of its own (none: the target) and applies its element.') }),
  H_({ id: 'mag_elemental_overload', el: 'chaos', tags: ['buff', 'element'], tgt: 'self', anim: 'fate', dur: .4, hits: [], onMove: true,
    name: L('עומס יסודות', 'Elemental Overload'),
    desc: L('8 שניות: כל יסוד שונה שאת מחילה (אש, קרח, ברק) מוסיף 6% לכישופים (עד 18%), והתגובות פועלות בכל מכה, לא רק בכבדות.', 'For 8 s: every different element you apply (fire, ice, lightning) adds 6% to your spells (up to 18%), and the reactions fire on every blow, not only heavy ones.') }),
  // ---- tier 3, Asclepius
  H_({ id: 'heal_holy_lance', el: 'light', tags: ['magic', 'line', 'heal'], tgt: 'line', range: 14, width: 1.4, cap: 8, anim: 'throw', dur: .55, hits: [{ at: .3, beu: 1 }],
    name: L('רומח האור', 'Holy Lance'),
    desc: L('רומח של אור לבן בקו של 14 מטרים: נזק לאויבים, ו־50% מהנזק מרפא את בעלי הברית שליד היעד (5 מטרים, גם את).', 'A lance of white light along a 14 m line: damage to the foes, and 50% of it heals the allies near the target (5 m, you too).') }),
  H_({ id: 'heal_dawn_ray', el: 'light', tags: ['magic', 'basic', 'heal'], basic: true, tgt: 'self', anim: 'cast', dur: .3, hits: [], onMove: true,
    name: L('קרן השחר', 'Dawn Ray'),
    desc: L('הכישוף הבסיסי של המרפאה: קרן אור קצרה ליעד (12 מטרים). בעלי ברית שעומדים בין המרפאה ליעד מתרפאים ב־50% מהנזק.', "The healer's basic spell: a short ray of light at the foe (12 m). Allies standing between the healer and the foe heal for 50% of the damage.") }),
  H_({ id: 'heal_staff_of_asclepius', el: 'poison', tags: ['heal', 'party', 'field', 'ult'], tgt: 'self', anim: 'summon', dur: 1, slot: 'ult', ult: 2, hits: [],
    name: L('המטה של אסקלפיוס', 'Staff of Asclepius'),
    desc: L('את נועצת באדמה מטה עם נחש ל־10 שניות, שדה של 10 מטרים: בעלי ברית בתוכו מתרפאים 3% לשנייה ומנוקים מרעל ומהאטות, ומי שאמור ליפול בתוכו קם עם 30% חיים (פעם אחת).', 'You drive a serpent staff into the ground for 10 s, a field of 10 m: allies inside heal 3% a second and are cleared of poison and slows, and whoever would fall inside it rises with 30% health (once).') }),
  H_({ id: 'heal_healing_spring', el: 'water', tags: ['heal', 'party', 'field'], tgt: 'self', anim: 'heal', dur: .5, hits: [], onMove: true,
    name: L('מעיין המרפא', 'Healing Spring'),
    desc: L('מעיין של 5 מטרים פורץ מהאדמה ל־8 שניות: בעלי ברית בתוכו (גם את) מתרפאים 3% לשנייה ומנוקים מרעל.', 'A spring of 5 m bursts from the ground for 8 s: allies inside it (you too) heal 3% a second and are cleared of poison.') }),
  // ---- tier 4, Hecate
  H_({ id: 'mag_moonfire_bolt', el: 'void', tags: ['magic', 'basic', 'projectile'], basic: true, tgt: 'self', anim: 'cast', dur: .3, hits: [], onMove: true,
    name: L('אש הירח', 'Moonfire Bolt'),
    desc: L('הכישוף הבסיסי שלך: בריח כסוף־סגול. כל פגיעה שלישית באותו יעד מתפוצצת בטבעת קטנה (2.5 מטרים) של אש ירח.', 'Your basic spell: a silver-violet bolt. Every third hit on the same foe bursts in a small ring (2.5 m) of moonfire.') }),
  H_({ id: 'mag_three_faces', el: 'chaos', tags: ['magic', 'aoe', 'ult', 'element'], tgt: 'self', anim: 'ult', dur: 3, slot: 'ult', ult: 3, hits: [], radius: 12,
    name: L('שלושת פני הקטה', 'Three Faces of Hecate'),
    desc: L('הפסל המשולש של הקטה קם מאחורייך, וכל פנים בתורם מכים ב־12 מטרים: פני האש מטר להבות (בעירה), פני הקרח טבעת הקפאה (צינה מלאה), ופני הברק שלוש מכות (הלם חשמלי).', "Hecate's threefold statue rises behind you, and each face in turn strikes within 12 m: the face of fire a rain of flames (burning), the face of ice a freezing ring (a full chill), and the face of lightning three strikes (shock).") }),
  H_({ id: 'mag_hecate_torches', el: 'fire', tags: ['magic', 'fire', 'dot', 'summon'], tgt: 'self', anim: 'summon', dur: .5, hits: [], onMove: true,
    name: L('הלפידים של הקטה', "Hecate's Torches"),
    desc: L('שלוש להבות סגולות מקיפות אותך 8 שניות ויורות לבד באויבים ב־10 מטרים: 12 יריות, וכל אחת מציתה.', 'Three violet flames circle you for 8 s and shoot by themselves at foes within 10 m: 12 shots, each one setting its foe alight.') }),
  // ---- tier 4, Asclepius
  H_({ id: 'heal_paean', el: 'light', tags: ['heal', 'party'], tgt: 'self', anim: 'heal', dur: .6, hits: [], onMove: true,
    name: L('פאיאן', 'Paean'),
    desc: L('מזמור לאפולו המרפא: כל בעלי הברית ב־20 מטרים (גם את) מתרפאים 20% מיד ועוד 5% על פני 5 שניות.', 'A hymn to Apollo the healer: every ally within 20 m (you too) heals 20% at once and 5% more over 5 s.') }),
  H_({ id: 'heal_laurel_dart', el: 'light', tags: ['magic', 'basic', 'projectile', 'shield'], basic: true, tgt: 'self', anim: 'cast', dur: .3, hits: [], onMove: true,
    name: L('עלה הדפנה', 'Laurel Dart'),
    desc: L('הכישוף הבסיסי של המרפאה: עלה דפנה זהוב שפוגע, ונותן לבעל הברית הקרוב (או לך) מגן קטן: 2% מהחיים, נערם עד 6%, ל־6 שניות.', "The healer's basic spell: a golden laurel leaf that strikes and gives the nearest ally (or you) a small shield: 2% of their health, stacking up to 6%, for 6 s.") }),
  H_({ id: 'heal_helios_chariot', el: 'fire', tags: ['magic', 'line', 'heal', 'field'], tgt: 'line', range: 14, width: 2.4, cap: 8, anim: 'cast', dur: .7, hits: [{ at: .35, beu: 1, heavy: true }],
    name: L('המרכבה של הליוס', "Helios' Chariot"),
    desc: L('מרכבת אש של הליוס חוצה קו של 14 מטרים: פוגעת באויבים ומשאירה שובל אור ל־4 שניות שמרפא בעלי ברית עליו 2% לשנייה.', "Helios' fiery chariot crosses a 14 m line: it strikes the foes and leaves a trail of light for 4 s that heals allies on it 2% a second.") }),
  H_({ id: 'heal_apollos_sunrise', el: 'celestial', tags: ['heal', 'party', 'buff', 'ult'], tgt: 'self', anim: 'rise', dur: 1.4, slot: 'ult', ult: 3, hits: [],
    name: L('הזריחה של אפולו', "Apollo's Sunrise"),
    desc: L('שמש עולה מאחורייך: כל הפארטי ב־20 מטרים (גם את) מתרפא 50%, חסין לנזק 2 שניות ומקבל 15% נזק ל־10 שניות.', 'A sun rises behind you: the whole party within 20 m (you too) heals 50%, is immune to damage for 2 s and gains 15% damage for 10 s.') }),
  H_({ id: 'heal_song_of_muse', el: 'celestial', tags: ['buff', 'party'], tgt: 'self', anim: 'heal', dur: .6, hits: [], onMove: true,
    name: L('שיר המוזה', 'Song of the Muse'),
    desc: L('נבל של מוזה מנגן: את והפארטי ב־15 מטרים מקבלים 12% נזק, וזמני ההמתנה שלכם רצים 10% מהר יותר, ל־10 שניות.', "A muse's lyre plays: you and the party within 15 m gain 12% damage, and your cooldowns run 10% faster, for 10 s.") }),
  H_({ id: 'heal_breath_of_asclepius', el: 'light', tags: ['revive', 'party'], tgt: 'self', anim: 'heal', dur: 3, hits: [],
    name: L('הנשימה של אסקלפיוס', 'Breath of Asclepius'),
    desc: L('החייאה: את מתכופפת 3 שניות מעל בעל ברית שנפל (12 מטרים), והוא קם עם 40% מהחיים.', 'Revival: you kneel 3 s over a fallen ally (12 m), and they rise with 40% of their health.') }),
  // ---- tier 5, Hecate
  H_({ id: 'mag_primordial_flame', el: 'fire', tags: ['magic', 'fire', 'splash', 'projectile'], tgt: 'self', anim: 'fireball', dur: 1.1, hits: [], radius: 3.5,
    name: L('הלהבה הקדמונית', 'Primordial Flame'),
    desc: L('כדור אש שגדל בידייך 0.8 שניות ונזרק: מתפוצץ ביעד בגודלו (3.5 מטרים) ומשאיר בעירה.', 'A fireball that grows in your hands for 0.8 s and is hurled: it bursts on the foe at its full size (3.5 m) and leaves a burn.') }),
  H_({ id: 'mag_chaos_shard', el: 'chaos', tags: ['magic', 'basic', 'projectile', 'element'], basic: true, tgt: 'self', anim: 'cast', dur: .3, hits: [], onMove: true,
    name: L('רסיס הכאוס', 'Chaos Shard'),
    desc: L('הכישוף הבסיסי שלך: רסיס של ריק שפוגע ומחיל את שלושת היסודות בבת אחת, שכבה קטנה מכל אחד.', 'Your basic spell: a shard of the void that strikes and applies all three elements at once, a small layer of each.') }),
  H_({ id: 'mag_absolute_zero', el: 'ice', tags: ['magic', 'aoe', 'control', 'ice', 'shatter'], tgt: 'self', anim: 'quake', dur: .9, radius: 6, cap: 12, hits: [{ at: .35, beu: .7 }, { at: 1.0, beu: .3, heavy: true }],
    cc: [{ k: 'freeze', dur: 2, elite: .5, bossSlow: [.2, 3] }],
    name: L('האפס המוחלט', 'Absolute Zero'),
    desc: L('התפרצות קרח של 6 מטרים: אויבים רגילים קופאים 2 שניות, ורגע אחרי כן הכפור מתנפץ עליהם. בזמן הזה כל מכה בקפוא מנפצת אותו. בוס: 20% פחות מהירות וצינה מלאה.', 'A 6 m burst of ice: ordinary foes freeze for 2 s, and a moment later the frost shatters on them. Meanwhile any blow on a frozen foe shatters it. A boss: 20% slower and a full chill.') }),
  H_({ id: 'mag_zeus_judgment', el: 'lightning', tags: ['magic', 'aoe', 'lightning', 'shock'], tgt: 'point', range: 16, radius: 3.5, cap: 8, tele: true, anim: 'thunder', dur: .9, hits: [{ at: .3, beu: 1 / 3, heavy: true }, { at: .55, beu: 1 / 3, heavy: true }, { at: .8, beu: 1 / 3, heavy: true }],
    name: L('משפט זאוס', "Zeus' Judgment"),
    desc: L('שלוש מכות ברק של זאוס על נקודת היעד (3.5 מטרים), כל אחת מחילה הלם חשמלי.', "Three of Zeus' lightning strikes on the target spot (3.5 m), each applying shock.") }),
  H_({ id: 'mag_chaos_rift', el: 'chaos', tags: ['magic', 'aoe', 'control', 'pull'], tgt: 'point', range: 14, radius: 5, cap: 10, tele: true, anim: 'summon', dur: .7, hits: [{ at: .3, beu: 1 / 8, n: 8, every: .5 }],
    cc: [{ k: 'pull', amt: 1.4, elite: .5, boss: 0, every: 1, center: true }],
    name: L('הסדק של הכאוס', 'Chaos Rift'),
    desc: L('קרע של ריק נפתח על נקודת היעד ל־4 שניות: מושך פנימה אויבים ב־5 מטרים ונוגס בהם שמונה פעמים.', 'A rift of the void opens on the target spot for 4 s: it drags in foes within 5 m and bites them eight times.') }),
  H_({ id: 'mag_elemental_convergence', el: 'chaos', tags: ['magic', 'aoe', 'element'], tgt: 'self', anim: 'fate', dur: .8, hits: [], radius: 10,
    name: L('התכנסות היסודות', 'Elemental Convergence'),
    desc: L('צורכת את הבעירה, הצינה וההלם החשמלי מכל אויב ב־10 מטרים ומפוצצת אותם: הנזק גדל בכל יסוד שנצרך (עד שלושה).', 'Consumes the burning, chill and shock on every foe within 10 m and detonates them: the damage grows with every element consumed (up to three).') }),
  H_({ id: 'mag_spell_echo', el: 'void', tags: ['buff'], tgt: 'self', anim: 'fate', dur: .4, hits: [], onMove: true,
    name: L('הד הכישוף', 'Spell Echo'),
    desc: L('שני הכישופים הבאים שלך (לא בסיסי ולא אולטימייט) חוזרים מעצמם רגע אחרי כן, בחצי העוצמה.', 'Your next two spells (not a basic one, not an ultimate) repeat by themselves a moment later, at half strength.') }),
  // ---- tier 5, Asclepius
  H_({ id: 'heal_panacea', el: 'light', tags: ['heal', 'cleanse'], tgt: 'self', anim: 'heal', dur: .6, hits: [], onMove: true,
    name: L('פנקיאה', 'Panacea'),
    desc: L('פנקיאה, אלת התרופה לכול: בעל הברית הפצוע ביותר ב־15 מטרים (או את) מתרפא עד הסוף, מנוקה מהכול ומוגן מהחלשות ל־3 שניות.', 'Panacea, goddess of the cure for all: the most wounded ally within 15 m (or you) heals fully, is cleared of everything and is sheltered from hindrances for 3 s.') }),
  H_({ id: 'heal_elysian_dart', el: 'celestial', tags: ['magic', 'basic', 'projectile', 'heal'], basic: true, tgt: 'self', anim: 'cast', dur: .3, hits: [], onMove: true,
    name: L('חץ האליסיון', 'Elysian Dart'),
    desc: L('הכישוף הבסיסי של המרפאה: חץ אור לבן שפוגע, ומרפא את בעלי הברית ב־6 מטרים סביב היעד ב־40% מהנזק, מתחלק ביניהם.', "The healer's basic spell: a dart of white light that strikes and heals the allies within 6 m of the foe for 40% of the damage, shared among them.") }),
  H_({ id: 'heal_light_of_judgment', el: 'light', tags: ['magic', 'line', 'heal'], tgt: 'line', range: 16, width: 2, cap: 10, anim: 'cast', dur: .6, hits: [{ at: .3, beu: 1 }],
    name: L('אור הדין', 'Light of Judgment'),
    desc: L('קרן אור בקו של 16 מטרים: פוגעת באויבים בדרך ומרפאת 6% את בעלי הברית שעומדים בה.', 'A ray of light along a 16 m line: it strikes the foes in its way and heals the allies standing in it by 6%.') }),
  H_({ id: 'heal_solar_flare', el: 'light', tags: ['magic', 'aoe', 'control', 'heal', 'blind'], tgt: 'self', anim: 'rise', dur: .6, radius: 7, cap: 12, hits: [{ at: .3, beu: 1 }],
    name: L('התלקחות השמש', 'Solar Flare'),
    desc: L('התפרצות אור של 7 מטרים: פוגעת ומסנוורת אויבים (מחטיאים 20% מהמכות ל־3 שניות; בוס: 10%), ובעלי ברית בפנים (גם את) מתרפאים 8%.', 'A 7 m burst of light: it strikes and blinds the foes (they miss 20% of their blows for 3 s; a boss 10%), and allies inside (you too) heal 8%.') }),
  H_({ id: 'heal_gift_of_hebe', el: 'celestial', tags: ['buff', 'party', 'cooldown'], tgt: 'self', anim: 'heal', dur: .5, hits: [], onMove: true,
    name: L('המתנה של הבה', 'Gift of Hebe'),
    desc: L('הבה, אלת הנעורים, מוזגת: כל זמני ההמתנה של בעל ברית אחד (הקרוב, או את) מתקצרים ב־30% (לא האולטימייט).', 'Hebe, goddess of youth, pours: every cooldown of one ally (the nearest, or you) is cut by 30% (not the ultimate).') }),
  H_({ id: 'heal_eternal_aegis', el: 'light', tags: ['shield', 'party'], tgt: 'self', anim: 'aegis', dur: .5, hits: [], onMove: true,
    name: L('האגיס הנצחי', 'Eternal Aegis'),
    desc: L('המגן של אתנה נפרש על כל הפארטי ב־12 מטרים (גם עלייך): מחסום של 15% מהחיים ל־6 שניות.', "Athena's shield spreads over the whole party within 12 m (you too): a barrier of 15% of their health for 6 s.") }),
  H_({ id: 'heal_elysian_fields', el: 'celestial', tags: ['heal', 'party', 'field', 'buff'], tgt: 'self', anim: 'summon', dur: .6, hits: [], onMove: true,
    name: L('שדות האליסיון', 'Elysian Fields'),
    desc: L('שדה פורח של 12 מטרים ל־10 שניות: בעלי ברית בתוכו (גם את) מתרפאים 2% לשנייה ומקבלים 10% נזק, ואויבים בו מואטים ב־25%.', 'A blooming field of 12 m for 10 s: allies inside (you too) heal 2% a second and gain 10% damage, and foes in it are slowed by 25%.') }),
];
export const NEW_BY = Object.fromEntries(NEW.map((e) => [e.id, e]));
export const BASIC_IDS = NEW.filter((e) => e.basic).map((e) => e.id);

// ------------------------------------------------------------------------------------------- shared looks
function serpentCoil(c, pos, color = '#8affa0', life = 1.2, r = .7) { // a serpent of light coiling up round someone
  const g = c.g, n = 26;
  c.kit.raw.add(null, life, (e, k) => { const t = e.t; for (let i = 0; i < 2; i++) { const q = (t / life * 1.4 + i / n) % 1, a = q * TAU * 3; spawn(g, { x: pos.x + Math.sin(a) * r * (1 - q * .4), y: (pos.y ?? 0) + .1 + q * 2.4, z: pos.z + Math.cos(a) * r * (1 - q * .4) }, 1, { colors: [color, '#ffffff'], speed: .2, life: .45, gravity: 0, size: .13 }); } void k; });
}
function lightColumn(c, pos, color, life = 1, h = 6, r = .6) { // a tall column of light on the ground
  const m = glow(new THREE.CylinderGeometry(r, r * 1.3, h, 12, 1, true), color, .5); m.material.side = THREE.DoubleSide;
  const y = c.kit.raw.ground(pos.x, pos.z, pos.y ?? 0); m.position.set(pos.x, y + h / 2, pos.z);
  return c.kit.raw.add(m, life, (e, k) => { m.material.opacity = .55 * (k < .2 ? k / .2 : 1 - (k - .2) / .8); m.scale.set(1 + k * .3, 1, 1 + k * .3); m.rotation.y += .05; });
}
function dome(c, pos, color, r, life) {
  const m = glow(new THREE.SphereGeometry(r, 18, 10, 0, TAU, 0, PI / 2), color, .25); m.material.side = THREE.DoubleSide;
  m.position.set(pos.x, c.kit.raw.ground(pos.x, pos.z, pos.y ?? 0), pos.z);
  return c.kit.raw.add(m, life, (e, k) => { m.material.opacity = .22 * (k < .1 ? k / .1 : k > .8 ? (1 - k) / .2 : 1) * (1 + .2 * Math.sin(e.t * 6)); });
}
// Athena's Aegis: a round hoplite shield (aspis) of gold, bronze-rimmed, swinging in before `h` (facing away from the caster,
// or ahead of her on herself), held a moment, then shrinking into them
const ASPIS_G = {};
function aspis(c, h, p) {
  const G = ASPIS_G; G.d ||= new THREE.CircleGeometry(.62, 24); G.r ||= new THREE.RingGeometry(.58, .74, 24); G.b ||= new THREE.CircleGeometry(.15, 12);
  const grp = new THREE.Group(), mk = (geo, color, op, z) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, fog: false })); m.material.userData.own = true; m.position.z = z; grp.add(m); return m; };
  const parts = [[mk(G.d, '#ffe08a', .7, 0), .7], [mk(G.r, '#c8902a', .95, .01), .95], [mk(G.b, '#fff6d8', 1, .02), 1]];
  const dx = h.pos.x - p.pos.x, dz = h.pos.z - p.pos.z, f = Math.hypot(dx, dz) > .5 ? Math.atan2(dx, dz) : p.facing;
  c.kit.raw.add(grp, .95, (e, k, dt, cam) => {
    const into = k > .7 ? (k - .7) / .3 : 0, out = .85 * (1 - into), sw = Math.max(0, 1 - e.t / .18);
    grp.position.set(h.pos.x + Math.sin(f) * out, (h.pos.y ?? p.pos.y) + 1.15, h.pos.z + Math.cos(f) * out); if (cam) { grp.quaternion.copy(cam.quaternion); grp.rotateY(sw * 1.6); } else grp.rotation.set(0, f + sw * 1.6, 0); // (its face to the eye: a round shield, not a sliver)
    grp.scale.setScalar(Math.max(.01, Math.min(1, e.t / .14) * (1 - into * .8)));
    for (const [m, op] of parts) m.material.opacity = op * (1 - into);
  });
}
// Eternal Aegis: a halo of gold turning over an ally's head while the dome holds
const HALO_G = {};
function halo(c, h, p) {
  HALO_G.g ||= new THREE.RingGeometry(.34, .46, 24);
  const m = new THREE.Mesh(HALO_G.g, new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: .9, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false })); m.material.userData.own = true; m.rotation.x = -PI / 2; // (the ring is shared: only the material is the cast's)
  c.kit.raw.add(m, 1.1, (e, k) => { m.position.set(h.pos.x, (h.pos.y ?? p.pos.y) + (h.T?.height || 1.8) + .35 + Math.sin(e.t * 4) * .04, h.pos.z); m.rotation.z = e.t * 3; m.material.opacity = .9 * Math.min(1, e.t * 6) * (k > .75 ? (1 - k) / .25 : 1); });
}
function ray(c, a, b, color, life = .25, w = .16) { // a straight beam of light from a to b
  const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), m = glow(new THREE.BoxGeometry(w, w, len), color, .9), core = glow(new THREE.BoxGeometry(w * .4, w * .4, len), '#ffffff', 1);
  const grp = new THREE.Group(); grp.add(m, core); grp.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); grp.lookAt(b.x, b.y, b.z);
  return c.kit.add(grp, life, (e, k) => { m.material.opacity = .9 * (1 - k); core.material.opacity = 1 - k; grp.scale.set(1 - k * .6, 1 - k * .6, 1); });
}
const healGlow = (c, h, color = '#8affa0') => { c.kit.raw.flash({ x: h.pos.x, y: (h.pos.y ?? c.kit.raw.ground(h.pos.x, h.pos.z)) + 1.2, z: h.pos.z }, { color, r: 1.4, life: .3 }); c.kit.raw.shock(h.pos, { color, r0: .3, r1: 1.4, life: .45 }); };
// a long field's own blows and heals run on the world clock (g.updaters), past the cast
const every = (g, dur, step, fn) => { let t = 0, acc = 0; g.updaters?.push({ fn: (dt) => { if (g.player?.dead && !fn.keep) return false; t += dt; acc += dt; while (acc >= step) { acc -= step; fn(t); } return t < dur; } }); };

// ------------------------------------------------------------------------------------------- the packs
export const RUN = {
  // ---- shared
  mag_dispel(c) {
    const p = c.p, g = c.g, R = PARTY.mag_dispel.r; play('magic', 1); play('ward_drain', .6);
    c.kit.wall(p.pos, { color: '#b08aff', r0: .5, r1: R, h: 1, life: .5, layers: 4 }); c.kit.shock(p.pos, { color: '#e0ccff', r0: .4, r1: R, life: .55 });
    c.kit.runes(p.pos, { n: 8, r: 2.2, color: '#b08aff', life: 1, rise: 1.2, out: 1.4 });
    c.at(.18, 'impact', () => {
      let n = 0;
      for (const e of g.enemies || []) { if (!alive(e) || flat(e.pos, p.pos) > R + hitR(e)) continue; if (MG.strip(e)) { n++; c.kit.flash(topOf(e, 1.05), { color: '#ff5ad8', r: 1.2, life: .3 }); c.kit.shock(e.pos, { color: '#ff5ad8', r0: .3, r1: 1.6, life: .35 }); } }
      const allies = MG.A.list({ r: R }); MG.A.many(allies, { k: 'cleanse', n: 1 });
      if (n) { g.floatAt?.(p.pos, L(`בוטל (${n})`, `Dispelled (${n})`), 'exp', 2.8); play('proc_execute', .5); }
    });
    c.finish(.5);
  },
  mag_mana_font(c) {
    const p = c.p, g = c.g, P = PARTY.mag_mana_font; play('heal_call', .7); play('splash', .6);
    lightColumn(c, p.pos, '#6ab8ff', 1.4, 4, .9); c.kit.shock(p.pos, { color: '#6ab8ff', r0: .3, r1: P.r, life: .6 });
    c.kit.raw.add(null, P.time, () => { if (Math.random() < .8) spawn(g, { x: p.pos.x + (Math.random() - .5) * 1.6, y: p.pos.y + .2, z: p.pos.z + (Math.random() - .5) * 1.6 }, 2, { colors: ['#6ab8ff', '#bfe4ff', '#ffffff'], speed: 2.2, gravity: 5, life: .9, size: .11, spread: .4 }); });
    c.at(.15, 'buff', () => { const hs = MG.A.list({ r: P.r }); MG.A.many(hs, { k: 'mana', pct: P.mana, time: P.time }); g.floatAt?.(p.pos, L('מאנה +25%', 'Mana +25%'), 'exp', 2.8); });
    c.finish(.5);
  },
  // ---- the basic spells (mage.js fires them: MG.basic)
  mag_twin_bolt(c) { MG.basic?.('mag_twin_bolt', c.tgt, true); c.finish(.3); },
  mag_triad_bolt(c) { MG.basic?.('mag_triad_bolt', c.tgt, true); c.finish(.3); },
  mag_moonfire_bolt(c) { MG.basic?.('mag_moonfire_bolt', c.tgt, true); c.finish(.3); },
  mag_chaos_shard(c) { MG.basic?.('mag_chaos_shard', c.tgt, true); c.finish(.3); },
  heal_serpent_dart(c) { MG.basic?.('heal_serpent_dart', c.tgt, true); c.finish(.3); },
  heal_dawn_ray(c) { MG.basic?.('heal_dawn_ray', c.tgt, true); c.finish(.3); },
  heal_laurel_dart(c) { MG.basic?.('heal_laurel_dart', c.tgt, true); c.finish(.3); },
  heal_elysian_dart(c) { MG.basic?.('heal_elysian_dart', c.tgt, true); c.finish(.3); },
  // ---- Asclepius, tier 2
  heal_asclepius_touch(c) {
    const p = c.p, g = c.g, H0 = HEAL.heal_asclepius_touch, h = MG.A.lowest({ r: H0.r }) || MG.A.list({ r: 1 })[0]; if (!h) { c.finish(.3); return; }
    play('heal_call', .8); c.kit.runes(p.pos, { n: 4, r: .8, color: '#8affa0', life: .6, rise: .6 });
    if (h.kind !== 'self') ray(c, hand(p), { x: h.pos.x, y: (h.pos.y ?? p.pos.y) + 1.1, z: h.pos.z }, '#8affa0', .35, .1);
    c.at(.15, 'buff', () => {
      serpentCoil(c, h.pos, '#8affa0', 1.3, .7); healGlow(c, h);
      MG.A.apply(h, MG.healFx(h, H0.now, { t12: true })); MG.A.apply(h, { k: 'hot', pct: H0.hot * MG.healK(h, { t12: true, noCrit: true }), time: H0.time, every: 1 }); MG.A.apply(h, { k: 'cleanse', n: 1 });
      play('heal_bloom', .7);
    });
    c.finish(.45);
  },
  heal_aegis(c) {
    const p = c.p, H0 = HEAL.heal_aegis, h = MG.A.lowest({ r: H0.r }); if (!h) { c.finish(.3); return; }
    play('aegis_brace', .9); play('block_shield', .5);
    c.at(.12, 'buff', () => {
      const pct = H0.shield + (MG.M().aegis || 0);
      MG.A.apply(h, { k: 'shield', pct: pct * MG.healK(h, { noCrit: true }), time: H0.time });
      // Roy 30.10 ("no attack should look like, or be in the style of, another"; it and Eternal Aegis were the same gold wall
      // and shield on the ground): one ally, one shield. A hoplite's round aspis of gold swings in and plants itself before the
      // one she guards, bronze rim and boss catching the light, then sinks into them (Eternal Aegis: a dome over the whole
      // party, runes rising round its rim, a halo over each head)
      aspis(c, h, p); c.kit.raw.flash({ x: h.pos.x, y: (h.pos.y ?? p.pos.y) + 1.3, z: h.pos.z }, { color: '#fff2c0', r: .9, life: .2 });
    });
    c.finish(.45);
  },
  heal_winged_sandals(c) {
    const p = c.p, g = c.g, P = PARTY.heal_winged_sandals; play('dash_zip', .8); play('magic', .5);
    c.kit.shock(p.pos, { color: '#d8f4ff', r0: .3, r1: P.r, life: .5 });
    for (let i = 0; i < 2; i++) c.kit.raw.add(null, 1.2, (e) => { const a = e.t * 9 + i * PI; spawn(g, { x: p.pos.x + Math.sin(a) * .35, y: p.pos.y + .25, z: p.pos.z + Math.cos(a) * .35 }, 1, { colors: ['#ffffff', '#d8f4ff', '#ffe9a0'], speed: .6, gravity: -1, life: .5, size: .09 }); });
    c.at(.1, 'buff', () => MG.party(P.r, { k: 'buff', id: 'sandals', atkSpeed: P.atkSpeed, speed: P.speed, time: P.time, label: L('+15% מהירות', '+15% speed'), color: '#d8f4ff' }));
    c.finish(.4);
  },
  heal_sun_dart(c) {
    const p = c.p; play('wand_cast', 1); play('oath_beam', .35);
    runStd(c, {
      windup(c) { c.at(.2, null, () => { const a = hand(p), o = c.origin, b = { x: o.x + Math.sin(o.f) * 9, y: a.y, z: o.z + Math.cos(o.f) * 9 }; ray(c, a, b, '#ffe9a0', .22, .13); }); },
      impact(c, h, ctr, foes) { for (const f of foes) c.kit.flash(topOf(f), { color: '#ffe9a0', r: 1.1, life: .2 }); if (foes.length) { MG.leech(c, foes, h.beu, HEAL.heal_sun_dart.leech, 'nearTarget', HEAL.heal_sun_dart.r); play('heal_tick', .5); } },
    });
  },
  // ---- Hecate, tier 3
  mag_elemental_overload(c) {
    const p = c.p, g = c.g; MG.overload(); play('fire_conjure', .6); play('lightning', .4); play('magic', .8);
    const cols = ['#ff8a3a', '#bff0ff', '#bfe4ff'];
    for (let i = 0; i < 3; i++) c.kit.raw.add(null, 8, (e) => { if (!MG.overloadOn()) return false; const a = e.t * 3 + i * TAU / 3; spawn(g, { x: p.pos.x + Math.sin(a) * .9, y: p.pos.y + 1.1 + Math.sin(e.t * 4 + i) * .3, z: p.pos.z + Math.cos(a) * .9 }, 1, { colors: [cols[i], '#ffffff'], speed: .2, gravity: 0, life: .4, size: .12 }); });
    c.kit.shock(p.pos, { color: '#ff5ad8', r0: .3, r1: 2.6, life: .45 }); c.kit.runes(p.pos, { n: 6, r: 1.2, color: '#ff5ad8', life: .9, rise: 1 });
    g.floatAt?.(p.pos, L('עומס יסודות!', 'Elemental Overload!'), 'exp', 2.8);
    c.finish(.4);
  },
  // ---- Asclepius, tier 3
  heal_holy_lance(c) {
    const p = c.p; play('spear_thrust', .7); play('oath_beam', .5);
    runStd(c, {
      windup(c) { c.at(.28, null, () => { const a = hand(p), o = c.origin, b = { x: o.x + Math.sin(o.f) * 14, y: a.y, z: o.z + Math.cos(o.f) * 14 }; ray(c, a, b, '#fff2c0', .3, .22); c.kit.shock({ x: a.x, y: p.pos.y, z: a.z }, { color: '#fff2c0', r0: .2, r1: 1.2, life: .3 }); }); },
      impact(c, h, ctr, foes) { for (const f of foes) { c.kit.flash(topOf(f), { color: '#ffffff', r: 1.3, life: .22 }); c.kit.groundMark(f.pos, { kind: 'sigil', color: '#fff2c0', r: .9, life: .8 }); } if (foes.length) { MG.leech(c, foes, h.beu, HEAL.heal_holy_lance.leech, 'aroundTarget', HEAL.heal_holy_lance.r); play('heal_tick', .6); } },
    });
  },
  heal_staff_of_asclepius(c) {
    const p = c.p, g = c.g, H0 = HEAL.heal_staff_of_asclepius, at = { x: p.pos.x + Math.sin(p.facing) * 1.2, y: p.pos.y, z: p.pos.z + Math.cos(p.facing) * 1.2 };
    play('heal_call', 1); play('zeus_rise', .4);
    c.at(.55, 'impact', () => {
      play('slam', .6); play('heal_bloom', .9); g.shake?.(.25);
      // the staff: a rod of gold with a green serpent winding up it
      const grp = new THREE.Group(), y0 = c.kit.raw.ground(at.x, at.z, at.y);
      const rod = own(new THREE.Mesh(new THREE.BoxGeometry(.12, 2.6, .12), new THREE.MeshLambertMaterial({ color: '#c8a050', emissive: '#3a2a08' }))); rod.position.y = 1.3; grp.add(rod);
      for (let i = 0; i < 14; i++) { const q = i / 14, s = glow(new THREE.BoxGeometry(.13, .13, .13), i % 2 ? '#5aff8a' : '#8affa0', .95); s.position.set(Math.sin(q * TAU * 2.5) * .16, .2 + q * 2.2, Math.cos(q * TAU * 2.5) * .16); grp.add(s); }
      const head = glow(new THREE.BoxGeometry(.22, .16, .3), '#5aff8a', 1); head.position.set(0, 2.5, .12); grp.add(head);
      grp.position.set(at.x, y0, at.z);
      c.kit.raw.add(grp, H0.time, (e, k) => { grp.rotation.y += .01; head.material.opacity = .7 + .3 * Math.sin(e.t * 5); if (k > .92) grp.scale.setScalar((1 - k) / .08); });
      c.kit.raw.groundMark(at, { kind: 'sigil', color: '#5aff8a', r: H0.r, life: H0.time, fade: .1, opacity: .55 });
      dome(c, at, '#5aff8a', H0.r, H0.time); lightColumn(c, at, '#8affa0', 1.2, 7, .7);
      c.kit.raw.wall(at, { color: '#8affa0', r0: .6, r1: H0.r, h: 1.2, life: .7, layers: 4 });
      // every second: 3% to allies inside, cleared of poison and slows; the fall of one inside is undone (once each)
      const saved = new Set();
      every(g, H0.time, 1, () => {
        const hs = MG.A.list({ r: H0.r, at });
        for (const h of hs) { MG.A.apply(h, MG.healFx(h, H0.per, { noCrit: true, quiet: true })); MG.A.apply(h, { k: 'cleanse', n: 2 }); if (!saved.has(h.id)) { saved.add(h.id); MG.A.apply(h, { k: 'save', kind: 'rise', pct: H0.rise, safe: 1.5, time: H0.time }); } }
        for (let i = 0; i < 6; i++) { const a = Math.random() * TAU, r = Math.random() * H0.r; spawn(g, { x: at.x + Math.sin(a) * r, y: y0 + .2, z: at.z + Math.cos(a) * r }, 1, { colors: ['#8affa0', '#ffffff'], speed: .5, gravity: -2, life: .8, size: .12 }); }
      });
    });
    c.finish(1);
  },
  heal_healing_spring(c) {
    const p = c.p, g = c.g, H0 = HEAL.heal_healing_spring, at = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
    play('splash', 1); play('heal_call', .7);
    c.at(.2, 'impact', () => {
      const y0 = c.kit.raw.ground(at.x, at.z, at.y);
      c.kit.raw.groundMark(at, { kind: 'sigil', color: '#5ad8e0', r: H0.r, life: H0.time, fade: .12, opacity: .6 });
      c.kit.raw.wall(at, { color: '#5ad8e0', r0: .4, r1: H0.r, h: .7, life: .6 });
      c.kit.raw.add(null, H0.time, () => { spawn(g, { x: at.x + (Math.random() - .5) * .8, y: y0 + .2, z: at.z + (Math.random() - .5) * .8 }, 2, { colors: ['#5ad8e0', '#bff0ff', '#ffffff'], speed: 3, gravity: 7, life: 1, size: .12, spread: .35 }); });
      every(g, H0.time, 1, () => { for (const h of MG.A.list({ r: H0.r, at })) { MG.A.apply(h, MG.healFx(h, H0.per, { noCrit: true, quiet: true })); MG.A.apply(h, { k: 'cleanse', n: 1 }); } });
    });
    c.finish(.5);
  },
  // ---- Hecate, tier 4
  mag_three_faces(c) {
    const p = c.p, g = c.g, R = c.e.radius, B = MG.B('mag_three_faces'), back = { x: p.pos.x - Math.sin(p.facing) * 2.4, y: p.pos.y, z: p.pos.z - Math.cos(p.facing) * 2.4 };
    play('zeus_rise', .8); play('prophecy_call', .6); g.flash?.(.12, '#3a1a4a');
    // the statue: three figures back to back, rising from the ground, each face lit in its element
    const grp = new THREE.Group(), y0 = c.kit.raw.ground(back.x, back.z, back.y), stone = new THREE.MeshLambertMaterial({ color: '#2a2438' }); stone.userData.own = true;
    const faces = [['#ff6a1a', '#ffd04a'], ['#9fe8ff', '#ffffff'], ['#bfe4ff', '#8ac8ff']], lit = [];
    for (let i = 0; i < 3; i++) {
      const a = i * TAU / 3, body = new THREE.Mesh(new THREE.BoxGeometry(.9, 3.2, .7), stone); body.geometry.userData.own = true; body.position.set(Math.sin(a) * .45, 1.6, Math.cos(a) * .45); body.rotation.y = a; grp.add(body);
      const head = new THREE.Mesh(new THREE.BoxGeometry(.6, .7, .6), stone); head.geometry.userData.own = true; head.position.set(Math.sin(a) * .45, 3.6, Math.cos(a) * .45); head.rotation.y = a; grp.add(head);
      const eye = glow(new THREE.BoxGeometry(.4, .12, .05), faces[i][0], .2); eye.position.set(Math.sin(a) * .78, 3.7, Math.cos(a) * .78); eye.rotation.y = a; grp.add(eye); lit.push(eye);
      const torch = glow(new THREE.BoxGeometry(.18, .5, .18), faces[i][1], .3); torch.position.set(Math.sin(a + .6) * 1.1, 2.6, Math.cos(a + .6) * 1.1); grp.add(torch); lit.push(torch);
    }
    grp.position.set(back.x, y0 - 4, back.z); grp.rotation.y = p.facing;
    c.kit.add(grp, 3.4, (e, k) => { const up = Math.min(1, e.t / .6); grp.position.y = y0 - 4 + 4 * (1 - (1 - up) ** 3); if (k > .9) grp.scale.setScalar(Math.max(.01, (1 - k) / .1)); });
    c.kit.debris(back, { n: 14, colors: ['#2a2438', '#4a4060', '#1a1426'], size: .22, speed: 4, up: 5, life: 1.2 });
    c.kit.groundMark(back, { kind: 'crack', color: '#a66bff', r: 2.6, life: 3.2 });
    const face = (i, on) => { lit[i * 2].material.opacity = on ? 1 : .2; lit[i * 2 + 1].material.opacity = on ? 1 : .3; };
    const foes = () => c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: R, cap: 16 });
    // the face of fire: a rain of flames
    c.at(.7, 'impact', () => {
      face(0, true); play('fire_boom', .9); c.kit.telegraph(p.pos, { r: R, life: .3, color: '#ff6a1a' });
      for (const f of foes()) { for (let j = 0; j < 3; j++) { const fx0 = f.pos.x + (Math.random() - .5) * 2, fz0 = f.pos.z + (Math.random() - .5) * 2, y1 = c.kit.raw.ground(fx0, fz0, f.pos.y), drop = glow(new THREE.BoxGeometry(.22, .9, .22), j % 2 ? '#ffd04a' : '#ff6a1a', .95); c.kit.add(drop, .28 + j * .06, (e, k) => { drop.position.set(fx0, y1 + 9 * (1 - k), fz0); spawn(g, drop.position, 1, { colors: ['#ff8a3a', '#ffd04a'], speed: .3, gravity: -1, life: .3, size: .12 }); }); } c.core.strike(c, f, B * 1.3 / 3.9, { from: f.pos, heavy: true, el: 'fire' }); MG.dot(c, f, { kind: 'burn', n: 4, every: 1, beu: .02, rule: 'refresh', max: 1 }); c.kit.impact(f.pos, { color: '#ff6a1a', r: 1.6, ringR: 1.8, chips: 6, h: 1 }); }
      c.kit.wall(p.pos, { color: '#ff6a1a', r0: 1, r1: R, h: .8, life: .5 });
    });
    // the face of ice: a freezing ring
    c.at(1.5, 'impact', () => {
      face(0, false); face(1, true); play('frost_crack', .9); play('glass', .6);
      c.kit.wall(p.pos, { color: '#bff0ff', r0: R, r1: 1, h: 1.6, life: .6, layers: 5 }); c.kit.groundMark(p.pos, { kind: 'frost', color: '#bff0ff', r: R, life: 2.5 });
      for (const f of foes()) { c.core.strike(c, f, B * 1.2 / 3.9, { from: p.pos, el: 'ice' }); for (let j = 0; j < 3; j++) MG.chill(f); c.kit.debris(f.pos, { n: 5, colors: ['#bff0ff', '#ffffff', '#6ab8ff'], size: .12, speed: 2, up: 3, life: .8 }); }
    });
    // the face of lightning: three strikes
    for (let j = 0; j < 3; j++) c.at(2.2 + j * .25, 'impact', () => {
      if (!j) { face(1, false); face(2, true); }
      play('thunder_bolt', .9); g.flash?.(.06, '#d8ecff');
      for (const f of foes()) { g.skillFx?.skyBolt?.(f.pos.clone ? f.pos.clone() : V3(f.pos.x, f.pos.y, f.pos.z)); c.core.strike(c, f, B * 1.41 / 3.9 / 3, { from: f.pos, heavy: j === 2, el: 'lightning' }); MG.shock(f); }
    });
    c.at(3, 'end', () => { face(2, false); g.shake?.(.3); });
    c.finish(3.1);
  },
  mag_hecate_torches(c) {
    const p = c.p, g = c.g, B = MG.B('mag_hecate_torches'), shot = B * .84 / 12, pc = MG.pseudo(c), dur = 8;
    play('fire_conjure', .8); play('magic', .5);
    const torches = [];
    for (let i = 0; i < 3; i++) { const m = orbMesh('#a66bff', .2); m.traverse?.((o) => { if (o.material) o.material.userData.own = true; }); torches.push(m); }
    let left = 12, cd = .35, t = 0;
    for (let i = 0; i < 3; i++) c.kit.raw.add(torches[i], dur, (e) => {
      const a = e.t * 2.2 + i * TAU / 3; torches[i].position.set(p.pos.x + Math.sin(a) * 1.3, p.pos.y + 1.7 + Math.sin(e.t * 3 + i) * .15, p.pos.z + Math.cos(a) * 1.3);
      if (Math.random() < .6) spawn(g, torches[i].position, 1, { colors: ['#a66bff', '#ff8aff', '#ffffff'], speed: .3, gravity: -2, life: .4, size: .1 });
      if (p.dead || left <= 0) return false;
    });
    c.kit.raw.add(null, dur, (e, k, dt) => {
      t += dt; cd -= dt; if (p.dead || left <= 0) return false;
      if (cd > 0) return; cd = (dur - .3) / 12;
      const f = c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: 10, cap: 6 }).sort(() => Math.random() - .5)[0]; if (!f) { cd = .15; return; }
      left--; const src = torches[left % 3].position.clone(), to = topOf(f, .55);
      const m = orbMesh('#c88aff', .12), T = Math.max(.12, flat(src, to) / 26); m.position.copy(src);
      c.kit.raw.add(m, T + .1, (en) => { const kk = Math.min(1, en.t / T); m.position.set(src.x + (to.x - src.x) * kk, src.y + (to.y - src.y) * kk + Math.sin(kk * PI) * .6, src.z + (to.z - src.z) * kk); spawn(g, m.position, 1, { colors: ['#a66bff', '#ff8aff'], speed: .2, gravity: 0, life: .25, size: .08 }); if (kk >= .999) { if (alive(f)) { c.core.strike(pc, f, shot, { from: src, el: 'fire' }); MG.dot(pc, f, { kind: 'burn', n: 3, every: 1, beu: B * .16 / 12 * 1.6, rule: 'refresh', max: 1 }); } c.kit.raw.flash(to, { color: '#c88aff', r: .9, life: .18 }); play('orb_hit', .5); return false; } }); // (lands at T: the kit never calls a piece at k = 1, so its life runs a beat past the flight)
      play('wand_cast', .5);
    });
    c.finish(.5);
  },
  // ---- Asclepius, tier 4
  heal_paean(c) {
    const p = c.p, g = c.g, H0 = HEAL.heal_paean; play('bell', .7); play('heal_call', .9);
    c.kit.wall(p.pos, { color: '#ffe9a0', r0: .5, r1: H0.r, h: .8, life: .9, layers: 3 }); c.kit.runes(p.pos, { n: 10, r: 2, color: '#ffe9a0', life: 1.4, rise: 1.6, out: 2 });
    for (let i = 0; i < 8; i++) c.kit.raw.add(null, 1.6, (e) => { if (Math.random() < .3) { const a = i * TAU / 8 + e.t; spawn(g, { x: p.pos.x + Math.sin(a) * (1 + e.t * 4), y: p.pos.y + 1.6 + e.t, z: p.pos.z + Math.cos(a) * (1 + e.t * 4) }, 1, { colors: ['#ffe9a0', '#ffffff'], speed: .2, gravity: -1, life: .6, size: .14 }); } });
    c.at(.25, 'buff', () => { for (const h of MG.A.list({ r: H0.r })) { MG.A.apply(h, MG.healFx(h, H0.now)); MG.A.apply(h, { k: 'hot', pct: H0.hot * MG.healK(h, { noCrit: true }), time: H0.time, every: 1 }); if (h.kind !== 'self') healGlow(c, h, '#ffe9a0'); } play('heal_bloom', .8); });
    c.finish(.6);
  },
  heal_helios_chariot(c) {
    const p = c.p, g = c.g, H0 = HEAL.heal_helios_chariot; play('charge_start', .6); play('fire_launch', .8);
    const o = c.origin, a = { x: o.x, y: o.y, z: o.z }, b = { x: o.x + Math.sin(o.f) * 14, y: o.y, z: o.z + Math.cos(o.f) * 14 };
    runStd(c, {
      windup(c) {
        // the chariot: a blazing wheel and two horses of flame racing down the line
        const grp = new THREE.Group(); const wheel = glow(new THREE.TorusGeometry(.6, .12, 6, 16), '#ffd04a', 1); wheel.rotation.y = PI / 2; wheel.position.y = .7; grp.add(wheel);
        for (let i = 0; i < 2; i++) { const hs = glow(new THREE.BoxGeometry(.4, .7, 1.1), '#ff8a3a', .85); hs.position.set(i ? .5 : -.5, .9, 1.4); grp.add(hs); }
        grp.rotation.y = o.f;
        c.at(.2, null, () => { c.kit.add(grp, .35, (e, k) => { const x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k; grp.position.set(x, c.kit.raw.ground(x, z, o.y), z); wheel.rotation.x += .5; spawn(g, { x, y: grp.position.y + .5, z }, 3, { colors: ['#ffd04a', '#ff8a3a', '#ffffff'], speed: 1.5, gravity: -1, life: .5, size: .14 }); }); });
      },
      impact(c, h, ctr, foes) {
        for (const f of foes) c.kit.impact(f.pos, { color: '#ff8a3a', r: 1.3, ringR: 1.4, chips: 4 });
        // the trail of light: 4 s, 2% a second to allies on it
        const n = 7; for (let i = 0; i <= n; i++) { const k = i / n; c.kit.raw.groundMark({ x: a.x + (b.x - a.x) * k, y: o.y, z: a.z + (b.z - a.z) * k }, { kind: 'scorch', color: '#ffd04a', r: 1.3, life: H0.time, fade: .2, opacity: .7 }); }
        every(g, H0.time, 1, () => { const hs = MG.A.list({ r: 16, at: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } }).filter((x) => segDist(x.pos, a, b) < H0.w); for (const x of hs) MG.A.apply(x, MG.healFx(x, H0.per, { noCrit: true, quiet: true })); });
      },
    });
  },
  heal_apollos_sunrise(c) {
    const p = c.p, g = c.g, H0 = HEAL.heal_apollos_sunrise, back = { x: p.pos.x - Math.sin(p.facing) * 3, y: p.pos.y, z: p.pos.z - Math.cos(p.facing) * 3 };
    play('zeus_rise', .7); play('heal_call', 1);
    const sun = glow(new THREE.SphereGeometry(1.4, 16, 12), '#ffd04a', .95), halo = glow(new THREE.RingGeometry(1.6, 2.6, 24), '#fff2b0', .6); halo.material.side = THREE.DoubleSide;
    const grp = new THREE.Group(); grp.add(sun, halo); const y0 = c.kit.raw.ground(back.x, back.z, back.y);
    c.kit.add(grp, 2.2, (e, k) => { const up = Math.min(1, e.t / 1); grp.position.set(back.x, y0 - 1 + up * 5.5, back.z); halo.lookAt(p.pos.x, grp.position.y, p.pos.z); halo.rotation.z += .02; grp.scale.setScalar(.5 + up * .5); sun.material.opacity = k > .8 ? (1 - k) / .2 : .95; halo.material.opacity = .6 * sun.material.opacity; });
    c.at(1, 'impact', () => {
      g.flash?.(.3, '#fff2b0'); g.shake?.(.35); play('heal_bloom', 1); play('oath_beam', .7);
      c.kit.wall(p.pos, { color: '#ffd04a', r0: .5, r1: H0.r, h: 1.4, life: 1, layers: 5 }); c.kit.shock(p.pos, { color: '#fff2b0', r0: .5, r1: H0.r, life: .8 });
      for (let i = 0; i < 12; i++) { const a = i * TAU / 12; c.kit.trail(((t0) => () => { const q = (g.time - t0) / .6; return q < 1 ? { x: back.x + Math.sin(a) * q * 12, y: y0 + 4.5 - q * 3, z: back.z + Math.cos(a) * q * 12 } : null; })(g.time), { color: '#ffe9a0', size: .16, life: .4, dur: .7 }); }
      for (const h of MG.A.list({ r: H0.r })) { MG.A.apply(h, MG.healFx(h, H0.now)); MG.A.apply(h, { k: 'immune', time: H0.immune }); MG.A.apply(h, { k: 'buff', id: 'sunrise', power: H0.power, time: H0.time, label: L('+15% נזק', '+15% damage'), color: '#ffd04a' }); if (h.kind !== 'self') healGlow(c, h, '#ffd04a'); }
    });
    c.finish(1.4);
  },
  heal_song_of_muse(c) {
    const p = c.p, g = c.g, P = PARTY.heal_song_of_muse; play('bell', .8); play('magic', .5);
    // a lyre of light over her head, notes drifting off it
    const grp = new THREE.Group(); for (const s of [-1, 1]) { const arm = glow(new THREE.BoxGeometry(.08, .9, .08), '#ffe9a0', .9); arm.position.set(s * .32, 0, 0); arm.rotation.z = -s * .25; grp.add(arm); }
    for (let i = 0; i < 4; i++) { const st = glow(new THREE.BoxGeometry(.02, .7, .02), '#ffffff', .8); st.position.set(-.18 + i * .12, -.05, 0); grp.add(st); }
    const bar = glow(new THREE.BoxGeometry(.8, .08, .08), '#ffe9a0', .9); bar.position.y = .42; grp.add(bar);
    c.kit.raw.follow(grp, () => ({ x: p.pos.x, y: p.pos.y + 2.6, z: p.pos.z }), 3, (e, k) => { grp.rotation.y += .04; if (Math.random() < .3) spawn(g, grp.position, 1, { colors: ['#ffe9a0', '#c8a0ff', '#ffffff'], speed: 1, gravity: -1.5, life: .9, size: .12 }); grp.scale.setScalar(k > .85 ? (1 - k) / .15 : 1); });
    c.kit.shock(p.pos, { color: '#c8a0ff', r0: .4, r1: P.r, life: .6 });
    c.at(.2, 'buff', () => MG.party(P.r, (h) => [{ k: 'buff', id: 'muse', power: P.power, time: P.time, label: L('+12% נזק', '+12% damage'), color: '#c8a0ff' }, { k: 'cdRate', pct: P.cdRate, time: P.time }]));
    c.finish(.6);
  },
  heal_breath_of_asclepius(c) {
    const p = c.p, g = c.g, H0 = HEAL.heal_breath_of_asclepius, h = MG.A.fallen({ r: H0.r });
    if (!h) { c.finish(.2); return; }
    play('heal_call', .8); play('prophecy_call', .4);
    const at = h.pos; serpentCoil(c, at, '#ffffff', 3, 1); lightColumn(c, at, '#e8fff8', 3.2, 8, .8); c.kit.groundMark(at, { kind: 'sigil', color: '#e8fff8', r: 2, life: 3.2 });
    c.kit.raw.add(null, 3, (e) => { if (Math.random() < .5) spawn(g, { x: p.pos.x + (Math.random() - .5), y: p.pos.y + 1.2, z: p.pos.z + (Math.random() - .5) }, 1, { colors: ['#e8fff8', '#8affa0'], speed: .4, gravity: -1, life: .7, size: .1 }); void e; });
    c.at(3, 'impact', () => {
      if (p.dead) return; const still = MG.A.fallen({ r: H0.r + 4 }); if (!still) return;
      MG.A.apply(still, { k: 'revive', pct: H0.rise * MG.healK(still, { noCrit: true }) });
      g.flash?.(.2, '#ffffff'); play('heal_bloom', 1); play('rise_cry', .5); c.kit.raw.wall(still.pos, { color: '#ffffff', r0: .4, r1: 3, h: 2, life: .7, layers: 5 });
      g.floatAt?.(still.pos, L('קם!', 'Risen!'), 'exp', 2.8);
    });
    c.finish(3.05);
  },
  // ---- Hecate, tier 5
  mag_primordial_flame(c) {
    const p = c.p, g = c.g, B = MG.B('mag_primordial_flame'), R = c.e.radius;
    const tg = alive(c.tgt) && flat(c.tgt.pos, p.pos) < 18 ? c.tgt : c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: 18, arc: 1.4, cap: 1 })[0];
    if (tg) { p.facing = Math.atan2(tg.pos.x - p.pos.x, tg.pos.z - p.pos.z); c.origin.f = p.facing; }
    play('fire_conjure', 1);
    // (the spec's "grows while the key is held, up to 0.8 s": here it always grows the full 0.8 s, then flies; a held key has no
    // hook on the bar today. Deviation, in the report)
    const ball = orbMesh('#ff6a1a', .25); ball.traverse?.((o) => { if (o.material) o.material.userData.own = true; });
    c.kit.add(ball, .82, (e, k) => { const h = hand(p); ball.position.copy(h); ball.position.y += .2; ball.scale.setScalar(.6 + k * 2.4); spawn(g, ball.position, 2, { colors: ['#ff6a1a', '#ffd04a', '#ffffff'], speed: 1.2 * k + .3, gravity: -2, life: .4, size: .13 }); });
    c.at(.82, 'launch', () => {
      const from = hand(p), to = tg && alive(tg) ? topOf(tg, .5) : { x: p.pos.x + Math.sin(p.facing) * 14, y: p.pos.y + 1, z: p.pos.z + Math.cos(p.facing) * 14 }, T = Math.max(.15, flat(from, to) / 24);
      play('fire_launch', 1); const m = orbMesh('#ff6a1a', .25); m.traverse?.((o) => { if (o.material) o.material.userData.own = true; }); m.scale.setScalar(3);
      const ent = c.kit.add(m, T, (e, k) => { m.position.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k, from.z + (to.z - from.z) * k); });
      ent.launched = true; c.kit.trail(() => (ent.dead ? null : m.position), { color: '#ff8a3a', size: .3, life: .35, dur: T + .1, every: .015 });
      c.at(.82 + T, 'impact', () => {
        const ctr = { x: to.x, y: to.y - .5, z: to.z }; play('fire_boom', 1.2); g.shake?.(.4); g.hitstop?.(.06);
        g.skillFx?.explosion?.(V3(ctr.x, ctr.y, ctr.z), R); c.kit.wall(ctr, { color: '#ff6a1a', r0: .4, r1: R, h: 1.2, life: .5 }); c.kit.groundMark(ctr, { kind: 'scorch', color: '#ff6a1a', r: R, life: 3 });
        const fs = c.core.targets({ kind: 'circle', x: ctr.x, z: ctr.z, r: R, cap: 10 }); const main = tg && fs.includes(tg) ? tg : fs[0];
        for (const f of fs) { c.core.strike(c, f, f === main ? B * .92 : B * .92 * .6, { from: ctr, heavy: true, el: 'fire' }); MG.dot(c, f, { kind: 'burn', n: 4, every: 1, beu: B * .02, rule: 'refresh', max: 1 }); }
      });
    });
    c.finish(1.1);
  },
  mag_absolute_zero(c) {
    const p = c.p, g = c.g; play('frost_crack', 1); play('wind', .5);
    runStd(c, {
      windup(c) { c.kit.runes(p.pos, { n: 8, r: 1.6, color: '#bff0ff', life: .5, rise: .4 }); },
      impact(c, h, ctr, foes, i) {
        if (h.at < .5) { // the burst: a ring of ice spikes, and every foe in it frozen (a boss chilled to the full)
          c.kit.wall(p.pos, { color: '#bff0ff', r0: .5, r1: 6, h: 1.4, life: .6, layers: 5 }); c.kit.groundMark(p.pos, { kind: 'frost', color: '#bff0ff', r: 6.2, life: 3 });
          for (let j = 0; j < 14; j++) { const a = j * TAU / 14, r = 2 + (j % 3) * 1.4; const sp = glow(new THREE.ConeGeometry(.25, 1.6, 5), '#bff0ff', .85); sp.position.set(p.pos.x + Math.sin(a) * r, c.kit.raw.ground(p.pos.x + Math.sin(a) * r, p.pos.z + Math.cos(a) * r, p.pos.y) + .6, p.pos.z + Math.cos(a) * r); sp.rotation.set((Math.random() - .5) * .5, 0, (Math.random() - .5) * .5); c.kit.add(sp, 1.1, (e, k) => { sp.scale.set(1, Math.min(1, e.t / .12), 1); sp.material.opacity = k > .7 ? (1 - k) / .3 * .85 : .85; }); }
          for (const f of foes) { MG.frozenFor(f, 2.2); for (let j = 0; j < 3; j++) MG.chill(f); }
          g.flash?.(.12, '#d8f8ff'); play('glass', .8);
        } else { // the shatter
          for (const f of foes) { c.kit.debris(topOf(f, .5), { n: 8, colors: ['#bff0ff', '#ffffff', '#6ab8ff'], size: .14, speed: 4, up: 4, life: .8 }); c.kit.flash(topOf(f, .5), { color: '#ffffff', r: 1.4, life: .2 }); }
          if (foes.length) { play('glass', 1); g.shake?.(.2); }
        }
        void i;
      },
    });
  },
  mag_zeus_judgment(c) {
    const g = c.g; play('lightning', .6); play('zeus_rise', .4);
    runStd(c, {
      telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 3.5, life, color: '#bfe4ff' }); c.kit.runes(pt, { n: 6, r: 2.4, color: '#bfe4ff', life: 1.1, rise: .3 }); },
      impact(c, h, ctr, foes) {
        g.skillFx?.skyBolt?.(V3(ctr.x + (Math.random() - .5) * 1.2, ctr.y, ctr.z + (Math.random() - .5) * 1.2)); c.kit.shock(ctr, { color: '#e8f4ff', r0: .3, r1: 3.5, life: .3 }); c.kit.groundMark(ctr, { kind: 'scorch', color: '#8ac8ff', r: 2, life: 1.5 });
        for (const f of foes) MG.shock(f);
        play('thunder_bolt', 1); g.flash?.(.07, '#d8ecff'); g.shake?.(.15);
      },
    });
  },
  mag_chaos_rift(c) {
    const g = c.g; play('fog_gather', .8); play('magic', .5);
    runStd(c, {
      telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 5, life, color: '#ff5ad8' }); },
      impact(c, h, ctr, foes, i) {
        if (i === 0) { // the rift: a black tear standing on the ground, sucking light in
          const m = glow(new THREE.PlaneGeometry(1.2, 3.4), '#1a0820', 1); m.material.blending = THREE.NormalBlending; m.material.side = THREE.DoubleSide; const edge = glow(new THREE.PlaneGeometry(1.6, 3.8), '#ff5ad8', .7); edge.material.side = THREE.DoubleSide; edge.position.z = -.01;
          const grp = new THREE.Group(); grp.add(edge, m); grp.position.set(ctr.x, c.kit.raw.ground(ctr.x, ctr.z, ctr.y) + 1.8, ctr.z);
          c.kit.raw.add(grp, 4.2, (e, k) => { grp.rotation.y += .03; grp.scale.set(Math.min(1, e.t / .2) * (1 + .1 * Math.sin(e.t * 9)) * (k > .9 ? (1 - k) / .1 : 1), 1, 1); if (Math.random() < .7) { const a = Math.random() * TAU, r = 3 + Math.random() * 2; spawn(g, { x: ctr.x + Math.sin(a) * r, y: grp.position.y - 1 + Math.random() * 2, z: ctr.z + Math.cos(a) * r }, 1, { colors: ['#ff5ad8', '#9a4aff', '#ffffff'], speed: .1, gravity: 0, life: .5, size: .1 }); } });
          c.kit.raw.groundMark(ctr, { kind: 'crack', color: '#ff5ad8', r: 5, life: 4.2, opacity: .7 });
        }
        for (const f of foes) c.kit.flash(topOf(f), { color: '#ff5ad8', r: .9, life: .16 });
        if (foes.length) play('orb_hit', .5);
      },
    });
  },
  mag_elemental_convergence(c) {
    const p = c.p, g = c.g, B = MG.B('mag_elemental_convergence'), R = c.e.radius; play('magic', 1); play('fire_conjure', .5);
    c.kit.runes(p.pos, { n: 9, r: 2.2, color: '#ff5ad8', life: .7, rise: .5, spin: 2 });
    c.at(.35, 'impact', () => {
      const fs = c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: R, cap: 14 });
      c.kit.wall(p.pos, { color: '#ff5ad8', r0: R, r1: .8, h: 1.2, life: .45, layers: 4 });
      for (const f of fs) {
        const used = MG.consume(f), n = used.length, cols = { fire: '#ff6a1a', ice: '#bff0ff', lightning: '#bfe4ff' };
        // each element pulled out of the foe in a streak to its heart, then the burst
        for (const el of used) c.kit.flash(topOf(f, .9), { color: cols[el], r: 1, life: .25 });
        c.at(.5, 'impact', () => { if (!alive(f)) return; c.core.strike(c, f, B * (2.45 + .815 * Math.min(3, n)) / 4.895, { from: p.pos, heavy: n >= 2, el: used[0] || 'void' }); c.kit.impact(f.pos, { color: n >= 3 ? '#ffffff' : n ? cols[used[n - 1]] : '#ff5ad8', r: 1.2 + n * .4, ringR: 1.2 + n * .5, chips: 3 + n * 2 }); });
      }
      if (fs.length) { play('fire_boom', .6); play('thunder_bolt', .4); play('glass', .4); g.shake?.(.2); }
    });
    c.finish(.8);
  },
  mag_spell_echo(c) {
    const p = c.p; MG.echoArm(); play('magic', .9); play('bell', .4);
    c.kit.runes(p.pos, { n: 6, r: 1, color: '#b08aff', life: 1, rise: 1.2 }); c.kit.shock(p.pos, { color: '#b08aff', r0: .3, r1: 2, life: .4 });
    c.kit.afterimage(p.rig, { color: '#b08aff', op: .45, life: .6 });
    c.finish(.4);
  },
  // ---- Asclepius, tier 5
  heal_panacea(c) {
    const p = c.p, H0 = HEAL.heal_panacea, h = MG.A.lowest({ r: H0.r }); if (!h) { c.finish(.3); return; }
    play('heal_call', 1); play('bell', .5);
    c.at(.25, 'buff', () => { MG.A.apply(h, MG.healFx(h, H0.now)); MG.A.apply(h, { k: 'cleanse', n: 9 }); MG.A.apply(h, { k: 'shelter', time: H0.immune }); serpentCoil(c, h.pos, '#ffffff', 1.4, .8); lightColumn(c, h.pos, '#e8fff8', 1.2, 6, .7); healGlow(c, h, '#ffffff'); play('heal_bloom', 1); });
    void p; c.finish(.6);
  },
  heal_light_of_judgment(c) {
    const p = c.p, H0 = HEAL.heal_light_of_judgment; play('oath_beam', .9);
    runStd(c, {
      // Roy 30.10 ("no attack should look like another"): it was Apollo's Sun-Dart's ray from her hand, only longer. Judgment falls
      // from above: five pillars of light strike down one after another along the 16 m line (the line and its blow are the runner's)
      windup(c) { const o = c.origin; for (let i = 0; i < 5; i++) c.at(.17 + i * .025, null, () => { const d = 2 + i * 3.1, q = { x: o.x + Math.sin(o.f) * d, y: p.pos.y, z: o.z + Math.cos(o.f) * d }; lightColumn(c, q, i % 2 ? '#ffffff' : '#fff2c0', .55, 7, .42); c.kit.shock(q, { color: '#fff2c0', r0: .2, r1: 1.3, life: .3 }); if (i % 2 === 0) play('thunder_bolt', .25); }); },
      impact(c, h, ctr, foes) {
        for (const f of foes) c.kit.flash(topOf(f), { color: '#fff2c0', r: 1.3, life: .22 });
        const o = c.origin, a = { x: o.x, z: o.z }, b = { x: o.x + Math.sin(o.f) * 16, z: o.z + Math.cos(o.f) * 16 };
        for (const x of MG.A.list({ r: 17 }).filter((x) => segDist(x.pos, a, b) < 1.4)) { MG.A.apply(x, MG.healFx(x, H0.now)); healGlow(c, x, '#fff2c0'); }
      },
    });
  },
  heal_solar_flare(c) {
    const p = c.p, g = c.g, H0 = HEAL.heal_solar_flare; play('oath_beam', .8); play('fire_boom', .4);
    runStd(c, {
      impact(c, h, ctr, foes) {
        g.flash?.(.25, '#fff6d0'); c.kit.wall(p.pos, { color: '#ffe9a0', r0: .5, r1: H0.r, h: 1.6, life: .55, layers: 5 }); c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.5, z: p.pos.z }, { color: '#ffffff', r: 5, life: .35 });
        for (const f of foes) MG.blind(f, H0.time, H0.blind);
        for (const x of MG.A.list({ r: H0.r })) MG.A.apply(x, MG.healFx(x, H0.now));
      },
    });
  },
  heal_gift_of_hebe(c) {
    const p = c.p, P = PARTY.heal_gift_of_hebe, h = MG.A.other({ r: P.r }); play('heal_call', .7); play('splash', .4);
    c.at(.15, 'buff', () => { if (!h) return; MG.A.apply(h, { k: 'cdr', pct: P.cdr }); healGlow(c, h, '#ffc8f0'); serpentCoil(c, h.pos, '#ffc8f0', .8, .5); if (h.kind !== 'self') ray(c, hand(p), { x: h.pos.x, y: (h.pos.y ?? p.pos.y) + 1, z: h.pos.z }, '#ffc8f0', .3, .08); });
    c.finish(.5);
  },
  heal_eternal_aegis(c) {
    const p = c.p, H0 = HEAL.heal_eternal_aegis; play('aegis_brace', 1); play('oath_beam', .4);
    // Roy 30.10 ("no attack should look like ... another"; Athena's Aegis had the same gold wall and ground shield): the whole
    // party under one dome of pale gold, Greek runes rising round its rim, and a halo turning over every head it shields
    // (Athena's Aegis: one round hoplite shield planted before one ally)
    dome(c, p.pos, '#ffe08a', H0.r, 1.2); c.kit.runes(p.pos, { n: 10, r: H0.r * .9, color: '#ffe08a', life: 1.1, rise: 1.6 });
    c.at(.15, 'buff', () => { for (const h of MG.A.list({ r: H0.r })) { MG.A.apply(h, { k: 'shield', pct: H0.shield * MG.healK(h, { noCrit: true }), time: H0.time }); halo(c, h, p); } });
    c.finish(.5);
  },
  heal_elysian_fields(c) {
    const p = c.p, g = c.g, H0 = HEAL.heal_elysian_fields, at = { x: p.pos.x, y: p.pos.y, z: p.pos.z }; play('heal_call', .9); play('bell', .5);
    c.at(.25, 'impact', () => {
      const y0 = c.kit.raw.ground(at.x, at.z, at.y);
      c.kit.raw.groundMark(at, { kind: 'sigil', color: '#fff2c0', r: H0.r, life: H0.time, fade: .1, opacity: .45 });
      for (let i = 0; i < 18; i++) { const a = Math.random() * TAU, r = Math.random() * H0.r; c.kit.raw.groundMark({ x: at.x + Math.sin(a) * r, y: y0, z: at.z + Math.cos(a) * r }, { kind: 'venom', color: i % 2 ? '#ffe9a0' : '#c8ffd0', r: .5 + Math.random() * .5, life: H0.time, fade: .15, opacity: .8 }); }
      c.kit.raw.add(null, H0.time, () => { if (Math.random() < .5) { const a = Math.random() * TAU, r = Math.random() * H0.r; spawn(g, { x: at.x + Math.sin(a) * r, y: y0 + .3, z: at.z + Math.cos(a) * r }, 1, { colors: ['#fff2c0', '#c8ffd0', '#ffffff'], speed: .4, gravity: -1.2, life: 1.2, size: .12 }); } });
      every(g, H0.time, 1, () => {
        for (const h of MG.A.list({ r: H0.r, at })) { MG.A.apply(h, MG.healFx(h, H0.per, { noCrit: true, quiet: true })); MG.A.apply(h, { k: 'buff', id: 'elysium', power: H0.power, time: 1.3, color: '#fff2c0' }); }
        for (const e of g.enemies || []) if (alive(e) && flat(e.pos, at) < H0.r) e.slowBy?.(H0.slow, 1.2);
      });
    });
    c.finish(.6);
  },
};
// a point's distance from the segment a-b (on the ground)
function segDist(q, a, b) { const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.z - a.z) * dz) / L2)); return Math.hypot(q.x - a.x - dx * t, q.z - a.z - dz * t); }
export { segDist, ray, serpentCoil, healGlow, lightColumn };

// ------------------------------------------------------------------------------------------- the icons (24 px)
export const ICON = {
  mag_dispel(d, c) { d.ring(12, 12, 9, c); d.ring(12, 12, 5, '#e0ccff'); d.line(5, 5, 19, 19, '#ff5ad8'); d.line(19, 5, 5, 19, '#ff5ad8'); d.disk(12, 12, 1.6, '#ffffff'); },
  mag_mana_font(d, c) { d.poly([[6, 21], [18, 21], [16, 16], [8, 16]], '#3a5a8a'); for (let i = 0; i < 5; i++) d.line(12 + (i - 2) * 1.6, 15, 12 + (i - 2) * 3.5, 4 + Math.abs(i - 2) * 2, i % 2 ? c : '#bfe4ff'); d.disk(12, 4, 1.6, '#ffffff'); },
  mag_twin_bolt(d, c) { for (const [y, col] of [[7, c], [17, '#e0ccff']]) { d.line(2, y, 13, y, '#4a2a6a', 2); d.line(5, y, 14, y, col); d.disk(17, y, 3.4, col); d.disk(17, y, 1.6, '#ffffff'); } }, // (Roy 30.10, no look-alikes: two bolts side by side)
  heal_asclepius_touch(d, c) { d.line(12, 3, 12, 21, '#c8a050'); for (let i = 0; i < 6; i++) d.disk(12 + Math.sin(i * 1.3) * 3.5, 5 + i * 3, 1.6, i % 2 ? '#5aff8a' : c); d.disk(16, 5, 1.8, '#5aff8a'); d.p(17, 5, '#ffffff'); },
  heal_serpent_dart(d, c) { d.line(3, 15, 16, 15, '#c8a050', 2); for (const x of [7, 12]) d.ring(x, 15, 2.6, '#2a8a4a'); d.poly([[1, 12], [5, 15], [1, 18]], '#ffffff'); d.disk(19, 13, 3.6, '#5aff8a'); d.disk(19, 13, 2, '#2a8a4a'); d.p(20, 12, '#ffffff'); d.poly([[21, 15], [24, 18], [20, 17]], c); for (const [x, y] of [[8, 7], [13, 5], [16, 8]]) d.disk(x, y, 1.3, '#c8ffd0'); }, // (Roy 30.10, no look-alikes: a level dart with a serpent's head and coils on its shaft; Echidna's Slide is the serpent across the tile)
  heal_aegis(d, c) { d.poly([[12, 2], [21, 6], [19, 16], [12, 22], [5, 16], [3, 6]], '#c8902a'); d.poly([[12, 5], [18, 8], [17, 15], [12, 19], [7, 15], [6, 8]], '#ffe08a'); d.disk(12, 12, 3, '#3a6a3a'); d.p(11, 11, c); },
  heal_winged_sandals(d, c) { d.poly([[4, 18], [16, 18], [17, 21], [4, 21]], '#a07040'); d.poly([[16, 17], [22, 9], [20, 15], [23, 12], [19, 19]], '#ffffff'); d.line(8, 18, 10, 12, '#c8a050'); d.p(21, 10, c); },
  heal_sun_dart(d, c) { d.line(3, 20, 19, 6, '#ffe9a0'); d.poly([[17, 4], [22, 2], [20, 8]], '#ffffff'); d.disk(6, 18, 3.5, '#ffd04a'); for (let i = 0; i < 6; i++) { const a = i * PI / 3; d.line(6 + Math.cos(a) * 4, 18 + Math.sin(a) * 4, 6 + Math.cos(a) * 6, 18 + Math.sin(a) * 6, c); } },
  mag_triad_bolt(d, c) { d.line(4, 20, 18, 4, '#ff8a3a'); d.line(4, 20, 21, 12, '#bff0ff'); d.line(4, 20, 12, 3, '#bfe4ff'); d.disk(18, 4, 2.2, '#ff8a3a'); d.disk(21, 12, 2.2, '#bff0ff'); d.disk(12, 3, 2.2, '#bfe4ff'); d.disk(4, 20, 2.4, c); },
  mag_elemental_overload(d, c) { d.disk(12, 12, 4, c); d.disk(12, 12, 2, '#ffffff'); d.disk(12, 4, 2.6, '#ff8a3a'); d.disk(5, 17, 2.6, '#bff0ff'); d.disk(19, 17, 2.6, '#bfe4ff'); d.ring(12, 12, 9, '#ff5ad8'); },
  heal_holy_lance(d, c) { d.line(3, 21, 12, 12, '#c8a050', 2); d.poly([[10, 10], [22, 2], [14, 14]], '#fff2c0'); d.poly([[12, 11], [20, 4], [14, 12]], '#ffffff'); d.line(7, 11, 13, 17, c, 2); d.ring(17, 7, 6.5, '#ffe08a'); }, // (Roy 30.10, no look-alikes: a broad lance head in a halo, not a thin dart like the Sun-Dart's)
  heal_dawn_ray(d, c) { d.poly([[1, 1], [8, 1], [23, 18], [23, 23], [17, 23], [1, 8]], '#ffb0a8'); d.poly([[1, 1], [5, 1], [22, 21], [20, 22], [1, 5]], '#ffe8d0'); d.disk(3, 3, 3, '#ffffff'); d.rect(17, 14, 2, 6, '#8affa0'); d.rect(15, 16, 6, 2, '#8affa0'); void c; }, // (Roy 30.10, no look-alikes: a wide rosy beam of dawn from the corner, not a sun and a dart like the Sun-Dart's)
  heal_staff_of_asclepius(d, c) { d.rect(11, 3, 2, 19, '#c8a050'); for (let i = 0; i < 7; i++) d.disk(12 + Math.sin(i * 1.1) * 4, 5 + i * 2.5, 1.7, i % 2 ? '#5aff8a' : '#2a8a4a'); d.disk(16, 4, 2, '#5aff8a'); d.ring(12, 12, 10, c); },
  heal_healing_spring(d, c) { d.poly([[2, 21], [22, 21], [19, 15], [5, 15]], '#2a6a6a'); d.ring(12, 18, 6, '#8af0e0'); for (const [x, y] of [[7, 10], [17, 9], [12, 4]]) { d.disk(x, y, 2, '#bff0ff'); d.p(x, y - 1, '#ffffff'); } d.rect(11, 8, 2, 8, '#8affa0'); d.rect(8, 11, 8, 2, '#8affa0'); void c; }, // (Roy 30.10, no look-alikes: a pool with a green cross and drops, not a fountain like Mana Font's)
  mag_moonfire_bolt(d, c) { d.disk(10, 12, 7, '#c9cfdc'); d.disk(13, 10, 6, '#151229'); d.line(14, 14, 22, 20, '#c88aff'); d.disk(20, 18, 2.4, '#c88aff'); d.ring(20, 18, 4, c); },
  mag_three_faces(d, c) { d.rect(10, 6, 4, 15, '#3a3050'); d.rect(4, 8, 4, 13, '#3a3050'); d.rect(16, 8, 4, 13, '#3a3050'); d.rect(11, 3, 2, 3, '#bfe4ff'); d.rect(5, 5, 2, 3, '#ff6a1a'); d.rect(17, 5, 2, 3, '#9fe8ff'); d.p(12, 4, '#ffffff'); d.line(3, 22, 21, 22, c); },
  mag_hecate_torches(d, c) { for (const [x, y] of [[5, 12], [12, 5], [19, 12]]) { d.rect(x - 1, y + 2, 2, 7, '#6a4a2a'); d.disk(x, y, 2.6, '#a66bff'); d.disk(x, y - 1, 1.2, '#ffffff'); } d.ring(12, 14, 9, c); },
  heal_paean(d, c) { d.poly([[6, 4], [10, 4], [12, 18], [8, 20]], '#ffe9a0'); d.poly([[18, 4], [14, 4], [12, 18], [16, 20]], '#ffe9a0'); for (let i = 0; i < 3; i++) d.line(9 + i * 2, 7, 10 + i * 2, 17, '#ffffff'); d.disk(19, 18, 2, c); d.line(21, 18, 21, 12, c); },
  heal_laurel_dart(d, c) { d.line(4, 20, 18, 6, '#8a6a3a'); for (let i = 0; i < 5; i++) { d.poly([[6 + i * 3, 18 - i * 3], [3 + i * 3, 14 - i * 3], [7 + i * 3, 15 - i * 3]], i % 2 ? '#ffd04a' : '#c8a050'); } d.disk(19, 5, 2.4, c); },
  heal_helios_chariot(d, c) { d.ring(8, 15, 5, '#ffd04a'); d.line(8, 10, 8, 20, '#ffd04a'); d.line(3, 15, 13, 15, '#ffd04a'); d.poly([[13, 12], [21, 6], [22, 10], [15, 15]], '#ff8a3a'); d.line(2, 21, 22, 21, c); },
  heal_apollos_sunrise(d, c) { d.disk(12, 16, 7, '#ffd04a'); d.disk(12, 16, 4, '#fff2b0'); for (let i = 0; i < 7; i++) { const a = PI + i * PI / 6; d.line(12 + Math.cos(a) * 8, 16 + Math.sin(a) * 8, 12 + Math.cos(a) * 11, 16 + Math.sin(a) * 11, c); } d.rect(1, 17, 22, 6, '#2a2410'); },
  heal_song_of_muse(d, c) { d.line(7, 4, 5, 18, '#ffe9a0'); d.line(17, 4, 19, 18, '#ffe9a0'); d.line(6, 4, 18, 4, '#ffe9a0'); for (let i = 0; i < 4; i++) d.line(8 + i * 2.6, 5, 8 + i * 2.6, 17, '#ffffff'); d.rect(5, 18, 14, 3, '#c8902a'); d.disk(20, 8, 1.8, c); },
  heal_breath_of_asclepius(d, c) { d.rect(4, 17, 16, 3, '#5a5a6a'); d.disk(12, 13, 2.5, '#e8d8c8'); for (let i = 0; i < 4; i++) d.line(12, 10 - i * 2, 12 + Math.sin(i) * 2, 8 - i * 2, i % 2 ? '#ffffff' : c); d.ring(12, 8, 6, '#8affa0'); },
  mag_primordial_flame(d, c) { d.poly([[12, 1], [18, 10], [19, 16], [15, 22], [9, 22], [5, 16], [6, 10], [9, 13]], '#ff6a1a'); d.poly([[12, 7], [16, 14], [14, 20], [10, 20], [8, 15], [10, 12]], '#ffd04a'); d.disk(12, 17, 2.4, '#ffffff'); d.p(4, 5, c); d.p(20, 4, c); }, // (Roy 30.10, no look-alikes: a flame, not a sun disk like the Solar Bulwark's)
  mag_chaos_shard(d, c) { d.poly([[12, 2], [17, 11], [12, 22], [7, 11]], '#2a1438'); d.poly([[12, 5], [15, 11], [12, 18], [9, 11]], c); d.p(10, 9, '#ff8a3a'); d.p(14, 9, '#bff0ff'); d.p(12, 14, '#bfe4ff'); },
  mag_absolute_zero(d, c) { d.disk(12, 12, 4, '#ffffff'); for (let i = 0; i < 8; i++) { const a = i * PI / 4; d.line(12, 12, 12 + Math.cos(a) * 10, 12 + Math.sin(a) * 10, i % 2 ? c : '#9fe8ff'); d.disk(12 + Math.cos(a) * 9, 12 + Math.sin(a) * 9, 1.2, '#ffffff'); } },
  mag_zeus_judgment(d, c) { for (const x of [6, 12, 18]) d.poly([[x, 1], [x - 3, 11], [x, 11], [x - 2, 21], [x + 3, 8], [x, 8], [x + 2, 1]], x === 12 ? '#ffffff' : c); d.rect(2, 21, 20, 2, '#4a5a8a'); },
  mag_chaos_rift(d, c) { d.poly([[12, 2], [16, 8], [13, 12], [17, 18], [12, 22], [8, 16], [11, 12], [7, 6]], '#ff5ad8'); d.poly([[12, 5], [14, 9], [12, 12], [14, 17], [12, 19], [10, 15], [11, 12], [9, 7]], '#14081c'); d.ring(12, 12, 10, c); },
  mag_elemental_convergence(d, c) { d.disk(12, 12, 3.5, '#ffffff'); d.line(2, 4, 10, 10, '#ff8a3a'); d.line(22, 4, 14, 10, '#bff0ff'); d.line(12, 22, 12, 15, '#bfe4ff'); d.disk(3, 4, 2, '#ff8a3a'); d.disk(21, 4, 2, '#bff0ff'); d.disk(12, 21, 2, '#bfe4ff'); d.ring(12, 12, 6, c); },
  mag_spell_echo(d, c) { d.disk(9, 12, 5, c); d.disk(9, 12, 2.5, '#ffffff'); d.ring(13, 12, 6, '#7a5ab0'); d.ring(16, 12, 7.5, '#4a3a70'); },
  heal_panacea(d, c) { d.poly([[9, 3], [15, 3], [15, 7], [17, 10], [17, 21], [7, 21], [7, 10], [9, 7]], '#8ad8c8'); d.rect(9, 12, 6, 8, '#ffffff'); d.rect(11, 13, 2, 6, '#ff5a5a'); d.rect(9, 15, 6, 2, '#ff5a5a'); d.p(12, 5, c); },
  heal_elysian_dart(d, c) { d.line(3, 21, 19, 5, '#ffffff'); d.poly([[17, 3], [22, 2], [21, 7]], '#fff2c0'); d.ring(19, 5, 4, c); for (const [x, y] of [[6, 10], [16, 18]]) d.disk(x, y, 1.8, '#8affa0'); },
  heal_light_of_judgment(d, c) { d.rect(11, 1, 2, 9, '#fff2c0'); d.line(3, 9, 21, 9, '#ffe08a'); d.line(12, 9, 12, 20, '#ffe08a'); for (const x of [5, 19]) { d.line(x, 9, x - 3, 15, '#ffe08a'); d.line(x, 9, x + 3, 15, '#ffe08a'); d.poly([[x - 4, 15], [x + 4, 15], [x + 2, 18], [x - 2, 18]], '#c8902a'); } d.rect(8, 20, 8, 2, '#c8902a'); d.disk(12, 2, 1.6, '#ffffff'); d.p(12, 6, c); }, // (Roy 30.10, no look-alikes: the scales of judgment under a ray, not a spear of light like Athena's)
  heal_solar_flare(d, c) { d.disk(12, 12, 5, '#ffffff'); for (let i = 0; i < 12; i++) { const a = i * PI / 6; d.line(12 + Math.cos(a) * 6, 12 + Math.sin(a) * 6, 12 + Math.cos(a) * (i % 2 ? 9 : 11), 12 + Math.sin(a) * (i % 2 ? 9 : 11), i % 2 ? c : '#ffd04a'); } },
  heal_gift_of_hebe(d, c) { d.poly([[7, 6], [17, 6], [15, 14], [9, 14]], '#c8902a'); d.rect(11, 14, 2, 5, '#c8902a'); d.rect(8, 19, 8, 2, '#c8902a'); d.poly([[9, 7], [15, 7], [14, 11], [10, 11]], '#ffc8f0'); d.line(18, 3, 22, 1, c); d.p(16, 4, '#ffffff'); },
  heal_eternal_aegis(d, c) { d.ring(12, 12, 10, '#ffe08a'); d.ring(12, 12, 8, '#c8902a'); d.poly([[12, 5], [18, 8], [17, 15], [12, 19], [7, 15], [6, 8]], '#ffe08a'); d.disk(12, 12, 2.6, c); },
  heal_elysian_fields(d, c) { d.rect(1, 16, 22, 7, '#3a6a3a'); for (const [x, y, col] of [[4, 15, '#ffe9a0'], [9, 13, '#ffffff'], [14, 15, '#c8ffd0'], [19, 13, '#ffe9a0']]) { d.line(x, y + 1, x, y + 5, '#5aaa5a'); d.disk(x, y, 1.8, col); } d.disk(12, 5, 3, c); },
};
