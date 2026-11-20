// BETA ONLINE, Phase H: the online layer in the world. main.js loads this module only in online play (never in the
// campaign, which so never opens a socket), once the world is up, and calls g.rtFrame(dt) every frame (menus included,
// so the others keep walking while my satchel is open).
//   the connection and the API: js/online/realtime.js (rt)
//   the other players' figures: js/online/avatars.js        (g.avatarRig(appearance), when set, builds their bodies)
//   names and speech bubbles:   js/online/overhead.js
//   the chat on the left:       js/online/chat.js
//   the right-click menu:       js/online/playermenu.js     (Whisper here; the social phase adds party, guild, friend)
import { rt } from './realtime.js';
import { createAvatars } from './avatars.js';
import { GEAR_SLOTS } from './heroes.js';
import { createOverhead } from './overhead.js';
import { createChat, CHAT_TEXT } from './chat.js';
import { createPlayerMenu, registerAction } from './playermenu.js';
import { installShared } from './shared.js';
import { installAuthority } from './authority.js';
import { installNetLoot } from './netloot.js';
import { installCaveCycle } from './cavecycle.js';
import { installInspect } from './inspect.js';
import { installTrade } from './trade.js';
import { installBank, installBanker } from './bank.js'; // Roy 1.11: the Banker in Elaia and the account bank panel (bank.js)
import { installTravelFee } from './travelfee.js'; // Roy 19.11: fast travel's 700 drachmas, taken by the server (travelfee.js)
import { installTranslate } from './translate.js'; // Roy 30.10: spontaneous translation of what players write
import { installAdminChat } from '../admindrop.js'; // Roy 29.10: /? /admin /drop in the chat (admin checked on the server)
import { installAcNotice } from './acnotice.js'; // Roy 31.10: the anticheat's ban line to everyone, GM alerts, my own ban
import { installGmCommands } from './gmcmd/index.js'; // Roy 13.11 (gm144, rebuilt in gm157): /cmd and the GM / admin commands (the server decides: gm_exec)
import { installSpecialEvents } from './events/index.js'; // Roy 19.11 (specialevents): the special events (Tartarus, the Golden Goose): the banner, the map mark, the /specialevent list
import { installVacWatch } from './vacwatch.js'; // Roy 31.10: a player who pulls all the monsters to them, as the other pages see it (anticheat)
import { errorText } from './messages.js';
import { online as client } from './client.js';
import { t, LANG } from '../i18n.js';
import { L } from '../text.js';

const S = {
  down: L('אין חיבור לשחקנים האחרים כרגע. מנסים שוב…', 'Cannot reach the other players right now. Trying again…'),
  back: L('מחוברים שוב לשחקנים האחרים.', 'Connected to the other players again.'),
  whisper: L('לחישה', 'Whisper'),
};

let started = null;
export function startOnlineLayer(g, { audio } = {}) {
  if (started) return started;
  const sfx = (n, v) => { try { audio?.sfxPlay?.(n, v); } catch { /* */ } };
  rt.attach(g);
  g.shopClock = () => rt.serverNow(); // Roy 20.11: the towns' rotating stock is cut on the server's clock (shopstock.js), the same window for everyone
  const avatars = createAvatars(g, rt);
  const overhead = createOverhead(g, rt, avatars);
  let chat = null, menu = null, translate = null, tries = 0, retryT = null;
  const shared = installShared(g, rt); // one world for everyone: the weather, the sky, the wind, the monsters' deaths (shared.js)
  const auth = installAuthority(g, rt, { avatars }); // Roy 28.10: one page runs each monster, every other page shows the same one (authority.js)
  const loot = installNetLoot(g, rt); // Roy 28.10 (MapleStory): a kill's drops lie for everyone near, the killer's alone for a while (netloot.js)
  const caves = installCaveCycle(g, rt); // Roy 28.10: a cave's kills of the running cycle, kept for whoever comes in later (cavecycle.js)
  const vac = installVacWatch(rt); // ANTICHEAT: monsters a runner pulls to itself, reported as a witness (vacwatch.js)
  g.synergy?.attachNet?.(rt); // BETA ONLINE JOBS phase 8 (spec 12): the party's statuses and the boss Break gauge ride the zone channel ('sy', online/synergy.js)

  registerAction({ id: 'whisper', label: S.whisper, order: 10, run: (p) => chat?.open(`/w ${p.name} `) });
  const inspect = installInspect(g, rt, { registerAction, sfx }); // Roy 29.10: Info on a player (her figure, level, job, what she wears)
  const trade = installTrade(g, rt, { registerAction, sfx }); // Roy 29.10: Trade with a player (the server makes it: trade.js)

  const bank = installBank(g, { sfx }); // the account bank: 10 slots shared by the account's characters (the server moves things: bank.js)
  installBanker(g, bank, { sfx });
  installTravelFee(g); // Roy 19.11: a waystone's fast travel is paid on the server (main.js fastTravel asks g.fastTravelPay)
  let busy = false, parked = false, kickedSaid = false;
  async function up() {
    clearTimeout(retryT); retryT = null;
    if (busy) return; busy = true;
    const ok = await rt.connect({ g }).finally(() => { busy = false; });
    if (!ok) {
      if (['SIGNED_OUT', 'NOT_CONFIGURED', 'NO_CHARACTER', 'NO_CRYPTO'].includes(rt.lastError)) return; // (a dev start with no account or character: nothing to join)
      if (rt.lastError === 'CHARACTER_IN_COMPANION') { // the Companion app holds this character (a lease that began after entering): say so, ask again every minute
        g.ui?.toast?.(errorText('CHARACTER_IN_COMPANION', LANG), 10000);
        retryT = setTimeout(up, 60000);
        return;
      }
      if (rt.lastError === 'KICKED') { // (the anticheat: banned until a GM lifts it; asked again every few minutes, quietly)
        if (!kickedSaid) { kickedSaid = true; g.ui?.toast?.(errorText('KICKED', LANG), 10000); }
        retryT = setTimeout(up, 5 * 60000);
        return;
      }
      if (tries++ === 0) g.ui?.toast?.(t(S.down), 4000);
      retryT = setTimeout(up, Math.min(60000, 5000 * tries));
      return;
    }
    translate ||= installTranslate(rt, client, { overhead });
    chat ||= createChat(g, rt, overhead, { sfx, translate });
    menu ||= createPlayerMenu(g, rt, avatars, { sfx });
    rt.chat = chat;
    if (!chat._admin) chat._admin = installAdminChat(chat, g, rt, { client });
    if (!chat._gm) chat._gm = installGmCommands(g, chat, rt, { sfx });
    if (!chat._se) chat._se = installSpecialEvents(g, chat, rt, { sfx, gm: chat._gm });
    if (!chat._ac) chat._ac = installAcNotice(chat, rt, { sfx, onBanned: (text) => { kickedSaid = true; g.ui?.toast?.(text, 10000); rt.disconnect(); retryT = setTimeout(up, 5 * 60000); } });
    kickedSaid = false;
    if (tries) chat.system(t(S.back)); else chat.system(t(CHAT_TEXT.joined));
    tries = 0;
  }
  // another character (Back to title, then another hero entered): everything bound to the old one goes, and the layer
  // connects again as the new one
  async function restart() {
    chat?._ac?.dispose(); chat?._se?.dispose(); chat?._gm?.dispose(); chat?.dispose(); chat = null; translate?.dispose(); translate = null; menu?.dispose(); menu = null; rt.chat = null; tries = 0;
    await rt.disconnect();
    return up();
  }
  // out of the world (the title, the sanctuary) for a few seconds: offline, so no one sees me standing there; back on entering
  let awayT = 0;
  setInterval(() => {
    if (g.state === 'play') { awayT = 0; return; }
    if (++awayT === 3 && rt.status === 'on') { parked = true; rt.disconnect(); }
  }, 1000);
  // what the others see of me beyond my position, kept up to date once a second: the weapon in my hand, my level, and
  // which of the two outfits I wear (rt.setMyState sends it only when it changes)
  // Roy 27.10 ("you also can't see other people's items: clothes etc."): and what I wear (body, head, feet, back, shield:
  // the ids only, a new object only when one changes, so the presence goes out again only then)
  let mineT = 0, gearK = '';
  const mine = () => {
    const H = g.hero, r = g.player?.rig; if (!H) return;
    const G = H.gear || {}, k = GEAR_SLOTS.map((s) => (typeof G[s] === 'string' ? G[s] : '')).join('|');
    const J = g.jobs, jb = J?.active ? [J.active, J.tier, J.path || ''].join(':').replace(/:$/, '') : null; // (Roy 29.10: her job's tier for Info, inspect.js)
    const patch = { weapon: H.weapon || null, level: H.level || 1, dress: r?.dressKind || null, jb };
    if (k !== gearK) { gearK = k; patch.gear = Object.fromEntries(GEAR_SLOTS.filter((s) => typeof G[s] === 'string' && G[s]).map((s) => [s, G[s]])); }
    rt.setMyState(patch);
  };
  g.rtFrame = (dt) => {
    // (once a second of real time: the frame's dt is capped at 1/20 s, so at a few frames a second a countdown in dt sent a
    // change of gear only every 20 frames, many seconds late; tests/online_looks.mjs 5 on a crowded machine)
    const nowR = performance.now();
    if (nowR >= mineT) {
      mineT = nowR + 1000; mine();
      const want = g.onlineChar?.id || null;
      if (!busy && rt.status === 'on' && want && want !== rt.meId()) restart();
      else if (!busy && rt.status !== 'on' && rt.status !== 'connecting' && !retryT && (parked || (want && rt.lastError === 'NO_CHARACTER'))) { parked = false; up(); }
    }
    shared.frame();
    auth.frame();
    loot.frame();
    caves.frame();
    rt.frame();
    avatars.update(dt);
    overhead.update();
    chat?.update();
  };
  addEventListener('pagehide', () => { rt.disconnect(); });
  globalThis.__rt = rt; // (tests and the console)
  started = { rt, bank, avatars, overhead, shared, auth, loot, caves, vac, inspect, trade, get chat() { return chat; }, get menu() { return menu; }, ready: up() };
  rt.layer = started;
  return started;
}
