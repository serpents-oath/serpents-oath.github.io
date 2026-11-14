// BETA ONLINE: PARTY DUNGEONS, the dungeons that bring their own pieces. instance.js and lobby.js ask EXT[d.id] at a few hook
// points; v1.121126: every dungeon has its lobby dressing and NPC (dress.js), 3 and 5 keep deep.js's pieces too.
import * as deep from './deep.js';
import { makeExt } from './dress.js';

export const EXT = makeExt(deep);
