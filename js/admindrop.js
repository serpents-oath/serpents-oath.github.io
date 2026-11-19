// Roy 29.10: "I want, in my admin code list, an option to drop any item I want by name ... The command can look like /drop,
// and then say I want this potion: /drop exp potion". One command, two places:
//   campaign: the pause menu's Codes field (cheats.js enterCode: a line that starts with "/"), open to the player like every code
//   online:   the chat (online/layer.js installs installAdminChat), for an account with admin unlocked only: the server says so
//             (rpc is_admin: the character played now is one whose role Roy set to admin in the database, public.characters.role,
//             20261113120000_character_roles.sql). gmcmds (Roy 19.11: "if you are ADMIN you should not have to do it every time
//             you enter the server: it is kept forever"): an ADMIN character is admin as soon as it is played, no code
//             (20261224100000_gm_admin_events.sql); "/admin" (with or without a code) says so, "/admin off" leaves it on
// Syntax:  /drop [count] <name> [count] [normal|epic|legendary] [@level]
//   name   an item's English or Hebrew name, or its id, in any case; a part of it is enough when only one thing fits
//          ("/drop exp potion", "/drop שיקוי ניסיון", "/drop potion_hp", "/drop argive sword"); when several fit
//          equally well, up to DROP.suggest of them are listed and nothing drops
//   count  a number before or after the name ("/drop 5 exp potion" = "/drop exp potion 5"); items stack (at most DROP.items),
//          weapons and gear come as that many copies (at most DROP.pieces), a mount once
//   grade  a weapon's or a piece of gear's rarity: normal (default), epic, legendary (Hebrew: רגיל / אפי / אגדי)
//   @level a catalog weapon's or piece's item level ("@60", also "lvl 60", "רמה 60"), inside its own level window (made to
//          fit: the answer says the level it came at); without it, the piece's own first level
// Where it goes: on the ground at her feet as an ordinary pick-up (toss.js g.tossLoot; online netloot.js makes it a shared
// drop everyone near sees), which comes to her the moment she is near; when nothing can lie there (no world, a scene) it
// goes into the satchel instead, and the answer says which. A mount goes to her stable (mounts never lie on the ground).
// "/?" lists the codes and the commands.
import { WEAPONS, GEAR, ITEMS, itemOf, withGrade } from './weapons.js';
import { MOUNTS } from './mounts.js';
import { parseId, makeId } from './catalog.js';
import { L } from './text.js';
import { t, LANG } from './i18n.js';
import { isStaff, refreshStaffRole } from './online/staffrole.js'; // STAFF (Roy 31.10): who sees the staff's commands

// a command or a code inside a Hebrew line: a left-to-right embedding (U+202A .. U+202C, with a left-to-right mark at each end),
// so "/drop" reads as typed and not as "drop/"
const C = (s) => `\u202A\u200E${s}\u200E\u202C`;
// and a Hebrew line starts with a right-to-left mark, so a line that opens with a command still reads right to left (dir=auto)
const rtl = (line) => (LANG === 'he' && /[\u0590-\u05FF]/.test(line) && !/^\u200F/.test(line) ? '\u200F' + line : line);
export const DROP = { items: 999, coins: 1000000, pieces: 20, suggest: 8, adminTtl: 60000 };
export const DROP_TEXT = {
  usage: L(`${C('/drop [כמות] שם [כמות] [רגיל|אפי|אגדי] [@רמה]')}   למשל: ${C('/drop exp potion 5')}`, '/drop [count] name [count] [normal|epic|legendary] [@level]   e.g. /drop exp potion 5'),
  none: (q) => L(`אין חפץ בשם "${q}".`, `No item called "${q}".`),
  which: (q, n) => L(`"${q}" מתאים ל-${n} חפצים. איזה מהם?`, `"${q}" fits ${n} items. Which one?`),
  more: (n) => L(`ועוד ${n}…`, `and ${n} more…`),
  dropped: (x) => L(`הופל לרגלייך: ${x}`, `Dropped at your feet: ${x}`),
  satchel: (x) => L(`אי אפשר להפיל כאן, אז נכנס לתיק: ${x}`, `Nothing can lie here, so it went into your satchel: ${x}`),
  stable: (x) => L(`נכנס לאורווה: ${x}`, `Into your stable: ${x}`),
  levelAt: (n) => L(`(רמת חפץ ${n})`, `(item level ${n})`),
  admin: L('הפקודה הזאת לאדמין בלבד: לדמות שהתפקיד שלה בבסיס הנתונים הוא אדמין.', 'That command is for admins only: a character whose role in the database is admin.'),
  adminNet: L('אין חיבור לשרת, אז אי אפשר לבדוק הרשאת אדמין.', 'No connection to the server, so admin cannot be checked.'),
  adminOk: L(`מצב אדמין פתוח. ${C('/?')} מציג את הפקודות.`, 'Admin unlocked. /? lists the commands.'),
  adminAlready: L('מצב אדמין כבר פתוח.', 'Admin is already unlocked.'),
  adminWrong: (n) => L(`קוד שגוי. נותרו ${n} ניסיונות.`, `Wrong code. ${n} tries left.`),
  adminWait: (s) => L(`יותר מדי ניסיונות. אפשר לנסות שוב בעוד ${Math.ceil(s / 60)} דקות.`, `Too many tries. Try again in ${Math.ceil(s / 60)} min.`),
  adminOff: L('מצב אדמין נסגר.', 'Admin locked again.'),
  // Roy 31.10: who may unlock admin is set in the database only: the character's role (public.characters.role: normal | gm | admin)
  adminNotAllowed: L('הדמות הזאת לא מורשה לפתוח מצב אדמין. התפקיד של כל דמות (רגיל / GM / אדמין) נקבע רק בבסיס הנתונים.', 'This character may not unlock admin. Each character\'s role (normal / GM / admin) is set in the database only.'),
  adminUsage: L(`${C('/admin')} קוד   (או ${C('/admin off')})`, '/admin code   (or /admin off)'),
  // gmcmds (Roy 19.11): admin is the character's role in the database, on whenever it is played; no code to type
  adminAlways: L(`מצב אדמין פעיל תמיד בדמות הזאת (התפקיד שלה בבסיס הנתונים), בלי קוד. ${C('/cmd')} מציג את הפקודות.`, 'Admin is always on for this character (its role in the database), no code needed. /cmd lists the commands.'),
  adminStays: L('מצב אדמין נשאר פעיל: זה התפקיד של הדמות בבסיס הנתונים, ורק שם אפשר לשנות אותו.', 'Admin stays on: it is this character\'s role in the database, and only changed there.'),
  helpHead: L('פקודות:', 'Commands:'),
  helpDrop: L(`${C('/drop')} שם [כמות]: מפיל כל חפץ לרגלייך. נשק: ${C('/drop')} שם [אפי|אגדי] [@רמה]`, '/drop name [count]: drops any item at your feet. Weapons: /drop name [epic|legendary] [@level]'),
  helpHelp: L(`${C('/?')}: הרשימה הזאת`, '/?: this list'),
  helpCodes: L('קודים (בשדה הזה):', 'Codes (in this field):'),
  helpW: L(`${C('/w')} שם הודעה: לחישה · ${C('/r')} הודעה: תשובה ללחישה האחרונה`, '/w name message: whisper · /r message: answer the last whisper'),
  helpAdmin: L(`${C('/admin')}: האם מצב אדמין פעיל (דמות אדמין: תמיד, בלי קוד; נבדק בשרת)`, '/admin: is admin on (an ADMIN character: always, no code; checked on the server)'),
  adminTag: L('(אדמין)', '(admin)'),
  // the anticheat (GMs): /unban, /bans, /flags. Who is a GM is set in the database only (SQL: admin_gm_add), never in the game.
  unbanUsage: L(`${C('/unban')} שם   (שם דמות או שם משתמש)`, '/unban name   (a character\'s name or a username)'),
  unbanned: (n) => L(`ההרחקה של "${n}" הוסרה.`, `"${n}" is no longer banned.`),
  notBanned: (n) => L(`"${n}" לא מורחק כרגע.`, `"${n}" is not banned right now.`),
  noBans: L('אין מורחקים כרגע.', 'No one is banned right now.'),
  noPlayer: L('אין שחקן בשם הזה.', 'There is no player by that name.'),
  helpAc: L(`${C('/flags')} [low|medium|high] · ${C('/bans')} · ${C('/unban')} שם`, '/flags [low|medium|high] · /bans · /unban name'),
};

// ------------------------------------------------------------------ the names
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[֑-ׇ̀-ͯ]/g, '').replace(/[׳״'"`’‘]/g, '')
  .replace(/[_\-–—.,:;!?()[\]/\\]+/g, ' ').replace(/\s+/g, ' ').trim();
const flat = (s) => s.replace(/ /g, '');
let INDEX = null;
// every droppable thing once: { id, kind: item|weapon|gear|mount, name: {he, en}, keys: [normalized id, en, he] }
export function dropIndex() {
  if (INDEX) return INDEX;
  const out = [], seen = new Set();
  const add = (id, kind, d) => { if (!d || seen.has(id)) return; seen.add(id); const n = d.name || { he: id, en: id }; out.push({ id, kind, name: n, keys: [norm(id), norm(n.en), norm(n.he)].filter(Boolean) }); };
  for (const id of Object.keys(ITEMS)) add(id, 'item', ITEMS[id]);
  for (const id of Object.keys(WEAPONS)) add(id, 'weapon', itemOf(id) || WEAPONS[id]);
  for (const id of Object.keys(GEAR)) add(id, 'gear', itemOf(id) || GEAR[id]);
  for (const id of Object.keys(MOUNTS)) add(id, 'mount', MOUNTS[id]);
  INDEX = out;
  return out;
}
function score(keys, q) {
  const qf = flat(q), qt = q.split(' ');
  let best = 0;
  for (const k of keys) {
    let s = 0;
    if (k === q) s = 100;
    else if (flat(k) === qf) s = 95;
    else if (k.startsWith(q)) s = 85;
    else { const kw = k.split(' '); if (qt.every((x) => kw.some((w) => w.startsWith(x)))) s = 70 + Math.min(9, qt.filter((x) => kw.includes(x)).length); else if (k.includes(q) || flat(k).includes(qf)) s = 60; else if (qt.every((x) => k.includes(x))) s = 45; } // (whole words typed rank above word beginnings: "argive sword" is the sword, not the twin swords)
    if (s > best) best = s;
  }
  return best;
}
// q -> { pick: entry | null, list: [entries] (the best ones, ranked), total }
export function findItem(query) {
  const raw = String(query ?? '').trim(), q = norm(raw); if (!q) return { pick: null, list: [], total: 0 };
  const all = dropIndex();
  const exact = all.find((e) => e.id === raw) || all.find((e) => e.id.toLowerCase() === raw.toLowerCase());
  if (exact) return { pick: exact, list: [exact], total: 1 };
  const ranked = all.map((e) => ({ e, s: score(e.keys, q) })).filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || t(a.e.name).length - t(b.e.name).length || a.e.id.localeCompare(b.e.id));
  if (!ranked.length) return { pick: null, list: [], total: 0 };
  const top = ranked[0].s, tied = ranked.filter((x) => x.s === top);
  if (tied.length === 1) return { pick: ranked[0].e, list: [ranked[0].e], total: 1 };
  // several fit as well as each other: the reader picks (the answer lists them)
  return { pick: null, list: tied.map((x) => x.e), total: tied.length };
}

// ------------------------------------------------------------------ the line
const GRADE_WORDS = { normal: 0, common: 0, 'רגיל': 0, 'רגילה': 0, epic: 1, 'אפי': 1, 'אפית': 1, 'אפיים': 1, legendary: 2, heroic: 2, 'אגדי': 2, 'אגדית': 2, 'אגדיים': 2 };
// "/drop" args -> { name, count, grade, level } (count null: not given)
export function parseDrop(args) {
  let w = String(args ?? '').trim().split(/\s+/).filter(Boolean), count = null, grade = null, level = null;
  const num = (s) => (/^\d{1,9}$/.test(s) ? +s : null);
  for (let i = 0; i < w.length; i++) { // @60, lvl 60, level 60, רמה 60
    const m = /^@(\d{1,3})$/.exec(w[i]); if (m) { level = +m[1]; w.splice(i--, 1); continue; }
    if (/^(lvl|lv|level|רמה|ברמה)$/i.test(w[i]) && num(w[i + 1] || '') != null) { level = num(w[i + 1]); w.splice(i--, 2); }
  }
  const cnt = (s) => { const m = /^(?:[x×*])?(\d{1,9})(?:[x×*])?$/i.exec(s || ''); return m ? +m[1] : null; };
  if (w.length > 1 && cnt(w[0]) != null) count = cnt(w.shift());
  else if (w.length > 1 && cnt(w[w.length - 1]) != null) count = cnt(w.pop());
  if (w.length > 1 && GRADE_WORDS[w[w.length - 1].toLowerCase()] != null) grade = GRADE_WORDS[w.pop().toLowerCase()];
  else if (w.length > 1 && GRADE_WORDS[w[0].toLowerCase()] != null) grade = GRADE_WORDS[w.shift().toLowerCase()];
  if (count == null && w.length > 1 && cnt(w[w.length - 1]) != null) count = cnt(w.pop()); // ("/drop sword epic 3")
  return { name: w.join(' '), count, grade, level };
}

// the id that drops: a weapon's or a piece's grade and level, when asked for
function finalId(e, grade, level) {
  if (e.kind !== 'weapon' && e.kind !== 'gear') return e.id;
  const P = parseId(e.id);
  if (P) { const id = makeId(P.base, level ?? P.lvl, grade ?? P.g) || e.id; itemOf(id); return id; }
  return grade != null ? withGrade(e.id, grade) : e.id;
}
const nameOf = (id, kind) => (kind === 'mount' ? MOUNTS[id]?.name : kind === 'item' ? ITEMS[id]?.name : itemOf(id)?.name || WEAPONS[id]?.name || GEAR[id]?.name) || { he: id, en: id };

// run "/drop <args>" for her: { ok, lines: [text], bad }   (lines are plain text in the reader's language)
export function runDrop(g, args) { const r = dropRun(g, args); r.lines = r.lines.map(rtl); return r; }
function dropRun(g, args) {
  const P = parseDrop(args);
  if (!P.name) return { ok: false, bad: true, lines: [t(DROP_TEXT.usage)] };
  const f = findItem(P.name);
  if (!f.pick) {
    if (!f.list.length) return { ok: false, bad: true, lines: [t(DROP_TEXT.none(P.name)), t(DROP_TEXT.usage)] };
    const shown = f.list.slice(0, DROP.suggest).map((e) => `• ${t(e.name)} (${e.id})`);
    if (f.total > DROP.suggest) shown.push(t(DROP_TEXT.more(f.total - DROP.suggest)));
    return { ok: false, bad: true, ambiguous: f.list.map((e) => e.id), lines: [t(DROP_TEXT.which(P.name, f.total)), ...shown] };
  }
  const e = f.pick, id = finalId(e, P.grade, P.level), piece = e.kind === 'weapon' || e.kind === 'gear';
  const max = e.kind === 'mount' ? 1 : piece ? DROP.pieces : id === 'drachma' ? DROP.coins : DROP.items;
  const n = Math.max(1, Math.min(max, P.count ?? 1));
  const label = `${t(nameOf(id, e.kind))}${n > 1 ? ` ×${n}` : ''}${piece && parseId(id) ? ' ' + t(DROP_TEXT.levelAt(parseId(id).lvl)) : ''}`;
  if (e.kind === 'mount') { g.vehicles?.giveMount?.(id); return { ok: true, id, n, where: 'stable', lines: [t(DROP_TEXT.stable(label))] }; }
  const p = g.player, can = !!(g.tossLoot && p?.pos && g.state === 'play' && !g.cutscene && g.pickups);
  let lay = 0;
  if (can) {
    const yaw = p.facing || 0, x = p.pos.x + Math.sin(yaw) * 1.1, z = p.pos.z + Math.cos(yaw) * 1.1;
    for (let i = 0; i < (piece ? n : 1); i++) {
      let Lt = null; try { Lt = g.tossLoot(id, piece ? 1 : n, x, z); } catch (err) { console.warn('[drop]', err); }
      if (!Lt) break;
      Lt.away = 0; Lt.adminDrop = true; lay++; // (not a throw: it comes to her like any drop the moment she is near)
    }
  }
  if (lay === (piece ? n : 1)) return { ok: true, id, n, where: 'ground', lines: [t(DROP_TEXT.dropped(label))] };
  const rest = piece ? n - lay : n;
  if (piece) for (let i = 0; i < rest; i++) g.give?.(id, 1, i > 0); else g.give?.(id, n);
  return { ok: true, id, n, where: 'satchel', lines: [t(DROP_TEXT.satchel(label))] };
}

// "/?": the codes (campaign) or the chat's commands (online), one line each
// online (Roy 31.10): a player sees only the players' commands; staff (online/staffrole.js, the server's word) see theirs too
export function helpLines({ online, codes = [], staff = false, staffHelp = [] } = {}) {
  const out = [t(DROP_TEXT.helpHead)];
  if (online && !staff) { out.push(t(DROP_TEXT.helpW), t(DROP_TEXT.helpHelp)); return out.map(rtl); }
  if (online) { out.push(t(DROP_TEXT.helpW), t(DROP_TEXT.helpAdmin), `${t(DROP_TEXT.helpDrop)} ${t(DROP_TEXT.adminTag)}`, `${t(DROP_TEXT.helpAc)} ${t(DROP_TEXT.adminTag)}`, ...staffHelp.map((x) => t(x)), t(DROP_TEXT.helpHelp)); return out.map(rtl); }
  out.push(t(DROP_TEXT.helpDrop), t(DROP_TEXT.helpHelp));
  if (codes.length) { out.push(t(DROP_TEXT.helpCodes)); for (const c of codes) out.push(`${C(c.code)}: ${t(c.name)}`); }
  return out.map(rtl);
}

// BETA ONLINE: the chat's commands (online/layer.js, once the chat is up). rt.rpc reaches the server as the signed-in player.
export function installAdminChat(chat, g, rt, { client = null } = {}) {
  // the server's answer is kept for DROP.adminTtl, and only for the character it was given for: admin is a character's role,
  // so after a switch to another character the server is asked again (20261113120000_character_roles.sql)
  let adminAt = 0, adminFor = null;
  const me = () => rt.meId?.() ?? null;
  async function isAdmin() {
    if (Date.now() - adminAt < DROP.adminTtl && adminFor === me()) return true;
    const r = await rt.rpc('is_admin', {}); // (the server's own answer: unlocked, and the character played now is an admin)
    if (r === true) { adminAt = Date.now(); adminFor = me(); return true; }
    adminAt = 0;
    return false;
  }
  const say = (lines, bad) => { for (const l of [].concat(lines)) chat.system(rtl(l), bad); };
  const help = async () => { try { await refreshStaffRole(); } catch { /* */ } say(helpLines({ online: true, staff: isStaff(), staffHelp: g.staff?.text?.help || [] })); };
  const acErr = (e) => t(e?.code === 'NOT_ADMIN' ? DROP_TEXT.admin : e?.code === 'NO_SUCH_PLAYER' ? DROP_TEXT.noPlayer : DROP_TEXT.adminNet);
  const offs = [
    chat.registerCommand('?', () => help()),
    chat.registerCommand('help', () => help()),
    chat.registerCommand('admin', async ({ args }) => {
      const code = String(args || '').trim(); // (gmcmds: no code is needed any more; "/admin" alone asks the server)
      if (/^(off|lock|כבוי)$/i.test(code)) {
        try { await rt.rpc('admin_lock', {}); adminAt = 0; const r = await refreshStaffRole(); say(t(r === 'admin' ? DROP_TEXT.adminStays : DROP_TEXT.adminOff)); } catch { say(t(DROP_TEXT.adminNet), true); }
        return;
      }
      let r; try { r = client?.adminUnlock ? await client.adminUnlock(code) : await rt.rpc('admin_unlock', { p_code: code }); } catch { return say(t(DROP_TEXT.adminNet), true); }
      if (r?.ok) { adminAt = Date.now(); adminFor = me(); refreshStaffRole(); return say(t(r.permanent ? DROP_TEXT.adminAlways : r.already ? DROP_TEXT.adminAlready : DROP_TEXT.adminOk)); }
      if (r?.error === 'RATE_LIMITED') return say(t(DROP_TEXT.adminWait(r.retry_after_s || 900)), true);
      if (r?.error === 'WRONG_CODE') return say(t(DROP_TEXT.adminWrong(r.tries_left ?? 0)), true);
      if (r?.error === 'NOT_ALLOWED') return say(t(DROP_TEXT.adminNotAllowed), true);
      return say(t(DROP_TEXT.adminNet), true);
    }),
    chat.registerCommand('drop', async ({ args }) => {
      let ok = false; try { ok = await isAdmin(); } catch { return say(t(DROP_TEXT.adminNet), true); }
      if (!ok) return say(t(DROP_TEXT.admin), true);
      const r = runDrop(g, args); say(r.lines, r.bad);
      // ANTICHEAT (20261110180000_anticheat_rules.sql): the server records what /drop gave, so whoever ends up with it (she, or
      // a player who picks it up or is given it) is never flagged for it
      if (r.ok && r.id && rt.meId?.()) { try { rt.rpc('admin_grant_record', { p_character: rt.meId(), p_item: r.id, p_count: r.n, p_where: r.where || 'ground' })?.catch?.(() => {}); } catch { /* no server: nothing to record */ } }
    }),
    // ANTICHEAT (20261110140000_anticheat.sql): "/flags [low|medium|high|critical]", the latest flags the server wrote (GMs only)
    chat.registerCommand('flags', async ({ args }) => {
      const min = String(args || '').trim().toLowerCase() || 'medium';
      let r; try { r = await rt.rpc('admin_anticheat_flags', { p_min: ['info', 'low', 'medium', 'high', 'critical'].includes(min) ? min : 'medium', p_limit: 10 }); }
      catch (e) { return say(e?.code === 'NOT_ADMIN' ? t(DROP_TEXT.admin) : t(DROP_TEXT.adminNet), true); }
      if (!Array.isArray(r) || !r.length) return say('anticheat: -');
      say(r.map((f) => `#${f.id} ${String(f.at || '').slice(5, 16).replace('T', ' ')} ${f.severity} ${f.kind} ${f.name || f.username || '?'}${f.kicked ? ' [kicked]' : ''} ${JSON.stringify(f.detail || {}).slice(0, 80)}`));
    }),
    // ANTICHEAT ban policy (20261110160000_anticheat_ban_policy.sql): "/unban name", "/bans" (GMs). Roy 31.10: marking GMs is a
    // database setting (SQL editor: select public.admin_gm_add('name');), so there is no /gm here (20261110180000_anticheat_rules.sql)
    chat.registerCommand('unban', async ({ args }) => {
      const name = String(args || '').trim();
      if (!name) return say(t(DROP_TEXT.unbanUsage), true);
      let r; try { r = await rt.rpc('admin_anticheat_unban', { p_name: name }); } catch (e) { return say(acErr(e), true); }
      say(t(r?.lifted ? DROP_TEXT.unbanned(name) : DROP_TEXT.notBanned(name)));
    }),
    // Roy 11.11 (20261211140000_reward_budgets.sql): a witness never bans; a GM confirms a flag by its #id from /flags and the
    // account is banned as the automatic ban did ("/confirm 1234"; /unban lifts it)
    chat.registerCommand('confirm', async ({ args }) => {
      const id = parseInt(String(args || '').trim().replace(/^#/, ''), 10);
      if (!(id > 0)) return say('/confirm <flag #id>  (/flags shows the ids)', true);
      let r; try { r = await rt.rpc('admin_anticheat_confirm', { p_flag: id }); } catch (e) { return say(e?.code === 'NOT_FOUND' ? `anticheat: no flag #${id}` : acErr(e), true); }
      say(`anticheat: #${id} ${r?.kind || ''} ${r?.name || ''} ${r?.already ? '(already banned)' : 'banned'}`);
    }),
    chat.registerCommand('bans', async () => {
      let r; try { r = await rt.rpc('admin_anticheat_bans', {}); } catch (e) { return say(acErr(e), true); }
      if (!Array.isArray(r) || !r.length) return say(t(DROP_TEXT.noBans));
      say(r.map((b) => `${String(b.at || '').slice(5, 16).replace('T', ' ')} ${b.names || b.username || '?'} (${b.username || ''}) ${b.reason || ''} ${b.until ? '-> ' + String(b.until).slice(5, 16).replace('T', ' ') : '∞'}`));
    }),
  ];
  // STAFF (Roy 31.10, js/online/staff.js): /angel /inventory /code /max /skill /tp /kill, and the server's staff_cmd to this page
  // the codes' names come from cheats.js, which imports this file: read it once it has loaded (no import cycle at start)
  let codesMod = null; import('./cheats.js').then((m) => { codesMod = m; }).catch(() => {});
  const codesHelp = () => Object.entries(codesMod?.CODES || {}).map(([c, x]) => rtl(`${C(c)}: ${t(x.name)}`));
  if (g.staff?.installChat) offs.push(g.staff.installChat(chat, say, codesHelp, rt));
  return { isAdmin, dispose: () => offs.forEach((f) => f?.()) };
}
