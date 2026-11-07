// World visual upgrade, the ground (Roy 07.11, Phase 2: "wired so that under the flag they replace the matching existing
// terrain surfaces in the real world, with smooth biome transitions"). The game's ground stays one mesh per chunk with
// one material (chunks.js terrainMat); this adds to it, nothing else:
//   * per vertex, three small attributes with the biome family weights (from the chunk's own biome grid, Chunk.Bm, and the
//     town ground / crop fields of terrain.js), set by chunks.js chunkHooks.made on every chunk as it is made
//   * in the ground shader, the "material" part (grass blades, sand ripples, rock slabs, snow) is replaced by the painted
//     materials of js/wvu/materials.js, one texture array: per screen texel the shader picks one material by its weight
//     plus a soft noise (so borders between biomes are ragged painted edges a few metres wide, never a cross-fade blur),
//     samples it on the screen's pixel axes (8 m tiles, a mirrored second placement against repetition) and keeps the
//     world's colour drift (the vertex colours) on top. Roads take #M15 dirt path (#M25 gravel in the mountains, #M34
//     trampled snow), town paving #M28 cobbles; the rest of the old shader (road rims, the turf's lip, river cliffs, wet
//     sand, cloud shadows) runs as before.
// Same draw calls, same number of programs. If the old shader ever changes so the anchors are missing, the ground stays
// exactly as it is (the missing asset falls back to the existing one).
import * as THREE from '../three.module.min.js';
import * as T from '../terrain.js';
import { chunkHooks } from '../chunks.js';
import { groundArray, GROUND_IDS, GROUND_LAYERS as GL, layerMean } from './materials.js';

const A_MAT = 'float k = 0., blade = 0.;';
const A_ROADS = '  // roads: crisp packed earth';
const A_ROADC = 'diffuseColor.rgb = wpToneW(base, f); // (round 33: warm umber darks, not lavender, like the paving)';
const A_PAVE = '    diffuseColor.rgb = mix(diffuseColor.rgb, sc, smoothstep(0., .12, pv));';
const A_HEAD = 'vec3 pxTone(vec3 base, float f){';
const HEAD = `
attribute_wvu_placeholder
uniform highp sampler2DArray uWvuG; uniform vec3 uWvuMean[${GROUND_IDS.length}];
varying vec4 vWvA; varying vec4 vWvB; varying vec4 vWvC;
// one painted material at a point: r = the screen's pixel axes in metres; two placements of the 8 m tile (the second
// mirrored left-right, so upright blades stay upright) chosen by a soft mask; texel exact, mip level from the first
vec3 wvuS(float L, vec2 r){
  vec2 uv = r / 8., uv2 = vec2(-uv.x, uv.y) + vec2(.37, .61);
  float m = step(.5, vn(r * .085 + L * 3.1));
  return textureGrad(uWvuG, vec3(m > .5 ? uv2 : uv, L), dFdx(uv), dFdy(uv)).rgb;
}
// the world's colour drift on a painted texel: the vertex colour over the material's mean, its hue swing halved (a
// brown texel under a green-tinted vertex must not turn maroon), its brightness kept
vec3 wvuTint(float L, vec3 vc, float k){ vec3 q = vc / max(uWvuMean[int(L)], vec3(.02)); q = mix(vec3(dot(q, vec3(.3333))), q, .55); return mix(vec3(1.), clamp(q, .55, 1.6), k); }
`;
const L = (id) => GL[id].toFixed(1);
const PICK = (w, id, i) => `if (${w} > .002) { float s = (${w}) * (.62 + .76 * vn(rr + vec2(${(i * 7.31).toFixed(2)}, ${(i * 3.17).toFixed(2)}))); if (s > best) { best = s; lay = ${L(id)}; } }`;
const BODY = `float k = 0., blade = 0.;
  {
    vec3 vc = diffuseColor.rgb; vec2 rr = r * .42 + (g - .5) * .12;
    float steep = clamp((1. - vWn.y) * 2.4, 0., 1.);
    float fam = dot(vWvA, vec4(1.)) + dot(vWvB, vec4(1.)) + dot(vWvC, vec4(1.));
    vec4 a = fam > .01 ? vWvA / fam : vec4(1., 0., 0., 0.), b = fam > .01 ? vWvB / fam : vec4(0.), c3 = fam > .01 ? vWvC / fam : vec4(0.);
    float clov = step(.64, vn(r * .11 + 4.)), moss = step(.72, vn(r * .1 - 7.)), crack = step(.62, vn(r * .09 + 11.)), mudg = step(.58, vn(r * .13 + 2.)), dryp = step(.5, vn(r * .07 - 3.));
    float coast = vEdge.y, bank = vEdge.x, volc = b.z;
    float best = -1., lay = ${L('M09')};
    ${PICK('grass * (a.x * (1. - clov) + a.y * (1. - dryp))', 'M09', 0)}
    ${PICK('grass * a.x * clov', 'M13', 1)}
    ${PICK('grass * (a.y * dryp + c3.y * (1. - crack))', 'M10', 2)}
    ${PICK('grass * c3.y * crack', 'M18', 3)}
    ${PICK('grass * a.z * (1. - moss)', 'M11', 4)}
    ${PICK('grass * a.z * moss', 'M12', 5)}
    ${PICK('grass * c3.x', 'M20', 19)}
    ${PICK('grass * a.w', 'M14', 6)}
    ${PICK('grass * b.x * (1. - mudg * .6)', 'M17', 7)}
    ${PICK('grass * b.x * mudg * .6', 'M09', 8)}
    ${PICK('grass * b.y', 'M19', 9)}
    ${PICK('grass * b.z', 'M20', 10)}
    ${PICK('grass * b.w', 'M16', 11)}
    ${PICK('sand * (1. - smoothstep(18., 30., coast)) * (1. - step(coast, 1.5 + (n2 - .5) * 1.2))', 'M22', 12)}
    ${PICK('sand * smoothstep(18., 30., coast) * (1. - step(bank, 1.6))', 'M21', 13)}
    ${PICK('sand * max(step(coast, 1.5 + (n2 - .5) * 1.2), step(bank, 1.6) * step(-1., bank))', 'M24', 14)}
    ${PICK('rock * (1. - volc) * (1. - steep)', 'M26', 15)}
    ${PICK('rock * (1. - volc) * steep', 'M27', 16)}
    ${PICK('rock * volc * (1. - steep)', 'M20', 17)}
    ${PICK('rock * volc * steep', 'M39', 20)}
    ${PICK('snow', 'M33', 18)}
    vec3 tx = wvuS(lay, r);
    diffuseColor.rgb = tx * wvuTint(lay, vc, lay < ${L('M15')} ? .82 : lay == ${L('M20')} || lay == ${L('M39')} || c3.x > .5 ? .9 : .55); // (ash, volcanic rock and anything in the dark lands keep the region's own colour)
    if (lay < ${L('M15')} || lay == ${L('M17')}) { float lt = dot(tx - uWvuMean[int(lay)], vec3(.33)); blade = step(.04, lt); }
    if (lay == ${L('M33')}) diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.84, .9, 1.), clamp(steep * .7, 0., 1.));
  }
  if (false) {`;
const ROADL = `(rock + snow > .5 ? (snow > rock ? ${L('M34')} : ${L('M25')}) : ${L('M15')})`;
const ROADC = `{ float Lr = ${ROADL}; diffuseColor.rgb = wvuS(Lr, r) * wvuTint(Lr, base, .45) * clamp(wpToneW(base, f) / max(wpToneW(base, .5), vec3(.02)), .5, 1.4); }`;
const PAVE = `    sc = wvuS(${L('M28')}, r) * wvuTint(${L('M28')}, base, .3);\n` + A_PAVE;

let installed = null;
// the patched shader of the ground material m (chunks.js terrainMat), or false when the anchors are missing
function patchMaterial(m) {
  const means = GROUND_IDS.map((id) => new THREE.Vector3(...layerMean(id)));
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    let fs = sh.fragmentShader;
    const a = fs.indexOf(A_MAT), b = fs.indexOf(A_ROADS);
    if (a < 0 || b < 0 || !fs.includes(A_ROADC) || !fs.includes(A_PAVE) || !fs.includes(A_HEAD)) { console.warn('wvu: ground shader changed, the ground upgrade is skipped'); installed.ok = false; return; }
    // (the old material block becomes dead code behind if (false), so every name it declares that later code reads is kept)
    fs = fs.slice(0, a) + BODY + fs.slice(a + A_MAT.length, b) + '  }\n' + fs.slice(b);
    fs = fs.replace(A_ROADC, ROADC).replace(A_PAVE, PAVE).replace(A_HEAD, HEAD.replace('attribute_wvu_placeholder', '') + A_HEAD);
    sh.fragmentShader = fs;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aWvA; attribute vec4 aWvB; attribute vec4 aWvC; varying vec4 vWvA; varying vec4 vWvB; varying vec4 vWvC;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWvA = aWvA; vWvB = aWvB; vWvC = aWvC;');
    sh.uniforms.uWvuG = { value: groundArray() }; sh.uniforms.uWvuMean = { value: means };
    installed.ok = true;
  };
  const key0 = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => key0() + '|wvu-ground';
  m.needsUpdate = true;
}
// the biome family weights of a chunk's vertices (Chunk.Bm, the mesh's own positions): three vec4 per vertex
//   A: meadow, dry grass (olive groves, wheat), forest floor, garden (the gardens, the isle)
//   B: marsh mud, ploughed farmland, volcanic ash, town ground (terrain.js townGroundAt)
//   C: the dark lands (ash, in their own grey-violet), scrub and the heroes' fields (dry grass with cracked soil)
const FAM = (() => { const B = T.B, f = {}; f[B.MEADOW] = ['A', 0]; f[B.OLIVE] = ['A', 1]; f[B.FOREST] = ['A', 2]; f[B.PINE] = ['A', 2]; f[B.GARDEN] = ['A', 3]; f[B.HEROES] = ['C', 1];
  f[B.MARSH] = ['B', 0]; f[B.FARM] = ['B', 1]; f[B.VOLCANIC] = ['B', 2]; f[B.DARK] = ['C', 0]; f[B.SCRUB] = ['C', 1]; return f; })();
const FIELD = { wheat: ['A', 1], barley: ['A', 1], olive: ['A', 1], vine: ['B', 3], ploughed: ['B', 3], garden: ['B', 3], orchard: ['A', 0], green: ['A', 0], pasture: ['A', 0], fallow: ['A', 0], flax: ['A', 0] };
export function chunkWeights(ch) {
  const geo = ch.mesh?.geometry; if (!geo || !ch.Bm) return false;
  const P = geo.attributes.position, n = P.count, A = new Float32Array(n * 4), Bw = new Float32Array(n * 4), C = new Float32Array(n * 4), O = { A, B: Bw, C };
  for (let k = 0; k < n; k++) {
    const x = P.getX(k), z = P.getZ(k), b = ch.Bm[k], f = FAM[b] || ['A', 0];
    let fd = null; try { fd = T.fieldAt(x, z); } catch { /* */ }
    const tg = T.townGroundAt(x, z);
    const fam = fd ? (FIELD[fd.kind] || ['A', 0]) : f, w = 1 - tg;
    O[fam[0]][k * 4 + fam[1]] += w; Bw[k * 4 + 3] += tg;
  }
  geo.setAttribute('aWvA', new THREE.BufferAttribute(A, 4)); geo.setAttribute('aWvB', new THREE.BufferAttribute(Bw, 4)); geo.setAttribute('aWvC', new THREE.BufferAttribute(C, 4));
  return true;
}
// turn it on: the hook for chunks made from now on, the weights for the chunks already standing, the shader
export function upgradeGround(world) {
  if (installed) return installed;
  const chunks = world.chunks; installed = { ok: null, chunks: 0 };
  chunkHooks.made = (ch) => { if (chunkWeights(ch)) installed.chunks++; };
  let mat = null;
  for (const ch of chunks.chunks.values()) { if (chunkWeights(ch)) installed.chunks++; mat ||= ch.mesh?.material; }
  if (mat) patchMaterial(mat);
  else { const h = chunkHooks.made; chunkHooks.made = (ch) => { h(ch); if (!mat && ch.mesh?.material) { mat = ch.mesh.material; patchMaterial(mat); chunkHooks.made = h; } }; }
  return installed;
}
