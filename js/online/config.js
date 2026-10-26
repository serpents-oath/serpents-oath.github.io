// BETA ONLINE: where the online service is. The only file to edit when the Supabase project exists.
// (Placeholders such as 'YOUR-PROJECT-REF' make the client report NOT_CONFIGURED without sending anything.)
// Both values are public by design (they ship inside the game): the project URL and the anon / publishable key, from the
// dashboard's Project Settings > API (or "API Keys"). NEVER put the service_role / secret key or the database password here.
export const SUPABASE_URL = 'https://exyixhjorhrzunnrxqjs.supabase.co'; // Roy's project "serpents-oath" (Central EU, Frankfurt)
export const SUPABASE_KEY = 'sb_publishable_aR8BdNa0VGdx3DL6hlOKfA_kso_gZV_'; // the publishable key (sent as `apikey` only, never as a Bearer token)
// Supabase Auth signs in with an email address, so a username becomes <name>@<this domain> inside the game (never shown,
// never mailed: email confirmation is off). Changing it later locks out every account made before the change.
export const EMAIL_DOMAIN = 'players.serpents-oath.invalid';
