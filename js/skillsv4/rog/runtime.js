// ROGUE REWORK (Roy 26.11): what lives outside a cast. ONLINE ONLY (online.js installs it after the warrior's and the archer's,
// ../wa/runtime.js; g.sv4rog). The effects that outlive a cast run on ../wa/prims.js persist (the one live list, stepped there).
//   passives   Fleet Footed (+0.1 pp of movement speed a level gained after it was learnt: the level is the server's,
//              skills_wa_state's learnt_at, read through g.sv4wa), Fortune Thief (drachmas picked up x1.3), Grave Pilferer (1%
//              a kill: one more item of the species' own table), Thread Seeker (the SERVER's thread roll x1.25:
//              20270102100000_skills_rogue.sql; nothing here), Cheat Death (below). Never cast, never on the bar.
//   her blows  one wrapper on g.items (re-made if g.items is replaced): critAdd (Flank Sigil's side: always critical), pre (the
//              damage multipliers: the strongest of Black Dome x2.5 / Cheat Death x2 / Inferno of the Void x2, never multiplied
//              together; then Mark of the Quarry x1.3 and Flank Sigil's critical x1.25 on top; Behind the Veil's critical sized x2),
//              post (each blow that landed, once: Viper Edge's poison, Shadow Echo's repeat). R.quiet marks blows that take none
//              of it (the Inferno's pulses, the shades', the echo's own): they are the skill's own damage, never doubled.
//   her guard  g.jobs.evade, wrapped once (Player.damage asks it for every blow that may miss: never a scripted, a ground or a
//              ticking one): Veil of Smoke (no monster blow lands), Black Dome (one in ten lands, inside it), Feint of Nyx (the
//              feinted monster's next blow misses).
//   Cheat Death  the death that would fell her is undone at once (g.skillFx.cheatDeath, after the other saves) when the hour
//              is up; the SERVER keeps the hour (skills_rog_cheat). Refused there (another tab used it): she falls after all.
//   Chronos Cut  a cooldown that starts while it holds is halved (the core's windup, as the dragon forms do); never its own,
//              Black Dome's or Inferno of the Void's.
//   Unseen Step  her figure at 70% on her own page; realtime.js sends `v` while it holds and the others' avatars.js hides her.
//   Inferno of the Void  her walking is replaced (Player.update's move read as an intent): a step jumps her behind the nearest
//              monster that way, if she can stand there; no monster that way, she stays.
// Nothing allocates per frame: scratch objects, one updater, recomputes four times a second.
import { tierOf, alive, blockedAt, losClear } from '../../skillcore.js';
import { bless, tickBuffs } from '../../skillbook.js';
import { SURE_CRIT } from '../../skillstd.js';
import { t } from '../../i18n.js';
import { audio } from '../../audio.js';
import { DEV_RPC } from '../../online/jobsdev.js';
import { dropsFor } from '../../monsterdb.js';
import { ROG_ON, ROG_ID_OF, RRW } from '../rework_rog.js';
import { mote } from '../vfx.js';
import { rnd, flat } from '../wa/prims.js';

const L = (he, en, es) => ({ he, en, es });
const X = (spec) => RRW.get(ROG_ID_OF[spec]).x;
const PI = Math.PI;
export const RID = { fleet: ROG_ID_OF['ROG-01-07'], fortune: ROG_ID_OF['ROG-02-06'], grave: ROG_ID_OF['ROG-03-03'], thread: ROG_ID_OF['ROG-04-02'], cheat: ROG_ID_OF['ROG-05-01'],
  mark: ROG_ID_OF['ROG-01-06'], feint: ROG_ID_OF['ROG-01-05'], veil: ROG_ID_OF['ROG-02-01'], viper: ROG_ID_OF['ROG-02-03'], unseen: ROG_ID_OF['ROG-02-05'], flank: ROG_ID_OF['ROG-03-04'],
  echo: ROG_ID_OF['ROG-03-05'], hunt: ROG_ID_OF['ROG-03-02'], chronos: ROG_ID_OF['ROG-04-01'], dome: ROG_ID_OF['ROG-04-06'], inferno: ROG_ID_OF['ROG-05-02'] };
export const ROG_TX = {
  smoke: L('העשן!', 'Smoke!', '¡Humo!'), dome: L('הכיפה!', 'The dome!', '¡La cúpula!'), feint: L('הוטעתה!', 'Feinted!', '¡Engañado!'),
  risen: L('הערמה על המוות! x2', 'Death cheated! x2', '¡Muerte engañada! x2'), refused: L('הערמה על המוות עוד לא מוכנה', 'Cheat Death is not ready yet', 'Engañar a la muerte aún no está lista'),
  stolen: L('נגנב!', 'Stolen!', '¡Robado!'), marked: L('מסומן', 'Marked', 'Marcado'), noFoe: L('אין מפלצת בסביבה', 'No monster nearby', 'No hay monstruos cerca'),
};
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const critMultOf = (H) => (H?.W?.specials || []).find((s) => s.type === 'crit')?.mult || 1.75; // (rpg.js CRIT_FROM)
const angDiff = (a, b) => { let d = Math.abs(a - b) % (PI * 2); return d > PI ? PI * 2 - d : d; };

export function installRog(g, { S, toast } = {}) {
  if (g.sv4rog) return g.sv4rog;
  const H = () => g.hero, now = () => g.skillFx?.now?.() ?? g.time ?? 0;
  const owns = (id) => ROG_ON && !!H()?.skills?.includes(id);
  // the live effects (times on the game clock); quiet: >0 while a blow that takes no multiplier and is never repeated is dealt
  const R = { quiet: 0, noEcho: 0, critTo: 0, mark: null, flank: [], veil: 0, unseen: 0, viper: null, echo: null, chronos: 0, dome: null, cheatBuff: 0, inferno: null,
    cheat: { readyAt: 0, loaded: false, busy: false }, stats: { coins: 0, stolen: 0, echoes: 0, poisons: 0, feints: 0, veiled: 0, domed: 0, revives: 0, teles: 0 }, rng: null };
  const roll = () => (R.rng ? R.rng() : rnd(g));
  // ---------------------------------------------------------------- a blessing with a HUD timer (skillcore.js activeBuffs reads b.skill / b.dur)
  function timed(key, skill, bonus, dur, color, label = null) {
    bless(g, 'rog:' + key, bonus, dur, color, label);
    const b = (g.skillFx?.buffs || []).find((x) => x.id === 'rog:' + key); if (b) { b.skill = skill; b.dur = dur; }
  }
  const unbless = (key) => { const fx = g.skillFx, list = fx?.buffs; if (!list) return; const i = list.findIndex((b) => b.id === 'rog:' + key); if (i >= 0) { list.splice(i, 1); tickBuffs(fx); } };

  // ---------------------------------------------------------------- the damage side: one wrapper on g.items
  const inDome = () => { const d = R.dome, p = g.player; return !!d && d.until > now() && !!p && flat(p.pos, d) <= d.r; };
  const flankSide = (e) => { const f = e?._rogFlank, p = g.player; if (!f || f.until <= now() || !p || !owns(RID.flank)) return false;
    return angDiff(Math.atan2(p.pos.x - e.pos.x, p.pos.z - e.pos.z), f.a) <= f.tol; };
  const OUT = { mul: 1, add: 0 };
  function outerK() { // the strongest of the three: they never multiply together (PROPOSED)
    let k = 1; const T = now();
    if (inDome()) k = Math.max(k, R.dome.out);
    if (R.cheatBuff > T) k = Math.max(k, X('ROG-05-01').mul);
    if (R.inferno && R.inferno.until > T) k = Math.max(k, R.inferno.mul);
    return k;
  }
  let wrappedItems = null;
  function hookItems() {
    const it = g.items; if (!it || wrappedItems === it || it._rogWrapped) return; wrappedItems = it; it._rogWrapped = true;
    const crit0 = it.critAdd.bind(it), pre0 = it.pre.bind(it), post0 = it.post.bind(it);
    it.critAdd = (e) => crit0(e) + (ROG_ON && !R.quiet && flankSide(e) ? SURE_CRIT : 0);
    it.pre = (e, info) => {
      const P = pre0(e, info); if (!ROG_ON || R.quiet) return P;
      let k = outerK();
      if (R.mark && R.mark.e === e && R.mark.until > now()) k *= R.mark.mul;
      if (info?.crit && flankSide(e)) k *= X('ROG-03-04').critTo;
      if (info?.crit && R.critTo) k *= R.critTo / critMultOf(H());
      if (k === 1) return P;
      OUT.mul = P.mul * k; OUT.add = P.add * k; return OUT;
    };
    it.post = (e, amount, info) => {
      const r = post0(e, amount, info); if (!ROG_ON || R.quiet || !(amount > 0)) return r;
      const T = now();
      if (R.viper && R.viper.until > T && !R.noEcho && alive(e)) { const G = R.viper.G; G.done = false; G.core.dot(G, e, R.viper.spec); R.stats.poisons++; }
      if (R.echo && R.echo.until > T && !R.noEcho) echoBlow(e, amount, info); // (noEcho: a field's tick, Venom Flask: damage over time is never repeated)
      return r;
    };
  }
  // Shadow Echo: her blow again, 60%, a beat later, from her shadow (her critical carried over; never repeated, never multiplied)
  function echoBlow(e, amount, info) {
    const x = X('ROG-03-05'), p = g.player, crit = !!info?.crit;
    g.skillFx?.after?.(x.delay, () => {
      if (!alive(e) || !R.echo || R.echo.until <= now() || !g.player || g.player.dead) return;
      R.quiet++; try { e.damage(amount * x.share, p.pos.clone(), { skill: true, crit, echo: true, knock: 0, el: 'shadow' }); } finally { R.quiet--; }
      R.stats.echoes++;
      const P = R.echo.P; P.x = e.pos.x; P.y = e.pos.y + 1.1; P.z = e.pos.z;
      for (let i = 0; i < 3; i++) mote(g, P.x + (Math.random() - .5) * .5, P.y + (Math.random() - .5) * .6, P.z + (Math.random() - .5) * .5, '#6a4ab0', .34, .22, 4, 1.2);
    }, null);
  }

  // ---------------------------------------------------------------- her guard: g.jobs.evade
  let ev0 = null, evOn = null;
  function hookEvade() {
    const J = g.jobs; if (!J || (evOn === J && J.evade === J._rogEv)) return;
    ev0 = J.evade; evOn = J;
    J.evade = (from, o) => {
      if (ROG_ON && g.player && !g.player.dead) {
        const T = now();
        if (R.veil > T) { R.stats.veiled++; return t(ROG_TX.smoke); }
        if (inDome() && roll() >= R.dome.hit) { R.stats.domed++; return t(ROG_TX.dome); }
        const a = attacker(from, o); if (a && a._rogFeint > T) { a._rogFeint = 0; R.stats.feints++; return t(ROG_TX.feint); }
      }
      return ev0 ? ev0.call(J, from, o) : null;
    };
    J._rogEv = J.evade;
  }
  const attacker = (from, o) => { if (o?.src && o.src.pos) return o.src; if (!from) return null; let best = null, bd = 4.5;
    for (const e of g.enemies || []) { if (!alive(e)) continue; const d = Math.hypot(e.pos.x - from.x, e.pos.z - from.z) - (e.radius || .5); if (d < bd) { bd = d; best = e; } } return best; };

  // ---------------------------------------------------------------- Cheat Death: the death undone, the hour the server's
  let fxOn = null;
  function hookDeath() {
    const fx = g.skillFx; if (!fx || fxOn === fx) return; fxOn = fx;
    const cd0 = fx.cheatDeath;
    fx.cheatDeath = function () {
      if (cd0 && cd0.call(this)) return true; // (the other saves first: the Phoenix, an ally's)
      return ROG_ON && cheat();
    };
  }
  function cheat() {
    const p = g.player, h = H(), x = X('ROG-05-01'); if (!p || !h || !owns(RID.cheat) || R.cheat.busy) return false;
    if (Date.now() < R.cheat.readyAt) return false;
    R.cheat.readyAt = Date.now() + x.cd * 1000; R.cheat.busy = true; R.stats.revives++;
    p.dead = false; p.hp = Math.max(1, h.maxHp * x.hp); if ('hp' in h) h.hp = p.hp; p.inv = Math.max(p.inv || 0, 1);
    R.cheatBuff = now() + x.dur; timed('cheat', RID.cheat, {}, x.dur, '#b070ff', t(ROG_TX.risen));
    const P = p.pos; for (let i = 0; i < 26; i++) { const a = i * PI * 2 / 26; mote(g, P.x + Math.sin(a) * .9, P.y + .2, P.z + Math.cos(a) * .9, i % 2 ? '#1a0a2a' : '#b070ff', .4, .9, 1, 1.3, Math.sin(a) * .6, 2.4 + (i % 3), Math.cos(a) * .6); }
    g.flash?.(.2, '#7a40c0'); g.shake?.(.4); play('rog_revive', 1); g.syncHud?.(true);
    // the server's word: the hour is kept there (another tab, another device). Refused: the death stands
    const s = S?.();
    if (s?.call) s.call('skills_rog_cheat', {}).then((r) => {
      R.cheat.busy = false;
      if (r?.ok) { R.cheat.readyAt = Date.now() + (+r.r?.ready_in || x.cd) * 1000; return; }
      if (r && r.code === 'CHEAT_COOLDOWN') { R.cheat.readyAt = Date.now() + (+r.r?.ready_in || x.cd) * 1000; R.cheatBuff = 0; unbless('cheat'); toast?.(t(ROG_TX.refused), 3000);
        const q = g.player; if (q && !q.dead) { q.hp = 0; q.dead = true; if (q.anim) q.anim.attackT = -1; g.onPlayerDeath?.(); } }
    }).catch(() => { R.cheat.busy = false; }); else R.cheat.busy = false;
    return true;
  }
  async function load() {
    const s = S?.(); if (!s?.call) return false;
    const r = await s.call('skills_rog_state', {}); if (!r?.ok) return false;
    R.cheat.readyAt = Date.now() + Math.max(0, +r.r?.cheat_ready_in || 0) * 1000; R.cheat.loaded = true;
    return true;
  }

  // ---------------------------------------------------------------- the passives
  const entry = { id: 'rog:passive', bonus: {}, until: Infinity, fade: 0 };
  let lastSpeed = -1;
  function passives() {
    const fx = g.skillFx; if (!fx || !H()) return;
    const list = fx.buffs || (fx.buffs = []);
    const sp = owns(RID.fleet) ? X('ROG-01-07').perLevel * (g.sv4wa?.gained?.(RID.fleet) || 0) : 0, at = list.indexOf(entry);
    if (sp > 0) entry.bonus.speed = sp; else delete entry.bonus.speed;
    entry.until = Infinity;
    if (sp > 0 && at < 0) list.push(entry); else if (!(sp > 0) && at >= 0) list.splice(at, 1);
    if (sp !== lastSpeed) { lastSpeed = sp; tickBuffs(fx); }
  }
  let carry = 0;
  function hookLoot() {
    const f = g.onLoot; if (typeof f !== 'function' || f._rog) return;
    const w = (id, n, Lt) => {
      if (id === 'drachma' && Lt && !Lt.tossed && n > 0 && owns(RID.fortune)) { const more = n * (X('ROG-02-06').coins - 1) + carry, add = Math.floor(more + 1e-9); carry = more - add; n += add; R.stats.coins += add; }
      return f(id, n, Lt);
    };
    Object.assign(w, f); w._rog = true; g.onLoot = w;
  }
  const take = () => 0;
  function hookKill() {
    const f = g.onEnemyKilled; if (typeof f !== 'function' || f._rog) return;
    const w = (e) => {
      const first = e && !e._rewarded; const r = f(e);
      if (first && ROG_ON && owns(RID.grave) && !e._rogPil && !e.story && roll() < X('ROG-03-03').chance) {
        e._rogPil = true;
        const pool = (dropsFor(e, take) || []).filter(([id]) => id !== 'drachma');
        if (pool.length) { const [id] = pool[Math.min(pool.length - 1, Math.floor(roll() * pool.length))]; g.dropLoot?.(id, 1, e.pos.x, e.pos.z); R.stats.stolen++; g.floatAt?.(e.pos, t(ROG_TX.stolen), 'exp', (e.T?.height || 1.8) + .6); play('wa_coin', .6); }
      }
      return r;
    };
    Object.assign(w, f); w._rog = true; g.onEnemyKilled = w;
  }

  // ---------------------------------------------------------------- Unseen Step: her figure at 70% on her own page
  let ghost = null;
  function ghostOn(p, op) {
    if (!p?.rig) return; ghost ||= { orig: new Map(), hid: new Set(), mats: new Set() };
    p.rig.root.traverse((o) => {
      if (!o.isMesh || o.userData.fx || ghost.orig.has(o)) return;
      if (o.userData.outline && !o.userData.hd) { if (o.visible) { o.visible = false; ghost.hid.add(o); } return; }
      const m = o.material; if (!m || m.userData?.rogUnseen) return;
      const mk = (x) => { const n = x.clone(); n.transparent = true; n.opacity = op; n.depthWrite = false; n.userData = { ...n.userData, rogUnseen: true, own: true }; ghost.mats.add(n); return n; };
      ghost.orig.set(o, m); o.material = Array.isArray(m) ? m.map(mk) : mk(m);
    });
  }
  function ghostOff() { if (!ghost) return; for (const [o, m] of ghost.orig) o.material = m; for (const o of ghost.hid) o.visible = true; for (const m of ghost.mats) m.dispose?.(); ghost = null; }

  // ---------------------------------------------------------------- Inferno of the Void: her steps are jumps
  const ZERO = { x: 0, y: 0 };
  let pOn = null;
  function hookMove() {
    const p = g.player; if (!p || pOn === p) return; pOn = p;
    const up0 = p.update.bind(p);
    p.update = (dt, ctl) => {
      const I = R.inferno;
      if (!I || I.until <= now() || !ctl || !ctl.move || p.dead) return up0(dt, ctl);
      const mv = ctl.move, m = Math.hypot(mv.x, mv.y);
      if (m > .2 && now() >= I.next) { I.next = now() + I.tele.gap; leapToward(Math.atan2(mv.x, mv.y), I.tele); }
      ctl.move = ZERO; try { return up0(dt, ctl); } finally { ctl.move = mv; }
    };
  }
  // the nearest monster within range whose way from her is within the sector of the step's way; she lands behind it (its far
  // side from her) where she can stand and see; none: she stays (PROPOSED)
  function leapToward(a, T) {
    const p = g.player; let best = null, bd = T.range + 1;
    for (const e of g.enemies || []) { if (!alive(e) || e.peaceful) continue; const d = flat(e.pos, p.pos); if (d > T.range || d < .3) continue;
      if (angDiff(Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z), a) > T.sector) continue; if (d < bd) { bd = d; best = e; } }
    if (!best) return false;
    const dx = best.pos.x - p.pos.x, dz = best.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1, k = (best.radius || .5) + T.behind;
    const x = best.pos.x + dx / d * k, z = best.pos.z + dz / d * k;
    if (blockedAt(g, x, z) || !losClear(g, p.pos, { x, z })) return false;
    const x0 = p.pos.x, z0 = p.pos.z, y0 = p.pos.y;
    for (let i = 0; i < 8; i++) mote(g, x0 + (Math.random() - .5) * .6, y0 + .3 + Math.random() * 1.4, z0 + (Math.random() - .5) * .6, i % 2 ? '#1a0a24' : '#b050ff', .3, .4, 1, 1.2, 0, 1.2, 0);
    p.pos.x = x; p.pos.z = z; p.pos.y = g.world?.ground?.(x, z) ?? y0;
    p.facing = Math.atan2(best.pos.x - x, best.pos.z - z); R.stats.teles++;
    for (let i = 0; i < 8; i++) mote(g, x + (Math.random() - .5) * .6, p.pos.y + .3 + Math.random() * 1.4, z + (Math.random() - .5) * .6, i % 2 ? '#1a0a24' : '#d080ff', .3, .4, 1, 1.2, 0, 1.4, 0);
    play('rog_appear', .6);
    return true;
  }

  // ---------------------------------------------------------------- party: Haste of the Hunt (partybuff.js apply: m.rog)
  function partyApply(m) {
    const r = m.rog || {}; if (!H()) return false;
    if (r.speed > 0) { timed('hunt', RID.hunt, { speed: Math.min(.25, +r.speed) }, Math.max(.5, Math.min(20, +m.dur || 20)), '#9af0b0', null); return true; }
    return false;
  }

  // ---------------------------------------------------------------- the one updater (after the live list, stepped by ../wa/runtime.js)
  let acc = 1;
  g.updaters?.push({ fn: (dt) => {
    if (!ROG_ON) return;
    const p = g.player, T = now();
    // Unseen Step's figure, while it holds (the others hide her: realtime.js / avatars.js read p._rogUnseen)
    if (p && R.unseen > T && !p.dead) { p._rogUnseen = true; ghostOn(p, X('ROG-02-05').own); } else if (ghost || (p && p._rogUnseen)) { if (p) p._rogUnseen = false; ghostOff(); }
    if ((acc += dt) < .25) return; acc = 0;
    hookItems(); hookEvade(); hookDeath(); hookLoot(); hookKill(); hookMove(); passives();
    if (R.mark && (R.mark.until <= T || !alive(R.mark.e))) { if (R.mark.e) R.mark.e._rogMark = 0; R.mark = null; }
    if (R.viper && R.viper.until <= T) R.viper = null;
    if (R.echo && R.echo.until <= T) R.echo = null;
    if (R.dome && R.dome.until <= T) R.dome = null;
    if (R.inferno && R.inferno.until <= T) R.inferno = null;
    if (!R.cheat.loaded && !R.cheat.asked && g.hero && S?.()?.call) { R.cheat.asked = true; load(); }
  } });
  // Chronos Cut halves a cooldown that starts while it holds (never its own, Black Dome's, Inferno of the Void's)
  const hookCore = () => { if (R.core || !g.skillCore?.on) return; R.core = true; g.skillCore.on((ev) => {
    if (ev.type !== 'windup' || ev.cast?.remote || !(R.chronos > now())) return; const id = ev.cast.id, h = H();
    if (id === RID.chronos || id === RID.dome || id === RID.inferno || !h?.cds?.[id]) return; h.cds[id] *= 1 - X('ROG-04-01').cdr;
  }); };
  g.updaters?.push({ fn: () => { hookCore(); return R.core ? false : undefined; } });
  const endAll = () => { R.mark = null; R.veil = 0; R.unseen = 0; R.viper = null; R.echo = null; R.chronos = 0; R.dome = null; R.cheatBuff = 0; R.inferno = null; R.critTo = 0; R.quiet = 0; ghostOff(); };
  Object.assign(R, { owns, timed, unbless, load, cheat, partyApply, leapToward, passives, endAll, hookItems, hookEvade, hookDeath, hookMove, outerK, flankSide });
  return (g.sv4rog = R);
}

// ---------------------------------------------------------------- the dev start's stand-in (jobsdev.js): the same two RPCs on the page's row
DEV_RPC.push((name, a, { row, err }) => {
  const id = ROG_ID_OF['ROG-05-01'], cd = RRW.get(id).x.cd, left = () => Math.max(0, Math.ceil(((row.rogCheatAt || 0) + cd * 1000 - Date.now()) / 1000));
  if (name === 'skills_rog_state') return { cheat_ready_in: left() };
  if (name === 'skills_rog_cheat') {
    if (!(row.learnt || []).includes(id)) throw err('NOT_LEARNT');
    if (left() > 0) throw err('CHEAT_COOLDOWN');
    row.rogCheatAt = Date.now(); return { ready_in: cd };
  }
  return undefined;
});
