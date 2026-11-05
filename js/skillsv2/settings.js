// SKILLS V2, package U (settings): how much of the buffs' looks (buffvfx.js) the player sees, on herself, on her party and on
// foes, each Full, Reduced (half the pieces, a little fainter) or Off: vfx.setQuality(audience, quality).
//   * stored per player: on the character (g.flags.sv2q: the campaign save, online the character's own save, as the control mode
//     g.flags.ctl is), and in this browser (localStorage 'so.sv2q') for the home screen and a new journey; the character's wins
//   * shown as a row in the game's Settings window through its existing extension point, ui.volumePanel (sound.js adds its sliders
//     the same way): the panel gets one more box, which is then moved to the Display topic when the window has one
//   * every word in he / en / es (i18n.js t); the layout is never mirrored: the rows are laid out left to right in every
//     language, only the words run right to left in Hebrew
// Loaded only with the switch on (install.js); with it off the Settings window is master's.
export const AUDIENCES = ['self', 'party', 'enemy'];
export const QUALITIES = ['full', 'reduced', 'off'];
export const DEFAULTS = { self: 'full', party: 'full', enemy: 'reduced' }; // (= buffvfx.js createBuffVfx's own)
export const KEY = 'so.sv2q';

const L = (he, en, es) => ({ he, en, es });
export const TXT = {
  title: L('אפקטים של חיזוקים', 'Buff effects', 'Efectos de mejoras'),
  self: L('עליך', 'On you', 'En ti'), party: L('על הפארטי', 'On your party', 'En tu grupo'), enemy: L('על אויבים', 'On enemies', 'En enemigos'),
  full: L('מלא', 'Full', 'Completo'), reduced: L('מופחת', 'Reduced', 'Reducido'), off: L('כבוי', 'Off', 'Apagado'),
  help: L('כמה מהזוהר של החיזוקים רואים סביב הדמויות. פחות זה קל יותר למחשב ולטלפון.', 'How much of the buffs\' glow you see around characters. Less is lighter on a computer or phone.', 'Cuánto brillo de las mejoras ves alrededor de los personajes. Menos es más ligero para el ordenador o el móvil.'),
};

// a valid set of choices from anything (a save, the browser): unknown values fall back to the defaults
export function clean(o) {
  const out = { ...DEFAULTS };
  if (o && typeof o === 'object') for (const a of AUDIENCES) if (QUALITIES.includes(o[a])) out[a] = o[a];
  return out;
}
function safeStore() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } }
export function readPrefs(g, store = safeStore()) {
  if (g?.flags?.sv2q) return clean(g.flags.sv2q);
  try { return clean(JSON.parse(store?.getItem(KEY) || 'null')); } catch { return clean(null); }
}
export function writePrefs(g, prefs, store = safeStore()) {
  const p = clean(prefs);
  try { store?.setItem(KEY, JSON.stringify(p)); } catch { /* private window */ }
  if (g && g.state === 'play' && g.flags) { g.flags.sv2q = { ...p }; try { g.autosave?.(); } catch { /* the save's own */ } }
  return p;
}
export function applyPrefs(api, prefs) { const v = api?.vfx; if (!v) return false; for (const a of AUDIENCES) v.setQuality(a, prefs[a]); return true; }

export async function installSettings(g, api) {
  const { t } = await import('../i18n.js');
  let prefs = readPrefs(g), vfx = null, key = '';
  const apply = () => { if (applyPrefs(api, prefs)) { vfx = api.vfx; key = JSON.stringify(prefs); } };
  apply();
  // the choices follow the character (a load, a new journey) and the looks (install.js makes the vfx again for a new scene)
  let acc = 0;
  g.updaters?.push({ fn: (dt) => {
    if ((acc -= dt) > 0) return; acc = .5;
    const p = readPrefs(g);
    if (api.vfx !== vfx || JSON.stringify(p) !== key) { prefs = p; apply(); }
  } });

  // the row: one line per audience, three choices on each
  function panel() {
    const box = document.createElement('fieldset');
    box.className = 'volbox sv2q'; box.dir = 'ltr';
    box.innerHTML = `<legend dir="auto"></legend>${AUDIENCES.map((a) => `<div class="sv2qrow" data-aud="${a}" role="radiogroup" style="display:grid;grid-template-columns:120px repeat(3,1fr);gap:6px;align-items:center;direction:ltr"><span class="vl" dir="auto"></span>${QUALITIES.map((q) => `<button type="button" class="slab ghost" role="radio" data-q="${q}" dir="auto" style="min-width:0;padding:2px 6px;font-size:16px"></button>`).join('')}</div>`).join('')}<small class="sethelp" dir="auto"></small>`;
    box.querySelector('legend').textContent = t(TXT.title);
    box.querySelector('.sethelp').textContent = t(TXT.help);
    const draw = () => {
      for (const row of box.querySelectorAll('.sv2qrow')) {
        const a = row.dataset.aud; row.querySelector('.vl').textContent = t(TXT[a]); row.setAttribute('aria-label', `${t(TXT.title)}: ${t(TXT[a])}`);
        for (const b of row.querySelectorAll('button')) { const on = prefs[a] === b.dataset.q; b.textContent = t(TXT[b.dataset.q]); b.setAttribute('aria-checked', String(on)); b.classList.toggle('ghost', !on); b.tabIndex = on ? 0 : -1; }
      }
    };
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest?.('button[data-q]'); if (!b) return;
      const a = b.closest('.sv2qrow').dataset.aud; prefs = writePrefs(g, { ...prefs, [a]: b.dataset.q }); apply(); draw();
      try { g.audio?.sfxPlay?.('ui'); } catch { /* no sound */ }
    });
    // arrows move the choice inside a row (left to right in every language), as a radio group; they never reach the game's keys
    box.addEventListener('keydown', (ev) => {
      const b = ev.target.closest?.('button[data-q]'); if (!b || !/^Arrow(Left|Right)$/.test(ev.key)) return;
      ev.preventDefault(); ev.stopPropagation();
      const bs = [...b.parentElement.querySelectorAll('button')], i = bs.indexOf(b), n = bs[(i + (ev.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length];
      n.click(); n.focus();
    });
    draw();
    return box;
  }
  // the extension point: ui.volumePanel (the Settings window builds it each time it opens; sound.js wraps it the same way)
  const ui = g.ui;
  if (ui?.volumePanel && !ui._sv2qPanel) {
    ui._sv2qPanel = true;
    const vp0 = ui.volumePanel;
    ui.volumePanel = (...a) => {
      const el = vp0(...a);
      try {
        const box = panel(); el.appendChild(box);
        // the window puts the panel under Sound; these looks belong with the graphics: under Display once the window is built
        queueMicrotask(() => { const d = document.querySelector('#pause #ppane-display'); if (d && box.isConnected) d.appendChild(box); });
      } catch (err) { console.warn('skillsv2 settings', err); }
      return el;
    };
  }
  const S = api.settings = { get: () => ({ ...prefs }), set: (p) => { prefs = writePrefs(g, { ...prefs, ...p }); apply(); return { ...prefs }; }, panel, TXT };
  return S;
}
