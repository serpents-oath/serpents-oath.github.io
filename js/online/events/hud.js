// BETA ONLINE: the SPECIAL EVENT banner and its tracker (specialevents, Roy 19.11; the Golden Goose spec, section 3: "a
// massive, unmistakable SPECIAL EVENT headline for every special event", top centre, a short hold, then a compact tracker).
//   const H = createHud({ sfx, reduce })   H.show({ name, line, hold })   H.track({ name, line })   H.line(text)   H.clear()
// show(): the big banner (the headline, the event's name, one line), near 13% from the top, at most 17% of the height and 64% of
// the width, never over the middle of the screen; it holds `hold` ms (6500; a late joiner's replay 3000) and folds into the
// tracker. The tracker is one small line at the very top. line(text) changes the tracker's (and the banner's) line; the DOM is
// written only when the text changed. Reduced motion (reduce(): the game's "reduce intense effects", or the system's): no scale-in, no sweep.
import { t } from '../../i18n.js';
import { SX } from './strings.js';
import { installSeStyle } from './style.js';

export const HUD = { hold: 6500, late: 3000 };
export function createHud({ sfx = () => {}, reduce = () => false, root = null } = {}) {
  let ban = null, trk = null, holdT = null, outT = null, cur = { name: '', line: '' };
  const host = () => root || document.getElementById('ui') || document.body;
  const el = (id, role) => { const e = document.createElement('div'); e.id = id; e.setAttribute('role', role); e.innerHTML = '<div class="h"></div><div class="n" dir="auto"></div><div class="l" dir="auto"></div>'; host().appendChild(e); return e; };
  const put = (e, name, line) => { if (!e) return; const h = e.children[e.id === 'sebanner' ? 1 : 0], n = h.nextElementSibling, l = n.nextElementSibling; const H = t(SX.headline); if (h.textContent !== H) h.textContent = H; if (n.textContent !== name) n.textContent = name; if (l.textContent !== line) l.textContent = line; };
  function track({ name = cur.name, line = cur.line } = {}) {
    installSeStyle(); cur = { name, line };
    if (!trk) { trk = el('setracker', 'status'); trk.setAttribute('aria-live', 'off'); }
    trk.style.display = ban ? 'none' : ''; // (the banner says it all while it is up)
    put(trk, name, line);
  }
  function fold() {
    clearTimeout(holdT); holdT = null;
    if (!ban) return;
    const b = ban; ban = null; b.classList.add('out');
    outT = setTimeout(() => b.remove(), reduce() ? 0 : 460);
    if (trk) trk.style.display = '';
  }
  function show({ name, line = '', hold = HUD.hold, sound = true } = {}) {
    installSeStyle();
    clearTimeout(holdT); if (ban) { ban.remove(); ban = null; }
    ban = document.createElement('div'); ban.id = 'sebanner'; ban.setAttribute('role', 'alert');
    ban.innerHTML = '<div class="sweep"></div><div class="h"></div><div class="n" dir="auto"></div><div class="l" dir="auto"></div>';
    if (reduce()) ban.classList.add('reduce');
    host().appendChild(ban);
    put(ban, name, line);
    track({ name, line });
    if (sound) sfx('special_event');
    holdT = setTimeout(fold, hold);
  }
  const line = (text) => { if (text === cur.line) return; cur.line = text; put(ban, cur.name, text); put(trk, cur.name, text); };
  function clear() { clearTimeout(holdT); clearTimeout(outT); ban?.remove(); trk?.remove(); ban = trk = null; cur = { name: '', line: '' }; }
  return { show, track, line, fold, clear, get banner() { return ban; }, get tracker() { return trk; } };
}
