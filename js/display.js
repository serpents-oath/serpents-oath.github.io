// Fullscreen (the default) or a window (round 19). In the desktop build the shell owns the window and remembers the
// choice for the next launch (window.soShell, from its preload); in a browser it is the page's own fullscreen, which a
// browser grants only on a click or a key, so the first one after loading enters it.
const KEY = 'so_display', shell = typeof window !== 'undefined' ? window.soShell : null;
let full = false;
const subs = [];
const wanted = () => { try { return localStorage.getItem(KEY) !== 'window'; } catch (e) { return true; } };
const store = (on) => { try { localStorage.setItem(KEY, on ? 'full' : 'window'); } catch (e) { /* storage blocked */ } };
const tell = () => subs.forEach((f) => f(full));
const pageFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const enter = () => (document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }) ?? Promise.reject(new Error('no fullscreen')));

export const display = {
  get full() { return full; },
  // whether this place can switch at all (an embedded page may not be allowed fullscreen)
  get can() { return !!shell || !!(typeof document !== 'undefined' && document.fullscreenEnabled); },
  onChange(fn) { subs.push(fn); },
  async set(on) {
    store(on);
    if (shell) { try { full = !!(await shell.setFullScreen(!!on)); } catch (e) { /* keep the old state */ } tell(); return full; }
    try { if (on && !pageFull()) await enter(); else if (!on && pageFull()) await document.exitFullscreen(); } catch (e) { /* refused: stays as it is */ }
    full = pageFull(); tell(); return full;
  },
};

export function initDisplay() {
  if (shell) {
    shell.isFullScreen?.().then((v) => { full = !!v; tell(); }).catch(() => {});
    shell.onFullScreen?.((v) => { full = !!v; store(full); tell(); }); // F11 / Alt+Enter in the shell
    return;
  }
  if (typeof document === 'undefined') return;
  document.addEventListener('fullscreenchange', () => { full = pageFull(); tell(); });
  if (!wanted() || !document.fullscreenEnabled || navigator.webdriver) return; // (automated test runs stay windowed)
  // Esc (and a few other keys) can't open fullscreen, so keep trying on each click or key until one does
  const evs = ['pointerdown', 'keydown'];
  const off = () => evs.forEach((n) => window.removeEventListener(n, go, true));
  const go = (e) => {
    if (pageFull() || !wanted()) { off(); return; }
    if (e.type === 'keydown' && e.key === 'Escape') return;
    enter().then(off, () => {});
  };
  evs.forEach((n) => window.addEventListener(n, go, true));
}
