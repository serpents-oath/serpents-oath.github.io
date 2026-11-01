// BETA ONLINE ONLY: the Switch Main skill (Roy 1.11): a bar-placeable special skill that changes the main job, like the mount's
// Call mount (mounts.js) is a skill that is not an attack. It exists in a character's skills once she holds a second job (granted by
// jobs.js when the Second Oath is sworn and for every character that already has one; gone with the second job) and, cast from the
// bar or its key, runs jobs.js J.switchMain with the same rules, the same 10 s cooldown and the same refusals (toasts).
// jobs.js installs it; main.js (castSkillId) and skills.js (castSkill) route a skill marked switchMain to g.jobs.switchMain.
import { SKILLS, addSkillDraw } from '../weapons.js';

const L = (he, en, es) => ({ he, en, es: es ?? en });
export const SWITCH_SKILL = 'switch_main';

// (defined by jobs.js installJobs, online only: the campaign's skill table stays its 155)
export function defineSwitchSkill() {
if (SKILLS[SWITCH_SKILL]) return;
SKILLS[SWITCH_SKILL] = {
  id: SWITCH_SKILL, color: '#e2ad48', bg: '#1d3a38', mana: 0, cd: 10, needs: null, anim: 'cast', dur: .3, unlock: 1, tier: 1, grade: 0,
  gift: true, switchMain: true, anyState: true,
  name: L('החלפת מקצוע', 'Switch Main', 'Cambiar de clase'),
  desc: L('קופצת באוויר, מסתובבת סיבוב שלם ונוחתת כמקצוע השני: הרמה, הנקודות, הכישורים, הבר וסט הציוד של אותו מקצוע. לא באמצע קרב, לא על רכוב ולא בניסיון. 10 שניות המתנה.',
    'Leap into the air, spin once and land as your other job: its level, points, skills, bar and gear set. Not in the middle of a fight, not while riding or in a trial. 10 s cooldown.',
    'Salta al aire, gira una vez y aterriza como tu otra clase: su nivel, puntos, habilidades, barra y equipo. No en mitad de un combate, ni a lomos de una montura ni en una prueba. 10 s de espera.'),
  source: L('מגיע עם השבועה השנייה', 'Comes with the Second Oath', 'Llega con el segundo juramento'),
};
// the icon: two serpents, gold and teal, chasing each other round a ring of arrows (the two jobs trading places)
addSkillDraw(SWITCH_SKILL, (d) => {
  d.poly([[3, 9], [8, 4.5], [14, 4.5], [14, 2], [20, 7], [14, 12], [14, 9.5], [9.5, 9.5], [6.5, 12]], '#e2ad48');
  d.poly([[4.5, 9.2], [8.5, 5.8], [15.5, 5.8], [15.5, 4.6], [18, 7], [15.5, 9.4]], '#fbe7a1');
  d.poly([[21, 15], [16, 19.5], [10, 19.5], [10, 22], [4, 17], [10, 12], [10, 14.5], [14.5, 14.5], [17.5, 12]], '#34d1bf');
  d.poly([[19.5, 14.8], [15.5, 18.2], [8.5, 18.2], [8.5, 19.4], [6, 17], [8.5, 14.6]], '#bff6ee');
  d.p(8, 6, '#1d1208'); d.p(16, 17, '#06201c');
});
}
