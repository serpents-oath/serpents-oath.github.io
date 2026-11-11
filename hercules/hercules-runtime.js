/* HERCULES Anti-Cheat runtime (the part that runs inside the game page).
 *
 * Loaded by the game's index.html before the game code, as a plain script: window.HERCULES. It is one file of the
 * HERCULES package (hercules/hercules.json lists it with its SHA-256; the desktop launcher verifies the package against
 * the release's Ed25519-signed manifest before every launch, launcher/app/lib/hercules.js).
 *
 * What it does, honestly:
 *   - Desktop (the game window the launcher opened): it takes the launcher's attestation (window.soShell.hercules, made by
 *     the launcher only after its launch gate passed: account, mode, package installed, version compatible, every file's
 *     SHA-256, runtime initialised) and confirms it back with the one-time launch token (soShell.herculesReady). Only a
 *     confirmed attestation makes the state 'ready'. A game page with no attestation (opened without the launcher's gate,
 *     or by an older launcher) is 'unprotected' and never shows the badge.
 *   - Browser (the website edition): no native component exists or is claimed. The browser bootstrap checks that the page
 *     is a secure context with WebCrypto, that hercules.json is this runtime's version, and that the runtime and badge
 *     files hash to the SHA-256 values in hercules.json. Passing means "this deployment is intact", nothing more: the
 *     badge is shown in the browser only for ONLINE, where the server's anti-cheat checks are authoritative. The offline
 *     browser campaign never shows it.
 *   - The badge: once per launch, after the game says its main UI is ready (HERCULES.gameUiReady), for exactly 10 s from
 *     the moment it becomes visible, never capturing input (pointer-events: none), placed where the game says it is free.
 * What it does NOT do: it cannot stop a player from editing JavaScript on their own computer, and it never bans anyone.
 * Online enforcement is the server's (server/supabase/migrations/*anticheat*.sql); see hercules/README.md.
 */
(function () {
  'use strict';
  var HERCULES_RUNTIME_VERSION = '1.1.0';
  var PROTOCOL = 1;
  var BADGE_TEXT = 'מוגן על ידי הרקולס ANTICHEAT'; // מוגן על ידי הרקולס ANTICHEAT
  var BADGE_ALT = 'HERCULES Anti-Cheat logo';
  var BADGE_MS = 10000, FADE_IN_MS = 450, FADE_OUT_MS = 800;
  if (window.HERCULES && window.HERCULES.version) return; // loaded twice: keep the first

  var me = document.currentScript;
  var base = (function () { try { return new URL('.', me && me.src ? me.src : location.href + '/../hercules/').href; } catch (e) { return 'hercules/'; } })();
  var shell = window.soShell || null;
  var desktop = !!(shell && shell.launcher);
  var st = {
    state: 'checking',            // checking | ready | unprotected | failed
    platform: desktop ? 'desktop' : 'browser',
    version: HERCULES_RUNTIME_VERSION,
    mode: null, reason: null, checks: [],
    gameRound: null,
    badge: { state: 'waiting', shownAt: null, visibleAt: null, hiddenAt: null, count: 0 },
  };
  var waiters = [];
  var uiReady = null;      // what the game passed to gameUiReady (once)
  var placeFn = null;

  function check(name, ok, detail) { st.checks.push({ name: name, ok: !!ok, detail: detail || null }); return !!ok; }
  function settle(state, reason) {
    if (st.state !== 'checking') return;
    st.state = state; st.reason = reason || null;
    if (state !== 'ready') { try { console.info('[HERCULES] ' + state + (reason ? ' (' + reason + ')' : '')); } catch (e) { /* no console */ } }
    var w = waiters; waiters = [];
    for (var i = 0; i < w.length; i++) { try { w[i](snapshot()); } catch (e) { /* a listener's own problem */ } }
    maybeBadge();
  }
  function snapshot() { return JSON.parse(JSON.stringify(st)); }

  // ---------------------------------------------------------------- desktop: the launcher's attestation + handshake
  function desktopBoot() {
    var a = shell.hercules;
    st.mode = shell.mode === 'online' ? 'online' : 'campaign';
    if (!check('attestation', a && a.ok === true && typeof a.token === 'string', a ? null : 'the game was not started through the HERCULES launch gate')) return settle('unprotected', 'NO_LAUNCH_GATE');
    if (!check('protocol', a.protocol === PROTOCOL, 'launcher ' + a.protocol + ', runtime ' + PROTOCOL)) return settle('failed', 'PROTOCOL');
    if (!check('version', a.version === HERCULES_RUNTIME_VERSION, 'verified ' + a.version + ', loaded ' + HERCULES_RUNTIME_VERSION)) return settle('failed', 'VERSION_MISMATCH');
    if (!check('mode', a.mode === st.mode, a.mode + ' / ' + st.mode)) return settle('failed', 'MODE_MISMATCH');
    st.gameRound = a.gameRound || null;
    if (typeof shell.herculesReady !== 'function') return settle('failed', 'NO_HANDSHAKE');
    var p;
    try { p = shell.herculesReady(a.token); } catch (e) { return settle('failed', 'HANDSHAKE'); }
    Promise.resolve(p).then(function (r) {
      if (!check('handshake', r && r.ok === true, r && r.code)) return settle('failed', (r && r.code) || 'HANDSHAKE');
      if (r.badgeShown) { st.badge.state = 'done'; st.badge.count = 1; } // (a reload of the same launch: shown already)
      settle('ready');
    }, function () { check('handshake', false); settle('failed', 'HANDSHAKE'); });
  }

  // ---------------------------------------------------------------- browser: the bootstrap's own checks
  function hex(buf) { var b = new Uint8Array(buf), s = ''; for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16); return s; }
  function get(path, kind) {
    return fetch(base + path, { cache: 'no-store', credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error(path + ' ' + r.status);
      return kind === 'json' ? r.json() : r.arrayBuffer();
    });
  }
  function browserBoot() {
    st.mode = (function () { try { return new URLSearchParams(location.search).get('mode') === 'online' ? 'online' : null; } catch (e) { return null; } })();
    if (!check('secure-context', window.isSecureContext && window.crypto && crypto.subtle && typeof fetch === 'function')) return settle('failed', 'INSECURE_CONTEXT');
    get('hercules.json', 'json').then(function (pkg) {
      if (!check('package', pkg && pkg.product === 'hercules-anticheat' && Array.isArray(pkg.files))) throw new Error('PACKAGE');
      if (!check('version', pkg.version === HERCULES_RUNTIME_VERSION && pkg.protocol === PROTOCOL, pkg.version)) throw new Error('VERSION_MISMATCH');
      st.requires = pkg.requires || {};
      return Promise.all(pkg.files.map(function (f) {
        return get(f.path).then(function (buf) {
          if (buf.byteLength !== f.size) return false;
          return crypto.subtle.digest('SHA-256', buf).then(function (d) { return hex(d) === f.sha256; });
        }).catch(function () { return false; });
      })).then(function (oks) {
        var bad = pkg.files.filter(function (f, i) { return !oks[i]; }).map(function (f) { return f.path; });
        if (!check('integrity', bad.length === 0, bad.join(', '))) throw new Error('DAMAGED');
      });
    }).then(function () { settle('ready'); }, function (e) { settle('failed', String(e && e.message || e).replace(/[^A-Z_]/g, '') || 'BOOTSTRAP'); });
  }

  // ---------------------------------------------------------------- the badge
  function reducedMotion() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function badgeAllowed() {
    if (st.state !== 'ready' || !uiReady || st.badge.state !== 'waiting') return false;
    if (st.platform === 'desktop') {
      // the round the gate verified must be the game that is actually running
      if (st.gameRound && uiReady.round && st.gameRound !== uiReady.round) { st.badge.state = 'withheld'; st.badge.reason = 'GAME_ROUND'; return false; }
      return true;
    }
    // browser: only ONLINE, where the server's checks are authoritative (the offline browser campaign is not protected)
    var mode = uiReady.mode || st.mode;
    if (mode !== 'online') { st.badge.state = 'withheld'; st.badge.reason = 'BROWSER_CAMPAIGN'; return false; }
    var need = st.requires && st.requires.gameRound;
    if (need && uiReady.round && uiReady.round < need) { st.badge.state = 'withheld'; st.badge.reason = 'GAME_ROUND'; return false; }
    return true;
  }
  // the logo at 70% of its round-34 size (owner 31.10: "make the anti-cheat logo 30% smaller"): 96x64 -> 67x45, 72x48 ->
  // 50x34 on small screens (object-fit keeps it 3:2); the text keeps its readable size, the corner anchor is unchanged
  function css() {
    if (document.getElementById('hercules-badge-css')) return;
    var s = document.createElement('style'); s.id = 'hercules-badge-css';
    s.textContent = [
      '.hercules-badge{position:fixed;z-index:24;display:flex;align-items:center;gap:6px;direction:rtl;pointer-events:none;user-select:none;-webkit-user-select:none;',
      'padding:4px 12px 4px 6px;border-radius:10px;background:linear-gradient(90deg,rgba(14,9,6,0),rgba(14,9,6,.58) 30%,rgba(14,9,6,.66));',
      'opacity:0;transition:opacity ' + FADE_IN_MS + 'ms ease-out;font:600 13px/1.25 Rubik,"Pixelify Sans",system-ui,sans-serif;color:#f6e7c1;',
      'text-shadow:0 1px 0 #000,0 0 6px rgba(0,0,0,.8);letter-spacing:.01em;white-space:nowrap;transform-origin:100% 100%}',
      '.hercules-badge *{pointer-events:none}',
      '.hercules-badge img{width:67px;height:45px;object-fit:contain;flex:none;image-rendering:auto;filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))}',
      '.hercules-badge .hb-t{unicode-bidi:plaintext}',
      '.hercules-badge .hb-t b{font-weight:700;color:#ffd86b;letter-spacing:.04em}',
      '.hercules-badge.on{opacity:.94}',
      '.hercules-badge.off{opacity:0;transition-duration:' + FADE_OUT_MS + 'ms;transition-timing-function:ease-in}',
      '.hercules-badge.still,.hercules-badge.still.off{transition:none}',
      '.hercules-badge.stack{flex-direction:column;gap:1px;padding:4px 8px 6px;background:radial-gradient(ellipse at 50% 60%,rgba(14,9,6,.62),rgba(14,9,6,0) 72%);transform-origin:100% 100%}',
      '@media (max-height:640px),(max-width:900px){.hercules-badge img{width:50px;height:34px}.hercules-badge{font-size:12px}}',
    ].join('');
    document.head.appendChild(s);
  }
  // where: the game's place(sizes) answers from its HUD layout; sizes are the badge's own, measured in both layouts
  function place(el) {
    el.style.transform = ''; el.classList.remove('stack');
    var row = el.getBoundingClientRect();
    el.classList.add('stack');
    var stack = el.getBoundingClientRect();
    el.classList.remove('stack');
    var p = null;
    try { p = placeFn ? placeFn({ row: { w: row.width, h: row.height }, stack: { w: stack.width, h: stack.height } }) : null; } catch (e) { p = null; }
    p = p || {};
    el.style.right = Math.max(0, Math.round(p.right != null ? p.right : 16)) + 'px';
    el.style.bottom = Math.max(0, Math.round(p.bottom != null ? p.bottom : 16)) + 'px';
    el.classList.toggle('stack', p.layout === 'stack');
    el.style.transform = p.scale && p.scale !== 1 ? 'scale(' + p.scale + ')' : '';
    st.badge.layout = p.layout === 'stack' ? 'stack' : 'row';
  }
  function maybeBadge() {
    if (!badgeAllowed()) return;
    st.badge.state = 'showing'; st.badge.count++;
    css();
    var el = document.createElement('div');
    el.className = 'hercules-badge' + (reducedMotion() ? ' still' : '');
    el.id = 'hercules-badge';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.setAttribute('lang', 'he'); el.setAttribute('dir', 'rtl');
    var img = new Image();
    img.alt = BADGE_ALT; img.width = 67; img.height = 45; img.decoding = 'async'; img.draggable = false;
    img.src = base + 'hercules-badge.png';
    img.srcset = base + 'hercules-badge.png 1x, ' + base + 'hercules-badge-2x.png 2x';
    var t = document.createElement('span'); t.className = 'hb-t';
    var words = BADGE_TEXT.split(' '), latin = words.pop();
    t.appendChild(document.createTextNode(words.join(' ') + ' '));
    var b = document.createElement('b'); b.textContent = latin; t.appendChild(b);
    el.appendChild(img); el.appendChild(t);
    var onResize = function () { place(el); };
    var show = function () {
      document.body.appendChild(el); // (opacity 0 until the next frame: placed first, then faded in)
      place(el);
      st.badge.shownAt = Date.now();
      if (desktop && typeof shell.herculesBadge === 'function') { try { shell.herculesBadge('shown'); } catch (e) { /* the launcher only notes it */ } }
      window.addEventListener('resize', onResize);
      requestAnimationFrame(function () {
        el.classList.add('on');
        // visible from this frame on (opacity above 0); the 10 s count from here
        var t0 = performance.now(); st.badge.visibleAt = Date.now();
        setTimeout(function () { el.classList.add('off'); el.classList.remove('on'); }, BADGE_MS - (el.classList.contains('still') ? 0 : FADE_OUT_MS));
        setTimeout(function () {
          el.remove(); window.removeEventListener('resize', onResize);
          st.badge.state = 'done'; st.badge.hiddenAt = Date.now(); st.badge.visibleMs = Math.round(performance.now() - t0);
          if (desktop && typeof shell.herculesBadge === 'function') { try { shell.herculesBadge('done'); } catch (e) { /* noted only */ } }
        }, BADGE_MS);
      });
    };
    // the logo first (decoded), so it is never shown as a broken or half-drawn image
    var go = function () { if (st.badge.state === 'showing' && !el.isConnected) show(); };
    if (img.decode) img.decode().then(go, go); else { img.onload = go; img.onerror = go; }
  }

  // ---------------------------------------------------------------- the API the game uses
  window.HERCULES = Object.freeze({
    version: HERCULES_RUNTIME_VERSION,
    protocol: PROTOCOL,
    status: snapshot,
    whenSettled: function () { return new Promise(function (r) { if (st.state !== 'checking') r(snapshot()); else waiters.push(r); }); },
    // the game: its main UI is up (called once; later calls are ignored). info: { round, mode, place }, where place() says
    // where the badge is out of the way of the HUD: { right, bottom, layout: 'row' | 'stack', scale } (px from the corner)
    gameUiReady: function (info) {
      if (uiReady) return false;
      info = info || {};
      uiReady = { round: +info.round || null, mode: info.mode === 'online' ? 'online' : info.mode === 'campaign' ? 'campaign' : null };
      if (typeof info.place === 'function') placeFn = info.place;
      maybeBadge();
      return true;
    },
  });

  try { if (desktop) desktopBoot(); else browserBoot(); }
  catch (e) { check('boot', false, String(e && e.message || e)); settle('failed', 'BOOT'); }
})();
