// BETA ONLINE: PARTY DUNGEONS, the arena hazards of the party quests' boss fights (water, lava, void; recovered from v1.121126).
import * as THREE from '../../three.module.min.js';
import { t } from '../../i18n.js';
import { underLevelMul } from '../../pacing.js';
import { pqSfx } from './pqsound.js';

const TAU = Math.PI * 2;

const HAZ_COLORS = { water: "#3ac0d8", lava: "#ff6a20", void: "#b090ff" };

export const ArenaHazards = class t_ {
  constructor(e) {
    this.pq = e, this.run = e.run, this.g = e.g, this.M = e.X.arena || [], this.tm = this.M.map((a) => a.first ?? 6), this.own = [], this.loc = { col: {}, rise: 0, sw: 0, burnT: 0, tideT: 0 }, this.log = [], this.shadows = [];
  }
  get A() {
    return this.run.R.props.arena;
  }
  st() {
    return this.pq.S.b.ar ||= { col: {}, rise: null, sw: null };
  }
  note(e) {
    this.log.push(e), this.log.length > 60 && this.log.shift();
  }
  blow(e) {
    return this.run.trashBlow() * e * underLevelMul(this.pq.d.lv.min, this.g.hero?.level || 1);
  }
  step(e, a, o, s) {
    let n = this.pq, r = n.now(), i = n.np();
    if (n.host() && s) {
      let l = this.st();
      this.M.forEach((c, h) => {
        if (c.k === "collapse") {
          c.ids.forEach((f, d) => {
            !l.col[f] && o <= c.at[d] && (l.col[f] = r, this.fire({ ar: "crack", i: h }));
          });
          return;
        }
        if (!(o > c.at) && !((this.tm[h] -= e) > 0)) {
          if ((c.k === "sweep" || c.k === "rise") && (l.sw || l.rise)) {
            this.tm[h] = 3;
            return;
          }
          this.tm[h] = Array.isArray(c.every) ? i > 1 ? c.every[1] : c.every[0] : c.every, c.k === "rockfall" && this.rocks(c, h), c.k === "sweep" && !l.sw && (l.sw = { t0: r, x: a.pos.x, z: a.pos.z, i: h }, n.owns(a) && (a.cancelPart?.(), a.gap = Math.max(a.gap || 0, c.wind + 1)), this.fire({ ar: "sweep", i: h })), c.k === "rise" && !l.rise && (l.rise = { t0: r, i: h }, this.fire({ ar: "rise", i: h }));
        }
      }), l.sw && r - l.sw.t0 > this.M[l.sw.i].wind + 1.2 && (l.sw = null, n.send()), l.rise && r - l.rise.t0 > this.M[l.rise.i].wind + this.M[l.rise.i].dur + 2 && (l.rise = null, n.send());
    }
    this.draw(e, r);
  }
  fire(e) {
    this.pq.send(e), this.pq.event(e);
  }
  rocks(e, a) {
    let o = this.A, s = this.run.people().filter((r) => !r.dead), n = this.pq.np() > 1 ? e.n[1] : e.n[0];
    if (s.length) {
      for (let r = 0; r < n; r++) {
        let i = s[r % s.length], l = Math.random() * TAU, c = r < s.length ? Math.random() * 1.2 : 3 + Math.random() * 6, h = i.x + Math.sin(l) * c, f = i.z + Math.cos(l) * c, d = Math.hypot(h - o.x, f - o.z);
        d > o.r - 2 && (h = o.x + (h - o.x) / d * (o.r - 2), f = o.z + (f - o.z) / d * (o.r - 2));
        let u = { x: h, z: f, r: e.r || 2.4, w: e.wind || 1.5, mm: e.mm || 1.2 };
        this.run.net.send("hz", u), this.run.hazard(u);
      }
      this.fire({ ar: "fall", i: a });
    }
  }
  event(e) {
    let a = this.M[e.i];
    if (a) {
      if (this.note(e.ar), e.ar === "fall") {
        pqSfx("pq_ar_fall", 0.8), a.say && !this._said?.[e.i] && ((this._said ||= {})[e.i] = 1, this.g.ui?.toast?.(t(a.say), 3200));
        return;
      }
      this.g.ui?.toast?.(t(a.say), 4200), pqSfx(e.ar === "crack" ? "pq_ar_crack" : e.ar === "rise" ? "pq_ar_rise" : "pq_ar_sweep", 1);
    }
  }
  draw(e, a) {
    let o = this.pq, s = this.g, n = o.S.b.ar || { col: {} }, r = this.run.R.terrain, i = this.run.hero(), l = this.A, c = this.loc;
    for (let h of this.M) {
      if (h.k === "collapse") for (let f of h.ids) {
        let d = n.col?.[f], u = c.col[f] || 0;
        if (!d) {
          u && (r?.set(f, 0, 0), c.col[f] = 0);
          continue;
        }
        let p = a - d, m = p < h.wind ? 0 : Math.min(1, (p - h.wind) / 0.5);
        if (r?.set(f, m, m > 0 ? 0 : Math.max(0.05, Math.min(1, p / h.wind))), m > 0 && u < 2) {
          if (c.col[f] = 2, p < h.wind + 3) {
            pqSfx("pq_ar_drop", 1), s.shake?.(0.6), this.note("drop");
            let g = r?.sectionOf(f);
            g && s.fx?.spawn?.(new THREE.Vector3(g.x, 0.4, g.z), 30, { colors: [o.d.theme.rock, "#8a7b62", o.d.theme.rootGlow || "#ffb040"], speed: 6, life: 0.9, gravity: 7, spread: g.hw });
          }
        } else u || (c.col[f] = 1);
        if (h.burn && m >= 1 && i && !i.dead) {
          let g = r?.sectionOf(f);
          g && Math.abs(i.pos.x - g.x) < g.hw && Math.abs(i.pos.z - g.z) < g.hd && i.pos.y < -1.2 && (c.burnT -= e) <= 0 && (c.burnT = 0.5, s.godmode || i.damage(Math.max(1, this.blow(h.burn)), new THREE.Vector3(g.x, i.pos.y, g.z), { tick: true, ground: true }), this.note("burn"));
        }
      }
      h.k === "rise" && this.tide(h, n.rise && this.M[n.rise.i] === h ? n.rise : null, e, a, i, l), h.k === "sweep" && this.sweep(h, n.sw && this.M[n.sw.i] === h ? n.sw : null, a, i, l);
    }
  }
  tide(e, a, o, s, n, r) {
    let i = this.g, l = this.loc;
    if (!this.face) {
      let d = new THREE.MeshBasicMaterial({ color: HAZ_COLORS[e.look] || HAZ_COLORS.water, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }), u = new THREE.CircleGeometry(r.r + 0.5, 40);
      u.rotateX(-Math.PI / 2), this.own.push(d, u), this.face = new THREE.Mesh(u, d), this.face.userData.fx = true, this.face.visible = false, this.face.position.set(r.x, 0, r.z), this.run.R.root.add(this.face);
    }
    let c = a ? s - a.t0 : -1, h = a && c >= e.wind && c < e.wind + e.dur, f = 0;
    a && (f = c < e.wind ? 0.06 + (e.level - 0.06) * (c / e.wind) * 0.55 : h ? e.level : Math.max(0, e.level * (1 - (c - e.wind - e.dur) / 1.5))), l.tideY = f, l.tideOn = !!h, this.face.visible = !!a && f > 0.02, this.face.position.y = f + Math.sin((i.time || 0) * 2) * 0.04, this.face.material.opacity = h ? 0.62 : 0.4, h && !l.rise && (l.rise = 1, this.note("tide"), pqSfx("pq_ar_drop", 0.6)), a || (l.rise = 0), h && n && !n.dead && n.pos.y < e.level - 0.3 && Math.hypot(n.pos.x - r.x, n.pos.z - r.z) < r.r + 1 && (l.tideT -= o) <= 0 && (l.tideT = 0.5, i.godmode || n.damage(Math.max(1, this.blow(e.dot)), new THREE.Vector3(n.pos.x, 0, n.pos.z), { tick: true, ground: true }), n.slowBy?.(0.4, 0.6), this.note("tidehit"));
  }
  static covered(e, a, o, s, n, r = 0.5) {
    let i = Math.hypot(s - a, n - o), l = Math.atan2(s - a, n - o);
    for (let c of e || []) {
      let h = Math.hypot(c.x - a, c.z - o);
      if (h < 1 || i <= h) continue;
      let f = Math.asin(Math.min(1, (c.r + r) / h));
      if (Math.abs(Math.atan2(Math.sin(l - Math.atan2(c.x - a, c.z - o)), Math.cos(l - Math.atan2(c.x - a, c.z - o)))) < f) return true;
    }
    return false;
  }
  sweep(e, a, o, s, n) {
    let r = this.g, i = this.loc, l = n.pillars || [];
    if (!a) {
      if (this.shadows.length) {
        for (let h of this.shadows) h.removeFromParent();
        this.shadows = [];
      }
      i.sw = 0;
      return;
    }
    let c = o - a.t0;
    if (i.sw !== a.t0 && c < e.wind) {
      i.sw = a.t0, i.swDone = false;
      for (let f of this.shadows) f.removeFromParent();
      this.shadows = [];
      let h = this.shMat ||= (() => {
        let f = new THREE.MeshBasicMaterial({ color: "#60ffa0", transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide });
        return this.own.push(f), f;
      })();
      for (let f of l) {
        let d = Math.hypot(f.x - a.x, f.z - a.z);
        if (d < 1) continue;
        let u = Math.atan2(f.x - a.x, f.z - a.z), p = Math.asin(Math.min(1, f.r / d)), m = Math.min(d + 9, d + 30), g = this.run.R.ground(f.x, f.z) + 0.09, y = (x, k) => [a.x + Math.sin(x) * k, g, a.z + Math.cos(x) * k], b = new THREE.BufferGeometry();
        b.setAttribute("position", new THREE.Float32BufferAttribute([...y(u - p, d), ...y(u + p, d), ...y(u + p, m), ...y(u - p, d), ...y(u + p, m), ...y(u - p, m)], 3)), this.own.push(b);
        let w = new THREE.Mesh(b, h);
        w.userData.fx = true, w.renderOrder = 4, this.run.R.root.add(w), this.shadows.push(w);
      }
      this.note("shadows");
    }
    if (this.shMat && (this.shMat.opacity = 0.3 + 0.25 * Math.abs(Math.sin(c * 5))), c >= e.wind && !i.swDone && i.sw === a.t0) {
      i.swDone = true, pqSfx("pq_ar_blast", 1), r.shake?.(0.7), r.skillFx?.ring?.({ x: a.x, y: 0.2, z: a.z }, { r0: 1, r1: n.r, color: this.pq.d.theme.rootGlow || "#ffb040", life: 0.6 });
      for (let h of this.shadows) h.removeFromParent();
      if (this.shadows = [], s && !s.dead && Math.hypot(s.pos.x - n.x, s.pos.z - n.z) < n.r + 1) {
        let h = t_.covered(l, a.x, a.z, s.pos.x, s.pos.z);
        this.note(h ? "swsafe" : "swhit"), h ? (pqSfx("pq_ar_safe", 0.8), r.floatAt?.(s.pos, t({ he: "מוגן", en: "Sheltered", es: "A cubierto" }), "miss", 2.4)) : r.godmode || s.damage(Math.max(1, this.blow(e.mm)), new THREE.Vector3(a.x, 0, a.z), { heavy: true, ground: true });
      }
    }
  }
  reset(e = false) {
    let a = this.pq.S.b.ar;
    a && (a.rise = null, a.sw = null, e || (a.col = {})), this.tm = this.M.map((o) => o.first ?? 6), this._said = {};
  }
  cleanup() {
    this.face?.removeFromParent();
    for (let e of this.shadows) e.removeFromParent();
    this.shadows = [];
    for (let e of this.own) e.dispose?.();
    this.own = [];
  }
};
