// WORLD LEVELS (Roy 09.11, branch lvl51): the developer overlay of the city-based monster levels, as a script (the concept's section 13: a static report,
// nothing is written to the game or the DB).
//   node tools/world_levels.mjs                 the table per city and ring (text)
//   node tools/world_levels.mjs --csv           the same as CSV
//   node tools/world_levels.mjs --maps [outdir] the PNG maps (world, early lands, slope) + docs/world-progression/level-map.svg
//   node tools/world_levels.mjs --old           the same with ?lvl51=0 (the levels as master has them), for the before/after
// The level it draws is the REAL one: online/bestiary.js bandAt (the city profile, the rings, the snow peaks and the rim), at the species' own levels.
import { writeFileSync, mkdirSync } from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (args.includes('--old')) globalThis.location = { search: '?lvl51=0', href: '' };
export async function boot() {
  const R = ROOT + '/js/';
  const T = await import(R + 'terrain.js'), OL = await import(R + 'online/levels.js'), OB = await import(R + 'online/bestiary.js'), CP = await import(R + 'cityprofile.js');
  T.initTerrain?.();
  OL.setStart({ x: 51, z: -476 });
  const warn = console.warn; console.warn = () => {};
  const META = {};
  OB.install({}, { ETYPES: {}, META, BESTIARY: {}, SPECIES: [], PLANS: {}, ABIL: {}, FEATS: {}, MD: { setCaveHook() {} }, levels: OL, terrain: T });
  console.warn = warn;
  for (const r of OB.ROWS) META[r.id] = { pk: [1, 2], groupingType: 'pack' }; // (the species' group sizes: not needed here, listAt skips a row without a META)
  return { T, OL, OB, CP };
}
// the species level a spot would draw: the weighted median of the band's day species (what listAt offers there)
export function speciesAt(OB, x, z, biome = null) {
  const { B, L, list } = OB.listAt(x, z, biome, false);
  const rows = list.map((e) => [OB.BY_ID[e[0]].lv, e[1]]).sort((a, b) => a[0] - b[0]);
  const tot = rows.reduce((s, r) => s + r[1], 0); let c = 0, med = L;
  for (const r of rows) { c += r[1]; if (c >= tot / 2) { med = r[0]; break; } }
  return { band: B.id, L, med, lo: rows[0]?.[0] ?? L, hi: rows[rows.length - 1]?.[0] ?? L };
}
const dry = (T, x, z) => T.inWorld(x, z) && T.coastDist(x, z) > 6 && T.heightAt(x, z) > 1.2;
// the ring table of a city: the monster level at e metres out of its edge, on land, the median over the 16 directions
export function ringTable(ctx, id, es = [0, 30, 100, 250, 500, 800, 1200]) {
  const { T, OB } = ctx, p = T.PLACES[id], out = {};
  for (const e of es) {
    const v = [];
    for (let a = 0; a < 16; a++) { const t = a / 16 * Math.PI * 2, x = p.x + Math.cos(t) * ((p.r || 40) + e), z = p.z + Math.sin(t) * ((p.r || 40) + e); if (dry(T, x, z)) v.push(OB.bandAt(x, z).L); }
    out[e] = v.length ? v.sort((a, b) => a - b)[v.length >> 1] : null;
  }
  return out;
}
export function cityRows(ctx) {
  const { T, OB, CP } = ctx;
  return CP.CITIES.map((c) => {
    const p = T.PLACES[c.id]; if (!p) return null;
    const rt = ringTable(ctx, c.id), sp = speciesAt(OB, p.x + (p.r || 40) + 30, p.z);
    return { id: c.id, name: p.name?.en || p.name || c.id, kind: p.kind, tier: c.tier, A: c.A, B: c.B, r: p.r, x: Math.round(p.x), z: Math.round(p.z), ...Object.fromEntries(Object.entries(rt).map(([e, v]) => ['e' + e, v])), band: sp.band };
  }).filter(Boolean);
}

// ------------------------------------------------------------------ PNG / SVG
function png(w, h, rgb) {
  const crc = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return (b) => { let c = ~0; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; }; })();
  const chunk = (ty, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(ty, 4); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}
const hsv = (h, s, v) => { const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)].map((x) => Math.round(x * 255)); };
// the level colour: green (1) -> yellow (20) -> red (60) -> magenta (120) -> blue/purple (300), by the square root of the level
export const colour = (L) => { const t = Math.sqrt(Math.max(0, Math.min(300, L)) / 300); return hsv(130 - 330 * t, .85, .95).map((c, i) => c); };
function raster(ctx, x0, z0, w, h, m, o = {}) {
  const { T, OB, CP } = ctx, rgb = Buffer.alloc(w * h * 3), L = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + (i + .5) * m, z = z0 + (j + .5) * m, o3 = (j * w + i) * 3;
    if (!T.inWorld(x, z) || T.heightAt(x, z) < 1.0) { rgb[o3] = 14; rgb[o3 + 1] = 30; rgb[o3 + 2] = 56; L[j * w + i] = NaN; continue; }
    let town = false; for (const p of T.placeList) if (p.x != null && p.kind !== 'sea' && p.r && Math.hypot(x - p.x, z - p.z) < p.r) { town = true; break; }
    if (town) { rgb[o3] = rgb[o3 + 1] = rgb[o3 + 2] = 245; L[j * w + i] = NaN; continue; }
    const lv = OB.bandAt(x, z).L; L[j * w + i] = lv; const c = colour(lv); rgb[o3] = c[0]; rgb[o3 + 1] = c[1]; rgb[o3 + 2] = c[2];
  }
  const px = (x, z) => [Math.round((x - x0) / m), Math.round((z - z0) / m)];
  const put = (i, j, c) => { if (i >= 0 && j >= 0 && i < w && j < h) { const q = (j * w + i) * 3; rgb[q] = c[0]; rgb[q + 1] = c[1]; rgb[q + 2] = c[2]; } };
  for (const rd of T.roads || []) { let prev = null; for (const q of rd.pts || []) { const [i, j] = px(q[0], q[1]); if (prev) { const n = Math.max(Math.abs(i - prev[0]), Math.abs(j - prev[1])); for (let k = 0; k <= n; k++) put(Math.round(prev[0] + (i - prev[0]) * k / (n || 1)), Math.round(prev[1] + (j - prev[1]) * k / (n || 1)), [40, 40, 40]); } prev = [i, j]; } }
  const sz = o.mark || 3;
  for (const c of CP.CITIES) { const p = T.PLACES[c.id]; if (!p) continue; const [i, j] = px(p.x, p.z), tc = hsv(c.tier * 30, 0, c.tier <= 1 ? 0 : .1 + c.tier * .05); for (let a = -sz; a <= sz; a++) for (let b = -sz; b <= sz; b++) put(i + a, j + b, Math.max(Math.abs(a), Math.abs(b)) === sz ? [0, 0, 0] : [255, 255, 255]); void tc; }
  if (o.legend) { for (let i = 0; i < Math.min(w, 300); i++) { const lv = 1 + (299 * (i / 299) ** 2), c = colour(lv); for (let j = h - 14; j < h - 4; j++) put(i + 10, j, c); } for (const t of [1, 10, 20, 30, 50, 100, 200, 300]) { const i = Math.round(Math.sqrt((t - 1) / 299) * 299) + 10; for (let j = h - 18; j < h - 4; j++) put(i, j, [0, 0, 0]); } }
  return { rgb, L };
}
export function writeMaps(ctx, outdir) {
  const { T, CP } = ctx, H = T.HALF, out = [];
  mkdirSync(outdir, { recursive: true });
  { const m = 20, n = Math.ceil(2 * H / m), r = raster(ctx, -H, -H, n, n, m, { legend: true, mark: 3 }); writeFileSync(path.join(outdir, 'level-map-world.png'), png(n, n, r.rgb)); out.push('level-map-world.png'); }
  { const m = 4, x0 = -900, z0 = -1400, w = 600, h = 450, r = raster(ctx, x0, z0, w, h, m, { legend: true, mark: 4 }), r2 = raster(ctx, x0 + 600 * 4 * 0 - 0, z0, w, h, m, {}); void r2;
    // the early lands: Athens, Piraeus, Corinth, Thebes, Elaia, the Temple (two 600 x 450 tiles side by side at 4 m a pixel would be 2400 m each: one tile covers x -900..1500)
    writeFileSync(path.join(outdir, 'level-map-early.png'), png(w, h, r.rgb)); out.push('level-map-early.png'); }
  { const m = 5, x0 = -200, z0 = -700, w = 1400 / m * 1, h = 1000 / m, r = raster(ctx, x0, z0, w, h, m, { legend: true, mark: 3 }); writeFileSync(path.join(outdir, 'level-map-early-zoom.png'), png(w, h, r.rgb)); out.push('level-map-early-zoom.png'); }
  { // the slope: levels per 200 m (the rule: at most 7 on a normal road), on a 20 m grid
    const m = 20, n = Math.ceil(2 * H / m), W = 10, r = raster(ctx, -H, -H, n, n, m, {}), rgb = Buffer.alloc(n * n * 3);
    let worst = 0, bad = 0, land = 0;
    for (let j = 0; j < n - W; j++) for (let i = 0; i < n - W; i++) {
      const a = r.L[j * n + i], b = r.L[j * n + i + W], c = r.L[(j + W) * n + i], q = (j * n + i) * 3;
      if (!(a === a) || !(b === b) || !(c === c)) { rgb[q] = rgb[q + 1] = rgb[q + 2] = 20; continue; }
      const s = Math.max(Math.abs(b - a), Math.abs(c - a)); land++; worst = Math.max(worst, s); if (s > 7) bad++;
      const col = s > 7 ? [255, 0, 0] : s > 5 ? [255, 160, 0] : s > 2 ? [90, 170, 90] : [40, 70, 40]; rgb[q] = col[0]; rgb[q + 1] = col[1]; rgb[q + 2] = col[2];
    }
    writeFileSync(path.join(outdir, 'level-map-slope.png'), png(n, n, rgb)); out.push('level-map-slope.png'); out.push(`slope: worst ${worst} levels/200m, ${bad} of ${land} cells over 7`);
  }
  return out;
}
export function writeSvg(ctx, file) {
  const { T, OB, CP } = ctx, H = T.HALF, m = 125, n = Math.ceil(2 * H / m), s = 0.1;
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="1000" height="1000"><rect width="${n}" height="${n}" fill="#0e1e38"/>`];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -H + (i + .5) * m, z = -H + (j + .5) * m; if (!T.inWorld(x, z) || T.heightAt(x, z) < 1.0) continue;
    const c = colour(OB.bandAt(x, z).L); parts.push(`<rect x="${i}" y="${j}" width="1.02" height="1.02" fill="rgb(${c})"/>`);
  }
  for (const c of CP.CITIES) { const p = T.PLACES[c.id]; if (!p) continue; const cx = (p.x + H) / m, cy = (p.z + H) / m; parts.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${Math.max(1.2, (p.r || 40) / m).toFixed(1)}" fill="#fff" stroke="#000" stroke-width=".25"/><text x="${(cx + 1.6).toFixed(1)}" y="${(cy - 1).toFixed(1)}" font-size="2.2" font-family="sans-serif" fill="#000" stroke="#fff" stroke-width=".35" paint-order="stroke">${c.id} T${c.tier}</text>`); }
  parts.push(`<text x="2" y="${n - 2}" font-size="2.6" font-family="sans-serif" fill="#fff">level colour: green 1 - yellow 20 - red 60 - magenta 120 - blue 300 (sqrt scale); white discs = towns (no hostile spawns); 125 m cells</text></svg>`); void s;
  writeFileSync(file, parts.join('\n'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ctx = await boot(), rows = cityRows(ctx), es = [0, 30, 100, 250, 500, 800, 1200];
  const hdr = ['id', 'name', 'kind', 'tier', 'A', 'B', 'r', ...es.map((e) => 'L@' + e + 'm'), 'band'];
  const line = (r) => [r.id, r.name, r.kind, r.tier, r.A, r.B, r.r, ...es.map((e) => r['e' + e]), r.band];
  if (args.includes('--csv')) { console.log(hdr.join(',')); for (const r of rows) console.log(line(r).map((v) => (String(v).includes(',') ? '"' + v + '"' : v)).join(',')); }
  else if (!args.includes('--maps')) { console.log(hdr.join('\t')); for (const r of rows) console.log(line(r).join('\t')); }
  if (args.includes('--maps')) {
    const outdir = args.find((a, i) => args[i - 1] === '--maps' && !a.startsWith('--')) || '/mnt/project-files/serpents-oath/previews';
    console.log(writeMaps(ctx, outdir).join('\n'));
    writeSvg(ctx, ROOT + '/docs/world-progression/level-map.svg'); console.log('svg written');
  }
}
