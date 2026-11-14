// BETA ONLINE Phase I: friends, parties and guilds in the world (Roy 26.10 22:51). Online only: js/main.js loads this
// once an online game is in play (never in the campaign). It ties together:
//   * the server (api.js -> server/supabase/migrations/20261029120000_social.sql): one social_state call every 20 s and
//     after every action, which also marks the character online;
//   * the realtime layer (rt.js): what others see of me (party, guild, emblem), the party's channel, who is around, the
//     line over heads (party members: their HP under the name; everyone: the guild's emblem beside it), the right-click
//     menu on a player (Invite to party, Invite to guild, Add friend);
//   * the windows (windows.js): P party, G guild, B friends (keys.js binds them online only); Escape closes the front one;
//   * invites as small cards at the top of the screen (Accept / Decline);
//   * the guild master in Elaia (npc.js) and the founding window with the emblem drawn by hand (emblem.js);
//   * the party's EXP share (rules.js): main.js asks g.partyExp(base, foe) before it gives a kill's EXP.
import { online } from '../client.js';
import { characterNameProblem } from '../names.js';
import { rt, registerAction } from './rt.js';
import { socialApi } from './api.js';
import { createWindows } from './windows.js';
import { openEmblemEditor, toDataUrl } from './emblem.js';
import { placeGuildmaster, GM_KEY } from './npc.js';
import { createPartyMap } from './partymap.js';
import { createPartyFrame } from './partyframe.js';
import { makeDraggable } from '../../winmgr.js';
import { S, fmt, socialError } from './strings.js';
import { POLL_MS, GUILD_FEE, partyShare, sharers, PARTY_MAX } from './rules.js';
import { consume } from '../../input.js';
import { actionKey } from '../../keys.js';
import { audio } from '../../audio.js';
import { t } from '../../i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEYS = { party: 'party', guild: 'guild', friends: 'friends' };

function css() {
  if (document.getElementById('so-social-css') || !import.meta.url) return; // no url: the launcher's build has it in style.css
  const l = document.createElement('link'); l.id = 'so-social-css'; l.rel = 'stylesheet'; l.href = new URL('./social.css', import.meta.url).href;
  document.head.appendChild(l);
}

export function initSocial(g, { client = online } = {}) {
  if (g.social) return g.social;
  css();
  const charId = () => rt.me()?.character_id || null;
  const api = socialApi(client, charId);
  const live = (id) => rt.players().get(id) || null;
  const sfx = (n) => { try { audio.sfxPlay(n); } catch { /* no audio yet */ } };
  const toast = (s, ms = 3800) => { if (s) g.ui?.toast?.(esc(s), ms); };
  let st = null, partyTopic = null, unParty = null, unMine = null, myTopic = null, gm = null, talking = false, inflight = null, again = false;
  // (Roy 27.10) my party's members on the minimap and the world map, wherever they are: js/maps.js draws g.partyMap
  const partyMap = g.partyMap = createPartyMap(g, { rt });
  // (Roy 2.11) the party frame at the top left: every other member's HP and MP, shown while I am in a party (partyframe.js)
  const partyFrame = g.partyFrame = createPartyFrame(g, { rt, makeDraggable, pos: (id) => partyMap.members().find((m) => m.id === id) || null });

  // ---------------------------------------------------------------- the server's view
  async function refresh() {
    if (!charId() || !client.signedIn?.()) return null;
    if (inflight) { again = true; return inflight; }
    inflight = (async () => {
      try {
        do { again = false; st = await api.state(rt.me()?.zone); } while (again);
        apply(); return st;
      } catch (e) { console.warn('social', e?.code || e); return null; }
      finally { inflight = null; }
    })();
    return inflight;
  }
  function apply() {
    const me = charId(); if (!me) return;
    rt.setMyState({ party_id: st?.party?.id || null, guild_id: st?.guild?.id || null, guild_name: st?.guild?.name || null, guild_emblem: toDataUrl(st?.guild?.emblem) });
    const topic = st?.party ? 'party:' + st.party.id : null;
    if (topic !== partyTopic) { unParty?.(); unParty = topic ? rt.on(topic, onPartyMsg) : null; partyTopic = topic; }
    partyMap.setParty(st?.party || null, topic);
    partyFrame.setParty(st?.party || null, topic, st?.cfg?.party_max);
    const mt = 'player:' + me;
    if (mt !== myTopic) { unMine?.(); unMine = rt.on(mt, (m) => { if (m?.type === 'social') refresh(); }); myTopic = mt; }
    overheads(); cards(); wins.render();
  }
  // the line over heads: my party's members show their HP; my own shows my guild's emblem (others carry theirs)
  function overheads() {
    const me = charId(); if (!me) return;
    const mem = new Set((st?.party?.members || []).map((m) => m.id));
    for (const id of rt.players().keys()) rt.setOverhead(id, { hpBar: mem.has(id) });
    rt.setOverhead(me, { hpBar: false, emblem: toDataUrl(st?.guild?.emblem), guild: st?.guild?.name || '' });
  }
  rt.onPlayers(() => { overheads(); wins.render(); });

  // ---------------------------------------------------------------- letting the others know
  const idByName = (name) => { const n = String(name || '').toLowerCase(); for (const p of rt.players().values()) if (String(p.name || '').toLowerCase() === n) return p.character_id; return null; };
  const nudge = (name) => { const id = idByName(name); if (id) rt.send('player:' + id, { type: 'social' }); };
  const bump = () => { if (partyTopic) rt.send(partyTopic, { type: 'refresh' }); };
  async function after(fnBefore) { bump(); await refresh(); bump(); return fnBefore; }

  // ---------------------------------------------------------------- the party's EXP (Roy 26.10)
  const seen = new Set(); let seq = 0;
  const remember = (k) => { seen.add(k); if (seen.size > 400) seen.delete(seen.values().next().value); };
  // main.js: before a kill's EXP is given. Returns true when the party shared it (and the killer's own share was given).
  g.partyExp = (base, foe) => {
    const me = charId(), P = st?.party; if (!me || !P || !(base > 0)) return false;
    const zone = rt.me()?.zone ?? null;
    const to = sharers(P.members.map((m) => ({ id: m.id, zone: m.id === me ? zone : live(m.id)?.zone ?? null })), zone);
    if (to.length < 2) return false; // alone here: the kill is mine, as always
    const kid = `${me}:${Date.now().toString(36)}:${++seq}`;
    remember(kid);
    rt.send(partyTopic, { type: 'kill', kid, from: me, base, n: to.length, to, zone });
    g.giveExp(partyShare(base, to.length), foe?.pos);
    return true;
  };
  function onPartyMsg(m) {
    if (!m || typeof m !== 'object') return;
    if (m.type === 'refresh') { refresh(); return; }
    if (m.type !== 'kill') return;
    const me = charId();
    if (!me || m.from === me || seen.has(m.kid) || !Array.isArray(m.to) || !m.to.includes(me)) return;
    if (!st?.party?.members.some((x) => x.id === m.from)) return; // only my own party's kills
    if ((m.zone ?? null) !== (rt.me()?.zone ?? null)) return;   // and only while I am in that zone
    const n = Math.min(PARTY_MAX, m.to.length), base = Math.max(0, Math.min(1e7, +m.base || 0));
    if (!base) return;
    remember(m.kid);
    g.giveExp?.(partyShare(base, n), g.player?.pos);
  }

  // ---------------------------------------------------------------- actions (each returns what the player is told)
  const act = {
    partyInvite: async (name) => { const r = await api.partyInvite(name); nudge(r?.name); await refresh(); return fmt(S.sentParty, { name: r?.name || name }); },
    guildInvite: async (name) => { const r = await api.guildInvite(name); nudge(r?.name); await refresh(); return fmt(S.sentGuild, { name: r?.name || name }); },
    friendAdd: async (name) => { const r = await api.friendAdd(name); nudge(r?.name); await refresh(); return fmt(r?.friends ? S.nowFriends : S.sentFriend, { name: r?.name || name }); },
    friendRemove: async (name) => { await api.friendRemove(name); await refresh(); return ''; },
    answer: async (id, yes) => {
      const inv = st?.invites_in?.find((i) => i.id === id);
      const r = await api.answer(id, yes); await after();
      if (inv) nudge(inv.from_name);
      if (!yes || !r?.accepted) return '';
      return r.kind === 'party' ? t(S.joinedParty) : r.kind === 'guild' ? fmt(S.joinedGuild, { guild: inv?.guild_name || st?.guild?.name || '' }) : fmt(S.nowFriends, { name: inv?.from_name || '' });
    },
    cancel: async (id) => { await api.cancel(id); await refresh(); return ''; },
    partyCreate: async () => { await api.partyCreate(); await refresh(); return t(S.partyMade); },
    partyLeave: async () => { bump(); await api.partyLeave(); await refresh(); return ''; },
    partyDisband: async () => { bump(); await api.partyDisband(); await refresh(); return ''; },
    partyKick: async (name) => { await api.partyKick(name); await after(); nudge(name); return ''; },
    partyPromote: async (name) => { await api.partyPromote(name); await after(); return ''; },
    guildLeave: async () => { await api.guildLeave(); await refresh(); return ''; },
    guildDisband: async () => { await api.guildDisband(); await refresh(); return ''; },
    guildKick: async (name) => { await api.guildKick(name); nudge(name); await refresh(); return ''; },
    guildRank: async (name, rank) => { await api.guildRank(name, rank); nudge(name); await refresh(); return ''; },
    guildLeader: async (name) => { await api.guildLeader(name); nudge(name); await refresh(); return ''; },
  };

  // ---------------------------------------------------------------- the windows
  const wins = createWindows({
    state: () => st, me: charId, live, myZone: () => rt.me()?.zone ?? null,
    myHp: () => (g.hero ? { hp: g.hero.hp, max: g.hero.maxHp } : null),
    act, sfx, openEmblem: () => openEmblem(), root: document.getElementById('ui'),
    keyOf: (kind) => { const k = actionKey(KEYS[kind], true); return k && k !== '—' ? k : null; },
  });
  const canPlay = () => g.state === 'play' && !g.cutscene && !document.getElementById('pause') && !g.ui?.modal && !document.getElementById('soemblem');
  // P / G / B (keys.js, online only; never while typing: input.js leaves keys in a text field alone)
  (function keysLoop() {
    requestAnimationFrame(keysLoop);
    const hit = Object.values(KEYS).filter((a) => consume(a));
    if (!hit.length || !canPlay()) return;
    for (const a of hit) { wins.toggle(a); if (wins.isOpen(a)) refresh(); }
  })();
  // Escape: the front social window closes first (before the pause menu opens)
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || g.state !== 'play' || document.getElementById('pause') || document.getElementById('soemblem')) return;
    if (wins.closeFront()) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  // the live HP bars in an open party window
  setInterval(() => { if (wins.isOpen('party')) wins.render(); }, 500);

  // ---------------------------------------------------------------- invites as cards
  const stack = document.createElement('div'); stack.className = 'soinvstack'; stack.setAttribute('aria-live', 'polite');
  (document.getElementById('ui') || document.body).appendChild(stack);
  const shown = new Map(), dismissed = new Set();
  function cards() {
    const list = st?.invites_in || [], ids = new Set(list.map((i) => i.id));
    for (const [id, el] of shown) if (!ids.has(id)) { el.remove(); shown.delete(id); }
    for (const i of list) {
      if (shown.has(i.id) || dismissed.has(i.id) || (i.kind === 'party' && st?.party)) continue;
      const el = document.createElement('div'); el.className = 'soinvcard'; el.dataset.id = i.id; el.dataset.kind = i.kind;
      const line = fmt(i.kind === 'party' ? S.invParty : i.kind === 'guild' ? S.invGuild : S.invFriend, { name: i.from_name, guild: i.guild_name || '' });
      el.innerHTML = `<i class="ic ${esc(i.kind)}"></i><span>${esc(line)}</span><button type="button" class="sobtn go" data-a="yes">${esc(t(S.accept))}</button><button type="button" class="sobtn" data-a="no">${esc(t(S.decline))}</button>`;
      el.addEventListener('click', async (e) => {
        const b = e.target.closest('button'); if (!b) return;
        for (const x of el.querySelectorAll('button')) x.disabled = true;
        dismissed.add(i.id); sfx('ui');
        try { toast(await act.answer(i.id, b.dataset.a === 'yes')); } catch (err) { toast(socialError(err)); }
        el.remove(); shown.delete(i.id);
      });
      stack.appendChild(el); shown.set(i.id, el); sfx('quest_new');
    }
  }

  // ---------------------------------------------------------------- the right-click menu on a player
  const inMyParty = (id) => !!st?.party?.members.some((m) => m.id === id);
  registerAction({ id: 'social.party', label: S.mParty, order: 20,
    show: (p) => !!charId() && p.character_id !== charId() && !inMyParty(p.character_id) && (!st?.party || st.party.leader_id === charId()),
    run: (p) => act.partyInvite(p.name).then(toast, (e) => toast(socialError(e))) });
  registerAction({ id: 'social.guild', label: S.mGuild, order: 21,
    show: (p) => !!st?.guild && ['leader', 'officer'].includes(st.guild.my_rank) && p.character_id !== charId() && p.guild_id !== st.guild.id && !st.guild.members.some((m) => m.id === p.character_id),
    run: (p) => act.guildInvite(p.name).then(toast, (e) => toast(socialError(e))) });
  registerAction({ id: 'social.friend', label: S.mFriend, order: 22,
    show: (p) => !!charId() && p.character_id !== charId() && !(st?.friends || []).some((f) => f.id === p.character_id),
    run: (p) => act.friendAdd(p.name).then(toast, (e) => toast(socialError(e))) });

  // ---------------------------------------------------------------- the guild master, the founding window, the emblem
  function openEmblem() {
    if (!st?.guild || st.guild.my_rank !== 'leader') return null;
    return openEmblemEditor({ title: S.emblemTitle, confirm: S.saveEmblem, initial: st.guild.emblem, sfx,
      onConfirm: async (png) => { try { await api.guildEmblem(png); await refresh(); toast(t(S.emblemSaved)); return true; } catch (e) { return socialError(e); } } });
  }
  function openFound() {
    const fee = st?.cfg?.guild_fee ?? GUILD_FEE, have = st?.me?.drachma ?? g.hero?.count?.('drachma') ?? 0;
    let field = null;
    const ed = openEmblemEditor({
      title: S.foundTitle, sfx,
      confirm: { he: `${S.found.he} (${fee})`, en: `${S.found.en} (${fee})` },
      top: (box) => {
        box.innerHTML = `<label class="sofield"><span>${esc(t(S.gName))}</span><input class="soname gname" name="gname" type="text" maxlength="16" autocomplete="off" spellcheck="false" placeholder="${esc(t(S.gName))}"><small>${esc(t(S.gNameHint))}</small></label>
          <div class="sofee"><b>${esc(fmt(S.fee, { fee }))}</b><span class="${have < fee ? 'short' : ''}">${esc(fmt(S.have, { n: have }))}</span></div>`;
        field = box.querySelector('input'); setTimeout(() => field.focus(), 40);
      },
      onConfirm: async (png) => {
        const name = (field?.value || '').trim(), bad = characterNameProblem(name);
        if (bad) { field?.focus(); return socialError('GUILD_NAME_INVALID:' + bad); }
        try {
          const r = await api.guildCreate(name, png);
          // the fee leaves her purse here too (the server already took it from the character's drachmas): Phase E's progress
          // reports carry the purse both ways, so its answer sets it (progress.js sync); without them, take it here
          if (g.onlineProgress?.sync) await g.onlineProgress.sync();
          else { const H = g.hero, n = Math.min(r?.fee ?? fee, H?.count?.('drachma') ?? 0); if (n > 0) H.takeItem('drachma', n); }
          await refresh(); toast(fmt(S.guildMade, { name: r?.name || name }), 5000); sfx('quest_done');
          setTimeout(() => wins.open('guild'), 50);
          return true;
        } catch (e) { return socialError(e); }
      },
    });
    return ed;
  }
  async function talkGM() {
    if (talking || g.ui?.talking) return; talking = true;
    try {
      await refresh();
      if (!charId() || !st) { await g.ui.say(GM_KEY, socialError('NO_CHARACTER')); return; }
      const fee = st.cfg?.guild_fee ?? GUILD_FEE;
      for (;;) {
        if (st.guild) { const c = await g.ui.choose(GM_KEY, fmt(S.gmMember, { guild: st.guild.name }), [S.gmOpen, S.gmBye]); if (c === 0) wins.open('guild'); return; }
        const c = await g.ui.choose(GM_KEY, fmt(S.gmHello, { fee }), [fmt(S.gmCreate, { fee }), S.gmWhat, S.gmBye]);
        if (c === 0) { openFound(); return; }
        if (c === 1) { await g.ui.say(GM_KEY, S.gmExplain); continue; }
        return;
      }
    } finally { talking = false; }
  }
  function placeGM() { if (!gm && g.poi?.towns) gm = placeGuildmaster(g, { onTalk: talkGM }); return gm; }
  placeGM();

  // ---------------------------------------------------------------- the clock
  setInterval(() => { if (g.state === 'play' && document.visibilityState !== 'hidden') refresh(); }, POLL_MS);
  refresh();

  g.social = { refresh, state: () => st, wins, act, api, openFound, openEmblem, talkGM, gm: () => gm, placeGM, rt, partyMap, partyFrame };
  globalThis.__social = g.social; // (tests)
  return g.social;
}
