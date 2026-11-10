// BETA ONLINE: the boat from Prote to Elaia (Roy 05.11, starting-island-brief.md: "a small automatic boat, a fade, and she is
// in the main world near Elaia"). Nausithous rows her out from the landing below the watch-post (Roy 10.11, route79: the island's far end; was Skala's
// pier) in his boat (props.js makeBoat, build.js
// buildBoat) with her own figure aboard (g.heroRig: her body), the camera following; the screen fades, and she wakes on
// Elaia's quay (startisle.js arrivalOf), facing the town.
// ONCE ONLY, and never twice at the same time: a guard (busy) for the window, the flag g.flags.si.left for the save. The
// server's half (server/supabase/migrations/20261123120000_starting_island.sql: start_isle_depart) checks the quest, the level
// and that she has not left already, moves her saved place to the quay and gives the new rev, so a second window, a second
// click or a reload half-way cannot take her across twice or leave her between. Without that function (the migration not
// applied yet) the same thing is done by the page alone: the flag and the place saved at once (and checked again on load:
// index.js settleOnLoad). Returns true when she has arrived.
// EARLY (Roy 07.11: "an option to leave the first island early, before all the quests; it simply costs 500 money"): sail(...,
// { early: true }) is the same crossing for a fare of EARLY_FARE drachma, with no quest and no level asked. The server's half
// (20261129130000_start_isle_depart_early.sql: start_isle_depart_early) checks the purse (ISLE_NOT_ENOUGH) and takes the fare
// in the statement that moves her; the page then asks a progress report (progress.js sync) so her purse here follows the
// server's, and never takes the fare itself as well. Without that function (the migration not applied yet) the page takes
// the fare from her purse itself, and the progress report carries the spending. The free crossing is untouched.
import * as THREE from '../../three.module.min.js';
import { animateRig } from '../../models.js';
import { makeFisherman } from '../../cast.js';
import { online as client } from '../client.js';
import { t } from '../../i18n.js';
import { boatPier, arrivalOf } from '../../startisle.js';
import { TX } from './content.js';

export const VOYAGE = { sail: 7.5, speed: 6, minLevel: 8 };
export const EARLY_FARE = 500; // (the server's own number is private.online_config 'start_isle' early_cost: the same 500)
// the server's answers that mean "no" (the rest: the function is not there yet, or the network: the page goes on alone)
const REFUSE = new Set(['ISLE_NOT_READY', 'ISLE_LEVEL_LOW', 'ISLE_NOT_HERE', 'ISLE_NOT_ENOUGH', 'NOT_FOUND', 'NOT_SIGNED_IN', 'STALE_REV']);
let busy = false;
export const voyageBusy = () => busy;

// ask the server (when there is one): 'ok' (it moved her: rev), 'refused' (code), or 'local' (no server function / no server)
async function depart(g, early) {
  const sess = g.online, id = g.onlineChar?.id;
  if (!sess || !id) return { how: 'local' };
  let rev = null;
  try {
    try { await g.onlineProgress?.flush?.(); } catch { /* the level is the server's anyway */ }
    rev = await sess.freeze(g.onlineRecord?.());
    const r = await client.rpc(early ? 'start_isle_depart_early' : 'start_isle_depart', { p_id: id, p_rev: rev });
    const nr = Number.isInteger(r) ? r : Number.isInteger(r?.rev) ? r.rev : null;
    return { how: 'ok', rev: nr };
  } catch (e) {
    const code = e?.code || '';
    if (REFUSE.has(code) || /^ISLE_/.test(code)) { sess.thaw(); return { how: 'refused', code }; }
    return { how: 'local', code, thaw: true };
  }
}

// the whole crossing. `B` is the moored boat's feature (build.js buildBoat: B.boat, B.home), `done()` advances the quest
export async function sail(g, B, { onArrive, early = false } = {}) {
  if (busy) return false;
  const F = (g.flags.si ||= {});
  if (F.left) return false;
  busy = true;
  const S = g.S, p = g.player, P = boatPier(), AR = arrivalOf();
  try {
    if (!AR) return false;
    if (early && (g.hero?.count?.('drachma') || 0) < EARLY_FARE) { g.ui?.toast?.(t(TX.boatEarlyPoor(EARLY_FARE)), 5000); return false; }
    const r = await depart(g, early);
    if (r.how === 'refused') { g.ui?.toast?.(t(r.code === 'ISLE_NOT_ENOUGH' ? TX.boatEarlyPoor(EARLY_FARE) : TX.boatRefused), 5000); return false; }
    // the fare (early): the server took it when it moved her (the purse follows after the crossing: sync below); with no
    // server function the page takes it here, once, and the progress report carries the spending
    if (early) { if (r.how === 'ok') F.early = 1; else { if (!g.hero?.takeItem?.('drachma', EARLY_FARE)) return false; F.early = 1; F.fare = EARLY_FARE; g.syncHud?.(true); } }
    // she is leaving: the flag first (a reload from here on lands her in Elaia: index.js settleOnLoad)
    F.left = 1; F.leftAt = Date.now();
    g.cutscene = true;
    await S.fade(1, .6);
    // aboard: her figure in the boat (the real one stays hidden on the pier until the fade), the boatman at the oars
    const boat = B?.boat; let her = null, man = null;
    if (boat) {
      B.sailing = true;
      try { her = g.heroRig?.(); } catch { her = null; }
      if (her) { boat.add(her.root); her.root.position.set(0, .35, -.6); her.root.rotation.y = 0; }
      try { man = makeFisherman(); boat.add(man.root); man.root.position.set(0, .3, 1.3); man.root.rotation.y = Math.PI; } catch { man = null; }
      boat.position.set(P.moor.x, .05, P.moor.z); boat.rotation.set(0, P.a, 0);
    }
    p.rig.root.visible = false;
    const look = new THREE.Vector3(), cam = new THREE.Vector3();
    let tt = 0, across = false;
    const up = { fn: (dt) => {
      if (across) return false; // (Roy 07.11: once she has landed this scene must stop steering the camera: it ran on, in manual mode, after the final camFollow, and left the camera at the boat out at sea: "only water")
      tt += dt;
      if (boat) {
        const v = Math.min(VOYAGE.speed, tt * 2.2);
        boat.position.x += Math.sin(P.a) * v * dt; boat.position.z += Math.cos(P.a) * v * dt;
        boat.position.y = .05 + Math.sin(tt * 1.6) * .08; boat.rotation.set(Math.sin(tt * 1.2) * .04, P.a, Math.sin(tt * 1.4) * .05);
        if (her) animateRig(her, dt, { moving: false, calm: true });
        if (man) animateRig(man, dt, { moving: false, row: true });
        look.set(boat.position.x, 1.2, boat.position.z);
        cam.set(boat.position.x - Math.sin(P.a - .7) * 13, 6.5, boat.position.z - Math.cos(P.a - .7) * 13);
        S.camTo(cam, look, 3);
      }
      return busy;
    } };
    g.updaters.push(up);
    await S.fade(0, .8);
    await S.say('si_boatman', TX.boatLines[0]);
    await S.wait(Math.max(1.5, VOYAGE.sail - 3));
    await S.fade(1, 1.1);
    // across: on the quay, facing the town
    if (her) her.root.removeFromParent();
    if (man) man.root.removeFromParent();
    if (B) { B.sailing = false; }
    across = true;
    await g.teleport?.(AR.x, AR.z);
    p.facing = AR.facing; p.rig.root.visible = true;
    g.checkpoint = { x: AR.x, z: AR.z };
    S.camFollow(20);
    onArrive?.();
    // the save: the server's rev when it moved her, else the page's own save now
    if (r.how === 'ok') await g.online?.thaw?.(r.rev ?? undefined);
    else { if (r.thaw) g.online?.thaw?.(); const rec = g.onlineRecord?.(); if (rec && g.online?.save && !g.online.stale) await g.online.save(rec, { now: true }); else g.autosave?.(); }
    if (early && r.how === 'ok') { try { await g.onlineProgress?.sync?.(); } catch { /* the next report brings the purse in line */ } } // (the fare the server took reaches her purse)
    g.cutscene = false;
    await S.fade(0, 1.2);
    if (early) g.ui?.toast?.(t(TX.boatEarlyPaid(EARLY_FARE)), 5000);
    g.ui?.toast?.(t(TX.arrived), 7000);
    return true;
  } catch (e) {
    console.warn('[startisle] voyage', e);
    g.cutscene = false; if (p?.rig) p.rig.root.visible = true; S.fade?.(0, .4);
    return !!F.left;
  } finally { busy = false; }
}
