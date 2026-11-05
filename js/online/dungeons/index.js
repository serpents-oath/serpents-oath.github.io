// BETA ONLINE: PARTY DUNGEONS (Roy 05.11, party-dungeons-brief.md), the wiring: the lobbies outside, the NPC's window, the way
// in (dungeon_open, the party's word), the run (instance.js), and a reward that a closed page left between the server's roll
// and her satchel (dungeon_pending). main.js installs it in online play only, after the boss caves; ?nodungeons turns it off.
// Documentation/dungeons/DESIGN.md is the whole design; AUDIT.md what of the game it stands on.
import { isOnline } from '../../mode.js';
import { t } from '../../i18n.js';
import { DUNGEONS, byId } from './data.js';
import { installLobbies } from './lobby.js';
import { dungeonServer } from './server.js';
import { dungeonNet } from './net.js';
import { DungeonRun, applyReward, LEAKS } from './instance.js';
import { infoWindow } from './ui.js';
import { DX, fill } from './texts.js';

// the switch: online only, and never with ?nodungeons in the address
export const DUNGEONS_ON = () => { try { return isOnline() && !/[?&]nodungeons\b/.test(globalThis.location?.search || ''); } catch { return false; } };

export function installDungeons(g, { rt: rt0 = null, client: client0 = null } = {}) {
  let rt = rt0, client = client0;
  if (!rt) import('../realtime.js').then((m) => { rt = m.rt; }).catch(() => {});
  if (!client) import('../client.js').then((m) => { client = m.online; }).catch(() => {});
  // (the realtime module comes when it comes: everything here reads it through this, null until then)
  const RT = new Proxy({}, { get: (_, k) => { const r = rt; const v = r?.[k]; return typeof v === 'function' ? v.bind(r) : v; } });
  const CL = { rpc: (...a) => (client ? client.rpc(...a) : Promise.reject(Object.assign(new Error('SERVICE'), { code: 'SERVICE' }))) };
  const server = dungeonServer(g, RT, { client: CL });
  const lobbyNet = dungeonNet(RT, null);
  let run = null, partyOff = null, partyId = null, pendingT = 8, pendingDone = false;

  const partyOf = () => g.social?.state?.()?.party || null;
  // who of the party stands in the gathering circle (me: my hero; the others: where the realtime layer last saw them)
  const viewOf = (L0) => {
    const d = L0.d, P = partyOf(), me = server.me(), C = lobbies.circleOf(L0), players = lobbyNet.players();
    const myZone = RT.me?.()?.zone ?? null, p = g.player?.pos;
    const inC = (x, z) => !!C && Number.isFinite(x) && Math.hypot(x - C.x, z - C.z) <= C.r;
    const meRow = { id: me, name: g.onlineChar?.name || g.hero?.name || 'Hero', level: g.hero?.level || 1, online: true, here: !!p && inC(p.x, p.z), leader: !P || P.leader_id === me };
    const party = P ? P.members.map((m) => {
      if (m.id === me) return meRow;
      const live = players.get(m.id);
      return { id: m.id, name: m.name, level: live?.level ?? m.level, online: m.online !== false && !!live, here: !!live && (myZone == null || live.zone === myZone) && inC(live.x, live.z), leader: P.leader_id === m.id };
    }) : null;
    return { d, party, me: meRow, leader: !P || P.leader_id === me, live: run && !run.gone ? run : null, local: server.mode === 'local' };
  };

  async function start(d, v, L0) {
    const C = lobbies.circleOf(L0) || { x: L0.at.x, z: L0.at.z };
    const R = new DungeonRun(g, { rt: RT, server, d, view: v, lobby: { x: C.x, z: C.z }, onEnd: (r) => { if (run === r) run = null; } });
    run = R;
    try { await R.enter(); } catch (e) { if (run === R) run = null; throw e; }
    return R;
  }

  // the NPC's window and its one button
  function onTalk(L0) {
    if (run && !run.gone) return;
    const d = L0.d;
    infoWindow(g, viewOf(L0), async (what) => {
      if (what !== 'enter') return { ok: false, code: 'SERVICE' };
      const V = viewOf(L0);
      if (!V.me.here) return { ok: false, code: 'NOT_IN_CIRCLE' };
      const near = (V.party || []).filter((m) => m.here && m.id !== V.me.id).map((m) => m.id);
      const v = await server.call('dungeon_open', { p_dungeon: d.id, p_near: near });
      if (!v?.ok) return v || { ok: false, code: 'SERVICE' };
      const P = partyOf();
      if (P && !v.existing) lobbyNet.notifyParty(P.id, { d: d.id, inst: v.instance });
      await start(d, v, L0);
      return { ok: true };
    });
  }

  const lobbies = installLobbies(g, DUNGEONS, { onTalk });

  // the party's word: the leader opened it; the others are told where to go (they join by talking to the NPC)
  function watchParty() {
    const P = partyOf(), id = P?.id || null;
    if (id === partyId) return;
    partyOff?.(); partyOff = null; partyId = id;
    if (id) partyOff = lobbyNet.onParty(id, (p, from) => {
      if (from === server.me() || run) return;
      const d = byId(p?.d); if (!d) return;
      g.ui?.toast?.(fill(t(DX.partyOpened), { who: partyOf()?.members?.find((m) => m.id === from)?.name || '', name: t(d.name), npc: t(d.npc) }), 7000);
    });
  }

  // a reward the server rolled that never reached her satchel (a closed tab, a crash): once, when the page is signed in
  async function pending() {
    pendingDone = true;
    try {
      const list = await server.call('dungeon_pending', {});
      for (const P of Array.isArray(list) ? list : []) {
        if (!P?.reward || !P.instance) continue;
        await applyReward(g, server, P.instance, P.reward);
        g.ui?.toast?.(t(DX.rewardPending), 6000);
      }
    } catch (e) { console.warn('[dungeons] pending', e?.code || e); }
  }

  const api = {
    get run() { return run && !run.gone ? run : null; },
    server, lobbies, LEAKS, viewOf, start,
    update(dt) {
      lobbies.update(dt);
      if (run && !run.gone) run.update(dt);
      watchParty();
      if (!pendingDone && g.onlineChar?.id && server.mode === 'server' && (pendingT -= dt) <= 0) pending();
    },
    dispose() { run?.cleanup(); run = null; lobbies.dispose(); partyOff?.(); lobbyNet.dispose(); },
  };
  g.dungeons = api;
  return api;
}
