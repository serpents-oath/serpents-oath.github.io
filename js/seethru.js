// See-through (Roy 03.11: "it must be impossible for the character to be hidden by objects: buildings, trees... the same for the
// cave signs; if something is in the way it should turn transparent so you can see the character").
// A screen-space cutout, no per-object state and no raycast: every world material (toon, basic, lambert, standard, phong:
// houses, trees, rocks, walls, props, instanced or merged alike) gets a few lines in its fragment shader. Around each
// "target" (the hero, and the cave signs near her) there is an ellipse on the screen; a fragment inside it that is nearer
// to the camera than the target (by a margin) and higher than the target's feet is dropped, with a dithered, pixel-art
// edge. Whatever stands between the camera and the target thus has a hole exactly where it hides her, and nothing is cut
// when nothing is in the way. The ground and low things at her feet stay (the world-y floor), characters (the PXSHADE
// define: the hero, monsters, NPCs) are never cut, and the shadow pass uses other shaders, so shadows keep the full shape.
// The uniforms live in ShaderLib (three clones the values by reference for typed arrays), so every material shares them.
import * as THREE from './three.module.min.js';
import { renderHooks } from './render.js';

const N = 4; // targets at once: the hero and three signs
const A = new Float32Array(N * 4), B = new Float32Array(N * 4), C = new Float32Array(4), INV = new THREE.Matrix4(), ROW = new Float32Array(4), RES = new THREE.Vector2(4, 4);
const U = {
  uSTa: { value: A }, uSTb: { value: B }, uSTc: { value: C }, uSTinv: { value: INV }, uSTrow: { value: ROW }, uSTres: { value: RES },
};
const DECL = `#ifndef PXSHADE
uniform vec4 uSTa[${N}]; uniform vec4 uSTb[${N}]; uniform vec4 uSTc; uniform mat4 uSTinv; uniform vec4 uSTrow; uniform vec2 uSTres;
bool seeThruCut() {
  int n = int( uSTc.x );
  for ( int i = 0; i < ${N}; i ++ ) {
    if ( i >= n ) break;
    vec2 d = ( gl_FragCoord.xy - uSTa[ i ].xy ) / uSTa[ i ].zw;
    float q = dot( d, d );
    if ( q < 1.0 && gl_FragCoord.z < uSTb[ i ].x ) {
      ivec2 c = ivec2( gl_FragCoord.xy ) & 3;
      float th = float( ( c.x * 5 + c.y * 3 + ( c.x ^ c.y ) * 7 ) & 15 ) / 16.0;
      if ( q < .62 || ( q - .62 ) / .38 < 1.0 - th ) {
        vec4 v = uSTinv * vec4( gl_FragCoord.xy / uSTres * 2.0 - 1.0, gl_FragCoord.z * 2.0 - 1.0, 1.0 );
        if ( dot( uSTrow, vec4( v.xyz / v.w, 1.0 ) ) > uSTb[ i ].y ) return true;
      }
    }
  }
  return false;
}
#endif
`;
const CALL = `#include <alphatest_fragment>
#ifndef PXSHADE
if ( uSTc.x > 0.0 && seeThruCut() ) discard;
#endif`;

let installed = false;
export function installSeeThru() {
  if (installed) return; installed = true;
  for (const k of ['basic', 'lambert', 'phong', 'standard', 'toon']) {
    const S = THREE.ShaderLib[k]; if (!S || S.fragmentShader.includes('seeThruCut')) continue;
    S.uniforms = Object.assign(S.uniforms, U);
    S.fragmentShader = DECL + S.fragmentShader.replace('#include <alphatest_fragment>', CALL);
  }
}

// the frame's targets: [{ x, y, z (world, the point to keep in view), rx, ry (metres of the ellipse), m (metres in front of the
// point that may be cut), floor (world y below which nothing is cut) }]; set after the camera is final, used by the next render
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
let frameR = null, count = 0;
const NOCUT = /[?&]noseethru\b/.test(location.search); // (debug and the perf comparison: no cutout)
export function setSeeThru(R, targets) {
  installed || installSeeThru();
  const cam = R.camera; cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  const pm = cam.projectionMatrix, f = R.h / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
  let n = 0;
  for (const T of NOCUT ? [] : targets) {
    if (n >= N) break;
    _v.set(T.x, T.y, T.z).applyMatrix4(cam.matrixWorldInverse);
    const dv = -_v.z; if (dv < cam.near + 1) continue;
    _w.set(_v.x, _v.y, -(dv - T.m)).applyMatrix4(pm); // (the depth a fragment must be nearer than)
    const s = _v.applyMatrix4(pm); // screen centre
    if (Math.abs(s.x) > 1.6 || Math.abs(s.y) > 1.6) continue;
    A[n * 4] = (s.x * .5 + .5) * R.w; A[n * 4 + 1] = (s.y * .5 + .5) * R.h; A[n * 4 + 2] = T.rx * f / dv; A[n * 4 + 3] = T.ry * f / dv;
    B[n * 4] = _w.z * .5 + .5; B[n * 4 + 1] = T.floor; n++;
  }
  C[0] = n; frameR = R; count = n;
  if (n) { INV.copy(pm).invert(); const e = cam.matrixWorld.elements; ROW[0] = e[1]; ROW[1] = e[5]; ROW[2] = e[9]; ROW[3] = e[13]; RES.set(R.w, R.h); }
}
export const seeThruCount = () => count;
// (only the game's own renderer cuts: the portraits and previews, which draw the same materials, are left whole)
renderHooks.pre.push((R) => { C[0] = R === frameR ? count : 0; });
renderHooks.post.push(() => { C[0] = 0; });

// the game's targets: the hero, and the cave signs near her (sign groups carry userData.seeThru = { y, rx, ry } in their own
// units, scaled by the group's scale; signs: species/signs.js, online/bosscaves.js)
const TL = [], POOL = Array.from({ length: N }, () => ({ x: 0, y: 0, z: 0, rx: 1, ry: 1, m: .6, floor: 0 }));
export function seeThruFrame(g, R, signGroups) {
  const p = g.player; TL.length = 0;
  if (p?.pos && !p.dead) { const T = POOL[0]; T.x = p.pos.x; T.y = p.pos.y + 1; T.z = p.pos.z; T.rx = .9; T.ry = 1.5; T.m = .6; T.floor = p.pos.y + .45; TL.push(T); }
  if (p?.pos && signGroups) {
    for (const gr of signGroups) {
      const u = gr.userData.seeThru; if (!u || !gr.visible || TL.length >= N) continue;
      const dx = gr.position.x - p.pos.x, dz = gr.position.z - p.pos.z; if (dx * dx + dz * dz > 1600) continue;
      const k = gr.scale.x, T = POOL[TL.length]; T.x = gr.position.x; T.y = gr.position.y + u.y * k; T.z = gr.position.z; T.rx = u.rx * k; T.ry = u.ry * k; T.m = .5 * k; T.floor = gr.position.y + .3 * k; TL.push(T);
    }
  }
  setSeeThru(R, TL);
}

installSeeThru();
