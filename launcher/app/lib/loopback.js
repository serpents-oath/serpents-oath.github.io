'use strict';
// The desktop OAuth / password-reset return path (RFC 8252 "loopback redirect"): while the launcher waits, a tiny HTTP
// server listens on 127.0.0.1 only, on the first free one of three fixed ports (they are the redirect URLs Roy allows in
// the Supabase dashboard, see the Hebrew setup guide). The browser lands on http://127.0.0.1:<port>/auth/callback?s=<nonce>
// &code=<one-time code>; the launcher checks the nonce, takes the code (PKCE: useless without the verifier only this
// launcher holds) and the server closes. Nothing else is answered.
const http = require('http');

const PORTS = [47615, 47616, 47617];
const PATH = '/auth/callback';

const PAGE = (ok, t) => `<!doctype html><html lang="${t.lang}" dir="${t.lang === 'he' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><title>The Serpent's Oath</title>
<style>html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#1a0f17;color:#f1e6cc;font:16px/1.5 system-ui,sans-serif}
main{max-width:420px;padding:28px 32px;border-radius:16px;background:linear-gradient(#2a1b22,#1b1117);box-shadow:0 12px 30px rgba(0,0,0,.45);text-align:center}
h1{margin:0 0 8px;font-size:20px;color:#f6d67a}p{margin:0;color:#c9b896}</style></head>
<body><main><h1>${ok ? t.okH : t.badH}</h1><p>${ok ? t.okP : t.badP}</p></main></body></html>`;

// start({ nonce, texts, timeoutMs }) -> { redirectUrl, result: Promise<{ code } | { error, description }>, close() }
async function startLoopback({ nonce, texts, timeoutMs = 5 * 60 * 1000, ports = PORTS, host = '127.0.0.1' }) {
  let done, server, timer;
  const result = new Promise((r) => { done = r; });
  const finish = (v) => { clearTimeout(timer); done(v); setTimeout(() => { try { server.close(); server.closeAllConnections && server.closeAllConnections(); } catch { /* */ } }, 300); };
  const handler = (req, res) => {
    let u; try { u = new URL(req.url, `http://${host}`); } catch { res.writeHead(400); return res.end(); }
    if (req.method !== 'GET' || u.pathname !== PATH) { res.writeHead(404); return res.end(); }
    const t = texts || {};
    if (u.searchParams.get('s') !== nonce) { res.writeHead(400, { 'content-type': 'text/html; charset=utf-8' }); return res.end(PAGE(false, t)); }
    const code = u.searchParams.get('code'), error = u.searchParams.get('error') || u.searchParams.get('error_code');
    const ok = !!code && !error;
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
    res.end(PAGE(ok, t));
    finish(ok ? { code } : { error: error || 'no_code', description: u.searchParams.get('error_description') || '' });
  };
  let port = null, lastErr = null;
  for (const p of ports) {
    server = http.createServer(handler);
    try { await new Promise((res, rej) => { server.once('error', rej); server.listen(p, host, res); }); port = p; break; }
    catch (e) { lastErr = e; server = null; }
  }
  if (!port) { const e = new Error('no free loopback port'); e.code = 'LOOPBACK_BUSY'; e.cause = lastErr; throw e; }
  timer = setTimeout(() => finish({ error: 'timeout' }), timeoutMs);
  return {
    port,
    redirectUrl: `http://${host}:${port}${PATH}?s=${encodeURIComponent(nonce)}`,
    result,
    close: () => finish({ error: 'cancelled' }),
  };
}

module.exports = { startLoopback, PORTS, PATH };
