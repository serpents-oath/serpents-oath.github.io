// SKILLS V2: the shared foundation's one entry point (Documentation/skills-v2/IMPLEMENTATION_PLAN.md, package F). main.js calls
// it behind the switch (flags.js skillsV2On), right after the skill core's HUD beat is set up, so with the switch off nothing
// here is even loaded. It gives the game:
//   g.skillsV2 = { on, store, bar, vfx, catalog (once loaded), refresh(), showOn(host, entries, audience), setQuality(aud, q) }
//   * the Buff Bar at the top of the screen in place of the old tray over the skill bar (the old #bufftray is hidden, its
//     data is the same: skillCore.activeBuffs + the experience potion, plus every other blessing and her own states)
//   * the buffs' looks on her (buffvfx.js), and the same for party members and foes through showOn (network package)
//   * store: where v2 skills put their buffs (buffs.js createStore: stacks, refresh), read by the same bar and looks
// The old skills, blessings and tray code are untouched: switching it off (?skillsv2=0) gives master's game back.
import { createBuffBar } from './buffbar.js';
import { createBuffVfx } from './buffvfx.js';
import { collect, createStore } from './buffs.js';
import { iconFor, SKILLS as OLD_SKILLS } from '../weapons.js';
import { t } from '../i18n.js';

const CSS_ID = 'skillsv2-css';
// the per-class switch (MIGRATION.md step 3): ?sv2cls=<class>[,<class>] or all, else the list remembered on this browser
// ('so.sv2cls', written by the warrior's and the archer's switches). The rogue read both; the wizard read only the URL, so after
// a reload without the parameter the other classes stayed live and the wizard's pack (and its save mapping) did not load.
function sv2cls(names) {
  let v = null; try { v = new URLSearchParams(globalThis.location?.search || '').get('sv2cls'); if (!v) v = globalThis.localStorage?.getItem('so.sv2cls'); } catch { /* private window */ }
  return String(v || '').split(/[,\s]+/).some((x) => names.includes(x.trim()));
}
export function installSkillsV2(g, { root, catalog = true } = {}) {
  if (typeof document !== 'undefined' && !document.getElementById(CSS_ID)) {
    const l = document.createElement('link'); l.id = CSS_ID; l.rel = 'stylesheet'; l.href = new URL('./skillsv2.css', import.meta.url).href; document.head.appendChild(l);
  }
  if (typeof document !== 'undefined') document.body.classList.add('sv2');
  let api = g.skillsV2;
  if (!api) {
    const now = () => g.skillFx?.now?.() ?? g.time ?? 0;
    api = g.skillsV2 = { on: true, store: createStore(now), bar: createBuffBar({ root: root || document.getElementById('hud') }), vfx: null, catalog: null, last: [] };
    const icons = new Map(), peaks = new Map();
    const iconOf = (id) => {
      if (!icons.has(id)) { icons.set(id, null); if (OLD_SKILLS[id] || api.catalog?.fromLegacy(id)) Promise.resolve(iconFor(id)).then((u) => icons.set(id, u || null)).catch(() => {}); }
      return icons.get(id);
    };
    const v2 = (id) => api.catalog?.skill(id) || api.catalog?.fromLegacy(id) || null;
    const res = { nameOf: (id) => v2(id)?.name || OLD_SKILLS[id]?.name || null, visOf: (id) => v2(id)?.buff?.vis || null, iconOf };
    // the longest time each of her states was seen at, so its wedge closes from full
    const peak = (k, v) => { const p = Math.max(peaks.get(k) || 0, v); peaks.set(k, p); return p; };
    api.refresh = (tray = api.tray || []) => {
      api.tray = tray;
      for (const k of [...peaks.keys()]) if (!(g.player?.[k === 'slow' ? 'snareT' : 'stunT'] > 0)) peaks.delete(k);
      const list = collect({ fxBuffs: g.skillFx?.buffs, tray, store: api.store, player: g.player, now: now(), peak }, res, t);
      api.last = list; api.bar?.render(list);
      if (api.vfx && g.player) api.vfx.sync(g.player, list.filter((e) => e.vis).map((e) => ({ key: e.key, kind: e.vis, color: e.color })), 'self');
      return list;
    };
    api.showOn = (host, entries, audience = 'party') => api.vfx?.sync(host, entries, audience);
    api.setQuality = (aud, q) => api.vfx?.setQuality(aud, q);
    g.updaters?.push({ fn: (dt) => { api.vfx?.update(dt); } });
    if (catalog) api.ready = import('./catalog.js').then((m) => { api.catalog = m; return m; }).catch((e) => { console.warn('skillsv2 catalog', e); return null; });
    if (catalog) api.treeReady = import('./treeview.js').then((m) => m.installTree(g)).catch((e) => { console.warn('skillsv2 tree', e); return null; }); // package T: the skill tree in the K window (online)
    if (catalog) api.runtimeReady = api.ready.then((m) => m && import('./runtime.js').then((R) => R.installRuntime(g, api))).catch((e) => { console.warn('skillsv2 runtime', e); return null; }); // package R: v2 records cast through castSkill (runtime.js)
    if (catalog) api.warriorReady = api.runtimeReady.then((R) => R && import('./class/warrior/index.js').then((m) => m.installWarrior(g, api))).catch((e) => { console.warn('skillsv2 warrior', e); return null; }); // sv2cls: package W, the warrior's 49 skills (class/warrior; ?sv2cls=warrior maps her saves)
    if (catalog && sv2cls(['wizard', 'wiz', 'mage', 'all'])) api.wizardReady = api.runtimeReady.then((R) => R && import('./class/wizard/index.js').then((m) => m.installWizard(g, api, R))).catch((e) => { console.warn('skillsv2 wizard', e); return null; }); // package Z: the wizard's own looks, poses and cues
    if (catalog) api.netReady = api.runtimeReady.then((R) => R && import('./net.js').then((N) => N.installNet(g, api))).catch((e) => { console.warn('skillsv2 net', e); return null; }); // package N: what other players see of v2 casts, buffs and foes' statuses (net.js)
    if (catalog) api.archerReady = api.runtimeReady.then((R) => R && import('./class/archer/index.js').then((m) => m.installArcher(g, api))).catch((e) => { console.warn('skillsv2 archer', e); return null; }); // package A: the archer's skills (?sv2cls=archer)
    import('./poses.js').then((P) => P.installPoses()).catch((e) => console.warn('skillsv2 poses', e)); // package P: the five-phase poses, POSES.SV2 (poses.js)
    if (catalog) api.statsReady = api.ready.then((m) => m && import('./stats.js').then((S) => S.installStats(g, api))).catch((e) => { console.warn('skillsv2 stats', e); return null; }); // package U: maxhp, evade, lifesteal, tenacity, reflect, Momentum, Wrath as numbers (stats.js)
    api.settingsReady = import('./settings.js').then((S) => S.installSettings(g, api)).catch((e) => { console.warn('skillsv2 settings', e); return null; }); // package U: buff looks quality self / party / enemy, a row in Settings (settings.js)
    if (catalog && sv2cls(['rogue', 'all'])) api.runtimeReady.then((R) => R && import('./class/rogue/index.js').then((m) => m.installRogue(g, api))).catch((e) => console.warn('skillsv2 rogue', e)); // sv2cls G: the rogue's pack (class/rogue/index.js; ?sv2cls=rogue, or remembered as 'so.sv2cls')
  }
  if (g.scene && (!api.vfx || api.scene !== g.scene)) { api.vfx?.dispose(); api.vfx = createBuffVfx(g.scene); api.scene = g.scene; }
  // the HUD beat (skillcore.js onTray, 4 a second): the experience potion still adds its tile and keeps its clock (exppotion.js)
  if (g.skillCore) g.skillCore.onTray = (list) => (g.expPotion ? g.expPotion.tray(list, (l) => api.refresh(l)) : api.refresh(list));
  return api;
}
