// Roy 06.11 (MapleStory's model): "an object, a place to reach, a monster to kill: not an exclamation mark, OUR arrow". The
// one red pixel arrow, point down, that marks a monster a quest asks for (mobmarks.js, Roy 3.11) is the mark of every
// quest / story target that is not a person: the followed goal's spot (marks.js GoalMark), a thing to use or pick up
// (marks.js HeadMarks 'arrow'), and the followed goal on the minimap and the open map (ui.js 'pi-qarrow'). Art only, no
// imports: every module that draws it reads it here.
// ('k' ink rim, 'h' lit edge, 'r' red, 'd' shade, 'g' gold glint)
export const QARROW_ART = [
  '..kkkkkkkk..',
  '..khrrrrdk..',
  '..khgrrrdk..',
  '..khrrrrdk..',
  'kkkhrrrrdkkk',
  'khhhrrrrrddk',
  '.khrrrrrrdk.',
  '..khrrrrdk..',
  '...khrrdk...',
  '....khdk....',
  '.....kk.....',
];
export const QARROW_PAL = { k: '#1a0e0a', h: '#ff9a6a', r: '#e0392a', d: '#8e1a1a', g: '#ffe08a' };
// the arrow on a canvas (1 texel a cell)
export function qarrowCanvas(doc = globalThis.document) {
  const W = QARROW_ART[0].length, H = QARROW_ART.length, c = doc.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const ch = QARROW_ART[j][i]; if (QARROW_PAL[ch]) { x.fillStyle = QARROW_PAL[ch]; x.fillRect(i, j, 1, 1); } }
  return c;
}
