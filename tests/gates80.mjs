// Roy 10.11 (gates80): "in all the cities you can exit from every direction; add more exits so it's convenient". Every
// walled town (cities, towns, V's home port and the villages promoted to walled port towns; the same map in the campaign
// and in BETA ONLINE) is searched with the game's own walking rules (clickmove.js worldProbe: the colliders, the slope
// rule and the water, the same probe the click-to-move A* uses), on a 1 m grid round the town:
//   openings   the places on the wall line she reaches from the square (gates, water gates, fallen stretches)
//   ways out   an opening that leads her on to dry ground 15 m past the wall, staying near it (not round the outside)
//   sides      N (-z), E (+x), S (+z), W (-x): a 90 degree sector each round the square. A side with no way out must face
//              the sea or a cliff (under a third of the ground 15 m past its wall is dry and walkable)
//   walked     the found route of one way out per side is then WALKED with her own movement (Player.moveBy: World.step,
//              the colliders, the ground and the water), from the square out past the wall, within 3 x the wall's radius + 60 m
// The same search runs on master (git archive of HEAD's first parent, or MASTER=<ref>) for the before counts. A sheet of
// top-down pictures (reached ground, walls, the old exits orange, the new ones green) is written with --sheet=<dir>.
//   PORT=9870 [TOWNS=athenai,larisa] node tests/gates80.mjs [campaign|online] [--nomaster] [--sheet=<dir>] [--report]
// (serves the branch on PORT and master on PORT+1 itself). Prints one line per check; "GATES80: n passed, m failed".
import path from 'node:path';
import { writeFile, mkdir } from 'node:fs/promises';
import { ROOT, serve, masterTree, browserUp, openGame, ok, tally } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9870);
const args = process.argv.slice(2), report = args.includes('--report'), noMaster = args.includes('--nomaster');
const sheetDir = (args.find((a) => a.startsWith('--sheet=')) || '').slice(8) || null;
const modes = args.filter((a) => !a.startsWith('--'));
const want = (k) => !modes.length || modes.includes(k);
const only = (process.env.TOWNS || '').split(',').filter(Boolean);
const SCR = process.env.SCRATCH || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad';
const SIDES = ['N', 'E', 'S', 'W'];

// one town, in the page: the search, the walks and (draw) its picture
function auditTown(page, id, draw, old) {
  return page.evaluate(async ({ id, draw, old }) => {
    const { worldProbe } = await import('/js/clickmove.js');
    const g = __g, W = g.world, P = g.player, S = g.poiTowns.find((s) => s.id === id);
    g.godmode = true;
    W.preload(S.cx, S.cz);
    const SIDES = ['N', 'E', 'S', 'W'], probe = worldProbe(g, P), TAU = Math.PI * 2, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    let RM = 0; for (let k = 0; k < 144; k++) RM = Math.max(RM, S.rwA(k / 144 * TAU));
    const R = Math.ceil(RM + 32), N = 2 * R + 1, x0 = S.cx - R, z0 = S.cz - R, NN = N * N;
    const X = (c) => x0 + (c % N), Z = (c) => z0 + Math.floor(c / N);
    const ang = new Float32Array(NN), rel = new Float32Array(NN);
    for (let c = 0; c < NN; c++) { const dx = X(c) - S.cx, dz = Z(c) - S.cz, a = Math.atan2(dz, dx); ang[c] = a; rel[c] = Math.hypot(dx, dz) - S.rwA(a); }
    const nb = (c) => { const i = c % N, out = []; if (i > 0) out.push(c - 1); if (i < N - 1) out.push(c + 1); if (c >= N) out.push(c - N); if (c < NN - N) out.push(c + N); return out; };
    const bfs = (seeds, allow, par) => {
      const seen = new Uint8Array(NN), q = []; for (const s of seeds) { seen[s] = 1; q.push(s); }
      for (let h = 0; h < q.length; h++) { const c = q[h]; for (const d of nb(c)) if (!seen[d] && allow(d) && probe.seg(X(c), Z(c), X(d), Z(d))) { seen[d] = 1; par[d] = c; q.push(d); } }
      return seen;
    };
    // the start: the standable cell nearest the square
    let start = -1; const ci = Math.round(S.cx - x0), cj = Math.round(S.cz - z0);
    for (let d = 0; d < 20 && start < 0; d++) for (let a = 0; a < 16 && start < 0; a++) { const i = ci + Math.round(Math.cos(a / 16 * TAU) * d), j = cj + Math.round(Math.sin(a / 16 * TAU) * d); if (probe.stand(x0 + i, z0 + j)) start = j * N + i; }
    const par1 = new Int32Array(NN).fill(-1), in1 = bfs([start], (c) => rel[c] <= .3, par1);
    // openings: reached cells on the wall line, clustered along it (4 m of wall between two of them parts them)
    const band = []; for (let c = 0; c < NN; c++) if (in1[c] && rel[c] >= -.6) band.push(c);
    band.sort((a, b) => ang[a] - ang[b]);
    // (a wide opening that spans two sides counts on each: it is parted where the side changes)
    const sideOf = (a) => SIDES[((Math.round(wrap(a + Math.PI / 2) / (Math.PI / 2)) % 4) + 4) % 4];
    const cl = []; for (const c of band) { const L = cl[cl.length - 1]; if (L && wrap(ang[c] - ang[L.at(-1)]) * S.rwA(ang[c]) < 4 && sideOf(ang[c]) === sideOf(ang[L[0]])) L.push(c); else cl.push([c]); }
    if (cl.length > 1 && sideOf(ang[cl[0][0]]) === sideOf(ang[cl.at(-1)[0]]) && (ang[cl[0][0]] + Math.PI) * S.rwA(-Math.PI) + (Math.PI - ang[cl.at(-1).at(-1)]) * S.rwA(Math.PI) < 4) cl[0] = cl.pop().concat(cl[0]); // across the angle's seam
    const exits = [];
    for (const cells of cl) {
      let sx = 0, sz = 0; for (const c of cells) { sx += Math.cos(ang[c]); sz += Math.sin(ang[c]); }
      const a = Math.atan2(sz, sx), rw = S.rwA(a), wide = cells.length > 1 ? Math.max(...cells.map((c) => Math.abs(wrap(ang[c] - a)))) * 2 * rw + 1 : 1;
      const win = (wide / 2 + 30) / rw, par2 = new Int32Array(NN).fill(-1), in2 = bfs(cells, (c) => rel[c] >= -.6 && rel[c] <= 32 && Math.abs(wrap(ang[c] - a)) <= win, par2);
      let goal = -1, far = -Infinity; for (let c = 0; c < NN; c++) if (in2[c] && rel[c] > far) { far = rel[c]; goal = c; if (rel[c] >= 15 && Math.abs(wrap(ang[c] - a)) < win * .7) break; }
      const e = { a: +(a * 180 / Math.PI).toFixed(1), side: sideOf(a), wide: Math.round(wide), out: far >= 15, far: Math.round(far), x: Math.round(S.cx + Math.cos(a) * rw), z: Math.round(S.cz + Math.sin(a) * rw) };
      if (e.out) { const pth = []; for (let c = goal; c >= 0 && !cells.includes(c); c = par2[c]) pth.push(c); let c = pth.length ? par2[pth.at(-1)] : goal; for (; c >= 0; c = par1[c]) pth.push(c); e.path = pth.reverse(); }
      exits.push(e);
    }
    // a side with no way out: the sea or a cliff past its wall?
    const sides = {};
    for (const [k, s] of SIDES.entries()) {
      const mine = exits.filter((e) => e.out && e.side === s);
      let dry = 0, n = 0; for (let d = -44; d <= 44; d += 2) { const a = (k - 1) * Math.PI / 2 + d * Math.PI / 180, r = S.rwA(a) + 15, x = S.cx + Math.cos(a) * r, z = S.cz + Math.sin(a) * r; n++; if (probe.stand(x, z) && probe.edge(x - Math.cos(a), z - Math.sin(a), x, z)) dry++; }
      sides[s] = { n: mine.length, dry: Math.round(dry / n * 100), blocked: dry / n < 1 / 3 };
    }
    // walk one way out per side with her own steps along the found route
    const walked = {};
    for (const s of SIDES) {
      const e = exits.filter((q) => q.out && q.side === s).sort((a, b) => a.path.length - b.path.length)[0]; if (!e) continue;
      P.pos.set(X(e.path[0]), 0, Z(e.path[0])); W.resolve(P.pos, P.radius); P.snapGround();
      let went = 0, res = 'ok';
      for (let i = 2; i < e.path.length + 2 && res === 'ok'; i += 2) {
        const c = e.path[Math.min(i, e.path.length - 1)], tx = X(c), tz = Z(c);
        for (let k = 0; k < 40; k++) {
          const dx = tx - P.pos.x, dz = tz - P.pos.z, d = Math.hypot(dx, dz); if (d < .35) break;
          const ox = P.pos.x, oz = P.pos.z; P.moveBy(dx / d * Math.min(.4, d), dz / d * Math.min(.4, d)); const m = Math.hypot(P.pos.x - ox, P.pos.z - oz); went += m;
          if (W.depthAt(P.pos.x, P.pos.z) > 1.05) { res = 'water'; break; }
          if (m < .02) { res = 'stuck'; break; }
        }
      }
      const r = Math.hypot(P.pos.x - S.cx, P.pos.z - S.cz) - S.rwAt(P.pos.x, P.pos.z);
      walked[s] = { res, went: Math.round(went), past: Math.round(r), at: [Math.round(e.x), Math.round(e.z)], okay: res === 'ok' && r >= 12 && went <= 3 * RM + 60 };
    }
    for (const e of exits) delete e.path;
    const gates = S.lots.filter((l) => l.type === 'cityGate').map((l) => ({ x: Math.round(l.x), z: Math.round(l.z), exit: !!l.exit }));
    const out = { id, kind: S.p.kind, big: S.big, rw: Math.round(RM), exits, sides, walked, gates, exitNotes: S.exitNotes || null };
    if (draw) { // the picture: 2 px a metre, north up
      const K = 2, cv = document.createElement('canvas'); cv.width = cv.height = N * K; const x = cv.getContext('2d'), im = x.createImageData(N * K, N * K);
      for (let c = 0; c < NN; c++) {
        const wx = X(c), wz = Z(c), wet = W.depthAt(wx, wz) > .35, st = probe.stand(wx, wz) || (!wet && !W.collide.blocked(wx, wz, P.radius));
        const col = in1[c] ? [232, 214, 170] : wet ? [70, 120, 170] : !st ? [70, 64, 60] : [150, 170, 120];
        for (let u = 0; u < K; u++) for (let v = 0; v < K; v++) { const p = ((Math.floor(c / N) * K + v) * N * K + (c % N) * K + u) * 4; im.data[p] = col[0]; im.data[p + 1] = col[1]; im.data[p + 2] = col[2]; im.data[p + 3] = 255; }
      }
      x.putImageData(im, 0, 0);
      const px = (wx) => (wx - x0) * K, pz = (wz) => (wz - z0) * K;
      x.strokeStyle = 'rgba(0,0,0,.35)'; x.setLineDash([4, 4]); x.beginPath(); for (let k = 0; k <= 144; k++) { const a = k / 144 * TAU, r = S.rwA(a); x.lineTo(px(S.cx + Math.cos(a) * r), pz(S.cz + Math.sin(a) * r)); } x.stroke(); x.setLineDash([]);
      const isOld = (e) => (old || []).some((o) => o.out && Math.abs(wrap((o.a - e.a) * Math.PI / 180)) * S.rwA(e.a * Math.PI / 180) < 9);
      for (const e of exits) {
        const a = e.a * Math.PI / 180, r = S.rwA(a), fresh = e.out && old && !isOld(e);
        x.lineWidth = 5; x.strokeStyle = !e.out ? '#c03030' : fresh ? '#10b030' : '#f08c00';
        x.beginPath(); x.arc(px(S.cx + Math.cos(a) * r), pz(S.cz + Math.sin(a) * r), 11, 0, TAU); x.stroke();
        if (e.out) { x.beginPath(); x.moveTo(px(S.cx + Math.cos(a) * (r + 6)), pz(S.cz + Math.sin(a) * (r + 6))); x.lineTo(px(S.cx + Math.cos(a) * (r + 22)), pz(S.cz + Math.sin(a) * (r + 22))); x.stroke(); }
      }
      x.fillStyle = '#000'; x.font = 'bold 22px sans-serif'; x.fillText('N', N * K / 2 - 8, 24);
      out.png = cv.toDataURL('image/png');
    }
    return out;
  }, { id, draw, old });
}

const summary = (r) => SIDES.map((s) => `${s}${r.sides[s].n}${r.sides[s].blocked ? '(sea/cliff)' : ''}`).join(' ');
async function runMode(browser, port, mode, tag, draw, oldBy) {
  const { page, ctx, errors } = await openGame(browser, port, { mode, label: tag });
  const ids = (await page.evaluate(() => __g.poiTowns.filter((S) => S.Rw).map((S) => S.id))).filter((id) => !only.length || only.includes(id));
  const res = {};
  // what must not move (RULE ZERO): every town's lots but its walls and gates, its spots, trees and crowd, the hamlets,
  // waystones, docks and every interactable (shops, quest objects, NPC talk spots), as one rounded list per town
  // (BETA ONLINE adds its own talk spots a moment after the start, social/craft/statue: wait until their count holds still)
  for (let k = 0, last = -1; k < 20; k++) { const n = await page.evaluate(() => (__g.interactables || []).filter((i) => i.pos.x || i.pos.z).length); if (n === last) break; last = n; await new Promise((r) => setTimeout(r, 2500)); }
  res.__keep = await page.evaluate((DUMPIT) => {
    const g = __g, r = (v) => Math.round(v * 100) / 100, out = {};
    for (const S of g.poiTowns) out[S.id] = JSON.stringify({ lots: S.lots.filter((l) => l.type !== 'cityWall' && l.type !== 'cityGate').map((l) => [l.type, r(l.x), r(l.z), r(l.ry || 0)]), spots: S.spots, trees: S.trees.map((t) => [r(t.x), r(t.z)]), crowd: S.crowd, folk: (S.folk || []).map((f) => [f.role, f.i]) });
    out.__hamlets = JSON.stringify((g.poiHamlets || []).map((H) => H.lots.map((l) => [l.type, r(l.x), r(l.z)])));
    out.__waystones = JSON.stringify(g.waystones.map((w) => [w.id, r(w.x), r(w.z)]));
    out.__docks = JSON.stringify(g.docks.map((d) => [r(d.x), r(d.z)]));
    out.__interactables = JSON.stringify((g.interactables || []).map((i) => [i.kind, r(i.pos.x), r(i.pos.z)]).sort());
    if (DUMPIT) out.__dump = (g.interactables || []).map((i) => [i.kind, r(i.pos.x), r(i.pos.z), String(i.label?.en ?? i.label ?? '').slice(0, 30)]);
    out.__walls = Object.fromEntries(g.poiTowns.map((S) => [S.id, S.lots.filter((l) => l.type === 'cityWall' || l.type === 'cityGate').map((l) => [l.type, r(l.x), r(l.z), !!l.exit])]));
    return out;
  }, !!process.env.DUMPIT);
  if (process.env.DUMPIT) { console.log(tag, JSON.stringify(res.__keep.__dump)); delete res.__keep.__dump; }
  for (const id of ids) {
    const r = await auditTown(page, id, draw, oldBy?.[id]?.exits || null); res[id] = r;
    console.log(`  ${tag} ${id.padEnd(10)} exits out: ${r.exits.filter((e) => e.out).length} (openings ${r.exits.length})  ${summary(r)}${r.exitNotes ? '  ' + r.exitNotes.join('; ') : ''}`);
    if (report) for (const e of r.exits) console.log('     ', JSON.stringify(e));
  }
  await ctx.close();
  return { res, errors };
}

const browser = await browserUp();
const srv = [await serve(ROOT, PORT)];
let master = null;
if (!noMaster) { const ref = process.env.MASTER || 'master'; const dir = await masterTree(ref, path.join(SCR, 'gates80-master')); srv.push(await serve(dir, PORT + 1)); master = dir; }
for (const mode of ['campaign', 'online']) {
  if (!want(mode)) continue;
  const before = master ? (await runMode(browser, PORT + 1, mode, 'master', false)).res : null;
  const { res: after, errors } = await runMode(browser, PORT, mode, 'branch', !!sheetDir && mode === 'campaign', before);
  if (before) {
    const K = before.__keep, A = after.__keep;
    const moved = Object.keys(K).filter((k) => k !== '__walls' && k !== '__dump' && K[k] !== A[k]);
    ok(`${mode}: nothing but walls and gates differs from master (lots, spots, trees, crowds, folk, hamlets, waystones, docks, interactables)`, !moved.length, moved);
    // the walls and gates: master's that are gone are walls only, and only where a new gate now stands
    const bad = [];
    for (const id of Object.keys(K.__walls)) {
      const key = (q) => q.slice(0, 3).join(), now = new Set(A.__walls[id].map(key)), news = A.__walls[id].filter((q) => q[3]);
      for (const q of K.__walls[id]) if (!now.has(key(q)) && (q[0] !== 'cityWall' || !news.some((n) => Math.hypot(n[1] - q[1], n[2] - q[2]) < 14))) bad.push([id, ...q]);
    }
    ok(`${mode}: master's walls and gates all stand, but the wall stretches the new gates replace`, !bad.length, bad.slice(0, 6));
  }
  delete after.__keep; if (before) delete before.__keep;
  for (const [id, r] of Object.entries(after)) {
    const b = before?.[id];
    if (b) console.log(`  ${mode} ${id}: before ${b.exits.filter((e) => e.out).length} ways out [${summary(b)}] -> after ${r.exits.filter((e) => e.out).length} [${summary(r)}]`);
    const missing = SIDES.filter((s) => !r.sides[s].n && !r.sides[s].blocked);
    ok(`${mode}: ${id}: a way out on every side that is not sea or cliff`, !missing.length, missing.length ? { missing, sides: r.sides } : '');
    const bad = Object.entries(r.walked).filter(([, w]) => !w.okay);
    ok(`${mode}: ${id}: she walks out through each side (${Object.keys(r.walked).join('')})`, !bad.length, bad.length ? Object.fromEntries(bad) : '');
    if (b) ok(`${mode}: ${id}: no way out lost`, r.exits.filter((e) => e.out).length >= b.exits.filter((e) => e.out).length);
    if (r.big === 3) ok(`${mode}: ${id}: a big city has two ways out on every open side`, SIDES.every((s) => r.sides[s].blocked || r.sides[s].n >= 2), r.sides);
  }
  ok(`${mode}: no page errors`, !errors.length, errors.slice(0, 3));
  if (sheetDir && mode === 'campaign') {
    await mkdir(sheetDir, { recursive: true });
    const items = Object.values(after);
    for (const r of items) await writeFile(path.join(sheetDir, `${r.id}.png`), Buffer.from(r.png.split(',')[1], 'base64'));
    // one sheet: every town at the same scale, with its before -> after line
    const page = await (await browser.newContext({ viewport: { width: 800, height: 600 } })).newPage();
    const url = await page.evaluate(async ({ items, before }) => {
      const imgs = await Promise.all(items.map((r) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = r.png; })));
      const cols = 4, cw = 560, ch = 600, cv = document.createElement('canvas'); cv.width = cols * cw; cv.height = Math.ceil(items.length / cols) * ch + 70;
      const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height);
      x.fillStyle = '#000'; x.font = 'bold 26px sans-serif'; x.fillText('City exits (gates80): orange = exit before, green = new exit, red = opening that leads nowhere. Light = where she walks from the square.', 16, 40);
      items.forEach((r, k) => {
        const i = imgs[k], s = Math.min(1, 520 / i.width), ox = (k % cols) * cw + 20, oy = 70 + Math.floor(k / cols) * ch;
        x.drawImage(i, ox, oy + 40, i.width * s, i.height * s);
        const n = (q) => q ? q.exits.filter((e) => e.out).length : '?';
        x.fillStyle = '#000'; x.font = 'bold 20px sans-serif'; x.fillText(`${r.id}  exits ${n(before?.[r.id])} -> ${n(r)}`, ox, oy + 28);
      });
      return cv.toDataURL('image/png');
    }, { items, before });
    await writeFile(path.join(sheetDir, 'city-exits-sheet.png'), Buffer.from(url.split(',')[1], 'base64'));
    await page.context().close();
    console.log('  sheet ->', sheetDir);
  }
}
await browser.close();
for (const s of srv) s.close();
const { pass, fail } = tally();
console.log(`GATES80: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
