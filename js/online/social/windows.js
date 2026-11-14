// BETA ONLINE Phase I: the Party (P), Guild (G) and Friends (B) windows, in the look of the satchel and skills windows
// (dark plum plate, gold title, rounded corners, draggable by the head, remembered where the player put them). Every
// window adds people BY NAME (Roy 26.10), and right-clicking a player does the same (index.js).
//   const W = createWindows(ctx)   W.toggle('party' | 'guild' | 'friends')   W.open(kind)   W.close(kind)   W.render()
// ctx: { state() -> the last social_state, me() -> my character id, live(id) -> realtime entry, myZone(), myHp(),
//        act: { ...one async function per action; each resolves to a message for the player or throws }, keyOf(kind), sfx,
//        openEmblem(), root }
import { makeDraggable, frontmost } from '../../winmgr.js';
import { t } from '../../i18n.js';
import { S, fmt, socialError } from './strings.js';
import { partyTotal } from './rules.js';
import { toDataUrl } from './emblem.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tx = (o) => esc(t(o));
const KINDS = { party: { title: S.party, id: 'soparty' }, guild: { title: S.guild, id: 'soguild' }, friends: { title: S.friends, id: 'sofriends' } };

export function createWindows(ctx) {
  const open = {};
  const isOpen = (k) => !!open[k];

  function frame(kind) {
    const K = KINDS[kind], el = document.createElement('div');
    el.className = `win sowin so-${kind}`; el.id = K.id; el.setAttribute('role', 'dialog'); el.setAttribute('aria-labelledby', K.id + '-t');
    el.innerHTML = `<div class="whead"><h2 class="ribbon" id="${K.id}-t"><span>${tx(K.title)}</span></h2><span class="sub"></span><span class="kk"></span>
      <button type="button" class="mt x" data-a="close" aria-label="${tx(S.close)}" title="${tx(S.close)}">✕</button></div>
      <div class="sobody scrolly"></div>
      <div class="sofoot"></div>
      <p class="omsg" role="status" aria-live="polite"></p>`;
    (ctx.root || document.getElementById('ui')).appendChild(el);
    el.style.position = 'fixed'; // (winmgr then keeps its height free: it grows with the rows)
    const win = makeDraggable(el, { id: K.id, handle: el.querySelector('.whead') });
    win.soKind = kind; // (index.js: Escape closes the frontmost of these)
    const W = { kind, el, win, sig: '', msg: (s, kind2 = 'err') => { const m = el.querySelector('.omsg'); m.textContent = s || ''; m.className = 'omsg ' + (s ? kind2 : ''); } };
    el.addEventListener('click', (e) => onClick(W, e));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches('input.soname')) { e.preventDefault(); e.target.closest('.soadd')?.querySelector('button')?.click(); }
    });
    return W;
  }
  function place(W) {
    // side by side the first time: party to the left, friends to the right, guild in the middle (unless remembered)
    if (W.win.restore()) return;
    const r = W.el.getBoundingClientRect(), gap = 12, i = { party: 0, guild: 1, friends: 2 }[W.kind];
    const x0 = (innerWidth - (3 * r.width + 2 * gap)) / 2; // (three columns when they fit; a narrow screen stacks them)
    const x = x0 >= 8 ? x0 + i * (r.width + gap) : (innerWidth - r.width) / 2 + (i - 1) * 24;
    W.win.place(x, Math.max(70, Math.min(150, (innerHeight - r.height) / 2 - 60)) + (x0 >= 8 ? 0 : i * 24));
  }
  function openWin(kind) {
    if (open[kind]) { open[kind].win.front(); return open[kind]; }
    const W = frame(kind); open[kind] = W;
    render(kind, true); place(W); ctx.sfx?.('inv_open');
    // (no focus taken on open: she keeps walking with WASD, and the same key closes the window; a click on the field types)
    return W;
  }
  function closeWin(kind) {
    const W = open[kind]; if (!W) return false;
    W.win.destroy(); W.el.remove(); delete open[kind]; ctx.sfx?.('inv_close');
    if (W.el.contains(document.activeElement)) document.activeElement.blur?.();
    return true;
  }
  const toggle = (kind) => (open[kind] ? closeWin(kind) : openWin(kind));

  // ---------------------------------------------------------------- pieces
  const addRow = (ph, btn, act) => `<div class="soadd"><input class="soname" name="soname" type="text" maxlength="16" autocomplete="off" spellcheck="false" placeholder="${tx(ph)}" aria-label="${tx(ph)}"><button type="button" class="sobtn go" data-a="${act}">${tx(btn)}</button></div>`;
  const dot = (on) => `<i class="dot${on ? ' on' : ''}" title="${tx(on ? S.online : S.offline)}" aria-label="${tx(on ? S.online : S.offline)}"></i>`;
  const btn = (a, label, o = {}) => `<button type="button" class="sobtn${o.cls ? ' ' + o.cls : ''}" data-a="${a}"${o.name ? ` data-name="${esc(o.name)}"` : ''}${o.id ? ` data-id="${esc(o.id)}"` : ''}${o.confirm ? ' data-confirm="1"' : ''} title="${tx(label)}">${o.icon || ''}<span>${tx(label)}</span></button>`;
  const onlineOf = (m) => m.id === ctx.me() || !!m.online || !!ctx.live(m.id);
  function invitesIn(kinds) {
    const st = ctx.state(); const list = (st?.invites_in || []).filter((i) => kinds.includes(i.kind)); if (!list.length) return '';
    const line = (i) => fmt(i.kind === 'party' ? S.invParty : i.kind === 'guild' ? S.invGuild : S.invFriend, { name: esc(i.from_name), guild: esc(i.guild_name || '') });
    return `<div class="soinvs"><h3>${tx(kinds.includes('friend') ? S.requestsIn : S.invitesIn)}</h3>${list.map((i) => `<div class="soinvrow"><span>${line(i)}</span>${btn('accept', S.accept, { id: i.id, cls: 'go' })}${btn('decline', S.decline, { id: i.id })}</div>`).join('')}</div>`;
  }
  function invitesOut(kind) {
    const list = (ctx.state()?.invites_out || []).filter((i) => i.kind === kind); if (!list.length) return '';
    return `<div class="soouts">${list.map((i) => `<div class="soout"><span>${esc(i.to_name)}</span><small>${tx(S.pending)}</small>${btn('cancelinv', S.cancel, { id: i.id, cls: 'mini' })}</div>`).join('')}</div>`;
  }

  // ---------------------------------------------------------------- party
  function partyHtml() {
    const st = ctx.state(), P = st?.party, me = ctx.me(), lead = P && P.leader_id === me, myZone = ctx.myZone();
    const sub = P ? `${P.members.length}/${st.cfg?.party_max ?? 8}` : '';
    let body = '';
    if (!P) body = `<p class="soempty">${tx(S.noParty)}</p>`;
    else {
      const here = P.members.filter((m) => m.id === me || ctx.live(m.id)?.zone === myZone).length;
      body = `<ul class="solist">${P.members.map((m) => {
        const L = ctx.live(m.id), mine = m.id === me, hp = mine ? ctx.myHp() : L ? { hp: L.hp, max: L.maxHp } : null;
        const f = hp && hp.max > 0 ? Math.max(0, Math.min(1, hp.hp / hp.max)) : null;
        const away = !mine && (!L || L.zone !== myZone);
        return `<li class="sorow${mine ? ' me' : ''}${away ? ' away' : ''}" data-id="${esc(m.id)}">
          ${dot(onlineOf(m))}<span class="nm">${m.leader ? '<i class="crown" title="' + tx(S.leader) + '"></i>' : ''}<b>${esc(m.name)}</b>${mine ? ` <small>(${tx(S.you)})</small>` : ''}</span>
          <span class="lv">${tx(S.lv)} ${esc(L?.level ?? m.level)}</span>
          <span class="hpb${f == null ? ' none' : f < .3 ? ' low' : ''}" title="${hp ? `${Math.round(hp.hp)}/${Math.round(hp.max)}` : ''}"><i style="width:${f == null ? 0 : (f * 100).toFixed(1)}%"></i></span>
          ${away ? `<small class="zn">${tx(S.elsewhere)}</small>` : ''}
          ${lead && !mine ? `<span class="tools">${btn('promote', S.promote, { name: m.name, cls: 'mini' })}${btn('kick', S.kick, { name: m.name, cls: 'mini warn', confirm: true })}</span>` : ''}
        </li>`;
      }).join('')}</ul>
      <p class="sonote">${here > 1 ? fmt(S.partyBonus, { n: here, p: Math.round((partyTotal(1, here) - 1) * 100) }) : tx(S.partyAlone)}</p>`;
    }
    body += (P ? '' : invitesIn(['party'])) + invitesOut('party');
    const canInvite = !P || lead;
    const foot = `${canInvite ? addRow(S.namePh, S.invite, 'pinvite') : ''}
      ${P ? `<div class="sorowbtns">${btn('pleave', S.leaveParty, { cls: 'warn', confirm: true })}${lead ? btn('pdisband', S.disbandParty, { cls: 'warn', confirm: true }) : ''}</div>` : `<div class="sorowbtns">${btn('pcreate', S.createParty, { cls: 'go' })}</div>`}`;
    return { sub, body, foot, sig: JSON.stringify([P, st?.invites_in, st?.invites_out, myZone]) };
  }
  // ---------------------------------------------------------------- guild
  function guildHtml() {
    const st = ctx.state(), G = st?.guild, me = ctx.me();
    if (!G) {
      return { sub: '', sig: JSON.stringify([null, st?.invites_in, st?.cfg]), foot: '',
        body: `<p class="soempty">${fmt(S.noGuild, { fee: esc(st?.cfg?.guild_fee ?? 500) })}</p>${invitesIn(['guild'])}` };
    }
    const rank = G.my_rank, lead = rank === 'leader', off = rank === 'officer';
    const rankName = (r) => tx(r === 'leader' ? S.leader : r === 'officer' ? S.officer : S.member);
    const em = toDataUrl(G.emblem);
    const body = `<div class="sogh"><span class="gem"${em ? ` style="background-image:url('${em}')"` : ''}></span>
        <div><b class="gname">${esc(G.name)}</b><small>${fmt(S.members, { n: G.members.length })} · ${fmt(S.rankOf, { r: rankName(rank) })}</small>
        ${lead ? btn('emblem', S.editEmblem, { cls: 'mini' }) : ''}</div></div>
      <ul class="solist">${G.members.map((m) => {
        const mine = m.id === me, L = ctx.live(m.id);
        const tools = mine ? '' : lead ? `${btn(m.rank === 'officer' ? 'demote' : 'officer', m.rank === 'officer' ? S.makeMember : S.makeOfficer, { name: m.name, cls: 'mini' })}${btn('gleader', S.promote, { name: m.name, cls: 'mini', confirm: true })}${btn('gkick', S.kick, { name: m.name, cls: 'mini warn', confirm: true })}`
          : off && m.rank === 'member' ? btn('gkick', S.kick, { name: m.name, cls: 'mini warn', confirm: true }) : '';
        return `<li class="sorow${mine ? ' me' : ''}" data-id="${esc(m.id)}">${dot(onlineOf(m))}<span class="nm">${m.rank === 'leader' ? '<i class="crown"></i>' : ''}<b>${esc(m.name)}</b>${mine ? ` <small>(${tx(S.you)})</small>` : ''}</span>
          <span class="lv">${tx(S.lv)} ${esc(L?.level ?? m.level)}</span><span class="rk r-${esc(m.rank)}">${rankName(m.rank)}</span><small class="on">${tx(onlineOf(m) ? S.online : S.offline)}</small>
          ${tools ? `<span class="tools">${tools}</span>` : ''}</li>`;
      }).join('')}</ul>${invitesOut('guild')}`;
    const foot = `${lead || off ? addRow(S.namePh, S.invite, 'ginvite') : ''}
      <div class="sorowbtns">${btn('gleave', S.leaveGuild, { cls: 'warn', confirm: true })}${lead ? btn('gdisband', S.disbandGuild, { cls: 'warn', confirm: true }) : ''}</div>`;
    return { sub: '', body, foot, sig: JSON.stringify([G, st?.invites_out, Object.fromEntries(G.members.map((m) => [m.id, !!ctx.live(m.id)]))]) };
  }
  // ---------------------------------------------------------------- friends
  function friendsHtml() {
    const st = ctx.state(), F = st?.friends || [];
    const n = F.filter((f) => onlineOf(f)).length;
    const body = `${F.length ? `<ul class="solist">${F.map((f) => {
      const L = ctx.live(f.id), on = onlineOf(f), where = on ? (L ? (L.zone === ctx.myZone() ? t(S.online) : t(S.elsewhere)) : t(S.online)) : t(S.offline);
      return `<li class="sorow${on ? '' : ' off'}" data-id="${esc(f.id)}">${dot(on)}<span class="nm"><b>${esc(f.name)}</b></span><span class="lv">${tx(S.lv)} ${esc(L?.level ?? f.level)}</span><small class="on">${esc(where)}</small>
        <span class="tools">${btn('fremove', S.remove, { name: f.name, cls: 'mini warn', confirm: true })}</span></li>`;
    }).join('')}</ul>` : `<p class="soempty">${tx(S.noFriends)}</p>`}${invitesIn(['friend'])}${invitesOut('friend')}`;
    return { sub: F.length ? `${n}/${F.length}` : '', body, foot: addRow(S.namePh, S.add, 'fadd'), sig: JSON.stringify([F, st?.invites_in, st?.invites_out, F.map((f) => [ctx.live(f.id)?.zone, ctx.live(f.id)?.level])]) };
  }
  const HTML = { party: partyHtml, guild: guildHtml, friends: friendsHtml };

  function render(kind, force = false) {
    const W = open[kind]; if (!W) return;
    const h = HTML[kind]();
    const k = ctx.keyOf(kind); W.el.querySelector('.kk').innerHTML = k ? `<kbd>${esc(k)}</kbd>` : '';
    W.el.querySelector('.sub').textContent = h.sub || '';
    // keep what the player is typing (and the focus) across a refresh
    const inp = W.el.querySelector('input.soname'), typed = inp?.value || '', focused = inp && document.activeElement === inp;
    if (!force && h.sig === W.sig) { liveBits(W); return; }
    W.sig = h.sig;
    W.el.querySelector('.sobody').innerHTML = h.body;
    W.el.querySelector('.sofoot').innerHTML = h.foot;
    const inp2 = W.el.querySelector('input.soname'); if (inp2) { inp2.value = typed; if (focused) inp2.focus({ preventScroll: true }); }
  }
  // the HP bars between full renders (they move every frame in a fight)
  function liveBits(W) {
    if (W.kind !== 'party') return;
    for (const li of W.el.querySelectorAll('.sorow[data-id]')) {
      const id = li.dataset.id, mine = id === ctx.me(), L = ctx.live(id), hp = mine ? ctx.myHp() : L ? { hp: L.hp, max: L.maxHp } : null;
      const b = li.querySelector('.hpb'); if (!b || !hp || !(hp.max > 0)) continue;
      const f = Math.max(0, Math.min(1, hp.hp / hp.max)); b.querySelector('i').style.width = (f * 100).toFixed(1) + '%'; b.classList.toggle('low', f < .3); b.classList.remove('none');
      b.title = `${Math.round(hp.hp)}/${Math.round(hp.max)}`;
    }
  }

  // ---------------------------------------------------------------- clicks
  async function onClick(W, e) {
    const b = e.target.closest('button[data-a]'); if (!b || b.disabled) return;
    const a = b.dataset.a;
    if (a === 'close') { closeWin(W.kind); return; }
    // a button that ends or removes something asks once more ("Sure?") before it acts
    if (b.dataset.confirm && !b.classList.contains('arm')) {
      for (const o of W.el.querySelectorAll('.arm')) disarm(o);
      b.classList.add('arm'); b.dataset.label = b.querySelector('span').textContent; b.querySelector('span').textContent = t(S.sure);
      b._t = setTimeout(() => disarm(b), 3500); ctx.sfx?.('ui'); return;
    }
    disarm(b);
    const name = b.dataset.name, id = b.dataset.id, field = W.el.querySelector('input.soname'), typed = (field?.value || '').trim();
    const run = {
      pinvite: () => ctx.act.partyInvite(typed), ginvite: () => ctx.act.guildInvite(typed), fadd: () => ctx.act.friendAdd(typed),
      accept: () => ctx.act.answer(id, true), decline: () => ctx.act.answer(id, false), cancelinv: () => ctx.act.cancel(id),
      pcreate: () => ctx.act.partyCreate(), pleave: () => ctx.act.partyLeave(), pdisband: () => ctx.act.partyDisband(), kick: () => ctx.act.partyKick(name), promote: () => ctx.act.partyPromote(name),
      gleave: () => ctx.act.guildLeave(), gdisband: () => ctx.act.guildDisband(), gkick: () => ctx.act.guildKick(name), gleader: () => ctx.act.guildLeader(name),
      officer: () => ctx.act.guildRank(name, 'officer'), demote: () => ctx.act.guildRank(name, 'member'), fremove: () => ctx.act.friendRemove(name),
      emblem: () => ctx.openEmblem(),
    }[a];
    if (!run) return;
    if (['pinvite', 'ginvite', 'fadd'].includes(a) && !typed) { field?.focus(); return; }
    ctx.sfx?.('ui'); b.disabled = true; W.msg('');
    try {
      const said = await run();
      // sent: the field (re-made by the refresh meanwhile) empties and lets go of the keys, so P / G / B work again
      if (['pinvite', 'ginvite', 'fadd'].includes(a)) { const f = W.el.querySelector('input.soname'); if (f) { f.value = ''; f.blur(); } }
      if (said) W.msg(said, 'ok');
    } catch (err) { W.msg(socialError(err), 'err'); }
    finally { b.disabled = false; renderAll(); }
  }
  function disarm(b) { if (!b?.classList.contains('arm')) return; clearTimeout(b._t); b.classList.remove('arm'); if (b.dataset.label) b.querySelector('span').textContent = b.dataset.label; }
  function renderAll(force = false) { for (const k of Object.keys(open)) render(k, force); }

  return {
    open: openWin, close: closeWin, toggle, isOpen, render: renderAll, get: (k) => open[k],
    // Escape: the frontmost of these windows closes (true when one did)
    closeFront() { const f = frontmost(); if (f?.soKind && open[f.soKind]) { closeWin(f.soKind); return true; } return false; },
    closeAll() { for (const k of Object.keys(open)) closeWin(k); },
  };
}
