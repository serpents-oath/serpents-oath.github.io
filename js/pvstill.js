// pose170 (Roy 14.11: "in the INVENTORY PREVIEW she also stands very strangely (I assume it is simply a copy of the character
// as she is now), it has to be fixed"): the campaign's satchel figure (ui.js pvFrame, preview.js) drew her live rig from the
// world, so it showed whatever she did that moment: running, mid-blow, rolling, her weapon raised. Now, as online already
// does (online/stillpic.js), it is a figure of her own: her body as the world builds it (g.heroRig, else Val's makeV), wearing
// what she wears and holding what she holds, put on the way the Player puts them on (entities.js wearGear / equip), standing
// still at ease (st.calm: models.js calmStill), in a little scene of its own. It is built again only when what it shows
// changes (gk: ui.js's key of her weapon, gear, mount and level) and drawn only when that or the view (turned, zoomed by
// hand) changed, so a turn of the view draws at once and nothing in the window moves on its own.
// ?pvlive=1: her live figure, as before.
import * as THREE from './three.module.min.js';
import { makeV, equipWeapon, equipGear, setDress, animateRig } from './models.js';
import { GEAR, makeGearModel, makeWeapon, FISTS } from './weapons.js';
import { releaseRig } from './rigbatch.js';

export const PVSTILL = { on: !/[?&]pvlive=1\b/.test(typeof location < 'u' ? location.search : '') };
const S = { scene: null, rig: null, gearK: null, viewK: null, draws: 0 };
const SLOTS = ['head', 'body', 'feet', 'back', 'shield'];
// her figure, dressed and armed as the Player dresses and arms her rig
function build(g) {
  const p = g.player, H = p.hero, r = g.heroRig?.() || makeV();
  for (const slot of SLOTS) {
    const id = H.gear?.[slot], look = slot === 'body' && GEAR[id]?.outfit;
    let m = null; if (id && !look && !(slot === 'shield' && !GEAR[id])) try { m = makeGearModel(id); } catch (e) { console.warn('pv gear', e); }
    equipGear(r, slot, m);
    if (slot === 'body') setDress(r, look || (id ? 'war' : 'bare'));
  }
  const id = H.weapon, as = p.anim?.style || p.W?.style || 'blade', off = id === FISTS ? null : p._woff ?? null;
  try { equipWeapon(r, id === FISTS ? {} : makeWeapon(id, off), as); } catch (e) { console.warn('pv equip', e); }
  if (p.rig?.unarmed) { r.unarmed = true; for (const k of ['weaponR', 'weaponL', 'sword']) if (r[k]) r[k].visible = false; }
  const st = { moving: false, calm: true, style: as };
  for (let i = 0; i < 40; i++) animateRig(r, 1 / 60, st); // (settled: cloth, hair and braids hang, the stance eased in)
  return r;
}
// pv: the preview (preview.js createPreview); g: the game; gk: ui.js's key of what she wears now. Returns true when it drew.
export function campaignStill(pv, g, gk) {
  if (!g.player?.hero) return false;
  const viewK = `${gk}|${pv.state.yaw.toFixed(3)}|${pv.state.zoom.toFixed(3)}`;
  if (viewK === S.viewK && S.rig) return false;
  S.scene ||= new THREE.Scene();
  if (gk !== S.gearK || !S.rig) {
    if (S.rig) { S.rig.root.removeFromParent(); releaseRig(S.rig.root); } // (stutter2711: its merge let go at once, not 600 frames on)
    S.rig = build(g); S.scene.add(S.rig.root); S.gearK = gk;
    pv.refit();
  }
  S.viewK = viewK; S.draws++;
  pv.render(S.scene, S.rig, 0);
  return true;
}
// the satchel opened: drawn once again (its canvas may have been cleared)
export function campaignStillReset() { S.viewK = null; }
export const campaignStillState = () => ({ draws: S.draws, rig: S.rig });
