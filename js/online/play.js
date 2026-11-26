// BETA ONLINE: entering the world with an online character, and leaving it (Phase C's "Enter world"; the online game
// itself grows in the next phases).
// What is in place now:
//   * the character is read from the server (its row and its skills, character_skills) and becomes the save the game
//     starts from: its level, EXP, HP, MP and drachmas are the server's; its world (where it stands, what it carries and
//     wears, its quests, its map) is the last world it saved; a new character starts in a hamlet near Elaia with no skills
//     but the basic attack (START, appearance.js)
//     (Roy 26.10 16:08: online characters do not play the main story; the story's state is set past the prologue and the
//     story itself never runs);
//   * its rig is its own (heroes.js: the body, hair and skin chosen, the gear put on by the game's own code);
//   * the hour is the shared world clock's (worldclock.js), kept in step while it plays;
//   * every save of the game goes to the server (save_character_world, with the rev it read: a second window playing the
//     same character is told, and stops saving, rather than overwriting; a save whose answer was lost is told from another window's
//     by the row itself, see send);
//   * leaving (Back to title) saves at once and paints the character's full-body picture again with what it wears now
//     (Roy 26.10 18:08: the Hall of Fame shows it as it is today); closing the window saves as it goes (keepalive).
//   * levels, EXP, time played and drachmas reach the server through progress.js (report_progress, which checks them;
//     Phase E).
// Not yet (later phases): HP and Mana are not saved from play (the world save strips them; the row keeps the values the
// character was made with), skill ranks and points (Phase F).
import { WEAPON_ITEM, OUTFIT_DRESS, OUTFIT_ITEM, LEGACY_OUTFIT_ITEM, START, safeAppearance } from './appearance.js';
import { registerStarterAxe } from './axe.js';
import { registerHallSets } from './hallwares.js'; // (Roy 25.11: the clothiers' two sets must be known before the hero is read, see onlineSave)
import { heroOf, makeHero } from './heroes.js';
import { uploadPortrait } from './portrait.js';
import { errorText } from './messages.js';

export const ONLINE_STORY = { ch: 'ch1', done: ['p_night', 'p_shop'] }; // past the prologue: the story's own scenes never start

// the character's row and skills from the server
export async function fetchCharacter(client, id) {
  const q = encodeURIComponent(id);
  const [rows, skills] = await Promise.all([
    client.select(`characters?select=id,name,level,exp,hp,mp,drachma,appearance,world,rev&id=eq.${q}`),
    client.select(`character_skills?select=skill_id,rank&character_id=eq.${q}&order=acquired_at.asc`),
  ]);
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) throw Object.assign(new Error('NOT_FOUND'), { code: 'NOT_FOUND' });
  return { row, skills: Array.isArray(skills) ? skills : [] };
}

// the save the game starts from (main.js startGame): the last world, under the server's numbers
export function onlineSave(row, skills, { hour, keys, howSeen, wh } = {}) {
  registerStarterAxe();
  // Roy 25.11 ("I bought clothes in ONLINE, put them on, and when I left they were simply deleted"): the rogue's and the mage's
  // clothiers sell two sets that exist online only (hallwares.js: set_cutpurse_*, set_acolyte_*). They were registered when the
  // halls' shops are installed (jobshops.js installJobShops, from main.js startGame AFTER the hero is built), and the Hero drops
  // every piece it does not know as it reads a save (rpg.js: gearOwned filtered by itemOf): a bought piece was gone on the next
  // entry, worn or not, and the next save wrote the world back without it. Registered here, before the save is made
  registerHallSets();
  const a = safeAppearance(row.appearance), w = row.world && typeof row.world === 'object' ? row.world : {}, wh0 = w.hero || {};
  const ids = skills.map((s) => s.skill_id).filter(Boolean);
  if (w.flags?.tutDash && !ids.includes('charge')) ids.push('charge'); // the tutorial's Dash (tutorial.js), kept in the world save
  const weapon = wh0.weapon || WEAPON_ITEM[a.weapon];
  const outfit = OUTFIT_ITEM[OUTFIT_DRESS[a.outfit]];
  // Roy 27.10 (#5): "if I chose BATTLE DRESS, there's no reason for the other option to also be in my INVENTORY": the outfit
  // chosen at creation is the only one she owns (the campaign's rule that hands both dresses over, main.js ownDresses, is off
  // online); a world saved before this keeps the chosen one and loses the other (worn: the chosen one goes on in its place)
  // (Roy 29.10: the battle dress is no creation outfit any more: a world that holds it gets the chosen one in its place)
  // dress181 (Roy 15.11: "a black dress in my INVENTORY that I can do nothing with except wear it"): the creation outfits are
  // ordinary clothes now (sold, thrown, traded, banked: dispose.js plainOutfit), so the chosen one is handed over once, with a
  // new world, and never given back on a later load (a sold or traded one stays gone; another outfit got in a trade stays hers).
  // Only the old battle dress is still swapped for the chosen outfit
  const other = Object.keys(LEGACY_OUTFIT_ITEM).filter((x) => x !== outfit);
  const had = (wh0.gearOwned || []).some((x) => other.includes(x));
  const owned = (wh0.gearOwned || [outfit]).filter((x) => !other.includes(x));
  if (had && !owned.includes(outfit)) owned.unshift(outfit);
  const gear0 = wh0.gear ? { ...wh0.gear } : null; if (gear0 && other.includes(gear0.body)) gear0.body = outfit;
  const spare0 = wh0.spare ? Object.fromEntries(Object.entries(wh0.spare).filter(([k]) => !other.includes(k))) : wh0.spare;
  const hero = {
    ...wh0,
    level: row.level, exp: row.exp, hp: row.hp, mp: row.mp, skills: ids, ultsEarned: true,
    weapon, weapons: wh0.weapons?.length ? wh0.weapons : [weapon],
    gear: gear0 || { body: outfit, head: null, feet: null, back: null, shield: null },
    gearOwned: owned, spare: spare0,
    slots: wh0.slots || [ids[0] || null, ids[1] || null, ids[2] || null, null, null, null], // (place 3 is the ultimate's)
    items: { ...(wh0.items || {}), drachma: Number(row.drachma) || 0 },
  };
  const sv = { ...w, v: 2, wh: wh ?? w.wh, hero, story: ONLINE_STORY, online: true, keys, howSeen: howSeen ?? w.howSeen };
  if (hour != null) sv.hour = hour;
  delete sv.lang; delete sv.pt; delete sv.sum;
  return sv;
}

// where a new online character first stands (Roy 26.10 18:21: a small neutral village near Elaia, not Elaia itself): the
// spawn is START (appearance.js), resolved here once the world is laid out (main.js startGame, before the land streams in).
// The hamlet poi.js lays out for it just outside Elaia (Roy 27.10: "next to Elaia"; startHamlet), else the hamlet nearest Elaia (poi.js planHamlets; the world is the same for everyone, so it is always the same hamlet): she
// stands on the road beside it, facing its houses. With no hamlet that near: the road point START.fallback metres out of
// Elaia. It is also where a fall wakes a new character until a later phase gives the village its own place.
export function onlineSpawn(g, T, o = {}) {
  // Roy 05.11 (starting-island-brief.md): with the starting island on, a new character wakes outside the village copied onto
  // the island (online/startisle: spawnOf), facing its houses; the old hamlet by Elaia is not laid out any more
  const SI = g.startIsle;
  // o.mainland: the old start beside Elaia even so (not laid out, poi.js g.poiOldStart): the anchor of the world's level curve
  if (SI?.on && START.at === 'hamlet' && !o.mainland) { const H = (g.poiHamlets || []).find((h) => h.start && h.isle) || null, sp = SI.spawn(); return { x: sp.x, z: sp.z, facing: sp.facing, hamlet: H?.id || null, fromTown: null, isle: true }; }
  const town = T.PLACES[START.near];
  let H = null, hd = Infinity;
  if (START.at === 'hamlet') H = SI?.on ? (g.poiOldStart ? { id: 'hamletStart', cx: g.poiOldStart.x, cz: g.poiOldStart.z } : null) : (g.poiHamlets || []).find((h) => h.start) || null; // (Roy 27.10: the one laid out just outside Elaia for the online start, poi.js startHamlet)
  if (START.at === 'hamlet' && !H) for (const h of g.poiHamlets || []) { const d = Math.hypot(h.cx - town.x, h.cz - town.z); if (d < hd && d <= START.within) { hd = d; H = h; } }
  const target = H ? { x: H.cx, z: H.cz } : null;
  let best = null, bd = Infinity;
  // (phase 6: never on a hall's spur road, nor where one leaves the main road: a spur starts on a main road's point)
  const spurs = (T.roads || []).filter((r) => r.spur).flatMap((r) => r.pts), offSpur = (x, z) => !spurs.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 6);
  for (const r of T.roads || []) if (!r.spur) for (const [x, z] of r.pts) {
    if (!offSpur(x, z)) continue;
    const d = target ? Math.hypot(x - target.x, z - target.z) : Math.abs(Math.hypot(x - town.x, z - town.z) - START.fallback);
    if (d < bd) { bd = d; best = { x, z }; }
  }
  const at = best || target || { x: town.x + START.fallback, z: town.z };
  const look = target || town; // facing the hamlet (or Elaia)
  return { x: at.x, z: at.z, facing: Math.atan2(look.x - at.x, look.z - at.z), hamlet: H?.id || null, fromTown: Math.round(Math.hypot(at.x - town.x, at.z - town.z)) };
}

// the rig the player's Player is built with (entities.js: g.heroRig)
export const heroRigOf = (row) => () => makeHero(row.appearance, { weapon: false });

// saving to the server: g.onlineSave(record) from main.js autosave; leave() at Back to title; keepalive as the page goes.
// t: { toast(text), lang() }. Returns the hooks.
export function onlineSession(g, client, row, { toast, lang, clock } = {}) {
  let rev = row.rev | 0, last = null, pending = null, stale = false, lastAt = 0, timer = null, held = false, heldDirty = false;
  const MIN_GAP = 15000; // at most one save every 15 s (the game saves often: every discovery, every quest step)
  // (Roy 07.11, audit F-13-01) A save whose answer is lost (timeout, network drop) may still have been committed: the server's rev
  // moved on, ours did not, and the next save would be refused as STALE_REV for good. Each world save therefore carries a
  // small tag (saveTag; the server keeps unknown keys of the world as sent); the tags sent since the last answer we saw are
  // kept in `tags`. Before the next save, and when a save is refused as STALE_REV with tags outstanding, the row is read once:
  // its rev is ours (nothing was committed), or it is our rev + 1 and its world carries one of our tags (our own save went
  // through: adopt its rev), or else another window really saved (the latch below, as before).
  let tags = [];
  const tagId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const ambiguous = (e) => e?.code === 'TIMEOUT' || e?.code === 'NETWORK';
  async function reconcile() { // -> 'same' (nothing committed), 'ours' (adopted), 'other' (another writer); throws when the row cannot be read
    const rows = await client.select(`characters?select=rev,world&id=eq.${encodeURIComponent(row.id)}`);
    const r = Array.isArray(rows) ? rows[0] : null;
    if (!r || !Number.isInteger(r.rev)) throw Object.assign(new Error('NOT_FOUND'), { code: 'NOT_FOUND' });
    if (r.rev === rev) return 'same';
    if (r.rev === rev + 1 && tags.includes(r.world?.saveTag)) { rev = r.rev; tags = []; return 'ours'; }
    return 'other';
  }
  const latch = (e) => { stale = true; toast?.(errorText(e, lang?.())); };
  async function attempt(rec) {
    const tag = tagId(); tags.push(tag);
    rev = await client.rpc('save_character_world', { p_id: row.id, p_world: { ...rec, saveTag: tag }, p_rev: rev }); tags = []; lastAt = Date.now();
  }
  async function send(rec, force = false) {
    if (stale) return;
    if (held && !force) { heldDirty = true; return; } // (a trade waits on the server with the rev of the last save: trade.js freeze)
    try {
      if (tags.length && await reconcile() === 'other') return latch({ code: 'STALE_REV' });
      await attempt(rec);
    } catch (e) {
      if (e?.code === 'STALE_REV' && tags.length) { // (an earlier save of ours may have landed after the read, or the read failed)
        try { if (await reconcile() === 'other') return latch(e); await attempt(rec); }
        catch (e2) { if (e2?.code === 'STALE_REV') latch(e2); else console.warn('online save', e2?.code || e2); }
      } else if (e?.code === 'STALE_REV') latch(e);
      else console.warn('online save', ambiguous(e) ? 'unsure' : '', e?.code || e);
    }
  }
  function save(rec, { now = false } = {}) {
    last = rec;
    if (stale) return Promise.resolve();
    if (held) { heldDirty = true; return Promise.resolve(); }
    const wait = now ? 0 : Math.max(0, MIN_GAP - (Date.now() - lastAt));
    clearTimeout(timer);
    return new Promise((res) => {
      timer = setTimeout(() => { pending = (pending || Promise.resolve()).then(() => send(last)).finally(res); }, wait);
    });
  }
  // the shared world clock, kept in step: the sky follows it (unless a scene holds the hour, or she is in a realm of its own),
  // first as soon as she stands in the world (the land can take a while to load after the hour was read), then every 20 s
  let synced = 0;
  const tick = setInterval(() => {
    const sky = g.world?.sky; if (!clock || !sky || sky.frozen || g.world.realm || g.state !== 'play') return;
    if (synced && Date.now() - synced < 20000) return;
    sky.hour = clock.hour(); synced = Date.now();
  }, 1000);
  // as the window closes: one last save, sent so it outlives the page (no picture: that waits for the next proper leave)
  const onHide = () => { if (!last || stale || !g.hero) return; try { client.rpc('save_character_world', { p_id: row.id, p_world: g.onlineRecord?.() || last, p_rev: rev }, { keepalive: true }).catch(() => {}); } catch { /* */ } };
  addEventListener('pagehide', onHide);
  return {
    save, clock, // (clock: the shared world clock, online/shared.js reads it for the weather and the monster spots)
    get stale() { return stale; },
    // Phase E: rpc/allocate_stats checks the same rev (it does not move it), so stats.js sends the one the saves last got back
    get rev() { return rev; },
    // a trade (trade.js, Roy 29.10): freeze(rec) saves now and then holds every save, so the server's trade_confirm can check
    // that the saved world it moves items in is the one this page last sent (the rev it gives back); thaw(newRev) takes the
    // rev the trade left the row at (the server moved it on when it moved the items) and saves what waited. The window
    // closing still saves (keepalive): the server then calls the trade off rather than move items from an older world
    get held() { return held; },
    async freeze(rec) {
      held = true; clearTimeout(timer); if (rec) last = rec;
      if (pending) await pending.catch(() => {});
      if (last && !stale) await send(last, true);
      return rev;
    },
    thaw(newRev) {
      if (Number.isInteger(newRev) && newRev >= rev) rev = newRev;
      const was = held; held = false;
      if (was && last && !stale) return save(g.onlineRecord?.() || last, { now: true });
      return Promise.resolve();
    },
    // Back to title: save now, then paint and store the character's full-body picture with what it wears and holds now
    async leave(rec) {
      if (rec) last = rec;
      clearTimeout(timer);
      if (last && !stale) await send(last);
      removeEventListener('pagehide', onHide); clearInterval(tick);
      try { await uploadPortrait(client, row.id, { appearance: row.appearance, gear: g.hero?.gear, weapon: g.hero?.weapon }); }
      catch (e) { console.warn('portrait', e?.code || e); }
    },
  };
}
export { heroOf };
