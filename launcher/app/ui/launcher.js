// The launcher page. It only draws what main.js reports (window.soLauncher.onModel) and sends named actions back.
// Everything shown from the network (news, clip captions) goes in with textContent, never as markup.
(() => {
  'use strict';
  const api = window.soLauncher;
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const TXT = window.SO_TEXT;
  let L = 'en', T = TXT.en, info = null, model = null, news = null;

  const fill = (s, v = {}) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] == null ? '' : String(v[k])));
  const fmtBytes = (n) => {
    if (n == null || !Number.isFinite(n)) return '';
    const u = T.units; let i = 0, x = n;
    while (x >= 1024 && i < u.length - 1) { x /= 1024; i++; }
    const s = i === 0 ? String(Math.round(x)) : x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2);
    return '⁦' + s + ' ' + u[i] + '⁩';
  };
  const fmtPct = (d, t) => (t > 0 ? Math.floor((Math.min(d, t) / t) * 100) + '%' : '');
  const fmtTime = (s) => (s < 60 ? `${Math.max(1, Math.round(s))}s` : `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, '0')}s`);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MON_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const fmtDate = (d) => { const [y, m, dd] = d.split('-').map(Number); return L === 'he' ? `${dd}.${m}.${y}` : L === 'es' ? `${dd} ${MON_ES[m - 1]} ${y}` : `${dd} ${MON[m - 1]} ${y}`; };
  const fmtWhen = (iso) => { try { return new Intl.DateTimeFormat(L === 'he' ? 'he-IL' : L === 'es' ? 'es-ES' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)); } catch { return ''; } };

  // ---------- language (v31b, Roy: chosen here only; the game reads the same choice when it starts) ----------
  // Kept in the file:// localStorage the game shares (and handed to the game window by main.js): written to the
  // player-wide 'serpents-oath-lang' (what the game reads first, js/i18n.js), to this launcher's own 'so-launcher-lang',
  // and to the legacy 'lang' field of an existing 'serpents-oath-save'. None stored yet: the first launch asks once,
  // offering the game's old saved language, else the system's.
  const LKEY = 'so-launcher-lang', GKEY = 'serpents-oath-lang', SKEY = 'serpents-oath-save';
  const okL = (v) => (v === 'he' || v === 'en' || v === 'es' ? v : null); // (es: Roy 30.10, the launcher and BETA ONLINE; the campaign shows English)
  function storedLang() { try { return okL(localStorage.getItem(GKEY)) || okL(localStorage.getItem(LKEY)); } catch { return null; } }
  function storeLang(l) {
    try { localStorage.setItem(GKEY, l); localStorage.setItem(LKEY, l); } catch { return; }
    try { const s = JSON.parse(localStorage.getItem(SKEY) || 'null'); if (s && typeof s === 'object' && s.lang !== l) { s.lang = l; localStorage.setItem(SKEY, JSON.stringify(s)); } } catch { /* a save it cannot read stays as it is */ }
  }
  function pickLang() {
    const v = storedLang(); if (v) return v;
    try { const s = JSON.parse(localStorage.getItem('serpents-oath-save') || 'null'); if (s && okL(s.lang)) return s.lang; } catch {}
    return 'en'; // English by default, whatever the system language (Roy, 27.10)
  }
  function setLang(l) {
    L = l; T = { ...TXT.en, ...TXT[l] };
    const h = document.documentElement; h.lang = l; h.dir = l === 'he' ? 'rtl' : 'ltr';
    api.setLang(l);
    document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = T[e.dataset.t]; });
    const lb = $('#lang'); $('#lang-cur').textContent = T.lang; lb.setAttribute('aria-label', T.lang_aria); lb.title = T.lang_aria;
    for (const b of document.querySelectorAll('#lang-menu .lopt')) b.setAttribute('aria-checked', String(b.dataset.l === l));
    $('#lm-p').textContent = T.lang_first;
    for (const [id, k] of [['#w-min', 'w_min'], ['#w-close', 'w_close']]) { $(id).setAttribute('aria-label', T[k]); $(id).title = T[k]; }
    winState(document.body.classList.contains('maxed'));
    $('#online-more').setAttribute('aria-label', T.online_more); $('#online-more').title = T.online_more;
    caption();
    window.SO_ACCOUNT?.lang(T, L);
    if (model) render(model); else renderOnline(null);
    renderNews();
  }

  // ---------- the model -> the page ----------
  function versionOf(m) { return m.install.round || m.remote.round || ''; }
  // a newer release than the installed game (main.js updateAvailable): UPDATE takes CAMPAIGN's place (Roy 28.10)
  const hasUpdate = (m) => m.install.status === 'ready' && m.remote.state === 'ok' && m.remote.serial > (m.install.serial || 0);
  function render(m) {
    model = m;
    // the account (Roy 30.10): the sign-in page comes first and covers the launcher until the player is signed in
    const gate = window.SO_ACCOUNT ? window.SO_ACCOUNT.render(m, T, L) : false;
    $('#main').hidden = gate;
    renderAccountBar(m, gate);
    const inst = m.install, job = m.job, remote = m.remote;
    const busyJob = job && job.kind !== 'verify' ? job : null;
    // version line under the logo
    const ver = $('#ver'); ver.textContent = '';
    if (inst.round) { ver.append(T.ver_installed + ' '); ver.append(el('b', '', String(inst.round))); }
    else if (inst.status !== 'unknown') ver.append(T.ver_none);
    // primary button
    const P = $('#primary'), pt = $('#primary-t'), ps = $('#primary-s');
    let kind = 'campaign', label = T.campaign, sub = T.sub_ready, disabled = false;
    if (busyJob) {
      kind = 'busy'; disabled = true;
      label = busyJob.kind === 'update' ? T.updating : busyJob.kind === 'repair' ? T.repair : T.downloading;
      sub = busyJob.phase === 'downloading' ? fmtPct(busyJob.done, busyJob.total) || T.sub_wait : busyJob.phase === 'waiting-for-game' ? T.sub_playing : T.sub_wait;
      if (busyJob.phase === 'waiting-for-game' && m.game.running) { kind = 'campaign'; label = T.campaign; disabled = false; }
    } else if (inst.status === 'unknown' || (job && job.kind === 'verify') || (m.phase === 'checking' && inst.status !== 'ready')) {
      kind = 'busy'; label = T.checking; sub = T.sub_wait; disabled = true;
    } else if (inst.status === 'ready' && hasUpdate(m) && !m.game.launching) {
      kind = 'update'; label = T.update; sub = fill(T.sub_update, { v: remote.round });
    } else if (inst.status === 'ready') {
      if (m.game.running) sub = m.game.mode === 'online' ? T.sub_ready : T.sub_playing; // BETA ONLINE's window says so on its own button
      else if (m.game.launching) { sub = m.game.mode === 'online' ? T.sub_ready : T.sub_launching; disabled = true; }
    } else if (inst.status === 'damaged') {
      kind = 'repair'; label = T.repair; sub = fill(T.sub_repair, { n: inst.problems });
    } else if (inst.status === 'partial') {
      kind = 'resume'; label = T.resume; sub = T.sub_resume; disabled = remote.state !== 'ok';
    } else {
      kind = 'install'; label = T.download; // Roy 28.10: DOWNLOAD, not INSTALL (setting up the launcher is not installing the game)
      if (remote.state === 'ok') sub = fill(T.sub_install, { v: remote.round, mb: fmtBytes(remote.dlSize) });
      else { sub = T.sub_install_off; disabled = remote.state !== 'checking' ? true : true; }
    }
    P.dataset.kind = kind; pt.textContent = label; ps.textContent = sub; P.disabled = disabled;
    P.classList.toggle('ready', kind === 'campaign' && !disabled && !m.game.running && !m.game.launching);
    renderOnline(m, { kind, disabled, sub });
    // the install panel takes the place of the mode buttons while it is open
    const panelOpen = !!m.installPanel && !busyJob;
    $('#ipanel').hidden = !panelOpen; $('#modes').hidden = panelOpen; $('#status').hidden = panelOpen;
    if (panelOpen) renderPanel(m);
    renderStatus(m);
    // banner: a newer launcher on the website
    const b = $('#banner'); b.textContent = '';
    if (m.launcher.updateAvailable || m.launcher.tooOld) {
      b.hidden = false;
      b.append(el('span', '', m.launcher.latest ? fill(T.b_launcher, { v: m.launcher.latest }) : T.b_launcher_needed));
      const go = el('button', 'chip', T.a_get_launcher); go.type = 'button'; go.onclick = () => api.action('open', 'launcherDownload'); b.append(go);
    } else b.hidden = true;
    const ex = $('#exit span'); ex.textContent = busyJob && ['installing', 'verifying-update', 'rolling-back'].includes(busyJob.phase) ? T.exit_busy : T.exit;
    $('#auto-upd').checked = !!m.settings?.autoUpdate;
    $('#b-ver').textContent = `Launcher ${info?.version || ''} · ${(T.platform[info?.platform] || info?.platform || '')}${info?.test ? ' · TEST' : ''}`;
  }

  // the footer: who is signed in, and Log out (or Sign in when the player went on offline)
  function renderAccountBar(m, gate) {
    const a = m.account || {}, bar = $('#b-acct'), out = $('#logout');
    const on = !gate && (a.status === 'signed-in' || a.status === 'offline');
    bar.hidden = !on || !a.username; out.hidden = !on;
    if (on) {
      const who = a.username || '';
      $('#b-acct-name').textContent = a.status === 'offline' ? fill(T.acct_offline, { who }) : who;
      bar.title = fill(T.acct_aria, { who });
      out.querySelector('span').textContent = a.username ? T.acct_logout : T.acct_signin;
    }
  }
  $('#logout').onclick = () => api.auth(model?.account?.username ? 'signout' : 'to-signin');

  function act(label, name, arg, cls = 'chip') { const b = el('button', cls, label); b.type = 'button'; b.onclick = () => api.action(name, arg); return b; }

  function renderStatus(m) {
    const inst = m.install, job = m.job, remote = m.remote, v = versionOf(m);
    const st = $('#status'), text = $('#status-text'), bar = $('#pbar'), fillEl = $('#pbar-fill'), meta = $('#st-meta'), acts = $('#st-acts');
    let tone = 'idle', msg = '', prog = null, indet = false; meta.textContent = ''; acts.textContent = '';
    const metaBit = (s) => { const sp = el('span'); sp.textContent = s; meta.append(sp); };
    if (job) {
      tone = 'busy';
      const ph = job.phase;
      if (job.kind === 'verify') { msg = T.s_verify; if (job.total > 0) prog = [job.done, job.total]; else indet = true; }
      else if (ph === 'planning') { msg = T.s_plan; indet = true; }
      else if (ph === 'downloading') {
        msg = job.kind === 'update' ? fill(T.s_dl_update, { v: remote.round }) : job.kind === 'repair' ? T.s_dl_repair : T.s_dl_install;
        if (job.total > 0) {
          prog = [job.done, job.total];
          metaBit(fmtPct(job.done, job.total)); metaBit(fill(T.m_bytes, { done: fmtBytes(job.done), total: fmtBytes(job.total) }));
          if (job.speed > 0) { metaBit(fill(T.m_speed, { speed: fmtBytes(job.speed) })); const left = (job.total - job.done) / job.speed; if (left > 2) metaBit(fill(T.m_eta, { eta: fmtTime(left) })); }
        } else indet = true;
        if (job.retry) msg = fill(T.s_retry, { n: job.retry + 1 });
        acts.append(act(T.a_cancel, 'cancel', null, 'chip ghost'));
      } else if (ph === 'waiting-for-game') { msg = T.s_wait_game; tone = 'warn'; }
      else if (ph === 'installing') { msg = T.s_installing; if (job.total > 0) { prog = [job.done, job.total]; metaBit(fill(T.m_files, { done: job.done, total: job.total })); } else indet = true; }
      else if (ph === 'verifying-update') { msg = T.s_verifying_update; if (job.total > 0) prog = [job.done, job.total]; else indet = true; }
      else if (ph === 'rolling-back') { msg = T.s_rollback; indet = true; tone = 'warn'; }
      else { msg = T.s_plan; indet = true; }
    } else if (m.phase === 'initializing') { tone = 'busy'; msg = T.s_init; indet = true; }
    else if (m.phase === 'checking') { tone = 'busy'; msg = T.s_check; indet = true; }
    else if (m.game.launching) { tone = 'busy'; msg = T.s_launching; indet = true; }
    else if (m.game.running) { tone = 'ok'; msg = T.s_playing; }
    else if (m.notice && m.notice.kind === 'error') {
      tone = 'error'; msg = T['e_' + m.notice.code] || T.e_ERROR;
      if (['OFFLINE', 'SERVER', 'STALLED', 'INCOMPLETE', 'HTTP', 'HASH_MISMATCH', 'BUSY', 'NO_SPACE'].includes(m.notice.code)) acts.append(act(T.a_retry, 'retry', 'job'));
      if (['LAUNCH_FAILED', 'ENTRY_MISSING'].includes(m.notice.code) && inst.status === 'ready') acts.append(act(T.a_repair, 'repair'));
      acts.append(act(T.a_dismiss, 'dismiss', null, 'chip ghost'));
    } else if (m.game.error) {
      tone = 'error'; msg = T['e_' + m.game.error] || T.e_ERROR;
      if (inst.status === 'ready') acts.append(act(T.a_repair, 'repair', null, 'chip ghost'));
    } else if (m.notice && m.notice.kind === 'ok') { tone = 'ok'; msg = T['n_' + m.notice.code] || ''; }
    else if (m.notice && m.notice.kind === 'info') { tone = 'busy'; msg = T['n_' + m.notice.code] || ''; indet = true; }
    else if (inst.status === 'ready') {
      if (remote.state === 'ok' && remote.serial <= (inst.serial || 0)) { tone = 'ok'; msg = fill(T.s_uptodate, { v }); }
      else if (hasUpdate(m)) { tone = 'warn'; msg = fill(T.s_update, { v: remote.round, cur: inst.round }); acts.append(act(fill(T.a_play_old, { v: inst.round }), 'campaign', null, 'chip ghost')); }
      else if (m.launcher.tooOld) { tone = 'warn'; msg = fill(T.s_too_old, { v }); }
      else if (remote.state === 'offline') { tone = 'warn'; msg = fill(T.s_offline, { v }); acts.append(act(T.a_retry, 'retry')); }
      else if (remote.state === 'no-release') { tone = 'warn'; msg = fill(T.s_norelease, { v }); }
      else if (remote.state === 'error') { tone = 'error'; msg = remote.error === 'NO_KEY' ? T.e_NO_KEY : remote.error === 'WRONG_PLATFORM' ? T.e_WRONG_PLATFORM : fill(T.s_insecure, { v }); acts.append(act(T.a_retry, 'retry')); }
      else { tone = 'warn'; msg = fill(T.s_ready_unchecked, { v }); }
    } else if (inst.status === 'damaged') { tone = 'warn'; msg = fill(T.s_damaged, { n: inst.problems }); }
    else if (inst.status === 'partial') { tone = 'warn'; msg = T.s_partial; acts.append(act(T.a_discard, 'discard-partial', null, 'chip ghost')); if (remote.state !== 'ok') acts.append(act(T.a_retry, 'retry')); }
    else if (inst.status === 'missing') { tone = 'warn'; msg = T.s_missing; acts.append(act(T.a_locate, 'locate')); }
    else if (inst.status === 'not-installed') {
      if (remote.state === 'ok') { tone = 'idle'; msg = fill(T.s_not_installed, { v: remote.round }); }
      else if (remote.state === 'offline') { tone = 'warn'; msg = T.s_not_installed_off; acts.append(act(T.a_retry, 'retry')); }
      else if (remote.state === 'no-release') { tone = 'warn'; msg = T.s_not_installed_norel; acts.append(act(T.a_retry, 'retry')); }
      else if (m.launcher.tooOld) { tone = 'warn'; msg = T.e_LAUNCHER_TOO_OLD; }
      else if (remote.state === 'error') { tone = 'error'; msg = remote.error === 'NO_KEY' ? T.e_NO_KEY : remote.error === 'WRONG_PLATFORM' ? T.e_WRONG_PLATFORM : T.s_not_installed_bad; acts.append(act(T.a_retry, 'retry')); }
      else { tone = 'busy'; msg = T.s_check; indet = true; }
      if (remote.state !== 'checking') acts.append(act(T.a_locate, 'locate', null, 'chip ghost'));
    } else { tone = 'busy'; msg = T.s_init; indet = true; }
    st.dataset.tone = tone; text.textContent = msg; text.title = msg;
    bar.classList.toggle('off', !prog && !indet); bar.classList.toggle('indet', !prog && indet);
    if (prog) {
      const pct = prog[1] > 0 ? Math.min(100, (prog[0] / prog[1]) * 100) : 0;
      fillEl.style.width = `calc(${pct}% - ${pct > 0 ? 6 * (pct / 100) : 0}px)`;
      bar.setAttribute('aria-valuenow', String(Math.floor(pct))); bar.removeAttribute('aria-busy');
    } else { fillEl.style.width = '0'; bar.removeAttribute('aria-valuenow'); if (indet) bar.setAttribute('aria-busy', 'true'); }
  }

  function renderPanel(m) {
    const p = m.installPanel, c = p.check || {}, remote = m.remote;
    const facts = $('#ip-facts'); facts.textContent = '';
    const fact = (k, val) => { if (!val) return; const d = el('div'); d.append(el('dt', '', T[k]), el('dd', '', val)); facts.append(d); };
    if (remote.state === 'ok') { fact('f_version', String(remote.round)); fact('f_download', fmtBytes(remote.dlSize)); }
    if (c.need) fact('f_disk', fmtBytes(c.need));
    if (c.free) fact('f_free', fmtBytes(c.free));
    $('#ip-path').textContent = c.root || p.dir || '';
    const msg = $('#ip-msg'); msg.className = 'ip-msg'; msg.textContent = '';
    const go = $('#ip-go');
    if (remote.state !== 'ok' && !c.adopt) { msg.textContent = T.ip_offline; go.disabled = true; }
    else if (!c.ok) { msg.textContent = fill(T['r_' + c.reason] || T.e_ERROR, { need: fmtBytes(c.need), free: fmtBytes(c.free) }); go.disabled = true; }
    else if (c.adopt) { msg.className = 'ip-msg info'; msg.textContent = T.ip_adopt; go.disabled = false; }
    else { go.disabled = false; if (c.root && p.dir && c.root !== p.dir) { msg.className = 'ip-msg info'; msg.textContent = T.ip_sub; } }
    go.textContent = c.adopt ? T.ip_use : T.ip_go;
  }

  // ---------- news ----------
  function renderNews() {
    const box = $('#news-list'), foot = $('#news-foot');
    box.textContent = ''; foot.textContent = '';
    if (!news) { for (let i = 0; i < 3; i++) { const d = el('div', 'n-item'); d.append(el('div', 'n-skel'), el('div', 'n-skel')); box.append(d); } box.setAttribute('aria-busy', 'true'); return; }
    box.removeAttribute('aria-busy');
    if (!news.entries.length) { box.append(el('p', 'n-empty', T.news_none)); }
    for (const u of news.entries) {
      const x = u[L] || u.en, item = el('article', 'n-item'), head = el('div', 'n-head');
      head.append(el('span', 'n-date', fmtDate(u.date)));
      if (u.v) { const v = el('span', 'n-v', L === 'he' ? 'גרסה ' : 'v'); v.append(el('bdi', 'ltr', u.v)); head.append(v); }
      if (u.upcoming) head.append(el('span', 'n-soon', T.soon));
      item.append(head, el('div', 'n-title', x.title));
      const ul = el('ul', 'n-items');
      for (const it of x.items.slice(0, 3)) ul.append(el('li', '', it));
      if (x.items.length > 3) ul.append(el('li', 'n-more', fill(T.news_more, { n: x.items.length - 3 })));
      if (x.items.length) item.append(ul);
      box.append(item);
    }
    const src = el('span', '', news.source === 'live' ? fill(T.news_live, { when: fmtWhen(news.fetchedAt) }) : news.source === 'cache' ? fill(T.news_cache, { when: fmtWhen(news.fetchedAt) }) : '');
    const all = el('button', '', T.news_all + (L === 'he' ? ' ↖' : ' ↗')); all.type = 'button'; all.onclick = () => api.action('open', 'news');
    foot.append(src, all);
  }

  // ---------- showcase: the real gameplay clips, two <video>s crossfading; never blocks anything ----------
  const show = { i: 0, plays: 0, held: false, failed: 0, cur: null, started: false };
  const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function caption() {
    const c = info?.clips?.[show.i];
    $('#show-cap').textContent = c ? c[L] || c.en : '';
    const pp = $('#pp'); pp.setAttribute('aria-label', show.held ? T.clip_play : T.clip_pause); pp.title = pp.getAttribute('aria-label');
  }
  function loadClip(v, i) {
    const c = info.clips[i];
    v.poster = info.mediaBase + c.name + '.jpg';
    v.src = info.mediaBase + c.name + '.webm';
    v.muted = true; v.loop = false; v.playsInline = true; v.preload = 'auto';
    v.setAttribute('aria-label', c[L] || c.en);
    v.load();
  }
  function startShow() {
    if (show.started || !info?.clips?.length) return;
    show.started = true;
    const va = $('#va'), vb = $('#vb');
    for (const v of [va, vb]) {
      v.addEventListener('ended', () => {
        if (v !== show.cur) return;
        if (++show.plays < 2 || info.clips.length < 2) { v.currentTime = 0; v.play().catch(() => {}); return; }
        next();
      });
      v.addEventListener('error', () => {
        if (v.dataset.want !== '1') return;
        v.dataset.want = '';
        if (++show.failed >= info.clips.length) { $('#show-empty').hidden = false; va.classList.remove('on'); vb.classList.remove('on'); $('#pp').hidden = true; return; }
        show.i = (show.i + 1) % info.clips.length; caption(); want(v, show.i);
      });
      v.addEventListener('playing', () => { show.failed = 0; });
    }
    const want = (v, i) => {
      v.dataset.want = '1'; loadClip(v, i);
      v.addEventListener('canplay', () => {
        if (v.dataset.want !== '1') return;
        v.dataset.want = '';
        const old = show.cur; show.cur = v; show.plays = 0;
        v.classList.add('on'); if (old && old !== v) { old.classList.remove('on'); setTimeout(() => old.pause(), 800); }
        $('#show-empty').hidden = true;
        if (!show.held && !document.hidden) v.play().catch(() => {});
      }, { once: true });
    };
    const next = () => { show.i = (show.i + 1) % info.clips.length; caption(); want(show.cur === va ? vb : va, show.i); };
    show.held = STILL;
    $('#pp').setAttribute('aria-pressed', String(!show.held));
    caption();
    want(va, 0);
    $('#pp').onclick = () => {
      show.held = !show.held; $('#pp').setAttribute('aria-pressed', String(!show.held)); caption();
      if (show.cur) { if (show.held) show.cur.pause(); else show.cur.play().catch(() => {}); }
    };
    document.addEventListener('visibilitychange', () => { if (!show.cur) return; if (document.hidden) show.cur.pause(); else if (!show.held) show.cur.play().catch(() => {}); });
  }

  // ---------- ONLINE notice (in-launcher dialog, focus kept inside, Esc closes) ----------
  let lastFocus = null;
  function openModal() { lastFocus = document.activeElement; $('#modal').hidden = false; $('#m-ok').focus(); }
  function closeModal() { $('#modal').hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  // ---------- BETA ONLINE (v31b, Roy): the arrow next to ONLINE opens a small menu, ONLINE / BETA ONLINE ----------
  // Choosing BETA ONLINE turns the ONLINE button into BETA ONLINE, which starts the installed game in online mode
  // (main.js 'online' -> soShell.mode 'online' -> js/mode.js gameMode()). It is remembered here ('so-launcher-online');
  // choosing ONLINE again brings back the coming-soon notice. Like CAMPAIGN, it only starts an installed, ready game.
  const OKEY = 'so-launcher-online';
  let beta = false;
  try { beta = localStorage.getItem(OKEY) === 'beta'; } catch { beta = false; }
  let primaryNow = null;
  function renderOnline(m, prim = primaryNow) {
    primaryNow = prim;
    const O = $('#online'), ot = $('#online-t'), os = $('#online-s'), tag = $('#online-tag');
    O.classList.toggle('beta', beta); $('#online-more').classList.toggle('beta', beta);
    for (const b of document.querySelectorAll('#online-menu .lopt')) b.setAttribute('aria-checked', String((b.dataset.m === 'beta') === beta));
    tag.textContent = beta ? T.beta_tag : T.soon; tag.classList.toggle('is-beta', beta); os.hidden = !beta;
    if (!beta) { ot.textContent = T.online; ot.removeAttribute('lang'); O.setAttribute('aria-haspopup', 'dialog'); O.disabled = false; O.title = ''; return; }
    ot.textContent = T.beta_online; ot.lang = 'en'; O.removeAttribute('aria-haspopup'); // Latin in both languages (no dir: it lines up with the sub-line)
    // enabled exactly when CAMPAIGN is (the game installed and ready, nothing being installed over it)
    const ok = !!(m && prim && prim.kind === 'campaign' && !prim.disabled);
    let sub = T.sub_beta;
    if (!m || !prim || prim.kind === 'busy') sub = prim ? prim.sub : T.sub_wait;
    else if (!ok && m.install.status !== 'ready') sub = T.sub_beta_install;
    else if (!ok && prim.kind === 'update') sub = T.sub_beta_update;
    else if (m.game.launching) sub = m.game.mode === 'online' ? T.sub_launching : prim.sub;
    else if (m.game.running && m.game.mode === 'online') sub = T.sub_playing;
    os.textContent = sub; O.title = sub; O.disabled = !ok; // the line is the button's description (option 7 shows only the name and the tag)
  }
  function chooseOnline(v) {
    beta = v === 'beta';
    try { if (beta) localStorage.setItem(OKEY, 'beta'); else localStorage.removeItem(OKEY); } catch { /* kept for this session only */ }
    renderOnline(model);
  }
  $('#online').onclick = () => { if (beta) api.action('online'); else openModal(); };
  const omenu = $('#online-menu'), obtn = $('#online-more');
  const omenuOpen = (on, focus) => {
    omenu.hidden = !on; obtn.setAttribute('aria-expanded', String(on));
    if (on) (omenu.querySelector('[aria-checked="true"]') || omenu.querySelector('.lopt')).focus();
    else if (focus) obtn.focus();
  };
  obtn.onclick = () => omenuOpen(omenu.hidden);
  for (const b of omenu.querySelectorAll('.lopt')) b.onclick = () => { chooseOnline(b.dataset.m); omenuOpen(false); $('#online').focus(); };
  omenu.addEventListener('keydown', (e) => {
    const it = [...omenu.querySelectorAll('.lopt')], i = it.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); omenuOpen(false, true); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); it[(i + (e.key === 'ArrowDown' ? 1 : it.length - 1)) % it.length].focus(); }
    else if (e.key === 'Tab') omenuOpen(false);
  });
  document.addEventListener('pointerdown', (e) => { if (!omenu.hidden && !e.target.closest('#online-w')) omenuOpen(false); });
  window.addEventListener('blur', () => { if (!omenu.hidden) omenuOpen(false); });
  $('#m-ok').onclick = closeModal;
  $('#modal').addEventListener('click', (e) => { if (e.target === $('#modal')) closeModal(); });
  document.addEventListener('keydown', (e) => {
    if ($('#modal').hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
    if (e.key === 'Tab') { e.preventDefault(); $('#m-ok').focus(); }
  });

  // ---------- wiring ----------
  function winState(maxed) {
    document.body.classList.toggle('maxed', !!maxed);
    const b = $('#w-max'), k = maxed ? 'w_restore' : 'w_max';
    b.setAttribute('aria-label', T[k]); b.title = T[k];
  }
  $('#w-min').onclick = () => api.win('minimize');
  $('#w-max').onclick = () => api.win('maximize');
  $('#w-close').onclick = () => api.win('close');
  $('#tbar').addEventListener('dblclick', (e) => { if (!e.target.closest('button')) api.win('maximize'); });
  $('#exit').onclick = () => api.win('close');
  $('#learn').onclick = () => api.action('open', 'learnMore');
  $('#primary').onclick = () => api.action('primary');
  $('#auto-upd').onchange = (e) => api.action('auto-update', e.target.checked ? 'true' : 'false'); // "update automatically", off by default (Roy 28.10)
  $('#ip-change').onclick = () => api.action('install-change');
  $('#ip-locate').onclick = () => api.action('locate');
  $('#ip-cancel').onclick = () => api.action('install-cancel');
  $('#ipanel').addEventListener('submit', (e) => { e.preventDefault(); if (!$('#ip-go').disabled) api.action('install-confirm'); });
  // the globe in the title bar: a small menu, Hebrew / English
  const chooseLang = (l) => { storeLang(l); if (l !== L) setLang(l); };
  const lmenu = $('#lang-menu'), lbtn = $('#lang');
  const menuOpen = (on, focus) => {
    lmenu.hidden = !on; lbtn.setAttribute('aria-expanded', String(on));
    if (on) (lmenu.querySelector('[aria-checked="true"]') || lmenu.querySelector('.lopt')).focus();
    else if (focus) lbtn.focus();
  };
  lbtn.onclick = () => menuOpen(lmenu.hidden);
  for (const b of lmenu.querySelectorAll('.lopt')) b.onclick = () => { chooseLang(b.dataset.l); menuOpen(false, true); };
  lmenu.addEventListener('keydown', (e) => {
    const it = [...lmenu.querySelectorAll('.lopt')], i = it.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); menuOpen(false, true); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); it[(i + (e.key === 'ArrowDown' ? 1 : it.length - 1)) % it.length].focus(); }
    else if (e.key === 'Tab') menuOpen(false);
  });
  document.addEventListener('pointerdown', (e) => { if (!lmenu.hidden && !e.target.closest('.t-langw')) menuOpen(false); });
  window.addEventListener('blur', () => { if (!lmenu.hidden) menuOpen(false); });
  // the first launch: asked once (the system's / old save's language is the one focused)
  function askLang() {
    const m = $('#lmodal'), bs = [...m.querySelectorAll('[data-l]')];
    m.hidden = false;
    (bs.find((b) => b.dataset.l === L) || bs[0]).focus();
    for (const b of bs) b.onclick = () => { chooseLang(b.dataset.l); m.hidden = true; $('#primary').focus(); };
    m.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab' && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault(); const i = bs.indexOf(document.activeElement); bs[(i + 1) % bs.length].focus();
    });
  }
  api.onWin((s) => winState(s.maximized));
  api.onModel((m) => {
    const wasPanel = !!(model && model.installPanel);
    render(m);
    if (!wasPanel && m.installPanel) $('#ip-go').focus();
    if (wasPanel && !m.installPanel && !m.job) $('#primary').focus();
  });

  (async () => {
    info = await api.hello();
    setLang(pickLang());
    if (!storedLang()) askLang();
    if (info.model) render(info.model);
    renderNews();
    // the updater starts first; news and video follow and can never hold it up
    setTimeout(async () => { try { news = await api.news(); } catch { news = { entries: [], source: 'none' }; } renderNews(); }, 400);
    setTimeout(startShow, STILL ? 0 : 900);
  })();
})();
