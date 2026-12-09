// The launcher's first page (Roy 30.10): sign in, create an account, Google (v5: no Facebook), forgot password, finish your
// account, and the Terms / Privacy reader. Roy 09.12: one "Sign in / Register": the email first ('signin'), then the
// password ('password') when it has an account, or the registration form ('register') with the address filled in.
// It draws what main.js reports in model.account (lib/account.js view()) and
// sends named actions (window.soLauncher.auth). Every rule is checked here for quick messages (rules.js) and again in
// main.js and on the server. Nothing from the network goes in as markup (textContent only).
(() => {
  'use strict';
  const api = window.soLauncher, R = window.SO_RULES, LG = window.SO_LEGAL;
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null) e.append(c);
    return e;
  };
  const fill = (s, v = {}) => String(s || '').replace(/\{(\w+)\}/g, (_, k) => (v[k] == null ? '' : String(v[k])));
  let T = window.SO_TEXT.en, L = 'en', acc = null, local = 'signin', key = '', errs = {}, msg = null;
  // known: what the email step learned of the address (true: an account; false: none; null: not known, e.g. an older
  // database: the password step then also offers "New here? Create an account")
  let known = null;
  const drafts = { signin: { remember: true }, register: { remember: true }, forgot: {}, reset: {}, finish: {} };
  drafts.password = drafts.signin; // (the password step: the same address and "remember me" as the email step)

  // which page: null = the launcher itself (signed in, offline, or the development runs that skip the account)
  function page(a) {
    if (!a || a.status === 'skipped' || a.status === 'signed-in' || a.status === 'offline') return null;
    if (a.status === 'unknown' || a.status === 'checking') return 'checking';
    if (a.status === 'confirm') return 'confirm';
    if (a.status === 'incomplete') return 'finish';
    if (a.recovery && (local === 'forgot' || local === 'reset')) return 'reset';
    if (local === 'reset') local = 'forgot';
    return local;
  }

  // ---------- the fields ----------
  const fid = (n) => 'gf-' + n;
  function errText(code) {
    if (!code) return '';
    const c = String(code).replace(/^USER_/, '');
    return T['fe_' + c] || T['ae_' + c] || T.fe_EMPTY;
  }
  function field(name, label, input, { hint, wide } = {}) {
    input.id = input.id || fid(name); input.name = name;
    const err = el('p', { class: 'g-err', id: fid(name) + '-e', role: 'status' });
    input.setAttribute('aria-describedby', err.id + (hint ? ' ' + fid(name) + '-h' : ''));
    return el('div', { class: 'g-fld' + (wide ? ' wide' : ''), 'data-f': name },
      el('label', { for: input.id, text: label }), input, hint ? el('p', { class: 'g-hint', id: fid(name) + '-h', text: hint }) : null, err);
  }
  const text = (name, type, ac, extra = {}) => {
    const d = drafts[cur()] || {};
    return el('input', { class: 'g-in', type, autocomplete: ac, spellcheck: 'false', autocapitalize: 'off', dir: type === 'email' || name === 'code' || name === 'inviteCode' ? 'ltr' : 'auto', maxlength: extra.max || 254, value: type === 'password' ? null : d[name] || '', inputmode: extra.mode, ...extra.attrs });
  };
  // the invitation code (Roy 1.11): 8 letters and digits, shown in capitals, no spaces (typed or pasted, they are dropped)
  function inviteField(opts = {}) {
    const i = text('inviteCode', 'text', 'off', { max: 16, attrs: { autocapitalize: 'characters', class: 'g-in g-invite', placeholder: 'XXXXXXXX' } });
    i.addEventListener('input', () => { const v = R.cleanInvite(i.value).slice(0, R.INVITE_LENGTH); if (v !== i.value) i.value = v; });
    i.value = R.cleanInvite(i.value).slice(0, R.INVITE_LENGTH);
    return field('inviteCode', T.g_invite, i, { hint: T.g_invite_hint, ...opts });
  }
  function birth(name, { value = null, locked = false } = {}) {
    const d = drafts[cur()] || {};
    const [y0, m0, d0] = String(value || d[name] || '').split('-');
    const now = new Date().getFullYear();
    const sel = (part, label, opts, v) => el('select', { class: 'g-in g-sel', 'data-part': part, 'aria-label': label, disabled: locked || null },
      el('option', { value: '', text: label }), opts.map(([val, t]) => el('option', { value: val, text: t, selected: val === v || null })));
    const months = Array.from({ length: 12 }, (_, i) => [String(i + 1).padStart(2, '0'), new Intl.DateTimeFormat(L === 'he' ? 'he-IL' : L === 'es' ? 'es-ES' : 'en-GB', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, i, 1)))]);
    const days = Array.from({ length: 31 }, (_, i) => [String(i + 1).padStart(2, '0'), String(i + 1)]);
    const years = Array.from({ length: now - 1900 + 1 }, (_, i) => [String(now - i), String(now - i)]);
    const box = el('div', { class: 'g-birth', role: 'group', id: fid(name), 'aria-label': T.g_birth },
      sel('d', T.g_day, days, d0), sel('m', T.g_month, months, m0), sel('y', T.g_year, years, y0));
    return box;
  }
  function gender(name, value) {
    const d = drafts[cur()] || {}, v = value || d[name] || '';
    return el('div', { class: 'g-pills', role: 'radiogroup', id: fid(name), 'aria-label': T.g_gender },
      [['male', T.g_g_male], ['female', T.g_g_female], ['other', T.g_g_other]].map(([val, t]) =>
        el('label', { class: 'g-pill' }, el('input', { type: 'radio', name, value: val, checked: v === val || null }), el('span', { text: t }))));
  }
  function check(name, labelNodes, { cls = '' } = {}) {
    const d = drafts[cur()] || {};
    const box = el('input', { type: 'checkbox', id: fid(name), name, checked: d[name] ? true : null });
    const err = el('p', { class: 'g-err', id: fid(name) + '-e', role: 'status' });
    box.setAttribute('aria-describedby', err.id);
    return el('div', { class: 'g-fld wide g-check ' + cls, 'data-f': name }, el('label', { class: 'g-cb' }, box, el('span', {}, labelNodes)), err);
  }
  function termsLabel() {
    const parts = fill(T.g_accept, { age: R.MIN_AGE, terms: '\u0001', privacy: '\u0002' }).split(/(\u0001|\u0002)/);
    return parts.map((p) => (p === '\u0001' ? docLink('terms', T.g_terms_link) : p === '\u0002' ? docLink('privacy', T.g_privacy_link) : p));
  }
  const docLink = (doc, label) => el('button', { type: 'button', class: 'g-link', 'data-doc': doc, text: label, onclick: (e) => { e.preventDefault(); e.stopPropagation(); openLegal(doc); } });
  const remember = () => check('remember', [T.g_remember, el('small', { class: 'g-store', text: acc && acc.storage === 'os' ? T.g_store_os : T.g_store_file })], { cls: 'g-rem' });
  const submit = (label) => el('button', { type: 'submit', class: 'slab g-go', text: label });
  const link = (label, fn, cls = '') => el('button', { type: 'button', class: 'g-link ' + cls, text: label, onclick: fn });
  function meter() {
    return el('div', { class: 'g-meter', 'aria-live': 'polite' }, el('i'), el('i'), el('i'), el('i'), el('span', { class: 'g-meter-t' }));
  }

  // ---------- the pages ----------
  let curPage = null;
  const cur = () => curPage;
  function build(p) {
    const form = $('#g-form'), alt = $('#g-alt'), h = $('#g-h'), sub = $('#g-sub');
    form.textContent = ''; alt.textContent = ''; form.className = 'g-form g-' + p; form.dataset.page = p;
    const a = acc || {};
    const social = () => alt.append(el('div', { class: 'g-or' }, el('span', { text: T.g_or })),
      el('div', { class: 'g-social' },
        el('button', { type: 'button', class: 'g-soc google', 'data-p': 'google', onclick: () => oauth('google') }, el('i', { class: 'g-soc-ico', 'aria-hidden': 'true' }), el('span', { text: T.g_google })),
        // (Roy 2.11, v5: no Facebook sign-in; Google and email only)
        ));
    if (p === 'checking') {
      h.textContent = T.g_checking; sub.textContent = a.username ? fill(T.g_finish_who, { who: a.username }) : '';
      form.append(el('div', { class: 'g-spin', 'aria-hidden': 'true' }));
    } else if (p === 'signin') {
      // (Roy 09.12: one "Sign in / Register": the email only; CONTINUE asks the server whether it has an account)
      h.textContent = T.g_title_entry; sub.textContent = T.g_sub_entry;
      form.append(field('email', T.g_email, text('email', 'email', 'email'), { wide: true }), submit(T.g_continue_btn));
      social();
    } else if (p === 'password') {
      const email = drafts.signin.email || '';
      h.textContent = T.g_title_signin; withEmail(sub, T.g_sub_password, email);
      form.append(
        // (for the browser's password manager: the account this password belongs to)
        el('input', { type: 'email', name: 'username', autocomplete: 'username', value: email, hidden: true, tabindex: '-1', 'aria-hidden': 'true', class: 'g-user' }),
        el('p', { class: 'g-switch wide g-switch-top' }, link(T.g_change_email, () => go('signin'), 'g-toentry')),
        field('password', T.g_password, text('password', 'password', 'current-password', { max: 200 }), { wide: true }),
        el('div', { class: 'g-row wide' }, remember(), el('div', { class: 'g-links' },
          link(T.g_forgot_link, () => { drafts.forgot.email = drafts.forgot.email || email; go('forgot'); }, 'g-forgot'),
          // (the address was not looked up: an older database, or its limit; registering stays one click away)
          known === true ? null : el('p', { class: 'g-switch' }, T.g_new_here + ' ', link(T.g_register_link, () => { keepDraft(); toRegister(email); }, 'g-toreg')))),
        submit(T.g_signin_btn));
      social();
    } else if (p === 'register') {
      h.textContent = T.g_title_register; sub.textContent = known === false ? T.g_sub_register_new : T.g_sub_register;
      form.append(el('p', { class: 'g-switch wide g-switch-top' }, T.g_have_account + ' ', link(T.g_signin_link, () => { keepDraft(); if (drafts.register.email) drafts.signin.email = drafts.register.email; go('signin'); }, 'g-tosignin')));
      const pw = text('password', 'password', 'new-password', { max: 200 });
      // (Roy 20.11: no code field while the server says sign-up needs none; account.inviteRequired, lib/account.js)
      if (a.inviteRequired !== false) form.append(inviteField({ wide: true }));
      // (Roy 20.11: no username field; the public name is made by the server and changed later from the footer)
      form.append(
        field('email', T.g_email, text('email', 'email', 'email'), { wide: true }),
        field('password', T.g_password, pw),
        field('password2', T.g_password2, text('password2', 'password', 'new-password', { max: 200 })),
        field('birthDate', T.g_birth, birth('birthDate')),
        field('gender', T.g_gender, gender('gender')),
        check('acceptTerms', termsLabel()),
        el('p', { class: 'g-note wide', text: T.g_name_auto }),
        el('p', { class: 'g-note wide', text: T.g_parent }),
        el('div', { class: 'g-row wide' }, remember()),
        submit(T.g_register_btn));
      pw.closest('.g-fld').append(meter());
      social();
    } else if (p === 'forgot') {
      h.textContent = T.g_forgot_title; sub.textContent = T.g_forgot_sub;
      form.append(field('email', T.g_email, text('email', 'email', 'email'), { wide: true }), submit(T.g_send));
      alt.append(link(T.g_back, () => go('signin'), 'g-back'));
    } else if (p === 'reset') {
      const viaLink = !!(a.recovery && a.recovery.link);
      h.textContent = T.g_reset_title; sub.textContent = viaLink ? T.g_reset_sub_link : fill(T.g_reset_sub, { email: a.recovery ? a.recovery.email : '' });
      if (!viaLink) form.append(field('code', T.g_code, text('code', 'text', 'one-time-code', { max: 10, mode: 'numeric' }), { wide: true }));
      const pw = text('password', 'password', 'new-password', { max: 200 });
      form.append(field('password', T.g_new_password, pw), field('password2', T.g_password2, text('password2', 'password', 'new-password', { max: 200 })),
        el('div', { class: 'g-row wide' }, remember()), submit(T.g_reset_btn));
      pw.closest('.g-fld').append(meter());
      alt.append(link(T.g_resend, () => send('forgot', { email: a.recovery && a.recovery.email }), 'g-resend'), link(T.g_back, () => { api.auth('end-reset'); go('signin'); }, 'g-back'));
    } else if (p === 'finish') {
      const need = a.need || {};
      h.textContent = T.g_finish_title;
      sub.textContent = need.problem === 'TERMS_OUTDATED' ? T.g_finish_sub_terms : T.g_finish_sub;
      if (need.invite) form.append(inviteField({ wide: true }));
      form.append(field('birthDate', T.g_birth, birth('birthDate', { value: need.birthDate, locked: !!need.birthDate })),
        field('gender', T.g_gender, gender('gender', need.gender)), check('acceptTerms', termsLabel()), el('p', { class: 'g-note wide', text: T.g_parent }), submit(T.g_finish_btn));
      alt.append(el('p', { class: 'g-who', text: a.username || a.email ? fill(T.g_finish_who, { who: a.username || a.email }) : '' }), link(T.g_not_you, () => api.auth('signout'), 'g-notyou'));
    } else if (p === 'confirm') {
      // the code from the "Confirm signup" mail (Roy 31.10): after register, and after a sign-in with an unconfirmed address
      const c = a.confirm || { email: a.confirmEmail || '', from: 'register', sent: true };
      h.textContent = T.g_confirm_title;
      withEmail(sub, c.from !== 'signin' ? T.g_confirm_sub : c.sent ? T.g_confirm_sub_signin : T.g_confirm_sub_old, c.email);
      form.append(otpField(), submit(T.g_confirm_btn));
      alt.append(el('div', { class: 'g-row g-crow' },
        el('button', { type: 'button', class: 'chip ghost g-resend', onclick: () => send('resend') }),
        link(T.g_back, backFromConfirm, 'g-back')));
      if (!tick) tick = setInterval(updResend, 1000);
    }
    if (msg && msg.page === p) showMsg(msg.text, msg.kind); else showMsg('', '');
    showErrs();
    updMeter();
  }

  // ---------- the confirmation code: six boxes (Roy 31.10), left to right in every language ----------
  // Typing moves on, Backspace goes back, the arrows / Home / End move, a paste (or the system's one-time-code fill) spreads
  // over the boxes; the sixth digit sends the form. read() joins the boxes into `code`.
  const otpBoxes = () => [...document.querySelectorAll('#g-form .g-otp-d')];
  function otpField() {
    const n = R.CODE_LENGTH, err = el('p', { class: 'g-err', id: fid('code') + '-e', role: 'status' });
    const boxes = Array.from({ length: n }, (_, i) => el('input', { class: 'g-otp-d', id: 'g-otp-' + i, type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: n,
      autocomplete: i === 0 ? 'one-time-code' : 'off', spellcheck: 'false', 'aria-label': fill(T.g_digit, { n: i + 1, m: n }), 'aria-describedby': err.id + ' ' + fid('code') + '-h' }));
    const group = el('div', { class: 'g-otp', id: fid('code'), role: 'group', dir: 'ltr', 'aria-labelledby': fid('code') + '-l' }, boxes);
    group.addEventListener('input', (e) => {
      const i = boxes.indexOf(e.target); if (i < 0) return;
      // one key typed into a box that had a digit: that key; a paste / the system's code fill: every digit
      spread(i, e.inputType === 'insertText' && e.data ? e.data : e.target.value);
    });
    group.addEventListener('paste', (e) => {
      const i = boxes.indexOf(e.target); if (i < 0) return;
      e.preventDefault();
      spread(R.cleanCode((e.clipboardData || window.clipboardData).getData('text')).length >= n ? 0 : i, (e.clipboardData || window.clipboardData).getData('text'));
    });
    group.addEventListener('keydown', (e) => {
      const i = boxes.indexOf(e.target); if (i < 0) return;
      const to = (j) => { e.preventDefault(); const b = boxes[Math.max(0, Math.min(n - 1, j))]; b.focus(); b.select(); };
      if (e.key === 'Backspace' && !e.target.value && i > 0) { e.preventDefault(); boxes[i - 1].value = ''; mark(); to(i - 1); }
      else if (e.key === 'ArrowLeft') to(i - 1); else if (e.key === 'ArrowRight') to(i + 1);
      else if (e.key === 'Home') to(0); else if (e.key === 'End') to(n - 1);
    });
    group.addEventListener('focusin', (e) => { if (e.target.select) e.target.select(); });
    return el('div', { class: 'g-fld wide g-otp-f', 'data-f': 'code' },
      el('label', { id: fid('code') + '-l', for: boxes[0].id, text: T.g_confirm_code }), group, el('p', { class: 'g-hint', id: fid('code') + '-h', text: T.g_confirm_hint }), err);
  }
  // digits typed / pasted into box i fill it and the boxes after it; the last one filled gets the focus
  function spread(i, raw) {
    const boxes = otpBoxes(), d = String(raw || '').replace(/\D/g, '');
    if (!d) { boxes[i].value = ''; mark(); return; }
    let j = i;
    for (const c of d) { if (j >= boxes.length) break; boxes[j].value = c; j++; }
    mark();
    const next = boxes[Math.min(j, boxes.length - 1)]; next.focus(); next.select();
    if (boxes.every((b) => b.value) && !(acc && acc.busy)) $('#g-form').requestSubmit();
  }
  function mark() { for (const b of otpBoxes()) b.classList.toggle('on', !!b.value); }
  function clearOtp() { const boxes = otpBoxes(); for (const b of boxes) b.value = ''; mark(); if (boxes[0]) boxes[0].focus(); }

  // a text with the address in it, the address kept left to right inside Hebrew (<bdi>)
  function withEmail(node, s, email) {
    node.textContent = '';
    for (const part of String(s).split(/(\{email\})/)) node.append(part === '{email}' ? el('bdi', { dir: 'ltr', class: 'g-addr', text: email }) : part);
  }
  // "Send a new code": waits out the cooldown (main.js / Supabase refuse it before), counting down
  let tick = null;
  function updResend() {
    const b = $('#g-alt .g-resend');
    if (!b) { clearInterval(tick); tick = null; return; }
    const left = Math.ceil((((acc && acc.confirm && acc.confirm.resendAt) || 0) - Date.now()) / 1000);
    if (left > 0) { b.disabled = true; b.textContent = fill(T.g_confirm_resend_in, { s: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` }); }
    else { b.disabled = !!(acc && acc.busy); b.textContent = T.g_confirm_resend; }
  }
  function backFromConfirm() {
    const e = (acc && acc.confirm && acc.confirm.email) || (acc && acc.confirmEmail) || '';
    if (e) { drafts.signin.email = e; known = true; }
    local = e ? 'password' : 'signin'; key = '';
    send('confirm-back');
  }

  function toRegister(email) { if (email) drafts.register.email = email; go('register'); }
  function go(p) { local = p; errs = {}; msg = null; key = ''; if (acc) renderGate(); const f = $('#g-form .g-in'); if (f) f.focus(); }

  // ---------- reading the form ----------
  function read() {
    const f = $('#g-form'), out = {};
    for (const i of f.querySelectorAll('input.g-in')) if (i.name) out[i.name] = i.type === 'password' ? i.value : i.value.trim();
    for (const c of f.querySelectorAll('input[type=checkbox]')) out[c.name] = c.checked;
    const o = f.querySelector('.g-otp'); if (o) out.code = [...o.querySelectorAll('input')].map((i) => i.value).join('');
    const r = f.querySelector('input[type=radio]:checked'); if (r) out[r.name] = r.value; else if (f.querySelector('input[type=radio]')) out.gender = '';
    const b = f.querySelector('.g-birth');
    if (b) { const v = (k) => b.querySelector(`[data-part=${k}]`).value; out.birthDate = v('y') && v('m') && v('d') ? `${v('y')}-${v('m')}-${v('d')}` : ''; }
    return out;
  }
  function keepDraft() {
    const p = cur(); if (!p || !drafts[p]) return;
    const v = read(); delete v.password; delete v.password2; delete v.code;
    Object.assign(drafts[p], v);
  }
  function showErrs() {
    for (const f of document.querySelectorAll('#g-form .g-fld')) {
      const n = f.dataset.f, code = errs[n];
      f.classList.toggle('bad', !!code);
      const e = f.querySelector('.g-err'); if (e) e.textContent = errText(code);
      for (const i of f.querySelectorAll('input, select')) { if (code) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid'); }
    }
  }
  function showMsg(text, kind) { const m = $('#g-msg'); m.textContent = text || ''; m.className = 'g-msg' + (kind ? ' ' + kind : ''); msg = text ? { text, kind, page: cur() } : null; }
  function updMeter() {
    const m = $('#g-form .g-meter'); if (!m) return;
    const p = $('#g-form input[name=password]').value, s = p ? R.passwordScore(p) : 0;
    m.dataset.s = String(s);
    m.querySelector('.g-meter-t').textContent = s ? fill(T.g_strength_l, { s: T.g_strength[s] }) : '';
  }
  function problems(p, v) {
    const today = new Date();
    if (p === 'signin') { const e = R.emailProblem(v.email); return e ? { email: e } : {}; }
    if (p === 'password') return R.signInProblems(v);
    if (p === 'register') return R.registerProblems(v, today, { needInvite: !(acc && acc.inviteRequired === false) });
    if (p === 'forgot') { const e = R.emailProblem(v.email); return e ? { email: e } : {}; }
    if (p === 'reset') return R.resetProblems({ ...v, code: acc && acc.recovery && acc.recovery.link ? '000000' : v.code, email: acc && acc.recovery && acc.recovery.email });
    if (p === 'confirm') { const c = R.codeProblem(v.code); return c ? { code: c } : {}; }
    if (p === 'finish') return R.finishProblems({ ...v, birthDate: (acc.need && acc.need.birthDate) || v.birthDate }, { needInvite: !!(acc.need && acc.need.invite) }, today);
    return {};
  }
  const ACTION = { signin: 'lookup', password: 'signin', register: 'register', forgot: 'forgot', reset: 'reset', finish: 'finish', confirm: 'verify' };

  async function send(name, form) {
    const p = cur();
    showMsg('', '');
    const r = await api.auth(name, form || null);
    if (!r) return r;
    if (r.ok) { errs = {}; if (name === 'forgot') { local = 'reset'; key = ''; renderGate(); showMsg(T.g_sent, 'ok'); } else if (name === 'resend') { showMsg(T.g_confirm_sent, 'ok'); clearOtp(); } return r; }
    if (cur() !== p) return r;
    errs = r.fields || {};
    if (r.error && r.error !== 'CANCELLED') showMsg(T['ae_' + r.error] || T.ae_ERROR, 'err');
    showErrs();
    // a refused confirmation code: the boxes empty again for the next try
    if (p === 'confirm' && /^CODE_(WRONG|EXPIRED|INVALID)$/.test(r.error || '')) { clearOtp(); return r; }
    const first = document.querySelector('#g-form .g-fld.bad input, #g-form .g-fld.bad select');
    if (first) first.focus();
    return r;
  }
  async function onSubmit(e) {
    e.preventDefault();
    const p = cur(); if (!p || (acc && acc.busy)) return;
    const v = read();
    keepDraft();
    if (p === 'password') { delete v.username; v.email = drafts.signin.email || ''; }
    errs = problems(p, v);
    if (Object.keys(errs).length) {
      showErrs(); showMsg(T.ae_FORM, 'err');
      const first = document.querySelector('#g-form .g-fld.bad input, #g-form .g-fld.bad select'); if (first) first.focus();
      return;
    }
    showErrs();
    const r = await send(ACTION[p], v);
    // the email step: its account's password next, or the registration form with the address filled in
    if (p === 'signin' && r && r.ok && cur() === 'signin') {
      drafts.signin.email = r.email || v.email; known = r.registered === true ? true : r.registered === false ? false : null;
      if (known === false) toRegister(drafts.signin.email); else go('password');
    }
  }
  function oauth(provider) {
    const rem = $('#g-form input[name=remember]');
    // (the email step has no "remember me": what the sign-in page had, on by default)
    send('oauth', { provider, remember: rem ? rem.checked : drafts.signin.remember !== false });
  }

  // ---------- the Terms / Privacy reader ----------
  let legalDoc = 'terms', legalBack = null;
  function legalFill(s) { return String(s).replace(/\{([A-Z_]+)\}/g, (m, k) => (k === 'MIN_AGE' ? String(LG.minAge) : LG.FILL[k] || m)); }
  function drawLegal() {
    const d = LG.docs[legalDoc][L] || LG.docs[legalDoc].en;
    $('#legal-h').textContent = d.title;
    $('#legal-meta').textContent = fill(T.l_version, { v: LG.version }) + (LG.reviewed ? '' : ' · ' + T.l_draft);
    const body = $('#legal-body'); body.textContent = '';
    body.append(el('p', { class: 'l-intro', text: legalFill(d.intro) }));
    for (const [hh, ps] of d.sections) { body.append(el('h3', { text: hh })); for (const p of ps) body.append(el('p', { text: legalFill(p) })); }
    body.scrollTop = 0;
    for (const b of document.querySelectorAll('#legal .g-tab')) { const on = b.dataset.doc === legalDoc; b.setAttribute('aria-selected', String(on)); }
  }
  function openLegal(doc) { legalBack = document.activeElement; legalDoc = doc; $('#legal').hidden = false; drawLegal(); $('#legal-body').focus(); }
  function closeLegal() { $('#legal').hidden = true; if (legalBack && legalBack.focus) legalBack.focus(); }
  for (const b of document.querySelectorAll('#legal .g-tab')) b.onclick = () => { legalDoc = b.dataset.doc; drawLegal(); };
  $('#legal-x').onclick = closeLegal; $('#legal-ok').onclick = closeLegal;
  $('#legal').addEventListener('click', (e) => { if (e.target === $('#legal')) closeLegal(); });
  document.addEventListener('keydown', (e) => {
    if ($('#legal').hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); closeLegal(); }
    if (e.key === 'Tab') { const f = [...document.querySelectorAll('#legal button, #legal-body')]; const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus(); }
  });

  // ---------- wiring ----------
  $('#g-form').addEventListener('submit', onSubmit);
  $('#g-form').addEventListener('input', (e) => {
    if (e.target.name === 'password') updMeter();
    const f = e.target.closest('.g-fld'); if (f && errs[f.dataset.f]) { delete errs[f.dataset.f]; showErrs(); }
    keepDraft();
  });
  $('#g-form').addEventListener('change', () => keepDraft());
  $('#g-wait-cancel').onclick = () => api.auth('cancel');

  // ---------- the cinematic behind the whole page (Val in the regions and against the bosses): muted, looping, only while the page is up; a still with reduced motion ----------
  const STILL = matchMedia('(prefers-reduced-motion: reduce)');
  function cine(on) {
    const still = STILL.matches;
    for (const [frId, vId] of [['#g-bg', '#g-bg-v']]) {
      const fr = $(frId), v = $(vId); if (!fr || !v) continue;
      fr.classList.toggle('still', still);
      if (on && !still) {
        if (v.preload !== 'auto') { v.preload = 'auto'; v.autoplay = true; v.load(); }
        if (v.paused) v.play().catch(() => { /* no file yet, or no codec: the poster stays */ });
      } else if (!v.paused) v.pause();
    }
  }
  STILL.addEventListener('change', () => cine(!$('#gate').hidden));

  let lastStatus = null, wasBusy = false;
  function renderGate() {
    const a = acc, p = page(a);
    // once an account is in, what was typed for it is forgotten (the next account's forms start empty)
    if (a && a.status !== lastStatus) { if (a.status === 'signed-in') { local = 'signin'; drafts.register = { remember: true }; drafts.forgot = {}; drafts.reset = {}; drafts.finish = {}; drafts.signin = { remember: drafts.signin.remember }; drafts.password = drafts.signin; known = null; } lastStatus = a.status; }
    $('#gate').hidden = !p;
    cine(!!p);
    if (!p) { curPage = null; return false; }
    const k = [p, L, a.status, a.need ? JSON.stringify(a.need) : '', a.recovery ? a.recovery.link : '', a.confirmEmail || '', a.confirm ? a.confirm.from + a.confirm.sent : '', a.storage, a.inviteRequired === false ? 'nocode' : ''].join('|');
    if (k !== key) {
      const wasIn = $('#gate').contains(document.activeElement);
      key = k; curPage = p; build(p);
      if (wasIn || p !== 'checking') { const f = $('#g-form .g-fld.bad input, #g-form .g-otp-d:not([disabled]), #g-form .g-in:not([disabled]), #g-form .g-go'); if (f && !document.querySelector('#lmodal:not([hidden]), #legal:not([hidden])')) f.focus(); }
    }
    // busy: every control waits; Google: the browser is open
    const busy = !!(a && a.busy);
    for (const c of document.querySelectorAll('#g-card button, #g-card input, #g-card select')) c.disabled = busy || (c.closest('.g-birth') && !!(a.need && a.need.birthDate));
    // a page drawn while busy (its fields disabled) gets its focus once the wait is over
    if (!busy && wasBusy && (!document.activeElement || document.activeElement === document.body) && !document.querySelector('#lmodal:not([hidden]), #legal:not([hidden])')) {
      const f = $('#g-form .g-fld.bad input, #g-form .g-otp-d:not([disabled]), #g-form .g-in:not([disabled]), #g-form .g-go'); if (f) f.focus();
    }
    wasBusy = busy;
    const goBtn = $('#g-form .g-go'); if (goBtn) goBtn.setAttribute('aria-busy', String(busy));
    $('#g-card').classList.toggle('busy', busy);
    updResend();
    const waiting = !!(a && a.oauth);
    $('#g-wait').hidden = !waiting;
    if (waiting) {
      $('#g-wait-h').textContent = T.g_oauth_wait;
      $('#g-wait-p').textContent = fill(T.g_oauth_wait_p, { provider: 'Google' });
      $('#g-wait-cancel').disabled = false; $('#g-wait-cancel').textContent = T.g_cancel;
    }
    if (a && a.notice && !msg && (p === 'signin') && T['ae_' + a.notice]) showMsg(T['ae_' + a.notice], a.notice === 'SIGNED_OUT' ? 'ok' : 'err');
    return true;
  }

  window.SO_ACCOUNT = {
    render(m, T_, L_) { T = T_; L = L_; acc = m.account || null; return renderGate(); },
    lang(T_, L_) { T = T_; L = L_; key = ''; if (acc) renderGate(); if (!$('#legal').hidden) drawLegal(); },
    open: openLegal,
  };
})();
