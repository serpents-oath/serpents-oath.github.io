'use strict';
// The player's account in the launcher (Roy 30.10): sign in, register, Google (v5, Roy 2.11: Facebook removed), "finish your account",
// forgot password, remember me, log out, and the session handed to the game for BETA ONLINE.
// Roy 09.12: one "Sign in / Register": lookup() takes the email first (public.email_registered); the page then asks for the
// password (signIn, email only: no username sign-in) or shows the registration form (register) with the address filled in.
// It holds the session (tokens) in this process only; the page gets view() (who is signed in, what is missing) and the
// answer of each action ({ ok } or { ok: false, error, fields }). main.js wires it to IPC; test/account.test.mjs drives it
// against a fake Supabase (test/fake-auth.mjs).
const crypto = require('crypto');
const EventEmitter = require('events');
const R = require('../ui/rules.js');
const { AuthError, pkce } = require('./auth');
const { startLoopback } = require('./loopback');

// codes that mean the session is gone for good (anything else, e.g. NETWORK, may work next time)
const DEAD = new Set(['SESSION_EXPIRED', 'BAD_CREDENTIALS', 'FORBIDDEN', 'BAD_KEY']);
// which form field an error belongs to (the page marks it)
const FIELD = {
  USERNAME_TAKEN: 'username', USERNAME_INVALID: 'username', USERNAME_SAME: 'username', EMAIL_TAKEN: 'email', EMAIL_INVALID: 'email',
  TOO_YOUNG: 'birthDate', BIRTH_DATE_INVALID: 'birthDate', BIRTH_DATE_LOCKED: 'birthDate', GENDER_INVALID: 'gender',
  TERMS_REQUIRED: 'acceptTerms', TERMS_OUTDATED: 'acceptTerms', BAD_CREDENTIALS: 'password', PASSWORD_WEAK: 'password',
  SAME_PASSWORD: 'password', INVITE_REQUIRED: 'inviteCode', INVITE_INVALID: 'inviteCode', INVITE_FORMAT: 'inviteCode', CODE_INVALID: 'code', CODE_WRONG: 'code', CODE_EXPIRED: 'code',
};
const fail = (e) => {
  const code = e instanceof AuthError || (e && typeof e.code === 'string') ? String(e.code) : 'ERROR';
  const base = code.split(':')[0];
  return { ok: false, error: base, rule: code.includes(':') ? code.split(':')[1] : undefined, fields: FIELD[base] ? { [FIELD[base]]: code.includes(':') ? code.split(':')[1] : base } : undefined };
};
const nfkc = (s) => String(s == null ? '' : s).trim().normalize('NFKC');

class Account extends EventEmitter {
  // resendCooldownMs: how long "Send a new code" waits (Supabase sends one mail a minute per address); codeTtlMs: how long a
  // confirmation code lives (the project's "Email OTP Expiration", 1 hour by default): a refused code older than that is
  // "expired", a younger one "wrong" (Supabase answers the same for both)
  constructor({ auth, vault, openUrl, legal, loopback = startLoopback, today = () => new Date(), now = () => Date.now(), resendCooldownMs = 60000, codeTtlMs = 3600000, loopTexts = () => ({}), log = () => {} }) {
    super();
    Object.assign(this, { auth, vault, openUrl, legal, loopback, today, now, resendCooldownMs, codeTtlMs, loopTexts, log });
    this.session = null; this.profile = null; this.remember = false; this.saved = null;
    this.status = 'unknown'; // unknown | checking | signed-out | incomplete | signed-in | offline | confirm | skipped
    this.pending = null; // { kind: 'oauth' | 'recovery', close() }
    this.recovery = null; // { email, link: false | true, session }
    this.confirmEmail = null; this.notice = null; this.busy = null; this.refreshing = null;
    this.confirm = null; // { email, remember, from: 'register' | 'signin', sentAt (ms | null), resendAt (ms) }
    // Roy 20.11 (the codes are off for now): true only when the server said that sign-up needs no invitation code
    // (legal_info.invite_required === false, 20261230100000_invite_optional.sql). A server that does not say, or says
    // true, or cannot be reached: the code is asked for as before.
    this.inviteOff = false;
  }
  // asks the server whether sign-up needs a code (at the start, and again before a sign-up or a "finish" is checked)
  async _inviteCheck() {
    let off = this.inviteOff;
    try { const li = await this.auth.legalInfo(); off = !!li && typeof li === 'object' && li.invite_required === false; }
    catch (e) { this.log('legal info', e && e.code); } // (not reached: what was known stays)
    if (off !== this.inviteOff) { this.inviteOff = off; this.emit('change', this.view()); }
    return off;
  }

  // what the page may know (never a token)
  view() {
    const p = this.profile || {};
    return {
      status: this.status, busy: this.busy, notice: this.notice,
      username: p.username || (this.saved && this.saved.username) || null,
      email: (this.session && this.session.user.email) || (this.saved && this.saved.email) || null,
      provider: (this.session && this.session.user.provider) || null,
      remember: this.remember, storage: this.vault.mode(),
      need: this.status === 'incomplete' ? {
        invite: !!p.needs_invite && !this.inviteOff, problem: p.problem || null,
        birthDate: p.birth_date || null, gender: p.gender || null, termsVersion: p.terms_version || null,
      } : null,
      terms: { version: this.legal.version, minAge: this.legal.minAge },
      inviteRequired: !this.inviteOff,
      // the public name (Roy 20.11): null = it may be changed now, else the time from which it may (account_status)
      nameChangeAt: (this.status === 'signed-in' && p.username_next_change) || null,
      oauth: this.pending && this.pending.kind === 'oauth' ? this.pending.provider : null,
      recovery: this.recovery ? { email: this.recovery.email, link: !!this.recovery.session } : null,
      confirmEmail: this.confirmEmail,
      confirm: this.confirm ? { email: this.confirm.email, from: this.confirm.from, resendAt: this.confirm.resendAt, sent: !!this.confirm.sentAt } : null,
    };
  }
  _set(patch) { Object.assign(this, patch); this.emit('change', this.view()); }
  get ready() { return this.status === 'signed-in' || this.status === 'skipped'; }

  _persist() {
    if (!this.remember || !this.session) return;
    try { this.vault.save({ v: 1, refresh_token: this.session.refresh_token, user_id: this.session.user.id, username: (this.profile && this.profile.username) || null, email: this.session.user.email || null }); }
    catch (e) { this.log('vault save', e.message); }
  }
  async _adopt(session, remember) {
    this.session = session; this.remember = !!remember; this.saved = null; this.confirmEmail = null; this.confirm = null; this.notice = null;
    if (!this.remember) this.vault.clear();
    await this._loadStatus();
  }
  async _loadStatus() {
    const st = await this._call((t) => this.auth.accountStatus(t));
    this.profile = st || {};
    this._persist();
    this._set({ status: this.profile.ready ? 'signed-in' : 'incomplete' });
  }
  // a fresh access token (refreshed a minute before it runs out; one refresh at a time)
  async _token(force = false) {
    if (!this.session) throw new AuthError('SIGNED_OUT');
    if (!force && this.session.expires_at - Date.now() / 1000 > 60) return this.session.access_token;
    this.refreshing = this.refreshing || (async () => {
      try {
        const s = await this.auth.refresh(this.session.refresh_token);
        this.session = { ...s, user: { ...this.session.user, ...s.user } };
        this._persist();
      } finally { this.refreshing = null; }
    })();
    await this.refreshing;
    return this.session.access_token;
  }
  async _call(fn) {
    try { return await fn(await this._token()); }
    catch (e) {
      if (!(e instanceof AuthError) || e.code !== 'SESSION_EXPIRED' || !this.session) throw e;
      return fn(await this._token(true));
    }
  }
  async _run(name, fn) {
    if (this.busy) return { ok: false, error: 'BUSY' };
    this._set({ busy: name, notice: null });
    try { return await fn(); }
    catch (e) { this.log(name, e && e.code, e && e.message); return fail(e); }
    finally { this._set({ busy: null }); }
  }

  // ---------- start: the remembered session, if any ----------
  async start({ skip = false } = {}) {
    if (skip) return this._set({ status: 'skipped' });
    this._inviteCheck(); // (not waited for: the forms are drawn with the code until the server says otherwise)
    const saved = this.vault.load();
    if (!saved || !saved.refresh_token) return this._set({ status: 'signed-out' });
    this.saved = saved; this.remember = true;
    this._set({ status: 'checking' });
    try {
      const s = await this.auth.refresh(saved.refresh_token);
      await this._adopt(s, true);
    } catch (e) {
      if (e instanceof AuthError && (DEAD.has(e.code) || e.status === 400 || e.status === 401)) {
        this.vault.clear(); this.saved = null; this.session = null;
        this._set({ status: 'signed-out', notice: 'SESSION_EXPIRED', remember: false });
      } else {
        // offline: keep the remembered session (BETA ONLINE tries again; the campaign needs no account)
        this.log('start', e && e.code);
        this._set({ status: 'offline', notice: 'OFFLINE' });
      }
    }
  }
  // try the remembered session again (the page's "try again" while offline)
  retry() { return this.start(); }

  // ---------- "Sign in / Register" (Roy 09.12): the email first; has it an account? ----------
  // registered: true (the password step next), false (the registration form, the address filled in), null (not known: a
  // database without email_registered yet, its rate limit (RATE_LIMITED), or no network). Null never blocks: the page shows
  // the password step with "New here? Create an account", as the sign-in page was before.
  lookup(f) {
    return this._run('lookup', async () => {
      const email = String((f && f.email) || '').trim();
      const ep = R.emailProblem(email);
      if (ep) return { ok: false, error: 'FORM', fields: { email: ep } };
      let registered = null;
      try { const r = await this.auth.emailRegistered(email); if (r === true || r === false) registered = r; }
      catch (e) { this.log('lookup', e && e.code); }
      return { ok: true, email, registered };
    });
  }

  // ---------- sign in: email + password (Roy 09.12: no username sign-in) ----------
  signIn(f) {
    return this._run('signin', async () => {
      const fields = R.signInProblems(f || {});
      if (Object.keys(fields).length) return { ok: false, error: 'FORM', fields };
      const email = String(f.email).trim();
      let s;
      try { s = await this.auth.signInPassword(email, f.password); }
      catch (e) {
        // the right password, but the address was never confirmed: the code page (with a fresh code: the first may be gone)
        if (e instanceof AuthError && e.code === 'EMAIL_NOT_CONFIRMED') return this._toConfirm(email, f.remember === true, 'signin');
        throw e;
      }
      await this._adopt(s, f.remember === true);
      return { ok: true, status: this.status };
    });
  }

  // ---------- register ----------
  register(f) {
    return this._run('register', async () => {
      f = f || {};
      const needInvite = !(await this._inviteCheck());
      const fields = R.registerProblems(f, this.today(), { needInvite });
      if (Object.keys(fields).length) return { ok: false, error: 'FORM', fields };
      // (Roy 20.11: no username is asked for or sent; the server gives the account its public name)
      const r = await this.auth.signUp({
        email: String(f.email).trim(), password: f.password,
        data: { birth_date: f.birthDate, gender: f.gender, terms_version: this.legal.version, invite_code: R.cleanInvite(f.inviteCode) },
      });
      if (!r.session) return this._toConfirm(String(f.email).trim(), f.remember === true, 'register');
      await this._adopt(r.session, f.remember === true);
      return { ok: true, status: this.status };
    });
  }

  // ---------- confirm the address: the code from Supabase's "Confirm signup" mail (Roy 31.10) ----------
  // Register (the project has "Confirm email" on: no session yet) and sign-in with an unconfirmed address both land here.
  // From sign-in a new mail is asked for first (the first code may have expired, or the mail been lost).
  async _toConfirm(email, remember, from) {
    const now = this.now();
    this.confirm = { email, remember: !!remember, from, sentAt: from === 'register' ? now : null, resendAt: from === 'register' ? now + this.resendCooldownMs : 0 };
    if (from === 'signin') {
      try { await this.auth.resend(email); this.confirm.sentAt = now; this.confirm.resendAt = now + this.resendCooldownMs; }
      catch (e) {
        this.log('confirm: resend', e && e.code);
        // Supabase sent one moments ago (and says how long to wait): that one is fresh
        if (e instanceof AuthError && e.code === 'RATE_LIMITED') { this.confirm.sentAt = now; this.confirm.resendAt = now + (e.wait ? e.wait * 1000 : this.resendCooldownMs); }
      }
    }
    this.session = null;
    this._set({ status: 'confirm', confirmEmail: email });
    return { ok: true, confirm: true, sent: !!this.confirm.sentAt };
  }
  verifyConfirm(f) {
    return this._run('verify', async () => {
      const c = this.confirm;
      if (!c || this.status !== 'confirm') return { ok: false, error: 'NO_CONFIRM' };
      const p = R.codeProblem(f && f.code);
      if (p) return { ok: false, error: 'FORM', fields: { code: p } };
      let s;
      try { s = await this.auth.verifySignup(c.email, R.cleanCode(f.code)); }
      catch (e) {
        if (!(e instanceof AuthError) || e.code !== 'CODE_INVALID') throw e;
        const code = !c.sentAt ? 'CODE_INVALID' : this.now() - c.sentAt > this.codeTtlMs ? 'CODE_EXPIRED' : 'CODE_WRONG';
        return { ok: false, error: code, fields: { code } };
      }
      // (the address is confirmed now: if the account cannot be read just yet, a plain sign-in works next)
      try { await this._adopt(s, c.remember); }
      catch (e) { this.confirm = null; this.session = null; this._set({ status: 'signed-out', confirmEmail: null }); throw e; }
      return { ok: true, status: this.status };
    });
  }
  // a new code (not before the cooldown: Supabase refuses it anyway, and says how long is left)
  resendConfirm() {
    return this._run('resend', async () => {
      const c = this.confirm;
      if (!c || this.status !== 'confirm') return { ok: false, error: 'NO_CONFIRM' };
      const now = this.now();
      if (c.resendAt > now) return { ok: false, error: 'RESEND_WAIT', wait: Math.ceil((c.resendAt - now) / 1000) };
      try { await this.auth.resend(c.email); }
      catch (e) {
        if (e instanceof AuthError && e.code === 'RATE_LIMITED' && e.wait) { c.resendAt = now + e.wait * 1000; this.emit('change', this.view()); return { ok: false, error: 'RESEND_WAIT', wait: e.wait }; }
        throw e;
      }
      c.sentAt = now; c.resendAt = now + this.resendCooldownMs;
      this.emit('change', this.view());
      return { ok: true };
    });
  }
  // back to sign in (the page fills in the address); the account stays as it is, waiting for its code
  backFromConfirm() { this.confirm = null; this._set({ status: 'signed-out', confirmEmail: null }); }

  // ---------- Google: the system browser, PKCE, a loopback redirect (Roy 2.11, v5: Facebook removed; only Google is allowed) ----------
  oauth(provider, { remember = false } = {}) {
    if (provider !== 'google') return Promise.resolve({ ok: false, error: 'PROVIDER_OFF' });
    return this._run('oauth', async () => {
      this._cancelPending();
      const nonce = crypto.randomBytes(16).toString('base64url');
      const { verifier, challenge } = pkce();
      const lb = await this.loopback({ nonce, texts: this.loopTexts() });
      this._set({ pending: { kind: 'oauth', provider, close: lb.close } });
      try {
        await this.openUrl(this.auth.authorizeUrl(provider, lb.redirectUrl, challenge));
        const r = await lb.result;
        if (r.error) return { ok: false, error: r.error === 'cancelled' ? 'CANCELLED' : r.error === 'timeout' ? 'OAUTH_TIMEOUT' : 'OAUTH_DENIED', detail: r.description };
        await this._adopt(await this.auth.exchangeCode(r.code, verifier), remember === true);
        return { ok: true, status: this.status };
      } finally { lb.close(); this._set({ pending: null }); }
    });
  }
  _cancelPending() { const p = this.pending; this.pending = null; if (p && p.close) p.close(); }
  cancel() { this._cancelPending(); this.emit('change', this.view()); return { ok: true }; }

  // ---------- "finish your account": birth date, gender, the terms (Roy 20.11: no username; the server makes the name) ----------
  finish(f) {
    return this._run('finish', async () => {
      f = f || {};
      if (!this.session) return { ok: false, error: 'SIGNED_OUT' };
      const p = this.profile || {};
      // a stored birth date cannot change (the server says BIRTH_DATE_LOCKED): it is sent as it is
      const birthDate = p.birth_date || f.birthDate;
      const needInvite = !!p.needs_invite && !(await this._inviteCheck()); // (codes off: the server lets the account in without one)
      const fields = R.finishProblems({ ...f, birthDate }, { needInvite }, this.today());
      if (Object.keys(fields).length) return { ok: false, error: 'FORM', fields };
      if (needInvite) {
        // the code first (Google): a good one is used up for good, so it is spent only after the form was checked
        const r = await this._call((t) => this.auth.redeemInvite(t, R.cleanInvite(f.inviteCode)));
        this.profile = r || {};
        this._set({});
      }
      const st = await this._call((t) => this.auth.completeProfile(t, { username: null, birthDate, gender: f.gender, termsVersion: this.legal.version }));
      this.profile = st || {};
      this._persist();
      this._set({ status: this.profile.ready ? 'signed-in' : 'incomplete' });
      return { ok: !!this.profile.ready, status: this.status, error: this.profile.ready ? undefined : this.profile.problem };
    });
  }

  // ---------- the public name (Roy 20.11): made by the server at sign-up, changed here; the first change at once, then
  // once in 90 days (the server's rule: USERNAME_CHANGE_WAIT, and account_status.username_next_change says from when) ----------
  changeName(f) {
    return this._run('rename', async () => {
      f = f || {};
      if (!this.session || this.status !== 'signed-in') return { ok: false, error: 'SIGNED_OUT' };
      const bad = R.usernameProblem(f.username);
      if (bad) return { ok: false, error: 'FORM', fields: { username: bad } };
      const name = nfkc(f.username);
      if (name === (this.profile && this.profile.username)) return { ok: false, error: 'USERNAME_SAME', fields: { username: 'USERNAME_SAME' } };
      try {
        const st = await this._call((t) => this.auth.changeUsername(t, name));
        this.profile = st || {};
      } catch (e) {
        if (!(e instanceof AuthError) || e.code !== 'USERNAME_CHANGE_WAIT') throw e;
        // too soon: the page learns from when (the account's fresh status)
        try { this.profile = (await this._call((t) => this.auth.accountStatus(t))) || this.profile; } catch (e2) { this.log('rename status', e2 && e2.code); }
        this._set({});
        return { ok: false, error: 'USERNAME_CHANGE_WAIT', nextChange: (this.profile && this.profile.username_next_change) || null };
      }
      this._persist();
      this._set({});
      return { ok: true, username: this.profile.username || name };
    });
  }

  // ---------- forgot password: Supabase's reset mail (a code to type here, and a link back to this launcher) ----------
  forgot(f) {
    return this._run('forgot', async () => {
      const email = String((f && f.email) || '').trim();
      const ep = R.emailProblem(email);
      if (ep) return { ok: false, error: 'FORM', fields: { email: ep } };
      this._cancelPending();
      const nonce = crypto.randomBytes(16).toString('base64url');
      const { verifier, challenge } = pkce();
      let lb = null;
      try { lb = await this.loopback({ nonce, texts: this.loopTexts(), timeoutMs: 30 * 60 * 1000 }); } catch (e) { this.log('forgot: no loopback', e.message); }
      await this.auth.recover(email, lb ? { redirectTo: lb.redirectUrl, challenge } : {});
      this.recovery = { email, session: null };
      if (lb) {
        this.pending = { kind: 'recovery', close: lb.close };
        lb.result.then(async (r) => {
          if (!r.code || !this.recovery || this.recovery.email !== email) return;
          try { this.recovery.session = await this.auth.exchangeCode(r.code, verifier); this.emit('change', this.view()); }
          catch (e) { this.log('recovery link', e.code); }
        }).finally(() => { if (this.pending && this.pending.kind === 'recovery') this.pending = null; });
      }
      this.emit('change', this.view());
      return { ok: true };
    });
  }
  // the new password: with the code from the mail, or after the mail's link came back to the launcher
  resetPassword(f) {
    return this._run('reset', async () => {
      f = f || {};
      if (!this.recovery) return { ok: false, error: 'NO_RESET' };
      const viaLink = !!this.recovery.session;
      const fields = R.resetProblems({ ...f, email: this.recovery.email, code: viaLink ? '000000' : f.code });
      if (Object.keys(fields).length) return { ok: false, error: 'FORM', fields };
      const s = viaLink ? this.recovery.session : await this.auth.verifyRecovery(this.recovery.email, R.cleanCode(f.code));
      await this.auth.updatePassword(s.access_token, f.password);
      this._cancelPending(); this.recovery = null;
      await this._adopt(s, f.remember === true);
      return { ok: true, status: this.status };
    });
  }
  endRecovery() { this._cancelPending(); this.recovery = null; this.emit('change', this.view()); }

  // ---------- log out: the server's refresh token is revoked; the remembered one is deleted whatever the network says ----------
  async signOut({ server = true } = {}) {
    const s = this.session;
    this._cancelPending();
    this.vault.clear();
    this.session = null; this.profile = null; this.saved = null; this.remember = false; this.recovery = null; this.confirm = null;
    this._set({ status: 'signed-out', notice: 'SIGNED_OUT', confirmEmail: null });
    if (s && server) { try { await this.auth.logout(s.access_token); } catch { /* offline, or already gone */ } }
    return { ok: true };
  }

  // ---------- BETA ONLINE: the session the game window gets (game-preload.js soShell.session) ----------
  // A fresh one (refreshed if it ends within 5 minutes); null when there is none or it cannot be renewed (the game then
  // shows its own sign-in). A remembered session that could not be checked at start (offline) is tried again here.
  async sessionForGame() {
    if (this.status === 'skipped') return null;
    if (!this.session && this.status === 'offline' && this.saved) { await this.start(); }
    if (!this.session || this.status !== 'signed-in') return null;
    try { if (this.session.expires_at - Date.now() / 1000 < 300) await this._token(true); }
    catch (e) {
      if (e instanceof AuthError && (DEAD.has(e.code) || e.status === 400 || e.status === 401)) { await this.signOut({ server: false }); return null; }
      // offline now: hand over what there is; the game refreshes it itself when it can
    }
    return this.gameSession();
  }
  gameSession() {
    if (!this.session || this.status !== 'signed-in') return null;
    const s = this.session, p = this.profile || {};
    return { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at, user: { id: s.user.id, username: p.username || null, isAdmin: !!p.is_admin } };
  }
  // the game renewed the session (Supabase hands out a new refresh token each time and retires the old one), or signed out
  fromGame(s) {
    if (!this.session) return false;
    if (s === null) { this.signOut({ server: false }); return true; }
    if (!s || typeof s.access_token !== 'string' || typeof s.refresh_token !== 'string' || !s.user || s.user.id !== this.session.user.id) return false;
    if (s.access_token.length > 8192 || s.refresh_token.length > 1024) return false;
    this.session = { ...this.session, access_token: s.access_token, refresh_token: s.refresh_token, expires_at: Number(s.expires_at) || this.session.expires_at };
    this._persist();
    return true;
  }
}

// The page's forms as main.js lets them through IPC (launcher:auth): only these fields, strings length-capped, the two
// checkboxes as booleans. Every field a form sends must be listed here, or it reaches Account as missing: before 1.6.2
// inviteCode was not, so the code typed on "Create account" was dropped and every launcher sign-up was refused (EMPTY).
const FORM = { password: 200, password2: 200, username: 32, email: 254, birthDate: 10, gender: 8, inviteCode: 16, code: 12, provider: 10, acceptTerms: 0, remember: 0 };
function cleanForm(f) {
  const o = {};
  if (!f || typeof f !== 'object') return o;
  for (const [k, max] of Object.entries(FORM)) {
    const v = f[k];
    if (max === 0) { if (v === true || v === false) o[k] = v; }
    else if (typeof v === 'string') o[k] = v.slice(0, max);
  }
  return o;
}

module.exports = { Account, DEAD, FIELD, FORM, cleanForm };
