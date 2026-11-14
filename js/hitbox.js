// Roy 13.11: "enlarge the monsters' HITBOX by 30%". The size a monster is struck at, by her: her blows' contact (melee arcs and
// sweeps, the great weapon's slam), her arrows and orbs, her skills' circles / cones / lines and the cursor's pick of a foe.
// Only HER hit tests read these; the monster's own body (e.radius: walking, crowding, collision, its own blows) is unchanged.
export const HITBOX_K = 1.3;
export const hitR = (e) => (e?.radius || .5) * HITBOX_K; // its hit radius in plan, m
export const hitH = (e) => (e?.T?.height || 1.8) * (e?.baseScale || 1) * HITBOX_K; // its hit height, m (a band from its feet up)
