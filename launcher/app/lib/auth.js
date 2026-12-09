'use strict';
// The launcher's link to Supabase Auth and the account functions (main process only; the page never sees a token).
// Plain HTTPS calls, as the game's js/online/client.js makes them:
//   Auth  <url>/auth/v1/token?grant_type=password|refresh_token|pkce, /signup, /logout, /user, /recover, /verify, /resend, /authorize
//   REST  <url>/rest/v1/rpc/<fn>  (email_registered, username_status, account_status, complete_profile, redeem_invite, legal_info)
// The key is the project's publishable key (public by design, sent as `apikey` only; a legacy anon JWT also as Bearer).
const crypto = require('crypto');

class AuthError extends Error {
  constructor(code, detail = '', status = 0) { super(code + (detail ? ': ' + detail : '')); this.code = code; this.detail = detail; this.status = status; }
}

// Supabase's answers -> the launcher's stable codes (i18n.js has a text for each: ae_<CODE>)
function toError(status, d) {
  const o = d && typeof d === 'object' ? d : {};
  const code = String(o.error_code || o.error || ''), msg = String(o.msg || o.message || o.error_description || (typeof d === 'string' ? d : '') || '');
  if (o.code === 'P0001' && /^[A-Z_]+(:[A-Z_]+)?$/.test(msg)) return new AuthError(msg, '', status); // our functions' codes
  if (status === 401 && /api key/i.test(msg)) return new AuthError('BAD_KEY', msg, status);
  if (code === 'invalid_credentials' || (code === 'invalid_grant' && /credentials/i.test(msg))) return new AuthError('BAD_CREDENTIALS', msg, status);
  if (code === 'email_not_confirmed') return new AuthError('EMAIL_NOT_CONFIRMED', msg, status);
  if (/INVITE_(REQUIRED|INVALID)/.test(msg)) return new AuthError(/INVITE_REQUIRED/.test(msg) ? 'INVITE_REQUIRED' : 'INVITE_INVALID', msg, status); // the sign-up gate, when GoTrue passes its words on
  if (code === 'user_already_exists' || code === 'email_exists' || /already registered/i.test(msg)) return new AuthError('EMAIL_TAKEN', msg, status);
  if (code === 'weak_password') return new AuthError('PASSWORD_WEAK', msg, status);
  if (code === 'email_address_invalid' || (code === 'validation_failed' && /email/i.test(msg))) return new AuthError('EMAIL_INVALID', msg, status);
  if (code === 'signup_disabled' || code === 'email_provider_disabled') return new AuthError('SIGNUP_CLOSED', msg, status);
  if (code === 'provider_disabled' || /provider is not enabled|unsupported provider/i.test(msg)) return new AuthError('PROVIDER_OFF', msg, status);
  if (code === 'otp_expired' || code === 'otp_disabled' || /token has expired or is invalid/i.test(msg)) return new AuthError('CODE_INVALID', msg, status);
  if (code === 'flow_state_not_found' || code === 'flow_state_expired' || code === 'bad_code_verifier') return new AuthError('OAUTH_EXPIRED', msg, status);
  if (code === 'same_password') return new AuthError('SAME_PASSWORD', msg, status);
  if (code === 'refresh_token_not_found' || code === 'refresh_token_already_used' || code === 'session_not_found' || code === 'session_expired' || code === 'bad_jwt' || o.code === 'PGRST301' || o.code === 'PGRST303') return new AuthError('SESSION_EXPIRED', msg, status);
  if (status === 429 || /rate limit/i.test(code + msg) || code === 'over_email_send_rate_limit') {
    // "For security purposes, you can only request this after 42 seconds." (a mail asked for again too soon)
    const e = new AuthError('RATE_LIMITED', msg, status);
    const m = /after (\d+) seconds?/i.exec(msg); if (m) e.wait = +m[1];
    return e;
  }
  if (status === 500 && /saving new user/i.test(msg)) return new AuthError('SIGNUP_REJECTED', msg, status); // the sign-up trigger said no
  if (o.code === '42501' || status === 403) return new AuthError('FORBIDDEN', msg, status);
  if (status >= 500) return new AuthError('SERVICE', msg, status);
  return new AuthError('UNEXPECTED', `${status} ${code} ${msg}`.trim(), status);
}

// PKCE (RFC 7636): a random verifier and its S256 challenge
function pkce() {
  const verifier = crypto.randomBytes(48).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

function createAuth({ url, key, fetch, timeoutMs = 20000 }) {
  const base = String(url || '').replace(/\/+$/, '');
  const configured = () => /^https?:\/\/[^/]+/.test(base) && !!key && !/YOUR-/.test(base + key);

  async function call(path, { method = 'POST', body, token, query } = {}) {
    if (!configured()) throw new AuthError('NOT_CONFIGURED');
    const h = { apikey: key, 'content-type': 'application/json', accept: 'application/json' };
    const bearer = token || (/^eyJ/.test(key) ? key : null);
    if (bearer) h.authorization = 'Bearer ' + bearer;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    let res;
    try { res = await fetch(base + path + (query ? '?' + new URLSearchParams(query) : ''), { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal }); }
    catch (e) { throw new AuthError(e && e.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK', String((e && e.message) || e)); }
    finally { clearTimeout(timer); }
    const text = await res.text().catch(() => '');
    let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (res.ok) return data;
    throw toError(res.status, data);
  }

  // a session in the launcher's shape (only main.js / account.js ever hold it)
  const toSession = (d) => {
    if (!d || !d.access_token || !d.refresh_token) throw new AuthError('UNEXPECTED', 'no session in the answer');
    return {
      access_token: d.access_token, refresh_token: d.refresh_token,
      expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600),
      user: { id: d.user && d.user.id, email: (d.user && d.user.email) || null, provider: (d.user && d.user.app_metadata && d.user.app_metadata.provider) || 'email' },
    };
  };
  const rpc = (fn, args = {}, token) => call('/rest/v1/rpc/' + fn, { body: args, token });

  return {
    configured, get url() { return base; },
    signInPassword: async (email, password) => toSession(await call('/auth/v1/token', { query: { grant_type: 'password' }, body: { email, password } })),
    refresh: async (refreshToken) => toSession(await call('/auth/v1/token', { query: { grant_type: 'refresh_token' }, body: { refresh_token: refreshToken } })),
    exchangeCode: async (authCode, verifier) => toSession(await call('/auth/v1/token', { query: { grant_type: 'pkce' }, body: { auth_code: authCode, code_verifier: verifier } })),
    // { session | null (the project asks to confirm the address first), user }
    async signUp({ email, password, data }) {
      const d = await call('/auth/v1/signup', { body: { email, password, data } });
      return { session: d && d.access_token ? toSession(d) : null, user: (d && (d.user || (d.id ? d : null))) || null };
    },
    logout: (token) => call('/auth/v1/logout', { query: { scope: 'local' }, token }),
    user: (token) => call('/auth/v1/user', { method: 'GET', token }),
    updatePassword: (token, password) => call('/auth/v1/user', { method: 'PUT', token, body: { password } }),
    // the reset mail: a link (to redirectTo, with ?code= for PKCE) and, when the template has {{ .Token }}, a code
    recover: (email, { redirectTo, challenge } = {}) => call('/auth/v1/recover', { query: redirectTo ? { redirect_to: redirectTo } : undefined, body: { email, ...(challenge ? { code_challenge: challenge, code_challenge_method: 's256' } : {}) } }),
    verifyRecovery: async (email, token) => toSession(await call('/auth/v1/verify', { body: { type: 'recovery', email, token } })),
    // the "Confirm signup" mail again (a new code; the older one stops working)
    resend: (email) => call('/auth/v1/resend', { body: { type: 'signup', email } }),
    // the code from the "Confirm signup" mail ({{ .Token }} in the template): confirms the address and starts the session
    verifySignup: async (email, token) => toSession(await call('/auth/v1/verify', { body: { type: 'signup', email, token } })),
    authorizeUrl: (provider, redirectTo, challenge) => `${base}/auth/v1/authorize?${new URLSearchParams({ provider, redirect_to: redirectTo, code_challenge: challenge, code_challenge_method: 's256' })}`,
    // "Sign in / Register" (Roy 09.12): has this address an account? true / false (20270104100000_email_registered.sql)
    emailRegistered: (email) => rpc('email_registered', { p_email: email }),
    usernameStatus: (username) => rpc('username_status', { p_username: username }),
    legalInfo: () => rpc('legal_info'),
    // the public name (Roy 20.11): the first change at once, then once in 90 days (returns account_status)
    changeUsername: (token, username) => rpc('change_username', { p_username: username }, token),
    accountStatus: (token) => rpc('account_status', {}, token),
    // any of the game's player functions as the signed-in player (HERCULES: ac_client_report, hercules_attest)
    rpc: (fn, args, token) => rpc(fn, args, token),
    // the invitation code of a Google account (returns account_status)
    redeemInvite: (token, code) => rpc('redeem_invite', { p_code: code }, token),
    completeProfile: (token, { username, birthDate, gender, termsVersion }) => rpc('complete_profile', { p_username: username || null, p_birth_date: birthDate, p_gender: gender, p_terms_version: termsVersion }, token),
  };
}

module.exports = { createAuth, AuthError, toError, pkce };
