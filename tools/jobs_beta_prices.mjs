// BETA ONLINE JOBS, phase 9a (spec 17.4): the server's skill price table for the refund (private.job_skill_price in
// server/supabase/migrations/20261104130000_jobs_beta.sql), printed as SQL from the game's own numbers: every skill of the
// job tables (js/online/jobskills.js) that is in the campaign's SKILLS and cost drachmas at a temple (jobs.js paidPrice).
// The game's modules need a browser (render.js reads location), so this opens a blank page on a static server of the tree.
//   node tools/jobs_beta_prices.mjs [PORT]      (tests/jobs_beta.mjs checks the migration's table against the same numbers)
import { serve, browserUp, ROOT } from '../tests/jobs_testkit.mjs';

export async function priceRows(port = 9852) {
  const srv = await serve(ROOT, port), browser = await browserUp();
  try {
    const page = await browser.newPage();
    await page.goto(`http://localhost:${port}/tools/jobs_beta_prices.mjs`, { waitUntil: 'domcontentloaded' });
    return await page.evaluate(async () => {
      const { SKILLS } = await import('/js/weapons.js'), { JOB_SKILLS } = await import('/js/online/jobskills.js'), { paidPrice } = await import('/js/online/jobs.js');
      return Object.keys(JOB_SKILLS).filter((id) => SKILLS[id] && paidPrice(id) > 0).sort()
        .map((id) => ({ id, job: JOB_SKILLS[id].job, path: JOB_SKILLS[id].path || null, unlock: SKILLS[id].unlock || 1, price: paidPrice(id) }));
    });
  } finally { await browser.close(); srv.close(); }
}
export const priceSql = (rows) => rows.map((r) => `  ('${r.id}', '${r.job}', ${r.path ? `'${r.path}'` : 'null'}, ${r.unlock}, ${r.price})`).join(',\n');

if (import.meta.url === `file://${process.argv[1]}`) console.log(priceSql(await priceRows(+(process.argv[2] || 9852))));
