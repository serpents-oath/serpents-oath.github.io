// perf164: a top-down call tree of a CPU profile saved by tools/perf158.mjs (PSAVE=<path> PROF=cpu), inclusive ms per frame.
//   node tools/perf164_tree.mjs <file.cpuprofile> [minMs=0.3] [depth=8] [root function name substring]
import { readFile } from 'node:fs/promises';
const [file, minS, depS, rootS] = process.argv.slice(2), MIN = +(minS || .3), DEPTH = +(depS || 8);
const P = JSON.parse(await readFile(file, 'utf8')), pf = P.frames || 1;
const byId = new Map(P.nodes.map((n) => [n.id, n])), self = new Map();
for (let i = 0; i < P.samples.length; i++) self.set(P.samples[i], (self.get(P.samples[i]) || 0) + (P.timeDeltas[i] || 0));
const key = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
// merged tree: children with the same key merged
const tot = (id) => { const n = byId.get(id); let t = self.get(id) || 0; for (const c of n.children || []) t += tot(c); n.tot = t; return t; };
tot(P.nodes[0].id);
const merge = (ids) => { const m = new Map(); for (const id of ids) for (const c of byId.get(id).children || []) { const k = key(byId.get(c)); if (!m.has(k)) m.set(k, []); m.get(k).push(c); } return m; };
const out = [];
const show = (ids, d) => { if (d > DEPTH) return; const m = merge(ids); const rows = [...m].map(([k, cs]) => [k, cs, cs.reduce((a, c) => a + byId.get(c).tot, 0), cs.reduce((a, c) => a + (self.get(c) || 0), 0)]).sort((a, b) => b[2] - a[2]);
  for (const [k, cs, t, s] of rows) { if (t / 1000 / pf < MIN) continue; out.push(`${'  '.repeat(d)}${(t / 1000 / pf).toFixed(2)} (self ${(s / 1000 / pf).toFixed(2)})  ${k}`); show(cs, d + 1); } };
const par = new Map(); for (const n of P.nodes) for (const c of n.children || []) par.set(c, n.id);
let roots = [P.nodes[0].id];
if (rootS) { roots = P.nodes.filter((n) => key(n).includes(rootS)).map((n) => n.id); roots = roots.filter((id) => !roots.some((o) => o !== id && isAnc(o, id))); }
function isAnc(a, b) { for (let p = par.get(b); p; p = par.get(p)) if (p === a) return true; return false; }
if (rootS) { const t = roots.reduce((a, id) => a + byId.get(id).tot, 0); out.push(`${(t / 1000 / pf).toFixed(2)}  ${rootS} (${roots.length} nodes)`); }
show(roots, rootS ? 1 : 0);
console.log(out.join('\n'));
// (CALLERS=<function name substring>: who calls it, inclusive ms per frame, by caller chain up to `depth` game frames)
if (process.env.CALLERS) {
  const hits = P.nodes.filter((n) => key(n).includes(process.env.CALLERS)); const agg = new Map();
  for (const n of hits) { if (hits.some((o) => o !== n && isAnc(o.id, n.id))) continue; const ch = []; for (let p = par.get(n.id); p && ch.length < DEPTH; p = par.get(p)) { const q = byId.get(p); if (/\/js\//.test(q.callFrame.url) && !/three\./.test(q.callFrame.url)) ch.push(key(q)); } const k = ch.join(' < '); agg.set(k, (agg.get(k) || 0) + n.tot); }
  console.log(`callers of ${process.env.CALLERS}:`); for (const [k, t] of [...agg].sort((a, b) => b[1] - a[1]).slice(0, 20)) console.log(`  ${(t / 1000 / pf).toFixed(2)}  ${k}`);
}
