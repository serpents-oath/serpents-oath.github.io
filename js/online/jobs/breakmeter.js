// BETA ONLINE JOBS, phase 7 (Roy's jobs spec 12.3, "a Break meter for bosses"): a boss's poise. GENERIC: any job's module puts
// Break on a boss through g.breakMeter.add(e, points); the warrior's (js/online/jobs/warrior.js) is the first. ONLINE ONLY
// (warrior.js installs it, and main.js installs that only online).
//   poise    100 to start; a blow with Break takes points off it
//   broken   at 0: 6 s in which the boss takes 20% more damage (every blow of hers, g.hitEnemy) and can be stunned 1 s; then
//            the bar comes back full and 25% bigger (12.3: "after each break the meter refills and the threshold rises 25%")
//   the bar  a thin gold bar under the boss's health bar (boss.js bossBar: CaveBoss and the quest bosses keep it in e.ui)
// Bosses have it (e.boss / e.T.boss), and elites a smaller one (Roy 29.10: "elite foes also get a Break gauge, a smaller one
// than bosses": BREAK_DEF.elite of the poise, its bar a thin strip under the elite's HP plate, online/synergy.js). The runner
// of the foe keeps it and the party shares it (online/synergy.js).
import { L } from '../../text.js';
import { t } from '../../i18n.js';
import { audio } from '../../audio.js';

export const BREAK_DEF = { poise: 100, dur: 6, taken: .20, grow: .25, stun: 1, elite: .5 }; // elite: an elite's gauge, x the boss's poise
export const isBossB = (e) => !!e && !!(e.boss || e.T?.boss);
export const breakable = (e) => !!e && !e.dead && (isBossB(e) || !!e.elite); // (a boss, or an elite: Roy 29.10)
export const poiseOf = (e, D = BREAK_DEF) => D.poise * (isBossB(e) ? 1 : D.elite);
const isBoss = breakable;
const play = (n, o) => { try { audio.sfxPlay(n, o); } catch { /* audio not started */ } };

export function installBreakMeter(g, o = {}) {
  if (g.breakMeter) return g.breakMeter;
  const D = { ...BREAK_DEF, ...o }, now = () => g.time || 0;
  const st = (e) => (e._brk ||= { max: poiseOf(e, D), poise: poiseOf(e, D), n: 0, until: -1 });
  const broken = (e) => !!e?._brk && e._brk.until > now();
  function bar(e) { // under the boss's health bar, while it has one
    const s = e._brk, el = e.ui; if (!s || !el) return;
    if (g.synergy?.drawBreak) return g.synergy.drawBreak(e); // BETA ONLINE JOBS phase 8 (online/synergy.js): one bar for the party, with its words
    let b = el.querySelector('.bb-break');
    if (!b) { b = document.createElement('div'); b.className = 'bb-break'; b.style.cssText = 'height:4px;margin:3px auto 0;width:100%;background:rgba(0,0,0,.45);border-radius:2px;overflow:hidden'; const f = document.createElement('div'); f.className = 'bb-break-fill'; f.style.cssText = 'height:100%;width:100%;background:#e8c060;transition:width .15s'; b.appendChild(f); el.appendChild(b); }
    const f = b.firstChild, br = broken(e); f.style.width = (br ? (s.until - now()) / D.dur * 100 : s.poise / s.max * 100).toFixed(1) + '%'; f.style.background = br ? '#ff7a3a' : '#e8c060';
  }
  function add(e, pts) {
    if (!isBoss(e) || !(pts > 0)) return false;
    const s = st(e); if (broken(e)) return false;
    s.poise -= pts;
    if (s.poise <= 0) { // broken: the window, a short stun, and the bar grows for the next time
      s.n++; s.until = now() + D.dur; s.max = poiseOf(e, D) * (1 + D.grow * s.n); s.poise = s.max;
      e.stunT = Math.max(e.stunT || 0, D.stun);
      g.floatAt?.(e.pos, t(L('שבור!', 'Broken!')), 'crit', (e.T?.height || 3) + .6);
      g.shake?.(.45); g.flash?.(.12, '#ffd890'); play('quake_slam', { vol: .8 }); play('bell', { vol: .5 });
      g.fx?.spawn?.(e.pos.clone ? e.pos.clone().setY(e.pos.y + (e.T?.height || 3) * .6) : e.pos, 30, { colors: ['#ffd890', '#ffffff', '#e8a040'], speed: 6, life: .8, gravity: 4, size: .16 });
    }
    bar(e); return true;
  }
  // every blow she lands on a broken boss: +20% (12.3)
  const hit0 = g.hitEnemy;
  g.hitEnemy = (e, mul, heavy, from, extra = {}) => hit0(e, broken(e) && !g.synergy ? mul * (1 + D.taken) : mul, heavy, from, extra); // (phase 8: online/synergy.js puts the +20% on every blow, basic ones too, in the items' pre)
  let acc = 0;
  g.updaters?.push({ fn: (dt) => { if ((acc += dt) < .2) return; acc = 0; for (const e of g.enemies || []) if (e._brk && !e.dead) bar(e); } });
  return (g.breakMeter = { add, broken, state: (e) => e?._brk ? { ...e._brk, broken: broken(e) } : null, D });
}
