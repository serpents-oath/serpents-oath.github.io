// BETA ONLINE: PARTY DUNGEONS, the mob roles inside a party quest: shield, healer, bomber (recovered from v1.121126).
import * as THREE from '../../three.module.min.js';
import { t } from '../../i18n.js';
import { tcyl, ball } from '../../models.js';
import { MOB_ROLES, TASK_TX } from './content.js';
import { pqSfx } from './pqsound.js';

const ROLE = { shieldMul: 0.25, shieldHalf: 1.25, healEvery: 9, healWind: 2.2, healShare: 0.25, healR: 13, fuseR: 3, fuseS: 1.2, burstR: 3.4, burstMul: 1.7 };

const angDiff = (t_, e) => Math.abs(Math.atan2(Math.sin(t_ - e), Math.cos(t_ - e)));

export const MobRoles = class {
  constructor(e) {
    this.pq = e, this.run = e.run, this.g = e.g, this.list = [], this.beams = [], this.own = [], this.map = MOB_ROLES[e.d.id] || {}, this.log = [];
  }
  owns(e) {
    let a = this.g.netAuth;
    return !a?.on?.() || a.owns(e);
  }
  attach(e, a) {
    let o = this.map[a];
    if (!o || !e || e._role || e.dgBoss) return;
    e._role = o;
    let s = { e, role: o, t: ROLE.healEvery * (0.4 + Math.random() * 0.4), ch: 0, to: null, fuse: 0 };
    this.list.push(s);
    let n = e.T?.height || 2, r = e.radius || 0.5, i = e.rig?.root;
    if (!i) return;
    let l = 1 / (i.scale.x || 1), c = new THREE.Group();
    if (c.scale.setScalar(l), c.userData.pqRole = o, i.add(c), s.mk = c, o === "shield") {
      let h = tcyl(c, n * 0.34, n * 0.34, 0.1, "#c89040", 0, n * 0.55, r + 0.35, 12);
      h.rotation.x = Math.PI / 2, ball(c, n * 0.09, "#ffe090", 0, n * 0.55, r + 0.45, 1), s.disc = h, this.wrap(e, s);
    }
    o === "healer" && (ball(c, 0.28, "#70ff90", 0, n + 0.7, 0, 1, { basic: true }), tcyl(c, 0.04, 0.04, 0.7, "#d8ffd0", 0, n + 0.2, 0, 4)), o === "bomber" && (s.sack = ball(c, Math.max(0.3, r * 0.7), "#ff4030", 0, n * 0.75, -r * 0.5, 1, { basic: true }));
  }
  wrap(e, a) {
    let o = e.damage.bind(e), s = this.g;
    e.damage = (n, r, i = {}) => !(e.state === "windup" || e.state === "attack" || e.state === "stagger" || e.state === "exposed" || e.stunT > 0) && r && n < 1e7 && angDiff(Math.atan2(r.x - e.pos.x, r.z - e.pos.z), e.facing) < ROLE.shieldHalf ? ((s.time || 0) > (a.blockT || 0) && (a.blockT = (s.time || 0) + 0.6, s.floatAt?.(e.pos, t(TASK_TX.block), "miss", (e.T?.height || 2) + 0.3), pqSfx("pq_block", 0.6), this.log.push("block")), o(n * ROLE.shieldMul, r, i)) : o(n, r, i);
  }
  update(e) {
    let a = this.g, o = this.run, s = a.time || 0;
    for (let n = this.list.length - 1; n >= 0; n--) {
      let r = this.list[n], i = r.e;
      if (i.dead || !a.enemies.includes(i)) {
        this.list.splice(n, 1);
        continue;
      }
      r.role === "shield" && r.disc && (r.disc.visible = !(i.state === "windup" || i.state === "attack" || i.state === "stagger")), r.role === "bomber" && r.sack && r.sack.scale.setScalar((r.sack.userData.s0 ||= r.sack.scale.x) * (1 + 0.18 * Math.sin(s * (r.fuse > 0 ? 26 : 5)) + (r.fuse > 0 ? 0.8 * (1 - r.fuse / ROLE.fuseS) : 0))), this.owns(i) && (r.role === "healer" && this.healer(r, e), r.role === "bomber" && this.bomber(r, e));
    }
    for (let n = this.beams.length - 1; n >= 0; n--) {
      let r = this.beams[n];
      r.t -= e;
      let i = r.from, l = r.to;
      if (r.t <= 0 || i.dead || l.dead) {
        r.mesh.removeFromParent(), this.beams.splice(n, 1);
        continue;
      }
      this.aim(r), r.mesh.material.opacity = 0.35 + 0.35 * Math.abs(Math.sin(s * 9));
    }
  }
  healer(e, a) {
    let o = e.e, s = this.g;
    if (e.ch > 0) {
      if (o.hp < e.hp0 - 0.5 || e.to.dead) {
        e.ch = 0, e.t = ROLE.healEvery * 0.6, this.tell({ k: "heal0", id: o.netId });
        return;
      }
      if (e.hp0 = o.hp, e.ch -= a, o.state === "chase" && (o.state = "stagger", o.t = Math.max(o.t || 0, 0.25)), e.ch <= 0) {
        let i = e.to, l = Math.round(i.maxHp * ROLE.healShare);
        i.hp = Math.min(i.maxHp, i.hp + l), e.t = ROLE.healEvery, this.tell({ k: "heal1", id: o.netId, to: i.netId, n: l });
      }
      return;
    }
    if (o.state !== "chase" && o.state !== "idle" || (e.t -= a) > 0) return;
    let n = null, r = 0.9;
    for (let i of s.enemies) {
      if (i === o || i.dead || i.dgRun !== o.dgRun || i.dgBoss || !(i.maxHp > 0)) continue;
      let l = i.hp / i.maxHp;
      l < r && Math.hypot(i.pos.x - o.pos.x, i.pos.z - o.pos.z) < ROLE.healR && (r = l, n = i);
    }
    if (!n) {
      e.t = 1;
      return;
    }
    e.ch = ROLE.healWind, e.to = n, e.hp0 = o.hp, this.tell({ k: "heal", id: o.netId, to: n.netId });
  }
  bomber(e, a) {
    let o = e.e, s = this.run;
    if (e.fuse > 0) {
      e.fuse -= a, o.state = "stagger", o.t = Math.max(o.t || 0, 0.2), e.fuse <= 0 && (o.noExp = true, o.damage(1e9, o.pos, { pqThrough: true }));
      return;
    }
    if (o.state === "spawn" || o.state === "lurk" || o.stunT > 0 || !s.people().some((r) => !r.dead && Math.hypot(r.x - o.pos.x, r.z - o.pos.z) < ROLE.fuseR)) return;
    e.fuse = ROLE.fuseS;
    let n = { x: o.pos.x, z: o.pos.z, r: ROLE.burstR, w: ROLE.fuseS, mm: ROLE.burstMul };
    s.net.send("hz", n), s.hazard(n), this.tell({ k: "fuse", id: o.netId });
  }
  tell(e) {
    this.run.net.send("pqr", e), this.heard(e);
  }
  heard(e) {
    if (!e || typeof e != "object") return;
    let a = this.g, o = (n) => a.enemies.find((r) => r.netId === n && !r.dead), s = o(e.id);
    if (this.log.push(e.k), this.log.length > 40 && this.log.shift(), e.k === "heal" && s) {
      let n = o(e.to);
      n && this.beam(s, n, ROLE.healWind), pqSfx("pq_heal", 0.8), a.floatAt?.(s.pos, t(TASK_TX.healing), "heal", (s.T?.height || 2) + 0.8);
      let r = this.list.find((i) => i.e === s);
      r && (r.fuse = 0);
    }
    if (e.k === "heal0" && s) {
      for (let n of this.beams) n.from === s && (n.t = 0);
      a.floatAt?.(s.pos, t(TASK_TX.interrupted), "miss", (s.T?.height || 2) + 0.8), pqSfx("pq_block", 0.5);
    }
    if (e.k === "heal1") {
      let n = o(e.to);
      n && (a.floatAt?.(n.pos, "+" + (e.n | 0), "heal", (n.T?.height || 2) + 0.4), a.skillFx?.ring?.({ x: n.pos.x, y: n.pos.y, z: n.pos.z }, { r0: 0.3, r1: 2, color: "#70ff90", life: 0.5 })), pqSfx("pq_heal1", 0.8);
    }
    if (e.k === "fuse" && s) {
      let n = this.list.find((r) => r.e === s);
      n && !(n.fuse > 0) && (n.fuse = ROLE.fuseS), pqSfx("pq_fuse", 0.9), a.floatAt?.(s.pos, "!", "miss", (s.T?.height || 2) + 0.6);
    }
  }
  beam(e, a, o) {
    this.geo || (this.geo = new THREE.CylinderGeometry(0.09, 0.09, 1, 5), this.geo.rotateX(Math.PI / 2), this.geo.translate(0, 0, 0.5), this.own.push(this.geo));
    let s = new THREE.MeshBasicMaterial({ color: "#70ff90", transparent: true, opacity: 0.6, depthWrite: false });
    this.own.push(s);
    let n = new THREE.Mesh(this.geo, s);
    n.userData.fx = true, this.run.R.root.add(n);
    let r = { from: e, to: a, t: o, mesh: n };
    this.aim(r), this.beams.push(r);
  }
  aim(e) {
    let a = e.from.pos, o = e.to.pos, s = (e.from.T?.height || 2) + 0.7, n = (e.to.T?.height || 2) * 0.6;
    e.mesh.position.set(a.x, a.y + s, a.z), e.mesh.lookAt(o.x, o.y + n, o.z), e.mesh.scale.z = Math.max(0.1, Math.hypot(o.x - a.x, o.y + n - a.y - s, o.z - a.z));
  }
  cleanup() {
    for (let e of this.beams) e.mesh.removeFromParent();
    this.beams = [], this.list = [];
    for (let e of this.own) e.dispose?.();
    this.own = [];
  }
};
