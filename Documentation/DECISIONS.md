# Decisions

Established decisions and why. Newest at the top. Add one when a choice would surprise a new developer.
Source in brackets; "inferred" = reasoning reconstructed from code, not stated.

| Date | Decision | Why / source |
|---|---|---|
| 2026-12-09 | One "Sign in / Register" (email first, then password or registration); no username sign-in (email only); the public name stays | Roy 09.12 [`launcher/app/lib/account.js` lookup, site `account.js`, `20270104100000_email_registered.sql`] |
| 2026-11-04 | Studio docs live in `Documentation/`; older docs (`ENGINE.md`, `DESIGN.md`, `PROGRESSION.md`, `docs/`) stay and are linked, not copied | Client charter §8.1/§3.1: one source of truth, small `CLAUDE.md` |
| 2026-11-02 | Facebook sign-in removed; Google + email only | Launcher v5 [`launcher/app/lib/account.js`, site v36 notes] |
| 2026-10 | ADMIN/GM roles only in the DB (`staff_role`, per character); game asks the server | [`js/online/staffrole.js`, `20261114120000_staff.sql`] |
| 2026-10 | Server is the authority for online play: rules in Postgres (RLS + SECURITY DEFINER RPCs), no own server code | Free-tier Supabase, no backend to host [`server/README.md`] |
| 2026-10 | Migrations are re-runnable and pasted by the client; we never write to the live DB | Client rule; `server/README.md` "Notes for later phases" |
| 2026-10 | One shared world: monsters, clock, weather are the same for everyone; one runner per shared monster | Roy 27-28.10 [`js/online/shared.js`, `authority.js`] |
| 2026-10 | Online code never changes campaign tables; online is a layer loaded only in online mode; campaign saves walled off | [`js/online/guard.js`, `jobs.js` header, spec 1.8] |
| 2026-10 | Launcher is its own Electron app; content updated per file from a signed manifest on GitHub Releases; tag = `v<round>` | ADR [`docs/launcher-architecture.md`] |
| 2026-10 | Windows download is a setup EXE (per-user, no admin) | Roy v31b [ADR] |
| 2026-10 | Release signing: Ed25519; private key outside the repo, public key committed | [ADR, `launcher/tools/release.mjs`] |
| 2026-10 | HERCULES: no kernel driver, never bans by itself; server checks decide | EAC assessed and rejected (no SDK) [`hercules/README.md`] |
| 2026-10 | No bundler in dev; esbuild only for release content; game has no npm dependencies (vendored three.js, supabase-js) | [ADR, `build-content.mjs`] |
| 2026-10 | Audio is synthesized at runtime (WebAudio), no sample files | [`js/audio.js`] |
| 2026-10 | Look: low-res render + outline/dither post, toon materials, fixed high three-quarter camera | [`DESIGN.md`] |
| standing | Layout never mirrored by language; only text RTL. No Hebrew filenames in zips | Client rule |
