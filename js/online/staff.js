// BETA ONLINE, STAFF (Roy 31.10). ONLINE ONLY: main.js calls installStaff only when js/mode.js says online.
//   1. "From the start, the admin needs permissions for all the codes in the game": an unlocked admin (staffrole.js isAdmin)
//      has the pause menu's Codes online (main.js), and the chat's "/code <code>"; each code is asked of the server first
//      (rpc admin_code, cheats.js), which refuses anyone but an unlocked admin and sets MAX's level itself.
//   2. "Whoever is GM or ADMIN can wear the clothes of all the jobs": the game has no job lock on armour; what stops a
//      piece is its item level, and a weapon of another job hits x.6 and casts no skills (jobs.js). Staff (isStaff) wear
//      and wield anything at any level, and every weapon counts as their job's own (g.staffWardrobe, jobs.js).
//   3. The SERAPH set, staff only (models: staffgear.js): a halo, a robe, sandals, huge wings and twin blades of light.
//      Catalog identities of their own (kind 'staff', level 300, Legendary only, never rolled, never sold, never tossed or
//      traded), worn by staff alone: anyone else is refused (EQUIP_TEXT.staffOnly) and loses them off her if she was
//      wearing them; the server strips them from a non-staff save (20261114120000_staff.sql). Staff get them with "/angel"
//      in the chat or the pause menu's button (rpc staff_outfit, staff only). On other players' pages a figure shows the
//      set only when the server says its character is staff (rpc staff_characters; avatars.js GEAR_GATE).
import { t } from '../i18n.js';
import { WEAPONS, GEAR, forgedWeapon } from '../weapons.js';
import { makeId } from '../catalog.js';
import { Hero } from '../rpg.js';
import { Player } from '../entities.js';
import { L3, ONLY, STAFF_SET, STAFF_IDS, STAFF_LEVEL, isStaffItem, staffGiveId, registerStaffItems } from './staffitems.js';
import { isStaff, isAdmin, staffRole, setStaffRpc, refreshStaffRole, staleRefresh, onStaffRole, staffRpc, setStaffRole } from './staffrole.js';

const fmt = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));

export const STAFF_TEXT = {
  only: ONLY,
  notStaff: L3('הפקודה הזאת ל-GM ולאדמין בלבד.', 'That command is for GMs and admins only.', 'Ese comando es solo para GMs y admins.'),
  net: L3('אין חיבור לשרת, אז אי אפשר לבדוק הרשאה.', 'No connection to the server, so the permission cannot be checked.', 'No hay conexión con el servidor, así que no se puede comprobar el permiso.'),
  outfit: L3('סט השרף אצלך ועלייך: הילה, גלימה, סנדלים, כנפיים ולהבי אור.', 'The Seraph set is yours and on you: halo, robe, sandals, wings and blades of light.', 'El conjunto del Serafín es tuyo y lo llevas puesto: aureola, túnica, sandalias, alas y espadas de luz.'),
  outfitBtn: L3('סט השרף (צוות)', 'Seraph set (staff)', 'Conjunto del Serafín (staff)'),
  staffTag: L3('(GM/אדמין)', '(GM/admin)', '(GM/admin)'),
  helpAngel: L3('/angel: סט השרף, ללבוש מיד', '/angel: the Seraph set, worn at once', '/angel: el conjunto del Serafín, puesto al momento'),
  helpCode: L3('/code קוד: קוד מהקמפיין (למשל MAX, 10, UNDEAD)', '/code code: a campaign code (e.g. MAX, 10, UNDEAD)', '/code código: un código de la campaña (p. ej. MAX, 10, UNDEAD)'),
  noPlayer: L3('אין שחקן בשם הזה.', 'There is no player by that name.', 'No hay ningún jugador con ese nombre.'),
  notIn: L3('השחקן הזה לא בעולם עכשיו.', 'That player is not in the world right now.', 'Ese jugador no está en el mundo ahora.'),
  self: L3('זו את.', "That's you.", 'Eres tú.'),
  maxed: L3('רמה 300, וכל הסטטים במקסימום.', 'Level 300, and every stat at its maximum.', 'Nivel 300 y todas las estadísticas al máximo.'),
  skills: L3('כל הכישורים של כל המקצועות נלמדו ({n} חדשים).', 'Every skill of every job learnt ({n} new).', 'Aprendidas todas las habilidades de todas las clases ({n} nuevas).'),
  tpOn: L3('מצב שיגור: פתחי את המפה (M) ולחצי על נקודה. /tp שוב מכבה.', 'Teleport mode: open the map (M) and click a spot. /tp again turns it off.', 'Modo teletransporte: abre el mapa (M) y haz clic en un punto. /tp otra vez lo apaga.'),
  tpOff: L3('מצב שיגור כבוי.', 'Teleport mode off.', 'Modo teletransporte apagado.'),
  tpDone: L3('שוגרת אל {x}, {z}.', 'Teleported to {x}, {z}.', 'Teletransportada a {x}, {z}.'),
  wentTo: L3('שוגרת אל {n}.', 'Teleported to {n}.', 'Teletransportada hasta {n}.'),
  summoned: L3('{n} זומן/ה אלייך.', '{n} is summoned to you.', '{n} es convocado/a hacia ti.'),
  killed: L3('{n} נפל/ה.', '{n} has fallen.', '{n} ha caído.'),
  killUsage: L3('/kill שם', '/kill name', '/kill nombre'),
  beingSummoned: L3('{n} (צוות) זימן/ה אותך.', '{n} (staff) summoned you.', '{n} (staff) te ha convocado.'),
  beingKilled: L3('{n} (צוות) הפיל/ה אותך.', '{n} (staff) struck you down.', '{n} (staff) te ha derribado.'),
  help: [
    L3('/angel או /inventory: סט השרף (הילה, גלימה, סנדלים, כנפיים, להבי אור), ללבוש מיד', '/angel or /inventory: the Seraph set (halo, robe, sandals, wings, blades of light), worn at once', '/angel o /inventory: el conjunto del Serafín, puesto al momento'),
    L3('/max: רמה 300 וכל הסטטים במקסימום · /skill: כל הכישורים של כל המקצועות', '/max: level 300 and every stat maxed · /skill: every skill of every job', '/max: nivel 300 y todo al máximo · /skill: todas las habilidades'),
    L3('/tp x z: שיגור לנקודה · /tp לבד: מצב שיגור במפה (M, לחיצה) · /tp שם: לזמן שחקן · /tp to שם: לשגר אלייו', '/tp x z: teleport to a point · /tp alone: map teleport mode (M, click) · /tp name: summon a player · /tp to name: go to a player', '/tp x z: ir a un punto · /tp solo: modo mapa (M, clic) · /tp nombre: convocar · /tp to nombre: ir hacia un jugador'),
    L3('/kill שם: להפיל שחקן · /code קוד: קוד מהקמפיין (אדמין)', '/kill name: strike a player down · /code code: a campaign code (admin)', '/kill nombre: derribar a un jugador · /code código: un código de campaña (admin)'),
  ],
  codeUsage: L3('/code קוד   (/code ? מציג את הקודים)', '/code code   (/code ? lists the codes)', '/code código   (/code ? lista los códigos)'),
};

export { STAFF_SET, STAFF_IDS, STAFF_LEVEL, isStaffItem, staffGiveId, registerStaffItems };

// ------------------------------------------------------------------------------------------------ the rules on her
let patched = false;
function patchHero() {
  if (patched) return; patched = true;
  const H = Hero.prototype, cw0 = H.canWear, cl0 = H.canWield, wear0 = H.wear, sw0 = H.setWeapon;
  H.canWear = function (id) { if (isStaffItem(id) && !isStaff()) return false; if (isStaff() && GEAR[id]) return true; return cw0.call(this, id); };
  H.canWield = function (id) { if (isStaffItem(id) && !isStaff()) return false; if (isStaff() && forgedWeapon(id)) return true; return cl0.call(this, id); };
  H.wear = function (id, slot) { if (id && isStaffItem(id) && !isStaff()) { this.lastRefusal = 'staffOnly'; return null; } return wear0.call(this, id, slot); };
  H.setWeapon = function (id) { if (isStaffItem(id) && !isStaff()) { this.lastRefusal = 'staffOnly'; return []; } return sw0.call(this, id); };
  // why canWear / canWield said no, when it is not the level (main.js's satchel toast)
  const lt0 = H.lockText; // (jobs.js: a job piece whose stat requirements she does not meet, Roy r36)
  H.lockText = function (id) { return isStaffItem(id) && !isStaff() ? ONLY : lt0 ? lt0.call(this, id) : null; };
  const eq0 = Player.prototype.equip;
  Player.prototype.equip = function (id) { if (isStaffItem(id) && !isStaff()) return; return eq0.call(this, id); };
}
// she is not staff (any more): every staff piece comes off her (they stay in the satchel; the server strips a non-staff save)
export function unwearStaff(g) {
  const H = g.hero; if (!H || isStaff()) return false;
  let changed = false;
  for (const [slot, id] of Object.entries(H.gear || {})) if (isStaffItem(id)) { H.gear[slot] = null; changed = true; }
  if (isStaffItem(H.weapon)) {
    const alt = H.weapons.find((w) => !isStaffItem(w) && forgedWeapon(w)) || 'village_blade';
    H.weapon = alt; try { g.player?.equip(alt); } catch { /* */ }
    changed = true;
  }
  if (changed) { try { g.player?.wearGear(); } catch { /* */ } g.syncHud?.(true); }
  return changed;
}

// ------------------------------------------------------------------------------------------------ the others' figures
// a staff piece on another player's figure only once the server says that character is staff (asked in batches)
const verified = new Map(); // character id -> { ok, at }
const pending = new Set();
let askT = 0;
function gateOk(p, id) {
  if (!isStaffItem(id)) return true;
  const v = verified.get(p?.character_id);
  if (!v || Date.now() - v.at > 300000) pending.add(p?.character_id);
  return !!v?.ok;
}
function askPending() {
  const now = Date.now(); if (!pending.size || now - askT < 1500) return; askT = now;
  const ids = [...pending].filter((x) => typeof x === 'string').slice(0, 64); pending.clear();
  if (!ids.length) return;
  staffRpc('staff_characters', { p_ids: ids }).then((r) => {
    const yes = new Set(Array.isArray(r) ? r : []); const at = Date.now();
    for (const id of ids) verified.set(id, { ok: yes.has(id), at });
  }).catch(() => { const at = Date.now() - 240000; for (const id of ids) if (!verified.has(id)) verified.set(id, { ok: false, at }); }); // (no answer: shown bare, asked again in a minute)
}
export const staffGate = { ok: gateOk, verified, ask: askPending };

// ------------------------------------------------------------------------------------------------ install
export function installStaff(g, { ui = null, client = null } = {}) {
  registerStaffItems();
  patchHero();
  if (client?.rpc) setStaffRpc((fn, a) => client.rpc(fn, a));
  // (avatars.js loads the realtime library: imported here, online only, never by the campaign's main.js import of this file)
  import('./avatars.js').then((m) => { m.GEAR_GATE.ok = gateOk; }).catch(() => {});
  g.staffWardrobe = () => isStaff();
  const toast = (o, ms = 4000) => ui?.toast?.(t(o), ms);
  const S = g.staff = {
    role: staffRole, isStaff, isAdmin, refresh: refreshStaffRole, setRole: setStaffRole, setRpc: setStaffRpc, isStaffItem, ids: STAFF_IDS, text: STAFF_TEXT,
    // "/angel" and the pause menu's button: the server says yes (staff_outfit), then each piece is given and put on
    async giveOutfit() {
      if (!isStaff()) return { ok: false, error: 'NOT_STAFF' };
      const char = g.onlineChar?.id;
      let r = null;
      try { r = await staffRpc('staff_outfit', { p_id: char }); }
      catch (e) { if (e?.code === 'NOT_STAFF') { setStaffRole(null); return { ok: false, error: 'NOT_STAFF' }; } if (!(e?.code === 'NO_SERVER' && g.staffDev)) return { ok: false, error: e?.code || 'NETWORK' }; r = { ok: true, items: STAFF_IDS }; }
      if (!r?.ok) return { ok: false, error: r?.error || 'REFUSED' };
      return { ok: true, ids: S.putOn() };
    },
    // give (if missing) and wear every piece (no server call: giveOutfit asks first; the tests and viewers call this)
    putOn() {
      const H = g.hero; if (!H) return [];
      const ids = STAFF_IDS.map(staffGiveId);
      for (const id of ids) if (!H.copies(id)) g.give?.(id, 1, true);
      for (const id of ids) {
        if (WEAPONS[id]) { if (H.weapon !== id) g.player?.equip(id); }
        else if (GEAR[id] && H.gear[GEAR[id].slot] !== id) H.wear(id);
      }
      try { g.player?.wearGear(); } catch { /* */ }
      g.syncHud?.(true); g.autosave?.();
      return ids;
    },
    unwear: () => unwearStaff(g),
    // the chat (admindrop.js installAdminChat): "/angel" ("/inventory"), "/code <code>", "/max", "/skill", "/tp ...", "/kill <name>"
    installChat(chat, say, codesHelp, rt = null) {
      const need = async (admin) => { if (!(admin ? isAdmin() : isStaff())) await refreshStaffRole(); if (admin ? isAdmin() : isStaff()) return true; say(t(STAFF_TEXT.notStaff), true); return false; };
      const fail = (e) => say(t(e?.code === 'NOT_STAFF' ? STAFF_TEXT.notStaff : e?.code === 'NO_SUCH_PLAYER' ? STAFF_TEXT.noPlayer : e?.code === 'NOT_IN_WORLD' ? STAFF_TEXT.notIn : e?.code === 'SELF' ? STAFF_TEXT.self : STAFF_TEXT.net), true);
      const outfit = async () => { if (!(await need())) return; const r = await S.giveOutfit(); if (r.ok) say(t(STAFF_TEXT.outfit)); else fail({ code: r.error }); };
      const offs = [
        chat.registerCommand('angel', outfit),
        chat.registerCommand('inventory', outfit),
        chat.registerCommand('code', async ({ args }) => {
          const code = String(args || '').trim();
          if (!code) return say(t(STAFF_TEXT.codeUsage), true);
          if (!(await need(true))) return;
          if (code === '?') return say(codesHelp());
          const C = await import('../cheats.js');
          const r = await C.enterCode(g, code);
          const plain = (o) => String(t(o) || '').replace(/<[^>]+>/g, '');
          say(plain(r.msg ?? (!r.known ? C.CX.unknown : r.on ? C.CX.on(r.name, r.code) : C.CX.off(r.name, r.code))), !r.known || !!r.bad);
        }),
        chat.registerCommand('max', async () => { if (!(await need())) return; try { await S.max(); say(t(STAFF_TEXT.maxed)); } catch (e) { fail(e); } }),
        chat.registerCommand('skill', async () => {
          if (!(await need())) return;
          try { const n = await S.learnAll(); say(fmt(t(STAFF_TEXT.skills), { n })); } catch (e) { fail(e); return; }
          if (g.sv4 && g.gmcmd?.exec) await g.gmcmd.exec('/skills all'); // (gmcmds, Roy 19.11: the v4 skills of every job too, on the server: /skills)
        }),
        chat.registerCommand('tp', async ({ args }) => {
          if (!(await need())) return;
          const a = String(args || '').trim(), m = /^(-?\d+(?:\.\d+)?)[\s,]+(-?\d+(?:\.\d+)?)$/.exec(a);
          try {
            if (!a) { S.tpMode = !S.tpMode; return say(t(S.tpMode ? STAFF_TEXT.tpOn : STAFF_TEXT.tpOff)); }
            if (m) { await S.tpTo(+m[1], +m[2]); return say(fmt(t(STAFF_TEXT.tpDone), { x: Math.round(+m[1]), z: Math.round(+m[2]) })); }
            const to = /^to\s+(.+)$/i.exec(a);
            if (to) { const r = await S.goTo(to[1].trim(), rt); return say(fmt(t(STAFF_TEXT.wentTo), { n: r.name })); }
            const r = await S.summon(a, rt); say(fmt(t(STAFF_TEXT.summoned), { n: r.name }));
          } catch (e) { fail(e); }
        }),
        chat.registerCommand('kill', async ({ args }) => {
          const n = String(args || '').trim(); if (!n) return say(t(STAFF_TEXT.killUsage), true);
          if (!(await need())) return;
          try { const r = await staffRpc('staff_command', { p_kind: 'kill', p_target: n, p_detail: {} }); say(fmt(t(STAFF_TEXT.killed), { n: r?.name || n })); } catch (e) { fail(e); }
        }),
      ];
      // what the SERVER tells this page to do (staff_command: realtime.send on my player: topic; a player's own message is
      // signed and never obeyed): come to a GM, fall
      if (rt?.on && rt.meId?.()) offs.push(rt.on('player:' + rt.meId(), (msg, meta) => { if (!meta?.signed && meta?.event === 'staff_cmd') S.obey(msg, say); }));
      return () => offs.forEach((f) => f?.());
    },
    // /max: the server sets level 300 and every stat; the page follows at once
    async max() {
      const r = await staffRpc('staff_max', { p_id: g.onlineChar?.id ?? null });
      const H = g.hero; if (H && r?.ok) { if (H.level < 300) { H.level = 300; H.exp = 0; g.ui?.levelUp?.(300); } }
      try { await g.onlineStats?.load?.(); } catch { /* */ }
      if (H) { const st = H.stats; if (st) { H.hp = st.maxHp; H.mp = st.maxMp; } }
      g.syncHud?.(true); return r;
    },
    // /skill: every skill of every job (and the game's others) learnt, on the server first
    async learnAll() {
      const { SKILLS } = await import('../weapons.js');
      const all = Object.keys(SKILLS);
      await staffRpc('staff_learn_all', { p_id: g.onlineChar?.id ?? null, p_more: all.filter((x) => /^[a-z0-9_]{1,40}$/.test(x)) });
      const H = g.hero; let n = 0; if (H) for (const id of all) if (!H.skills.includes(id) && H.learn(id)) n++;
      g.syncHud?.(true); g.autosave?.(); return n;
    },
    tpMode: false,
    async tpTo(x, z) {
      await staffRpc('staff_command', { p_kind: 'tp', p_target: null, p_detail: { x, z } });
      const C = await import('../cheats.js'); await C.mapTeleport(g, x, z, null);
    },
    logTp(x, z) { staffRpc('staff_command', { p_kind: 'tp', p_target: null, p_detail: { x, z } }).catch(() => {}); },
    async summon(name, rt) {
      const p = g.player?.pos || { x: 0, z: 0 };
      return staffRpc('staff_command', { p_kind: 'summon', p_target: name, p_detail: { x: +p.x.toFixed(2), z: +p.z.toFixed(2), zone: rt?.me?.()?.zone ?? null } });
    },
    async goTo(name, rt) {
      const r = await staffRpc('staff_command', { p_kind: 'goto', p_target: name, p_detail: {} });
      const live = r?.target && rt?.players?.().get(r.target);
      const x = live && Number.isFinite(live.x) ? live.x : r?.x, z = live && Number.isFinite(live.z) ? live.z : r?.z;
      if (!Number.isFinite(x) || !Number.isFinite(z)) throw Object.assign(new Error('NOT_IN_WORLD'), { code: 'NOT_IN_WORLD' });
      const C = await import('../cheats.js'); await C.mapTeleport(g, x + 1.5, z + 1.5, null);
      return r;
    },
    // the server's word to this page
    async obey(m, say = () => {}) {
      if (m?.k === 'summon' && Number.isFinite(m.x) && Number.isFinite(m.z)) {
        say(fmt(t(STAFF_TEXT.beingSummoned), { n: m.by || 'GM' }));
        const C = await import('../cheats.js'); await C.mapTeleport(g, m.x + 1.2, m.z - 1.2, null);
      } else if (m?.k === 'kill') {
        say(fmt(t(STAFF_TEXT.beingKilled), { n: m.by || 'GM' }), true);
        const p = g.player; if (p && !p.dead) { p.hp = 0; if (g.hero) g.hero.hp = 0; p.dead = true; if (p.anim) p.anim.attackT = -1; g.onPlayerDeath?.(); }
      }
    },
  };
  // the trade's never-list (js/online/trade.js NEVER): the set is never offered
  import('./trade.js').then((m) => { for (const b of STAFF_IDS) for (const gr of [0, 1, 2]) m.NEVER?.add?.(makeId(b, STAFF_LEVEL, gr)); }).catch(() => {});
  // her role: asked now, again every minute; losing staff takes the set off her (once the server has answered once)
  let known = false;
  onStaffRole(() => { known = true; if (!isStaff()) unwearStaff(g); });
  refreshStaffRole().then(() => { known = true; if (!isStaff()) unwearStaff(g); });
  let tick = 0, charWas = g.onlineChar?.id ?? null;
  g.updaters?.push({ fn: () => {
    const now = performance.now(); if (now - tick < 1000) return; tick = now;
    // the role is per character (20261113120000_character_roles.sql): another character played -> ask again now
    const ch = g.onlineChar?.id ?? null; if (ch !== charWas) { charWas = ch; refreshStaffRole(); } else staleRefresh();
    askPending();
    if (known && g.state === 'play' && !isStaff()) unwearStaff(g);
  } });
  return S;
}
