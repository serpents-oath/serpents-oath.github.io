// BETA ONLINE: one world for everyone. Roy 27.10: "The game isn't really shared between everyone: some have rain, some have
// sun; some have monsters and some don't. The world must be the same world for everyone, and everyone is in it and shares it."
// What is the same for every player at the same moment, all of it from the shared world clock (worldclock.js: the
// server's time; the computer's clock until it has answered, and in a dev start with no account):
//   * the weather: whether it rains and how hard (rainAt), the thunder (thunderAt), and with them the haze and the fog
//     (main.js reads sky.rain), the clouds' drift over the land and in the sky, and the wind (wind.js WIND.t)
//   * the wild monsters (online/mobspots.js): which spot holds what, how many, where each one stands and its level, from the
//     spot's id and the clock's window (GEN), never Math.random; the spawner's random ring is off online (online/mobs.js RING_ONLINE)
//   * their deaths: a monster of a spot that one player kills is taken out of the world for the others near (rt.sendZone 'mk')
//   * Roy 28.10 ("no situation where one player sees something and another doesn't"): everything a monster does once it is
//     up: where it walks, whom it chases, its blows, its shots and red warnings, its hit points, its death, the bosses and
//     giants, the knights, the night stalker, the road's ambushes, the caves (online/authority.js: one page runs each
//     monster, the others show it)
// What is not shared: the animals (each page's herds are its own), the hamadryad oaks, the quest giants' story (giants.js),
// the lingering clouds a few monsters leave (only on the page that runs the monster).
// The campaign never loads this file (online/layer.js does, in online play only); the pure functions below are safe anywhere.
import { WIND } from '../wind.js';
import { hashStr } from '../mlevels.js';

export const SHARED = {
  slot: 180,   // s: the weather is drawn once a slot of the world clock (three real minutes)
  wet: .24,    // the share of slots that bring a shower (the campaign's own weather is wet about a quarter of the time)
  ramp: 30,    // s: a shower comes in (and goes) over this long at the start of a slot
  thunder: 9,  // s: in a heavy shower, each window of this long may bring a flash and a roll of thunder
  killBatch: 24, // monster deaths sent in one message at most
};
const h01 = (s) => hashStr(s) / 4294967296;

// the world clock's seconds now (g.online.clock: main.js onlineSession), or the computer's clock
export function worldSeconds(g) {
  try { const s = g?.online?.clock?.seconds?.(); if (Number.isFinite(s)) return s; } catch { /* */ }
  return Date.now() / 1000;
}
// how hard it rains in slot n (0: dry; .6..1: a shower)
export function rainWant(n) { return h01('rain:' + n) < SHARED.wet ? .6 + .4 * h01('rainK:' + n) : 0; }
// the rain (0..1) at world second `sec`: the slot's own, eased in from the slot before over the first SHARED.ramp seconds
export function rainAt(sec) {
  const S = SHARED.slot, n = Math.floor(sec / S), u = sec - n * S, a = rainWant(n);
  if (u >= SHARED.ramp) return a;
  const b = rainWant(n - 1), k = u / SHARED.ramp, e = k * k * (3 - 2 * k);
  return b + (a - b) * e;
}
// the thunder window at `sec`, and whether it flashes (only in a heavy shower: weather.js)
export const thunderWindow = (sec) => Math.floor(sec / SHARED.thunder);
export const thunderIn = (n) => h01('thunder:' + n) < .3;

// online play: the weather, the sky and the wind follow the clock; the monster spots learn of the other players and of their kills
export function installShared(g, rt) {
  const sec = () => worldSeconds(g);
  const hook = () => {
    if (g.weather && !g.weather.shared) g.weather.shared = { sec, rain: rainAt, window: thunderWindow, thunder: thunderIn };
    const sky = g.world?.sky; if (sky && !sky.sharedT) sky.sharedT = sec;
    const S = g.spawner?.spots;
    if (S && !S.net) {
      const out = [];
      S.net = {
        kill(id) { if (!g.netAuth) out.push(id); }, // (sent at the end of the frame: an area blow that fells a pack is one message; online/authority.js sends them itself, with who struck the blow)
        others() { const o = []; for (const p of rt?.players?.().values?.() || []) if (Number.isFinite(p.x) && Number.isFinite(p.z)) o.push(p); return o; },
        flush() { if (!out.length) return; const k = out.splice(0, SHARED.killBatch); rt?.sendZone?.('mk', { k }); },
      };
      rt?.onZone?.('mk', (p, from) => { if (g.netAuth) return g.netAuth.onKill(p, from); if (Array.isArray(p?.k)) S.remoteKill(p.k.filter((x) => typeof x === 'string' && x.length < 64).slice(0, SHARED.killBatch)); });
    }
  };
  hook();
  return {
    // every frame (online/layer.js): the hooks (the weather and the spawner can come after the layer), the wind's clock,
    // the deaths to send
    frame() { hook(); WIND.t = sec() % 1e6; g.spawner?.spots?.net?.flush(); },
  };
}
