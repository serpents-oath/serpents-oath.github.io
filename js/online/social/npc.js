// BETA ONLINE Phase I: the guild master (Roy 26.10: "an NPC through whom a guild can be created, but it costs money").
// One stands on Elaia's square (the first town online), beside the town's trades, online only. Talking to them offers
// "Create a guild" with the fee; that opens the founding window: the guild's name, the emblem drawn by hand, the fee.
//   placeGuildmaster(g, { onTalk }) -> { rig, pos, it } once the town is planned (null until then)
import { makeGuildmaster } from '../../cast.js';
import { animateRig } from '../../models.js';
import { animLod } from '../../animlod.js';
import { NAMES, t } from '../../i18n.js';
import { S } from './strings.js';

export const GM_TOWN = 'elaia';
export const GM_KEY = 'guildmaster';

// the square's free corner: of the plaza's spots, the one furthest from the trades and the well (and not in a wall)
export function guildmasterSpot(g, S0) {
  const trades = (g.tradeSpots?.(S0) || []).map((q) => ({ x: q.x, z: q.z }));
  if (S0.spots.well) trades.push(S0.spots.well);
  let best = null, bs = -1;
  for (const p of S0.spots.plaza || []) {
    if (g.world?.collide?.blocked?.(p.x, p.z, .6) || g.standClear && !g.standClear(S0, p.x, p.z)) continue; // (Roy 04.11: not on a spot someone keeps)
    const d = Math.min(...trades.map((q) => Math.hypot(q.x - p.x, q.z - p.z)), 99);
    if (d > bs) { bs = d; best = p; }
  }
  best ||= { x: S0.cx + 6, z: S0.cz + 6 };
  return { x: best.x, z: best.z, ry: Math.atan2(S0.cx - best.x, S0.cz - best.z) }; // facing the square's middle
}

export function placeGuildmaster(g, { onTalk } = {}) {
  const S0 = g.poi?.towns?.find((s) => s.id === GM_TOWN); if (!S0 || !g.scene || !g.world) return null;
  const at = guildmasterSpot(g, S0), rig = makeGuildmaster(11, '#d8a838');
  g.reserveStand?.(S0, at);
  const y = g.world.ground(at.x, at.z);
  rig.root.position.set(at.x, y, at.z); rig.root.rotation.y = at.ry;
  g.scene.add(rig.root);
  NAMES[GM_KEY] ||= { n: S.gmName, c: '#7aa8ff' }; // the dialogue box's name line
  g.speakers[GM_KEY] = rig; // its face in the dialogue box's portrait
  const pos = rig.root.position, st = { moving: false, talk: false };
  const it = g.addInteract({ pos, r: 2.6, h: 2.6, kind: 'social', label: () => t({ he: `לדבר עם ${t(S.gmLabel)}`, en: `Talk to the ${t(S.gmLabel)}` }), cond: () => !g.cutscene, onUse: () => onTalk?.() });
  g.updaters.push({ fn: (dt) => {
    // turn toward her as she comes close, then the idle life of a townsman
    const P = g.player?.pos; if (P) { const d = Math.hypot(P.x - pos.x, P.z - pos.z); const want = d < 6 ? Math.atan2(P.x - pos.x, P.z - pos.z) : at.ry; let da = want - rig.root.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); rig.root.rotation.y += da * Math.min(1, dt * 3); }
    pos.y = g.world.ground(pos.x, pos.z); // (the square is levelled as its land streams in)
    st.talk = g.ui?.speaker === GM_KEY;
    const ad = animLod.step(rig, dt, pos, st.talk); if (ad) animateRig(rig, ad, st); // (Perf, Roy 31.10: animlod.js)
  } });
  const gm = { rig, pos, it, at };
  (g.talkFolk ||= new Set()).add(gm); // (hover.js: the mouse over them shows the talk cursor)
  return gm;
}
