// cores (Roy 29.10): what the game's modules expect of a page, for the chunk worker (chunkworker.js imports this first):
// render.js reads window.SO_LOOK and asks about the screen when it loads; in a worker there is no window, so it is the
// worker's own global (no screen, no storage: render.js already copes with those)
globalThis.window ??= globalThis;
