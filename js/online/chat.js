// BETA ONLINE, Phase H: the chat, as Roy asked (26.10): Enter opens a text field on the LEFT of the screen, a second Enter
// sends; the log of what everyone says sits above the field on the left; and each line also shows as a small speech
// bubble over the speaker (js/online/overhead.js). A line goes through the server (rpc chat_send: length, a rate limit per
// account, mutes; the server puts the speaker's own name on it and publishes it with realtime.send), so no one can speak
// under another character's name. Whispers: "/w name text" (or the right-click menu's Whisper), "/r text" answers the
// last whisper; rpc whisper sends to that character's own player: topic. They show in the log in their own colour.
// While the field has focus no key reaches the game (one listener on the window, in the capture phase, as the bug report
// and the key window do), so WASD, the skills, P, G, B, Esc... type into the field instead.
// Commands: a line that starts with "/" goes to chat.registerCommand handlers first (Phase K's GM commands plug in here).
// Channels (Roy 19.11: "when you press Enter, choose whether to write to PARTY, GUILD, FRIENDS, WHISPER; on the LEFT of the
// text box, ALL by default; a click opens a list"): the button at the field's left shows where a line goes and opens the list
// ALL / PARTY / GUILD / FRIENDS / WHISPER; Tab (Shift+Tab back) cycles it, and in the open list the arrows and Enter pick.
// The choice stays while the page lives (SESSION, so a rebuilt chat keeps it). Where each goes:
//   ALL      chat_send to chat:global, as before.
//   PARTY, GUILD, FRIENDS (Roy chose a real server chat, 19.11): rpc chat_group(kind, text)
//            (server/supabase/migrations/20261222100000_chat_channels.sql): the global chat's mute, rate limit and filter; the
//            server finds my party / guild / friends and sends the line to each reader's own player:<id> channel (event
//            'gchat', written only by the server), where it shows with its tag ([Party] / [Guild] / [Friends]).
//            Until Roy runs that SQL (the function is not there: a 404), the chat falls back, for the rest of the page's
//            life, to what it did before:
//   PARTY    a signed broadcast on my party's channel (party:<id>, which only members may read and write: rt_in_party), event
//            'chat'; a reader takes it only when it is signed by a member of its own party, and shows that member's name as
//            the server gave it (social_state), never one from the message. Masked here and again when shown (profanity.js);
//            the server's rate limit and mutes are not on this path (they live in chat_send / whisper), so the same numbers
//            are kept on the sender's side (CHAT.party) and each reader drops a member who sends faster.
//   GUILD    the whisper RPC once for each guild member online (social_state), so the server's checks all apply (the
//   FRIENDS  fallback: without chat_group the server has no guild or friends channel). Each whisper is one message of the account's chat rate limit (5 in
//            8 s, 20 a minute), so a line reaches at most that many at once; the rest are told "reached k of n". The
//            readers see it as a whisper from me.
//   WHISPER  the field starts with "/w <name> " (the last one I whispered to, or who last whispered to me): the usual /w.
import { L } from '../text.js';
import { t, LANG } from '../i18n.js';
import { input } from '../input.js';
import { keyboardOpen } from '../keyboard.js';
import { maskText } from './profanity.js'; // Roy 31.10: curse words come out as asterisks (sent masked, and masked again when shown)
import { OPT167 } from '../opt167.js';

export const CHAT = { max: 200, keep: 60, fadeAfter: 30000, history: 20, party: { burst: 5, burstMs: 8000, perMin: 20 } };
export const CHANNELS = ['all', 'party', 'guild', 'friends', 'whisper'];
const SESSION = { chan: 'all', wTo: '' }; // (Roy 19.11) the channel picked and the last whisper's name, while the page lives
const S = {
  say: L('לכולם', 'All'), whisper: L('לחישה', 'Whisper'),
  ch: { all: L('לכולם', 'All', 'Todos'), party: L('פארטי', 'Party', 'Grupo'), guild: L('גילד', 'Guild', 'Gremio'),
    friends: L('חברים', 'Friends', 'Amigos'), whisper: L('לחישה', 'Whisper', 'Susurro') },
  pick: L('לאן לכתוב (Tab מחליף)', 'Where to write (Tab switches)', 'Dónde escribir (Tab cambia)'),
  noParty: L('אין לך פארטי כרגע.', 'You are not in a party.', 'No estás en un grupo.'),
  noGuild: L('אין לך גילד כרגע.', 'You are not in a guild.', 'No estás en un gremio.'),
  noneOn: { guild: L('אף אחד מהגילד לא מחובר עכשיו.', 'No one from your guild is online.', 'Nadie de tu gremio está conectado.'),
    friends: L('אף חבר לא מחובר עכשיו.', 'None of your friends is online.', 'Ninguno de tus amigos está conectado.') },
  noneParty: L('אין עוד מישהו בפארטי.', 'No one else is in your party.', 'No hay nadie más en tu grupo.'),
  partial: L('ההודעה הגיעה ל-{k} מתוך {n}.', 'It reached {k} of {n}.', 'Llegó a {k} de {n}.'),
  hint: L('לכתוב הודעה… (Enter לשליחה, Esc לסגירה)', 'Say something… (Enter to send, Esc to close)'),
  to: L('אל', 'To'), from: L('מאת', 'From'),
  wUsage: L('לחישה: ‎/w שם הודעה', 'Whisper: /w name message'),
  rNone: L('עוד לא לחשו לך.', 'No one has whispered to you yet.'),
  unknown: L('אין פקודה כזאת.', 'No such command.'),
  offline: L('הצ׳אט לא מחובר כרגע.', 'The chat is not connected right now.'),
  joined: L('נכנסת לעולם המקוון. Enter פותח את הצ׳אט.', 'You are in the online world. Press Enter to chat.'),
  err: {
    CHAT_RATE: L('לאט יותר: יותר מדי הודעות. אפשר לנסות שוב בעוד רגע.', 'Slow down: too many messages. Try again in a moment.'),
    MUTED: L('ההשתקה שלך עוד בתוקף.', 'You are muted for now.'),
    CHAT_LENGTH: L(`הודעה: עד ${CHAT.max} תווים.`, `Messages are up to ${CHAT.max} characters.`),
    NO_SUCH_PLAYER: L('אין דמות בשם הזה.', 'There is no character by that name.'),
    WHISPER_SELF: L('אי אפשר ללחוש לעצמך.', 'You cannot whisper to yourself.'),
    NOT_IN_WORLD: L('הדמות עוד לא בעולם. כדאי לנסות שוב בעוד רגע.', 'Your character is not in the world yet. Try again in a moment.'),
    NETWORK: L('אין חיבור לשרת. ההודעה לא נשלחה.', 'No connection to the server. The message was not sent.'),
    other: L('ההודעה לא נשלחה ({code}).', 'The message was not sent ({code}).'),
  },
};
export const CHAT_TEXT = S;

export function createChat(g, rt, overhead, { root = document.getElementById('ui'), sfx = () => {}, translate = null } = {}) {
  const el = document.createElement('div');
  el.id = 'rt-chat';
  el.innerHTML = `<ol class="rt-log" aria-live="polite" aria-relevant="additions"></ol>
    <form class="rt-entry parch" hidden autocomplete="off"><span class="rt-chwrap"><button type="button" class="rt-chan" tabindex="-1" aria-haspopup="listbox" aria-expanded="false"><span class="rt-chsz"><span class="rt-chcur"></span>${CHANNELS.map((c) => `<span class="rt-chgh" data-ch="${c}" aria-hidden="true"></span>`).join('')}</span></button><ul class="rt-chans" role="listbox" hidden>${CHANNELS.map((c) => `<li role="option" data-ch="${c}"></li>`).join('')}</ul></span><input type="text" name="msg" maxlength="${CHAT.max + 40}" spellcheck="false" autocomplete="off" enterkeyhint="send"></form>`;
  root.appendChild(el);
  const logEl = el.querySelector('.rt-log'), form = el.querySelector('.rt-entry'), field = form.querySelector('input'), chan = form.querySelector('.rt-chan');
  const list = form.querySelector('.rt-chans'), opts = [...list.children], chanCur = chan.querySelector('.rt-chcur'), ghosts = [...chan.querySelectorAll('.rt-chgh')];
  let open = false, lastFrom = null, histI = -1, oldNext = 0; // (oldNext, logic167: when the next line fades)
  const sent = [], seen = new Set(), commands = new Map(), catchAll = [];

  // ---------- the log ----------
  function line(kind, parts) {
    const li = document.createElement('li'); li.className = 'rt-l ' + kind; li.dataset.at = String(Date.now());
    for (const [cls, text] of parts) { const s = document.createElement('span'); s.className = cls; s.textContent = text; if (cls === 'rt-n' || cls === 'rt-x') s.dir = 'auto'; li.appendChild(s); }
    logEl.appendChild(li); touch(); oldNext = 0;
    while (logEl.children.length > CHAT.keep) logEl.firstElementChild.remove();
    if (open) logEl.scrollTop = logEl.scrollHeight;
    return li;
  }
  const system = (text, bad) => line(bad ? 'sys bad' : 'sys', [['rt-x', text]]);
  function said(m) {
    if (!m || typeof m.text !== 'string') return;
    if (api.ignored?.has?.(m.c)) return; // (gm144/gm157: a player on my ignore list, js/online/gmcmd/index.js)
    const key = m.c + '|' + m.at + '|' + m.text; if (seen.has(key)) return; seen.add(key);
    if (seen.size > 400) seen.delete(seen.values().next().value);
    const text = maskText(m.text); // (an old page or a raw send: masked here too)
    const li = line(m.c === rt.meId() ? 'say mine' : 'say', [['rt-n', maskText(m.n)], ['rt-sep', ': '], ['rt-x', text]]);
    overhead?.say(m.c, text);
    translate?.track(m.id, li.querySelector('.rt-x'), text, m.c); // spontaneous translation (translate.js)
  }
  function whisperIn(m) {
    if (!m || typeof m.text !== 'string') return;
    if (typeof m.tag === 'string' && m.tag.startsWith('trade:') && g.trade?.hear?.(m)) return; // (a line of the trade window's chat: shown there, trade.js)
    if (api.ignored?.has?.(m.c)) return; // (gm144/gm157: a player on my ignore list, js/online/gmcmd/index.js)
    const key = 'w|' + m.c + '|' + m.at + '|' + m.text; if (seen.has(key)) return; seen.add(key);
    lastFrom = m.n;
    const text = maskText(m.text);
    const li = line('wh in', [['rt-k', t(S.from) + ' '], ['rt-n', maskText(m.n)], ['rt-sep', ': '], ['rt-x', text]]);
    translate?.track(m.id, li.querySelector('.rt-x'), text);
    sfx('ui');
  }
  function whisperOut(m) {
    const text = maskText(m.text), li = line('wh out', [['rt-k', t(S.to) + ' '], ['rt-n', maskText(m.to_n)], ['rt-sep', ': '], ['rt-x', text]]);
    translate?.track(m.id, li.querySelector('.rt-x'), text);
  }
  // (Roy 19.11) a line of the party, guild or friends channel: its tag, the name, the text, in the channel's colour
  function chanLine(kind, name, text, mine) {
    return line(`ch ${kind}${mine ? ' mine' : ''}`, [['rt-k', `[${t(S.ch[kind])}] `], ['rt-n', maskText(name)], ['rt-sep', ': '], ['rt-x', text]]);
  }
  const errText = (e) => { const code = e?.code || 'UNEXPECTED'; return S.err[code] ? t(S.err[code]) : t(S.err.other).replace('{code}', code); };

  // ---------- sending ----------
  async function sendLine(raw) {
    const text = String(raw || '').trim();
    if (!text) return;
    sent.push(text); if (sent.length > CHAT.history) sent.shift();
    if (text.startsWith('/')) return command(text);
    if (rt.status !== 'on') return system(t(S.offline), true);
    const ch = SESSION.chan; // (Roy 19.11) the channel picked at the field's left
    if (ch === 'party' || ch === 'guild' || ch === 'friends') return toGroup(ch, text);
    if (ch === 'whisper') { const to = target(); return to ? whisper(to, text) : system(t(S.wUsage), true); } // (the "/w name" was taken out of the field)
    try {
      const m = await rt.rpc('chat_send', { p_channel: 'global', p_text: maskText(text) });
      translate?.sent(m); // readers who want it in another language (the server says if there are any: m.tr)
      setTimeout(() => said(m), 4000); // (it comes back over the socket; this only covers a line that got lost on the way)
    } catch (e) { system(errText(e), true); }
  }
  async function whisper(to, text) {
    if (!to || !text) return system(t(S.wUsage), true);
    if (rt.status !== 'on') return system(t(S.offline), true);
    try { const m = await rt.rpc('whisper', { p_to_name: to, p_text: maskText(text) }); SESSION.wTo = to; whisperOut(m); translate?.sent(m); } catch (e) { system(errText(e), true); }
  }
  // ---------- the channels (Roy 19.11; how each reaches its readers: the header above) ----------
  const soc = () => g.social?.state?.() || null;
  const myName = () => rt.me?.()?.name || soc()?.party?.members?.find((x) => x.id === rt.meId())?.name || '';
  const target = () => SESSION.wTo || lastFrom || '';
  const partySent = [];
  // the server's party / guild / friends chat (chat_group); without it (the SQL not run yet) the paths below, as before
  let groupSrv = null; // null: not known yet, true: chat_group answers, false: not deployed (the fallback for this page's life)
  const notDeployed = (e) => e?.status === 404 || /PGRST202|could not find the function|function .* does not exist/i.test(String(e?.detail || e?.message || ''));
  async function toGroup(kind, text) {
    if (groupSrv !== false) {
      try {
        const m = await rt.rpc('chat_group', { p_kind: kind, p_text: maskText(text) }); groupSrv = true;
        if (m?.id) seen.add('g|' + m.id);
        chanLine(kind, m?.n || myName(), maskText(m?.text ?? text), true); return;
      } catch (e) {
        if (!notDeployed(e)) {
          const c = e?.code;
          if (c === 'NOT_IN_PARTY') return system(t(S.noParty), true);
          if (c === 'NOT_IN_GUILD') return system(t(S.noGuild), true);
          if (c === 'NO_ONE_ONLINE') return system(t(kind === 'party' ? S.noneParty : S.noneOn[kind]), true);
          return system(errText(e), true);
        }
        groupSrv = false;
      }
    }
    if (kind === 'party') return toParty(text);
    if (kind === 'guild') { const G = soc()?.guild; return G ? fanOut('guild', G.members || [], text) : system(t(S.noGuild), true); }
    return fanOut('friends', soc()?.friends || [], text);
  }
  // a line of my party / guild / friends from the server (chat_group, on my own player:<id>): shown with its tag
  function groupIn(m) {
    if (!m || typeof m.text !== 'string' || !['party', 'guild', 'friends'].includes(m.ch) || m.c === rt.meId()) return;
    if (api.ignored?.has?.(m.c)) return; // (gm144/gm157: a player on my ignore list)
    const key = 'g|' + m.id; if (seen.has(key)) return; seen.add(key);
    chanLine(m.ch, String(m.n || ''), maskText(m.text), false);
    sfx('ui');
  }
  async function toParty(text) {
    const P = soc()?.party; if (!P?.id) return system(t(S.noParty), true);
    if (text.length > CHAT.max) return system(t(S.err.CHAT_LENGTH), true);
    const now = Date.now(), R = CHAT.party;
    while (partySent.length && partySent[0] < now - 60000) partySent.shift();
    if (partySent.length >= R.perMin || partySent.filter((x) => x > now - R.burstMs).length >= R.burst) return system(t(S.err.CHAT_RATE), true);
    const body = maskText(text), r = await rt.send('party:' + P.id, { type: 'chat', from: rt.meId(), text: body, at: now }, 'chat');
    if (r === 'offline' || r === 'refused' || r === 'error') return system(t(S.err.NETWORK), true);
    partySent.push(now);
    chanLine('party', myName(), body, true);
  }
  async function fanOut(kind, members, text) {
    const me = rt.meId(), to = members.filter((x) => x && x.online && x.id !== me && x.name);
    if (!to.length) return system(t(S.noneOn[kind]), true);
    const body = maskText(text); let k = 0, err = null;
    for (const x of to) {
      try { const m = await rt.rpc('whisper', { p_to_name: x.name, p_text: body }); translate?.sent(m); k++; } catch (e) {
        err = e; if (['CHAT_RATE', 'MUTED', 'CHAT_LENGTH', 'NETWORK', 'NOT_IN_WORLD'].includes(e?.code)) break; // (the rest would fail the same way)
      }
    }
    if (k) chanLine(kind, myName(), body, true);
    if (k < to.length) system((k ? t(S.partial).replace('{k}', k).replace('{n}', to.length) + ' ' : '') + errText(err), true);
  }
  // my party's channel: a line is taken only when signed by a member of my party, under that member's name from the server
  let partyTopic = null, offParty = null, partyAt = 0;
  const heard = new Map(); // member -> times of their last lines (one who sends faster than CHAT.party is not shown)
  function partyIn(m, meta) {
    if (meta?.event !== 'chat' || !meta.signed || !m || m.type !== 'chat' || m.from !== meta.from || m.from === rt.meId()) return;
    const mem = soc()?.party?.members?.find((x) => x.id === meta.from); if (!mem) return;
    if (api.ignored?.has?.(meta.from) || typeof m.text !== 'string' || !m.text.trim() || m.text.length > CHAT.max) return;
    const key = 'p|' + meta.from + '|' + m.at + '|' + m.text; if (seen.has(key)) return; seen.add(key);
    const now = Date.now(), ts = (heard.get(meta.from) || []).filter((x) => x > now - CHAT.party.burstMs);
    if (ts.length >= CHAT.party.burst) return;
    ts.push(now); heard.set(meta.from, ts);
    chanLine('party', mem.name, maskText(m.text), false);
    sfx('ui');
  }
  function syncParty() {
    const now = Date.now(); if (now - partyAt < 500) return; partyAt = now;
    const id = soc()?.party?.id, topic = id ? 'party:' + id : null;
    if (topic === partyTopic) return;
    offParty?.(); offParty = topic ? rt.on(topic, partyIn) : null; partyTopic = topic;
  }
  async function command(text) {
    const m = /^\/(\S*)\s*([\s\S]*)$/.exec(text), cmd = (m?.[1] || '').toLowerCase(), args = m?.[2] || '';
    if (cmd === 'w' || cmd === 'whisper' || cmd === 'ל') { const a = /^(\S+)\s+([\s\S]+)$/.exec(args.trim()); return whisper(a?.[1], a?.[2]?.trim()); }
    if (cmd === 'r' || cmd === 'reply') { if (!lastFrom) return system(t(S.rNone), true); return whisper(lastFrom, args.trim()); }
    const ctx = { cmd, args, raw: text, chat: api, rt, g };
    const fn = commands.get(cmd);
    try {
      if (fn && (await fn(ctx)) !== false) return;
      for (const h of catchAll) if ((await h(ctx)) === true) return;
    } catch (e) { return system(errText(e), true); }
    system(t(S.unknown) + ' ' + t(S.wUsage), true);
  }

  // ---------- the field ----------
  const busy = () => {
    const ui = g.ui;
    return g.state !== 'play' || g.paused || g.cutscene || ui?.mapOpen || ui?.invOpen || ui?.questOpen || keyboardOpen()
      || ui?.talking || (ui?.speaker && ui.speaker !== 'none') || !!document.querySelector('#ui > .overlay:not(.hidden), #pause, #bugrep')
      || (document.getElementById('dialog') && !document.getElementById('dialog').classList.contains('hidden'));
  };
  function label() {
    const w = /^\/(w|whisper|ל)\s+(\S+)/i.exec(field.value), ch = w ? 'whisper' : SESSION.chan;
    chanCur.textContent = w ? `${t(S.whisper)}: ${w[2]}` : t(S.ch[ch]); // (S.ch.all is S.say's words, with the Spanish)
    form.classList.toggle('wh', ch === 'whisper'); form.dataset.ch = ch;
  }
  // (Roy 19.11) the channel list: the button at the field's left opens it; the field keeps the focus all along
  let listOpen = false, hi = 0;
  function showList(on) {
    listOpen = !!on; list.hidden = !listOpen; chan.setAttribute('aria-expanded', String(listOpen));
    if (listOpen) { list.style.width = chan.offsetWidth + 'px'; hi = Math.max(0, CHANNELS.indexOf(SESSION.chan)); mark(); } // (Roy 19.11: exactly the button's width)
  }
  function mark() { opts.forEach((o, i) => { o.classList.toggle('hi', i === hi); o.setAttribute('aria-selected', String(CHANNELS[i] === SESSION.chan)); }); }
  const WPRE = /^\/(w|whisper|ל)(\s+\S+)?\s?/i;
  function setChan(c) {
    if (!CHANNELS.includes(c)) return;
    SESSION.chan = c;
    if (c === 'whisper') { if (!/^\/(w|whisper|ל)(\s|$)/i.test(field.value)) { const to = target(); field.value = `/w ${to ? to + ' ' : ''}` + field.value; } }
    else if (WPRE.test(field.value)) field.value = field.value.replace(WPRE, ''); // (the "/w name " goes with the whisper channel)
    showList(false); label(); touch();
    field.focus({ preventScroll: true }); const n = field.value.length; field.setSelectionRange(n, n);
  }
  function localize() { chan.title = t(S.pick); list.setAttribute('aria-label', t(S.pick)); opts.forEach((o) => { o.textContent = t(S.ch[o.dataset.ch]); }); ghosts.forEach((o) => { o.textContent = t(S.ch[o.dataset.ch]); }); }
  const keepFocus = (e) => e.preventDefault(); // (a click on the button or the list leaves the focus in the field)
  chan.addEventListener('pointerdown', keepFocus); list.addEventListener('pointerdown', keepFocus);
  chan.addEventListener('mousedown', keepFocus); list.addEventListener('mousedown', keepFocus);
  chan.addEventListener('click', () => { showList(!listOpen); field.focus({ preventScroll: true }); });
  list.addEventListener('click', (e) => { const o = e.target.closest('li[data-ch]'); if (o) setChan(o.dataset.ch); });
  function openChat(prefill = '') {
    if (open) { if (prefill) { field.value = prefill; label(); } field.focus(); return true; }
    open = true; histI = -1; touch();
    input.keys.clear(); input.blockHeld = false; input.attackHeld = false; // she stops where she is
    el.classList.add('open'); form.hidden = false;
    if (!prefill && SESSION.chan === 'whisper') { const to = target(); prefill = `/w ${to ? to + ' ' : ''}`; } // (Roy 19.11) the whisper channel
    field.value = prefill; field.placeholder = t(S.hint); field.dir = 'auto'; localize(); showList(false); label();
    logEl.scrollTop = logEl.scrollHeight;
    setTimeout(() => { field.focus({ preventScroll: true }); const n = field.value.length; field.setSelectionRange(n, n); }, 0);
    return true;
  }
  function closeChat() {
    if (!open) return;
    open = false; el.classList.remove('open'); form.hidden = true; field.blur(); showList(false);
    input.keys.clear();
    for (const li of logEl.children) li.dataset.at = String(Math.max(+li.dataset.at, Date.now() - CHAT.fadeAfter + 6000)); oldNext = 0; // what was just read stays a moment
  }
  // every key, while the field is open, stops here; Enter (closed) opens it when nothing else wants the key
  function onKeyDown(e) {
    if (!open) {
      if (e.key !== 'Enter' || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
      const a = document.activeElement; if (a && a !== document.body && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(a.tagName)) return;
      if (busy()) return;
      e.preventDefault(); e.stopImmediatePropagation(); held.add(e.code); openChat(); return;
    }
    e.stopImmediatePropagation(); // nothing reaches the game's listeners (input.js, main.js, the windows)
    held.add(e.code); // (its keyup too, even when this key closes the field)
    if (e.isComposing) return;
    if (e.key === 'Tab') { e.preventDefault(); if (e.repeat) return; const n = CHANNELS.length; setChan(CHANNELS[(CHANNELS.indexOf(SESSION.chan) + (e.shiftKey ? n - 1 : 1)) % n]); return; } // (Roy 19.11)
    if (listOpen) { // (Roy 19.11) the channel list, open: the arrows move, Enter picks, Escape closes only the list
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); hi = (hi + (e.key === 'ArrowUp' ? CHANNELS.length - 1 : 1)) % CHANNELS.length; mark(); return; }
      if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) setChan(CHANNELS[hi]); return; }
      if (e.key === 'Escape') { e.preventDefault(); showList(false); return; }
      showList(false);
    }
    if (e.key === 'Escape') { e.preventDefault(); field.value = ''; closeChat(); return; }
    if (e.key === 'Enter') { e.preventDefault(); if (e.repeat) return; const v = field.value; field.value = ''; closeChat(); sendLine(v); return; }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (!sent.length) return; e.preventDefault();
      histI = e.key === 'ArrowUp' ? (histI < 0 ? sent.length - 1 : Math.max(0, histI - 1)) : histI < 0 ? -1 : histI + 1;
      if (histI >= sent.length) histI = -1;
      field.value = histI < 0 ? '' : sent[histI]; label(); return;
    }
    if (document.activeElement !== field) field.focus({ preventScroll: true }); // a click elsewhere took the focus: typing comes back here
  }
  const held = new Set(); // keys pressed for the chat: their keyups stay here as well
  const onKeyUp = (e) => { if (!open && !held.delete(e.code)) return; held.delete(e.code); input.keys.delete(e.code); e.stopImmediatePropagation(); };
  const onPress = (e) => { if (open) e.stopImmediatePropagation(); };
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
  window.addEventListener('keypress', onPress, true);
  field.addEventListener('input', () => { label(); touch(); });
  form.addEventListener('submit', (e) => e.preventDefault());
  // a click back into the world while typing: the field closes (what was typed stays for the next Enter)
  const onDown = (e) => { if (open && !el.contains(e.target)) { const keep = field.value; closeChat(); field.value = keep; } };
  window.addEventListener('pointerdown', onDown, true);

  // its place (Roy 31.10): 20% larger, always at the bottom left between the screen's edge and the HUD. With HUD 8 (one wide
  // strip) the strip moves right of the chat and, on a narrow screen, gets a little smaller: --o8-push, --o8-fit on #ui.
  // --chat-room is the height the chat may take without reaching what stands in the left column above it.
  let placedAt = 0, push = 0, fit = 1;
  const shown = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== 'hidden' ? r : null; };
  function place() {
    const now = performance.now(); if (now - placedAt < 250) return; placedAt = now;
    const ui = el.parentElement, cr = el.getBoundingClientRect(), dock = document.querySelector('#hud .hud-bottom .dock');
    const o8 = ui?.classList.contains('hud-o8') && !document.getElementById('touch'), hr = shown(dock);
    let p = 0, f = 1;
    if (o8 && hr) {
      const w = hr.width / fit, need = cr.right + 14, room = innerWidth - 12 - need; // the strip as it would stand unmoved
      if (innerWidth / 2 - w / 2 < need) { f = Math.max(.5, Math.min(1, room / w)); p = need + (w * f) / 2 - innerWidth / 2; }
    }
    if (Math.abs(p - push) > .5 || Math.abs(f - fit) > .001) { push = p; fit = f; ui.style.setProperty('--o8-push', Math.round(p) + 'px'); ui.style.setProperty('--o8-fit', f.toFixed(3)); }
    let ceil = 0;
    for (const s of ['#minimap', '#hud .hudbtns', '#hudfold', '#objective', '#tracker', '#partyframe']) { const r = shown(document.querySelector(s)); if (r && r.left < cr.right && r.right > cr.left && r.top < cr.bottom && r.bottom > ceil) ceil = r.bottom; }
    const room = Math.max(72, Math.round(cr.bottom - ceil - 10)) + 'px';
    if (room !== lastRoom) { lastRoom = room; el.style.setProperty('--chat-room', room); } // (Perf, Roy 31.10: written only when it changes)
  }
  let lastRoom = '';
  // Roy 31.10: the field open but empty and nothing said or typed for half a minute: the whole chat goes away
  let lastAct = Date.now();
  const touch = () => { lastAct = Date.now(); };

  // the log fades out line by line when the field is closed
  function update() {
    place(); syncParty();
    if (open && !field.value && Date.now() - lastAct > CHAT.fadeAfter) { closeChat(); for (const li of logEl.children) { li.dataset.at = '0'; li.classList.add('old'); } oldNext = 0; }
    if (open) return;
    // logic167: the lines are looked at again only when one of them is due to fade (or the log changed), not every frame
    const nowD = Date.now(); if (OPT167.on && nowD <= oldNext) return;
    const cut = nowD - CHAT.fadeAfter; let nx = Infinity;
    for (const li of logEl.children) { const at = +li.dataset.at; li.classList.toggle('old', at < cut); if (at >= cut && at + CHAT.fadeAfter < nx) nx = at + CHAT.fadeAfter; }
    oldNext = nx;
  }

  const offs = [rt.on('chat:global', (m, meta) => { if (meta.event === 'msg' && !meta.signed) said(m); }),
    rt.on('player:' + rt.meId(), (m, meta) => { if (meta.event === 'whisper' && !meta.signed) whisperIn(m); }),
    rt.on('player:' + rt.meId(), (m, meta) => { if (meta.event === 'gchat' && !meta.signed) groupIn(m); })]; // (Roy 19.11: chat_group)

  const api = {
    el, update, system, open: openChat, setChannel: setChan, get channel() { return SESSION.chan; }, translate, close: closeChat, get isOpen() { return open; }, send: sendLine, whisper,
    // registerCommand('name', fn) for "/name ...", or registerCommand(fn) for any "/..." line nothing else took.
    // fn({ cmd, args, raw, chat, rt, g }): return false (or, for the catch-all, anything but true) to pass it on
    registerCommand(name, fn) { if (typeof name === 'function') { catchAll.push(name); return () => catchAll.splice(catchAll.indexOf(name), 1); } commands.set(String(name).toLowerCase(), fn); return () => commands.delete(String(name).toLowerCase()); },
    lines: () => [...logEl.children].map((li) => ({ kind: li.className, text: li.textContent })),
    dispose() {
      for (const f of offs) f?.(); offParty?.();
      el.parentElement?.style.removeProperty('--o8-push'); el.parentElement?.style.removeProperty('--o8-fit');
      window.removeEventListener('keydown', onKeyDown, true); window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('keypress', onPress, true); window.removeEventListener('pointerdown', onDown, true);
      el.remove();
    },
    lang: () => LANG,
  };
  return api;
}
