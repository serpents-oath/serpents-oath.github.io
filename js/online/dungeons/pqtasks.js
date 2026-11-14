// BETA ONLINE: PARTY DUNGEONS, the party-quest tasks' kinds (plates, carry) and the props they stand on (recovered from v1.121126).
import * as THREE from '../../three.module.min.js';
import { t } from '../../i18n.js';
import { box, tcyl, cone, ball } from '../../models.js';
import { TASK_TX } from './content.js';
import { fill } from './texts.js';

export function taskBeacon(t_, e, a) {
  let o = new THREE.MeshBasicMaterial({ color: a, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }), s = new THREE.CylinderGeometry(0.22, 0.5, 9, 8, 1, true);
  e.push(o, s);
  let n = new THREE.Mesh(s, o);
  return n.position.y = 4.6, n.userData.fx = true, n.visible = false, t_.add(n), n;
}

const tx = (t_, e) => fill(t(t_), e || {});

const PLATE_R = 1.9;

export const TASK_LOOKS = { plate: (t_, e) => {
  tcyl(t_, 1.5, 1.7, 0.22, e.marble || e.stone || e.bronze || "#a8a090", 0, 0.11, 0, 10), tcyl(t_, 1.1, 1.1, 0.06, e.rootGlow || "#ffd060", 0, 0.25, 0, 10);
}, altar: (t_, e) => {
  box(t_, 1.6, 0.9, 1, e.marble || e.stone || e.iron || "#8a8478", 0, 0.45, 0), box(t_, 1.9, 0.16, 1.3, e.bronze || e.moss || "#c8a860", 0, 0.98, 0);
}, reed: (t_) => {
  for (let e = 0; e < 5; e++) tcyl(t_, 0.05, 0.05, 0.9 + e * 0.16, "#d8c070", -0.24 + e * 0.12, 0.55 + e * 0.08, 0, 5);
  box(t_, 0.7, 0.08, 0.1, "#8a6a3a", 0, 0.5, 0);
}, ingot: (t_) => {
  box(t_, 0.9, 0.3, 0.45, "#ffb060", 0, 0.3, 0), box(t_, 0.7, 0.2, 0.35, "#fff0b0", 0, 0.5, 0);
}, shard: (t_, e) => {
  cone(t_, 0.22, 1.3, e.glow || "#7af0ff", 0, 0.8, 0, 5), tcyl(t_, 0.06, 0.06, 0.7, "#c8a050", 0, 0.2, 0, 5);
}, torch: (t_) => {
  tcyl(t_, 0.07, 0.09, 1.2, "#3a2a22", 0, 0.6, 0, 5), ball(t_, 0.24, "#ff7a3a", 0, 1.35, 0, 1, { basic: true });
}, sand: (t_) => {
  tcyl(t_, 0.32, 0.24, 0.5, "#8a6a3a", 0, 0.25, 0, 8), ball(t_, 0.26, "#ffe8b0", 0, 0.62, 0, 1, { basic: true });
} };

const living = (t_) => t_.run.people().filter((e) => !e.dead);

const keepS = (t_, e) => t_.np() > 1 ? e.keep[1] : e.keep[0];

export const TASK_KINDS = { plates: { build(t_, e, a, o, s, n) {
  s.plates.forEach((r, i) => {
    let l = t_.at(o, r.at), c = t_.prop("plate", l.x, l.z, n, { glyph: String(i + 1), gy: 2.2, beacon: true });
    c.task = [e.id, s.id, "plate", i];
  });
}, apply() {
}, step(t_, e, a, o) {
  let s = t_.ts(e.id, a.id);
  if (s.ok) return;
  let n = t_.now(), r = keepS(t_, a), i = living(t_);
  s.lit ||= {};
  let l = false, c = true;
  if (a.plates.forEach((f, d) => {
    let u = t_.at(o, f.at), p = i.some((g) => Math.hypot(g.x - u.x, g.z - u.z) < PLATE_R), m = (s.lit[d] || 0) > n;
    p ? (m || (l = true), s.lit[d] = n + r) : !m && s.lit[d] && (s.lit[d] = 0, l = true), (s.lit[d] || 0) > n || (c = false);
  }), c) {
    s.ok = 1;
    let f = { say: a.say, snd: "quest_done" };
    t_.send(f), t_.event(f), t_.changed();
    return;
  }
  let h = Object.values(s.lit).some((f) => f > n);
  (l || h && n - (s.sent || 0) > 1) && (s.sent = n, t_.send(l ? { snd: "glyph" } : null), l && t_.event({ snd: "glyph" }));
}, done(t_, e, a, o) {
  return !!o.ok;
}, lit(t_, e, a) {
  let o = t_.ts(e.id, a.id), s = t_.now();
  return a.plates.filter((n, r) => (o.lit?.[r] || 0) > s).length;
}, objective(t_, e, a, o) {
  return tx(TASK_TX.platesObj, { n: TASK_KINDS.plates.lit(t_, e, a), m: a.plates.length, s: keepS(t_, a) });
}, state(t_, e, a, o, s, n) {
  return o.ok ? "done" : n ? (o.lit?.[s] || 0) > t_.now() ? "busy" : "on" : "off";
} }, carry: { build(t_, e, a, o, s, n, r) {
  let i = () => t_.ts(e.id, s.id), l = t_.at(o, s.from.at), c = t_.at(o, s.to.at), h = t_.prop(s.look || "reed", l.x, l.z, n, { beacon: true });
  h.task = [e.id, s.id, "from", 0], h.home = { x: l.x, z: l.z };
  let f = t_.prop(s.to.look || "altar", c.x, c.z, n, { beacon: true });
  f.task = [e.id, s.id, "to", 0], t_.it(l, () => `${tx(TASK_TX.carryLift)} ${tx(s.name)}`, () => t_.act(e.id, s.id, "pick", 0), () => r() && !i().ok && !i().by), t_.it(c, () => `${tx(TASK_TX.carryPut)} ${tx(s.name)}`, () => t_.act(e.id, s.id, "put", 0), () => r() && !i().ok && i().by === t_.run.me());
}, apply(t_, e, a, o, s) {
  if (!s.ok) {
    if (e.a === "pick" && !s.by) return s.by = e.who, s.n = (s.n || 0) + 1, { say: o.pickSay || TASK_TX.carryGo, snd: "pickup" };
    if (e.a === "put" && s.by === e.who) {
      let n = t_.run.R.layout.rooms[t_.roomI(a.id)], r = t_.at(n, o.to.at), i = t_.run.people().find((l) => l.id === e.who);
      return i && Math.hypot(i.x - r.x, i.z - r.z) > 6 ? void 0 : (s.ok = 1, s.by = null, { say: o.say, snd: "quest_done" });
    }
  }
}, step(t_, e, a) {
  let o = t_.ts(e.id, a.id);
  if (!o.by || o.ok) return;
  let s = t_.run.people().find((n) => n.id === o.by);
  if (!s || s.dead) {
    o.by = null;
    let n = { say: TASK_TX.carryLost };
    t_.send(n), t_.event(n), t_.changed();
  }
}, done(t_, e, a, o) {
  return !!o.ok;
}, foes(t_, e, a, o, s, n) {
  if (!(o.n > 0)) return;
  let r = t_.at(s, a.from.at);
  (a.foes || []).forEach(([i, l, c], h) => {
    let f = t_.scale(l);
    for (let d = 0; d < f; d++) n.push({ name: t_.nm(e.id, a.id, "a", h, d), type: i, o: c, ...t_.ring(r, f + 1, d + h, 4.5) });
  });
}, objective(t_, e, a, o) {
  return tx(o.by ? TASK_TX.carryObjGo : TASK_TX.carryObj, { name: t(a.name) });
}, state(t_, e, a, o, s, n, r) {
  return o.ok ? "done" : n ? r === "from" ? o.by ? "busy" : "on" : o.by ? "on" : "idle" : "off";
}, frame(t_, e, a, o, s) {
  if (e.task[2] !== "from") return;
  let n = s.by && !s.ok ? t_.run.people().find((i) => i.id === s.by) : null, r = e.grp;
  n ? (r.position.set(n.x, t_.run.R.ground(n.x, n.z) + 2.5 + Math.sin((t_.g.time || 0) * 3) * 0.08, n.z), r.visible = true, e.ring.visible = false) : s.ok ? r.visible = false : r.position.set(e.home.x, t_.run.R.ground(e.home.x, e.home.z), e.home.z);
} } };
