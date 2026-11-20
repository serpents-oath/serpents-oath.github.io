// BETA ONLINE: THE SPECIAL EVENTS on this page (specialevents, Roy 19.11: "When you run /specialevent it should open a LIST of
// the possible EVENTS: the special boss TARTARUS and THE GOLDEN GOOSE. These specials should appear once a day at a random
// hour"). ONLINE ONLY (online/layer.js installs it once the chat is up, after the GM commands).
// The SERVER owns every run (server/supabase/migrations/20261225100000_special_events.sql: one row per run, announced ->
// running -> ended | cancelled, the day's random times, the rewards). This page:
//   * learns the run from the server's 'special_event' message on chat:global (only the server writes it: {k: announce | run |
//     upd | end | cancel, e: the run}) and from public.special_event_tick(), which it asks about twice a minute while in the
//     world and at the run's own times (its start, its end). That call is also the server's clock for the day's schedule (there
//     is no scheduler in the project: the first page past a due time makes it fire, once, under the server's lock) and what a
//     page that comes in late, or back, is told (the live run, the one that just ended, what this account got).
//   * shows it: the SPECIAL EVENT banner and its tracker (hud.js), a line in the chat, the mark on both maps (g.mapPins);
//   * hands it to the event's entry (registry.js): start(ctx) once, update(ctx) on every later word, cancel(ctx) once;
//   * draws the admin's list window (panel.js) from the answers of /specialevent (gmcmd/index.js passes them to answer()).
// It never starts or ends a run and gives nothing: a reward is the server's, told on player:<me> ('special_reward') and
// in the tick's "mine"; this page says it once per run (kept in localStorage) and reads the purse again from the server.
import { t, LANG } from '../../i18n.js';
import { PLACES } from '../../terrain.js';
import { addSfx, SFX_NAMES, audio } from '../../audio.js';
import { specialEvents, specialEvent, tartarusModule } from './registry.js';
import { SX, fmt, clock } from './strings.js';
import { createHud, HUD } from './hud.js';
import { createSePanel } from './panel.js';
import './goose/index.js'; // (registers the Golden Goose)

export const SE = { poll: 30000, jitter: 4000, edge: 350 };
const SEEN_KEY = 'so_se_rewards_v1';
const notInstalled = (e) => e?.status === 404 || /PGRST202|could not find the function|function .* does not exist/i.test(String(e?.detail || e?.message || ''));
let sfxDone = false;
function installSfx() {
  if (sfxDone) return; sfxDone = true;
  // the banner's cue: three rising lyre notes over a soft bronze shimmer (short; the sfx bus and "reduce" apply as to any sound)
  addSfx('special_event', { rv: .5, gap: 1, f(A, t0) { [72, 76, 79, 84].forEach((m, i) => A.pl(t0 + i * .09, m, .5)); A.metal(t0 + .3, 1568, [1, 1.5, 2.01], [.3, .2, .12], [.9, .7, .5], .1); A.tone(t0 + .36, { f: 2093, a: .01, d: .7, v: .05, vib: [6, 10] }); } });
  if (!SFX_NAMES.includes('special_event')) SFX_NAMES.push('special_event');
}

export function installSpecialEvents(g, chat, rt, { sfx = () => {}, gm = null } = {}) {
  installSfx();
  const say = (s, bad) => chat?.system?.(LANG === 'he' && /[֐-׿]/.test(s) ? '‏' + s : s, bad);
  const rpc = (fn, a) => rt.rpc(fn, a);
  let skew = 0, installed = null, cur = null, pollT = null, edgeT = null, disposed = false, lastOver = 0;
  const now = () => Date.now() - skew;
  const hud = createHud({ sfx, reduce: () => { try { return !!audio.getOpt('reduce'); } catch { return false; } } });
  const nameOf = (id) => { const R = specialEvent(id); return R ? t(R.name) : id; };
  const placeName = (run) => { const P = run?.site?.place && PLACES[run.site.place]; return P?.name ? t(P.name) : ''; };
  const where = (run) => { const p = placeName(run); return p ? fmt(t(SX.near), { p }) : ''; };
  function pin(o) {
    g.mapPins ||= new Map();
    if (!o || o.x == null || o.z == null) { g.mapPins.delete('special'); return; }
    let m = g.mapPins.get('special'); if (!m) { m = {}; g.mapPins.set('special', m); }
    m.x = o.x; m.z = o.z; m.kind = o.kind || 'special'; m.name = o.name || ''; m.sub = o.sub || '';
  }
  // the tracker's line: the countdown to the start, then the time left (an entry may put its own words there: ctx.track)
  function line() {
    if (!cur) return;
    const r = cur.run, w = where(r);
    const s = cur.words != null ? cur.words : r.state === 'announced' ? fmt(t(SX.startsIn), { t: clock(r.starts - now()) }) : r.state === 'running' ? fmt(t(SX.left), { t: clock(r.ends - now()) }) : '';
    hud.line(cur.words != null || !w ? s : `${w} · ${s}`);
  }
  let lineT = null;
  const ctxOf = (run, late) => ({ id: run.event, run, late, reason: null, g, rt, chat, now, rpc, say, toast: (s, ms) => g.ui?.toast?.(s, ms), sfx, pin,
    track: (words) => { if (cur && cur.run === run) { cur.words = words; line(); } }, sync: (e) => heard({ k: 'sync', e }) });

  function begin(run, late) {
    const R = specialEvent(run.event), name = nameOf(run.event);
    cur = { run, ctx: null, entry: R, words: null };
    cur.ctx = ctxOf(run, late);
    if (run.site?.x != null) pin({ x: run.site.x, z: run.site.z, kind: 'special', name: fmt(t(SX.pinName), { n: name }), sub: where(run) });
    const starts = run.state === 'announced' ? fmt(t(SX.startsIn), { t: clock(run.starts - now()) }) : t(SX.now);
    hud.show({ name, line: [where(run), starts].filter(Boolean).join(' · '), hold: late ? HUD.late : HUD.hold });
    const w = where(run);
    const li = say(late ? fmt(t(SX.chatLate), { n: name, w }) : w ? fmt(t(SX.chatAnnounce), { n: name, w, s: starts, m: t(SX.onMap) }) : fmt(t(SX.chatAnnounceNoSite), { n: name, s: starts }));
    li?.classList?.add('gmnotice');
    clearInterval(lineT); lineT = setInterval(line, 500); line();
    if (R) Promise.resolve().then(() => R.start(cur?.run === run ? cur.ctx : ctxOf(run, late))).catch((e) => console.warn('[special] start', run.event, e));
    edges();
  }
  function over(reason) {
    if (!cur) return;
    const c = cur; cur = null; lastOver = c.run.id;
    clearInterval(lineT); lineT = null; clearTimeout(edgeT); edgeT = null;
    hud.clear(); pin(null);
    c.ctx.reason = reason;
    if (reason !== 'dispose') say(fmt(t(reason === 'cancelled' ? SX.chatCancel : SX.chatEnd), { n: nameOf(c.run.event) }));
    if (c.entry) Promise.resolve().then(() => c.entry.cancel(c.ctx)).catch((e) => console.warn('[special] cancel', c.run.event, e));
  }
  // a run as the server gives it now: the same object is kept for the entry (ctx.run), so its fields are written into it
  function take(e, late = false, what = '') {
    if (!e || typeof e !== 'object' || e.id == null) return;
    const live = e.state === 'announced' || e.state === 'running';
    if (cur && cur.run.id !== e.id) { if (e.id < cur.run.id) return; over('ended'); } // (an older run's late word is nothing)
    if (!cur) { if (!live || e.id <= lastOver) return; begin({ ...e }, late); return; }
    const was = cur.run.state;
    Object.assign(cur.run, e);
    if (!live) { over(e.state === 'cancelled' ? 'cancelled' : 'ended'); return; }
    if (was === 'announced' && e.state === 'running') { say(fmt(t(SX.chatRun), { n: nameOf(e.event) })); sfx('special_event'); }
    line(); edges();
    if (cur.entry?.update) { try { cur.entry.update(cur.ctx, what); } catch (err) { console.warn('[special] update', e.event, err); } }
  }
  function heard(m) { take(m?.e, false, m?.k || ''); }

  // what this account got from a run: said once per run on this device, whatever tells it (the message, the tick)
  let seen = new Set(); try { seen = new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')); } catch { /* storage blocked: this page only */ }
  function reward(instance, drachma) {
    const k = String(instance); if (!instance || seen.has(k) || !(drachma > 0)) return false;
    seen.add(k); try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-50))); } catch { /* */ }
    const s = fmt(t(SX.reward), { a: drachma }); say(s); g.ui?.toast?.(s, 6000); sfx('pickup');
    try { g.onlineProgress?.sync?.(); } catch { /* the purse follows at the next save */ }
    return true;
  }

  // the tick: the server's clock for the schedule, and this page's catch-up
  async function tick() {
    if (disposed || installed === false) return null;
    let r;
    try { r = await rpc('special_event_tick', {}); installed = true; }
    catch (e) { if (notInstalled(e)) installed = false; return null; }
    if (!r || typeof r !== 'object') return null;
    if (Number.isFinite(+r.now)) skew = Date.now() - r.now;
    if (r.live) take(r.live, !cur && now() - r.live.announced > 8000, 'tick');
    else if (cur) { if (r.last && r.last.id === cur.run.id) take(r.last, false, 'tick'); else over('ended'); }
    if (Array.isArray(r.mine)) { const by = new Map(); for (const m of r.mine) by.set(m.instance, (by.get(m.instance) || 0) + (+m.drachma || 0)); for (const [id, a] of by) reward(id, a); }
    return r;
  }
  // at the run's own times (its start, its end) a tick of this page makes the server turn it, a moment after the time
  function edges() {
    clearTimeout(edgeT); edgeT = null;
    if (!cur) return;
    const r = cur.run, at = r.state === 'announced' ? r.starts : r.ends, wait = at - now() + SE.edge + Math.random() * 500;
    edgeT = setTimeout(async () => { await tick(); if (cur && cur.run.id === r.id) edgeT = setTimeout(() => { if (cur) edges(); }, 1500); }, Math.max(200, Math.min(wait, 2 ** 31 - 1)));
  }
  const poll = () => { clearTimeout(pollT); pollT = setTimeout(async () => { if (g.state === 'play' && !document.hidden) await tick(); if (!disposed && installed !== false) poll(); }, SE.poll + Math.random() * SE.jitter); };

  const offs = [];
  if (rt?.on) offs.push(rt.on('chat:global', (m, meta) => { if (!meta?.signed && meta?.event === 'special_event') heard(m); }));
  if (rt?.on && rt.meId?.()) offs.push(rt.on('player:' + rt.meId(), (m, meta) => { if (!meta?.signed && meta?.event === 'special_reward' && m) reward(m.instance, +m.drachma || 0); }));

  // ---------------------------------------------------------------- the admin's window and the command's answers
  const panel = createSePanel({ exec: (l) => gm?.exec?.(l), entries: specialEvents, now, sfx });
  const stateWord = (e) => (e.state === 'announced' ? fmt(t(SX.stAnnounced), { t: clock(e.starts - now()) }) : e.state === 'running' ? fmt(t(SX.stRunning), { t: clock(e.ends - now()) })
    : e.state === 'scheduled' && e.planned ? fmt(t(SX.stScheduled), { t: new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jerusalem' }).format(new Date(e.planned)) }) : t(e.daily ? SX.stIdle : SX.stOff));
  // what the server answered to /specialevent ... (gmcmd/index.js SERVER.specialevent)
  function answer(d) {
    if (!d || typeof d !== 'object') return;
    if (Number.isFinite(+d.now)) skew = Date.now() - d.now;
    if (!('tz' in d)) { panel.open('notInstalled'); return; } // (an older server: /specialevent still means its rate events there)
    if (d.list) { panel.open(d); return; }
    if (panel.isOpen()) panel.refresh(d);
    if (d.e) take(d.e, false, 'cmd');
    if (d.started) say(fmt(t(d.already ? SX.aAlready : SX.aStarted), { n: nameOf(d.event), t: clock((d.e?.starts || now()) - now()) }));
    else if (d.cancelled) say(d.ended ? fmt(t(SX.aCancelled), { n: nameOf(d.event) }) : t(SX.aNothing));
    else if (d.daily) say(fmt(t(SX.aDaily), { n: nameOf(d.event), s: t(d.on ? SX.dailyOn : SX.dailyOff) }));
    else if (d.status) say(fmt(t(SX.aStatus), { list: (d.events || []).map((e) => `${nameOf(e.id)}: ${stateWord(e)}`).join(' | ') || '-' }));
    if (d.cancelled && d.ended && cur) tick();
  }
  // before a typed start goes to the server: an event this build cannot play is not started from here
  async function precheck(raw) {
    const m = /^\/\S+\s+(?:(?:start|run|now)\s+)?(\S+)\s*$/i.exec(String(raw || '').trim()), id = m?.[1]?.toLowerCase();
    if (id === 'tartarus') await tartarusModule();
    const R = id && specialEvent(id), st = R?.status?.();
    if (st && st.installed === false && !st.pending) return t(st.note || SX.unknownHere);
    return null;
  }

  tartarusModule().catch(() => {}); // (so the window knows at once whether Tartarus is in this build)
  tick().then(() => { if (!disposed && installed !== false) poll(); });
  const api = { tick, take, heard, answer, precheck, panel, hud, now, reward, entries: specialEvents,
    get run() { return cur?.run || null; }, get installed() { return installed; },
    dispose() { disposed = true; clearTimeout(pollT); for (const f of offs) f?.(); over('dispose'); clearTimeout(edgeT); clearInterval(lineT); panel.dispose(); hud.clear(); if (g.specialEvents === api) g.specialEvents = null; } };
  g.specialEvents = api;
  return api;
}
