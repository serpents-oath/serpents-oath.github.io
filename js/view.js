// The game camera's default yaw, in one place (docs/orientation.md).
// World axes: north is -z (up on the maps), east is +x. The follow camera stands at (sin yaw, cos yaw) from what it
// looks at, so at yaw 0 it stands south of her and looks north: screen up = north, screen right = east. W/A/S/D then walk
// north/west/south/east, WA north-west, and the minimap and the world map (north up) are the screen as it is.
// Anything laid out "in screen terms" (the master areas and villages, the statue's facing, the pixel grid of the ground
// and water shaders) takes this angle instead of a number of its own.
export const VIEW_YAW = Math.PI / 4; // (Roy 08.11: the camera angle stays as it always was; the maps are what turn, orient45)
export const VIEW_C = Math.cos(VIEW_YAW), VIEW_S = Math.sin(VIEW_YAW);
// GLSL: the ground (x, z) turned into the screen's own pixel axes (right, toward the camera), and back
export const GLSL_SCREEN = (x, z) => `vec2(${VIEW_C.toFixed(5)} * ${x} - ${VIEW_S.toFixed(5)} * ${z}, ${VIEW_S.toFixed(5)} * ${x} + ${VIEW_C.toFixed(5)} * ${z})`;
export const GLSL_UNSCREEN = (u, v) => `vec2(${VIEW_C.toFixed(5)} * ${u} + ${VIEW_S.toFixed(5)} * ${v}, ${(-VIEW_S).toFixed(5)} * ${u} + ${VIEW_C.toFixed(5)} * ${v})`;
