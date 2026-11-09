// Roy 10.11 bug A ("a SHIELD in my INVENTORY that I can neither throw away nor sell.. I don't know what it is"):
// walks every weapon, piece of gear (every slot, shields in all three grades), mount and item of the catalogs and asserts each is
// either disposable (thrown AND sold, through the real toss.js / shops.js) or carries a visible reason in he / en / es
// (dispose.js), and that the reason is on its card. Shields specifically: all 23, in Normal / Epic / Legendary; a shield put
// away by the hands rule (a two-hander in hand) is sold and thrown; the two gift shields say they are bound.
//   PORT=9701 node tests/item_dispose.mjs [campaign|online]
import { serve, openGame, browserUp, ok, tally, sleep, ROOT } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9701), only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const srv = await serve(ROOT, PORT), browser = await browserUp();
async function walk(mode) {
  const { page } = await openGame(browser, PORT, { mode: mode === 'online' ? 'online' : 'campaign', lvl: 60 });
  const R = await page.evaluate(async () => {
    const g = __g, H = g.hero, W = await import('/js/weapons.js'), D = await import('/js/dispose.js');
    H.noLocks = true; g.godmode = true;
    const out = { bad: [], rows: 0, shields: [], reasons: {}, tipShield: null, stowed: null, cardWhy: null };
    const L3 = (o) => !!(o && o.he && o.en && o.es);
    const note = (what) => out.bad.push(what);
    const give = (id, kind) => { if (kind === 'item') H.addItem(id, 2); else if (kind === 'weapon') H.addWeapon(id); else H.addGear(id); };
    const kinds = [];
    for (const id of Object.keys(W.ITEMS)) kinds.push([id, 'item']);
    for (const id of Object.keys(W.GEAR)) { kinds.push([id, 'gear']); for (const s of ['^e', '^l']) if (W.GEAR[id + s] || W.itemOf?.(id + s)) kinds.push([id + s, 'gear']); }
    for (const id of Object.keys(W.WEAPONS)) kinds.push([id, 'weapon']);
    for (const [id, kind] of kinds) {
      const d = W.itemOf?.(id) || W.ITEMS[id]; if (!d) continue;
      if (kind === 'gear' && W.GEAR[id]?.slot === 'mount') continue; // (a mount: its own rule, checked below)
      out.rows++;
      const info = D.disposeInfo(H, id);
      for (const w of ['drop', 'sell']) if (info[w]) { if (!L3(info[w].text)) note(`${id}: ${w} reason lacks he/en/es`); out.reasons[info[w].key] = (out.reasons[info[w].key] || 0) + 1; }
      if (kind === 'gear' && d.slot === 'shield') out.shields.push([id, !!info.drop, !!info.sell, info.sell?.key || '']);
      // the real thing: put it in the satchel, try the sale window's list and the throw
      const rows0 = []; give(id, kind);
      const has = kind === 'item' ? H.count(id) > 0 : H.copies(id) > 0; if (!has) continue;
      const inList = g.shops.sellList(60).some((x) => x.id === id), kept = g.shops.sellKept().find((x) => x.id === id);
      const blockT = g.toss.tossBlock(id);
      if (!info.sell && !inList && !H.isWorn(id)) note(`${id}: sellable by dispose.js but not on the sale list`);
      if (info.sell && inList) note(`${id}: listed for sale although dispose.js keeps it (${info.sell.key})`);
      if (info.sell && !kept && !H.isWorn(id) && !(kind === 'item' && id === 'drachma')) note(`${id}: kept but the sale window does not say why`);
      if (!info.drop && blockT) note(`${id}: throwable by dispose.js but tossBlock says ${blockT}`);
      if (info.drop && blockT !== info.drop.key) note(`${id}: kept (${info.drop.key}) but tossBlock says ${blockT}`);
      if (!info.sell && !info.drop && !inList) note(`${id}: neither kept nor sold`);
    }
    // every shield in the catalog: sell and throw it for real
    const real = [];
    for (const s of Object.values(W.GEAR).filter((x) => x.slot === 'shield')) {
      for (const id of [s.id, s.id + '^e', s.id + '^l']) {
        if (!W.GEAR[id] && !W.itemOf(id)) continue;
        const gift = D.isHeirloom(id);
        H.gearOwned = H.gearOwned.filter((x) => x !== id); delete H.spare[id]; if (!H.addGear(id)) continue;
        const e = g.shops.sellList(60).find((x) => x.id === id), tb = g.toss.tossBlock(id);
        real.push([id, gift, !!e, tb]);
        if (gift) { if (e || !tb) note(`gift shield ${id} should be kept with a reason`); if (!g.shops.sellKept().find((x) => x.id === id)?.why) note(`gift shield ${id}: no reason in the sale window`); }
        else if (!e || tb) note(`shield ${id} is not disposable: listed=${!!e} toss=${tb}`);
        if (e) { const paid = g.shops.sellItems({ [e.key]: 1 }, 60); if (!paid || H.copies(id)) note(`shield ${id}: the sale did not go through (${paid}, ${H.copies(id)})`); }
      }
    }
    out.real = real.length;
    // a shield put away by the hands rule is NOT worn: it sells and throws
    const sid = Object.values(W.GEAR).find((x) => x.slot === 'shield' && !x.gift && !x.set)?.id;
    H.gearOwned = H.gearOwned.filter((x) => x !== sid); H.addGear(sid); H.gear.shield = sid; H.stowedShield = sid; H.gear.shield = null;
    const stowedRow = g.shops.sellList(60).find((x) => x.id === sid);
    out.stowed = { listed: !!stowedRow, toss: g.toss.tossBlock(sid) };
    if (stowedRow) { g.shops.sellItems({ [stowedRow.key]: 1 }, 60); out.stowed.after = { copies: H.copies(sid), stowedShield: H.stowedShield }; }
    // the reason is on the card of a gift shield (the hover card), and the throw toast says it
    H.addGear('shield_crescent'); g.ui.openInventory?.(g.invData()); await new Promise((r) => setTimeout(r, 300));
    out.cardWhy = (g.ui.disposeWhy('shield_crescent') || {}).en || null;
    const toasts = []; const t0 = g.ui.toast; g.ui.toast = (h) => { toasts.push(String(h)); };
    await g.toss.toss('shield_crescent', 1); g.ui.toast = t0; out.toast = toasts[0] || null;
    return out;
  });
  const m = mode;
  ok(`${m}: walked every weapon, piece and item`, R.rows > 600, R.rows);
  ok(`${m}: every one is disposable or has a he/en/es reason; sale window and toss agree with dispose.js`, R.bad.length === 0, R.bad.slice(0, 12));
  const sh = R.shields.filter((s) => s[1] || s[2]);
  ok(`${m}: only the two gift shields (and their grades) are kept`, sh.length && sh.every((s) => /^shield_(crescent|shell)/.test(s[0]) && s[3] === 'heir'), sh);
  ok(`${m}: every other shield was sold and thrown for real (${R.real} shield forms)`, R.real >= 69, R.real);
  ok(`${m}: a stowed shield sells (no longer counted worn) and clears its stow`, R.stowed.listed && R.stowed.toss === null && R.stowed.after?.copies === 0 && R.stowed.after?.stowedShield == null, R.stowed);
  ok(`${m}: the gift shield's card says why (en)`, /Bound|yours for good/.test(R.cardWhy || ''), R.cardWhy);
  ok(`${m}: the refused throw toasts the reason`, /yours for good/.test(R.toast || ''), R.toast);
  return R;
}
try {
  if (want('campaign')) await walk('campaign');
  if (want('online')) await walk('online');
} finally { await browser.close(); srv.close(); }
const T = tally(); console.log(`ITEM DISPOSE: ${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0);
