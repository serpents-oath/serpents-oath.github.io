// SKILLS V2, package U (stats): the stats the engine lacked made real numbers in combat (RUNTIME_API.md "Stats in combat").
// Before this a v2 buff named maxhp, evade, lifesteal, tenacity or reflect, and the warrior's Momentum and Wrath, showed as a
// tile and a look only. Loaded only with the switch on (install.js); with it off nothing here exists and the game is master's.
// Everything is wrapped from outside, on the instances (her Hero's stats, her Player's damage and slowBy, the skill core's
// strike and dot, the item runtime's post), as install.js does with the tray and runtime.js with her shield: no core file changes.
//   maxhp      her max HP x (1 + k) while the buff runs (Hero.stats.maxHp, so Hero.maxHp and Player.maxHp follow); the HP she
//              gains with it comes with it, and when it ends her HP is held under the new max
//   evade      a blow that would land misses on a roll of k (never a pierce, a sting (tick) or a marked attack on the ground,
//              the same blows the online LUK evasion leaves alone); dodge charges (Slip Away 2, Tiresias' Prophecy 1) miss
//              surely, one each
//   lifesteal  a self buff adds k to Hero.stats.lifesteal (main.js hitEnemy heals amount x it, every blow, basic or skill), the
//              total capped as gear's (rpg.js STAT_CAP .55); an attack with a lifesteal status heals ATTACK_LIFESTEAL of what
//              its own blows take off the foe
//   tenacity   control on her is shorter: Player.slowBy's time x (1 - k); 1 (Bloodrush: unstoppable) ignores it
//   reflect    k of each blow that reaches her (after her guard; blocked and absorbed blows count) goes back to the foe that
//              struck it, as a skill blow of a set size (the foe's own damage(): online through authority.js like any blow)
//   momentum   (Myrmidon, IDENTITY.md: "Drill beats add stacks (max 3)") each landed beat of a record with a momentum status gives
//              1, max 3, for 6 s from the last; a record whose resource note says consume:momentum spends them all on its first
//              blow: its catalog knob (x1.3) only at 3 stacks, x1 under (catalog: "x1.3 at 3 stacks (x1 at 0)")
//   wrath      (Champion of Ares: "Hits taken and dealt feed Wrath, and Wrath powers the bursts and the ultimate") 0-100. A beat
//              of a record with a wrath status gives 10 (Ruinous Uppercut: "each gives 10 Wrath"); while she knows a wrath skill
//              every blow she lands gives WRATH_DEALT and every blow she takes WRATH_TAKEN; it holds WRATH_HOLD s after the last
//              gain, then falls WRATH_DECAY a second. consume:wrath (Olympus Cleaver: "spends 50+ Wrath: x1.35 and heals 8% max
//              HP") spends all of it at 50 or more for its knob and the heal; under 50 it spends nothing and hits at x1
// The numbers come from the records (buff.stats, else the status with DEF's value), never from a skill id. Online only her own
// hero is touched: an ally's party buff reaches her page as its power/guard blessing (partybuff.js), never as these stats.
// The beu of a consume record already carries its knob (define.js beuFor(.., bm)), so "under the condition" divides it out.

export const STATS = ['maxhp', 'evade', 'lifesteal', 'tenacity', 'reflect', 'momentum', 'wrath'];
// a status with no number in its record's buff.stats: the value it stands for (Roy may tune; RUNTIME_API.md)
export const DEF = { maxhp: .2, evade: .2, lifesteal: .08, tenacity: .3, reflect: .2 };
// totals from several buffs at once are capped (lifesteal as gear: rpg.js STAT_CAP.lifesteal)
export const CAP = { maxhp: .5, evade: .6, lifesteal: .55, tenacity: 1, reflect: .5 };
export const ATTACK_LIFESTEAL = .2; // an attack's own lifesteal status (Caduceus Cut, Soul Siphon): share of its blows' damage healed
export const MOMENTUM = { max: 3, dur: 6, perBeat: 1 };
export const WRATH = { max: 100, perBeat: 10, dealt: 2, taken: 4, hold: 6, decay: 5 };
export const WRATH_DEALT = WRATH.dealt, WRATH_TAKEN = WRATH.taken, WRATH_HOLD = WRATH.hold, WRATH_DECAY = WRATH.decay;

const has = (rec, k) => (rec?.status_effects || []).some((s) => s.status === k);
const num = (v) => (Number.isFinite(+v) ? +v : 0);

// ---- what one record's buff gives her (null for an attack: its statuses act on its own blows)
export function recStats(rec) {
  if (!rec || rec.category === 'Attack') return null;
  const S = rec.buff?.stats || {}, out = { maxhp: 0, evade: 0, charges: 0, lifesteal: 0, tenacity: 0, reflect: 0 };
  out.maxhp = num(S.maxHp ?? S.maxhp) || (has(rec, 'maxhp') ? DEF.maxhp : 0);
  out.charges = Math.max(0, Math.round(num(S.dodgeCharges) || num(S.dodgeNext)));
  out.evade = num(S.evade) || (has(rec, 'evade') && !out.charges ? DEF.evade : 0);
  out.lifesteal = num(S.lifesteal) || (has(rec, 'lifesteal') ? DEF.lifesteal : 0);
  out.tenacity = S.unstoppable ? 1 : num(S.tenacity) || (has(rec, 'tenacity') ? DEF.tenacity : 0);
  out.reflect = num(S.reflect) || (has(rec, 'reflect') ? DEF.reflect : 0);
  return out;
}
// the totals over the Buff Bar's v2 entries (buffs.js createStore list): her own buffs only (an entry with `from` is someone else's)
export function sumStats(entries, recOf) {
  const tot = { maxhp: 0, evade: 0, lifesteal: 0, tenacity: 0, reflect: 0, dodge: [] };
  for (const e of entries || []) {
    if (e.debuff || e.from) continue;
    const s = recStats(recOf(e.skill || e.id)); if (!s) continue;
    for (const k of ['maxhp', 'evade', 'lifesteal', 'tenacity', 'reflect']) tot[k] += s[k];
    if (s.charges) tot.dodge.push({ key: e.key, charges: s.charges, start: e.start, until: e.until });
  }
  for (const k of Object.keys(CAP)) tot[k] = Math.min(CAP[k], tot[k]);
  return tot;
}
// a record that builds a gauge with its beats ('momentum' | 'wrath'), from its statuses
export const primes = (rec) => (rec?.category === 'Attack' || rec?.category === 'Ultimate' ? ['momentum', 'wrath'].filter((k) => has(rec, k)) : []);
// a record that spends a gauge: { kind, knob, need, heal } from its resource note and condition
export function spends(rec) {
  const note = String(rec?.resource_cost?.note || ''), m = note.match(/consume:(momentum|wrath)/); if (!m) return null;
  const sc = rec.damage_or_heal_scaling || {}, cond = String(sc.condition || ''), kind = m[1];
  const need = kind === 'momentum' ? MOMENTUM.max : +(cond.match(/(\d+)\+?\s*Wrath/i)?.[1] || 50);
  const heal = +(cond.match(/heals?\s+(\d+(?:\.\d+)?)%\s*max HP/i)?.[1] || 0) / 100;
  return { kind, knob: Math.max(1, num(sc.knob) || 1), need, heal };
}

// ---- the two gauges (pure: the clock is passed in)
export function createGauges() {
  const G = { mom: 0, momUntil: 0, wrath: 0, wrathT: 0 };
  const api = {
    momentum(t) { if (t >= G.momUntil) G.mom = 0; return G.mom; },
    momentumUntil: () => G.momUntil,
    gainMomentum(t, n = MOMENTUM.perBeat) { api.momentum(t); G.mom = Math.min(MOMENTUM.max, G.mom + n); G.momUntil = t + MOMENTUM.dur; return G.mom; },
    spendMomentum(t) { const n = api.momentum(t); G.mom = 0; G.momUntil = 0; return n; },
    wrath(t) { const past = Math.max(0, t - G.wrathT - WRATH.hold); return Math.max(0, G.wrath - past * WRATH.decay); },
    gainWrath(t, n) { G.wrath = Math.min(WRATH.max, api.wrath(t) + n); G.wrathT = t; return G.wrath; },
    spendWrath(t) { const n = api.wrath(t); G.wrath = 0; G.wrathT = t; return n; },
    // the factor a spending cast hits with (and spends): the knob when the gauge meets the need, else x1 (the beu carries the knob)
    spend(t, sp) {
      if (!sp) return { k: 1, spent: 0, met: false };
      if (sp.kind === 'momentum') { const n = api.spendMomentum(t), met = n >= sp.need; return { k: met ? 1 : 1 / sp.knob, spent: n, met }; }
      const w = api.wrath(t), met = w >= sp.need; if (met) api.spendWrath(t);
      return { k: met ? 1 : 1 / sp.knob, spent: met ? w : 0, met };
    },
    reset() { G.mom = G.momUntil = G.wrath = G.wrathT = 0; },
  };
  return api;
}

const TXT = { evaded: { he: 'התחמקות', en: 'Evaded', es: 'Esquivado' } };
const WRAPPED = Symbol('sv2stats');

// ---- in the game
export async function installStats(g, api) {
  const { t } = await import('../i18n.js');
  const C = () => api.catalog, recOf = (id) => C()?.skill(id) || null;
  const now = () => g.skillFx?.now?.() ?? g.time ?? 0;
  const gauges = createGauges();
  let cur = sumStats([], recOf), charges = new Map(), wrathOn = false;

  // her Hero: stats (maxHp, lifesteal) over the prototype's getter, on the instance
  let heroW = null;
  function wrapHero() {
    const H = g.hero; if (!H || heroW === H) return; heroW = H;
    let proto = Object.getPrototypeOf(H), d = null; while (proto && !(d = Object.getOwnPropertyDescriptor(proto, 'stats'))) proto = Object.getPrototypeOf(proto);
    if (!d?.get) return;
    const get0 = d.get;
    Object.defineProperty(H, 'stats', { configurable: true, enumerable: false, get() {
      const s = get0.call(this);
      if (cur.maxhp) s.maxHp *= 1 + cur.maxhp;
      if (cur.lifesteal) s.lifesteal = Math.min(CAP.lifesteal, (s.lifesteal || 0) + cur.lifesteal);
      return s;
    } });
  }

  // her Player: damage (evade, reflect, Wrath taken) and slowBy (tenacity). Outermost: if another wrap goes on over this one (the
  // runtime's shield, the old packs' ward), it is wrapped again on top and the inner copy passes straight through
  let depth = 0, top = null;
  const near = (from) => {
    if (!from) return null; let best = null, bd = 2.5;
    for (const e of g.enemies || []) { if (!e || e.dead || e.hidden || !e.pos) continue; if (e.pos === from) return e; const d = Math.hypot(e.pos.x - from.x, e.pos.z - from.z); if (d < bd) { bd = d; best = e; } }
    return best;
  };
  function wrapPlayer() {
    const P = g.player; if (!P) return;
    if (P.damage !== top) {
      const d0 = P.damage;
      const fn = top = function (amount, from, o = {}) {
        if (depth) return d0.call(this, amount, from, o);
        depth++;
        try {
          const oo = o && typeof o === 'object' ? o : {}, tnow = g.time || 0;
          const can = amount > 0 && !this.dead && !(this.inv > 0) && !g.godmode && !oo.pierce && !oo.tick && !oo.ground && !(((this.hurtUntil ?? -1) - tnow) > 0);
          if (can) {
            const ch = [...charges.values()].find((x) => x.left > 0);
            if (ch || (cur.evade && Math.random() < cur.evade)) { if (ch) ch.left--; g.floatAt?.(this.pos, t(TXT.evaded), 'miss', 2.4); return false; }
          }
          const r = d0.call(this, amount, from, o);
          if ((r === true || r === 'blocked') && !oo.tick && amount > 0) {
            if (r === true && wrathOn) gauges.gainWrath(now(), WRATH.taken);
            if (cur.reflect && !this.dead) {
              const foe = near(from), back = amount * (1 - (g.hero?.stats?.guard || 0)) * cur.reflect;
              if (foe && back >= .5) { try { foe.damage(Math.max(1, Math.round(back)), this.pos.clone ? this.pos.clone() : this.pos, { skill: true, reflect: true, knock: 0 }); } catch { /* a foe that takes no blow */ } }
            }
          }
          return r;
        } finally { depth--; }
      };
      fn[WRAPPED] = true; P.damage = fn;
    }
    if (P.slowBy && !P.slowBy[WRAPPED]) {
      const s0 = P.slowBy;
      P.slowBy = Object.assign(function (k, dur, color) { const ten = cur.tenacity; if (ten >= 1) return; return s0.call(this, k, ten > 0 ? dur * (1 - ten) : dur, color); }, { [WRAPPED]: true });
    }
  }

  // the skill core: a spending cast's factor (lazy, on its first blow or dot), the gauges' beats, an attack's own lifesteal
  function wrapCore() {
    const core = g.skillCore; if (!core || core[WRAPPED]) return; core[WRAPPED] = true;
    const st0 = core.strike, dot0 = core.dot;
    const factor = (c) => {
      if (c._sv2k != null) return c._sv2k;
      const rec = c.sv2 ? c.rec : null, sp = spends(rec), r = gauges.spend(now(), sp);
      c._sv2k = r.k;
      if (sp && r.met && sp.heal && g.player && g.hero && !g.player.dead) { const amt = g.hero.maxHp * sp.heal; g.player.hp += amt; g.floatAt?.(g.player.pos, '+' + Math.round(amt), 'heal', 2.4); }
      return c._sv2k;
    };
    core.strike = function (c, e, beu, o) {
      if (!c?.sv2 || !c.rec) return st0.call(this, c, e, beu, o);
      const rec = c.rec, k = factor(c), hp0 = e?.hp ?? 0;
      const r = st0.call(this, c, e, beu * k, o);
      if (r) {
        const tt = now();
        if (c._sv2beat !== c.t) { c._sv2beat = c.t; for (const kind of primes(rec)) if (kind === 'momentum') gauges.gainMomentum(tt); else gauges.gainWrath(tt, WRATH.perBeat); }
        if (rec.category === 'Attack' && has(rec, 'lifesteal') && g.player && !g.player.dead) { const dealt = Math.max(0, hp0 - (e?.hp ?? hp0)); if (dealt > 0) g.player.hp += dealt * ATTACK_LIFESTEAL; }
      }
      return r;
    };
    core.dot = function (c, e, spec) { return c?.sv2 && c.rec && spec ? dot0.call(this, c, e, { ...spec, beu: spec.beu * factor(c) }) : dot0.call(this, c, e, spec); };
  }
  // every blow she lands (basic or skill: passives.js post runs after each landed blow) feeds Wrath while she knows a wrath skill
  let itemsW = null;
  function wrapItems() {
    const I = g.items; if (!I?.post || itemsW === I) return; itemsW = I;
    const p0 = I.post;
    I.post = function (...a) { if (wrathOn) gauges.gainWrath(now(), WRATH.dealt); return p0.apply(this, a); };
  }

  // the Buff Bar: Momentum and Wrath count on the tile of the cast that built them (its stacks), and keep it while they last
  function syncTiles(tt, list) {
    const mom = gauges.momentum(tt), w = Math.round(gauges.wrath(tt));
    for (const e of list) {
      const p = primes(recOf(e.skill || e.id)); if (!p.length) continue;
      if (p.includes('momentum') && mom > 0) { e.stacks = mom; e.max = MOMENTUM.max; e.until = Math.max(e.until, gauges.momentumUntil()); e.dur = MOMENTUM.dur; }
      else if (p.includes('wrath') && w > 0) { e.stacks = w; e.max = WRATH.max; e.until = Math.max(e.until, tt + WRATH.hold + w / WRATH.decay); }
    }
  }
  const knowsWrath = () => (g.hero?.skills || []).some((id) => { const r = recOf(id); return r && (primes(r).includes('wrath') || spends(r)?.kind === 'wrath'); });

  let acc = 0;
  function frame(dt) {
    wrapHero(); wrapPlayer(); wrapCore(); wrapItems();
    const tt = now(), list = api.store?.list() || [], H = g.hero;
    const k0 = cur.maxhp;
    cur = sumStats(list, recOf);
    // dodge charges: one set per buff cast (a recast refreshes them)
    const keep = new Map();
    for (const d of cur.dodge) { const o = charges.get(d.key); keep.set(d.key, o && o.until === d.until ? o : { left: d.charges, until: d.until }); }
    charges = keep;
    // her max HP moved with a buff (only then: gear and levels keep the game's own rule): the HP it adds comes with it, and when
    // it ends her HP is held under the new max
    if (H && cur.maxhp !== k0 && g.player && !g.player.dead) { const after = H.maxHp, before = after / (1 + cur.maxhp) * (1 + k0); if (after > before) H.hp = Math.min(after, H.hp + (after - before)); else if (H.hp > after) H.hp = after; }
    if ((acc -= dt) <= 0) { acc = .5; wrathOn = knowsWrath(); }
    syncTiles(tt, list);
  }
  g.updaters?.push({ fn: (dt) => { try { frame(dt); } catch (err) { console.warn('skillsv2 stats', err); } } });
  frame(0);
  const S = api.stats = {
    gauges, current: () => ({ ...cur, dodge: [...charges.values()].map((x) => ({ ...x })) }), recStats, sumStats, spends, primes, frame,
    momentum: () => gauges.momentum(now()), wrath: () => gauges.wrath(now()),
  };
  return S;
}
