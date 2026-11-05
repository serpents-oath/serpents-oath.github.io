// SKILLS V2: the duplicate audit (brief 6, "rule against duplicates"; 14 step 5). Two skills are too alike when they share most
// of: activation, movement, target type, area, main effect and combat role. The brief's ten components are compared one by one
// (define.js traits): targeting, shape, movement, timing, range, resource, status, role, interaction, animation language.
// Pure (node + browser).
//   same job          FAIL when two skills share >= JOB_FAIL components (they must differ in at least 3 of 10), or share both
//                     the animation language and the shape (they would LOOK the same)
//   same class, other job   FAIL at >= CLASS_FAIL (an evolution must still change at least 2); WARN at CLASS_FAIL - 1
//                     unless the later one declares evolves_from (a deliberate evolution line, brief 6)
//   other classes     WARN at >= CROSS_WARN (identity check only: classes may share a dash, never a whole skill)
export const COMPONENTS = ['targeting', 'shape', 'movement', 'timing', 'range', 'resource', 'status', 'role', 'interaction', 'animation'];
export const JOB_FAIL = 8, CLASS_FAIL = 9, CROSS_WARN = 9;

export function similarity(a, b) {
  const same = COMPONENTS.filter((k) => a.traits[k] === b.traits[k]);
  return { n: same.length, same, differ: COMPONENTS.filter((k) => !same.includes(k)) };
}
const jobKey = (r) => r.class + ':' + r.job_tier;

export function dupAudit(recs) {
  const fails = [], warns = [], evolutions = [], pairs = { job: 0, cls: 0, cross: 0 };
  let worstJob = 0;
  for (let i = 0; i < recs.length; i++) for (let j = i + 1; j < recs.length; j++) {
    const a = recs[i], b = recs[j], s = similarity(a, b), tag = `${a.skill_id} ~ ${b.skill_id} (${s.n}/10 shared; differ: ${s.differ.join(', ') || 'nothing'})`;
    if (jobKey(a) === jobKey(b)) {
      pairs.job++; worstJob = Math.max(worstJob, s.n);
      if (s.n >= JOB_FAIL) fails.push('same job: ' + tag);
      else if (a.traits.animation === b.traits.animation && a.traits.shape === b.traits.shape) fails.push('same job, same look (animation + shape): ' + tag);
    } else if (a.class === b.class) {
      pairs.cls++;
      const evo = a.evolves_from === b.skill_id || b.evolves_from === a.skill_id;
      if (s.n >= CLASS_FAIL) fails.push('same class: ' + tag);
      else if (s.n === CLASS_FAIL - 1) (evo ? evolutions : warns).push((evo ? 'evolution: ' : 'same class, close: ') + tag);
      else if (evo) evolutions.push('evolution: ' + tag);
    } else {
      pairs.cross++;
      if (s.n >= CROSS_WARN) warns.push('other class, close: ' + tag);
    }
  }
  return { ok: fails.length === 0, fails, warns, evolutions, pairs, worstJob };
}
