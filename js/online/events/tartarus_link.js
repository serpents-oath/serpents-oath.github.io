// The one line that names the TARTARUS encounter's module (specialevents, Roy 19.11; registry.js uses it).
// The encounter is js/online/events/tartarus/index.js (startTartarus(ctx), cancelTartarus(ctx), tartarusStatus()). A literal
// import, so the release bundle (which resolves only literal imports) carries the module.
export const loadTartarus = () => import('./tartarus/index.js');
