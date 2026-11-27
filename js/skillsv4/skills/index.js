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

import WA_WAR from './wa_war.js';
import WA_ARC from './wa_arc.js';
import ROG from './rog.js';
import WIZ from './wiz.js';
import { REWORK_ON } from '../rework.js';
import { ROG_ON } from '../rework_rog.js';
import { WIZ_ON } from '../rework_wiz.js';
import { BY_ID } from '../index.js';
// Roy 25.11 (rework.js): the warrior's and the archer's 64 take their ids (a kept id's old entry is replaced by the new one);
// an old warrior / archer id that was retired is no longer in the table (BY_ID has only the live records), so its old entry
// is dropped here: never registered, cast or sold. ?skillswa=0: the old entries, as before
const ALL = Object.assign({}, REF, B01, B02, B03, B04, B05, B06, B07, B08, B09, B10, REWORK_ON ? WA_WAR : null, REWORK_ON ? WA_ARC : null, ROG_ON ? ROG : null, WIZ_ON ? WIZ : null); // (Roy 26.11: the rogue's 32 the same way, rog.js; Roy 27.11 the wizard's 56, wiz.js)
export const AUTHORED = REWORK_ON ? Object.fromEntries(Object.entries(ALL).filter(([id]) => BY_ID.has(id))) : ALL;
export const REFERENCE = Object.keys(REF);
export const isAuthoredV4 = (id) => !!AUTHORED[id]?.run;
