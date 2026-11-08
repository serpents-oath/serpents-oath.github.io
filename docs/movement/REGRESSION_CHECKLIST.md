# Movement V2 — regression checklist (run before a release that touches movement)
Automated: `node tests/movement_v2.mjs` (36 checks) and `tests/movement_baseline.mjs`; neighbours: dash_all, multihit, walkatk, shift_run, r33_physics (set `PORT`, one Chromium at a time; r33_physics and startisle_flow need `python3 -m http.server PORT` first).
By hand, with `?mv2=1` then `?mv2=0` (compare):
- [ ] Walk, run (sprint key), release: short stop, feet keep stepping to the end, no skating, no idle flash on taps.
- [ ] 180 degree reversal and circle-strafe with a guard up (profile `combat`): turns without snapping.
- [ ] Attack right after running; walk through a basic blow; a bow draw while walking: pace unchanged (walkatk).
- [ ] Roll, then every dash skill of the four oaths: same distances (dash_all); roll next to a wall.
- [ ] Knockback, rope drag (giants), webbed/snared, wading and swimming: unchanged.
- [ ] Stairs, slopes, cliff edges, a post dead ahead (r33_physics wall/slope/ledge).
- [ ] Teleport/respawn/story cut: she stands still, no glide; a held key starts from rest.
- [ ] Ice (high snowfields): still the old glide, with and without ice boots.
- [ ] Mount and boat: unchanged (not routed through V2).
- [ ] Online: two pages, walking: peers see walk/run, position and facing; ping/netaudit tests green.
- [ ] Gamepad stick (half tilt = half speed) and touch stick.
- [ ] Camera angle/pitch/zoom identical to before; follow smooth at start/stop.
- [ ] No console errors; `?movementlab=1` only with that query.
