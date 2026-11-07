// BETA ONLINE world save (audit F-13-01, js/online/play.js onlineSession): a save that the server committed but whose answer was
// lost (timeout / network drop) must not latch "stale" and stop all later saves. The server is a stand-in in this script
// (save_character_world as the SQL: rev check, rev + 1, unknown keys of the world kept); the client is the real play.js.
//   a. normal saves advance the rev
//   b. committed-but-lost answer: the next save recovers (rev adopted, no stale, the new world is on the server)
//   c. lost before the server saw it (not committed): the next save goes through with the old rev
//   d. several lost answers in a row, the first one committed: recovers
//   e. another window really saved: stale latches (toast), no more saves
//   f. a real STALE_REV that arrives with nothing outstanding latches at once (old behaviour)
//   g. the row cannot be read while reconciling: no latch, a later save recovers
//   PORT=9791 node tests/save_ambiguous.mjs     (serves this folder itself on PORT; one Chromium)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9791);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); return !!cond; };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/__blank') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><title>x</title>'); }
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' });
const page = await browser.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`http://127.0.0.1:${PORT}/__blank`);

const R = await page.evaluate(async () => {
  const { onlineSession } = await import('/js/online/play.js');
  const out = {};
  // the stand-in server
  const srv = { rev: 5, world: { a: 0 } };
  const mode = { next: [], readFails: false }; // next: what happens to the following save calls: 'ok' | 'commit-lost' | 'lost'
  const client = {
    async rpc(fn, a) {
      if (fn !== 'save_character_world') throw new Error('unexpected ' + fn);
      const how = mode.next.shift() || 'ok';
      if (how === 'lost') throw Object.assign(new Error('TIMEOUT'), { code: 'TIMEOUT' });
      if (a.p_rev !== srv.rev) throw Object.assign(new Error('STALE_REV'), { code: 'STALE_REV' });
      srv.world = JSON.parse(JSON.stringify(a.p_world)); srv.rev++;
      if (how === 'commit-lost') throw Object.assign(new Error('NETWORK'), { code: 'NETWORK' });
      return srv.rev;
    },
    async select(path) {
      if (mode.readFails) throw Object.assign(new Error('NETWORK'), { code: 'NETWORK' });
      if (!/^characters\?select=rev,world&id=eq\./.test(path)) throw new Error('unexpected read ' + path);
      return [{ rev: srv.rev, world: JSON.parse(JSON.stringify(srv.world)) }];
    },
  };
  const toasts = [];
  const fresh = () => { srv.rev = 5; srv.world = { a: 0 }; mode.next = []; mode.readFails = false; toasts.length = 0;
    return onlineSession({ state: 'play', hero: null }, client, { id: 'c1', rev: 5 }, { toast: (t) => toasts.push(t), lang: () => 'en' }); };
  const one = async (S, rec) => { await S.save(rec, { now: true }); };
  const strip = (w) => { const { saveTag, ...x } = w; return x; };

  let S = fresh();
  await one(S, { a: 1 });
  out.a = { rev: srv.rev, sRev: S.rev, world: strip(srv.world) };

  S = fresh(); mode.next = ['commit-lost'];
  await one(S, { a: 1 });
  out.b1 = { rev: srv.rev, sRev: S.rev, stale: S.stale };
  await one(S, { a: 2 });
  out.b2 = { rev: srv.rev, sRev: S.rev, stale: S.stale, world: strip(srv.world), toasts: toasts.length };
  await one(S, { a: 3 });
  out.b3 = { rev: srv.rev, sRev: S.rev, stale: S.stale, world: strip(srv.world) };

  S = fresh(); mode.next = ['lost'];
  await one(S, { a: 1 });
  out.c1 = { rev: srv.rev, sRev: S.rev, stale: S.stale };
  await one(S, { a: 2 });
  out.c2 = { rev: srv.rev, sRev: S.rev, stale: S.stale, world: strip(srv.world) };

  S = fresh(); mode.next = ['commit-lost', 'lost', 'lost'];
  await one(S, { a: 1 }); await one(S, { a: 2 }); await one(S, { a: 3 });
  await one(S, { a: 4 });
  out.d = { rev: srv.rev, sRev: S.rev, stale: S.stale, world: strip(srv.world) };

  S = fresh(); mode.next = ['commit-lost'];
  await one(S, { a: 1 });
  srv.world = { a: 'other window' }; srv.rev++; // another window saved on top of (or instead of) ours
  await one(S, { a: 2 });
  out.e1 = { stale: S.stale, toasts: toasts.length, world: srv.world };
  const before = srv.rev; await one(S, { a: 3 });
  out.e2 = { same: srv.rev === before, world: srv.world };
  // another window saved while our answer was lost and ours never committed (rev + 1 with no tag of ours)
  S = fresh(); mode.next = ['lost'];
  await one(S, { a: 1 }); srv.world = { a: 'other' }; srv.rev++;
  await one(S, { a: 2 });
  out.e3 = { stale: S.stale, world: srv.world };

  S = fresh(); srv.rev = 9; // the page's rev is old and nothing of ours is outstanding
  await one(S, { a: 1 });
  out.f = { stale: S.stale, toasts: toasts.length, rev: srv.rev };

  S = fresh(); mode.next = ['commit-lost']; await one(S, { a: 1 });
  mode.readFails = true; await one(S, { a: 2 });
  out.g1 = { stale: S.stale, rev: srv.rev };
  mode.readFails = false; await one(S, { a: 3 });
  out.g2 = { stale: S.stale, rev: srv.rev, sRev: S.rev, world: strip(srv.world) };
  return out;
});

ok('a. normal save advances the rev and stores the world', R.a.rev === 6 && R.a.sRev === 6 && R.a.world.a === 1, R.a);
ok('b. lost answer after commit: not stale, still the old rev in the page', R.b1.stale === false && R.b1.rev === 6 && R.b1.sRev === 5, R.b1);
ok('b. the next save recovers: rev adopted, new world stored, nothing shown', R.b2.stale === false && R.b2.rev === 7 && R.b2.sRev === 7 && R.b2.world.a === 2 && R.b2.toasts === 0, R.b2);
ok('b. and saving goes on', R.b3.rev === 8 && R.b3.world.a === 3 && !R.b3.stale, R.b3);
ok('c. lost before the server saw it: nothing committed, next save goes through', R.c1.rev === 5 && !R.c1.stale && R.c2.rev === 6 && R.c2.world.a === 2 && !R.c2.stale, [R.c1, R.c2]);
ok('d. several lost answers, the first committed: recovers', !R.d.stale && R.d.world.a === 4 && R.d.sRev === R.d.rev, R.d);
ok('e. another window really saved: stale latches with a notice', R.e1.stale === true && R.e1.toasts === 1 && R.e1.world.a === 'other window', R.e1);
ok('e. no more saves overwrite the other window', R.e2.same && R.e2.world.a === 'other window', R.e2);
ok('e. a foreign rev + 1 with no tag of ours also latches', R.e3.stale === true && R.e3.world.a === 'other', R.e3);
ok('f. a plain STALE_REV with nothing outstanding latches (old behaviour)', R.f.stale === true && R.f.toasts === 1 && R.f.rev === 9, R.f);
ok('g. an unreadable row does not latch; a later save recovers', R.g1.stale === false && !R.g2.stale && R.g2.world.a === 3 && R.g2.sRev === R.g2.rev, [R.g1, R.g2]);
ok('no page errors', errors.length === 0, errors);
console.log(`${pass} passed, ${fail} failed`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
