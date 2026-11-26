// BETA ONLINE: the drops on the ground, shared (Roy 28.10, "model it on MapleStory"): what a monster drops lies where it fell
// for everyone near to see; for LOOT.own seconds only its killer (and the killer's party) can pick it up, then anyone; after
// LOOT.life seconds it is gone. A quest's own drop (an item a quest of hers asks for, quests.js onKill; any item of kind
// 'quest' or 'key') stays hers alone: never sent, nobody else sees it.
//   'ld' {o, pt, t0, l: [[i, item, n, x, z, special]]}  drops I made (a kill of mine, main.js onEnemyKilled), batched a frame,
//                                                       and said again every LOOT.again s while they lie (one who comes later)
//   'lg' {i, t}                                         I picked one up: it is gone for all. Two at once: the earlier claim
//                                                       (server time, then the lower id) wins on every page alike
// Roy 29.10: an item she throws out of her satchel (toss.js, g.tossLoot) is one of these too: hers (and her party's: Roy 29.10,
// "the dropper AND their party members can pick it up") at once, anyone's after LOOT.own s, gone after LOOT.life s; it left her satchel and the save before it was made, and
// a pick-up of it is claimed like any other ('lg'). Quest things are never thrown (toss.js tossBlock). coins171: an 'ld' entry
// carries a 7th field, 1 for a thrown thing (Loot.tossed): thrown drachmas are picked up as thrown, never x1.5 (main.js onLoot).
// Only the killer's page makes the drops (one reward per death, online/authority.js); the other pages show them. A boss
// several players hurt (Roy 28.10: "ONE loot set drops ... owned by the killer / killer's party for the owner window, then
// free for all"): the other pages that hurt it settle its death for their EXP and quests only (e._lootless, authority.js),
// so nothing of its loot is made there (not its spoils, not a rare mount; a quest's own drop still is). The
// campaign never loads this file (online/layer.js does, in online play only).
import { ITEMS } from '../weapons.js';

export const LOOT = {
  own: 15,    // s: only the killer (and the killer's party) may pick it up
  life: 150,  // s: then it is gone (the campaign's own drops: 120 s)
  hold: .45,  // s: a claim waits this long for an earlier one from another page before the item is mine
  again: 5,   // s: my drops still lying are said again this often (for one who comes near later)
  batch: 24,  // drops in one message at most
};

export function installNetLoot(g, rt) {
  const me = () => rt.meId?.() || '';
  const now = () => rt.serverNow?.() ?? Date.now();
  const on = () => !!g.netAuth?.on?.();
  const party = () => rt.myState?.()?.party_id || null;
  const nonce = Math.random().toString(36).slice(2, 6);
  let ctr = 0, kill = 0, toss = 0, quest = 0, mute = 0, cur = null, againT = 0;
  const live = new Map(); // i -> the Loot (mine and theirs)
  const out = [];         // my drops to say
  const claims = new Map(); // i -> { t, item, n, timer }
  const stats = { made: 0, shown: 0, picked: 0, lost: 0, sent: 0, muted: 0 };
  const personal = (id) => quest > 0 || ['quest', 'key'].includes(ITEMS[id]?.kind);
  const mayPick = (L) => { const N = L.net; if (!N || N.o === me()) return true; if (now() - N.t0 >= LOOT.own * 1000) return true; return !!(N.pt && N.pt === party()); };
  g.lootMayPick = mayPick; // (Roy 25.11, the archer's gatherers: they fetch only what she may pick up)

  // the wrappers: a kill's drops are sent, a quest's are not; a net drop picked up is claimed first
  function hook() {
    if (g.onEnemyKilled && !g.onEnemyKilled._nl) { const f = g.onEnemyKilled, w = (e) => { const m = !!e?._lootless; kill++; if (m) mute++; try { return f(e); } finally { kill--; if (m) mute--; } }; w._nl = true; g.onEnemyKilled = w; }
    if (g.tossLoot && !g.tossLoot._nl) { const f = g.tossLoot, w = (...a) => { toss++; try { return f(...a); } finally { toss--; } }; w._nl = true; g.tossLoot = w; } // (thrown from her satchel: shared like a kill's)
    if (g.vehicles?.bossLoot && !g.vehicles.bossLoot._nl) { const V = g.vehicles, f = V.bossLoot, w = (e) => (mute > 0 ? null : f.call(V, e)); w._nl = true; V.bossLoot = w; } // (a rare mount: the killer's alone)
    if (g.quests?.onKill && !g.quests.onKill._nl) { const f = g.quests.onKill, Q = g.quests, w = (e) => { quest++; try { return f.call(Q, e); } finally { quest--; } }; w._nl = true; Q.onKill = w; }
    if (g.dropLoot && !g.dropLoot._nl) {
      const f = g.dropLoot, w = (id, n, x, z, sp) => {
        if (mute > 0 && !personal(id)) { stats.muted++; return null; } // (a boss another player felled: the killer's page drops its loot)
        const k0 = g.pickups.length; const r = f(id, n, x, z, sp); const L = g.pickups.length > k0 ? g.pickups[g.pickups.length - 1] : null;
        if (L && (kill > 0 || toss > 0) && on() && !personal(id) && !L.net) {
          const i = 'L' + me().slice(0, 8) + nonce + (++ctr);
          L.net = { i, o: me(), pt: party(), t0: now(), mine: true, item: id, n, sp: !!sp }; live.set(i, L); wrapLoot(L); out.push(L); stats.made++;
        }
        return r;
      };
      Object.assign(w, f); w._nl = true; g.dropLoot = w; // (keeps dropLoot.safe: interiors.js)
    }
    if (g.onLoot && !g.onLoot._nl) {
      const f = g.onLoot, w = (id, n, L0) => {
        const L = cur; if (!L?.net || !on()) return f(id, n, L0);
        const N = L.net; live.delete(N.i);
        const tc = Math.round(now()); rt.sendZone('lg', { i: N.i, t: tc });
        if (N.o === me() && now() - N.t0 < LOOT.own * 1000 && !N.pt) { stats.picked++; return f(id, n, L0); } // (mine alone still: nobody else may take it)
        const C = { t: tc, item: id, n }; C.timer = setTimeout(() => { claims.delete(N.i); stats.picked++; f(C.item, C.n, L0); }, LOOT.hold * 1000); claims.set(N.i, C);
        return undefined;
      };
      Object.assign(w, f); w._nl = true; g.onLoot = w;
    }
  }
  // a net drop: not drawn in (nor picked up) by one who may not have it yet; gone when its time is up
  function wrapLoot(L) {
    const U = L.update.bind(L);
    L.update = (dt) => {
      if (L.gone) { L.root.removeFromParent(); return false; }
      if (now() - L.net.t0 > LOOT.life * 1000) { L.root.removeFromParent(); live.delete(L.net.i); return false; }
      L.t = Math.min(L.t, 60); // (its own clock: the campaign's 120 s gives way to LOOT.life)
      if (!mayPick(L)) { const P = g.player; g.player = null; try { U(dt); } finally { g.player = P; } return true; }
      cur = L; try { return U(dt); } finally { cur = null; }
    };
  }
  // theirs: made here where they said
  function onDrop(p, from) {
    if (!p || !Array.isArray(p.l) || typeof p.o !== 'string' || p.o !== from) return;
    const t0 = Math.min(now(), +p.t0 || now());
    if (now() - t0 > LOOT.life * 1000) return;
    for (const d of p.l.slice(0, LOOT.batch)) {
      if (!Array.isArray(d) || typeof d[0] !== 'string' || d[0].length > 40 || live.has(d[0]) || gone.has(d[0])) continue;
      const [i, id, n, x, z, sp, tz] = d; if (typeof id !== 'string' || id.length > 40) continue;
      if (!Number.isFinite(x) || !Number.isFinite(z) || !g.player || Math.hypot(x - g.player.pos.x, z - g.player.pos.z) > 160) continue;
      const k0 = g.pickups.length, R = Math.random; Math.random = () => .5; // (exactly where it lies on their side)
      try { g.dropLoot.call(null, id, Math.max(1, Math.min(1e7, n | 0)), x, z, !!sp); } catch (e) { console.warn('[online] drop', id, e); } finally { Math.random = R; }
      const L = g.pickups.length > k0 ? g.pickups[g.pickups.length - 1] : null; if (!L) continue;
      if (tz === 1) L.tossed = true; // (coins171: thrown from a satchel: a drachma comes back as thrown, never x1.5)
      L.net = { i, o: from, pt: typeof p.pt === 'string' ? p.pt : null, t0, item: id, n }; live.set(i, L); wrapLoot(L); stats.shown++;
    }
  }
  const gone = new Map(); // i -> when (a pick-up heard before its drop, or said again after it)
  function onGone(p, from) {
    const i = p?.i; if (typeof i !== 'string') return;
    gone.set(i, Date.now()); if (gone.size > 600) gone.delete(gone.keys().next().value);
    const L = live.get(i); if (L) { L.gone = true; live.delete(i); }
    const C = claims.get(i); if (C && ((+p.t || 0) < C.t || ((+p.t || 0) === C.t && from < me()))) { clearTimeout(C.timer); claims.delete(i); stats.lost++; } // (theirs came first)
  }
  rt.onZone('ld', onDrop);
  rt.onZone('lg', onGone);
  hook();
  const say = (list) => { for (let k = 0; k < list.length; k += LOOT.batch) { const part = list.slice(k, k + LOOT.batch); rt.sendZone('ld', { o: me(), pt: part[0].net.pt, t0: Math.round(part[0].net.t0), l: part.map((L) => [L.net.i, L.net.item, L.net.n, Math.round(L.pos.x * 100) / 100, Math.round(L.pos.z * 100) / 100, L.net.sp ? 1 : 0, L.tossed ? 1 : 0]) }); stats.sent++; } };
  return {
    LOOT, stats, live,
    frame() {
      hook();
      if (!on()) { out.length = 0; return; }
      const near = (rt.players?.()?.size || 0) > 0;
      if (out.length) { const byT = new Map(); for (const L of out.splice(0)) { const k = L.net.t0 + '|' + L.net.pt; if (!byT.has(k)) byT.set(k, []); byT.get(k).push(L); } if (near) for (const l of byT.values()) say(l); }
      const t = Date.now();
      if (near && t - againT > LOOT.again * 1000) {
        againT = t; const mine = [...live.values()].filter((L) => L.net.mine && !L.gone && g.pickups.includes(L));
        const byT = new Map(); for (const L of mine) { const k = L.net.t0 + '|' + L.net.pt; if (!byT.has(k)) byT.set(k, []); byT.get(k).push(L); }
        for (const l of byT.values()) say(l);
      }
    },
  };
}
