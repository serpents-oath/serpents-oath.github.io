// BETA ONLINE: a hard wall between online play and the campaign's saves. In online mode nothing may write or remove the
// campaign's keys in localStorage, whatever code tries it: the slots, the active-slot pointer, the player record, the
// migration mark and the slot pictures. Installed by js/main.js before anything else runs (its first import), and only
// in online mode, so the campaign is untouched. save.js also keeps to its own online keys; this catches everything else.
// A blocked write is skipped (no exception, so no game code breaks) and counted in globalThis.__soGuard for the tests.
import { isOnline } from '../mode.js';

export const CAMPAIGN_KEY = /^serpents-oath-(save-.+|active|player|slots|thumb-.+)$/;
export const isCampaignKey = (k) => CAMPAIGN_KEY.test(String(k));

export function installGuard(proto = globalThis.Storage?.prototype) {
  if (!proto || proto.__soGuarded) return false;
  const set = proto.setItem, remove = proto.removeItem, clear = proto.clear, key = proto.key;
  const stat = (globalThis.__soGuard ||= { blocked: 0, last: null });
  const block = (op, k) => { stat.blocked++; stat.last = `${op} ${k}`; try { console.warn(`[online] blocked ${op} of the campaign key "${k}"`); } catch { /* */ } };
  Object.defineProperties(proto, {
    setItem: { configurable: true, writable: true, value: function (k, v) { if (isCampaignKey(k)) return block('write', k); return set.call(this, k, v); } },
    removeItem: { configurable: true, writable: true, value: function (k) { if (isCampaignKey(k)) return block('remove', k); return remove.call(this, k); } },
    // clear(): everything except the campaign's keys
    clear: { configurable: true, writable: true, value: function () {
      const all = []; for (let i = 0; i < this.length; i++) all.push(key.call(this, i));
      if (!all.some(isCampaignKey)) return clear.call(this);
      for (const k of all) if (!isCampaignKey(k)) remove.call(this, k);
      block('clear', '(all)');
    } },
    __soGuarded: { value: true },
  });
  return true;
}

if (isOnline()) installGuard();
