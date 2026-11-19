// The one line that names the TARTARUS encounter's module (specialevents, Roy 19.11; registry.js uses it).
// The encounter is built apart from the special events' frame (js/online/events/tartarus/index.js: startTartarus(ctx),
// cancelTartarus(ctx)). While that folder is not in the game the path is put together at run time, so the page (and the
// release bundle, which resolves only literal imports) starts without it and the list window says "not installed in this
// build".
// WHEN THE TARTARUS MODULE IS MERGED: make this the literal import, so the release bundle carries the module:
//   export const loadTartarus = () => import('./tartarus/index.js');
const AT = './tartarus/';
export const loadTartarus = () => import(/* @vite-ignore */ AT + 'index.js');
