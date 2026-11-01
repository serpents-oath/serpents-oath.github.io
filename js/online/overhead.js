// BETA ONLINE, Phase H: what floats over the players. Over another player: only the name, small and quiet (Roy 26.10:
// "usually you only see the name above"). Over anyone who speaks, me included: a small speech bubble that fades after a
// few seconds. One DOM layer under the HUD (#rt-over, no pointer events), each tag placed on the head's screen point
// every frame and faded out with distance.
// The social layer (js/online/social/index.js) says what else a line shows, with rt.setOverhead(character_id, o):
//   hpBar: true   a member of MY party: an HP bar under the name (their hp / maxHp), the name in the party's green
//                 (Roy 26.10: "in a party you see their life over the head, normally only the name"). Roy 28.10 ("each
//                 other's HP"): every other player shows one too, thinner and fainter (.rt-tag:not(.party) .rt-hp)
//   emblem, guild my own guild's emblem and name (for others both come from the server: players() guild_emblem, guild_name)
// A guild member shows the emblem before the name and the guild's name after it, small. Over me there is no line at
// all unless I am in a guild (then my emblem and guild, as the others see them). rt.overhead(character_id) is the tag
// element itself, to add to.
import * as THREE from '../three.module.min.js';

// an emblem only as a base64 PNG data URL (it goes into a CSS url())
const okEmblem = (u) => (typeof u === 'string' && u.length <= 56000 && /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(u) ? u : null);

export const OH = { head: 2.25, fadeFrom: 28, hideAt: 70, bubbleMin: 4200, bubbleMax: 9000, bubbleChars: 140 };
const v = new THREE.Vector3();

export function createOverhead(g, rt, avatars, root = document.getElementById('ui')) {
  const layer = document.createElement('div');
  layer.id = 'rt-over'; layer.setAttribute('aria-hidden', 'true');
  root.prepend(layer); // under every window and HUD box of #ui
  const tags = new Map(); // character_id (or 'me') -> { el, name, hp, bub, bubT }
  const optsBy = new Map(); // character_id -> { hpBar } (kept while the player is away, so a bar asked for early still shows)

  function tag(id) {
    let T = tags.get(id);
    if (T) return T;
    const el = document.createElement('div'); el.className = 'rt-tag'; el.dataset.id = id;
    el.innerHTML = '<div class="rt-stack"><div class="rt-bub" hidden><span></span></div><div class="rt-line"><i class="rt-emb" hidden></i><b class="rt-name"></b><small class="rt-guild" hidden></small></div><div class="rt-hp" hidden><i></i></div></div>';
    layer.appendChild(el);
    T = { el, line: el.querySelector('.rt-line'), name: el.querySelector('.rt-name'), emb: el.querySelector('.rt-emb'), guild: el.querySelector('.rt-guild'), hp: el.querySelector('.rt-hp'), fill: el.querySelector('.rt-hp i'), bub: el.querySelector('.rt-bub'), text: el.querySelector('.rt-bub span'), bubT: 0, sig: null };
    if (id === 'me') el.classList.add('me');
    tags.set(id, T);
    return T;
  }
  // a line someone said: the bubble over them (players out of sight get none; the chat log has it anyway)
  function say(cid, text) {
    const id = cid === rt.meId() ? 'me' : cid, T = tag(id);
    const s = String(text || '');
    T.text.textContent = s.length > OH.bubbleChars ? s.slice(0, OH.bubbleChars - 1) + '…' : s;
    T.text.dir = 'auto';
    T.bub.hidden = false; T.bub.classList.remove('out'); void T.bub.offsetWidth; T.bub.classList.add('in');
    T.bubT = performance.now() + Math.min(OH.bubbleMax, Math.max(OH.bubbleMin, 2600 + s.length * 70));
  }
  function setOverhead(cid, o = {}) {
    // (social/index.js sets every listed player's line on every players' update, i.e. each frame in a crowd: no change, no new object)
    const was = optsBy.get(cid); let same = !!was; if (was) for (const k in o) if (was[k] !== o[k]) { same = false; break; }
    if (!same) optsBy.set(cid, { ...was, ...o });
    return tag(cid === rt.meId() ? 'me' : cid).el;
  }

  const hide = (T) => { if (T.off !== true) { T.off = true; T.el.hidden = true; } };
  function update() {
    const cam = g.R?.camera, W = innerWidth, H = innerHeight, list = rt.players(), now = performance.now(), me = g.player;
    if (!cam || !me) { layer.hidden = true; return; }
    layer.hidden = !!(g.cutscene || document.getElementById('pause'));
    const seen = new Set();
    const place = (id, obj, info) => {
      const T = tag(id); seen.add(id);
      // (Perf, Roy 31.10: the root's own place only; updateMatrixWorld() walked the whole rig, ~460 parts, again each frame)
      if (obj.parent?.isScene) { if (obj.matrixAutoUpdate) obj.updateMatrix(); obj.matrixWorld.copy(obj.matrix); } else obj.updateWorldMatrix?.(true, false);
      v.setFromMatrixPosition(obj.matrixWorld); v.y += OH.head * (obj.scale?.y || 1);
      const d = Math.hypot(v.x - me.pos.x, v.z - me.pos.z);
      v.project(cam);
      const off = v.z > 1 || v.z < -1 || d > OH.hideAt || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2;
      if (off) { hide(T); return; }
      if (T.off !== false) { T.off = false; T.el.hidden = false; }
      // (only what changed is written: a style write each frame per tag kept the browser restyling the layer)
      const tr = `translate(${Math.round((v.x * .5 + .5) * W)}px, ${Math.round((-v.y * .5 + .5) * H)}px)`;
      if (T.tr !== tr) { T.tr = tr; T.el.style.transform = tr; }
      const op = d <= OH.fadeFrom ? '' : String(Math.max(0, 1 - (d - OH.fadeFrom) / (OH.hideAt - OH.fadeFrom)).toFixed(2));
      if (T.op !== op) { T.op = op; T.el.style.opacity = op; }
      const o = optsBy.get(id === 'me' ? rt.meId() : id) || {};
      const emblem = okEmblem(o.emblem ?? info.guild_emblem), guild = o.guild || info.guild_name || '';
      // Roy 28.10 ("each other's HP"): every other player near shows how much life they have, a thinner, quieter bar than
      // a party member's (which keeps its green name); over me none (my own is on the HUD)
      const party = !!o.hpBar, hpOn = (party || id !== 'me') && Number.isFinite(info.hp) && info.maxHp > 0;
      const sig = [info.name, emblem ? emblem.length + emblem.slice(-24) : '', guild, hpOn, party].join('|');
      if (T.sig !== sig) {
        T.sig = sig;
        T.name.textContent = info.name || ''; T.name.dir = 'auto';
        T.emb.hidden = !emblem; T.emb.style.backgroundImage = emblem ? `url("${emblem}")` : '';
        T.guild.hidden = !guild; T.guild.textContent = guild; T.guild.dir = 'auto';
        T.el.classList.toggle('party', party && hpOn); T.el.classList.toggle('guilded', !!(emblem || guild));
        T.hp.hidden = !hpOn;
      }
      if (hpOn) { const f = Math.max(0, Math.min(1, info.hp / info.maxHp)), w = (f * 100).toFixed(1) + '%'; if (T.w !== w) { T.w = w; T.fill.style.width = w; T.hp.classList.toggle('low', f < .3); } }
    };
    if (me.rig?.root) { const mine = rt.me() || {}; place('me', me.rig.root, { name: mine.name, hp: mine.hp, maxHp: mine.maxHp, guild_emblem: mine.guild_emblem, guild_name: mine.guild_name }); }
    for (const [id, p] of list) { const o = rt.playerEntity(id); if (o) place(id, o, p); }
    for (const [id, T] of tags) {
      if (T.bubT && now > T.bubT) { T.bubT = 0; T.bub.classList.remove('in'); T.bub.classList.add('out'); setTimeout(() => { if (!T.bubT) T.bub.hidden = true; }, 600); }
      if (!seen.has(id)) { hide(T); if (!list.has(id) && id !== 'me') { T.el.remove(); tags.delete(id); } }
    }
  }

  rt.hooks.overhead = (cid) => tag(cid === rt.meId() ? 'me' : cid).el;
  rt.hooks.setOverhead = setOverhead;
  return { update, say, setOverhead, layer, tags, clear() { layer.remove(); tags.clear(); } };
}
