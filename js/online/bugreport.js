// "Report a bug" (Roy 26.10), the part without a window: what a report carries, sending it to the online service
// (server/supabase/migrations/20261026180000_bug_reports.sql, submit_bug_report), and the queue that keeps a report
// written offline until the game can send it. The window is js/bugreport.js.
//   * The campaign has no account: its reports go with the anon / publishable key alone (client.publicRpc).
//   * BETA ONLINE sends with the player's session when signed in (the server records the account), else as the campaign.
//   * The "fingerprint" is a random id made once and kept in localStorage (FP_KEY). The server limits each one to a few
//     reports an hour. It identifies nothing and proves nothing: anyone can make a new one. A global cap backs it up.
import { OnlineError } from './client.js';

export const BUG = { min: 10, max: 2000 };
export const CATEGORIES = ['gameplay', 'visual', 'performance', 'crash', 'other'];
export const FP_KEY = 'so-bug-fp';
export const QUEUE_KEY = 'so-bug-queue';
const QUEUE_MAX = 20, QUEUE_DAYS = 30;
// what the network failing looks like (the report waits in the queue); anything else is an answer from the server
const OFFLINE = new Set(['NETWORK', 'TIMEOUT', 'SERVICE']);
// answers that mean "this report will never be accepted as it is" (a queued one is let go)
const REFUSED = /^(TEXT_LENGTH|CATEGORY_INVALID|MODE_INVALID|FIELD_TOO_LONG|CONTEXT_INVALID|FINGERPRINT_INVALID|FORBIDDEN|UNEXPECTED|BAD_KEY|NOT_CONFIGURED)$/;

const clip = (v, n) => (v == null ? null : String(v).slice(0, n));
// the text as the server will count it: no NUL (Postgres refuses it), trimmed, and in characters (not UTF-16 units)
export function cleanText(s) { return String(s ?? '').replace(/\u0000/g, '').replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, ''); }
export const textLength = (s) => [...cleanText(s)].length;
export const textOk = (s) => { const n = textLength(s); return n >= BUG.min && n <= BUG.max; };

// a short platform line: the OS and the browser (or the desktop app's Electron), not the whole user agent
export function platformLine(nav = globalThis.navigator) {
  const ua = String(nav?.userAgent || '');
  const os = /Windows NT 10/.test(ua) ? 'Windows 10/11' : /Windows/.test(ua) ? 'Windows' : /Android ([\d.]+)/.test(ua) ? 'Android ' + RegExp.$1
    : /(iPhone|iPad).*OS ([\d_]+)/.test(ua) ? `${RegExp.$1} iOS ${RegExp.$2.replace(/_/g, '.')}` : /Mac OS X/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : (nav?.platform || '?');
  const br = [/Electron\/([\d.]+)/, /Edg\/([\d]+)/, /OPR\/([\d]+)/, /Firefox\/([\d]+)/, /Chrome\/([\d]+)/, /Version\/([\d.]+).*Safari/]
    .map((re, i) => (re.test(ua) ? ['Electron', 'Edge', 'Opera', 'Firefox', 'Chrome', 'Safari'][i] + ' ' + RegExp.$1 : null)).find(Boolean) || ua.slice(0, 60);
  const scr = typeof screen !== 'undefined' ? ` ${screen.width}x${screen.height}@${Math.round((globalThis.devicePixelRatio || 1) * 100) / 100}` : '';
  return clip(`${os}; ${br}${scr}`, 200);
}

// the random id, made once (crypto when there is one)
export function fingerprint(storage = globalThis.localStorage) {
  try { const v = storage?.getItem(FP_KEY); if (v && /^[A-Za-z0-9_-]{16,64}$/.test(v)) return v; } catch { /* blocked */ }
  const b = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(b); else for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 256) | 0;
  const id = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  try { storage?.setItem(FP_KEY, id); } catch { /* the id lives for this page */ }
  return id;
}

// one report, as the server function takes it. ctx: the game's own context (area, level, position, FPS), kept small
export function buildReport({ text, category = null, mode, build = null, launcher = null, lang = null, context = null, platform = platformLine() }) {
  let c = null;
  if (context && typeof context === 'object') {
    c = Object.fromEntries(Object.entries(context).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, 120) : v]));
    if (JSON.stringify(c).length > 1500) c = { note: 'context too large, left out' };
    if (!Object.keys(c).length) c = null;
  }
  return {
    p_text: cleanText(text).slice(0, BUG.max * 2), p_category: CATEGORIES.includes(category) ? category : null,
    p_mode: mode === 'online' ? 'online' : 'campaign', p_build: clip(build, 40), p_launcher: clip(launcher, 40),
    p_platform: clip(platform, 200), p_lang: clip(lang, 12), p_context: c, p_client_at: new Date().toISOString(),
  };
}

// the queue: reports written while the game could not reach the server, oldest first
export function readQueue(storage = globalThis.localStorage) {
  try {
    const q = JSON.parse(storage?.getItem(QUEUE_KEY) || '[]');
    const oldest = Date.now() - QUEUE_DAYS * 86400e3;
    return Array.isArray(q) ? q.filter((r) => r && typeof r.p_text === 'string' && Date.parse(r.p_client_at || 0) > oldest) : [];
  } catch { return []; }
}
function writeQueue(q, storage) { try { if (q.length) storage?.setItem(QUEUE_KEY, JSON.stringify(q.slice(-QUEUE_MAX))); else storage?.removeItem(QUEUE_KEY); return true; } catch { return false; } }

// the sender. client: js/online/client.js; mode: 'campaign' | 'online'
export function createBugReporter({ client, mode, storage = globalThis.localStorage, online = () => globalThis.navigator?.onLine !== false } = {}) {
  let flushing = null;
  // one report to the server: with the player's session in online play when signed in, else anonymously
  async function post(report) {
    const args = { ...report, p_fingerprint: fingerprint(storage) };
    if (mode === 'online' && client.signedIn?.()) {
      try { return await client.rpc('submit_bug_report', args); }
      catch (e) { if (!/^(SIGNED_OUT|SESSION_EXPIRED)$/.test(e?.code)) throw e; } // the session ended: send it anonymously
    }
    return client.publicRpc('submit_bug_report', args);
  }
  function enqueue(report) {
    const q = readQueue(storage); q.push(report);
    return writeQueue(q, storage);
  }
  // send the queued reports, oldest first; stops at the first network failure or rate limit. -> how many were sent
  // (one run at a time. The reset is a .finally on the stored promise, never a finally inside the run: with an empty
  // queue the run ends before its first await, and a reset in there would come before the assignment and leave
  // `flushing` stuck on a settled promise, so no later flush would send anything.)
  function flush() {
    if (flushing) return flushing;
    const run = async () => {
      let sent = 0;
      for (;;) {
        const q = readQueue(storage); if (!q.length || !online()) break;
        try { await post(q[0]); sent++; }
        catch (e) { if (!REFUSED.test(e?.code || '')) break; } // offline / rate limited: keep it for next time; refused: let it go
        const now = readQueue(storage); now.shift(); writeQueue(now, storage);
      }
      return sent;
    };
    const p = run().finally(() => { if (flushing === p) flushing = null; });
    flushing = p;
    return p;
  }
  return {
    queued: () => readQueue(storage).length,
    flush,
    // -> { status: 'sent', id } | { status: 'queued' }; throws OnlineError for a server's refusal (TEXT_LENGTH, RATE_LIMITED, ...)
    async send(input) {
      const report = buildReport({ ...input, mode });
      if (!textOk(report.p_text)) throw new OnlineError('TEXT_LENGTH');
      if (!online()) { if (!enqueue(report)) throw new OnlineError('QUEUE_FULL'); return { status: 'queued' }; }
      try {
        const r = await post(report);
        flush().catch(() => {}); // the line is open: anything waiting goes too
        return { status: 'sent', id: r?.id ?? null };
      } catch (e) {
        if (!OFFLINE.has(e?.code)) throw e;
        if (!enqueue(report)) throw e;
        return { status: 'queued' };
      }
    },
  };
}
