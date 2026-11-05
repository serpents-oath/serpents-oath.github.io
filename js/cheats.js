// Cheat codes, typed in the pause menu (Codes): 10 = V moves ten times faster, 1 = every blow of hers kills,
// 20 = a click on the world map teleports her there, MAX = every weapon, every piece of gear and every skill, usable at
// any level, and V at level 300 (round 22, Roy; round 30: 300, and every weapon and piece of gear Heroic), UNDEAD = nothing brings her below 1 HP (round 20), CD = no skill or ultimate cooldowns (round 33), MAP = the whole world
// map uncovered (round 23, Roy; once, not a switch). Letters count in either case. Re-entering a code turns it
// off (MAX's things stay in the satchel; only the level locks come back). The active set lives in g.flags.cheats, so it
// rides along in the save like every other flag.
import * as T from './terrain.js';
import { t } from './i18n.js';
import { WEAPONS, GEAR, SKILLS, withGrade } from './weapons.js';
import { MAX_LEVEL } from './progress.js';
import { isOnline } from './mode.js';
import { runDrop, helpLines } from './admindrop.js'; // Roy 29.10: /drop and /? in the Codes field
import { isAdmin, staffRpc } from './online/staffrole.js'; // STAFF (Roy 31.10): online, an unlocked admin has every code (the server says yes to each)
// BETA ONLINE (Roy 26.10): no cheat codes online (Roy 31.10: but for an unlocked admin, onlineCode below). The pause menu does not offer Codes there (main.js), a code typed anyway
// is unknown, and no code is ever on (even one carried in a save). Online GM powers come later, through chat, and every
// one of them is checked on the server against the account's admin flag (server/supabase: admin_unlock, require_admin).
const ONLINE = isOnline();

const L = (he, en) => ({ he, en });
export const CODES = {
  10: { id: 'speed', name: L('מהירות פי 10', 'Speed x10') },
  1: { id: 'onehit', name: L('מכה אחת הורגת', 'One-hit kills') },
  20: { id: 'tp', name: L('שיגור במפה, וכל המפה גלויה', 'Map teleport, and the whole map revealed'), on: (g) => g.map?.revealAll?.() }, // round 30 (Roy): code 20 also uncovers the whole map
  MAX: { id: 'max', name: L('רמה 300, כל הנשקים והציוד בדרגה אגדית, וכל הסקילים', 'Level 300, every weapon and piece of gear Legendary, and every skill'), on: (g) => giveAll(g) },
  UNDEAD: { id: 'undead', name: L('בלתי ניתנת להריגה', 'Unkillable') },
  // round 33 (Roy): CD = no cooldowns. Every skill and every ultimate is ready again the moment it is cast; mana is still
  // paid (each code does one thing: code 1 doesn't heal her, UNDEAD doesn't fill her mana), so an empty mana bar still stops her
  CD: { id: 'nocd', name: L('בלי זמני המתנה לכישורים ולכוח העליון', 'No cooldowns on skills and ultimates') },
  // round 23 (Roy): "a code that shows me the whole map". Done at once and for good (the fog is saved), so it is not a
  // switch: it never shows as an active code and typing it again just says so again
  MAP: { id: 'map', once: true, name: L('כל המפה גלויה', 'The whole map revealed'), on: (g) => revealMap(g) },
};
function revealMap(g) {
  g.map?.revealAll?.();
  g.ui?.toast?.(t(CX.mapAll), 8000, 'note'); // under the pause menu it waits; it is still there when the menu closes
}
// MAX: the whole armoury into the satchel at once (no item-get parade), the skills into free slots, and V at level 300
// (round 22, Roy; round 30: 300, never above the game's own MAX_LEVEL) with full health and mana. The level stays when the
// code is turned off, like the things she got. Round 30 (Roy: "MAX should give every weapon only at Legendary"): each
// weapon and each piece of gear comes once, in its Heroic (legendary) grade, not in all three.
export const MAX_CHEAT_LEVEL = 300;
function giveAll(g) {
  const H = g.hero; if (!H) return;
  // round 33: Object.keys lists the catalog's identities (17 sets, the 48 standalone items, the two Chaos signatures) and the
  // story's keepsakes; the retired round 1-31 items are no longer enumerable. Each comes once, LEGENDARY, at its own level
  for (const id of Object.keys(WEAPONS)) H.addWeapon(withGrade(id, 2));
  for (const id of Object.keys(GEAR)) H.addGear(withGrade(id, 2));
  for (const id of Object.keys(SKILLS)) H.learn(id);
  g.vehicles?.giveAllMounts?.(); // round 30: every mount (the horse coats, the rooster, the four dragons)
  const top = Math.min(MAX_CHEAT_LEVEL, MAX_LEVEL);
  if (H.level < top) { H.level = top; H.exp = 0; g.ui?.levelUp?.(H.level); }
  const st = H.stats; H.hp = st.maxHp; H.mp = st.maxMp;
  g.quests?.refreshMarks?.(); // the grey ? marks turn yellow: every quest is in reach now
  g.syncHud?.(true);
}
export const CX = {
  codes: L('קודים', 'Codes'),
  enter: L('הקלידי קוד', 'Enter a code'),
  ok: L('אישור', 'OK'),
  none: L('אין קודים פעילים', 'No codes active'),
  on: (n, c) => L(`קוד ${c} הופעל: <b>${n.he}</b>`, `Code ${c} on: <b>${n.en}</b>`),
  off: (n, c) => L(`קוד ${c} כובה: <b>${n.he}</b>`, `Code ${c} off: <b>${n.en}</b>`),
  unknown: L('קוד לא מוכר', 'Code unknown'),
  tpHint: L('שיגור פעיל: לחצי על כל נקודה במפה כדי להשתגר אליה. לחיצה על עיר מביאה לכיכר שלה', 'Teleport is on: click any point on the map to go there. A click on a town takes you to its square', 'Teletransporte activo: haz clic en cualquier punto del mapa para ir allí. Un clic en una ciudad te lleva a su plaza'),
  noTpRealm: L('השיגור לא עובד כאן. צאי קודם החוצה.', "Teleport doesn't work here. Step outside first."),
  noTpFight: L('אי אפשר להשתגר באמצע קרב של הסיפור.', "Can't teleport out of a story fight."),
  mapAll: L('<b>כל המפה גלויה.</b> פתחי אותה עם M.', '<b>The whole map is revealed.</b> Open it with M.'),
};
export const SPEED_K = 10;
// STAFF (Roy 31.10, "the admin needs permissions for all the codes"): online, a code is on only for an unlocked admin (the
// server's answer, js/online/staffrole.js); a code carried in anyone else's save does nothing
export const cheatOn = (g, id) => (!ONLINE || isAdmin()) && !!g.flags?.cheats?.[id];
export const activeCheats = (g) => Object.entries(CODES).filter(([, c]) => cheatOn(g, c.id)).map(([code, c]) => ({ code, id: c.id, name: c.name }));

// toggles the code's cheat; returns {known, on, name, code}; a line that starts with "/" is a command (Roy 29.10, admindrop.js):
// "/?" lists the codes and the commands, "/drop <name> [count]" drops any item at her feet; it returns {known, once, msg, bad}
export function enterCode(g, raw) {
  if (!ONLINE && /^\s*\//.test(String(raw))) return command(g, String(raw).trim());
  if (ONLINE) return onlineCode(g, raw);
  const code = String(raw).trim().toUpperCase(), c = CODES[code];
  if (!c) return { known: false };
  return toggle(g, c, code);
}
function toggle(g, c, code) {
  if (c.once) { c.on?.(g); g.autosave?.(); return { known: true, on: true, once: true, name: c.name, code }; }
  const all = g.flags.cheats ||= {};
  if (all[c.id]) delete all[c.id]; else { all[c.id] = 1; c.on?.(g); }
  if (!Object.keys(all).length) delete g.flags.cheats;
  g.autosave?.();
  return { known: true, on: cheatOn(g, c.id), name: c.name, code };
}
// online (STAFF, Roy 31.10): only for an unlocked admin, and only once the server said yes (rpc admin_code: it checks the admin
// again, logs the code and sets MAX's level 300 itself). A promise of the same answer as offline (ui.js codesPanel waits)
export const CODE_NET = { denied: L('רק אדמין שפתח את מצב האדמין יכול להשתמש בקודים.', 'Only an unlocked admin can use codes.'), net: L('אין חיבור לשרת, אז הקוד לא הופעל.', 'No connection to the server, so the code was not used.') };
function onlineCode(g, raw) {
  const code = String(raw).trim().toUpperCase(), c = CODES[code];
  if (!isAdmin() || /^\//.test(code) || !c) return { known: false };
  return staffRpc('admin_code', { p_id: g.onlineChar?.id ?? null, p_code: code })
    .then((r) => (r?.ok ? toggle(g, c, code) : { known: true, once: true, bad: true, msg: CODE_NET.denied }))
    .catch((e) => ({ known: true, once: true, bad: true, msg: e?.code === 'NOT_ADMIN' ? CODE_NET.denied : CODE_NET.net }));
}

function command(g, line) {
  const m = /^\/(\S*)\s*([\s\S]*)$/.exec(line), cmd = (m?.[1] || '').toLowerCase(), args = m?.[2] || '';
  const html = (lines) => lines.map((l) => `<div dir="auto">${l.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch])}</div>`).join('');
  if (cmd === '?' || cmd === 'help') return { known: true, once: true, quiet: true, msg: html(helpLines({ codes: Object.entries(CODES).map(([code, c]) => ({ code, name: c.name })) })) };
  if (cmd === 'drop') { const r = runDrop(g, args); return { known: true, once: true, bad: !!r.bad, msg: html(r.lines), drop: r }; }
  return { known: false };
}

// every frame: V's speed follows the cheat, and the land streams harder so it keeps up with her
export function cheatTick(g) {
  const p = g.player; if (!p) return;
  p.undead = cheatOn(g, 'undead');
  if (g.hero) g.hero.noLocks = cheatOn(g, 'max');
  if (g.hero?.cds && cheatOn(g, 'nocd')) { const C = g.hero.cds; for (const k in C) if (C[k] > 0) C[k] = 0; g.hero.gcd = 0; } // code CD (and the skill gate, Roy 05.11)
  p.baseSpeed ??= p.speed;
  const k = g.cheatSpeed = cheatOn(g, 'speed') ? SPEED_K : 1;
  p.speed = p.baseSpeed * k;
  if (k > 1 && !g.world.realm) { g.world.chunks.update(p.pos.x, p.pos.z, 12); g.world.updateFeatures(p.pos.x, p.pos.z); }
}

// solid ground for a map click: the point itself, else the nearest dry land (or dock deck) in widening rings
const dry = (x, z) => {
  if (Math.abs(x) > T.HALF - 80 || Math.abs(z) > T.HALF - 80) return false;
  if (T.deckAt(x, z) != null) return true;
  const h = T.heightAt(x, z), w = T.waterAt(x, z, h, T.lastCoast);
  return w == null || w - h < .5;
};
export function landNear(x, z) {
  const m = T.HALF - 90; x = Math.max(-m, Math.min(m, x)); z = Math.max(-m, Math.min(m, z));
  if (dry(x, z)) return { x, z };
  for (let r = 4; r < 3000; r += Math.max(4, r * .08)) {
    const n = Math.min(72, Math.ceil(Math.PI * 2 * r / 6));
    let best = null, bd = Infinity;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if (dry(px, pz)) { const d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = { x: px, z: pz }; } }
    }
    // step a little further inland so she doesn't stand in the surf
    if (best) { const a = Math.atan2(best.x - x, best.z - z), ix = best.x + Math.sin(a) * 3, iz = best.z + Math.cos(a) * 3; return dry(ix, iz) ? { x: ix, z: iz } : best; }
  }
  return { x, z };
}

// Roy 3.11 ("TELEPORT: for now make the teleport go to the town itself"): a point in or by a town (or a click on its sign)
// stands for the town: the middle of its square, which every town keeps open (poi.js 'plaza-centre'). null elsewhere.
export function townSpot(g, x, z) {
  let best = null, bd = Infinity;
  for (const S of g.poiTowns || []) {
    if (S.cx == null) continue;
    const d = Math.hypot(x - S.cx, z - S.cz), r = Math.max(S.Rw || 0, S.r || 0, 40) + 12;
    if (d < r && d < bd) { bd = d; best = S; }
  }
  return best ? { x: best.cx, z: best.cz, id: best.id } : null;
}
// a click on the open world map (only while code 20 is on, or a staff member's /tp map mode); o.town: a click in a town
// lands on its square (map clicks only; /tp x z, a summon and a go-to keep their exact spot)
export async function mapTeleport(g, x, z, closeMap, o = {}) {
  const toast = (o) => g.ui.toast(t(o), 3000);
  if (g.world.realm) { toast(CX.noTpRealm); return; }
  if (g.storyFight) { toast(CX.noTpFight); return; }
  const s = (o.town && townSpot(g, x, z)) || landNear(x, z);
  closeMap?.();
  g.cutscene = true;
  await g.fade(1, .25);
  await g.teleport(s.x, s.z);
  const p = g.player; g.world.resolve(p.pos, p.radius); p.snapGround();
  g.map?.reveal(p.pos.x, p.pos.z); g.map?.refresh();
  g.cutscene = false; g.fade(0, .5); g.autosave?.();
}
