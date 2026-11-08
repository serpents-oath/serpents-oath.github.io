// Perf audit (07.11, docs/performance/): the developer-only NETWORK DIAGNOSTICS overlay for online play. OFF by default and
// never loaded unless asked for: main.js imports this module only with `?netdiag` in the address or localStorage
// so_netdiag = '1' (set it from the console: localStorage.so_netdiag = 1, reload). Then F4 shows / hides the panel,
// Shift+F4 downloads the last 60 s as JSON, the panel's buttons do the same, CSV too, and fold the panel to one line.
// Nothing of gameplay changes; the only cost while hidden is the one-second sampler below (a few counters read).
// What it shows is measured in THIS page (the brief: only measured values, N/A otherwise):
//   CLIENT      FPS and frame time p95 (every drawn frame, rAF to rAF); main-thread ms per frame from the F3 overlay's
//               numbers when F3 is on, else the online layer's own ms (g.rtFrame wrapped: realtime, authority, avatars);
//               long tasks (PerformanceObserver 'longtask', >50 ms) a second
//   NETWORK     PING: the heartbeat round trip to the Realtime server (js/netping.js), its p95 and jitter; messages and
//               KB a second each way (js/online/realtime.js rt.diag); ms spent handling incoming messages; duplicates,
//               out-of-order, sequence gaps (NOT packet loss: see realtime.js), late positions
//   SIMULATION  there is no server simulation: a monster runs on one player's page (authority.js). So "server tick" is
//               N/A, and what is shown is this page's own: monster state messages a second sent (as a runner) and received
//               (as a copy), positions a second received, live monsters (run here / copies), players listed / in sight
//   DATABASE    the REST calls (client.rpc / select) made while the panel measures: calls a second, p95 ms (full round trip
//               from this page), writes a second (report_progress, save_character_world, ...); Realtime events a second
//   HEALTH      socket reconnects, channel joins / failed joins, presence tracks, late positions; the main bottleneck by
//               a plain rule (below), UNKNOWN when none applies
// The sampler keeps the last 60 one-second rows (no allocation after the first minute: rows are reused).
import { PING, pingSamples } from './netping.js';
import { perfState } from './perfhud.js'; // (the F3 overlay's last snapshot: main-thread ms, when it is on)

const KEY = 'so_netdiag';
export const ND = { every: 1000, keep: 60, lateMs: 460 };
const WRITES = new Set(['report_progress', 'save_character_world', 'allocate_stats', 'reset_stats', 'chat_send', 'whisper', 'set_character_portrait', 'ac_witness', 'trade_confirm', 'bank_move', 'job_advance', 'switch_job']);
let g = null, el = null, on = false, folded = false, timer = null, raf = 0, rafN = 0, rafLast = 0, rafWorst = 0, fts = [], longTasks = 0, po = null;
let rtMs = 0, rtN = 0, rpcN = 0, rpcW = 0, rpcMs = [], rpcByName = {}, lastDiag = null, lastAuth = null, lastPing = null;
const rows = []; let ri = 0, rn = 0;
const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const na = (v, f = (x) => String(x)) => (v == null || Number.isNaN(v) ? 'N/A' : f(v));
const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const rt = () => globalThis.__rt || null;

// ---------------------------------------------------------------- hooks (installed once, cheap)
function hookRt() {
  const R = rt(); if (!R || R._ndHooked) return; R._ndHooked = true;
  const L = R.layer; if (L && !L._ndWrap && g.rtFrame) { const f = g.rtFrame; L._ndWrap = true; g.rtFrame = (dt) => { const t0 = performance.now(); try { return f(dt); } finally { rtMs += performance.now() - t0; rtN++; } }; }
}
async function hookRpc() {
  try {
    const { online } = await import('./online/client.js');
    if (online._ndWrapped) return; online._ndWrapped = true;
    for (const k of ['rpc', 'select']) {
      const f = online[k]; if (typeof f !== 'function') continue;
      online[k] = (name, ...a) => { const t0 = performance.now(), n = k === 'rpc' ? String(name) : 'select:' + String(name).split('?')[0]; const done = () => { const ms = performance.now() - t0; rpcN++; rpcMs.push(ms); if (WRITES.has(n)) rpcW++; const s = rpcByName[n] ||= { n: 0, ms: 0 }; s.n++; s.ms += ms; }; try { const r = f.call(online, name, ...a); return r && typeof r.then === 'function' ? r.then((v) => { done(); return v; }, (e) => { done(); throw e; }) : (done(), r); } catch (e) { done(); throw e; } };
    }
  } catch { /* the campaign: no client */ }
}
function rafTick(t) {
  raf = requestAnimationFrame(rafTick);
  if (rafLast) { const d = t - rafLast; fts.push(d); if (d > rafWorst) rafWorst = d; }
  rafLast = t; rafN++;
}

// ---------------------------------------------------------------- one row a second
function sample() {
  hookRt();
  const R = rt(), D = R?.diag || null, A = g.netAuth?.stats || null, now = performance.now();
  const d = (o, p, k) => (o && p ? (o[k] || 0) - (p[k] || 0) : null);
  const P = perfState(); // (perfhud's last snapshot, when F3 is on: main-thread ms)
  const row = rows[ri] || (rows[ri] = {});
  row.t = Date.now(); row.at = now;
  row.fps = fts.length ? Math.round(1000 / (fts.reduce((a, b) => a + b, 0) / fts.length)) : null; row.ftP95 = q(fts, .95); row.ftWorst = fts.length ? Math.round(rafWorst) : null;
  row.mainMs = P?.on && P.snap ? P.snap.cpu : null; row.rtMs = rtN ? rtMs / rtN : null; row.longTasks = longTasks;
  row.ping = PING.ms; row.pingRaw = PING.raw; row.pingStalled = PING.stalled; row.pingP95 = PING.p95; row.jitter = PING.jitter; row.pingLost = PING.lost;
  row.sent = d(D, lastDiag, 'sent'); row.recv = d(D, lastDiag, 'recv'); row.kbOut = D ? (d(D, lastDiag, 'sentBytes') / 1024) : null; row.kbIn = D ? (d(D, lastDiag, 'recvBytes') / 1024) : null;
  const pn = d(D, lastDiag, 'procN'); row.procMs = pn ? d(D, lastDiag, 'procMs') / pn : (D ? 0 : null);
  row.dup = d(D, lastDiag, 'dup'); row.ooo = d(D, lastDiag, 'ooo'); row.gap = d(D, lastDiag, 'gap'); row.late = d(D, lastDiag, 'late');
  row.reconnects = D?.reconnects ?? null; row.joins = D?.joins ?? null; row.joinFails = D?.joinFails ?? null; row.tracks = D?.tracks ?? null; row.chans = R?.chanCount?.() ?? null; row.joined = R?.joinedCount?.() ?? null;
  row.msSent = d(A, lastAuth, 'sent'); row.msRecv = d(A, lastAuth, 'recv'); row.msEntries = d(A, lastAuth, 'entries');
  const E = g.enemies || []; let own = 0, copies = 0, alive = 0; for (const e of E) { if (e.dead) continue; alive++; if (e._n) { if (e._n.own) own++; else copies++; } }
  row.mobs = alive; row.mobsOwn = own; row.mobsCopy = copies;
  row.players = R?.players?.().size ?? null; row.playersShown = R?.layer?.avatars?.shown?.().length ?? null;
  row.rpcN = rpcN; row.rpcW = rpcW; row.rpcP95 = q(rpcMs, .95); row.rpcMax = rpcMs.length ? Math.max(...rpcMs) : null;
  row.rtEvents = row.sent != null && row.recv != null ? row.sent + row.recv : null;
  row.status = R?.status || 'off';
  row.bottleneck = verdict(row);
  lastDiag = D ? { ...D } : null; lastAuth = A ? { ...A } : null; lastPing = PING.ms;
  ri = (ri + 1) % ND.keep; if (rn < ND.keep) rn++;
  fts.length = 0; rafWorst = 0; longTasks = 0; rtMs = 0; rtN = 0; rpcN = 0; rpcW = 0; rpcMs.length = 0;
  if (on && el) draw(row);
}
// a plain rule, said only when the numbers say it (the brief: UNKNOWN otherwise)
function verdict(r) {
  if (r.status !== 'on') return 'OFFLINE';
  if (r.ping != null && (r.pingP95 > 250 || r.jitter > 60 || r.pingLost > 2)) return 'NETWORK (transport)';
  if (r.fps != null && r.fps < 30 && r.rtMs != null && r.rtMs > 8) return 'CLIENT (online layer)';
  if (r.fps != null && r.fps < 30 && (r.mainMs == null || r.mainMs > 20)) return 'CLIENT (main thread)';
  if (r.late > 2 && r.ping != null && r.ping < 120) return 'SENDER / SYNC (late positions)';
  if (r.rpcP95 != null && r.rpcP95 > 1000) return 'DATABASE (slow calls)';
  if (r.fps != null && r.fps >= 30 && r.ping != null && r.ping < 120) return 'NONE MEASURED';
  return 'UNKNOWN';
}

// ---------------------------------------------------------------- the panel
const CSS = `#netdiag{position:fixed;z-index:9998;right:calc(8px + var(--saR,0px));top:max(110px,min(calc(50% - 180px),calc(100% - 420px)));min-width:520px;max-width:620px;padding:6px 9px 7px;
border-radius:7px;background:rgba(20,13,20,.86);box-shadow:0 0 0 1px rgba(0,0,0,.7),inset 0 0 0 1px rgba(201,162,106,.4),0 3px 0 rgba(20,8,30,.5);
color:#e9dcc0;font:11px/1.36 ui-monospace,Consolas,Menlo,monospace;direction:ltr;text-align:left;unicode-bidi:isolate;pointer-events:none;text-shadow:0 1px 0 #000;font-variant-numeric:tabular-nums;white-space:nowrap}
#netdiag[hidden]{display:none}#netdiag .nd-body{column-count:2;column-gap:16px}#netdiag .nd-row,#netdiag h4,#netdiag .nd-hist{break-inside:avoid}#netdiag h4{break-after:avoid}#netdiag .nd-top{display:flex;align-items:baseline;gap:6px;margin-bottom:3px}#netdiag .nd-title{font:400 10px/1 var(--font-num,monospace);letter-spacing:.06em;color:#f6d67a}
#netdiag .nd-ping{font:400 15px/1 var(--font-num,monospace);color:#8fe39a;margin-left:auto}#netdiag .nd-ping[data-lvl=mid]{color:#f2cf63}#netdiag .nd-ping[data-lvl=low]{color:#ff7a6b}
#netdiag button{pointer-events:auto;cursor:pointer;font:400 9px/1 var(--font-num,monospace);color:#f6d67a;background:rgba(0,0,0,.35);border:0;border-radius:4px;padding:4px 6px;box-shadow:inset 0 0 0 1px rgba(226,173,72,.55)}
#netdiag button:hover{background:rgba(226,173,72,.2)}#netdiag h4{margin:4px 0 1px;font:400 9px/1.2 var(--font-num,monospace);letter-spacing:.08em;color:#c9a26a;border-top:1px solid rgba(201,162,106,.25);padding-top:3px}
#netdiag .nd-row{display:flex;justify-content:space-between;gap:10px}#netdiag .nd-row i{font-style:normal;opacity:.65}#netdiag .nd-v[data-v=NETWORK]{color:#ff9d6b}#netdiag .nd-v{color:#f6d67a}
#netdiag[data-folded] .nd-body{display:none}#netdiag .nd-hist{display:flex;align-items:flex-end;gap:1px;height:22px;margin-top:3px}#netdiag .nd-hist b{display:block;width:4px;background:#8fe39a;min-height:1px}#netdiag .nd-hist b[data-lvl=mid]{background:#f2cf63}#netdiag .nd-hist b[data-lvl=low]{background:#ff7a6b}`;
const SECTIONS = [
  ['CLIENT', [['FPS', 'fps'], ['FRAME TIME P95', 'ftP95', 'ms'], ['WORST FRAME', 'ftWorst', 'ms'], ['MAIN THREAD (F3)', 'mainMs', 'ms'], ['ONLINE LAYER', 'rtMs', 'ms/frame'], ['LONG TASKS', 'longTasks', '/s']]],
  ['NETWORK', [['PING / RTT', 'ping', 'ms'], ['PING P95', 'pingP95', 'ms'], ['JITTER', 'jitter', 'ms'], ['SEND RATE', 'sent', 'msg/s'], ['RECEIVE RATE', 'recv', 'msg/s'], ['BANDWIDTH OUT', 'kbOut', 'KB/s'], ['BANDWIDTH IN', 'kbIn', 'KB/s'], ['MSG HANDLING', 'procMs', 'ms/msg'], ['DUP / OOO / GAPS', 'dog'], ['LATE POSITIONS', 'late', '/s']]],
  ['SIMULATION', [['SERVER TICK', 'tick'], ['MONSTER STATES OUT', 'msSent', 'msg/s'], ['MONSTER STATES IN', 'msRecv', 'msg/s'], ['MONSTERS RUN / COPIES', 'mobsRC'], ['ENTITY COUNT', 'mobs'], ['PLAYERS LISTED / SEEN', 'plRC']]],
  ['DATABASE', [['CALLS', 'rpcN', '/s'], ['QUERY P95', 'rpcP95', 'ms'], ['WRITES / SECOND', 'rpcW'], ['REALTIME EVENTS', 'rtEvents', '/s']]],
  ['HEALTH', [['RECONNECTIONS', 'reconnects'], ['JOINS / FAILED', 'joinsF'], ['PRESENCE TRACKS', 'tracks'], ['CHANNELS JOINED', 'chJ'], ['PINGS LOST', 'pingLost'], ['MAIN BOTTLENECK', 'bottleneck']]],
];
function build() {
  if (!document.getElementById('netdiag-css')) { const st = document.createElement('style'); st.id = 'netdiag-css'; st.textContent = CSS; document.head.appendChild(st); }
  el = document.createElement('div'); el.id = 'netdiag'; el.setAttribute('dir', 'ltr'); el.setAttribute('translate', 'no');
  el.innerHTML = `<div class="nd-top"><span class="nd-title">SERPENTSOATH — NETWORK DIAGNOSTICS</span><b class="nd-ping" data-k="pingTop">—</b><button data-a="fold" title="F4: hide">fold</button><button data-a="json" title="Shift+F4">JSON</button><button data-a="csv">CSV</button></div>` +
    `<div class="nd-body">` + SECTIONS.map(([h, items]) => `<h4>${h}</h4>` + items.map(([label, k, unit]) => `<div class="nd-row"><i>${label}</i><span data-k="${k}" data-u="${unit || ''}"${k === 'bottleneck' ? ' class="nd-v"' : ''}>N/A</span></div>`).join('')).join('') +
    `<h4>PING, LAST 60 S</h4><div class="nd-hist" data-k="hist"></div></div>`;
  for (const b of el.querySelectorAll('button')) for (const ev of ['pointerdown', 'mousedown', 'mouseup', 'click', 'contextmenu']) b.addEventListener(ev, (e) => { e.stopPropagation(); if (ev !== 'click') return; e.preventDefault(); const a = b.dataset.a; if (a === 'fold') fold(); else if (a === 'json') exportJson(); else exportCsv(); b.blur(); });
  (document.getElementById('ui') || document.body).appendChild(el);
}
function draw(r) {
  const $ = (k) => el.querySelector(`[data-k="${k}"]`);
  const put = (k, v, f) => { const e = $(k); if (!e) return; const u = e.dataset.u, s = na(v, f); if (e.textContent !== s + (s === 'N/A' || !u ? '' : ' ' + u)) e.textContent = s + (s === 'N/A' || !u ? '' : ' ' + u); };
  put('pingTop', r.ping, (x) => `PING ${x} ms`); const PT = $('pingTop'); PT.dataset.lvl = r.ping == null ? '' : r.ping < 90 ? 'ok' : r.ping < 180 ? 'mid' : 'low';
  put('fps', r.fps); put('ftP95', r.ftP95, f1); put('ftWorst', r.ftWorst); put('mainMs', r.mainMs, f1); put('rtMs', r.rtMs, f1); put('longTasks', r.longTasks);
  put('ping', r.ping); put('pingP95', r.pingP95); put('jitter', r.jitter, f1); put('sent', r.sent); put('recv', r.recv); put('kbOut', r.kbOut, f1); put('kbIn', r.kbIn, f1); put('procMs', r.procMs, (x) => (Math.round(x * 100) / 100).toFixed(2));
  put('dog', r.dup == null ? null : `${r.dup} / ${r.ooo} / ${r.gap}`); put('late', r.late);
  put('tick', 'N/A (no server sim)'); put('msSent', r.msSent); put('msRecv', r.msRecv); put('mobsRC', `${r.mobsOwn} / ${r.mobsCopy}`); put('mobs', r.mobs); put('plRC', r.players == null ? null : `${r.players} / ${r.playersShown ?? 0}`);
  put('rpcN', r.rpcN); put('rpcP95', r.rpcP95, (x) => String(Math.round(x))); put('rpcW', r.rpcW); put('rtEvents', r.rtEvents);
  put('reconnects', r.reconnects); put('joinsF', r.joins == null ? null : `${r.joins} / ${r.joinFails}`); put('tracks', r.tracks); put('chJ', r.chans == null ? null : `${r.joined} / ${r.chans}`); put('pingLost', r.pingLost);
  const V = $('bottleneck'); V.textContent = r.bottleneck; V.dataset.v = r.bottleneck.split(' ')[0];
  const H = $('hist'), S = pingSamples(), mx = Math.max(100, ...S);
  if (H.children.length !== S.length) H.innerHTML = S.map(() => '<b></b>').join('');
  S.forEach((v, i) => { const b = H.children[i]; b.style.height = Math.max(1, Math.round(v / mx * 22)) + 'px'; b.dataset.lvl = v < 90 ? 'ok' : v < 180 ? 'mid' : 'low'; b.title = Math.round(v) + ' ms'; });
}
function fold() { folded = !folded; if (folded) el.setAttribute('data-folded', ''); else el.removeAttribute('data-folded'); }
export function history() { const out = []; for (let k = 0; k < rn; k++) out.push({ ...rows[(ri - rn + k + ND.keep) % ND.keep] }); return out; }
function download(name, text, type) { try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); } catch { /* */ } }
export function exportJson() { const data = { v: 1, at: new Date().toISOString(), note: 'SerpentsOath network diagnostics: measured in one game page; no user data', ping: pingSamples(), rpcByName, rows: history() }; download('so-netdiag.json', JSON.stringify(data, null, 1), 'application/json'); return data; }
export function exportCsv() { const H = history(); if (!H.length) return ''; const keys = Object.keys(H[0]); const text = [keys.join(','), ...H.map((r) => keys.map((k) => (r[k] == null ? '' : typeof r[k] === 'number' ? Math.round(r[k] * 100) / 100 : String(r[k]).replace(/,/g, ';'))).join(','))].join('\n'); download('so-netdiag.csv', text, 'text/csv'); return text; }

// ---------------------------------------------------------------- install / toggle
export function installNetDiag(game) {
  g = game;
  hookRpc();
  addEventListener('keydown', (e) => { if (e.code !== 'F4' || e.repeat) return; e.preventDefault(); if (e.shiftKey) { if (on) exportJson(); return; } toggle(); });
  try { if (typeof PerformanceObserver === 'function' && PerformanceObserver.supportedEntryTypes?.includes('longtask')) { po = new PerformanceObserver((l) => { longTasks += l.getEntries().length; }); po.observe({ entryTypes: ['longtask'] }); } } catch { po = null; }
  timer = setInterval(sample, ND.every);
  raf = requestAnimationFrame(rafTick);
  try { if (/[?&]netdiag\b/.test(location.search) || localStorage.getItem(KEY) === '1') toggle(true); } catch { /* */ }
  return { toggle, history, exportJson, exportCsv, get on() { return on; } };
}
export function toggle(v = !on) {
  on = !!v; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* */ }
  if (on && !el) build();
  if (el) el.hidden = !on;
}
export const netDiagState = () => ({ on, rows: rn, last: rn ? rows[(ri - 1 + ND.keep) % ND.keep] : null }); // (tests)
