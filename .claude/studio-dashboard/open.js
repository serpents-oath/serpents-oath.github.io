#!/usr/bin/env node
'use strict';
/* One-command launch: start the dashboard if needed and open it in the default browser.
 *   node .claude/studio-dashboard/open.js            open unless a tab is already connected
 *   node .claude/studio-dashboard/open.js --new-tab  open another tab anyway
 *   node .claude/studio-dashboard/open.js --no-open  only start the server and print the URL */
const args = process.argv.slice(2);
require('./launcher.js')
  .ensureServer({ open: !args.includes('--no-open'), force: args.includes('--new-tab') })
  .then((r) => { if (!r) process.exitCode = 1; })
  .catch((e) => { console.error('Studio Dashboard: ' + e.message); process.exitCode = 1; });
