// The wrist (recovered from the published v1.121126 bundle): how each weapon family is held, the grip guard that keeps a
// holding wrist from bending past GUARD.lim (the forearm swivels instead, wristAim), the wrist's bend in a blow (WRIST,
// wristBendSet / wristBendGet / wristSwivel), the restore of what was turned (wristRestore) and the ?rigdbg debug lines.
// models.js calls them.
import * as THREE from './three.module.min.js';

const Q = typeof location < "u" ? location.search : "", hold = (t) => Object.freeze({ dominant: "right", socket: "handR", primary: "origin", support: null, supportW: 0, offhand: "free", elbow: "out-down-back", fingers: "grip", mass: "medium", overrides: "weapons.js tip / butt / edge, measured per model", ...t }), HOLDS = Object.freeze({ sword1: hold({ family: "One-handed sword", style: "blade", offhand: "shield", stance: "B_REST / KEYS.blade / CARRY via carryV", mass: "medium", overrides: "weapons.js tip / butt / edge, measured per model; models.js LOOK_SEATS['sword|rapier'] (the Rapier style: the hand up under its basket, the blade a touch forward)" }), axe1: hold({ family: "One-handed axe", style: "blade", offhand: "shield", stance: "B_REST / KEYS.blade (axeRoll: the edge leads)", mass: "heavy" }), sword2: hold({ family: "Two-handed sword", style: "twohand", primary: "gripZ", support: "grip2", supportW: 1, offhand: "none", stance: "T_REST / KEYS.twohand / twoHands()", mass: "heavy" }), axe2: hold({ family: "Two-handed axe", style: "twohand", primary: "gripZ", support: "grip2", supportW: 1, offhand: "none", stance: "T_REST / KEYS.twohand / twoHands()", mass: "heavy" }), spear2: hold({ family: "Two-handed spear", style: "polearm", primary: "gripZ", support: "haft", supportW: 1, offhand: "none", stance: "P_GUARD / KEYS.polearm (rear hand drives, front hand on the shaft)", mass: "medium" }), dualSword: hold({ family: "Dual swords (LEGACY pair)", style: "dual", offhand: "weapon", socketL: "handL", stance: "D_REST / KEYS.dual", mass: "medium", legacy: "catalog.js splitPairsSave: two one-handers" }), dualAxe: hold({ family: "Dual axes (LEGACY pair)", style: "dual", offhand: "weapon", socketL: "handL", stance: "D_REST / KEYS.dual", mass: "heavy", legacy: "catalog.js splitPairsSave: two one-handers" }), rogPair: hold({ family: "Paired blades (LEGACY pair)", style: "dual", offhand: "weapon", socketL: "handL", stance: "D_REST / KEYS.dual", mass: "light", legacy: "catalog.js splitPairsSave: two daggers" }), dagger: hold({ family: "Dagger", style: "dagger", primary: "socket", offhand: "charm", stance: "K_REST / KEYS.dagger / ARCH_KEYS by geometryArchetype", mass: "light", overrides: "models.js WEAPON_SOCKETS (fist archetypes on the forearm); LOOK_SEATS['dagger|karambit'] (the Karambit style: the curved blade from the bottom of the fist, edge in)" }), bow: hold({ family: "Bow", style: "bow", dominant: "left", socket: "handL", support: "string", supportW: 1, offhand: "bowstring", stance: "DRAW.bow / bowDraw() / carryV (calm: upright in the left hand)", mass: "light", note: "bow120 (Roy 12.11): the bow in handL (models.js rig._bowL), the string drawn by handR to her right cheek; with no arrows (bowmelee) it stays in handR, swung like a sword" }), greatbow: hold({ family: "Greatbow", style: "greatbow", dominant: "left", socket: "handL", support: "string", supportW: 1, offhand: "bowstring", stance: "DRAW.greatbow / bowDraw()", mass: "heavy", note: "as bow" }), wand: hold({ family: "Wand", style: "wand", offhand: "focus", stance: "W_REST / KEYS.wand / BASH_KEYS.wand", mass: "light" }), staff: hold({ family: "Staff", style: "staff", primary: "gripZ", support: "haft", supportW: 1, offhand: "none", stance: "KEYS.staff / CARRY.staff: the polearm's keys with the off hand kept .45-.9 up the shaft (online/jobarms.js STAFF_G); calm: the walking staff (models.js carryV)", mass: "medium" }), shield: hold({ family: "Shield (off hand)", style: null, socket: "shield arm (elbowL)", fingers: "fist", offhand: "shield", stance: "shieldArm() sh: -1 in, 0 carried, 1 rammed, 2 raised (right-click guard)", mass: "medium" }), arrows: hold({ family: "Arrows (off-hand data)", style: null, socket: "none (quiver art / bowDraw nocks one arrow)", fingers: "relaxed", offhand: "bowstring", stance: "bowDraw nocks a single arrow; none: the close blow", mass: "light" }), charm: hold({ family: "Charm (dagger off hand)", style: null, socket: "handL (OFF_MOUNTS) or worn", fingers: "relaxed", offhand: "charm", stance: "CARRY.dagger hl / dl", mass: "light" }), focus: hold({ family: "Focus (wand off hand)", style: null, socket: "handL (OFF_MOUNTS) or floating", fingers: "open", offhand: "focus", stance: "CARRY.wand hl / dl", mass: "light" }), fists: hold({ family: "Bare hands", style: "blade", socket: "none", primary: null, fingers: "fist", offhand: "free", stance: "body76 punches (r.unarmed)", mass: "light" }) }), HOLD_SETS = Object.freeze({ DUAL_ONE_HANDED: { base: "sword1", style: "dual", socketL: "handL", offhand: "weapon", note: "sword1 / axe1 + a second sword1 / axe1 at 70: each item its own hand and sweep (makeWeapon(id, off): the off item mirrored into handL)" }, DUAL_DAGGER: { base: "dagger", style: "dagger2 (plays dual)", socketL: "handL", offhand: "weapon", note: "dagger + dagger at 70 (rogue)" }, HEAVY_ONE_HAND_PLUS_SHIELD: { base: "sword2 / axe2 -> blade, spear2 -> spear", supportW: 0, offhand: "shield", note: "a one-handed pose SET (CATS.*.mastery), not the two-handed pose with the support hand dropped; the weapon keeps its model and reach" } }), GUARD = { on: !/[?&]gripguard=0\b/.test(Q), lim: 32 * Math.PI / 180, swivel: 1.25, rate: 9, swivelBlow: 0.6, chest: [0.27, 0.21], hold: 46 * Math.PI / 180, holdRate: 12, step: 4.2 }, ARM_DOWN = new THREE.Vector3(0, -0.32, 0.02).normalize(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _qd = new THREE.Quaternion(), _fa = new THREE.Vector3(), _pa = new THREE.Vector3(), _ax = new THREE.Vector3(), _hp = new THREE.Vector3(), _tp = new THREE.Vector3(), _fb = new THREE.Vector3(), _fc = new THREE.Vector3(), _qe = new THREE.Quaternion(), Z_AXIS = new THREE.Vector3(0, 0, 1), Y_AXIS = new THREE.Vector3(0, 1, 0);
const tiltOf = (t, e) => Math.asin(Math.max(-1, Math.min(1, t.dot(e))));
const TWO_HAND = new Set(["twohand", "polearm", "staff"]), _pd = new THREE.Vector3();
const HOLD_STYLES = new Set(["blade", "spear", "dual", "dagger", "wand", "bowmelee"]);
const POOL = [];
const clampStep = (t, e) => t > e ? e : t < -e ? -e : t;
// the wrist in a blow (?blowwrist=0: off): its bend limit, fade in / out, the forearm's swivel and their rates
export const WRIST = { on: !/[?&]blowwrist=0\b/.test(Q), lim: 38 * Math.PI / 180, fadeIn: 0.03, fade: 0.07, swivel: 1.2, rate: 5, tiltRate: 9, axisRate: 6, seam: 0.85 };
const _wa = new THREE.Vector3(), _wb = new THREE.Vector3();
const _wc = new THREE.Vector3(), _wd = new THREE.Vector3();
const _qf = new THREE.Quaternion(), _v5 = new THREE.Vector3(), _v6 = new THREE.Vector3(), _m5 = new THREE.Matrix4(), DEG = 180 / Math.PI;
// ?rigdbg=1 (or a list: skel,palm,socket,support,edge,guard): debug lines over the rig
const DBG_Q = (Q.match(/[?&]rigdbg=([a-z,1]+)/) || [])[1] || "";
export const RIG_DBG = DBG_Q ? new Set(DBG_Q === "1" ? ["skel", "palm", "socket", "support", "edge", "guard"] : DBG_Q.split(",")) : null;
const _da = new THREE.Vector3(), _db = new THREE.Vector3();

function palmFrame(t, e, a, o, s, n, r, i) {
  _qa.setFromAxisAngle(s, o).multiply(t.quaternion), _qb.copy(_qa).multiply(e.quaternion), n.copy(ARM_DOWN).applyQuaternion(_qb).negate(), _qc.copy(t.quaternion).multiply(e.quaternion).multiply(a.quaternion), r.copy(Z_AXIS).applyQuaternion(_qc), i && i.set(0, -0.3, 0).applyQuaternion(_qa).add(t.position);
}
function inChest(t) {
  let [e, a] = GUARD.chest;
  return t.y > -0.05 && t.y < 0.66 && (t.x / e) ** 2 + (t.z / a) ** 2 < 1;
}
function grips(t, e) {
  let a = e === "L" ? t.handL : t.handR;
  if (e === "R" ? t.fistR > 0 : t.fistL > 0) return false;
  let o = t.hands?.[e]?.pose;
  if (o) return o.startsWith("grip:");
  let s = e === "L" ? t.weaponL : t.weaponR;
  return !!(s && s.visible && s.parent === a);
}
export function wristAim(t, e, a) {
  if (!GUARD.on || !t.elbowR || !t.handR || t._stowed || t.unarmed || a.sit || a.ride || a.swim || a.roll >= 0 || t._bowS && (a.block || t._bowP > 0 || t._bowN)) {
    t._wg && (t._wg.L = t._wg.R = t._wg.cL = t._wg.cR = 0);
    return;
  }
  let o = t._wg ||= { L: 0, R: 0, dL: 0, dR: 0, cL: 0, cR: 0 }, s = Math.min(1, GUARD.rate * Math.max(e, 1 / 240));
  for (let n of ["R", "L"]) {
    let r = n === "L" ? t.armL : t.armR, i = n === "L" ? t.elbowL : t.elbowR, l = n === "L" ? t.handL : t.handR, c = 0;
    if (grips(t, n)) {
      r.updateMatrix(), i.updateMatrix(), l.updateMatrix(), _hp.set(0, 0, 0).applyMatrix4(l.matrix).applyMatrix4(i.matrix).applyMatrix4(r.matrix), _ax.copy(_hp).sub(r.position);
      let h = _ax.length();
      if (h > 0.08) {
        _ax.divideScalar(h), palmFrame(r, i, l, 0, _ax, _fa, _pa);
        let f = tiltOf(_fa, _pa);
        if (o["d" + n] = f, Math.abs(f) > GUARD.lim) {
          palmFrame(r, i, l, Math.PI / 2, _ax, _fb, _pa);
          let d = _fb.dot(_pa);
          palmFrame(r, i, l, Math.PI, _ax, _fc, _pa);
          let u = _fc.dot(_pa), p = _fa.dot(_pa), m = (p + u) / 2, g = (p - u) / 2, y = d - m, b = Math.sin(Math.sign(f) * GUARD.lim), w = Math.hypot(g, y), x = Math.atan2(y, g), k = w > 1e-6 ? (b - m) / w : 9, v;
          if (Math.abs(k) <= 1) {
            let E = Math.acos(k), T = wrapAng(x + E), z = wrapAng(x - E), _ = o[n];
            v = Math.abs(T - _) + Math.abs(T) * 0.5 < Math.abs(z - _) + Math.abs(z) * 0.5 ? T : z;
          } else v = wrapAng(Math.sign(f) > 0 ? x + Math.PI : x);
          let M = a.attackT >= 0 || a.skill ? GUARD.swivelBlow : GUARD.swivel;
          v = Math.max(-M, Math.min(M, v));
          for (let E = 0; E < 6 && v && (palmFrame(r, i, l, v, _ax, _fb, _pa, _tp), !!inChest(_tp)); E++) v *= 0.6, Math.abs(v) < 0.02 && (v = 0);
          c = v;
        }
      }
    } else o["d" + n] = 0;
    {
      let h = GUARD.step * Math.max(e, 0.004166666666666667);
      o[n] += clampStep((c - o[n]) * s, h);
    }
    swivelArm(t, n, r, i, l, o[n]), blowBend(t, n, r, i, l, e), holdBend(t, n, r, i, l, o, a, e);
  }
}
function blowBend(t, e, a, o, s, n) {
  let r = t._wbg || 0;
  !r && !t._wbT?.[e]?.t || TWO_HAND.has(t.style) || !grips(t, e) || t.hands?.L?.haft || (a.updateMatrix(), o.updateMatrix(), _pd.copy(Z_AXIS).applyQuaternion(_qd.copy(a.quaternion).multiply(o.quaternion).multiply(s.quaternion)), wristBendSet(t, e, _pd, r, n) && (keep(t, s), applyBend(t, e)));
}
function holdBend(t, e, a, o, s, n, r, i) {
  let l = "c" + e, c = (HOLD_STYLES.has(t.style) || t.style === "staff" && r.calm) && !(r.attackT >= 0) && !r.skill && !(r.windup >= 0) && grips(t, e) && !t.hands?.L?.haft, h = 0;
  if (c) {
    a.updateMatrix(), o.updateMatrix(), s.updateMatrix(), _qc.copy(a.quaternion).multiply(o.quaternion), _fa.copy(ARM_DOWN).applyQuaternion(_qc).negate(), _pa.copy(Z_AXIS).applyQuaternion(_qd.copy(_qc).multiply(s.quaternion));
    let f = tiltOf(_fa, _pa);
    Math.abs(f) > GUARD.hold && (h = Math.sign(f) * (Math.abs(f) - GUARD.hold));
  }
  if (n[l] = (n[l] || 0) + clampStep((h - (n[l] || 0)) * Math.min(1, GUARD.holdRate * Math.max(i, 1 / 240)), GUARD.step * Math.max(i, 1 / 240)), Math.abs(n[l]) < 1e-4) {
    n[l] = 0;
    return;
  }
  a.updateMatrix(), o.updateMatrix(), _qc.copy(a.quaternion).multiply(o.quaternion), _fa.copy(ARM_DOWN).applyQuaternion(_qc).negate(), _qd.copy(_qc).multiply(s.quaternion), _pa.copy(Z_AXIS).applyQuaternion(_qd), _fb.crossVectors(_fa, _pa), !(_fb.lengthSq() < 1e-8) && (_fb.normalize(), keep(t, s), _qd.premultiply(_qa.setFromAxisAngle(_fb, n[l])), s.quaternion.copy(_qc.invert().multiply(_qd)).normalize());
}
function keep(t, e) {
  let a = t._wgU ||= [];
  for (let s of a) if (s[0] === e) return;
  let o = POOL.pop() || [null, new THREE.Quaternion(), new THREE.Vector3()];
  o[0] = e, o[1].copy(e.quaternion), o[2].copy(e.position), a.push(o);
}
export function wristRestore(t) {
  let e = t._wgU;
  if (!(!e || !e.length)) {
    for (let a = e.length - 1; a >= 0; a--) {
      let o = e[a];
      o[0].quaternion.copy(o[1]), o[0].position.copy(o[2]), o[0] = null, POOL.push(o);
    }
    e.length = 0;
  }
}
function swivelArm(t, e, a, o, s, n) {
  if (Math.abs(n) >= 1e-4) {
    keep(t, a), keep(t, s), a.updateMatrix(), o.updateMatrix(), s.updateMatrix(), _hp.set(0, 0, 0).applyMatrix4(s.matrix).applyMatrix4(o.matrix).applyMatrix4(a.matrix), _ax.copy(_hp).sub(a.position);
    let r = _ax.length();
    if (r < 0.1) return;
    _ax.divideScalar(r), n *= Math.min(1, (r - 0.1) / 0.08), _qd.copy(a.quaternion).multiply(o.quaternion).multiply(s.quaternion), a.quaternion.premultiply(_qa.setFromAxisAngle(_ax, n)).normalize(), s.quaternion.copy(_qb.copy(a.quaternion).multiply(o.quaternion).invert().multiply(_qd)).normalize();
  }
}
function wrapAng(t) {
  for (; t > Math.PI; ) t -= Math.PI * 2;
  for (; t < -Math.PI; ) t += Math.PI * 2;
  return t;
}
export function wristBendSet(t, e, a, o = 1, s = 1 / 60) {
  let n = (t._wbT ||= {})[e] ||= { t: 0, n: new THREE.Vector3(), has: false, f: -9 };
  n.f !== t._fn - 1 && n.f !== t._fn && (n.t = 0, n.has = false), n.f = t._fn;
  let r = 0;
  if (WRIST.on && o > 0) {
    let i = e === "L" ? t.armL : t.armR, l = e === "L" ? t.elbowL : t.elbowR;
    _qc.copy(i.quaternion).multiply(l.quaternion), _wa.copy(ARM_DOWN).applyQuaternion(_qc).negate();
    let c = tiltOf(_wa, a), h = Math.abs(c) - WRIST.lim;
    _wb.crossVectors(_wa, a);
    let f = _wb.length();
    if (f > 0.2) {
      if (_wb.divideScalar(f), !n.has) n.n.copy(_wb), n.has = true;
      else if (n.n.dot(_wb) < 0.9999) {
        let p = Math.acos(Math.max(-1, Math.min(1, n.n.dot(_wb)))), m = WRIST.axisRate * Math.max(s, 1 / 240);
        _wd.crossVectors(n.n, _wb).normalize(), _wd.lengthSq() > 0.5 && n.n.applyAxisAngle(_wd, Math.min(p, m)).normalize();
      }
    }
    let d = Math.abs(a.y), u = d <= WRIST.seam - 0.15 ? 1 : d >= WRIST.seam ? 0 : 1 - (d - WRIST.seam + 0.15) / 0.15;
    h > 0 && n.has && (r = Math.sign(n.n.dot(_wb.crossVectors(_wa, a))) * Math.sign(c) * h * o * u);
  }
  return n.t += clampStep(r - n.t, WRIST.tiltRate * Math.max(s, 1 / 240)), Math.abs(n.t) < 1e-4 ? (n.t = 0, o > 0 || (n.has = false), 0) : n.t;
}
export function wristBendGet(t, e, a) {
  let o = t._wbT?.[e];
  o && o.t && o.f === t._fn && a.applyAxisAngle(o.n, o.t).normalize();
}
function applyBend(t, e) {
  let a = t._wbT?.[e];
  if (!a || !a.t || a.f !== t._fn) return;
  let o = e === "L" ? t.armL : t.armR, s = e === "L" ? t.elbowL : t.elbowR, n = e === "L" ? t.handL : t.handR;
  _qc.copy(o.quaternion).multiply(s.quaternion), _qd.copy(_qc).multiply(n.quaternion).premultiply(_qa.setFromAxisAngle(a.n, a.t)), n.quaternion.copy(_qc.invert().multiply(_qd)).normalize();
}
export function wristSwivel(t, e, a, o, s, n) {
  let r = t._wbS ||= { L: 0, R: 0 };
  if (!WRIST.on || !(s > 0)) return r[e] = 0, 0;
  let i = e === "L" ? t.armL : t.armR, l = e === "L" ? t.elbowL : t.elbowR;
  _wc.copy(a).sub(i.position);
  let c = _wc.length();
  if (c < 0.12) return r[e] = 0, 0;
  _wc.divideScalar(c), _qc.copy(i.quaternion).multiply(l.quaternion), _wa.copy(ARM_DOWN).applyQuaternion(_qc).negate();
  let h = _wa.dot(_wc), f = h * _wc.dot(o), d = _wa.dot(o) - f, u = _wd.crossVectors(_wc, _wa).dot(o), p = f + d, m = Math.sin(WRIST.lim), g = 0;
  if (Math.abs(p) > m) {
    let y = Math.sign(p) * m, b = Math.hypot(d, u), w = Math.atan2(u, d), x = b > 1e-6 ? (y - f) / b : 9, k = r[e];
    if (Math.abs(x) <= 1) {
      let v = Math.acos(x), M = wrapAng(w + v), E = wrapAng(w - v);
      g = Math.abs(M - k) + Math.abs(M) * 0.3 < Math.abs(E - k) + Math.abs(E) * 0.3 ? M : E;
    } else g = wrapAng(p > 0 ? w + Math.PI : w);
    g = Math.max(-WRIST.swivel, Math.min(WRIST.swivel, g)) * s;
  }
  return g = r[e] + clampStep(g - r[e], WRIST.rate * Math.max(n, 1 / 240)), r[e] = g, Math.abs(g) > 1e-4 && i.quaternion.premultiply(_qa.setFromAxisAngle(_wc, g)).normalize(), g;
}
export function wristDebugDraw(t) {
  if (!RIG_DBG || !t.root?.parent || !t.handR) return;
  let e = t._dbg;
  if (!e) {
    let p = new THREE.BufferGeometry(), m = 128;
    p.setAttribute("position", new THREE.BufferAttribute(new Float32Array(m * 6), 3)), p.setAttribute("color", new THREE.BufferAttribute(new Float32Array(m * 6), 3));
    let g = new THREE.LineSegments(p, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }));
    g.frustumCulled = false, g.renderOrder = 999, g.userData.noOutline = true, g.userData.fx = true, e = t._dbg = { m: g, N: m, n: 0 };
  }
  e.m.parent !== t.root.parent && t.root.parent.add(e.m), t.root.updateMatrixWorld(true);
  let a = e.m.geometry.attributes.position.array, o = e.m.geometry.attributes.color.array;
  e.n = 0;
  let s = (p, m, g) => {
    if (e.n >= e.N) return;
    let y = e.n++ * 6;
    a[y] = p.x, a[y + 1] = p.y, a[y + 2] = p.z, a[y + 3] = m.x, a[y + 4] = m.y, a[y + 5] = m.z;
    for (let b = 0; b < 6; b++) o[y + b] = g[b % 3];
  }, n = (p, m = 0, g = 0, y = 0, b = _da) => b.set(m, g, y).applyMatrix4(p.matrixWorld), r = [1, 1, 1], i = [1, 0.15, 0.1], l = [0.2, 1, 0.2], c = [0.2, 0.5, 1], h = [1, 0.2, 1], f = [1, 1, 0.1], d = [1, 0.55, 0.1], u = (p, m, g = r) => {
    let y = n(p, 0, 0, 0, new THREE.Vector3());
    s(y, n(m), g);
  };
  if (RIG_DBG.has("skel")) {
    u(t.hip, t.torso), s(n(t.torso, 0, 0, 0, new THREE.Vector3()), n(t.head), r);
    for (let p of ["L", "R"]) {
      let m = RIG_DBG.has("guard") && Math.abs(t._wg?.["d" + p] || 0) > GUARD.lim + 0.05;
      u(t.torso, t["arm" + p]), u(t["arm" + p], t["elbow" + p]), u(t["elbow" + p], t["hand" + p], m ? i : r), u(t.hip, t["leg" + p]), u(t["leg" + p], t["knee" + p]), s(n(t["knee" + p], 0, 0, 0, new THREE.Vector3()), n(t["knee" + p], 0, -0.342, 0), r);
    }
  }
  if (RIG_DBG.has("palm")) for (let p of ["L", "R"]) {
    let m = t["hand" + p], g = n(m, 0, 0, 0, new THREE.Vector3());
    s(g, n(m, 0, 0, 0.12, _db), c), s(g, n(m, -0.08, 0, 0, _db), h);
  }
  for (let p of [t.weaponR, t.weaponL]) {
    if (!p || !p.visible) continue;
    let m = n(p, 0, 0, 0, new THREE.Vector3());
    RIG_DBG.has("socket") && (s(m, n(p, 0.08, 0, 0, _db), i), s(m, n(p, 0, 0.08, 0, _db), l), s(m, n(p, 0, 0, 0.08, _db), c));
    let g = p.userData?.edge;
    RIG_DBG.has("edge") && g && s(n(p, ...g.a, new THREE.Vector3()), n(p, ...g.b, _db), d);
  }
  if (RIG_DBG.has("support") && t.weaponR?.visible && t.grip2 != null) {
    let p = n(t.weaponR, 0, 0, t.grip2, new THREE.Vector3());
    s(n(t.weaponR, 0.03, 0, t.grip2, new THREE.Vector3()), n(t.weaponR, -0.03, 0, t.grip2, _db), f), s(n(t.weaponR, 0, 0.03, t.grip2, new THREE.Vector3()), n(t.weaponR, 0, -0.03, t.grip2, _db), f), s(n(t.handL, 0, 0, 0, new THREE.Vector3()), p, f);
  }
  for (let p = e.n * 6; p < e.N * 6; p++) a[p] = 0;
  e.m.geometry.attributes.position.needsUpdate = true, e.m.geometry.attributes.color.needsUpdate = true, e.m.geometry.setDrawRange(0, e.n * 2);
}
