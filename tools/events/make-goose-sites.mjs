// THE GOLDEN GOOSE's chase sites (specialevents, Roy 19.11): real stretches of the world's own roads (terrain.js roads[].pts),
// just outside a town, where the goose runs up and down. The server picks one (private.goose_sites, it has no terrain of its
// own), so the rows are generated here from the game's terrain and written into the migration between
// "-- goose_sites:begin" and "-- goose_sites:end".
//   node tools/events/make-goose-sites.mjs           rewrite the block in the migration (then: node server/supabase/make-setup.mjs)
//   node tools/events/make-goose-sites.mjs --check   exit 1 when the migration's block (or setup.sql's copy) is not what the terrain makes
// A stretch: LEN metres of one road, from OUT metres past the town's radius outward, a point every STEP metres; dry, off
// every bridge, gentle (no step over RISE between two points), outside every other place's radius. tests/specialevents_sql.mjs
// runs --check and walks every point again.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as T from '../../js/terrain.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIG = path.join(ROOT, 'server/supabase/migrations/20261225100000_special_events.sql');
const SETUP = path.join(ROOT, 'server/supabase/setup.sql');
const BEGIN = '-- goose_sites:begin', END = '-- goose_sites:end';
export const SITE = { len: 90, step: 5, out: 14, rise: 1.3 };
// the towns the goose may visit (mainland places a player reaches on foot or by waystone; no island, no landmark of the story)
export const PLACES = ['athenai', 'piraeus', 'korinthos', 'thebai', 'delphoi', 'kirrha', 'argos', 'epidauros', 'stymphalos', 'sparta', 'olympia', 'larisa'];

const r1 = (v) => Math.round(v * 10) / 10;
// a road's points resampled every `step` metres, with the road index each came from
function resample(pts, step) {
  const out = [[pts[0][0], pts[0][1], 0]]; let need = step;
  for (let i = 1; i < pts.length; i++) {
    let ax = pts[i - 1][0], az = pts[i - 1][1]; const bx = pts[i][0], bz = pts[i][1];
    let d = Math.hypot(bx - ax, bz - az);
    while (d >= need) { const k = need / d; ax += (bx - ax) * k; az += (bz - az) * k; out.push([ax, az, i - 1]); d -= need; need = step; }
    need -= d;
  }
  return out;
}
// dry: no water over the ground here (waterLevelAt is the surface of whatever water there is, the sea's 0 under dry land too)
const dry = (x, z) => { const w = T.waterLevelAt(x, z); return w == null || T.heightAt(x, z) > w + .4; };
export function pointOk(x, z) { return Math.abs(x) < T.HALF - 50 && Math.abs(z) < T.HALF - 50 && dry(x, z) && T.roadAt(x, z) < 2.5; }
export function buildSites() {
  T.initTerrain();
  const all = Object.entries(T.PLACES).filter(([, p]) => p.x != null), sites = [];
  for (const id of PLACES) {
    const P = T.PLACES[id]; if (!P || P.x == null) continue;
    let best = null;
    T.roads.forEach((road, ri) => {
      const S = resample(road.pts, SITE.step), n = Math.round(SITE.len / SITE.step) + 1;
      const dist = (q) => Math.hypot(q[0] - P.x, q[1] - P.z);
      for (const dir of [1, -1]) {
        // the first point that leaves the town's edge going this way
        for (let i = dir > 0 ? 1 : S.length - 2; i > 0 && i < S.length - 1; i += dir) {
          if (!(dist(S[i - dir]) < P.r + SITE.out && dist(S[i]) >= P.r + SITE.out)) continue;
          const run = []; let ok = true;
          for (let k = 0; k < n && ok; k++) {
            const q = S[i + dir * k]; if (!q) { ok = false; break; }
            const h = T.heightAt(q[0], q[1]);
            ok = pointOk(q[0], q[1]) && !road.spans.some((sp) => q[2] >= sp.a - 2 && q[2] <= sp.b + 2)
              && !all.some(([oid, o]) => oid !== id && Math.hypot(q[0] - o.x, q[1] - o.z) < (o.r || 40) + 10)
              && dist(q) >= P.r + SITE.out - 1 && (!run.length || Math.abs(h - run[run.length - 1][2]) <= SITE.rise);
            run.push([r1(q[0]), r1(q[1]), h]);
          }
          if (ok && run.length === n && (!best || ri < best.ri)) best = { ri, pts: run.map((q) => [q[0], q[1]]) };
          break;
        }
      }
    });
    if (best) { const m = best.pts[best.pts.length >> 1]; sites.push({ id, place: id, x: m[0], z: m[1], pts: best.pts }); }
  }
  return sites;
}
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
export function sitesBlock(sites = buildSites()) {
  return [BEGIN,
    'insert into private.goose_sites (id, place, x, z, pts) values',
    sites.map((s) => `  (${q(s.id)}, ${q(s.place)}, ${s.x}, ${s.z}, ${q(JSON.stringify(s.pts))}::jsonb)`).join(',\n'),
    'on conflict (id) do update set place = excluded.place, x = excluded.x, z = excluded.z, pts = excluded.pts;',
    `delete from private.goose_sites where id not in (${sites.map((s) => q(s.id)).join(', ')});`,
    END].join('\n');
}
const blockOf = (text) => { const a = text.lastIndexOf(BEGIN), b = text.lastIndexOf(END); return a < 0 || b < a ? null : text.slice(a, b + END.length); };

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const sites = buildSites(), want = sitesBlock(sites);
  if (process.argv.includes("--list")) { for (const s of sites) console.log(s.id, s.x, s.z, s.pts.length); process.exit(0); }
  const mig = readFileSync(MIG, "utf8");
  if (process.argv.includes('--check')) {
    let bad = 0;
    for (const [f, text] of [[MIG, mig], [SETUP, readFileSync(SETUP, 'utf8')]]) { const have = blockOf(text); if (have !== want) { bad++; console.error(`stale: ${path.relative(ROOT, f)} (${have == null ? 'no block' : 'differs'})`); } }
    if (bad) process.exit(1);
    console.log(`goose sites: ${sites.length}, the SQL agrees`);
  } else {
    const have = blockOf(mig); if (have == null) { console.error('no goose_sites block in ' + MIG); process.exit(1); }
    writeFileSync(MIG, mig.replace(have, () => want));
    console.log(`written: ${path.relative(ROOT, MIG)} (${sites.length} sites); then: node server/supabase/make-setup.mjs`);
  }
}
