// BETA ONLINE, STAFF: is this player staff? The ONE place the game asks (Roy 31.10: codes for admins, every job's clothes
// and the Seraph set for GMs and admins). The answer is the server's (rpc staff_role: server/supabase/migrations/
// 20261114120000_staff.sql private.staff_role, 'admin' | 'gm' | null, for the character played now: the roles are per
// character, 20261113120000_character_roles.sql); the game only keeps it, asks again now and then, when another
// character is played (staff.js), and after "/admin <code>" or "/admin off". Nothing here grants anything: every staff action that changes a saved
// character is checked again on the server (admin_code, staff_outfit, report_progress, the world save).
//   staffRole()   'admin' | 'gm' | null      isStaff()  a GM or an admin      isAdmin()  an unlocked admin
//   refreshStaffRole()  ask the server now    onStaffRole(fn)  told on every change
//   setStaffRpc(fn)     the call that reaches the server as the signed-in player (staff.js: client.rpc; tests: a stand-in)
//   setStaffRole(r)     what the server said (also the tests' and the dev start's way in)
// Pure and tiny: the campaign imports it too (cheats.js), where it always says null.
const ROLES = new Set(['admin', 'gm']);
let role = null, rpc = null, askedAt = 0;
const subs = new Set();
export const STAFF_TTL = 60000;
export const staffRole = () => role;
export const isStaff = () => ROLES.has(role);
export const isAdmin = () => role === 'admin';
export function setStaffRole(r) {
  const was = role; role = ROLES.has(r) ? r : null; askedAt = Date.now();
  if (role !== was) for (const f of subs) { try { f(role, was); } catch (e) { console.warn('[staff]', e); } }
  return role;
}
export const setStaffRpc = (fn) => { rpc = typeof fn === 'function' ? fn : null; };
export const staffRpc = (fn, args = {}) => (rpc ? Promise.resolve().then(() => rpc(fn, args)) : Promise.reject(Object.assign(new Error('NO_SERVER'), { code: 'NO_SERVER' })));
export async function refreshStaffRole() {
  if (!rpc) return role;
  try { return setStaffRole(await rpc('staff_role', {})); } catch { askedAt = Date.now(); return role; }
}
// asked again once STAFF_TTL has passed (the game's frame calls this; it returns at once)
export function staleRefresh() { if (rpc && Date.now() - askedAt > STAFF_TTL) { askedAt = Date.now(); refreshStaffRole(); } }
export function onStaffRole(fn) { subs.add(fn); return () => subs.delete(fn); }
