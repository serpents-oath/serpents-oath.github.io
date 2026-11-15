// body180 (Roy 15.11: "the neck is simply a tube: join it to the shoulders, growing out of the upper chest and narrower
// toward the head; the head a little less round"): checks the shaped neck and head of the shared humanoid (models.js
// humanoid: both heroes, the people of the world), in headless Chromium:
//   1. the neck is wider at its base than at its top (a trapezius slope on both sides), for both bodies
//   2. it is attached with no gap: its bottom ring is inside the chest and its top ring inside the head, in several poses
//      (idle, run, attack, sit, a head turn and a nod)
//   3. the head is a little taller than wide and narrower at the jaw than at the cheekbones; the face (eyes, brows, mouth)
//      still lies on it; a sample of every hair style and every head piece of the catalogue keeps the skull covered
//      (no skull vertex pokes through a helmet that covered it before) - see the sheets for the look
//   4. draw calls per hero with the rig batch on are what they were (DRAWS env: the number measured before the change)
//   PORT=9718 node tests/body180.mjs     (serves this folder itself on PORT)
//   SHOTS=<folder> TAG=before|after: also writes the contact sheets (front, side, back, select, helmet, hood)
// Prints one line per check and "BODY180: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/opt/node-tools/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9718);
const SHOTS = process.env.SHOTS || '', TAG = process.env.TAG || 'now';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };

// the page: the game's own modules, a pixel renderer like the game's (outline post), and the helpers the checks call
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#e8dcbc}</style></head><body><canvas id="out"></canvas>
<script type="module">
import * as THREE from '/js/three.module.min.js';
import * as W from '/js/weapons.js';
import '/js/rpg.js';
import * as C from '/js/catalog.js';
import { createRenderer } from '/js/render.js';
import { heroOf, settle } from '/js/online/heroes.js';
import { animateRig, setDress } from '/js/models.js';
import { batchRig } from '/js/rigbatch.js';
import { registerStaffItems } from '/js/online/staffitems.js';
import { installRogueGear } from '/js/online/jobs/rogue_gear.js';
import { installMageItems } from '/js/online/jobs/mage_items.js';
registerStaffItems(); try { installRogueGear({}); } catch (e) { console.warn(e); } try { installMageItems({}); } catch (e) { console.warn(e); }
const OUTF = { home: { f: 'f_white_dress', m: 'm_white_chiton' }, leather: { f: 'f_leather_dress', m: 'm_leather_chiton' }, dark: { f: 'f_dark_dress', m: 'm_dark_chiton' } };
const look = (body, hair, outfit = 'dark', skin = 'skin_2') => ({ body, hair: hair || (body === 'f' ? 'f_braids' : 'm_crop'), skin, outfit: OUTF[outfit][body], eyes: 'round', eye_color: 'blue', weapon: 'sword' });
const hero = (o) => {
  const gear = o.gear || undefined;
  const r = heroOf({ appearance: look(o.body, o.hair, o.outfit || 'dark', o.skin), gear, weapon: W.FISTS });
  if (o.dress) setDress(r, o.dress);
  return r;
};
const heads = () => { // every head piece of the catalogue (sets' helmets, the single pieces) and of the old gear table
  const ids = [];
  for (const id of C.BASE_IDS) { const d = C.BASES[id]; if (d && d.cat === 'helmet') ids.push(C.makeId(id, d.lvl)); }
  for (const [id, g] of Object.entries(W.GEAR)) if (g.slot === 'head') ids.push(id);
  return [...new Set(ids)];
};
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight('#fff4e0', '#5a4a6a', 1.35));
const key = new THREE.DirectionalLight('#fff0d8', 2.0); key.position.set(-3, 8, 6); scene.add(key);
const rim = new THREE.DirectionalLight('#b8ccff', .8); rim.position.set(4, -1, -4); scene.add(rim);
const RS = new Map(), rnd = (w, h) => { const k = w + 'x' + h; if (!RS.has(k)) { const cv = document.createElement('canvas'); const R = createRenderer(cv, { fixed: [w, h], alpha: true, fov: 8, outlinePx: 1 }); R.post.uniforms.vig.value = 0; R.cv = cv; RS.set(k, R); } return RS.get(k); };
// a tile: the rig r drawn w x h texels, looking at height cy (m above its feet) with half-height hh, from yaw
function shot(r, { w = 64, h = 64, cy = 1.6, hh = .32, yaw = 0, pitch = 0 } = {}) {
  const R = rnd(w, h); r.root.rotation.y = yaw; scene.add(r.root); scene.updateMatrixWorld(true);
  const cam = R.camera, dist = hh / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  cam.position.set(0, cy + Math.sin(pitch) * dist, Math.cos(pitch) * dist); cam.lookAt(0, cy, 0);
  R.render(scene); scene.remove(r.root); return R.cv;
}
// a sheet: rows x cols tiles (make(row, col) -> canvas), scaled up, with labels
function sheet(rows, cols, make, { up = 3, rowName = (i) => '', colName = (j) => '' } = {}) {
  const out = document.getElementById('out'); let tw = 0, th = 0; const tiles = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const t = make(i, j); const c = document.createElement('canvas'); if (t) { c.width = t.width; c.height = t.height; c.getContext('2d').drawImage(t, 0, 0); tw = t.width; th = t.height; } tiles.push(c); }
  const LW = 110, TOP = 14; out.width = LW + cols * tw * up; out.height = TOP + rows * th * up;
  const o = out.getContext('2d'); o.imageSmoothingEnabled = false; o.fillStyle = '#e8dcbc'; o.fillRect(0, 0, out.width, out.height);
  o.fillStyle = '#2a1a10'; o.font = '11px monospace'; o.textAlign = 'center';
  for (let j = 0; j < cols; j++) o.fillText(colName(j), LW + j * tw * up + tw * up / 2, 11);
  o.textAlign = 'left';
  for (let i = 0; i < rows; i++) { o.fillText(rowName(i), 4, TOP + i * th * up + th * up / 2); for (let j = 0; j < cols; j++) { const t = tiles[i * cols + j]; if (t.width) o.drawImage(t, 0, 0, tw, th, LW + j * tw * up, TOP + i * th * up, tw * up, th * up); } }
  return out.toDataURL('image/jpeg', .8);
}
window.B = { THREE, W, C, hero, heads, shot, sheet, settle, animateRig, batchRig, rnd, scene, setDress };
window.__ready = true;
</script></body></html>`;

const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/__body180.html') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(PAGE); }
  const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(`http://127.0.0.1:${PORT}/__body180.html${process.env.Q || ''}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ready, null, { timeout: 300000 });
  if (process.env.MODE === 'probe') { console.log(await page.evaluate(() => JSON.stringify(B.heads()))); process.exit(0); }

  // ---- the numbers
  const m = await page.evaluate(() => {
    const { THREE, hero, settle, animateRig } = B, out = {};
    const neckOf = (r) => r.torso.children.find((o) => o.userData.neck180) || r.torso.children.find((o) => o.isMesh && o.geometry.parameters?.radiusTop === .06 && o.geometry.parameters?.height === .1);
    const ray = new THREE.Raycaster(), dirs = [new THREE.Vector3(1, .13, .07).normalize(), new THREE.Vector3(-.2, .9, .3).normalize(), new THREE.Vector3(.1, -.3, -1).normalize()];
    const inside = (p, mesh) => { // odd crossings of the closed surface along three rays (both faces counted), by majority
      const tmp = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); tmp.matrixWorld.copy(mesh.matrixWorld); tmp.matrixAutoUpdate = false;
      let v = 0; for (const d of dirs) { ray.set(p, d); ray.far = 5; v += ray.intersectObject(tmp, false).length % 2; } return v >= 2;
    };
    const rings = (r) => { // the neck's lowest and highest vertices (world), and its widths there (torso space)
      const n = neckOf(r), pa = n.geometry.attributes.position, v = new THREE.Vector3(), P = [];
      n.updateWorldMatrix(true, false); r.torso.updateWorldMatrix(true, false);
      const inv = r.torso.matrixWorld.clone().invert();
      for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(n.matrixWorld); const t = v.clone().applyMatrix4(inv); P.push([v.clone(), t]); }
      const ys = P.map((p) => p[1].y), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const lo = P.filter((p) => p[1].y < y0 + .004), hi = P.filter((p) => p[1].y > y1 - .004);
      const wid = (S) => Math.max(...S.map((p) => p[1].x)) - Math.min(...S.map((p) => p[1].x));
      const dep = (S) => Math.max(...S.map((p) => p[1].z)) - Math.min(...S.map((p) => p[1].z));
      // the width a little above the chest's top (where it shows): the slope of the shoulders
      const band = (y) => P.filter((p) => Math.abs(p[1].y - y) < .008);
      return { lo, hi, wLo: wid(lo), wHi: wid(hi), dLo: dep(lo), wAt600: band(.6).length ? wid(band(.6)) : 0, wAt66: band(.66).length ? wid(band(.66)) : 0, verts: pa.count };
    };
    const POSES = { idle: { moving: false, calm: true }, run: { moving: true, run: true }, attack: { attackT: .45 }, sit: { sit: true } };
    for (const body of ['f', 'm']) for (const dress of ['war', 'bare', 'home']) {
      const res = out[body + '_' + dress] = {};
      for (const [pn, st] of Object.entries(POSES)) for (const hv of [[0, 0], [.6, 0], [-.6, .3], [0, -.3]]) {
        const r = hero({ body, dress }); r.phase = 0;
        const s = { ...st }; for (let f = 0; f < 40; f++) { if (st.attackT !== undefined) s.attackT = Math.min(.45, f / 30 * .45); animateRig(r, 1 / 60, s); }
        r.head.rotation.y += hv[0]; r.head.rotation.x += hv[1];
        r.root.updateMatrixWorld(true);
        const R = rings(r), chest = r.torso.children[1];
        const loIn = R.lo.filter((p) => inside(p[0], chest)).length / R.lo.length, hiIn = R.hi.filter((p) => inside(p[0], r.skull)).length / R.hi.length;
        const k = pn + (hv[0] || hv[1] ? `@${hv}` : '');
        res[k] = { loIn: +loIn.toFixed(2), hiIn: +hiIn.toFixed(2) };
        if (pn === 'idle' && !hv[0] && !hv[1]) Object.assign(res, { wLo: +R.wLo.toFixed(3), wHi: +R.wHi.toFixed(3), w600: +R.wAt600.toFixed(3), w66: +R.wAt66.toFixed(3), verts: R.verts });
      }
      // the skull: its extent (head space) and its width at the cheekbones and at the jaw
      const r = hero({ body, dress }); r.root.updateMatrixWorld(true);
      const sk = r.skull, pa = sk.geometry.attributes.position, v = new THREE.Vector3(), H = [];
      sk.updateMatrix(); for (let i = 0; i < pa.count; i++) H.push(v.fromBufferAttribute(pa, i).applyMatrix4(sk.matrix).clone());
      const ext = (f) => Math.max(...H.map(f)) - Math.min(...H.map(f)), at = (y) => { const S = H.filter((p) => Math.abs(p.y - y) < .03); return S.length ? Math.max(...S.map((p) => Math.abs(p.x))) * 2 : 0; };
      Object.assign(res, { skW: +ext((p) => p.x).toFixed(3), skH: +ext((p) => p.y).toFixed(3), skD: +ext((p) => p.z).toFixed(3), cheek: +at(.17).toFixed(3), jaw: +at(.07).toFixed(3), skVerts: pa.count });
      // the face lies on the skull: eye pivots and the mouth no farther than 6 mm off its surface (front ray)
      const off = (o) => { o.updateWorldMatrix(true, false); const p = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld), d = new THREE.Vector3(0, 0, -1).transformDirection(r.head.matrixWorld);
        const tmp = new THREE.Mesh(sk.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); tmp.matrixWorld.copy(sk.matrixWorld); tmp.matrixAutoUpdate = false;
        ray.set(p.clone().addScaledVector(d, -.05), d); ray.far = .2; const h = ray.intersectObject(tmp, false)[0]; return h ? +(h.distance - .05).toFixed(4) : null; };
      res.face = [...r.eyes, r.mouth].map(off);
      // the old skull (a ball of radius .2 scaled 1, 1.08, .98) holds the new one: nothing of it reaches out farther than before
      let out1 = 0; for (const p of H) { const q = ((p.x) / .2) ** 2 + ((p.y - .19) / .216) ** 2 + (p.z / .196) ** 2; if (q > 1.0004) out1++; }
      res.skOut = out1;
    }
    return out;
  });
  for (const [k, v] of Object.entries(m)) console.log(k, JSON.stringify(v));
  for (const [k, v] of Object.entries(m)) {
    ok(`${k}: the neck's base is wider than its top`, v.wLo > v.wHi * 1.8 && v.w600 > v.w66 * 1.4, { wLo: v.wLo, wHi: v.wHi, w600: v.w600, w66: v.w66 });
    const bad = Object.entries(v).filter(([p, q]) => q && typeof q === 'object' && 'loIn' in q && (q.loIn < 1 || q.hiIn < 1));
    ok(`${k}: the neck is inside the chest at its base and inside the head at its top in every pose`, !bad.length, Object.fromEntries(bad));
    ok(`${k}: the head is taller than wide and narrower at the jaw`, v.skH > v.skW * 1.1 && v.jaw > .1 && v.jaw < v.cheek * .93, { skW: v.skW, skH: v.skH, cheek: v.cheek, jaw: v.jaw });
    ok(`${k}: the face lies on the skull`, v.face.every((d) => d !== null && Math.abs(d) < .006), v.face);
    ok(`${k}: the skull nowhere reaches past the old one (hair, helmets and hoods that fitted it still cover it)`, v.skOut === 0, v.skOut);
  }

  // ---- draw calls per hero, rig batch on (DRAWS="f_war=..,m_war=.." from the run before the change: unchanged)
  const draws = await page.evaluate(async () => {
    const { hero, animateRig, rnd, scene } = B, R = rnd(64, 64), out = {};
    for (const body of ['f', 'm']) for (const dress of ['war', 'bare']) {
      const r = hero({ body, dress }); scene.add(r.root); R.camera.position.set(0, 1.2, 25); R.camera.lookAt(0, 1, 0);
      for (let f = 0; f < 60; f++) { animateRig(r, 1 / 60, { moving: false, calm: true }); R.render(scene); await new Promise((q) => requestAnimationFrame(q)); } // (the batch checks once a frame)
      R.renderer.info.autoReset = false; R.renderer.info.reset(); R.render(scene); out[body + '_' + dress] = R.renderer.info.render.calls; R.renderer.info.autoReset = true;
      scene.remove(r.root);
    }
    return out;
  });
  console.log('draws', JSON.stringify(draws));
  for (const kv of (process.env.DRAWS || 'f_war=9,f_bare=10,m_war=9,m_bare=10').split(',')) { const [k, n] = kv.split('='); ok(`${k}: draw calls with the rig batch unchanged`, draws[k] === +n, { before: +n, now: draws[k] }); }

  // ---- the sheets
  if (SHOTS) {
    await mkdir(SHOTS, { recursive: true });
    const save = async (name, js) => { if (process.env.SHEETS && !process.env.SHEETS.split(',').includes(name)) return; const url = await page.evaluate(js); const f = path.join(SHOTS, `body180_${name}_${TAG}.jpg`); await writeFile(f, Buffer.from(url.split(',')[1], 'base64')); console.log('sheet', f); };
    const views = { front: 0, side: Math.PI / 2, back: Math.PI };
    for (const [vn, yaw] of Object.entries(views)) await save(vn, `(() => {
      const rows = [['f','f_braids','war'],['f','f_bun','home'],['f','f_loose','bare'],['m','m_crop','war'],['m','m_curls','home'],['m','m_locks','bare']];
      const cols = [0, .35];
      return B.sheet(rows.length, 4, (i, j) => { const [body, hair, dress] = rows[i], r = B.hero({ body, hair, dress: j < 2 ? dress : j === 2 ? 'war' : 'bare' });
        if (j === 3) B.setDress(r, 'home'); B.settle(r, 30); return B.shot(r, { w: 80, h: 80, cy: 1.5, hh: .4, yaw: ${yaw} + (j % 2 ? .35 : 0), pitch: j % 2 ? .15 : 0 }); },
        { up: 3, rowName: (i) => rows[i].join(' '), colName: (j) => ['as worn', 'as worn, above', 'war', 'home'][j] });
    })()`);
    await save('helmet', `(() => { const H = B.heads().filter((id) => !/nightthief|hecate|asclepius/.test(id)), cols = 6, rows = Math.ceil(H.length / cols) * 2;
      return B.sheet(rows, cols, (i, j) => { const k = Math.floor(i / 2) * cols + j; if (k >= H.length) return null; const body = i % 2 ? 'm' : 'f';
        const r = B.hero({ body, gear: { head: H[k] }, dress: 'war' }); B.settle(r, 30); return B.shot(r, { w: 64, h: 64, cy: 1.6, hh: .4, yaw: .45 }); },
        { up: 2, rowName: (i) => (i % 2 ? 'M ' : 'F ') + (Math.floor(i / 2) * 6 + 1) + '-' + (Math.floor(i / 2) * 6 + 6), colName: (j) => '' }); })()`);
    // hoods with their robes, the heaviest armour, and capes (back slot), all round
    await save('hood', `(() => { const caps = B.C.BASE_IDS.filter((id) => B.C.BASES[id].cape), H = [...B.heads().filter((id) => /nightthief|hecate|asclepius/.test(id)), 'set_titans_helmet', 'set_chaos_helmet', caps[0], caps[caps.length - 1]], Y = [0, .8, Math.PI / 2, Math.PI * .8, Math.PI];
      return B.sheet(H.length * 2, Y.length, (i, j) => { const body = i % 2 ? 'm' : 'f', id = H[Math.floor(i / 2)], cape = B.C.BASES[id]?.cape, set = id.replace(/@.*/, '').replace('_helmet', '_body');
        const r = B.hero({ body, gear: cape ? { back: id } : { head: id, body: B.C.BASES[set] ? set : null }, dress: 'war' }); B.settle(r, 30); return B.shot(r, { w: 72, h: 72, cy: 1.58, hh: .42, yaw: Y[j] }); },
        { up: 2, rowName: (i) => (i % 2 ? 'M ' : 'F ') + H[Math.floor(i / 2)].replace(/^set_|^sa_|_helmet$/g, ''), colName: (j) => ['front', '3/4', 'side', 'back 3/4', 'back'][j] }); })()`);
    // the people of the world share the body (cast.js): a few of them (not a deliverable; NPC=1)
    if (process.env.NPC) await save('npc', `(async () => { const K = await import('/js/cast.js'), L = [() => K.makeVillager(1), () => K.makeVillager(2), () => K.makeVillager(5), () => K.makeVillager(9), () => K.makeFisherman(), () => K.makeElder(), () => K.makeOracle()];
      return B.sheet(2, L.length, (i, j) => { const r = L[j](); B.settle(r, 20); return B.shot(r, { w: 72, h: 72, cy: 1.55 * (r.root.scale.x || 1), hh: .42, yaw: i ? .9 : 0 }); }, { up: 3 }); })()`);
    // the select screen's framing (whole figure, 3/4), and the game's own camera distance (a hero ~40 texels tall)
    await save('select', `(() => { const L = [['f','f_braids','war'],['m','m_crop','war'],['f','f_loose','home'],['m','m_curls','home']];
      return B.sheet(2, L.length, (i, j) => { const [body, hair, dress] = L[j], r = B.hero({ body, hair, dress }); B.settle(r, 30);
        return i ? B.shot(r, { w: 84, h: 150, cy: 1, hh: 3.2, yaw: .5, pitch: .55 }) : B.shot(r, { w: 84, h: 150, cy: 1, hh: 1.05, yaw: .4 }); },
        { up: 2, rowName: (i) => i ? 'game camera' : 'select', colName: (j) => L[j].join(' ') }); })()`);
  }
  ok('no page errors', !errs.length, errs.slice(0, 3));
} finally { await browser.close(); server.close(); }
console.log(`BODY180: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
