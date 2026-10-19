// Progress: kept in this browser, and in the player's Claude account when the page runs on claude.ai,
// so a game started on one device continues on another.
const KEY = 'serpents-oath-save';
let db = null, uid = null;
const ready = (async () => {
  try {
    if (!window.claude || !window.claude.use) return;
    const [d, u] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!d || !u) return;
    const id = await u.id();
    if (!id) return;
    db = d; uid = id;
  } catch { /* no cloud this visit */ }
})();
const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
const ref = () => db.doc('data/users/' + uid + '/save');

export function localLoad() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
export async function cloudReady() { await withTimeout(ready, 6000); return !!db; }
export async function loadBest() {
  const local = localLoad();
  let cloud = null;
  if (await cloudReady()) {
    try { const s = await withTimeout(ref().get(), 5000); cloud = s && s.exists ? s.data() : null; } catch { cloud = null; }
  }
  if (cloud && (!local.t || (cloud.t || 0) > local.t)) return { ...cloud, from: 'cloud' };
  return { ...local, from: 'local' };
}
let pending = null, timer = null;
export function save(patch) {
  const next = Object.assign(localLoad(), patch, { t: Date.now() });
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  pending = next;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!pending || !db) return;
    const data = pending; pending = null;
    try { await ref().set(data); } catch { /* read-only viewer or offline */ }
  }, 800);
}
