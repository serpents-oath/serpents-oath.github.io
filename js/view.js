// The game camera's default yaw, and what is turned by it (docs/orientation.md).
// World axes: north is -z, east is +x. The follow camera stands at (sin yaw, cos yaw) from what it looks at, so at the
// default PI/4 it stands south-east of her and looks north-west (the diamond view, like MU Online). It is fixed: the player
// cannot turn it. The camera itself (js/main.js g.cam, the shaders' pixel grid, the master areas, ...) keeps its own
// PI/4; what takes the angle from here are the MAPS: the minimap and the world map are drawn turned by VIEW_YAW, so that
// map-up is the direction W walks (north-west in world axes), left/right/down follow, and true north points up-right.
export const VIEW_YAW = Math.PI / 4;
export const VIEW_C = Math.cos(VIEW_YAW), VIEW_S = Math.sin(VIEW_YAW);
// the ground offset (dx, dz) as the maps' screen offset: x right, y down (what canvas rotate(VIEW_YAW) does)
export const mapTurn = (dx, dz) => [dx * VIEW_C - dz * VIEW_S, dx * VIEW_S + dz * VIEW_C];
