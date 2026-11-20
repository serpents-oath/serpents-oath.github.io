// BETA ONLINE: THE FATEFORGE (Roy 19.11; js/fateforge.js is the game's side). Online the server is the authority: every attempt
// and every thread recipe is rpc ff_attempt / ff_craft (server/supabase/migrations/20261228100000_fateforge.sql), which checks
// the same rules again, rolls, takes the thread, the fee and the slot and writes the new id into the SAVED world. The page holds
// its saves around the call (as the arrows and the bank do: play.js freeze / thaw), then makes the same change to the hero it
// shows (swapCopy, the server's ff_swap), and the purse follows the progress report (the server's). STATS exist online only
// (stats.js): the forge offers it here for job gear. A dev start with no character (?mode=online, no server) plays locally.
// Roy 20.11 (the acquisition spec, "style it to our game"): installFateLoot below is where the threads and the two catalysts
// come from, all rolled by the SERVER (migration 20261229100000_fateforge_sources.sql): this page only reports what happened
// and puts what the server rolled into her satchel, then acks it (the anticheat's grants).
//   * a kill of hers (main.js onEnemyKilled -> g.ffLoot.onKill): the world spawn's name, level and elite / leader bits go in a
//     batch (rpc ff_kills, every few seconds); not one another player felled (_lootless), a summon or a split (ffSpawned), a
//     one-page monster ('n:' names), a story one or a no-EXP one. The server pays each name once, whoever reports it.
//   * a boss cave's keeper she hurt (bosscaves.js CaveBoss: its T.bc): rpc ff_boss_claim, her completion claim
//   * a party dungeon's reward (dungeons/instance.js claim -> g.ffLoot.dungeon): rpc ff_dungeon_claim
//   * Tartarus's reward (events/tartarus -> g.ffLoot.tartarus): rpc ff_tartarus_claim (its extra Divine is off on the server)
//   * what was rolled but not yet in her satchel (a page that closed): rpc ff_drops_pending at the start
// The recipes go to the 5-argument ff_craft (one craft id each: a lost answer or a double click never crafts twice).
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
    async craft(rec, type, out, ins) {
      const H = g.hero, r = await call('ff_craft', { p_recipe: rec.id, p_type: rec.typed ? type : null, p_craft: uuid() });
      if (r === undefined) return { local: true };
      if (!r.ok) { if (!WHY[r.code]) toast(r.err || r); return { ok: false, code: r.code }; }
      const take = Array.isArray(r.v?.ins) ? r.v.ins : ins;
      await r.thaw(() => { for (const [id, n] of take) H.takeItem(id, n); H.addItem(r.v.out, 1); });
      try { await g.onlineProgress?.sync?.(); } catch { /* */ }
      return { ok: true, out: r.v.out };
    },
  };
  installFateLoot(g);
}

// ---- the sources (Roy 20.11): see the header. g.ffLoot = { onKill(e), dungeon(inst), tartarus(event), apply(drops), stats }
export const FFLOOT = { gap: 4000, batch: 20, keep: 64 }; // ms between kill reports, kills that send at once, drop ids remembered
export function installFateLoot(g) {
  const stats = { sent: 0, kills: 0, drops: 0, errors: 0 };
  let Q = [], timer = null, busy = false;
  const cid = () => g.onlineChar?.id || null;
  const done = () => { const f = g.flags || (g.flags = {}); if (!Array.isArray(f.ffDrops)) f.ffDrops = []; return f.ffDrops; }; // (saved with the world)
  const rpc = (fn, args) => client.rpc(fn, { p_char: cid(), ...args });
  // what the server rolled goes into her satchel (once per drop id, even if the ack is lost), then the ack writes its grants
  async function apply(drops) {
    const H = g.hero, D = done(), ids = [];
    for (const d of drops || []) {
      if (!d || !Array.isArray(d.items) || !d.items.length || d.acked) continue;
      if (!D.includes(d.id)) {
        for (const [id, n] of d.items) if (n > 0) { if (g.give) g.give(id, n); else H?.addItem?.(id, n); }
        D.push(d.id); while (D.length > FFLOOT.keep) D.shift(); stats.drops++;
      }
      ids.push(d.id);
    }
    if (ids.length && cid()) try { await rpc('ff_drops_ack', { p_ids: ids }); } catch (e) { stats.errors++; console.warn('ff ack', e?.code || e); }
    return ids.length;
  }
  async function flush() {
    timer = null; if (busy || !Q.length || !cid()) return;
    busy = true; const batch = Q.splice(0, 40);
    try { const r = await rpc('ff_kills', { p_kills: batch }); stats.sent++; await apply(r?.drops); }
    catch (e) { stats.errors++; if (e?.code === 'FF_BUSY') Q.unshift(...batch.slice(0, 40 - Q.length)); else if (e?.code !== 'FF_DISABLED') console.warn('ff kills', e?.code || e); }
    finally { busy = false; if (Q.length && !timer) timer = setTimeout(flush, FFLOOT.gap); }
  }
  const claim = (fn, args) => { if (!cid()) return; rpc(fn, args).then((r) => apply([r])).catch((e) => { stats.errors++; if (!['FF_DISABLED', 'FF_COOLDOWN', 'NOT_ELIGIBLE'].includes(e?.code)) console.warn(fn, e?.code || e); }); };
  g.ffLoot = {
    stats, apply,
    onKill(e) {
      if (!e || !cid()) return;
      const bc = e.T?.bc;
      if (bc?.id && typeof e.netId === 'string') { claim('ff_boss_claim', { p_cave: bc.id, p_ref: e.netId }); return; } // (a keeper she hurt: her completion claim, lootless or not)
      if (e._lootless || e.story || e.ffSpawned || e.noExp || e.animal || typeof e.netId !== 'string' || e.netId.startsWith('n:')) return;
      Q.push([e.netId, e.level | 0, (e.elite ? 1 : 0) | (e.leader ? 2 : 0)]); stats.kills++;
      if (Q.length >= FFLOOT.batch) { clearTimeout(timer); flush(); } else if (!timer) timer = setTimeout(flush, FFLOOT.gap);
    },
    dungeon(inst) { if (inst) claim('ff_dungeon_claim', { p_inst: inst }); },
    tartarus(ev) { if (ev) claim('ff_tartarus_claim', { p_event: ev }); },
  };
  // what waited (a page that closed between the roll and the satchel)
  setTimeout(() => { if (cid()) rpc('ff_drops_pending', {}).then((d) => apply(d)).catch(() => {}); }, 8000);
}
