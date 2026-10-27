// The realtime layer the social features use, in one place: js/online/realtime.js (rt) and js/online/playermenu.js
// (registerAction), with two rules on top for what social sends and hears:
//   * a nudge to another player ("look at your invites again": rt.send('player:<id>', { type: 'social' })) goes through the
//     server (rpc rt_nudge), because a player:<id> channel is written only by the server: that is what keeps a whisper
//     from ever being faked;
//   * on a party:<id> channel only signed messages count (rt.send signs everything), and a message that names its sender
//     (m.from) must be signed by that very character: no one outside can put words in a member's mouth.
import { rt as core } from '../realtime.js';
export { registerAction } from '../playermenu.js';

export const rt = {
  players: () => core.players(),
  onPlayers: (fn) => core.onPlayers(fn),
  me: () => core.me(),
  setMyState: (patch) => core.setMyState(patch),
  playerEntity: (id) => core.playerEntity(id),
  setOverhead: (id, o) => core.setOverhead(id, o),
  on(topic, fn) {
    if (!String(topic).startsWith('party:')) return core.on(topic, fn);
    return core.on(topic, (m, meta) => { if (!meta?.signed || (m && m.from != null && m.from !== meta.from)) return; fn(m, meta); });
  },
  send(topic, payload) {
    const t = String(topic);
    if (t.startsWith('player:')) return core.rpc('rt_nudge', { p_to: t.slice(7) }).catch((e) => console.warn('nudge', e?.code || e));
    return core.send(t, payload);
  },
};
