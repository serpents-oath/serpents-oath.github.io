// BETA ONLINE, STAFF (Roy 31.10): GM / ADMIN powers online and the Seraph set (server/supabase/migrations/20261114120000_staff.sql,
// js/online/staffrole.js, staff.js, staffitems.js, staffgear.js; cheats.js, admindrop.js, jobs.js, main.js, sanctuary.js, selectposes.js).
//   sql     on a plain local Postgres (tests/sql/pg.mjs; skipped when there is none): the ONE helper (private.staff_role(uid, character): admin /
//           gm / null, on the per-character roles), admin_code for unlocked admins only, the Seraph set given to staff only, staff_characters, a non-staff
//           save loses the set and is flagged (alert, never a ban) while staff are never flagged (not even worn over-level),
//           /max /skill /tp /tp name /tp to name /kill checked and logged, the target told by the server (realtime.send).
//   game    the online game in a browser, the server's answers stood in for (staffrole.js setStaffRpc): a normal player has no
//           Codes, no staff help and no staff commands and cannot wear the set; an admin has the Codes (asked of the server)
//           and every command; staff wear another job's / an over-level piece and use another job's weapon in full; the set
//           renders (wings, two blades, the light, the soft glow) on her and on another player's figure (only when the
//           server says that one is staff); /? per role; the server's staff_cmd obeyed only unsigned; the map's /tp mode.
//   select  the sanctuary (character select) with stand-in characters: a winged hero flies (lifted, flier's legs, the wings
//           beating, within its bay), a hero without wings stands; its window rises clear of the head; (Roy 2.11) a winged
//           hero leaning on its column stands, wings folded; no pair reaches over the next hero at any point of its stroke;
//           no title, no "Your characters" plate, the annex's buttons text only, the emblem carved along the frieze.
//   node tests/staff.mjs [sql|game|select]     Env: PORT (default 9771), PG_DB (default staff_test), SHOTS (pictures)
// Prints one line per check and "STAFF: n passed, m failed"; exits 1 on any failure.
import { ok, tally, serve, browserUp, openGame, sleep, ROOT } from './jobs_testkit.mjs';
import { startPg, pgAvailable } from './sql/pg.mjs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9771);

// ------------------------------------------------------------------------------------------------ sql
if (want('sql')) {
  ok('setup.sql is up to date', (() => { try { execFileSync('node', [path.join(ROOT, 'server/supabase/make-setup.mjs'), '--check'], { stdio: 'pipe' }); return true; } catch { return false; } })());
  if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
  else {
    const pg = await startPg({ db: process.env.PG_DB || 'staff_test' });
    const J = (o) => `'${JSON.stringify(o).replace(/'/g, "''")}'::jsonb`;
    // realtime.send records what it sends (the stub's is a no-op)
    pg.q(`create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$ insert into realtime.messages (topic, payload, event, private) values (topic, payload, event, private) $$`);
    const user = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
    const mk = (uid, name) => pg.one(`select (public.create_character('${name}', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, uid);
    const rev = (id) => +pg.one(`select rev from public.characters where id = '${id}'`);
    const world = (id) => JSON.parse(pg.one(`select world from public.characters where id = '${id}'`));
    const save = (id, uid, w) => pg.err(`select public.save_character_world('${id}', ${J(w)}, ${rev(id)})`, uid);
    const call = (sql, uid) => pg.err(sql, uid);
    const flags = (id, kind) => pg.q(`select severity from private.anticheat_flags where character_id = '${id}'${kind ? ` and kind = '${kind}'` : ''} order by id`);
    const nflags = (id) => +pg.one(`select count(*) from private.anticheat_flags where character_id = '${id}'`);
    const banned = (uid) => pg.one(`select private.ac_kicked_uid('${uid}')`) === 't';
    const logs = (uid, action) => +pg.one(`select count(*) from private.admin_log where user_id = '${uid}' and action = '${action}'`);
    const role = (uid) => pg.one('select coalesce(public.staff_role(), \'-\')', uid);
    // the per-character roles (20261113120000_character_roles.sql): the owner sets characters.role (postgres, no JWT); the
    // powers are the character played now's (private.rt_active); an admin character's are unlocked by the code
    const setRole = (id, r) => pg.q(`update public.characters set role = '${r}' where id = '${id}'`);
    const live = (cid, uid) => pg.q(`insert into private.rt_active (account_id, character_id, at) values ('${uid}', '${cid}', now()) on conflict (account_id) do update set character_id = excluded.character_id, at = now()`);
    const unlock = (uid) => JSON.parse(pg.one(`select public.admin_unlock('staff-code-1')`, uid));
    pg.q(`select public.admin_set_code('staff-code-1')`);
    const hero = (o = {}) => ({ pos: [10, 20], hero: { weapon: 'village_blade', weapons: ['village_blade'], gear: { body: 'val_dress' }, gearOwned: ['val_dress'], spare: {}, items: { potion_hp: 2 }, ...o } });
    const SET = { weapon: 'sa_staff_blades^l', weapons: ['village_blade', 'sa_staff_blades^l'], gear: { body: 'sa_staff_robe^l', head: 'sa_staff_halo^l', feet: 'sa_staff_sandals^l', back: 'sa_staff_wings^l' },
      gearOwned: ['val_dress', 'sa_staff_robe^l', 'sa_staff_halo^l', 'sa_staff_sandals^l', 'sa_staff_wings^l'], spare: { 'sa_staff_halo^e': 1 } };

    // ---- who is staff: the ONE helper
    const ua = user('athena_admin'), ca = mk(ua, 'Kalliope'), ug = user('hermes_gm'), cg = mk(ug, 'Lykon'), un = user('dolon'), cn = mk(un, 'Dolon'), uo = user('outsider'), co = mk(uo, 'Outsider');
    setRole(ca, 'admin'); setRole(cg, 'gm'); live(ca, ua); live(cg, ug);
    // (gmcmds, Roy 19.11: an ADMIN character is admin as soon as it is played, no code; "/admin <code>" still answers yes)
    ok('sql role: an admin character is "admin" at once (no code); "/admin <code>" still yes; a GM character "gm"; anyone else none', role(ua) === 'admin' && unlock(ua).ok === true && role(ua) === 'admin' && role(ug) === 'gm' && role(un) === '-', [role(ua), role(ug), role(un)]);
    ok('sql role: one helper only (is_staff / is_admin_role read private.staff_role); none of them callable by players', pg.q(`select p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'private' and p.proname in ('is_staff', 'is_admin_role') and p.prosrc like '%private.staff_role%' order by 1`).join() === 'is_admin_role,is_staff'
      && pg.one(`select has_function_privilege('authenticated', 'private.staff_role(uuid, uuid)', 'execute')`) === 'f');
    const ua2 = user('locked_admin'), ca2 = mk(ua2, 'Ianthe'); setRole(ca2, 'admin'); live(ca2, ua2);
    ok('sql role: an admin character never unlocked is admin all the same (gmcmds: kept forever, no code)', role(ua2) === 'admin' && call(`select public.admin_code('${ca2}', '10')`, ua2) !== 'NOT_ADMIN');
    const sib = mk(ua, 'Phaedra');
    ok('sql role: per character: the unlocked admin\'s NORMAL sibling has no role, gets no set, no codes', pg.one(`select coalesce(private.staff_role('${ua}', '${sib}'), '-')`) === '-' && pg.one(`select private.staff_role('${ua}', '${ca}')`) === 'admin'
      && call(`select public.staff_outfit('${sib}')`, ua) === 'NOT_STAFF' && call(`select public.admin_code('${sib}', '10')`, ua) === 'NOT_ADMIN' && role(ua) === 'admin');
    ok('sql role: an old account list grants nothing (private.gm_accounts)', (pg.q(`insert into private.gm_accounts (account_id) values ('${un}') on conflict do nothing`), role(un) === '-'));

    // ---- the codes (admin_code)
    ok('sql codes: a normal player -> NOT_ADMIN; a GM -> NOT_ADMIN', call(`select public.admin_code('${cn}', '10')`, un) === 'NOT_ADMIN' && call(`select public.admin_code('${cg}', '10')`, ug) === 'NOT_ADMIN');
    ok('sql codes: an admin, every campaign code -> ok, logged', ['10', '1', '20', 'UNDEAD', 'CD', 'MAP'].every((c) => call(`select public.admin_code('${ca}', '${c}')`, ua) === 'NO_ERROR') && logs(ua, 'code') === 6);
    ok('sql codes: MAX sets level 300 on the server', call(`select public.admin_code('${ca}', 'max')`, ua) === 'NO_ERROR' && pg.one(`select level from public.characters where id = '${ca}'`) === '300');
    ok('sql codes: an unknown code -> CODE_UNKNOWN; another\'s character -> NOT_FOUND', call(`select public.admin_code('${ca}', 'GOD')`, ua) === 'CODE_UNKNOWN' && call(`select public.admin_code('${cn}', '10')`, ua) === 'NOT_FOUND');

    // ---- the Seraph set
    ok('sql set: the five staff-only pieces', pg.one('select array_to_string(private.staff_items(), \',\')').split(',').length === 5 && pg.one(`select private.staff_item('sa_staff_wings^l')`) === 't' && pg.one(`select private.staff_item('sa_nike_triumph^e')`) === 'f');
    ok('sql set: staff_outfit for a normal player -> NOT_STAFF', call(`select public.staff_outfit('${cn}')`, un) === 'NOT_STAFF');
    ok('sql set: staff_outfit for a GM and an admin -> ok, logged', call(`select public.staff_outfit('${cg}')`, ug) === 'NO_ERROR' && call(`select public.staff_outfit('${ca}')`, ua) === 'NO_ERROR' && logs(ug, 'staff_outfit') === 1);
    ok('sql set: staff_characters names only the staff\'s characters', pg.one(`select array_to_string(public.staff_characters(array['${ca}', '${cg}', '${cn}']::uuid[]), ',')`, un).split(',').sort().join() === [ca, cg].sort().join());

    // ---- the save: staff keep it and are never flagged; anyone else loses it, flagged (alert, never a ban)
    ok('sql save: a GM saves wearing the whole set -> kept, no flag', save(cg, ug, hero(SET)) === 'NO_ERROR' && world(cg).hero.gear.back === 'sa_staff_wings^l' && world(cg).hero.weapon === 'sa_staff_blades^l' && nflags(cg) === 0);
    ok('sql save: an admin too', save(ca, ua, hero(SET)) === 'NO_ERROR' && world(ca).hero.gear.body === 'sa_staff_robe^l' && nflags(ca) === 0);
    const r0 = save(cn, un, hero(SET)), wn = world(cn).hero;
    ok('sql save: a normal player with the set -> saved without it (gear, weapon, weapons, gearOwned, spare)', r0 === 'NO_ERROR' && wn.gear.back === null && wn.gear.body === null && wn.weapon === null
      && !wn.weapons.some((x) => /^sa_staff_/.test(x)) && !wn.gearOwned.some((x) => /^sa_staff_/.test(x)) && !('sa_staff_halo^e' in wn.spare) && wn.gear.head === null && wn.weapons.includes('village_blade'), JSON.stringify(wn).slice(0, 200));
    ok('sql save: ... flagged staff_item (medium), an alert only: not banned', JSON.stringify(flags(cn, 'staff_item')) === '["medium"]' && !banned(un));
    ok('sql save: the rules table says staff_item: alert', pg.one(`select value -> 'rules' ->> 'staff_item' from private.online_config where key = 'anticheat'`) === 'alert');
    // over-level gear (the staff wear any job's clothes at any level): the anticheat's equip_level never touches staff
    const hi = 'f~gladius~80~0~7', worn = (id, s = 61) => pg.q(`update private.ac_save_state set over_worn = jsonb_set(over_worn, '{${hi}}', to_jsonb(extract(epoch from now()) - ${s})) where character_id = '${id}'`);
    const ug2 = user('iris_gm'), cg2 = mk(ug2, 'Melina'); setRole(cg2, 'gm'); live(cg2, ug2);
    save(cg2, ug2, hero({ weapon: hi, weapons: ['village_blade', hi] })); pg.q(`insert into private.ac_save_state (character_id, at) values ('${cg2}', now() - interval '90 seconds') on conflict (character_id) do update set at = excluded.at`); worn(cg2);
    ok('sql save: a GM at level 1 wearing a level-80 blade for a minute -> no flag, no ban', save(cg2, ug2, hero({ weapon: hi, weapons: ['village_blade', hi] })) === 'NO_ERROR' && nflags(cg2) === 0 && !banned(ug2));
    const un2 = user('thersites'), cn2 = mk(un2, 'Thersites');
    save(cn2, un2, hero({ weapon: hi, weapons: ['village_blade', hi] })); worn(cn2);
    ok('sql save: ... the same for a normal player -> equip_level (the anticheat still works for everyone else)', save(cn2, un2, hero({ weapon: hi, weapons: ['village_blade', hi] })) === 'NO_ERROR' && flags(cn2, 'equip_level').length === 1);

    // ---- /max /skill
    ok('sql /max: a normal player -> NOT_STAFF', call(`select public.staff_max('${cn}')`, un) === 'NOT_STAFF');
    const n300 = +pg.one('select private.stat_points_total(300)');
    ok('sql /max: a GM -> level 300, every stat at the level-300 total, logged', call(`select public.staff_max('${cg}')`, ug) === 'NO_ERROR' && pg.one(`select level from public.characters where id = '${cg}'`) === '300'
      && pg.q(`select (value)::int from public.characters, jsonb_each_text(alloc) where id = '${cg}'`).every((v) => +v === n300) && pg.q(`select key from public.characters, jsonb_each(alloc) where id = '${cg}'`).length === +pg.one('select cardinality(private.stat_keys())') && logs(ug, 'staff_max') === 1);
    ok('sql /max: another\'s character -> NOT_FOUND', call(`select public.staff_max('${cn}')`, ug) === 'NOT_FOUND');
    ok('sql /skill: a normal player -> NOT_STAFF', call(`select public.staff_learn_all('${cn}', array['x'])`, un) === 'NOT_STAFF');
    const nsrc = +pg.one('select count(*) from private.job_skill_source');
    ok('sql /skill: a GM -> every job skill of every job learnt (source admin) and the other skills named, logged', call(`select public.staff_learn_all('${cg}', array['dash', 'whirl', 'BAD ID', 'whirl'])`, ug) === 'NO_ERROR'
      && +pg.one(`select count(*) from private.job_skill_learnt where character_id = '${cg}' and source = 'admin'`) === nsrc && nsrc > 20
      && pg.q(`select skill_id from public.character_skills where character_id = '${cg}' and source = 'admin' order by 1`).join() === 'dash,whirl' && logs(ug, 'staff_learn_all') === 1, nsrc);

    // ---- /tp /tp name /tp to name /kill
    live(cn, un);
    const sc = (k, t, d, uid) => pg.one(`select public.staff_command('${k}', ${t == null ? 'null' : `'${t}'`}, ${J(d)})::text`, uid);
    const msgs = (cid) => pg.q(`select event || ' ' || (payload ->> 'k') from realtime.messages where topic = 'player:${cid}' order by id`);
    ok('sql /tp: a normal player -> NOT_STAFF (every kind)', ['tp', 'summon', 'goto', 'kill'].every((k) => call(`select public.staff_command('${k}', 'Hermes', '{"x":1,"z":2}'::jsonb)`, un) === 'NOT_STAFF'));
    ok('sql /tp x z: a GM -> ok, logged; a bad position -> POS_INVALID', JSON.parse(sc('tp', null, { x: 120.5, z: -40 }, ug)).x === 120.5 && logs(ug, 'staff_tp') === 1 && call(`select public.staff_command('tp', null, '{"x":"a"}'::jsonb)`, ug) === 'POS_INVALID');
    const sum = JSON.parse(sc('summon', 'dolon', { x: 5, z: 6, zone: 'elaia' }, ug));
    ok('sql /tp name: summons (any case) -> the target is told by the server on its own topic (staff_cmd summon), logged', sum.ok && sum.name === 'Dolon' && msgs(cn).join() === 'staff_cmd summon' && logs(ug, 'staff_summon') === 1
      && pg.one(`select payload ->> 'x' from realtime.messages where topic = 'player:${cn}'`) === '5', msgs(cn));
    const go = JSON.parse(sc('goto', 'Dolon', {}, ug));
    ok('sql /tp to name: answers where the target is (its saved position), nothing sent to it, logged', go.ok && go.x === 10 && go.z === 20 && msgs(cn).length === 1 && logs(ug, 'staff_goto') === 1, go);
    ok('sql /kill name: the target is told to fall (staff_cmd kill), logged', JSON.parse(sc('kill', 'Dolon', {}, ug)).ok && msgs(cn).join() === 'staff_cmd summon,staff_cmd kill' && logs(ug, 'staff_kill') === 1);
    ok('sql /tp: nobody by that name -> NO_SUCH_PLAYER; not in the world -> NOT_IN_WORLD; oneself -> SELF; an unknown kind -> KIND_INVALID',
      call(`select public.staff_command('kill', 'Nobody', '{}'::jsonb)`, ug) === 'NO_SUCH_PLAYER' && call(`select public.staff_command('kill', 'Thersites', '{}'::jsonb)`, ug) === 'NOT_IN_WORLD'
      && call(`select public.staff_command('kill', 'Lykon', '{}'::jsonb)`, ug) === 'SELF' && call(`select public.staff_command('ban', 'Dolon', '{}'::jsonb)`, ug) === 'KIND_INVALID');
    ok('sql: every staff function is the signed-in player\'s (anon cannot call them)', ['staff_role()', 'admin_code(uuid, text)', 'staff_outfit(uuid)', 'staff_max(uuid)', 'staff_learn_all(uuid, text[])', 'staff_command(text, text, jsonb)', 'staff_characters(uuid[])']
      .every((f) => pg.one(`select has_function_privilege('anon', 'public.${f}', 'execute')`) === 'f' && pg.one(`select has_function_privilege('authenticated', 'public.${f}', 'execute')`) === 't'));
    ok('sql: the migration runs again cleanly (idempotent)', (() => { try { pg.migrate('20261114120000_staff.sql'); return true; } catch { return false; } })() && save(cg, ug, hero(SET)) === 'NO_ERROR' && nflags(cg) === 0);
  }
}

// ------------------------------------------------------------------------------------------------ the game
let srv = null, browser = null;
const up = async () => { if (!srv) srv = await serve(ROOT, PORT); if (!browser) browser = await browserUp(); };
// a stand-in for the server's staff answers on the page (staffrole.js setStaffRpc), recording every call
const stub = (page, role) => page.evaluate((role) => {
  window.__calls = []; window.__role = role;
  __g.staff.setRpc(async (fn, a) => {
    __calls.push([fn, a]);
    const deny = (c) => { throw Object.assign(new Error(c), { code: c }); };
    const staff = __role === 'admin' || __role === 'gm';
    switch (fn) {
      case 'staff_role': return __role;
      case 'admin_code': return __role === 'admin' ? { ok: true } : deny('NOT_ADMIN');
      case 'staff_outfit': return staff ? { ok: true, items: [] } : deny('NOT_STAFF');
      case 'staff_max': return staff ? { ok: true, level: 300 } : deny('NOT_STAFF');
      case 'staff_learn_all': return staff ? { ok: true, jobs: 60, more: 0 } : deny('NOT_STAFF');
      case 'staff_characters': return (a.p_ids || []).filter((x) => /^staff-/.test(x));
      case 'staff_command': if (!staff) deny('NOT_STAFF'); if (a.p_kind === 'tp') return { ok: true, kind: 'tp', ...a.p_detail };
        if (a.p_target === 'Nobody') deny('NO_SUCH_PLAYER');
        return { ok: true, kind: a.p_kind, target: 'c-dolon', name: 'Dolon', x: 40, z: 30 };
      default: return null;
    }
  });
  return __g.staff.refresh();
}, role);
// a stand-in chat (the online chat's registerCommand / system), with the game's admindrop.js commands on it
const fakeChat = (page) => page.evaluate(async () => {
  const { installAdminChat } = await import('/js/admindrop.js');
  const cmds = new Map(); window.__said = [];
  const chat = { registerCommand: (n, fn) => { cmds.set(n, fn); return () => cmds.delete(n); }, system: (l, bad) => __said.push([String(l), !!bad]) };
  const subs = new Map();
  const rt = { rpc: async () => false, meId: () => 'c-me', on: (topic, fn) => { subs.set(topic, fn); return () => subs.delete(topic); } };
  window.__chat = { run: async (line) => { __said.length = 0; const [, n, a] = /^\/(\S+)\s*(.*)$/.exec(line) || []; const f = cmds.get(n); if (!f) return null; await f({ args: a }); await new Promise((r) => setTimeout(r, 30)); return __said.map((x) => x[0]); }, has: (n) => cmds.has(n), subs };
  installAdminChat(chat, __g, rt, {});
});
const say = (page, line) => page.evaluate((l) => __chat.run(l), line);
async function pauseHas(page) {
  for (let i = 0; i < 6 && await page.evaluate(() => !!document.getElementById('pause')); i++) { await page.keyboard.press('Escape'); await sleep(1500); }
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Escape'); if (await page.waitForSelector('#pause', { timeout: 15000 }).then(() => true, () => false)) break; }
  await sleep(500);
  const r = await page.evaluate(() => ({ open: !!document.getElementById('pause'), codes: !!document.querySelector('#pause .codes'), staffset: !!document.querySelector('#pause .staffset') }));
  for (let i = 0; i < 6 && await page.evaluate(() => !!document.getElementById('pause')); i++) { await page.keyboard.press('Escape'); await sleep(1500); }
  return r;
}
if (want('game')) {
  await up();
  // ---- a normal player
  const N = await openGame(browser, PORT, { label: 'normal', lvl: 20 });
  const pn = N.page;
  ok('game: the online game boots with the staff layer (no page errors)', await pn.evaluate(() => !!__g.staff && typeof __g.staffWardrobe === 'function') && N.errors.length === 0, N.errors.slice(0, 2));
  await stub(pn, null); await fakeChat(pn);
  const pzN = await pauseHas(pn);
  ok('game normal: the pause menu opens, with no Codes and no Seraph button', pzN.open && !pzN.codes && !pzN.staffset, pzN);
  const helpN = await say(pn, '/?');
  ok('game normal: /? shows only the normal commands (/w, /?), no staff line', helpN.length <= 3 && helpN.some((l) => l.includes('/w')) && !helpN.some((l) => /\/(max|tp|kill|angel|code|drop)\b/.test(l)), helpN);
  const maxN = await say(pn, '/max'), tpN = await say(pn, '/tp Dolon'), killN = await say(pn, '/kill Dolon'), codeN = await say(pn, '/code 10');
  ok('game normal: /max /tp /kill /code -> "for GMs and admins only", nothing asked of the server but her role', [maxN, tpN, killN, codeN].every((x) => x.length === 1 && /GMs and admins only/.test(x[0]))
    && (await pn.evaluate(() => __calls.every(([f]) => f === 'staff_role'))), [maxN, codeN]);
  const eqN = await pn.evaluate(async () => {
    const S = await import('/js/online/staffitems.js'), g = __g, H = g.hero, ids = S.STAFF_IDS.map(S.staffGiveId);
    for (const id of ids) g.give(id, 1, true);
    const wear = ids.filter((id) => !/blades/.test(id)).map((id) => [H.canWear(id), H.wear(id), H.lastRefusal]);
    const w0 = H.weapon; g.player.equip(ids[4]);
    let light = 0; g.player.rig.root.traverse((o) => { if (o.userData.light) light++; });
    return { wear, canWield: H.canWield(ids[4]), weapon: H.weapon === w0, gear: Object.values(H.gear).some((x) => /^sa_staff_/.test(x || '')), light, cheat: (await import('/js/cheats.js')).cheatOn(g, 'speed') };
  });
  ok('game normal: she cannot wear or wield a piece of the Seraph set (refused: staffOnly), even when she has it', eqN.wear.every(([c, w, why]) => c === false && w === null && why === 'staffOnly') && eqN.canWield === false && eqN.weapon && !eqN.gear && eqN.light === 0, eqN);
  const lv = await pn.evaluate(async () => { const { GEAR } = await import('/js/rpg.js'); const id = Object.keys(GEAR).find((k) => (GEAR[k].minLevel || 0) > 60 && GEAR[k].slot === 'body'); return { id, can: id ? __g.hero.canWear(id) : null, off: (() => { const j = __g.jobs; return j?.offJob?.(); })() }; });
  ok('game normal: an over-level body piece stays refused (the level lock is untouched for players)', lv.id && lv.can === false, lv);

  // ---- an admin (the same page: the server's word changes)
  await stub(pn, 'admin');
  ok('game admin: the server says admin -> isStaff and isAdmin', await pn.evaluate(() => __g.staff.isAdmin() && __g.staff.isStaff()));
  const pzA = await pauseHas(pn);
  ok('game admin: the pause menu has the Codes and the Seraph button', pzA.open && pzA.codes && pzA.staffset, pzA);
  const code = await pn.evaluate(async () => { const C = await import('/js/cheats.js'); __calls.length = 0; const r = await C.enterCode(__g, '10'); return { r: { known: r.known, on: r.on }, asked: __calls.map((c) => c[0] + ':' + (c[1].p_code || '')), on: C.cheatOn(__g, 'speed') }; });
  ok('game admin: a code is asked of the server first (admin_code), then on', code.r.known && code.r.on && code.on && code.asked.includes('admin_code:10'), code);
  const cmdA = await say(pn, '/code 10');
  ok('game admin: /code 10 in the chat toggles it (off again)', cmdA.length === 1 && !(await pn.evaluate(async () => (await import('/js/cheats.js')).cheatOn(__g, 'speed'))), cmdA);
  const codeList = await say(pn, '/code ?');
  ok('game admin: /code ? lists the campaign\'s codes', codeList.length >= 7 && codeList.some((l) => /MAX/.test(l)), codeList.length);
  const helpA = await say(pn, '/?');
  ok('game admin: /? shows the staff commands too (/angel, /max, /skill, /tp, /kill, /code)', ['/angel', '/max', '/skill', '/tp', '/kill', '/code'].every((c) => helpA.some((l) => l.includes(c))) && helpA.length > helpN.length, helpA.length);
  const lvA = await pn.evaluate(async (id) => { const { WEAPONS } = await import('/js/rpg.js'); const g = __g; const j = g.jobs; const other = Object.keys(WEAPONS).find((w) => WEAPONS[w].style === 'polearm') || 'village_spear';
    g.give(id, 1, true); const w = g.hero.wear(id); g.player.wearGear(); return { can: g.hero.canWear(id), worn: !!w && g.hero.gear.body === id, offJob: j?.offJob?.() ?? null, skillLockAll: j ? Object.keys(j.T || {}).length : null }; }, lv.id);
  ok('game staff: an over-level body piece (any job\'s clothes) is worn', lvA.can && lvA.worn, lvA);
  const jobs = await pn.evaluate(async () => {
    const g = __g, J = g.jobs; if (!J?.skillLock) return { none: true };
    const { JOB_SKILLS } = await import('/js/online/jobskills.js').catch(() => ({}));
    const ids = Object.keys(JOB_SKILLS || {}); const locked = (r) => ids.filter((id) => ['job', 'tier', 'path'].includes(J.skillLock(id))).length;
    const staffNow = locked(); g.staff.setRole(null); const playerNow = locked(); g.staff.setRole('admin');
    return { n: ids.length, staffNow, playerNow, job: J.job?.() ?? null };
  });
  ok('game staff: no job / tier / path lock on any job\'s skill for staff (a player keeps them)', jobs.none || (jobs.staffNow === 0 && (jobs.job == null || jobs.playerNow > 0)), jobs);
  // the Seraph set
  const ang = await say(pn, '/angel');
  const set = await pn.evaluate(async () => {
    const g = __g, r = g.player.rig; let light = 0, aura = 0, auraMax = 0; const { AURA } = await import('/js/online/staffgear.js');
    r.root.traverse((o) => { if (o.userData.light) light++; if (o.userData.aura) { aura++; auraMax = Math.max(auraMax, o.material.uniforms?.uK?.value ?? 0); } });
    const blades = [r.weaponR, r.weaponL].filter(Boolean);
    let bladeLight = 0; for (const b of blades) b.traverse((o) => { if (o.userData.light) bladeLight++; });
    return { asked: __calls.some(([f]) => f === 'staff_outfit'), gear: g.hero.gear, weapon: g.hero.weapon, wings: r.wings?.length || 0, flight: r.wingFlight, blades: blades.length, bladeLight, light, aura, auraMax, aura0: AURA.strength,
      trail: (await import('/js/rpg.js')).WEAPONS[g.hero.weapon]?.trail || null };
  });
  ok('game staff: /angel asks the server (staff_outfit) and puts the whole set on', ang.length === 1 && set.asked && /^sa_staff_robe/.test(set.gear.body) && /^sa_staff_halo/.test(set.gear.head) && /^sa_staff_sandals/.test(set.gear.feet) && /^sa_staff_wings/.test(set.gear.back) && /^sa_staff_blades/.test(set.weapon), set);
  ok('game staff: the set renders: two wings that fly, a blade of light in each hand, its light parts', set.wings === 2 && set.flight === true && set.blades === 2 && set.bladeLight >= 4 && set.light > 20, set);
  ok('game staff: the soft glow is there and soft (a rim, additive, under .45 at its brightest)', set.aura >= 1 && set.auraMax > 0 && set.auraMax <= .45 && set.aura0 <= .4, set);
  const names = await pn.evaluate(async () => { const { BASES } = await import('/js/catalog.js'); const S = await import('/js/online/staffitems.js'); return S.STAFF_IDS.every((id) => ['he', 'en', 'es'].every((l) => BASES[id].name?.[l] && BASES[id].desc?.[l])) && S.STAFF_IDS.every((id) => BASES[id].noRoll && BASES[id].staffOnly); });
  ok('game staff: the five pieces are registered items, named in he/en/es, never rolled', names);
  const icons = await pn.evaluate(async () => { const { iconFor } = await import('/js/weapons.js'); const S = await import('/js/online/staffitems.js');
    const urls = await Promise.all(S.STAFF_IDS.map(S.staffGiveId).map((id) => Promise.race([iconFor(id), new Promise((r) => setTimeout(() => r('timeout'), 150000))])));
    return urls.map((u) => (typeof u === 'string' && u.startsWith('data:image') && u.length > 400) || String(u).slice(0, 20)); });
  ok('game staff: each piece has an icon (drawn from its model)', icons.length === 5 && icons.every((x) => x === true), icons);
  if (process.env.SHOTS) await pn.screenshot({ path: path.join(process.env.SHOTS, 'staff_test_on.png'), timeout: 180000 }).catch(() => {});
  if (process.env.SHOTS) { // a close look at the wings and blades (only for the eye; no check)
    await pn.evaluate(() => { __g.cam.zoom = .22; __g.cam.autoZoom = 1; __g.cam.pitch = .32; }); await pn.waitForTimeout(2500);
    await pn.screenshot({ path: path.join(process.env.SHOTS, 'staff_test_close.png'), timeout: 180000 }).catch(() => {});
    await pn.evaluate(() => { __g.cam.yaw = (__g.cam.yaw || 0) + Math.PI; }); await pn.waitForTimeout(2500);
    await pn.screenshot({ path: path.join(process.env.SHOTS, 'staff_test_back.png'), timeout: 180000 }).catch(() => {});
  }
  // /max /skill
  const mx = await say(pn, '/max');
  const mxs = await pn.evaluate(() => ({ asked: __calls.filter(([f]) => f === 'staff_max').length, level: __g.hero.level }));
  ok('game staff: /max -> staff_max on the server, level 300 on the page', mx.length === 1 && mxs.asked === 1 && mxs.level === 300, [mx, mxs]);
  const sk = await say(pn, '/skill');
  const sks = await pn.evaluate(async () => { const { SKILLS } = await import('/js/rpg.js'); const c = __calls.find(([f]) => f === 'staff_learn_all'); const all = Object.keys(SKILLS); return { asked: !!c, more: c?.[1].p_more.length, all: all.length, have: all.filter((s) => __g.hero.skills.includes(s)).length }; });
  ok('game staff: /skill -> staff_learn_all with every skill id, and she knows (nearly) all of them', sk.length === 1 && sks.asked && sks.more === sks.all && sks.have >= sks.all * .9, sks);
  // /tp
  const tp = await say(pn, '/tp 60 -35');
  await sleep(1500);
  const tps = await pn.evaluate(() => ({ asked: __calls.some(([f, a]) => f === 'staff_command' && a.p_kind === 'tp' && a.p_detail.x === 60), x: __g.player.pos.x, z: __g.player.pos.z }));
  ok('game staff: /tp x z -> logged on the server (staff_command tp), she is there', tp.length === 1 && tps.asked && Math.hypot(tps.x - 60, tps.z + 35) < 12, tps);
  const sm = await say(pn, '/tp Dolon');
  ok('game staff: /tp name -> staff_command summon with her position', sm.length === 1 && /summoned/.test(sm[0]) && await pn.evaluate(() => __calls.some(([f, a]) => f === 'staff_command' && a.p_kind === 'summon' && a.p_target === 'Dolon' && Number.isFinite(a.p_detail.x))), sm);
  const gt = await say(pn, '/tp to Dolon'); await sleep(1500);
  const gts = await pn.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z }));
  ok('game staff: /tp to name -> staff_command goto, she goes to where the server says the target is', gt.length === 1 && Math.hypot(gts.x - 41.5, gts.z - 31.5) < 12, [gt, gts]);
  const kl = await say(pn, '/kill Dolon'), nb = await say(pn, '/kill Nobody');
  ok('game staff: /kill name -> staff_command kill; an unknown name -> "no player by that name"', kl.length === 1 && /fallen/.test(kl[0]) && nb.length === 1 && /no player/i.test(nb[0]), [kl, nb]);
  const tpm = await say(pn, '/tp');
  await pn.evaluate(() => { window.__mapO = null; const was = __g.ui.openMap; __g.ui.openMap = (x) => { window.__mapO = { ground: typeof x?.onGround }; __g.ui.openMap = was; return was.call(__g.ui, x); }; });
  await pn.evaluate(() => __g.ui.mapBtn?.click()); await sleep(1000);
  const mapG = await pn.evaluate(() => ({ opened: !!window.__mapO, ground: window.__mapO?.ground }));
  await pn.evaluate(() => { if (__g.ui.mapOpen) __g.ui.closeMap(); }); await sleep(400);
  ok('game staff: /tp alone turns the map\'s teleport mode on (a click on open ground goes there)', /Teleport mode/.test(tpm[0] || '') && mapG.opened && mapG.ground === 'function', [tpm, mapG]);
  await say(pn, '/tp');
  // the server's word to this page: only unsigned
  const ob = await pn.evaluate(async () => {
    const f = __chat.subs.get('player:c-me'); if (!f) return { none: true };
    const p = __g.player, x0 = p.pos.x, z0 = p.pos.z;
    f({ k: 'summon', x: 60, z: -35, by: 'Mallory' }, { signed: true, event: 'staff_cmd' }); await new Promise((r) => setTimeout(r, 1200));
    const signedMoved = Math.hypot(p.pos.x - x0, p.pos.z - z0) > 5;
    f({ k: 'summon', x: 60, z: -35, by: 'Hermes' }, { signed: false, event: 'staff_cmd' });
    for (let i = 0; i < 60 && Math.hypot(p.pos.x - 61.2, p.pos.z + 36.2) > 12; i++) await new Promise((r) => setTimeout(r, 250));
    return { signedMoved, moved: Math.hypot(p.pos.x - 61.2, p.pos.z + 36.2) < 12, at: [p.pos.x, p.pos.z], said: __said.map((s) => s[0]) };
  });
  ok('game: a signed (player-made) staff_cmd is ignored; the server\'s (unsigned) summon is obeyed', !ob.none && !ob.signedMoved && ob.moved, ob);
  const kill = await pn.evaluate(async () => { __g.staff.setRole(null); const f = __chat.subs.get('player:c-me'); f({ k: 'kill', by: 'x' }, { signed: true, event: 'staff_cmd' }); await new Promise((r) => setTimeout(r, 200)); const a = !!__g.player.dead; f({ k: 'kill', by: 'Hermes' }, { signed: false, event: 'staff_cmd' }); await new Promise((r) => setTimeout(r, 300)); return { signed: a, dead: !!__g.player.dead || __g.hero.hp <= 0 }; });
  ok('game: a server kill makes her fall; a signed one does not', !kill.signed && kill.dead, kill);
  // losing staff takes the set off
  const lost = await pn.evaluate(async () => { __role = null; await __g.staff.refresh(); __g.staff.unwear(); return { gear: Object.values(__g.hero.gear).filter((x) => /^sa_staff_/.test(x || '')).length, weapon: /^sa_staff_/.test(__g.hero.weapon) }; });
  ok('game: a role lost -> every Seraph piece comes off her', lost.gear === 0 && !lost.weapon, lost);
  ok('game: no page errors on the way', N.errors.length === 0, N.errors.slice(0, 3));
  await N.ctx.close();

  // ---- another player's figure: the set only when the server says that one is staff (avatars.js gearOf behind the gate,
  // drawn the way every other player's figure is: heroes.js wearGear)
  const O = await openGame(browser, PORT, { label: 'others', lvl: 20 });
  const po = O.page; await stub(po, null);
  const others = await po.evaluate(async () => {
    const S = await import('/js/online/staffitems.js'), A = await import('/js/online/avatars.js'), H = await import('/js/online/heroes.js');
    const set = { body: S.staffGiveId('sa_staff_robe'), head: S.staffGiveId('sa_staff_halo'), feet: S.staffGiveId('sa_staff_sandals'), back: S.staffGiveId('sa_staff_wings') };
    const hermes = { character_id: 'staff-hermes', gear: set }, dolon = { character_id: 'forger-dolon', gear: set };
    const first = [Object.keys(A.gearOf(hermes)).length, Object.keys(A.gearOf(dolon)).length]; // (not asked yet: shown bare)
    for (let i = 0; i < 240 && __calls.filter(([f]) => f === 'staff_characters').length === 0; i++) await new Promise((r) => setTimeout(r, 250));
    await new Promise((r) => setTimeout(r, 300));
    const scan = (p) => { const r = H.makeHero(null); H.wearGear(r, A.gearOf(p), {}); let light = 0, aura = 0; r.root.traverse((o) => { if (o.userData.light) light++; if (o.userData.aura) aura++; }); return { wings: r.wings?.length || 0, light, aura, gear: Object.keys(A.gearOf(p)).length }; };
    return { first, hermes: scan(hermes), dolon: scan(dolon), asked: __calls.filter(([f]) => f === 'staff_characters').map(([, a]) => a.p_ids).flat() };
  });
  ok('game others: a figure claiming the set is drawn bare until the server has answered', others.first.join() === '0,0', others.first);
  ok('game others: a staff player\'s Seraph set is drawn on her figure (wings, light, glow): others see it', others.hermes.gear === 4 && others.hermes.wings === 2 && others.hermes.light > 10 && others.hermes.aura >= 1, others);
  ok('game others: a non-staff player claiming the set is drawn without it (the server said no)', others.dolon.gear === 0 && others.dolon.wings === 0 && others.dolon.light === 0 && others.asked.includes('forger-dolon') && others.asked.includes('staff-hermes'), others);
  const mine = await po.evaluate(async () => { __role = 'gm'; await __g.staff.refresh(); __g.staff.putOn(); let m = null; for (let i = 0; i < 120 && !(m = window.__rt?._test?.mine?.())?.gear?.back; i++) await new Promise((r) => setTimeout(r, 500)); /* (her presence: once a second, on the frame) */ return { back: m?.gear?.back || null, weapon: m?.weapon || null }; });
  ok('game others: her presence carries the set she wears (what other pages draw)', /^sa_staff_wings/.test(mine.back || '') && /^sa_staff_blades/.test(mine.weapon || ''), mine);
  ok('game others: no page errors', O.errors.length === 0, O.errors.slice(0, 3));
  await O.ctx.close();
}

// ------------------------------------------------------------------------------------------------ the select
if (want('select')) {
  await up();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.route((u) => u.pathname === '/__staffselect.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/style.css"></head><body></body></html>' }));
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/__staffselect.html?lang=en&selpose=cross,play,ready,lean`, { waitUntil: 'load', timeout: 120000 });
  const sel = await page.evaluate(async () => {
    await import('/js/rpg.js'); const C = await import('/js/catalog.js'); const S = await import('/js/online/staffitems.js'); S.registerStaffItems();
    const SA = await import('/js/online/sanctuary.js'), SP = await import('/js/online/selectposes.js'), THREE = await import('/js/three.module.min.js');
    const now = new Date().toISOString();
    const row = (slot, name, gear, weapon) => ({ id: 'c' + slot, slot, name, level: 50, exp: 0, appearance: null, portrait_png: 'x', portrait_at: now, updated_at: now, gear, weapon });
    const rows = [row(0, 'Plain', {}, 'village_blade'), row(1, 'Winged', { back: C.makeId('sa_nike_triumph', 200, 1) }, 'village_blade'),
      row(2, 'Seraph', { back: S.staffGiveId('sa_staff_wings'), body: S.staffGiveId('sa_staff_robe'), head: S.staffGiveId('sa_staff_halo'), feet: S.staffGiveId('sa_staff_sandals') }, S.staffGiveId('sa_staff_blades')),
      row(3, 'Leaner', { back: C.makeId('sa_nike_triumph', 200, 1) }, 'village_blade')]; // (Roy 2.11: leaning on its column, a winged hero stands, wings folded)
    window.__S = SA.openSanctuary(document.body, { client: { select: async () => rows, rpc: async () => null, user: { id: 'u', username: 'u' } }, hour: 10, select: 'c0' });
    for (let i = 0; i < 60 && !window.__S.state.loaded; i++) await new Promise((r) => setTimeout(r, 200));
    await new Promise((r) => setTimeout(r, 1500));
    const H = document.querySelector('#title .heroes').__sp, v = new THREE.Vector3();
    const look = (i) => { const r = H.rig(i); r.root.updateWorldMatrix(true, true); const knees = [r.kneeL, r.kneeR].map((k) => k.getWorldPosition(v).y); const wz = (r.wings || []).map((p) => +p.rotation.z.toFixed(3));
      let span = 0; for (const p of r.wings || []) span = Math.max(span, p.scale.x * Math.abs(p.children[0]?.scale.x || 1));
      return { t: +H.pose(i).t.toFixed(3), fly: H.pose(i).fly, knee: Math.min(...knees), bodyY: r.body.position.y, wz, span, stage: document.querySelectorAll('#title .heroes canvas')[i].dataset.stage || '' }; };
    const a = [0, 1, 2, 3].map(look);
    for (let i = 0; i < 80 && H.pose(1).t < a[1].t + .4; i++) await new Promise((r) => setTimeout(r, 250)); // (the select's own frames: slow on a busy machine)
    const b = [0, 1, 2, 3].map(look);
    for (let i = 0; i < 80 && H.pose(1).t < b[1].t + .3; i++) await new Promise((r) => setTimeout(r, 250)); // (a third look: two can fall either side of a beat's top)
    const c = [0, 1, 2, 3].map(look);
    const win = [...document.querySelectorAll('#title .swin')].map((w) => parseFloat(w.style.top));
    // (Roy 2.11: no pair, at no point of its beat, over the hero beside it) the widest each flying pair reaches over a whole
    // stroke, measured from the rig, against the room its bay leaves (SEL_WING.half: a bay less a hero's half-width)
    const reach = [1, 2].map((i) => { const r = H.rig(i), P = r._sp, t0 = P.t; let m = 0; const fx = P.fixedT; P.fixedT = true;
      for (let k = 0; k < 16; k++) { P.t = t0 + k / 16 * 2 * Math.PI / SP.SEL_WING.rate; SP.poseAt(r, P.s, 1); r.root.updateMatrixWorld(true); const inv = r.root.matrixWorld.clone().invert();
        for (const p of r.wings) p.traverse((o) => { if (!o.isMesh || o.userData.outline) return; const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const bb = g.boundingBox; for (let q = 0; q < 8; q++) { v.set(q & 1 ? bb.max.x : bb.min.x, q & 2 ? bb.max.y : bb.min.y, q & 4 ? bb.max.z : bb.min.z).applyMatrix4(o.matrixWorld).applyMatrix4(inv); m = Math.max(m, Math.abs(v.x)); } }); }
      P.t = t0; P.fixedT = fx; return +m.toFixed(3); });
    // (v5: "the folded wings must show on BOTH sides of the back") how far each folded wing reaches out to its own side of her middle
    const lean = (() => { const r = H.rig(3); r.root.updateMatrixWorld(true); const inv = r.root.matrixWorld.clone().invert(), mx = r.wingMount.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv).x;
      // each folded wing's reach past her back's middle, to the left and to the right (in her frame)
      const xs = r.wings.map((p) => { let lo = 0, hi = 0; p.traverse((o) => { if (!o.isMesh || o.userData.outline) return; const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const bb = g.boundingBox;
        for (let q = 0; q < 8; q++) { v.set(q & 1 ? bb.max.x : bb.min.x, q & 2 ? bb.max.y : bb.min.y, q & 4 ? bb.max.z : bb.min.z).applyMatrix4(o.matrixWorld).applyMatrix4(inv); lo = Math.min(lo, v.x - mx); hi = Math.max(hi, v.x - mx); } }); return [+lo.toFixed(2), +hi.toFixed(2)]; });
      const side = [Math.max(...xs.map((x) => -x[0])), Math.max(...xs.map((x) => x[1]))].map((x) => +x.toFixed(2)); // (how far wing reaches out on the left, and on the right)
      return { ground: !!r._ground, sweep: r.wings.map((p) => +Math.abs(p.rotation.y).toFixed(2)), side, xs }; })();
    const inkOf = () => { const fz = document.querySelector('#title .kfrieze'); if (!fz?.width) return 0; const d = fz.getContext('2d').getImageData(0, 0, fz.width, fz.height).data; let n = 0; for (let k = 3; k < d.length; k += 4) if (d[k] > 0) n++; return n / (d.length / 4); };
    for (let i = 0; i < 40 && !inkOf(); i++) await new Promise((r) => setTimeout(r, 250)); // (the emblem's art loads once)
    const fz = document.querySelector('#title .kfrieze'), ink = inkOf();
    const scr = { title: !!document.querySelector('#title .head.carved, #title h1.logo'), plate: !!document.querySelector('#title .shead'), icons: document.querySelectorAll('#title .sbot .ic, #title .sbot svg').length,
      buttons: [...document.querySelectorAll('#title .sbot .sb')].map((b) => b.textContent.trim()), frieze: fz ? { w: fz.width, h: fz.height, ink: +ink.toFixed(3) } : null };
    return { look: scr, a, b, c, win, reach, half: SP.SEL_WING.half, lean, cap: SP.SEL_WING.cap, dbg: { rm: matchMedia('(prefers-reduced-motion: reduce)').matches, hidden: document.hidden, conn: window.__S.state.loaded } };
  });
  ok('select: a hero without wings stands on her plinth', sel.a[0].fly === false && sel.a[0].knee < .6 && sel.a[0].stage === '', sel.a[0]);
  ok('select: a hero on flight wings flies: lifted off the plinth (her knees ~.3 m higher; v5: a little lower than in the world)', sel.a[1].fly === true && sel.a[1].bodyY > .2 && sel.a[1].knee > sel.a[0].knee + .25, sel.a[1]);
  ok('select: the Seraph flies too, on its own wider canvas', sel.a[2].fly === true && sel.a[2].knee > sel.a[0].knee + .25 && sel.a[2].stage === 'winged' && sel.a[1].stage === 'winged', sel.a[2]);
  ok('select: a winged hero leaning on its column stands on its plinth, its wings folded back and down, showing on both sides of her back (Roy 2.11, v5)', sel.a[3].fly === false && sel.c[3].fly === false && sel.a[3].knee < .6 && sel.lean.ground && sel.lean.sweep.every((y) => y > .6 && y < 1.2) && sel.lean.side.every((x) => x > .45), [sel.a[3], sel.lean]);
  ok('select: a flying pair never reaches over the hero beside it, at any point of its stroke (Roy 2.11)', sel.reach.every((m) => m > .3 && m <= sel.half), [sel.reach, sel.half]);
  ok('select: their wings beat (the idle moves them)', [1, 2].every((i) => [[sel.a, sel.b], [sel.b, sel.c], [sel.a, sel.c]].some(([p, q]) => p[i].wz.some((z, k) => Math.abs(z - q[i].wz[k]) > .01))), [sel.a, sel.b, sel.c].map((s) => s.map((x) => [x.t, x.wz])).concat([sel.dbg]));
  ok('select: the great wings are brought within the bay (drawn size at most the cap)', sel.a[2].span <= sel.cap + 1e-6 && sel.a[1].span <= sel.cap + 1e-6, [sel.a[2].span, sel.a[1].span]);
  ok('select: a flying hero\'s window rises clear of her head (Roy 2.11: the windows over the heroes again)', sel.win.length === 4 && sel.win[1] < sel.win[0] - 20 && sel.win[2] < sel.win[0] - 20 && Math.abs(sel.win[3] - sel.win[0]) < 2, sel.win);
  if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'staff_test_select.png'), timeout: 180000 }).catch(() => {});
  ok('select (Roy 2.11): no title over the temple and no "Your characters" plate', !sel.look.title && !sel.look.plate, sel.look);
  ok('select (Roy 2.11): the annex\'s buttons are text only', sel.look.icons === 0 && sel.look.buttons.join() === 'Create character,Settings,Delete character,Sign out', sel.look.buttons);
  ok('select (Roy 2.11): the emblem is carved along the frieze (its own canvas, drawn on)', !!sel.look.frieze && sel.look.frieze.w > 1000 && sel.look.frieze.ink > .2, sel.look.frieze);
  ok('select: no page errors', errors.length === 0, errors.slice(0, 2));
  await ctx.close();
}

if (browser) await browser.close();
if (srv) srv.close();
const { pass, fail } = tally();
console.log(`STAFF: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
