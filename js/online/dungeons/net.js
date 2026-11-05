// BETA ONLINE: PARTY DUNGEONS, the instance's own words between its pages, behind one small adapter so the transport can be
// swapped (the brief: the live layer may move from Supabase Realtime to Cloudflare Durable Objects). Everything the dungeon says
// goes through here; nothing else in js/online/dungeons/ touches the realtime module.
//   send(kind, body)      to everyone in the instance (the instance's own zone channel: rt.sendZone 'dg', zone r.dg-<id>;
//                         only its roster may read or write it, the migration's rt_in_dungeon policy)
//   on(kind, fn)          fn(body, from) for every word of that kind from another page of the same instance
//   notifyParty(pid, b)   one word on the party's channel (party:<id>, event 'dgo'): "the leader opened it", for members outside
//   onParty(fn)           fn(body, from) for that word
//   me(), players(), status, now()   who I am, the other players I can see (rt.players), the link, the shared clock (s)
// Budget (Supabase free plan, every broadcast counts once per receiving client): the dungeon's own words are few (a hazard
// every ~4 s, a room state every 3 s from the host, a blow's shape when it lands, a word per winch, ready or wave); the bulk of
// an instance's traffic is the positions and the monsters' states, which the existing layer already sends (DESIGN.md, Network).
export function dungeonNet(rt, instId) {
  const fns = new Map(), offs = [];
  let sent = 0, got = 0;
  const on = () => rt?.status === 'on';
  if (rt?.onZone) offs.push(rt.onZone('dg', (p, from) => {
    if (!p || p.i !== instId || typeof p.k !== 'string') return;
    got++;
    for (const fn of fns.get(p.k) || []) { try { fn(p, from); } catch (e) { console.warn('[dungeons] net', p.k, e); } }
  }));
  const api = {
    get status() { return on() ? 'on' : 'off'; },
    stats: () => ({ sent, got }),
    me: () => rt?.meId?.() || null,
    players: () => (rt?.players ? rt.players() : new Map()),
    now: () => (rt?.serverNow ? rt.serverNow() : Date.now()) / 1000,
    send(kind, body = {}) { if (!on()) return false; sent++; rt.sendZone('dg', { ...body, k: kind, i: instId }); return true; },
    on(kind, fn) { let s = fns.get(kind); if (!s) fns.set(kind, (s = new Set())); s.add(fn); return () => s.delete(fn); },
    notifyParty(pid, body) { if (!on() || !pid || !rt.send) return false; try { rt.send('party:' + pid, { ...body, k: 'dgo' }, 'dgo'); return true; } catch { return false; } },
    onParty(pid, fn) { if (!pid || !rt?.on) return () => {}; const off = rt.on('party:' + pid, (p, m) => { if (m?.event === 'dgo' && p?.k === 'dgo') fn(p, m.from); }); offs.push(off); return off; },
    dispose() { for (const o of offs) { try { o?.(); } catch { /* */ } } offs.length = 0; fns.clear(); },
  };
  return api;
}
