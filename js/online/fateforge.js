// BETA ONLINE: THE FATEFORGE (Roy 19.11; js/fateforge.js is the game's side). Online the server is the authority: every attempt
// and every thread recipe is rpc ff_attempt / ff_craft (server/supabase/migrations/20261227100000_fateforge.sql), which checks
// the same rules again, rolls, takes the thread, the fee and the slot and writes the new id into the SAVED world. The page holds
// its saves around the call (as the arrows and the bank do: play.js freeze / thaw), then makes the same change to the hero it
// shows (swapCopy, the server's ff_swap), and the purse follows the progress report (the server's). STATS exist online only
// (stats.js): the forge offers it here for job gear. A dev start with no character (?mode=online, no server) plays locally.
import { online as client } from './client.js';
import { errorText } from './messages.js';
import { t, LANG } from '../i18n.js';
import { setStatsEngine, swapCopy } from '../fateforge.js';
import { WHY } from '../fateforge_rules.js';

const uuid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => ((Math.random() * 16) | 0).toString(16)));

export function installFateforgeOnline(g) {
  setStatsEngine(true);
  const F = g.fateforge; if (!F) return;
  const toast = (e) => g.ui?.toast?.(WHY[e?.code] ? t(WHY[e.code]) : errorText(e, LANG), 3800);
  // the call, with the saves held; returns the server's answer or null (said why)
  async function call(fn, args) {
    const cid = g.onlineChar?.id, sess = g.online;
    if (!cid || !sess?.freeze) return undefined; // (no character: the local rules)
    let v = null;
    try {
      try { await g.onlineProgress?.flush?.(); } catch { /* the purse is the server's anyway */ }
      const rev = await sess.freeze(g.onlineRecord?.());
      v = await client.rpc(fn, { p_char: cid, ...args, p_rev: rev });
    } catch (e) { await sess.thaw?.(); return { ok: false, code: e?.code || 'UNEXPECTED', err: e }; }
    return { ok: true, v, thaw: (fnApply) => { try { fnApply(); } finally { /* the save that waited goes out with the change */ } return sess.thaw?.(Number.isInteger(v?.rev) ? v.rev : undefined); } };
  }
  F.remote = {
    async attempt(id, type) {
      const H = g.hero, r = await call('ff_attempt', { p_item: id, p_type: type, p_attempt: uuid() });
      if (r === undefined) return { local: true };
      if (!r.ok) { if (!WHY[r.code]) toast(r.err || r); return { ok: false, code: r.code }; }
      const v = r.v; let slot = null;
      await r.thaw(() => { H.takeItem(v.need, 1); slot = swapCopy(H, v.from, v.to); });
      try { await g.onlineProgress?.sync?.(); } catch { /* the next report brings the purse */ }
      return { ok: true, success: !!v.success, from: v.from, to: v.to, need: v.need, fee: v.fee, slot };
    },
    async craft(rec, type, out) {
      const H = g.hero, r = await call('ff_craft', { p_recipe: rec.id, p_type: type });
      if (r === undefined) return { local: true };
      if (!r.ok) { if (!WHY[r.code]) toast(r.err || r); return { ok: false, code: r.code }; }
      await r.thaw(() => { H.takeItem(rec.from, rec.n); H.addItem(r.v.out, 1); });
      try { await g.onlineProgress?.sync?.(); } catch { /* */ }
      return { ok: true, out: r.v.out };
    },
  };
}
