// BETA ONLINE: ANTICHEAT email (server/supabase/migrations/20261110160000_anticheat_ban_policy.sql). The database calls
// this when the anticheat responds to a flag (a ban, or an alert when `email_alerts` is on), and it sends one email to the
// GM addresses through Resend's HTTP API. Who may call it: only the database, which sends the shared secret in the header
// x-ac-secret (private.ac_notify, set with private.ac_set_notify(url, secret)). Two body shapes are accepted:
//   pg_net (private.ac_mail):            { type: 'ac_notice', notice: {...private.ac_notices row}, to: ['a@b.c', ...] }
//   a Database Webhook on ac_notices:    { type: 'INSERT', table: 'ac_notices', record: {...row with emails} }
// Secrets (Supabase dashboard > Edge Functions > Secrets), never in the game:
//   RESEND_API_KEY     the Resend API key (re_...)
//   AC_MAIL_FROM       the sender, e.g. "Serpent's Oath <anticheat@your-domain>" (a domain verified in Resend). Left out:
//                      Resend's test sender onboarding@resend.dev, which only delivers to the Resend account's own address.
//   AC_NOTIFY_SECRET   the shared secret (the same text as in private.ac_notify)
//   AC_MAIL_TO         optional, extra addresses (comma separated), added to the ones the database sends
// Deploy: supabase functions deploy ac-notify --no-verify-jwt   (the secret is checked here, see config.toml.snippet)

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const env = (k: string) => (globalThis as any).Deno?.env.get(k) ?? (globalThis as any).process?.env?.[k] ?? '';

// the offence kinds (private.anticheat_flags.kind), as people read them: [Hebrew, English]
export const OFFENCE: Record<string, [string, string]> = {
  item_unknown: ['חפץ שלא קיים במשחק', 'an item that does not exist in the game'],
  item_count: ['כמות חפצים בלתי אפשרית', 'an impossible item count'],
  item_rate: ['צבירת חפצים מהירה מדי', 'gaining items impossibly fast'],
  quest_item_excess: ['יותר מדי חפצי משימה', 'too many quest items'],
  kit_rate: ['צבירת נשק וציוד מהירה מדי', 'gaining weapons and gear impossibly fast'],
  equip_level: ['ציוד מעל הרמה', 'wearing gear above their level'],
  exp_blatant: ['ניסיון (EXP) מזויף', 'forged experience (EXP)'],
  drachma_held: ['דרכמות מזויפות', 'forged drachmas'],
  vacuum: ['משיכת כל המפלצות אליו (כמה שחקנים ראו)', 'pulling all the monsters to themselves (seen by several players)'],
  witness_vacuum: ['משיכת מפלצות (דיווח שחקן)', 'pulling monsters (a player\'s report)'],
  witness_vacuum_confirmed: ['משיכת מפלצות (אושר ע"י כמה שחקנים)', 'pulling monsters (confirmed by several players)'],
  exp_rate: ['קצב ניסיון (EXP) חריג', 'an abnormal experience (EXP) rate'],
  carry_level: ['נשק או ציוד מעל הרמה בתיק', 'a weapon or gear above their level in the satchel'],
  pos_jump: ['קפיצת מיקום בין שמירות', 'a position jump between saves'],
  pos_jump_many: ['הרבה קפיצות מיקום', 'many position jumps'],
  witness_speed: ['מהירות תנועה חריגה (דיווח שחקן)', 'abnormal movement speed (a player\'s report)'],
  witness_speed_confirmed: ['מהירות תנועה חריגה (אושר ע"י כמה שחקנים)', 'abnormal movement speed (confirmed by several players)'],
  client_integrity: ['קובצי משחק ששונו', 'modified game files'],
  client_devtools: ['כלי מפתחים פתוחים', 'developer tools open'],
  client_debugger: ['דיבאגר', 'a debugger'],
  client_other: ['דיווח של המשחק', 'a report from the game'],
};
export const offence = (k: string): [string, string] => OFFENCE[k] || ['פעילות חריגה', 'abnormal activity'];

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);
const EMAIL = /^[^@\s,<>]+@[^@\s,<>]+\.[^@\s,<>]+$/;
export function recipients(...lists: unknown[]): string[] {
  const out = new Set<string>();
  for (const l of lists) {
    const arr = Array.isArray(l) ? l : typeof l === 'string' ? l.split(',') : [];
    for (const x of arr) { const e = String(x || '').trim().toLowerCase(); if (EMAIL.test(e)) out.add(e); }
  }
  return [...out].slice(0, 20);
}

// a constant-time comparison (the secret is not leaked by how long a wrong one takes)
export function sameSecret(a: string, b: string): boolean {
  if (!a || !b) return false;
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

type Notice = { id?: number; at?: string; kind?: string; name?: string; offence?: string; severity?: string; source?: string;
  detail?: unknown; until?: string | null; account_id?: string; character_id?: string; broadcast?: boolean; gms_alerted?: number };

// the email itself (Hebrew first: Roy's language; English below)
export function buildEmail(n: Notice, to: string[], from: string) {
  const [he, en] = offence(String(n.offence || ''));
  const ban = n.kind === 'ban';
  const forever = !n.until || n.until === 'infinity';
  const name = String(n.name || '?');
  const subject = ban ? `[Serpent's Oath] Anticheat: ${name} banned (${en})` : `[Serpent's Oath] Anticheat alert: ${name} (${en})`;
  const heLine = ban
    ? `השחקן "${name}" ביצע עבירה "${he}" לפי החשדות, והורחק ${forever ? 'עד להודעה חדשה' : `עד ${n.until}`}.`
    : `התראה: "${name}" — ${he}. אין הרחקה (דיווח שחקנים או דיווח של המשחק עצמו).`;
  const enLine = ban
    ? `Player "${name}" committed the offence "${en}", according to the suspicions, and is banned ${forever ? 'until further notice' : `until ${n.until}`}.`
    : `Alert: "${name}" — ${en}. No ban (a players' report or the game's own report).`;
  const facts: [string, unknown][] = [['severity', n.severity], ['source', n.source], ['kind', n.offence], ['flag time', n.at],
    ['account', n.account_id], ['character', n.character_id], ['announced to all', ban ? (n.broadcast ? 'yes' : 'no') : 'no'],
    ['GMs alerted in game', n.gms_alerted ?? 0], ['detail', JSON.stringify(n.detail ?? {})]];
  const how = ban ? `להסרת ההרחקה / To lift it: /unban ${name}  (or SQL: select public.admin_anticheat_lift('${n.account_id}');)` : 'GM chat: /flags low';
  const text = `${heLine}\n${enLine}\n\n${facts.map(([k, v]) => `${k}: ${v ?? ''}`).join('\n')}\n\n${how}\n`;
  const html = `<div dir="rtl" style="font-family:sans-serif"><p><b>${esc(heLine)}</b></p></div>`
    + `<div dir="ltr" style="font-family:sans-serif"><p><b>${esc(enLine)}</b></p><table cellpadding="3">`
    + facts.map(([k, v]) => `<tr><td style="color:#666">${esc(k)}</td><td><code>${esc(v)}</code></td></tr>`).join('')
    + `</table><p>${esc(how)}</p></div>`;
  return { from, to, subject, text, html };
}

export async function handle(req: Request, { fetchImpl = fetch }: { fetchImpl?: typeof fetch } = {}): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'METHOD' }, 405);
  if (!sameSecret(req.headers.get('x-ac-secret') || '', env('AC_NOTIFY_SECRET'))) return json({ error: 'FORBIDDEN' }, 401);
  let body: any = null;
  try { body = await req.json(); } catch { /* */ }
  const n: Notice | null = body?.notice || body?.record || null;
  if (!n || typeof n !== 'object') return json({ error: 'BAD_REQUEST' }, 400);
  if (body?.record && (body.record.email === false)) return json({ sent: false, reason: 'not_for_mail' }); // (a webhook sees every row)
  const to = recipients(body?.to, body?.record?.emails, env('AC_MAIL_TO'));
  if (!to.length) return json({ sent: false, reason: 'no_recipients' });
  const key = env('RESEND_API_KEY');
  if (!key) return json({ error: 'NOT_CONFIGURED' }, 500);
  const mail = buildEmail(n, to, env('AC_MAIL_FROM') || "Serpent's Oath Anticheat <onboarding@resend.dev>");
  const r = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify(mail),
  });
  const t = await r.text();
  if (!r.ok) { console.error('resend', r.status, t.slice(0, 300)); return json({ sent: false, error: 'RESEND', status: r.status }, 502); }
  let id = null; try { id = JSON.parse(t)?.id ?? null; } catch { /* */ }
  return json({ sent: true, id, to: to.length });
}

(globalThis as any).Deno?.serve((req: Request) => handle(req).catch((e) => { console.error(e); return json({ error: 'UNEXPECTED' }, 500); }));
