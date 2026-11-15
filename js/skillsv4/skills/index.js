// SKILLS V4: every authored skill, by id (the reference skills, then each batch's file). A skill not here is not authored yet:
// the online tree shows it locked ("soon"), the trainer does not sell it, it is never cast. One file per batch, so parallel
// batches never edit the same file; a batch file names its skills in its header.
import REF from './ref.js';
import B01 from './b01.js';
import B02 from './b02.js';
import B03 from './b03.js';
import B04 from './b04.js';
import B05 from './b05.js';
import B06 from './b06.js';
import B07 from './b07.js';
import B08 from './b08.js';
import B09 from './b09.js';
import B10 from './b10.js';

export const AUTHORED = Object.assign({}, REF, B01, B02, B03, B04, B05, B06, B07, B08, B09, B10);
export const REFERENCE = Object.keys(REF);
export const isAuthoredV4 = (id) => !!AUTHORED[id]?.run;
