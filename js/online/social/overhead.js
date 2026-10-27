// BETA ONLINE Phase I: the line over a player's head. Everyone shows the name; a guild member shows the guild's emblem
// beside it (Roy 26.10: "the picture appears next to the name, nicely"); a member of MY party shows an HP bar under the
// name too (Roy 26.10: "in a party you see their life over the head, normally only the name").
// DOM labels over the canvas (crisp text at any render scale, the game's own fonts), projected every frame.
//   const plates = createPlates({ camera: () => g.R.camera, root: document.getElementById('ui') })
//   plates.set(id, { name, emblem, guild, hpBar, hp, maxHp, me, at: () => ({x, y, z}) | null })   plates.drop(id)   plates.tick()
// The realtime layer owns WHO is drawn (rt.setOverhead); this only draws. js/online/realtime_stub.js uses it until the
// real js/online/realtime.js lands, which may use it as well.
const V = { x: 0, y: 0, z: 0 };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const FAR = 46; // metres: past this a label fades out

export function createPlates({ camera, root = document.body, project = null } = {}) {
  const layer = document.createElement('div'); layer.className = 'soplates'; layer.setAttribute('aria-hidden', 'true');
  root.appendChild(layer);
  const all = new Map();
  function el(p) {
    if (p.el) return p.el;
    const e = document.createElement('div'); e.className = 'soplate';
    e.innerHTML = '<div class="pn"><i class="pe"></i><b></b></div><div class="ph"><i></i></div>';
    layer.appendChild(e); p.el = e; return e;
  }
  function paint(p) {
    const e = el(p), sig = [p.name, p.emblem, p.guild, !!p.hpBar, !!p.me, !!p.party].join('|');
    if (sig !== p.sig) {
      p.sig = sig;
      e.querySelector('b').textContent = p.name || '';
      const em = e.querySelector('.pe');
      em.hidden = !p.emblem; em.style.backgroundImage = p.emblem ? `url("${p.emblem}")` : '';
      em.title = p.guild || '';
      e.classList.toggle('me', !!p.me); e.classList.toggle('party', !!p.hpBar);
      e.querySelector('.ph').hidden = !p.hpBar;
    }
    if (p.hpBar) {
      const f = p.maxHp > 0 ? Math.max(0, Math.min(1, p.hp / p.maxHp)) : 1;
      const w = (f * 100).toFixed(1) + '%';
      if (p._w !== w) { p._w = w; const bar = e.querySelector('.ph i'); bar.style.width = w; e.querySelector('.ph').classList.toggle('low', f < .3); }
    }
  }
  return {
    layer,
    set(id, o) { const p = all.get(id) || {}; Object.assign(p, o); all.set(id, p); paint(p); return p; },
    get: (id) => all.get(id),
    drop(id) { const p = all.get(id); if (!p) return; p.el?.remove(); all.delete(id); },
    clear() { for (const id of [...all.keys()]) this.drop(id); },
    ids: () => [...all.keys()],
    tick() {
      const cam = camera?.(); if (!cam) return;
      const W = innerWidth, H = innerHeight;
      for (const p of all.values()) {
        const at = p.at?.(), e = p.el;
        if (!e) continue;
        if (!at) { e.style.display = 'none'; continue; }
        const d = Math.hypot(at.x - cam.position.x, at.y - cam.position.y, at.z - cam.position.z);
        let s = null;
        if (project) s = project(at.x, at.y, at.z);
        else if (cam.isCamera) { V.x = at.x; V.y = at.y; V.z = at.z; s = projectWith(cam, V, W, H); }
        if (!s || d > FAR + 8) { e.style.display = 'none'; continue; }
        e.style.display = '';
        e.style.transform = `translate(${Math.round(s[0])}px, ${Math.round(s[1])}px) translate(-50%, -100%)`;
        e.style.opacity = d > FAR ? String(Math.max(0, 1 - (d - FAR) / 8)) : '';
      }
    },
    destroy() { layer.remove(); all.clear(); },
  };
}
// a world point to the screen (null behind the camera)
let tmp = null;
function projectWith(cam, v, W, H) {
  tmp ||= cam.position.clone();
  tmp.set(v.x, v.y, v.z).project(cam);
  if (tmp.z > 1 || tmp.z < -1) return null;
  return [(tmp.x * .5 + .5) * W, (-tmp.y * .5 + .5) * H];
}
export { esc };
