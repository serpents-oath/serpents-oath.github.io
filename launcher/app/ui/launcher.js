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
  // "done / total" as one left-to-right unit (each figure is isolated already, but in a right-to-left line the two would
  // otherwise swap places: Hebrew showed "58.9 KB / 6.00 KB" for 6.00 of 58.9 KB)
  const ratio = (tpl, done, total) => fill(String(tpl).replace('{done} / {total}', '\u2066{done} / {total}\u2069'), { done, total });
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
    const h = document.documentElement; h.lang = l; h.dir = 'ltr'; // the layout is never mirrored (Roy): Hebrew text is set right to left in launcher.css
    api.setLang(l);
    document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = T[e.dataset.t]; });
    const lb = $('#lang'); $('#lang-cur').textContent = T.lang; lb.setAttribute('aria-label', T.lang_aria); lb.title = T.lang_aria;
    for (const b of document.querySelectorAll('#lang-menu .lopt')) b.setAttribute('aria-checked', String(b.dataset.l === l));
    $('#lm-p').textContent = T.lang_first;
    for (const [id, k] of [['#w-min', 'w_min'], ['#w-close', 'w_close']]) { $(id).setAttribute('aria-label', T[k]); $(id).title = T[k]; }
    winState(document.body.classList.contains('maxed'));
    $('#online-more').setAttribute('aria-label', T.online_more); $('#online-more').title = T.online_more;
    caption();
    slCaption(); renderAc(); musicLabel();
    window.SO_ACCOUNT?.lang(T, L);
    if (model) render(model); else renderOnline(null);
    renderNews();
  }

  // ---------- the model -> the page ----------
  // what the player sees as the version (Roy 11.11: "v1.111126"): the release's version label (manifest game.version),
  // the round for an older install or manifest without one; updates are still decided by serial (hasUpdate)
  const instV = (m) => m.install.version || m.install.round || '';
  const remV = (m) => m.remote.version || m.remote.round || '';
  function versionOf(m) { return instV(m) || remV(m); }
  // a newer release than the installed game (main.js updateAvailable): UPDATE takes CAMPAIGN's place (Roy 28.10)
  const hasUpdate = (m) => m.install.status === 'ready' && m.remote.state === 'ok' && m.remote.serial > (m.install.serial || 0);
  // the release carries a newer launcher this one can become here (main.js launcherUpdateAvailable): UPDATE too, no question
  // asked (Roy 07.11); the job's launcher step installs it and the launcher restarts by itself
  const hasLauncherUpdate = (m) => !!(m.launcher && (m.launcher.updateAvailable || m.launcher.tooOld) && m.launcher.self && m.launcher.self.ok);
  // (1.7.6) a launcher update that failed (this run, or the one before this start): the game still plays with this
  // launcher, so CAMPAIGN and BETA ONLINE stay; the banner says so and offers Try again (main.js launcherFailed)
  const launcherFailed = (m) => !!(m.launcher && (m.launcher.error || m.launcher.result === 'failed'));
  function render(m) {
    model = m;
    // the account (Roy 30.10): the sign-in page comes first and covers the launcher until the player is signed in
    const gate = window.SO_ACCOUNT ? window.SO_ACCOUNT.render(m, T, L) : false;
    $('#main').hidden = gate;
    renderAccountBar(m, gate);
    musicModel(m);
    const inst = m.install, job = m.job, remote = m.remote;
    const busyJob = job && job.kind !== 'verify' ? job : null;
    // version line under the logo
    const ver = $('#ver'); ver.textContent = '';
    if (inst.round) { ver.append(T.ver_installed + ' '); ver.append(el('b', '', String(instV(m)))); }
    else if (inst.status !== 'unknown') ver.append(T.ver_none);
    // primary button
    const P = $('#primary'), pt = $('#primary-t'), ps = $('#primary-s');
    let kind = 'campaign', label = T.campaign, sub = T.sub_ready, disabled = false;
    if (busyJob) {
      kind = 'busy'; disabled = true;
      label = busyJob.kind === 'update' || busyJob.kind === 'launcher' ? T.updating : busyJob.kind === 'repair' ? T.repair : T.downloading;
      sub = busyJob.phase === 'downloading' ? fmtPct(busyJob.done, busyJob.total) || T.sub_wait : busyJob.phase === 'waiting-for-game' ? T.sub_playing : T.sub_wait;
      if (busyJob.phase === 'waiting-for-game' && m.game.running) { kind = 'campaign'; label = T.campaign; disabled = false; }
    } else if (inst.status === 'unknown' || (job && job.kind === 'verify') || (m.phase === 'checking' && inst.status !== 'ready')) {
      kind = 'busy'; label = T.checking; sub = T.sub_wait; disabled = true;
    } else if (inst.status === 'ready' && (hasUpdate(m) || (hasLauncherUpdate(m) && !launcherFailed(m))) && !m.game.launching) {
      // the game's update (the launcher's own rides along), or the launcher alone (nothing new for the game, or too old for it)
      kind = 'update'; label = T.update; sub = hasUpdate(m) ? fill(T.sub_update, { v: remV(m) }) : fill(T.sub_update_launcher, { v: m.launcher.latest || '' });
    } else if (inst.status !== 'ready' && hasLauncherUpdate(m) && remote.state !== 'ok') {
      // too old for the release and no game to play: the launcher first (DOWNLOAD / RESUME / REPAIR cannot run without the release)
      kind = 'update'; label = T.update; sub = fill(T.sub_update_launcher, { v: m.launcher.latest || '' });
    } else if (inst.status === 'ready') {
      // a launch in progress (HERCULES checks, the splash, the game starting): both buttons wait, whichever was pressed
      const launching = !!(m.launch && m.launch.busy) || (m.game.launching && !m.game.running);
      if (m.game.running) sub = m.game.mode === 'online' ? T.sub_ready : T.sub_playing; // ONLINE's window says so on its own button
      else if (launching) { sub = m.launch && m.launch.mode === 'online' ? T.sub_ready : T.sub_launching; disabled = true; }
    } else if (inst.status === 'damaged') {
      kind = 'repair'; label = T.repair; sub = fill(T.sub_repair, { n: inst.problems });
    } else if (inst.status === 'partial') {
      kind = 'resume'; label = T.resume; sub = T.sub_resume; disabled = remote.state !== 'ok';
    } else {
      kind = 'install'; label = T.download; // Roy 28.10: DOWNLOAD, not INSTALL (setting up the launcher is not installing the game)
      if (remote.state === 'ok') sub = fill(T.sub_install, { v: remV(m), mb: fmtBytes(remote.dlSize) });
      else { sub = T.sub_install_off; disabled = remote.state !== 'checking' ? true : true; }
    }
    P.dataset.kind = kind; pt.textContent = label; ps.textContent = sub; P.disabled = disabled;
    P.classList.toggle('ready', kind === 'campaign' && !disabled && !m.game.running && !m.game.launching);
    renderOnline(m, { kind, disabled, sub });
    renderHercules(m);
    // the install panel takes the place of the mode buttons while it is open
    const panelOpen = !!m.installPanel && !busyJob;
    $('#ipanel').hidden = !panelOpen; $('#modes').hidden = panelOpen; $('#status').hidden = panelOpen;
    if (panelOpen) renderPanel(m);
    renderStatus(m);
    renderBanner(m, busyJob);
    const ex = $('#exit span'); ex.textContent = busyJob && ['installing', 'verifying-update', 'rolling-back'].includes(busyJob.phase) ? T.exit_busy : T.exit;
    $('#auto-upd').checked = !!m.settings?.autoUpdate;
    $('#b-ver').textContent = `Launcher ${info?.version || ''} · ${(T.platform[info?.platform] || info?.platform || '')}${info?.test ? ' · TEST' : ''}`;
  }

  // the banner: a newer launcher. Launcher 1.4.0+ updates itself (lib/selfupdate.js); since Roy 07.11 that is a step of the
  // one update job (main.js runJob, lib/updateflow.js): the banner only says the update brings launcher {v} and that the
  // launcher restarts by itself, it never asks. Where it cannot update itself (no package for this system, a read-only
  // location) the website's download stays offered; a failed step shows why, with Try again and the website. Too old for
  // the latest release: the same line, marked as required.
  function renderBanner(m, busyJob) {
    const b = $('#banner'), L8 = m.launcher || {}; b.textContent = '';
    const need = L8.updateAvailable || L8.tooOld, self = L8.self, v = L8.latest;
    const mine = busyJob && (busyJob.kind === 'launcher' || busyJob.step === 'launcher');
    b.classList.toggle('must', !!L8.tooOld); b.classList.toggle('bad', !!L8.error && !mine);
    b.dataset.state = mine ? 'busy' : L8.error ? 'error' : L8.result === 'updated' ? 'done' : need ? (self && self.ok ? 'self' : 'site') : '';
    const site = (label = T.a_get_launcher) => { const go = el('button', 'chip ghost', label); go.type = 'button'; go.dataset.a = 'launcher-site'; go.onclick = () => api.action('open', 'launcherDownload'); return go; };
    if (L8.result === 'updated' && !need && !L8.error) {
      b.hidden = false; b.append(el('span', '', fill(T.b_su_done, { v: L8.version })));
      const x = el('button', 'chip ghost', T.a_dismiss); x.type = 'button'; x.onclick = () => api.action('launcher-dismiss'); b.append(x);
      return;
    }
    if (!need && !L8.error) { b.hidden = true; return; }
    b.hidden = false;
    if (mine) { b.append(el('span', '', fill(T.b_su_busy, { v: v || '' }))); return; } // (the progress is in the status line below)
    if (L8.error) {
      // a failed try: why, the website's download, and (when worth it) try again
      const why = T['e_' + (/^SU_/.test(L8.error) ? L8.error : 'SU_' + L8.error)] || T['e_' + L8.error] || T.e_SU_ERROR;
      // (1.7.6) and that the game still plays with this launcher (CAMPAIGN / BETA ONLINE stay), when it is installed
      b.append(el('span', '', m.install.status === 'ready' ? `${why} ${T.b_su_play_on}` : why));
      if (need && self && self.ok && !['SU_GAME_INSIDE', 'SU_READONLY', 'SU_NO_PACKAGE', 'SU_UNSUPPORTED'].includes(L8.error)) {
        const r = el('button', 'chip', T.a_su_retry); r.type = 'button'; r.dataset.a = 'launcher-update'; r.disabled = !!busyJob || m.game.running; r.onclick = () => api.action('launcher-update'); b.append(r);
      }
      b.append(site());
      if (!need) { const x = el('button', 'chip ghost', T.a_dismiss); x.type = 'button'; x.onclick = () => api.action('launcher-dismiss'); b.append(x); }
      return;
    }
    if (self && self.ok) {
      // no button: UPDATE (or "update automatically") runs it with everything else; it waits for an open game to close
      const playing = m.game.running || (m.launch && m.launch.busy);
      b.append(el('span', '', playing ? fill(T.b_su_close_game, { v }) : fill(L8.tooOld ? T.b_su_needed : T.b_su_ready, { v })));
      return;
    }
    // no automatic update possible here: say why when it is something the player can act on, and link the website
    const why = self && self.code === 'SU_READONLY' ? T.e_SU_READONLY : null;
    b.append(el('span', '', why || (v ? fill(L8.tooOld ? T.b_launcher_needed_v : T.b_launcher, { v }) : T.b_launcher_needed)));
    b.append(site());
  }

  // the footer: who is signed in, and Log out (or Sign in when the player went on offline)
  function renderAccountBar(m, gate) {
    const a = m.account || {}, bar = $('#b-acct'), out = $('#logout');
    const on = !gate && (a.status === 'signed-in' || a.status === 'offline');
    bar.hidden = !on || !a.username; out.hidden = !on;
    // (Roy 20.11) the name in the footer opens "Change name" (no new button: the footer is as wide as the smallest window);
    // the name is changed on the server, so not while offline
    const can = on && a.status === 'signed-in' && !!a.username;
    bar.classList.toggle('can', can);
    if (can) { bar.setAttribute('role', 'button'); bar.tabIndex = 0; } else { bar.removeAttribute('role'); bar.removeAttribute('tabindex'); }
    if (!$('#nmodal').hidden) { if (can) nameDraw(); else nameClose(); }
    if (on) {
      const who = a.username || '';
      $('#b-acct-name').textContent = a.status === 'offline' ? fill(T.acct_offline, { who }) : who;
      bar.title = fill(T.acct_aria, { who }) + (can ? ' · ' + T.acct_rename : '');
      out.querySelector('span').textContent = a.username ? T.acct_logout : T.acct_signin;
    }
  }
  $('#logout').onclick = () => api.auth(model?.account?.username ? 'signout' : 'to-signin');

  // ---------- the public name (Roy 20.11): the server makes it at sign-up (Player4821); the name in the footer opens
  // this window. The first change is immediate, then once in 3 months: while the account waits (account.nameChangeAt),
  // the window says from which day and takes no name. The server checks everything again (public.change_username). ----------
  let nameFocus = null, nameBusy = false;
  const nameDate = (iso) => { try { return new Date(iso).toLocaleDateString(L === 'he' ? 'he-IL' : L === 'es' ? 'es-ES' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return String(iso); } };
  function nameErr(code) {
    $('#n-err').textContent = code ? (T['fe_' + code] || T['ae_' + code] || T.ae_ERROR) : '';
    $('#nmodal .n-fld').classList.toggle('bad', !!code);
  }
  function nameDraw() {
    const a = model?.account || {}, wait = a.nameChangeAt && Date.parse(a.nameChangeAt) > Date.now() ? a.nameChangeAt : null;
    $('#n-cur').textContent = fill(T.name_cur, { who: a.username || '' });
    $('#n-rule').textContent = wait ? fill(T.name_wait, { date: nameDate(wait) }) : T.name_rule;
    $('#n-in').disabled = !!wait || nameBusy; $('#n-ok').disabled = !!wait || nameBusy;
    $('#n-ok').setAttribute('aria-busy', String(nameBusy));
  }
  function nameOpen() { nameFocus = document.activeElement; $('#n-in').value = ''; nameErr(''); $('#nmodal').hidden = false; nameDraw(); ($('#n-in').disabled ? $('#n-cancel') : $('#n-in')).focus(); }
  function nameClose() { $('#nmodal').hidden = true; if (nameFocus && nameFocus.focus && !nameFocus.hidden) nameFocus.focus(); }
  $('#b-acct').addEventListener('click', () => { if ($('#b-acct').classList.contains('can')) nameOpen(); });
  $('#b-acct').addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && $('#b-acct').classList.contains('can')) { e.preventDefault(); nameOpen(); } });
  $('#n-cancel').onclick = nameClose;
  $('#nmodal').addEventListener('click', (e) => { if (e.target === $('#nmodal')) nameClose(); });
  $('#n-in').addEventListener('input', () => nameErr(''));
  $('#n-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (nameBusy || $('#n-ok').disabled) return;
    const v = $('#n-in').value.trim(), bad = window.SO_RULES.usernameProblem(v);
    if (bad) { nameErr(bad); $('#n-in').focus(); return; }
    nameBusy = true; nameDraw();
    let r; try { r = await api.auth('rename', { username: v }); } catch { r = null; }
    nameBusy = false; nameDraw();
    if (r && r.ok) return nameClose();
    nameErr((r && r.fields && r.fields.username) || (r && r.error) || 'ERROR');
    ($('#n-in').disabled ? $('#n-cancel') : $('#n-in')).focus();
  });
  document.addEventListener('keydown', (e) => {
    if ($('#nmodal').hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); nameClose(); }
    if (e.key === 'Tab') {
      const f = [$('#n-in'), $('#n-cancel'), $('#n-ok')].filter((x) => !x.disabled), i = f.indexOf(document.activeElement);
      e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
    }
  });

  function act(label, name, arg, cls = 'chip') { const b = el('button', cls, label); b.type = 'button'; b.dataset.a = name; b.onclick = () => api.action(name, arg); return b; }

  function renderStatus(m) {
    const inst = m.install, job = m.job, remote = m.remote, v = versionOf(m);
    const st = $('#status'), text = $('#status-text'), bar = $('#pbar'), fillEl = $('#pbar-fill'), meta = $('#st-meta'), acts = $('#st-acts');
    let tone = 'idle', msg = '', prog = null, indet = false; meta.textContent = ''; acts.textContent = '';
    const metaBit = (s) => { const sp = el('span'); sp.textContent = s; meta.append(sp); };
    const lch = m.launch || {};
    renderPhases(m);
    if (lch.busy) {
      // the launch gate (lib/launch.js): HERCULES' checks with their real progress (bytes hashed), then the splash and the game
      tone = 'busy';
      if (lch.state === 'HERCULES_CHECKING') { msg = T.s_l_check; if (lch.progress && lch.progress.total > 0) { prog = [lch.progress.done, lch.progress.total]; metaBit(fmtPct(lch.progress.done, lch.progress.total)); } else indet = true; }
      else if (lch.state === 'HERCULES_READY' || lch.state === 'SPLASH_VISIBLE') { msg = T.s_l_ready; indet = true; }
      else { msg = T.s_l_starting; indet = true; }
    } else if (job) {
      tone = 'busy';
      const ph = job.phase;
      if (ph === 'waiting-for-game') { msg = T.s_wait_game; tone = 'warn'; }
      else if (job.kind === 'launcher' || job.step === 'launcher') {
        // the job's launcher step: its download (real bytes), unpacking, then the restart that finishes the update
        if (ph === 'downloading') {
          msg = fill(T.s_su_download, { v: job.version || '' });
          if (job.total > 0) {
            prog = [job.done, job.total];
            metaBit(fmtPct(job.done, job.total)); metaBit(ratio(T.m_bytes, fmtBytes(job.done), fmtBytes(job.total)));
            if (job.speed > 0) { metaBit(fill(T.m_speed, { speed: fmtBytes(job.speed) })); const left = (job.total - job.done) / job.speed; if (left > 2) metaBit(fill(T.m_eta, { eta: fmtTime(left) })); }
          } else indet = true;
          if (job.retry) msg = fill(T.s_retry, { n: job.retry + 1 });
          acts.append(act(T.a_cancel, 'cancel', null, 'chip ghost'));
        } else if (ph === 'preparing') { msg = fill(T.s_su_prepare, { v: job.version || '' }); indet = true; }
        else { msg = T.s_su_restart; indet = true; }
      } else if (job.kind === 'verify') { msg = T.s_verify; if (job.total > 0) prog = [job.done, job.total]; else indet = true; }
      else if (ph === 'planning') { msg = T.s_plan; indet = true; }
      else if (ph === 'downloading') {
        msg = job.kind === 'update' ? fill(T.s_dl_update, { v: remV(m) }) : job.kind === 'repair' ? T.s_dl_repair : T.s_dl_install;
        if (job.total > 0) {
          prog = [job.done, job.total];
          metaBit(fmtPct(job.done, job.total)); metaBit(ratio(T.m_bytes, fmtBytes(job.done), fmtBytes(job.total)));
          if (job.speed > 0) { metaBit(fill(T.m_speed, { speed: fmtBytes(job.speed) })); const left = (job.total - job.done) / job.speed; if (left > 2) metaBit(fill(T.m_eta, { eta: fmtTime(left) })); }
        } else indet = true;
        if (job.retry) msg = fill(T.s_retry, { n: job.retry + 1 });
        acts.append(act(T.a_cancel, 'cancel', null, 'chip ghost'));
      } else if (ph === 'installing') { msg = T.s_installing; if (job.total > 0) { prog = [job.done, job.total]; metaBit(ratio(T.m_files, job.done, job.total)); } else indet = true; }
      else if (ph === 'verifying-update') { msg = T.s_verifying_update; if (job.total > 0) prog = [job.done, job.total]; else indet = true; }
      else if (ph === 'rolling-back') { msg = T.s_rollback; indet = true; tone = 'warn'; }
      else if (/^hercules-/.test(ph)) {
        // phase 2, HERCULES Anti-Cheat: real numbers (bytes hashed / downloaded, files moved)
        msg = { 'hercules-verify': T.s_h_verify, 'hercules-download': T.s_h_download, 'hercules-install': T.s_h_install, 'hercules-check': T.s_h_check, 'hercules-done': T.s_h_check }[ph] || T.s_h_check;
        if (job.total > 0) {
          prog = [job.done, job.total]; metaBit(fmtPct(job.done, job.total));
          if (ph === 'hercules-install') metaBit(ratio(T.m_files, job.done, job.total)); else metaBit(ratio(T.m_bytes, fmtBytes(job.done), fmtBytes(job.total)));
        } else indet = true;
        if (job.retry) msg = fill(T.s_retry, { n: job.retry + 1 });
        if (ph === 'hercules-download') acts.append(act(T.a_cancel, 'cancel', null, 'chip ghost'));
      }
      else { msg = T.s_plan; indet = true; }
    } else if (m.phase === 'initializing') { tone = 'busy'; msg = T.s_init; indet = true; }
    else if (m.phase === 'checking') { tone = 'busy'; msg = T.s_check; indet = true; }
    else if (m.game.launching) { tone = 'busy'; msg = T.s_launching; indet = true; }
    else if (m.game.running) { tone = 'ok'; msg = T.s_playing; }
    else if (m.notice && m.notice.kind === 'error') {
      tone = 'error'; msg = T['e_' + m.notice.code] || T.e_ERROR;
      if (['OFFLINE', 'SERVER', 'STALLED', 'INCOMPLETE', 'HTTP', 'HASH_MISMATCH', 'BUSY', 'NO_SPACE', 'H_NETWORK', 'H_DAMAGED', 'H_BUSY', 'H_ERROR'].includes(m.notice.code)) acts.append(act(T.a_retry, 'retry', 'job'));
      if (m.notice.code === 'H_VERSION_MISMATCH' && inst.status === 'ready') acts.append(act(T.a_h_update, 'hercules-repair'));
      if (['LAUNCH_FAILED', 'ENTRY_MISSING'].includes(m.notice.code) && inst.status === 'ready') acts.append(act(T.a_repair, 'repair'));
      acts.append(act(T.a_dismiss, 'dismiss', null, 'chip ghost'));
    } else if (m.game.error) {
      tone = 'error'; msg = T['e_' + m.game.error] || T.e_ERROR;
      if (inst.status === 'ready') acts.append(act(T.a_repair, 'repair', null, 'chip ghost'));
    } else if (m.notice && m.notice.kind === 'ok') { tone = 'ok'; msg = T['n_' + m.notice.code] || ''; }
    else if (m.notice && m.notice.kind === 'info') { tone = 'busy'; msg = T['n_' + m.notice.code] || ''; indet = true; }
    else if (inst.status === 'ready' && m.hercules && ['missing', 'damaged', 'incompatible'].includes(m.hercules.status)) {
      // the game is there but HERCULES is not ready: say so before anything else (CAMPAIGN / ONLINE would stop at the gate)
      tone = 'warn';
      const hs = m.hercules.status;
      msg = hs === 'missing' ? T.s_h_missing : hs === 'damaged' ? T.s_h_damaged : T.s_h_mismatch;
      if (hasUpdate(m)) acts.append(act(T.update, 'primary'));
      else acts.append(act(hs === 'missing' ? T.a_h_install : hs === 'damaged' ? T.a_h_repair : T.a_h_update, hs === 'missing' ? 'hercules-install' : 'hercules-repair'));
    } else if (inst.status === 'ready') {
      if (remote.state === 'ok' && remote.serial <= (inst.serial || 0) && hasLauncherUpdate(m) && !launcherFailed(m)) { tone = 'warn'; msg = fill(T.s_launcher_update, { v: m.launcher.latest }); acts.append(act(fill(T.a_play_old, { v: instV(m) }), 'campaign', null, 'chip ghost')); } // the launcher alone (1.7.6: not after it failed: CAMPAIGN is the button then, the banner says why)
      else if (remote.state === 'ok' && remote.serial <= (inst.serial || 0)) { tone = 'ok'; msg = fill(T.s_uptodate, { v }); }
      else if (hasUpdate(m)) { tone = 'warn'; msg = fill(T.s_update, { v: remV(m), cur: instV(m) }); acts.append(act(fill(T.a_play_old, { v: instV(m) }), 'campaign', null, 'chip ghost')); }
      else if (m.launcher.tooOld) { tone = 'warn'; msg = fill(T.s_too_old, { v }); if (hasLauncherUpdate(m)) acts.append(act(fill(T.a_play_old, { v: instV(m) }), 'campaign', null, 'chip ghost')); } // (UPDATE is the launcher's; the installed version stays playable)
      else if (remote.state === 'offline') { tone = 'warn'; msg = fill(T.s_offline, { v }); acts.append(act(T.a_retry, 'retry')); }
      else if (remote.state === 'no-release') { tone = 'warn'; msg = fill(T.s_norelease, { v }); }
      else if (remote.state === 'error') { tone = 'error'; msg = remote.error === 'NO_KEY' ? T.e_NO_KEY : remote.error === 'WRONG_PLATFORM' ? T.e_WRONG_PLATFORM : fill(T.s_insecure, { v }); acts.append(act(T.a_retry, 'retry')); }
      else { tone = 'warn'; msg = fill(T.s_ready_unchecked, { v }); }
    } else if (inst.status === 'damaged') { tone = 'warn'; msg = fill(T.s_damaged, { n: inst.problems }); }
    else if (inst.status === 'partial') { tone = 'warn'; msg = T.s_partial; acts.append(act(T.a_discard, 'discard-partial', null, 'chip ghost')); if (remote.state !== 'ok') acts.append(act(T.a_retry, 'retry')); }
    else if (inst.status === 'missing') { tone = 'warn'; msg = T.s_missing; acts.append(act(T.a_locate, 'locate')); }
    else if (inst.status === 'not-installed') {
      if (remote.state === 'ok') { tone = 'idle'; msg = fill(T.s_not_installed, { v: remV(m) }); }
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
    if (remote.state === 'ok') { fact('f_version', String(remV(m))); fact('f_download', fmtBytes(remote.dlSize)); }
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
  // (Roy 2.11: the newest footage) first Val's cinematic (v4, shipped with the launcher, the same file as the sign-in's
  // background), then the site's four gameplay clips
  const show = { i: 0, plays: 0, held: false, failed: 0, cur: null, started: false, list: [] };
  const CINE = { cine: true, src: 'assets/val-cinematic.webm', poster: 'assets/val-cinematic.jpg' };
  const clipText = (c) => (c.cine ? T.cine : c[L] || c.en);
  const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function caption() {
    const c = show.list[show.i];
    $('#show-cap').textContent = c ? clipText(c) : '';
    const pp = $('#pp'); pp.setAttribute('aria-label', show.held ? T.clip_play : T.clip_pause); pp.title = pp.getAttribute('aria-label');
  }
  function loadClip(v, i) {
    const c = show.list[i];
    v.poster = c.cine ? c.poster : info.mediaBase + c.name + '.jpg';
    v.src = c.cine ? c.src : info.mediaBase + c.name + '.webm';
    v.muted = true; v.loop = false; v.playsInline = true; v.preload = 'auto';
    v.setAttribute('aria-label', clipText(c));
    v.load();
  }
  function startShow() {
    if (show.started) return;
    show.started = true;
    show.list = [CINE, ...(info?.clips || [])];
    const va = $('#va'), vb = $('#vb');
    for (const v of [va, vb]) {
      v.addEventListener('ended', () => {
        if (v !== show.cur) return;
        if ((++show.plays < 2 && !show.list[show.i].cine) || show.list.length < 2) { v.currentTime = 0; v.play().catch(() => {}); return; }
        next();
      });
      v.addEventListener('error', () => {
        if (v.dataset.want !== '1') return;
        v.dataset.want = '';
        if (++show.failed >= show.list.length) { $('#show-empty').hidden = false; va.classList.remove('on'); vb.classList.remove('on'); $('#pp').hidden = true; return; }
        show.i = (show.i + 1) % show.list.length; caption(); want(v, show.i);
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
    const next = () => { show.i = (show.i + 1) % show.list.length; caption(); want(show.cur === va ? vb : va, show.i); };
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

  // ---------- ONLINE + its arrow menu (v31b, put back by Roy 2.11): ONLINE / BETA ONLINE ----------
  // BETA ONLINE (the default) is the online game, through the same launch gate as CAMPAIGN (main.js 'online' ->
  // LaunchCoordinator -> soShell.mode 'online' -> js/mode.js); enabled exactly when CAMPAIGN is: the game installed and
  // ready, nothing being installed over it, no launch in progress. ONLINE (the real online mode) is in development: it
  // shows SOON and its button opens the coming-soon notice. The choice is remembered here ('so-launcher-online').
  const OKEY = 'so-launcher-online';
  let beta = true;
  try { beta = localStorage.getItem(OKEY) !== 'online'; } catch { beta = true; }
  let primaryNow = null;
  function renderOnline(m, prim = primaryNow) {
    primaryNow = prim;
    const O = $('#online'), ot = $('#online-t'), os = $('#online-s'), tag = $('#online-tag');
    O.classList.toggle('beta', beta); $('#online-more').classList.toggle('beta', beta);
    for (const b of document.querySelectorAll('#online-menu .lopt')) b.setAttribute('aria-checked', String((b.dataset.m === 'beta') === beta));
    tag.textContent = beta ? T.beta_tag : T.soon; tag.classList.toggle('is-beta', beta); os.hidden = !beta;
    if (!beta) {
      ot.textContent = T.online; ot.lang = L; O.setAttribute('aria-haspopup', 'dialog'); O.disabled = false; O.title = '';
      return;
    }
    ot.textContent = T.beta_online; ot.lang = 'en'; O.removeAttribute('aria-haspopup'); // Latin in every language
    const ok = !!(m && prim && prim.kind === 'campaign' && !prim.disabled && !(m.launch && m.launch.busy));
    let sub = T.sub_online;
    if (!m || !prim || prim.kind === 'busy') sub = prim ? prim.sub : T.sub_wait;
    else if (!ok && m.install.status !== 'ready') sub = T.sub_beta_install;
    else if (!ok && prim.kind === 'update') sub = T.sub_beta_update;
    else if (m.launch && m.launch.busy) sub = m.launch.mode === 'online' ? T.sub_launching : prim.sub;
    else if (m.game.running && m.game.mode === 'online') sub = T.sub_playing;
    os.textContent = sub; O.title = sub; O.disabled = !ok;
  }
  function chooseOnline(v) {
    beta = v === 'beta';
    try { if (beta) localStorage.removeItem(OKEY); else localStorage.setItem(OKEY, 'online'); } catch { /* kept for this session only */ }
    renderOnline(model);
  }
  // the coming-soon notice (ONLINE without the beta): focus kept inside, Esc or a click outside closes it
  let lastFocus = null;
  function openModal() { lastFocus = document.activeElement; $('#modal').hidden = false; $('#m-ok').focus(); }
  function closeModal() { $('#modal').hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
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
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); it[e.key === 'Home' ? 0 : it.length - 1].focus(); }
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

  // ---------- HERCULES Anti-Cheat: the gate's error dialog, the completion notice, the footer line ----------
  function renderPhases(m) {
    // the steps of the one job (main.js runJob, lib/updateflow.js): the game's files, then HERCULES (its own, real work),
    // then the launcher itself when the release carries a newer one. Only the steps this job runs are shown.
    const job = m.job && m.job.kind !== 'verify' ? m.job : null, box = $('#phases');
    box.hidden = !job;
    if (!job) return;
    const steps = job.steps || (job.kind === 'launcher' ? ['launcher'] : job.kind === 'hercules' ? ['hercules'] : ['game', 'hercules']);
    const cur = steps.indexOf(job.step);
    for (const [id, name] of [['#ph-game', 'game'], ['#ph-herc', 'hercules'], ['#ph-launcher', 'launcher']]) {
      const li = $(id), i = steps.indexOf(name);
      // a step this job does not run: the game's item stays, dimmed, in a HERCULES-only job (as before); the launcher's item
      // shows only when the job has that step; a launcher-only job shows its step alone
      li.hidden = i < 0 && (name === 'launcher' || job.kind === 'launcher');
      li.dataset.st = i < 0 ? 'skip' : i < cur ? 'done' : i === cur ? 'active' : 'todo';
      li.setAttribute('aria-current', String(i === cur));
    }
  }
  const probText = (p) => `${p.path} — ${(T.prob && T.prob[p.problem]) || p.problem}`;
  function details(listEl, wrap, items, detail) {
    listEl.textContent = '';
    for (const p of (items || []).slice(0, 12)) listEl.append(el('li', '', probText(p)));
    if (detail) listEl.append(el('li', '', String(detail)));
    return !!listEl.children.length;
  }
  let hmOpen = false, hnOpen = false, hmDet = false;
  // the dialogs' buttons are drawn again on every update: the one that had the focus gets it back
  const keptFocus = (box) => { const a = document.activeElement; return a && box.contains(a) && a.dataset.a ? a.dataset.a : null; };
  const refocus = (acts, name) => { if (!name) return; const b = acts.querySelector(`button[data-a="${name}"]:not(:disabled)`); if (b) b.focus(); };
  function trapFocus(box) { const b = box.querySelector('.h-acts button:not(:disabled)'); if (b) b.focus(); }
  function renderHercules(m) {
    // the footer: the installed HERCULES and its state (only once the game is installed)
    const hb = $('#b-herc'), h = m.hercules || {};
    hb.hidden = m.install.status !== 'ready' || !h.status || h.status === 'unknown';
    if (!hb.hidden) {
      $('#b-herc-t').textContent = h.status === 'ready' ? fill(T.b_herc_ok, { v: h.version }) : h.status === 'missing' ? T.b_herc_missing : h.status === 'damaged' ? T.b_herc_damaged : T.b_herc_mismatch;
      hb.dataset.st = h.status;
    }
    // the launch gate's error: nothing started; only what can really be done is offered
    const err = m.launch && m.launch.error, box = $('#hmodal');
    const showErr = !!err && !m.job;
    if (showErr) {
      const code = err.code;
      $('#hm-h').textContent = T.hm_title;
      const canFix = m.remote.state === 'ok';
      let p = T['he_' + code] || T.he_ERROR;
      // HERCULES' program check (lib/scan.js): the programs it found, by name
      if (['CHEAT_TOOL', 'CHEAT_TOOL_RUN', 'DEBUGGER'].includes(code)) p = fill(p, { names: (err.details || []).map((d) => d.path).join(', ') || '?' });
      const fixable = ['MISSING', 'DAMAGED', 'VERSION_MISMATCH', 'INIT_FAILED', 'GAME_DAMAGED'].includes(code);
      if (fixable && !canFix) p += ' ' + T.he_NETWORK;
      $('#hm-p').textContent = p;
      const has = details($('#hm-list'), $('#hm-det'), err.details, err.detail);
      $('#hm-det').hidden = !(has && hmDet);
      const acts = $('#hm-acts'), had = keptFocus(box); acts.textContent = '';
      if (fixable && canFix) {
        const lab = code === 'MISSING' ? T.a_h_install : code === 'VERSION_MISMATCH' ? T.a_h_update : code === 'GAME_DAMAGED' ? T.a_g_repair : T.a_h_repair;
        acts.append(act(lab, 'hercules-repair', null, 'slab'));
      }
      if (code !== 'NO_KEY' && code !== 'MODE_INVALID') acts.append(act(T.h_retry, 'launch-retry', null, fixable && canFix ? 'chip' : 'slab'));
      if (has) { const d = el('button', 'chip ghost', hmDet ? T.h_hide : T.h_details); d.type = 'button'; d.dataset.a = 'details'; d.setAttribute('aria-expanded', String(hmDet)); d.onclick = () => { hmDet = !hmDet; renderHercules(model); }; acts.append(d); }
      acts.append(act(T.h_close, 'launch-dismiss', null, 'chip ghost'));
      const ex = el('button', 'chip ghost', T.h_exit); ex.type = 'button'; ex.dataset.a = 'exit'; ex.onclick = () => api.win('close'); acts.append(ex);
      box.dataset.code = code;
      refocus(acts, had);
    }
    box.hidden = !showErr;
    if (showErr && !hmOpen) trapFocus(box);
    if (!showErr) hmDet = false;
    hmOpen = showErr;
    // the mandatory notice after an installation: verify HERCULES before playing
    const n = m.herculesNotice, nb = $('#hnotice');
    const showN = !!n && !m.job && !showErr;
    if (showN) {
      const acts = $('#hn-acts'), had = keptFocus(nb); acts.textContent = '';
      const bar = $('#hn-bar');
      bar.hidden = n.stage !== 'verifying';
      $('#hn-det').hidden = true;
      if (n.stage === 'verified') {
        $('#hn-h').textContent = T.hn_verified_h; $('#hn-p').textContent = fill(T.hn_verified, { v: n.version || '' });
        acts.append(act(T.hn_ok, 'hercules-notice-close', null, 'slab'));
      } else if (n.stage === 'failed') {
        $('#hn-h').textContent = T.hn_failed_h; $('#hn-p').textContent = T['he_' + n.code] || T.he_ERROR;
        $('#hn-det').hidden = !details($('#hn-list'), $('#hn-det'), n.problems, n.detail);
        acts.append(act(T.hn_go, 'hercules-verify', null, 'chip'));
        if (m.remote.state === 'ok') acts.append(act(T.hn_repair, 'hercules-repair', null, 'slab'));
      } else {
        $('#hn-h').textContent = T.hn_title;
        $('#hn-p').textContent = n.stage === 'verifying' ? T.hn_verifying : T.hn_p + (n.upToDate ? ' ' + fill(T.hn_uptodate, { v: n.version || '' }) : '');
        const go = act(T.hn_go, 'hercules-verify', null, 'slab'); go.disabled = n.stage === 'verifying'; acts.append(go);
        if (n.stage === 'verifying') {
          const pr = n.progress || {}, pct = pr.total > 0 ? Math.min(100, (pr.done / pr.total) * 100) : 0;
          $('#hn-fill').style.width = `${pct}%`; bar.setAttribute('aria-valuenow', String(Math.floor(pct)));
        }
      }
      nb.dataset.stage = n.stage;
      refocus(acts, had);
    }
    nb.hidden = !showN;
    if (showN && (!hnOpen || nb.dataset.focused !== n.stage)) { nb.dataset.focused = n.stage; trapFocus(nb); }
    hnOpen = showN;
  }
  // Tab stays inside an open HERCULES dialog; Esc closes the error (the notice stays until HERCULES is verified)
  document.addEventListener('keydown', (e) => {
    const box = !$('#hmodal').hidden ? $('#hmodal') : !$('#hnotice').hidden ? $('#hnotice') : null;
    if (!box) return;
    if (e.key === 'Escape') { e.preventDefault(); if (box.id === 'hmodal') api.action('launch-dismiss'); else if (model?.herculesNotice?.stage === 'verified') api.action('hercules-notice-close'); }
    if (e.key === 'Tab') {
      const bs = [...box.querySelectorAll('button:not(:disabled)')];
      if (!bs.length) return;
      e.preventDefault();
      const i = bs.indexOf(document.activeElement);
      bs[(i + (e.shiftKey ? bs.length - 1 : 1) + bs.length) % bs.length].focus();
    }
  });

  // ---------- (Roy 2.11) the tiles under UPDATES: the forum, the wiki, pictures from the game, HERCULES ----------
  $('#t-forum').onclick = () => api.action('open', 'forum');
  $('#t-wiki').onclick = () => api.action('open', 'wiki');
  // pictures from the game: real screenshots (assets/shots), a slow crossfade with a gentle drift; one still picture
  // with reduced motion; paused while the window is hidden
  const SHOTS = ['elaia-canals', 'boss-medusa', 'larisa-road', 'boss-frostwyrm', 'statue-village', 'road-fight', 'boss-typhon', 'elaia-seagate', 'winged'];
  const sl = { i: 0, timer: 0, imgs: [] };
  function slCaption() { $('#sl-cap').textContent = (T.shots && T.shots[SHOTS[sl.i]]) || ''; }
  function slShow(i) {
    const prev = sl.imgs[sl.i]; sl.i = i; const cur = sl.imgs[i];
    if (prev && prev !== cur) prev.classList.remove('on');
    cur.classList.remove('on'); void cur.offsetWidth; cur.classList.add('on'); // (restart the drift)
    $('#sl-dots').querySelectorAll('i').forEach((d, k) => d.classList.toggle('on', k === i));
    slCaption();
  }
  function slStart() {
    const box = $('#sl'), dots = $('#sl-dots');
    SHOTS.forEach((n, k) => {
      const im = el('img'); im.alt = ''; im.draggable = false; im.decoding = 'async'; im.src = `assets/shots/${n}.jpg`;
      if (k % 2) im.classList.add('rev');
      box.append(im); sl.imgs.push(im); dots.append(el('i'));
    });
    slShow(0);
    if (STILL) return;
    const tick = () => { sl.timer = setTimeout(() => { if (!document.hidden) slShow((sl.i + 1) % SHOTS.length); tick(); }, 6500); };
    tick();
  }
  // HERCULES Anti-Cheat, explained (a dialog over the launcher; Esc, the cross or Understood close it)
  function renderAc() {
    $('#ac-kick').textContent = T.ac_kick; $('#ac-h').textContent = T.ac_h; $('#ac-lead').textContent = T.ac_lead;
    $('#ac-close-l').textContent = T.ac_close_l; $('#ac-ok').textContent = T.ac_ok;
    $('#ac-x').setAttribute('aria-label', T.ac_x); $('#ac-x').title = T.ac_x;
    const ol = $('#ac-layers'); ol.textContent = '';
    (T.ac_layers || []).forEach(([h, p], k) => {
      const li = el('li', 'ac-l'); li.append(el('span', 'ac-n', String(k + 1)));
      const tx = el('div', 'ac-tx'); tx.append(el('h3', '', h), el('p', '', p)); li.append(tx); ol.append(li);
    });
  }
  const acBox = $('#acmodal');
  const acOpen = (on) => {
    acBox.hidden = !on;
    if (on) { acBox.querySelector('.ac-card').scrollTop = 0; $('#ac-ok').focus(); } else $('#t-herc').focus();
  };
  $('#t-herc').onclick = () => acOpen(true);
  $('#ac-ok').onclick = () => acOpen(false);
  $('#ac-x').onclick = () => acOpen(false);
  acBox.addEventListener('pointerdown', (e) => { if (e.target === acBox) acOpen(false); });
  acBox.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); acOpen(false); }
    if (e.key === 'Tab') { e.preventDefault(); const bs = [$('#ac-x'), $('#ac-ok')], i = bs.indexOf(document.activeElement); bs[(i + 1) % 2].focus(); }
  });
  // the landscapes behind the launcher: slow (Roy: "much slower"), only while the launcher's own screen is up
  function bgVideo() {
    const v = $('#m-bg-v'), box = $('#m-bg');
    if (STILL) { box.classList.add('still'); return; }
    const rate = () => { v.defaultPlaybackRate = 0.45; v.playbackRate = 0.45; };
    v.addEventListener('loadedmetadata', rate); v.addEventListener('play', rate);
    v.addEventListener('error', () => box.classList.add('still'), true);
    const sync = () => { const on = !$('#main').hidden && !document.hidden; if (on) { if (v.preload !== 'auto') { v.preload = 'auto'; v.load(); } rate(); v.play().catch(() => {}); } else v.pause(); };
    new MutationObserver(sync).observe($('#main'), { attributes: true, attributeFilter: ['hidden'] });
    document.addEventListener('visibilitychange', sync);
    sync();
  }

  // ---------- (Roy 07.11) the trailer music: one <audio> (assets/trailer.ogg, an original loop made by tools/trailer-music.mjs)
  // behind the account page's cinematic and the main page's landscape / showcase. It fades in and out between the pages,
  // never overlaps itself (one element, one play), stops while the game starts or runs and while the window is hidden
  // (minimized), and the title bar's speaker mutes it; the choice is kept in the launcher's state (main.js 'music') and
  // comes back with the model on the next start. If sound may not start before a gesture, it starts on the first
  // click / key press instead.
  // (Roy 19.11, 1.7.8: "it must also be the song in the LAUNCHER, and turn it down a bit") the track is now the game's own
  // home-screen song (assets/home.ogg: js/audio.js HOME_MUSIC, its whole 104-bar cycle as a seamless loop, made by
  // tools/home-music.mjs), and MUSIC_VOL is .57 (the new song is mastered ~3.7 dB softer than the trailer, so .57 sounds ~20% under the old music). ----------
  const music = { on: true, want: false, blocked: false, vol: 0, target: 0, timer: null, page: null, loaded: false, game: false };
  const MUSIC_VOL = .57; // (Roy 19.11: "a bit quieter": ~20% under the old music as heard)
  function musicLabel() {
    const b = $('#music-btn'); if (!b) return;
    b.setAttribute('aria-pressed', String(music.on));
    const k = music.on ? 'music_on' : 'music_off'; b.setAttribute('aria-label', T[k]); b.title = T[k];
  }
  function musicStep() {
    const a = $('#music'); if (!a) return;
    const d = music.target - music.vol, step = music.target > music.vol ? .025 : .05; // in ~1.6 s, out ~0.8 s (40 ms ticks)
    music.vol = Math.abs(d) <= step ? music.target : music.vol + Math.sign(d) * step;
    a.volume = Math.max(0, Math.min(1, music.vol));
    if (music.vol === music.target) { clearInterval(music.timer); music.timer = null; if (music.target === 0 && !a.paused) a.pause(); }
  }
  function musicFade(to) { music.target = to; if (!music.timer) music.timer = setInterval(musicStep, 40); }
  function musicStart() {
    const a = $('#music'); if (!a) return;
    if (!music.loaded) { music.loaded = true; a.preload = 'auto'; a.load(); }
    if (!a.paused) return;
    a.volume = Math.max(0, Math.min(1, music.vol));
    const p = a.play();
    if (p && p.catch) p.catch(() => { music.blocked = true; }); // no gesture yet, or no file: musicGesture retries
  }
  function musicSync() {
    const a = $('#music'); if (!a) return;
    const page = !$('#gate').hidden ? 'gate' : !$('#main').hidden ? 'main' : null;
    const want = music.on && !!page && !document.hidden && !music.game;
    if (want && page !== music.page && music.page && music.vol > .2) { // a page change: out, then in again on the new page
      music.page = page; musicFade(0); const t = music.timer;
      const back = () => { if (music.timer === t && music.target === 0) return setTimeout(back, 40); if (music.on && !music.game && !document.hidden) { music.vol = 0; musicStart(); musicFade(MUSIC_VOL); } };
      setTimeout(back, 900); return;
    }
    music.page = page;
    if (want) { musicStart(); musicFade(MUSIC_VOL); } else musicFade(0);
  }
  function musicGesture() { if (music.blocked) { music.blocked = false; musicSync(); } }
  function musicSetup() {
    const a = $('#music'), b = $('#music-btn'); if (!a || !b) return;
    a.addEventListener('error', () => { music.blocked = false; }, true); // no file: nothing plays, the button still shows the choice
    b.onclick = () => { music.on = !music.on; musicLabel(); api.action('music', music.on ? 'true' : 'false'); music.blocked = false; musicSync(); };
    new MutationObserver(musicSync).observe($('#main'), { attributes: true, attributeFilter: ['hidden'] });
    document.addEventListener('visibilitychange', musicSync);
    document.addEventListener('pointerdown', musicGesture, true);
    document.addEventListener('keydown', musicGesture, true);
    musicLabel(); musicSync();
  }
  // the model: the kept choice (settings.music, false = muted), and the game starting / running (the music stops)
  function musicModel(m) {
    const on = !(m.settings && m.settings.music === false);
    const game = !!(m.game && (m.game.running || m.game.launching)) || !!(m.launch && m.launch.busy);
    if (on !== music.on || game !== music.game) { music.on = on; music.game = game; musicLabel(); musicSync(); }
  }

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
    slStart(); bgVideo(); musicSetup();
  })();
})();
