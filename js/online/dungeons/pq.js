// BETA ONLINE: PARTY DUNGEONS, the party quest: the quest rooms' tasks, props, puzzles and the boss fight's extras, run by
// instance.js (run.pq; recovered from v1.121126).
// pq172 (Roy 14.11, the grove): a quest room with `wv` sends waves of its own monsters on a clock from the moment the party
// sets foot in it (waves(); they stack, the room is clear only when they are all out and down); a creature's guards are
// checked by the host too (strict); the echo stone sings only `hint.only` and the HUD carries the creatures' song (clue);
// a wrong note that is the tune's first counts as its first (again); cleared roots sink; the stream's flow follows the
// wheel and the roots (flowStep); the way in may have things to read (an entry room with tasks).
// pq1melody (Roy 19.11, the grove's flute stones): a seq task with show "ear" and rounds is copied by ear: the echo stone sings
// each round's song by sound only (pqear.js; no light, glyph or order on the stones), three songs of 3, 4 and 5 notes, the host
// checks every note (apply); a wrong note: the red NOPE of the damage font over her head and a comic boing (event); while it is
// open and she is in its room the camera steps back just enough to show every stone and the party (pqear.js).
// nopebig (Roy 20.11: "the NOPE should be huge on the screen, and everyone in the PQ should see it, everyone in the same room"):
// the host's check sends the wrong note's event to every page of the run as before (send: { nope, r, t, w: who played it });
// each page decides by its own room (nopeHere: her hero in that room, or she played it) and shows the big red NOPE in the
// middle of the screen (pqear.js bigNope) with the boing; pages in another room show neither (the toast stays as it was).
import * as THREE from '../../three.module.min.js';
import { t } from '../../i18n.js';
import { ETYPES } from '../../entities.js';
import { box, tcyl, cone, ball } from '../../models.js';
import { sfx } from '../../skills.js';
import { gameWindow } from '../inspect.js';
import { CONTENT, TASK_TX } from './content.js';
import { BOSSES } from './data.js';
import { seeded } from './rules.js';
import { inShape } from './boss.js';
import { roomAt } from './realm.js';
import { fill } from './texts.js';
import { dungeonCss } from './ui.js';
import { taskBeacon, TASK_LOOKS, TASK_KINDS } from './pqtasks.js';
import { dressProp } from './pqprops.js';
import { MobRoles } from './pqroles.js';
import { ArenaHazards } from './pqhazards.js';
import { bossVoice } from './pqsound.js';
import { sing, earStep, earOff, bigNope } from './pqear.js'; // (pq1melody: the grove's song by ear, three rounds, the camera's step back)

function sticks(t_, e, a = "#4a3a20") {
  for (let o = 0; o < 5; o++) tcyl(t_, 0.05, 0.08, 1.4, a, Math.sin(o * 1.3) * 0.5, 0.5, Math.cos(o * 1.3) * 0.5, 4).rotation.set(o * 0.7, o, 0.9);
}

const TAU = Math.PI * 2;

const tx = (t_, e) => fill(t(t_), e || {});

const hash32 = (t_) => {
  let e = 2166136261;
  for (let a of String(t_)) e ^= a.charCodeAt(0), e = Math.imul(e, 16777619);
  return e >>> 0;
};

const noInvertOn = () => {
  try {
    return /[?&]noinvert\b/.test(location.search) || localStorage.getItem("so.pq.noinvert") === "1";
  } catch {
    return false;
  }
};

const LOOKS = { fawn: (t_, e) => {
  box(t_, 0.5, 0.45, 0.9, "#b07a4a", 0, 0.7, 0), box(t_, 0.25, 0.3, 0.3, "#c08a5a", 0, 1, 0.5);
  for (let [a, o] of [[-0.18, -0.3], [0.18, -0.3], [-0.18, 0.3], [0.18, 0.3]]) box(t_, 0.1, 0.5, 0.1, "#8a5a3a", a, 0.25, o);
  sticks(t_, e);
}, owl: (t_, e) => {
  tcyl(t_, 0.12, 0.16, 1.6, "#5a4630", 0, 0.8, 0, 5), ball(t_, 0.32, "#a08a6a", 0, 1.9, 0, 1), ball(t_, 0.1, "#ffe080", -0.12, 2, 0.26, 1), ball(t_, 0.1, "#ffe080", 0.12, 2, 0.26, 1), box(t_, 1.1, 0.05, 1.1, "#d8d0b0", 0, 2.25, 0).rotation.z = 0.3;
}, kid: (t_, e) => {
  box(t_, 0.45, 0.4, 0.7, "#e8e0d0", 0, 0.55, 0), box(t_, 0.22, 0.26, 0.26, "#f0e8d8", 0, 0.8, 0.4), cone(t_, 0.05, 0.2, "#5a4630", -0.08, 1, 0.4, 4), cone(t_, 0.05, 0.2, "#5a4630", 0.08, 1, 0.4, 4), sticks(t_, e, e.root);
}, tablet: (t_, e) => {
  box(t_, 1.1, 1.4, 0.3, e.stone || "#a8a090", 0, 0.7, 0), box(t_, 1.15, 0.16, 0.35, e.moss || "#5a8a3a", 0, 1.4, 0);
}, plaque: (t_, e) => {
  box(t_, 0.9, 1.2, 0.2, e.bronze || e.marble || "#a08a6a", 0, 0.9, 0), tcyl(t_, 0.1, 0.12, 0.3, "#3a3438", 0, 0.15, 0, 5);
}, honey: (t_, e) => {
  for (let a = 0; a < 3; a++) tcyl(t_, 0.18, 0.2, 0.36, "#e0a030", -0.4 + a * 0.4, 0.18, 0, 6);
  ball(t_, 0.14, "#c8b060", 0.5, 0.5, 0.2, 1);
}, flute: (t_, e) => {
  box(t_, 0.8, 1.6, 0.6, e.stone || "#b8b098", 0, 0.8, 0);
  for (let a = 0; a < 4; a++) tcyl(t_, 0.05, 0.05, 0.5 + a * 0.15, "#c8a860", -0.22 + a * 0.15, 1.85 + a * 0.07, 0, 5);
}, echo: (t_, e) => {
  box(t_, 1.6, 2.2, 1, e.stone || "#b8b098", 0, 1.1, 0), box(t_, 1.8, 0.3, 1.2, e.moss || "#5a8a3a", 0, 2.3, 0);
  for (let a = 0; a < 6; a++) tcyl(t_, 0.04, 0.04, 0.6, "#c8a860", -0.5 + a * 0.2, 2.7, 0, 4);
}, wheel: (t_, e) => {
  let a = new THREE.Group();
  a.position.set(0, 1.6, 0), t_.add(a);
  for (let o = 0; o < 8; o++) {
    let s = box(a, 0.2, 3, 0.2, "#6a4a2a", 0, 0, 0);
    s.rotation.x = o / 8 * Math.PI;
  }
  tcyl(a, 0.3, 0.3, 0.5, "#4a3420", 0, 0, 0, 8).rotation.z = Math.PI / 2, t_.userData.spin = a, box(t_, 0.3, 2, 0.3, "#4a3420", -0.5, 1, 0), box(t_, 0.3, 2, 0.3, "#4a3420", 0.5, 1, 0);
}, roots: (t_, e) => {
  for (let a = 0; a < 6; a++) tcyl(t_, 0.14, 0.24, 2.4, e.root || "#5a4028", (a % 3 - 1) * 0.5, 0.6, a < 3 ? -0.3 : 0.3, 5).rotation.set(a % 2 ? 0.7 : -0.7, a, (a % 3 - 1) * 0.5);
}, runeFlute: (t_, e) => {
  box(t_, 1, 2.8, 0.8, e.stone || "#b8b098", 0, 1.4, 0);
  for (let a = 0; a < 5; a++) tcyl(t_, 0.06, 0.06, 0.8 + a * 0.2, "#d8c070", -0.3 + a * 0.15, 3.2 + a * 0.1, 0, 5);
}, valve: (t_, e) => {
  tcyl(t_, 0.25, 0.25, 1.4, e.bronze || "#b07a3a", 0, 0.7, 0, 8);
  let a = new THREE.Group();
  a.position.set(0, 1.5, 0), t_.add(a);
  for (let o = 0; o < 4; o++) box(a, 1.2, 0.1, 0.1, "#ff9a4a", 0, 0, 0).rotation.y = o * Math.PI / 4;
  t_.userData.spin = a;
}, gauge: (t_, e) => {
  tcyl(t_, 0.12, 0.14, 1.6, e.iron || "#3a3438", 0, 0.8, 0, 6), tcyl(t_, 0.7, 0.7, 0.14, e.bronze || "#b07a3a", 0, 2, 0, 16).rotation.x = Math.PI / 2;
  let a = new THREE.Group();
  a.position.set(0, 2, 0.1), t_.add(a), box(a, 0.06, 0.6, 0.04, "#ffe080", 0, 0.3, 0), t_.userData.needle = a;
}, automaton: (t_, e) => {
  box(t_, 0.4, 0.5, 0.3, e.bronze || "#b07a3a", 0, 0.45, 0), ball(t_, 0.16, "#d8a050", 0, 0.85, 0, 1), box(t_, 0.1, 0.35, 0.1, "#8a5a2a", -0.27, 0.45, 0), box(t_, 0.1, 0.35, 0.1, "#8a5a2a", 0.27, 0.45, 0);
}, seal: (t_, e) => {
  tcyl(t_, 0.4, 0.5, 1, e.iron || "#3a3438", 0, 0.5, 0, 8), tcyl(t_, 0.45, 0.45, 0.08, e.bronze || "#c08a40", 0, 1.6, 0, 16).rotation.x = Math.PI / 2;
}, mold: (t_, e) => {
  box(t_, 1.2, 0.5, 1.2, "#2a2420", 0, 0.25, 0), box(t_, 0.8, 0.1, 0.8, "#ff6a20", 0, 0.52, 0);
}, coolValve: (t_, e) => {
  tcyl(t_, 0.5, 0.6, 2.6, "#4a5a6a", 0, 1.3, 0, 8);
  let a = new THREE.Group();
  a.position.set(0, 2.8, 0), t_.add(a);
  for (let o = 0; o < 4; o++) box(a, 1.6, 0.14, 0.14, "#8ad8ff", 0, 0, 0).rotation.y = o * Math.PI / 4;
  t_.userData.spin = a;
}, lever: (t_, e) => {
  box(t_, 0.8, 0.6, 0.8, e.marble || "#b8c4c0", 0, 0.3, 0);
  let a = box(t_, 0.14, 1.4, 0.14, "#c8a050", 0, 1.1, 0);
  a.rotation.x = 0.5;
}, relic: (t_, e) => {
  tcyl(t_, 0.3, 0.4, 0.9, e.marble || "#b8c4c0", 0, 0.45, 0, 8), ball(t_, 0.3, e.glow || "#7af0ff", 0, 1.2, 0, 1, { basic: true });
}, mosaic: (t_, e) => {
  box(t_, 1.8, 1.8, 0.2, "#2a5a6a", 0, 1.2, 0), box(t_, 1.5, 1.5, 0.24, "#d8e8e0", 0, 1.2, 0);
}, cvalve: (t_, e) => {
  tcyl(t_, 0.3, 0.3, 1, "#c8a050", 0, 0.5, 0, 8);
  let a = new THREE.Group();
  a.position.set(0, 1.1, 0), t_.add(a);
  for (let o = 0; o < 3; o++) box(a, 1, 0.1, 0.1, "#7af0ff", 0, 0, 0).rotation.y = o * Math.PI / 3;
  t_.userData.spin = a;
}, offering: (t_, e) => {
  box(t_, 0.9, 0.3, 0.6, "#c8a060", 0, 0.35, 0), ball(t_, 0.18, "#ff9a60", -0.2, 0.6, 0, 1), ball(t_, 0.16, "#a0ff80", 0.2, 0.6, 0, 1);
}, statue: (t_, e) => {
  box(t_, 1, 0.6, 1, e.marble || "#b8c4c0", 0, 0.3, 0), box(t_, 0.6, 2, 0.5, e.marble || "#c8d0cc", 0, 1.6, 0), ball(t_, 0.3, "#d8e0dc", 0, 2.9, 0, 1), tcyl(t_, 0.04, 0.04, 3, "#c8a050", 0.5, 1.8, 0, 4);
}, tidePillar: (t_, e) => {
  tcyl(t_, 0.7, 0.9, 4.4, e.marble || "#b8c4c0", 0, 2.2, 0, 8), ball(t_, 0.45, e.glow || "#7af0ff", 0, 4.8, 0, 1, { basic: true });
}, oathTablet: (t_, e) => {
  box(t_, 1, 1.5, 0.25, "#2a2224", 0, 0.9, 0), box(t_, 1.2, 0.2, 0.5, e.marble || "#c8b8a8", 0, 0.1, 0);
}, sigil: (t_, e) => {
  tcyl(t_, 0.6, 0.7, 0.5, "#2a2224", 0, 0.25, 0, 6);
}, mural: (t_, e) => {
  box(t_, 3.4, 2.4, 0.3, "#5a3a30", 0, 1.4, 0), box(t_, 3, 2, 0.34, "#c88a5a", 0, 1.4, 0);
}, herm: (t_, e) => {
  box(t_, 0.8, 2.2, 0.7, e.marble || "#c8b8a8", 0, 1.1, 0), ball(t_, 0.35, "#d8c8b8", 0, 2.5, 0, 1), cone(t_, 0.1, 0.5, "#d8c8b8", -0.25, 2.8, 0, 4), cone(t_, 0.1, 0.5, "#d8c8b8", 0.25, 2.8, 0, 4);
}, masks: (t_, e) => {
  box(t_, 1.4, 1, 0.8, "#3a2a28", 0, 0.5, 0), ball(t_, 0.25, "#f0f0e8", -0.35, 1.2, 0, 1), ball(t_, 0.25, "#1a1a1e", 0.35, 1.2, 0, 1);
}, oathSeal: (t_, e) => {
  box(t_, 1.4, 0.5, 1.4, "#2a2224", 0, 0.25, 0), tcyl(t_, 0.5, 0.5, 1.8, "#4a3a36", 0, 1.4, 0, 6);
}, thread: (t_, e) => {
  tcyl(t_, 0.4, 0.4, 0.2, e.marble || "#6a5a8a", 0, 0.1, 0, 8), tcyl(t_, 0.14, 0.14, 1, "#ffd060", 0, 0.8, 0, 6);
}, hourglass: (t_, e) => {
  box(t_, 0.9, 0.1, 0.9, "#8a6a3a", 0, 0.05, 0), cone(t_, 0.4, 0.6, "#ffe8b0", 0, 0.45, 0, 6), cone(t_, 0.4, 0.6, "#ffe8b0", 0, 1.05, 0, 6).rotation.x = Math.PI, box(t_, 0.9, 0.1, 0.9, "#8a6a3a", 0, 1.4, 0);
}, starmap: (t_, e) => {
  tcyl(t_, 1.2, 1.2, 0.2, "#2a2048", 0, 0.9, 0, 12).rotation.x = -0.6, box(t_, 0.3, 0.8, 0.3, "#4a3e66", 0, 0.4, 0);
}, sculpture: (t_, e) => {
  box(t_, 1, 0.5, 1, e.marble || "#6a5a8a", 0, 0.25, 0), box(t_, 0.6, 1.6, 0.5, "#d8d0e8", 0, 1.3, 0);
}, vista: (t_, e) => {
  box(t_, 2.4, 0.2, 1.2, e.marble || "#6a5a8a", 0, 0.1, 0), box(t_, 0.1, 0.9, 1.2, "#d8d0e8", 1.15, 0.55, 0);
}, anchor: (t_, e) => {
  tcyl(t_, 0.8, 1, 0.5, e.marble || "#6a5a8a", 0, 0.25, 0, 8);
  let a = new THREE.Group();
  a.position.set(0, 1.6, 0), t_.add(a), tcyl(a, 1, 1, 0.1, "#ffd060", 0, 0, 0, 16).rotation.x = Math.PI / 2, t_.userData.spin = a;
}, loom: (t_, e) => {
  box(t_, 1.8, 0.2, 0.6, "#6a4a2a", 0, 1.6, 0);
  for (let a of [-0.8, 0.8]) box(t_, 0.15, 1.6, 0.15, "#6a4a2a", a, 0.8, 0);
  for (let a = 0; a < 7; a++) box(t_, 0.03, 1.3, 0.03, "#ffd060", -0.6 + a * 0.2, 0.9, 0);
}, strand: (t_, e) => {
  box(t_, 1, 0.4, 1, e.marble || "#6a5a8a", 0, 0.2, 0), tcyl(t_, 0.06, 0.06, 7, "#ffd060", 0, 3.6, 0, 4), ball(t_, 0.3, "#fff2c0", 0, 7.1, 0, 1, { basic: true });
} };

Object.assign(LOOKS, TASK_LOOKS);

export const PartyQuest = class {
  constructor(e) {
    this.run = e, this.g = e.g, this.d = e.d, this.P = CONTENT[e.d.id] || null, this.X = this.P?.pqx || {}, this.S = { b: { w: [], cur: -1, step: 0, t0: 0, cl: 0, mod: null } }, this.props = [], this.its = [], this.own = [], this.marks = /* @__PURE__ */ new Map(), this.local = { inv: null, nextInv: 0, walls: 0, lt: 0, sumT: 0, clT: 0, foot: 0, immT: 0 }, this.offs = [], this.carry = {}, this.wins = [], this.lts = [], this.roles = new MobRoles(this), this.arena = new ArenaHazards(this), this.voice = {};
  }
  get on() {
    return !!this.P;
  }
  np() {
    return Math.max(1, Math.min(6, (this.run.view?.members || []).length || this.run.people().length || 1));
  }
  host() {
    return this.run.host();
  }
  now() {
    return this.run.now();
  }
  roomI(e) {
    return this.d.route.findIndex((a) => a.id === e);
  }
  roomOpen(e) {
    let a = this.run;
    return e >= 0 && (e === 0 || a.done[e - 1]) && a.stage >= e;
  }
  at(e, a) {
    let o = e.cx + a[0] * (e.w / 2 - 1.8), s = e.cz - a[1] * (e.len / 2 - 1.8);
    return Math.abs(a[1]) > 0.78 && Math.abs(o) < 3.4 && (o = (a[0] < 0 ? -1 : 1) * 3.4), { x: o, z: s };
  }
  scale(e, a = 0.35) {
    let o = this.np() - 1;
    return o ? Math.min(e * 3, e + Math.round(e * a * o + 0.25)) : e;
  }
  ts(e, a) {
    let o = this.S[e] ||= {};
    return o[a] ||= {};
  }
  build() {
    if (!this.on) return;
    let e = this.run, a = this.g, o = e.R.layout, s = this.d.theme;
    this.ringGeo = new THREE.RingGeometry(1.15, 1.4, 28), this.ringGeo.rotateX(-Math.PI / 2), this.own.push(this.ringGeo), this.d.route.forEach((l, c) => {
      if (l.kind !== "quest" && !(l.kind === "entry" && l.tasks)) return; // (pq172: the grove's way in has its own things to read)
      let h = o.rooms[c];
      for (let f of l.tasks) this.buildTask(l, c, h, f, s);
    });
    let n = e.R.props.arena;
    (this.X.ward || []).forEach((l, c) => {
      l.spots.forEach((h, f) => {
        let d = h[0] / 180 * Math.PI, u = n.x + Math.sin(d) * n.r * h[1], p = n.z + Math.cos(d) * n.r * h[1], m = this.prop(l.look, u, p, s, { glyph: String(f + 1) });
        m.grp.visible = false, m.ward = [c, f], this.it({ x: u, z: p }, () => tx(l.use) + ` (${f + 1}/${l.n})`, () => this.wardIt(c, f), () => this.S.b.cur === c && this.S.b.step === f && this.bossLive());
      });
    });
    let r = e.net, i = (l, c) => this.offs.push(r.on(l, c));
    i("pq", (l) => {
      if (l?.s && typeof l.s == "object") {
        let c = this.S;
        this.S = l.s, this.S.b ||= { w: [], cur: -1, step: 0 }, this.changed(c);
      }
      l?.ev && this.event(l.ev);
    }), i("pqa", (l, c) => {
      this.host() && l && typeof l == "object" && this.apply({ ...l, who: c });
    }), i("hello", () => {
      this.host() && this.send();
    }), i("lt", (l) => this.lastThreadShow(l, false)), i("pqr", (l) => this.roles.heard(l));
  }
  prop(e, a, o, s, n = {}) {
    let r = new THREE.Group();
    r.position.set(a, this.run.R.ground?.(a, o) || 0, o), this.run.R.root.add(r), (LOOKS[e] || LOOKS.plaque)(r, s);
    let dz = null; try { dz = dressProp(r, e, s, this.own); } catch (x) { console.warn('[dungeons] prop look', x); } // (pqlook165: its look richer, the cue to use it; pqprops.js)
    let i = new THREE.MeshBasicMaterial({ color: s.ring || s.rootGlow || "#ffd060", transparent: true, opacity: 0.4, depthWrite: false });
    this.own.push(i);
    let l = new THREE.Mesh(this.ringGeo, i);
    l.position.y = 0.06, l.userData.fx = true, r.add(l);
    let c = { grp: r, ring: l, rm: i, look: e, glyph: null, k: Math.random() * 6, dz };
    return n.glyph && (c.glyph = this.label(r, n.glyph, n.gy ?? 3.1)), n.beacon && (c.beacon = taskBeacon(r, this.own, s.ring || s.rootGlow || "#ffd060")), this.props.push(c), c;
  }
  label(e, a, o) {
    let s = document.createElement("canvas");
    s.width = s.height = 64;
    let n = new THREE.CanvasTexture(s);
    n.colorSpace = THREE.SRGBColorSpace;
    let r = new THREE.SpriteMaterial({ map: n, transparent: true, depthWrite: false }), i = new THREE.Sprite(r);
    i.scale.setScalar(1.1), i.position.y = o, i.userData.fx = true, e.add(i), this.own.push(n, r);
    let l = { sp: i, set: (c, h = "#fff6d0") => {
      if (l.s === c + h) return;
      l.s = c + h;
      let f = s.getContext("2d");
      f.clearRect(0, 0, 64, 64), f.fillStyle = "rgba(0,0,0,.55)", f.beginPath(), f.arc(32, 32, 29, 0, TAU), f.fill(), f.fillStyle = h, f.font = "bold 36px serif", f.textAlign = "center", f.textBaseline = "middle", f.fillText(c, 32, 34), n.needsUpdate = true;
    } };
    return l.set(a), l;
  }
  it(e, a, o, s) {
    let n = this.g, r = this.run.R, i = n.addInteract({ pos: { x: e.x, z: e.z }, r: 2.5, h: 2.2, label: a, cond: () => n.world.realm === r && !this.run.gone && s(), onUse: o });
    return this.its.push(i), i;
  }
  buildTask(e, a, o, s, n) {
    let r = () => this.roomOpen(a) && this.avail(e, s), i = e.id, l = s.id, c = () => this.ts(i, l);
    if (TASK_KINDS[s.k] && TASK_KINDS[s.k].build(this, e, a, o, s, n, r), s.k === "collect" && s.items.forEach((h, f) => {
      let d = this.at(o, h.at), u = this.prop(h.look, d.x, d.z, n, { glyph: h.glyph });
      if (u.task = [i, l, "item", f], this.it(d, () => `${tx(s.verb)} ${tx(h.name)}`, () => this.useItem(e, s, f), () => r() && !(c().got & 1 << f) && this.itemShown(e, s, f)), h.lock || h.timed) {
        let p = h.lock || h.timed, m = this.at(o, p.at), g = this.prop(p.look, m.x, m.z, n);
        g.task = [i, l, "lock", f], this.it(m, () => tx(p.label), () => this.act(i, l, "lock", f), () => r() && !(c().got & 1 << f) && !this.itemShown(e, s, f));
      }
    }), s.k === "lore" && s.items.forEach((h) => {
      let f = this.at(o, h.at), d = this.prop(h.look, f.x, f.z, n);
      d.lore = true, this.it(f, () => `${tx(TASK_TX.read)} ${tx(TASK_TX.optional)}`, () => this.read(h.text, i), () => this.run.stage >= a);
    }), s.k === "seq") {
      if (this.seqStones(s).forEach((f, d) => {
        let u = this.at(o, f.at), p = this.prop(f.look, u.x, u.z, n, { glyph: f.glyph });
        p.task = [i, l, "stone", d], p.stone = d, this.it(u, () => `${tx(s.verb)}: ${tx(f.name)} ${f.glyph}`, () => this.useStone(e, s, d), () => r() && !c().ok);
      }), s.hint) {
        let f = this.at(o, s.hint.at);
        this.prop(s.hint.look, f.x, f.z, n), this.it(f, () => tx(s.hint.label), () => this.playSeq(e, s), () => r() && !c().ok);
      }
      for (let f of s.clues || []) {
        let d = this.at(o, f.at);
        this.prop(f.look, d.x, d.z, n).lore = true, this.it(d, () => tx(TASK_TX.read), () => this.read(f.text, i), () => this.run.stage >= a);
      }
    }
    if (s.k === "chain" && (s.steps.forEach((h, f) => {
      let d = this.at(o, h.at), u = this.prop(h.look, d.x, d.z, n, { glyph: String(f + 1) });
      u.task = [i, l, "step", f], this.it(d, () => tx(h.label), () => this.act(i, l, "step", f), () => r() && (c().n || 0) === f);
    }), s.carry)) {
      let h = this.at(o, s.carry.from), f = this.prop(s.carry.look, h.x, h.z, n);
      f.ring.visible = false, this.carry[i + ":" + l] = { P: f, pts: [h, ...s.steps.map((d) => this.at(o, d.at))] };
    }
    if (s.k === "dials") {
      if (s.dials.forEach((h, f) => {
        let d = this.at(o, h.at), u = this.prop(h.look, d.x, d.z, n, { glyph: "·" });
        u.task = [i, l, "dial", f], u.dial = f, this.it(d, () => `${tx(s.verb)} (${this.dialStr(s, f)})`, () => this.act(i, l, "turn", f), () => r() && !c().ok);
      }), s.meter) {
        let h = this.at(o, s.meter.at);
        this.meter = { P: this.prop(s.meter.look, h.x, h.z, n, { glyph: "0", gy: 3.2 }), T: s, rid: i, tid: l }, this.meter.P.ring.visible = false;
      }
      for (let h of s.clues || []) {
        let f = this.at(o, h.at);
        this.prop(h.look, f.x, f.z, n).lore = true, this.it(f, () => tx(TASK_TX.read), () => this.read(h.text, i), () => this.run.stage >= a);
      }
    }
    if (s.k === "quiz" || s.k === "choice") {
      let h = this.at(o, s.at), f = this.prop(s.look, h.x, h.z, n);
      f.task = [i, l, s.k, 0], this.it(h, () => tx(s.label) + (s.opt ? " " + tx(TASK_TX.optional) : ""), () => s.k === "quiz" ? this.quiz(e, s) : this.choose(e, s), () => r() && (s.k === "quiz" ? !this.taskDone(e, s) : c().c == null));
    }
    s.k === "defend" && s.anchors.forEach((h, f) => {
      let d = this.at(o, h.at), u = this.prop(h.look, d.x, d.z, n, { glyph: String(f + 1) });
      u.task = [i, l, "anchor", f], this.it(d, () => `${tx(s.verb)} (${f + 1}/${s.anchors.length})`, () => this.act(i, l, "anchor", f), () => r() && (c().a || 0) === f && !c().on);
    });
  }
  avail(e, a) {
    if (!a.after) return true;
    let o = e.tasks.find((s) => s.id === a.after);
    return !o || this.taskDone(e, o);
  }
  act(e, a, o, s, n) {
    let r = { r: e, t: a, a: o, i: s, j: n };
    this.host() ? this.apply({ ...r, who: this.run.me() }) : this.run.net.send("pqa", r) || this.apply({ ...r, who: this.run.me() });
  }
  send(e) {
    this.run.net.send("pq", { s: this.S, ev: e || null });
  }
  apply(e) {
    let a = this.d.route.find((l) => l.id === e.r);
    if (!a && e.r !== "_b") return;
    let o = this.roomI(e.r), s = a?.tasks?.find((l) => l.id === e.t), n = e.r === "_b" ? null : this.ts(e.r, e.t), r = this.now(), i = null;
    if (e.r === "_b") i = this.applyWard(e);
    else {
      if (!s || !this.roomOpen(o) || !this.avail(a, s)) return;
      if (TASK_KINDS[s.k]) {
        if (i = TASK_KINDS[s.k].apply(this, e, a, s, n), i === void 0) return;
      } else if (s.k === "collect") {
        let l = s.items[e.i], c = 1 << e.i;
        if (!l) return;
        e.a === "lock" ? (l.timed ? (n.until ||= {}, n.until[e.i] = r + (this.np() > 1 ? l.timed.s[1] : l.timed.s[0])) : n.lock = (n.lock || 0) | c, i = { say: (l.lock || l.timed).say }) : e.a === "take" && !(n.got & c) && this.itemShown(a, s, e.i) && !(s.strict && this.alive(this.itemGuards(a, s, e.i))) && (n.got = (n.got || 0) | c, i = { say: l.say, got: [l.name, this.bits(n.got), s.items.length], snd: "pickup" });
      } else if (s.k === "seq") {
        if (n.ok) return;
        let l = this.seqOf(s, n.rd || 0);
        if (s.rounds) { // (pq1melody: by ear, three songs; a song done starts the next, the last one ends the task; a wrong note: NOPE)
          if (l[n.n || 0] !== e.i) { n.n = s.again && l[0] === e.i ? 1 : 0; i = { wrong: 1, nope: 1, r: e.r, t: e.t, w: e.who || null }; }
          else if (n.n = (n.n || 0) + 1, i = { note: e.i, r: e.r, t: e.t }, n.n >= l.length) (n.rd || 0) + 1 < s.rounds.length ? (n.rd = (n.rd || 0) + 1, n.n = 0, i.round = [n.rd + 1, s.rounds.length], i.snd = "glyph") : (n.ok = 1, i.say = s.say || null, i.snd = "quest_done");
        } else
        l[n.n || 0] === e.i ? (n.n = (n.n || 0) + 1, i = { note: e.i, r: e.r, t: e.t }, n.n >= l.length && (n.ok = 1, i.say = s.say || null, i.snd = "quest_done")) : (n.n = s.again && l[0] === e.i ? 1 : 0, i = { wrong: 1 });
      } else if (s.k === "chain") {
        if ((n.n || 0) !== e.i) return;
        n.n = e.i + 1, i = { say: s.steps[e.i].say, snd: "door_stone" };
      } else if (s.k === "dials") {
        if (n.ok) return;
        n.v ||= s.dials.map(() => 0), n.v[e.i] = (n.v[e.i] + 1) % s.states, i = { snd: "clang" }, this.dialsOk(s, n.v) && (n.ok = 1, i.say = s.say, i.snd = "quest_done");
      } else if (s.k === "quiz") {
        let l = n.q || 0, c = s.qs[l];
        if (!c) return;
        e.j === c.ok ? (n.q = l + 1, i = n.q >= s.qs.length ? { say: s.say, snd: "quest_done" } : { snd: "glyph", quiz: 1 }) : i = { wrong: 1, hint: [e.r, e.t] };
      } else if (s.k === "choice") {
        if (n.c != null || !s.opts[e.i]) return;
        n.c = e.i, s.opts[e.i].mod && (this.S.b.mod = s.opts[e.i].mod), i = { say: s.opts[e.i].say, snd: "fate_bind" };
      } else if (s.k === "defend") {
        if ((n.a || 0) !== e.i || n.on) return;
        n.on = 1, n.t0 = r, n.w = 0, n.away = 0, i = { snd: "fate_spin" };
      }
    }
    this.send(i), i && this.event(i), this.changed();
  }
  bits(e) {
    let a = 0;
    for (; e; ) a += e & 1, e >>= 1;
    return a;
  }
  useItem(e, a, o) {
    let s = a.items[o];
    if (this.alive(this.itemGuards(e, a, o))) {
      this.g.ui?.toast?.(t(TASK_TX.guarded), 2200);
      return;
    }
    this.act(e.id, a.id, "take", o);
  }
  itemShown(e, a, o) {
    let s = a.items[o], n = this.ts(e.id, a.id);
    return s.lock ? !!(n.lock & 1 << o) : s.timed ? (n.until?.[o] || 0) > this.now() : true;
  }
  useStone(e, a, o) {
    this.flash(e.id, a.id, "stone", o), this.note(a, o), this.act(e.id, a.id, "stone", o);
  }
  note(e, a) {
    let o = this.seqStones(e)[a];
    sfx(o?.note || "glyph", "glyph");
  }
  seqOf(e, rd = 0) {
    if (e.rounds) { // (pq1melody: one song per round, of rounds[rd] notes)
      let k = this.run.id + ":" + rd;
      return (e._seq ||= {})[k] ||= this.drawSong(e, rd);
    }
    return e._seq ? e._seq[this.run.id] || (e._seq[this.run.id] = this.drawSeq(e)) : (e._seq = {}, e._seq[this.run.id] = this.drawSeq(e));
  }
  // pq1melody: a song of rounds[rd] notes from the run's seed, the same on every page; no note twice in a row (two equal notes
  // in a row are hard to tell apart by ear), and every song after the first uses at least three of the stones
  drawSong(e, rd) {
    let a = seeded(hash32(this.run.id + ":" + e.id + ":" + rd)), n = e.stones.length, o = [];
    for (let s = 0; s < 40; s++) {
      o = [];
      for (let i = 0; i < e.rounds[rd]; i++) { let r = Math.floor(a() * (n - (i ? 1 : 0))); i && r >= o[i - 1] && r++; o.push(r); }
      if (!rd || new Set(o).size >= Math.min(3, n)) break;
    }
    return o;
  }
  drawSeq(e) {
    let a = seeded(hash32(this.run.id + ":" + e.id));
    return e.fixed && !e.shuffle ? e.fixed.map((o) => o >= 0 ? o : Math.floor(a() * e.stones.length)) : e.fixed ? this.seqStones(e).map((o, s) => s).sort((o, s) => this.seqStones(e)[o].k - this.seqStones(e)[s].k) : Array.from({ length: e.len }, () => Math.floor(a() * e.stones.length));
  }
  seqStones(e) {
    if (!e.shuffle) return e.stones;
    if (e._st ||= {}, e._st[this.run.id]) return e._st[this.run.id];
    let a = seeded(hash32(this.run.id + ":st:" + e.id)), o = e.stones.map((s) => s.at);
    for (let s = o.length - 1; s > 0; s--) {
      let n = Math.floor(a() * (s + 1));
      [o[s], o[n]] = [o[n], o[s]];
    }
    return e._st[this.run.id] = e.stones.map((s, n) => ({ ...s, at: o[n], k: n }));
  }
  playSeq(e, a) {
    if (a.show === "ear") { sing(this, e, a, true); return; } // (pq1melody: sound only)
    let o = this.seqOf(a), s = this.seqStones(a), n = a.show === "memory", h = a.hint?.only;
    if (h) {
      (this.local.echo ||= {})[a.id] = h[0], this.g.ui?.toast?.(tx(a.hint.say, { s: h.map((r) => `${h.length > 1 ? r + 1 + ": " : ""}${s[o[r]].glyph} ${t(s[o[r]].name)}`).join("  ") }), 6e3);
      h.forEach((r, i) => setTimeout(() => {
        this.run.gone || (this.flash(e.id, a.id, "stone", o[r]), this.note(a, o[r]));
      }, 400 + i * 850));
      return;
    }
    this.g.ui?.toast?.(tx(n ? TASK_TX.seqMemory : TASK_TX.seqHint, { s: o.map((r) => s[r].glyph).join("  ") }), n ? 4500 : 7e3), o.forEach((r, i) => setTimeout(() => {
      this.run.gone || (this.flash(e.id, a.id, "stone", r), this.note(a, r));
    }, 400 + i * 850));
  }
  flash(e, a, o, s) {
    let n = this.props.find((r) => r.task && r.task[0] === e && r.task[1] === a && r.task[2] === o && r.task[3] === s);
    n && (n.fl = 0.7);
  }
  dialStr(e, a) {
    let o = (this.ts(this.roomIdOf(e), e.id).v || [])[a] || 0;
    return e.mode === "match" ? e.symbols[o] : `${e.dials[a].glyph}: ${o}`;
  }
  roomIdOf(e) {
    return this.d.route.find((a) => a.tasks?.includes(e))?.id;
  }
  dialsOk(e, a) {
    return e.mode === "sum" ? a.reduce((o, s, n) => o + s * e.weights[n], 0) === e.target : e.dials.every((o, s) => a[s] === o.want);
  }
  read(e, a) {
    dungeonCss(), this.closeWins();
    let o = gameWindow({ id: "pq-read", title: t(TASK_TX.lore), cls: "dgwin dgrw" });
    o.body.innerHTML = '<p class="dg-blurb"></p><div class="dg-act"><button type="button" class="sobtn" data-a="ok"></button></div>', o.body.querySelector("p").textContent = t(e);
    let s = o.body.querySelector("[data-a=ok]");
    s.textContent = t(TASK_TX.close), s.addEventListener("click", () => o.close()), this.wins.push(o), this.run.tele("pq_lore", { r: a }), setTimeout(() => s.focus(), 30);
  }
  closeWins() {
    for (let e of this.wins) e.close();
    this.wins = [];
  }
  quiz(e, a) {
    dungeonCss(), this.closeWins();
    let o = this.ts(e.id, a.id), s = a.qs[o.q || 0];
    if (!s) return;
    let n = gameWindow({ id: "pq-quiz", title: t(a.label), cls: "dgwin dgrw" });
    n.body.innerHTML = `<p class="dg-blurb"></p><div class="dg-act">${s.a.map((r, i) => `<button type="button" class="sobtn" data-j="${i}"></button>`).join("")}</div>`, n.body.querySelector("p").textContent = t(s.q), n.body.querySelectorAll("[data-j]").forEach((r) => {
      r.textContent = t(s.a[+r.dataset.j]), r.addEventListener("click", () => {
        n.close(), this.act(e.id, a.id, "answer", 0, +r.dataset.j);
      });
    }), this.wins.push(n);
  }
  choose(e, a) {
    dungeonCss(), this.closeWins();
    let o = gameWindow({ id: "pq-choice", title: t(a.label), cls: "dgwin dgrw" });
    o.body.innerHTML = `<p class="dg-blurb"></p><div class="dg-act">${a.opts.map((s, n) => `<button type="button" class="sobtn" data-j="${n}"></button>`).join("")}</div>`, o.body.querySelector("p").textContent = t(a.q), o.body.querySelectorAll("[data-j]").forEach((s) => {
      s.textContent = t(a.opts[+s.dataset.j].label), s.addEventListener("click", () => {
        o.close(), this.act(e.id, a.id, "pick", +s.dataset.j);
      });
    }), this.wins.push(o);
  }
  event(e) {
    let a = this.g;
    if (e.ar) {
      this.arena.event(e);
      return;
    }
    if (e.nope) { // (pq1melody: a wrong note: the red NOPE, a boing; the song starts again. nopebig: big, mid-screen, for the room)
      this.nopeHere(e) && (bigNope(), sfx("boing", "deflect")), a.ui?.toast?.(t(TASK_TX.seqWrong), 3e3);
      return;
    }
    if (e.round) { // (pq1melody: a song played right: the next one, sung by the echo stone a moment later: pqear.js)
      a.ui?.toast?.(tx(TASK_TX.seqNext, { r: e.round[0], k: e.round[1] }), 2600), e.snd && sfx(e.snd, "pickup");
      if (e.note != null && !this.host()) { let o = this.d.route.find((s) => s.id === e.r)?.tasks?.find((s) => s.id === e.t); o && (this.flash(e.r, e.t, "stone", e.note), this.note(o, e.note)); }
      return;
    }
    if (e.wrong) {
      let o = e.hint && this.d.route.find((s) => s.id === e.hint[0])?.tasks?.find((s) => s.id === e.hint[1]);
      a.ui?.toast?.(o ? tx(TASK_TX.quizWrong, { h: t(o.hint) }) : t(TASK_TX.seqWrong), 4200), sfx("deflect", "clang");
      return;
    }
    if (e.def && a.ui?.toast?.(tx(TASK_TX.defendNext, { n: e.def[0], m: e.def[1] }), 2400), e.got && a.ui?.toast?.(tx(TASK_TX.got, { name: t(e.got[0]), n: e.got[1], m: e.got[2] }), 1800), e.say && setTimeout(() => a.ui?.toast?.(t(e.say), 4200), e.got ? 600 : 0), e.snd && sfx(e.snd, "pickup"), e.note != null && !this.host()) {
      let o = this.d.route.find((s) => s.id === e.r)?.tasks?.find((s) => s.id === e.t);
      o && (this.flash(e.r, e.t, "stone", e.note), this.note(o, e.note));
    }
    e.ward && this.wardEvent(e);
  }
  // nopebig: does this page show a wrong note's NOPE? she played it, or her hero stands in the room of its task (this dungeon)
  nopeHere(e) {
    if (e.w && e.w === this.run.me()) return true;
    let H = this.g.player, LY = this.run.R?.layout, i = this.roomI(e.r);
    return !!(H && LY && i >= 0 && this.g.world?.realm === this.run.R && roomAt(LY, H.pos.x, H.pos.z) === LY.rooms[i]);
  }
  changed() {
    this.dirty = true;
  }
  nm(e, a, ...o) {
    return `${this.run.tag}:${e}:${a}:${o.join(":")}`;
  }
  itemGuards(e, a, o) {
    return (a.items[o].guard || []).flatMap(([n, r], i) => Array.from({ length: r + Math.floor((this.np() - 1) / 2) * (i === 0 ? 1 : 0) }, (l, c) => this.nm(e.id, a.id, "g", o, i, c)));
  }
  alive(e) {
    return e.some((a) => this.run.alive(a));
  }
  wake(e, a) {
    for (let o of e) this.run.woke.has(o.name) || (this.run.woke.add(o.name), this.run.spawn(o.type, o.x, o.z, o.name, { elite: !!o.o?.elite, level: this.d.lv.min + (o.o?.elite ? 4 : 2), aggro: 30 }));
  }
  ring(e, a, o, s = 2.6) {
    let n = o / Math.max(1, a) * TAU + 0.4;
    return { x: e.x + Math.sin(n) * s, z: e.z + Math.cos(n) * s };
  }
  foes(e, a, o) {
    let s = [];
    for (let n of e.tasks) {
      let r = this.ts(e.id, n.id);
      if (TASK_KINDS[n.k]?.foes && TASK_KINDS[n.k].foes(this, e, n, r, o, s), n.k === "collect" && n.items.forEach((i, l) => {
        let c = this.at(o, i.at);
        (i.guard || []).forEach(([h, f, d], u) => {
          let p = f + (u === 0 ? Math.floor((this.np() - 1) / 2) : 0);
          for (let m = 0; m < p; m++) s.push({ name: this.nm(e.id, n.id, "g", l, u, m), type: h, o: d, ...this.ring(c, p + 1, m, 3) });
        }), r.got & 1 << l && (i.take || []).forEach(([h, f, d], u) => {
          let p = this.scale(f);
          for (let m = 0; m < p; m++) s.push({ name: this.nm(e.id, n.id, "t", l, u, m), type: h, o: d, ...this.ring(c, p, m, 5) });
        });
      }), n.k === "chain" && n.steps.forEach((i, l) => {
        (r.n || 0) > l && (i.foes || []).forEach(([c, h, f], d) => {
          let u = this.scale(h), p = this.at(o, i.at);
          for (let m = 0; m < u; m++) s.push({ name: this.nm(e.id, n.id, "s", l, d, m), type: c, o: f, ...this.ring(p, u, m, 5) });
        });
      }), n.k === "choice" && r.c != null && (n.opts[r.c].foes || []).forEach(([i, l, c], h) => {
        let f = this.scale(l, 0.3), d = { x: o.cx, z: o.cz };
        for (let u = 0; u < f; u++) s.push({ name: this.nm(e.id, n.id, "c", r.c, h, u), type: i, o: c, ...this.ring(d, f, u, 4) });
      }), n.k === "defend") for (let i = 0; i <= (r.a || 0) && i < n.anchors.length; i++) {
        let l = i === (r.a || 0) ? r.w || 0 : r.wd?.[i] || 0, c = this.at(o, n.anchors[i].at);
        for (let h = 1; h <= l; h++) n.foes.forEach(([f, d, u], p) => {
          let m = this.np() > 1 ? this.scale(d, 0.3) : d;
          for (let g = 0; g < m; g++) s.push({ name: this.nm(e.id, n.id, "d", i, h, p, g), type: f, o: u, ...this.ring(c, m + 1, g + h, 6) });
        });
      }
    }
    return s;
  }
  fight(e, a, o) {
    if (!this.avail(e, a)) return false;
    let s = e.id + ":" + a.id, n = this.run.waves[s] || 0, r = (i) => a.waves[i].foes.flatMap(([l, c, h], f) => Array.from({ length: this.scale(c) }, (d, u) => ({ type: l, o: h || {}, name: this.nm(e.id, a.id, "w", i, f, u) })));
    for (; n < a.waves.length; ) {
      let i = r(n);
      if (this.run.woke.has(s + ":" + n) || (this.run.woke.add(s + ":" + n), i.forEach((l, c) => {
        let h = c / i.length * TAU, f = o.cx + Math.sin(h) * o.w * 0.28, d = o.cz + Math.cos(h) * o.len * 0.22;
        this.run.spawn(l.type, f, d, l.name, { elite: !!l.o.elite, level: this.d.lv.min + (l.o.elite ? 4 : 2) });
      }), n > 0 && this.g.ui?.toast?.(tx(TASK_TX.waves, { n: n + 1, m: a.waves.length }), 1800)), i.some((l) => this.run.alive(l.name))) break;
      n++, this.run.waves[s] = n;
    }
    return n >= a.waves.length;
  }
  taskDone(e, a) {
    let o = this.ts(e.id, a.id);
    if (TASK_KINDS[a.k]) return TASK_KINDS[a.k].done(this, e, a, o);
    switch (a.k) {
      case "collect":
        return this.bits(o.got || 0) >= a.items.length;
      case "seq":
      case "dials":
        return !!o.ok;
      case "chain":
        return (o.n || 0) >= a.steps.length;
      case "quiz":
        return (o.q || 0) >= a.qs.length;
      case "choice":
        return o.c != null;
      case "defend":
        return (o.a || 0) >= a.anchors.length;
      case "fight":
        return (this.run.waves[e.id + ":" + a.id] || 0) >= a.waves.length;
      default:
        return true;
    }
  }
  room(e, a) {
    let o = this.run.R.layout.rooms[a], s = this.foes(e, a, o);
    this.wake(s, o);
    let n = true;
    for (let r of e.tasks) {
      if (r.k === "fight") {
        this.fight(e, r, o) || (n = false);
        continue;
      }
      if (r.k === "defend" && this.host() && this.defendStep(e, r, o), TASK_KINDS[r.k]?.step && this.host() && this.avail(e, r) && TASK_KINDS[r.k].step(this, e, r, o), r.k === "collect" && this.host()) {
        let i = this.ts(e.id, r.id);
        for (let [l, c] of Object.entries(i.until || {})) if (c && c <= this.now() && !(i.got & 1 << +l)) {
          i.until[l] = 0;
          let h = { say: r.items[+l].timed.miss };
          this.send(h), this.event(h);
        }
      }
      !r.opt && !this.taskDone(e, r) && (n = false);
    }
    e.wv && !this.waves(e, o) && (n = false);
    n && !s.some((r) => this.run.alive(r.name)) && this.host() && (this.run.goal(a), this.run.tele("pq_room", { room: e.id }));
  }
  // pq172 (Roy 14.11, the grove: "5x the monsters, a wave every 10 s, the waves stack"): a room with wv sends that many waves of
  // its own monsters, every `every` s from the moment the first of the party sets foot in it (past its doorway; the host's clock
  // in S.wv, so every page counts the same waves; a page that sees it before the host's word counts from what it saw), each wave as big as the room's own
  // count (party-scaled as the rest). They come from the room's edges at whoever is in it, and do not wait for the last one
  // to fall: they stack. The room is clear when its tasks are done AND every wave is out and down. Returns that.
  waveT0(e) {
    let a = this.S.wv ||= {}, o = this.local.wv ||= {};
    if (a[e.id] == null && o[e.id] == null) {
      let s = this.run.R.layout.rooms[this.roomI(e.id)];
      if (s && this.run.people().some((n) => !n.dead && n.x > s.x0 && n.x < s.x1 && n.z < s.z0 - 2.5 && n.z > s.z1)) this.host() ? (a[e.id] = this.now(), this.send()) : o[e.id] = this.now();
    }
    return a[e.id] ?? o[e.id] ?? null;
  }
  waveOut(e) {
    let a = e.wv, o = this.waveT0(e);
    return o == null ? 0 : Math.max(0, Math.min(a.n, 1 + Math.floor((this.now() - o) / a.every)));
  }
  waveNames(e, a) { // (made once per room, wave and party size: no per-frame lists)
    let o = (this._wn ||= {})[e.id] ||= [];
    return o[a * 8 + this.np()] ||= e.wv.foes.flatMap(([o, s, n], r) => Array.from({ length: this.scale(s) }, (i, l) => ({ type: o, o: n || {}, name: this.nm(e.id, "wv", a, r, l) })));
  }
  waves(e, a) {
    let o = this.waveOut(e), s = true;
    for (let n = 0; n < e.wv.n; n++) {
      let r = this.waveNames(e, n);
      if (n < o && ((this._ws ||= {})[e.id] || 0) <= n) {
        this._ws[e.id] = n + 1;
        let i = n * 2.399, ex = a.w / 2 - 2.2, ez = a.len / 2 - 2.2;
        r.forEach((l, c) => {
          let h = i + c / r.length * TAU, f = a.cx + Math.sin(h) * ex, d = a.cz + Math.cos(h) * ez;
          this.run.spawn(l.type, f, d, l.name, { elite: !!l.o.elite, level: this.d.lv.min + (l.o.elite ? 4 : 2), aggro: 60 });
        });
        n === o - 1 && (this.g.ui?.toast?.(tx(TASK_TX.waveCome, { n: n + 1, m: e.wv.n }), 2200), sfx("fate_spin", "clang"));
      }
      if (n >= o) s = false;
      else for (let l of r) if (this.run.alive(l.name)) { s = false; break; }
    }
    return s;
  }
  waveLine(e) {
    if (!e.wv) return "";
    let a = this.waveOut(e), o = 0;
    for (let n = 0; n < a; n++) for (let r of this.waveNames(e, n)) this.run.alive(r.name) && o++;
    if (a >= e.wv.n) return o ? tx(TASK_TX.waveLast, { k: o }) : "";
    return a ? tx(TASK_TX.waveLine, { n: a, m: e.wv.n, s: Math.max(0, Math.ceil(this.waveT0(e) + a * e.wv.every - this.now())), k: o }) : "";
  }
  defendStep(e, a, o) {
    let s = this.ts(e.id, a.id);
    if (!s.on) return;
    let n = this.now(), r = this.at(o, a.anchors[s.a || 0].at), i = n - s.t0, l = this.np() > 1 ? a.hold[1] : a.hold[0], c = this.run.people().some((f) => !f.dead && Math.hypot(f.x - r.x, f.z - r.z) < 8);
    if (s.away = c ? 0 : (s.away || 0) + (this._dt || 1 / 60), s.away > 4) {
      s.on = 0, s.w = 0;
      let f = { say: TASK_TX.defendLost };
      this.send(f), this.event(f);
      return;
    }
    let h = Math.min(Math.ceil(l / a.every), 1 + Math.floor(i / a.every));
    if (h !== s.w && (s.w = h, this.send()), i >= l) {
      (s.wd ||= {})[s.a || 0] = s.w, s.a = (s.a || 0) + 1, s.on = 0, s.w = 0;
      let f = s.a >= a.anchors.length ? { say: a.say, snd: "quest_done" } : { def: [s.a + 1, a.anchors.length], snd: "fate_bind" };
      this.send(f), this.event(f);
    }
  }
  objective(e) {
    let a = this.taskLine(e), o = this.waveLine(e);
    return a && o ? a + " · " + o : a || o;
  }
  taskLine(e) {
    for (let a of e.tasks) {
      if (a.opt || this.taskDone(e, a) || !this.avail(e, a)) continue;
      let o = this.ts(e.id, a.id), s = a.obj ? t(a.obj) + " · " : "";
      if (TASK_KINDS[a.k]) return s + TASK_KINDS[a.k].objective(this, e, a, o);
      if (a.k === "fight") {
        let n = this.run.waves[e.id + ":" + a.id] || 0;
        return s + tx(TASK_TX.waves, { n: Math.min(a.waves.length, n + 1), m: a.waves.length });
      }
      if (a.k === "collect") return `${this.bits(o.got || 0)}/${a.items.length}`;
      if (a.k === "seq" && a.rounds) return tx(TASK_TX.seqRound, { r: (o.rd || 0) + 1, k: a.rounds.length, n: o.n || 0, m: this.seqOf(a, o.rd || 0).length });
      if (a.k === "seq" && a.clue) return tx(a.clue, { c: this.local.echo?.[a.id] != null ? ((n) => n.glyph + " " + t(n.name))(this.seqStones(a)[this.seqOf(a)[this.local.echo[a.id]]]) : t(a.clueAsk) }) + " · " + tx(TASK_TX.seqProgress, { n: o.n || 0, m: this.seqOf(a).length });
      if (a.k === "seq") return a.show === "clues" && !o.n ? t(TASK_TX.seqClues) : tx(TASK_TX.seqProgress, { n: o.n || 0, m: this.seqOf(a).length });
      if (a.k === "dials") {
        let n = o.v || a.dials.map(() => 0);
        return a.mode === "sum" ? tx(TASK_TX.dialSum, { v: n.reduce((r, i, l) => r + i * a.weights[l], 0), t: a.target }) : tx(TASK_TX.dialMatch, { n: a.dials.filter((r, i) => n[i] === r.want).length, m: a.dials.length });
      }
      if (a.k === "chain") return tx(TASK_TX.chainNext, { n: (o.n || 0) + 1, m: a.steps.length });
      if (a.k === "quiz") return `${o.q || 0}/${a.qs.length}`;
      if (a.k === "choice") return t(TASK_TX.choose);
      if (a.k === "defend") return o.on ? s + tx(TASK_TX.defendGo, { s: Math.max(0, Math.ceil((this.np() > 1 ? a.hold[1] : a.hold[0]) - (this.now() - o.t0))) }) : s + tx(TASK_TX.defendNext, { n: (o.a || 0) + 1, m: a.anchors.length });
    }
    for (let a of e.tasks) if (a.k === "choice" && this.ts(e.id, a.id).c != null) return t(TASK_TX.encounter);
    return "";
  }
  bossLive() {
    let e = this.run.boss;
    return !!e && !e.dead && e.engaged && !this.run.won && e.dyingT < 0 && !(e.B?.agony && (e.p4T >= 0 || e.anim?.p4 > 0)); // (pq172: in its death throes the ward, the calls and the arena's own blows rest: agony.js)
  }
  wardOn() {
    let e = this.run.boss, a = this.S.b;
    if (!e || this.run.won) return false;
    if (a.cur >= 0) return true;
    let o = e.frac?.() ?? 1;
    return (this.X.ward || []).some((s, n) => o <= s.at && !a.w[n]);
  }
  wrapBoss(e) {
    if (!this.on || e._pq) return;
    e._pq = true;
    let a = e.damage.bind(e);
    e.damage = (o, s, n = {}) => this.wardOn() && !n.pqThrough ? (e.engaged || e.engage?.(), (this.g.time || 0) > this.local.immT && (this.local.immT = (this.g.time || 0) + 0.7, this.g.floatAt?.(e.pos, t(TASK_TX.immune), "miss", e.T?.height || 4), sfx("ward_hit", "clang")), false) : a(o, s, n);
  }
  wardIt(e, a) {
    this.act("_b", "ward", "ward", e, a);
  }
  applyWard(e) {
    let a = this.S.b, o = (this.X.ward || [])[e.i];
    return !o || a.cur !== e.i || a.step !== e.j ? null : (a.step++, a.step >= o.n ? (a.w[e.i] = 1, a.cur = -1, a.step = 0, { ward: "off", k: e.i }) : { ward: "step", k: e.i, n: a.step });
  }
  wardEvent(e) {
    let a = (this.X.ward || [])[e.k], o = this.g, s = this.run.boss;
    a && (e.ward === "on" && (o.ui?.discover?.(a.name, a.on), sfx("ward_hit", "clang")), e.ward === "step" && (o.ui?.toast?.(tx(a.step, { n: e.n, m: a.n }), 2400), sfx("ward_drain", "glyph"), a.stepExpose && s && this.owns(s) && (s.exposedT = Math.max(s.exposedT || 0, a.stepExpose))), e.ward === "off" && (o.ui?.toast?.(t(a.off), 3200), sfx("ward_break", "crack"), o.flash?.(0.15, "#fff2c0"), o.shake?.(0.4), s && this.owns(s) && (s.exposedT = Math.max(s.exposedT || 0, a.expose || 5), s.dots && (s.dots.length = 0))), e.ward === "timeout" && (o.ui?.toast?.(t(TASK_TX.wardTimeout), 3e3), s && this.owns(s) && (s.exposedT = Math.max(s.exposedT || 0, 3))));
  }
  owns(e) {
    let a = this.g.netAuth;
    return !a?.on?.() || a.owns(e);
  }
  onWipe() {
    if (this.on) {
      this.S.b = { w: [], cur: -1, step: 0, t0: 0, cl: 0, mod: this.S.b?.mod || null }, this.invert(false), this.local.nextInv = 0, this.local.lt = 0, this.setWalls(0);
      for (let e of this.lts) e.tele?.kill();
      this.lts = [], this.arena.reset(), this.host() && this.send();
    }
  }
  onVictory() {
    if (this.on) {
      this.invert(false), this.setWalls(-1), this.S.b.cur = -1, this.arena.reset(true);
      for (let e of this.g.enemies) String(e.netId || "").includes(":clone:") && !e.dead && e.damage?.(1e9, e.pos, { pqThrough: true });
      setTimeout(() => {
        this.run.gone || this.g.ui?.discover?.(this.d.boss, this.d.dx?.defeat || this.d.title);
      }, 2600);
    }
  }
  bossStep(e) {
    let a = this.run.boss, o = this.S.b, s = this.g;
    if (!this.on || !a) return;
    a._pq || this.wrapBoss(a);
    let n = this.bossLive(), r = a.frac?.() ?? 1, i = this.now(), l = this.owns(a);
    if (this.host() && n) if (o.cur < 0) (this.X.ward || []).forEach((d, u) => {
      if (o.cur < 0 && r <= d.at && !o.w[u]) {
        o.cur = u, o.step = 0, o.t0 = i;
        let p = { ward: "on", k: u };
        this.send(p), this.event(p);
      }
    });
    else {
      let d = this.X.ward[o.cur];
      if (i - o.t0 > (d.maxS || 90)) {
        o.w[o.cur] = 1;
        let u = o.cur;
        o.cur = -1, o.step = 0;
        let p = { ward: "timeout", k: u };
        this.send(p), this.event(p);
      }
    }
    let c = this.wardOn() && n;
    if (c && l && a.dots?.length && (a.dots.length = 0, a._dq = null), !this.shell) {
      let d = new THREE.MeshBasicMaterial({ color: this.d.theme.ring || "#ffd060", transparent: true, opacity: 0.22, depthWrite: false }), u = new THREE.SphereGeometry(1, 16, 10);
      this.own.push(d, u), this.shell = new THREE.Mesh(u, d), this.shell.userData.fx = true, this.run.R.root.add(this.shell);
    }
    if (this.shell.visible = c, c) {
      let d = a.T?.height || 6;
      this.shell.position.set(a.pos.x, d * 0.5, a.pos.z), this.shell.scale.set((a.radius || 2) + 1.4, d * 0.62, (a.radius || 2) + 1.4), this.shell.material.opacity = 0.16 + 0.08 * Math.sin((s.time || 0) * 4);
    }
    for (let d of this.props) if (d.ward) {
      let [u, p] = d.ward;
      d.grp.visible = o.cur === u && n, d.grp.visible && (d.grp.position.y = this.run.R.ground?.(d.grp.position.x, d.grp.position.z) || 0), d.cur = o.cur === u && o.step === p, d.done = o.cur === u && o.step > p;
    }
    let h = a.ph || 0, f = this.X.summon;
    if (f && n && l && f.phases.includes(h) && (this.local.sumT -= e) <= 0) {
      this.local.sumT = f.every;
      let d = Math.max(1, (this.np() > 1 ? f.cap[1] : f.cap[0]) + (o.mod === "hope" && f.hope || 0)), u = s.enemies.filter((p) => !p.dead && String(p.netId || "").startsWith(this.run.tag + ":add:")).length;
      if (u < d) for (let [p, m] of f.foes) u + m <= d && this.run.ctx.adds(p, m, a.pos.x, a.pos.z);
    }
    n || (this.local.sumT = Math.min(this.local.sumT, 8)), this.clones(a, r, n, e), this.invertStep(a, r, n, e), this.wallsStep(a, r, n, e), this.lastThread(a, r, n, e, l), this.arena.step(e, a, r, n), bossVoice(this.voice, a, this.d.bossDef);
  }
  clones(e, a, o, s) {
    let n = this.X.clones;
    if (!n) return;
    let r = this.S.b, i = o && a <= n.at;
    if (i && this.host() && (this.local.clT -= s) <= 0 && (this.local.clT = n.every, this.cloneList().filter((h) => !h.dead).length < (this.np() > 1 ? n.n[1] : n.n[0]) && (r.cl = (r.cl || 0) + 1, this.send({ clones: 1 }), this.g.ui?.toast?.(t(n.say), 3e3), sfx("boss_roar", "rumble"))), i || (this.local.clT = 1.5), i && r.cl > (this.local.clDone || 0) && (this.local.clDone = r.cl, this.spawnClones(e, n, r.cl)), !this.mark) {
      let c = new THREE.MeshBasicMaterial({ color: n.mark || "#ffd040" }), h = new THREE.OctahedronGeometry(0.6, 0);
      this.own.push(c, h), this.mark = new THREE.Mesh(h, c), this.mark.userData.fx = true, this.run.R.root.add(this.mark);
    }
    let l = i && this.cloneList().some((c) => !c.dead);
    if (this.mark.visible = l, l) {
      let c = (e.T?.height || 5) * (e.size || 1) * 0.2 + (e.T?.height || 5) * 0.9;
      this.mark.position.set(e.pos.x, Math.min(16, c), e.pos.z), this.mark.rotation.y += s * 3, (this.local.foot -= s) <= 0 && (this.local.foot = 0.35, this.g.fx?.spawn?.(new THREE.Vector3(e.pos.x, 0.2, e.pos.z), 3, { colors: [n.mark || "#ffd040"], speed: 0.5, life: 1.4, gravity: 0, spread: 0.5 }));
    }
  }
  cloneList() {
    return this.g.enemies.filter((e) => String(e.netId || "").startsWith(this.run.tag + ":clone:"));
  }
  spawnClones(e, a, o) {
    let s = this.np() > 1 ? a.n[1] : a.n[0], n = "dg_pqclone_" + this.d.bossDef, r = BOSSES[this.d.bossDef];
    if (!ETYPES[n]) {
      let i = ETYPES[a.body || r.body] || ETYPES[r.fallback] || ETYPES.shade;
      ETYPES[n] = { ...i, name: this.d.boss, hp: 10, dmg: Math.round((i.dmg || 10) * 0.8), ranged: null, leap: null, feat: null, ambush: false, expMul: 0, aggro: 40 };
    }
    for (let i = 0; i < s; i++) {
      let l = i / s * TAU + o, c = this.run.R.props.arena, h = c.x + Math.sin(l) * c.r * 0.45, f = c.z + Math.cos(l) * c.r * 0.45, d = this.run.spawn(n, h, f, `${this.run.tag}:clone:${o}:${i}`, { level: this.d.lv.min, aggro: 60 });
      if (d) {
        d.maxHp = d.hp = Math.max(1, a.hp || 1), d.noExp = true, d._rewarded = true;
        let u = a.body ? 1.6 : (r.size || 1) * 0.85;
        d.rig?.root?.scale?.multiplyScalar?.(u);
      }
    }
  }
  invertStep(e, a, o, s) {
    let n = this.X.invert;
    if (!n) return;
    let r = this.run.hero(), i = this.g.time || 0;
    if (!(o && a <= n.at && r && !r.dead)) {
      this.local.inv && this.invert(false), this.local.nextInv = 0;
      return;
    }
    this.local.nextInv || (this.local.nextInv = i + 6), !this.local.inv && i >= this.local.nextInv - n.warn && !this.local.warned && (this.local.warned = true, this.g.ui?.toast?.(t(TASK_TX.invertWarn), 2200), sfx("fate_spin", "glyph"), this.overlay(1)), !this.local.inv && i >= this.local.nextInv && (this.invert(true), this.local.invEnd = i + n.dur), this.local.inv && i >= this.local.invEnd && (this.invert(false), this.local.nextInv = i + n.every);
  }
  invert(e) {
    let a = this.g;
    e ? (this.local.inv = true, a.pqInvert = !noInvertOn(), a.ui?.toast?.(t(TASK_TX.invertOn), 2e3), this.overlay(2), this.run.tele("pq_invert", {})) : (this.local.inv && a.ui?.toast?.(t(TASK_TX.invertOff), 1600), this.local.inv = false, this.local.warned = false, a.pqInvert = false, this.overlay(0));
  }
  overlay(e) {
    let a = document.getElementById("pq-inv");
    if (!e) {
      a?.remove();
      return;
    }
    if (!a && (a = document.createElement("div"), a.id = "pq-inv", a.setAttribute("aria-hidden", "true"), (document.getElementById("ui") || document.body).appendChild(a), !document.getElementById("pq-inv-css"))) {
      let o = document.createElement("style");
      o.id = "pq-inv-css", o.textContent = "#pq-inv{position:fixed;inset:0;pointer-events:none;z-index:9;box-shadow:inset 0 0 90px 30px rgba(120,80,200,.35)}#pq-inv::before,#pq-inv::after{content:'⟲';position:absolute;top:42%;font:700 48px/1 serif;color:rgba(255,240,200,.75);text-shadow:0 0 8px #000;animation:pqspin 2s linear infinite}#pq-inv::before{left:18px}#pq-inv::after{right:18px;animation-direction:reverse}#pq-inv.on{box-shadow:inset 0 0 120px 46px rgba(150,90,230,.5)}#pq-inv.vis{filter:hue-rotate(60deg)}@keyframes pqspin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){#pq-inv::before,#pq-inv::after{animation:none}}", document.head.appendChild(o);
    }
    a.classList.toggle("on", e === 2), a.classList.toggle("vis", e === 2 && noInvertOn());
  }
  wallsStep(e, a, o, s) {
    let n = this.X.walls;
    if (!n) return;
    let r = this.run.R.props.arena;
    if (!this.slabs) {
      this.slabs = [];
      let c = new THREE.MeshLambertMaterial({ color: "#3a2e2c" });
      this.own.push(c);
      let h = new THREE.BoxGeometry(4, 3, 1);
      this.own.push(h);
      for (let f = 0; f < n.n; f++) {
        let d = f / n.n * TAU + TAU / n.n / 2, u = r.x + Math.sin(d) * r.r * n.rf, p = r.z + Math.cos(d) * r.r * n.rf, m = new THREE.Mesh(h, c);
        m.position.set(u, -3, p), m.rotation.y = d + Math.PI / 2, this.run.R.root.add(m), this.slabs.push({ x: u, z: p, a: d, mesh: m, up: 0, k: 0 });
      }
      this.run.R.theme && (this.run.R.theme.dyn = (f, d) => this.slabs.some((u) => u.k > 0.5 && this.inSlab(u, f, d)));
    }
    let i = o && a <= n.at;
    i && (this.local.walls -= s) <= 0 && (this.local.walls = n.every, this.local.wg = ((this.local.wg || 0) + 1) % 2, sfx("door_stone", "rumble"));
    let l = this.run.people();
    for (let [c, h] of this.slabs.entries()) {
      let f = i && c % 2 === this.local.wg ? 1 : 0;
      f && h.k < 0.1 && l.some((d) => this.inSlab(h, d.x, d.z, 1.6)) && (f = 0), h.k += Math.max(-s * 1.5, Math.min(s * 0.8, f - h.k)), h.mesh.position.y = -3 + h.k * 4.5;
    }
  }
  inSlab(e, a, o, s = 0.4) {
    let n = a - e.x, r = o - e.z, i = Math.cos(e.a), l = Math.sin(e.a), c = n * i - r * l, h = n * l + r * i;
    return Math.abs(c) < 0.5 + s && Math.abs(h) < 2 + s;
  }
  setWalls(e) {
    if (this.slabs && (this.local.wg = e < 0 ? 9 : 0, this.local.walls = 0, e < 0)) for (let a of this.slabs) a.k = 0, a.mesh.position.y = -3;
  }
  lastThread(e, a, o, s, n) {
    let r = this.X.lastThread;
    if (!r) return;
    for (let u = this.lts.length - 1; u >= 0; u--) {
      let p = this.lts[u];
      p.t += s, p.tele?.set(Math.min(1, p.t / p.wind)), p.gold && (p.gold.material.opacity = 0.25 + 0.35 * Math.abs(Math.sin(p.t * 6))), p.t >= p.wind && (this.lastThreadLand(p), p.tele?.kill(), p.gold?.removeFromParent(), this.lts.splice(u, 1));
    }
    if (!(o && a <= r.at && n)) {
      this.local.lt = 0;
      return;
    }
    if (this.local.lt || (this.local.lt = (this.g.time || 0) + 5), (this.g.time || 0) < this.local.lt) return;
    let i = r.every, l = this.S.b.mod === "courage" && r.courage || 0;
    this.local.lt = (this.g.time || 0) + i[0] + Math.random() * (i[1] - i[0]) + l;
    let c = this.run.people().filter((u) => !u.dead);
    if (!c.length) return;
    let h = c[Math.floor(Math.random() * c.length)], f = Math.atan2(h.x - e.pos.x, h.z - e.pos.z);
    e.cancelPart?.(), e.gap = Math.max(e.gap || 0, r.wind + 1.4);
    let d = { x: e.pos.x - Math.sin(f) * 2, z: e.pos.z - Math.cos(f) * 2, a: f, len: r.len, w: r.width, wind: r.wind };
    this.run.net.send("lt", d), this.lastThreadShow(d, true);
  }
  lastThreadShow(e, a) {
    if (!Number.isFinite(e?.x) || this.lts.length > 2) return;
    let o = this.g, s = o.proj?.lane(e.x, e.z, e.a, Math.min(60, +e.len || 40), Math.min(10, +e.w || 6), { end: "cap" }), n = new THREE.MeshBasicMaterial({ color: this.d.theme.thread || "#ffd060", transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }), r = new THREE.PlaneGeometry(0.5, e.len);
    r.rotateX(-Math.PI / 2), r.translate(0, 0, e.len / 2), this.own.push(n, r);
    let i = new THREE.Mesh(r, n);
    i.position.set(e.x, 0.12, e.z), i.rotation.y = e.a, i.userData.fx = true, this.run.R.root.add(i), this.lts.push({ ...e, s: "l", t: 0, wind: Math.max(1.6, +e.wind || 2.4), tele: s, gold: i }), o.ui?.toast?.(t(this.d.dx.lastThread), 2400), sfx("fate_spin", "glyph"), this.run.tele("pq_lt", { mine: a });
  }
  lastThreadLand(e) {
    let a = this.g, o = this.run.hero();
    if (!(!o || o.dead || a.godmode) && (sfx("fate_bind", "thread"), !!inShape(e, o.pos.x, o.pos.z, o.radius || 0.4))) {
      if (o.inv > 0) {
        a.floatAt?.(o.pos, t({ he: "התחמקות", en: "Dodged" }), "miss", 2.4);
        return;
      }
      o.hp > 1 && (o.hp = 1), o.inv = Math.max(o.inv || 0, 3), o.hurtUntil = a.time, a.flash?.(0.25, "#ffd060"), a.ui?.toast?.(t(this.d.dx.lastHit), 3e3), this.run.tele("pq_lt_hit", {});
    }
  }
  update(e) {
    if (!this.on) return;
    this._dt = e;
    let a = this.g.time || 0;
    for (let o of this.props) {
      o.k += e;
      let s = "idle";
      if (o.task) {
        let [i, l, c, h] = o.task, f = this.d.route.find((g) => g.id === i), d = f.tasks.find((g) => g.id === l), u = this.ts(i, l), p = this.roomI(i), m = this.roomOpen(p) && this.avail(f, d);
        TASK_KINDS[d.k] ? s = TASK_KINDS[d.k].state(this, f, d, u, h, m, c) : c === "item" ? s = u.got & 1 << h ? "done" : m && this.itemShown(f, d, h) ? "on" : "off" : c === "lock" ? s = u.got & 1 << h || this.itemShown(f, d, h) ? "done" : m ? "on" : "off" : c === "stone" ? s = u.ok ? "done" : m ? "on" : "off" : c === "step" ? s = (u.n || 0) > h ? "done" : m && (u.n || 0) === h ? "on" : "off" : c === "dial" ? (s = u.ok ? "done" : m ? "on" : "off", o.glyph?.set(this.dialStr(d, h).split(": ").pop(), u.ok ? "#9fffb0" : "#fff6d0")) : c === "anchor" ? s = (u.a || 0) > h ? "done" : m && (u.a || 0) === h ? u.on ? "busy" : "on" : "off" : s = this.taskDone(f, d) ? "done" : m ? "on" : "off", c === "item" && o.grp && (o.grp.visible = s !== "done" && (s === "on" || !(d.items[h].lock || d.items[h].timed)));
      } else o.ward ? s = o.done ? "done" : o.cur ? "on" : "off" : o.lore && (s = "lore");
      let n = o.fl > 0 ? (o.fl -= e, 1) : 0;
      o.ring.visible = s !== "done" && s !== "off", o.beacon && (o.beacon.visible = s === "on"), o.task && TASK_KINDS[o.task[2] && this.kindOf(o)]?.frame && TASK_KINDS[this.kindOf(o)].frame(this, o, this.d.route.find((i) => i.id === o.task[0]), this.taskOf(o), this.ts(o.task[0], o.task[1])), o.rm.color.set(n ? "#ffffff" : s === "busy" ? "#ffd060" : s === "lore" ? "#a8c8ff" : this.d.theme.ring || "#ffd060"), o.rm.opacity = n ? 0.9 : s === "lore" ? 0.25 : 0.3 + 0.25 * Math.sin(o.k * 3), o.glyph && (o.glyph.sp.visible = s !== "off" || !!o.ward);
      o.dz && o.dz.tick(a, o.ring.visible && o.grp.visible);
      if (o.look === "roots" && s === "done" && o.grp.visible) { // (pq172: a tangle cleared sinks into the bank and is gone)
        o.sk = (o.sk || 0) + e, o.y0 ??= o.grp.position.y, o.grp.position.y = o.y0 - Math.min(1, o.sk / 1.4) * 2.4, o.sk >= 1.4 && (o.grp.visible = false);
      }
      let r = o.grp.userData.spin;
      r && (r.rotation[o.look === "wheel" ? "x" : "y"] += e * (s === "done" ? 1.5 : s === "busy" ? 4 : 0.2)), o.glyph && n ? o.glyph.sp.scale.setScalar(1.6) : o.glyph && o.glyph.sp.scale.setScalar(1.1);
    }
    if (this.meter) {
      let o = this.ts(this.meter.rid, this.meter.tid), s = this.meter.T, n = (o.v || s.dials.map(() => 0)).reduce((i, l, c) => i + l * s.weights[c], 0), r = this.meter.P.grp.userData.needle;
      r && (r.rotation.z += (-n / 12 * Math.PI * 1.6 + 0.8 - r.rotation.z) * Math.min(1, e * 4)), this.meter.P.glyph.set(`${n}/${s.target}`, n === s.target ? "#9fffb0" : "#ffd080");
    }
    for (let [o, s] of Object.entries(this.carry)) {
      let [n, r] = o.split(":"), i = Math.min(s.pts.length - 1, this.ts(n, r).n || 0), l = s.pts[i];
      s.P.grp.position.x += (l.x + (i ? 1.4 : 0) - s.P.grp.position.x) * Math.min(1, e * 0.8), s.P.grp.position.z += (l.z - s.P.grp.position.z) * Math.min(1, e * 0.8), s.P.grp.position.y = (this.run.R.ground?.(s.P.grp.position.x, s.P.grp.position.z) || 0) + 0.1 + 0.08 * Math.sin(a * 2);
    }
    this.flowStep();
    earStep(this, e);
    this.roles.update(e), this.bossStep(e), this.dirty && (this.dirty = false);
  }
  // pq172 (Roy 14.11, tasks with a visible cause): the grove's stream only trickles until the waterwheel turns, runs half while
  // roots still choke it and runs full once they are cleared (pqart3.js stream reads userData.flow)
  flowStep() {
    if (this._water === void 0) { // (looked up once)
      this._water = null;
      let o = this.d.route.find((n) => n.tasks?.some((r) => r.k === "chain" && r.steps?.[0]?.look === "wheel"));
      o && this.run.R?.root?.traverse?.((n) => { n.userData?.pqWater && (this._water = n); }), this._wheel = o && [o, o.tasks.find((n) => n.k === "chain")];
    }
    if (!this._water) return;
    let [e, a] = this._wheel, o = this.ts(e.id, a.id).n || 0;
    this._water.userData.flow = o >= a.steps.length ? 1 : o >= 1 ? 0.55 : 0.12;
  }
  taskOf(e) {
    return this.d.route.find((a) => a.id === e.task[0])?.tasks.find((a) => a.id === e.task[1]);
  }
  kindOf(e) {
    return e.tk ||= this.taskOf(e)?.k || "-";
  }
  cleanup() {
    earOff(this);
    this.invert(false), this.overlay(0), this.closeWins(), this.roles.cleanup(), this.arena.cleanup();
    for (let e of this.lts) e.tele?.kill(), e.gold?.removeFromParent();
    this.lts = [];
    for (let e of this.offs) e?.();
    this.offs = [];
    for (let e of this.its) this.g.removeInteract(e);
    this.its = [];
    for (let e of this.props) e.grp.removeFromParent();
    this.props = [], this.shell?.removeFromParent(), this.mark?.removeFromParent();
    for (let e of this.slabs || []) e.mesh.removeFromParent();
    this.slabs = null;
    for (let e of this.own) e.dispose?.();
    this.own = [], this.run.R?.theme && (this.run.R.theme.dyn = null);
  }
};
