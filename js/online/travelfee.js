// BETA ONLINE (Roy 19.11: "make teleporting to a city cost 700 money"): a waystone's fast travel costs drachmas (main.js
// fastTravel, FAST_TRAVEL_FEE), and online the purse is the server's: public.fast_travel_pay(p_char) takes the fee (the server's
// own number, private.fast_travel_fee: 700) from characters.drachma or refuses (NOT_ENOUGH_DRACHMA), and the progress report that
// follows brings the hero's purse in line (never taken here as well), as the bank's coin vault does (bank.js takeDrachma).
// Migration: server/supabase/migrations/20261225100000_fast_travel_fee.sql.
// g.fastTravelPay(fee) -> true (paid: travel) | 'broke' (the purse is short: main.js says so) | false (refused: said here).
// A dev start with no character (?mode=online: no server): the fee leaves the satchel here.
import { LANG } from '../i18n.js';
import { errorText } from './messages.js';
import { online as client } from './client.js';

export function installTravelFee(g) {
  g.fastTravelPay = async (fee) => {
    const H = g.hero, cid = g.onlineChar?.id;
    if (!cid) { if (H.count('drachma') < fee) return 'broke'; H.takeItem('drachma', fee); g.syncHud?.(true); return true; }
    try {
      try { await g.onlineProgress?.flush?.(); } catch { /* the purse is the server's anyway */ }
      await client.rpc('fast_travel_pay', { p_char: cid });
    } catch (e) {
      if (e?.code === 'NOT_ENOUGH_DRACHMA') { try { await g.onlineProgress?.sync?.(); } catch { /* */ } return 'broke'; }
      g.ui?.toast?.(errorText(e, LANG), 3800); return false;
    }
    try { if (g.onlineProgress?.sync) await g.onlineProgress.sync(); else H.takeItem('drachma', Math.min(fee, H.count('drachma'))); } catch { /* the next report brings it */ }
    g.syncHud?.(true);
    return true;
  };
}
