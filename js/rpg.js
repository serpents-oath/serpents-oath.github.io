// Progression: levels and experience, mana, the satchel (weapons, items, potions), learned skills,
// and how strong the world's monsters are wherever you stand.
import { killDrops, drachmaPrice } from './drops.js';
import { forLevel as potionFor, parseId as parsePotionId, price as potionPrice } from './potions.js';
import { WEAPONS, ITEMS, SKILLS, GEAR, FISTS, fistsWeapon, forgedWeapon, rollWeapon, CRIT_BASE, shieldItemOf, itemLevel, itemOf, heroicOnly, migrateHeroic } from './weapons.js';
// round 33 (Roy's MASTER spec 4-13, 25-28): the equipment catalog (17 sets, 48 standalone identities, rarities, hands rules, set
// packages) and its models; every stat below comes through catalog.js heroEquip / effectiveWeapon
import { heroEquip, effectiveWeapon, shieldAllowed, catOf, CAPS, CATS, isOffWeapon, offWeaponRule, isPairId, halfOf, splitPairsSave } from './catalog.js';
import './gearkit.js'; import './gear_armor.js'; import './gear_solo.js'; import './gear_capes.js'; import './itemkit.js'; import './weaponlooks.js';
import { PLACES } from './terrain.js';
import { keys, MAX_SKILL_SLOTS } from './keys.js';
export const REG_SLOTS = [0, 1, 2, 4, 5]; // the first regular skill places: Q E R, then X Z (3 is the ultimate on F)
// round 30 (Roy): places are unlimited. Any place but 3 is a regular one; 6, 7, ... come when a skill is bound to a new key
export const isRegSlot = (i) => Number.isInteger(i) && i >= 0 && i !== 3 && i < MAX_SKILL_SLOTS;

// round 28 (Roy): levels run to 100 (round 30: 300); the numbers of the growth live in pacing.js (and progress.js), shared with the balance sim
import { MAX_LEVEL, CHAPTER_LEVEL, ladderGap, weaponDmgRef } from './progress.js';
import { weaponLevelAdequacyMultiplier, NIGHT_MUL, NIGHT_EXP } from './mlevels.js';
import { heroStats, expFor as pacingExpFor, killGrowth as pacingKillGrowth, monsterStats } from './pacing.js';
export { MAX_LEVEL };
export const expFor = pacingExpFor;        // experience needed to go from L to L+1 (pacing.js)
export const statsFor = heroStats;
export const NIGHT = { hp: NIGHT_MUL, dmg: NIGHT_MUL, exp: NIGHT_EXP }; // round 33 (spec 8): x1.3 on every applicable stat, x1.3 EXP (mlevels.js)
export const STAT_CAP = { crit: .85, lifesteal: .55 }; // (the best level-100 legendary pieces, one per slot, sum to crit .73 / lifesteal .52)

// BETA ONLINE Phase E: the character's spent stat points (js/online/stats.js sets this in online mode only; balance.js holds the
// numbers and the calculation order). In the campaign it stays null: a zero bonus adds 0 and multiplies by 1, so every number
// below is exactly what it was. fn(hero) -> { hp, mp, guard, crit, atkSpeed, speed } (shares), and online JOBS (spec 3.4) power:
// StatPower, which takes the level's place (absent: the level's own)
let STAT_LAYER = null;
export function setStatLayer(fn) { STAT_LAYER = typeof fn === 'function' ? fn : null; }
const NO_STAT = { hp: 0, mp: 0, guard: 0, crit: 0, atkSpeed: 0, speed: 0 };
// panels83: the same layer as the stats getter reads it, for the stats window's breakdown (charsheet.js); NO_STAT in the campaign
export const statLayerOf = (hero) => (STAT_LAYER && STAT_LAYER(hero)) || NO_STAT;
// Roy 27.11 (item 13, CAMPAIGN ONLY): "Val needs to be stronger ... make sure each level gives her more strength". On the campaign's page
// (main.js setCampGrowth) every level gives her CAMP_GROWTH more on top of the shared curve (pacing.js heroStats: power +.06 and max HP
// +18 a level): power +.10 and max HP +30 a level in all. The monsters' side (their HP and blows, which read the shared curve) is as
// before, so each level she gains is a visible step over them. Online never sets it.
export const CAMP_GROWTH = Object.freeze({ power: .04, hp: 12 });
let CAMP_GROW = null;
export function setCampGrowth(on) { CAMP_GROW = on ? CAMP_GROWTH : null; }
const campGrown = (s, L) => ({ ...s, power: s.power + CAMP_GROW.power * (L - 1), maxHp: s.maxHp + CAMP_GROW.hp * (L - 1) });
let CAMP_REMAP = null; // Roy 27.11: the campaign's old skill id -> its v4 successor (main.js sets it in the campaign only)
export function setCampRemap(fn) { CAMP_REMAP = typeof fn === 'function' ? fn : null; }
export const SKILL_SUCCESSOR = { ember: 'bluearc', frost: 'shuttle' }; // round 31: deleted skill -> the new one in its place
// Roy 03.12 (CAMPAIGN ONLY, main.js setCampNoMana): there are no mana potions in the campaign (skills cost stamina, campsta.js). A draught that
// restores mana (a mana one, or a combined one) is never given, dropped or sold; one an old save holds, and one a quest, a chest or a drop
// would still hand over, becomes drachmas at its buy price (potions.js price) instead. Online never sets it.
let CAMP_NOMANA = false;
export function setCampNoMana(on) { CAMP_NOMANA = !!on; }
export const isManaPotion = (id) => { if (!CAMP_NOMANA || typeof id !== 'string' || !id.startsWith('potion_')) return false; const P = parsePotionId(id); return !!P && (P.kind === 'mp' || P.kind === 'both'); };
// [id, n] -> what the campaign actually gives: the same, or the draught's price in drachmas
// coordinator 05.12 (Roy's no-levels leftovers): the campaign has no EXP, so an EXP potion is never given there: it comes as drachmas
// (EXPP_DRACHMA each; the potion has no price of its own: noSell), from a quest, a drop or an older save (refunded once, main.js)
export const EXPP_DRACHMA = 400;
export const isExpPotion = (id) => CAMP_NOMANA && id === 'exp_potion';
export const campGive = (id, n, lvl = 1) => (isManaPotion(id) ? ['drachma', Math.max(1, Math.round(potionPrice(id, lvl) * n))] : isExpPotion(id) ? ['drachma', EXPP_DRACHMA * n] : [id, n]);
export class Hero {
  constructor(d = {}) {
    // round 33: there is no amulet slot any more (exactly four armour slots); an older save's amulets are bought back at half price
    { let refund = 0; for (const x of d.gearOwned || []) { const it = typeof x === 'string' && itemOf(x); if (it && it.slot === 'neck') refund += Math.round(drachmaPrice(itemLevel(it), { gear: true, grade: it.grade | 0 }) / 2) * (1 + ((d.spare || {})[x] | 0)); }
      if (refund) d = { ...d, items: { ...(d.items || {}), drachma: ((d.items || {}).drachma | 0) + refund }, amuletRefund: refund }; }
    d = migrateHeroic(d); // round 30: the winged sets' pieces are Heroic only (an older save's dragon set becomes Heroic)
    d = splitPairsSave(d); this.pairsSplit = d.pairsSplit | 0; // combat93: every bundled pair she owns becomes two real one-handers (catalog.js)
    // round 31 (Roy): two skills were replaced; a save that knew the old one knows its successor, on the same key
    // (Ember Burst -> Prometheus' Arc, Winter Breath -> Arachne's Shuttle). Shield Charge and Apollo's Arrows are simply gone
    { const sub = (x) => SKILL_SUCCESSOR[x] || x; if ((d.skills || []).some((x) => SKILL_SUCCESSOR[x])) d = { ...d, skills: [...new Set(d.skills.map(sub))], slots: (d.slots || []).map(sub) }; }
    // Roy 27.11 (CAMPAIGN ONLY, campv4data.js): the campaign's old skills -> their v4 successors (same place on the bar, the ultimate
    // too); set only by campv4.js's page (setCampRemap), so online saves are never touched
    if (CAMP_REMAP) { const sub = (x) => (x ? CAMP_REMAP(x) : x); if ((d.skills || []).some((x) => sub(x) !== x) || (d.ult && sub(d.ult) !== d.ult)) d = { ...d, skills: [...new Set((d.skills || []).map(sub))], slots: (d.slots || []).map(sub), ult: sub(d.ult) }; }
    this.level = Math.max(1, Math.min(MAX_LEVEL, d.level | 0 || 1)); this.exp = d.exp || 0;
    if (d.legacyLevel) this.legacyLevel = d.legacyLevel | 0; // Roy 05.12 (campaign only, campttk.js syncPower): the level an older save had over her chapter's power; what it could wield stays usable
    this.kills = d.kills | 0; // every monster V ever felled: the wild grows stronger with each one (see killGrowth)
    // a new V sets out with the two-handed spear (Philon gives her his sword in chapter 2); old saves keep what they hold
    // Roy 05.11 (playtest: "why did I even have a weapon? there shouldn't be one"): a NEW journey's V owns no weapon at all
    // (main.js startGame passes bare: true for a fresh campaign start). She is `bare` until the first weapon is hers (the
    // morning's sword, shops.js tutApply); her hands keep the spear's numbers only as the code's fallback (W below), never as
    // an item: nothing in the hand slot, nothing in the satchel, and the rig holds nothing (entities.js equip)
    // body76 (Roy 10.11): a weapon she took off herself (unarm) leaves weapon = FISTS and bare, whatever she still owns
    const fists = d.weapon === FISTS;
    this.weapon = fists ? FISTS : d.weapon && forgedWeapon(d.weapon) ? d.weapon : 'village_spear';
    this.weapons = (d.weapons || (d.bare || fists ? [] : ['village_spear'])).filter((w) => forgedWeapon(w));
    this.bare = fists || (!!d.bare && !this.weapons.length);
    if (!this.bare && !this.weapons.includes(this.weapon)) this.weapons.unshift(this.weapon);
    this.items = Object.assign({ potion_hp: 3, potion_mp: CAMP_NOMANA ? 0 : 1 }, d.items || {});
    if (CAMP_NOMANA) { // Roy 03.12: an old save's mana draughts are paid back once, at their buy price (main.js tells her)
      let refund = 0; for (const id of Object.keys(this.items)) { const n = this.items[id] | 0; if (isManaPotion(id)) { if (n > 0) refund += campGive(id, n, d.level || 1)[1]; delete this.items[id]; } }
      { const n = this.items.exp_potion | 0; if ('exp_potion' in this.items) { delete this.items.exp_potion; if (n > 0) { this.items.drachma = (this.items.drachma | 0) + n * EXPP_DRACHMA; this.expRefund = n * EXPP_DRACHMA; } } } // (coordinator 05.12: no EXP in the campaign)
      if (refund) { this.items.drachma = (this.items.drachma | 0) + refund; this.manaRefund = refund; }
    }
    this.skills = (d.skills || []).filter((s) => SKILLS[s]);
    // F is the ultimate's own key (slot 3); Q E R X Z hold the regular skills (slots 0 1 2 4 5: X and Z came in round 17)
    // ultimates are earned late, one tier at a time (see ULTS in weapons.js). Saves from before that rule handed
    // everyone the Oath for free: only a save that says so (ultsEarned) keeps one.
    if (!d.ultsEarned) this.skills = this.skills.filter((s) => !SKILLS[s].ult || (s === 'rise' && d.ult === 'rise'));
    this.ult = d.ult && SKILLS[d.ult]?.ult && this.skills.includes(d.ult) ? d.ult : this.skills.find((s) => SKILLS[s].ult) || null;
    const old = (d.slots || []).filter((s) => s && this.skills.includes(s) && !SKILLS[s].ult);
    const n = Math.max(6, Math.min(MAX_SKILL_SLOTS, (d.slots || []).length)), seen = new Set();
    this.slots = Array.from({ length: n }, (_, i) => { const s = i !== 3 && d.slots?.[i]; if (!s || seen.has(s) || !this.skills.includes(s) || SKILLS[s].ult) return null; seen.add(s); return s; });
    for (const s of old) if (!this.slots.includes(s)) { const f = this.freeSlot(); if (f >= 0) this.slots[f] = s; }
    this.slots[3] = this.ult;
    this.newWeapons = new Set(d.newWeapons || []);
    // helmets, amulets, body armour and footwear: owned pieces and what is worn in each slot
    this.gearOwned = (d.gearOwned || []).filter((x) => itemOf(x) && GEAR[x]); // (itemOf registers a graded variant before GEAR[x] is asked)
    this.gear = { head: null, body: null, feet: null, back: null, shield: null }; // (round 33: no amulet slot) // round 22 (Roy): the black dragon wings are worn on the back; round 23: the shield is bought and worn on its own
    // round 23: a save from before the shield was gear carried each weapon's own shield: she keeps those (her sun-and-moon
    // shield, Poseidon's scallop, the round aspis), owned, and wears the one her weapon in hand had
    if (d.gear && !('shield' in d.gear)) { const own = [...new Set([...(d.weapons || []), d.weapon].map(shieldItemOf).filter(Boolean))]; for (const id of own) if (!this.gearOwned.includes(id)) this.gearOwned.push(id); d = { ...d, gear: { ...d.gear, shield: shieldItemOf(d.weapon) || null } }; }
    for (const k of Object.keys(this.gear)) { const id = d.gear?.[k]; if (id && GEAR[id]?.slot === k && this.gearOwned.includes(id)) this.gear[k] = id; }
    { const off = d.gear?.shield; if (off && isOffWeapon(off) && this.weapons.includes(off)) this.gear.shield = off; } // combat93: a second weapon in the off hand (fitHands checks the rule)
    this.newGear = new Set(d.newGear || []);
    // round 28: extra copies of the same item beyond the first (which lives in weapons / gearOwned), for the fusion NPC (fusion.js)
    this.spare = {};
    for (const [k, v] of Object.entries(d.spare || {})) if ((v | 0) > 0 && (this.weapons.includes(k) || this.gearOwned.includes(k))) this.spare[k] = v | 0;
    this.stowedShield = d.stowedShield && this.gearOwned.includes(d.stowedShield) ? d.stowedShield : null;
    this.amuletRefund = d.amuletRefund || 0; // (main.js tells her once)
    this.bag = {}; for (const [k, v] of Object.entries(d.bag || {})) if (['weapons', 'gear', 'use', 'items'].includes(k) && (v | 0) > 0) this.bag[k] = Math.min(6, v | 0); // Roy 29.10: the satchel rows bought per tab (satchel.js)
    this.fitHands();
    const st = this.stats;
    this.hp = d.hp != null ? Math.min(d.hp, st.maxHp) : st.maxHp; this.mp = d.mp != null ? Math.min(d.mp, st.maxMp) : st.maxMp;
    this.cds = {};
  }
  // round 33: the hands rule (spec 4.1, 4.2). A shield cannot be held beside a two-hander under level 100, nor beside a pair:
  // it is put away (stowedShield) and comes back by itself when a one-hander (or mastery) frees the left hand. Returns the
  // notes for the player (catalog.js EQUIP_TEXT keys)
  fitHands() {
    const notes = [], off = this.offWeapon();
    if (off && !this.offFits(off)) { this.gear.shield = null; notes.push('offStowed'); } // combat93: a second weapon the hands rule no longer allows goes back to the satchel
    if (this.offWeapon()) return notes;
    const ok = shieldAllowed(this.weapon, this.level, this.gear.shield); // (online jobs: the off hand's own kind, catalog.js)
    if (!ok && this.gear.shield) { this.stowedShield = this.gear.shield; this.gear.shield = null; notes.push('shieldStowed'); }
    else if (ok && !this.gear.shield && this.stowedShield) {
      if (this.gearOwned.includes(this.stowedShield) && this.canWear(this.stowedShield) && shieldAllowed(this.weapon, this.level, this.stowedShield)) { this.gear.shield = this.stowedShield; notes.push(CATS[catOf(this.weapon)]?.hands === 2 ? 'mastery' : 'shieldBack'); }
      this.stowedShield = null;
    }
    return notes;
  }
  // combat93 (Roy's combat spec 9: the level-70 grips): the off hand (gear.shield) may hold a real WEAPON item: a one-handed sword or
  // axe beside one (warrior), a dagger beside a dagger (rogue), from character level 70 (catalog.js offWeaponRule). Two items: the
  // same id in both hands needs two copies. offWeapon(): the weapon in the off hand, or null
  offWeapon() { const id = this.gear?.shield; return id && isOffWeapon(id) ? id : null; }
  offFits(id) { return !this.bare && this.weapon !== FISTS && this.weapons.includes(id) && offWeaponRule(this.weapon, id, this.level).ok && (id !== this.weapon || this.copies(id) >= 2) && this.canWield(id); }
  // put a weapon in the off hand (null: take it out). Returns true, or null with the reason in lastRefusal (catalog.js EQUIP_TEXT)
  equipOff(id) {
    this.lastRefusal = null;
    if (!id) { if (this.offWeapon()) { this.gear.shield = null; this.clamp(); } return true; }
    if (!this.weapons.includes(id)) return null;
    if (!this.canWield(id)) { this.lastRefusal = 'needLevel'; return null; }
    if (this.bare || this.weapon === FISTS) { this.lastRefusal = isOffWeapon(id) && catOf(id) === 'dagger' ? 'offDaggerMain' : 'offSwordMain'; return null; }
    const r = offWeaponRule(this.weapon, id, this.level); if (!r.ok) { this.lastRefusal = r.why; return null; }
    if (id === this.weapon && this.copies(id) < 2) { this.lastRefusal = 'offCopy'; return null; }
    if (this.gear.shield && !this.offWeapon()) this.stowedShield = null; // (the shield she wore goes back to the satchel)
    this.gear.shield = id; this.newWeapons.delete(id); this.clamp(); return true;
  }
  // take a weapon in hand (Player.equip): the hands rule follows. Returns the notes
  // body76 (Roy 10.11): the weapon in hand taken off, into the satchel: nothing in her hand, she fights with her fists (W below)
  unarm() { if (this.bare) return false; this.weapon = FISTS; this.bare = true; this.fitHands(); this.clamp?.(); return true; }
  get fists() { return this.weapon === FISTS; }
  setWeapon(id) { if (id !== this.weapon) this.bare = false; this.weapon = id; /* (bare: the fallback taken in hand again stays no weapon: entities.js equip at the start) */ this.newWeapons?.delete(id); const n = this.fitHands(); this.clamp?.(); return n; }
  // everything the worn equipment gives (catalog.js heroEquip), cached on what is worn: re-read the moment a piece changes (spec 9.4)
  get equip() {
    const G = this.gear, k = `${this.weapon}|${G.head}|${G.body}|${G.feet}|${G.back}|${G.shield}|${this.level}`;
    if (this._eqK !== k) { this._eqK = k; this._eq = heroEquip(this); this._wK = null; }
    return this._eq;
  }
  // what the worn gear adds (see GEAR in weapons.js for the units) and the short blessings of skills (skillbook.js)
  get bonus() {
    const b = { ...this.equip.bonus }; // (a shield the hands cannot hold adds nothing: heroEquip)
    for (const [k, v] of Object.entries(this.temp || {})) b[k] = (b[k] || 0) + v;
    return b;
  }
  // round 33: the pipeline's steps 5-8 (catalog.js): the worn pieces summed, the set packages (power and defense as a share of
  // the whole, attack speed and crit added), the weapon family's own static, the skills' blessings, then the caps
  get stats() {
    const b = this.bonus, eq = this.equip, P = eq.pkg, X = (STAT_LAYER && STAT_LAYER(this)) || NO_STAT, s0 = statsFor(this.level, X.job), s = CAMP_GROW ? campGrown(s0, this.level) : s0; // X: online stat points (step 4, before the caps); X.job: the active job, whose health and mana growth is its own (vitals.js; none: the neutral blend)
    return {
      maxHp: (s.maxHp + b.hp) * (1 + X.hp), maxMp: (s.maxMp + b.mp) * (1 + X.mp), power: ((X.power ?? s.power) + b.power) * (1 + P.power), guard: Math.min(CAPS.guard, (s.guard + b.guard) * (1 + P.defense) + X.guard), // (X.power: online JOBS, StatPower in place of the level's, js/online/balance.js statPower)
      // round 30: gear's percentages grow with item level and the ladder now runs to 300, so a stack of them is capped
      crit: Math.min(STAT_CAP.crit, b.crit + P.crit + (eq.famStatic.crit || 0) + X.crit), mpRegen: b.mpRegen, hpRegen: b.hpRegen, exp: b.exp, lifesteal: Math.min(STAT_CAP.lifesteal, b.lifesteal),
      speed: Math.min(CAPS.move, b.speed + X.speed), block: Math.min(CAPS.block, b.block), atkSpeed: Math.min(CAPS.atkSpeed, (b.atkSpeed || 0) + P.atkSpeed + X.atkSpeed), stance: eq.stance,
    };
  }
  get maxHp() { return this.stats.maxHp; } get maxMp() { return this.stats.maxMp; }
  // her move speed over her base speed from everything the stats sum (gear, blessings and, online, the SPD points), capped
  // (CAPS.move): 1 at base. The online fast-run pose reads "more than 1.3" (Roy 26.10); entities.js multiplies the same 1 + speed
  get speedRatio() { return 1 + (this.stats.speed || 0); }
  get expNext() { return this.level >= MAX_LEVEL ? 0 : expFor(this.level); }
  // the weapon as it is held (catalog.js effectiveWeapon): its style by the stance (mastery holds a two-hander like a sword or
  // spear), its damage by the grip (85% under mastery), its pace with every attack-speed contribution; cached
  get W() {
    const w = this.weapon === FISTS ? fistsWeapon() : WEAPONS[this.weapon] || forgedWeapon(this.weapon) || WEAPONS.village_spear, eq = this.equip, as = (eq.bonus.atkSpeed || 0) + eq.pkg.atkSpeed + ((this.temp || {}).atkSpeed || 0) + ((STAT_LAYER && STAT_LAYER(this)) || NO_STAT).atkSpeed; // (+ online DEX)
    const k = this._eqK + '|' + as;
    if (this._wK !== k || this._wBase !== w) { this._wK = k; this._wBase = w; this._W = effectiveWeapon(w, eq, { atkSpeed: as }); }
    return this._W;
  }
  // the first weapon of a bare V (the fallback spear, when the opening ends with no weapon bought: story.js morning)
  arm() { if (!this.bare || this.weapon === FISTS) return; /* (body76: one who took hers off stays bare) */ this.bare = false; if (!this.weapons.includes(this.weapon)) this.weapons.unshift(this.weapon); }
  toJSON() { return { kills: this.kills, level: this.level, exp: this.exp, weapon: this.weapon, weapons: this.weapons, bare: this.bare || undefined, items: this.items, skills: this.skills, slots: this.slots, ult: this.ult, ultsEarned: true, hp: Math.round(this.hp), mp: Math.round(this.mp), newWeapons: [...this.newWeapons], gear: this.gear, gearOwned: this.gearOwned, newGear: [...this.newGear], spare: this.spare, stowedShield: this.stowedShield || null, bag: this.bag || {}, legacyLevel: this.legacyLevel || undefined }; }
  // returns the number of levels gained
  gainExp(n) {
    if (this.level >= MAX_LEVEL) return 0;
    this.exp += Math.round(n); let up = 0;
    while (this.level < MAX_LEVEL && this.exp >= expFor(this.level)) { this.exp -= expFor(this.level); this.level++; up++; }
    if (this.level >= MAX_LEVEL) this.exp = 0;
    if (up) { this.hp = this.maxHp; this.mp = this.maxMp; }
    return up;
  }
  count(id) { return this.items[id] || 0; }
  addItem(id, n = 1) { if (CAMP_NOMANA && (isManaPotion(id) || isExpPotion(id))) [id, n] = campGive(id, n, this.level); this.items[id] = (this.items[id] || 0) + n; return this.items[id]; }
  takeItem(id, n = 1) { if ((this.items[id] || 0) < n) return false; this.items[id] -= n; if (this.items[id] <= 0) delete this.items[id]; return true; }
  addWeapon(id) { id = heroicOnly(id); if (isPairId(id)) { const h = halfOf(id); if (h) { const a = this.addWeapon(h); this.addWeapon(h); return a; } } /* combat93: a pair comes as its two halves (catalog.js) */ if (!forgedWeapon(id)) return false; if (this.weapons.includes(id)) return this.addSpare(id); this.weapons.push(id); this.newWeapons.add(id); if (this.bare && this.weapon !== FISTS) { this.bare = false; this.weapon = id; } /* (her first weapon is in her hand; body76: not after she took hers off) */ if (shieldItemOf(id) === 'shield_shell') this.addGear('shield_shell'); return true; } // round 23: Poseidon's trident still comes with his scallop shield; any other shield is bought (or is her own)
  // a second (third, ...) copy of an item already owned counts in spare[id]; returns 'spare' (truthy) so callers still announce it
  addSpare(id, n = 1) { this.spare[id] = (this.spare[id] | 0) + n; return 'spare'; }
  copies(id) { return this.weapons.includes(id) || this.gearOwned.includes(id) ? 1 + (this.spare[id] | 0) : 0; }
  isWorn(id) { return (id === this.weapon && !this.bare) || Object.values(this.gear).includes(id); }
  // gives up n copies (spares first, then the first copy; the caller checks copies(id) >= n and that a lone first copy is not in use)
  loseCopies(id, n) {
    const sp = this.spare[id] | 0, take = Math.min(sp, n);
    if (take) { this.spare[id] = sp - take; if (this.spare[id] <= 0) delete this.spare[id]; }
    if (n > take) { this.weapons = this.weapons.filter((x) => x !== id); this.gearOwned = this.gearOwned.filter((x) => x !== id); this.newWeapons.delete(id); this.newGear.delete(id); if (this.stowedShield === id) this.stowedShield = null; }
    if (this.offWeapon() === id && !this.offFits(id)) this.gear.shield = null; // combat93: the second copy in the off hand went with it
  }
  // the level her gates read (equip, buy, take a quest): her level, an older save's higher one (legacyLevel), and once the campaign's
  // story is over (campttk.js syncPower: H.storyDone) every gate (coordinator 05.12: "Unlocks after chapter 20"). Online: her level.
  get gateLevel() { return this.storyDone ? MAX_LEVEL : Math.max(this.level, this.legacyLevel | 0); }
  canWield(id) { const w = forgedWeapon(id); return !!w && (this.noLocks || itemLevel(w) <= this.gateLevel); } // item level = minimum level (weapons.js itemLevel), Normal / Epic / Legendary alike // noLocks: the MAX code (cheats.js)
  addGear(id) { id = heroicOnly(id); if (!itemOf(id) || !GEAR[id]) return false; if (this.gearOwned.includes(id)) return this.addSpare(id); this.gearOwned.push(id); this.newGear.add(id); return true; }
  canWear(id) { return !!GEAR[id] && (this.noLocks || itemLevel(GEAR[id]) <= this.gateLevel); }
  // put a piece on (or take it off with wear(null, slot)); returns the slot changed, or null with the reason in lastRefusal
  // (catalog.js EQUIP_TEXT: needLevel, noShieldTwo, noShieldPair)
  wear(id, slot) {
    this.lastRefusal = null;
    if (!id) { if (slot && slot in this.gear) { this.gear[slot] = null; if (slot === 'shield') this.stowedShield = null; this.clamp(); return slot; } return null; }
    if (!this.gearOwned.includes(id)) return null;
    if (!this.canWear(id)) { this.lastRefusal = 'needLevel'; return null; }
    if (GEAR[id].slot === 'shield' && this.gear.shield !== id && !shieldAllowed(this.weapon, this.level, id)) { this.lastRefusal = CATS[catOf(this.weapon)]?.hands === 'pair' ? 'noShieldPair' : 'noShieldTwo'; return null; }
    const k = GEAR[id].slot; this.gear[k] = this.gear[k] === id ? null : id; this.newGear.delete(id); this.clamp(); return k;
  }
  clamp() { this.hp = Math.min(this.hp, this.maxHp); this.mp = Math.min(this.mp, this.maxMp); }
  learn(id) {
    if (!SKILLS[id] || this.skills.includes(id)) return false;
    this.skills.push(id);
    if (SKILLS[id].ult) { if (!this.ult || (SKILLS[id].rank || 0) > (SKILLS[this.ult].rank || 0)) this.setUlt(id); return true; }
    const free = this.freeSlot(); if (free >= 0) this.slots[free] = id;
    return true;
  }
  // an empty regular place that sits on a key (round 23: the player may have moved a place's key away, keys.js); -1 when there is
  // none: round 30, the skill then waits off the bar until it gets a key of its own (main.js learnSkill finds it a free one)
  freeSlot() { for (let i = 0; i < this.slots.length; i++) if (isRegSlot(i) && !this.slots[i] && keys.keyOf('skill' + i)) return i; return -1; }
  // a place for a skill being bound to a new key: an empty one with no key, else a new one at the end
  newSlot() { for (let i = 0; i < this.slots.length; i++) if (isRegSlot(i) && !this.slots[i] && !keys.keyOf('skill' + i)) return i; this.slots.push(null); return this.slots.length - 1; }
  // swap the ultimate on F
  setUlt(id) { if (!SKILLS[id]?.ult) return; if (!this.skills.includes(id)) this.skills.push(id); this.ult = id; this.slots[3] = id; }
  assign(slot, id) {
    if (!isRegSlot(slot) || (id && (!this.skills.includes(id) || (SKILLS[id].ult && !SKILLS[id].campCP)))) return; // (a Divine Paths ultimate sits in a regular place)
    while (this.slots.length <= slot) this.slots.push(null);
    const prev = id ? this.slots.indexOf(id) : -1; if (prev >= 0) this.slots[prev] = this.slots[slot]; this.slots[slot] = id;
  }
}

// ------------------------------------------------------------------ the world's danger
// every named place sets the level of what prowls around it; between places the levels blend
const DANGER = {
  elaia: 1, temple: 2, heroes: 3, acheron: 4, athenai: 3, piraeus: 3, korinthos: 6, argos: 8, sparta: 12, olympia: 10, pylos: 11,
  thebai: 7, kirrha: 13, noreturn: 8, library: 15, delphoi: 14, omphalos: 14, larisa: 15, dion: 18, olympus: 21, dodona: 15,
  knossos: 12, labyrinth: 14, chania: 13, naxos: 8, mykonos: 9, samos: 13, thera: 14, rhodos: 16, hephaistia: 17, mytilene: 15,
  ithaca: 18, gorgon: 10, hesperides: 24, whirlpool: 16,
  iolkos: 12, pella: 19, kastoria: 17, kerkyra: 19, trikka: 16, naupaktos: 13, stymphalos: 9, epidauros: 6, gytheion: 13,
  chios: 15, kos: 14, zakros: 14,
};
// round 33: the region level now comes from the travel graph from Val's birthplace (monsterdb.js regionLevelAt), once it is built;
// this table stays the fallback (and half of the graph's own blend)
let REGION_HOOK = null, BASE_HOOK = null;
export function setRegionLevel(region, base) { REGION_HOOK = region; BASE_HOOK = base; }
export function regionLevel(x, z) {
  if (REGION_HOOK) return REGION_HOOK(x, z);
  let wsum = 0, lsum = 0;
  for (const [k, lv] of Object.entries(DANGER)) {
    const p = PLACES[k]; if (!p || p.x == null) continue;
    const d = Math.hypot(x - p.x, z - p.z) + 250, w = 1 / (d * d);
    wsum += w; lsum += w * lv;
  }
  return wsum ? lsum / wsum : 1;
}
// the story raises the stakes: every finished chapter lifts the weakest monsters anywhere to that chapter's level
// (progress.js CHAPTER_LEVEL), so the early lands keep up with V, while the far, dangerous places stay as deadly as they always were.
// Past the last chapter written the table runs on (stage 5 and 6 are the future chapters: far above what the story alone gives)
export const storyFloor = (stage = 0) => CHAPTER_LEVEL[Math.max(0, Math.min(CHAPTER_LEVEL.length - 1, stage | 0))];
export function monsterLevel(x, z, stage = 0, elite = false) {
  const base = BASE_HOOK ? BASE_HOOK(x, z, stage) : Math.max(regionLevel(x, z), storyFloor(stage)); // (round 33: the land's rise still shows above the story's floor)
  return Math.max(1, Math.min(MAX_LEVEL, Math.round(base + (elite ? 2 : 0))));
}
// every kill makes the next monster a little tougher (and worth a little more); pacing.js killGrowth (500 kills: x1.4 HP and EXP, x1.2 blows)
export const killGrowth = pacingKillGrowth;
// a monster's hit points, blows and experience at level lvl from its authored base (level 1). pacing.js monsterStats has the model:
// HP follows the level-matched weapon x power, blows follow the hero's own health, so the fight lasts as long at every level.
// boss: a named boss (authored for a hit that matters; no wild-monster toughening, its blow x pacing.js BOSS_DMG)
export function scaleMonster(base, lvl, night, elite, kills = 0, boss = false) {
  const S = monsterStats(base, lvl, { night, elite, boss, kills });
  return { hp: Math.round(S.hp), dmg: Math.round(S.dmg), exp: S.exp };
}
// round 28: a weapon far below the monster goes blunt. Items grow 7% a level (progress.js LVL_GROWTH) and so do monsters, so a weapon
// 3 levels (a grace) under the monster still works; past that every level the monster has on it takes 7% off every blow (skills ride
// the weapon, so they dull too), down to 25%. A Legendary is no longer excused: its grade is already in its damage.
export const WEAPON_GRACE = 3;
// round 30: the gap is counted on the ladder's own slope (progress.js ladderGap): past level 100 items grow 1.5% a level, not 7%,
// so a level-150 legendary still bites a level-170 monster (gap ~3.8 round-28 levels) instead of going blunt at once
// round 33 (spec 5.2): the one weapon-level adequacy multiplier (mlevels.js), told how much the weapon's own lower damage already
// takes off (its item level's place on the damage curve against the monster's), so an old weapon is never punished twice
// (the gap is counted on the ladder's own slope, progress.js ladderGap: past level 100 a level is a smaller step)
export const weaponEdge = (w, monLvl) => { const wl = Math.max(1, w?.attune || itemLevel(w) || 1), m = Math.max(1, monLvl || 1); if (m <= wl) return 1; return weaponLevelAdequacyMultiplier(1, 1 + ladderGap(wl, m), weaponDmgRef(wl) / weaponDmgRef(m)); };
// how hard a swing lands: weapon damage x level power x the combo's weight, maybe a critical
// (a skill passes its own base: skillBase below)
// dmgfont (Roy 19.11: purple "when it's the MAX DMG the character can do in that hit, should come out once in a while"): the roll
// is continuous (x .92-1.08), so its exact top never comes; top = the roll in the top TOP_BAND of that range (x >= 1.072), one hit
// in 20, crit or not (ui.js floatText: purple wins over a crit's red). Look only: the same two rolls, the same damage
export const TOP_BAND = .05;
export function swingDamage(hero, comboMul = 1, rnd = Math.random, critBonus = 0, base) {
  const w = hero.W, crit = rnd() < Math.max(CRIT_BASE, w.crit || 0) + (hero.stats.crit || 0) + critBonus;
  let mult = CRIT_FROM(w);
  const u = rnd(), dmg = (base ?? w.dmg) * hero.stats.power * comboMul * (crit ? mult : 1) * (.92 + u * .16);
  const out = { dmg: Math.max(1, Math.round(dmg)), crit };
  if (u >= 1 - TOP_BAND) out.top = true; // (only when set: the object is as before otherwise)
  return out;
}
// skills ride the weapon in her hand: its damage, its pace (a quick weapon's lighter blows count sqrt(speed) when it's
// faster than a sword, so a pair of daggers doesn't cast at a third of a maul's strength; slow ones lose nothing)
// and (round 28) a small extra for its grade on top of the damage the grade already gives: an epic's skills hit 6% harder than its
// blows alone would say, a legendary's 10%
export const SKILL_RARITY = { common: 1, rare: 1, epic: 1.06, legendary: 1.1 };
// round 33: a catalog weapon carries its sword-equal blow (w.skill, catalog.js register: its blow x its cadence over a
// sword's, the grip penalty included), so a pair's skills hit like its damage per second says, once, not twice
export const skillBase = (w) => (w?.skill ?? (w?.dmg || 10) * Math.sqrt(Math.max(1, w?.speed || 1))) * (SKILL_RARITY[w?.rarity] || 1);
// round 31: a crit roll on its own, for a skill's blow that isn't a swing (Riposte's returned blow): {crit, mult}
export function critRoll(hero, bonus = 0, rnd = Math.random) { const w = hero.W, crit = rnd() < Math.max(CRIT_BASE, w.crit || 0) + (hero.stats.crit || 0) + bonus; return { crit, mult: crit ? CRIT_FROM(w) : 1 }; }
function CRIT_FROM(w) { const c = (w.specials || []).find((s) => s.type === 'crit'); return c ? c.mult : 1.75; }

// ------------------------------------------------------------------ loot
export function lootFor(type, lvl, rnd = Math.random, elite = false, heroLvl) {
  const out = [];
  // Roy 1.11: ten tiers of each draught (potions.js): a kill leaves the one of its own level (levels 1-9: the first, as ever)
  if (rnd() < .14) out.push([potionFor('hp', lvl), 1]);
  if (rnd() < .07 && !CAMP_NOMANA) out.push([potionFor('mp', lvl), 1]); // (Roy 03.12: no mana potions in the campaign)
  // (round 33: the trophies moved into each species' own drop table, monsterdb.js dropsFor, so none drops twice)
  // a few drachmas from most of them, more from the strong ones
  if (rnd() < .6) out.push(['drachma', Math.max(1, Math.round((2 + lvl * 1.2) * (.6 + rnd() * .8) * (elite ? 3 : 1)))]);
  // round 28: now and then a weapon or a piece of gear near the monster's level, Normal grade (Epic only under item level 10, rarely),
  // never above the hero's level + 2; the odds live in drops.js
  for (const d of killDrops(lvl, rnd, elite, heroLvl)) out.push(d);
  return out;
}
export { WEAPONS, ITEMS, SKILLS, GEAR };
