// BETA ONLINE: the game's link to its Supabase project (accounts now; characters and the rest in later phases).
// Plain fetch against Supabase's two HTTP APIs, no library:
//   Auth  <url>/auth/v1/signup, /token?grant_type=password|refresh_token, /logout
//   REST  <url>/rest/v1/<table>?... (reads, row level security decides what comes back) and /rest/v1/rpc/<function>
// Why not supabase-js: the game has no bundler, these few calls are all Phase B needs, and a vendored 100+ KB build
// would be one more thing to pin and update. Realtime (chat, presence) speaks a websocket protocol; that phase can
// vendor the official browser build then (see server/README.md).
// The session (access + refresh token) is kept in localStorage 'so-online-session': the launcher loads the game from
// file://, where there are no cookies to use. Usernames become a synthetic sign-in address (names.js usernameEmail),
// which is never shown to the player.
// From the launcher (Roy 30.10: "the login to the account already at the launcher stage ... then we skip that part when you
// press BETA ONLINE"): the launcher hands its signed-in session to the game window (window.soShell.session, launcher/app/
// game-preload.js). The game then starts from it and keeps it in memory only (never in localStorage); every renewed token
// goes back to the launcher (soShell.storeSession), which keeps the newest (Supabase retires a refresh token once used).
// Without the launcher (the browser), or when the launcher has none, the game's own sign-in is used as before.
// An account must be READY to play online (server: 20261109160000_account_profile.sql): its birth date (13 or older),
// gender and the current terms accepted. user.complete says so; js/home.js shows "finish your account" when it is not.
import { SUPABASE_URL, SUPABASE_KEY, EMAIL_DOMAIN } from './config.js';
import { usernameProblem, usernameEmail } from './names.js';
import { LEGAL } from './legal.js';

export const SESSION_KEY = 'so-online-session';
export const PASSWORD = { min: 8, max: 72 }; // 72: the most bcrypt (Supabase Auth's hash) reads

// one error type for everything the online code can fail with; .code is stable (messages.js turns it into text)
export class OnlineError extends Error {
  constructor(code, detail = '', status = 0) { super(code + (detail ? ': ' + detail : '')); this.code = code; this.detail = detail; this.status = status; }
}

// the account's details -> null when it may play online, else why not (the server's private.profile_problem)
export function profileProblem(p, today = new Date()) {
  if (!p) return 'NO_PROFILE';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(p.birth_date || ''));
  if (!m) return 'BIRTH_DATE_INVALID';
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  const age = today.getFullYear() - y - ((today.getMonth() + 1 < mo || (today.getMonth() + 1 === mo && today.getDate() < d)) ? 1 : 0);
  if (age < LEGAL.minAge) return 'TOO_YOUNG';
  if (!['male', 'female', 'other'].includes(p.gender)) return 'GENDER_INVALID';
  if (!p.terms_version) return 'TERMS_REQUIRED';
  if (p.terms_version !== LEGAL.version) return 'TERMS_OUTDATED';
  return null;
}

// the invitation code: 8 letters and digits (A-Z, 2-9), typed in any case, spaces ignored
export const INVITE_LENGTH = 8;
export const cleanInvite = (raw) => String(raw ?? '').replace(/[\s\u00a0-]/g, '').toUpperCase();
const INVITE_RE = /^[A-Z2-9]{8}$/;

export function createClient({ url = SUPABASE_URL, key = SUPABASE_KEY, emailDomain = EMAIL_DOMAIN, storage = globalThis.localStorage, fetchImpl = (...a) => globalThis.fetch(...a), timeoutMs = 15000, shell = globalThis.soShell } = {}) {
  const base = String(url || '').replace(/\/+$/, '');
  const configured = () => /^https?:\/\/[^/]+/.test(base) && !!key && !/YOUR-/.test(base + key);
  // the launcher's session (BETA ONLINE from the launcher): kept in memory, renewed tokens sent back to the launcher
  const handed = shell?.session && typeof shell.session.access_token === 'string' && typeof shell.session.refresh_token === 'string' ? shell.session : null;
  if (handed) { try { storage?.removeItem(SESSION_KEY); } catch { /* */ } } // (no copy of the launcher's token in localStorage: keep() sends it back instead)
  let session = handed ? { access_token: handed.access_token, refresh_token: handed.refresh_token, expires_at: handed.expires_at || 0, user: { id: handed.user?.id, username: handed.user?.username ?? null, isAdmin: !!handed.user?.isAdmin } } : load(), refreshing = null;
  let fromLauncher = !!handed;

  function load() { try { const s = JSON.parse(storage?.getItem(SESSION_KEY) || 'null'); return s && s.access_token && s.refresh_token ? s : null; } catch { return null; } }
  function keep(s) {
    session = s;
    if (fromLauncher) {
      try { shell?.storeSession?.(s ? { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at, user: { id: s.user?.id } } : null); } catch { /* an older launcher */ }
      if (!s) fromLauncher = false; // signed out: a new sign-in here is the game's own (kept as before)
      return;
    }
    try { if (s) storage?.setItem(SESSION_KEY, JSON.stringify(s)); else storage?.removeItem(SESSION_KEY); } catch { /* storage full or blocked: the session lives for this page */ }
  }

  async function call(path, { method = 'POST', body, token, headers = {}, keepalive = false } = {}) {
    if (!configured()) throw new OnlineError('NOT_CONFIGURED');
    const h = { apikey: key, 'content-type': 'application/json', ...headers };
    // a signed-in call carries the player's token; a legacy anon key is itself a JWT and goes along too
    // (a new "sb_publishable_" key must not: the gateway adds the anon role for it)
    const bearer = token || (/^eyJ/.test(key) ? key : null);
    if (bearer) h.authorization = 'Bearer ' + bearer;
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl && setTimeout(() => ctl.abort(), timeoutMs);
    let res;
    try { res = await fetchImpl(base + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl?.signal, ...(keepalive ? { keepalive: true } : {}) }); }
    catch (e) { throw new OnlineError(e?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK', String(e?.message || e)); }
    finally { if (timer) clearTimeout(timer); }
    const text = await res.text().catch(() => '');
    let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (res.ok) return data;
    throw toError(res.status, data);
  }

  // Supabase's answers -> stable codes
  function toError(status, d) {
    const o = d && typeof d === 'object' ? d : {};
    const code = o.error_code || o.error || '', msg = String(o.msg || o.message || o.error_description || (typeof d === 'string' ? d : '') || '');
    if (o.code === 'P0001' && /^[A-Z_]+(:[A-Z_]+)?$/.test(msg)) return new OnlineError(msg, '', status); // our functions' codes
    if (status === 401 && /api key/i.test(msg)) return new OnlineError('BAD_KEY', msg, status);
    if (code === 'invalid_credentials' || code === 'invalid_grant' && /credentials/i.test(msg)) return new OnlineError('BAD_CREDENTIALS', msg, status);
    if (code === 'user_already_exists' || code === 'email_exists' || /already registered/i.test(msg)) return new OnlineError('USERNAME_TAKEN', msg, status);
    if (code === 'weak_password') return new OnlineError('PASSWORD_WEAK', msg, status);
    if (code === 'email_not_confirmed') return new OnlineError('EMAIL_CONFIRM_ON', msg, status);
    if (code === 'email_address_invalid' || code === 'validation_failed' && /email/i.test(msg)) return new OnlineError('ACCOUNT_ADDRESS_REJECTED', msg, status);
    if (code === 'signup_disabled' || code === 'email_provider_disabled') return new OnlineError('SIGNUP_CLOSED', msg, status);
    if (code === 'refresh_token_not_found' || code === 'refresh_token_already_used' || code === 'session_not_found' || code === 'session_expired' || o.code === 'PGRST301' || o.code === 'PGRST303') return new OnlineError('SESSION_EXPIRED', msg, status);
    if (status === 429 || /rate limit/i.test(code + msg)) return new OnlineError('RATE_LIMITED', msg, status);
    if (status === 500 && /saving new user/i.test(msg)) return new OnlineError('SIGNUP_REJECTED', msg, status); // the sign-up trigger said no
    if (o.code === '42501' || status === 403) return new OnlineError('FORBIDDEN', msg, status);
    if (status >= 500) return new OnlineError('SERVICE', msg, status);
    return new OnlineError('UNEXPECTED', `${status} ${code} ${msg}`.trim(), status);
  }

  const toSession = (d, username) => ({
    access_token: d.access_token, refresh_token: d.refresh_token,
    expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600),
    user: { id: d.user?.id, username: username ?? session?.user?.username ?? null, isAdmin: session?.user?.isAdmin ?? false, complete: session?.user?.complete, problem: session?.user?.problem, needUsername: session?.user?.needUsername, needInvite: session?.user?.needInvite, birthDate: session?.user?.birthDate },
  });

  // a fresh access token (refreshed a minute before it runs out; one refresh at a time)
  async function token() {
    if (!session) throw new OnlineError('SIGNED_OUT');
    if (session.expires_at - Date.now() / 1000 > 60) return session.access_token;
    refreshing ||= (async () => {
      try {
        const d = await call('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: session.refresh_token } });
        keep(toSession(d));
      } catch (e) {
        if (e.code === 'SESSION_EXPIRED' || e.code === 'BAD_CREDENTIALS' || e.status === 400 || e.status === 401) keep(null);
        if (!session) throw new OnlineError('SESSION_EXPIRED', e.detail);
        throw e;
      } finally { refreshing = null; }
    })();
    await refreshing;
    return session.access_token;
  }

  // a REST call as the signed-in player; an expired token is refreshed and the call tried once more
  async function authed(path, opts = {}) {
    try { return await call(path, { ...opts, token: await token() }); }
    catch (e) {
      if (e.code !== 'SESSION_EXPIRED' || !session) throw e;
      session.expires_at = 0; // the server says the token is no longer good: refresh now
      return call(path, { ...opts, token: await token() });
    }
  }

  // the account's profile; user.complete false = "finish your account" first (an account made with Google / Facebook has
  // no profile until then: needUsername)
  async function loadProfile() {
    const rows = await authed(`/rest/v1/profiles?select=username,is_admin,birth_date,gender,terms_version&id=eq.${encodeURIComponent(session.user.id)}`, { method: 'GET' });
    const p = Array.isArray(rows) ? rows[0] : null;
    const problem = profileProblem(p);
    // no profile yet = a Google / Facebook account: it may still need its invitation (account_status.needs_invite)
    let needInvite = false;
    if (!p) { try { needInvite = (await authed('/rest/v1/rpc/account_status', { body: {} }))?.needs_invite === true; } catch { /* the server before the invitations: none needed */ } }
    keep({ ...session, user: { ...session.user, needInvite, username: p?.username ?? null, isAdmin: !!p?.is_admin, complete: !problem, problem, needUsername: !p, birthDate: p?.birth_date || null, gender: p?.gender || null } });
    return session.user;
  }

  function checkCredentials(username, password) {
    const u = String(username ?? '').trim(), bad = usernameProblem(u);
    if (bad) throw new OnlineError('USERNAME_INVALID:' + bad);
    if (!password) throw new OnlineError('PASSWORD_EMPTY');
    return u;
  }

  // 'AVAILABLE' | 'TAKEN' | 'INVALID:<rule>' (the server's answer)
  const usernameStatus = (username) => call('/rest/v1/rpc/username_status', { body: { p_username: String(username ?? '').trim() } });

  return {
    configured,
    get user() { return session?.user || null; },
    signedIn: () => !!session,

    usernameStatus,

    // Roy 20.11 (the codes are off for now): does sign-up need an invitation code? false only when the server says so
    // (legal_info.invite_required === false, 20261230100000_invite_optional.sql); a server that does not say, says true,
    // or cannot be reached: true, the code is asked for as before
    async inviteRequired() {
      try { return (await call('/rest/v1/rpc/legal_info', { body: {} }))?.invite_required !== false; } catch { return true; }
    },

    // inviteCode: BETA, no account without one (20261116120000_invite_codes.sql); the server upper-cases and trims it
    async register(username, password, inviteCode) {
      const invite = cleanInvite(inviteCode);
      const u = checkCredentials(username, password);
      if ([...password].length < PASSWORD.min) throw new OnlineError('PASSWORD_SHORT');
      if (new TextEncoder().encode(password).length > PASSWORD.max) throw new OnlineError('PASSWORD_LONG');
      if (invite && !INVITE_RE.test(invite)) throw new OnlineError('INVITE_INVALID');
      // (the game's form always asks for a code; with none here the server decides: INVITE_REQUIRED while sign-up needs one)
      const st = await usernameStatus(u);
      if (st === 'TAKEN') throw new OnlineError('USERNAME_TAKEN');
      if (typeof st === 'string' && st.startsWith('INVALID:')) throw new OnlineError('USERNAME_INVALID:' + st.slice(8));
      const d = await call('/auth/v1/signup', { body: { email: usernameEmail(u, emailDomain), password, data: { username: u.normalize('NFKC'), ...(invite ? { invite_code: invite } : {}) } } });
      if (!d?.access_token) throw new OnlineError('EMAIL_CONFIRM_ON'); // the project still asks for email confirmation
      keep(toSession(d, u.normalize('NFKC')));
      return loadProfile();
    },

    async signIn(username, password) {
      const u = checkCredentials(username, password);
      let d;
      try { d = await call('/auth/v1/token?grant_type=password', { body: { email: usernameEmail(u, emailDomain), password } }); }
      catch (e) {
        // an account made in the launcher has a real address: the server gives it back only with the right password
        if (e.code !== 'BAD_CREDENTIALS') throw e;
        const addr = await call('/rest/v1/rpc/login_email', { body: { p_username: u, p_password: password } }).catch(() => null);
        if (typeof addr !== 'string' || !addr) throw e;
        d = await call('/auth/v1/token?grant_type=password', { body: { email: addr, password } });
      }
      keep(toSession(d, u.normalize('NFKC')));
      return loadProfile();
    },

    // signs out on the server too (its refresh token is revoked); the local session goes whatever the network says
    async signOut() {
      const s = session; keep(null);
      if (!s || !configured()) return;
      try { await call('/auth/v1/logout?scope=local', { token: s.access_token }); } catch { /* offline, or the token was already gone */ }
    },

    // at start: the stored session, refreshed when needed and checked with the server. null = signed out.
    // A network failure throws (and keeps the stored session, so the next start can try again).
    // (a session from the launcher whose refresh fails ends here too: null, and the game shows its own sign-in)
    async restore() {
      if (!session) return null;
      if (!configured()) return null;
      try { return await loadProfile(); }
      catch (e) { if (e.code === 'SESSION_EXPIRED' || e.code === 'NO_PROFILE' || e.code === 'SIGNED_OUT' || e.code === 'BAD_KEY') { keep(null); return null; } throw e; }
    },
    // signed in with the launcher's session (not the game's own sign-in)
    get fromLauncher() { return fromLauncher; },

    // "finish your account": birth date ('YYYY-MM-DD'), gender, the current terms; a username only for an account that has
    // none yet. The server checks everything again (complete_profile); errors: TOO_YOUNG, TERMS_REQUIRED, USERNAME_TAKEN...
    async completeProfile({ username = null, birthDate, gender, acceptTerms, inviteCode = null }) {
      if (acceptTerms !== true) throw new OnlineError('TERMS_REQUIRED');
      // (Roy 20.11: a username is no longer asked for; with none, the server makes the public name, 20261230110000_auto_username.sql)
      const wanted = session?.user?.needUsername ? String(username ?? '').trim() : '';
      if (wanted) { const bad = usernameProblem(wanted); if (bad) throw new OnlineError('USERNAME_INVALID:' + bad); }
      const problem = profileProblem({ birth_date: birthDate, gender, terms_version: LEGAL.version });
      if (problem) throw new OnlineError(problem);
      if (session?.user?.needInvite) { // Google / Facebook: the invitation first (INVITE_REQUIRED / INVITE_INVALID)
        const invite = cleanInvite(inviteCode);
        if (!invite) throw new OnlineError('INVITE_REQUIRED');
        if (!INVITE_RE.test(invite)) throw new OnlineError('INVITE_INVALID');
        await authed('/rest/v1/rpc/redeem_invite', { body: { p_code: invite } });
        keep({ ...session, user: { ...session.user, needInvite: false } });
      }
      await authed('/rest/v1/rpc/complete_profile', { body: { p_username: wanted ? wanted.normalize('NFKC') : null, p_birth_date: birthDate, p_gender: gender, p_terms_version: LEGAL.version } });
      return loadProfile();
    },

    // an account made with Google / Facebook has no invitation yet (account_status.needs_invite): the code is redeemed while
    // signed in. Errors: INVITE_REQUIRED, INVITE_INVALID (unknown or used).
    async redeemInvite(code) {
      const invite = cleanInvite(code);
      if (!invite) throw new OnlineError('INVITE_REQUIRED');
      if (!INVITE_RE.test(invite)) throw new OnlineError('INVITE_INVALID');
      await authed('/rest/v1/rpc/redeem_invite', { body: { p_code: invite } });
      return loadProfile();
    },

    // keepalive: the call may outlive the page (a save as the window closes; the browser caps such a body at 64 KB)
    rpc: (fn, args = {}, { keepalive = false } = {}) => authed('/rest/v1/rpc/' + fn, { body: args, keepalive }),
    // a function anyone may call, without the player's session (the anon role): the bug report from the campaign
    publicRpc: (fn, args = {}) => call('/rest/v1/rpc/' + fn, { body: args }),
    select: (pathAndQuery) => authed('/rest/v1/' + pathAndQuery, { method: 'GET' }),
    // a fresh access token (refreshed when it is about to run out), for the realtime socket (js/online/realtime.js)
    accessToken: () => token(),
    get url() { return base; }, get key() { return key; },
    // the GM unlock (the chat phase sends the typed code here); the server checks it and keeps the tries
    async adminUnlock(code) {
      const r = await authed('/rest/v1/rpc/admin_unlock', { body: { p_code: String(code ?? '') } });
      if (r?.ok && session) keep({ ...session, user: { ...session.user, isAdmin: true } });
      return r;
    },
  };
}

// the game's one client
export const online = createClient();
