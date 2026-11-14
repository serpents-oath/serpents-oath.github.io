// BETA ONLINE (Roy 27.10): "In the INVENTORY, don't show me my character LIVE; a picture is enough. I don't want to see her
// walking in the window." Online, the satchel's figure (ui.js pvFrame, preview.js) is a still picture: her own body, as
// heroes.js builds it, dressed in what she wears and holding her weapon (the same gear code as hers in the world), standing
// at rest in a little scene of its own, drawn ONCE when the satchel opens and again only when something it shows changes
// (her gear, her weapon, her level, or the view turned or zoomed by hand). Her live figure in the world is never drawn
// there, so nothing moves in the window. The campaign keeps its live figure (ui.js loads this only online).
import * as THREE from '../three.module.min.js';
import { heroOf, settle } from './heroes.js';

const S = { scene: null, rig: null, gearK: null, viewK: null, draws: 0 };
// pv: the preview (preview.js createPreview); g: the game; gk: ui.js's key of what she wears now. Returns true when it drew.
export function stillFrame(pv, g, gk) {
  const viewK = `${gk}|${pv.state.yaw.toFixed(3)}|${pv.state.zoom.toFixed(3)}`;
  if (viewK === S.viewK && S.rig) return false;
  S.scene ||= new THREE.Scene();
  if (gk !== S.gearK || !S.rig) { // dressed again: built anew (a few meshes, only on a change)
    S.rig?.root.removeFromParent();
    const H = g.hero || {}, look = g.player?.rig?.look;
    S.rig = heroOf({ appearance: look, gear: H.gear, weapon: H.weapon });
    settle(S.rig, 40, { moving: false, calm: true }, false); // inv156 (Roy 14.11: "the character in the PREVIEW must stand normally, now it is stuck in a weird pose"): the game's idle stance, not the picture pose (heroes.js holdAside)
    S.scene.add(S.rig.root);
    S.gearK = gk;
  }
  S.viewK = viewK; S.draws++;
  pv.refit(); // (measured and framed afresh each time: a still frame has no next frame to ease into)
  pv.render(S.scene, S.rig, 0);
  return true;
}
// the satchel opened: drawn once again (its canvas may have been cleared)
export function stillReset() { S.viewK = null; }
export const stillState = () => ({ draws: S.draws, rig: S.rig });
