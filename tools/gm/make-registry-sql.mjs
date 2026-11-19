// The server's copy of the GM command registry (gm144, rebuilt in gm157): js/online/gmcmd/registry.js -> the block between
// "-- gm_registry:begin" and "-- gm_registry:end" of server/supabase/migrations/20261214100000_gm_commands.sql.
//   node tools/gm/make-registry-sql.mjs           rewrite the block in the migration
//   node tools/gm/make-registry-sql.mjs --check   exit 1 when the migration's block (or setup.sql's copy) is not what the registry makes
// setup.sql is rebuilt from the migrations by node server/supabase/make-setup.mjs; --check reads it too (its last block).
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMMANDS } from '../../js/online/gmcmd/registry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIG = path.join(ROOT, 'server/supabase/migrations/20261224100000_gm_admin_events.sql');
const SETUP = path.join(ROOT, 'server/supabase/setup.sql');
const BEGIN = '-- gm_registry:begin', END = '-- gm_registry:end';

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const arr = (a) => (a.length ? `array[${a.map(q).join(', ')}]::text[]` : `'{}'::text[]`);
const js = (o) => (o ? `${q(JSON.stringify({ en: o.en, he: o.he, es: o.es }))}::jsonb` : 'null');

export function registryBlock(list = COMMANDS) {
  const rows = list.map((c) => `  (${[q(c.name), arr(c.aliases), c.aliasOf ? q(c.aliasOf) : 'null', q(c.cat), c.min, q(c.disp), q(c.avail), q(c.env), q(c.handler), q(c.usage),
    arr(c.ex), js(c.sum), js(c.why), js(c.warn), c.confirm, c.cd, c.target, q(c.audit), c.sort].join(', ')})`);
  return [
    BEGIN,
    'insert into private.gm_commands (name, aliases, alias_of, category, min_role, disposition, availability, environment, handler, usage, examples, summary, why, warn,',
    '    needs_confirm, cooldown_s, requires_target, audit_level, sort) values',
    rows.join(',\n'),
    'on conflict (name) do update set aliases = excluded.aliases, alias_of = excluded.alias_of, category = excluded.category, min_role = excluded.min_role,',
    '  disposition = excluded.disposition, availability = excluded.availability, environment = excluded.environment, handler = excluded.handler, usage = excluded.usage,',
    '  examples = excluded.examples, summary = excluded.summary, why = excluded.why, warn = excluded.warn, needs_confirm = excluded.needs_confirm,',
    '  cooldown_s = excluded.cooldown_s, requires_target = excluded.requires_target, audit_level = excluded.audit_level, sort = excluded.sort, updated_at = now();',
    `delete from private.gm_commands where name not in (${list.map((c) => q(c.name)).join(', ')});`,
    END,
  ].join('\n');
}
// (the LAST block of a file: setup.sql holds the older migration's block first and this one's after it)
const blockOf = (text) => { const a = text.lastIndexOf(BEGIN), b = text.lastIndexOf(END); return a < 0 || b < a ? null : text.slice(a, b + END.length); };

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const want = registryBlock(), mig = readFileSync(MIG, 'utf8');
  if (process.argv.includes('--check')) {
    let bad = 0;
    for (const [f, text] of [[MIG, mig], [SETUP, readFileSync(SETUP, 'utf8')]]) {
      const have = blockOf(text);
      if (have !== want) { bad++; console.error(`stale: ${path.relative(ROOT, f)} (${have == null ? 'no block' : 'differs'})`); }
    }
    if (bad) process.exit(1);
    console.log(`gm registry: ${COMMANDS.length} commands, the SQL agrees`);
  } else {
    const have = blockOf(mig); if (have == null) { console.error('no gm_registry block in ' + MIG); process.exit(1); }
    writeFileSync(MIG, mig.replace(have, want));
    console.log(`written: ${path.relative(ROOT, MIG)} (${COMMANDS.length} commands); then: node server/supabase/make-setup.mjs`);
  }
}
