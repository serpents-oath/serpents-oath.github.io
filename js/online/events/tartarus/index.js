// BETA ONLINE, SPECIAL EVENT "TARTARUS" (Roy 19.11: "build the TARTARUS special boss event"; spec: SerpentsOath_TARTARUS_
// Special_Event_Implementation.md; docs/tartarus_event.md). The whole encounter lives in this folder:
//   core.js    the rules and numbers (pure; Node tests import it)          server.js  the RPCs, and the dev stand-in of them
//   model.js   the land's body (2 draws)                                    arena.js   the arena in the world, this hero's fight
//   hud.js     the screen                                                    texts.js   he / en / es
// The seam with the special events' frame (js/online/events/registry.js, tartarus_link.js; Documentation/SPECIAL_EVENTS.md):
//   startTartarus(ctx)    the frame calls it on every page when a run of 'tartarus' is announced (or found live on entering)
//   cancelTartarus(ctx)   ...and when that run is over on the page. Both only make the page ask the server again.
//   tartarusStatus()      { installed: true, state, stage, id, site, x, z, lock_at, fight_at, n, hp_left, boss_hp, phase, chosen }
// The start and the stop themselves are the server's: /specialevent -> the frame's run -> private.tartarus_hook (migration).
// Every page watches by itself (installTartarus, from main.js's online install): the server's 'tartarus' word on chat:global
// starts it at once and a slow poll of tartarus_state catches a page that missed it (a login in the middle, a reconnect), so
// the event does not depend on the framework being on a page, and a page that reloads comes back into the same event.
// The server is the authority (core.js header): this file only asks, shows, reports this hero's own blows and takes what
// the server paid. Rewards: claim (rolled once, server) -> into the satchel here -> ack (the server's record); a page that
// dropped before the ack finds it again in tartarus_pending. Nothing here grants a role or decides a reward.
// Dev (no account, the in-page stand-in): ?mode=online&play=1&tartarus=<notice seconds>[&ttsite=<site id>], or
// in the console __g.tartarus.dev({ notice: 20, site: 'thebai_se' }). Not a chat command: the GM command is the framework's.
import { t } from '../../../i18n.js';
import { dropItem } from '../../../drops.js';
import { ONLINE_COIN_MUL, coinIncome } from '../../../shops.js';
import { ITEMS, itemOf } from '../../../weapons.js';
import { seeded } from '../../dungeons/rules.js';
import { TT, SITES, siteById, stageOf } from './core.js';
import { tartarusServer } from './server.js';
import { createArena } from './arena.js';
import { tartarusHud } from './hud.js';
import { TX, fill } from './texts.js';

let CTL = null; // this page's watcher (one)
const POLL = { idle: 120, announced: 5, far: 10, near: 2, done: 4 }; // s between tartarus_state calls, by what is going on

export function installTartarus(g, { rt: rt0 = null, client: client0 = null } = {}) {
  if (CTL) return CTL;
  let rt = rt0, client = client0, heard = null, off = null;
  if (!rt) import('../../realtime.js').then((m) => { rt = m.rt; }).catch(() => {});
  if (!client) import('../../client.js').then((m) => { client = m.online; }).catch(() => {});
  const RT = new Proxy({}, { get: (_, k) => { const r = rt; const v = r?.[k]; return typeof v === 'function' ? v.bind(r) : v; } });
  const CL = { rpc: (...a) => (client ? client.rpc(...a) : Promise.reject(Object.assign(new Error('SERVICE'), { code: 'SERVICE' }))) };
  const server = tartarusServer(g, RT, { client: CL });
  const S = { view: null, stage: 'idle', now: 0, chosen: false };
  let arena = null, hud = null, pollT = 3, attendT = 0, beatT = 0, hitT = 0, busy = 0, hudT = 0, shown = '', pinned = null, pendT = 6, pendDone = false, claimed = null, lastStage = 'idle', told = null;
  const me = () => server.me();
  const toast = (s, ms = 6000) => g.ui?.toast?.(s, ms);
  const ready = () => !!(g.player && g.hero && g.world && g.scene);

  // ---- the server's answers
  function take(v) {
    if (!v || v.ok === false) return;
    if (v.event === null || !v.id) { if (S.view && (S.view.state === 'announced' || S.view.state === 'active')) S.view = { ...S.view, state: 'closed' }; return; }
    if (S.view && S.view.id === v.id && v.now < (S.view.now || 0) - 1500) return; // (an older answer that came late)
    if (S.view && S.view.id === v.id && v.me == null && S.view.me) v.me = S.view.me; // (a broadcast or a plain state carries no "me")
    S.view = v;
  }
  const call = async (name, args) => { busy++; try { const v = await server.call(name, args); return v; } finally { busy--; } };
  const ask = () => call('tartarus_state', {}).then(take).catch(() => {});
  server.onTell = (m) => { heard = m; };
  function listen() { // the server's word to every page (realtime.send(..., 'tartarus', 'chat:global')): only the server may say it
    if (off || !rt?.on) return;
    try { off = rt.on('chat:global', (m, meta) => { if (meta?.event === 'tartarus' && !meta.signed) { pollT = Math.min(pollT, .2 + Math.random() * .8); } }); } catch { off = null; }
  }

  // ---- the rewards: what the server rolled goes into the satchel once (the mark is in the save), then the server is told
  async function pay(event, R, acked) {
    const F = (g.flags ||= {}); F.ttApplied ||= {};
    const H = g.hero, gear = R.gear ? dropItem(R.gear.lv, R.gear.grade || 0, seeded(R.gear.seed || 1), { heroLvl: Math.max(H?.level || 1, R.gear.lv), free: true }) : null;
    if (!acked && !F.ttApplied[event]) {
      F.ttApplied[event] = Date.now();
      if (R.exp) g.giveExp?.(R.exp, g.player?.pos);
      if (R.drachma > 0) { const n = Math.floor(R.drachma / ONLINE_COIN_MUL), got = coinIncome(n); if (n > 0) g.onLoot?.('drachma', n); if (R.drachma - got > 0) H?.addItem?.('drachma', R.drachma - got); }
      for (const [id, n] of R.items || []) if (n > 0) g.onLoot?.(id, n);
      if (gear) g.onLoot?.(gear, 1);
      g.autosave?.();
      const k = (R.items || []).length + (gear ? 1 : 0);
      toast(fill(t(TX.reward), { exp: (R.exp || 0).toLocaleString('en-US'), dr: (R.drachma || 0).toLocaleString('en-US'), more: k ? fill(t(TX.rewardMore), { k }) : '' }), 9000);
    }
    if (!acked) { try { await call('tartarus_ack', { p_event: event, p_gear: gear || 'none' }); } catch (e) { console.warn('[tartarus] ack', e?.code || e); } }
    for (const [k, v] of Object.entries(F.ttApplied)) if (Date.now() - v > 7 * 86400e3) delete F.ttApplied[k];
  }
  async function claim(v) {
    if (claimed === v.id) return; claimed = v.id;
    try { const r = await call('tartarus_claim', { p_event: v.id }); if (r?.reward) { await pay(v.id, r.reward, !!r.acked); g.ffLoot?.tartarus?.(v.id); } } // (ffLoot: the Fateforge's extra Divine, Roy 20.11: off on the server until he approves it)
    catch (e) { if (e?.code === 'NOT_ELIGIBLE') toast(t(TX.noReward)); else { claimed = null; console.warn('[tartarus] claim', e?.code || e); } }
  }
  function premiumIn(event, p, F) { // one rare find: into the satchel once, then the server is told
    F.ttPremium ||= {};
    if (!F.ttPremium[event]) { F.ttPremium[event] = Date.now(); g.onLoot?.(p.item, p.n); g.autosave?.(); const it = ITEMS[p.item] || itemOf?.(p.item); toast(fill(t(TX.premiumGot), { n: p.n, item: it?.name ? t(it.name) : p.item })); }
    call('tartarus_ack_premium', { p_event: event }).catch(() => {});
  }
  async function grab(slot) {
    const v = S.view; if (!v) return;
    try {
      const r = await call('tartarus_grab', { p_event: v.id, p_slot: slot });
      if (r?.ok) { if (!r.acked) premiumIn(v.id, r, (g.flags ||= {})); if (S.view?.me) S.view.me.premium = slot; }
      else if (r?.code === 'SLOT_TAKEN') toast(t(TX.premiumTaken), 3000); else if (r?.code === 'ALREADY_HAVE') toast(t(TX.premiumHave), 3000);
      ask();
    } catch (e) { console.warn('[tartarus] grab', e?.code || e); }
  }
  async function pending() { // a page that dropped between the claim and the ack: the server still holds it
    try {
      const p = await call('tartarus_pending', {});
      for (const r of p?.rewards || []) await pay(r.event, r.reward, false);
      for (const q of p?.premium || []) premiumIn(q.event, q, (g.flags ||= {}));
    } catch { /* not signed in yet, or no service: the next event's end asks again */ }
  }

  // ---- the page's reports
  function reports(dt) {
    const v = S.view, st = S.stage;
    if (st === 'announced' || st === 'lock') {
      attendT -= dt;
      if (attendT <= 0 && arena) {
        const p = g.player.pos, d = Math.hypot(p.x - v.x, p.z - v.z), was = !!v.me?.attending;
        if (d <= TT.arenaR + 12 || was) { attendT = st === 'lock' ? 1 : TT.attendS; call('tartarus_attend', { p_x: +p.x.toFixed(2), p_z: +p.z.toFixed(2), p_alive: !g.player.dead && !g.world.realm }).then(take).catch(() => {}); pollT = Math.max(pollT, POLL.announced); }
        else attendT = 1;
      }
    } else if ((st === 'erupt' || st === 'fight') && S.chosen) {
      beatT -= dt; hitT -= dt;
      if (hitT <= 0 && st === 'fight') {
        hitT = TT.hitS; const hits = arena?.takeHits();
        if (hits) for (const [slot, n] of hits) call('tartarus_hit', { p_event: v.id, p_hand: slot, p_dmg: Math.min(TT.hitMax, n) }).then((r) => { arena?.answered(slot, n); take(r); }).catch(() => { arena?.answered(slot, n); });
        if (hits) { beatT = Math.max(beatT, 1); pollT = Math.max(pollT, POLL.near); }
      }
      if (beatT <= 0) { beatT = TT.beatS; const p = g.player.pos; call('tartarus_attend', { p_x: +p.x.toFixed(2), p_z: +p.z.toFixed(2), p_alive: !g.player.dead }).then(take).catch(() => {}); }
    }
  }
  function pin(v, on) {
    if (on && CTL?.framed) on = false; // (the frame's own mark stands there)
    if (on && pinned !== v.id) { pinned = v.id; const s = siteById(v.site); g.mapPins?.set('tartarus', { x: v.x, z: v.z, kind: 'giant', name: TX.pin, sub: s ? s.name : TX.pinSub }); }
    if (!on && pinned) { pinned = null; g.mapPins?.delete('tartarus'); }
  }
  function close() { arena?.dispose(); arena = null; hud?.hide(); pin(null, false); shown = ''; }

  // ---- once a frame
  // the page's own timers run on the wall clock: the game's dt is capped at 1/20 s a frame (main.js), so on a page that
  // crawls (a busy machine, a hidden tab that still runs) a heartbeat counted in dt would come too late for the server
  let lastT = performance.now();
  function update(dt) {
    const nowT = performance.now(), rdt = Math.min(5, Math.max(0, (nowT - lastT) / 1000)); lastT = nowT;
    if (!ready()) return true;
    if (heard) { heard = null; pollT = 0; } // (the stand-in's word, as the real server's: only a reason to ask, the answer to MY question carries my own place in it)
    listen();
    S.now = server.now();
    pollT -= rdt;
    if (pollT <= 0 && !busy) {
      const st = S.stage, near = S.view && Math.hypot(g.player.pos.x - S.view.x, g.player.pos.z - S.view.z) < 200;
      pollT = st === 'idle' || st === 'over' ? POLL.idle : st === 'announced' ? POLL.announced : st === 'lock' ? 1 : st === 'reward' || st === 'restore' ? POLL.done : near ? POLL.near : POLL.far;
      ask();
    }
    if (!pendDone) { pendT -= rdt; if (pendT <= 0) { if (server.mode === 'server' || !g.onlineChar?.id) { pendDone = true; pending(); } else pendT = 5; } }
    const v = S.view; if (!v) return true;
    const st = S.stage = stageOf(v, S.now);
    S.chosen = !!v.me?.selected;
    if (st === 'idle' || st === 'over') { if (arena || shown) close(); lastStage = st; return true; }
    hud ||= tartarusHud();
    if (!arena || arena.site.id !== v.site) { arena?.dispose(); const site = siteById(v.site) || { id: v.site, x: v.x, z: v.z, name: TX.pinSub }; arena = createArena(g, site, { me, players: () => RT.players?.() || new Map(), grab }); }
    if (st !== lastStage) {
      if (st === 'announced' && told !== v.id && !CTL?.framed) { told = v.id; hud.big(t(TX.incoming), '', 4200); toast(fill(t(TX.at), { site: t(arena.site.name) }), 9000); try { g.chat?.system?.(t(TX.incoming) + ' · ' + fill(t(TX.at), { site: t(arena.site.name) }), true); } catch { /* no chat on this page */ } }
      if (st === 'erupt') hud.big(t(TX.goodLuck), '', 3600);
      if (st === 'reward') { hud.big(t(TX.sealed), 'gold', 5000); if (S.chosen) claim(v); }
      if (st === 'restore' && v.state !== 'defeated') { hud.big(t(v.state === 'failed' ? TX.failed : v.end_reason === 'no_attendees' ? TX.nobody : TX.cancelled), 'dim', 5000); }
      lastStage = st;
    }
    pin(v, st === 'announced' || st === 'lock' || st === 'erupt' || st === 'fight');
    reports(rdt);
    arena.update(dt, S);
    hudT -= rdt;
    if (hudT <= 0) {
      hudT = .2;
      const p = g.player.pos, dist = Math.hypot(p.x - v.x, p.z - v.z), close_ = dist < 160 && !g.world.realm;
      if (st === 'announced' || st === 'lock') hud.announce(v, S.now, { inRing: dist <= TT.arenaR, dist });
      else if ((st === 'erupt' || st === 'fight') && close_) hud.fight(v, S.now, { chosen: S.chosen, me: me(), stage: st });
      else if (st === 'reward' && close_) hud.after(v, S.now, { chosen: S.chosen });
      else hud.hide();
      shown = st;
    }
    return true;
  }

  CTL = {
    framed: false, server, state: S, get arena() { return arena; }, update, // (update: once a frame from main.js, after the knights, who rewrite the camera's width)
    // an ADMIN's page (the server checks the role; nothing here can grant it)
    async start(opts = {}) { const v = await call('tartarus_admin_start', { p_opts: opts }); take(v); pollT = 1; return v; },
    async cancel() { const v = await call('tartarus_admin_cancel', {}); take(v); pollT = 1; return v; },
    // the dev stand-in only (no account): start one here, with a short notice
    dev({ notice = 20, site = null, force = true } = {}) { const L = server.local; if (!L) throw new Error('the dev start is for the stand-in only (no account)'); const v = L.start({ notice_s: notice, site: site || undefined, force }, me()); take(v); pollT = .5; return v; },
    devCancel() { const L = server.local; if (L) take(L.cancel('gm', me())); },
    refresh: ask,
    status() { const v = S.view; return v ? { state: v.state, stage: S.stage, id: v.id, site: v.site, x: v.x, z: v.z, lock_at: v.lock_at, fight_at: v.fight_at, n: v.n, hp_left: v.hp_left, boss_hp: v.boss_hp, phase: v.phase, chosen: S.chosen } : { state: 'none', stage: 'idle' }; },
    dispose() { close(); hud?.dispose(); hud = null; try { off?.(); } catch { /* */ } },
  };
  g.tartarus = CTL;
  // ?tartarus=<notice seconds>: the dev start (the stand-in only: a signed-in page ignores it)
  try {
    const q = new URLSearchParams(globalThis.location?.search || ''), n = q.get('tartarus');
    if (n != null) { let tries = 0; const go = () => { if (!ready()) { if (++tries < 400) setTimeout(go, 500); return; } if (!g.onlineChar?.id && server.mode === 'local') { try { CTL.dev({ notice: Math.max(10, +n || 20), site: q.get('ttsite') }); } catch (e) { console.warn('[tartarus] dev', e); } } }; setTimeout(go, 1500); }
  } catch { /* no address to read */ }
  return CTL;
}

// ------------------------------------------------------------------ the special events' frame (js/online/events/registry.js)
// The frame's server side starts and stops the event (private.tartarus_hook in the migration); on a page its registry calls
// start(ctx) when a run of 'tartarus' is announced (or found live on entering), cancel(ctx) when the run is over on this
// page. Both only make this page look at the server again: the event's own clock closes the arena (the spoils' window and
// the land's closing outlast the frame's run, which ends the moment Tartarus is sealed).
const gOf = (ctx) => ctx?.g || globalThis.__g || null;
export async function startTartarus(ctx = {}) {
  const g = gOf(ctx); if (!g) return { installed: true, ok: false, code: 'NO_GAME' };
  const C = installTartarus(g, { rt: ctx.rt || null });
  C.framed = true; // (the frame shows the banner, the chat line and the map mark: this page does not repeat them)
  // a dev start (no account): the frame's stand-in knows nothing of this module's, so its run starts one here with the same clock
  if (!g.onlineChar?.id && C.server.mode === 'local' && ctx.run && C.status().state !== 'announced' && C.status().state !== 'active') {
    try { C.dev({ notice: Math.max(10, ((ctx.run.starts || 0) - (ctx.now?.() || Date.now())) / 1000), site: ctx.run.params?.site || null }); } catch (e) { console.warn('[tartarus] dev', e); }
  }
  C.refresh(); return { installed: true, ok: true, watching: true };
}
export async function cancelTartarus(ctx = {}) {
  const g = gOf(ctx); if (!g) return { installed: true, ok: false, code: 'NO_GAME' };
  const C = installTartarus(g, { rt: ctx.rt || null });
  if (!g.onlineChar?.id && C.server.mode === 'local' && ctx.reason === 'cancelled') C.devCancel();
  C.refresh(); return { installed: true, ok: true };
}
export function tartarusStatus() { return { installed: true, ...(CTL ? CTL.status() : { state: 'none', stage: 'idle' }) }; }
export const TARTARUS = { id: 'tartarus', name: TX.boss, desc: TX.pinSub, sites: SITES.length };
