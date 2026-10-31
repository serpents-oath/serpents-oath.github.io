// BETA ONLINE Phase I (social: friends, parties, guilds) against a local Supabase stand-in (server/supabase/test/stack.mjs)
// and in the real game in headless Chromium:
//   1. the rules: the client's numbers agree with the server's; the party EXP share (Roy 26.10: 60 EXP, 2 members ->
//      62.4 in all, 31.2 each; +4% of the base for each member beyond the first, linear, up to 8); who shares (same zone)
//   2. every RPC's rules: by name, the 8 cap, a non-leader's kick refused, the guild fee taken exactly once and refused
//      without enough drachmas, the emblem checked, ranks, friends, soft flags, online status
//   3. privacy: one player can neither read nor change another's groups (direct table reads, foreign character ids,
//      foreign invites, anon)
//   4. the game: P / G / B open the windows (not while typing; the campaign keeps P on pause), the invite cards, the
//      right-click actions, party HP over heads, the party EXP share in play, the guild master and the emblem editor
//      drawn with the mouse and saved; screenshots of each window and of the editor
//   node tests/online_social.mjs      (docker + psql; its own static server on PORT, default 54470; stack ports 54460-54463)
// Prints one line per check and "ONLINE SOCIAL: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { startStack } from '../server/supabase/test/stack.mjs';
import { createClient } from '../js/online/client.js';
import { partyTotal, partyShare, sharers, SERVER_COPY, PARTY_MAX, GUILD_FEE } from '../js/online/social/rules.js';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 54470);
const GAME = `http://localhost:${PORT}/index.html`;
const SHOTS = process.env.SHOTS || path.join(os.tmpdir(), 'online_social_shots'); // (env SHOTS: where the screenshots go)
const DOMAIN = 'players.serpents-oath.invalid';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const errCode = async (p) => { try { await p; return 'NO_ERROR'; } catch (e) { return e.code || String(e.message); } };
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
function png(w, h, noise = false) { // a real PNG of w x h, as base64
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const t = Buffer.from(type), len = Buffer.alloc(4), c = Buffer.alloc(4); len.writeUInt32BE(data.length); c.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 0;
  const rows = Buffer.alloc((w + 1) * h); for (let i = 0; i < rows.length; i++) rows[i] = i % (w + 1) === 0 ? 0 : noise ? (Math.random() * 256) | 0 : 128;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]).toString('base64');
}

// ============================================================== 1. the rules (pure)
{
  ok('EXP: Roy\'s example, 60 EXP and 2 members -> 62.4 in all, 31.2 each', near(partyTotal(60, 2), 62.4) && near(partyShare(60, 2), 31.2), `${partyTotal(60, 2)} / ${partyShare(60, 2)}`);
  ok('EXP: alone the kill is the base', partyTotal(60, 1) === 60 && partyShare(60, 1) === 60);
  ok('EXP: +4% of the base per extra member, linear (8 -> x1.28)', near(partyTotal(100, 8), 128) && near(partyTotal(100, 5), 116) && near(partyTotal(100, 3) - partyTotal(100, 2), partyTotal(100, 8) - partyTotal(100, 7)));
  ok('EXP: split evenly (8 -> 16 each of 100)', near(partyShare(100, 8), 16) && near(partyShare(100, 4) * 4, partyTotal(100, 4)));
  ok('EXP: never more than 8 counted', near(partyTotal(100, 12), 128) && near(partyShare(100, 12), 16));
  ok('EXP: odd input is safe (0 or missing members = 1; no negative EXP)', partyTotal(60, 0) === 60 && partyTotal(-5, 3) === 0 && partyShare(60, undefined) === 60);
  const mem = [{ id: 'a', zone: 'world' }, { id: 'b', zone: 'world' }, { id: 'c', zone: 'realm:hades' }, { id: 'd', zone: null }];
  ok('EXP: only the members in the killer\'s zone share (decision: out of zone = nothing)', JSON.stringify(sharers(mem, 'world')) === '["a","b"]' && JSON.stringify(sharers(mem, 'realm:hades')) === '["c"]');
  ok('EXP: so 2 of 3 present split 60 as 31.2 each', near(partyShare(60, sharers(mem, 'world').length), 31.2));
}

// the game folder over http
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(PORT, r));
const s = await startStack({ base: +(process.env.OB_PORT_BASE || 54460), tag: process.env.OB_TAG || 'so54460', realtime: true, log: (m) => console.log('[stack]', m) }); // (with Realtime: the game's own realtime layer runs)
const client = (store = memStore()) => Object.assign(createClient({ url: s.url, key: s.keys.publishable, emailDomain: DOMAIN, storage: store }), { store });
const raw = async (method, p, { token, body } = {}) => {
  const h = { apikey: s.keys.publishable, 'content-type': 'application/json' }; if (token) h.authorization = 'Bearer ' + token;
  const r = await fetch(s.url + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { j = t; }
  return { status: r.status, body: j };
};
const tokenOf = (c) => JSON.parse(c.store.getItem('so-online-session')).access_token;
const sql = (q) => s.psql(q, { user: 'supabase_admin' });
const LOOK = { body: 'f', hair: 'f_braids', skin: 'skin_2', outfit: 'f_white_dress', weapon: 'sword' };
const mkChar = (c, name) => c.rpc('create_character', { p_name: name, p_appearance: LOOK });
let browser = null;

try {
  // ============================================================== the server's copy of the numbers; the migration itself
  {
    const cfg = JSON.parse(sql(`select value from private.online_config where key = 'social'`));
    ok('rules: the client\'s numbers agree with the server\'s (party 8, fee, guild and friends caps)', Object.entries(SERVER_COPY).every(([k, v]) => cfg[k] === v), JSON.stringify(cfg));
    const mig = readFileSync(path.join(ROOT, 'server/supabase/migrations/20261029120000_social.sql'), 'utf8');
    ok('migration: no destructive word anywhere (the live-apply tool blocks on it)', !/drop|delete/i.test(mig));
    let rerun = true; try { s.psql(null, { file: path.join(ROOT, 'server/supabase/migrations/20261029120000_social.sql') }); } catch (e) { rerun = String(e.message).slice(0, 200); }
    ok('migration: runs again safely', rerun === true, String(rerun));
    const { buildSetup, SETUP } = await import('../server/supabase/make-setup.mjs');
    ok('setup.sql is up to date with the migrations', readFileSync(SETUP, 'utf8') === buildSetup());
  }

  // ============================================================== accounts and characters
  const A = client(), B = client(), C = client();
  await A.register('soc_alice', 'alice-pass-11'); await B.register('soc_boaz', 'boaz-pass-111'); await C.register('soc_carol', 'carol-pass-11');
  const a = [], b = [];
  for (const n of ['Alkmene', 'Aias', 'Agave', 'Akastos', 'Arete']) a.push(await mkChar(A, n));
  for (const n of ['Bion', 'Briseis', 'Boreas', 'Baukis', 'Battos']) b.push(await mkChar(B, n));
  const c0 = await mkChar(C, 'Chloris');
  const as = (cl, ch) => ({ cl, id: ch.id, name: ch.name, rpc: (fn, args = {}) => cl.rpc(fn, { p_char: ch.id, ...args }) });
  const [A0, A1, A2, A3, A4] = a.map((x) => as(A, x)), [B0, B1, B2, B3, B4] = b.map((x) => as(B, x)), C0 = as(C, c0);
  const state = (P) => P.rpc('social_state', { p_zone: 'world' });

  // ============================================================== parties
  {
    ok('identity: a character of another account cannot be used (NOT_FOUND)', (await errCode(A.rpc('party_invite', { p_char: b[0].id, p_name: 'Aias' }))) === 'NOT_FOUND');
    ok('party: an unknown name is refused (NO_SUCH_NAME)', (await errCode(A0.rpc('party_invite', { p_name: 'Nobody Here' }))) === 'NO_SUCH_NAME');
    ok('party: yourself is refused (SELF)', (await errCode(A0.rpc('party_invite', { p_name: 'alkmene' }))) === 'SELF');
    const r = await A0.rpc('party_invite', { p_name: 'BION' });
    ok('party: invite by name, any case (BION -> Bion)', r?.ok && r.name === 'Bion' && !!r.invite_id);
    const again = await A0.rpc('party_invite', { p_name: 'Bion' });
    ok('party: a second invite to the same player refreshes the one waiting (no duplicates)', again.invite_id === r.invite_id);
    const sb = await state(B0);
    ok('party: the invitee sees it, with the inviter\'s name', sb.invites_in.length === 1 && sb.invites_in[0].from_name === 'Alkmene' && sb.invites_in[0].kind === 'party');
    ok('party: another player cannot answer an invite that is not theirs (INVITE_GONE)', (await errCode(C0.rpc('invite_answer', { p_invite: r.invite_id, p_accept: true }))) === 'INVITE_GONE');
    ok('party: nor another character of the same account', (await errCode(B1.rpc('invite_answer', { p_invite: r.invite_id, p_accept: true }))) === 'INVITE_GONE');
    const acc = await B0.rpc('invite_answer', { p_invite: r.invite_id, p_accept: true });
    let sa = await state(A0);
    ok('party: accepted -> a party of two, the inviter leads', acc.accepted && sa.party?.members.length === 2 && sa.party.leader_id === A0.id && sa.party.members.some((m) => m.id === B0.id && !m.leader));
    ok('party: an answered invite cannot be used again (INVITE_GONE)', (await errCode(B0.rpc('invite_answer', { p_invite: r.invite_id, p_accept: true }))) === 'INVITE_GONE');
    ok('party: a member who does not lead cannot invite (NOT_LEADER)', (await errCode(B0.rpc('party_invite', { p_name: 'Boreas' }))) === 'NOT_LEADER');
    ok('party: a non-leader\'s kick is refused (NOT_LEADER)', (await errCode(B0.rpc('party_kick', { p_name: 'Alkmene' }))) === 'NOT_LEADER');
    ok('party: a non-leader cannot hand the lead or disband (NOT_LEADER)', (await errCode(B0.rpc('party_promote', { p_name: 'Bion' }))) === 'NOT_LEADER' && (await errCode(B0.rpc('party_disband'))) === 'NOT_LEADER');
    ok('party: someone already in it (ALREADY_MEMBER)', (await errCode(A0.rpc('party_invite', { p_name: 'Bion' }))) === 'ALREADY_MEMBER');
    ok('party: someone in another party is refused (TARGET_IN_PARTY)', (await errCode(C0.rpc('party_invite', { p_name: 'Bion' }))) === 'TARGET_IN_PARTY');
    // the cap: 6 more accept (8), the 7th invited earlier finds it full
    const more = [A1, A2, A3, A4, B1, B2, B3];
    const inv = {}; for (const P of more) inv[P.name] = (await A0.rpc('party_invite', { p_name: P.name })).invite_id;
    for (const P of more.slice(0, 6)) await P.rpc('invite_answer', { p_invite: inv[P.name], p_accept: true });
    sa = await state(A0);
    ok('party: eight members', sa.party.members.length === PARTY_MAX, String(sa.party.members.length));
    ok('party: the 9th accept is refused (PARTY_FULL)', (await errCode(B3.rpc('invite_answer', { p_invite: inv[B3.name], p_accept: true }))) === 'PARTY_FULL');
    ok('party: a 9th invite is refused (PARTY_FULL)', (await errCode(A0.rpc('party_invite', { p_name: 'Battos' }))) === 'PARTY_FULL');
    ok('party: kicking someone not in it (NOT_A_MEMBER)', (await errCode(A0.rpc('party_kick', { p_name: 'Battos' }))) === 'NOT_A_MEMBER');
    await A0.rpc('party_kick', { p_name: 'Briseis' });
    sa = await state(A0);
    ok('party: the leader kicks by name (7 left, Briseis out)', sa.party.members.length === 7 && !sa.party.members.some((m) => m.name === 'Briseis'));
    ok('party: the kicked one sees no party', (await state(B1)).party === null);
    ok('party: a kick is a soft flag (the row stays, left_how = kicked)', sql(`select left_how from public.party_members where character_id = '${B1.id}'`) === 'kicked');
    await A0.rpc('party_promote', { p_name: 'Bion' });
    sa = await state(A0);
    ok('party: the lead handed to Bion', sa.party.leader_id === B0.id && (await errCode(A0.rpc('party_kick', { p_name: 'Aias' }))) === 'NOT_LEADER');
    await B0.rpc('party_leave');
    sa = await state(A0);
    ok('party: the leader leaves -> the longest-standing member leads', sa.party.leader_id === A0.id && sa.party.members.length === 6);
    await A0.rpc('party_disband');
    ok('party: disband -> nobody is in it, the party is flagged (not removed)', (await state(A1)).party === null && sql(`select count(*) from public.parties where disbanded_at is not null`) === '1' && +sql(`select count(*) from public.party_members`) >= 8);
    // two only: one leaves, the party ends; a decline
    const r2 = await A0.rpc('party_invite', { p_name: 'Bion' }); await B0.rpc('invite_answer', { p_invite: r2.invite_id, p_accept: true });
    await B0.rpc('party_leave');
    ok('party: two, one leaves -> it ends', (await state(A0)).party === null);
    const r3 = await A0.rpc('party_invite', { p_name: 'Bion' }); const d = await B0.rpc('invite_answer', { p_invite: r3.invite_id, p_accept: false });
    ok('party: a decline makes no party and is kept as declined', d.accepted === false && (await state(A0)).party === null && sql(`select answer from public.social_invites where id = '${r3.invite_id}'`) === 'declined');
    const r4 = await A0.rpc('party_invite', { p_name: 'Bion' }); await A0.rpc('invite_cancel', { p_invite: r4.invite_id });
    ok('party: the inviter can call an invite back', (await errCode(B0.rpc('invite_answer', { p_invite: r4.invite_id, p_accept: true }))) === 'INVITE_GONE');
    sql(`update public.social_invites set expires_at = now() - interval '1 second' where id = '${(await A0.rpc('party_invite', { p_name: 'Bion' })).invite_id}'`);
    ok('party: an expired invite is gone', (await state(B0)).invites_in.filter((i) => i.kind === 'party').length === 0);
  }

  // ============================================================== guilds
  let gid = null;
  {
    sql(`update public.characters set drachma = ${GUILD_FEE - 1} where id = '${A0.id}'`);
    const E = png(32, 32);
    ok('guild: refused without enough drachmas (NOT_ENOUGH_DRACHMA), nothing taken', (await errCode(A0.rpc('guild_create', { p_name: 'Argonauts', p_emblem: E }))) === 'NOT_ENOUGH_DRACHMA' && sql(`select drachma from public.characters where id = '${A0.id}'`) === String(GUILD_FEE - 1));
    sql(`update public.characters set drachma = 1200 where id = '${A0.id}'`);
    ok('guild: a name that breaks the character-name rules (GUILD_NAME_INVALID:LENGTH / CHARS)', (await errCode(A0.rpc('guild_create', { p_name: 'Ar' }))) === 'GUILD_NAME_INVALID:LENGTH' && (await errCode(A0.rpc('guild_create', { p_name: 'Argo<n>' }))) === 'GUILD_NAME_INVALID:CHARS');
    ok('guild: an emblem that is not a PNG (EMBLEM_INVALID)', (await errCode(A0.rpc('guild_create', { p_name: 'Argonauts', p_emblem: Buffer.from('GIF89a not a png at all, really not').toString('base64') }))) === 'EMBLEM_INVALID');
    ok('guild: an emblem over 256 x 256 (EMBLEM_INVALID)', (await errCode(A0.rpc('guild_create', { p_name: 'Argonauts', p_emblem: png(300, 20) }))) === 'EMBLEM_INVALID');
    ok('guild: an emblem over 30 KB (EMBLEM_TOO_LARGE)', (await errCode(A0.rpc('guild_create', { p_name: 'Argonauts', p_emblem: png(200, 200, true) }))) === 'EMBLEM_TOO_LARGE');
    ok('guild: the failed tries took nothing', sql(`select drachma from public.characters where id = '${A0.id}'`) === '1200');
    const g = await A0.rpc('guild_create', { p_name: 'Argonauts', p_emblem: 'data:image/png;base64,' + E });
    gid = g.guild_id;
    ok('guild: founded; the fee taken on the server (1200 -> 700)', g.ok && g.fee === GUILD_FEE && sql(`select drachma from public.characters where id = '${A0.id}'`) === String(1200 - GUILD_FEE));
    ok('guild: a second try (a retried click) is refused and charges nothing (ALREADY_IN_GUILD)', (await errCode(A0.rpc('guild_create', { p_name: 'Argonauts II' }))) === 'ALREADY_IN_GUILD' && sql(`select drachma from public.characters where id = '${A0.id}'`) === String(1200 - GUILD_FEE));
    // two at once from one character: one guild, one fee
    sql(`update public.characters set drachma = 1200 where id = '${B0.id}'`);
    const both = await Promise.all([errCode(B0.rpc('guild_create', { p_name: 'Myrmidons' })), errCode(B0.rpc('guild_create', { p_name: 'Myrmidones' }))]);
    ok('guild: two founding calls at once -> one guild, the fee taken exactly once', both.filter((x) => x === 'NO_ERROR').length === 1 && sql(`select drachma from public.characters where id = '${B0.id}'`) === '700' && sql(`select count(*) from private.social_log where action = 'guild_create' and character_id = '${B0.id}'`) === '1', both.join());
    ok('guild: a taken name, any case (GUILD_NAME_TAKEN)', (await errCode(C0.rpc('guild_create', { p_name: 'ARGONAUTS' }))) === 'GUILD_NAME_TAKEN' || (sql(`update public.characters set drachma = 600 where id = '${C0.id}'`), (await errCode(C0.rpc('guild_create', { p_name: 'ARGONAUTS' }))) === 'GUILD_NAME_TAKEN'));
    let sg = (await state(A0)).guild;
    ok('guild: the state shows name, emblem (clean base64), leader rank', sg?.name === 'Argonauts' && sg.my_rank === 'leader' && sg.emblem === E && sg.emblem_v === 1 && sg.members.length === 1);
    // invites, ranks, kicks
    const gi = await A0.rpc('guild_invite', { p_name: 'aias' }); await A1.rpc('invite_answer', { p_invite: gi.invite_id, p_accept: true });
    const gi2 = await A0.rpc('guild_invite', { p_name: 'Agave' }); await A2.rpc('invite_answer', { p_invite: gi2.invite_id, p_accept: true });
    ok('guild: invite by name and accept -> members', (await state(A0)).guild.members.length === 3 && (await state(A1)).guild.my_rank === 'member');
    ok('guild: a member cannot invite (NOT_ALLOWED)', (await errCode(A1.rpc('guild_invite', { p_name: 'Akastos' }))) === 'NOT_ALLOWED');
    ok('guild: someone in another guild (TARGET_IN_GUILD)', (await errCode(A0.rpc('guild_invite', { p_name: 'Bion' }))) === 'TARGET_IN_GUILD');
    ok('guild: a member cannot kick (NOT_ALLOWED)', (await errCode(A1.rpc('guild_kick', { p_name: 'Agave' }))) === 'NOT_ALLOWED');
    ok('guild: a member cannot change ranks, the emblem, the leader or disband (NOT_LEADER)', (await errCode(A1.rpc('guild_set_rank', { p_name: 'Agave', p_rank: 'officer' }))) === 'NOT_LEADER'
      && (await errCode(A1.rpc('set_guild_emblem', { p_emblem: E }))) === 'NOT_LEADER' && (await errCode(A1.rpc('guild_promote_leader', { p_name: 'Aias' }))) === 'NOT_LEADER' && (await errCode(A1.rpc('guild_disband'))) === 'NOT_LEADER');
    ok('guild: an unknown rank (RANK_INVALID)', (await errCode(A0.rpc('guild_set_rank', { p_name: 'Aias', p_rank: 'king' }))) === 'RANK_INVALID');
    await A0.rpc('guild_set_rank', { p_name: 'Aias', p_rank: 'officer' });
    const gi3 = await A1.rpc('guild_invite', { p_name: 'Akastos' }); await A3.rpc('invite_answer', { p_invite: gi3.invite_id, p_accept: true });
    ok('guild: an officer invites', (await state(A0)).guild.members.length === 4);
    await A1.rpc('guild_kick', { p_name: 'Akastos' });
    ok('guild: an officer kicks a member', (await state(A0)).guild.members.length === 3 && (await state(A3)).guild === null);
    await A0.rpc('guild_set_rank', { p_name: 'Agave', p_rank: 'officer' });
    ok('guild: an officer cannot kick an officer (NOT_ALLOWED)', (await errCode(A1.rpc('guild_kick', { p_name: 'Agave' }))) === 'NOT_ALLOWED');
    ok('guild: the leader cannot leave while others stay (LEADER_MUST_TRANSFER)', (await errCode(A0.rpc('guild_leave'))) === 'LEADER_MUST_TRANSFER');
    const v2 = await A0.rpc('set_guild_emblem', { p_emblem: png(16, 16) });
    ok('guild: the leader changes the emblem (version 2), checked the same way', v2 === 2 && (await errCode(A0.rpc('set_guild_emblem', { p_emblem: png(257, 4) }))) === 'EMBLEM_INVALID');
    await A0.rpc('guild_promote_leader', { p_name: 'Aias' });
    sg = (await state(A0)).guild;
    ok('guild: the lead handed on; the old leader becomes an officer', sg.leader_id === A1.id && sg.my_rank === 'officer');
    await A0.rpc('guild_leave');
    ok('guild: leaving (soft flag)', (await state(A0)).guild === null && sql(`select left_how from public.guild_members where character_id = '${A0.id}' and guild_id = '${gid}'`) === 'left');
    const faces = await C.rpc('guild_faces', { p_ids: [gid] });
    ok('guild: any player sees a standing guild\'s public face (name and emblem only)', faces.length === 1 && faces[0].name === 'Argonauts' && Object.keys(faces[0]).sort().join() === 'emblem,emblem_v,id,name');
    await A1.rpc('guild_disband');
    ok('guild: disbanded (a flag); its name is free again', (await state(A2)).guild === null && sql(`select count(*) from public.guilds where id = '${gid}' and disbanded_at is not null`) === '1' && (await C.rpc('guild_faces', { p_ids: [gid] })).length === 0);
  }

  // ============================================================== friends and online status
  {
    ok('friends: an unknown name (NO_SUCH_NAME) and yourself (SELF)', (await errCode(A0.rpc('friend_add', { p_name: 'Zzz Nobody' }))) === 'NO_SUCH_NAME' && (await errCode(A0.rpc('friend_add', { p_name: 'Alkmene' }))) === 'SELF');
    const r = await A0.rpc('friend_add', { p_name: 'chloris' });
    ok('friends: add by name sends a request (not yet friends)', r.requested && (await state(A0)).friends.length === 0 && (await state(C0)).invites_in.some((i) => i.kind === 'friend' && i.from_name === 'Alkmene'));
    const r2 = await C0.rpc('friend_add', { p_name: 'Alkmene' });
    ok('friends: adding back accepts it -> friends both ways', r2.friends === true && (await state(A0)).friends.map((f) => f.name).join() === 'Chloris' && (await state(C0)).friends.map((f) => f.name).join() === 'Alkmene');
    ok('friends: already friends (ALREADY_FRIENDS)', (await errCode(A0.rpc('friend_add', { p_name: 'Chloris' }))) === 'ALREADY_FRIENDS');
    const fa = (await state(A0)).friends[0];
    ok('friends: online status (Chloris just asked for her state)', fa.online === true);
    sql(`update public.social_presence set seen_at = now() - interval '10 minutes' where character_id = '${C0.id}'`);
    ok('friends: offline after a while without a word', (await state(A0)).friends[0].online === false);
    const rq = await A0.rpc('friend_add', { p_name: 'Bion' }); await B0.rpc('invite_answer', { p_invite: rq.invite_id, p_accept: true });
    ok('friends: a request accepted from the list of invites', (await state(B0)).friends.some((f) => f.name === 'Alkmene'));
    await A0.rpc('friend_remove', { p_name: 'chloris' });
    ok('friends: removed by name, on both sides, as a soft flag', !(await state(A0)).friends.some((f) => f.name === 'Chloris') && !(await state(C0)).friends.length && sql(`select count(*) from public.friends where removed_at is not null`) === '2');
    ok('friends: removing again (NOT_FRIENDS)', (await errCode(A0.rpc('friend_remove', { p_name: 'Chloris' }))) === 'NOT_FRIENDS');
  }

  // ============================================================== privacy: another player's groups
  {
    const p = await A0.rpc('party_invite', { p_name: 'Aias' }); await A1.rpc('invite_answer', { p_invite: p.invite_id, p_accept: true });
    const g = await A2.rpc('guild_create', { p_name: 'Hoplites' }).catch(async () => { sql(`update public.characters set drachma = 900 where id = '${A2.id}'`); return A2.rpc('guild_create', { p_name: 'Hoplites' }); });
    const tC = tokenOf(C);
    let leaks = [];
    for (const t of ['parties', 'party_members', 'guilds', 'guild_members', 'friends', 'social_invites', 'social_presence']) {
      const r = await raw('GET', `/rest/v1/${t}?select=*`, { token: tC });
      if (r.status === 200 && Array.isArray(r.body) && r.body.length) leaks.push(t + ':' + r.body.length);
      const w = await raw('POST', `/rest/v1/${t}`, { token: tC, body: {} });
      if (w.status < 300) leaks.push(t + ':write');
      const u = await raw('PATCH', `/rest/v1/${t}?id=not.is.null`, { token: tC, body: { disbanded_at: null } });
      if (u.status < 300 && u.status !== 204) leaks.push(t + ':patch' + u.status);
    }
    ok('privacy: no table is readable or writable through the API', !leaks.length, leaks.join());
    const anon = await raw('POST', '/rest/v1/rpc/social_state', { body: { p_char: A0.id } });
    ok('privacy: signed-out callers get nothing', anon.status >= 400);
    const sc = await state(C0);
    ok('privacy: another player\'s state shows none of A\'s party, guild or invites', sc.party === null && sc.guild === null && !JSON.stringify(sc).includes(A1.id));
    ok('privacy: C cannot act with A\'s character (kick, disband, leave, invite, rank, emblem)', (await Promise.all([
      C.rpc('party_kick', { p_char: A0.id, p_name: 'Aias' }), C.rpc('party_disband', { p_char: A0.id }), C.rpc('party_leave', { p_char: A1.id }),
      C.rpc('guild_invite', { p_char: A2.id, p_name: 'Chloris' }), C.rpc('guild_set_rank', { p_char: A2.id, p_name: 'Agave', p_rank: 'officer' }),
      C.rpc('set_guild_emblem', { p_char: A2.id, p_emblem: png(8, 8) }), C.rpc('social_state', { p_char: A0.id }), C.rpc('guild_disband', { p_char: A2.id }),
    ].map(errCode))).every((x) => x === 'NOT_FOUND'));
    ok('privacy: C\'s own character cannot kick in A\'s party (NOT_IN_PARTY) or guild (NOT_IN_GUILD)', (await errCode(C0.rpc('party_kick', { p_name: 'Aias' }))) === 'NOT_IN_PARTY' && (await errCode(C0.rpc('guild_kick', { p_name: 'Agave' }))) === 'NOT_IN_GUILD');
    ok('privacy: A\'s party and guild are as they were', (await state(A0)).party?.members.length === 2 && (await state(A2)).guild?.name === 'Hoplites' && !!g);
    await A0.rpc('party_leave'); // (ends that party)
  }

  // ============================================================== 4. the game
  const { chromium } = await import(PW);
  await mkdir(SHOTS, { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const configJs = `export const SUPABASE_URL = ${JSON.stringify(s.url)}; export const SUPABASE_KEY = ${JSON.stringify(s.keys.publishable)}; export const EMAIL_DOMAIN = ${JSON.stringify(DOMAIN)};`;
  async function play(cl, ch, q = '') {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
    await ctx.route('**/js/online/config.js', (route) => route.fulfill({ contentType: 'text/javascript', body: configJs }));
    if (cl) await ctx.addInitScript((sess) => localStorage.setItem('so-online-session', sess), cl.store.getItem('so-online-session'));
    const page = await ctx.newPage(); const errors = [];
    page.on('crash', () => console.log('PAGECRASH (the renderer died: out of memory on a busy machine?)')); page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
    await page.goto(`${GAME}?play=1&nohow=1${/lang=/.test(q) ? '' : '&lang=en'}&hour=12&place=elaia&dx=8&dz=4&story=ch1&done=p_night,p_shop&${q}`, { waitUntil: 'commit', timeout: 300000 });
    await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 600000 });
    // (the campaign's story=ch1 used to place her may open with a line or two: moved on, as tests/r33_ui.mjs does, so
    // the game is free to play; online play proper has no story scene)
    await page.evaluate(async () => { for (let i = 0; i < 1200 && (__g.cutscene || __g.ui._adv); i++) { __g.ui._adv?.(); await new Promise((r) => setTimeout(r, 100)); } });
    if (ch) {
      await page.waitForFunction(() => !!window.__social, null, { timeout: 60000 });
      // (Phase C/D's "Enter world" sets this: js/main.js startOnline)
      await page.evaluate((c) => { __g.onlineChar = { id: c.id, name: c.name }; }, { id: ch.id, name: ch.name });
      // the realtime layer (js/online/layer.js) follows: connected as this character, the menu up; then the test kit
      // (tests/online_rt_testkit.js: other players in this tab only, on the real layer)
      await page.waitForFunction((id) => window.__rt?.meId() === id && __rt.status === 'on' && !!__rt.layer?.menu, ch.id, { timeout: 300000, polling: 500 });
      await page.evaluate(() => import('/tests/online_rt_testkit.js'));
      await page.evaluate(() => __social.refresh());
    }
    await sleep(800);
    return { ctx, page, errors };
  }
  const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, name), timeout: 180000 });
  // (the machine running this may be busy: a few frames a second. So buttons are clicked in the page (their own click
  // handlers, as a mouse would), and every check waits for its condition instead of a fixed pause. The emblem is still
  // drawn with the real mouse.)
  const until = async (page, fn, arg, t = 60000) => { try { await page.waitForFunction(fn, arg, { timeout: t, polling: 200 }); return true; } catch { return false; } };
  const tap = async (page, sel) => { await page.waitForSelector(sel, { state: "attached", timeout: 60000 }); await page.$eval(sel, (el) => el.click()); };
  const setVal = (page, sel, v) => page.$eval(sel, (el, v) => { el.focus(); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); }, v);
  const winsAre = (page, want, t = 30000) => until(page, (w) => [...document.querySelectorAll(".sowin")].map((e) => e.id).sort().join() === w, want, t);
  const frames = (page, n = 3) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const poll = async (fn, t = 30000) => { const end = Date.now() + t; for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await sleep(300); } };
  const wins = (page) => page.evaluate(() => [...document.querySelectorAll('.sowin')].map((e) => e.id).sort().join());

  // the campaign keeps P on pause and has none of this
  {
    const { ctx, page } = await play(null, null, 'mode=campaign&nosave=1');
    const k = await page.evaluate(async () => { const m = await import('./js/keys.js'); return [m.keys.actionOf('KeyP'), m.keys.actionOf('KeyG'), m.keys.actionOf('KeyB'), m.ACTIONS.some((x) => x.id === 'party')]; });
    ok('campaign: P still pauses, G and B unbound, no social actions', k[0] === 'pause' && k[1] === null && k[2] === null && k[3] === false, JSON.stringify(k));
    await page.keyboard.press('KeyG'); await frames(page, 4);
    ok('campaign: no social window, no social module', (await wins(page)) === '' && !(await page.evaluate(() => !!window.__social || !!__g.partyExp)));
    await ctx.close();
  }

  // Alkmene in Elaia; Bion (B0) stands beside her (another player, through the realtime layer)
  sql(`update public.characters set drachma = 800 where id = '${A4.id}'`);
  const H = A4; // Arete: no party, no guild yet
  const { ctx, page, errors } = await play(A, a[4], 'mode=online');
  // waiting for her: a party invite from Bion and a friend request from Chloris; a guild invite from Agave's Hoplites
  // (sent once the game is up: a party invite lasts 5 minutes, and a busy machine can take that long to load Elaia)
  await B0.rpc('party_invite', { p_name: 'Arete' });
  await C0.rpc('friend_add', { p_name: 'Arete' });
  await A2.rpc('guild_invite', { p_name: 'Arete' });
  await page.evaluate(() => __social.refresh()); await until(page, () => document.querySelectorAll('.soinvcard').length === 3);
  {
    const k = await page.evaluate(async () => { const m = await import('./js/keys.js'); return [m.keys.actionOf('KeyP'), m.keys.actionOf('KeyG'), m.keys.actionOf('KeyB'), m.keys.keyOf('pause'), m.keys.actionOf('Escape')]; });
    ok('online: P party, G guild, B friends (P left the pause; Escape still pauses)', k.join() === 'party,guild,friends,,pause', JSON.stringify(k));
    const mig = await page.evaluate(async () => { const { keys } = await import('./js/keys.js'); keys.load({ v: 3, map: { KeyW: 'up', KeyP: 'pause', KeyG: 'skill7' } }); const a = [keys.actionOf('KeyP'), keys.actionOf('KeyG'), keys.actionOf('KeyB'), keys.keysOf('guild').length]; keys.load({ v: 4, map: { KeyW: 'up' } }); const b = keys.keysOf('party').length; keys.reset(); return { a, b, json: keys.toJSON() }; });
    ok('online keys: a table saved before the social windows gets P and B; a key the player gave away (G) stays theirs; a v4 table keeps its choice', mig.a.join() === 'party,skill7,friends,0' && mig.b === 0 && mig.json === null, JSON.stringify(mig));
    const cards = await page.evaluate(() => [...document.querySelectorAll('.soinvcard')].map((c) => c.dataset.kind).sort().join());
    ok('invites: three cards at the top (party, guild, friend)', cards === 'friend,guild,party', cards);
    await shot(page, 'invite_cards.png');
  }
  // (the two other players' ids for the page)
  await page.evaluate(([b0, c0]) => { window.__B0 = b0; window.__C0 = c0; const p = __g.player.pos; __rtStub.addPlayer({ character_id: b0.id, name: 'Bion', level: 6, x: p.x + 2.2, z: p.z - 1.4, hp: 70, maxHp: 140, zone: 'world', facing: -2.4 }); __rtStub.addPlayer({ character_id: c0.id, name: 'Chloris', level: 3, x: p.x - 2.4, z: p.z - 1.6, hp: 90, maxHp: 90, zone: 'world', facing: 2.4 }); }, [{ id: B0.id }, { id: C0.id }]);
  {
    // accept the party card
    await tap(page, '.soinvcard[data-kind=party] [data-a=yes]'); await until(page, () => __social.state()?.party?.members?.length === 2);
    let st = await page.evaluate(() => __social.state());
    ok('invites: accepting the card joins Bion\'s party (on the server)', st.party?.members.length === 2 && st.party.leader_id === B0.id && (await state(B0)).party?.members.some((m) => m.id === H.id));
    await tap(page, '.soinvcard[data-kind=friend] [data-a=yes]'); await until(page, () => __social.state()?.friends?.some((f) => f.name === 'Chloris'));
    st = await page.evaluate(() => __social.state());
    ok('invites: accepting the friend card -> Chloris is a friend', st.friends.some((f) => f.name === 'Chloris'));
    await tap(page, '.soinvcard[data-kind=guild] [data-a=no]'); await until(page, () => !__social.state()?.invites_in?.length);
    ok('invites: declining the guild card', !(await page.evaluate(() => __social.state().invites_in.length)) && (await state(H)).guild === null);
    // the line over heads: Bion (party) shows his HP in the party's look, Chloris (not) her name and only the quiet bar
    // (Roy 28.10 "each other's HP", js/online/overhead.js: every other player's life shows, thinner, without the green)
    await page.evaluate(() => __social.refresh()); await frames(page, 3);
    const plates = await page.evaluate(([b, c]) => { const P = __rtStub.plates(); const f = (id) => { const e = P.get(id)?.el; return e && { name: e.querySelector('.rt-name').textContent, hp: !e.querySelector('.rt-hp').hidden, w: e.querySelector('.rt-hp i').style.width, party: e.classList.contains('party'), shown: !e.hidden }; }; return [f(b), f(c)]; }, [B0.id, C0.id]);
    ok('overhead: a party member shows the name and an HP bar (70/140 = 50%)', plates[0]?.name === 'Bion' && plates[0].hp && plates[0].party && parseFloat(plates[0].w) === 50 && plates[0].shown, JSON.stringify(plates[0]));
    ok('overhead: a non-member shows the name and only the quiet bar (no party look)', plates[1]?.name === 'Chloris' && plates[1].hp && !plates[1].party, JSON.stringify(plates[1]));
    await shot(page, 'overhead_party_hp.png');
  }
  {
    // the windows on P, G and B
    await page.keyboard.press('KeyP'); await winsAre(page, 'soparty');
    ok('keys: P opens the party window', (await wins(page)) === 'soparty', await page.evaluate(() => JSON.stringify({ w: [...document.querySelectorAll('.sowin')].map((e) => e.id), st: __g.state, cut: !!__g.cutscene, pause: !!document.getElementById('pause'), modal: __g.ui?.modal, act: document.activeElement?.tagName, paused: __g.paused })));
    const prow = await page.evaluate(() => [...document.querySelectorAll('#soparty .sorow')].map((r) => [r.querySelector('b').textContent, !!r.querySelector('.crown'), r.querySelector('.hpb i').style.width].join(':')));
    ok('party window: members with the leader\'s mark and HP', prow.length === 2 && prow.some((x) => /^Bion:true:50(\.0)?%/.test(x)) && prow.some((x) => /^Arete:false:/.test(x)), prow.join(' | '));
    ok('party window: a member who does not lead has no invite field, kick or lead tools', !(await page.$('#soparty input.soname')) && !(await page.$('#soparty [data-a=kick]')));
    await shot(page, 'party_window_member.png');
    await page.keyboard.press('KeyB'); await winsAre(page, 'sofriends,soparty');
    ok('keys: B opens the friends window', (await wins(page)) === 'sofriends,soparty');
    // typing in a text field never toggles a window
    await page.$eval('#sofriends input.soname', (el) => el.focus()); await page.keyboard.type('Pgb'); await frames(page, 4);
    ok('keys: P, G and B do nothing while a text field has focus', (await wins(page)) === 'sofriends,soparty' && (await page.inputValue('#sofriends input.soname')) === 'Pgb');
    await setVal(page, '#sofriends input.soname', 'Bion'); await page.keyboard.press('Enter'); await until(page, () => /sent to Bion/.test(document.querySelector('#sofriends .omsg')?.textContent));
    const fmsg = await page.textContent('#sofriends .omsg');
    ok('friends window: add by name (Enter) -> a request to Bion', /Friend request sent to Bion/.test(fmsg) && (await state(B0)).invites_in.some((i) => i.kind === 'friend' && i.from_name === 'Arete'), fmsg);
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press('KeyG'); await winsAre(page, 'sofriends,soguild,soparty');
    ok('keys: G opens the guild window', (await wins(page)) === 'sofriends,soguild,soparty');
    ok('guild window: not in a guild -> the guild master and the fee', /Guild Master in Elaia founds one for 500 drachmas/.test(await page.textContent('#soguild .sobody')));
    await shot(page, 'windows_all_three.png');
    await page.keyboard.press('Escape'); await winsAre(page, 'sofriends,soparty'); await frames(page, 4);
    ok('keys: Escape closes the front window first (not the pause menu)', (await wins(page)) === 'sofriends,soparty' && !(await page.$('#pause')));
    await page.keyboard.press('KeyP'); await winsAre(page, 'sofriends');
    ok('keys: P again closes the party window', (await wins(page)) === 'sofriends');
    await tap(page, '#sofriends [data-a=close]'); await winsAre(page, '');
  }
  {
    // the right-click menu on a player
    let items = await page.evaluate((id) => { const m = __rtStub.openMenu(id); return [...m.querySelectorAll('button')].map((b) => b.dataset.a).filter((a) => a.startsWith('social.')); }, B0.id);
    ok('menu: on a party-mate already a friend-to-be: Add friend only (not leader, no guild)', items.join() === 'social.friend', items.join());
    items = await page.evaluate((id) => { __rtStub.closeMenu(); const m = __rtStub.openMenu(id); return [...m.querySelectorAll('button')].filter((b) => b.dataset.a.startsWith('social.')).map((b) => b.textContent); }, C0.id);
    ok('menu: on Chloris (a friend): nothing to invite to while not leading', items.length === 0, items.join());
    await page.evaluate(() => __rtStub.closeMenu());
    // Arete leaves Bion's party and invites Chloris from the menu (she now leads her own)
    await page.evaluate(() => __social.act.partyLeave()); await until(page, () => !__social.state()?.party);
    items = await page.evaluate((id) => { const m = __rtStub.openMenu(id); return [...m.querySelectorAll('button')].map((b) => b.dataset.a).filter((a) => a.startsWith('social.')); }, C0.id);
    ok('menu: on a friend, out of a party: Invite to party', items.join() === 'social.party', items.join());
    await tap(page, '#rt-pmenu [data-a="social.party"]');
    const cin = await poll(async () => { const v = (await state(C0)).invites_in; return v.some((i) => i.kind === 'party') && v; }) || [];
    ok('menu: Invite to party sends it by name', cin.some((i) => i.kind === 'party' && i.from_name === 'Arete'));
    await C0.rpc('invite_answer', { p_invite: cin.find((i) => i.kind === 'party').id, p_accept: true });
    await page.evaluate(() => __social.refresh()); await until(page, () => __social.state()?.party?.members?.length === 2);
  }
  {
    // the party's EXP share in play: Arete and Chloris in the same zone, Bion... not in the party
    await page.evaluate(() => { __g.hero.exp = 0; }); // (from 0: no level-up in the middle of a measure)
    const before = await page.evaluate(() => ({ exp: __g.hero.exp, lvl: __g.hero.level, k: __g.hero.stats.exp || 0 }));
    const res = await page.evaluate(() => { __rtStub.sent.length = 0; const r = __g.partyExp(60, { pos: __g.player.pos }); return { r, sent: __rtStub.sent.map((m) => ({ topic: m.topic, ...m.payload })) }; });
    const after = await page.evaluate(() => ({ exp: __g.hero.exp, lvl: __g.hero.level }));
    const want = Math.max(1, Math.round(31.2 * .7 * (1 + before.k)));
    ok('EXP in play: a kill in a party of 2 here gives the killer 31.2 (x the game\'s EXP rate)', res.r === true && after.lvl === before.lvl && after.exp - before.exp === want, `${after.exp - before.exp} vs ${want}`);
    const m = res.sent[0];
    ok('EXP in play: the kill goes out on the party channel for the others to credit', res.sent.length === 1 && /^party:/.test(m.topic) && m.type === 'kill' && m.base === 60 && m.n === 2 && m.to.includes(C0.id));
    const b2 = await page.evaluate(() => { __g.hero.exp = 0; return __g.hero.exp; }); // (from 0: no level-up in the middle)
    const got = await page.evaluate(([c, top]) => { const kill = { type: 'kill', kid: 'k1', from: c, base: 60, n: 2, to: [c, __g.onlineChar.id], zone: 'world' }; __rtStub.deliver(top, kill); __rtStub.deliver(top, kill); __rtStub.deliver(top, { ...kill, kid: 'k2', zone: 'realm:hades' }); __rtStub.deliver(top, { ...kill, kid: 'k3', from: '00000000-0000-0000-0000-000000000000' }); return __g.hero.exp; }, [C0.id, m.topic]);
    ok('EXP in play: a member\'s kill credits my share once (no double count, not from another zone, not from strangers)', got - b2 === want, `${got - b2}`);
    // Bion out of the zone: Chloris elsewhere -> alone here, the kill is mine whole
    await page.evaluate((c) => __rtStub.updatePlayer(c, { zone: 'realm:hades' }), C0.id);
    const solo = await page.evaluate(() => { __rtStub.sent.length = 0; return [__g.partyExp(60, { pos: __g.player.pos }), __rtStub.sent.length]; });
    ok('EXP in play: with no member in my zone the party does not split it (normal EXP)', solo[0] === false && solo[1] === 0);
    await page.evaluate((c) => __rtStub.updatePlayer(c, { zone: 'world' }), C0.id);
    await page.keyboard.press('KeyP'); await winsAre(page, 'soparty');
    ok('party window: the leader has the invite field, kick and lead tools', !!(await page.$('#soparty input.soname')) && !!(await page.$('#soparty [data-a=kick]')) && !!(await page.$('#soparty [data-a=promote]')));
    ok('party window: the shared-EXP line counts those here (+4%)', /split between the 2 here, with a \+4% bonus/.test(await page.textContent('#soparty .sonote')));
    await setVal(page, '#soparty input.soname', 'Boreas'); await tap(page, '#soparty [data-a=pinvite]'); await until(page, () => /Party invite sent/.test(document.querySelector('#soparty .omsg')?.textContent));
    ok('party window: invite by name', /Party invite sent to Boreas/.test(await page.textContent('#soparty .omsg')) && (await state(B2)).invites_in.some((i) => i.kind === 'party' && i.from_name === 'Arete'));
    await shot(page, 'party_window_leader.png');
    await tap(page, '#soparty [data-a=kick]');
    const armed = await page.textContent('#soparty [data-a=kick]');
    await tap(page, '#soparty [data-a=kick]');
    ok('party window: kick asks "Sure?" once, then kicks', /Sure/.test(armed) && await poll(async () => (await state(C0)).party === null));
    await page.keyboard.press('KeyP'); await winsAre(page, '');
  }
  {
    // the guild master in Elaia, the founding window and the emblem drawn with the mouse
    const gm = await page.evaluate(() => { const m = __social.gm(); return m && { x: m.pos.x, z: m.pos.z, d: Math.hypot(m.pos.x - __g.player.pos.x, m.pos.z - __g.player.pos.z), it: __g.interactables.includes(m.it) }; });
    ok('guild master: stands on Elaia\'s square, someone to talk to', !!gm && gm.it && gm.d < 60, JSON.stringify(gm));
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.evaluate((m) => { __g.player.pos.x = m.x + 2.2; __g.player.pos.z = m.z + .6; }, gm); await until(page, () => /Guild Master/.test(document.getElementById('prompt')?.textContent || '')); await frames(page, 3);
    await shot(page, 'guild_master.png');
    const prompt = await page.evaluate(() => document.getElementById('prompt')?.textContent || '');
    ok('guild master: walking up shows "Talk to the Guild Master"', /Guild Master/.test(prompt), prompt);
    await page.keyboard.press('KeyT'); await until(page, () => !!document.querySelector('#dialog .choices button'));
    const choice = await page.evaluate(() => ({ text: document.querySelector('#dialog .text')?.textContent, opts: [...document.querySelectorAll('#dialog .choices button')].map((b) => b.textContent) }));
    ok('guild master: offers "Create a guild" with the fee', /500 drachmas/.test(choice.text) && /Create a guild \(500 drachmas\)/.test(choice.opts[0] || ''), JSON.stringify(choice));
    await shot(page, 'guild_master_talk.png');
    await tap(page, '#dialog .choices button'); await until(page, () => !!document.querySelector('#soemblem .embgrid canvas'));
    ok('founding window: opens with the name, the fee and the emblem grid', !!(await page.$('#soemblem .embgrid canvas')) && /Fee: 500 drachmas/.test(await page.textContent('#soemblem .sofee')) && /You have: 800/.test(await page.textContent('#soemblem .sofee')));
    // draw: a gold stroke across, a red block with size 2, a fill of the background, then undo the fill
    const box = await page.$eval('#soemblem .embgrid canvas', (c) => { const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width }; });
    const cell = box.w / 32, at = (cx, cy) => [box.x + (cx + .5) * cell, box.y + (cy + .5) * cell];
    await tap(page, '#soemblem .sw[data-c="#f6d67a"]');
    await page.mouse.move(...at(6, 16)); await page.mouse.down(); for (let x = 7; x <= 25; x += 3) await page.mouse.move(...at(x, 16)); await page.mouse.up();
    for (let y = 6; y <= 26; y++) { await page.mouse.move(...at(16, y)); if (y === 6) await page.mouse.down(); } await page.mouse.up();
    await tap(page, '#soemblem .sw[data-c="#bd2b2b"]'); await tap(page, '#soemblem [data-size="2"]');
    await page.mouse.click(...at(10, 10)); await page.mouse.click(...at(21, 21)); await page.mouse.click(...at(21, 10)); await page.mouse.click(...at(10, 21));
    const px = await page.evaluate(() => { const c = document.querySelector('#soemblem .p32').getContext('2d'); const d = (x, y) => [...c.getImageData(x, y, 1, 1).data].join(); return { stroke: d(15, 16), gap: d(20, 16), vert: d(16, 26), red: d(11, 11), empty: d(1, 1) }; });
    ok('emblem: a mouse stroke paints every cell between samples (no gaps), in the colour picked', px.stroke === '246,214,122,255' && px.gap === '246,214,122,255' && px.vert === '246,214,122,255', JSON.stringify(px));
    ok('emblem: size 2 paints 2 x 2 blocks; the rest stays clear', px.red === '189,43,43,255' && px.empty === '0,0,0,0');
    await tap(page, '#soemblem [data-tool=fill]'); await tap(page, '#soemblem .sw[data-c="#142d63"]'); await page.mouse.click(...at(1, 1));
    const filled = await page.evaluate(() => [...document.querySelector('#soemblem .p32').getContext('2d').getImageData(1, 1, 1, 1).data].join());
    await page.keyboard.press('Control+KeyZ'); await sleep(100);
    const undone = await page.evaluate(() => [...document.querySelector('#soemblem .p32').getContext('2d').getImageData(1, 1, 1, 1).data].join());
    ok('emblem: fill floods the background; undo (Ctrl+Z) takes it back', filled === '20,45,99,255' && undone === '0,0,0,0', `${filled} -> ${undone}`);
    await page.mouse.click(...at(1, 1)); // (fill it again: a blue field)
    await setVal(page, '#soemblem input.gname', 'A'); await tap(page, '#soemblem [data-a=ok]'); await frames(page, 2);
    ok('founding window: a bad name is explained before sending', /3 to 16 characters/.test(await page.textContent('#soemblem .omsg')));
    await setVal(page, '#soemblem input.gname', 'Golden Fleece');
    await shot(page, 'emblem_editor.png');
    const wasDr = await page.evaluate(() => __g.hero.count('drachma'));
    await tap(page, '#soemblem [data-a=ok]'); await until(page, () => !document.querySelector('#soemblem') && !!document.querySelector('#soguild .gname'));
    const srvG = sql(`select name || '|' || coalesce(length(emblem_png), 0) || '|' || fee_paid from public.guilds where name = 'Golden Fleece' and disbanded_at is null`);
    ok('founding: the guild exists on the server with the drawn emblem; the fee was taken', /^Golden Fleece\|\d+\|500$/.test(srvG) && +srvG.split('|')[1] > 100 && sql(`select drachma from public.characters where id = '${H.id}'`) === '300', srvG);
    const em = sql(`select emblem_png from public.guilds where name = 'Golden Fleece'`), buf = Buffer.from(em, 'base64');
    ok('founding: the emblem saved is a 32 x 32 PNG', buf.readUInt32BE(16) === 32 && buf.readUInt32BE(20) === 32);
    ok('founding: the editor closed, the guild window opened, the purse paid too', !(await page.$('#soemblem')) && (await wins(page)) === 'soguild' && (await page.evaluate(() => __g.hero.count('drachma'))) === Math.max(0, wasDr - 500));
    const gw = await page.evaluate(() => ({ name: document.querySelector('#soguild .gname')?.textContent, em: getComputedStyle(document.querySelector('#soguild .gem')).backgroundImage.slice(0, 30), rank: document.querySelector('#soguild .sorow .rk')?.textContent }));
    ok('guild window: the emblem, the name and the leader\'s rank', gw.name === 'Golden Fleece' && /url\("data:image\/png/.test(gw.em) && gw.rank === 'Leader', JSON.stringify(gw));
    await until(page, () => { const p = __rtStub.plates().get(__g.onlineChar.id)?.el; return p && !p.querySelector('.rt-emb').hidden; }, null, 10000); // (the line over the head is drawn on the next frames)
    const mine = await page.evaluate(() => { const p = __rtStub.plates().get(__g.onlineChar.id)?.el; return p && { emblem: !p.querySelector('.rt-emb').hidden, bg: p.querySelector('.rt-emb').style.backgroundImage.slice(0, 26), state: !!__rtStub.mine().guild_emblem, shown: !p.hidden, layer: !p.parentElement?.hidden, rig: !!__g.player?.rig?.root }; });
    ok('overhead: the emblem shows beside my name, and others are told it (setMyState)', mine?.emblem && /url\("data:image\/png/.test(mine.bg) && mine.state, JSON.stringify(mine));
    // invite by name from the guild window (Chloris), and the rest of the leader's tools are there
    await setVal(page, '#soguild input.soname', 'chloris'); await tap(page, '#soguild [data-a=ginvite]');
    const gi = await poll(async () => (await state(C0)).invites_in.find((i) => i.kind === 'guild'));
    ok('guild window: invite by name', gi?.guild_name === 'Golden Fleece');
    await C0.rpc('invite_answer', { p_invite: gi.id, p_accept: true });
    await page.evaluate(() => __social.refresh()); await until(page, () => document.querySelectorAll('#soguild .sorow').length === 2);
    ok('guild window: members with rank and online status, and the leader\'s tools', (await page.$$('#soguild .sorow')).length === 2 && !!(await page.$('#soguild [data-a=officer]')) && !!(await page.$('#soguild [data-a=gkick]')) && !!(await page.$('#soguild [data-a=emblem]')) && /Online/.test(await page.textContent('#soguild .sorow:not(.me) small.on')));
    await page.mouse.move(640, 600); await sleep(300);
    await shot(page, 'guild_window.png');
    // the menu now offers Invite to guild on someone outside it
    const items = await page.evaluate((id) => { const m = __rtStub.openMenu(id); return [...m.querySelectorAll('button')].map((b) => b.dataset.a).filter((a) => a.startsWith('social.')); }, B0.id);
    ok('menu: a leader sees Invite to guild on a player outside it', items.includes('social.guild') && items.includes('social.party'), items.join());
    await page.evaluate(() => __rtStub.closeMenu());
    // edit the emblem from the guild window (the leader)
    await tap(page, '#soguild [data-a=emblem]'); await until(page, () => { const c = document.querySelector('#soemblem .p32'); return c && c.getContext('2d').getImageData(1, 1, 1, 1).data[3] > 0; });
    const pre = await page.evaluate(() => [...document.querySelector('#soemblem .p32').getContext('2d').getImageData(1, 1, 1, 1).data].join());
    ok('emblem: the leader reopens it with the saved emblem', pre === '20,45,99,255', pre);
    await tap(page, '#soemblem [data-a=clear]'); await tap(page, '#soemblem [data-tool=brush]'); await page.mouse.click(...at(16, 16));
    await tap(page, '#soemblem [data-a=ok]'); await until(page, () => !document.querySelector('#soemblem'));
    await poll(async () => sql(`select emblem_v from public.guilds where name = 'Golden Fleece'`) === '2');
    ok('emblem: saved again (version 2)', sql(`select emblem_v from public.guilds where name = 'Golden Fleece'`) === '2' && !(await page.$('#soemblem')));
  }
  {
    // Hebrew: the windows in Hebrew, laid out as in English (the language switched in this same game: a second swiftshader game
    // beside it is more than a busy machine gives)
    await page.evaluate(async () => { (await import('./js/i18n.js')).setLang('he'); __social.wins.closeAll(); });
    await winsAre(page, '');
    await page.keyboard.press('KeyB'); await winsAre(page, 'sofriends'); await page.keyboard.press('KeyG'); await winsAre(page, 'sofriends,soguild'); await page.keyboard.press('KeyP'); await winsAre(page, 'sofriends,soguild,soparty');
    const t = await page.evaluate(() => [document.querySelector('#soparty h2')?.textContent, document.querySelector('#soguild h2')?.textContent, document.querySelector('#sofriends h2')?.textContent, document.documentElement.dir + '/' + getComputedStyle(document.querySelector('#soguild h2')).unicodeBidi, document.querySelector('#soguild .sorow .rk')?.textContent]);
    ok('Hebrew: פארטי, גילד, חברים, ranks in Hebrew, laid out as in English with Hebrew lines right to left', t[0] === 'פארטי' && t[1] === 'גילד' && t[2] === 'חברים' && t[3] === 'ltr/plaintext' && t[4] === 'מוביל', t.join());
    await shot(page, 'windows_hebrew.png');
  }
  ok('game: no page errors', !errors.length, errors[0]?.slice(0, 200));
  await ctx.close();
} catch (e) {
  fail++; console.log('FAIL  (crashed) ' + (e.stack || e));
} finally {
  await browser?.close(); await s.stop(); srv.close();
}
console.log(`ONLINE SOCIAL: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
