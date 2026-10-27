// The realtime layer the social features use, in one place.
// AT MERGE with branch `realtime`: replace the line below with
//   export { rt } from '../realtime.js'; export { registerAction } from '../playermenu.js';
// and remove js/online/realtime_stub.js (only this line imports it).
export { rt, registerAction } from '../realtime_stub.js';
