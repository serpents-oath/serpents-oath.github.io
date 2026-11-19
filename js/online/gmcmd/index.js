// BETA ONLINE: THE GM / ADMIN COMMANDS in the chat (Roy 13.11, gm144: "Complete GM / admin command system"; rebuilt in gm157).
// Documentation/GM_COMMANDS.md has the whole table. ONLINE ONLY (online/layer.js installs it once the chat is up).
//   * "/cmd ..." opens the command browser (panel.js), whatever the server says: until the server part is installed the window
//     says so. gmcmds (Roy 19.11: "SPECIAL EVENT - NOT BUILT YET??? build it"): "/startevent" and its family (/endevent
//     /startmapevent /stopmapevent /exprate /droprate /mesorate /bossdroprate) start and end the server's rate events
//     (EXP, drops, drachmas, boss spoils x N for a while; events.js follows them here). specialevents (Roy 19.11, the same day:
//     "/specialevent should open a LIST of the possible EVENTS: TARTARUS and THE GOLDEN GOOSE"): "/specialevent" is the list of
//     special events (online/events/: its answers go to g.specialEvents.answer, which draws the window), no longer a rate
//     event; /job sets a job and tier (this page then
//     saves and enters again), /skills gives the v4 skills, /servermessage, /warpmap, /checkdmg (CLIENT).
//   * every other "/command args" line that no older chat command took (chat.js runs the registered ones first: /w /r /? /help
//     /admin /drop /flags /bans /unban /confirm /angel /code /max /skill /tp /kill keep their own code) goes to the server:
//     rpc gm_exec(p_line, p_ctx, p_nonce, p_idem). The SERVER resolves the name (aliases share the canonical rules), checks the
//     role (the server's own word: private.gm_level), the state, the rate limit and the cooldown, runs it, and writes the audit row.
//     This page never grants a role and never decides a permission: it shows the server's answer.
//       run 'server'  done on the server; the answer is shown, and what the server changed on this character is followed here
//       run 'client'  allowed and logged by the server; this page acts on its own character (CLIENT below: /whereami /pos
//                     /search /warp /warpto /hpmp /recharge /spawn), inside the bounds the server checked
//       run 'chat'    an alias of an older chat command (/maxstat -> /max, /proitem -> /drop): sent on to that command
//       run 'panel'   /cmd
//       CONFIRM       a dangerous line (/ban, a grant to another player): the dialog shows the server's preview; "Run it" sends
//                     the same line again with the server's one-use nonce (and the same idempotency key)
//     A grant (/level, /item, /givedrachma and their aliases) carries an idempotency key, so a line sent twice counts once.
//   * what the server tells this page (unsigned messages, which only the server can send): on player:<me> 'gm_cmd' {k: heal |
//     level | purse | give | job | skills}; on chat:global 'gm_notice' (an announcement; big: /servermessage, also a toast),
//     'gm_timer' (a countdown for everyone) and 'gm_event' (a special event started or ended: events.js).
//   * the ignore list (gm_registry().ignored, /ignore, /unignore): those players' chat lines and whispers are not shown
//     (chat.ignored, read by chat.js).
//   * the server part not installed (gm_exec / gm_registry missing): a typed new command gets the chat's usual "No such command".
import { t, LANG } from '../../i18n.js';
import { L } from '../../text.js';
import { PLACES } from '../../terrain.js';
import { ITEMS, itemOf } from '../../weapons.js';
import { COMMANDS, resolve, roleOf } from './registry.js';
import { GX, fmt } from './strings.js';
import { createPanel } from './panel.js';
import { installEvents } from './events.js';

const GRANTS = new Set(['level', 'item', 'givedrachma']);
const SEEN_KEY = 'so_gm_grants_v1';
export const SPAWN = { max: 10, lifeMs: 10 * 60 * 1000 };
const rnd = () => (globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^A-Za-z0-9]/g, '').slice(0, 24);
export const idemKey = () => 'gm-' + rnd();
// the server part is not there (PostgREST: no such function)
export const notInstalled = (e) => e?.status === 404 || /PGRST202|could not find the function|function .* does not exist/i.test(String(e?.detail || e?.message || ''));
const itemName = (id) => { const o = ITEMS[id]?.name || itemOf(id)?.name; return o ? t(o) : id; };
const r1 = (v) => Math.round(v * 10) / 10;

export function installGmCommands(g, chat, rt, { sfx = () => {} } = {}) {
  const say = (s, bad) => chat.system(LANG === 'he' && /[֐-׿]/.test(s) ? '‏' + s : s, bad);
  let reg = null, installed = null, redispatch = 0;
  const rpc = (fn, a) => rt.rpc(fn, a);
  // the special events (events.js): what the server says runs now, x on this page's EXP, drops, coins and boss spoils
  const ev = installEvents(g, { say: (s) => say(s), zone: () => rt.me?.()?.zone ?? null, toast: (s, ms) => g.ui?.toast?.(s, ms) });
  // gm_registry: the list for /cmd, the ignore list, a running countdown
  async function loadRegistry() {
    try { reg = await rpc('gm_registry', {}); installed = true; }
    catch (e) { if (notInstalled(e)) { installed = false; reg = null; return { notInstalled: true }; } throw e; }
    if (Array.isArray(reg?.ignored)) chat.ignored = new Set(reg.ignored);
    if (reg?.timer) timer(reg.timer, reg.now);
    if (Array.isArray(reg?.events)) { ev.set(reg.events, reg.now); ev.greet(); }
    return reg;
  }
  const panel = createPanel({ load: loadRegistry, prefill: (s) => chat.open?.(s), sfx });

  // ---------------------------------------------------------------- sending a line
  const ctx = () => { const p = g.player?.pos; return p ? { x: r1(p.x), z: r1(p.z), zone: rt.me?.()?.zone ?? null } : {}; };
  async function exec(line, { nonce = null, idem = undefined } = {}) {
    const typed = (/^\/(\S+)/.exec(line)?.[1] || '').toLowerCase(), local = resolve(typed);
    if (idem === undefined) idem = local && GRANTS.has(local.name) ? idemKey() : null;
    // /job: the outgoing job's last EXP on the server before it writes that job back (as a Switch Main does: jobs.js)
    if (local?.name === 'job' && nonce == null) { try { await g.onlineProgress?.flush?.(); } catch { /* the server keeps what it had */ } }
    let r;
    try { r = await rpc('gm_exec', { p_line: line, p_ctx: ctx(), p_nonce: nonce, p_idem: idem }); installed = true; }
    catch (e) {
      if (notInstalled(e)) { installed = false; return { handled: false, error: 'NOT_INSTALLED' }; }
      say(t(GX.net), true); return { handled: true, error: e?.code || 'NETWORK' };
    }
    if (!r || typeof r !== 'object') { say(t(GX.net), true); return { handled: true, error: 'EMPTY' }; }
    if (r.ok) { await ran(r); return { handled: true, ok: true, r }; }
    const c = r.name || typed;
    switch (r.error) {
      case 'CONFIRM': {
        const yes = await panel.confirm({ line, preview: r.preview, warn: r.warn, expires: r.expires_s || 60 });
        if (!yes) { say(t(GX.cancelled)); return { handled: true, error: 'CANCELLED' }; }
        return exec(line, { nonce: r.nonce, idem });
      }
      case 'UNKNOWN': say(t(GX.unknown), true); break;
      case 'FORBIDDEN': say(t(GX.forbidden), true); break;
      case 'UNAVAILABLE': say(fmt(t(GX.unavailable), { c, why: r.why ? t(r.why) : t(GX.stOff) }), true); break;
      case 'RATE': say(t(GX.rate), true); break;
      case 'COOLDOWN': say(fmt(t(GX.cooldownErr), { c, s: r.cd || 1 }), true); break;
      default: say(GX.err[r.error] ? t(GX.err[r.error]) : r.error === 'USAGE' ? usageOf(c) : fmt(t(GX.failed), { c, code: r.error }), true);
    }
    return { handled: true, error: r.error, r };
  }
  const usageOf = (name) => { const c = resolve(name); return c ? c.usage : t(GX.unknown); };

  // ---------------------------------------------------------------- what an allowed line does here
  async function ran(r) {
    const a = r.args || { pos: [], flags: {}, text: '' };
    if (r.run === 'panel') { await panel.open(a.text || ''); return; }
    if (r.run === 'chat') { // an alias of an older chat command: that command runs it (it asks the server again itself)
      redispatch++; try { await chat.send(`/${r.name}${a.text ? ' ' + a.text : ''}`); } finally { redispatch--; }
      return;
    }
    if (r.run === 'client') { const f = CLIENT[r.name]; if (f) { try { await f(a, r); } catch (e) { say(fmt(t(GX.failed), { c: r.name, code: e?.code || 'ERROR' }), true); } } return; }
    // (an answer given again, r.replay: the same answer; a grant is still taken only once, takeGrant)
    const f = SERVER[r.name]; if (f) f(r.data || {}, a); else say(JSON.stringify(r.data || {}).slice(0, 300));
  }
  const H = () => g.hero, P = () => g.player;
  const heal = () => { const h = H(), p = P(); if (!h) return; const mh = h.maxHp ?? h.stats?.maxHp, mm = h.maxMp ?? h.stats?.maxMp; if (mh) { h.hp = mh; if (p) p.hp = mh; } if (mm) h.mp = mm; g.syncHud?.(true); };
  function setLevel(n) {
    const h = H(); if (!h) return;
    const up = n > h.level; h.level = n; h.exp = 0;
    if (up) g.ui?.levelUp?.(n);
    try { g.onlineStats?.serverLevel?.(n, {}); } catch { /* */ }
    try { g.onlineStats?.load?.(); } catch { /* */ }
    g.syncHud?.(true); g.autosave?.();
  }
  // a grant is taken once per grant id, on this device, whatever comes twice (the answer and the server's message)
  let seen = new Set(); try { seen = new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')); } catch { /* storage blocked: this page only */ }
  function takeGrant(id, item, n) {
    if (!id || seen.has(String(id))) return false; seen.add(String(id));
    try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-200))); } catch { /* */ }
    g.give?.(item, n, true); g.syncHud?.(true); g.autosave?.();
    return true;
  }
  const SERVER = {
    ignore: (d) => { (chat.ignored ||= new Set()); if (d.on) chat.ignored.add(d.id); say(fmt(t(GX.ignored), { n: d.name })); },
    unignore: (d) => { chat.ignored?.delete?.(d.id); say(fmt(t(GX.unignored), { n: d.name })); },
    ignored: (d) => { const l = d.list || []; chat.ignored = new Set(l.map((x) => x.id)); say(l.length ? fmt(t(GX.ignoredList), { list: l.map((x) => x.name).join(', ') }) : t(GX.ignoredNone)); },
    heal: (d) => { if (d.self) { heal(); say(t(GX.healed)); } else say(fmt(t(GX.healedOther), { n: d.name })); },
    healmap: (d) => { heal(); say(fmt(t(GX.healMap), { n: d.n | 0, zone: d.zone })); },
    inmap: (d) => say(fmt(t(GX.inmap), { zone: d.zone, n: (d.list || []).length, list: (d.list || []).map((x) => `${x.name} (${x.level})`).join(', ') || '-' })),
    mapplayers: (d) => say(d.zones ? fmt(t(GX.zones), { list: d.zones.map((z) => `${z.zone} ${z.n}`).join(' · ') || '-' }) : fmt(t(GX.inmap), { zone: d.zone, n: (d.list || []).length, list: (d.list || []).map((x) => `${x.name} (${x.level})`).join(', ') || '-' })),
    warphere: (d) => say(fmt(t(GX.summoned), { n: d.name })),
    notice: () => say(t(GX.noticeSent)),
    timerall: (d) => { say(d.secs ? fmt(t(GX.timerSet), { s: d.secs }) : t(GX.timerOff)); timer(d); },
    eventstatus: (d) => { if (Array.isArray(d.events)) ev.set(d.events); say(fmt(t(GX.events), { e: ev.describe(), d: (d.dungeons || []).map((x) => `${x.dungeon} ${x.state} ${x.n}`).join(', ') || '-' })); },
    specialevent: (d) => (g.specialEvents ? g.specialEvents.answer(d) : say(JSON.stringify(d).slice(0, 300))), // (specialevents, Roy 19.11: the list of special events; online/events/index.js draws the window and says the answer)
    startevent: (d) => event(d), endevent: (d) => event(d), startmapevent: (d) => event(d), stopmapevent: (d) => event(d),
    exprate: (d) => event(d), droprate: (d) => event(d), mesorate: (d) => event(d), bossdroprate: (d) => event(d),
    servermessage: () => say(t(GX.bigSent)),
    warpmap: (d) => say(fmt(t(GX.warpmap), { n: d.n | 0, zone: d.zone })),
    job: (d) => { say(fmt(t(GX.jobSet), jobArgs(d, d.name))); if (d.self) reenter(d); },
    skills: (d) => { if (d.self) takeSkills(d.ids); say(fmt(t(GX.skillsGot), { n: d.name, c: d.n | 0, job: d.job, o: Array.isArray(d.owned) ? d.owned.length : '?' })); },
    level: (d) => { if (d.self) setLevel(d.level); say(fmt(t(GX.leveled), { n: d.name, from: d.from, to: d.level })); },
    givedrachma: (d) => { say(fmt(t(GX.purse), { n: d.name, a: d.amount })); if (d.self) g.onlineProgress?.sync?.(); },
    item: (d) => { if (d.self) takeGrant(d.grant, d.item, d.n); say(fmt(t(GX.given), { n: d.name, item: itemName(d.item), c: d.n })); },
    setstat: (d) => { try { g.onlineStats?.load?.(); } catch { /* */ } say(fmt(t(GX.setstat), { stat: d.stat, p: d.points, t: d.total })); },
    ban: (d) => say(fmt(t(GX.banned), { n: d.name, m: d.minutes == null ? t(GX.forGood) : fmt(t(GX.minutes), { m: d.minutes }), r: d.reason })),
    dc: (d) => say(fmt(t(GX.dced), { n: d.name })),
    mute: (d) => say(fmt(t(GX.muted), { n: d.name, m: d.minutes })),
    unmute: (d) => say(fmt(t(GX.unmuted), { n: d.name })),
    getacc: (d) => say(fmt(t(GX.getacc), { n: d.name, l: d.level, role: d.role, on: t(d.online ? GX.online : GX.offline), zone: d.zone || '-', ban: d.banned ? String(d.banned_until || '').slice(0, 16).replace('T', ' ') : t(GX.no), mute: d.muted_until ? String(d.muted_until).slice(0, 16).replace('T', ' ') : t(GX.no) })),
    commandstatus: (d) => say(fmt(t(GX.cmdStatus), { env: d.env, on: d.on, off: d.off, na: d.na, al: d.aliases, b: d.burst, r: d.per_s, day: Object.entries(d.day || {}).map(([k, v]) => `${k} ${v}`).join(', ') || '-', chain: d.chain_broken ? fmt(t(GX.chainBad), { n: d.chain_broken }) : t(GX.chainOk) })),
    auditcommand: (d) => { const rows = d.rows || []; say(fmt(t(GX.audit), { n: rows.length })); for (const x of rows) say(`#${x.id} ${String(x.at || '').slice(5, 19).replace('T', ' ')} ${x.actor || '?'} (${x.role}) /${x.command} ${x.result}${x.error ? ' ' + x.error : ''}${x.target ? ' → ' + x.target : ''}`); },
    showsessions: (d) => say(fmt(t(GX.sessions), { on: d.online, day: d.entered_today, list: (d.zones || []).map((z) => `${z.zone} ${z.n}`).join(' · ') || '-' })),
  };

  // the special events' answers: the list now (status), what started, what ended
  function event(d) {
    if (Array.isArray(d.events)) ev.set(d.events);
    const kinds = (d.kinds || []).map((k) => t(GX.evKind[k] || GX.evKind.exp)).join(', ');
    if (d.started) say(fmt(t(GX.evStarted), { k: kinds, x: d.x, m: d.minutes, zone: d.zone ? fmt(t(GX.evInZone), { zone: d.zone }) : '' }) + (d.label ? ` · ${d.label}` : ''));
    else if (d.stopped) say(fmt(t(GX.evStopped), { n: d.ended | 0, k: kinds }));
    else say(fmt(t(GX.evStatus), { list: ev.describe() }));
  }
  // /job: the server changed the character's job; this page holds the old one (its kit, its level and EXP), so it takes the
  // server's level and EXP, saves the world and enters again (Back to title's way, main.js), where the new job loads
  const jobArgs = (d, n) => ({ n, job: d.job, tier: d.tier, path: d.path ? ` (${d.path})` : '', l: d.level });
  let reentering = false;
  async function reenter(d) {
    if (reentering) return; reentering = true;
    say(t(GX.reenter)); g.ui?.toast?.(t(GX.reenter), 4000);
    const h = H(); if (h && Number.isFinite(+d.level)) { h.level = +d.level; h.exp = Math.max(0, +d.exp || 0); }
    g.leaving = true;
    try { await g.online?.leave?.(g.state === 'play' ? g.onlineRecord?.() || null : null); } catch (e) { console.warn('[gm] job re-enter', e); }
    finally { setTimeout(() => location.reload(), 600); }
  }
  // /skills: the v4 skills the server just recorded join her kit (skillsv4/online.js; the window and the bar follow)
  function takeSkills(ids) {
    const V4 = g.sv4; if (!V4 || !Array.isArray(ids) || !ids.length) return;
    try {
      V4.take(); const k = V4.V.kits[V4.V.applied]; if (!k) return;
      k.skills = [...new Set([...k.skills, ...ids.filter((id) => V4.isV4(id))])];
      V4.put(k); V4.registry?.refresh?.(true); g.syncHud?.(true); g.autosave?.();
    } catch (e) { console.warn('[gm] skills', e); }
  }

  // ---------------------------------------------------------------- the commands this page acts on (the server allowed and logged them)
  const placeNear = (x, z) => { let best = null, bd = Infinity; for (const [id, p] of Object.entries(PLACES)) { if (p.x == null) continue; const d = Math.hypot(x - p.x, z - p.z); if (d < (p.r || 60) * 1.4 && d < bd) { bd = d; best = { id, p }; } } return best; };
  const findPlace = (q) => {
    const n = String(q || '').trim().toLowerCase(); if (!n) return null;
    const all = Object.entries(PLACES).filter(([, p]) => p.x != null);
    return all.find(([id]) => id === n) || all.find(([, p]) => [p.name?.en, p.name?.he, p.name?.es].some((s) => s && s.toLowerCase() === n))
      || all.find(([id, p]) => id.startsWith(n) || [p.name?.en, p.name?.he, p.name?.es].some((s) => s && s.toLowerCase().startsWith(n))) || null;
  };
  const CLIENT = {
    whereami() {
      const p = P(); if (!p) return;
      const pl = placeNear(p.pos.x, p.pos.z);
      say(fmt(t(GX.whereami), { place: pl ? t(pl.p.name) : t(GX.wild), zone: rt.me?.()?.zone ?? '-', x: Math.round(p.pos.x), z: Math.round(p.pos.z) }));
    },
    pos() { const p = P(); if (!p) return; say(fmt(t(GX.pos), { x: r1(p.pos.x), y: r1(p.pos.y), z: r1(p.pos.z), f: Math.round((((p.facing || 0) * 180) / Math.PI + 360) % 360) })); },
    async search(a) {
      const q = a.pos.join(' ').trim(), n = q.toLowerCase(); if (!n) { say(usageOf('search'), true); return; }
      const out = [], has = (...s) => s.some((x) => x && String(x).toLowerCase().includes(n));
      const { dropIndex } = await import('../../admindrop.js');
      for (const e of dropIndex()) if (has(e.id, e.name?.en, e.name?.he, e.name?.es)) out.push([GX.kItem, e.id, t(e.name)]);
      try { const B = await import('../bestiary.js'); for (const r of B.ROWS) if (has(r.id, r.name?.en, r.name?.he)) out.push([GX.kMonster, r.id, `${t(r.name)} (${r.lv})`]); } catch { /* */ }
      try { const C = await import('../bosscaves.js'); for (const b of C.BOSS_CAVES) if (has(b.id, b.base, b.name?.en, b.name?.he, 'boss')) out.push([GX.kBoss, b.base, `${t(b.name)} (${b.lv})`]); } catch { /* */ }
      for (const [id, p] of Object.entries(PLACES)) if (p.x != null && has(id, p.name?.en, p.name?.he, p.name?.es)) out.push([GX.kPlace, id, t(p.name)]);
      for (const c of reg?.commands || []) if (has(c.name, c.sum?.en, t(c.sum))) out.push([GX.kCmd, '/' + c.name, t(c.sum)]);
      if (!out.length) { say(fmt(t(GX.searchNone), { q })); return; }
      say(fmt(t(GX.searchHead), { n: out.length, q }));
      for (const [k, id, name] of out.slice(0, 12)) say(`• ${t(k)}: ${id} · ${name}`);
      if (out.length > 12) say(`… +${out.length - 12}`);
    },
    async warp(a) {
      const [x0, z0] = a.pos, C = await import('../../cheats.js');
      let x, z, to;
      if (/^-?\d/.test(x0 || '')) { x = +x0; z = +z0; to = `${Math.round(x)}, ${Math.round(z)}`; }
      else { const pl = findPlace(a.pos.join(' ')); if (!pl) { say(t(GX.err.PLACE_UNKNOWN), true); return; } x = pl[1].x; z = pl[1].z; to = t(pl[1].name); }
      await C.mapTeleport(g, x, z, null, { town: !/^-?\d/.test(x0 || '') });
      say(fmt(t(GX.warped), { to }));
    },
    async warpto(a) {
      const name = a.pos.join(' ').trim();
      if (!g.staff?.goTo) { say(t(GX.err.NOT_STAFF), true); return; }
      try { const r = await g.staff.goTo(name, rt); say(fmt(t(GX.warped), { to: r?.name || name })); }
      catch (e) { say(GX.err[e?.code] ? t(GX.err[e.code]) : fmt(t(GX.failed), { c: 'warpto', code: e?.code || 'ERROR' }), true); }
    },
    hpmp(a) {
      const h = H(), p = P(); if (!h) return;
      const mh = h.maxHp ?? h.stats?.maxHp ?? h.hp, mm = h.maxMp ?? h.stats?.maxMp ?? h.mp;
      h.hp = Math.max(1, Math.min(mh, +a.pos[0])); if (p) p.hp = h.hp;
      if (a.pos[1] != null) h.mp = Math.max(0, Math.min(mm, +a.pos[1]));
      g.syncHud?.(true);
      say(fmt(t(GX.hpmp), { hp: Math.round(h.hp), mh: Math.round(mh), mp: Math.round(h.mp), mm: Math.round(mm) }));
    },
    checkdmg() {
      const h = H(); if (!h) return;
      const W = h.W || {}, st = h.stats || {}, w = h.weapon && (ITEMS[h.weapon]?.name || itemOf(h.weapon)?.name);
      say(fmt(t(GX.checkdmg), { w: w ? t(w) : h.weapon || '-', d: r1(+W.dmg || 0), p: r1(+st.power || 0), c: Math.round((+st.crit || 0) * 100), s: r1(+W.rate || +W.speed || 1), gd: r1(+st.guard || 0), l: h.level }));
    },
    recharge() {
      const h = H(); if (!h) return;
      const mm = h.maxMp ?? h.stats?.maxMp; if (mm) h.mp = mm;
      for (const k in h.cds || {}) h.cds[k] = 0;
      g.syncHud?.(true); say(t(GX.recharged));
    },
    async spawn(a) {
      const id = a.pos[0], n = Math.max(1, Math.min(SPAWN.max, +(a.pos[1] || 1) | 0)), p = P();
      const { ETYPES } = await import('../../entities.js');
      if (!ETYPES[id] || !g.spawnEnemy || !p) { say(t(GX.err.MONSTER_UNKNOWN), true); return; }
      let row = null; try { row = (await import('../bestiary.js')).BY_ID?.[id] || null; } catch { /* */ }
      const made = [];
      for (let i = 0; i < n; i++) {
        const ang = (p.facing || 0) + (i - (n - 1) / 2) * 0.5, x = p.pos.x + Math.sin(ang) * 5, z = p.pos.z + Math.cos(ang) * 5;
        try { const e = g.spawnEnemy(id, x, z, { ...(row?.lv ? { level: row.lv } : {}), spawnFx: true }); if (e) { e.gmSpawn = true; made.push(e); } } catch (err) { console.warn('[gm] spawn', id, err); }
      }
      setTimeout(() => { for (const e of made) if (!e.dead) { e.dead = true; e.gmGone = true; try { e.remove?.(); } catch { /* */ } } }, SPAWN.lifeMs); // (gone by itself: no kill, no reward)
      say(fmt(t(GX.spawned), { n: made.length, name: row ? t(row.name) : id }));
    },
  };

  // ---------------------------------------------------------------- the server's word to this page
  let timerEl = null, timerT = null;
  function timer(d, now = null) {
    clearInterval(timerT); timerT = null;
    const skew = now ? Date.now() - now : 0, ends = +d?.ends || 0;
    if (!ends || ends + skew <= Date.now()) { timerEl?.remove(); timerEl = null; return; }
    if (!timerEl) { timerEl = document.createElement('div'); timerEl.id = 'gmtimer'; timerEl.setAttribute('role', 'timer'); timerEl.setAttribute('aria-live', 'off'); (document.getElementById('ui') || document.body).appendChild(timerEl); }
    const draw = () => {
      const left = Math.max(0, Math.ceil((ends + skew - Date.now()) / 1000));
      timerEl.innerHTML = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}${d.label ? `<small dir="auto"></small>` : ''}`;
      if (d.label) timerEl.querySelector('small').textContent = d.label;
      if (!left) { clearInterval(timerT); timerT = null; setTimeout(() => { timerEl?.remove(); timerEl = null; }, 3000); }
    };
    draw(); timerT = setInterval(draw, 250);
  }
  function obey(m) {
    const by = m?.by || 'GM';
    if (m?.k === 'heal') { heal(); say(fmt(t(GX.healedBy), { n: by })); }
    else if (m?.k === 'level' && Number.isFinite(+m.level)) { setLevel(+m.level); say(fmt(t(GX.levelBy), { n: by, l: m.level })); }
    else if (m?.k === 'purse' && Number.isFinite(+m.amount)) { g.onlineProgress?.sync?.(); say(fmt(t(GX.purseBy), { n: by, a: m.amount })); }
    else if (m?.k === 'job' && typeof m.job === 'string') { say(fmt(t(GX.jobBy), jobArgs(m, by))); reenter(m); }
    else if (m?.k === 'skills' && Array.isArray(m.ids)) { takeSkills(m.ids); say(fmt(t(GX.skillsBy), { n: by, c: m.ids.length })); }
    else if (m?.k === 'give' && typeof m.item === 'string') { const n = Math.max(1, Math.min(999, +m.n | 0)); if (takeGrant(m.g, m.item, n)) say(fmt(t(GX.givenBy), { n: by, item: itemName(m.item), c: n })); }
  }
  const offs = [];
  if (rt?.on && rt.meId?.()) offs.push(rt.on('player:' + rt.meId(), (m, meta) => { if (meta?.event === 'gm_cmd' && !meta.signed) obey(m); }));
  if (rt?.on) offs.push(rt.on('chat:global', (m, meta) => {
    if (meta?.signed) return;
    if (meta?.event === 'gm_notice' && typeof m?.text === 'string') {
      const s = `${t(GX.notice)} · ${m.n || 'GM'}: ${m.text}`, li = chat.system(s); li?.classList?.add('gmnotice'); sfx('ui');
      if (m.big) g.ui?.toast?.(s, 8000); // (/servermessage: also across the screen)
    }
    else if (meta?.event === 'gm_timer') timer(m);
    else if (meta?.event === 'gm_event') ev.heard(m);
  }));

  // ---------------------------------------------------------------- the chat's hooks
  offs.push(chat.registerCommand('cmd', async ({ args }) => { await panel.open(args); }));
  offs.push(chat.registerCommand('specialevent', async ({ raw }) => {
    const no = await g.specialEvents?.precheck?.(raw); if (no) { say(no, true); return; } // (an event this build cannot play, Tartarus without its module, is not started from here)
    const r = await exec(raw); if (!r.handled) say(t(GX.special), true);
  }));
  offs.push(chat.registerCommand(async ({ raw }) => {
    if (redispatch) return false; // (an alias handed to an older command that is not here: the chat's own "no such command")
    const r = await exec(raw);
    return r.handled === true;
  }));
  // the ignore list and a running countdown, once (quietly: nothing is said when the server part is missing)
  loadRegistry().catch(() => {});

  const api = { exec, panel, obey, timer, loadRegistry, events: ev, client: CLIENT, get registry() { return reg; }, get installed() { return installed; },
    dispose() { for (const f of offs) f?.(); panel.dispose(); ev.dispose(); clearInterval(timerT); timerEl?.remove(); } };
  g.gmcmd = api;
  return api;
}
export { COMMANDS, resolve, roleOf };
