'use strict';
// The player's account in the launcher (Roy 30.10): sign in, register, Google / Facebook, "finish your account",
// forgot password, remember me, log out, and the session handed to the game for BETA ONLINE.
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
  USERNAME_TAKEN: 'username', USERNAME_INVALID: 'username', EMAIL_TAKEN: 'email', EMAIL_INVALID: 'email',
  TOO_YOUNG: 'birthDate', BIRTH_DATE_INVALID: 'birthDate', BIRTH_DATE_LOCKED: 'birthDate', GENDER_INVALID: 'gender',
  TERMS_REQUIRED: 'acceptTerms', TERMS_OUTDATED: 'acceptTerms', BAD_CREDENTIALS: 'password', PASSWORD_WEAK: 'password',
  SAME_PASSWORD: 'password', CODE_INVALID: 'code',
};
const fail = (e) => {
  const code = e instanceof AuthError || (e && typeof e.code === 'string') ? String(e.code) : 'ERROR';
  const base = code.split(':')[0];
  return { ok: false, error: base, rule: code.includes(':') ? code.split(':')[1] : undefined, fields: FIELD[base] ? { [FIELD[base]]: code.includes(':') ? code.split(':')[1] : base } : undefined };
};
const nfkc = (s) => String(s == null ? '' : s).trim().normalize('NFKC');

class Account extends EventEmitter {
  constructor({ auth, vault, openUrl, legal, loopback = startLoopback, today = () => new Date(), loopTexts = () => ({}), log = () => {} }) {
    super();
    Object.assign(this, { auth, vault, openUrl, legal, loopback, today, loopTexts, log });
    this.session = null; this.profile = null; this.remember = false; this.saved = null;
    this.status = 'unknown'; // unknown | checking | signed-out | incomplete | signed-in | offline | confirm | skipped
    this.pending = null; // { kind: 'oauth' | 'recovery', close() }
    this.recovery = null; // { email, link: false | true, session }
    this.confirmEmail = null; this.notice = null; this.busy = null; this.refreshing = null;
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
        username: !p.has_profile, problem: p.problem || null,
        birthDate: p.birth_date || null, gender: p.gender || null, termsVersion: p.terms_version || null,
      } : null,
      terms: { version: this.legal.version, minAge: this.legal.minAge },
      oauth: this.pending && this.pending.kind === 'oauth' ? this.pending.provider : null,
      recovery: this.recovery ? { email: this.recovery.email, link: !!this.recovery.session } : null,
      confirmEmail: this.confirmEmail,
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
    this.session = session; this.remember = !!remember; this.saved = null; this.confirmEmail = null; this.notice = null;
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

  // ---------- sign in: username or email + password ----------
  signIn(f) {
    return this._run('signin', async () => {
      const fields = R.signInProblems(f || {});
      if (Object.keys(fields).length) return { ok: false, error: 'FORM', fields };
      const id = String(f.identifier).trim();
      let email = id;
      if (!R.looksLikeEmail(id)) {
        // a username: its address comes back only with the account's password (server: public.login_email)
        email = await this.auth.loginEmail(nfkc(id), f.password);
        if (!email) return { ok: false, error: 'BAD_CREDENTIALS', fields: { password: 'BAD_CREDENTIALS' } };
      }
      await this._adopt(await this.auth.signInPassword(email, f.password), f.remember === true);
      return { ok: true, status: this.status };
    });
  }

  // ---------- register ----------
  register(f) {
    return this._run('register', async () => {
      f = f || {};
      const fields = R.registerProblems(f, this.today());
      if (Object.keys(fields).length) return { ok: false, error: 'FORM', fields };
      const username = nfkc(f.username);
      const st = await this.auth.usernameStatus(username);
      if (st === 'TAKEN') return { ok: false, error: 'USERNAME_TAKEN', fields: { username: 'TAKEN' } };
      if (typeof st === 'string' && st.startsWith('INVALID:')) return { ok: false, error: 'USERNAME_INVALID', fields: { username: st.slice(8) } };
      const r = await this.auth.signUp({
        email: String(f.email).trim(), password: f.password,
        data: { username, birth_date: f.birthDate, gender: f.gender, terms_version: this.legal.version },
      });
      if (!r.session) { this._set({ status: 'confirm', confirmEmail: String(f.email).trim() }); return { ok: true, confirm: true }; }
      await this._adopt(r.session, f.remember === true);
      return { ok: true, status: this.status };
    });
  }
  // the project asks to confirm the address: back to sign in (with the address filled in), or send the mail again
  backFromConfirm() { this._set({ status: 'signed-out' }); }
  resendConfirm() { return this._run('resend', async () => { if (this.confirmEmail) await this.auth.resend(this.confirmEmail); return { ok: true }; }); }

  // ---------- Google / Facebook: the system browser, PKCE, a loopback redirect ----------
  oauth(provider, { remember = false } = {}) {
    if (provider !== 'google' && provider !== 'facebook') return Promise.resolve({ ok: false, error: 'PROVIDER_OFF' });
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

  // ---------- "finish your account": birth date, gender, username (OAuth), the terms ----------
  finish(f) {
    return this._run('finish', async () => {
      f = f || {};
      if (!this.session) return { ok: false, error: 'SIGNED_OUT' };
      const p = this.profile || {};
      const needUsername = !p.has_profile;
      // a stored birth date cannot change (the server says BIRTH_DATE_LOCKED): it is sent as it is
      const birthDate = p.birth_date || f.birthDate;
      const fields = R.finishProblems({ ...f, birthDate }, { needUsername }, this.today());
      if (Object.keys(fields).length) return { ok: false, error: 'FORM', fields };
      if (needUsername) {
        const st = await this.auth.usernameStatus(nfkc(f.username));
        if (st === 'TAKEN') return { ok: false, error: 'USERNAME_TAKEN', fields: { username: 'TAKEN' } };
      }
      const st = await this._call((t) => this.auth.completeProfile(t, { username: needUsername ? nfkc(f.username) : null, birthDate, gender: f.gender, termsVersion: this.legal.version }));
      this.profile = st || {};
      this._persist();
      this._set({ status: this.profile.ready ? 'signed-in' : 'incomplete' });
      return { ok: !!this.profile.ready, status: this.status, error: this.profile.ready ? undefined : this.profile.problem };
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
      const s = viaLink ? this.recovery.session : await this.auth.verifyRecovery(this.recovery.email, String(f.code).trim());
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
    this.session = null; this.profile = null; this.saved = null; this.remember = false; this.recovery = null;
    this._set({ status: 'signed-out', notice: 'SIGNED_OUT' });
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

module.exports = { Account, DEAD, FIELD };
