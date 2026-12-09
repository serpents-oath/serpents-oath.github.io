// A fake Supabase for the launcher's account tests: the parts of Auth (GoTrue) and of the account functions
// (server/supabase/migrations/20261109160000_account_profile.sql) the launcher calls, in memory, over real HTTP.
// The rules are the real ones (app/ui/rules.js, which mirrors the server's); refresh tokens rotate (an old one is refused,
// as Supabase does), PKCE is checked, and /authorize stands in for Google / Facebook (it "signs in" a fixed account and
// redirects to the launcher's loopback address at once).
//   const fa = await new FakeAuth({ termsVersion: '2026-10-30' }).start(); ... fa.url ... await fa.stop();
import http from 'node:http';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const R = require(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'app', 'ui', 'rules.js'));
const rid = () => crypto.randomBytes(12).toString('hex');

export class FakeAuth {
  // confirmEmail: the project's "Confirm email" (sign-up gives no session; the "Confirm signup" mail carries a code, codeLength
  // digits, valid otpTtl seconds; /resend sends a new one, not twice within resendEvery seconds, and the older code dies)
  constructor({ termsVersion = '2026-10-30', confirmEmail = false, accessTtl = 3600, codeLength = 6, otpTtl = 3600, resendEvery = 0, invites = true, today = () => new Date() } = {}) {
    Object.assign(this, { termsVersion, confirmEmail, accessTtl, codeLength, otpTtl, resendEvery, invites, today });
    this.codes = new Map(); // invitation codes (20261116120000_invite_codes.sql): code -> id of the account that used it (null = free)
    this.users = new Map(); this.refresh = new Map(); this.access = new Map(); this.flows = new Map(); this.recoveries = new Map();
    this.log = []; this.down = false; this.mail = []; this.reports = []; this.attests = []; this.hercules = 'ok';
    this.oauthIdentity = { google: { email: 'g.player@gmail.com', name: 'G Player' }, facebook: { email: 'f.player@example.com', name: 'F Player' } };
  }
  async start(port = 0) { // (0: any free port)
    this.server = http.createServer((q, s) => this.handle(q, s).catch((e) => { s.writeHead(500); s.end(JSON.stringify({ msg: String(e) })); }));
    await new Promise((r, j) => { this.server.once('error', j); this.server.listen(port, '127.0.0.1', r); });
    this.url = `http://127.0.0.1:${this.server.address().port}`;
    return this;
  }
  stop() { return new Promise((r) => { this.server.closeAllConnections?.(); this.server.close(() => r()); }); }

  // a ready-made account (tests): { username, email, password, birth_date, gender, terms_version, provider }
  addUser(u) {
    const id = crypto.randomUUID();
    const profile = u.username ? { username: u.username, username_norm: u.username.toLowerCase(), birth_date: u.birth_date ?? null, gender: u.gender ?? null, terms_version: u.terms_version ?? null, terms_accepted_at: u.terms_version ? new Date().toISOString() : null, is_admin: false } : null;
    const user = { id, email: u.email, password: u.password ?? null, provider: u.provider || 'email', profile };
    this.users.set(id, user);
    return user;
  }
  // a new invitation code (one use); invites=false is the project with registration open (invite_config.required = false)
  newCode() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c = ''; for (let i = 0; i < 8; i++) c += a[crypto.randomInt(a.length)]; this.codes.set(c, null); return c; }
  // the server's invite_use: INVITE_REQUIRED / INVITE_INVALID, else the code is used up
  useCode(raw, uid) {
    const c = String(raw ?? '').trim().toUpperCase();
    if (!c) return 'INVITE_REQUIRED';
    if (!/^[A-Z0-9]{8}$/.test(c) || this.codes.get(c) !== null) return 'INVITE_INVALID';
    this.codes.set(c, uid); return null;
  }
  invited(u) { return !this.invites || u.invited !== false; }
  // the "Confirm signup" mail: a fresh code ({{ .Token }}), the older one void
  mailConfirm(usr) {
    const code = String(crypto.randomInt(10 ** (this.codeLength - 1), 10 ** this.codeLength));
    usr.confirmCode = code; usr.confirmSentAt = Date.now();
    this.mail.push({ to: usr.email, kind: 'confirm', code });
    return code;
  }
  lastCode(email) { const m = this.mail.filter((x) => x.kind === 'confirm' && x.to.toLowerCase() === String(email).toLowerCase()).pop(); return m ? m.code : null; }
  byEmail(e) { for (const u of this.users.values()) if (u.email && u.email.toLowerCase() === String(e).toLowerCase()) return u; return null; }
  byName(n) { for (const u of this.users.values()) if (u.profile && u.profile.username_norm === String(n).normalize('NFKC').toLowerCase()) return u; return null; }
  problem(p) {
    if (!p) return 'NO_PROFILE';
    const b = R.birthProblem(p.birth_date, this.today());
    if (b) return b === 'TOO_YOUNG' ? 'TOO_YOUNG' : 'BIRTH_DATE_INVALID';
    if (!R.GENDERS.includes(p.gender)) return 'GENDER_INVALID';
    if (!p.terms_version) return 'TERMS_REQUIRED';
    if (p.terms_version !== this.termsVersion) return 'TERMS_OUTDATED';
    return null;
  }
  // 20261230110000_auto_username.sql: a free generated public name (Player + 4 digits), and when the name may next be changed
  newName() { for (;;) { const c = 'Player' + crypto.randomInt(1000, 10000); if (!this.byName(c)) return c; } }
  nextChange(p) { const at = p.username_changed_at ? p.username_changed_at + 90 * 86400e3 : 0; return at > this.now() ? new Date(at).toISOString() : null; }
  now() { return Date.now() + (this.clockSkew || 0); } // (clockSkew: the tests move the server's clock forward)
  status(u) {
    const p = u.profile, inv = this.invited(u);
    if (!p) return { has_profile: false, ready: false, problem: inv ? 'NO_PROFILE' : 'INVITE_REQUIRED', needs_invite: !inv, terms_current: this.termsVersion, min_age: 13 };
    const pr = inv ? this.problem(p) : 'INVITE_REQUIRED';
    return { has_profile: true, username: p.username, is_admin: p.is_admin, birth_date: p.birth_date, gender: p.gender, terms_version: p.terms_version, terms_accepted_at: p.terms_accepted_at, problem: pr, ready: !pr, needs_invite: !inv, terms_current: this.termsVersion, min_age: 13, username_next_change: this.nextChange(p) };
  }
  session(u) {
    const at = 'at_' + rid(), rt = 'rt_' + rid();
    this.access.set(at, { id: u.id, exp: Math.floor(Date.now() / 1000) + this.accessTtl });
    this.refresh.set(rt, u.id);
    return { access_token: at, refresh_token: rt, token_type: 'bearer', expires_in: this.accessTtl, expires_at: Math.floor(Date.now() / 1000) + this.accessTtl, user: { id: u.id, email: u.email, app_metadata: { provider: u.provider } } };
  }
  who(req) {
    const t = String(req.headers.authorization || '').replace(/^Bearer /, '');
    const a = this.access.get(t);
    return a && a.exp > Date.now() / 1000 ? this.users.get(a.id) : null;
  }

  async handle(req, res) {
    const u = new URL(req.url, this.url);
    const body = await new Promise((r) => { let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => r(b)); });
    let j = {}; try { j = body ? JSON.parse(body) : {}; } catch { j = {}; }
    this.log.push({ method: req.method, path: u.pathname, query: Object.fromEntries(u.searchParams), body: j });
    const send = (status, data, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(data === undefined ? '' : JSON.stringify(data)); };
    const p0001 = (msg) => send(400, { code: 'P0001', message: msg });
    if (this.down) { req.socket.destroy(); return; }
    if (req.headers.apikey !== 'test-publishable-key' && u.pathname !== '/auth/v1/authorize') return send(401, { message: 'Invalid API key' }); // (a browser opens /authorize: no key)
    const P = u.pathname;

    if (P === '/auth/v1/token') {
      const g = u.searchParams.get('grant_type');
      if (g === 'password') {
        const usr = this.byEmail(j.email);
        if (!usr || !usr.password || usr.password !== j.password) return send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
        if (usr.unconfirmed) return send(400, { error_code: 'email_not_confirmed', msg: 'Email not confirmed' });
        return send(200, this.session(usr));
      }
      if (g === 'refresh_token') {
        const id = this.refresh.get(j.refresh_token);
        if (!id) return send(400, { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' });
        this.refresh.delete(j.refresh_token); // rotation: the old one is spent
        return send(200, this.session(this.users.get(id)));
      }
      if (g === 'pkce') {
        const f = this.flows.get(j.auth_code);
        if (!f) return send(404, { error_code: 'flow_state_not_found', msg: 'invalid flow state' });
        this.flows.delete(j.auth_code);
        if (crypto.createHash('sha256').update(String(j.code_verifier || '')).digest('base64url') !== f.challenge) return send(400, { error_code: 'bad_code_verifier', msg: 'code challenge does not match' });
        return send(200, this.session(this.users.get(f.userId)));
      }
      return send(400, { error_code: 'validation_failed', msg: 'bad grant' });
    }
    if (P === '/auth/v1/signup') {
      if (this.byEmail(j.email)) return send(422, { error_code: 'user_already_exists', msg: 'User already registered' });
      if (R.emailProblem(j.email)) return send(400, { error_code: 'email_address_invalid', msg: 'Email address is invalid' });
      const d = { ...(j.data || {}) };
      // the sign-up trigger (the invitation gate first: GoTrue shows only "Database error saving new user"): every detail checked; a refusal is GoTrue's 500 "Database error saving new user"
      const auto = String(d.username ?? '').trim() === ''; // (no username: the server makes the public name)
      if (auto) d.username = this.newName();
      const bad = R.usernameProblem(d.username) || this.byName(d.username) || this.problem({ birth_date: d.birth_date, gender: d.gender, terms_version: d.terms_version });
      if (bad) return send(500, { msg: 'Database error saving new user' });
      if (this.invites && this.useCode(d.invite_code, null)) return send(500, { msg: 'Database error saving new user' }); // (a code is used up only by a sign-up that works)
      const usr = this.addUser({ username: R.usernameProblem(d.username) ? null : String(d.username).normalize('NFKC'), email: j.email, password: j.password, birth_date: d.birth_date, gender: d.gender, terms_version: d.terms_version });
      if (this.invites) this.codes.set(String(d.invite_code).trim().toUpperCase(), usr.id);
      if (this.confirmEmail) { usr.unconfirmed = true; this.mailConfirm(usr); return send(200, { id: usr.id, email: usr.email }); }
      return send(200, this.session(usr));
    }
    if (P === '/auth/v1/logout') { const t = String(req.headers.authorization || '').replace(/^Bearer /, ''); const a = this.access.get(t); if (a) for (const [k, v] of this.refresh) if (v === a.id) this.refresh.delete(k); return send(204); }
    if (P === '/auth/v1/user' && req.method === 'GET') { const w = this.who(req); return w ? send(200, { id: w.id, email: w.email }) : send(401, { error_code: 'bad_jwt', msg: 'invalid JWT' }); }
    if (P === '/auth/v1/user' && req.method === 'PUT') {
      const w = this.who(req); if (!w) return send(401, { error_code: 'bad_jwt', msg: 'invalid JWT' });
      if (j.password === w.password) return send(422, { error_code: 'same_password', msg: 'same password' });
      w.password = j.password; return send(200, { id: w.id, email: w.email });
    }
    if (P === '/auth/v1/recover') {
      const usr = this.byEmail(j.email);
      const code = String(100000 + crypto.randomInt(900000));
      const rec = { email: j.email, code, redirect: u.searchParams.get('redirect_to'), challenge: j.code_challenge || null, userId: usr?.id || null };
      if (rec.redirect && rec.challenge && usr) { // the mail's link: Supabase verifies it, then sends the browser to redirect_to?code=
        const fc = crypto.randomUUID(); this.flows.set(fc, { userId: usr.id, challenge: rec.challenge });
        const to = new URL(rec.redirect); to.searchParams.set('code', fc); rec.link = to.href;
      }
      this.recoveries.set(String(j.email).toLowerCase(), rec);
      this.mail.push({ to: j.email, kind: 'recovery', code, link: !!rec.redirect });
      return send(200, {});
    }
    if (P === '/auth/v1/verify' && (j.type === 'signup' || j.type === 'email')) {
      const usr = this.byEmail(j.email);
      const bad = () => send(403, { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
      if (!usr || !usr.unconfirmed || !usr.confirmCode || usr.confirmCode !== String(j.token)) return bad();
      if (Date.now() - usr.confirmSentAt > this.otpTtl * 1000) return bad();
      usr.unconfirmed = false; usr.confirmCode = null;
      return send(200, this.session(usr));
    }
    if (P === '/auth/v1/verify') {
      const rec = this.recoveries.get(String(j.email).toLowerCase());
      if (j.type !== 'recovery' || !rec || !rec.userId || rec.code !== String(j.token)) return send(403, { error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
      this.recoveries.delete(String(j.email).toLowerCase());
      return send(200, this.session(this.users.get(rec.userId)));
    }
    if (P === '/auth/v1/resend') {
      if (j.type !== 'signup') return send(400, { error_code: 'validation_failed', msg: 'bad type' });
      const usr = this.byEmail(j.email);
      if (!usr || !usr.unconfirmed) return send(200, {}); // (says nothing about the address)
      const left = Math.ceil(this.resendEvery - (Date.now() - usr.confirmSentAt) / 1000);
      if (left > 0) return send(429, { code: 429, error_code: 'over_email_send_rate_limit', msg: `For security purposes, you can only request this after ${left} seconds.` });
      this.mailConfirm(usr);
      return send(200, {});
    }
    if (P === '/auth/v1/authorize') {
      const provider = u.searchParams.get('provider'), redirect = u.searchParams.get('redirect_to'), challenge = u.searchParams.get('code_challenge');
      if (!this.oauthIdentity[provider]) return send(400, { error_code: 'validation_failed', msg: 'Unsupported provider: provider is not enabled' });
      const idn = this.oauthIdentity[provider];
      let usr = this.byEmail(idn.email);
      if (!usr) { usr = this.addUser({ email: idn.email, provider }); usr.invited = false; } // (not ready until redeem_invite) no profile: the trigger leaves OAuth accounts to complete_profile
      const code = crypto.randomUUID();
      this.flows.set(code, { userId: usr.id, challenge });
      const to = new URL(redirect); to.searchParams.set('code', code);
      res.writeHead(302, { location: to.href }); return res.end();
    }

    // ---- the account functions (PostgREST /rpc)
    const fn = P.startsWith('/rest/v1/rpc/') ? P.slice(13) : null;
    // (legalInvite: undefined = a server before 20261230100000_invite_optional.sql, which does not say; else what it says)
    if (fn === 'legal_info') return send(200, { terms_version: this.termsVersion, min_age: 13, ...(this.legalInvite === undefined ? {} : { invite_required: this.legalInvite }) });
    if (fn === 'username_status') { const pr = R.usernameProblem(j.p_username); return send(200, pr ? 'INVALID:' + pr : this.byName(j.p_username) ? 'TAKEN' : 'AVAILABLE'); }
    // 20270104100000_email_registered.sql (Roy 09.12: the email first). emailLookup: 'ok' (the default), 'absent' (an older
    // database: PostgREST's 404 PGRST202) or 'limited' (its rate limit: P0001 RATE_LIMITED)
    if (fn === 'email_registered') {
      if (this.emailLookup === 'absent') return send(404, { code: 'PGRST202', message: 'Could not find the function public.email_registered(p_email) in the schema cache' });
      if (this.emailLookup === 'limited') return p0001('RATE_LIMITED');
      const e = String(j.p_email ?? '').trim();
      return send(200, !!e && e.includes('@') && !!this.byEmail(e));
    }
    if (fn === 'login_email') { const usr = this.byName(j.p_username); return send(200, usr && usr.password && usr.password === j.p_password ? usr.email : null); }
    if (fn === 'account_status') { const w = this.who(req); return w ? send(200, this.status(w)) : send(401, { code: 'PGRST301', message: 'JWT expired' }); }
    if (fn === 'redeem_invite') {
      const w = this.who(req); if (!w) return send(401, { code: 'PGRST301', message: 'JWT expired' });
      this.redeems = (this.redeems || []).concat(j.p_code);
      if (this.invited(w)) return send(200, this.status(w));
      const e = this.useCode(j.p_code, w.id); if (e) return p0001(e);
      w.invited = true; return send(200, this.status(w));
    }
    if (fn === 'complete_profile') {
      const w = this.who(req); if (!w) return send(401, { code: 'PGRST301', message: 'JWT expired' });
      const pr = this.problem({ birth_date: j.p_birth_date, gender: j.p_gender, terms_version: j.p_terms_version });
      if (pr) return p0001(pr);
      if (w.profile) {
        if (w.profile.birth_date && w.profile.birth_date !== j.p_birth_date) return p0001('BIRTH_DATE_LOCKED');
        Object.assign(w.profile, { birth_date: j.p_birth_date, gender: j.p_gender, terms_version: j.p_terms_version, terms_accepted_at: new Date().toISOString() });
      } else {
        const un = String(j.p_username ?? '').trim() === '' ? this.newName() : j.p_username; // (no username: the server makes the public name)
        const up = R.usernameProblem(un); if (up) return p0001('USERNAME_INVALID:' + up);
        if (this.byName(un)) return p0001('USERNAME_TAKEN');
        w.profile = { username: un, username_norm: un.toLowerCase(), birth_date: j.p_birth_date, gender: j.p_gender, terms_version: j.p_terms_version, terms_accepted_at: new Date().toISOString(), is_admin: false };
      }
      return send(200, this.status(w));
    }
    if (fn === 'change_username') { // 20261230110000_auto_username.sql: at once the first time, then once in 90 days
      const w = this.who(req); if (!w) return send(401, { code: 'PGRST301', message: 'JWT expired' });
      if (!w.profile) return p0001('NO_PROFILE');
      if (this.nextChange(w.profile)) return p0001('USERNAME_CHANGE_WAIT');
      const name = String(j.p_username ?? '').trim().normalize('NFKC'), up = R.usernameProblem(name);
      if (up) return p0001('USERNAME_INVALID:' + up);
      if (name === w.profile.username) return p0001('USERNAME_SAME');
      const other = this.byName(name); if (other && other !== w) return p0001('USERNAME_TAKEN');
      Object.assign(w.profile, { username: name, username_norm: name.toLowerCase(), username_changed_at: this.now() });
      return send(200, this.status(w));
    }
    // ---- HERCULES Anti-Cheat (server/supabase/migrations/20261110200000_hercules.sql) and ac_client_report (..._anticheat.sql):
    // recorded for the tests. hercules: 'ok' (the default), 'absent' (the migration not applied: PostgREST's 404 PGRST202)
    // or { min_version } (the server asks for a newer HERCULES)
    if (fn === 'ac_client_report') { const w = this.who(req); if (!w) return send(401, { code: 'PGRST301', message: 'JWT expired' }); this.reports.push({ user: w.id, kind: j.p_kind, detail: j.p_detail }); return send(200, null); }
    if (fn === 'hercules_attest') {
      if (this.hercules === 'absent') return send(404, { code: 'PGRST202', message: 'Could not find the function public.hercules_attest(p_info) in the schema cache' });
      const w = this.who(req); if (!w) return send(401, { code: 'PGRST301', message: 'JWT expired' });
      this.attests.push({ user: w.id, info: j.p_info });
      const min = (this.hercules && this.hercules.min_version) || '1.0.0';
      return send(200, { ok: true, min_version: min, server_time: new Date().toISOString() });
    }
    return send(404, { message: 'not here: ' + P });
  }
}
