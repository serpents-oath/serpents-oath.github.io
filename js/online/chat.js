// BETA ONLINE, Phase H: the chat, as Roy asked (26.10): Enter opens a text field on the LEFT of the screen, a second Enter
// sends; the log of what everyone says sits above the field on the left; and each line also shows as a small speech
// bubble over the speaker (js/online/overhead.js). A line goes through the server (rpc chat_send: length, a rate limit per
// account, mutes; the server puts the speaker's own name on it and publishes it with realtime.send), so no one can speak
// under another character's name. Whispers: "/w name text" (or the right-click menu's Whisper), "/r text" answers the
// last whisper; rpc whisper sends to that character's own player: topic. They show in the log in their own colour.
// While the field has focus no key reaches the game (one listener on the window, in the capture phase, as the bug report
// and the key window do), so WASD, the skills, P, G, B, Esc... type into the field instead.
// Commands: a line that starts with "/" goes to chat.registerCommand handlers first (Phase K's GM commands plug in here).
import { L } from '../text.js';
import { t, LANG } from '../i18n.js';
import { input } from '../input.js';
import { keyboardOpen } from '../keyboard.js';
import { maskText } from './profanity.js'; // Roy 31.10: curse words come out as asterisks (sent masked, and masked again when shown)
import { OPT167 } from '../opt167.js';

export const CHAT = { max: 200, keep: 60, fadeAfter: 30000, history: 20 };
const S = {
  say: L('לכולם', 'All'), whisper: L('לחישה', 'Whisper'),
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
    <form class="rt-entry parch" hidden autocomplete="off"><span class="rt-chan"></span><input type="text" name="msg" maxlength="${CHAT.max + 40}" spellcheck="false" autocomplete="off" enterkeyhint="send"></form>`;
  root.appendChild(el);
  const logEl = el.querySelector('.rt-log'), form = el.querySelector('.rt-entry'), field = form.querySelector('input'), chan = form.querySelector('.rt-chan');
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
  const errText = (e) => { const code = e?.code || 'UNEXPECTED'; return S.err[code] ? t(S.err[code]) : t(S.err.other).replace('{code}', code); };

  // ---------- sending ----------
  async function sendLine(raw) {
    const text = String(raw || '').trim();
    if (!text) return;
    sent.push(text); if (sent.length > CHAT.history) sent.shift();
    if (text.startsWith('/')) return command(text);
    if (rt.status !== 'on') return system(t(S.offline), true);
    try {
      const m = await rt.rpc('chat_send', { p_channel: 'global', p_text: maskText(text) });
      translate?.sent(m); // readers who want it in another language (the server says if there are any: m.tr)
      setTimeout(() => said(m), 4000); // (it comes back over the socket; this only covers a line that got lost on the way)
    } catch (e) { system(errText(e), true); }
  }
  async function whisper(to, text) {
    if (!to || !text) return system(t(S.wUsage), true);
    if (rt.status !== 'on') return system(t(S.offline), true);
    try { const m = await rt.rpc('whisper', { p_to_name: to, p_text: maskText(text) }); whisperOut(m); translate?.sent(m); } catch (e) { system(errText(e), true); }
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
    const w = /^\/(w|whisper|ל)\s+(\S+)/i.exec(field.value);
    chan.textContent = w ? `${t(S.whisper)}: ${w[2]}` : t(S.say);
    form.classList.toggle('wh', !!w);
  }
  function openChat(prefill = '') {
    if (open) { if (prefill) { field.value = prefill; label(); } field.focus(); return true; }
    open = true; histI = -1; touch();
    input.keys.clear(); input.blockHeld = false; input.attackHeld = false; // she stops where she is
    el.classList.add('open'); form.hidden = false;
    field.value = prefill; field.placeholder = t(S.hint); field.dir = 'auto'; label();
    logEl.scrollTop = logEl.scrollHeight;
    setTimeout(() => { field.focus({ preventScroll: true }); const n = field.value.length; field.setSelectionRange(n, n); }, 0);
    return true;
  }
  function closeChat() {
    if (!open) return;
    open = false; el.classList.remove('open'); form.hidden = true; field.blur();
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
    if (e.key === 'Escape') { e.preventDefault(); field.value = ''; closeChat(); return; }
    if (e.key === 'Enter') { e.preventDefault(); if (e.repeat) return; const v = field.value; field.value = ''; closeChat(); sendLine(v); return; }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (!sent.length) return; e.preventDefault();
      histI = e.key === 'ArrowUp' ? (histI < 0 ? sent.length - 1 : Math.max(0, histI - 1)) : histI < 0 ? -1 : histI + 1;
      if (histI >= sent.length) histI = -1;
      field.value = histI < 0 ? '' : sent[histI]; label(); return;
    }
    if (e.key === 'Tab') { e.preventDefault(); return; }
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
    place();
    if (open && !field.value && Date.now() - lastAct > CHAT.fadeAfter) { closeChat(); for (const li of logEl.children) { li.dataset.at = '0'; li.classList.add('old'); } oldNext = 0; }
    if (open) return;
    // logic167: the lines are looked at again only when one of them is due to fade (or the log changed), not every frame
    const nowD = Date.now(); if (OPT167.on && nowD <= oldNext) return;
    const cut = nowD - CHAT.fadeAfter; let nx = Infinity;
    for (const li of logEl.children) { const at = +li.dataset.at; li.classList.toggle('old', at < cut); if (at >= cut && at + CHAT.fadeAfter < nx) nx = at + CHAT.fadeAfter; }
    oldNext = nx;
  }

  const offs = [rt.on('chat:global', (m, meta) => { if (meta.event === 'msg' && !meta.signed) said(m); }),
    rt.on('player:' + rt.meId(), (m, meta) => { if (meta.event === 'whisper' && !meta.signed) whisperIn(m); })];

  const api = {
    el, update, system, open: openChat, translate, close: closeChat, get isOpen() { return open; }, send: sendLine, whisper,
    // registerCommand('name', fn) for "/name ...", or registerCommand(fn) for any "/..." line nothing else took.
    // fn({ cmd, args, raw, chat, rt, g }): return false (or, for the catch-all, anything but true) to pass it on
    registerCommand(name, fn) { if (typeof name === 'function') { catchAll.push(name); return () => catchAll.splice(catchAll.indexOf(name), 1); } commands.set(String(name).toLowerCase(), fn); return () => commands.delete(String(name).toLowerCase()); },
    lines: () => [...logEl.children].map((li) => ({ kind: li.className, text: li.textContent })),
    dispose() {
      for (const f of offs) f?.();
      el.parentElement?.style.removeProperty('--o8-push'); el.parentElement?.style.removeProperty('--o8-fit');
      window.removeEventListener('keydown', onKeyDown, true); window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('keypress', onPress, true); window.removeEventListener('pointerdown', onDown, true);
      el.remove();
    },
    lang: () => LANG,
  };
  return api;
}
