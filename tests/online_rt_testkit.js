// Tests only (loaded into a game page by tests/online_social.mjs: await import('/tests/online_rt_testkit.js')): the
// `__rtStub` hooks the social test was written against, on top of the REAL realtime layer (js/online/realtime.js and
// the world layer js/online/layer.js) instead of the stand-in it had before the merge. Other players are added to this
// tab only (rt._test: nothing is sent, no one else sees them); everything else is the real thing: the overhead line,
// the right-click menu, the channels, the sends.
//   addPlayer({ character_id, name, level, x, z, hp, maxHp, zone, facing, party_id, guild_id, guild_name, guild_emblem })
//   updatePlayer(id, patch)   removePlayer(id)
//   deliver(topic, payload)   a message in, as if the member payload.from sent it (signed)
//   sent                      every rt.send since: [{ topic, payload }]
//   openMenu(id) -> the menu element   closeMenu()
//   plates()                  Map-like: get(character_id) -> { el } (the overhead tag; mine under my own id)
//   mine()                    what I told the others (rt.setMyState)
// zone 'world' (the stand-in's one zone) means "my zone now".
import { rt } from '../js/online/realtime.js';

const L = () => rt.layer;
const zone = (z) => (z === 'world' || z == null ? rt.me()?.zone : z);
const sent = [];
const realSend = rt.send;
rt.send = function (topic, payload, ...rest) { sent.push({ topic, payload, at: Date.now() }); return realSend.call(rt, topic, payload, ...rest); };
const known = new Map();

function addPlayer(p) {
  const cur = { ...(known.get(p.character_id) || {}), ...p };
  known.set(p.character_id, cur);
  return rt._test.add({ ...cur, zone: zone(cur.zone) });
}
function openMenu(id) {
  const m = L()?.menu, p = rt.players().get(id); if (!m || !p) return null;
  const e = rt.playerEntity(id), cam = globalThis.__g?.R?.camera;
  let x = 300, y = 300;
  if (e && cam) { const v = e.position.clone(); v.y += 1; v.project(cam); x = (v.x * .5 + .5) * innerWidth; y = (-v.y * .5 + .5) * innerHeight; }
  m.open({ ...p, entity: e }, x, y);
  return m.el;
}
globalThis.__rtStub = {
  real: true, sent,
  addPlayer,
  updatePlayer: (id, patch) => addPlayer({ ...patch, character_id: id }),
  removePlayer: (id) => { known.delete(id); rt._test.remove(id); },
  deliver: (topic, payload) => rt._test.deliver(topic, payload && payload.zone === 'world' ? { ...payload, zone: zone('world') } : payload, { signed: true, from: payload?.from ?? null }),
  openMenu,
  closeMenu: () => L()?.menu?.close(),
  plates: () => ({ get: (id) => { const el = rt.overhead(id); return el ? { el } : null; } }),
  mine: () => rt._test.mine(),
};
