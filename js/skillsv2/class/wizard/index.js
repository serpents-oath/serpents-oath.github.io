// SKILLS V2, package Z: the wizard's class pack. install.js loads it behind ?skillsv2=1&sv2cls=wizard (or all; or remembered as 'so.sv2cls', MIGRATION.md 1, step 3)
// once the runtime is up, and it gives every one of her 80 records (catalog/wizard.js) through runtime.overrideSkill:
//   pose   'wz:<id>' (poses.js: her own registered pose; the ultimates one per variant, picked at the frame)
//   look   the record's own effect (looks1..5.js over QUIET: the generic look never shows under hers; ults.js for the four
//          ultimates, damage and support, and for the two biting summons, whose damage is spread over their life)
//   sfx    three synth cues of her own (sfx.js: 'wz_<id>_cast' / '_impact' / '_end'), logged for the tests
// plus the Three Faces' echo (wiz4_ult: her spells echo on two more foes at 40% for 10 s), the save mapping (saves.js) and
// g.skillsV2.wizard for the tests (cues, looks, the variant, mapSave).
import { registerWizardPoses, setVariantSource, poseKey } from './poses.js';
import { registerCues } from './sfx.js';
import { audio } from '../../../audio.js';
import { QUIET, chest, LG, hit } from './common.js';
import { LOOKS1 } from './looks1.js';
import { LOOKS2 } from './looks2.js';
import { LOOKS3 } from './looks3.js';
import { LOOKS4 } from './looks4.js';
import { LOOKS5 } from './looks5.js';
import { ULTS, SUMMONS, echoState } from './ults.js';
import { mapSave, majorOf } from './saves.js';

export const LOOKS = { ...LOOKS1, ...LOOKS2, ...LOOKS3, ...LOOKS4, ...LOOKS5 };
const ON_RE = /(^|[,\s])(wizard|wiz|mage|all)($|[,\s])/;
export const wizardOn = (search = globalThis.location?.search || '') => ON_RE.test(new URLSearchParams(search).get('sv2cls') || '');

export function installWizard(g, api, R = api?.runtime) {
  if (!R || !api?.catalog) return null;
  if (api.wizard) return api.wizard;
  const C = api.catalog, recs = C.SKILLS.filter((r) => r.class === 'wizard');
  const variant = () => (majorOf(g) === 'support' ? 'support' : 'damage');
  setVariantSource(variant);
  const poses = registerWizardPoses();
  const cues = [], W = { recs: recs.length, looks: LOOKS, poses, cues, variant, echo: echoState, mapSave: () => mapSave(g, api, R), cueNames: {}, overridden: 0 };
  const log = (n) => { cues.push(n); if (cues.length > 400) cues.splice(0, 200); };
  if (!audio.sfxPlay._wz) { const p0 = audio.sfxPlay; audio.sfxPlay = Object.assign(function (n, ...a) { if (typeof n === 'string' && n.startsWith('wz_')) log(n); return p0.call(this, n, ...a); }, { _wz: true }); } // (the tests read which of her cues played)
  for (const r of recs) {
    const id = r.skill_id, L0 = LOOKS[id] || ULTS[id] || SUMMONS[id], el = L0?.el || 'arcane';
    const names = registerCues(r, el, r.slot === 'ult' ? 1.3 : 1); W.cueNames[id] = names;
    const sfx = { cast: names.cast, impact: names.impact, end: names.end }; // (names, not functions: other players' pages play them too, net.js)
    const spec = { pose: poseKey(id), sfx };
    if (L0?.remote) spec.remote = L0.remote; // (a whole cast of its own is never replayed: its look for other players)
    if (L0?.run) spec.run = L0.run; // (a whole cast of its own: the biting summons; the ultimates choose by variant)
    if (L0?.look) spec.look = (ctx) => withEcho(g, ctx, { ...QUIET, ...L0.look(ctx) });
    else spec.hooks = { ...QUIET };
    R.overrideSkill(id, spec);
    // (the runtime reads O.run at each cast: the variant's own whole cast, or none for the hooks' way)
    if (L0?.runFor) { const O = R.OVERRIDES.get(id); delete O.run; Object.defineProperty(O, 'run', { enumerable: true, configurable: true, get: () => L0.runFor(variant()) }); }
    R.ensure(id); W.overridden++;
  }
  // the save: mapped now (a hero already in the world) and on every attach (a character loaded later)
  const J = g.jobs;
  if (J?.attach && !J.attach._wz) { const a0 = J.attach; J.attach = Object.assign((hero, d) => { const out = a0(hero, d); try { W.lastMap = mapSave(g, api, R); } catch (e) { console.warn('wizard save map', e); } return out; }, { _wz: true }); }
  if (g.hero) try { W.lastMap = mapSave(g, api, R); } catch (e) { console.warn('wizard save map', e); }
  api.wizard = W;
  return W;
}

// the Three Faces (wiz4_ult, damage): while it lasts, each blow of her spells is echoed on up to two other foes near it at 40%
function withEcho(g, ctx, H) {
  const imp = H.impact;
  const area = ['around', 'point', 'leap'].includes(ctx.entry?.tgt) && (ctx.entry?.radius || 0) >= 1.5 && (ctx.entry?.radius || 0) <= 8 && ctx.rec.category !== 'Mobility' && (ctx.rec.damage_or_heal_scaling?.beu_per_target > 0 || ['zone', 'ground', 'circle', 'ring'].includes(ctx.rec.vfx_spec.shape)); // (a blessing round her needs no mark on the ground)
  return { ...H, impact(c, h, ctr, foes, i) {
    imp?.(c, h, ctr, foes, i);
    if (area && !c._wzArea && ctr) { // (an area spell marks its ground once: its reach reads at the game's camera)
      c._wzArea = true; const F = LG(c), r = (h?.r || c.e.radius || 3) * .95, col = c.rec.vfx_spec.palette?.[0] || '#b07aff';
      F.decal(ctr, { kind: 'disc', color: col, add: false, r, life: Math.min(4, Math.max(1.4, c.rec.duration || 0)), op: .32, growRate: 5 });
    }
    if (c.remote || ctx.remote) return; // (another player's cast: her own echo is not theirs)
    const E = echoState;
    if (E.mode === 'support' && E.until > (g.skillFx?.now?.() ?? g.time ?? 0) && ['Heal', 'Shield'].includes(c.rec.category) && !c._echoed) { // (the Key: her heal or shield, to the party at 40%)
      c._echoed = true; const sc = c.rec.damage_or_heal_scaling || {}, F = LG(c);
      try { g.partyBuff?.send?.('v2_echo_' + c.rec.skill_id, { heal: (sc.pct || .1) * E.pct, guard: c.rec.category === 'Shield' ? .1 * E.pct : 0, dur: 4, r: 12, color: '#ffd76a', label: c.rec.name }); } catch { /* not in a party */ }
      for (let j = 0; j < 2; j++) F.glow(chest(c.p, .9), { color: '#ffd76a', size: .5, life: .8, vel: { x: Math.cos(j * Math.PI) * 2, y: 1.5, z: Math.sin(j * Math.PI + .5) * 2 } });
      E.echoed++;
    }
    if (!h?.beu || !foes.length || E.mode !== 'damage' || !(E.until > (g.skillFx?.now?.() ?? g.time ?? 0)) || c.rec.slot === 'ult') return;
    const used = new Set(foes), src = foes[0], others = c.core.targets({ kind: 'circle', x: src.pos.x, z: src.pos.z, r: 8, cap: 2, not: used, los: false });
    const F = LG(c);
    for (const f of others) { if (c.core.strike(c, f, h.beu * E.pct, { set: new Set(), phase: 'echo' })) { F.beam(chest(src), chest(f), { color: '#b07aff', core: '#ffffff', width: .1, life: .3 }); hit(F, 'arcane', chest(f), .6); E.echoed++; } }
  } };
}
