// Roy 29.10: "add an item called exp potion: drinking it gives double EXP for half an hour" (yellow, a test tube; the item:
// weapons.js ITEMS.exp_potion, its model: itemkit.js). Campaign and BETA ONLINE alike. The rules:
//   * x2 on every EXP she gets (kills, quests, a party's share, a discovery: main.js giveExp asks g.expMult()), never x4:
//     a second potion does not double it again, it ADDS 30 minutes, up to EXPP.max (2 hours) waiting; a drink that would go
//     over the top is refused and the potion stays in the satchel
//   * 30 minutes of PLAY: the clock runs while she is in the world (state 'play') and the game is not paused (the campaign's
//     pause menu stops it); signed out, on the title or in the online character select it waits (the usual MMO choice)
//   * what is left rides in the save (g.flags.expBoost, seconds), so a reload, the campaign's or the online one, keeps it
//   * the HUD: a tile in the blessings tray over the skill bar (skillui.js renderTray), the potion's icon, its time left
//     as m:ss and a closing wedge
//   * online the server bounds the EXP a report may carry (report_progress, a bucket per character); while a potion runs
//     the game tells the server (rpc exp_potion_boost, server/supabase/migrations/20261105130000_exp_potion.sql), which
//     doubles the bucket for that window, at most EXPP.serverDay seconds of it a day, so a forged client gains little
import { ITEMS, iconFor } from './weapons.js';
import { L } from './text.js';
import { t } from './i18n.js';

export const EXPP = {
  id: 'exp_potion',
  mult: 2,        // EXP x2 while one runs (never more, however many were drunk)
  secs: 1800,     // s of play per potion
  max: 7200,      // s waiting at most (four potions); a fifth is refused until the time runs down
  step: 2,        // s: the longest one tick of the clock may count (a frozen tab, a sleeping laptop count as nothing more)
  serverDay: 4 * 3600, // the server's own cap: boosted seconds a character may claim in 24 hours (the migration's p_budget)
};
export const EXPP_TEXT = {
  on: (left) => L(`<b>שיקוי ניסיון:</b> ניסיון כפול עוד ${fmtLeft(left)}`, `<b>EXP Potion:</b> double EXP for ${fmtLeft(left)}`),
  more: (left) => L(`<b>שיקוי ניסיון:</b> נוספו 30 דקות. ניסיון כפול עוד ${fmtLeft(left)}`, `<b>EXP Potion:</b> 30 more minutes. Double EXP for ${fmtLeft(left)}`),
  full: L('כבר יש לך שעתיים של ניסיון כפול. אפשר לשתות עוד כשהזמן ירד.', 'You already have two hours of double EXP. Drink another once it runs down.'),
  over: L('שיקוי הניסיון פג: הניסיון חזר לרגיל.', 'The EXP Potion has worn off: EXP is back to normal.'),
  busy: L('לא עכשיו.', 'Not now.'),
};
export function fmtLeft(s) {
  s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`;
}

// main.js calls it once, at boot: g.expMult(), g.expPotion = { left, drink, tick, ... }
export function installExpPotion(g, { toast = () => {}, sfx = () => {}, autosave = () => {}, syncHud = () => {} } = {}) {
  const left = () => Math.max(0, +g.flags?.expBoost || 0);
  const set = (s) => { if (!g.flags) return; if (s > 0) g.flags.expBoost = Math.round(s * 10) / 10; else delete g.flags.expBoost; };
  g.expMult = () => (left() > 0 ? EXPP.mult : 1);

  // the server's side (online): what is left, each time a potion is drunk and each time she comes into the world with one
  let synced = null; // the character the server last heard from (null: say it again)
  async function tellServer() {
    const id = g.onlineChar?.id; if (!g.online || !id || g.noSave) return;
    synced = id;
    try { const { online } = await import('./online/client.js'); await online.rpc('exp_potion_boost', { p_id: id, p_seconds: Math.ceil(left()) }); }
    catch (e) { console.warn('[exp potion] server', e?.code || e?.message || e); } // (an older server without the function: kills still fit its bucket)
  }

  function drink() {
    const H = g.hero, p = g.player;
    if (!H || !p || g.state !== 'play' || g.cutscene) { toast(t(EXPP_TEXT.busy), 2200); return false; }
    if (!H.count(EXPP.id)) { sfx('ui'); return false; }
    const was = left();
    if (was > EXPP.max - EXPP.secs + 1) { toast(t(EXPP_TEXT.full), 3600); sfx('deflect'); return false; }
    H.takeItem(EXPP.id);
    set(Math.min(EXPP.max, was + EXPP.secs));
    if (p.drinkT == null || p.drinkT < 0) { p.drinkT = 0; if (p.anim) p.anim.drinkColor = ITEMS[EXPP.id].color; } // (her drinking gesture, as a healing draught's)
    sfx('potion');
    setTimeout(() => {
      const P = g.player; if (!P) return;
      g.skillFx?.ring?.(P.pos, { r0: .3, r1: 2, color: '#ffd23a', life: .7 });
      for (let i = 0; i < 3; i++) setTimeout(() => g.fx?.spawn?.(new P.pos.constructor(P.pos.x, P.pos.y + .3 + i * .5, P.pos.z), 10, { colors: ['#ffe27a', '#fff6c0', '#ffd23a'], speed: 1.3, gravity: -4, life: .8, spread: .6 }), i * 120);
    }, 700);
    toast(t(was > 0 ? EXPP_TEXT.more(left()) : EXPP_TEXT.on(left())), 4200);
    syncHud(true); autosave(); tellServer();
    return true;
  }

  // the clock: real seconds of play, once a second (and the HUD tile with it)
  let last = performance.now(), had = left() > 0;
  function tick() {
    const now = performance.now(), dt = Math.min(EXPP.step, Math.max(0, (now - last) / 1000)); last = now;
    const s = left();
    if (g.state !== 'play' || !g.hero) { synced = null; return; }
    if (s > 0 && g.online && synced !== (g.onlineChar?.id || null)) tellServer();
    if (s > 0 && !g.paused) { const n = s - dt; set(n); if (n <= 0) { toast(t(EXPP_TEXT.over), 4200); syncHud(true); autosave(); } }
    had = left() > 0;
  }
  const timer = setInterval(tick, 1000);

  // the tray: the skill core redraws it four times a second (main.js onTray); the potion's tile goes in after the blessings
  function hookTray() {
    const C = g.skillCore; if (!C || !C.onTray || C.onTray._expp) return;
    const f = C.onTray, w = (list) => {
      const s = left(); if (!(s > 0)) return f(list);
      const dur = Math.ceil(s / EXPP.secs) * EXPP.secs;
      f([...(list || []), { id: EXPP.id, group: 'expp', left: s, dur }]);
      const b = document.querySelector(`#bufftray .bt[data-id="${EXPP.id}"]`);
      if (b) { b.classList.add('expp'); const k = b.querySelector('b'); if (k) k.textContent = fmtLeft(s); }
    };
    w._expp = true; C.onTray = w;
  }
  const hookT = setInterval(hookTray, 500); // (every new game sets a fresh onTray: main.js startGame)
  setTimeout(() => iconFor(EXPP.id).catch(() => {}), 3000); // (its tile's icon, drawn ahead: the icon queue is long at boot)

  const api = { EXPP, left, drink, tick, mult: () => g.expMult(), hookTray, tellServer, get had() { return had; }, dispose() { clearInterval(timer); clearInterval(hookT); } };
  g.expPotion = api;
  return api;
}
