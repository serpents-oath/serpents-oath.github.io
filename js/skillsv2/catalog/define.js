// SKILLS V2: the expander. A class file authors each job as compact rows (the design decisions: what the skill does, how it
// moves, looks and sounds); job() turns every row into the full record of the brief's section 12, deriving every number that
// is a rule rather than a choice (BEU from cast time and reach, mana from the BEU, cooldown from Roy's rules, SP from the
// tree's ladder), so balance is tuned in one place (common.js) and never by hand per skill. Pure: node and the browser.
import {
  GAME_JOB, CORE_LVL, WIZ_LVL, MOB_LVL, ULT_LVL, ULT_CD, ULT_MANA, ULT_BEU, CLASS_LOOK, JOB_ACCENT, PERF,
  beuFor, costFor, manaFor, reachOf, rangeBand, round2, ATTACK_DMG_MUL, RATE, REACH_K,
} from './common.js';
export const SUMMON_SHARE = .35;

// the tree's point ladder (Documentation/skills-v2/TREE.md): what each node of a job costs, by its place in the ladder
export const SP_LADDER = { regular: [1, 1, 2, 2, 2, 3, 3, 3], wizard: [1, 2, 2, 2, 3, 3, 3] };
// the points a job gives over its tier, and the "veteran" points the NEXT advancement adds to it (TREE.md "Points")
export const SP_POOL = { regular: { tier: 14, veteran: 3 }, wizard: { tier: 22, veteran: 5 } };

const PHASES = ['anticipation', 'execution', 'impact', 'follow_through', 'recovery'];
// the share of the cast each phase takes, by timing (the five phases of the brief's 11, sized to the cast time)
const PHASE_SHARE = {
  instant: [.25, .2, .1, .25, .2], combo: [.15, .45, .1, .15, .15], charge: [.45, .15, .1, .15, .15], channel: [.1, .65, .05, .1, .1],
  delayed: [.3, .2, .25, .1, .15], counter: [.2, .15, .3, .2, .15], sustain: [.3, .2, .1, .2, .2], summon: [.35, .25, .1, .15, .15],
  toggle: [.3, .2, .1, .2, .2], trap: [.3, .25, .1, .15, .2], store: [.2, .45, .15, .1, .1], sequence: [.12, .55, .13, .1, .1],
};
const isDamaging = (r) => r.c === 'Attack' || (r.c === 'Ultimate' && r.ultK !== 'support') || r.dmg === true;

// one job: cls (common.js CLASSES), tier 1-5, meta { name {he,en,es}, path names for the wizard }, rows
export function job(cls, tier, meta, rows) {
  const wiz = cls === 'wizard', out = [];
  const ladder = wiz ? WIZ_LVL[tier] : CORE_LVL[tier], sp = wiz ? SP_LADDER.wizard : SP_LADDER.regular;
  const look = CLASS_LOOK[cls], acc = JOB_ACCENT[tier];
  const count = { core: 0, damage: 0, support: 0 };
  for (const r of rows) {
    const slot = r.slot || 'core';
    let idx = -1, lvl;
    if (slot === 'core') { idx = wiz ? count[r.path]++ : count.core++; lvl = ladder[idx]; }
    else if (slot === 'mob') lvl = MOB_LVL[tier];
    else lvl = ULT_LVL[tier];
    lvl = r.L ?? lvl;
    const dmg = isDamaging(r), reach = slot === 'ult' ? (r.t === 'Single Target' ? 'single' : 'aoe') : reachOf(r.t, r.cap);
    // ---- the numbers
    let beu = 0;
    if (dmg) beu = slot === 'ult' ? round2(ULT_BEU[tier] * (reach === 'single' ? 1 : .5) * (r.bm || 1))
      // a summon that bites keeps its cooldown (Roy 05.11 'support'): it deals ~35% of her rate over its life while she keeps attacking
      : r.tm === 'summon' && r.keepCd ? round2(RATE * (REACH_K[reach] ?? 1) * (r.d || 6) * SUMMON_SHARE * (r.bm || 1))
      : beuFor(r.ct, reach, r.bm || 1);
    const cost = slot === 'ult' ? ULT_MANA : r.cost ?? (dmg ? costFor(beu, reach) : null);
    let cd, cdRule;
    if (slot === 'ult') { cd = ULT_CD[tier]; cdRule = 'ultimate: kept (Roy 05.11)'; }
    else if (slot === 'mob') { cd = r.cd; cdRule = 'mobility: PROPOSED kept (brief 8 asks a cooldown; js/skillrules.js gives a no-damage move 0, Roy to confirm)'; }
    else if (dmg && !r.keepCd) { cd = 0; cdRule = 'attack: none, the shared cast gate + mana (Roy 05.11, damage x0.8)'; }
    else { cd = r.cd; cdRule = 'buff/heal/shield/summon/control: kept (Roy 05.11)'; }
    const hitsN = r.nh || 1, dotShare = r.dot?.share || 0;
    const scaling = dmg ? {
      formula: `beu x tierK(job level, tier ${tier}) x job knob x skillBase(weapon)${slot === 'ult' ? ' (boss takes x0.8: skillcat.js ULT_BOSS_TAKEN)' : ` x ${ATTACK_DMG_MUL} (attack rule)`}`,
      beu_per_target: beu, reach, hits: hitsN, beu_per_hit: round2(beu * (1 - dotShare) / hitsN),
      dot: r.dot ? { kind: r.dot.k, share: dotShare, beu: round2(beu * dotShare), ticks: r.dot.n || 4, every: r.dot.every || 1 } : null,
      condition: r.cond || null, knob: r.bm || 1,
    } : null;
    const heal = r.heal ? { formula: 'pct x target max HP x HealMult (magedata.js HEAL)', ...r.heal } : null;
    // ---- animation (brief 11: five phases, timed on the cast)
    const an = (r.an || '').split('|').map((s) => s.trim());
    const share = PHASE_SHARE[r.tm] || PHASE_SHARE.instant, ct = Math.max(.2, r.ct || .5);
    const animation_spec = { pose: r.al, language: r.al, cast_time: ct };
    PHASES.forEach((p, i) => { animation_spec[p] = { text: an[i] || '', seconds: round2(ct * share[i]) }; });
    animation_spec.hit_frame_s = round2(ct * (share[0] + share[1])); // damage lands on the data's event, never on a visual frame
    // ---- VFX / SFX / icon (composed from the class language, the job's tier curve and the skill's own motif)
    const [sCast, sHit, sEnd, sLoop] = (r.sx || '').split('|').map((s) => s.trim());
    const vfx_spec = {
      motif: r.vx, shape: r.sh, palette: r.pal || look.palette, material: look.material, accent: acc.accent,
      particles: { max: Math.round(acc.particles * (slot === 'ult' ? 2 : r.c === 'Mobility' ? .75 : 1)), reduced: Math.round(acc.particles * PERF.reducedParticles) },
      lights: PERF.maxLights, overdraw_layers: Math.min(PERF.overdrawLayers, acc.layers + (slot === 'ult' ? 1 : 0)),
      attach: r.sh === 'self' || r.sh === 'aura' ? 'character' : ['dash', 'leap', 'blink', 'slide', 'glide'].includes(r.sh) || r.mv !== 'none' && r.c === 'Mobility' ? 'character path' : r.t === 'Ground Target' || r.sh === 'zone' || r.sh === 'trap' || r.sh === 'ground' ? 'ground point' : 'weapon + target',
      duration_s: r.d || round2(ct * .9), telegraph: r.tm === 'delayed' || r.tm === 'charge' || slot === 'ult' ? 'ground telegraph that fills to the impact' : 'none', readability: 'never covers boss telegraphs: drawn under them (renderOrder) and dimmed inside a boss arena',
      buff_visual: r.buff?.vis || null,
    };
    const sfx_spec = { family: look.sound, cast: sCast || '', impact: sHit || '', end: sEnd || '', loop: sLoop || null };
    const icon_spec = { glyph: r.ic, frame: slot === 'ult' ? `ultimate frame, tier ${tier} (skillicons.js ultFrame)` : slot === 'mob' ? 'mobility frame (chevron corner)' : `${r.c.toLowerCase()} frame`, palette: (r.pal || look.palette).slice(0, 3), size: '24x24 painted tile, readable at 16 px' };
    const statuses = (r.st || []).map((s) => { const [k, d] = String(s).split(':'); return { status: k, duration_s: d ? +d : null }; });
    const rec = {
      skill_id: r.id, name: { he: r.n[0], en: r.n[1], es: r.n[2] }, class: cls, game_job: GAME_JOB[cls], job_tier: tier, job_name: meta.name,
      path: wiz ? (slot === 'core' ? r.path : null) : null, slot, unlock_level: lvl,
      category: r.c, target_type: r.t, role: r.ro,
      range_and_area: { range_m: r.r || 0, radius_m: r.rad || 0, arc_rad: r.arc || 0, width_m: r.w || 0, shape: r.sh, max_targets: r.cap || (r.t === 'Single Target' ? 1 : null), line_of_sight: r.los !== false },
      cast_time: ct, cooldown: { seconds: cd ?? 0, rule: cdRule, cast_gate: true },
      resource_cost: { type: 'mana', cost_units: cost, mana_at_unlock: cost == null ? 0 : slot === 'ult' ? ULT_MANA : manaFor(cost, lvl, tier), note: r.res && r.res !== 'mana' ? r.res : null },
      duration: r.d || 0, damage_or_heal_scaling: scaling || heal || (r.shield ? { formula: 'pct x target max HP, absorbs any damage', ...r.shield } : null),
      buff: r.buff ? { ...r.buff, duration_s: r.d || 0, party: !!r.buff.party } : null,
      status_effects: statuses, stacking_rules: r.stk || (r.buff ? 'refresh: a recast restarts the timer, never stacks with itself' : statuses.length ? 'refresh per foe; never stacks with itself (synergy.js: later end wins)' : 'none'),
      skill_tree_requirements: { job_tier: tier, path: wiz && slot === 'core' ? r.path : null, prerequisites: r.pre || [], sp_cost: slot === 'core' ? sp[idx] : 0, branch: r.br || (wiz ? r.path : null), unlock: slot === 'core' ? 'skill points in the job tree' : slot === 'mob' ? "quest: the job's road of Hermes (mobility_quest.js)" : "trial: the job's ultimate trial (ult_long.js)" },
      animation_spec, vfx_spec, sfx_spec, icon_spec,
      balance_notes: r.bn || '', legacy_ids: r.lg || [], evolves_from: r.evo || null, variants: r.variants || null,
      // the ten components of the brief's duplicate rule (js/skillsv2/dupaudit.js)
      traits: { targeting: r.t, shape: r.sh, movement: r.mv || 'none', timing: r.tm || 'instant', range: rangeBand(r.r), resource: r.res || 'mana', status: statuses.map((s) => s.status).sort().join('+') || 'none', role: r.ro, interaction: r.ia || 'none', animation: r.al },
    };
    out.push(rec);
  }
  return out;
}
