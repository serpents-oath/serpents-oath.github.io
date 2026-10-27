// BETA ONLINE, Phase E: the character's stat points in the game (ONLINE ONLY: main.js calls installOnlineStats only when
// js/mode.js says online; the campaign never runs any of this).
//   * the numbers and the rules: balance.js (STR DEX INT VIT HP MP SPD, 8 points a level, derived, caps, calculation order)
//   * the hero's real numbers: rpg.js setStatLayer (max HP / Mana, guard, crit, attack speed, move speed) and g.statDamage
//     (STR on physical hits, INT on magic ones: main.js hitEnemy, skillcore.js dotAmount)
//   * the server is the truth: the allocation, the level the points come from and the rev are read from the character's row,
//     and spending goes through rpc/allocate_stats (server/supabase/migrations/20261028120000_phase_e_stats.sql), which checks
//     every rule again. What is shown before the server says yes is only a preview; nothing is applied until it answers.
//   * the window: statswin.js (O, the 'stats' action in keys.js)
// The character: g.onlineChar.id (set when an online character enters the world, js/online/play.js on the online-cd branch),
// or bind(id) (tests). Its rev is the one the world saves use: allocate_stats checks it (and leaves it as it is), so the rev
// sent is the world-save session's latest (play.js g.online.rev); a STALE_REV re-reads the row and tries once more.
import { setStatLayer } from '../rpg.js';
import { STAT_KEYS, NO_BONUS, cleanAlloc, statBonus, pointsTotal, spent, allocProblem } from './balance.js';
import { openStatsWindow } from './statswin.js';

export function installOnlineStats(g, { client, ui } = {}) {
  const st = { id: null, alloc: cleanAlloc(null), rev: 0, level: null, bonus: { ...NO_BONUS }, loading: null, err: null };
  let override = null; // a preview allocation (only while preview() reads the hero's numbers)
  const bonusNow = () => (override ? statBonus(override) : st.bonus);
  setStatLayer(() => bonusNow());
  // the hit's kind: magic when the skill is tagged magic (catalog) or cast as magic (legacy skills: extra.magic); else physical
  const isMagic = (x) => !!(x && (x.magic || (Array.isArray(x.tags) && x.tags.includes('magic'))));
  g.statDamage = (x) => { const B = bonusNow(); return 1 + (isMagic(x) ? B.magic : B.phys); };

  const setRow = (row) => {
    st.id = row.id; st.alloc = cleanAlloc(row.alloc); st.rev = row.rev | 0; st.level = Math.max(1, row.level | 0);
    st.bonus = statBonus(st.alloc); st.err = null;
  };
  async function load(id = st.id || g.onlineChar?.id) {
    if (!id || !client?.select) return null;
    const rows = await client.select(`characters?select=id,level,alloc,rev&id=eq.${encodeURIComponent(id)}`);
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) { const e = new Error('NOT_FOUND'); e.code = 'NOT_FOUND'; throw e; }
    setRow(row);
    g.hero?.clamp?.(); g.syncHud?.(true);
    return S.view();
  }
  const S = {
    get bound() { return !!st.id; },
    get id() { return st.id; },
    get alloc() { return { ...st.alloc }; },
    get rev() { return st.rev; },
    // the level the points come from: the server's (a level gained in play counts once report_progress has recorded it:
    // progress.js calls serverLevel right after); unbound (a dev start with no character): the hero's own, for the preview only
    get level() { return st.level ?? g.hero?.level ?? 1; },
    // the level the server recorded for this character (progress.js, after an accepted report): the points follow at once
    serverLevel(level) {
      const L = level | 0; if (!st.id || L < 1 || L === st.level) return;
      st.level = L; g.statsWin?.render?.();
    },
    get total() { return pointsTotal(S.level); },
    get unspent() { return S.total - spent(st.alloc); },
    bonus: () => ({ ...bonusNow() }),
    // her speed over her base from the stats (gear, blessings, SPD), for the online fast-run pose: > 1.3 runs with the weapon back
    speedRatio: () => g.hero?.speedRatio ?? 1 + bonusNow().speed,
    view: () => ({ id: st.id, alloc: { ...st.alloc }, rev: st.rev, level: S.level, total: S.total, unspent: S.unspent }),
    // read the character's row (alloc, level, rev); bind(id) also chooses it
    load: () => (st.loading ||= load().finally(() => { st.loading = null; })),
    async bind(idOrRow) {
      if (idOrRow && typeof idOrRow === 'object') { setRow(idOrRow); g.hero?.clamp?.(); g.syncHud?.(true); return S.view(); }
      st.id = idOrRow || null; return S.load();
    },
    // the hero's numbers as they would be with this allocation (the window's preview line), without touching anything
    preview(alloc) {
      const H = g.hero; if (!H) return null;
      override = cleanAlloc(alloc);
      try { const s = H.stats, B = statBonus(override); return { maxHp: s.maxHp, maxMp: s.maxMp, guard: s.guard, crit: s.crit, atkSpeed: s.atkSpeed, speed: s.speed, phys: s.power * (1 + B.phys), magic: s.power * (1 + B.magic), speedRatio: 1 + (s.speed || 0) }; }
      finally { override = null; }
    },
    // spend points: `add` is what to add to each stat ({str: 3, spd: 1}). Resolves {ok, view} or {ok: false, code}.
    async spend(add) {
      if (!st.id) return { ok: false, code: 'NO_CHARACTER' };
      const next = { ...st.alloc };
      for (const k of STAT_KEYS) next[k] += Math.max(0, (add?.[k] | 0));
      const bad = allocProblem(S.level, next, st.alloc); if (bad) return { ok: false, code: bad };
      const send = (rev) => client.rpc('allocate_stats', { p_id: st.id, p_alloc: next, p_rev: rev });
      let r;
      try { r = await send(g.online?.rev ?? st.rev); }
      catch (e) {
        if (e?.code !== 'STALE_REV') return { ok: false, code: e?.code || 'UNEXPECTED' };
        // a world save moved the rev since we read it: read the row again and, if nothing we based this on changed, once more
        try {
          const before = JSON.stringify(st.alloc); await load(st.id);
          if (JSON.stringify(st.alloc) !== before) return { ok: false, code: 'STALE_REV' };
          r = await send(st.rev);
        } catch (e2) { return { ok: false, code: e2?.code || 'UNEXPECTED' }; }
      }
      st.alloc = cleanAlloc(r.alloc); st.rev = r.rev | 0; st.level = r.level | 0 || st.level; st.bonus = statBonus(st.alloc);
      g.hero?.clamp?.(); g.syncHud?.(true); // spending never heals: the current HP and Mana stay (clamped to the new maximum)
      return { ok: true, view: S.view() };
    },
  };
  g.onlineStats = S;
  // the window (O): opened and closed by main.js's loop (the 'stats' action), never pausing the game
  const W = openStatsWindow(g, S, { ui });
  g.statsWin = W;
  // an online character entering the world: its points are read before the hero is made (main.js startGame), so its HP and
  // Mana start against the right maximum
  S.beforeHero = async () => { if (g.onlineChar?.id && g.onlineChar.id !== st.id) { try { await S.bind(g.onlineChar.id); } catch (e) { st.err = e?.code || 'NETWORK'; console.warn('stats', st.err); } } };
  return S;
}
