// SKILLS V2: the buffs' model (brief 10.1, 10.2). One list of everything running on the hero, whatever made it, in one shape the
// Buff Bar (buffbar.js) and the on-character looks (buffvfx.js) both read:
//   * the old game's blessings (skillbook.js bless -> skillFx.buffs: a catalog skill's 'grp:' group, a job skill's own id,
//     an ally's 'pb:' party blessing, the item blessings), read as they are and never changed;
//   * the HUD tray's extra tiles (the experience potion: exppotion.js tray);
//   * the v2 skills' own buffs (createStore below: stacks, a cap, refresh rules), which the class packages fill;
//   * the hero's own harmful states (slow, snare, stun on the player), shown as debuffs.
// Pure (node + browser): nothing here touches the page or three.js. Text is { he, en, es }; the caller's tr() picks the language.
import { VIS } from './catalog/common.js';

const L = (he, en, es) => ({ he, en, es });
export const TXT = {
  power: L('כוח', 'power', 'poder'), guard: L('נזק נספג', 'damage taken', 'daño recibido'), speed: L('מהירות תנועה', 'move speed', 'velocidad'),
  atkSpeed: L('מהירות התקפה', 'attack speed', 'velocidad de ataque'), crit: L('סיכוי לפגיעה קריטית', 'critical chance', 'probabilidad crítica'),
  shield: L('מחסום', 'barrier', 'barrera'), maxhp: L('חיים מרביים', 'max health', 'salud máxima'), regen: L('ריפוי לשנייה', 'health per second', 'salud por segundo'),
  party: L('מחבר בפארטי', 'from a party member', 'de un miembro del grupo'), partyN: L('ברכת הפארטי', 'Party blessing', 'Bendición del grupo'), stacks: L('ערימות', 'stacks', 'acumulaciones'),
  left: L('נותרו', 'left', 'restan'), sec: L('ש׳', 's', 's'), more: L('עוד', 'more', 'más'), bar: L('חיזוקים פעילים', 'Active effects', 'Efectos activos'),
  slow: L('האטה', 'Slowed', 'Ralentizado'), stun: L('המום', 'Stunned', 'Aturdido'),
  slowD: L('נעה לאט יותר', 'moves slower', 'te mueves más lento'), stunD: L('לא יכולה לפעול', 'cannot act', 'no puedes actuar'),
  blessing: L('ברכה', 'Blessing', 'Bendición'), expp: L('שיקוי ניסיון', 'Experience potion', 'Poción de experiencia'), exppD: L('ניסיון כפול', 'double experience', 'experiencia doble'),
};

// which look a stat gets when nothing names one (an old blessing): one visual language per kind of help (brief 10.2)
export const VIS_OF_STAT = { power: 'fury_flames', guard: 'plate_bands', shield: 'shell_dome', speed: 'haste_streaks', atkSpeed: 'haste_streaks', crit: 'reticle', maxhp: 'halo_crown', regen: 'rise_motes', stealth: 'shadow_wisps', reflect: 'ward_ring', thorns: 'thorn_ring', mana: 'orbit_runes' };
export const VIS_COLOR = { orbit_orbs: '#ffb86a', orbit_runes: '#b79cff', shell_dome: '#9fd8ff', plate_bands: '#d8c08a', ward_ring: '#e8f2ff', rise_motes: '#8fe8a0', reticle: '#ff7060', haste_streaks: '#bff4ff', fury_flames: '#ff6a3a', shadow_wisps: '#7a6aa8', thorn_ring: '#7fbf5a', halo_crown: '#ffe28a' };
for (const k of VIS) if (!VIS_COLOR[k]) throw new Error('buffs.js: no colour for ' + k);

// the main stat of a bonus (the one its look and its glyph follow)
export function mainStat(bonus = {}) {
  const order = ['shield', 'guard', 'power', 'crit', 'atkSpeed', 'speed', 'maxhp', 'regen'];
  return order.find((k) => bonus[k]) || Object.keys(bonus)[0] || 'power';
}
// "what it really does", in the player's words (brief 10.1: the tooltip names the real effect, not a flavour line)
export function describe(bonus = {}, tr = (o) => o.en) {
  const p = (v) => Math.round(v * 100), out = [];
  if (bonus.power) out.push(`+${Math.round(bonus.power)} ${tr(TXT.power)}`);
  if (bonus.guard) out.push(`-${p(bonus.guard)}% ${tr(TXT.guard)}`);
  if (bonus.shield) out.push(`${tr(TXT.shield)} ${p(bonus.shield)}%`);
  if (bonus.atkSpeed) out.push(`+${p(bonus.atkSpeed)}% ${tr(TXT.atkSpeed)}`);
  if (bonus.speed) out.push(`+${p(bonus.speed)}% ${tr(TXT.speed)}`);
  if (bonus.crit) out.push(`+${p(bonus.crit)}% ${tr(TXT.crit)}`);
  if (bonus.maxhp) out.push(`+${p(bonus.maxhp)}% ${tr(TXT.maxhp)}`);
  if (bonus.regen) out.push(`+${p(bonus.regen)}% ${tr(TXT.regen)}`);
  return out.join(', ');
}

// ---- the v2 skills' own buffs: one entry per (id, source); stacking by the record's stacking_rules
//   add(id, { name, desc, dur, vis, stacks = 1, max = 1, stat, party, from, critical, icon, skill })
//   rule: max 1 -> a recast refreshes the timer (never stacks with itself); max > 1 -> +stacks up to max, the timer refreshes
export function createStore(now) {
  const map = new Map();
  const key = (id, from) => id + (from ? '@' + from : '');
  return {
    add(id, o = {}) {
      const k = key(id, o.from), cur = map.get(k), t = now(), max = Math.max(1, o.max || 1);
      const stacks = cur && cur.until > t && max > 1 ? Math.min(max, cur.stacks + (o.stacks || 1)) : Math.min(max, o.stacks || 1);
      const e = { ...cur, ...o, id, key: k, max, stacks, dur: o.dur || 1, until: t + (o.dur || 1), start: cur?.until > t ? cur.start : t };
      map.set(k, e); return e;
    },
    remove(id, from) { return map.delete(key(id, from)); },
    clear() { map.clear(); },
    list() { const t = now(); for (const [k, e] of map) if (e.until <= t) map.delete(k); return [...map.values()]; },
    get size() { return map.size; },
  };
}

// ---- one list for the bar and the looks
//   src: { fxBuffs (skillFx.buffs), tray (skillCore.activeBuffs + the potion, as the tray gets them), store (createStore),
//          player (statuses), now }
//   res: { nameOf(id) -> {he,en,es} | null, visOf(id) -> VIS | null, iconOf(id) -> url | null }  (the installer's lookups)
// returns [{ key, id, kind: 'buff'|'debuff', name, desc, left, dur, stacks, max, vis, color, party, critical, icon, glyph, order }]
export function collect(src = {}, res = {}, tr = (o) => o.en) {
  const now = src.now ?? 0, out = [], seen = new Set();
  const push = (e) => { if (seen.has(e.key) || !(e.left > 0)) return; seen.add(e.key); out.push(e); };
  const tray = new Map((src.tray || []).map((b) => [b.group ? 'grp:' + b.group : b.id, b]));
  for (const b of src.fxBuffs || []) {
    if (!(b.until > now)) continue;
    const id = b.id, party = id.startsWith('pb:'), skillId = b.skill || (id.startsWith('grp:') || party ? null : id);
    const stat = mainStat(b.bonus), vis = (skillId && res.visOf?.(skillId)) || VIS_OF_STAT[stat] || 'orbit_orbs';
    const nm = (skillId && res.nameOf?.(skillId)) || (party ? TXT.partyN : TXT.blessing);
    const dur = b.dur || b.fade || tray.get(id)?.dur || Math.max(1, b.until - (b.start ?? now));
    push({ key: id, id: skillId || id, kind: 'buff', name: tr(nm), desc: [describe(b.bonus, tr), party ? tr(TXT.party) : ''].filter(Boolean).join(' · '),
      left: b.until - now, dur, stacks: 1, max: 1, vis, color: VIS_COLOR[vis], party, critical: !!(b.bonus?.shield || b.bonus?.guard >= .5), icon: skillId ? res.iconOf?.(skillId) || null : null, glyph: stat });
  }
  // tray tiles the blessings list does not hold (the experience potion)
  for (const b of src.tray || []) {
    const k = b.group ? 'grp:' + b.group : b.id; if (seen.has(k)) continue;
    const expp = b.group === 'expp';
    push({ key: k, id: b.id, kind: 'buff', name: tr(expp ? TXT.expp : res.nameOf?.(b.id) || TXT.blessing), desc: expp ? tr(TXT.exppD) : '', left: b.left, dur: b.dur || b.left,
      stacks: 1, max: 1, vis: null, color: '#ffd890', party: false, critical: false, icon: res.iconOf?.(b.id) || null, glyph: expp ? 'expp' : 'power', item: expp });
  }
  for (const e of src.store?.list() || []) {
    const vis = e.vis && VIS.includes(e.vis) ? e.vis : VIS_OF_STAT[e.stat] || 'orbit_orbs';
    push({ key: 'v2:' + e.key, id: e.skill || e.id, kind: e.debuff ? 'debuff' : 'buff', name: tr(e.name || res.nameOf?.(e.skill || e.id) || TXT.blessing), desc: typeof e.desc === 'object' ? tr(e.desc) : e.desc || '',
      left: e.until - now, dur: e.dur, stacks: e.stacks, max: e.max, vis, color: VIS_COLOR[vis], party: !!e.party, critical: !!e.critical, icon: e.icon || res.iconOf?.(e.skill || e.id) || null, glyph: e.stat || 'power', start: e.start });
  }
  // her own harmful states (entities.js Player: snareT/snare is her slow, slowBy; stunT where a foe stuns): pinned, they change
  // what she can do right now. The bar remembers the longest time it saw, so the wedge closes from full
  const p = src.player;
  if (p) for (const [k, f, d] of [['stun', 'stunT', TXT.stunD], ['slow', 'snareT', TXT.slowD]]) if (p[f] > 0) {
    const desc = k === 'slow' && p.snare ? `-${Math.round(p.snare * 100)}% ${tr(TXT.speed)}` : tr(d);
    push({ key: 'st:' + k, id: k, kind: 'debuff', name: tr(TXT[k]), desc, left: p[f], dur: Math.max(p[f], src.peak?.(k, p[f]) || 0), stacks: 1, max: 1, vis: null, color: '#ff6a6a', party: false, critical: true, icon: null, glyph: k });
  }
  return out;
}

// ---- the bar's order and overflow (brief 10.1). Stable: a tile keeps its place while it runs (order of arrival), so the
// bar never reshuffles under the player's eye. Critical tiles (her own harmful states, shields) are pinned first; when more
// than rows x perRow run, the last cell becomes a "+N" group holding the rest (the shortest-lived are the ones that fold).
export function arrange(list, { perRow = 10, rows = 2, firstSeen } = {}) {
  const seen = firstSeen || new Map(); let n = seen.size;
  for (const e of list) if (!seen.has(e.key)) seen.set(e.key, n++);
  for (const k of [...seen.keys()]) if (!list.some((e) => e.key === k)) seen.delete(k);
  const rank = (e) => (e.critical ? 0 : 1) * 1e6 + (e.kind === 'debuff' ? 0 : 1) * 1e5 + seen.get(e.key);
  const all = [...list].sort((a, b) => rank(a) - rank(b)), cap = perRow * rows;
  if (all.length <= cap) return { shown: all, folded: [], rows: Math.ceil(all.length / perRow) };
  const keep = all.slice(0, cap - 1), rest = all.slice(cap - 1);
  // a critical tile never folds: swap it in for the latest non-critical one shown
  for (const c of rest.filter((e) => e.critical)) { const i = keep.map((e) => e.critical).lastIndexOf(false); if (i < 0) break; rest.push(keep[i]); keep[i] = c; rest.splice(rest.indexOf(c), 1); }
  keep.sort((a, b) => rank(a) - rank(b));
  return { shown: keep, folded: rest, rows };
}
// the subtle "about to end" cue (brief 10.1): the last 3 s, or the last fifth of a short buff
export const expiring = (e) => e.left <= Math.min(3, e.dur * .2 + .5);
