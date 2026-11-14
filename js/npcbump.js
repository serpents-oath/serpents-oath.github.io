// Roy 12.11 (npc132): no walking through villagers and quest folk. A free villager steps aside (up to BUMP.max) and walks back
// home; one who sits, works or keeps a stall stands firm and she slides around. A bump earns a short bark in a bubble over
// the one bumped (BARKS). main.js runs it each frame: (g.npcBump ||= npcBump(g)).update(dt).
import * as THREE from './three.module.min.js';
import { L } from './text.js';
import { t } from './i18n.js';
import { SHOP_ROLES } from './poi.js';
export const BUMP = { r: 0.34, rBig: 0.62, hero: 0.38, max: 0.6, speed: 1.5, back: 1.1, wait: 0.45, squeeze: 0.3, pass: 1.4, cd: [6, 8], gap: 1.2, show: 2.6, near: 3.2, head: 2.3 };
export const BARKS = [L("סליחה!", "Excuse me!", "¡Disculpa!"), L("זהירות!", "Watch out!", "¡Cuidado!"), L("בעדינות, בבקשה.", "Careful there.", "Con cuidado, por favor."), L("לאט לאט!", "Easy, traveler.", "¡Con calma!"), L("עיניים על הדרך!", "Mind your step!", "¡Ojo por dónde pisas!"), L("אופס, סליחה.", "Oh! Pardon me.", "¡Uy! Perdón.")];
const _v = new THREE.Vector3();
export function npcBump(g) {
  let states = new WeakMap(), stateOf = (H) => {
    let P = states.get(H);
    return P || states.set(H, P = { ox: 0, oz: 0, hx: 0, hz: 0, home: false, idle: 0, cd: 0, sq: 0, pass: 0, touch: false, apart: 9, rx: 0, rz: 0, seen: -1, wb: 0 }), P;
  }, away = new Set(), near = [], frame = 0, lastBark = -99, clock = 0, lastLine = -1, px = 0, pz = 0, pFrame = -1, api = { BUMP: BUMP, BARKS: BARKS, last: null, barks: 0, stateOf: (H) => states.get(H) || null, firm: firmOf, bodyOf: bodyOf, update: update, clear: clear }, isVillager = (H) => H.S !== void 0 && H.f !== void 0;
  function shown(H) {
    let P = H.rig?.root;
    return !P || !P.parent || P.visible === false || !H.pos ? false : isVillager(H) ? !H.hidden && !H.inside : true;
  }
  function firmOf(H) {
    return isVillager(H) ? !!(H.talking || H.inside || H.mode === "sit" || H.mode === "work" || H.anim?.sit || SHOP_ROLES.has(H.role) || H.role === "acolyte" || H.role === "merchant") : !!(H.busy || H === g.banker || H.key === "chiron" || g.ui?.speaker === H.key);
  }
  function bodyOf(H) {
    return { r: H.key === "chiron" ? BUMP.rBig : BUMP.r, firm: firmOf(H), walking: isVillager(H) && H.mode === "walk" };
  }
  function freeAt(H, P, C) {
    let B = g.world;
    if (B.collide?.blocked?.(P, C, 0.3) || (B.depthAt?.(P, C) || 0) > 0) return false;
    for (let q of near) if (q !== H && Math.hypot(q.pos.x - P, q.pos.z - C) < 0.62) return false;
    return true;
  }
  function sideFree(H, P, C, B, q) {
    let G = g.world, W = H.pos.x + C * (q + 0.08), j = H.pos.z + B * (q + 0.08);
    if (G.collide?.blocked?.(W, j, P.radius * 0.7) || G.walkable && !G.walkable(P, P.pos.x, P.pos.z, W, j)) return false;
    for (let N of near) if (N !== H && Math.hypot(N.pos.x - W, N.pos.z - j) < BUMP.r + BUMP.hero - 0.1) return false;
    return true;
  }
  function place(H, P, C) {
    H.pos.x = P, H.pos.z = C, H.pos.y = g.world.ground(P, C) + (H.yOff || 0);
  }
  let over = null, tag = null, bub = null, bubText = null, speaker = null, until = 0, lastTf = "";
  function say(H, P) {
    over || (over = document.createElement("div"), over.id = "npc-over", over.setAttribute("aria-hidden", "true"), over.innerHTML = '<div class="rt-tag"><div class="rt-stack"><div class="rt-bub" hidden><span></span></div></div></div>', (document.getElementById("ui") || document.body).prepend(over), tag = over.firstChild, bub = tag.querySelector(".rt-bub"), bubText = bub.firstChild), bubText.textContent = P, bubText.dir = "auto", bub.hidden = false, bub.classList.remove("out"), bub.offsetWidth, bub.classList.add("in"), speaker = H, until = clock + BUMP.show, lastTf = "";
  }
  function follow() {
    if (!speaker) return;
    let H = g.R?.camera, P = speaker;
    if (clock > until || !H || !shown(P) || g.cutscene) {
      speaker = null, bub.classList.remove("in"), bub.classList.add("out");
      let q = bub;
      setTimeout(() => {
        speaker || (q.hidden = true);
      }, g.cutscene ? 0 : 600);
      return;
    }
    _v.set(P.pos.x, P.pos.y + (P.rig?.markH ?? BUMP.head * (P.rig?.s?.scale || 1)), P.pos.z).project(H);
    let B = _v.z > 1 || _v.z < -1 || Math.abs(_v.x) > 1.2 || Math.abs(_v.y) > 1.2 ? "translate(-999px, -999px)" : `translate(${Math.round((_v.x * 0.5 + 0.5) * innerWidth)}px, ${Math.round((-_v.y * 0.5 + 0.5) * innerHeight)}px)`;
    B !== lastTf && (lastTf = B, tag.style.transform = B);
  }
  function bark(H, P) {
    if (P.cd > 0 || clock - lastBark < BUMP.gap || g.cutscene || g.ui?.talking || g.ui?.speaker && g.ui.speaker !== "none" || H.talking || H.busy) return;
    let C = Math.floor(Math.random() * BARKS.length);
    C === lastLine && (C = (C + 1) % BARKS.length), lastLine = C, lastBark = clock, P.cd = BUMP.cd[0] + Math.random() * (BUMP.cd[1] - BUMP.cd[0]);
    let B = t(BARKS[C]);
    api.last = { who: H, key: H.key || H.id || null, i: C, text: B, at: clock }, api.barks++, say(H, B);
  }
  function settle(H, P) {
    for (let C of away) {
      let B = states.get(C);
      if (!B || !B.home || !shown(C) || isVillager(C) && C.mode === "walk") {
        B && (B.home = false, B.ox = B.oz = 0), away.delete(C);
        continue;
      }
      if (B.seen === frame && B.touch) {
        B.idle = 0;
        continue;
      }
      if ((B.idle += H) < BUMP.wait) continue;
      let q = Math.hypot(B.ox, B.oz), G = q <= BUMP.back * H ? 0 : 1 - BUMP.back * H / q, W = B.hx + B.ox * G, j = B.hz + B.oz * G;
      P && Math.hypot(P.x - W, P.z - j) < bodyOf(C).r + BUMP.hero + 0.04 || (B.ox *= G, B.oz *= G, place(C, W, j), G || (B.home = false, away.delete(C)));
    }
  }
  function update(H) {
    frame++, clock += H;
    let P = g.player, C = P?.pos, B = !!C && g.state === "play" && !P.dead && !g.cutscene && !g.world?.realm && !P.mounted && !P.boat && !P.flying;
    B && push(H, P, C), settle(H, B ? C : null), follow(), C && (px = C.x, pz = C.z, pFrame = frame);
  }
  function push(H, P, C) {
    near.length = 0;
    for (let q of g.villagers?.values?.() || []) Math.abs(q.pos.x - C.x) + Math.abs(q.pos.z - C.z) < BUMP.near && shown(q) && near.push(q);
    for (let q of g.talkFolk || []) q.pos && Math.abs(q.pos.x - C.x) + Math.abs(q.pos.z - C.z) < BUMP.near && shown(q) && near.push(q);
    let B = pFrame === frame - 1 ? Math.hypot(C.x - px, C.z - pz) : 0;
    for (let q of near) {
      let G = stateOf(q), W = bodyOf(q), j = W.r + BUMP.hero;
      G.cd > 0 && (G.cd -= H), G.pass > 0 && (G.pass -= H);
      let N = G.pass > 0 ? 0 : j, V = C.x - q.pos.x, $ = C.z - q.pos.z, Q = Math.hypot(V, $), X = G.seen === frame - 1;
      if (G.seen = frame, X || (G.touch = false, G.wb = 0, G.sq = 0), Q >= N) {
        G.pass > 0 && Q < j && B > 0 && (C.x = (C.x + px) / 2, C.z = (C.z + pz) / 2, P.snapGround?.()), G.pass > 0 && Q < j && (G.pass = Math.max(G.pass, 0.15)), Q > j + 0.12 && (G.apart += H, G.apart > 0.5 && (G.touch = false, G.wb = 0), G.sq = Math.max(0, G.sq - H)), G.rx = C.x - q.pos.x, G.rz = C.z - q.pos.z;
        continue;
      }
      let Z, J;
      if (X && (G.rx * V + G.rz * $ <= 0 || Q < 1e-4)) {
        let Ie = Math.hypot(G.rx, G.rz) || 1;
        Z = G.rx / Ie, J = G.rz / Ie;
      } else Q < 1e-4 ? (Z = Math.sin(P.facing + Math.PI), J = Math.cos(P.facing + Math.PI)) : (Z = V / Q, J = $ / Q);
      let oe = N - (V * Z + $ * J);
      if (!G.touch && oe > 0.015 && (G.touch = true, bark(q, G)), G.apart = 0, !W.firm && G.pass <= 0) {
        let Ie = Math.min(oe, BUMP.speed * H);
        if (W.walking) {
          G.home && (G.home = false, G.ox = G.oz = 0, away.delete(q));
          let ge = Math.min(Ie, BUMP.max - G.wb), ze = q.pos.x - Z * ge, Be = q.pos.z - J * ge;
          ge > 1e-4 && freeAt(q, ze, Be) && (place(q, ze, Be), G.wb += ge);
        } else {
          G.home || (G.home = true, G.hx = q.pos.x, G.hz = q.pos.z, G.ox = G.oz = 0);
          let ge = G.ox - Z * Ie, ze = G.oz - J * Ie, Be = Math.hypot(ge, ze);
          Be > BUMP.max && (ge *= BUMP.max / Be, ze *= BUMP.max / Be), (ge !== G.ox || ze !== G.oz) && freeAt(q, G.hx + ge, G.hz + ze) && (G.ox = ge, G.oz = ze, place(q, G.hx + ge, G.hz + ze), away.add(q), G.idle = 0);
        }
      }
      let ce = C.x, re = C.z, we = q.pos.x + Z * N, me = q.pos.z + J * N, Ee = g.world;
      (!Ee.walkable || Ee.walkable(P, ce, re, we, me)) && (C.x = we, C.z = me, Ee.resolve?.(C, P.radius), P.flying || P.snapGround?.()), Math.hypot(C.x - q.pos.x, C.z - q.pos.z) < N - 0.05 || G.pass <= 0 && oe > 0.01 && !sideFree(q, P, J, -Z, j) && !sideFree(q, P, -J, Z, j) ? (G.sq += H) > BUMP.squeeze && G.pass <= 0 && (G.pass = BUMP.pass, G.sq = 0) : G.sq = Math.max(0, G.sq - H * 0.5), G.rx = C.x - q.pos.x, G.rz = C.z - q.pos.z;
    }
  }
  function clear() {
    over?.remove(), over = null, speaker = null, away.clear();
  }
  return api;
}
