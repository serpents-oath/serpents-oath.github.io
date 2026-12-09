# Change ledger

Durable record of intentional changes. One entry per piece of work (newest at the top): date, branch/commit,
what changed, why, verification. Keep entries to a few lines; details belong in commits and system docs.

## 2026-12-09 — Divine Paths v4: the weak reads fixed (review 09.12; branch `skillanim`, not merged; CAMPAIGN ONLY)
- **Asked:** light skills nearly invisible on noon sand (CP-008, 018, 047, 050, 051, 053), wind small buffs faint (CP-040, 012),
  CP-045's halo too small, CP-013's ring pink, CP-022's sheet showing CP-021's scorch (capture order only); check at dusk.
- **Done (visuals only, `js/divine/flames.js`, `js/divine/vfxshapes.js`):** see `CAMPAIGN_SKILLS.md` section 12 (v4). Nothing
  under `js/skillsv4/`, no number, timing, pose, UI, text, sound or online change; CP-021 untouched.
- **Verification / cost / pictures:** in the commit message (tests on the final commit; sheets in `shots-0712/anim/all/`).

## 2026-12-09 — Divine Paths v3: every campaign skill as the 06.12 picture drawn in its element's real matter (Roy 08.12; branch `skillanim`, not merged; CAMPAIGN ONLY)
- **Asked (Roy 08.12, on The Last Fire v2):** "it looks good, run on all the skills, this is exactly the style we want." The other
  59 skills (31 shapes): the 06.12 composition (git `e734d1f6`: forms, radii / reach, timing), every form drawn as real matter of the
  skill's element; first-tier skills stay small; CP-021 untouched.
- **Done (visuals only):** `js/divine/flames.js`: the one instanced draw now carries a kind per sheet (`EL_KIND`: fire, water,
  wind, lightning, earth dust, light, shadow, pale dust; fire's code unchanged); the vortex and scorch ground pieces take the element
  (`uEl`: wet ground and ripples, scoured dust, cracked earth, seared gold, burn with blue cracks, ink pool with violet veins); ground
  pool 8 -> 12. `js/divine/vfxshapes.js`: all 31 shapes rewritten on a shared vocabulary (tongue, mote, spark, smoke, shock, pillar,
  rock, scar, cut, bolt; streams for what stands); the rule form for form and the vocabulary per element are in its header.
  `Documentation/CAMPAIGN_SKILLS.md` section 12 (v3).
- **Unchanged:** every number and timing; no file under `js/skillsv4/`; CP-021's section byte-identical; online untouched.
- **Verification:** `tests/divine_vfx.mjs` 9 / 0 (heaviest CP-021 idle 53 peak 62, +9; most pieces CP-033 31 of 67);
  `tests/divine_paths.mjs` 60 / 0; `CHECK=1 tests/camp_ttk2.mjs` 197 / 0 (online hash 1433092162 = master).
- **Cost (capture, 4 foes, high tier; the figure includes damage numbers and hit flashes):** cast peak adds CP-021 +23, CP-052 +23,
  CP-059 +21, CP-048 +19, CP-011 +18, CP-014 +16; the whole view's highest 64 draws. Nothing allocated per frame.
- **Pictures:** `shots-0712/anim/all/all-<element>.png` (8 sheets, 3 moments per skill at the default zoom),
  `gif-cp014-water.gif`, `gif-cp059-dark.gif`, `gif-cp043-lightning.gif`.
## 2026-12-09 — Launcher 1.8.0: the window is 16:9; the new logo checked through the whole install (Roy 09.12; branch `launcherwide`)
- **Asked (Roy 09.12):** the launcher wider rather than squarish; and make sure the install screen (the logo with the progress bar)
  really shows the NEW logo.
- **Done:** `launcher/app/lib/winshape.js` ASPECT 3:2 -> 16:9, every behaviour kept (first size a quarter of the work area, smallest
  size, live resize ratio, own "maximize" to the largest 16:9, restore, snap put back). Smallest size 1209x680: the same 680 px
  height (the sweep shows the height is now the limit: at 1180x664 the Spanish HERCULES dialog no longer fits). No CSS change
  was needed: the page is fluid and every screen fits at 1209x680, 1920x1080 and 2474x1392 (ultrawide zoom) in he/en/es.
  Tests that pinned 3:2 updated (winshape, minsize; its "teeth" now the HERCULES dialog), launch162 version pin.
- **Home screen (Roy 09.12, comments on the 16:9 screenshot), `ui/launcher.css` + `ui/index.html` only, no JS:** the Updates column
  starts level with the clip (title and version stay put; bottoms still level); darker veil over the landscape, title bar and
  panels; the status line moved to the footer beside "Update automatically" (same texts and tone dot; a job's steps, bar, numbers
  and buttons stay above CAMPAIGN on a plate shown only when there is something); LEARN MORE moved to the title bar as a
  tab-brown pill; CAMPAIGN / ONLINE float (no plate or outline, gold bevel and deep shadow). `test/ui-sweep.mjs` checks
  `#status-text` instead of `#status`. Sweep 0 problems at 1209x680 / 1920x1080 / 2474x1392 in he/en/es.
- **Logo:** committed SplashWin.dll embeds exactly the new splash/logotype.png pixels (gen-assets BGRA found at offset 75104;
  the old logotype's bytes are not in it); the 25.11 setup (1.7.9) carries that same DLL (sha256 5328...b139) and its setup,
  uninstaller and launcher exe icons are byte-identical to the new icon.ico entries; make-brand.py regenerates every rendition
  byte-identical to the committed files. Still old: the uninstaller's header bitmap (exe-build/assets/header.bmp, outside the
  repo, the pixel snake coin): question for Roy.
- **Not done:** the Windows build: the exe-build folder (Electron zip, resedit, patch_exe.js) is not on this machine.
  Not run on real Windows.
## 2026-12-09 — One "Sign in / Register": the email first; no username sign-in (Roy 09.12; branch `signin`, site branch `site-signin`)
- **Asked (Roy 09.12):** "No need for both REGISTER and SIGN IN ... you just enter the email; if the system recognizes it, the password;
  if not, our registration ... there is really no need for usernames, the email alone is enough."
- **Done:** launcher (`lib/account.js` `lookup()`, `lib/auth.js` `emailRegistered`, `main.js` IPC `lookup`, `ui/account.js`, `ui/rules.js`
  `signInProblems` email only, `ui/i18n.js` he/en/es): step 1 the email (+ Google), step 2a the password (forgot / remember me / the code
  page for unconfirmed addresses as before), step 2b the registration form unchanged with the address filled in. `login_email` is no
  longer called; the public name (profiles.username, "Change name") is unchanged. Server: `20270104100000_email_registered.sql`
  (`public.email_registered(p_email) -> boolean`, anon, SECURITY DEFINER, rate limited per IP and globally via `private.rl_take`); added
  to the anon keep list of `20261211130000_security_hardening.sql`; `setup.sql` regenerated. Not known (older DB, RATE_LIMITED, network):
  the password step with "New here? Create an account". Website: the same flow in `account.js` / `account-i18n.js` / `account-rules.js`,
  the nav says "Sign in / Register".
- **Verification:** `tests/email_registered_sql.mjs`, `tests/security_sql.mjs`, `tests/auto_username_sql.mjs` (local Postgres); launcher
  `account`, `signin-ui`, `name-ui`, `minsize` suites; site `tests/forum_browser.mjs`. Electron e2e not run (no Electron here); not run
  against the live DB.

## 2026-12-07 — The skill emblems, v3: the sword only up / down / left / right, or no sword at all (Roy 07.12; branch `skillicons`; CAMPAIGN ONLY)
- **Asked (Roy 07.12):** "All these unclear angles with the sword are just embarrassing. The sword has to be either pointing up, or down,
  or to one of the sides. And you can also give up the sword if there is enough content in the skill's icon."
- **Done:** `js/divine/art_svg.js`: 38 pictures keep the sword, each on a clean axis (dashes level, point right, the blade as the core
  of its streak; raise-to-sky skills point up; plunges and pins point down; two cuts and one lunge point left); 22 have NO sword and the
  skill's content is the hero (`fuse0`, `iconZ`): the shields (Hearthguard, Sentinel's Lesson, Gaia's Bastion, Aegis of Dawn, Night's
  Aegis), the wave, the two crests, the flood spiral, the cyclone, the storm cage, the mirror, the knot, the prism, the phalanx, the
  spikes, the dome, the pool, the three flame cones, the flame whirl, the wind and obsidian crescents, the sun's crown. Redrawn as weak:
  Votive Echo (a level blade and two echoes), Thanatos' Point (winged, point down), Zephyr Blink, Kampe's Sting, Ashen Vortex and
  Hestia's Mantle (real flame tongues, no ribbons). Temples / horizons back in several. `js/divine/icons.js` regenerated (202,829 bytes);
  `art_svg.js` 101 KB. No game code touched.
- **Verification:** `tests/divine_paths.mjs` 60/0, `tests/hideui.mjs` 32/0, `tests/hudbar.mjs` 26/1 (save/load, as on master). By eye:
  `card-art/icons/sheet-60-v3.png` (every sword checked against the four axes), `hud-bar-v3.png`, `shots-0712/cards/icons-v3-in-card-1.png`, `-2.png`.

## 2026-12-07 — The skill emblems recomposed: the sword and its element as ONE piece (Roy 07.12; branch `skillicons`; CAMPAIGN ONLY)
- **Asked (Roy 07.12):** "All the skill icons look excellent graphically. But the arrangement of the icon is wrong design-wise in about
  90% of them ... the graphics of the animation must be combined with the sword itself, really as one solid piece. Not the sword at the
  side shooting stripes."
- **Done:** all 60 pictures of `js/divine/art_svg.js` redrawn on new parts drawn in the sword's own frame (`fuse`, `aura`, `flames`,
  `licks`, `hoop`, `helix`, `swoosh`, `zap`): a big sword (blade 30% wider) on a line through the middle, the element as its body: a dash
  is the blade as the comet's core, a cut is a crescent whose flat end IS the blade, a thrust is a coil up the blade leaving the point as
  a lance, a guard is the blade across / before the shield, a vortex winds round the blade (far half behind, near half in front), a
  bolt runs down the steel, a field is the blade plunged in with the element round it. Skies, palettes, outline unchanged. The four
  weak ones redrawn (Houndbreaker: one heavy crescent and the burst at the point; Threefold Roar: three cones off one edge; Stormheart:
  the white heart in the blade; Thunderstep: the sword as the bolt's head). `js/divine/icons.js` regenerated from the same drawings
  (`tools/divine_icons_svg.mjs`; 213,297 bytes, was 220,745); `art_svg.js` 85 KB (was 110 KB). No game code touched.
- **Verification:** `tests/hideui.mjs` 32/0; `tests/hudbar.mjs` 25/2 (the two save/load checks, as on master); `tests/divine_paths.mjs`
  59/1 or 58/2 on this machine under load: the timing checks "the sounds" (2 of 3 flip sounds counted) and once "the next missed gate
  follows" (6 s wait ran out); the same 59/1 with the v1 pictures put back in this worktree, so not from the drawings (master ran 60/0
  between). Drawing cost measured (canvas, 560 px): all 60 v2 406 ms, v1 559 ms. By eye: `card-art/icons/sheet-60-v2.png`,
  `compare-v1-v2.png`, `hud-bar-v2.png`, `shots-0712/cards/icons-v2-in-card-1.png`, `-2.png`.

## 2026-12-07 — Divine Paths: The Last Fire v2: the 06.12 picture, form for form, drawn as fire (Roy 07.12; branch `skillanim`, not merged; CAMPAIGN ONLY)
- **Asked (Roy 07.12, on the first showpiece below):** "We need a combination of the first exaggerated version and the new one. It
  has to LOOK LIKE the exaggerated version, with the GRAPHICS of the new one. The exaggerated one is very drawn (cartoon-like), that
  is its problem." CP-021 only, again.
- **Found:** the 06.12 strip he means was shot right after Floodborn Mercy (CP-014, a 4 s water spiral), so its teal spiral and outer
  rings were that skill's, still running; the columns, the ring of flames, the sun, the ground ring and star and the scars were The
  Last Fire's. The picture he chose is the two together, so all of it is The Last Fire's own now.
- **Done (visuals only; the mapping, form by form, is in the header of the section in `vfxshapes.js`):** the spiral swirl -> a
  vortex of fire 7.2 m wide turning at the same speed (new ground piece in `flames.js`: three arms of fire torn by flowing noise,
  heat rings on its rim) with flames riding its arms and white-hot streaks of air; the ring of flames round her -> real flames at
  the same radius, growing to the blow; the columns -> pillars of flame (bright core, tall tongues, embers shot up) on her and on
  each foe struck; the shock rings and the dome's flash -> rings of heat with a front of low flames, a wall of flame, a flash on the
  ground; the sun disc -> a burning sun; the widening ground ring and the turning star -> a ring of heat with low flames widening
  as it did, rays of light running out along the ground; the scars with a crack star -> burnt cracked ground whose cracks glow and
  cool, reheated by every tick (second new ground piece in `flames.js`). The first showpiece's field of fire for 8 s (the ring of
  tall flames on the reach, the standing spiral) is gone: after the blow it is calm, as 06.12 was. The leap is kept.
- **Unchanged:** every number and timing; `CHECK=1 tests/camp_ttk2.mjs` 197 / 0 (online hash 1433092162); online: no file changed.
- **Cost (measured as below: a fight with 4 foes, high tier):** the cast's own draws at its peak: +13 over the idle 44 (5 beams,
  4 ground pieces, 2 walls, 1 flame draw, 1 particle draw); `tests/divine_vfx.mjs` 9 / 0. The ground pieces are a pool of 8 (one draw
  each while alive, one program, linked at install); the vortex is one large translucent piece for under a second. Nothing
  allocated per frame. Fewer flames than the first showpiece (no 8 s field of fire).
- **Pictures:** `shots-0712/anim/one-cp021-v2-strip.png`, `-v2-strip-dusk.png`, `one-cp021-v2.gif`, `one-cp021-v2-compare.png`.

## 2026-12-07 — Divine Paths: The Last Fire (CP-021) as the showpiece of the big, real-looking cast (Roy 07.12; branch `skillanim`, not merged; CAMPAIGN ONLY)
- **Asked (Roy 07.12, on the first strips):** "The way the ULTIMATE looks in the campaign in your example [the 06.12 version: a spiral
  of fire the size of the field, columns, a ring of flames], it has to look like that, only the graphics need to look more real. In
  terms of exaggeration in the animation, that is the direction." Then: "Let's first do the animation for one specific skill, get
  aligned on how we want it, and then you run on all the rest." So ONE skill only: CP-021 The Last Fire. The other 59 are unchanged.
- **Done (visuals only):**
  - `js/divine/flames.js` (new): fire as fire. One instanced draw of flame tongues (an upright sheet per flame: a teardrop torn by
    noise scrolling up it, white / yellow at its foot and heart, orange body, dark red edge; it grows, wavers, leans the way it is
    blown, thins as it dies; its body partly covers, so it reads on pale sand at noon). GPU-animated from a ring buffer of 1536
    written in place; the program is linked at install; hidden while no flame lives. The campaign's own: online's `glow.js` is only
    imported, as before.
  - `js/divine/vfxshapes.js` (`lastFireRise`, `lastFireTick`, `lastFireStep`): the build-up (fire lit over the field in a closing
    spiral, rings and a wall of flame closing on her, embers drawn up to the blade, the blade burning), the blow (a pillar of fire
    from the ground to the sky, two walls of flame to the full 10 m reach, a whirl of three arms of flame, a front of flames over
    the whole field, sparks that land), the dominion for the skill's own 8 s riding her (a ring of flames standing on the reach,
    a three-armed spiral of fire turning, a column round her, the sun burning over her with rays, embers, smoke, the ground
    charring), every tick a wall + a front + four pillars of fire from the sky on the foes struck, the last tick the largest, then
    fires dying down on scorched ground. The flat pieces this skill still used (the stepped scorch disc and crack star, the
    crescents) are gone from it.
  - `js/divine/choreo.js` (`lastfire` rows, CP-021 only) and `vfxshapes.js` `LEAP`: a crouch, a LEAP with the blade going up (1.5 m,
    `Player.fxLift`, the visual hop the combo finisher uses: no gameplay position), held at the top, the blade brought down ON the
    blow's tick as she lands, held in the ground, then up.
  - `js/divine/glowfx.js`: `raw` / `tones` (the emitter and the tones for a stream that emits every frame), `tongue` / `spark` / `puff`.
- **Unchanged:** every number and timing of the skill (6 ticks over 8 s, range 10, the first blow at cast share .5, the same shake
  / slow-motion / hit-stop calls as before on the first tick); `CHECK=1 tests/camp_ttk2.mjs` 197 / 0, online hash 1433092162. Online:
  no file of it is changed.
- **Cost (measured, a fight with 4 foes, high tier, the default camera):** the cast's own draws at its peak: +10 (5 beams, 3 walls,
  1 flame draw, 1 particle draw) over the idle 44 (`tests/divine_vfx.mjs`: +9, the heaviest cast); the rest of `info.render.calls` in that frame is the engine's damage numbers
  (one sprite each, as on master). Flames alive at once, by the emission rates: about 410 of 1536 in the dominion, up to about 900 on the first and last tick; glow particles
  stay inside glow.js's 3072. Nothing allocated per frame (one record and one updater per stream, reused); no full-screen pass.
  Overdraw is the cost to watch on a GPU-bound view: the flames cover the field for 8 s; the low graphics tier halves every count.
- **Pictures:** `shots-0712/anim/one-cp021-strip.png` (noon), `one-cp021-strip-dusk.png`, `one-cp021.gif`, `one-cp021-compare.png`.

## 2026-12-07 — Divine Paths: a cast drawn like an ONLINE skill (Roy 07.12; branch `skillanim`, not merged; CAMPAIGN ONLY)
- **Asked (Roy 07.12):** "The skills don't look, in animation, like the ONLINE ones. The animation needs to be more realistic; you
  already managed this in the past."
- **Found (frame strips, same camera and foes, `shots-0712/anim/anim-*.png`: online / campaign before / campaign after):** online has
  the glow machinery of `js/skillsv4/glow.js` (a crescent that sweeps with the swing, a beam, a ring wall, physical particles in one
  draw, a lamp), no 2D layer on a cast, and a stroke sized to the blow; the campaign drew flat stepped shapes that grow in place under
  the fx2d rune ring and pixel stars, and played one pose once per cast whatever the skill did (a buff: none).
- **Done:** `js/divine/glowfx.js` (new): the pooled way of CALLING glow.js (6 crescents + 6 beams + 4 walls made once from
  `glowSamples`, its shared particle draw through one scratch record, its lamp pool, a particle ribbon on the blade's real edge).
  `js/divine/choreo.js` (new): a pose sequence per shape over the cast's own time, laid on the engine's pose from the cast's tick
  (strokes on the blows' ticks; backhand and rising cuts are poses run backwards; a buff's pose on her upper body while she walks).
  `js/divine/vfxshapes.js`: all 31 shapes redrawn on those, recoloured per element, thicker per tier, ultimates larger.
  `js/divine/vfx.js`: 9 flat kinds and their helpers removed (125 -> 51 pooled pieces; scorch / cracks / pool / rock / shards / bolt
  kept). `js/divine/runtime.js`: the per-frame hook (pose + blade light), the dash's wake, the buff's pose, glow install + warm,
  `GL.clear` with `clearAll`, no fx2d cast layer or hit star for a CP cast / blow (this page only). Mapping per shape:
  `CAMPAIGN_SKILLS.md` section 11.
- **Removed from 06.12's look:** the closing rune rings and turning ground stars of the gather, flat wave / shock rings, the fan under
  a cut, flat stepped crescents, spiral arms, columns, octahedron lances and panes, camera-facing stars and rings, box speed lines,
  half-sphere domes, the engine's ribbon mesh on a cast (`g.cfx.trail`, 6 draws), and on a CP cast the fx2d rune ring / motifs / star.
- **Not changed:** damage, hit moments, ranges, hitboxes, cooldowns, stamina, targeting, durations, cast lengths (the engine's
  `skillT` / `skillDur` are read, never written); `models.js` (poses), `skills.js`, `entities.js`, `fx2d.js`; everything online
  (`git diff 876c6c5f --stat`: only `js/divine/*`, two tests, two docs).
- **Cost (world view `renderer.info.render.calls` via `renderHooks.post`, high tier):** `tests/divine_vfx.mjs`, one foe, scene at
  rest 46-52: a cast adds +1..+9 at its peak (was +2..+13): 3 casts +1, 13 +2, 12 +3, 14 +4, 6 +5, 7 +6, 3 +7, 1 +8, 1 +9; heaviest
  CP-011 (triple) 46 -> 55. Four foes struck, scene at rest 42-46, master -> now (both include the engine's damage-number sprites):
  CP-001 +42 -> +8, CP-003 +18 -> +14, CP-023 +20 -> +16, CP-011 +20 -> +15, CP-006 +10 -> +6, CP-024 +12 -> +7, CP-033 +18 -> +12,
  CP-014 +20 -> +14, CP-043 +21 -> +18, CP-021 +20 -> +17, CP-059 +20 -> +15, CP-002 +2 -> +2. A cast's own draws: 1 (the
  particle draw, whatever the count) + 1 per live glow piece (1-3) + the ground pieces' batched run. Pools: 67 pieces made at
  install, most alive at once 31 (CP-033). Programs: the four glow programs are linked at install (program count at rest 104 -> 108);
  casting arc / beam / wall / ultimates compiled none of them (the first blow of a session still links the engine's own `fxrun`
  programs, as on master). Per frame: no allocation in `choreo.js`, `glowfx.js` step / blade, `vfxshapes.js` frame / wake.
  Frame times not measured (headless software GL here); not measured at 3440x1440 4x MSAA: the glow pieces are premultiplied
  translucent quads sized to the stroke, an ultimate's wall the largest.
- **Verified (one headless Chromium, each under `flock /tmp/chrome.lock`):** `CHECK=1 tests/camp_ttk2.mjs` 197 / 0 (online hash
  1433092162 = master), `tests/divine_paths.mjs` 60 / 0, `tests/divine_vfx.mjs` 9 / 0 (expectations follow the pools: cap 67;
  new: every cast poses her body), `tests/knockback.mjs` 82 / 0, `tests/gpuq.mjs` 31 / 0, `tests/motion_even.mjs` 46 / 0,
  `tests/hideui.mjs` 32 / 0, online `tests/skills_wa.mjs war cast` (6 warrior skills) 8 / 0. By eye: the nine strips.
- **Weaker than online, honestly:** on pale sand the amber / warm-white strokes have less contrast than online's on grass; the lamp is
  held at .28 of online strength (it whited the view out); the slam and the ultimates are quieter than the tier-5 online ones
  they are compared with; prism's lances and the wings are faint; the blade's ribbon leaves a short remnant where the stroke ended.
  Not seen on Roy's PC or a phone.
## 2026-12-06 — The campaign skills' pictures: 60 hand-drawn emblems, on the card and as the icons (Roy 06.12; branch `skillicons`; CAMPAIGN ONLY)
- **Asked (Roy 06.12):** "just make a beautiful icon for the skill ... it doesn't have to show Val at all, it can be only the skill itself,
  it just has to be an impressive picture." After the first two: "It looks excellent ... keep them inside, so the picture makes sense ...
  continue like this on everything ... make sure the icons of the skills that are actually in the campaign also reach this level ... I
  wouldn't make them different ... slightly more in the game's design language."
- **Done:** `js/divine/art_svg.js` (new): a small library of drawn parts (banded 16-bit skies per element, pixel stars, constellations,
  the xiphos sword, bolts, flame tongues, comet trails, crescents, shields with a Greek key, vortices, wings, laurel, crags, columns ...)
  and one composition per skill, CP-001..CP-060, each its own motif after the skill's text, the three ultimates brighter. Vector,
  static, no animation. `js/divine/draft.js`: the draft card's round window shows the skill's drawing as one SVG `<image>` (first choice;
  `CP_ART` and the icon-on-a-sky stay as fallbacks). `tools/divine_icons_svg.mjs` (new) renders the middle of each drawing at 48 px and
  writes `js/divine/icons.js` (doubled to 96 px, WebP q 86, the game's 48 px icon convention): so the HUD bar, the Divine Paths (K)
  window, the collection, the notices show THE SAME picture, as a ready bitmap, through the code paths they already had (no change in
  `runtime.js`, `ui.js`, `style.css`). `tools/divine_icons.py` is marked superseded (the old pixel icons stay in `assets/skills/divine/`).
- **Not changed:** online skills and their icons; the card's frame, texts, animation and sounds; the skills themselves; `art.js`.
- **Size:** `art_svg.js` 110 KB of source (parts about 21 KB, about 1.5 KB a skill); `icons.js` 221 KB (was 196 KB). About +134 KB unminified.
  A drawing's SVG text is built on first use and kept (about 18 KB each, only for the cards shown).
- **Performance:** nothing per frame. The HUD draws the same kind of 96 px WebP background as before (draw calls and DOM unchanged); a
  card's picture is one image element in its SVG, painted with the card. Frame times not measured.
- **Verification:** `tests/divine_paths.mjs` 60/0, `tests/hideui.mjs` 32/0, `tests/hudbar.mjs` 25/2 (the two save/load checks, as on master). By eye: `card-art/icons/sheet-60.png`, the
  in-card shots at 1080p and 720p, `hud-bar.png`, `k-window.png`. Not tested: Roy's PC, a phone, the release bundle.
## 2026-12-06 — Divine Paths: the look of a cast (Roy 06.12; branch `skillvfx`, not merged; CAMPAIGN ONLY)
- **Asked (Roy 06.12):** "If you have a way to improve a bit how the skills actually look, really the animation, do that too. Everything
  that happens here has to be at a high level."
- **Done:** `js/divine/vfx.js` rewritten as a pooled piece engine (14 kinds of geometry, 125 pieces made once, one updater, one
  generic animation record per piece); `js/divine/vfxshapes.js` (new): a recipe for each of the 31 shapes in three beats
  (anticipation at her feet and on the blade, release with a bright core / element body / soft outer ring / thrown particles,
  aftermath on the ground: scorch, pool, crack, swirl, brand, star, wisps by element), dashes with speed lines and a wake, one
  blade trail per cast (`g.cfx.trail`; `?cptrail=0` off), ultimates with a longer build-up, the game's own shake / hit-stop /
  slow motion on their first and last tick and a longer afterglow. `js/divine/runtime.js`: the old effect calls replaced by the
  recipes' at the same moments; `warmFx` at install. Details: `CAMPAIGN_SKILLS.md` section 10.
- **Not changed:** damage, hit times, ranges, hitboxes, cooldowns, stamina, targeting, Val's poses (`models.js`), the 2D rune layer
  (`fx2d.js`), anything online. `tests/divine_paths.mjs`: one expectation follows the pool's cap (36 -> 125).
- **Cost (measured; `tests/divine_vfx.mjs`, the world view's `renderer.info.render.calls` through `renderHooks.post`, high tier,
  one foe, scene at rest 45-52 draws):** a cast adds at its peak +2..+4 (buffs, no blade trail), +7..+13 (the rest; of these
  ~6 are the engine's weapon trail, 1-3 the pooled pieces: one `fxrun.js` run per render-order band); master on the same stage:
  +0..+6 (a subset of 10). With `?cptrail=0`: +2..+8. Heaviest of the 60: CP-023 (arc), 46 at rest, 59 at its peak (+13); 27 of the 60 add 8, 14 add 9. Most pieces alive at once: 41 of 125 (CP-034).
  First cast of a session: was +23 / +30 for a frame (each geometry drawn alone until `fxrun.js` had it in its atlas); with the
  warm-up +7 / +9. No allocation per frame (the updater works on numbers of preallocated records); per cast no mesh, geometry or material, only a few short-lived literal arrays in the recipes' loops; no new shader program
  (`pxfx1`), no texture. Not measured: frame time on a real GPU (headless software GL here), the busiest campaign fight (~85
  draws at rest: a +13 cast would read 98).
- **Verified:** `tests/divine_vfx.mjs` (new) 8 / 0 (60 casts: no page error, live pieces back to 0 after each, made 125 of 125, peak <= 100, no cast over +20); `divine_paths` 60 / 0, `knockback` 82 / 0, `gpuq` 31 / 0, `motion_even` 46 / 0, `CHECK=1 camp_ttk2` 197 / 0 (online hash 1433092162 = master). Not run: `hitreact` (it needs a static server on its port, which this session was not allowed to start). Pictures: `/mnt/project-files/serpents-oath/shots-0612/vfx/vfx-<shape>-before.png` / `-after.png`
  (36 pairs, three frames each: anticipation, release, aftermath; 960x600, high tier, sand at noon).
- **Open for Roy:** the blade trail's cost (keep / `cptrail=0` as the default); slow motion on the three ultimates (taste); no new
  pose for Val and no scene light flash (not done).

## 2026-12-06 — Campaign boss HP re-fitted after the faster, cheaper skills (Roy 06.12; branch `bosshp`; CAMPAIGN ONLY)
- **Asked (Roy 06.12):** after the skills became 30% cheaper and faster (2eb588e4) boss fights ran ~30% shorter; raise campaign boss HP so the
  lengths return to what they were.
- **Done:** `js/campttk.js BOSS_K` only, set to the kFor values `tests/camp_ttk2.mjs` prints (kampe 5.62 -> 7.89, isleEcho 7.08 -> 10.71,
  c5 6.41 -> 9.74 ... c20 14.51 -> 21.08, x1.40-1.75; full list in `Documentation/CAMPAIGN_SKILLS.md` section 9).
- **Not changed:** the test (model inputs, floors, targets), regular monsters, skills, stamina, anything online.
- **Verified:** `CHECK=1 tests/camp_ttk2.mjs` 197 pass / 0 fail (was 182 / 15), online hash 1433092162 = master; `camp_stamina` 49/0,
  `divine_paths` 59/0, `difficulty` 38/1 (D19, failing before this change: HERO damage taken differs, boss HP equal).

## 2026-12-06 — Skill-pick cards: a real turn, and the window's own sounds (Roy 06.12; branch `cards`; CAMPAIGN ONLY)
- **Asked (Roy 06.12):** "Did we give the card a proper animation, that it turns? You can also add a sound when they appear and a sound when
  they turn, a selection sound and so on. Be creative, this part must be really captivating. All the sounds should make you want more."
- **Done:** `js/divine/cards.js`: the turn winds back, lifts, overshoots and settles (0.74 s, 380 ms apart; was a plain 0.56 s half turn); a
  flash behind the card and a glint across its face as it lands; an ULTIMATE turns slower and higher (1.1 s) with a gold flash and rays;
  on confirm the marked card rises, the other two fall away and the window fades (0.47 s, then the pick resolves; before: at once).
  `js/divine/cardsfx.js` (new): eight synthesized sounds on the game's sfx bus (`dp_open`, `dp_deal`, `dp_flip`, `dp_ult`, `dp_hover`,
  `dp_mark`, `dp_confirm`, `dp_leave`; see CAMPAIGN_SKILLS.md section 8); `js/divine/draft.js` calls them (the window's old `inv_open`
  is replaced by `dp_open`). The Settings' sound-effects volume and mute apply. Transform / opacity only, no per-frame JS, no audio
  files; `prefers-reduced-motion`: no turn, no flash, no leaving (the open / hover / mark / confirm sounds stay).
- **Not changed:** the card's look and content, keys, the mandatory pick, what a pick does.
- **Verification:** `tests/divine_paths.mjs` 60 / 0 (one new check: the open, three deals, three turns, two marks, the confirm and the leaving each call their sound; the pick-by-keys step now waits for the old window to go), `tests/hideui.mjs` 32 / 0. In the game (headless, 1920x1080, Hebrew): frames of the turn at fixed times (the lift, the overshoot, the glint, the flash, the ultimate's rays, the leaving) read by eye; the eight sounds synthesize on a running AudioContext with no error. Not tested: the sounds by ear (no one has heard them; levels and taste are Roy's to judge), a real GPU's frame times, a gamepad.

## 2026-12-06 — Skill-pick cards: confirm under the card, notes line lifted, Medusa on the back (Roy 06.12; branch `cards`; CAMPAIGN ONLY)
- **Asked (Roy 06.12):** "lift the 'New - works with ...' text a bit, it is too close to the bottom part"; "the selection confirm needs to be under
  the card, no problem shrinking the cards by 10%"; "the serpent logo on the back looks really bad; put the game's icon inside, or Medusa only".
- **Done (`js/divine/cards.js`):** the texts' box ends 10 units higher (the mark / New / Works with / lock line has air over the plate's edge;
  5 units at 900 px of height and below, where the texts are also set half a pixel smaller so the longest pairs still fit); the confirm sits
  under the marked card (still a child of the marked slot, same gold button), the row keeps room for it and the cards are about 9% smaller
  (1080p: 846 -> 770 px tall; 720p: 616 -> 594); the icon's whole-number scale follows (2 / 3 / 4). The back's shield shows the Medusa head
  of the game's own icon (`launcher/app/icon.png`, cropped square, 176 px WebP data URL `CP_EMBLEM` in `js/divine/art.js`, written by
  `tools/divine_art.py`), clipped round; the drawn serpent is gone.
- **Not changed:** keys, the mandatory pick, the flow, the card's content.
- **Verification:** `tests/divine_paths.mjs` and `tests/hideui.mjs` run after the next entry's change (60 / 0, 32 / 0). Screenshots `shots-0612/cards/b4-front`, `b4-selected`, `b4-back` (1920x1080), `b4-720` (1280x720): the confirm under the marked card at 929-975 of 1080 and 662-698 of 720, no scroll; texts inside the plate (need 123 of 166 px, 101 of 132 px).
## 2026-12-06 — Skill-pick cards: the reference's card anatomy in the game's colours, one look (Roy 06.12; branch `cards`; CAMPAIGN ONLY)
- **Asked (Roy 06.12):** of the three looks he chose B, then: "improve it, really improve it ... make it look more similar in form to the
  reference", "make the card look EXACTLY like the reference, simply in the colours / font of our game's design language", and "I love the big
  picture at the top: make the skill's icon bigger and without margins, so it flows; prepare a new illustration for each skill".
- **Done:** `js/divine/cards.js` rewritten as ONE look (looks a and c, `CARD_STYLE` and the `?cardstyle=` switch removed; the parameter is
  simply not read). The card is inline SVG + CSS: shaped silhouette (helmet dome in a laurel half-wreath, notched shoulders, waisted sides,
  shield foot with a temple, sprays and scrolls), thick bevelled gold band, Greek keys (top corners, lower sides), a large round art window in
  a rim between two laurel branches, a hexagonal cost gem (element symbol + stamina), the dark marble plate (name, hairline with diamonds,
  ribbon with role and element, texts with diamond bullets and lit numbers, the numbers' row, the notes), two cards fanned behind, halo,
  wisps and sparkles in the element's colour. Game palette and fonts. ULTIMATE: bright gold, rays, white marble plate, strong halo. The back
  matches (serpent shield in laurels). `js/divine/draft.js cardHtml`: the same content on the new card (the texts' numbers wrapped in
  `.dpnum`; the element symbol moved from the element tag to the cost gem; Active / Passive captions inline). New `js/divine/art.js`
  (`CP_ART`, empty) + `tools/divine_art.py` (folder of `cp-NNN.png` -> WebP data URLs): a skill with an illustration shows it in the window,
  the others their icon at a whole-number scale melted into a drawn sky.
- **Not changed:** the flow (deal, flip, mark, in-card confirm, mandatory pick, keys and pad), the texts, the card's content and order, the K
  window, the pick rules.
- **Performance:** static SVG painted once; only transform / opacity animate, on HTML layers (deal, flip, the edge light, the halo, eight
  sparkles); no per-frame JS; everything is removed with the window. Not measured on Roy's PC.
- **Verification:** by eye against the two references over five build / screenshot / compare rounds (headless Chromium, 1920x1080 and
  1280x720, he + en; shots `shots-0612/cards/b3-*.png`, `b3-vs-ref.png`); every card's texts fit their plate at both sizes (measured on the
  longest pairs, CP-008 / CP-001 / CP-009); `tests/divine_paths.mjs` 59 passed / 0 failed, `tests/hideui.mjs` 32 / 0. Not tested: real
  illustrations in the window (only a stand-in picture), frame rate on Roy's PC, the launcher's Electron build, a gamepad.
## 2026-12-06 — Campaign temple texts say draughts only (Roy 06.12; branch `templetext`; CAMPAIGN ONLY)
- **Asked (Roy 06.12):** "In the campaign write that it is truly potions. ONLINE stays as it is."
- **Done:** the door label and prompt, the trade-sign line, the acolyte's line and the shop title say draughts only in the campaign (`isOnline()` picks the old text online). Files: `js/poi.js`, `js/shops.js`.
## 2026-12-06 — Difficulty picker, second pass: free-standing tiers, Choose inside the tier (Roy 06.12; branch `diffui2`; CAMPAIGN ONLY)
- **Asked (Roy):** the difficulty window "needs to be designed better"; the confirm button INSIDE the window, shown only after a pick, more designed and
  flowy; no frames, floating like the skills selection over a nice blur.
- **Done (`js/home.js` diffCard/pickDiff/diffHTML, `style.css` `.dscreen`..`.dgo`):** plates, borders and the check badge removed; the four tiers float over
  the home scene dimmed (rgba(16,8,20,.5)) and blurred (backdrop-filter 5px, the Divine Paths draft's pattern); tier colour gives the soft light pool behind
  a tier, the big bare icon and its glow; hover lifts, the pick lifts + glows and dims the other three; staggered rise-in once; details still behind the small
  arrow. The Choose button (`.dgo`, same class and `data-a`) no longer sits in the footer: it does not exist until a pick, then one `.dgo` is moved into the
  picked tier's `.dact` room (reserved, so no jump) with a rise-in, tier-coloured pill. Back (Esc) is a quiet text button. Each tier is now `.dslot` holding
  the `.dcard` button and the `.dact`. No re-render on a pick. Texts and Hebrew RTL lines unchanged; layout not mirrored.
- **Verification:** headless screenshots (he) nothing / picked / details; tests/difficulty.mjs, v31b_home, loadfade, save_ambiguous (see commit).
## 2026-12-06 — Greek skill-pick cards: three looks, face-down deal and flip, in-card confirm (Roy 06.12; branch `cards`; CAMPAIGN ONLY)
- **Asked (Roy 06.12):** cards like ancient Greece (two references), shown FACE DOWN first with a back that suits the game, then FLIP, then the
  choice; a small running light round the edge; more light round the marked card; the confirm inside the card at its foot; no passive note;
  3 options to choose from; an ULTIMATE brighter.
- **Done:** `js/divine/cards.js` (new): three complete looks with fronts, backs and an ultimate treatment, CSS + inline SVG only (no images):
  **a** bronze and basalt, **b** black marble and gold (ultimate: white marble), **c** Attic vase (red-figure front, black-figure back).
  `CARD_STYLE = 'a'` is the default (Roy's final pick = that one line); `?cardstyle=a|b|c` switches. `draft.js showDraft`: slots deal in face
  down, flip one by one (0.56 s, 300 ms apart), clicks / Enter ignored until a card is face up; the marked card lifts and glows, the others dim,
  one `.go` confirm moves into it; the draft's passive note removed (the K window keeps its own line). Keys, pad, mandatory pick unchanged.
  Ultimates (CP-021/052/059): white-gold rim and light (two comets), sunburst behind the icon, standing halo. Animations: transform / opacity
  only; 3D layers dropped after the flip; reduced motion = no deal / flip / light motion.
- **Not changed:** the K window, the header line, texts, card content and order, pick rules.
- **Verified:** divine_paths 59/0 (new: face down first, early click ignored, all three flip, confirm inside the marked card, no passive note), hideui 32/0; shots looked over at 1920x1080 (he) and 1280x720 (en, fits without scrolling). Shots `/mnt/project-files/serpents-oath/shots-0612/cards/`.

## 2026-12-06 — First skill at the start, no temple; K window in the online window's look (Roy 06.12; branch `firstskill`; CAMPAIGN ONLY)
- **Asked (Roy 06.12):** "No need to go through the temple to buy a skill: the first skill comes before the first chapter, or right from the
  start"; "K should open our skills, and that window should look in the game's design language, very like the ONLINE skills window."
- **First skill:** the campaign morning (`story.js morning`) no longer lists the temple: `tutStart(g, g.divine ? null : STARTER(), ...)`, so the
  list is sword, shield, dress (purse 340, was 540), the priest wears no "!" and says no "Your first skill: Thrust" line. Removed for the campaign:
  the list item "a skill" in the objective "Buy in town: ...", the temple's 200-drachma Charge offer, and the end tip's "and skills" ("Towns sell
  better weapons, gear and skills" -> "Towns sell better weapons and gear"). After the merge of `autoequip` (no starter, Charge with chapter 2):
  her first skill is the **start pick** (gate 1) at the end of the morning, before chapter 1 (`runtime.js firstSkill`): the draft window, "Your
  first skill: choose 1 of 3", three base AOE cards of three elements (no mobility). New game only (`state.js first`); a save that owns a skill or a
  legacy save gets none. Gate 2 is now an ordinary pick (reach chapter 3, `picker.js reach`), not mobility-only. 20 gates (1..20); the start
  pick's three are not counted as exposures (feasibility). Online's prologue (dev start) is unchanged.
- **K window:** K already opened the Divine Paths window (`main.js openSkillsWin -> draft.js togglePaths`). Restyled after the online skills window
  (`style.css #skillwin`, uilang `--gw-*` tokens; scoped CSS in `draft.js`, no online code loaded): plum plate + gold hairline, gold title, head line
  (collection count, K chip, attunement chips, round close), the loadout as dark rounded cells with gold key chips (2 rows of 10, no mobility row),
  a tab rail (All + roles with counts), the collection as element-ringed tiles on a dark well (key chip when on the bar), the chosen card's sheet
  beside it (role / element chips, where it sits and whether its passive works, Active, Passive, numbers, source, key). Same functions: pick a
  card then a place, drag to the bar (here or the HUD), attunement, safe-moment rule. Ids kept (`#dpwin`, `.dps` x20, `.dpo`).
- **Not changed (text that still says temples teach skills, left for Roy):** the temple door label "The temple (skills)" and the acolyte's line
  "The priest is inside, if you need skills" (`poi.js`), the temple shop title "The temple: skills and draughts" (`shops.js`), all shared with online.
- **Verified:** divine_paths 58/0 (start pick due / validate / old saves, gate 1 three AOE of three elements, gate 2 mixed, the start ->
  chapter 5 schedule), camp_nolevels 15/0, sidequests 43/0, quest_parallel 26/0, questmap 10/0, questmarks 41/0, playtest1 45/1 (the satchel
  preview, failing on master too, which also fails its 2 Charge-at-the-temple checks); as on master: quest_exp 43/2, quest_ui 66/1, hudbar 26/1
  (save/load: on both trees the HUD level drops 12 -> 5 about 3 s after Continue, hiding the fold arrow; master passed by timing). New, from the
  extra start-pick card (balance, not changed): `CHECK=1 camp_ttk2` 196/1, Kampe HERO 4.94 min (< 5; master 5.02, the model now counts the start
  pick), camp_stamina 48/1, L10 "typical" skill is now CP-043 (14 st, burst 4.7 s < 6; master 49/0). Shots `/mnt/project-files/serpents-oath/
  shots-0612/` first-skill-he, k-window-he, k-online-compare.
## 2026-12-06 — Black dress, auto-equip at the start, Space stays the roll, Charge later (Roy 06.12; branch `autoequip`; CAMPAIGN ONLY except as noted)
- **Black dress left her naked:** `shops.js tutApply` ran `setOutfit(rig,'war')`, which ends in `setDress(rig, rig.dressKind)`; her empty body slot had left
  `dressKind` 'bare', so the battle dress was hidden again (11 of 73 parts visible, bare body + loincloth) and, unarmed, nothing put it back
  (`setDress` returns early while unarmed). Fix: `dressKind = 'war'` the moment the dress is bought. Checked headless: before 11/73 visible, after all.
- **Auto-equip (rule):** `Shops.putOn` (buy and the rotating stock): a purchase goes on at once when its place is EMPTY or still holds her STARTER piece
  (black battle dress, the morning's shield, the village spear / blade / morning sword), and a bought weapon is wielded when she has none or a starter
  one (and may wield it). Anything she put on herself is never replaced; online keeps the old empty-place rule only; no chapter counter needed.
- **Preview arrow:** the campaign's closed toggle rides with the closed drawer (`ui.js sidePlace`, `--pvtgr` only online).
- **Space is the roll:** the Divine Paths mobility slot is removed (`load.mob`, `g.divine.dodge`, main.js hook, 'Takes the roll key' tag, K window row).
  A mobility card is an ordinary bar skill; bound to Space by the player (keys.js) it replaces the roll; its cast then counts as a dodge for the
  mirroring hoplites (`runtime.js onEvent 'cast'`). Old saves: a card in the old slot moves to a bar cell.
- **Charge later:** `fresh()` owns no skill; Charge joins with chapter 2's reward (`registry.js CHARGE_CH`); saves that own it keep it.
  Tests: `divine_paths` updated (starter, slot, bar, legacy). Docs: `CAMPAIGN_SKILLS.md` section 7.
## 2026-12-06 — Campaign difficulty picker restyle (Roy 06.12; branch `diffui`; campaign only)
- `js/home.js` + `style.css` (the `#title.home .d*` block): the four tier cards now use the game's window language (the Divine Paths draft cards:
  `--gw-plate` plate, gold hairline, gold title, the marked card lit gold with a check, the quiet Back button, the gold Choose button); the tier colour
  stays on the icon well, name and numbers. One icon per tier: the DEMIGOD Greek-key corner and the TITAN ember dots (`::after` trims) and the
  coloured edge strip are gone. The per-tier multiplier breakdown is collapsed behind a small chevron (`.dmore`, new text `dMore` "Details";
  Enter / Space / click; Tab reaches it, arrows still walk the cards).
- A click on a card only flips `.sel` / `aria-pressed` and the Choose button in place (`pickDiff`): no `render()`, so no rebuild, no flash, no
  `homedrawer` fade replay (also not on the confirm step), no scroll reset. Texts, tiers, saving and the flow are unchanged; Hebrew lines RTL, layout not mirrored.
- Checked with headless shots (he), DOM node identity across a pick; `tests/difficulty.mjs`, `tests/pick.mjs master..diffui`.
## 2026-12-06 — Stutter "with fine FPS": GPU queue measured in F3, a one-frame limit to try (Roy 06.12; branch `stutter`; campaign and online)
- **Asked (Roy 06.12):** "still stuck/stuttering although the FPS is fine; it came suddenly in one of the updates". His F3: 187 fps, ft 5.3
  (1% 7.4, worst 7.5), CPU 4.8 (update 1.7, render 3.1), GPU 5.0, GPU-bound, vsync OFF, cap off, 3440x1440 @ 144 Hz, draws 85.
- **Not reproduced here (no GPU).** Ruled out on the main thread, headless, chapter-2 Elaia walk with turns, 3D draw skipped (scratch
  `probe.mjs`: her and the camera's position per rendered frame, CDP style/layout, longtask observer), round 57 (03da1a61) -> HEAD 9d06a4ef:
  fps 393 -> 427, frame p99 9.5 -> 8.1 ms, max 45 -> 46, frames >20 ms 11 -> 6, long tasks 0 -> 0, style recalc 0.092 -> 0.084 ms/frame
  (1.0/frame both), layout 0.006 -> 0.005, DOM mutations 0.20 -> 0.18/frame; her speed per sim dt 6.207 m/s flat (sd 0.13 while walking
  straight: no sim judder, dt = the real frame gap). Nothing in main.js's loop, vsync.js, render.js or the camera changed in rounds 57-58;
  the CSS of those rounds adds no backdrop-filter (`corner-shape`, g2corners, is not in a published round).
- **Strongest candidate (suspected):** the main thread is now lighter than the GPU (rounds 55-57 took it from 12-25 ms to < 5), so with V-Sync
  off and no limit frames queue in front of the GPU: on screen late (input lag) and at uneven times, while F3's frame times stay smooth.
  Shown in headless Chromium with the launcher's switches (`--disable-gpu-vsync --disable-frame-rate-limit`) on a GPU-bound page (scratch
  `syn.html`, 1280x720, 2 ms CPU a frame): rAF ran 72-190 fps, the GPU ~34, a frame was done on the GPU 2.9-4.3 s after it was made (queue
  7.9 frames, our cap of 8); with the limit: 33-34 fps, 55-57 ms, queue 0.5, frame-gap cv 22-24 -> 0.9. In the game on SwiftShader a fence set
  after a frame was done only after 1.6 s.
- **Change:** NEW `js/gpuq.js`: a WebGL2 fence (and a flush) after each frame's last draw (`main.js` loop, play and paused paths), read at the
  next frame's start without waiting. F3 line/panel: `queue` (frames unfinished on the GPU at a frame's start), `gpu lag` (last draw -> GPU done,
  ms), `limit on/off, held %`. The limit (a frame starts only while <= 1 frame before it is unfinished; else asked again from a message task,
  at most 200 ms; switched off for the run if no fence finishes for 3 s) is **off by default**: headless, Chromium reports fences ~11 ms late
  even with the 3D draw skipped, and the limit cut that 390 fps loop to 87; its cost on Roy's GPU is unknown. **Ctrl+Shift+F8** in play turns
  it on/off (kept, localStorage `so-gpuq`); `?gpuq=1` on, `?gpuq=0` no fence at all (as before). Shared by campaign and online (one loop).
- **Cost of the default (fence + flush, no limit),** same walk, draw skipped, interleaved, 2 reps: `gpuq=0` 379 / 320 fps, default 393 / 385 fps;
  frames >20 ms 4/10 vs 4/5 (noise). No draw call, no per-frame allocation.
- **For Roy to test:** at the spot, F3 and Copy with the limit off and then on (Ctrl+Shift+F8); and once with V-Sync On (Settings > Display).
  A queue near 2+ with gpu lag over ~2 frames and a smoother feel with the limit or V-Sync confirms the cause.
- **Tests:** NEW `tests/gpuq.mjs` 31/31 (the limit with a stand-in GL; campaign + online in the page: fences, F3 line, Ctrl+Shift+F8 on/off,
  `?gpuq=0`). Nearest (pick 9d06a4ef..stutter): perfhud 40/40, loadfade 11/11; nopause 68/1, hudbar 26/1, shift_run 14/2 = the
  known master noise (online click, save/load, Shift run x2).

## 2026-12-06 — Campaign hit feedback + the combo finisher (Roy 06.12; branch `hitfeel`; CAMPAIGN ONLY)
- **Asked (Roy 06.12):** "The monsters in the campaign too need to be more responsive in the FEEDBACK they give when they take a hit." Then: "in
  our 4-attack combo I want more drama: a small jump/lunge on the last strike, and on one of the attacks a 10% SLOWMO ... check how AAA games do it."
- **Found (probe, level-matched boar / skeleton / wolf / satyr, a sword):** both games already share the white blink, hitfx sparks, impact sound +
  cry, recoil, knockback and the basic blow's pose hit-stop. The campaign's monsters have ~2x online HP (campttk.js), so a blow is 4-9% of its
  life (online 8-15%): the Maple knockback slid them 3-10 cm and the body reaction (hitreact.js, >30%) never fired. Divine Paths blows pass
  knock 0: no knockback, no flinch, no hit-stop.
- **Change:** new `js/camphit.js`, installed only by the campaign's start (`g.campHit` called at the end of `Enemy.damage`; online never has it;
  `?camphit=0` turns it all off). Every landed blow: the white blink turns red for .08 s (.12 crit/skill; one shared MeshBasicMaterial so the rig
  batch keeps the blinking rig merged); a regular monster that is only chasing is staggered .16 s (.24 crit/skill), at most once per .55 s per monster
  (leaders .9 s), so a 3-4 tick skill staggers once; wind-ups, strikes, its own moves and stuns are never cut (their old rules stay); bosses,
  giants, noStagger and turrets get only a small flinch (body reaction on a crit, 1.2 s apart). Knockback = .12 m + 2.2 x (blow / max HP), x1.4
  crit, x1.25 skill, heavy/stone bodies x.4, never bosses, turrets, flyers, mimics (the monster's own collision-safe slide). The body plan's recoil
  (`hitreact.js react`, new method, campaign-only caller) and the knock cry with each stagger. Pose hit-stop (main.js visualStop) .075 s on a crit,
  .045 s on a skill's first blow (one per .15 s); a crit or a skill blow adds a second pooled spark burst (hitfx.js style 2).
- **Combo (4 blows, the loop's animations unchanged):** blows 1-3 pose stop .05 / .056 / .064 s and knockback x1 / 1.08 / 1.16; blow 4 (the loop's
  last move, not the charged strike) is the finisher: a .22 m hop up to the hit frame (Player.fxLift, visual) and up to .45 m more step in, only
  toward a foe in front, never closer than LUNGE.stop to its body, never into deep water or off a .6 m drop (Actor.moveBy's walls and slopes);
  landing on a monster: pose stop .1 s, knockback x1.75, stagger .34 s, camera punch 1.6 x finJolt + shake .24, and `g.slowmo`: the world at x0.12
  for .15 s real (one at a time, capped .2 s, never with a hit-stop running, never online, paused or in a scene). The juice switch (combatJuice /
  ?juice=) scales or removes punch, hop and slow motion; no new UI. `Player.startMove` is wrapped (not edited: the `combat` branch's area).
  Damage, HP, cooldowns, stamina, the combo window and input timing are untouched.
- **AAA references adopted (God of War, DMC, Hades, Monster Hunter / Smash hitlag write-ups):** (1) hit-stop 3-4 frames on light hits, 6+ on the
  finisher, scaling up through the chain; (2) the finisher steps / hops in so the last hit lands with weight; (3) a short time-dilation dip only
  when the finisher connects, never on a whiff; (4) directional camera punch along the blow, bigger on the finisher; (5) the struck body answers
  every hit (flash, flinch, push) with stun gated by a per-target cooldown so multi-hits never stun-lock. Refs: gamedeveloper.com "Combat
  Canceled: God of War & Action Game Design"; ssbwiki "Hitlag"; pcgamer "Monster Hunter Wilds needs its hitstop back".
- **Perf (tools/perf158 fight15 run in campaign mode, 15 monsters, interleaved A/B, 2 reps each; SwiftShader):** update 17.8 / 17.95 ms vs
  master 18.4 / 17.2 (same within noise), enemies section 2.9 / 3.1 vs 3.1 / 3.0 ms, draw calls 1607 / 1620 vs 1609 / 1622 (no new draws; the red
  blink draws merged like the white one; sparks from the existing pool). Per frame: one updater over the monsters whose blink is still white
  (module array, swap-remove), no allocation. (That scene draws ~1600 calls in campaign mode on master too: not this change; noted for perf.)
- **Verified:** probes before/after (scratchpad); contact sheets `/mnt/project-files/serpents-oath/shots-0612/hit-feedback.png` (master vs branch,
  blow 1) and `combo-finisher.png` (blows 1-4 + the finisher's slow-motion frames). Tests (each alone under the Chromium lock; `pick.mjs --run`
  sat starved behind other agents' browsers): knockback 82/0 and hitreact 34/0 (their campaign pages now open with `?camphit=0`: they check
  knockback.js / hitreact.js's own rules, which this layer adds to on purpose), atkqueue 21/0, divine_paths 53/0, hitfx 28/0, attack_rate 26/0,
  attack_speed 17/0, online_mobs 63/0; `CHECK=1 camp_ttk2` 196/1 twice, master base the same 196/1 with the same Kampe HERO 4.79 (online hash = master
  1433092162). Same as master: multihit `lines` SKL-091 3 fails (master 3), feel62_feel 9 fails (master 8 of them; the 9th, "two figures
  breathe out of step" .462 < .5, is the idle-breathing check, nothing here touches it). difficulty 38/1 (D19 compares with a stale shared
  master copy: the player's own damage, untouched here); nopause 68/1 (online click check; online is untouched).
## 2026-12-06 — Combat: faster / cheaper skills, half-price roll, no charged blow, guard stands still, a blow ends the run, sword on her back in dialogue (Roy 06.12; branch `combat`; CAMPAIGN ONLY)
- **Asked (Roy 06.12, six notes):** sword on her back when Val talks; skill CD -30% (comfortable rounding); roll half the stamina; no heavy attack, the right button blocks as online, no moving while blocking; an attack returns her to walking pace, no attack on the run; skills -30% stamina.
- **Change:** `cpdata.js` cd x .7 (nearest .5 s under 20 s, whole s from 20; `campsta.js campCd`; RISE 90 -> 63 through `skillrules.js setCdRule`) and sta x .7 rounded (5-15, ultimates 31; `campsta.js STA_SKILL_MUL` for any other skill); `attackfeel.js rollCost(stance, camp)` 22 -> 11 (mastery 14); `main.js g.chargeGate = () => false` in the campaign (a held strike strikes on; the RMB / L / LT guard as before) and the campaign "hold: charged" texts (keys.js, gamepad.js PAD_HELP, paddiagram.js) say just Strike; `entities.js`: no step while the guard is up (she turns), a blow keeps her at walking pace for CAMP_ATK_WALK .7 s after it before the run returns; `main.js sceneTalk`: in a scene where someone speaks the weapon is stowed even in a fight, until the scene ends. Table: `CAMPAIGN_SKILLS.md` section 9.
- **Online:** untouched (every change is behind !ONLINE / isOnline / the campaign's install; the online hash in `camp_ttk2` = master).
- **Perf:** no new per-frame work beyond two comparisons in Player.update and one in the stow line; no draw calls.
- **Tests:** `camp_stamina` 49/0, `divine_paths` (expectations: >= 10 distinct sta, was 12; CP-003 cd read > 4, was > 6), `camp_nolevels` 15/0, `skills_cd` (the campaign's kept cooldowns compared as campCd(master)) 23/3 (the 3: Divine Paths / stamina era, not this change), `CHECK=1 camp_ttk2` 182/15: every HERO boss ~30% shorter (Kampe 4.0, Zeus 13.9 min); not re-fitted (cast frequency alone cannot restore it; boss HP `BOSS_K` is the lever, open for Roy). The model's roll now reads `rollCost` (11). Shots: `shots-0612/dialogue-sword.png`, `block.png`.
## 2026-12-06 — G2 corner smoothing (Roy 06.12; branch `g2corners`; campaign and online)
- Every existing rounded-rectangle corner in the UI (windows, panels, buttons, cards, tooltips, slots, HUD) gets a gentle continuous-curvature
  profile: one block at the end of `style.css`, `* { corner-shape: superellipse(1.3) }` (Chromium 139+, so also the launcher's Electron 43; an
  older engine ignores it and keeps the plain arc). Value 1.3 = exponent 2^1.3 = 2.46, roughly 60% of iOS smoothing, kept subtle. Radius, size,
  colour, border, shadow, layout, hitbox are untouched; border, background, box-shadow and overflow clip follow the contour natively.
- The same block puts back `corner-shape: round` for circles (50%), pills (999px) and anything else that declares such a radius, listed by selector
  (generated from style.css, js/**/*.css and the js style strings) plus inline `style="border-radius:50%|999px"`. A new circle/pill needs its selector
  in that list. Exceptions (stay as before): pseudo-elements, canvas-drawn shapes (minimap, ctx.roundRect), SVG, circles/pills in the list.
- DOM styling only: no JS, no per-frame work, no draw calls. Checked 1920x1080 before/after (campaign + online HUD, satchel, settings, quest log, shop).
## 2026-12-06 — Divine Paths draft window, campaign HUD, quiet reward cards (Roy 06.12; branch `draftui`; CAMPAIGN ONLY)
- **Asked (Roy 06.12):** the draft cards in the game's design language and the HUD's colour, no "later" (pick now: mark + Confirm under the cards), a marked card lights up, a cleaner card interior, no "Before chapter N" line; the campaign HUD: ST where online's EXP rail is, HP just above it, the skills above them across the full width; the reward message quiet, on the right, where online shows drops.
- **Change:** `js/divine/draft.js` draft window in the uilang tokens (`--gw-*`: plum plate, gold hairline, gold title, `.slab` gold Confirm); cards as gold-lined boxes, icon in an element-ringed well, name + element / role chips, Active / Passive captions, the numbers in a well (label left, value right), footer with mark / new / works-with / notes; a click (or Enter / Space) marks a card (gold ring, glow, lift, check badge), Confirm commits (Enter on the marked card too); Later button and Esc-to-close removed (Esc is swallowed); `TXT.gate` / `TXT.later` dropped. The K window is unchanged. `js/hudopts.css` campaign block (`#ui.campsta.exp-b3.hud-o8`, desktop only): skill row on top, HP full width, ST as the EXP rail (same place, shape, segments). `js/divine/runtime.js`: the chapter reward and "joins your skills" are `ui.itemGet` feed cards (`sub` small line, `ms`), no toasts; `js/ui.js` `itemGet` takes optional `sub` / `ms` (no online caller passes them).
- **Online:** untouched (the HUD rules need `.campsta`, which only the campaign sets; itemGet's defaults are as before).
- **Perf:** DOM / CSS only; nothing new per frame (the bar's data is made where it was: on change and twice a second), draw calls unchanged.
- **Later the same day (Roy, from the screenshots):** the draft has no window round the cards: three bigger, taller free-standing cards (each a plate, everything centred: big icon, name, role + element chips) over the paused game behind a light blur and dim, Confirm under them; the marked card glows. HP runs exactly as far as the ST rail (3 px from the plate on both sides; the HUD keeps its own width, not the screen's). Stamina grows with every chapter done (`js/campsta.js staPool`: 120 in the prologue and chapter 1, +4.5 per chapter done: chapter 3 129, chapter 10 160.5, chapter 20 205.5, the story over 210; was 120 flat to level 10, then +5 a level, chapter 20 200); regen and costs unchanged.
- **Then (Roy: "up to 10 slots, and a small arrow on the right that opens 10 more ... exactly above the HUD, the same look, without HP / STAMINA and without the potions part; the potion is part of the skill squares like anything else; no need to limit"):** the campaign's skill bar is the Divine Paths loadout (`js/divine/state.js` v2): 20 cells, 10 on the HUD's row and 10 on a row the arrow at the row's right end opens directly above the dock in the dock's plate (open / closed in `flags.cbarOpen`, the save). Any cell holds a card, RISE, a draught or item (`i:<id>`) or an action (`a:<id>`; `a:potion0` = the health potion key, the draught the key picks); no fixed potion slot, no quick group (`ui.js layoutBar` bar2, `.cells` CSS in `hudopts.css`). The 5 active / 4 passive limits are gone: a card's passive works anywhere on the bar or in the mobility slot (kept on the roll's key). Cells -> hero places: 0-4 Q E R X Z, 5 F (place 3), 6-19 places 6-19 (`runtime.js CELL_PLACE`; main.js casts a place's skill or uses its thing). Drag onto a cell from the satchel, the K window (now the two rows + mobility), the keyboard window or another cell; a card joining / leaving the bar waits for a safe moment, moves and items do not. Keys (`keys.js CELL_KEYS`, campaign only): Q E R X Z F (cells 0-5, unchanged), 1 2 3 4 (cells 6-9: the health potion starts on 1, its old key), 5 6 7 8 9 0 C V G B (the upper row); Num1 / Num2 keep the potion keys. Migration: a v1 loadout -> actives cells 0-4, the potion cell 6, passives cells 7-10; RISE onto F when free; the save's old quick slots into the first free cells (their own keys freed); a saved campaign key table (no `cb`) loses its keys on places 6+ (they held nothing) and each cell key takes its cell when it is free or held a potion key. Online: none of it (its defaults, tables, potion slots, quick slots as before; an online player starting from a campaign table gets the cells' keys back as potion keys / nothing).
- **Then (Roy: the arrow hidden until hovered; a nice message once the HUD's row is full):** the arrow is invisible (opacity 0) until the pointer is over its spot and fades in; while the upper row is open it stays shown so it can be closed. The first time all 10 cells of the HUD's row hold something, a callout in the window style (plum plate, gold frame and title, gold "Got it") points at the arrow, which pulses; closed by its button or after 14 s, kept in the save (`flags.cbarHint`), so it shows once (a save already full: once on load). `ui.js cbHintCheck`, `hudopts.css`.
- **Verified (final):** `tests/divine_paths.mjs` 52/0 (v2 loadout, migration, the bar in the page: 10 + 10 cells, arrow, keys, the potion cell drinks, drops; two key presses in the draft check now come from the focused element as real keys do, the next gate polled up to 6 s); `tests/camp_stamina.mjs` 49/0; `tests/hideui.mjs` 32/0; `CHECK=1 tests/camp_ttk2.mjs` 196/1 twice, the Kampe HERO length 4.79-4.99 (< 5), the same on master 8bae65f5 (4.8, 196/1; see the next entry). Screenshots `divine-paths-0512/shots/`: draft-he, draft-marked-he, hud-campaign (closed), hud-campaign-open, hud-hint, reward-notice.

## 2026-12-06 — Campaign skills are sword skills (Roy 06.12; branch `swordcp`; CAMPAIGN ONLY)
- **Asked (Roy 06.12):** "Make sure all the campaign skills are sword skills, because there are no wands / staffs / bows there."
- **Change:** `js/divine/runtime.js ANIM`: every shape plays a pose that holds the sword (thrust = the `dash` lunge for beam / spear, `sweep`, `smash`, `slam` / `quake`, `whirl`, raised sword `thunder` / `heal` / `summon` / `ult`); the spell poses `cast` (open hand raised), `throw` and `fate` are no longer used by a CP skill. `js/divine/cpdata.js`: all 60 `a` texts (he + en) rewritten so the sword delivers the skill (numbers, marks, targets, durations, ids, roles, elements unchanged); renamed CP-029 Nereid's Harpoon -> Nereid's Thrust (דקירת הנראידה), CP-034 Atlas Hammer -> Atlas Strike (מכת אטלס), CP-039 Arrow of the Anemoi -> Anemoi's Lunge (מתקפת האנמוי), CP-056 Thanatos' Needle -> Thanatos' Point (חוד תנאטוס). `Documentation/CAMPAIGN_SKILLS.md` 7.
- **Not touched:** effects (VFX), balance, the draft card / loadout code (no weapon wording there), passive texts, the online skills.
- **Verified:** `tests/divine_paths.mjs` 47/0; `camp_nolevels` 15/0; `camp_stamina` 48/0; one headless picture per changed pose (dash, sweep, smash, slam, whirl, thunder, summon) with the sword in hand. `CHECK=1 camp_ttk2` 196/1: the Kampe length reads 4.8 min (was 5.08); the model's inputs are identical (same skills, coefficients, costs), only `p.stMax` read by the test differs (120 = L8's real pool, 200 = a stale value from an earlier level in the same page; the read depends on whether a game frame ticked between setting the level and reading), so it is the test's timing, not the skills.
## 2026-12-06 — DIVINE PATHS: the campaign's new skill system (Roy 05.12; branch `divine`; CAMPAIGN ONLY)
- **Asked (Roy 05.12):** a skill system of the campaign's own (package `divine-paths-0512`), the online one untouched; drop the ~96-skill section from the campaign; no skills in the shops, everything by choice. Second note: each chapter's reward is the skill that chapter's boss uses.
- **Change:** `js/divine/` (cpdata from the package JSON, registry, picker, state, runtime, draft); 60 CP skills = Charge + 20 chapter rewards + 39 draft cards; 19 gates (before chapters 2..20; first real boss Kampe ends chapter 3); loadout 5 active (Q E R X Z) + mobility (the roll's key) + 4 passive; persisted offers (crash shows the same three), max 3 exposures, light/dark lock from chapter 15; legacy saves get Charge + completed chapters' rewards, missed picks at the next safe moment. `main.js` installs it in place of campv4 (campaign only), K opens the Divine Paths window; `shops.js` sells no skill in the campaign; `story.js run` calls `chapterDone`; bosses call `g.onBossMove` at the signature move (look only). Old skill gifts / quest skill rewards pay drachmas and relics (runtime; `quests.js` untouched). Icons: the package's 60 prototypes (`assets/skills/divine/cp-NNN.png`). Details: `Documentation/CAMPAIGN_SKILLS.md`.
- **Balance:** `campttk.js BOSS_K` re-fitted for the CP skills (kampe 7.29 -> 5.62 .. c20_zeus 24.28 -> 14.51; all in CAMPAIGN_SKILLS.md 6); HERO Kampe 5.1, ch19 9.5, Zeus 20.0 min; Zeus DEMIGOD 21.8 / TITAN 24.1. Stamina 3 + 2 x coef + .3 x cd (+ element weight), 7-21, ultimates 44-45.
- **Follow-up (coordinator for Roy 05.12):** master merged (side quests, hideui, knight scene: both sides kept; side quests give no skill, sidequests 43/0). The three ULTIMATE cards (CP-021, CP-052, CP-059) are ultimates like the old ones (record `.ult`: a roll cannot cut one, skills.js skillNoRoll / skillLocked); `rpg.js assign` and `main.js bindSkill` let a campaign CP ultimate (`campCP`) sit in a regular place, so RISE keeps F unchanged. Effects pooled (`js/divine/vfx.js`, see Perf). Tests that named the old K window / the old shop count: `hudbar`, `nopause` accept the Divine Paths window, `shop_names` campaign floor 150 (no skill offers, 200 offers).
- **Verified:** `tests/divine_paths.mjs` 47/0 (new; + ultimates, RISE, pooled effects); `CHECK=1 tests/camp_ttk2.mjs` 197/0 (online hash = master); `tests/camp_nolevels.mjs` 15/0; `tests/camp_stamina.mjs` 45/0; `tests/difficulty.mjs` 39/0. Follow-up run (one at a time, flock): sidequests 43/0, hideui 32/0, loadfade 11/0, quest_parallel 26/0, questmap 10/0, questmarks 41/0, sell3x_dock 17/0, shop_fast 58/0, shop_sell 70/0, shop_names 6/0, camp_ttk2 CHECK=1 197/0 (online hash = master); failing as on master: hudbar 25/2 (save/load), nopause 68/1 (online click), quest_exp 43/2, quest_ui 66/1, shift_run 14/2, shop_fixes 19/1 (#11 phone width, also on master), shops95 22/4 (row / scale / online rows, the same 4 on master).
- **Perf:** nothing per frame when no CP skill runs (2 Hz gate watch; marks / passives on events). The CP skills' effects are pooled (`js/divine/vfx.js`: rings 18, fans 4, columns 4, streaks 10 = at most 36 draws; made once, hidden when idle, the oldest reused; nothing made or disposed per cast or per frame); the sky bolt is 4 pieces (was ~40 boxes), the after-image a ring (was a baked rig copy per cast). Stress fight, stable scene on both trees (`story=ch2`, level 26, HERO, out of Elaia, 15 foes, a cast every .45 s with cooldowns zeroed: every CP skill on this tree, the slot skills on master; scratch copy of `tools/perf158.mjs`, A/B vs master 12e1b53a, REP 3): main-thread CPU median 28.1 vs 30.6 ms (A 28.7 / 28.1 / 26.9, B 27.5 / 31.0 / 30.6), draws 94 vs 102 (95 / 93 / 94 vs 102 / 103 / 94), CP effect draws 5 in the census frame, alloc 1168 vs 1053 KB/frame, worst frame 63.9 vs 96 ms. The earlier `Group` 86-100 (ch12 scene) were scene and foe pieces: on this scene the extra `Group` draws of one A frame were harpy feather projectiles in flight (projectiles.js), not the CP effects. Caveat: the CP skills kill faster, so two A frames had fewer foes in view than B.

## 2026-12-05 — Hide all UI (Roy 05.12; branch `hideui`; campaign and online)
- **Asked (Roy 05.12):** "In Settings > Display an option to HIDE the whole UI (map, quests at the side, HUD at the bottom... everything, completely clean)."
- **Change:** Settings > Display, last button: "Hide all UI" / "הסתר את כל הממשק" / es "Ocultar toda la interfaz" (pref `hideUI`, `js/prefs.js`, default off, kept in `so_prefs` like the other display settings). `js/hideui.js` puts one class `hideui` on `<html>` while a game is in play (`main.js` calls `syncHideUi` on title / loading / play, so the home screen is never touched); `style.css` hides by a whitelist every child of `#ui` that is not an overlay / window / dialogue / subtitle / title card / open-window tooltip / drag ghost / touch control / screen-reader log, plus `#partyframe`, the anti-cheat badge, the controller hint bar, the event HUD. Canvas / scene parts read `HIDE.on`: monsters' HP plates (`entities.js updateBar`), the quest arrow over a marked monster (`markPass`), quest ground glints (`online/questglints.js`), the minimap redraw (`ui.js`).
- **Hidden:** minimap, quest tracker, objective, bars / skill bar / hotbar, HUD buttons, toasts, floating numbers, banners, notes, item feed, objective arrow, name tags and level plates, HP plates, party frame, chat, over-head tags, invite stack, event HUD, controller hints, anti-cheat badge.
- **Still shows:** the Settings / pause menu (Esc, controller menu) so it can be switched off, dialogues, cutscene subtitles and title card, every window the player opens (satchel, shop, skills, map, quest log, trade...), the death / respawn screen, touch controls. While one is open no HUD piece returns.
- **Verified:** `tests/hideui.mjs` (campaign he + online en; option, on / off, persistence over reload, menu, satchel, dialogue, overlay, HP plate, no page errors); `tests/hideui.mjs` 32/0; settings_v2 54/4 (the 4 known master failures), nopause 68/1 (known master failure), hudbar 20/2 (known save/load failure plus a Spanish run that lost its browser mid-test, not reproduced as a game failure); the rest of `pick.mjs master` (windows_drag, questmarks, loadfade, vitals...) was queued behind other sessions' browsers.
- **Perf:** nothing new per frame (one boolean read in four places; the minimap redraw is skipped while hidden).
## 2026-12-05 — Story side quests between the chapters and after chapter 20 (Roy 05.12; branch `sideq`; CAMPAIGN ONLY)
- **Asked (Roy 05.12):** optional background quests that tell more of the story, worth doing without EXP, some between the chapters and some after the game; design `sidequests-0512/SIDEQUESTS.md` (Roy's answers: the four unresolved seals stay a myth; Val trained on Taygetos; story people in towns after their chapter; titles and keepsakes yes).
- **Change:** `js/sidequests_data.js` 44 quest records (23 between-chapter quests, `qs_promise` in 3 versions by `cf_campfire_memory`; 19 after `c20_end` in 6 arcs), 26 quest items, 27 keepsakes, 8 titles; `js/sidequests.js` installs them on the campaign page only (`main.js`, before the Quests) and runs N1 story givers (q.face), N2 choice gates (q.flag / q.vary in `quests.js`), N3 keepsakes (g.flags.sq, forever, quest log "Keepsakes n / N", 20 open the shelf quest), N4 titles (quest log, one worn), N5 the Heroes' Trial capes graded by the save's tier (Normal / Epic / Legendary) and the tier in the road's title, N7 a race timer (title under par), N8 the bronze hound by the gate and the keepsake shelf in her yard (world features, baked). Rewards: drachmas, relics, `forge` pieces, 16 new side records from `tools/campgear_data.mjs` (`js/campgear/data.js` X: 5 weapons one rarity under the chapter reward, 10 capes with `js/campgear/capes.js` models, 1 helmet; src `side`, never in a pool), the wedding himation (an outfit), existing mounts (rideable after chapter 20: `vehicles.js` isLocked reads gateLevel in the campaign). No EXP (`q.noExp`), no skill rewards. A piece waits in g.flags.sq.owe while the satchel is full.
- **Not built:** N6 (boss refight "echo arena"): the chapter bosses live only in their chapter stages, which close for good; the Trials end at phase 1, as the design allows. The design's "24 between-chapter quests" counts 23 in its own list.
- **Verified:** `tests/sidequests.mjs` 43/0 (new: gates, givers, steps, rewards, no EXP / skills, save+load, after-game gate, online hash = master); `tests/camp_nolevels.mjs` 25/0; `CHECK=1 tests/camp_ttk2.mjs` 197/0; quest_parallel 26/0, questmap 10/0, questmarks 41/0, campgear 29/0, campgear_ttk 1/0, campgear_verify 48/0 (a run had one flaky draw or phone-tap check, passing on rerun); quest_exp 43/2 and quest_ui 66/1, the same failures on master (campaign EXP is 0, a quest level reads as a chapter). `tests/quest_exp.mjs` now expects 0 EXP for `q.noExp` quests.
- **Perf:** the race clock adds dt while a race runs; a 1 Hz poll on integers; the hound 2 draws, the shelf 1 (baked), built only near the yard.
## 2026-12-05 — The black knight's shove faster, Val after him at once, the ring 30% smaller; dialogues from the side she comes from (Roy 05.12; branch `knightscene`)
- **Asked (Roy 05.12):** the abduction scene faster in Val's push: the knight arrives, flings Roye, shoves Val; she is driven back guarding herself well, crouching a little, really angry; in that same moment she already starts after the knight, but he takes Roye too fast; then she falls and cries as now. The ring in the scene 30% smaller. And: in dialogues the camera jumps from one side to the other to set itself; take the dialogue from the side the character comes from, so it only centres them.
- **Scene (`js/story.js` evening, after Val's "Roye!"; game seconds, master -> branch, lines held 1.2 s in the measurement):** knight closes on her 2.5 -> 3.4 m/s (.50 -> .37 s); wind-up / guard / push .12 / .18 / .1 -> .06 / .12 / .08 s; driven back 2.1 m in .55 -> .45 s, now hunched forward behind the guard, chin down (was rocked upright), hips .05 lower, brows set stern (`models.js setBrows`, a sprite swap, no draw call); she stood still ~1 s with her arm out -> .4 s after the blow she runs after him (CHASE: stays ~3 m behind him, stops 4.2 m short of the car's mark, where the chase after the car takes over); knight to Roye 2.2 -> 4.2 m/s, starts .2 s after the blow (was ~1 s), grab pause .25 -> .1 s, lift .35 -> .2 s; drag 1.5 -> 3.4 m/s (6.2 -> 2.7 s); her "No!" now said during the drag (was before it). Blow to the knight's line at the car: 10.2 -> 3.9 s. Kept: the fling of Roye, every line and its order, music, the car's lines, the chase after the car (now ~3.4 m before she stumbles), the kneeling and crying, the close-up.
- **Ring:** scale .4 -> .28 (12.1 cm across on the street, was 17.2).
- **Dialogue camera (`js/main.js frameTalk`, campaign and BETA ONLINE: the same function):** keeps the camera's own bearing on the pair, turned only to stand >= .5 rad off the line through them (was: square-on to the pair, at most 35 degrees back toward the camera). Swing at talk start, Corinth, V walked up from N/E/S/W: campaign 48/38/6/28 -> 17/17/0/17 degrees (the 17 is the existing clear-view search), online 13/13/6/6 -> 0/0/0/0.
- **Chapter talk shots (`js/campaign/chapter.js C.shot`, 187 uses in chapters 5-20):** the written offset was fixed to the world; now its length and height turned to the camera's bearing on the spot (then +-20 / +-40 degrees, then the written side, if something solid hides her). Chapter 5 ash marks with the camera on the far side: swing 162/174/175 -> 0/0/0 degrees. Not changed: the hand-placed shots of the prologue and chapters 1-4 (`story.js`, set pieces).
- **Verified:** headless frames of the scene before / after (shove, chase, drag, car, stumble, crying, ring on the street) and of talks walked up to from four sides in Corinth (campaign and online) and chapter 5's ash marks; no page errors. Tests (branch vs master): quest_exp 43/2 vs 43/2, quest_parallel 26/0 both, quest_ui 66/1 both, questmap 10/0 both, questmarks 41/0 both, loadfade 11/0 both, nopause 68/1 both, hudbar 25/2 vs 26/1 (the extra one, the button row folded after Continue, flips between runs: master 25/2 in the entry below), shift_run 14/2 both, camp_nolevels 25/0 both, guard_pose 79/2 both, r33_camera town/talk/priest pass, ferry 15/187 hidden both (pre-existing), quest 0/35 hidden vs 1/29 (master fails it); runpose 39/8 (its master run crashed under load after the same first two failures; models.js only gained `setBrows`).
- **Perf:** nothing per frame added; C.shot runs up to 5 `shotClear` checks once per shot.

## 2026-12-05 — Campaign skills by chapter (Roy 05.12; branch `skillch`; CAMPAIGN ONLY)
- **Asked (Roy 05.12):** "Did you sort out the skills? Logic in how she gets them, not 5 skills at the start all locked to level 10; the skills must follow CHAPTERS too, like the other items."
- **Change:** `js/campv4data.js` GIFTS / LESSONS carry a chapter (gift = the chapter it is given in, a quest's = `chapterFor(q.lvl)`, 21 after the story; lessons 4, 5, 6, 7, 9, 11, 12, 13, 14, 16, 18, 20); `js/campv4.js` sets `s.unlock = chGate(ch)`, `s.campCh`, no `lockLvl` (an owned skill is never locked, old saves too); `js/campttk.js` `chGate` / `reqChip` replace `SKILL_CH` / `skillChapter` / `skillGate`; `js/ui.js` skills window chip "Ch. N", locked state and aria by chapter, temple tooltip names the chapter (`reqword.js reqChip`; online keeps "Lv N" / "From level N"); `main.js skillData` passes `gate` (gateLevel) in the campaign.
- **Bosses:** `BOSS_K` re-fitted for chapters 3-13 (her skills arrive earlier; same target lengths): kampe 4.62 -> 7.29, isleEcho 5.85 -> 9.47, c5 7.07 -> 8.58, c6 6.43 -> 7.83, c7 6.81 -> 8.37, c8 6.9 -> 8.06, c9 9.03 -> 9.74, c10 9.12 -> 9.72, c12 9.33 -> 11, c13 9.47 -> 11.23.
- **Stamina:** unchanged (chapter-1 skills 9-10 of 120; `tests/camp_stamina.mjs` now counts the skills of the chapters a level reaches).
- **Verified:** `tests/camp_nolevels.mjs` 25/0 (13 new skills-by-chapter checks + the online page); `CHECK=1 tests/camp_ttk2.mjs` 197/0 (online hash = master); `tests/camp_stamina.mjs` 48/0; `tests/difficulty.mjs` 39/0; `tests/campgear_ttk.mjs` 1/0; loadfade 11/0, windows_drag 36/0, r33_win 25/0; hudbar 26/1, nopause 68/1, settings_v2 54/4, shift_run 14/2, r33_ui 16/15, readability 317/13 all fail the same or more on master (25/2, 68/1, 54/4, 14/2, 15/16, 316/14).
- **Perf:** nothing per frame.

## 2026-12-05 — No levels in the campaign: the three leftovers (coordinator for Roy 05.12; branch `nolvlfix`; CAMPAIGN ONLY)
- **DEMIGOD:** chapter bosses x `TIER_BOSS.demigod` .74 (`js/campttk.js` hpK, over campdiff's own boss factor), so every boss sits MORTAL < HERO < DEMIGOD < TITAN (`tests/camp_ttk2.mjs`, minutes M/H/D/T): Kampe 3.2/5.0/5.4/6.0, ch5 3.5/6.0/6.6/7.4, ch10 4.2/7.25/8.0/9.0, ch15 4.9/8.5/9.4/10.5, ch19 5.6/9.5/10.5/11.65, Zeus 12.3/20.0/21.9/24.25.
- **EXP potions:** never in the campaign: `rpg.js campGive` / `addItem` turn one into `EXPP_DRACHMA` (400) drachmas (the potion has no price: noSell), so quest rewards (campsta.js table conversion), drops and gifts pay drachmas; an older save's are refunded once with a toast (`main.js`, like the mana potions).
- **Past power 26:** a requirement over the last chapter's power reads "Unlocks after chapter 20" (`reqText`) and opens once chapter 20 is done (`syncPower` sets `H.storyDone` from `c20_end`; `rpg.js gateLevel` = MAX then, else max(level, legacyLevel); used by canWield / canWear, quest gates in `quests.js` / `questlog.js`, shop gates and notes in `shops.js`). Online: gateLevel = level. Concerned: town quests q_inferno (32), q_gaia (45), q_void (60), q_giants (50); finds and pieces of level 27-28 (drops cap at her level + 2) and any shop piece over 26.
- **Verified:** `CHECK=1 tests/camp_ttk2.mjs` 197/0 (incl. online hash = master); `tests/camp_nolevels.mjs` 12/0 (incl. online page); `tests/difficulty.mjs` 39/0 (D12 with the tier factors).
- **Perf:** nothing per frame.

## 2026-12-05 — No levels in the campaign: power by chapter, chapter-gated gear and skills, TITAN last judge ~25 min (Roy 05.12; branch `lvlcurve`; CAMPAIGN ONLY)
- **Asked (Roy 05.12):** "drop the levels in the campaign, they are not relevant; every chapter the character grows a little and the weapon she gets is necessarily better than the one before; buyable weapons and sets open after finishing a chapter, not by level; the same for sets; keep the monsters' levels". Earlier the same day: TITAN's last judge 44 min is too much, ~25.
- **Change:** `js/campttk.js` POWER (prologue 1, ch1-4 3/5/8/10, ch5-20 11..26) is her hidden level (`syncPower`, 2 Hz integer compare; not with `?lvl=` / MAX); `main.js giveExp` returns in the campaign; `ui.js` hides the HUD level badge and EXP bar, the sheet's level, quest EXP chips, quest-lock level tags; `home.js` save cards drop the level; every level requirement reads "Unlocks after chapter N" (`js/reqword.js` hook: ui, shops, quests, quest log, skillrules, text.js; online never sets it). Campaign items require their chapter's power (`campgear/data.js`, `tools/campgear_data.mjs`); skills open by `skillChapter` (levels 10-36 -> chapters 4-20, same order; numbers and price by the old level: `priceLvl`); `floorFor(n)` = chapter power (foes +1, boss +1, last judge +2); paired blades x `CAT_DPS` 1.14 (each chapter's weapon more damage a second); `BOSS_K` refitted; TITAN chapter bosses x `TITAN_BOSS` .56. Old saves: level = chapter power, a higher one kept as `legacyLevel` (`rpg.js` canWield/canWear), so owned gear stays usable.
- **Per chapter (HERO; `tests/camp_ttk2.mjs`):** power / max HP / weapon held (reward of the chapter before) dps: ch2 5/220/45, ch4 10/370/88, ch5 11/400/98, ch8 14/490/142, ch10 16/550/181, ch12 18/610/218, ch14 20/670/270, ch16 22/730/339, ch18 24/790/409, ch20 26/850/510. Regular monster of her level: 5.7-6.7 blows median (MORTAL 4.6-5.3, TITAN 8.2-9.5). Bosses HERO / MORTAL / TITAN min: Kampe 5.0/3.2/6.0, Echo 5.5/3.5/6.6, ch5 6.0/3.5/7.4 ... ch19 9.5/5.6/11.7, Zeus 20.0/12.3/24.3 (was TITAN 44.4).
- **Not changed (needs Roy):** DEMIGOD bosses (not measured here; by its factors bossHp 1.25 / out .85 likely longer than the new TITAN); town quests / items whose level is over 26 read "Beyond the story"; EXP potions still exist as quest rewards (no use in the campaign).
- **Verified:** see the commit / hand-back (camp_ttk2 CHECK=1 178/0 incl. online hash = master; camp_nolevels; campgear_ttk; campgear; difficulty).
- **Perf:** one integer compare at 2 Hz; nothing per frame.

## 2026-12-05 — Campaign equipment: the checks left "not verified" (Roy 04.12; branch `cgverify`; CAMPAIGN ONLY)
- **Asked:** check the campgear items reported as not verified: the 60 weapons in V's hands, save -> reload, the armourer on touch, a bot play-through.
- **Test:** `tests/campgear_verify.mjs` (`hands`, `save`, `shop` under flock; `play` by name, each bot run takes the lock). Contact sheet of the 60 in hand: `/mnt/project-files/serpents-oath/opus-1203/weapons-in-hand.png`.
- **Fix 1 (`js/campgear.js` grant / reward):** a chapter reward or errand item handed to a full satchel tab was flagged paid and left on the ground, which is not saved: lost on the next reload (an older save with 48+ weapons got all its chapter rewards that way). It now waits, unflagged, until the tab has room, with one message naming what waits; the 2 Hz poll pays it then. Drops at a place (monster, boss, chest) are unchanged.
- **Fix 2 (`js/campgear.js` poll):** on a reload the worn campaign set pieces were summed before `G.hero` existed (attuned at level 1) and `catalog.js` kept that sum until her equipment or level changed (power 2.4262 -> 2.4237 after a reload, HP bonus 34 -> 28). The equip cache is read again once the hero is there (one compare at 2 Hz).
- **Verified (merged master 90d7cd2 + fixes):** hands 13/0 + 1 note: all 60 equipped through `player.equip`, own model in the right hand (pairs: one blade per hand), style poses, grip / size / second hand as the catalog's 24 references, a J-key blow lands on every one; draw: unbatched calls <= catalog max (142 vs 156), the batched share of the frame <= catalog (2 calls / 148 tris vs 4 / 804); NOTE unbatched triangles of CAM_W038 3644, W003/W023/W034 2976 over the catalog's 2968 (not changed: model look). Save 17/0 (real slot via New Game HERO, reloads via Continue, old save at chapter 7 without `flags.cg`: one message, nothing lost; full tab). Shop 18/0 at 844x390, 390x844 (touch) and 1280x720 (the scroll's frame ends 12 px under the screen at every size, as before campgear on 958b2fe^; list and buttons inside). Play (`campaign_play` HERO, FAIR=1 GOD=0, a campaign weapon in hand): ch1, ch5, ch8 played through, 0 deaths, the chapter's reward paid once at its end; ch2/3/4 stall at the same objectives as master (road to the valley, Charon's boat, the gate down): bot limit; ch6/7/12/16/20 end in the boss fight (3-11 deaths, boss 72-100%), the bot neither dodges nor casts; the default bot plays ch6 through in 30 s, 0 deaths. 0 page errors in every run.
- **Perf:** no per-frame work added (the poll is 2 Hz; one compare).

## 2026-12-05 — Campaign time to kill (5-7 blows, bosses 5-10 / 20 min) and levels along the story (Roy 04.12; branch `ttk2`; CAMPAIGN ONLY)
- **Asked (Roy 04.12):** "about 5-7 blows for each monster at the character's level; a boss about 5-10 minutes, the stronger the longer (although you are higher and have more skills); the last boss 20; and by the difficulty chosen." Then: "it must make sense: at about level 12 I reach (say) Medusa's island because the story sends me there and every monster is level 30 ... campaign only."
- **Change (`js/campttk.js`, installed by `main.js` only when not online):** HP at spawn (`entities.js`, before the tier's `hpK`): a regular monster x `REG_K` by its level (2.35-3.6), a chapter boss x `BOSS_K` (Kampe 4.65, Echo 5.1, c5-c19 5.6-10.85, Zeus 11.4); the Kraken, Hades' trial and world bosses x1. Levels: chapters 5-20 `C.lv` from `floorFor(n)` = 10 + 1 every 3 chapters (15 at ch20; was 14 flat, `campaign/chapter.js`), the overworld's story floor past chapter 4 the same (`monsterdb.js setStoryFloor`, was 14), and while chapters 1-4 walk her up the Valley of Heroes / to the Acheron that wild is capped at 5 / 7 / 10 / 12. `tools/campgear_data.mjs` -> `js/campgear/data.js`: chapters 5-20 items require that floor (was 14 / 15: a level-11 hero could not hold chapter 5's reward). Weapons (`campgear.js TIER`), the tier multipliers and boss damage: unchanged.
- **Blows for a regular skeleton of her level (her chapter's 3 campaign weapons, median; `tests/camp_ttk2.mjs`):**

  | her level | before HERO | after HERO (range) | after MORTAL | after TITAN |
  |---|---|---|---|---|
  | 1 | 2.5 | 5.9 (5.7-6.4) | 4.7 | 8.4 |
  | 6 | 2.6 | 6.0 (5.1-6.2) | 4.8 | 8.6 |
  | 10 | 2.0 | 6.0 (5.8-6.2) | 4.8 | 8.5 |
  | 14 | 1.9 | 6.0 (5.8-7.3) | 4.8 | 8.6 |
  | 16 | 1.8 | 6.0 (5.9-6.4) | 4.8 | 8.5 |
  | 20 / 27 / 36 | 1.8 / 1.7 / 1.6 | 5.9 / 5.9 / 5.9 | 4.7 | 8.4-8.5 |

- **Bosses (HERO, the test's fight model: her blows half the fight, campaign skills of her level paid in stamina, her expected level = chapter floor + 1):** Kampe 1.1 -> 5.0 min, Echo 1.1 -> 5.5, c5 hound 0.7 -> 6.0, rising 0.25 a chapter to c19 eagle 0.3 -> 9.5, c20 Zeus 0.7 -> 20.0. MORTAL 3.2-5.7 (Zeus 12.4), TITAN 10.8-21.8 (Zeus 44.4). Survival on HERO: 8.8-19.5 landed blows to fall, 0-2.1 potions a fight (Zeus 9.4 in 20 min) with 1 in 5 attacks landing and her calm regen; boss damage left as it was. TITAN: 4.9-10.8 blows to fall, 10-39 potions (Zeus 103): the tier's own numbers (left to Roy).
- **Levels along the story (base level of the wild where the story sends her; her expected level):** ch1 (3): 3.8-5.1 both; ch2 (5): the valley 7.4-9.1 -> 7; ch3 (8): 8.7; ch4 (10): Acheron 12.7 -> 12; ch5-20 (11 -> 16): Elaia's wild 15.2 -> 11.2-16.2, chapter foes 15 -> 12-17, bosses 15 -> 12-18.
- **Verified (headless Chromium):** `CHECK=1 tests/camp_ttk2.mjs` 120/0 incl. online hash = master; `CAMGEAR=1 tests/campgear_ttk.mjs` 5/0 (bounds now 4.5-8 / story 4.5-9); `tests/campgear.mjs` 29/0 (online = master); `tests/difficulty.mjs` 39/0 (D19 divides out the campaign factor); `campaign_play` CH=5 and CH=12 HERO pass, 0 deaths; skills_{rog,wa,wiz}_data pass. online_mobs 63/0, attack_speed 17/0, hudbar 28/0, atkqueue 21/0; vitals 4 FAIL and shift_run 2 FAIL are the same 4 / 2 on master (campaign stamina / growth, not this work). A FAIR bot at level 11 (no skills, slower than her) took the chapter 5 hound to 28% in 7.4 min.
- **Perf:** one multiply per monster spawn; the road cap looks up the nearest place only before chapter 5 when a level is asked; nothing per frame.

## 2026-12-04 — Campaign equipment E: time to kill (Roy 03.12; branch `campgear`; CAMPAIGN ONLY)
- **Asked (Roy 03.12, Opus list 3):** "weapon numbers make little sense; monsters a bit hard to kill; fights should flow"; measure time to kill per weapon at several levels, before and after.
- **Measure:** `tests/campgear_ttk.mjs` (HERO; the game's own maths: `heroSheet` blow x the style's mean move weight x `weaponEdge` x the tier's outgoing multiplier vs the monster's max HP as spawned). Blows for a regular skeleton of her level / a story foe one level over her:

  | her level | before: start spear | before: story's weapon | before: on-level shop weapon | after: weapons of her chapter (reward / 2 optional) |
  |---|---|---|---|---|
  | 1 (ch 1) | 3.7 | 2.8 / 3.1 (morning sword) | 2.8 | 2.7 / 2.5 / 2.4 (story 3.0 / 2.8 / 2.7) |
  | 3 (ch 2) | 4.0 | 2.6 (Harbour Daggers) | 2.5 | 2.3 / 2.8 / 2.3 |
  | 6 (ch 3) | 4.7 | 2.8 (Philon's sword) | 2.2 | 2.7 / 2.6 / 2.2 |
  | 10 (ch 4) | 5.6 | 5.9 (Keres scythe) | 2.4 | 2.1 / 2.0 / 2.0 |
  | 14 (ch 5 / ch 12) | 7.2 | 7.6 / 8.4 (Tide Trident) | 2.1 | 2.0 / 2.5 / 2.0 · 1.9 / 1.9 / 2.4 (story 2.1-2.7) |
  | 16 (ch 20, story only) | 7.9 | 8.5 / 9.3 | 1.9 | 1.8 / 1.9 / 1.8 (story 2.0-2.1) |
  | 20 / 28 / 36 (ch 20 + quests) | 10.2 / 16.6 / 27.9 | 10.8 / 17.8 / 30.0 | 1.9 / 1.6 / 1.8 | 1.7-1.9 / 1.7-1.8 / 1.6-1.8 |

  Seconds (no crits) follow the blows: e.g. level 20 before 10.2 s with the Trident, after 1.5-1.6 s.
- **Change:** `js/campgear.js TIER` = .94 + .08 x rank + (relic .04 / epic .02): a campaign weapon is an on-level Normal catalog weapon of its category x that factor, at her level. Monsters unchanged.
- **Decision:** the brief's 3-6 blows would have made chapters 1-3 slower than the story's own weapons are now (2.6-2.8) and broken Roy's 27.11 rule (each weapon a bit stronger than the last); chosen: never slower than today at any point, ~2-3 blows throughout, a later chapter's weapon always the stronger. `CAMGEAR=1` checks 1.5-6 blows, story foes 1.5-6.5, rewards never slower than the story's weapon.
- **Verified:** `CAMGEAR=1 tests/campgear_ttk.mjs` 5/0; master baseline with `ROOTDIR=<master>` 1/0.

## 2026-12-04 — Campaign equipment B-D: own weapons, the Mimic's Cave, sets in every armourer (Roy 03.12; branch `campgear`; CAMPAIGN ONLY)
- **Asked (Roy 03.12, Opus list 2 and 4):** campaign-exclusive weapons (one reward after each chapter, once per save, + 2 more per chapter from shops / quests / monsters / caves), no online weapons in the campaign, the start spear as it is, the running-chest cave in the campaign; 3 sets per chapter sold conveniently by level across the map.
- **B (`js/campgear.js`, installed by `main.js` only when not online):** 60 weapons + 180 set pieces registered non-enumerable in `WEAPONS` / `GEAR` (no catalog list sees them), attuned to her level (`TIER`, see E), procedural models cut from the 17 set kits (`gearkit.js KIT.SET_KITS`, `gear_armor.js KIT.ARM_KITS`) in their own colours + motif parts, baked icons. Sources once per save in `g.flags.cg` (flag before item): chapter rewards (poll at 2 Hz; an older save gets the passed chapters' rewards in one toast), side errands `cN_q1/q2` (1-4: town quests), monster drops (4% / elite 20% / pity 30), bosses (`campaign/chapter.js C.boss` -> `bossDone`), chests. Hooks, all null online: `catalog.js setEquipHook` (set bonuses), `passives.js CAMP` (weapon passives, set combat bonuses), `drops.js setCampArms` (a rolled weapon becomes gear, a kill rolls no weapon, `chestWeapon` asks campgear), `rpg.js weaponEdge` reads `w.attune`. No catalog weapon: weaponsmith rack, trader, wandering trader (`encounters.js`), rotating shelf (`shopstock.js`), quest `forge` (`quests.js`: a piece). Story / quest weapons named as content stay.
- **C (Mimic's Cave):** the plain cave nearest Elaia is named "The Mimic's Cave" (map + door label); `mimic.js caveChest` always runs for `def.mimicDen`; its chest (caught or opened, `interiors.js` passes `def`) always pays a campaign weapon while one is left.
- **Keepsakes:** a chapter's reward is kept like the story's gifts (never sold or thrown); the optional weapons and every set piece are sold and thrown like any find (`dispose.js` / `toss.js` read `camFind`), and keep their own rarity in the item card (`catalog.js`). `tests/inv_drop.mjs` stocks campaign weapons in the campaign (it drew catalog weapons from `dropItem`, which the campaign no longer gives).
- **D (sets):** every armourer sells the shop sets of the last three chapters she reached (9 pieces) at the top of its list (`shops.js`); the quest / monster / boss sets come from those sources. 2-/3-piece bonuses: damage, defense, crit, move, regen (+healing received), crit damage, heavy, counter, flank, low-life and guard reduction, after-roll damage.
- **Perf:** per frame one compare (`tick`); the poll's lists are made once; a proc allocates only when it fires. Draw calls in Elaia's square with each weapon in hand (same still frame, after the rig batch): village spear 625, catalog swords 604-735 (noise of the scene), CAM weapons 614-627 (CAM_W023 pair 614, W058 620, W008 622, W020 625, W001 625, W060 627). Models: at most 51 parts a hand / 34 materials, the catalog's own maximum (test).
- **Verified:** `tests/campgear.mjs` (campaign + online vs master): see the E entry for the run.

## 2026-12-04 — Campaign equipment A: audit and binding of the 60 weapons / 60 sets (Roy 03.12; branch `campgear`; CAMPAIGN ONLY)
- **Asked (Roy 03.12, Opus list 1):** audit before building: the real level path, the start weapon, what chapters 1-4 already give, what V carries, the real weapon and monster sources; remap the package's 15-200 levels.
- **Audit:** `/mnt/project-files/serpents-oath/opus-1203/AUDIT.md` (+ `AUDIT-he.md` for Roy). Story-only player: L10 at the end of chapter 4, 14-16 through chapters 5-20 (foes follow her from 14); the story's own weapons stop at chapter 4 (Tide Trident).
- **Change:** `tools/campgear_data.mjs` binds `SerpentsOath_Campaign_Equipment.json` (ids kept, chapter from the `chapter` field) to the game -> `js/campgear/data.js` (families spear2 / sword2 / dualSword, required level 1/3/6/10 for chapters 1-4, 14 for 5-12, 15 for 13-20, rank 0-1, passives, kit + colours + motifs, Hebrew names, set bonuses without the 4-piece / wings). `tools/campgear_icons.py` bakes the concept icons (48 px WebP data URLs) -> `js/campgear/icons.js` (212 KB, loaded only by the campaign).

## 2026-12-04 — No rowing boats online; see-through only when over 70% of her is hidden (Roy 04.12; branch `boatsee`)
- **Asked (Roy 04.12):** (1) BETA ONLINE: remove the small boats you can row. (2) Only things that hide more than 70% of her, counted from her feet up, turn transparent: a small boat she rides, or a fence / wall she stands against, was fading although she was in plain view.
- **Change:** `js/vehicles.js`: `initBoats` returns with no boats online and the island boat is not made online (the campaign is unchanged; the ferries are ferry.js). `js/seethru.js hits`: for the hero, six rays at even heights feet -> head; the mesh counts as hiding her only when the lower five in a row are blocked (HERO_K / HERO_NEED). Cave signs keep the old rule. The instanced trees' GPU weight and the baked-prop local fade are unchanged.
- **Verification:** `tests/seethru70.mjs` 5/0 (wall over her fades; covers of her lower 2/6 and 3/6 do not; lower 5/6 does; a wall above her feet does not), `tests/see_through.mjs` 24/0. `tests/fade77.mjs` has the same one failure ("local: ...") on master. Not tested: a real boat ride, the online page itself.

## 2026-12-03 — Campaign: stamina instead of mana, no mana potions (Roy 03.12; branch `stamskills`; CAMPAIGN ONLY)
- **Asked (Roy 03.12):** "remove mana potions in the campaign; all skills pure STAMINA; tune it so spamming skills is realistic for a while but not for an hour; every skill a somewhat different STAMINA cost"; then: no mana bar at all in the campaign (online keeps it).
- **Change:** new `js/campsta.js` (installed by `main.js` only when not online). A skill's cost is now stamina: `skillrules.js` got a hook (`setStaRule`) so `s.mana` reads as the stamina cost in the campaign and every tooltip / shop / skill-window row shows it (the word swaps to Stamina / סיבולת through `i18n.js t()`). `skills.js castSkill` checks and spends `player.st` (the bar running and rolling already use); a refused cast flashes the ST bar (`g.onNoStamina`, at most every .3 s) and floats "ST". Cost = 2 + .2 x the mana the skill was written with (Emberbolt 4 ... Colossus Sundering 27); an ultimate = 40 + cooldown/20 (42-55). Pool = 120 + 5 per level above 10 (L10 120, L20 170, L36 250, plus 40% of gear's old mana bonus). Out of a fight the old 34/s; in a fight (or 4 s after a cast) 3.5 + .07/level per second, after .6 s without spending; a landed basic blow gives +1 (was +2 mana), weapon "wisdom" specials and the wisdom / insight passives give stamina. Sprint (fight only) and rolls draw on the same pool, so an empty bar stops all three.
- **No mana potions:** `rpg.js setCampNoMana`: never in a new satchel, the loot table, a shop's stock (`shops.js`, `encounters.js`), a quest reward/chest table (converted at install) or a drop (`dropLoot`); anything still handed over (`Hero.addItem`) and an old save's mana or combined draughts become drachmas at their buy price, once (a toast tells her). The HUD slot, the potion key (D-pad, key window chip) and `usePotion('mp')` are gone/inert. Combined (health+mana) draughts count as mana potions.
- **HUD:** the MP bar is hidden in the campaign; the ST bar takes its place (same grid cell, same height, with numbers), EXP spans the second row. The mana-potion slot is hidden. Level-up text shows the stamina pool.
- **Online:** untouched (everything gated on `g.campSta` / `isManaPotion` / the rule hook, none set online).
- **Numbers** (tests/camp_stamina.mjs steps campsta.js's own rules; casts at the 0.55 s gate, +1 stamina per basic blow every 1.2 s): L10 pool 120, fight regen 3.5/s; L20 170, 4.2/s; L36 250, 5.3/s. Typical skill (cost 9-13): 18-19 casts from full = about 10 s of non-stop casting, then about 0.4 casts/s (one per 2.5 s) for as long as she keeps at it (1400-1560 an hour against 6500 at gate speed); cheapest (4): 42-62 casts, 26-39 s, then 0.75-0.83/s; dearest (14 at L20, 27 at L36): 9-12 casts, 5-7 s, then 0.2-0.3/s; an ultimate (42): 5 casts. Sustained casting is partial, never at gate speed; it does not stop altogether (any regen allows a slow rhythm).
- **Verified:** `tests/camp_stamina.mjs` 48/48 (campaign L10/L20/L36 + online). Existing: hudbar 28/28, attack_speed 17/17, sell3x_dock 17/17, shopstock 48/48, skills_catalog 28/28, skills_wa/rog/wiz/190 data all pass. Same on master: pacing_sim (1 online check), shift_run campaign (2). Differences from master that are the request itself: tests/potions.mjs (mana drop chance and key-2 mana tier) and potions178 (campaign shop lists no mana / combined draughts) now assert the old behaviour.
- **Perf:** one `tick` per frame (a compare, no allocation), regen hook is a function call per frame; the ST number text is rebuilt only when the integer changes.
## 2026-12-03 — Campaign difficulty: MORTAL / HERO / DEMIGOD / TITAN (Roy 03.12; branch `difficulty`; CAMPAIGN ONLY)
- **Asked (Roy 03.12):** `SerpentsOath_Campaign_Difficulty.md` v1.0: four permanent tiers per save, a selector for new games and one for legacy saves, tier-scaled damage and boss health / attack rate / recovery, tier-only boss attacks for all 20 bosses, tests D01-D20, a memory record.
- **Change:** `js/campdiff.js` (the one catalog, validation, resolver; pure data, never imported by online). `js/save.js` (`campaignDifficulty` field, `chooseDifficulty`, mirror + one-time legacy backup, `save()` ignores the field). `js/home.js` + `style.css` (selector, confirm dialog, legacy selector, save-card tier line and strip). `js/main.js` (`g.camp` set only by campaign starts; online and the title reset it). Damage scaled once each way in `entities.js` (`Player.damage` by source category, `Enemy.damage` for everything from her side; boss HP once in the constructor); `cat` added at boss damage sources. `js/campaign/cboss.js` + `cbvariants.js` (wind-up rate with a 0.6 s floor, recovery, MORTAL's simplified profile, DEMIGOD+ / TITAN-only attacks for the 16 data-driven bosses); Kampe, Echo, the Kraken arms and the Hades trial get the same through their own hooks.
- **Decisions:** scripted / pierce / percentage-of-health blows are never scaled; unlabelled damage sources count as regular monsters; zone delays and dash speeds are not rate-scaled; chapters 1-2 have no boss encounter; `c_easy` (Story setting) untouched; `?diff=` is a nosave dev start only.
- **Perf:** the hooks are constant-time multiplies on existing paths; no allocation per frame, no new draw calls (the selector is static DOM/CSS).
- **Verified (headless Chromium, NODRAW=1):** `tests/difficulty.mjs` 39/39 (D00-D19 incl. HERO = master damage and boss HP, online untouched); `save_ambiguous` 12/12; `v31b_home` 85/85; `loadfade` 11/11; `loadmusic` 8/8; `enter_cue` 13/13; `campaign_play` ch5 TITAN and MORTAL and ch12 TITAN: chapter played through, 0 deaths, 0 page errors. Existing tests that click New Game now pick HERO first (`loadfade`, `loadmusic`, `enter_cue`, `v31b_home`; their saves carry a difficulty): that is the asked-for flow change, not a regression. Selector and save-card screens viewed in English and Hebrew at 1280x720. Not done: no human playthrough of the new boss attacks; no frame-time measurement.

## 2026-12-03 — A magical sound for entering the game (Roy 03.12; branch `magicsfx`; campaign + online)
- **Asked (Roy 03.12):** "the sound of entering the game, from the home screen and in ONLINE from the character select, sounds like a door opening; make it more magical."
- **Found:** online `sanctuary.js enter()` played `door_temple` (the bronze temple door). The campaign home (`home.js enterWorld`) played no entering sound at all (only the veil and music).
- **Change:** new synthesized SFX `enter_world` (`audio.js`, next to `portal_enter`): a rising pentatonic bell run over an airy filtered-noise swell, a high chord bloom and a few sparkles, ~1.2 s, nothing under ~500 Hz, same sfx bus (mute / volume / reduce settings apply). Played once in `home.js enterWorld` (New Game, Continue, the hold-to-delete restart; guarded by `st.leaving`) and in place of `door_temple` in `sanctuary.js enter()`. `?oldenter=1` brings the old behaviour back (online: the temple door, campaign: silence). Nothing else changed; no audio files added.
- **Perf:** one-shot, played at a button press (about 20 short oscillators for 1.2 s); no per-frame work, no draw calls.
- **Verified:** OfflineAudioContext render and the page test `tests/enter_cue.mjs` (see the hand-back for numbers).
## 2026-12-03 — Foe heals no longer show green where her red number is hidden (Roy 03.12; branch `dmgcolor`)
- **Asked (Roy 03.12):** "sometimes when monsters hit her it takes her health but shows GREEN numbers instead of RED; make sure the DMG number system works."
- **Cause:** a drain monster (strix, leech/pounce kinds, ...) that lands a blow calls `Enemy.onHitV`, which floated its OWN heal `+N` as kind `heal` (green) over itself at the same instant. `main.js hideNum` hides only the combat kinds (dmg/crit/hurt/miss/burn/poison), so in the campaign (Roy 27.11: no damage numbers) and online with the dmgNums pref off, her red `hurt` number was hidden and the monster's green number stayed: a hit that costs health showing only green. A healer's pack heal (`healPack`) and the underworld drainer (`underfoes.js`) did the same.
- **Change:** those three foe-heal floats pass `{ foe: true }`; `hideNum` hides a numeric `heal` with `o.foe` when numbers are off (campaign / pref). Her own heals, EXP, words and every visual style are unchanged; online with numbers on still shows the foe's green heal over the foe and her red blow. All other kinds/colours audited (hurt = glyph row b, which is the sheet's red row, `.ft.hurt` red; guard pass-through stays the grey `miss`; no pooled elements: each number is a fresh span). No combat maths touched. Shared code: online with the pref off also hides foe heals.
- **Verified:** `tests/dmg_numbers.mjs` (every hero-damage and heal source, campaign-hidden rule).
## 2026-12-03 — Satchel double-click use, drag onto the HUD bar, a still HUD (Roy 03.12; branch `invuse`; campaign and online)
- **Asked (Roy 03.12):** double-click anything usable in the satchel uses it (online too); drag it onto the bottom HUD; the HUD must not
  make any unnecessary reaction or movement.
- **Found already in place (not rebuilt, RULE ZERO):** the satchel's double-click (`ui.js wireGrid`, two clicks within 500 ms = the same
  `actOn` as the Use action: same checks, cooldowns, toasts, eating animation; a double-tap on touch is two clicks, so the same path) and the
  drag onto the bar (`ui.js dndDown` -> `dragdrop.js` -> `quickbar.js`: the "+" slot / a quick slot / a potion key; icon, count, own key
  `quickN` in keys.js, kept in `flags.quick` = the world save in the campaign and the online record). Both verified with the real mouse in
  `tests/inv_dblbar.mjs` (3 quick clicks = one use; gear is left alone: its double-click equips exactly as before).
- **HUD audit, changed:** (1) `main.js syncHud` (every frame) built the stats key as a joined array and ran `bar.view()` + `ui.setQuick`
  (JSON.stringify of the list) + `keyPotion` x2 (`bestPotion`: spreads/maps/filters) every frame, with no change check: the stats key is now
  four numbers, the quick slots and the two potion keys refresh at most every 100 ms (or at once on `force`: drink, drop, key change, icon).
  (2) The "+" slot appearing at the start of a drag widened the centred bar and slid every slot ~35 px left (style.css, end of the quick-slot
  block): the bar's centre now moves half the new width back (`translateX(calc(-50% + 32px * --hudk))`; 28 px on small screens), no slot moves.
  Not touched (they are intended signals, no gratuitous trigger): the recast pulse, the ULT glow when ready, the potion flash on gaining one,
  the cooldown rings, `skillsKey` (built each frame so rings stay smooth; unchanged).
- **Measured (page, 5000 calls, `syncHud()` with two quick slots bound, nothing changing):** master 6.2-11.0 us per call (median 8.4), now
  1.4-2.9 us (median 1.6); per-frame allocation in that path removed. Bar DOM mutations in 2 s idle: 0 (before and after).
- **Tests:** new `tests/inv_dblbar.mjs` (44 checks, campaign + online + Hebrew layout identical to English). Pictures:
  `/mnt/project-files/serpents-oath/invuse-1203/`.

## 2026-12-03 — Campaign skills spread over the levels (Roy 03.12; campaign only)
- **Asked (Roy 03.12):** "the campaign's skills should be more graded: almost everything opens at level 10 at the start; one skill every few levels."
- **Cause:** `campv4.js` gave every skill `lockLvl: 10`, so every skill she owned opened at level 10 (the data's campaign level only set its power).
- **Change:** `lockLvl` is now the skill's own campaign level (never under 10), and `campv4data.js` spreads the 30 skills one per level or two from 10 to 36 (Bronze Aegis 10, Bronze Thrust 11, Lion's Leap 12 ... Spiral Cataclysm 36), the last ultimates unchanged at 40/45/60. The gift/lesson order follows the story (ch2 gifts 14-16, ch3 19-21, ch4 25). Power per skill follows its level as before (`tierK`). Online untouched.
- **Verified:** in the page (lvl=20): the 30 skills' lockLvl = their levels, 0 page errors.

## 2026-12-02 — Story guide: Story section in the quest windows, gold mark for chapter goals (Roy 01.12; branch `story-guide`)
- **Story section (campaign only):** the quest log (U, `questlog.js storySec`) and the satchel's Quests tab (`ui.js storySection`)
  now open with a Story block: the chapter's name (`story.js view()`, `CH_NAMES` for prologue-ch4, `story.chTitle` set by
  `campaign/chapter.js` for 5-20), "Now:" the HUD objective (`ui.objectiveText()`), and a line that the gold mark / minimap star
  lead. The quest lists below are unchanged (the existing "The story" line/row stays). Strings he/en in `i18n.js UI.story*`.
- **Gold mark for chapter goals:** `main.js objectiveTarget()` falls back to the story's goal (`story.goal`) from chapter 3 on, in
  the open world, when no step set `g.markTarget` (the way back into a chapter stage, the gate to the Underworld, Charon's boat,
  the storm over the island). Same GoalMark object, no new draw call, no per-frame allocation. Never online (`isOnline()`).
- **Objectives made concrete:** ch3 "Keep going down", "Go on into the depths of Tartarus", "Go back down through the gate";
  chapter.js "Go back to where the story waits"; ch5 "Go on through the ruins"; ch13 "Follow the lamplight"; ch17 "One thread
  ... is not gold"; ch18 "Clear the way for them", "The second line, by the door" (+ gold mark on the two fight spots);
  ch19 "Climb the trail"; ch20 "The Gate of Hours", "Go to him".
- **Tests:** see the hand-back (questmarks, quest_ui, campaign_play with an objective-coverage hook).

## 2026-12-02 — Combat feel (Roy 01.12 A, B, C; branch `combat-feel`)
- **A (campaign + online): snappier blows, same attack speed.** `combatfeel.js SNAP.k = .68`: a basic melee blow's move
  (`entities.js startMove atkDur`: keys, hit frames, step in) plays in .68 of the gap between blows; the gap (`atkGapT`, `catalog.js
  blowGap`) is untouched, so she holds/recovers for the rest. Hits stay on the keyed strike (hit frames are move fractions). Bows,
  wand orbs, the online basic spell and the charged strike keep their length. `models.js bodySwing` sizes the body turn by the
  blow's slot (`st.snap`), not the shorter move. Measured (campaign, lvl 40, held clock, 10 s mashing, blow-start gap s before ->
  after): sword 1.0037 -> 1.0037, maul 1.0111 -> 1.0111, spear 1.0148 -> 1.0148, daggers .9917 -> .9917, scythe 1.0148 -> 1.0148,
  axe1 .9700 -> .9700, sword2 .9683 -> .9683; press-to-first-hit (frames) sword 13 -> 9, maul 22 -> 15, spear 17 -> 12, daggers 11 -> 7.
- **B (shared): weapon motions.** `models.js KIND_KEYS` (rig.wkind from the weapon id in `equipWeapon`): a scythe's loop thrusts
  become forehand/backhand sweeps (the polearm's own sweep keys, played both ways); a one-handed axe's straight stab (blade pose 3)
  becomes a downward chop (the charged chop's keys, no body sweep). `sweepOf` reads the same keys, so the hit test follows the motion
  (scythe: an arc of the style's own half-angle instead of a thrust strip; reach, arc number, damage, hit frames unchanged). Swords,
  great weapons, spears, pairs, daggers, staffs and bows were reviewed and keep their motions (already cuts / sweeps / thrusts).
- **C (campaign only): mini dash + bigger blow.** `combatfeel.js DASH`: the step in of every basic melee blow is .85 m standing
  (.45 m walking), done by the strike, through `Actor.moveBy` (walls/slopes stop it) and `lungeDist` (stops short of a foe); none
  into water deeper than .35 m, mounted or on a boat. Measured: .35-.40 -> .85 m per blow. `anim.big = 1.3` scales the DRAMA extra
  and the body swing. Online: `anim.big = 1`, no dash.
- **Perf:** no draw call, no per-frame allocation (keys built once at load; one module number per posed rig).
- **Tests:** `tests/attack_rate.mjs` now checks the slot (atkDur / SNAP.k and atkGapT = blowGap). Same failures as master in
  multihit (SKL-091 lines), guard_pose (3) and motion (9, identical numbers); hitreact crashes on both (needs its own server).
  Strips: `/mnt/project-files/serpents-oath/combat-1201/{sword,axe,spear,scythe}_{before,after}.png`.

## 2026-12-02 — Optimisation: shader warm-up under the loading screen, hit glow kept merged (branch `optimize`)
- **Asked (Roy 28.11):** "optimize the game to the max" (frame time and hitches); nothing may look or play different.
- **1. Programs made in play (`main.js warmWorld`, `citykit.js Crowds.prebuild`, `rigbatch.js rigProbes`):** under the loading
  screen the start town's crowd and its figure batches are built (hidden, out of play until `update()` would have built them;
  `?crowdpre=0`), the effects' probes (idleWarm's, 1.2 s into play before) are compiled with the world, and tiny probes of every
  material the rigs' merges draw with (pixel-shaded twins, skinned twins, atlas looks, merged outline, merged shadow depth) are
  drawn by the loading screen's frames (main and shadow pass) and kept. Chapter-1 walk from Elaia (scratch `hitch.mjs`,
  SwiftShader, 60 s): programs linked inside a game frame and blocking it (frames with >100 ms of link waits) 19 programs in
  12 frames (~7.0 s of stalls) -> 10 in 8 (~3.9 s); all programs made in play 34 -> 25 (the rest: see-through twins, compiled
  async; rig looks of rigs not there at load; a cut-out caster's shadow; an effect's points).
- **2. Her hit glow (`entities.js Player.flashBody`, `rigbatch.js GLOWB`, `?norbglow` = as before):** the glow swapped every part's
  material for an emissive copy and back, re-merging her at every hit and, after a few hits, leaving her parts to draw by
  themselves. Merged parts now keep their material and the merged meshes draw in an emissive twin (same emissive white x the
  glow's strength, no emissive map, same program). Glow every 8 frames for 240 frames (Larisa field, 4 monsters): draws median
  143 / p90 151 / max 153 -> 44 / 51 / 59 (idle 38-39). Monsters' white blink was already drawn merged (perf86) and is unchanged
  (47 / 50 / 53 during sustained hits, before and after). `tests/perf_combat.mjs` c: same pixels as the flash copies, no re-merge.
- **3. Shadow-merge upload spread:** not done (time).
- **Verified:** perf_combat 12/12 (new c: glow pixels old vs new 22 px of 230k, noise 0; no re-merge over ten glows), perfhud
  40/40, loadfade 11/11, freeze 13/13, city_levels 62/62 (a first run failed the online cave count once, flaky), see_through
  24/24 (two earlier runs under a busy lock failed 3 timing checks; master and this branch passed on rerun), skills_*_data
  pass. Failing the same on master: rigbatch_scene221 (title-scene pools 0), npc_overlap (online rhodos), vitals (campaign HP).

## 2026-11-28 — Prologue scenes and talking faces (Roy 27.11 list, items 1-5 and 7; branch `scenes-talk`)
- **1, 2 (Roye's "crossed arms" in the yard and at the washing):** `story.js yardChores`: his hands mend the net each at its own
  end of the tear (the left hand was always sent to the far end: arms crossed); when the mending stops his upper-arm twist and
  elbows are eased back (`animateRig` eases only the arm's swing, so the reach's twist stayed: forearms folded across his belly
  for the rest of the evening).
- **3 (the blow throws Roye):** a short arc off his feet (arms out, legs up), landing on his back with the thud and dust, a small
  bounce of the upper body and a skid, instead of sliding sideways while tipping over (`roye.y`, `H.fly`).
- **4 (the knight shoves Val):** her guard and the stagger are a fighter's crouch (knees bent, hips ~17 cm down, weight forward,
  fists at the chin, the lead one out); the blow rocks her back only a little.
- **5 (the knight takes Roye):** he holds Roye out at his right side and a little behind (`DRAG`), so Roye is dragged beside the
  cape's edge, not through it; the grab spot moves with it.
- **7 (campaign and ONLINE):** `models.js talkFace` (`TALKFACE`, `?talkface=0` = as before): while a rig's line is on screen
  (`anim.say` from `main.js lifeSigns` / `poi.js`; online NPCs' `st.talk`) the mouth opens and closes in small irregular beats,
  brows lift a little on some beats with the eyes a touch wider, an occasional blink; eases back after the line. Moves the
  existing mouth pivot, brow patches and eye pivots: no mesh, no draw call, no per-frame allocation (one small record per rig
  on its first line). The dialogue portrait is still shot every 1.5 s with the mouth at rest (unchanged).
- **Perf:** no draw added (nothing new is drawn); the per-frame work is a few multiplies for rigs that are speaking. Not
  measured with `tools/perf158.mjs` (no scene in it has a conversation).
- **Verified:** see the hand-back report (prologue played headless, before/after pictures; nearest tests).

## 2026-11-28 — Stutter fixes (Roy 27.11 items 6, 8, 14; branch `stutter-fix`)
- **Asked:** high FPS but hitches (1% low 24.8 ms, worst 231.6 ms), worse with Ctrl x1.5; "another Val" in the temple where the first skill is bought.
- **Causes found (headless profile + per-frame timing, `long frame` attribution):**
  1. The satchel figure (`pvstill.js`, its own scene) was still in the rig batch: every main frame synced it and the pools drew
     it in the world at that scene's origin, which is where a temple's interior stands (probe: 4 pooled parts of a rig of another
     scene in view inside the temple, 0 after). The title screen's Val (`homescene.js`) stayed in the batch the same way.
     Fix: `rigbatch.js` draws/pools only rigs of the scene being drawn (`?rbscene=0` as before); `pvstill.js`/`homescene.js` release theirs.
  2. `props.js` kept a baked mesh's two materials in `userData` (ctOn/ctOff); three's `clone()` JSON-copies userData, so every
     town prop clone (`poi.js instance`) wrote the materials out and PNG-encoded their textures (`toDataURL`): 44 encodes on the
     chapter-1 walk, 3-300 ms each (a 718 ms frame in the profile). Now a WeakMap by geometry (`texArrSet` works on clones too).
  3. Entering a temple let go of the whole town's people and crowd; walking out built them again in a burst (10-50 ms a villager).
     Now kept (asleep, out of sight) while inside a realm (`poi.js`, `citykit.js`; `?realmkeep=0` as before).
  - Ctrl x1.5 (`main.js`): only scales dt (one update per frame, no double step); it makes her cross streaming/town builds faster,
    so the same build hitches come more often. Shader programs first drawn in play (36 on the walk, `getProgramParameter`
    waits) were measured but not changed: on SwiftShader they dominate; Roy's GPU needs its own benchmark to size them.
- **Numbers (headless, DRAW=0, Ctrl x1.5 on, prologue morning: satchel with figure, Elaia temple in and out; master 8574a64 -> branch):**
  frames >33 ms 17 -> 15, >50 ms 10 -> 8, worst 419.6 -> 302.4 ms; after leaving the temple >33 ms 1 -> 0, worst 53.6 -> 26.2 ms
  (townsfolk 123 -> 25 ms); frame gaps >50 ms 69 -> 38. One run each (noisy; the start-up town spawn dominates both).

## 2026-11-28 — Entry page wide, select heroes off the edge, softer blows (Roy 27.11 items 15-16; branch `login-sfx`)
- **Asked (Roy 27.11):** 15. blue areas at the sides of the entry page: widen the landscape to the sides; on the online select the heroes stand too close to the screen's edge. 16. the attack sounds sound like a gunshot (the campaign).
- **Entry page (`js/home.js`, `js/homescene.js` `pad`/`SIDE_MAX`, `style.css` `.hwide`):** a window wider than 16:9 shows the harbour carried on behind the stage at its scale (sky, stars, clouds, far isles, V's cliff running on to the right, the rail's shade carried on at the left); the stage's own picture is its middle. Up to 32:9. 16:9: the stage's canvas pixel for pixel as on master (hashed). Shared with the online sign-in page (same `createHome`). The faint frieze along the foot stays the stage's width.
- **Online select (`js/online/sanctuary.js` `WIDE_M`/`WIDE_PAD`, `temple.js` / `backdrop.js` `pad`, `style.css` `.swide`):** wider than 16:9 the select shows at least 200 stage px more on each side instead of filling the width by cutting top and bottom; the sides are the temple's left end, the court, the land and the sky drawn on (not the blurred fill). Heroes' centres, 1720x720 (21:9): leftmost 119 -> 296 px from the edge, rightmost 399 -> 509 (3440x1440 is the same picture at 2x); 2560x720 (32:9): 439 / 756 as before (it was already height-bound) but the blurred sides are now drawn scene. 16:9 and the creator: as before (temple and backdrop canvases hashed identical to master). The temple's 21.11 right shift (`tdx 28`) is kept. Not drawn on the sides: the Medusa emblems in the metopes left of the stage.
- **Blows (`js/combatsfx.js` `CAMPAIGN_TONE`, `makeZbang(ctx, soft)`, `Pack.play` `att`/`eq`/`comp`; `?softhit=0` = as before):** campaign only (`isOnline()`; the pack is shared with online, which is unchanged, as is FAMILY_TONE's dagger). The impact: 8 ms fade-in, low shelf -7 dB at 280 Hz, -6 dB at 3.2 kHz, high-pass 90 Hz, low-pass 6 kHz, a per-voice compressor (-34 dB, 4:1, 2 ms) then 0.6; the thump without its click, slower rise, 0.3 of its level, high-pass 110 Hz; the swing 1.25x. Monsters' body/hurt/death untouched. Measured (OfflineAudioContext through `Pack.play`, 8 families (all but the dagger), blow on fur / flesh, mean): energy under 200 Hz 22.5 -> 11.1% / 21.8 -> 11.9%, 2-5 kHz 1.0 -> 0.5% / 2.1 -> 1.1%, crest 17.2 -> 14.7 / 16.7 -> 14.8 dB, peak -7.8 -> -9.1 dB, RMS -25.0 -> -23.8 dB, length .40 s both; swing RMS -16.3 -> -15.6 dB. Families keep their own files and spectra (centroids on fur 453-505 -> 507-543 Hz). `?softhit=0` and `mode=online`: identical numbers to master.
- **For Roy:** `/mnt/project-files/serpents-oath/login-1127/` (entry and select at 21:9 before/after; `attack_sound_{before,after}.ogg`: sword, great axe, spear, each a swing and a blow on a boar).
## 2026-11-27 — Campaign balance, Roy's items 9-13 (CAMPAIGN ONLY; branch `camp-balance`, not merged)
- **9, run only:** outside towns (and temples) Val always runs, from the first step, at 90% of the old top run (8.07 -> 7.26 m/s,
  `runblend.js CAMP_RUN`); in a town she walks (6.21 m/s); no Shift sprint on foot, no 3 s ramp (`entities.js CAMP_ONLY_RUN`). The
  Shift action's name reads "Mount / boat boost" in the campaign too (`keys.js`). Online: `ONLINE` paths unchanged.
- **10, skills:** the campaign's skills are v4 skills (`js/campv4data.js` the map, `js/campv4.js` the runtime, loaded by main.js only
  when not online): 30 skills (23 warrior, 7 wizard damage calling): 18 story / quest gifts in the old ones' places, 12 temple lessons,
  numbers by the campaign's Path-of-Ascent rule at a campaign level, all locked under 10; old saves convert on load (`rpg.js
  setCampRemap`), grants by an old id give the successor (`main.js learnSkill`), temples teach the lessons in place of the old book
  and the Path (`shops.js`), the skills window lists only the new set. Charge and RISE kept. `installWA` runs in the campaign with no
  server (Brothers of the Phalanx).
- **11, weapons:** the story's weapons in order, each ~6% over the last by the catalog's damage a second (`js/campweapons.js`;
  `weapons.js CAMP_GIFT_K` for the forged Scythe of the Keres).
- **12, damage numbers:** hidden in the campaign (`main.js DMG_NUMS_OFF`: dmg / crit / hurt / burn / poison numbers); EXP, heals,
  words and the monsters' health bars stay. Online follows the dmgNums pref as before.
- **13, levels:** every level gives her power +.10 and max HP +30 (was +.06 / +18; `rpg.js CAMP_GROWTH`, set by main.js in the campaign);
  monsters unchanged. PROGRESSION.md "Campaign hero growth".
- **Tests:** see the hand-back (campaign_play FAIR=1 / GOD=0 options added).

## 2026-11-27 — Version 1.271126 (round 55), launcher 1.7.9 (unchanged)
- **Asked (Roy 27.11):** build our package and give all the SQL to run.
- **Changed:** `js/update.js` `BUILD_VERSION` 1.251126 -> 1.271126 (named for the day it is published), `BUILD_ROUND` 54 -> 55. The launcher did not change.
- **In it since 1.251126:** campaign chapters 5-20, idle arms + lighter dagger sound, rogue daggers at the hip, online clothes kept on entry, masters' towns (houses moved, robes, draw calls), Roye fights lightly, the Warrior/Archer, Rogue and Wizard skill reworks (online), food draughts eaten.
- **SQL (in this order):** `20270101100000_skills_war_arc`, `20270102100000_skills_rogue`, `20270103100000_skills_wizard`.

## 2026-11-27 — Wizard skill rework, 56 skills (Roy 27.11: "Wizard Skills"; BETA ONLINE only; branch `skills-wiz`)
- **Added (the rogue's way, `docs/skills-rework.md` section 12):** `js/skillsv4/rework_wiz.js`, `js/skillsv4/wiz/` (`wiz_data.js`
  the one table, `runtime.js` = `g.sv4wiz`, `sfx.js`, `icons_data.js`), `js/skillsv4/skills/wiz.js` (the behaviours; Emberbolt is
  `b07.js`'s as it is), `js/skillsv4/sheet_wiz.js` (fourth icon sheet, `tools/skills_wiz_atlas.mjs`), `tools/skills_wiz_sql.mjs`,
  migration `20270103100000_skills_wizard.sql` (setup.sql regenerated), tests `skills_wiz_data`, `skills_wiz` + `skills_wiz_cases`,
  `skills_wiz_sql`; test map rows.
- **Changed (small hooks):** `js/skillsv4/{index,registry,ticks,icons,online}.js`, `skills/index.js` (the wizard's 72 records
  swapped for the 56, each keeping its calling; retired list; fourth sheet; stand-in refund), `js/online/jobs/partybuff.js` (her
  party blessings, `wiz_*` messages, clamped to the skill's numbers on the receiving page).
- **The calling:** job 1 is shared (8); from level 40 the job hall's existing choice (`g.jobs.path`: hecate = damage, asclepius =
  support) gives 8 / 8 / 6 / 2. The server's `learn_v4_skill` already refuses the other calling (`PATH_INVALID`).
- **Existing characters:** Emberbolt (SKL-120), Arcane Transit (SKL-128), Luminous Transit (SKL-160) kept at no cost; 69 retired,
  paid back once by `skills_v4_sync` (45 more pre-v4 orphans); 53 new ids SKL-271..323.
- **Icons:** 17 of the game's own wizard icons reused as they are (Emberbolt, Arc Ripple, Hourglass, Aether Shield, Spell
  Ascendant, Forked Thunder, Conclave, Arcane Transit, Beyond the Elements, Astral Precision, Chains, Living Embers, Luminous
  Transit, Aegis of the Fellowship, Tree of Renewal, Blessing of the Muses, Absolution); 24 adapted (an old cell recoloured with
  the skill's marks), 15 drawn new over a softened old cell, all waiting for Roy's eye (`wiz/icons_data.js`). Checked against the
  warrior's, archer's and rogue's sheets: five that fell short redrawn in the same pipeline (new ops `drake`, `wings2`, `halo`,
  `roots2`, `ray` in `tools/skills_wiz_atlas.mjs`): Drakon of the Four and Eclipse Drakon (a horned dragon's head and wing),
  Wings of Salvation (layered feathered wings under a halo), Roots of Gaia (glossy roots in leaf), Pilgrim's Ray (a ray of light).
- **Looks (visual pass, Roy: "higher jobs more impressive"; the same prims: `vfx.js` pooled sprites, `glow.js` arcs, beams,
  walls and the shared particle draw, the kit's ground decals):** jobs 3-5 got layered timing (a gathering, a burst, a held
  effect, a finisher), turning ground sigils and rising walls of light. Wings of Salvation: two feathered wings that unfurl and beat
  with each strike, a halo, feathers. Eclipse Incarnate: the twins spiral up and merge; a light-and-night being before a turning
  eclipse with a gold corona. The Drakons: a larger outlined dragon (wings, horns, tail) that beats its wings, a breath cone and
  burst on each blow, a summoning sigil and walls (Eclipse: night violet with its colour, a scorch). Calligraphy: three ink strokes,
  an ink sigil and stain, ink waves outward. Brushstroke: two crossing strokes and paint splashes. Canvas: a sigil under her, a
  canvas sigil under each monster, the stroke falling from above. Stone Sanctuary: stone erupting, a pale crack ring, turning
  shards. Gorgon: the gorgon's head rises and stares, a green wave, cracks under the stoned. Phoenix: a larger phoenix born from a
  burning mark; Apotheosis: the great phoenix under her, a burning floor, walls of flame. Celestial Descent: a sigil, a held halo,
  falling beams. Worldtree: grows in and sways, a sigil, a pillar and falling leaves.
- **Not changed:** the campaign, the warrior's, the archer's and the rogue's kits, the damage cap's data (`capdata.js`).
- **SQL:** `20270103100000_skills_wizard.sql`, to run BEFORE publishing, after `20270102100000_skills_rogue.sql`. Nothing was run
  against the live project.
- **For Roy (PROPOSED readings and TBD numbers taken by default, all in `wiz/wiz_data.js`):** "visible monsters" = 22 m round her;
  Beyond the Elements counts every element but fire / water (ice) / earth / air (wind) / physical; the per-level passives (Well of
  Aether +50 mana, Beyond the Elements +1%, Astral Precision +0.1 pp) count the levels gained after they are learnt; Spell /
  Conclave Ascendant: one charge at a time, the next DAMAGING cast (never a normal attack), waits 30 s; Critical Reprise: once a
  cast, never an ultimate, the long waits, a companion or a burn; the Hourglass slows everyone inside (monsters, her, her party);
  mana shields 1 mana a point, Transposition in the Shield's place (never both); Stone Sanctuary's 30% comes evenly over 5 s, any
  action or 0.35 m of movement ends it; Chains / Gorgon: a boss is slowed, never locked or stoned; Line of Exile does no damage;
  Canvas executes a non-boss at or under her level, above it 6 BEU less 1% a level (50% at most); Living Embers and Twin Prey
  carry over to the dragon; Phoenix Apotheosis: three casts within 20 s (.8 s apart), then 120 s; Drakon colour rolled once by the
  server (offline: red); Eclipse Drakon x2.5; Mercy of Hestia 5% of max HP; Aegis = +20% of each one's own defense; Aether Economy
  = 20% of a skill's mana back at the cast; Circle of Mercy heals TO 90%, raises no one; Tree of Renewal +80% of her existing
  health regeneration near it; the Waygate only in the open world, away from a town, the far gate at the nearest town square;
  Burden of Atlas she x1.2 only; Verdant Swiftness walk and strikes x1.6; Breath of Aeolus 30% of max mana over 6 s; Blessing of the
  Muses one EXP boon at a time (the stronger stays), the hour the server's; Absolution clears slows, snares and damage over time;
  Wings heal her, her party and escorted figures; the Twins come by themselves (the white heals her 1.5% every 2 s); Eclipse
  Incarnate: every monster of her world, a boss takes 3 BEU, the 420 s wait the server's. Cooldowns where the document has none:
  owl 30, hourglass 20, shield 90, ascendant 30, conclave 45, helios 30, chains 25, exile 15, phoenix 45, sunfire 60, apotheosis 120,
  sanctuary 60, gorgon 60, canvas 120, drakons 60, hestia 8, aegis 60, economy 90, circle 90, tree 300, gate 300, transposition 90,
  burden 60, guardian 60, swiftness 40, worldtree 120, aeolus 60, absolution 30, wings 120 s. Every BEU, radius and duration Roy
  did not give is a `TBD` there, tuned on the warrior's, the archer's and the rogue's v4 numbers.
- **Limits (for Roy):** the other players do not see her companions (as the archer's eagle); the gates are hers and her party's
  only (no server portal); a party member's gate is taken only when it leads to a town square and opens within 40 m.
- **Performance:** one wrapper each on `core.strike` / `core.dot`, `g.items.post`, `g.playerHit`, one `hurtMods` entry, one
  updater; companions and zones on `prims.js persist`; standing things are pooled sprites (one draw each); no lights, no per-frame
  allocation. Draws a cast's own pieces add mid-cast (headless, the draw on, `SHOTS`; now counting her standing pieces outside the
  kit too, `userData.wizLook`): Phoenix +2, Apotheosis +3, Stone Sanctuary +2, Calligraphy +5, Brushstroke +2, Gorgon +2, Canvas +8,
  Drakon +2, Eclipse Drakon +2, Worldtree +3, Celestial Descent +8, Wings +6, Eclipse Incarnate +3 (rogue for comparison: Seven
  Shades +3, Inferno of the Void +2). OPEN (the game's own, any profession, not changed here): a monster struck again and again
  draws its rig part by part: each blow's white blink swaps every part's material (`entities.js` `Enemy.damage` /
  `restoreMats`), and `rigbatch.js` `RigBatch.flip` takes a part that changed more than `FLIP_MAX` 6 times in `FLIP_WIN` 90 frames
  out of the merge to draw by itself with its outline hull until 90 quiet frames. One blow on many is fine (`flashOn`: 2-3 draws a
  monster). Measured on master (skeletons, headless): one blow on 8 at once 117 -> 145; 8 blows on the same 8 in ~1 s 193 (the
  8 alone 72); back to 108 two seconds later. In the wizard's test with 10 pinned foes x 8 ticks (Celestial Descent) the view is
  534, 306 of it those foes' parts and hulls; `hitfx.js` sparks are 3-4 draws (not 64-100: the test counted live sprites).
- **Verification (after merging master, 27.11):** data `skills_wiz_data` 138/0, `skills_rog_data` 119/0, `skills_wa_data` 207/0,
  `skills190_data` 38/0; SQL (local Postgres) `skills_wiz_sql` 36/0, `skills_rog_sql` 37/0, `skills_wa_sql` 32/0, `skillsv4_sql`
  27/0; browser with the 3D draw: `skills_wiz damage` 43/0, `skills_wiz support` 45/0, `skills_rog` 41/0, `skills_wa` 91/0,
  `eat_anim` 27/0; `skills_wiz_atlas --check`, `skills_wiz_sql --check`, `make-setup --check` up to date. SHOTS runs (pictures and
  draws): every sampled cast's own pieces 2-8 draws; the whole view over 100 only in the multi-tick crowd moments above.

## 2026-11-27 — Food draughts are eaten, not drunk (Roy 27.11: "whatever looks like it is eaten and not drunk needs an eating animation"; branch `eat-anim`)
- **Added:** `js/eatfood.js` (which draughts are food, by the package picture they wear: 22 of the 51 pictures, 19 live + 3 of the
  ladder behind its flag; the shape and colours held), `models.js` `eatPose` / `makeFood` / `setFood` (the hand to the mouth,
  two bites with the head dipping and the mouth opening, the food shrinking after each; one six-slot group per rig made on the
  first meal, at most 3 meshes shown, the flask hidden), `main.js` `eatBites` (the map's crinkle as the crunch, no new audio;
  5 pooled crumbs per bite), test `tests/eat_anim.mjs`, `online_looks.mjs` section 6, a test-map row.
- **Changed (small hooks):** `main.js usePotion` sets `anim.eat` (the potion gulp sound only for drinks), `exppotion.js` clears it,
  `online/realtime.js` sends the draught id as the drink act's 4th field, `online/avatars.js` plays it (an older client ignores it).
- **Not changed:** the drink's duration (.383 s), the effect at 380 ms, healing, items, prices, the drink pose and flask, the
  EXP potion. Draws while eating: at most 6 (3 parts + outlines) where the flask costs up to 7; nothing allocated per frame.
- **Verified:** `eat_anim` 27/27; `potions` 71/0; `potions_v1` 28/0; `potions178` 39/1 and `remote_vfx` 15/2 and
  `online_looks` 27/2 (section 4): each failure is the same on master (setup.sql's last migration, skill-catalog counts, the
  satchel still picture), none touches drinking or eating. Nothing else of the picked set was run.

## 2026-11-26 — Rogue skill rework, 32 skills (Roy 26.11: "Rogue Skills"; BETA ONLINE only; branch `skills-rog`)
- **Added (the warrior's and the archer's way, `docs/skills-rework.md` section 11):** `js/skillsv4/rework_rog.js`,
  `js/skillsv4/rog/` (`rog_data.js` the one table, `runtime.js` = `g.sv4rog`, `sfx.js`, `icons_data.js`),
  `js/skillsv4/skills/rog.js` (the behaviours; Shadow Leap = Shade Slip as it is), `js/skillsv4/sheet_rog.js` (third icon sheet,
  `tools/skills_rog_atlas.mjs`), `tools/skills_rog_sql.mjs`, migration `20270102100000_skills_rogue.sql` (setup.sql regenerated),
  tests `skills_rog_data`, `skills_rog` + `skills_rog_cases`, `skills_rog_sql`; test map rows.
- **Changed (small hooks):** `js/skillsv4/{index,registry,ticks,icons,online}.js`, `skills/index.js` (the rogue's 40 records
  swapped for the 32, retired list, third sheet, stand-in refund), `js/online/jobs/partybuff.js` (Haste of the Hunt to the party),
  `js/online/realtime.js` + `avatars.js` (Unseen Step: a `v` flag in the signed position message; the others hide her figure).
- **Existing characters:** Twin Cut (SKL-081, was Twin Prick), Haste (SKL-083, was Shadow Haste), Shadow Leap (SKL-088, Shade
  Slip) kept at no cost; 37 retired, paid back once by `skills_v4_sync` (22 more pre-v4 orphans); 29 new ids SKL-242..270.
- **Not changed:** the campaign, the warrior's, the archer's and the wizard's kits, the damage cap's data (`capdata.js`).
- **SQL:** `20270102100000_skills_rogue.sql`, to run BEFORE publishing, after `20270101100000_skills_war_arc.sql`. Nothing was run
  against the live project.
- **For Roy (PROPOSED readings taken by default, all in `rog/rog_data.js`):** Flank Sigil x1.25 of the critical; Behind the Veil
  a x2 critical (not x1.75); Black Dome x2.5 out, 10% of monster blows land, 14 m where cast, 240 s, out of Chronos Cut; Cheat
  Death x2 for 15 s, back at 30% HP, the hour kept by the server; Fleet Footed +0.1 pp a level after it is learnt; Seven Shades
  7 x .3 BEU every 1 s (2.1 BEU/s), their blows never echoed by Shadow Echo; Shadow Echo repeats each landed blow at 60% (no
  dots, pulses, shades); Inferno of the Void stands where cast, 16 m, 8 pulses x 2.5 BEU (2 s, then every 2.5 s), no cap, blows
  x2, steps jump behind the monster that way (none: she stays), cooldown 600 s from the cast, out of Chronos Cut, the ground
  change a decal only; Thread Seeker x1.25 on every Fate Thread tier (server); Unseen Step hides her from players only (monsters
  still see her); Fortune Thief x1.3 on picked-up drachmas; Grave Pilferer one of the species' own drops; Chronos Cut halves a
  cooldown that starts while it holds (not its own, Black Dome's, the Inferno's). The damage multipliers never stack among
  Black Dome / Cheat Death / Inferno (the strongest holds). Every other open number is a `TBD` there, tuned on the war/arc v4
  baseline.
- **Performance:** one wrapper on `g.items`, one on `g.jobs.evade`, one updater (hooks re-checked four times a second); live
  effects on `prims.js persist`; module scratch, no per-frame allocation in the tick paths; no lights. Draws a cast adds, mid-cast
  (`SHOTS` run, 960x540 bench of pinned foes): +1..+3 for every sampled skill (Eightfold Phantom +3, Seven Shades +3 with its
  one instanced model, Black Dome +2, Inferno of the Void +2, Dagger Cyclone +3); the bench's view 73-100 (Seven Shades 100; the
  first case 740, the scene's first frame). Frame times were not measured.
- **Verification:** `skills_rog_data` 119 / 0; `skills_rog` 42 / 0 (headless, the draw on, `SHOTS` run, no page error);
  `skills_rog_sql` 37 / 0, `skills_wa_sql` 32 / 0, `skillsv4_sql` 27 / 0, `fateforge_sql` 105 / 0 on local Postgres; both
  generators and `make-setup --check` up to date. Regression: `skills_wa` 91 / 0, `skills_wa_data` 207 / 0, `skills190_data`,
  `skills_catalog`, `skillsv4_ticks`, `skillsv4_wiring`, `skillsv4_net`, `skills_cd`, `attack_speed` all pass; `skillsv4_roles`,
  `online_sync`, `remote_vfx`, `online_looks` fail the same checks as on master. `skill_pct` fails "the archer's or the rogue's
  regular skill at 90-96% of the cap" at 137 levels (master: 1): the old rogue kit sat on the cap at every level and hid the
  archer's rework (already .15-.38 at many levels); the new rogue, tuned on the war/arc baseline, reads .21-.95. Left for Roy with
  the cap data (`capdata.js` not regenerated, as for the warrior and the archer). Not tested: two real players seeing Unseen
  Step hide a figure (the flag is sent and read; no two-page test), real play and balance, frame times.

## 2026-11-26 — Masters' towns: draw calls under 100 (but the archer square), the same pictures (branch `master-towns-draws`)
- **Asked (Roy 25.11, again):** FPS drops in the job masters' towns of BETA ONLINE. Brief: every viewpoint of the four towns at or under 100 draws (view + shadow pass, settled frames), the look the same (same-frame A/B pixel diffs), faces last and behind a switch that is off.
- **Measured how (sandbox SwiftShader, 960x540, `shev=1` so every frame has its shadow pass, settled: `rigBatchStats().watching === 0`, max of 9 frames, gl-level draw count):** "before" = this branch with every new switch off (`&dotrun=0&dummybatch=0&cutpool=0&signatlas=0&terrsh=0&fxcut=0&meadow0=0`; the squares read 126 / 152 / 120 / 131, as the master-towns entry). Per switch: the same held frame (clocks frozen) drawn on / off / on, draws counted, pixels compared (960x540 = 518,400 px).
- **Changed (each its own switch, default on):**
  - `?dotrun=0` (`js/marks.js` DOTRUN): the talk dots of a pool are one mesh + one ink hull (was a mesh + hull per dot), rewritten only for a dot that moved; the over-roof pool written far-to-near; the pool is shown only while one dot's own bounds are in the camera's view (scene.onBeforeRender). Saved 0-10 a view (squares: warrior 8, archer 8, rogue 6, mage 10). 0 px differ everywhere.
  - `?dummybatch=0` (`js/online/mastervil.js`): the training dummy goes through the rig batch (it was 9 view draws and 9 shadow draws). Saved 9-21 where the dummy is in the view or the sun's box. 0 px in most views; 1-2 px (max 6-59/255) in archer house/west, rogue square/west, mage east: hull-against-part ties when the opaque draws come in another order.
  - `?cutpool=0` (`js/rigbatch.js` CUTPOOL): a cut-out (alphaTest) rig material whose texture is fully opaque or fully clear in every texel and mip joins its look's atlas pool; its shadow cut by a depth material reading the atlas. Saved 1-7. 0 px everywhere. (Each texture's alpha is read back once, when first batched: getImageData of a 48-160 px canvas.)
  - `?fxcut=0` (`js/rigbatch.js` FXCUT, `js/pxgods.js` quiver): the quiver's fletching cards (effects' quads, never batched) are merged when their maker marks them `rbFx`: the archer outfitter Teucer's quiver 8 draws -> 1. Saved 7 where he is in view. 0 px.
  - `?terrsh=0` (`js/vegmerge.js` TERRSH): the ground's 64 m chunks that three would draw are drawn as one mesh in the view and one in the sun's pass (their vertices are world metres under an identity matrix: the joined copy holds the same numbers). Saved 6-9 in every viewpoint. 0 px everywhere.
  - `?signatlas=0` (`js/citykit.js` SIGNATLAS, asked by `mastervil.js` booth()): the four booth icon boards of a town on one 128x64 texture, so they bake into one mesh (4 draws -> 1 where the booths are in view). Built twice side by side and compared: 0 px standing, **1 px (max 249/255) zoomed in**: a pixel on a texel edge of the 28-texel icon samples the next texel (uv rounding in another texture size). Not fixable by layout; Roy to judge (`?signatlas=0`).
  - `?meadow0=0` (`js/chunks.js` MEADOW0): the meadow's empty instanced kinds (on a paved square all five) are hidden: three skips the gl draw of zero instances itself, so 0 gl draws saved, but 5 renderBufferDirect setups (program, uniforms) a frame. 0 px.
- **Faces (`?facemerge=1`, OFF by default; `js/fxrun.js` FACEMERGE):** the townsfolk's eye / brow / mouth patches are held and drawn as the effects' runs are (the same vertices, each draw's own matrices, texture, colour and facing; the player's own face never). The previous attempt held nothing: nearly every patch is mirrored (determinant < 0); a mirrored patch now keeps three's facing per draw and its one-sided normal. Same-frame A/B in the warrior, archer and mage squares standing, everyone blinking, everyone talking, zoomed in and out: **0 px differ in every case**; view draws -34 (warrior), -25 (archer), -25 (mage) in the square.
- **Draws per viewpoint, max view + shadow (before -> after -> after with ?facemerge=1):**
  warrior: arrive 61 -> 54 -> 54, road 71 -> 59 -> 56, square 126 -> 95 -> 62, house 81 -> 62 -> 58, west 101 -> 75 -> 65, east 79 -> 64 -> 54, north 60 -> 52 -> 52;
  archer: arrive 87 -> 82 -> 79, road 93 -> 79 -> 76, **square 152 -> 109 -> 84**, house 116 -> 87 -> 81, west 133 -> 100 -> 88, east 102 -> 88 -> 78, north 84 -> 77 -> 77;
  rogue: arrive 66 -> 57 -> 57, road 81 -> 73 -> 60, square 120 -> 93 -> 66, house 61 -> 52 -> 52, west 111 -> 83 -> 60, east 84 -> 67 -> 54, north 63 -> 55 -> 54;
  mage: arrive 63 -> 55 -> 55, road 80 -> 71 -> 60, square 131 -> 94 -> 69, house 102 -> 79 -> 71, west 89 -> 77 -> 67, east 124 -> 92 -> 75, north 72 -> 63 -> 63.
- **Still over 100 with the defaults: the archer square (109: view 87, shadow 22).** Of its view draws 33 are faces (25 of them go with ?facemerge=1: 84); its shadow pass is the planted forest, one draw a kind (12 kinds: titan, plane, grandoak, palm, fig, willow, reeds, bush, oleander, fruit, agave, vine), which sway in their own depth shader and cannot be joined without changing it. Archer west is at 100.
- **CPU (main-thread JS a frame, CPU profile of 240 settled frames, real draws, 2 runs each, all new switches off / defaults / defaults + facemerge):** warrior square 20.56 / 22.76 -> 21.39 / 22.56 -> 21.34 / 21.46 ms; mage square 17.77 / 19.47 -> 16.94 / 17.34 -> 17.34 / 18.83 ms (GC 0.7-1.6 ms in all). Within this sandbox's run-to-run noise (~2 ms): SwiftShader does a draw's work in its GPU process, so the saving shows in the draw count, not here (PERFORMANCE_RULES). No new per-frame allocation: the joins are rewritten only when their members change; the dot and ground checks are loops over preallocated arrays.
- **Ran:** on the branch (headless SwiftShader, one browser at a time), each failure compared with master cb7fbad run the same way: village175 87/9 (the sellers' shelves; master the same 9), mastervil_live 20/5 (the quests' goal null x4 and three.js `isReady` page error; master the same 5), master_houses 20/1 (`isReady` page error; master the same), jobs_places 67/7 (economy and skills checks, `isReady`, campaign shelves; master the same 7), guard_pose 78/3 (master the same 3), runpose 39/8 then 40/7 on a re-run (master 40/7, the same 7; the extra 'great sword point clear of the ground' 0.07 vs 0.08 did not come back), online_looks 25/2 (the satchel picture never drawn in 120 s; master the same 2), see_through 21/3, 23/1, 23/1 (the hero-through-occluder colour checks; master 24/0 then 23/1, base 2d2a8a7 22/2: flaky under load, not the branch), wings_swim 34/1 twice (the other player's folded wings while swimming; master the same 1), city_exits 22/6 (water gates; master the same 6), npc_overlap 11/1 (rhodos; master the same), nopause 67/2 (click on the game is a blow; master the same 2). Passed: master_why 1040, rigbatch_scene221 3, seraph_draws 7, freeze 13, perfhud 40, trees 26, chunk_worker 45, v31_world 14, city_levels 62 (first run lost to a port clash, re-run clean), map_coords 7, map_icons 15, map_marks 24, map_stable 24, map_surround 10, minimap_north 36, mob_marks 25, hudbar 28, loadfade 11, shift_run 16. No failure is the branch's. Not run: perf166 PART=towns with the new levers (the abx probe above measured the same levers).
- **Not verified:** Roy's PC (draw savings judged by count, PERFORMANCE_RULES); a struck dummy's merged sway (rigbatch re-learns moving parts, not watched in a fight); phones (GFX low); facemerge with a hit flash or a recoloured face on a townsman; the rogue north view once read 94 in one of 9 frames (a passing rig still watched), 55 on a second run.
## 2026-11-26 — The rogue's dagger at the hip, not on the back (branch `thief-hip`)
- **Asked (Roy 25.11):** "for the rogue, whenever he is in a town or swimming, or anywhere the weapon is supposed to be on the back, then instead of on the back the weapon or weapons should be on his waist / hips".
- **Changed (`js/models.js` `stowWeapons`, new `seatHip`, `HIP_CARRY`; `?hipcarry=0`: the back sling as before):** a weapon whose own style is `dagger` (the rogue's; one, or one in each hand from level 70) is put away at the hip instead of on the back: hilt at the belt behind the hanging arm (126 degrees round the waist from the front), blade down and leaning 26 degrees back along the thigh, its flat on what the hero wears there (skirt, chiton, a cloak's end). Two daggers: one on each hip, each on its own hand's side. One dagger: the left hip (the charm hangs at the right one). It rides on the hip bone, so the back's seating (shield rays, cape lid) does not see it. Every state that used the back uses the hip, since they all go through `stowWeapons`: in a town's peace, swimming, dragged, on a ladder, talking / a scene with no monster about, the fall of death, the select screen's "back" pose, other players' figures (live and baked). Every other weapon and job: the back sling, untouched.
- **Cost:** seated once when it is put away (rays against the body as it stands at rest, so the seat is the same mid-stride: moved 0-18 mm when put away again in a run; master's back sling moved up to 233 mm), nothing per frame, no new meshes or materials; the rig's merge treats it as it treats the slung weapon (one re-merge on the change).
- **Verified (headless Chromium, pictures looked at):** the live hero in Elaia standing from four sides, walking, swimming, with one and two daggers; four standalone heroes (woman / man, one / two daggers, leather and dark outfits) standing, walking, running; a sword and a spear in town still on the back; with a muscle cuirass and a scale cuirass (pteruges) it lies outside the strips. Tests: creator_looks 52/0; guard_pose 78/3, runpose 40/7, online_looks 24/3 (the same failures on master: guard timing of sword / axe / scythe, the run trail's thresholds, the satchel figure's draw count; online_looks check 3, the axe's bit, failed once and passed on a second run and on master).
- **Not verified:** the select screen's "back" pose with a dagger (`tests/select_poses.mjs` needs the docker stack, not run), a charm worn beside the single dagger (the stand-in hero did not show one), a cape, wings, a second player's figure over the network (it calls the same `stowWeapons`).
## 2026-11-26 — Masters' towns: the master's house off the town's middle; standing robes no longer re-sent every frame (branch `master-towns`)
- **Asked (Roy 25.11):** "there are still FPS drops in the masters' towns; their houses need to be integrated in a better way and not be put stuck in the middle of the town".
- **Houses (`js/online/mastertowns.js`, layout metres, +z toward the camera; the door, the quest mark, `posOf`, the folk who point, the way in and out all follow `C.house` / `C.temple`):** warrior `house` z -4 -> -9.3 (against the north wall between the barracks, a 1.5 m alley behind its podium); archer -4 -> -8 (back of the hollow; further north the giant trees' crowns hide its roof: tried -15 and -9, looked at, taken back); rogue z 1 (the pit's middle, on a podium) -> -25.4 (up on the rim at the head of the north stair, between the townhouses, on the rim's own ground levelled under it: `houseFlat`, `mastervil.js`; its podium is gone, podium + wall do not fit there); mage `temple` z -5.5 -> -11.5 (before the north houses, 3 m free behind it). The towns' middles are open. Moved out of the way: the archer's two bush clumps, the mage's crystal and owl idol (2 m west). Added ground: a strip of the town's own street surface from the square to each new door. `mastervil.js` `templeFoot`: no town dress under the temple. Halls (map pins, `jobplaces.js HALLS`) did not move; nothing server-side knows a house's place in its town: no SQL.
- **Performance, measured first (sandbox SwiftShader 960x540, settled frames, gl-level counts, view + shadow pass):** the squares are over the 100 budget before and after: warrior 126, archer 152, rogue 121 -> 120, mage 131 (view 111 / 124 / 106 / 105). Of the warrior square's 111 view draws: face decals 44 (4-5 per face, never pooled), talk dots 10, booth parts 12, rig pools 9. Not changed here (rig code is another branch's; decals were tried and dropped in perfmd166 for 1-5 px): open for Roy. Other viewpoints (arriving, main road, sides, behind) 57-132 before, 60-133 after, not changed by this work but for the view in front of the house itself (warrior 98 -> 81, archer 123 -> 116, rogue 125 -> 62, mage 104 -> 102: the house is no longer in one view with the square).
- **Cause fixed (`js/models.js` `fitRobes`, `ROBE_STILL`; `?robestill=0`: as before):** a standing, breathing robed townsman had his robe's vertices rewritten every frame (the pose key moves by fractions of a degree), so every robe part was patched into its merged buffer and re-sent to the GPU each frame. Now a robe is rewritten only when a fitted radius is 1.5 mm or more off what was last written. Warrior square, same tree, switch off -> on (CPU profile, 240 frames): `RigBatch.patch` calls 27.1 -> 4.7 a frame, patch 2.43 -> 0.44 ms, rigbatch.js 7.49 -> 5.25 ms, fitRobes 0.63 -> 0.39 ms, bufferSubData 0.37 -> 0.12 ms, GC 0.45 -> 0.26 ms; script time 29.8 -> 26.8 ms a frame here. Mage square: patch calls 19.4 -> 3.2 a frame, patch 1.66 -> 0.35 ms, rigbatch.js 6.81 -> 5.33 ms (the whole frame's script time there is within the sandbox's noise). Look, same paused frame off vs on (360x360 crop, 129600 px): standing 1 px differs (13/255), walking 0 px; frame-to-frame noise 0.
- **Ran:** bot (planned and walked from the gate and from the middle to each door, in and out of each house, sellers / folk / dummy / ladders reached): all pass. village175 87/9 (updated: the house at the far end of the main street, the middle free; the 9 are the sellers' shelves, as on master 89/9), master_why and creator_looks 52/0 pass; as on master (run there too): guard_pose 78/3, runpose 40/7, online_looks 25/2, jobs_places 6 of its 7 (the 7th, the campaign shelves vs BASE_REF, not run on master); master_houses 20/1 and mastervil_live 20/5 (three.js `isReady` page error, quest goal null). Click-to-move plans from 28-32 points on the way in to the door (the game's 8 ms budget, in this sandbox): warrior 23 -> 29 of 31, archer 14 -> 15 of 28, mage 29 -> 29, rogue 16 -> 7 of 32 (25 run out of the 8 ms here: the way round the pit and up the stair is long; with a larger budget the plan is found and walked). Known and not from this work: a plan that must pass between a house's porch columns fails or not by how the 1 m grid falls (master: archer from (0,24) and (0,12)).

## 2026-11-25 — Arms hang when standing; the dagger's sound lighter (branch `idle-arms`)
- **Asked (Roy 25.11):** "the characters, with all weapons, when standing: hands down with a slight bend of the elbow, no more, arms about 85% straight"; "the sound of the thief's weapon should have less bass, more like a light weapon".
- **Standing (`js/models.js` `hangV`, `HANG`; `?hang=0`: as before):** a hero (`rig.isV`: V, the online heroes, other players, the satchel's figure, the chosen hero of the select screen) standing still out of a fight hangs both arms with the elbow at 13.5 degrees, whatever is in hand and with empty hands. Before (elbow, left / right): empty hands 0 / 0 (35 / 35 with the weapon slung in town), sword 0 / 72, great sword 66 / 91 (both hands, in front), two-handed spear 58 / 80 (both hands), spear 7 / 88, a pair 69 / 69, dagger 89 / 49, bow 71 / 75, wand 89 / 69, staff 7 / 73; after: 13.5 / 13.5 for all, man's and woman's body. The weapon keeps its at-ease line, found again from the lower hand (clear of the ground): a great weapon now in the right hand alone; a great weapon, a pair and a wand point forward and ~35 degrees down (the dagger's line) instead of straight down, which along a hanging forearm bends the wrist square (tests/pose170 wrist check); a two-handed spear upright beside her in the right hand, butt on the ground; a bow's upper limb forward and up (was upright: it would run up her arm). An overlay like `carryV` (undone each frame, eased in ~0.3 s, out ~0.2 s; its own store, no per-frame garbage): walking, running, blows, skills, the guard, sitting, riding and the stance in a fight (weapon up) are not changed.
- **Not changed, Roy to say:** standing still IN a fight (a monster after her, or 4 s after a blow) she keeps the fighting stance.
- **Dagger sound (`js/combatsfx.js` `FAMILY_TONE`):** cause: the pack's dagger files are as low as the sword's and every blow adds the pack's thump (150 -> 48 Hz). The `dagger` family alone plays 18% faster / higher with a 420 Hz high-pass, the thump 1.6x higher, .6 of its level, 160 Hz high-pass. Measured (OfflineAudioContext through `Pack.play`, swing + blow on fur): energy under 200 Hz 11.3% -> 1.1%, under 400 Hz 27.1% -> 7.1%, centroid 1061 -> 1327 Hz, A-weighted level -24.2 -> -24.2 dB (RMS -22.7 -> -23.6), length .43 -> .36 s. Online only (the campaign has no dagger family); other weapons and the monsters' sounds untouched. The synthesised fallback (`?sfx=old`) is not changed.

## 2026-11-25 — Version 1.251126 (round 54), launcher 1.7.9 (unchanged)
- **Asked (Roy 22.11):** new release files now.
- **Changed:** `js/update.js` `BUILD_VERSION` 1.201126 -> 1.251126 (named for the day it is published; first built 22.11 as 1.221126, never published), `BUILD_ROUND` 53 -> 54. The launcher did not change.
- **In it since 1.201126:** black hero / vanishing monsters / ghost NPCs (rig pools), select-screen song, temple shift, motion (facing, run backwards, roll, one blow per press, dagger jabs, body drive), skill cap 95% / 110% with the job roles, Hall of Fame portraits facing forward.
- **SQL:** only `20261231100000_hall_of_fame_job` (Roy ran it on 21.11).

## 2026-11-22 — Skill cap keeps the job roles (branch `balance`)
- **Asked (Roy 22.11, card):** "Keep roles": 95% / 110% is the ceiling of the archer and the rogue; the others sit under it by the 16.11 role rule.
- **Changed:** `curve.js` `pctCapOf` (cap x ROLE.boss), the wizard's support calling has its own SCALE row; `tools/skill_pct.mjs` brings SCALE down per level until the role sim holds (floor: a tenth of the start), then retunes AOE_K; tables regenerated.
- **Verified:** skill_pct 47/0. skillsv4_roles 2/3: the support wizard sits .78-.92 of the top at 105 levels between 80 and 199 (her rotation is mostly basic spells, which the cap does not move), the archer / rogue gap is 5-7% at levels 32 and 99, and the clear rule misses by .01-.03 at 213 and 215. Open for Roy.

## 2026-11-21 — Skill damage cap: a regular skill ~95% of an on-level monster, a signature one <= 110% (branch `balance`)
- **Asked (Roy 21.11):** "the skills feel too strong: a level-30 character with a level-30 set takes ~95% of a level-30 monster's HP with a regular skill, an especially strong one 110% at most; every job".
- **Reference** (`tools/skill_pct.mjs`, new): one cast, one target; her level's recommended stats, her job's Weapons 200 main weapon + her level's armour set at item level L (Normal, no Fateforge, no buffs, middle roll, no crit) vs a normal monster of her level (26 base HP, the median species; online x1.5; kills 0). Checked against the game: `tests/skill_pct.mjs` (unit of damage, a real monster's HP, every skill's k: exact).
- **Skills v4 (online):** `curve.js pctK` in `registry.js entryOf`: per job and level one factor (`capdata.js SCALE`, generated) puts her regular skill (median of her own tier's regular attacks) on 95%, then each skill is capped at 95% / 110% (signature = manifest power `signature`/`ultimate` or ULTIMATE). Before: L30 rogue 113-120%, warrior 66-94%, wizard 64-69%; L100 regular 100-561%, signature up to 477%; L300 up to 1222% / 2207%. After: 95% / <=110% at every level 10-300, older-tier and support-calling skills keep their lower share. Also `jobt1data.js JOB_MUL_BASE`: v4 reads the written job multipliers (mage.js turned `JOB_MUL.mage` by tier for the old tables, so the v4 wizard's damage depended on load order: x.40 at tier 5).
- **Campaign:** `js/skillcap.js` (generated): 82 skills that were over (Heads of the Hydra 680%, Wrath of Gaia 658%, ...) get a factor read at the hero's level (`capAt`: the level's unit share `CAMPAIGN_UNIT` x the skill's cap/total, at most 1), so each lands on 95% / 110% wherever it was over, at every level 10-300 (follow-up: level-aware, was one factor ~75% at L30); never raised. Read by `skillrules.js dmgMulOf`, campaign only (`weapons.js` getter). The rest untouched.
- **Conflict:** `tests/skillsv4_roles.mjs` (Roy 16.11 role rule: boss DPS archer = rogue > wizard .90 > warrior .80; support .75) now fails 3 of 5: with every job's regular skill at the same 95%, the classes' boss DPS no longer follow ROLE. Its sim reads the capped k (`SKILLS_V4_NOCAP=1` for the old). Roy to decide. No SQL (the server does not check skill damage; authority.js caps a blow at 1.5x max HP).
- **Ran:** skill_pct 47/0 (node every level 10-300 + game at 30/100/200 per job, campaign factor at 30/100/300), skills_cd 26/0 (updated for the campaign factor), skills_catalog 28/0, skillsv4_ticks 15/0, skillsv4_wiring 48/0, skillsv4_net 16/0, attack_speed 17/0, weapon_stats 63/0, weapons200_data 27/0, make-setup --check, esbuild bundle. skillsv4_roles 2/3 and wsys_parity 41/16 fail on the role rule (both pass as before with SKILLS_V4_NOCAP=1; open question for Roy). skills_combat: timed out at 1500 s; its failures are the BEU-budget event checks (018/096/024 known on master; 005/014/057 the same timing kind; the cap does not change event BEU). Not run: weapons200_sql, hands/looks tests.

## 2026-11-21 — Black hero, vanishing monsters, ghost NPC; select music and temple (branch `bugs221`)
- **Asked (Roy 21.11):** the hero black until hit; monsters vanish; another see-through NPC; the select screen's music
  (the song he chose); the leftmost hero not against the screen's edge.
- **Cause (items 1-3, one bug):** `js/rigbatch.js` pools (RBPOOL) made while the main view draws the home screen's title scene
  (main.js 'loading') stayed in that scene after `startGame` made a new one; rigs of the world that joined them hid their own
  merged parts and were drawn by a pool mesh outside the scene drawn. Measured (sandbox, title then Continue): master hero
  5 of 6 pooled parts in stale pools, 2 rigs affected; fixed 0. **Changed:** `poolPre` puts a pool into the scene drawn
  (no new draws, no per-frame allocation). Test `tests/rigbatch_scene221.mjs`.
- **Music:** Roy 19.11 chose "option 1" (`home_a`) for the select too; `sanctuary.js` plays `'home'` there (was `'temple'`).
- **Select:** `LAYOUT.geo.tdx` 20 -> 28 (temple 16 stage px further right); the annex keeps its size and place.
## 2026-11-21 — Motion: facing, held button, upright roll, dagger jabs, body drive (branch `motion`)
- **Asked (Roy 21.11):** face the mouse only while attacking or holding the button ("sometimes when she runs you see her butt"); running backwards must work; a more upright roll; a held mouse button must not attack forever; dagger blows and skills a forward stab with the hand pointing right; more body in the walk and run.
- **Facing** (`js/entities.js`): walking she faces the way she goes, standing she keeps her heading; the cursor turns her only during a blow (and its AIM_LINGER), a charge, a skill's cast, or while the attack button is held (`aimHold`, which now follows main.js's latched aim heading `ctl.rel` while she walks). Held while she runs: she faces the cursor, strides backwards / sideways (run173 gait) and the auto-run keeps building at any angle; a blow still ends the streak (14.11 rule, unchanged).
- **Held mouse button** (`js/main.js` `mouseAttackHeld` -> `ctl.attackMouse`; entities.js): one blow per press (online it repeated for as long as it was held). No auto-attack setting exists. Kept: the campaign's hold-to-charge, the archer's Kneeling Shot, and the repeat for a held attack KEY / pad / touch button (not asked).
- **Roll** (`js/models.js` ROLL): axis tilt 0.5 -> 0.16 rad, yaw 0.45 -> 0.14 rad: head over heels, not half a cartwheel. Timing, distance, i-frames unchanged.
- **Dagger** (`js/online/jobarms.js` KEYS.dagger): moves 0 / 1 are jabs (chest, then gut) instead of the slash / reverse cut; the stab pair keeps its timing, all blades on the forearm's line. Hit frames, damage, the hammer grip (daggerhand) unchanged; the keys move straight, so the hit test is the straight profile (combatcore: arc 1 -> 'fan', same reach and width). Claw, wrist-claw, punch and hooked archetypes untouched. Skills with one dagger (`js/models.js` daggerSkill): sweep, smash (and ult's smash) and charge put the weapon arm into a thrust; body, legs, timing are the pose's own.
- **Body drive** (`js/models.js` driveV, DRIVE; `?drive=0` off): V and the online heroes lean into the walk (.07 rad) and run (+.14), counter-turn the shoulders, bob the chest, swing the arms (weapon arm 35%, none with a two-handed weapon / staff / bow), the head held steady; a backpedal leans back a touch. Bones only: 0 draw calls added; per frame the bodyDyn pattern.
- **Tests changed to the new rules:** run173 (keys alone face the walk; held button faces the aim, backpedal, run builds), aim78 facing, atkqueue (mouse held = 1 blow; attack key held still repeats), bodyswing81 alt/dagger (both jabs turn the same way). Sheet: `shots/motion_221.jpg` (rig page, not the full game).

## 2026-11-21 — Hall of Fame shows the job (site redesign)
- **Asked (Roy 20.11):** Hall of Fame on the site shows name, level and job.
- **Changed:** migration `20261231100000_hall_of_fame_job.sql`: `leaderboard_top` returns `job` (`characters.active_job`) as a last column; setup.sql regenerated; db.test field list updated. Not run against a DB here (no docker).

## 2026-11-20 — Version 1.201126 (round 53), launcher 1.7.9
- **Asked (Roy 20.11):** the release files, after everything else was finished.
- **Changed:** `js/update.js` `BUILD_VERSION` 1.191126 -> 1.201126, `BUILD_ROUND` 52 -> 53. `launcher/app/package.json`
  1.7.8 -> 1.7.9 (the launcher changed today: logo and icons, sign-up without a username or invitation field, the
  8-character password rule, the public-name window); `launcher/test/launch162.test.mjs` expects 1.7.9.
- **SQL for this version (Roy runs it):** the full setup.sql in parts, BEFORE publishing: `20261230100000_invite_optional`
  and `20261230110000_auto_username` must be on the server before the new launcher is (its sign-up sends no username).

## 2026-11-20 — The other trader's figure beside the trade window (branch `tradeprev`)
- **Asked (Roy 20.11):** "When you TRADE with someone, there's me with my INVENTORY on the right side.. show a PREVIEW of
  them on the left side. Only the character, but in a window identical in size to mine (without the INVENTORY)."
- **Added:** `js/online/tradepv.js`: while a trade window is open, a panel (`#trpv`) docked on its LEFT with the other
  trader's figure (body, hair, outfit, worn gear, weapon: `heroOf` / `gearOf` / `weaponOf`, as the world and the Info
  window), her name and level above it, nothing else. Size and look of the satchel's own figure panel (340 px, the
  satchel's height). Opens and goes with the trade window (cancel, done, the other gone); follows the trade window until
  dragged by its frame; drag on the figure turns it. Left in every language. Texts he / en / es.
- **Changed:** `js/online/trade.js`: opens / closes / docks the panel; when it centres the pair, a screen with no room on
  the left for the panel puts the pair further right (1280 wide: trade window at x 232 instead of 118, panel 218 px; from
  1752 px wide the pair stands where it stood). Under 160 px of room the panel is not shown (never over the trade
  window). Trade rules, the trade window's content and the satchel are untouched. `js/ui.js`: `ui.previewLend(css, draw)`
  lends the satchel's figure renderer for one still and hands it back (view, size, my own picture redrawn at once).
  `js/online/trade.css`: the panel's styles. `tests/testmap.mjs`: a row.
- **Performance:** no WebGL context of its own and nothing per frame: a still on the satchel's renderer, copied to a 2D
  canvas; drawn on open, on a new panel size, when what she wears changes, and once a frame while turned by hand
  (test: 1 draw on open, +1 per change, 0 in 3 s idle). World pass: 0 draws added. Each draw of hers costs one redraw of
  my own figure when my figure panel is open, and two render-target resizes when the two boxes differ in size (not at
  1920x1080: both 314 x 647). ms not measured (software GL here); Roy's benchmark is the measure.
- **Data:** nothing new sent or asked: name / look / level from `rt_who`, weapon / gear ids / outfit from presence. Not
  shown because not sent: her mount; a piece her level or job may not wear (`gearOf` gate). No SQL.
- **Verification:** `tests/trade_partner.mjs` 36/36 (two pages, en + he: 1280x720 layout, 1920x1080 equal size, redraw on
  a gear change, drag, close with the trade, second trade). Neighbours: online_trade2 52/52, windows_drag 36/36, online_trade 57/1 (the one: "creation outfit never offered", `tradeable()`, not touched here; outfits trade since dress181).

## 2026-11-20 — The orb and the book are the wizard's off hand online (branch `triage`)
- **Asked (Roy 20.11 through the coordinator, triage bug 2: "Wizards only"):** Weapons 200's orbs and books are a wizard's off hand, with the wizard's requirements on her own, and the other jobs see the "Mage's off hand" line.
- **Fix:** `js/online/jobs.js` OFF_JOB gains `orb` and `book` (both `mage`). Before, `offJob` fell to "a shield slot, so the warrior's": a warrior saw STR / DEX requirements on an orb and nobody saw the note. No SQL (the server has no off-hand job rule); the campaign has neither jobs nor these categories and is unchanged.
- **Who already wears one:** nothing is taken off (a worn piece is never blocked, `patchHeroReqs`). A wizard under the orb's INT / LUK keeps it at 50% without its specials until she meets them, as her focus always did, and cannot put a new one on. A non-wizard keeps hers with no requirement and sees the note; a warrior no longer has his own STR / DEX requirement on it.
- **Test:** `shop_sell` items: a wizard's off hand drops from 40 only (the 200's first orb / book, hand rules 16.11), so 0 at 12 and 30 is expected.
- **Ran:** shop_fast 58/58, shop_sell 70/70, jobs_stats 75/75, weapons200_hands 18/18, weapons200_data 27/27, wsys_sources 54/54, weapon_stats 63/63, vitals 83/83. jobs_weapons 17/4 and jobs_mage `cast` fail the same way without this change (tests older than Weapons 200 / skills v4, not triaged here).

## 2026-11-20 — Selling fast: the Sell button stays under the pointer beside the docked satchel (branch `triage`)
- **Asked (coordinator, triage bug 1):** after the first sale the next click at the same spot missed Sell; smallest fix, no other visual change, en/he/es.
- **Cause:** beside the docked satchel the sale window is 744 px wide, its intro line wraps to two text lines, "Sold: ..." and an Epic's "Confirm?" line are one, so the head lost 28 px and the list slid up under a still pointer.
- **Fix:** `js/sellwin.js` setLine keeps the head line's height once it has had it (a min-height from its own measured height, never shrinking until the window is drawn anew). Nothing else moves; a one-line "Sold" now sits in the two-line space the intro had.
- **Ran:** shop_fast 55/3 and shop_sell 69/1: "ten clicks at one spot" x3, "stays under the pointer" x3 (campaign/en, online/en, online/he) and "two clicks sell the Epic sword" x2 pass; the four left are the off-hand checks of bug 2.
## 2026-11-20 — Rotating town stock: random gear of the town's level, new every 4 hours (branch `shopstock`)
- **Asked (Roy 20.11):** "in the cities themselves, by level, items should be sold at random. In a city surrounded by level 100
  monsters, no problem selling an item for level 100 (random, not necessarily sets and not necessarily only a warrior's). And
  every few hours it changes, as if he has new stock. From level 120 you must obtain the items." (Crafting above 200 and weapon
  quests from 120: NOT built, proposed to Roy only.)
- **Built** (`js/shopstock.js` new; `js/shops.js` state / buy; `js/ui.js` + `style.css` one line in the shop list; `js/online/layer.js`
  the server clock): a town's weaponsmith shows 4 random weapons / off hands and its armourer 4 random pieces of armour (a village
  with no armourer: 4 + 2 at its weaponsmith), every job's, made at an item level in [town - 3, town + 5] and never above 119,
  NORMAL grade, at the shops' own price (`drops.js drachmaPrice`). Town level = the area level its fixed shops follow, without
  the online shops' cap of 100, online never under the monsters at its gate (`cityprofile.js` A). A town of level 120 or more,
  a master's hall, a priest, a trader: none. The pool is whatever the catalog rolls today (no wings, signature, staff or retired
  piece, no counted arrows). Window: `floor(clock / 4 h)` since the epoch, online on the server's clock, so everyone sees the same
  shelf; the pick is FNV-ranked from (catalog, town, role, window): nothing stored, no SQL.
- **Unchanged:** every fixed list, price and rule (`Shops.stock()` and every wrap of it are not touched: the rotating offers are
  appended in `state()`); the weaponsmith's 24-minute rack; the opening's shopping list (no rotating offer until it is done).
- **Buy check:** an offer's key carries its window (`r:<window>:<id>`); `Shops.buyRotating` refuses another window (the one
  before is honoured for 60 s) and any item that is not on that merchant's shelf in that window, tells the player and reads the
  list again. Online a gear purchase is settled in the page like every shop's (the server owns the purse and the save's
  buckets, 20261211140000); there is no server call for a town's gear, so no server-side refusal exists for this or any shelf.
- **Open for Roy:** with Weapons 200 the weapons and armour of 1-29 are sold only at the masters' villages and 30-50 only by the
  city plan; the rotating shelf also shows pieces of those levels in the towns of those levels (the rule itself is not removed).
- **Performance:** nothing per frame, nothing drawn in the world; the shelf is picked when a shop's state is read, and an open
  shop runs one 1-second timer for the time left.
- **Verified:** `node tests/shopstock.mjs` 48/48 (clock, determinism, band, rotation, 120+, hall / priest / trader, state = own list
  + shelf, buy, grace, refusals); an online dev start (headless, Hebrew, 960x540): 36 towns read, own lists identical, a buy and
  a refused stale key at Rhodes, no page error; esbuild bundle ok. Browser tests: sell3x_dock 17/17, wsys_sources 54/54,
  shop_names 6/6 (its staged-rows check now skips the rotating rows that follow them); shop_fast 49/9 and shop_sell 67/3 as on
  master; shop_fixes 19/1, shop174 12/2, shops95 22/4 fail the same checks on master. Not verified: a real server session, a
  campaign buy in a browser, the gamepad on the new line, Spanish in the window.

## 2026-11-20 — Test triage: stale expectations updated, real bugs listed (branch `triage`)
- **Asked (coordinator):** decide for every browser test failing on master whether the test is stale, the game is wrong, or it is this machine. Tests only; no game file changed.
- **Stale, expectation updated (each with the entry it follows in a comment):** `shift_run` (online no run on foot, 09.11), `vitals` (jobless 72 STR, Potions v1 names, online gear stalls since Weapons 200), `shop_sell` (kept rows 10.11, one column beside the docked satchel), `attack_speed` (loop of four blows, v1.121126 recovery), `weapon_stats` (old weapons given as their 200 counterparts; hover helper), `skills_cd` (Salmon Toss, dots per her unit, Hermes' Stride), `shop_names` (potions178), `combat57` (float text x2.093, lines overlap 10-15%, walk 6.2073, auto-run pose), `online_mobs` scale (at the cap with one player since DENSITY 2), `online_mobs_r36` #5 (read once synced), `online_authority` f / g (caves2: keeper 155 m from the way in, past AUTH.near 150), `roles_sql` (top list by role only, 19.11).
- **Real bugs, left failing on purpose (not fixed):** (1) the sale window beside the docked satchel: the first sale or an Epic's "Confirm?" changes the head line from two text lines to one, the list jumps 28 px and the next click at the same spot misses Sell (`shop_fast` 6, `shop_sell` 2; `js/sellwin.js` setLine + `style.css` `.sellov .shead .qtext`); (2) `js/online/jobs.js` OFF_JOB has no `orb` / `book` (Weapons 200's off hands), so `offJob` calls a wizard's orb a warrior's off hand: wrong requirement line and no "Mage's off hand" note (`shop_fast` 3, `shop_sell` 1).
- **This machine:** launcher `news: the real site updates.js` (reads `/home/claude/wt/site-r33/updates.js`, not there; passes with `SITE_UPDATES_JS`); three's `isReady` page error in `online_mobs_r36` (compileAsync's poll, software GL); `online_authority` c and k flake at 1.6 frames a second.
- **Ran after the changes:** shift_run 16/16, vitals 83/83, shop_sell 67/3, shop_fast 49/9 (unchanged), attack_speed 17/17, weapon_stats 63/63, skills_cd 26/26, shop_names 6/6, combat57 text 13/13 + speed, slow 24/24 (the full file was not rerun after the last speed edit), online_mobs `scale` 10/10 (other sections not rerun), online_mobs_r36 `sync` 9/9 (full run before the edit: 21/2), online_authority 36/5 (c, k x4: timing), roles_sql 64/64.
## 2026-11-20 — The new logo, logotype and desktop icon in the game and the launcher (branch `logo`)
- **Asked (Roy 20.11):** "I brought a new logo + logotype + desktop icon logo; they need to be applied on all platforms."
  (The website is another task; web-ready copies are in the shared folder `refs/logo_v2/web/`.)
- **Masters:** `launcher/build/brand/emblem.png` (the temple with the Medusa, no text) and `logotype.png` (the gold wordmark),
  Roy's PNGs cleaned (alpha 250-253 stretched to 255, faint stray specks dropped, trimmed). Everything below is drawn from
  them by the new `launcher/build/make-brand.py` (+ `make-win-icon.py`, rewritten for the new art); re-run it to regenerate.
- **Icons (the emblem):** `launcher/app/icon.ico` (16, 20, 24, 32, 40, 48, 64, 128, 256; 128 is new), `icon.png`,
  `ui/assets/icon-64/128/256.png` (the macOS `.icns` is made from these at build time). The whole emblem is mush under 48 px,
  so the 16-40 px entries of the `.ico` are a crop of her face (glowing eyes) on a rounded tile; 48 px and up is the whole emblem.
- **Logotype (the wordmark):** the launcher's sign-in crest (`ui/assets/logotype.png`, now 702x344: the box is as tall as the
  old crest's, `aspect-ratio` and the `height` attribute follow the picture); the setup splash (`installer/splash/logotype.png`,
  702x275, and `SplashWin.dll` rebuilt with `splash/build-plugin.sh`); the game's home and loading screen (`js/home.js`: the
  lettered gold name is now the picture, inlined in the new `js/logodata.js` as the frieze emblem is; same centre line, 132 px
  tall = what fits above the rail, so it is narrower than the old one-line name; the glint still crosses it, cut to its shape).
- **Medusa art:** CAMPAIGN's round medallion in the launcher (`ui/assets/medusa-emblem.png`, same 352x316) is her head from the
  new emblem cut round (the temple's corners do not fit a round disc). Separate commit: the relief on the online temple's
  frieze (`img/medusa-emblem.png`, `js/online/emblemdata.js`) is the same round head (the whole temple emblem was unreadable
  as a relief at that size).
- **Left as they are (text, not a picture; to decide):** the launcher's small title line over the clip ("The Serpent's Oath",
  27 px), window titles, the game page has no favicon / web manifest. The full logo (temple + wordmark) has no place in the
  game or launcher today (web copies only).
- **Verified:** bundle check (esbuild) clean; launcher unit tests 161 pass, 1 fail (the known `news: the real site updates.js`),
  1 skipped; home screen (en, he, online), launcher sign-in + main page and the frieze rendered in headless Chromium at 960x540
  (`shots/logo_v2_applied.jpg`); the splash through its Linux preview. **Not verified:** the rebuilt `SplashWin.dll` and the
  `.ico` on real Windows, the `.icns` on macOS (no release was built), `tests/v31b_home.mjs` was not run.

## 2026-11-20 — No username at sign-up: a generated public name, changed once in 3 months (branch `noinvite`)
- **Asked (Roy 20.11):** "The username should be the email itself, no need to ask for a username." Then, since the username is
  public on the forum: "Make it AUTO GENERATED, but give an option to change it every three months. (Of course the first time
  is immediate.)"
- **Server** (new `20261230110000_auto_username.sql`; `setup.sql` regenerated): a sign-up that brings no username gets
  `Player` + 4 digits (`Player4821`; 6 digits after 8 taken draws, 8 digits after 16), valid by `username_problem` and unique
  (the launcher's registration in `private.on_auth_user_created`, a Google account in `complete_profile(null, ...)`). A sign-up
  that does bring a username is as before (the game's username + password form, the website, an older launcher). Existing
  accounts are not renamed. `public.change_username(name)`: the first change at once, then 90 days (`USERNAME_CHANGE_WAIT`, the
  time in the error's detail and in `account_status().username_next_change`); `USERNAME_INVALID:<rule>`, `USERNAME_SAME`,
  `USERNAME_TAKEN` (also the name of an old in-game account's sign-in address). `profiles.username_changed_at`; every change in
  `private.username_history`. The address is never shown: the public name stays `profiles.username`, read live by the forum,
  `forum_user`, `login_email`, `admin_reset_password` and the GM commands, so all of them follow a change.
- **Launcher:** "Create account" and "Finish your account" have no username field (the email field is the wide one; one line
  says the name is automatic); nothing is sent as `username`. Sign-in is unchanged ("Username or email": the address, a
  generated name and an old username all work). The name in the footer is now a button that opens "Your public name"
  (`#nmodal`: new name, the rule, or the day from which the next change is allowed); no new footer button, the footer is as
  wide as the smallest window. `lib/account.js changeName()`, `view().nameChangeAt`, IPC `auth('rename')`, texts in en / he / es.
- **Game:** the "finish your account" card no longer asks a profile-less account for a username (`js/home.js`,
  `js/online/client.js completeProfile`). The game's own "Create account" (username + password, no address) is unchanged: there
  the username is the sign-in itself.
- **Not done / to decide:** the website (separate repo: `account.js` sign-up still asks for a username and the code, and its
  account page has no "change name"); the launcher's Electron e2e `launcher/test/e2e-account.mjs` still types a username
  (no Electron here; it needs updating where it is run). Order of delivery matters: run the SQL before publishing the
  launcher (a new launcher against the old server is refused at sign-up: `USERNAME_INVALID:EMPTY`).
- **Verified:** `tests/auto_username_sql.mjs` 48/48; `tests/account_sql.mjs` 57/57 (one check reworded); `tests/security_sql.mjs`
  28/28; `tests/bank_invite_sql.mjs` 34/34; `tests/invite_optional_sql.mjs` 21/21; `tests/forum_sql.mjs` 83/83;
  `tests/gmcmds_sql.mjs` 53/53; `tests/gm157_sql.mjs` 59/59; `node --test launcher/test/account.test.mjs` 35/35; all launcher
  unit tests 157 pass, 1 fails as on master (`news: the real site updates.js`); `tests/roles_sql.mjs` 63/64 as on master
  (top list); `make-setup --check` clean. Headless Chromium, one at a time: `launcher/test/minsize.test.mjs` 3/3 (every screen in he / en / es
  at 1020x680, with three new "change name" screens); new `launcher/test/name-ui.test.mjs` 1/1 (the real page, 960x540: the
  forms' fields, the code field following the server, the name window in en / he / es). The game's finish card was not
  opened in a browser.

## 2026-11-20 — Invitation codes switched off for now (branch `noinvite`)
- **Asked (Roy 20.11):** "I also want you to cancel, for now, the codes that must be entered in order to register."
- **Changed:** the invitation system stays whole; it is only switched off. New `20261230100000_invite_optional.sql`: `update
  private.invite_config set required = false;` and `public.legal_info()` now also returns `invite_required`
  (`private.invite_required()`; same grants). The sign-up forms ask the server: only an exact `invite_required === false`
  hides the code field and skips its check; a server that does not say, says true or cannot be reached asks for the code as
  before. Launcher: `lib/account.js` (`_inviteCheck()` at the start and before every register / finish; `view().inviteRequired`;
  `need.invite`), `ui/rules.js registerProblems(f, today, { needInvite })`, `ui/account.js` (register form, the page key). Game
  (`js/home.js` "Create account", `js/online/client.js inviteRequired()`): the same rule. Texts and layout untouched.
- **Back on (no new release):** `update private.invite_config set required = true;` in the SQL Editor; the field returns on the
  next sign-up. Accounts made while the codes were off have no code: to keep them in, first run `insert into
  private.invite_grandfathered (account_id) select id from auth.users on conflict do nothing;` (both lines are in the file's
  header). Running the file (or `setup.sql`) again switches the codes off again.
- **Google accounts waiting for a code:** let in by the server as soon as the SQL runs (`private.invited()`), nothing to do.
- **Test harnesses:** `tests/sql/pg.mjs` and `server/supabase/test/stack.mjs` now set the switch both ways (`invites: true`
  turns it on after the migrations, which now end with it off).
- **Verified:** `node --test launcher/test/account.test.mjs` 31/31 (5 new: off, on / silent / down server, back on, Google
  finish); `tests/invite_optional_sql.mjs` 21/21; `tests/bank_invite_sql.mjs` 34/34; `tests/account_sql.mjs` 57/57;
  `tests/security_sql.mjs` 28/28; `tests/invite_optional_home.mjs` 17/17 (headless Chromium 960x540, the game's form against a
  stand-in server); `make-setup --check` clean. **Not run:** the launcher's Electron e2e (`launcher/test/e2e-account.mjs`), the
  docker stack tests, the live DB (never touched). The website's sign-up (separate repo) still shows the code field.
## 2026-11-20 — Monster telegraphs: one red decal layer, molten look, 32 attack patterns, level-40 self-buffs (branch `telegraph`)
- **Asked (Roy 20.11):** "really upgrade the whole monster TELEGRAPH system ... most monsters attack pretty much the same ... DO keep
  that they all mark the telegraph in RED"; picked look 2 (MOLTEN) of five, "a bit more subtle, by 15%"; "No problem at all if many
  monsters give a plain hit ... But those that don't need to be varied. Monsters up to level 10: no reason they shouldn't attack
  plainly"; ranged hits that cannot be dodged but are seen; some level-40+ families buff themselves.
- **Changed:** NEW `js/telegraph.js` TeleLayer: every red ground warning (old circle / cone / lane callers too) is a slot of ONE
  instanced decal mesh (13 shapes, 19 drawings, 5 fills, 5 entrances), its ground read into a float texture; molten is the
  default and only shipped look (x .85 alpha, fewer embers); `?tele=1..5` dev switch, `?teleold=1` the old meshes. NEW
  `js/species/patterns.js`: 32 patterns as monster moves (ABIL kind 'pat', ids `p_*`: rake, gore, cleave, sting, stomp,
  crescent, glare, thunder, coil, teeth, vortex, echo, bloom, lunge, fan, sun, prison, dial, cross, chain, quakering, soulbolt
  (beam locked on her: always lands, x .55), meteors, tide (knock-back), hook (drags in), riddle (two sets of triangles), tunnel
  (under the ground, erupts), swoop (fliers), puddles (lingering ticks), punch, bite, mirror (two afterimage lanes)), the blow
  tested against the decal's own shape (`shapeSd`); 4 buffs (`b_*`: enrage x1.15 dmg + speed, stoneskin -35 % taken, regen
  1.6 %/s, haste +30 %), 6-7 s every ~22-24 s, a wind-up, an aura (synced as `anim.buff`) and a word. `monsterdb.initEnemy`
  adds them AFTER a kind's own moves (none removed): level <= 10, bosses, Stone Knights, story spawns: nothing; over 10 a kind
  with a special: its family's pattern (+ the fancier one for elites, leaders, large / huge, level 30+); a plain kind: only its
  elites and leaders get the fancier one; buffs from level 40 for beasts / myths / golems / constructs / shells / plants / oozes /
  wraiths / birds. `abilities.js` runs both (`zone` handed to patterns.js), `entities.js` the stone skin and the aura,
  `online/authority.js` sends a decal as record 'g' (its shape, drawing, numbers) and its handle reads the decal's place and shape.
  Damage band: x .55-1.5 of the monster's blow (its existing specials 1.1-1.5), one hit per pattern (HIT_IFRAMES). Who gets what
  (at level 45): campaign 184 kinds, 154 with patterns, 30 plain (patterns only on their elites / leaders), 109 with a buff;
  online 318 kinds over level 10: 293 with patterns, 25 elite-only, 135 with a buff. No SQL, no new table.
- **Performance:** telegraphs are 1 draw whatever their number (master: 24 telegraphs +16 draws, 52 -> 68; branch 53 -> 1 layer
  draw). The ground follow re-reads a decal's heights only after it slid .35 m / turned ~3.5 deg, at most 4 decals a frame: 24
  decals moved every frame 0.21-0.27 ms a frame (master's meshes 0.56-0.63, the layer before this fix 1.18), 24 still 0.003 ms
  (master 0.13) (swiftshader, relative only).
- **Verified:** every pattern and buff run by a real monster beside her in the campaign (36 / 36 start and finish, no page
  errors; contact sheet `shots/telegraph_attacks.jpg`); online, two pages: the runner lays sun / soulbolt / meteors / riddle, the
  other page draws the same decals and her hero takes the blows (scratch check, 8/8). Tests: `mobs64` 57/57 (its live opacity
  checks now open `?teleold=1`; a new static check that the layer draws at TELE_K), `mob_rings` 26/26, `combat93` 34/34,
  `perf_combat` 9/9; failing as on master (same checks fail there): `online_authority` f/f2/g (37/41; master 33/41), `online_mobs`
  'scale' (62/63), `online_mobs_r36` #5 + a three.js `isReady` page error (21/23), `combat57` float-text sizes (57/70; master
  56/70), `online_bestiary` 6 (vs its old ref 4689dcf; master fails the same two). esbuild bundle builds.
## 2026-11-20 — Faster browser tests (branch `fasttests`)
- **Asked (Roy 20.11):** every task takes long because the browser regression tests are slow; make the tests faster, once.
- **Measured first (headless Chromium, software GL, 960x540, one page):** server 0 s, browser launch 0.2 s, boot to play ~12 s a
  page (world build in JS; the `play=1` dev start already skips the home screen, the opening and the menus), then **one drawn
  frame takes ~0.5 s**: the game runs at ~2 frames a second (0.4 game seconds in 3 real ones), every `page.evaluate` waits for
  the frame in progress (~0.2 s), a screenshot 2-4 s. Viewport 1280x720 vs 960x540, `gfx=low`, `rscale=.5`, `hires=0`,
  `--in-process-gpu`: no real difference (2.3-3.3 frames a second). With the 3D draw skipped: 27 frames a second, game time in
  real time, a screenshot 0.3 s. So the time goes to drawing and to boot, not to fixed sleeps (most tests already wait on the
  game's own clock).
- **Changed (tests and docs only, no game file):** `tests/jobs_testkit.mjs`: `noDraw(page)` / `drawAgain(page)` (the test page
  swaps `g.R.render` for a camera-matrix update), `openGame(..., { draw: false })`, `NODRAW=1` for every `openGame` page,
  `until`, `frames`, `gameWait`, `settled` (conditions in place of fixed sleeps), `KIT_TIMING=1` (prints boot / sleeps /
  screenshots), `--disable-dev-shm-usage` in `browserUp`. New `tests/testmap.mjs` (the one map from changed files to tests: the
  regression-test skill's list moved in and extended, plus `NODRAW_OK`, the tests verified draw-free) and `tests/pick.mjs` (git
  range -> smallest set; `--run`: one browser at a time, free port, static server where needed, pictures off, `NODRAW=1` for
  the listed tests). `tests/windows_drag.mjs`: its three fixed sleeps per window wait on the window instead (shown and still /
  gone, capped at the old sleep). `tests/fateforge.mjs` skips the draw (DOM and rules; `SHEET` or `NODRAW=0` draws). The skill
  `regression-test` and `CLAUDE.md` point at the two new files.
- **No new query parameter:** none was needed; skipping the draw from the first frame did not shorten boot (12.6 s vs 12.8 s).
- **Before -> after (one run each, same PASS / FAIL lines both ways; the machine was shared, load ~4):** windows_drag 243 -> 75 s
  (36/36); inv156_inventory 256 -> 77 s; shift_run 260 -> 45 s; shop_fast 218 -> 151 s; shop_sell 131 -> 82 s; vitals 125 -> 85 s;
  skills_cd 95 -> 57 s; weapon_stats 80 -> 57 s; ult_hidden 65 -> 45 s; pq172 55 -> 36 s; hudbar 142 -> 112 s; fateforge 34 -> 28 s;
  knockback 41 -> 38 s; sell3x_dock 30 -> 28 s; attack_speed, attack_rate, dmgstick unchanged (12-27 s, all boot). What is left is
  boot: 11-14 s a page, and these tests open 1-8 pages.
- **Not draw-free (left as they were):** potions (136 s; without the draw 2 checks fail: a heal is read 3 hp of regeneration
  later), quest_ui (160 s; the touch tap on the fold button fails).
- **Seen, not touched (the same on master, with and without the draw):** shift_run 14/2, vitals 76/4, shop_sell 58/12, shop_fast
  49/9, attack_speed 16/1, weapon_stats 23/1, skills_cd 23/3, shop_names 5/1.
- **Not verified:** the other ~100 browser tests under `NODRAW=1` (not in the list, so they run as before); tests that launch
  their own browser do not read `NODRAW`; `pick.mjs --run` was run on 5 tests, not on a whole picked set; bundle check passes.

## 2026-11-20 — Tartarus: 43,200 hit points, up to 20 chosen, every blow a fixed count (branch `tart4`)
- **Asked (Roy 20.11):** "Make the calculation: 20 people take part, each one deals about 12 every second, and the fight should be
  about 3 minutes. So Tartarus's HP = 12 x 20 x 60 x 3 = 43,200. That's it." (and earlier: "make the HP low and regardless of level").
- **Changed:** `boss_hp` 43,200 for any party at any level (`base_hp`, `hp_exp`, `level_scale`, `ref_dps`, `lvw`,
  `private.tartarus_level_w` removed); `max_participants` 10 -> 20 (the lock, the stand-in, the HUD's roster in two columns past
  ten, the notice's "up to {n}"); `ref_n` 10: a party of 11-20 meets a ten's attacks, hands and seal (no fixed timing changed).
  Every blow on Tartarus counts a fixed worth, not the game's damage (`core.js hitWorth`, `arena.js worthOf`): `dps` 12 x
  `strike_k` 2.5 x the blow's interval (a basic blow: the weapon's blow interval; a skill: its cast time, never under one basic
  blow, split over its lines, a cast never more than its whole; a charged strike 1.6 s; ticks and procs 1); the number over the
  hand shows it. `strike_k` because nobody strikes the whole fight: 30 a second of striking = ~12 a second over the fight for an
  ordinary twenty (with 1, the paper fight is ~6:00 for twenty and five run out the clock). Allowance `cap_mul` 2 x 30 = 60 a
  second at any level, 25 s deep; `hit_max` 3,000. Same numbers in `core.js TT`, the stand-in, the migration (+ its fallbacks;
  a re-run overwrites an older row); `setup.sql` regenerated. Doc: `docs/tartarus_event.md` § Tuning.
- **Fight on paper (GOOD LUCK -> SEALED, ordinary / strong, any level):** twenty 3:07 / 2:42; fifteen 3:46 / 3:05; ten 4:56 /
  4:10; five 10:02 / 7:43; four 11:12 / 8:51; three 1 of 3 sealed (19:47) / 14:07; one alone fails at the 20 minutes (57-65 % done).
- **Verified:** `tests/tartarus_rules.mjs` 61/61; `tests/tartarus_sql.mjs` 76/76; `tests/specialevents_sql.mjs` 71/71;
  `tests/tartarus_flow.mjs` 38/38 (960x540, one page: a blow counts its worth, phases, shield, seal, SEALED, reward); `make-setup
  --check` clean; esbuild bundle builds. Draw calls: arena +3 as before (DRAWS 46 vs 43; the roster is DOM).

## 2026-11-20 — Tartarus: about 3 minutes at any level and party size (branch `tart3`)
- **Asked (Roy 20.11):** "Lower the boss's HP, make it low regardless of level. It should take 3 minutes to kill him."
- **Changed:** `base_hp` 6.5e9 -> 1.4e9; the pool = base x (sum of level weights / 10) x (n / 10) ^ (`hp_exp` - 1), so the levels
  count linearly (was (sum / 10) ^ `hp_exp`, which bent the levels too); `hp_exp` 1.1 -> 1.15 (party size only); new `hand_exp` 1:
  a hand = 3.5 % x (10 / n) ^ `hand_exp` of the pool (ten unchanged, fewer and bigger hands for a small party: `core.js handHpFor`);
  `target_min_s` / `target_max_s` 420 / 660 -> 120 / 240. Same numbers in `core.js TT`, the stand-in, the migration's config row
  (re-running it overwrites an older row), `private.tartarus_boss_hp` and the lock's hand HP; `setup.sql` regenerated. No fixed
  timing changed (gates 6 s, shield 8 / 50 / 18 s, seal 8 % / 45 s, attacks, rewards, caps all as before). Doc: `docs/tartarus_event.md` § Tuning.
- **Fight on paper (GOOD LUCK -> SEALED, ordinary / strong, levels 30, 100, 200 alike):** ten 3:04 / 2:33; five 2:34 / 1:53; one
  alone melee 3:43 / 2:29, ranged 1:57 / 1:29 (was: ordinary ten 10:45-11:18, strong 7:42-8:18, one alone 14:05).
- **Verified:** `tests/tartarus_rules.mjs` 57/57 (the table above, level-flatness, size band 2:00-4:00, cheat > 1 min);
  `tests/tartarus_sql.mjs` 76/76 (config = TT, a re-run updates an older row, pool for levels 30 / 100 / mixed = core.js, hands of
  two); `tests/specialevents_sql.mjs` 71/71; `tests/tartarus_flow.mjs` 38/38 (960x540, one page, the stand-in: phases, shield, seal, SEALED, reward); `make-setup --check` clean; esbuild bundle builds.
## 2026-11-20 — Fateforge: Divine made super rare (~3 months for an active player) (branch `ffrare`)
- **Asked (Roy 20.11):** "No way that by our percentages a player reaches DIVINE within 6 days; it must be super rare"; target
  chosen: an ACTIVE player (~15 endgame claims a day + hunting) about 3 months on average for one Divine; the direct Divine drop
  must not make it faster. (The old numbers: 1 Ember + 1 Splinter guaranteed per endgame claim, so ~2 days to 30 Splinters.)
- **Changed (same file, not yet run by Roy: `20261229100000_fateforge_sources.sql`, and its twin `fateforge_rules.js`):** endgame
  Mythic 1.8% -> 0.9%, mid Mythic 0.4% -> 0.2%, direct Divine 0.3% -> 0.01% (alone: median ~15 months at 15 claims/day);
  catalysts now chance drops per endgame claim, each its own draw: Forge Ember 12%, Moirai Splinter 2.1% (`CATALYSTS` [id, n,
  chance], `rollCatalysts`; SQL `private.ff_src_cats`). Lower tiers, recipes, fees, everything else unchanged. A re-run of the
  file now writes its rates/catalysts into the config row again (keeps the on/off switches `enabled`, `tartarus`/`goose`.enabled).
- **Simulation (`tests/fateforge.mjs sim`, seeded Monte-Carlo of every source, recipes 01-05, catalysts, direct drop; any type):**
  active (15 endgame + 2 mid claims, 1200 kills, 40 elites a day) P10/P50/P90 62/91/116 days; casual (3, 1, 300, 10) 301/451/583.
  The Splinter chance is the knob (median ~ 1/it): 1.05% -> ~6 months; ~0.5% with direct Divine 0.005% -> ~1 year.
- **Verified:** `tests/fateforge_sql.mjs` 105/105 (catalysts SQL = JS draw for draw, server rates within 5 sigma, re-run updates
  the row); `tests/fateforge.mjs rules sim` 61/61; `tests/anticheat.mjs sql` 119/119; `make-setup --check`; esbuild bundle builds.

## 2026-11-20 — Fateforge: thread sources, catalysts, recipes 03-05; campaign off (branch `ffsrc`)
- **Asked (Roy 20.11):** turn the Fateforge off in the campaign (saves load unchanged); an upgraded item sells at the plain price;
  numbers approved; online thread drops from kills, elites/leaders, mid-tier and endgame boss/PQ completions, server-rolled, one
  roll per kill/claim, nothing from summons, no Unspun on the start isle; Tartarus Divine and Golden Goose bonus present but OFF;
  Forge Ember / Moirai Splinter as real tradeable items; recipes 03-05 100%, atomic, idempotent, same type.
- **Changed:** `fateforge.js` `available()` = online only (campaign: no tab in `fusion.js`, attempt/craft refused FF_CAMPAIGN,
  nothing removed). Sell price already used the plain id (3123 = 3123, no fix). `fateforge_rules.js`: MATS (`ff_mat_emb`,
  `ff_mat_mor`, icons `assets/items/fateforge/FF-MAT-*.png`), recipes with `ins` (03: 3 woven + 2 ember 1,200; 04: 3 tempered + 4
  ember 3,000; 05: 2 mythic + 30 splinter + 16 ember 8,000), SOURCES + `rollSource` (same bands as SQL). UI: one "same type
  only" picker, have/need per input, "100% success" and a note that the gear's upgrade chance is separate. `online/fateforge.js`
  `g.ffLoot` (kills batched to `ff_kills`, boss keeper -> `ff_boss_claim`, dungeon / Tartarus claims, pending drops applied once
  and acked). Migration `20261229100000_fateforge_sources.sql`: config `ff_sources`, `ff_kills` (netId + time-window checks,
  dedup per kill name, grey/over-level gaps, rate buckets, start isle), `ff_boss_claim` (per-cave respawn cooldown),
  `ff_dungeon_claim` (needs a `dungeon_rewards` row), `ff_tartarus_claim` (off), `ff_drops_pending/ack` (admin_grants 'satchel'),
  5-arg `ff_craft` with `ff_crafts` idempotency; catalysts in `ac_items`. Existing loot tables and drop rates untouched.
- **Verified:** `tests/fateforge_sql.mjs` 103/103 (100k rolls JS = SQL draw for draw, rates within 5 sigma); `tests/fateforge.mjs`
  rules 57/57, ui 11/11 (960x540; sheet `shots/ffsrc.jpg`); `tests/anticheat.mjs sql` 119/119; `tartarus_sql` 74/74;
  `cave_cycles_sql` 8/8; `reward_budget_sql` 49/49; `dungeons_sql` 80/6, the same 6 fail on master; `make-setup --check`; esbuild
  bundle builds. Per frame: nothing (one queue push per kill, a batched call every 4 s at most).

## 2026-11-20 — THE FATEFORGE: Fate Threads upgrade gear, a tab of the alchemist's window (branch `fateforge`)
- **Asked (Roy 19.11):** "New system: there is the NPC that combines ITEMS, so it can be used to also combine these threads;
  everything else per the MD/JSON" (spec `refs/fateforge_v3`, the JSON the source of truth).
- **Changed:** the alchemist's window (`fusion.js`) has two tabs, Fusion (as before, opens first) and Fateforge
  (`fateforge_ui.js`). Rules in `fateforge_rules.js` (the JSON's chances, the family matrix from the catalog categories, 13
  slots, +12, neutral threads 001/002 to +4, typed threads from +5; a failure takes thread, fee and slot, never a level or the item;
  an invalid attempt takes nothing). An upgraded piece's state lives in its id (`<id>:ff<fails><one letter per success>[.<sig>]`),
  so trades, the bank and saves carry it; `catalog.js` gives it its numbers (POWER/DEF as % of its own, SPEED capped 8%/12% worn,
  STATS online only, the job's primary stat) and " +N" in its name; `ui.js` shows the forge lines in the item card. 18 threads
  (`ff_thr_001..018`, kind `fate`, icons from the spec's PNGs, `assets/items/fateforge/`, inlined by `tools/fateforge_icons.py`).
  Online: `server/supabase/migrations/20261228100000_fateforge.sql` (`ff_attempt`, idempotent per attempt id; `ff_craft`; ids signed
  by a server HMAC; a world-save trigger turns an unsigned upgrade back into its plain id and flags `ff_forged`; flag
  `online_config.fateforge` OFF by default; `ac_item_level` and the dual-wield rule's `c93_parse` read an upgraded id as its plain one).
  Bonus numbers and fees are PROVISIONAL; drop sources not wired (the spec only proposes them).
- **Verified:** `tests/fateforge.mjs rules` 50/50, `ui` 6/6 (960x540; sheet `shots/fateforge.jpg`); `tests/fateforge_sql.mjs` 43/43;
  `tests/anticheat.mjs sql` 119/119; `tests/combat93_core.mjs` all pass; `tests/combat93_sql.mjs` 26/28, its 2 failures pre-existing
  (it expects to be the last migration; catalog.js halfOf vs the server's pair table, identical with the old `c93_parse`);
  `make-setup --check`; esbuild bundle builds. Nothing here runs per frame.

## 2026-11-19 — Caves: bigger, wider, obstacles, crystals, a mini-boss in every cave; none under level 15 online (branch `caves2`)
- **Asked (Roy 19.11):** caves harder, bigger and a bit wider (too cramped); a few obstacles; more invested graphics; no caves under level 15; every cave has a mini-boss of its strongest monster.
- **Changed (`js/interiors.js` caveLayout / buildCave / stock):** "big" caves (every plain cave and every boss cave; Damalis' campaign den unchanged) get one more chamber, distances and radii x1.2-1.3, corridors x1.3-1.45 (entry r 6). Chambers hold 2-4 light obstacles (pits with a rock ring / ember pool, rock columns, stalagmite stands, crystal outcrops), each a collider, kept 2.4 m off the path line (the way to the deep chamber and the rope stays clear; the deep chamber has none); `realm.obstacles` lists them. Cliff faces get mineral bands and up to 22+3/node wall-crystal clusters in the cave's accent colour (fog-free basic bucket: +1 draw). Every hall is held (6 instead of 3). Mini-boss: the strongest type in the cave (BY_ID level online, else hp x dmg) as elite + leader (existing LEADER multipliers, title, plate, drops), `miniBoss = true`, in the deep chamber in place of the elite keeper. Boss caves keep their boss in the arena; the mini-boss (boss level - 6) stands in the hall before it and is not in `realm.boss`. `js/poi.js`: `CAVES_MIN = 15`; online plain caves whose recommended level is under 15 are not built (`g.cavesSkipped`): cave0, cave1, cave74 (all lv14, none on the start isle, none named by a quest). `js/online/bosscaves.js`: hall props avoid the obstacles. No server change (kills table / budgets unchanged).
- **Measured:** cave3 lv28 floor 717 -> 1470 m2, path width 4.4 -> 6.2 m; cave12 lv104 850 -> 1720 m2; boss_kithairon 1264 -> 1666 m2. Cave statics 19-22 draws (+1); views with monsters were already 200-500 draws on master (monster meshes), still are.
- **Verified:** `tests/cave_rope.mjs` online 12/12 (now uses the first built plain cave, cave1 is not built online) and campaign 7/7; `tests/online_bosscaves.mjs` 43/43; `tests/mimic.mjs` 37/37 (master 37/37); `tests/online_caves.mjs` 42 pass, 2 fail and a stop at line 190 (caveEpoch undefined), identical on master 9140691 (the fuller check sees x2.36 from aggression.js CAVE_MORE; the fell-in card). Sheet shots/caves2.jpg.
## 2026-11-20 — Salmon Toss flies as a real 3D salmon (branch `salmon`)
- **Asked (Roy 20.11):** "The Salmon skill needs real improvement; it looks like a piece of rectangle flying in the air. Make it look like a fish."
- **Cause:** the projectile was a flat voxel mask (21 x 8 cubes, 2 deep, plus an ink hull) set side-on to its flight and spun round the
  flight axis: from the game camera a teal strip.
- **Changed (`js/skillsv4/skills/ref.js`, SKL-000 `launch` hook only):** `salmonFish()` builds a 3D Atlantic salmon once (module level)
  and pools it: tapered spindle body of flat-faceted rings, forked tail, dorsal/adipose/pectoral/pelvic/anal fins, eyes, silver-pink
  flank and pale belly under a green-blue back, small dark spots, gill line, scale checker; light baked into vertex colours; 1.4 m.
  Two meshes (body; tail on a joint) on ONE shared MeshBasicMaterial with voxel()'s settings (same program; fxrun draws both as one).
  In flight (visual only): nose first on a low arc (nose up, then down), tipped on its side, body wag + tail whip, slight roll. No
  per-frame allocation; geometry/material never disposed, pooled groups re-used. `warm.js` adds the fish's material to the sample
  set (every job: Salmon Toss is everyone's). Damage, range, speed, cooldown, timing, hitbox, sounds, icon, contact FX unchanged.
  Remote players replay the same `run` (net.js), so they see the same fish. The campaign has no v4 skills (flags.js), so no change there.
- **Draws (online dev start, Marathon road, mid-flight, main view; sun pass drawn every other render):** before 49/77 per render
  (fish 2 draws, 6,888 verts), after 48/76 (fish 1 draw, 1,284 verts): -1 draw.
- **Verified:** headless Chromium shots before/after (normal camera + close-up), sheet `shots/salmon.jpg`; `tests/skillsv4_wiring.mjs on cast`
  29/0 (SKL-000 casts, damage x1.05 of its blow, 10 mana, cd 4; no page errors); esbuild bundle builds. `tests/skillsv4_net.mjs` (other
  players' replay) NOT run (it needs 2-3 pages; one page at a time on this machine).  Unverified: real-GPU look and FPS.

## 2026-11-19 — TARTARUS special boss event (branch `tartarus`)
- **Asked (Roy 19.11):** build the TARTARUS special event of the spec (`refs/tartarus/docs/SerpentsOath_TARTARUS_Special_Event_Implementation.md`): "SPECIAL EVENT INCOMING — TARTARUS", a random non-city site on everyone's map, a 5:00 countdown, "GOOD LUCK", the land opens, at most 10 chosen inside a barrier, the rest watch, 7 min+ for a strong level-200 ten, real loot, the world restored.
- **Changed:** new `js/online/events/tartarus/` (core, server + dev stand-in, model, arena, hud, texts, index: `startTartarus(ctx)` / `cancelTartarus(ctx)` / `tartarusStatus()` for the special-events framework); new migration `server/supabase/migrations/20261227100000_tartarus_event.sql` (config row, 5 private tables, a lazy state machine under a row lock, capped damage reports, rewards rolled once with claim / ack / pending, server-given premium drops; `setup.sql` regenerated); `js/main.js` +2 lines (install in the online boot, one update call after the knights). Doc: `docs/tartarus_event.md` (what was built, the authority split, the framework seam, deviations from the spec, what is not built).
- **Not built (by the task's contract or for Roy to decide):** the GM chat command, the events list window and the scheduler (the framework's, branch `specialevents`); a free spectator camera; new music or voiced lines (the game's quake / slam / roar sounds are reused). Wild monsters are not cleared from the site. Tuning is from the project's own damage model (`tools/dungeon_calib.mjs`), not from ten real players.
- **Performance (rule: <= 100 draw calls per view, measured):** the arena view in the fight DRAWS_FIGHT draw calls against DRAWS_BASE for the same view before the event (headless, gfx=low, 1280x720, level 200, thebai_se); the arena itself adds DRAWS_ARENA (stone + glow + the floor's warnings; +1 in the sun's shadow pass where shadows are on), plus one HP plate per struck hand. 14,644 triangles, 109 bones written by hand (not scene objects), no per-frame allocation in the arena. FPS could not be measured here (machine load ~80, headless software GL).
- **Verified:** `tests/tartarus_rules.mjs` 55/55 (rules + a fight on paper: strong ten 7:42-8:18, ordinary ten 10:45-11:18); `tests/tartarus_sql.mjs` 70/70 on a local Postgres (lock of exactly 10 from 13, one per account, idempotent start / cancel, the unique live-event index, capped reports, gates, shield, seal, rewards once, premium one each, failed / abandoned, grants, migration twice); `tests/tartarus_flow.mjs` FLOW_RESULT in headless Chromium with the stand-in (notice, lock, eruption, hits, phases, shield, seal, reward once, premium, restore, a non-chosen player cast out, cancel twice); `make-setup.mjs --check` clean; esbuild bundle builds. Not run: the docker Supabase suite, the launcher tests (nothing of theirs changed), a real 10-player session. Sheet: shots/tartarus.jpg.

## 2026-11-19 — Satchel: no "old" flat icons while icons are drawn; WEAPONS 200 baked icons at once (branch `oldicons`)
- **Asked (Roy 19.11):** in `shots/invpreview.jpg` the satchel shows items "as if still with an old icon (like two white axes)": make sure they don't exist.
- **Cause:** not old items. The flat white double axe (gold haft) is the satchel's stand-in sprite `--pi-axe`, shown for any two-handed / polearm weapon until its 3D icon is rendered (ring = shield, white sword = one-handed). The renders queue in idle time; on the overloaded headless machine they took seconds each, so the sheet caught them. WEAPONS 200's baked icons (made to "show at once") also waited in that queue behind the 3D renders.
- **Fix:** `js/weapons.js` iconFor gives a baked icon at once (EXTRA_ICONS marked `baked` by `js/weapons200/online.js`); `js/ui.js` iconAttr marks a cell whose icon is still coming `data-icpend` and `style.css` draws a quiet round placeholder there instead of the category sprite (the sprite comes back only if no picture ever comes; icons that arrive through `so:icon` clear the mark).
- **Audit (old items):** online, every pre-200 weapon / off hand is already retired from shops, drops, craft and rewards (`weapons200/sources.js`); owned ones are mapped by the existing `20261220100000_weapons200_replace.sql` (`select public.w200_replace_owned();`, an admin's one call): no new SQL. The campaign's catalog weapons are its current items (WEAPONS 200 is online only). Dev only: the `?lvl=` start owns every catalog weapon, online too (not changed: Roy's call).
- **Verified:** headless online dev start, satchel 20 s after opening: master 69 white-axe cells and 0/6 granted 200 weapons drawn; branch 0 and 6/6. `tests/itemicons.mjs` 10/0; `tests/weapons200_models.mjs` node 35/0 and page (BATCH=w2) 9/0; esbuild bundle OK. Sheet `shots/oldicons.jpg`.
## 2026-11-20 — Potions ~10% coarser pixels; PQ1 wrong note: a big NOPE mid-screen for everyone in the room (branch `nopebig`)
- **Asked (Roy 20.11):** "the potions look really good, maybe pixelate them 10% more"; "the NOPE should be huge on the screen, and everyone in the PQ should see it (everyone in the same room)"; "after NOPE you can simply try again, you don't have to hear the melody again, but it's possible".
- **Potions (`tools/potionicons_build.py`):** each icon is drawn at 90% of its fit (40 -> 36 px in the 48 px cell, 32 -> 29 px in the 36 px cell; box filter, hard alpha) and nearest-upscaled back to the fit: pixels ~10% larger at the same picture size, alpha 0/255, no blur. `assets/ui/potions_v1.png` and `js/potionart_data.js` regenerated (85,228 -> 76,742 bytes); ids, candidates and cell positions unchanged.
- **NOPE (`pq.js`, `pqear.js`):** before, the host's wrong-note event reached every page of the run and each drew the small NOPE over its own hero, in any room. Now the event also carries who played it (`w`); each page shows the big NOPE (`pqear.js bigNope`: dmgfont row `n`, one fixed element made once, centred at 42% height, `clamp(56px, min(20vw, 26vh), 220px)` font size = ~36% of a 960 px screen wide, pop then fade in 1.1 s, fade only under reduced motion, `direction: ltr`, z-index 16, no pointer events) and plays the boing only when her hero is in that task's room (`realm.js roomAt`) or she played it. The toast and the song restart are unchanged. Retry: a wrong note keeps the round's song and does not make the echo stone sing again by itself (it already did not: `heard` is per round); she can play again at once or use the echo stone. Event-driven only, nothing per frame, no draw calls added. No DB change.
- **Verified:** `tests/pq1melody.mjs` 40/0 (NOPE centred, >= 1/3 screen wide, faded by the end, host event with room/task/who, shown + boing for a member in the same room, not in two other rooms - the second client is NOT simulated: the host's sent event is handed to this page's `pq.event` with the hero moved between rooms; retry: same song, no auto re-sing, sung on demand, right notes at once finish the song); `tests/pq172.mjs` 55/0; `tests/potions_v1.mjs` 28/0; esbuild bundle builds. Sheet: `shots/nopebig.jpg`.

## 2026-11-19 — The first PQ (the grove): walkable floors, the melody by ear in 3 songs, camera framing, red NOPE (branch `pq1melody`)
- **Asked (Roy 19.11):** fix the first PQ's broken geography (stuck places, walls to walk round, e.g. at the melody); the melody must be heard and copied, not read from markings; 3 times, each a little harder; zoom out while doing it, the least that shows everything; a wrong sequence shows "NOPE" in our font in red with a comic "boing".
- **Geography (`js/online/dungeons/relief.js`):** the grove's raised/sunken floors had sheer 1.4-2.2 m sides facing where the tasks send the party: the flute stones' stands (south), the pit with the echo stone (left only by the south), the glade's two terraces (a wall each side of the middle walk: kid to altar ~43 m for 14 m), the bramble hollow (open only east), the stream's two channel beds (a step at the bridge) and the spring's knoll (south). Same shapes and heights, those sides now sloped; a corner between two sloped sides is rounded (featAt; only the grove's shapes have such corners); pit slope 4 m, stands 3 m, so where pit and stands meet nothing is steeper than she climbs. Sheer quarter-metre steps in the glade / stones / stream: 271 / 249 / 117 -> 0 / 0 / 0. Visual-only parts walked through (amphitheatre seats, two fallen columns, low boulders) left as they were: they never stop anyone.
- **Melody (`content.js`, `pq.js`, new `pqear.js`):** `show: "ear"`, `rounds: [3, 4, 5]`: the echo stone sings each song by sound only (no light, glyph or name), by itself 1.8 s after the task opens and after each song, again on use; each stone its own note (new `pan_lo` D4, `pan_mid` G4, `pan_hi` D5, `pan_bell` chime C6 in `audio.js`); songs from the run's seed (same on every page), no note twice in a row; HUD "Song r/3 · n/m notes"; the host's `apply` checks every note as before (no SQL: the PQ tasks are host-page state); a wrong note restarts the current song. The warden's warning line about the stones rewritten (it said "no need to hear it"). The creatures' lines in the glade ("the song began low...") and the stone glyph labels left as they were.
- **Camera (`pqear.js`):** while the task is open and she is in the room, `g.cam.focus` (as deathfx/deep.js) frames the middle of the stones, the echo stone and the party in the room at the least distance (>= her own) that keeps them inside the HUD-safe box; eases back onto her after. No per-frame allocation.
- **NOPE:** `tools/dmgfont_extract.py` draws NOPE in the words' style (like EXP), recoloured to the damage-taken red, as a NEW last atlas row `n` (rows before it pixel-identical); `js/dmgfont.js` class `nNOPE`; `ui.js` floatText 'miss' takes `o.c`; `boing` sfx (procedural) in `audio.js`.
- **Verified:** NEW `tests/pq1melody.mjs` 32/0 (relief steepness, 10 walking legs that were 9/10 stuck on master, the melody by ear, camera fit + 4% nearer fails, NOPE + boing, 3/4/5 rounds); `tests/pq172.mjs` 55/0 (melody checks updated to the ear rules); `tests/dungeons_rules.mjs` same PASS/FAIL lines as master (its 9 FAILs are pre-existing); walk audit: 0 unreachable / 0 trap cells, stone-to-stone paths 1.00-1.08x straight; NOPE row added after behindfont's row, every older rect and pixel unchanged; esbuild bundle builds; sheet `shots/pq1_melody.jpg`. Per frame: no allocation, no new draw calls.

## 2026-11-19 — Item icons that stayed blank or lettered now heal themselves (branch `itemicons`)
- **Asked (Roy 19.11):** "the items' icons are not always visible, I don't understand why".
- **Causes found (`tests/itemicons.mjs` fails 5/10 on master, passes 10/10 here):**
  1. `weapons.js iconFor` cached whatever the first drawing gave, for good. An item asked for before its catalog registered it
     (WEAPONS 200 registers from a dynamic import, `weapons200/online.js`, after the satchel / HUD / shops can already ask) got the
     lettered stand-in disk forever; `ui.js` cached that under the item id too.
  2. The icon renderer (its own WebGL context) was never checked for a lost context: once the context is gone (a driver reset,
     the GPU process restarting, too many contexts) every new icon was a fully transparent PNG, cached for good: an empty square.
  3. The idle-time pump could be left marked "running" by a throw, stopping every icon queued after it (defensive).
- **Changed:** `weapons.js`: a lost context or an all-transparent render drops the rig and makes a new one; a stand-in result
  (fallback, blank render, throwing model) is shown, drawn again after 0.5/1/2/4/8 s and then on ask at most every 10 s; when the
  real icon comes, the cache takes it and a `so:icon` event names the ids it was asked by (with `@level`). `ui.js` (`iconAttr`
  tags each icon with `data-ick`, the listener swaps it in every open window and in its cache), `main.js` (bar / keys screen
  draughts), `online/inspect.js putIcon` (trade, bank) take the event. Nothing runs per frame.
- **Verified:** `tests/itemicons.mjs` 10/10 (master 5/10: no healing of an early-asked WEAPONS 200 icon, 3/3 empty icons after a
  lost context); `BATCH=w1a tests/weapons200_models.mjs page` 9/9 (baked icons still equal fresh renders); `tests/sell3x_dock.mjs`
  17/17 with these changes in (no page errors); esbuild bundle builds. In the local online dev start WEAPONS 200 was registered
  before the hero existed, so cause 1 did not show there; whether Roy's GPU loses the context is not verifiable here.

## 2026-11-19 — Docked satchel no longer locks after the first sale (branch `itemicons`)
- **Asked (Roy 19.11):** "in the INVENTORY while selling, after the first sale the INVENTORY is as if locked".
- **Cause:** the satchel docked beside a shop (`shopdock.js`) sat one step above the shop's full-screen backdrop. The first real
  mouse press on the shop (the sale question's Sell) brought the shop window to the front (`winmgr.js` front on pointerdown), so
  its backdrop covered the satchel and took every later click. (A scripted `.click()` fires no pointerdown, so older tests missed it.)
- **Changed:** `shopdock.js`: after any press on the shop the docked satchel is raised back on top (they stand side by side).
- **Verified:** `tests/sell3x_dock.mjs` 17/17 (three sales in a row with the real mouse: the pointer reaches the satchel, a click
  picks, a double-click asks, Sell sells); on master 7/4: the second sale's pointer lands on the shop's backdrop (z 62 < 63).
## 2026-11-19 — Dagger hand, fourth pass: the hammer grip in every state (branch `daggerhand`)

Roy 19.11: "The hand looks much better, but she still holds the weapon REVERSED." A dagger that is no fist weapon (katar, claws, push daggers are untouched) is now held in the hammer grip always: the blade out of the thumb's side, the pommel under the little finger.
- `js/models.js` `carryV` (at ease: standing, walking, running): a dagger is carried like a sword at dagger length, the arm hanging straighter, the blade forward and down about 40 degrees (`DAGGER_CARRY`), no longer hung point down out of the little finger's side. Fight stance and the blows' arcs are not changed.
- `js/hands.js` `daggerHand`: the fist first turns about the forearm's length until its thumb side looks along the hilt toward the blade (fading out where the hilt lies along the forearm, `DAGGER_TWIST`), then the wrist gives the rest, up to `DAGGER_WRIST` (42 degrees; 25 in the third pass). The hilt is no longer taken either way round. Per frame, nothing allocated.
- Wide daggers keep flat-to-body at rest and the roll on blows. Dual daggers: both hands, mirrored. Checked on the woman's and the man's body in a standalone rig page, not in the running game.
- Tests: hands82 6/6, weapons200_models r1a 44/44 and r1b 44/44, bundle check. Sheet: `shots/dagger_hand.jpg` (NOW only, beside Roy's references).

## 2026-11-19 — HUD: "EXP" exactly under the level circle; 12 steps; lines at 40% (branch `expright`, round 2)
- **Asked (Roy 19.11):** "arrange the lines and the text so the text is exactly under the level circle"; the lines' opacity another 20% lower.
- **Changed (`js/hudopts.css` only):** the first step is the label's box, centred on the medallion (rail's left end to twice the medallion centre's distance: 78 px, 82 px with no MP), its line after it, then 11 equal steps (78.6 px) to the right tip: 12 steps / 11 lines (were 16 / 15). Lines `rgba(20,11,18,.4)` (was .6). Tips stay bare.
- **Verified:** in game, 1280x720 DSF 3, with and without MP: label centre x = medallion centre x (163.15 = 163.15 px; was 151.63); dock, rail, fill and current / needed rects identical to master; EXP 1% / 74% / full ends mirrored; no page errors; esbuild OK. Sheet: shots/expbar_right.jpg.
## 2026-11-19 — ETC: the monster-drops files applied as new names and looks on the existing items (branch `etc`)
- **Asked (Roy 19.11):** "an ETC system that will change the existing one and make adaptations" (`refs/monster_drops_v1/`); after the audit (`monster_drops_audit/`) he chose "new names on the existing: the existing items get the names and the look from the files, and only what is missing is added. Quests, recipes and players' bags are not harmed".
- **Changed:** `js/etc.js` (new: the names and icon families), `js/monsterdb.js` registerItems / LATE / dropsFor, `js/species/kit.js` matIcon (19 new shapes; claw and horn gain a gold mount on trophies), `js/online/tutorial.js` (two lines: "hide" -> "pelt"). 14 shared materials take the files' family names (m_hide Pelt, m_feather Feather, m_bronze Bronze Alloy Fragment ...), all 524 signature trophies read "<species> <the files' word>" (Parnes Wolf Ancient Fang); every material and trophy has a Spanish name now. No item id, drop table, rate, price, quest or recipe changed. PNGs were not imported: the icons stay the game's drawn ones.
- **Added (5 ids):** `sig_mormo` and the four Isle of No Return trophies. Their rows in the species table were never applied (the types register after the catalog is built); they now count for the drops alone (`LATE`), on purpose not as species: a META entry would also change how they fight.
- **SQL (Roy runs it, after every earlier migration):** `server/supabase/migrations/20261225100000_etc_trophies.sql` (also in `setup.sql`): 23 rows into `private.ac_items` (the 18 outer-ring trophies it lacked since 07.11 and the 5 new ones). Nothing else on the server.
- **Left for Roy:** boss trophies (26 bosses with spoils of their own), the 76 named quest / lesson foes, the 10 stale dungeon bosses, MON-SRC-0511, rates. No drops for master duels, Hades' trial, Kraken arms, summons. Summary and name map: `monster_drops_audit/ETC_APPLIED.md`, `ETC_NAME_MAP.csv`.
- **Icons / performance:** nothing per frame. A model is 3-13 small parts (was 2-8), built once per icon and per dropped item as before; 172 icons drew in 4.8 s on the loaded sandbox (28 ms each, software GL), none blank. The icon queue, renderer and cache (`js/weapons.js`, the `itemicons` branch's area) were not touched.
- **Verified:** `tests/etc_names.mjs` (new, node) 58/58: ids, kinds, prices, every species' table, `DROPS` and seeded gear rolls equal to master (`tests/etc_baseline.json`); 53 collect steps resolve with a source; names he / en / es; one silhouette per family; `private.ac_items` covers every droppable id. Sheet: shots/etc_icons.jpg.
## 2026-11-19 — The loading indicator is a green serpent chasing its tail (branch `loadfade`)
- **Asked (Roy 19.11):** "make it like a loading circle, in green, that is actually a snake trying to catch its own tail"; "of course small, at the side of the screen".
- **Changed:** the three pulsing dots on the black load cover are replaced by a small (34 px) ouroboros in the bottom-right corner, where the dots were (`main.js serpentRing`, `style.css #loading .ld-snake`). It is pixel art on a 20x20 grid in the game's greens (--ally), drawn once as SVG squares with crispEdges, so it is sharp at any DPI. The head sits at the top with an eye and a forked red tongue. The body tapers to a one-pixel tail with a ~60 degree gap between the jaws and the tail tip. It turns clockwise once every 1.8 s, so the head chases its tail. Only transform and opacity are animated, so the compositor keeps it turning while the main thread builds the world; there is no per-frame JS. It still shows only after 2.5 s of loading, fading in over 0.5 s. With prefers-reduced-motion it is a still ring. Screen-reader text is unchanged.
- **Verified:** `tests/loadfade.mjs` 11/11 (adds: 34 px in the corner, an endless transform-only spin, a crisp green SVG with its tongue); esbuild bundle builds. Not re-run here: `tests/loadmusic.mjs`, `tests/v31b_home.mjs` (the sandbox at load ~80; this change touches only the cover's indicator). Sheet `shots/loadfade.jpg` with a corner crop and a close-up at four phases.

## 2026-11-19 — Potions v1: the package's names and pictures on the 43 existing draughts; a proposed ladder behind a flag (branch `potions`)
- **Asked (Roy 19.11, refs/potions_v1 "HP/MP useables 160 v1"):** as with ETC: the existing items get the files' names and looks (ids, quests, saves, hotbars intact); add only what is missing.
- **Changed:**
  - **Names and flavour:** all 43 draughts (`potion_hp`, `potion_mp`, `potion_hp1`..`10`, `potion_mp1`..`10`, `potion_both1`..`10`, the % lines) take a package candidate's name, in he / en / es, plus a matching flavour line (`js/potionlook.js`, applied by `potions.js applyLook`; the old tables stay for rollback). Effects, prices, stacks, stock, drops, colours and ids are unchanged.
  - **Icons:** one 85 KB atlas of the 51 icons used, 48 px and 36 px cells (`tools/potionicons_build.py` -> `assets/ui/potions_v1.png` + `js/potionart_data.js`; `js/potionart.js`).
    - Item squares get theirs through `weapons.js EXTRA_ICONS` (via `iconFor`): satchel, shops, tooltips, loot float, trade, bank, quick slots, inspect.
    - The HUD keys and stand-in sprites get theirs through `--pi-<iconName>` (`ui.js installArt` -> `applyPotionVars`).
    - `iconName(potion_hp/mp)` is now `pot-hp`/`pot-mp`, so the shared `potion`/`potion-mp` glyphs stay as they were.
    - The 3D ground flasks are unchanged.
  - **Ladder (`LADDER_V1`, `LADDER_V1_ON = false`, `?potv1=1` in dev):** +4200 / +5800 HP, +3000 / 4000 / 5200 / 7700 MP, and 75% HP / MP as a rare boss-cave drop. While off, none of them is an item, sold or dropped (`potions.js` stock / `ladderDrops`, `weapons.js` ITEMS, `online/bosscaves.js` one line).
  - **Server:** migration `20261226120000_potions_v1.sql` (the 8 ids in `private.ac_items`) + `setup.sql`.
- **Verified:** listed under Tests in the commit message. `tests/potions_v1.mjs pure flagon` 22/22. Audit, map, quest CSV and balance: shared folder `potions_audit/`. Sheet: `shots/potions.jpg`.
## 2026-11-19 — HUD: EXP rail right tip mirrors the left; 16 steps, "EXP" in the first one, lines at 60% (branch `expright`)
- **Asked (Roy 19.11):** "on the LEFT the EXP bar is really nice with the pointed tip, on the RIGHT it is not"; then "space the bar's lines a bit wider, put the EXP in the first rectangle, the lines at 60% opacity".
- **Cause:** the rail and its corners were already symmetric (3.3 px to the frame on both sides); every step drew its 2 px line at its own right end, so the 20th line lay on the right tip (a dark sliver over the gold at full, a blunt tip when empty) and the left tip had none.
- **Changed (`js/hudopts.css` only):** the lines stand only between the steps (their box stops one step short of the right end), 16 steps / 15 lines (were 20 / 20), lines `rgba(20,11,18,.6)` (was .8), "EXP" centred in the first step (was in the medallion's column, across the first line). Same rules with no MP.
- **Verified:** in game, 1280x720 DSF 3, EXP 1% / 74% / 99.9% / full, with and without MP: right end = left end mirrored; dock, rail, fill and current / needed rects identical to master; esbuild OK. Sheet: shots/expbar_right.jpg.
## 2026-11-19 — Skill ticks by job tier: job 1 at most 2, job 2: 4, job 3: 6, job 4: 8, job 5: 12 (branch `skillticks`)
- **Asked (Roy 19.11):** "in the FIRST job of a profession do not make skills with more than 2 ticks, and of course not every skill does ticks! Job 2 up to 4 ticks, job 3 up to 6, job 4 up to 8, job 5 up to 12. But again, selected skills. Play with it. Job 5 can also get a skill that does 3 ticks. Keep it varied."
- **Found:** a cast's ticks on a foe = its blows x their lines (`skilllines.js`) + its damage-over-time's ticks (`skillcore.js dotPlan`). Since this morning's v4polish a v4 skill took the lines of the old skill it replaced (up to 15 at any tier) and every DoT 4 ticks (10 at job 5): 41 of the 193 were over the new caps (job 1: Backcut 6, Venom Kiss 7; job 4: Ferryman's Crossing 30).
- **Changed:** new `js/skillsv4/ticks.js` (`TICK_CAP`, `V4_LINES`: 9 selected skills with lines, everything else one line a blow; `dotTicks`: 1 / 2 / 4 / 6 / 10 by tier, Ares' Brand 7, Worldsplitter 3; `castTicks`). `skilllines.js linesOf` reads it for SKL ids (no longer `legacy.js REPLACES`); `skillcore.js dotPlan` reads it for any v4 DoT (bleed / poison .4 s, burn .5 s). Nine skills whose blows alone passed the cap had their `hits` merged, same total and time window, look and descriptions (he / en / es) in step: Dagger Rain 3 -> 2, Rain Needle 6 -> 3, Moonfall Barrage 5+1 -> 2+1, Twilight Execution 8+1 -> 3+1, Scorch Field 6 -> 3, Quiver Storm 7 -> 6, Sevenfold Cut 7 -> 6, Dance of Twelve Blades 12+1 -> 4+1 (its twelve blades unchanged), Athena's Sanctuary 8+1 -> 6+1. Tick counts moved on 74 skills; total damage per cast, cost and cooldown on none. Names, icons, levels untouched; campaign and the old kit untouched. No server change (the server holds no hit or damage data per skill).
- **Verified:** `node tests/skillsv4_ticks.mjs` (new, node only) 15/15: every skill under its cap, the count in step with `linesFor` / `dotPlan`, totals / cost / cooldown of all 193 as on master (`tests/skillsv4_ticks_totals.json`), variety per tier, a 3-tick job-5 skill. `skillsv4_roles` 5/5 (the role curve did not move), `skills190_data` 38/38, `skills_catalog` 28/28, `tools/skillsv4_sql.mjs --check` up to date, esbuild bundle OK. Browser (machine under heavy load): `multihit table lines` 11/11 with the new v4 expectations (Ebon Fan lands in 2 lines), then the page crashed inside `total` before the v4 check; `dmg155_dot` passed A, B1, B2 and the page crashed in B3, before the rewritten B5; `skillsv4_b05 cast` timed out at boot. The expectations of `skillsv4_b05 / b07 / b10`, `multihit total` and `dmg155_dot B5` are updated but NOT run: run them on a quiet machine before merging.
- **Open for Roy:** "Sevenfold Cut" now cuts six times and "Dance of Twelve Blades" ticks 4 + 1 (names kept); a job-1 DoT pays in one tick after the hit; job 5 has exactly half its skills ticking (20 of 40). Table: `/mnt/project-files/serpents-oath/skill_ticks_table.md`.
## 2026-11-19 — HUD: no ULT square until the hero has an ultimate (branch `ulthide`)
- **Asked (Roy 19.11):** "until there is a ULT skill there is no point showing it on the HUD; F can be reserved for the ULT in advance, but it must be possible to change it".
- **Changed (`js/main.js` barSlots / hasUlt, `js/ui.js` setSkills):** the HUD bar leaves place 3 out while no ultimate sits on it (`Hero.slots[3]`: rpg.js setUlt, online jobs.js, skillsv4 put it there), and the touch arc hides its fourth button; both come back the moment one is learnt or set (no reload), campaign and online. The plate closes up through the existing square count (`--skn`, hudopts.css: no CSS change). F stays the ULT's default key; the keys window already moved it like any key (unchanged), also before an ultimate exists. The skills window's key strip and the keys window's bar mirror keep the ULT place.
- **Verified:** new `tests/ult_hidden.mjs` (campaign new hero, keys window F -> V -> F, learnt mid-session, taken away; online dev hero; touch arc); esbuild OK. Sheet: shots/ult_hidden.jpg.
## 2026-11-19 — The masters' villages on the map: a plain village pin with one small mark (branch `smallfix3`)
- **Asked (Roy 19.11):** "the MASTER villages: again, and I already asked this before, tone them down!! On the map they should look like a normal city/village, just with a different marking, that is all."
- **Found:** the 13.11 fix (gm157/map148) only limited WHEN the halls are marked (from Chiron's first talk to the first oath, and while the Second Oath is open); while marked they were still the 11.11 beacon: icon x3 on a ringed disc, two pulsing rings, a bobbing pin, the name on a coloured plate at every zoom, a ringed disc on the minimap that rode the rim from 1200 m.
- **Changed (`js/maps.js` markers, `js/ui.js` world map + minimap + legend, `style.css` `.hmark`):** a marked hall is now the same marker as an unmarked one (kind `village`, its own name, normal size, label, folding and minimap range) plus `hall`/`hue`: one 9 px diamond in the hall's colour at the icon's upper left corner on the world map, a 6 px square on the minimap pin, and a legend row per hall (the diamond + "Warrior Hall" ...). No rings, disc, plate, motion or rim marker. When they are marked is unchanged (jobplaces.js beaconOn). The old `.beacon` drawing code is left in place, unused.
- **Verified** (headless Chromium, online, very loaded machine): the four marked pins measure exactly as a plain village's (icon 18x16, label 16 px, no animated child; before: icon 30-36 px, label 19 px on a plate, 3 animated children), minimap 1 marked village / 0 beacons (before: 4 beacons, 3 on the rim), no page errors. `tests/gm157_map.mjs` and `tests/map_icons.mjs` 2.2 follow the new rule; gm157_map checks 1-2 passed, then the run was cut by a screenshot timeout (rest not run); map_icons not run. esbuild OK. Sheet: shots/master_villages_map.jpg.
## 2026-11-19 — Fast travel costs 700 drachmas (branch `smallfix3`)
- **Asked (Roy 19.11):** "make teleporting to a city cost 700 money."
- **Found:** the only way a player teleports to a town is a waystone's fast travel from the world map (`js/main.js` fastTravel); it was free. Not charged (by design): staff `/warp` `/tp` `/warpto` and the map's code-20 click, death/respawn, story and quest moves, doors/interiors, portals (realm gates), ferries and the isle's voyage (sailed, not teleports), dungeon/PQ entry and exit, the masters' duel. There is no teleport item or NPC.
- **Changed:** `js/main.js` FAST_TRAVEL_FEE = 700: the map's "Travel here" shows the price as the shops' coin chip (`js/ui.js` showPop, `js/maps.js` open `travelCost`, `style.css` `.tcost`); with less she gets the satchel's "Not enough drachmas: 700 needed." and stays; the fee goes only when the journey starts (after the no-travel-in-a-fight check). Online the server takes it: NEW `js/online/travelfee.js` (g.fastTravelPay; flush, rpc, sync, as the bank's coin vault) + NEW migration `20261225110000_fast_travel_fee.sql` (`public.fast_travel_pay(p_char)`, `private.fast_travel_fee()` = 700; NOT_ENOUGH_DRACHMA changes nothing); `setup.sql` regenerated. **Roy runs the migration before publishing; without it online fast travel answers an error and does not travel.**
- **Verified:** NEW `tests/fasttravel_sql.mjs` 11/11 (local Postgres); `make-setup --check` OK; scratch check in headless Chromium, campaign and the online dev start: with 699 she stays and is told, with 1000 she arrives with 300, the pop reads "Travel here 700", no page errors. `tests/map_marks.mjs` gives its hero the fee before its fast-travel step (not run). The real server path (rpc + purse sync) is covered by the SQL test and by reading the bank's same flow, not by a live run. esbuild OK.
## 2026-11-19 — Special events: `/specialevent` is the list (Tartarus, the Golden Goose), once a day at a random hour (branch `specialevents`)
- **Asked (Roy 19.11):** "When you run /specialevent it should open a LIST of the possible EVENTS. For now there will be only 2: the special boss TARTARUS and THE GOLDEN GOOSE (files sent). Regardless, these specials should appear once a day at a random hour." (gmcmds had built `/specialevent` as the rate events: a misreading.)
- **Server (new `20261225100000_special_events.sql`, setup.sql regenerated; Roy runs it):** a generic state machine (`private.special_event_defs`, one row per run in `private.special_events`: announced -> running -> ended | cancelled, site / params / secret jsonb, one live run at most, a log, told on `chat:global` as `special_event`); `public.special_event_tick()` (every page, ~30 s: fires what is due exactly once under an advisory lock); the day's schedule (`special_event_plan`: a random time per event per Israel day, 2 h apart, never sent to players; nobody online then: a new time the same day, the day counts only when it started); `/specialevent` (list / start with confirmation / cancel / daily on|off / status) in `gm_run`; `/startevent` is now the rate events' own command (was an alias), `/exprate` `/droprate` `/mesorate` `/bossdroprate` `/endevent` `/startmapevent` unchanged. The Golden Goose on the server: 12 road sites generated from the terrain (`tools/events/make-goose-sites.mjs`), the whole timed run, `public.goose_ping` (taking part, panic boosts, the catch under the row lock), the egg at the deadline, drachmas once per account and run through the reward ledger.
- **Client:** `js/online/events/` (registry `registerSpecialEvent`, the SPECIAL EVENT banner + tracker, the Special Events window in the game's window style, the map marks `special` / `goose` in `ui.js` + `i18n.js`, the Golden Goose's rig and chase, a `tartarus` entry that loads `events/tartarus/index.js` when it is in the build); `gmcmd/` registry, index, strings, panel preview, dev stand-in; `layer.js` installs it. he / en / es, layout never mirrored.
- **Not built / to decide:** see `Documentation/SPECIAL_EVENTS.md` (the brief's differences): no title or cosmetics, reward amounts are a proposal, Tartarus' daily switch is off until its module is merged, FPS on a real GPU not measured.
- **Cost:** nothing per frame unless within 140 m of a running goose; then one batched rig + two small props + pooled particles, no light, no allocation in the frame.
- **Verified:** `tests/specialevents_sql.mjs` 71/0 (local Postgres: command, machine, schedule, goose, rewards once, re-run), `tests/specialevents.mjs` 24/0 (page on the stand-in server: window, banner, map mark, chase, catch, egg, cancel, Hebrew layout, no page errors), `tests/gmcmds_sql.mjs` 53/0, `tests/gm157_sql.mjs` 59/0, `tests/gm157.mjs` 32/0; the registry / setup / goose-sites generators `--check`; esbuild bundle OK. Not measured: draw calls and FPS (software renderer under load; the goose is one rig handed to the rig batch). Never run against the live database. Sheet: shots/special_events.jpg.
## 2026-11-19 — Character select fills any screen: no blue side bars (branch `selectscale`)
- **Asked (Roy 19.11):** "the character selection page must scale with the screen; I see two blue bars on the sides".
- **Changed (`js/online/sanctuary.js` fit, `style.css`):** the fixed 1280x720 stage now scales to cover the window as far as a per-screen safe band allows (select: rows 196-596 of 720 must stay visible; creator: 52-716). Wide windows (16:9, 21:9) are fully covered; the stage only crops top/bottom scenery. Where the stage still cannot cover (5:4, the creator at 21:9) a canvas (`.sfill`) shows the scene's own edges stretched and blurred instead of the page's blue. `--vy` keeps the top notes and the bottom bar inside the window. The stage eases between the select's and the creator's fit.
- **Verified:** 1920x1080, 2560x1440, 1366x768 unchanged; 2560x1080 now full-bleed (was side bars); 1280x1024 letterboxed with scene fill. No page errors; esbuild OK. `tests/charsel66_enter.mjs`: the same boot-frame check fails on master too (flaky, 1-2 bare frames). Sheet: shots/selectscale.jpg.
## 2026-11-19 — HUD: every potion together, apart from the skills (branch `hudpotions`)
- **Asked (Roy 19.11):** "on the HUD don't separate the kinds of potions; everything that is a potion together, apart from the skills".
- **Changed (`js/ui.js` setQuick, `js/hudopts.css`):** a quick slot that holds a potion (any draught: HP, MP, both, %, and the EXP potion; ITEMS kind `potion`) now stands right after the HP / MP potion keys, 3 px apart like them, in its bar order; the quick group behind the divider keeps only the rest (actions, scrolls, maps) and hides when it has none. The plate keeps its exact size: the width the tighter spacing frees goes to the HP / MP / ST bars (`--qp`, as the ONE SPACING block does).
- **Verified:** dock rect identical to master at 1920x1080 for no quick slots, potions only, potions + actions + map, 3 potions + 2 actions; gaps 3 px inside the potion group. esbuild OK. Sheet: shots/hudpotions.jpg.
## 2026-11-19 — HUD: the EXP rail's ends take the plate's rounded corners (branch `expbarround`)
- **Asked (Roy 19.11, live build screenshot):** "the EXP doesn't round with the HUD as I asked; it should take the shape of the HUD's bottom part" (both ends).
- **Changed (`js/hudopts.css`, option 3 rail):** the rail runs to 3 px from the plate's sides (as from its bottom) and its bottom corners are the plate's 16 px corner drawn 3 px in (13 px across, 12 px down), so both ends follow the frame's inner curve instead of ending in pills. "EXP" and current / needed stay where they were on the plate. No-MP heroes: the rail stands 1 px from the bottom, so 1 px from the sides with the 15 px corner.
- **Verified:** dock rect identical to master (with and without MP); label and value rects unchanged; no page errors; esbuild OK. Sheet: shots/expbar_round.jpg.
## 2026-11-19 — Launcher 1.7.8: the game's home song is the launcher's music, 20% quieter (branch `launchermusic`)
- **Asked (Roy 19.11):** "it must also be the song in the LAUNCHER, and turn it down a bit; but raise the HOVER sound on the buttons + the click by ~25%".
- **Changed:** `tools/home-music.mjs` (new) renders js/audio.js `HOME_MUSIC` ('home_a') with the game's own AudioEngine (its master compressor / limiter / reverb, as heard in the game) through an OfflineAudioContext in headless Chromium (scheduled a little ahead at a time with `ctx.suspend`, like the live 25 ms scheduler): the song's whole cycle as the game plays it, 4 passes of 26 bars in its 4 shapes (as written, quiet verse, up a fourth, as written) = 104 bars, 378.182 s (18,152,727 samples at 48 kHz, a whole number of bars). Seamless: started two bars before the cycle's end so the window opens with the previous pass's tails ringing; the first 50 ms (before the first note) cross-fade from the render's continuation past the window's end. Peaks normalised to -1 dBFS, Vorbis q3. `launcher/app/ui/assets/home.ogg` (new, 3.82 MB, ~84 kb/s average, -14.1 LUFS, true peak -1.4 dBFS) replaces `assets/trailer.ogg` (removed from the launcher; `tools/trailer-music.mjs` still renders it). `ui/index.html` `<audio id="music">` source; `ui/launcher.js` `MUSIC_VOL` .55 -> .44 (-20%). `app/package.json` 1.7.7 -> 1.7.8 (`LAUNCHER_VERSION` reads it). Tests: `music.test.mjs` points at home.ogg, `launch162.test.mjs` expects 1.7.8.
- **Not done (needs Roy):** the launcher has no hover or click sound to raise: none in `launcher/app` on master or any branch, and none in the shipped 1.7.7 app.asar (v1.191126). Nothing was added.
- **Loudness as heard:** before, trailer.ogg (-10.4 LUFS) at .55 = about -15.6 LUFS; after, home.ogg (-14.1 LUFS, a soft lullaby with a quiet verse) at .44 = about -21.2 LUFS (about 5.6 dB quieter, more than the 20% alone).
- **Verified:** loop seam on the decoded file: step 0.0086 (neighbourhood max 0.021), no click; `launcher/test/music.test.mjs` 5/5, `launch162.test.mjs` 12/12; `minsize.test.mjs` 2/3: case 2 times out loading the page (30 s) here and fails the same way on master (machine load ~99). Electron e2e not run.
## 2026-11-19 — No loading screen: fade out to black, load under it, fade in (branch `loadfade`)
- **Asked (Roy 19.11):** "if possible, not to see a loading screen; I prefer FADE OUT + FADE IN".
- **Changed:** `main.js loadingScreen` is now a plain black veil (no box, bar or words; `role=status` keeps "Waking up the world" for screen readers). `veilOut()`: entering the world from the home screen (`home.js enterWorld`: New Game, Continue, New Game after deleting a save) or the online character select (`sanctuary.js enter`, during its own 450 ms leave) fades the veil in over that screen in 0.4 s (made solid at once if a busy machine has not drawn the fade by then), and only then is the screen removed, so the scene behind it is never seen. The world loads under the veil exactly as before (same steps, same order). `warmWorld()`: once loaded, the scene's shaders are compiled (`compileAsync`, capped at 4 s) and two frames drawn under the veil, black through the game's fade; then the veil goes and the game's fade brings the world in over 0.6 s (was 1.2 s after the loading screen; a new journey's prologue still sets its own 0.8 s fade as before). The `?play=1` dev start, with nothing to fade from, is black at once. The music plays on through it (setAhead).
- **For Roy to veto:** a load that runs past 2.5 s shows three small pale dots pulsing in the bottom-right corner (a CSS animation, so it moves even while the main thread is building the world), so the black never looks frozen.
- **Verified:** new `tests/loadfade.mjs` 8/8; esbuild bundle builds. Sheet `shots/loadfade.jpg`. Not verified here: the sandbox was at load average ~80 while this was tested. `tests/v31b_home.mjs` could not open its page within its 30 s timeout, so it did not run. `tests/loadmusic.mjs` ran (its reload now waits up to 300 s) but failed 3/8 passed: single main-thread tasks reached 57-72 s in headless swiftshader, longer than the 45 s music lead. It passed 8/8 on the `music` branch at lower load.

## 2026-11-19 — Fast clicks no longer pile up attacks (branch `atkqueue`)
- **Asked (Roy 19.11):** "if I click fast 3 times it does 3 attacks.. it can reach 5-6 extra attacks. It feels like terrible lag.. as long as I keep clicking and the next attack has not started yet, the next attack simply will not happen".
- **Cause:** not lag and not doubled events (one `attack` edge a frame, one update a frame, the step capped at 1/20 s). `Player.update` (`js/entities.js`) COUNTED every press made while a blow was in progress (`atkQ`, up to `ATK_QUEUE.max` = 4, `js/attackfeel.js`) and held the count for as long as she was busy; each blow then took one off, so up to 4 more blows played out with no button down (about 1 s each). It came in with the v1.121126 recovery (9286bdb, 14.11; swing73 had kept one press), the same in the campaign and online, every weapon; online the other players saw the backlog too (each started blow is sent as it starts).
- **Fix:** a press while a blow is in progress (mid-move, the gap between blows, the finisher's pause) is dropped; a press when the next blow may start is that blow. `ATK_QUEUE.max` 1. Unchanged: blow lengths, gaps, speeds, damage, animations, the combo order and window, hold-to-charge (campaign), a held button repeating (online), the .15 s a press is kept through a roll / drink / skill.
- **Measured (master -> branch; blows started / started after the clicking stopped):** 6 clicks in 300 ms: 5 / 4 -> 1 / 0; 20 clicks over 2 s: 6 / 3-4 -> 2 / 0; 6 key presses: 5 / 4 -> 1 / 0; long frames (1/20 s, 4 clicks in each): 5 / 4 -> 1 / 0. Sword, maul, spear, daggers in the campaign; online daggers, the rogue's dagger, a wand, a bow: the same numbers (the bow 7 / 4 -> 3 / 0 on the 20 clicks). Held button online: 3 blows in 2 s, 0 after the release, before and after.
- **Tests:** NEW `tests/atkqueue.mjs` (campaign + online dev start: real mouse clicks and key presses, held clock, slow frames, held button, a click after the blow). `swing73` (its two "a click in the finisher's end / pause is not lost" checks now expect the click dropped: in the finisher's end, and in the gap between blows, the pause itself being gone since the recovery) and `feel62_feel` (combos pressed blow by blow) follow the new rule. Ran: `atkqueue` 9/9 campaign + 11/11 online (on master its burst / stream / key / slow checks fail); `combat93` campaign 28/28 (its online page did not load in 120 s on the loaded test machine); `attack_rate` 26/26; `walkatk` 50 passed up to the 280 s cut, its two online wizard-spark checks fail as on master (54/5 there); with drawing off and one weapon (the machine could not draw them in time): `swing73` game 10/10, `feel62_feel` game 18/3 (master 17/4: the same three, no finisher pause / no hit-stop asked since the recovery); esbuild bundle builds.
## 2026-11-19 — Damage numbers no longer stay after the monster dies (branch `dmgstick`)
- **Asked (Roy 19.11):** "the DMG often stays after the monster dies".
- **Cause:** a skill's blow lands in lines (main.js hitLines); its numbers stack in one column (ui.js floatText o.col) that is held unfaded until its last line, then fades. When the foe fell on an early line, the lines it still owed are dropped (`if (e.dead) return`), so the column never got its last line: it hung there at full opacity for 4 s (and 60 frames) and then blinked out. The same for a damage-over-time column (skillcore ticks) whose foe died.
- **Fix:** `Enemy.die` (entities.js) calls the new `ui.colEnd(t)`: that foe's columns start the normal number fade (1.1 s, then removed; a 2.6 s timer behind it) at once. A column whose lines stop coming for any other reason fades the same way once they are overdue (their gaps + 0.7 s, and 30 frames for slow pages), no longer 4 s unfaded then gone. Columns that get all their lines, and plain numbers, behave as before.
- **Verified:** new `tests/dmgstick.mjs` (8/8; on master's ui.js / entities.js its kill and owed checks fail); esbuild bundle builds.
## 2026-11-19 — BEHIND in the damage font, yellow (branch `behindfont`)
- **Asked (Roy 19.11):** "the BEHIND text should change to our font too, in yellow".
- **Changed:** `tools/dmgfont_extract.py` draws the word BEHIND (the sheet has no B, H or N) like EXP: heavy rounded capitals in the orange row's rim and gradient, slant, outline, the 30% pull; then its fill is moved to a yellow (242,208,64), and it is placed at the end of the last atlas row (every other rect and pixel unchanged). `js/dmgfont.js` `glyphBehind`: the word at the MISS word's size (16 px x --ftk) on the crit float; `js/ui.js` floatText draws it for `o.word === 'BEHIND'`; the three "Behind!" floats (js/online/jobt1.js, js/skillsv4/skills/b05.js, js/online/jobplaces.js den) pass `{ word: 'BEHIND' }`. As with MISS, every language shows the English word. The crit float's own motion (its pop) is kept.
- **Verified:** esbuild bundle builds; in-game before / after sheet `shots/behindfont.jpg`.
## 2026-11-19 — Music plays on through the world load; a warmer home-screen song, two candidates (branch `music`)
- **Asked (Roy 19.11):** "while the game loads after choosing a character, the music gets stuck"; "the home screen needs somewhat different music, more pleasant and less sad".
- **Cause of the stall:** the music is scheduled from the main thread (a 25 ms timer, `audio.js` tick) only ~0.12 s ahead of the audio clock. `startGame` builds the world in long synchronous tasks (terrain, places, chunks, shaders): each left the song with nothing scheduled, then it jumped ("resync") once the thread was free. Measured before the fix (headless): worst gap 18 s (campaign) / 32.5 s (online), 7 / 12 resyncs.
- **Fix:** `Audio.setAhead(secs)`: songs are laid down that many seconds ahead and topped up whenever the main thread breathes; the audio thread plays them on through any stall. `main.js musicAhead`: 45 s from the start of the load (`startGame`, and `startOnline` as the select closes) until 6 s into the world, then back to the normal horizon. Song changes still fade the bus at once. One-time cost of laying 45 s down: ~0.6-0.8 s in headless swiftshader (far less on a PC), with no note late.
- **Home song:** new `home_a` (F major, 66 bpm, lullaby: aulos line over lyre arpeggios, soft choir, frame drum on the downbeat) and `home_b` (G mixolydian, 72 bpm, light shepherd's dance: lyre tune, aulos answer, frame drum + tambourine lilt). `HOME_MUSIC = 'home_a'` in `audio.js` is the one line that switches; it plays as `home` on the home screen (showTitle, sign-out) and on the online character select (sanctuary.js, was the story's `temple`), so it carries on unbroken from home to select. The old `theme` and `temple` songs are unchanged (temple still plays in the story). Renders: `shots/home_music_A.ogg`, `shots/home_music_B.ogg` (30 s each, offline with the game's engine).
- **Verified:** new `tests/loadmusic.mjs` 8/8 (campaign New Game and online dev start: worst underrun 0 ms, no late note, no resync through tasks up to 31 s); `tests/audio33b.mjs basics` 8/8; `tests/v31b_home.mjs` 85/85; esbuild bundle builds.
## 2026-11-19 — GM commands round 2: special events, /job, /skills, admin always, ADMIN uses every weapon and skill (branch `gmcmds`)
- **Asked (Roy 19.11):** "many things in /cmd do not work; SPECIAL EVENT - NOT BUILT YET??? build it; JOB; SKILLS and get everything; ADMIN kept forever, no code at each entry; ADMIN is a job of its own that uses every weapon and every skill".
- **Audit:** all 157 registry commands, `docs/gm_commands_audit.md` (17 built, 17 fixed, 35 worked, 33 still off with reasons, 55 not applicable). The main failure: every admin command answered FORBIDDEN after each entry until `/admin <code>`.
- **Server (`20261224100000_gm_admin_events.sql`, setup.sql regenerated):** admin = the character's role (is_admin, admin_for, the flag follows the entered character; admin_unlock yes without a code, admin_lock keeps an ADMIN character admin); `private.gm_events` + `/specialevent` family and `/exprate /droprate /mesorate /bossdroprate` (confirmed, audited, announced; the server's EXP / drachma / world-save limits x the running event); `/job`, `/skills`, `/warpmap`, `/servermessage`; `/checkdmg` (page). `gm_registry().events`.
- **Client:** `js/online/gmcmd/events.js` (new: x EXP, drachmas, drops, boss spoils while an event runs), `index.js`, `strings.js`, `dev.js`, `registry.js`; `/admin` says admin is permanent (`admindrop.js`); `/skill` also runs `/skills all`; an admin's grips and WEAPONS 200 hand rules ignore job and path (`jobarms.js`, `weapons200/hands.js`); the v4 skills window lists an admin's skills of every job.
- **Not built (reasons in the audit):** buffs, face/hair, monster commands (authority page), quest commands, resetskill, clearslot, hide; staging / owner / dangerous ones by design.
- **Verified:** tests/gmcmds_sql.mjs 53/0 (new); gm157_sql 59/0; roles_sql 63/1 (the 1 = top-list check, fails on master too); gm157 data 6/0, browser 25/1 before the search check was updated for the new boss-spoils events; account_sql 57/0; staff / anticheat SQL: their old "code needed" checks updated to admin-always; esbuild bundle OK. Failing on master too, not touched: admin_drop sql (cap 5x vs 5.25x), weapons200_sql migration-order check. Not run: server/supabase/test/db.test.mjs (docker).
## 2026-11-19 — gpufix: rig atlases on CPU canvases, WebGL diagnostics in F3 Copy and bug reports (branch `gpufix`)
- **Reported (Roy 19.11, v1.191126 on his PC):** monsters and many NPCs not visible, the hero all black although dressed. Not reproduced in the sandbox (SwiftShader; tier high + MSAA, a job's warm-up, KHR_parallel_shader_compile emulated, a context loss and restore all draw the characters).
- **Changed:** `js/rigbatch.js`: the atlas canvases (1024x1024 pages, a rig's own atlas) are made with `willReadFrequently` (Chromium's CPU canvas): a GPU-backed canvas of that size is wiped blank by a driver reset / GPU memory pressure (characters drawn from it go black) and is copied card to card into WebGL; same pixels, same uploads. `?rbgpucanvas` = as before. `js/perfhud.js`: `glDiag()` (programs the driver failed to link, with the log; context losses) on the F3 Copy line and in the bug report context (`gl`); read only when asked, never per frame.
- **Not confirmed:** the root cause on his GPU. His next F3 Copy / bug report shows `gl ok Np` or `gl FAIL ...`.
- **Verified:** esbuild bundle builds; headless online gfx=high: `gl ok 79p`; a deliberately broken program gives `gl FAIL 1/84p: ...` in the line and the report context; characters draw after a WebGL context loss and restore.
## 2026-11-19 — The Cowardly Mimic: a chest variant that runs away, up the cave's rope (branch `mimic`)
- **Asked (Roy 19.11, spec `refs/mimic_rope_chase/*_v2`):** 30% of eligible existing chests (one fixed roll per chest) grow legs, eyes and teeth and flee; in a completed cave with its exit rope down it runs to THAT rope, climbs it, she follows by the rope's own exit and catches it outside; the chest's own loot once; safe recovery; feature flag; online authority and ownership kept.
- **Changed:** new `js/mimic.js` (roll, chase state machine, poses, the model: `props.js makeChest` + a baked face, teeth and two legs). Hooks: `interiors.js openCaveChest` asks `g.mimic.caveChest` first, its loot block moved unchanged into `payCaveChest(g, R, def, lv, at)` (the one payout, also for a catch); `poi.js chestApi openIt` asks `g.mimic.groundChest(c, give)` before its lid; both chests' interact `cond` and `onBuild` visibility respect `mimicAway`; `main.js` installs it. Audit map and spec -> code mapping: `Documentation/MIMIC_INTEGRATION_REPORT.md`.
- **Flag:** off by default (spec config `enabled_by_default: false`); `?mimic=1` / `?mimic=0`, `g.mimic.setEnabled(on)` (off mid-chase resolves it). Off: `caveChest` / `groundChest` return false before anything else; chests behave as on master.
- **Persistence:** `g.flags['mimic_<instance>'] = 'r'` while unresolved (instance `cave:<id>`, online `cave:<id>:<cycle>`, `chest:<id>`); the next open after a reload is the ordinary one. No server change, no SQL.
- **Cost:** nothing while no chase is on (no updater, nothing in the scene). One chase: 8 draws of its own in the main pass + 1-3 in the shadow pass (measured by object in `tests/mimic.mjs`: 9-11 per frame), one at a time (`maxActive` 1); steering decisions at 8 Hz, a few transforms a frame, no allocations in the frame; the chase's own tick measured 0.056 ms average, 2.4 ms worst (255 frames, cave + outside, this sandbox under load ~80, SwiftShader; Roy's PC not measured). Reason for > 2 draws: the chase is short (22 s ground, 65 s cave) and rare (30% of eligible chests, on open).
- **Verified:** `tests/mimic.mjs` (campaign, `?mimic=1`): 10,000-id roll 31.0%, fixed per id; cave1 rope chase (runs to the real rope, climbs 6.6 m, rope still usable, she climbs out, it is 5.8 m from the real exit, caught: `cave_cave1` set, one payout; another catch / open pays nothing); open-world chest timeout -> recoverable -> she walks away -> original chest back (flag 'r') -> ordinary open pays once; ground catch pays once; off mid-chase restores the chest; with it off chests open normally; no page errors (35/35 over two runs). `tests/cave_rope.mjs` 19/19 (feature off). esbuild bundle builds. Proof `shots/mimic.jpg` / `.gif`.

## 2026-11-19 — Movement: WASD the screen's way, she faces the mouse; the full run 1.3 x the walk (branch `movefeel`)
- **Roy (19.11, on v1.191126):** "all movement with the character is stiff as it is now, it should be like before the last movement update"; then the exact spec: "AWSD actively go the way they are meant to go, and the mouse points where the character looks. The run: slow it by 40%, it is really too fast; it should be about 30% faster than walking, work it out. Whoever raises SPEED etc. gets bonuses by what he raises, not related to our base speed."
- **Keys** (`js/main.js` aimRelMove): run173's turning of the keys into the aim's frame is gone: W / A / S / D walk her up / left / down / right on the screen (worldMove), as before run173. Mouse and keyboard: she faces the cursor while she walks (ctl.rel; run173's latch when the cursor is on her figure and the heading kept over the HUD stay). Keyboard only, controller, touch, click-to-move, mounts, boats: unchanged (she faces the way she goes).
- **Run** (`js/runblend.js` AR_MAX 1.516 -> **1.3**): walk 6.2073 m/s (unchanged); full auto-run 9.40896 -> **8.06949 m/s** (-14.2% in m/s; 1.3 x the walk: the run's extra over the walk +51.6% -> +30%, i.e. 42% less; Roy's "30% faster than walking" taken as the target); wait 3 s and ramp 3.6 s unchanged; the weapon trail at 81.5% of the ramp (autoK 1.2445, trailRef 1.1314; online figures read the same); campaign Shift sprint 8.91 m/s unchanged (now faster than the auto-run). Speed bonuses (gear, buffs, the speed stat: `Player.speedK`, the dev `?spd`) multiply on top as before.
- **Direction rules** (`js/entities.js` AIM_REL runCos -1, back 1): with the keys free of the aim, any direction builds the auto-run and a walk away from the cursor is at full pace (run173 had: forward-only run, backpedal x .7). run173's leg gait (`models.js` legFree / STRAFE) stays: walking off her facing strides sideways / backwards.
- **Kept from v1.191126 (not asked to change):** move154's walk speed, monster hitbox x1.3, a blow on the move facing the cursor (AIM_LINGER), the run not cut by a monster merely nearby; zoom170's camera.
- **Tests:** `tests/run173.mjs` rewritten for the screen keys (cursor to her right: W / S strafes, A a backpedal, D forward, all at the walk's pace, every way builds the run, latch on her, Keyboard only) and 1.3 x; `tests/move154_movement.mjs` top 8.069; `tests/aim78.mjs facing`: walking she faces the cursor (was: the walk). Results in the branch report.
## 2026-11-19 — EXP gains in the DMG font: smaller, soft white (branch `expfont`)
- **Asked (Roy 19.11):** "the EXP font like the other DMG fonts, but noticeably smaller and in a soft white".
- **Changed:** `tools/dmgfont_extract.py` adds the atlas's last row `w`: the orange digits after every other step (30% shape) recoloured to a soft white #ece8de (one hue / saturation / value move: gradient kept, the dark rim now warm grey, white outline kept), a '+' and the word EXP (the sheet has no X or P: drawn in the style of its words, heavy rounded capitals, slant, rim, outline, the orange row's gradient, then whitened). The rows above are pixel-identical and keep every rect, so the damage numbers, their colours and sizes are unchanged. `js/dmgfont.js` `glyphExp` / `fitsExp`, `js/ui.js` floatText: an exp float "+123 EXP" is drawn in the row (digits EXP_DIGIT_EM .62 of the .ft.exp size, ~0.55 of a damage number's height; EXP capitals ~3/4 of the digits); "+312k EXP" and the skill labels that use the exp float stay text.
- **Verified:** esbuild bundle builds; in-game before/after sheet `shots/expfont.jpg`.
## 2026-11-19 — Dagger hand, third pass: the fist continues the forearm's line (branch `daggerhand`)
- **Asked (Roy 19.11, three reference pictures in `/mnt/project-files/serpents-oath/refs/dagger_grip/`):** a clearly closed fist, wrist straight, the dagger out of the bottom of the fist at rest, the pommel above it.
- **Changed (`js/hands.js`):** `DAGGER_WRIST` 60 -> 25 degrees: the dagger hand's wrist gives only a little toward the hilt, so the fist stays on the forearm's line (the hilt sits a little diagonal in it, as in the references). The fingers' and thumb's shape is the shared grip shape, unchanged (it is the swords' too). Fist daggers, the wide daggers' flat-to-body and roll, and the dagger's direction per stance are unchanged.
- **Verified:** sheet `/mnt/project-files/serpents-oath/shots/dagger_hand.jpg` (NOW only: our hand beside the matching reference, plus the game camera distance; woman and man; module page, not the full game); tests as listed in the commit report.

## 2026-11-19 — Dagger hand, second pass: the weapon hand is the mirror of the free hand (branch `daggerhand`)
- **Asked (Roy 19.11, after the entry below):** "Look at how the OTHER hand looks and do a MIRROR; all that is needed after that is to arrange the fingers so they grip the weapon. It should be simple."
- **Changed (`js/hands.js`):** the reverse-grip shape (`gripr`, `reversed()`) is removed. `daggerHand()`: a hand that holds a `dagger`-style weapon no longer turns with the dagger; it sits straight off its forearm as the empty hand does (the hand bone's turn taken out), fingers closed at the grip's size, and only the wrist gives, up to `DAGGER_WRIST` (60 degrees), to lay the fist on the hilt (either way along it). A fist dagger (katar, push dagger, claws) closes round its cross bar. Everywhere: at ease, walking, running, fight stance, blows; both hands of a pair; both bodies. The dagger's own direction, the wide daggers' roll and the fist daggers' carry (entry below) are unchanged; swords and other classes untouched.
- **Performance:** no new shapes, no new draws, no per-frame allocations (module scratch quaternions). Not measured in ms.
- **Verified:** sheet `/mnt/project-files/serpents-oath/shots/dagger_hand.jpg` (free hand / mirrored free hand / weapon hand before / after; standing, walking, fight stance, mid-blow; module page, not the full game); `hands82` 6/0; esbuild bundle check passes.

## 2026-11-19 — Dagger hand: the flipped hand at ease, wide daggers' flat toward the body (branch `daggerhand`)
- **Asked (Roy 19.11):** "notice the character's HAND is simply flipped; fix the hand. WIDE daggers (the ones that do not look like a small sword) always have the wide part toward the body when standing; when attacking, the weapon pivots according to the attack."
- **Cause:** out of a fight a dagger is carried point down from a lowered arm (`models.js` carryV), but the only gripping hand was the forward grip (blade out of the thumb's side). To hold a blade pointing down it was drawn turned over: thumb down, palm away from her body, bent square off the forearm (measured against the elbow's hinge: the sword's carry +1, the dagger's -1). And daggers were left out of the edge roll swords have (axeRoll), so the flat faced front.
- **Changed:**
  - `js/hands.js`: a reverse-grip hand (`gripr:<r>`, the same closed hand built half a turn round the forearm's line; cached like the other shapes), picked by `reversed()` only for a `dagger`-style weapon carried at ease while the forward grip would face away. In a fight (stance, blows, skills) the hand is as before. Swords and every other class never take it.
  - `js/models.js` carryV: a fist dagger (katar, push dagger, claws: `fistR/fistL` > 0) at ease lies along the forearm as it does in a fight, instead of hanging point down from a wrist bent square.
  - `js/models.js` edgeAxis (`DAGGER_WIDE`): a wide dagger takes the sword's roll: flat toward her body at rest, edge into the swing during a blow, back afterwards. Wide = anything past the hilt (z > 9 cm) reaching 5 cm or more to a side.
  - **Wide (rolls):** WPN-0122, 0123, 0124, 0125, 0127, 0129, 0131, 0132, 0133, 0134, 0135, 0136, 0137, 0138, 0139, 0140, 0141, 0143; older: rog_autolycus_dagger, rog_medea_knife, rog_nyx_eclipse, rog_talon_knuckles, rog_raptor_claws, rog_twinfang_punch, rog_crescent_wrist, rog_scorpion_stinger, rog_serpent_fang, rog_obsidian_talons, rog_moon_hook. **Narrow (as before):** WPN-0126, 0128, 0130, 0142; rog_harbor_shiv, rog_parazonium, rog_xiphidion, rog_nyx_thorn, rog_heel_seeker, rog_erebus_fang, rog_hermes_fang. (0138 / 0140 pass on their ornaments, not the blade.)
- **Not changed:** swords and other classes, attack keys and timing, reach, damage, sounds, the fight stance's hand.
- **Performance:** no new draws; no per-frame allocations (one string per grip change, one geometry per grip size cached, the wide measure once per weapon). Not measured in ms.
- **Verified:** sheet `/mnt/project-files/serpents-oath/shots/dagger_hand.jpg` (before / after; rendered in a module page with the game's rig and renderer, not the full game); `hands82` 6/0; `weapons200_models` r1a 44/0, r1b 44/0; `motion` 17/9, the same 9 failing on master; esbuild bundle check passes.

## 2026-11-19 — Dagger grip: the 200's katar, push and claw-gauntlet daggers held in a closed fist (branch `daggergrip`)
- **Asked (Roy 19.11, live v1.191126):** "the hero holds a DAGGER very weirdly".
- **Cause:** the 200's daggers carry no geometry archetype (`geo: null`, `weapons200/online.js`), so the hilts that are not a plain handle got none of the seats today's archetype daggers have (`models.js` GEO_SEAT: PUNCH_DAGGER fist .92, KNUCKLE_CLAW fist 1), and the hands' grip measure (`hands.js` surfRadius) met the katar's side bars and the gauntlet's plate and opened the hand to its widest grip (5.2 cm, fingers spread flat on the hilt). Affected: WPN-0122 / 0134 (katar), 0123 / 0135 (claw gauntlet), 0131 / 0143 (push dagger); 0122 (level 10) and 0123 (15) are a rogue's first daggers. The 16 plain-handled daggers already sat as today's daggers (same grip 2.8 cm, same pose); unchanged.
- **Changed:** `js/weapons200/models/r1a.js` D_HOLD (katar / push -> PUNCH_DAGGER seat, gauntlet -> KNUCKLE_CLAW, grip 2.4-2.8 cm), set by `dagger()`; `js/weapons.js` buildPart carries the builder's `hold` as `userData.seat` / `gripR`; `js/models.js` gripSeat reads `seat` when there is no `geo`; `js/hands.js` gripRadius takes `gripR` when given. Only where the model sits in the hand: the item's geo, reach, moves, stats and the models / icons are unchanged.
- **Verified:** sheet `/mnt/project-files/serpents-oath/shots/dagger_grip.jpg` (before / after, idle + blow, woman + man); `weapons200_models` r1a 44/0, r1b 44/0; `hands82` 6/0; esbuild bundle check passes.
- **Dagger sound (Roy 19.11, "sounds like a gunshot, should be the old one"): not changed.** In the published v1.121126 bundle and now, a rogue's dagger blow on a wolf plays the same sounds (pack family `dagger`: swing_01, impact_fur_01, the pack's synthetic zbang thump at .165, the wolf's body / hurt); a 200 dagger and a v1.121126 dagger map identically (catOf dagger, weaponCategory sword1, voice iron/medium, HEFT .55). Needs Roy's word on which sound he means.
## 2026-11-19 — Satchel preview: one fixed framing for every loadout (branch `invpreview`, follow-up)
- **Asked (coordinator for Roy):** with a sword she was ~1.5x bigger than with a spear and wings were cut; a weapon swap must not change her size either. One camera distance for every loadout, at the spear-case size, zoom-in kept, inventory only.
- **Changed (`js/preview.js`, `steady` only):** the camera distance is now `ROOM` (1.525) x her body column's fit / 0.8, whatever she wears or holds; no weapon or gear widening (the shaft-length code is gone). Her column (hips line, head height) is read once per body (`refOf`, keyed by V / the online build) so a stance that sinks her head never changes it. Inspect window unchanged.
- **Verified (headless campaign):** camera distance 13.6279 for bare, Val's dress, sword, spear (trident), polearm, Helios wings + hunt helmet, leather chiton + fleece mantle + shield: identical (0.00%). The campaign has only blade/spear/polearm weapons, so dagger/staff/bow could not be equipped. Polearm head fits; the Helios wings' left tip touches the edge at the default turn. Bundle OK. Sheet `shots/invpreview.jpg` (updated).

## 2026-11-19 — Satchel preview: 20% smaller, zoom in only (reset on close), same size whatever she wears, toggle stays put (branch `invpreview`)
- **Asked (Roy 19.11):** the inventory's character PREVIEW 20% smaller; only ZOOM IN, always reset when leaving the INVENTORY; bug: each garment put on changed her size a little; the open/close PREVIEW button must stay in the same place open or closed.
- **Changed:**
  - `js/preview.js`: new `steady` option (the satchel's figure only; `online/inspect.js` unchanged). Her frame is solved for a fixed column of her body read from her skeleton (hips line, head centre + `REF.top`, radius `REF.rad`), not from the meshes she wears, and drawn at 0.8 of that fit (`SMALL`). Gear (wings, cape, shield, sword) no longer widens the frame there; a spear/staff/polearm still may (pose170c), up to 1.6x her body.
  - `js/ui.js`: wheel zoom clamped to 1..2.2 (was .75..2.2), so it only comes closer; `ui.closeInventory` resets zoom to 1. `sidePlace` also runs while the panel is closed and sets `--pvtgr`, so the closed toggle stands where the open one stands (outer edge of the panel); the resize listener is kept while the satchel is open.
  - `style.css`: `.pvtg` `right: var(--pvtgr, -15px)`.
- **Not changed:** turning, double-click reset, the worn slots, the panel's layout and slide, the online inspect window, the yaw on close.
- **Verified (headless campaign, 1280x720):** camera distance over bare / Val's dress / leather chiton / Helios wings / fleece mantle / hunt helmet: before 10.91-11.16 (2.3% spread), after 13.641-13.655 with a polearm and 8.945-8.961 with a sword (<0.2%: only her idle sway); her figure ~0.8x the old size. Toggle at x=1046 open and closed (before: 1046 open, 872 closed). Wheel out from the default: zoom stays 1 (before 0.75); in: 1.59; closed and reopened: 1 (before it kept 1.19). No page errors. esbuild bundle OK. Sheet `shots/invpreview.jpg`. Not run: `tests/pose170.mjs preview` (machine overloaded).
- **Trade-off:** in the satchel wings, capes and shields are now cut at the window's edge instead of widening the frame (that widening was the size change); a spear/staff/polearm still widens it, so changing the weapon type (not clothes) still changes the framing.
## 2026-11-19 — All windows can be dragged by their head (branch `dragall`)
- **Asked (Roy 19.11):** "we agreed that ALL the windows in the game can be moved; it didn't happen even though we said it did."
- **Audit:** `docs/windows_drag_audit.md` lists every window, panel and dialog (campaign and online) with whether it could be dragged before and after, plus what stays fixed and why (world map, death screen, loading / home / character screens, cinematics, the HUD, chat, the NPC dialogue box, notifications, pop-ups, the gamepad drawer, dev overlays).
- **Changed (now dragged by the head through `winmgr.js makeDraggable`, as the others: front on click, kept on screen, snapping, remembered per window for 10 minutes, Escape order unchanged):**
  - Satchel (`ui.js`). When it is docked beside a shop or the trade window, its head drags the pair (`shopdock.js`, `online/trade.js` hand the head to the host window).
  - Sell window (`sellwin.js`), fusion (`fusion.js`) and the online craft window (`online/craft/window.js`).
  - Every `ui.overlay` frame except the death screen: settings / pause, how to play, skills how-to, controls picker, mount note, Second Oath, Lethe question, job tour.
  - Bug report (`bugreport.js`), the knucklebones table (`astragaloi.js`) and the master's demo bar (`online/startisle/masterdemo.js`).
  - Stats window (`online/statswin.js`): it was made draggable but stopped moving at once, because it redraws its head (the first redraw comes with the server's answer right after it opens) and only the first head was hooked. Each new head is now handed over.
  - `winmgr.js`: a `canDrag` option (the docked satchel), `winOf(el)`, and `addHandle` lets go of a handle that is no longer in the page.
- **Not changed:** the windows' look, size, content and default position. `tests/r33_win.mjs`' satchel check now expects the drag (it asserted the old fixed satchel).
- **Seen, not fixed (pre-existing on master, not asked):** after a click on a shop, the shop's full-screen backdrop comes in front of the docked satchel (z order), so the satchel cannot be clicked until it is raised again.
- **Verified:** `tests/windows_drag.mjs` (real mouse drags on each window's head, campaign + online dev start). Bundle check with esbuild OK.

## 2026-11-19 — Level-up, shapeless light: soft outburst to the sides, aura, softer column and rune, title 90% (branch `levelup4`)
- **Asked (Roy 19.11):** "still too shape-y; more shapeless, really light bursting out of you to the sides, with a little light wrapping around you"; LEVEL UP 10% less opaque.
- **Changed (`js/levelupfx.js`, test):**
  - Removed: the two ground rings, the spark streaks, the 22 rays, the four-ray star flare, the light lines rising from the circle and in the shaft, and the ribbons' bright edge.
  - Burst at her waist: two waves of wide, overlapping soft glows fly out to the sides with uneven reach, growing and fading, around a soft bloom at the peak.
  - Aura: the ribbons are now wide bands feathered on both sides and along their length, plus a soft glow on her body.
  - Swirling column: wide, faint, overlapping glows; no near-white core and no lines.
  - Embers: fewer, softer. Glows fade to amber, not dark brown, so they leave no smudge.
  - Reduced-motion version: soft glows instead of sparks.
- **Rune circle:** kept, softened. Its lines and circles are feathered and wider, and their bright highlight is lower. The Greek-key pattern stays readable.
- **Title:** opacity x0.9 throughout (`TITLE.alpha`).
- **Not changed:** timing, x0.7 slow motion, local only, draws (+4 at peak).
- **Verified:** `tests/levelupfx.mjs` 41/41 (title at 0.9 opacity). Proof `shots/levelup_new.jpg` (374 KB) / `.gif`.

## 2026-11-19 — Level-up polish: bigger world title, visible swirling light column (branch `levelup3`)
- **Asked (coordinator for Roy):** at the default camera the title was too small (~120 px) and the light column could not be seen. Make the title about 1.6x (about 1.9 H wide). Make the circling column clearly visible: about 1.3 H tall, a brighter gold core, a soft wide glow and a trailing ribbon, 1.5-2 turns. Keep everything else.
- **Changed (`js/levelupfx.js`, test):** the title text is now 1.9 H wide (was 1.2 H), ~195 px at 1280x720 by default. Swirl: 1.3 H tall (was 0.85 H), 1.8 turns (was 1.6). Each step lays a column of 4 bright gold cores, a wide soft amber glow, two trailing ribbon glows, and rising streaks. Still glowp particles, no new draw.
- **Toned down:** the levelup2 proof frames were taken during the game's start fade-in, so they looked dark and the burst was tuned too bright. Burst rays, flare, core glow, sparks, rune glow and floor pool are now back to softer levels. The proof now waits for the fade-in to end.
- **Not changed:** timing, x0.7 slow motion, local only, rune on the floor, burst at the waist, draws (+4 at peak).
- **Verified:** `tests/levelupfx.mjs` 41/41 (title 1.6-2.2 H wide, follows her). Proof `shots/levelup_new.jpg` (385 KB) / `.gif`.

## 2026-11-19 — Level-up animation, Roy's notes: world title, swirling light column, burst at the waist (branch `levelup2`)
- **Asked (Roy 19.11):** "LEVEL UP above the character, nicely, not on the screen itself"; "a small light column that spins around you for a moment"; "the floor is really pretty; I'd like it at the character's waist and bursting out to the sides, more like light, less like a defined shape".
- **Changed (`js/levelupfx.js`, `style.css`, test):**
  - Title: now a label anchored in the world over her head (like the names over players). Its foot is 1.45 H over her feet and its text is 1.2 H wide (about 2.5-3x her width), sized from the camera's projection each frame. It follows her and is first in `#ui`, under the windows. It is no longer a big screen overlay, and the banner clamp is gone. Gold styling, diamonds and timing kept.
  - New swirl (0.43-1.35 s): a small column of light circles her 1.6 times at 0.85 H, leaving a curling trail (glowp particles, no draw).
  - Burst (sparks, rays, peak flare) now comes from her waist (0.55 H). Each ray is a soft core in a wide feathered glow flying out to the sides. The hard 44-ray star drawn in the ground quad is removed, so the quad shrank from 4.4 H to 2 H.
  - The Greek-key rune circle and the light pool stay on the floor (Roy: "the floor is really pretty"). The pool is a little softer.
- **Not changed:** timing, the x0.7 slow motion, online behaviour (local only), draws (+4 at peak).
- **Verified:** `tests/levelupfx.mjs` 41/41: world label over her head, sized 1.0-1.4 H, follows her. Proof `shots/levelup_new.jpg` / `.gif` at the default camera.
## 2026-11-19 — Server chat for PARTY / GUILD / FRIENDS; the channel list as wide as its button (branch `chatsrv`)
- **Asked (Roy 19.11, via the coordinator):** a real server-side chat for PARTY, GUILD and FRIENDS (the global chat's mute, rate limit and filter; only the group reads it), delivered as SQL Roy runs; and "the PARTY/GUILD list exactly the width of the ALL button; widen it slightly if needed".
- **SQL (Roy runs it, after every earlier migration):** `server/supabase/migrations/20261222100000_chat_channels.sql` (also in `setup.sql`): one new function `public.chat_group(p_kind, p_text)` (kind party | guild | friends). The speaker, the group and the readers are the server's (rt_speaker; party_members / guild_members / friends both ways; guild and friends only online); `chat_text` + `chat_take` as `chat_send` (CHAT_LENGTH, masked, MUTED, CHAT_RATE: one line = one message of the limit); delivery `realtime.send(..., 'gchat', 'player:<reader>')`, the channel only the reader's account joins and only the server writes, so no new channel or policy. NO_ONE_ONLINE sends nothing and spends nothing. No table, row or policy change; re-runnable; granted to authenticated only.
- **Client (`js/online/chat.js`):** PARTY / GUILD / FRIENDS call `chat_group`; a `gchat` on my player channel shows with its tag (server-sent only; dedupe; ignore list). Until the SQL is run (404) the page falls back, for its life, to the previous paths (party broadcast, whisper fan-out). Button: as wide as its longest channel name (the names stacked unseen in one grid cell), one width for every channel; the list is exactly that width, left-aligned (`style.css`). The ALL label now shows the Spanish word too.
- **Verified:** `tests/chat_group_sql.mjs` 28/28 (local Postgres); `tests/chat_channels.mjs` (en/he/es: picker, widths, fallback, server path). Shot `shots/chat_channels.jpg`.
## 2026-11-19 — EXP rail figures and ends; one 3 px spacing across the HUD (branch `expbar2`)
- **Asked (Roy 19.11):** current / needed at the rail's right end like HP and MP; the % in the middle, on hover only; the rail's ends with the HUD's rounding, minimal margins; every gap in the HUD the HP-MP gap.
- **Changed (`js/hudopts.css`, option 3):** the rail 10 px in from both plate sides (each pill end's centre under its corner's centre, 3 px clear of the rounding), 3 px under the slot band and over the plate's bottom; `.num` always shown at its right end (8 px in), the % centred on hover. One 3 px gap between HP / MP / ST, medallion and bars, bars and the upright rule, the rule and the first key cap, the skill squares, ULT (margin 4: its 1.12 scale), divider and potions (3 px to the potion's key cap); plate insets 10 px left and right. The potions' counts sit in the slot's corner (no longer over the rail). The plate's width is kept: the freed width goes to the bars, `--o8b = 281 + (skills - 1) x 3` (x 2 over 8 skills, 0 over 13, -6 with quick slots; the quick-slot group keeps its spacing).
- **Verified:** plate rects / radius / frame / background identical to `?expbar=0` for 6, 4, 9 and 14 skills and with quick slots, with and without MP, en and he; gaps measured (all 3 px); `tests/hudbar.mjs` 28/0, `tests/readability.mjs` SCENES=hud campaign 12/0. Sheet `shots/expbar_final.jpg`.

## 2026-11-19 — EXP rail (option 3) is the HUD; slot-height stats, HD medallion, one label style (branch `expbar`)
- **Asked (Roy 19.11):** option 3 as the default; the rail ends exactly at the last potion and grows / shrinks with the bar; "EXP" and the % inside the rail like HP and MANA; HP + MP + ST together and the level circle exactly the skill squares' height; the circle 15% more HD; HP / MP / ST / EXP labels in one font and weight, the values too.
- **Changed:** `EXPBAR_DEFAULT = 3` (`?expbar=0` gives the old place). `js/hudopts.css` option 3: slot band 15-79 px (before the 1.1 scale) shared by the slots, HP 22 + 3 + MP 22 + 3 + ST 14 and the 64 px medallion; the stats column stays 350 px (8 + 64 + 8 + 258 + 12); the rail 82-94 px from the medallion's left edge to the last potion's right edge, pinned to the plate (moves in the same frame as the bar); "EXP" centred in the medallion's column, the % 26 px in from the end (clear of the potion count), hover shows current / needed; labels 12 px bold, values 12 px (HP, MP, EXP %). Without MP (plate 91 px): HP / ST at the band's ends, rail 79-90. `js/ui.js` `medalHD()`: the medallion on a 32 px grid (was 28): lit rim, engraved groove, inner lip, eight rivets, inner ring and sheen; same colours.
- **Verified:** plate / stats / skill-bar rects, radius, frame and background identical to `?expbar=0` with and without MP, en and he; alignment measured (slots, bars, medallion 15-79; rail right = last potion right with 2 removed and 3 added skills); `tests/hudbar.mjs` 28/0; `tests/readability.mjs` SCENES=hud campaign 12/0. Sheet `shots/expbar_final.jpg`, GIF `shots/expbar_rail_resize.gif`.

## 2026-11-19 — EXP bar options at the bottom of the HUD, behind ?expbar=1/2/3 (branch `expbar`)
- **Asked (Roy 19.11):** move the EXP bar down to the bottom part of the HUD, nicely; 3 options; everything in a tidy grid; the HUD's shape must not change.
- **Changed:** `js/hudopts.js` `EXPBAR_DEFAULT = 0` (as today), `expbarOption()` / `applyExpbar()` put `exp-b1..3` on `#ui` (`?expbar=N`, `ui.setExpbar(n)`); `js/ui.js` calls it and sets `data-pct` on the EXP bar; `js/hudopts.css` rules for option 8 desktop: 1 Rim line (thin full-width pill on the plate's bottom edge), 2 Stats footer (EXP under the medallion, a 14 px pill under the bars with the %), 3 Segmented rail (20 steps, full width, "EXP 63%" in the medallion's column). An empty row of today's EXP height keeps the plate's height.
- **Verified:** in game (1280x720, DSF 2): `.dock`, `.hud-bottom`, `#stats`, `#skillbar` rects, border radius, frame shadow and background identical to today in all three options, with and without MP; `?expbar=1` puts the class on; no page errors. Sheet `shots/expbar_options.jpg`. Default unchanged until Roy picks.

## 2026-11-19 — Chat channels: ALL / PARTY / GUILD / FRIENDS / WHISPER picker (branch `chatch`)
- **Asked (Roy 19.11):** when Enter opens the chat, a choice on the LEFT of the text box of where to write (PARTY, GUILD, FRIENDS, WHISPER), ALL by default; a click opens a list to pick from.
- **Changed:** `js/online/chat.js`: the old channel label at the field's left is now a pill button (same place, the channel's colour, a caret) that opens a list upward; Tab / Shift+Tab cycle the channel, in the open list the arrows + Enter pick and Esc closes only the list; the field keeps the focus throughout. The choice lasts for the page's session (module-level, survives a chat rebuild). Labels in he/en/es; layout not mirrored. `style.css`: the button, the list, the party / guild / friends line colours. Chat box size and place unchanged.
- **Where each goes (no server change):** ALL = `chat_send` global as before. PARTY = a signed broadcast (event `chat`) on the existing `party:<id>` channel; readers accept it only signed by a member of their own party and show the server's name for that member; masked both ways; the server's mutes / rate limit are not on this path, so the sender keeps the same numbers (5 per 8 s, 20/min) and readers drop a faster member. GUILD / FRIENDS = the `whisper` RPC to each online member / friend (`social_state`), so every server check applies; each whisper costs one message of the account's rate limit, so one line reaches at most 5 people at once ("It reached k of n" otherwise), and readers see it as a whisper. WHISPER = the field starts with `/w <last whispered name> ` (the existing /w).
- **Server work it would need for full GUILD / FRIENDS / PARTY moderation:** a guild channel (`chat_send` accepting `guild:<id>` / a friends fan-out, RLS for `chat:guild:<id>`) and party chat through `chat_send` for mutes. Not done (no DB change asked).
- **Verified:** Playwright, real chat on a stand-in realtime layer, en + he: 50/50 (open, default ALL, list above the button, keyboard, each channel's call, party in: member / unsigned / outsider, persistence, no-party message); `tests/gm157.mjs game` 23/23; esbuild bundle. Shot `shots/chat_channels.jpg`.
## 2026-11-19 — Official level-up animation, Golden Groundburst (VFX-LEVELUP-001), and the level-up slow motion (branch `levelup`)
- **Asked (Roy 19.11):** a new, official level-up animation per his spec package (`levelup_ref/`: MD + JSON + reference image). Then: every level-up slows her own game by 30% for exactly as long as the animation plays (only the player who levelled).
- **Changed:** new `js/levelupfx.js` (installed in `main.js`, played from `ui.levelUp`): a Greek-key rune circle on the ground (one quad, pattern drawn in its shader), two gold rings, a 360-degree low spark burst (stratified angles), long ground streaks, two thin spiral ribbons, a faint vertical shaft with rising light lines, a few embers, and "LEVEL UP" (no number) in a gold serif with two tiny diamonds over her head (DOM, screen-anchored, kept on screen). Timing = the JSON (2.35 s; title .69-1.68 s, burst peak .76 s), on the game clock. Presets by `GFX.tier`; prefers-reduced-motion: 0.95 s version. Particles go through `skillsv4/glow.js` (glowp, glowRing, groundLight); its programs and ours are compiled in the background at start.
- **Replaced:** `main.js` giveExp no longer calls `fx.js levelBurst` (pillar) or the 40 cube sparks; the banner (`ui.levelUp`) lost its "LVL UP!" title and spinning rays. Kept: the sound(s), the banner's level medal and its health/mana line, the cheer pose, all levelling logic. `fx.js levelBurst` itself stays (the online job switch still uses it); the old `.lu-title` / `.rays` CSS rules stay unused.
- **Slow motion:** the old beat (x0.22 for 0.8 s on the blow, then the level-up 0.8 s later) is now x0.7 while `g.levelUpFx.active` (starts and ends with the animation: 2.35 s game time, ~3.36 s real), on every level-up, the animation starting at once. Local only: applied in the main loop after `g.rtFrame(dt)` (network gets real dt), like the hit-stop; other players are never slowed and never get the effect (only her cheer pose is sent, as before).
- **Second pass (coordinator, same day: "pale grey, title tiny"):** the view is an 8-bit target whose post pass bands and saturates: light only ADDED over the cobbles clipped to cream-grey. Now every piece uses saturated gold/amber (no near-white cores; the toolkit's cream "hot" tone unused) and covers the ground under it (premultiplied alpha), so it reads gold in place of the ground; only this effect changed, not the post pass. The ground quad (radius 4.4 H) now also draws the burst's 44 thick radial ground rays and a warm light pool; ribbons wider with a bright edge; the shaft faces the camera (stands up the screen from her feet for the steep camera); more and longer rising light lines and gold motes; the title is ~2.6x bigger, heavy gold serif caps with dark outline/bevel and warm glow, diamonds on lines above and below, its foot over her head and kept under the banner's medal.
- **Draws:** peak +4 (sigil, ribbons, shaft, glowp; +3 when glowp is already drawing); 0 when idle. No lights, shadows or post pass; no per-frame or per-level-up allocation.
- **Verified:** `tests/levelupfx.mjs`: 37/37 (play, timing, slowmo: game/real rate 0.72 during vs before/after, once/dedup, draws: +4 measured on the same still frame, reduced, leaks: 100 plays/cancels flat, online dev start). Proof frames (game camera, campaign, Elaia): `shots/levelup_new.jpg` / `.gif`. Not measured: frame time on real hardware (headless SwiftShader only).

## 2026-11-19 — DMG font colours: crit pinker, damage taken red again, MISS brighter (branch `dmgcol`)
- **Asked (Roy 19.11):** "the old colours were a bit better": normal and max as they are; crit 20% more pink than the current red; damage taken the red of the previous font instead of blue; MISS ~15% brighter.
- **Changed:** `tools/dmgfont_extract.py` (now `--colours 1` by default; `--colours 0` builds the sheet's colours) moves each coloured pixel of a row (fill, gloss, dark rim) by one hue turn and one saturation / value ratio, so the row's fill becomes the target and the shading keeps its shape: crit fill 214,88,100 -> 222,86,106 (20% toward the old #ff4f86), damage taken fill -> the old #f0262a, not softened (its rim dark red); every MISS word's colour x1.15 in value (fill 213,152,38 -> 244,172,43). Orange, purple and green rows and the '+' are pixel-identical; every rect and the alpha are identical (the 30% shape, sizes and outlines kept). Regenerated `assets/ui/dmgfont.png`, `js/dmgfont_data.js`.
- **Verified:** esbuild bundle builds; in-game sheet `shots/dmgfont_colours.jpg` (before / after).

## 2026-11-19 — Skills v4 look, Phase C (option 2, the column-2 bar): archer b03-b04 and rogue b05-b06 (branch `v4lookAR`)
- **Asked (Roy 18.11 / coordinator):** option 2, soft glowing shapes, no squares, for every skill. Then (19.11) the bar is column 2 of `shots/skilllook_options.jpg`: big bright crescents, bright beams, thick glowing rings. Every skill clearly seen, buffs too. RULE ZERO: look only.
- **Changed (b03.js wrappers, inherited by b04-b06):**
  - `trG`: a shot's line of light, laid along each frame's path, with a hot core, a soft halo, a head streak and light on the ground.
  - `flyG`: dense glow along a flight, with a thick head streak.
  - `flG` / `kflash`: the hit flare, halo, sparks and ground light. Under SMOOTH these are glow only, with no kit flash draw.
  - `glowCol`: a near-white glow colour takes the skill's element colour (no white smears).
  - `withAura`: every buff gets thick glowing rings, ground light and rising sparks.
  - `vivid` + `arcGate`: rogue crescents (b05 `slash`, b03 `swing`) in a bright element tone, since the shadow palette was too dark to read. One live arc per cast (three for an ultimate); extra cuts become streak bursts.
  - Per skill:
    - 070: eclipse corona.
    - 079: a column of light instead of the pillar slab.
    - `band()`: a flat glow beam.
    - 076: its landing line becomes ground light.
    - 102: the soul is a glow line.
    - 109: the wake is a glow line.
    - 088 and 087/101: the dash and the thrown pieces leave lines of light.
    - 051/053/054/055/057/063/068/071/073/076/079: glow toned down where it whited out.
- **Not changed:** damage, hitboxes, timing, mana, cooldowns, mechanics. No new program; everything is the toolkit's glow pieces (the glowp draw, glowArc/glowBeam/glowRing). b08's imports from b03/b04 keep the vfx originals.
- **Draws** (peak per cast, glowp included; at most 3 for a normal skill, 6 for an ultimate), all in budget. b03: 040 3, 051 2, 053 2, 057 3, 060 3; ultimates 055 5, 063 4. b04: every normal skill 3 or less; ultimates 071 6, 079 5. b05: every normal skill 3 or less; ultimate 095 6. b06: every normal skill 3 or less; ultimate 119 4. Phase B crowd items: 042 flash is glow only (3 pieces with glowp); 066 and 075 props hide when the trap fires.
- **Tests:** `skillsv4_b03 cast cut draws` 45/0. `skillsv4_b04 cast cut` 37/0 and `draws` 3/0. `skillsv4_b05 cast extras` 51/0 and `shots` 8/0 (the new check: every skill lights glow pieces mid-cast). `skillsv4_b06 cast extras` 41/0 and `shots` 9/0. `skillsv4_wiring` 48/0.
- **multihit `lines` (fails on master, not from this work):** the v4 kit watcher (`js/skillsv4/online.js`, batch 0 d274a5a, on by default since 532d692) turns the old `rog_backstab` / `rog_coup_de_grace` the test adds into their v4 successors, so `castSkill` is refused (the skill is not hers). The test needs updating, or v4 off for it.
- **Pictures:** `shots/skillsv4_b0{3,4,5,6}_look.jpg`.

## 2026-11-19 — DMG font 30% back toward the previous font, now the default (branch `dmgfont20`)
- **Asked (Roy 19.11):** an option of the new font "a little less drawn": on a scale from the previous font (0) to the new one (100), 20% toward the previous; then "make it 50%"; then (50% too extreme/cheap) 30%, as THE game font.
- **Changed:** `tools/dmgfont_extract.py` gets `--old t` (default 0.3, what ships) and `--suffix`: each glyph's fill gloss and highlight blobs blend min(2t, 0.85) toward the fill's flat colour (60% at 0.3), the italic lean comes back t (30% more upright), the white outline is thinned t of its ~3.5 sheet px, the alpha edge t crisper; every glyph is scaled back to its painted height on a box with the same clear margins. Plain `python3 -I tools/dmgfont_extract.py` rewrites the shipped `assets/ui/dmgfont.png` and `js/dmgfont_data.js` (DH 65 / WH 41 and every rect height as before; colours, MISS/DODGE/FAIL and the green `+` kept). `--old 0` rebuilds the previous (unpulled) atlas. `js/dmgfont.js` and the call sites are unchanged; the preview-only `?dmgfont=b` loader and `_b` files are gone.
- **Verified:** esbuild bundle builds; in-game sheets `shots/dmgfont_option20.jpg`, `dmgfont_option50.jpg` (previews) and `shots/dmgfont_final30.jpg` (previous / the first new font / final 30%).

## 2026-11-19 — The world in the character's painted style, part 7: the ground (branch `worldlook7`)
- **Asked:** after part 6: the ground (terrain surface, paths, grass/dirt/rock transitions, field edges), clearly visible at the default camera. No new draws, materials or programs; layouts kept.
  - Revision 2 (review: the first fields read as debug grids): organic beds, a stalk texture for grain, softer ridges, rows fading before the outline, and visible grass tufts.
- **Changed (js/chunks.js, in the existing ground shader and the worker's existing edge attribute):**
  - How fields are encoded:
    - field cells carry their kind group and row angle in `aEdge.x` (values above 40);
    - they carry 40 + their distance in from the outline (or from a road or bank) in `aEdge.z`;
    - the paint fades out over 1.2-2.8 m from the outline, and never on a triangle that reaches outside the field.
  - What each field kind shows:
    - tilled land, vines and olives: soft ridges with lit crowns and shaded trenches;
    - wheat and barley: close-set stalks on the screen grid, pale at the ear, rows only a faint tone band, painted only where the ground is gold;
    - green crops, gardens and flax: a planted bed of wavy soil furrows with uneven leafy clumps of varied size and shade, each lit on top and shading the soil under it.
  - Open grass: three-blade tufts with lit, warm tips and a soft shadow at the foot, in yellower and cooler shades, with broad darker and sunnier patches. They are kept off trodden earth.
  - Loose stones on flat rock.
  - Roads, town paving and cliff banks are left out. `?wl=0` turns it all off; the shader holds the switch, because the worker's location has no query.
- **Kept:** terrain heights, field outlines, paths, colliders and the meadow instances. The old (non-WVU) material block is untouched.
- **Performance:** no new draws, materials or programs, and the same per-vertex data. Draw calls and programs at the default camera (master -> worldlook7):

  | View | Calls | Programs |
  |---|---|---|
  | Wheat field (600,-188) | 39-40 -> 39-40 | 87 -> 87 |
  | Vineyard road (611,-135) | 127-298 -> 107-285 | 78 -> 78 |
  | Hamlet (71,-480) | 139-159 -> 83-257 | 75 -> 67 |

  The ranges are streaming noise. The open grass reads about 10% lighter on average (tuft tips), never darker.
- **Verified:** `node --check`, plus a `?wl=0` shot matching master. Sheets are in `shots/worldlook7-fields.jpg` and `shots/worldlook7-ground.jpg`.

## 2026-11-19 — Skills v4 look, Phase C (option 2): the wizard's 64 skills in soft glow (branch `v4lookW`)
- **Asked (Roy 18.11):** option 2 for every skill, "no more designs with unclear squares", higher-level skills richer (brief v4lookC, docs/skills-rework.md §9).
- **Changed (js/skillsv4/skills/b07.js-b10.js only, look only):** each cast's kit view (`glowKit`, by `glowPack` round every run) draws the kit's sprite pieces as soft glow
  in the shared particle draw (flash = flare + halo + ground light, shock = thick ring of light, trail = glow wake, runes = motes, debris = lit chips); the
  vector props in smooth light (pxSmooth) with gradient discs; bursts = glowBurst; b08's threads and bands = glowBeam, pillars = columns of light (`column`);
  b10's sky beams = glowBeam; blessings get an `aura` (thick ring, light, rising motes; AURA tables, bigger by tier); a few decals and second beams dropped for draws.
- **Not changed:** damage, hit timing, mana, cooldowns, mechanics; no shared file; no new program (glow.js / pxify only).
- **Draws (8-foe crowd, glow draw counted, crowd max):** 121 3, 128 2, 130 3, 134 3, 135 3, 143 3, 149 3, 151 3, 159 3, 165 2, 167 3, 172 2, 175 5, 183 5, 186 2, 188 3, 191 4.
- **Tests:** b07 cast/extras 53/0 + shots; b08 cast (all 16) / cut / draws / shots; b09 cast (16) / extras (new glow check) / shots; b10 cast (16) / extras / shots; skillsv4_wiring 49/0 (run in parts: the machine is loaded).
- **Sheets:** `/mnt/project-files/serpents-oath/shots/skillsv4_b07_look.jpg` ... `skillsv4_b10_look.jpg`.

## 2026-11-19 — The world in the character's painted style, part 6: walls, gates, docks, field props (branch `worldlook6`)
- **Asked:** after part 5: walls and gates, docks and field props (carts, crates, fences, statues), then the ground. Baked detail only, with no new materials or draws. Footprints, colliders, names and layouts are kept. Bolder where it reads at the default camera.
- **Changed (js/props.js, all in the props' existing bakes, no dice drawn):**
  - City walls (`gCurtain`):
    - the walk laid in slabs, in two staggered courses of joints;
    - a string course along both faces at half height;
    - a stone spout through the breastwork every ~3 m, with a dark rain streak down the outer face.
  - Gates (`gPortal`): the top laid in slabs like the walk, and cart ruts worn down the passage floor. The propylon porch picks up part 5's ribbed tile roof.
  - Docks (`makeDock`):
    - a timber kerb with a lit top along both edges;
    - the piles standing through it as short posts with lit heads;
    - nail rows over the stringers, darker board gaps, and a hawser on the end piles.
  - Crates: lid boards, a batten across the lid, and a painted mark on the front.
  - Barrels: a sunk head with boards and a bung, and dark staves down the belly.
  - Carts: floor boards, a lit cap on the side boards, corner stakes, a painted blue band with ochre dots down each side and across the tailboard, and an iron strap.
  - Fences: sharpened post tops, dark pegs where the rails meet the posts, and grass tufts at each post foot.
  - Statue bases: a laurel wreath with a red ribbon on the front, offerings on the step, and corner blocks on the top plinth. These go in the prop's own buffers.
- **Performance:**
  - One prop of each kind (meshes / triangles, master -> worldlook6). Mesh counts are all unchanged.

    | Prop | Meshes | Triangles |
    |---|---|---|
    | City wall (22.5 m) | 1 | 156 -> 328 |
    | Gate | 8 | 2555 -> 2555 |
    | Dock (22 m) | 3 | 2.9k -> 5.8k |
    | Cart | 2 | 560 -> 884 |
    | Fence (6 m) | 1 | 120 -> 312 |
    | Statue base | 11 | 1390 -> 1498 |

    The gate's count is unchanged because this table builds it on the default path; the gate additions (slabs, ruts) still need a check on Athens' path, which the gate shot does not settle.
  - Meshes per village are unchanged (warrior 945, archer 698, rogue 622, mage 453) and shadow casters are unchanged.
  - Village triangles: warrior +0.1k, archer +7.9k (the barrels and crates), rogue +3.5k, mage +0.1k.
  - Main-view draws (master/worldlook6), same spots in Athens: wall 55/55, gate 57/57, statue 73/73, cart 54/54, fence 47/47, plaza 169/169. The dock deck is 283-483 on both.
  - Programs are identical at every step (79 to 89 through the Athens run).
  - Two near-misses were caught by these probes and fixed before the commit:
    - unshadowed extras made a new bucket in each village (+1 mesh);
    - statue-base extras as loose meshes (+3 draws).
- **Pictures:** `/mnt/project-files/serpents-oath/shots/worldlook6_{walls_gates,dock_statue,cart_fence}_before_after.jpg`.
- **Limits:**
  - Crates, barrels and fences are small at the default camera; the zoomed rows show the detail.
  - The dock change reads mostly as its darker kerb.
  - The ground is the next step.

## 2026-11-19 — The world in the character's painted style, part 5: temples, Athens gable roofs, hamlet houses (branch `worldlook5`)
- **Asked:** continue the baked architectural detail: temples (with the mage hall, Hecate's temple), Athens gable-roof houses and hamlet barns first; favour what the default camera sees (roof tops, cornices, wall tops, faces toward the camera).
- **Changed (geometry, all merged into the existing bakes):**
  - Hecate's basalt temple in the mage village (js/online/mastervil.js `basaltDress`). The shape and height are kept, per Roy 06.11 ("the temple kept as it stands"). Added:
    - slates (the kit's slate texture in basalt) and cover ribs where the low gable shows;
    - a lit ridge cap with a silver acroterion at each end;
    - the gable gap filled;
    - a coping with antefixes along the entablature's open top, and an acroterion at each corner;
    - echinus capitals and torus bases on the columns, and a nosing on each step's front.
  - Athena's temple (js/story.js `buildTemple`): echinus capitals and torus bases, the triglyph frieze continued down both flanks, a cornice over the frieze, and step nosings.
  - Every kit gable roof in tile (js/props.js `sgable`, deeper than 2 m): modelled cover tiles every .75 m down both slopes, each with its dark mouth at the eave, and ridge-tile collars along the ridge. This reaches Athens' and the towns' gable houses, stoas and temples.
  - Hamlet farmhouses and other wvu houses (js/wvu/buildings.js):
    - stone quoins up the corners of plastered blocks without quoins;
    - on every gable end, a timber tie beam and (where the gable is tall enough) a louvred vent in a timber frame.
- **Not changed:** footprints, heights, colliders, doors, anchors, names, layouts, the RNG sequence of every builder.
- **Performance:**
  - Meshes per village (master -> worldlook5): warrior 945 -> 945, archer 698 -> 698, rogue 622 -> 622, mage 453 -> 453. Shadow casters are unchanged.
  - Triangles: mage 175.0k -> 176.7k, warrior +0.5k, archer +0.3k, rogue +0.3k.
  - Main-view draws (master/worldlook5):
    - mage temple 59/59-60, and from its side 62/62;
    - hamlet farmhouse 43-243/41-243;
    - Athens 132-301/120-299, plaza 169-170/126-300.
    These are within run-to-run noise.
  - Programs: 103-104 on both, the same view. No new materials or programs: the slate is one of the kit's existing array tiles.
- **Pictures:** `/mnt/project-files/serpents-oath/shots/worldlook5_{temples,athens_farmhouse}_before_after.jpg`.
- **Limits:**
  - The farmhouse change is small at the default camera; its gable vents mostly face away.
  - Athena's temple has no roof by design (a ruin), so only its order changed.
  - Walls, gates, docks, field props and the ground are the next steps.

## 2026-11-19 — Skills v4 look, Phase C: the warrior in the soft glow (b01, b02, ref.js warrior; branch `v4look`)
- **Roy (18.11), option 2 for every skill:** the 41 warrior skills (b01.js, b02.js, ref.js's warrior skills; SKL-126 untouched) drop every voxel prop, dither and square decal and are drawn with the glow.js helpers only (glowArc / Beam / Wall / Burst / Streak / Dot / Ring, glowSparks, glowSmoke, groundLight, the kit's wall / crack / runeRing / sigil in their smooth twins), each skill its own shape and colour, higher tiers and the ultimates richer. The salmon (SKL-000) is the one model left, in smooth light. The Phase B `gcrack` decal is dropped (it had no smooth twin); shared files are master's.
- **Visibility pass (coordinator 19.11, against the mock-up's column 2):** every skill made clearly visible at the default camera: crescents wide and long-lived (r0 .55, the whole arc lit: tail 1.4-1.6), `b01.js pop` (a hot flare, the colour's halo, ground light) on every blow, buffs with a column of light (`pillar`), flares at the chest, orbiting / streamed lights larger, heartbeats and coals with light on the ground; pale colours moved to saturated ones (no white blobs). Master 049eb38 merged: mote / beat now come from glow.js (b01.js re-exports them).
  Draws after it (8 foes, peak, incl. the shared glow draw): b01 normal 2-3, SKL-024 5; b02 normal 1-3, SKL-031 2, SKL-039 5; squares 0 (`skillsv4_b01 draws` 5/0, `b02 draws` 5/0, `skillsv4_wiring` 48/0).
- **Streamed lights** (`b01.js mote / beat`, also used by ref.js and b02.js): a light riding a moving thing, one GLOWP particle a beat; its life is at least .18 s (a shorter one is spawned after the frame's upload and never shows), its light scaled down to match.
- **Draws** (8 foes, peak, incl. the shared glow draw): b01 normal 1-3, SKL-024 5; b02 normal <= 3, ultimates within 6. Squares 0 in every skill.
- **Tests:** `skillsv4_b01` / `b02` draws and cast (fx2d checks replaced by glow checks: SMOOTH on, v4 casts draw nothing in fx2d, hits are hitGlow; IDS / CPART env split a run into foreground chunks): b01 draws 13/0 + cast 25/0, b02 draws 15/0 + cast 24/0, `skillsv4_wiring` 48/0 after merging master. Sheets: `shots/skillsv4_b01_look.jpg`, `shots/skillsv4_b02_look.jpg`.

## 2026-11-19 — The DMG font: Roy's bitmap digits for the combat numbers (branch `dmgfont`)
- **Asked (Roy 19.11):** his sheet (`refs/dmgfont_ref2.png`, replacing `dmgfont_ref.png`) is the DMG font. Orange is a normal hit and the MISS word, red is a crit, and purple is a hit at the top of its roll ("MAX DMG, should come out once in a while"). Blue is a monster's hit on her and green is a heal. All colours are 15% softer. The size is the same as now, or up to 5% smaller. DODGE and FAIL are kept for later.
- **Atlas:** `tools/dmgfont_extract.py` (rerunnable, `--soften 0.15`) keys the sheet's top five rows. Anything outside the white outline is backdrop, and the outer edge gets alpha from its brightness with a white colour, so there is no dark halo. The script softens the colours (saturation ×0.85, bright pixels down by up to 15%) and draws a green `+` in the sheet's style, because the example "+1250" has its plus fused to the 1. It writes `assets/ui/dmgfont.png` (1009x344, kept for viewing) and `js/dmgfont_data.js` (the same atlas as one WebP data URL of 166 KB plus the rects). The launcher ships no loose images.
- **Drawing (`js/dmgfont.js`, `ui.js floatText`):** each number is a span with one `<i>` CSS sprite per glyph, sized in em, so `--ftk`, the dmg/crit/hurt sizes and every animation, column and stacking stay as they were. A digit's painted height is 35 px against the old 36 (crit 46 against 46), and the MISS word is 24 against 25.
  - Glyphs are used only for a plain number of dmg, crit, hurt or heal, and for `{word:'MISS'}` (the two levelGate misses in `entities.js`).
  - Status words, EXP, levels, "312k" and blocked damage stay as text.
  - The round-33 darker-yellow tones (t1/t2) no longer show on glyph numbers, because Roy asked for three colours.
  - The Hebrew MISS uses the same glyph at the English size.
  - In a skill's line column, a glyph line steps .045em, so the overlap stays at 6-8% (Roy's limit is 10%).
- **Max:** `rpg.js swingDamage` sets `top` when its continuous roll (×.92-1.08) falls in the top 5% (`TOP_BAND`, ×1.072 or more), crit or not. It uses the same two rolls, so damage and odds are unchanged, and the object only gains `top` when that is true. `main.js` hitEnemy and hitLines pass it on as `rollTop`, and `Enemy.damage` passes it to the float as `max`, where purple wins over red. Online, her own hits take the same path through `authority.js hurt`. Other players' hits carry no roll, so they show orange or red.
  - Measured in game: 115 purple in 2400 basic hits (4.8%, 1 in 21).
- **Perf:** no WebGL and no per-frame JS. Each number costs one element per glyph more.
  - A/B in one page, crowd load of 8 numbers every 80 ms for 6 s ×2: creating a number took 10-11 µs before and 19.8 µs after.
  - Live nodes went from 47 to 235. Style recalc was 302/347 ms before and 204/256 ms after; layout was 28/261 before and 26/35 after; main-thread task time was 2.18/2.53 s before and 1.75/1.75 s after. The frame median was 16.7 ms both ways, and p95 is load noise.
  - In-game crowd fights (8 foes, all hit every 80 ms) were too noisy on the loaded SwiftShader box to compare frames: floatText took 82-346 µs before and 127-489 µs after.
- **Tests:** `dmg155_dot` 44/0. `multihit numbers` passes after the .045em step; it was 0.11 under a crit line before that.
- **Picture:** `/mnt/project-files/serpents-oath/shots/dmgfont_before_after.jpg`.

## 2026-11-19 — The world in the character's painted style, part 4: architectural detail on the buildings (branch `worldlook4`)
- **Asked:** after part 3's review ("small steps; the warrior hall and hamlet look almost the same"): baked geometry detail is allowed. Footprint, position, size, doorways, collision, names and layout stay the same, and the detail merges into the existing baked meshes.
- **Changed (geometry, all merged into the existing bakes):**
  - The four class halls (js/online/masterhouse.js `dressRoof`): a cap of ridge tiles down every hip of both hipped roofs, a fascia board along the eaves, antefixes along the front eave, a row of dentils under the trim band and a frieze in the master's colour.
  - Houses of the class villages and Athens (js/props.js): projecting stone sills and lintels on the windows, and painted plank shutters folded back on most of them. The shutters are picked by a hash of the window's place, not the house's dice, so the layouts are unchanged. Also a stone cornice under the eaves, a string course over the socle, and ridge-tile caps down every hip of the kit's hipped roofs (`ship`).
  - Hamlet huts, farmhouses and coast houses (js/wvu/buildings.js): a plinth course (a timber sill where there is no socle); oak corner posts and a wall plate on rubble, adobe and log walls; thick thatch courses and barge boards on gable roofs; a planter box under shuttered windows; a timber hood on brackets over doors. The thatch texture is now painted with strands.
- **Not changed:** footprints, colliders, doors, anchors, names, layouts, the RNG sequence of every builder.
- **Performance:**
  - Meshes per village, the built feature counted (master -> worldlook4, before the hip caps were added): warrior 945 -> 945, archer 698 -> 698, rogue 622 -> 622, mage 453 -> 453. Shadow casters are unchanged.
  - Triangles: warrior +2.5k (342k), archer +1.0k (613k), rogue +3.2k (256k), mage 0.
  - Main-view draws are the same within run-to-run noise: warrior houses 35/34, warrior hall from the back 36/36-37, archer 65/65-66, hamlet 151-158/158-159, Athens 63-172/148-171.
  - No new programs and no new materials: everything uses the existing kit tiles, the wvu atlas and the painted toon bake.
- **Pictures:** `/mnt/project-files/serpents-oath/shots/worldlook4_{halls,houses_hut}_before_after.jpg`.
- **Limits:**
  - At the default camera the halls' roofs are cut away while she stands under them; the roof detail shows from outside.
  - The windows, shutters and cornices of the village houses are mostly on faces turned away from the fixed camera. The hip caps are what shows.
  - The mages' hall (Hecate's temple) is unchanged.

## 2026-11-19 — The world in the character's painted style, part 3: halls pushed further, trees and rocks (branch `worldlook3`)
- **Asked:** after the review of part 2: make the halls look much better (stronger values, lit rims, shade at wall bases and under eaves, painted detail on the big flat stone, banners with folds and trims, a readable rogue hall), then field props, rocks, trees and ground.
- **Changed (js/worldpal.js, surfaces only):**
  - dressed stone blocks are in three or four shades and pillow-shaded (lit top and left, shaded foot and right), with a weathered foot on some;
  - worn edges are two pixels wide and brighter;
  - walls and piers get a stepped shade band at the foot and under the top;
  - hanging cloth (banners, curtains) gets folds, top and foot hems with a seam, and darker selvedges;
  - dark buildings get their lit rims and lit steps lifted, so their shapes read in a dim village;
  - boards are in three shades (fences, carts, crates and porches).
- **Changed (js/chunks.js, the wild):** tree crowns get a lit cap and a shaded underside, and the lit clumps of dark crowns (pines, firs) are lifted toward a warm green. The boulders' grain is broader and softer, so they no longer show a checkerboard.
- **Not changed:** geometry, colliders, the colours as authored, the ground shader, lighting and the villages' mood grades. No new program; the same keys are used.
- **Draws (main view, min-max over 8 frames):**
  - Same tree before and after: warrior hall 65-229, archer hall 85-165, mage hall 66-82, rogue hall 86-373 (master 86-376), forest 159-359 (master 159-359), hamlet 83-257 (master 157-159; the shadow frame fell outside the window).
  - The rogue view 2 m further up reads 98 to 729 between runs of the same code, because of streaming and the villagers.
- **Pictures:** `/mnt/project-files/serpents-oath/shots/worldlook3_{halls_warrior_archer,halls_rogue_mage,trees_rocks}_before_after.jpg`. The halls are compared with the look before part 2.
- **Honest limits:**
  - The rogue hall is only a little clearer: the village's dark grade dominates, and only a lighting or grade change would make it bright.
  - The mages' dark hall roof is a flat box top; it reads as boards, not tiles.
  - The ground is unchanged.

## 2026-11-19 — The world in the character's painted style, part 2: village halls and buildings everywhere (branch `worldlook2`)
- **Asked (Roy):** "geography, buildings, everything"; first the four class village halls (they looked as before), then the other building types.
- **Changed (surfaces only, js/worldpal.js `wpPaint`, the shader every baked building in the world is painted with):** a roof (a broad sloped face of a thick slab or of a pyramid, the halls' hipped roofs) is now drawn as barrel tiles in its own colour (warriors' red, archers' green, rogues' dusk), and was a cloth fold or leaf pattern before; a straw roof gets thatch courses; a dome (the mages' blue cupola) gets rings of tiles (clay and ochre jars are excluded); a broad coloured block (the archers' green podium) is dressed stone; a thick painted part gets brush strokes and worn paint; pale stone gets ashlar courses on its upright faces and blocks with joints along beam, coping and step tops; faceted column shafts are fluted. js/props.js cityTex (worldlook on): thatch strand tips, a sheen beside the timber grain, straw flecks and pebbles in cob. js/chunks.js: the wild rocks are painted per facet (warm-lit tops with pale chips, strata on the flanks, cool undersides).
- **Not changed:** geometry, footprints, colliders, colours as authored, every lookup. No new program: the same keys (`wpaint`, `veg-still`, `veg-sway`, `ctarr1`).
- **Draws (main view, min-max over 8 frames, master -> worldlook2):** warrior hall 64-229 / 64-229, warrior houses 35 / 35, archer hall 264 max / 263, archer houses 65 / 65, rogue hall 376 / 373, rogue houses 44 / 44, mage hall 79 / 99 (the shadow frame fell in the window; min 66 / 65), mage houses 44 / 44, temple 152-352 / 152-352, dock 245 / 245. perf166 PART=towns was started; under load 22-29 it reached only "multishadow warrior 102/100, 0 px" in an hour and was stopped.
- **Pictures:** `/mnt/project-files/serpents-oath/shots/worldlook2_{halls_warrior_archer,halls_rogue_mage,buildings}_before_after.jpg`. Houses on the kit tiles, Athens' walls, docks and the hamlet look as in part 1. The rogue village's dark mood hides most of its hall. Next: field props, rocks pictures, trees, ground.

## 2026-11-18 — DMG numbers x1.3 and the party's HP bars x1.3 with round ends (branch `hpdmg`)
- **Roy (18.11):** "enlarge the DMG numbers by 30%; and the HP of the characters in a party (what you see of the others) 30% bigger too, with
  rounded ends on the sides, our standard in the game".
- **DMG:** `js/combattext.js FLOAT_TEXT_K` 1.61 -> 2.093 (x1.3), `style.css #floats --ftk` the same: every floating combat number and label
  of ui.js floatText (hits, crits, damage taken, heals, miss / EXP / level popups: one factor, as dmg155 did) and the columns' spacing and
  lift. Size only: no value changes. The monsters' level boxes and name tags keep COMBAT_TEXT_K 1.4.
- **HP of party members:** there is no HP bar over other players' heads (Roy 3.11 removed it, commit 247a139: a party member only has the
  green name). The other members' HP is shown in the party frame (`js/online/social/partyframe.js`), so that is what changed: a member's
  HP bar 11 -> 14 px tall, its number 8 -> 10.4 px, pill ends (radius 7 px, the fill rounded too) as the game's pill bar (the loading bar,
  14 px / radius 7). The MP bar, the frame's width, colours and text are as before. If Roy meant a bar over heads, this is to revisit.
- **Draws:** DOM only; draws per frame with a party of 4 and 8 foes: unchanged, before 1095 / after 1095 a frame (main 1094 + 1 other; shadow frames 487 both) in the online town at 1280x720, swiftshader, rigs not yet merged (same state both runs).
- **Tests:** `dmg155_dot` 44/0 (its A checks moved to 2.093); `partyframe_snap` 39 pass / 0 fail, the party frame part complete, cut off by the run's time limit in part 3 (window snapping drags, untouched). `combat57 text` still expects the pre-dmg155 1.4 (stale since dmg155; not run). Picture: `shots/hpdmg_before_after.jpg`.

## 2026-11-19 — Skills v4 glow toolkit: warrior agent's notes (branch `look2`)
- `glow.js`: `mote` / `beat` moved in from b01 (same signatures; re-exported by vfx.js); GLOWP's attributes go up in the mesh's onBeforeRender (a particle emitted after the updaters showed a frame late, one shorter than a frame never) and every particle lives at least 1/30 s; the fx lamps' summed light capped at 40 a frame (scaled alike: an ultimate's wall + burst + ground lights blew out the terrain); glowRing's band a parameter (`o.w`, .1 of its radius x1 / 1.15 / 1.3 / 1.5 by tier, was a fixed thin .09); column-2 defaults at tier mid / high (arc 28 sparks and lamp 26, beam 1.2 m and 2.2 sparks a metre, burst 20 sparks, wall 18 sparks off its front, TIER.mid lamp / light .8). Docs §9.

## 2026-11-18 — Skills v4 look, Phase C: the shared soft-glow toolkit (branch `look2`)
- **Roy (18.11):** option 2 of the three mock-ups (branch `skilloptions`, `?skilllook=2`) for every skill, "no more designs with unclear squares". NEW `js/skillsv4/glow.js` (re-exported by `vfx.js`): `glowArc`, `glowBeam`, `glowWall`, `glowBurst`, `glowSparks`, `glowSmoke`, `groundLight`, `glowRing`, `glowDot`, `glowStreak`, `lamp`, `hitGlow`, `emit`, `tierOf` / `TIER` (low / mid / high / ult add layers), `ramp`. Style guide: `docs/skills-rework.md` §9.
- **The shared kit made smooth** while `skillkit.js SMOOTH.on` (set by `skillsv4/online.js`; online v4 only; `?v4glow=0` keeps the old look for one page): every kit texture has a smooth twin (soft flare, ring band, rune ring 256 px, fill, decals incl. burn and scorch, glowing Greek letters; LinearFilter, no dither); `voxel()` / `vox` / `pv` / `pooled` build masks as rounded shapes of light per palette colour (`vfx.js smoothGeometry`, under fxrun's 4096-vertex batch limit); `pxfx.js pxSmooth` (same program, lift + 10: continuous tones, no Bayer fade) on glowVox, lightProp, kit wall and frost (a round shell); `slash` -> glowArc, `thrust` -> glowStreak, `rays` -> glowBurst, `burn` + groundLight, a v4 cast's kit `wall` -> glowWall and `impact` + sparks and ground light (dress); fx2d draws nothing for a v4 cast and every skill hit is `hitGlow`. `sky.js`: an fx lamp (`fx: true`) is lit by day too and taken first (the lamp pool, no new lights). All signatures kept; no mechanics touched.
- **Draws:** every particle-like piece is ONE shared instanced draw for the whole game (GLOWP, 3072-slot ring buffer moved on the GPU); arc / beam / wall one draw each. Mock-up column 2 rebuilt from the helpers on its 4 skills (8 pinned foes, kit pieces + GLOWP shown vs hidden): SKL-004 2, SKL-059 3, SKL-134 2, SKL-135 3 / 1 (budgets 3 / ult 6). The skills as authored today (props and pieces of their own, smooth now) at the game camera, old -> new: SKL-004 5 -> 6, SKL-014 5 -> 6, SKL-135 5 -> 7 (the +1 is GLOWP; the batches move onto the helpers next). Note: the batch tests count `userData.skillKit` pieces only; GLOWP is `name === 'glowp'`.
- **Tests:** `skillsv4_wiring` 48/0. v4first probe (8 foes, first cast after warm.js): SKL-024 / 055 / 159 no new program, SKL-111 one `toon` world/foe program (not a skill piece); peak kit draws 4 / 4 / 5 / 4 (+1 GLOWP). warm.js compiles glow.js's 3 mesh programs and GLOWP. Expected to change: the fx2d checks in `skillsv4_b01` / `b02` / `b05` / `b06` / `b09` (they expect the 2D layer on v4 casts; with SMOOTH it is off by design).

## 2026-11-18 — The world in the character's painted style: town buildings first (branch `worldlook`)
- **Roy (18.11):** "I don't know what you did to the character that it looks so good now, but it needs to be done to the whole game ... all the buildings need to look much better."
- **What makes the character look good:** dress181/body180/weapons200 parts each wear their own small hand-painted texture (pxart.js `paTex`, texel by texel, NearestFilter, flat-colour mips), coloured from 6-shade ramps whose darks lean cool violet and lights warm yellow (`ramp()`), with structure painted in (folds, hems, weave, seams, stitches, rivets); MeshToonMaterial on the shared toonRamp, the post outline, and the rig atlas pages (RBPAGE) so none of it costs a draw.
- **Found:** since perfmd166 inc 5 (a) (16.11) every town's pooled statics (poi.js buildLots bakes the props' baked meshes again) lost the texture-array tile index `aCt`: all kit tiles drew as layer 0, the timber grain. Athens' plaster walls and tile roofs looked like streaked wood. The towns test stood on the empty agora and compared array vs array, so it passed.
- **Changes (looks only; footprints, colliders, layouts, names untouched):** `props.js bake` carries `aCt` through a second bake. `props.js cityTex` (`WORLDLOOK`, `?wl=0` = old tiles): six hue-shifted tones (plaster / pale stone keep umber darks), painted details (lit chips, hairline cracks, weathered blocks, tile glints and drop shadows, nail heads, trowel strokes, spalled plaster). Dressed-stone antae up the corners of `hHouse` blocks and `citykit` insulae (kit / baked geometry, no draws). `worldpal.js`: dressed stone gets cracks and lit chips; a thin pale sheet is cloth (shaded villages' awnings drew as bricks); the flags pattern needs a slab. No new material, texture or program (same shader keys; nothing to warm).
- **Draws** (perf166 towns, texarr on): warrior 101/99, archer 140/142, mage 99/97, rogue 123 (master 123), Athens 91/94. perf158 A/B (SwiftShader, very loaded machine, REP 1): Athens calls 231 vs master 231 (view 197 vs 195, tris +8k), loop 101.7 vs 108.6 ms; vil_warrior calls 92 vs 92, loop 61.2 vs 66.8 ms (noise). Archer/rogue/mage A/B not finished (machine load 35).
- **Tests:** `perf166 PART=towns LEVERS=texarr` warrior/archer 0 px, mage 0 px, Athens 0 px, rogue 0 px (after dropping per-tile groups on the re-baked meshes: with them, off-mode drew unshaded tiles, 0.75%), no page errors.
- **Pictures:** `/mnt/project-files/serpents-oath/shots/worldlook_{athens,vil_warrior,vil_archer,vil_rogue,vil_mage,field,road_forest}_before_after.jpg`. The warrior village's houses had the same timber-grain bug. Ground, trees and rocks are not changed yet (field, road and forest pictures identical); thin pale awning stripes keep the warm mottle (a cooler cloth fold read pink).

## 2026-11-17 — Skills v4 in the line of the skills before it, Phase A (branch `v4look`)
- **Roy (17.11):** "נראה לי סביר אבל כאילו חזרת לעיצוב של פעם ... צריך לשמור על הקו של הסקילים הקודמים". Investigation: the skills before v4 drew smooth swept 3D shapes plus fx2d.js's 2D layer (gold rune ring, hand-drawn crescents, element motifs); v4 turned that layer off for her casts (ad8cf5d, an agent's call) and drew voxel cubes with dark rims, red warning rings, small flashes. Sheets: `shots/v4look_<class>.jpg` (before / v4), `shots/v4look_<class>_after.jpg` (+ v4 after Phase A).
- **A1** `fx2d.js`: v4 casts get the 2D layer again; ring / crescent / rays in the skill's own warm row (`warmRow`: its colour leaning gold, a hue by its id), motifs in its colour; `e.fx2d` 'full' | 'flare' | false (registry.js). **A2** `vfx.js slash()` / `thrust()` (21 calls) draw fx2d's crescent / streak in the cut's palette (`Fx2D.arc` / `thrust`, 2.4-6.5 m; voxels only with the layer off). **A3** every pooled voxel model (`vox` / `pooled` / `pv`): dark palette colours lifted (`litPal`), pxify's stepped light and dithered fade (`glowVox`). **A4** `dress(c)` (registry PACKS run, net.js replay): her own `kit.telegraph` -> NEW `skillkit.js runeRing` (`o.rune`, one draw, was two), colour leaning gold. **A5** `dress`: kit flash / impact r x1.35 (look only). **fx2d** one pass (`forceSinglePass`): the layer was 2 draws, now 1 (old skills too). **warm.js** samples the rune ring and the lit voxels.
- **Draws** (batch tests, kit pieces shown vs hidden; the 2D layer is one shared draw on top, was two): b01 normal <= 3, ult 5; b02 <= 3, ults 4 / 4; b03 / b04 pass; b05 / b07 / b09 / b10 shots pass; b06 SKL-114 4 once in the full run at t .56 (3 alone; at that moment its 2 afterimages (unbatchable, > 4,096 vertices), shock and the opening flash coexist on master too: master full run caught it at .58: 3), b08 SKL-148 4 in the full run (3 alone; master's full run fails the same check on SKL-147 4): order/timing flakes, not new pieces. First cast (fxperf/v4first.mjs, 8 foes): SKL-016 / 055 / 095 / 143 add 0 programs; crowd peaks 6 / 5 / 5 / 4.
- **perf158 fight15** (SwiftShader 640x360, loaded machine): master ee96c42 calls 101, CPU 30.1 ms, loop 46.4 ms, alloc 983 KB/frame; v4look calls 100, CPU 31.1 ms, loop 31.6 ms, alloc 1023 KB/frame (within run-to-run noise; no per-frame code added: fx2d's update unchanged, dress is cast-time).
- **Tests:** `skillsv4_b01 cast draws` 27/0, `b02 cast draws` 24/0 (their fx2d checks now expect the layer on v4 casts), `b03 draws` 3/0, `b04 draws` 3/0, `b05 shots` 7/0, `b07 shots` 8/0, `b09 shots` 9/0, `b10 shots` 9/0, `skillsv4_net` 9/0, `skillsv4_wiring` 48/0; `b06 shots` 7/1 and `b08 draws` 2/1 (the flakes above). Not run: the batches' cast / extras sections other than b01 / b02.

## 2026-11-17 — Skills v4: the first ultimate compiles nothing (branch `v4precompile`)
- **Coordinator 17.11:** precompile the programs so even the FIRST ultimate cast does not compile. NEW `js/skillsv4/warm.js` (online only, installed by `skillsv4/online.js`). 2 s after her job (and calling) is known, in play with no cutscene, a sample of each piece her job's skills draw is made OUT of the scene, shrunk to nothing. Which pieces is read from her job's skills' own code (kit.flash / shock / wall / groundMark / telegraph / runes / core / debris / trail / frost / afterimage, the voxels). Also sampled: what every cast strikes in a busy fight (hit sparks plain and additive, a foe's white flash on a skinned part, the warning star on a foe's weapon). Each material is compiled with `renderer.compileAsync`, ONE a frame; also fxrun's batched-run program for each transparent sample and for the fx.js combat probes (`fxrun.js fxrunWarm`, kept), and fx2d (built as a first cast would). The kit's own materials then go through `skillkit.js release` (one kept per program). Nothing is drawn or added to the scene. It runs again when her job changes.
- **Measured** (scratch probe: online level 250 tier 5, the job's weapon, 8 pinned foes with plates, marathon road; 8 basic blows first, then the ultimate's FIRST cast on a fresh page; programs it adds): master 8660fdd SKL-016 +11, 055 +8, 111 +6, 135 +8, 183 +7 -> this: **0 for 19 of the 20 ultimates** (016 024 031 039 055 063 071 079 095 103 111 135 143 151 159 167 175 183 191). SKL-119 +2: world props streamed in as the rogue moves (toon ST_INST), not the skill. The warm-up: 52-53 materials, 10.5-36 s of SwiftShader frames, one compile a frame. Idle frames over 40 s with it running: median 185-226 ms, max 571-1031, frames over 3x median 1-5, against master's 219 / 1024-1053 / 4-5. Boot (goto -> play): 12.1-14.2 s against master's 13.1-13.8 s (noise; the warm-up starts after play).
- **Tests:** `skillsv4_wiring` 48/0, `perf_combat` 9/0, campaign smoke 2/0 (no v4 module in the campaign).

## 2026-11-17 — Skills v4 ultimates: no recompile per cast, crowd draws in budget (branch `v4fxperf`)
- **Coordinator 17.11 (perfmd166's busy-fight sample):** (1) a kit piece's own material was disposed when the piece ended, three freed the program no live material used, and the next cast compiled it again (1-3 long frames per ultimate). `js/skillkit.js` `drop()` now keeps the first material of each program the renderer built for a kit piece (`KEEP`, by program cache key; never disposed, out of the scene; bounded, 2-5 per skill), so the program stays linked. (2) In a crowd each foe's HP plate (renderOrder 20, `entities.js`) sorted between the per-foe flashes (also 20) and split fxrun's run, one draw per foe. The per-foe flashes of SKL-016 (and its centre flash), 024, 031, 039, 111 and 135 now use batch 3's `fl` (`vfx.js`: the same flash at order 19, under the plates), so they draw as one run. Same pieces, sizes, colours and timing; only the flash now always draws under the plates. SKL-151 used `fl` already. The campaign's kit look is unchanged (`kit.flash` itself still uses order 20).
- **Measured** (scratch probe: online level 250 tier 5, 8 pinned foes of 8 kinds with plates showing, marathon road, SwiftShader 640x360; kit pieces shown vs hidden, peak over the cast; master ff91e59 -> this): peak draws SKL-016 14 -> 6, 024 4 -> 4, 031 6 -> 4, 039 9 -> 4, 111 4 -> 3, 135 10 -> 6, 151 6 -> 6. Programs on the 3rd cast: before +1 at the cast and released after (016, 024, 031, 151), now flat (prog0 = max = after) for all 7. 2nd cast: no frame over 3x the median for any of the 7 (before: one each on 024 and 111). A first cast still compiles the programs it meets for the first time.
- **Tests:** `skillsv4_b01` draws 4/0 + cast/lock (SKL-024) 28/0; `b02` draws 4/0 (031: 4, 039: 4) + cast/lock 26/0; `b06` cast/shots SKL-111 9/0 (3); `b07` cast/shots SKL-135 10/0 (6); `b08` draws SKL-151 3/0 (6); `skillsv4_wiring` 48/0; `perf_combat` 9/0; campaign smoke 2/0.

## 2026-11-16 — tests/jobs_stats.mjs: its game part runs again (branch `wsys`)
- The dev start puts a jobless character's points up to level 10 in STR (private.jobless_str), so "all 632 in LUK" got ALLOC_OVER and every evasion check ran at 0 LUK. The test now gives every point back first (as the Water of Lethe would; the Water itself kept for its own check). The LUK hover table is checked against the formula (the level-gap curve of 16.11) instead of the old spec's 90% at 25 below.
- Checked in the real game path (a rogue at 50, on-level LUK, eight wolves attacking through their own AI for 90 s): "Evade" on 18 of 27 blows from wolves 25 levels below (formula 60%), 1 of 18 at her level (10%).
- **Tests:** `jobs_stats` 75/75 (math, sql, game).

## 2026-11-16 — Skills v4 and Weapons 200 shipped ON online (branch `skills190`)
- **Roy (16.11):** ship both. `js/skillsv4/flags.js`, `js/weapons200/flags.js`: ON for everyone online; `?skillsv4=0` / `?weapons200=0` turn one off for that page only (testers); a choice an older build remembered (`so.skillsv4` / `so.weapons200`) is dropped. The campaign never reads them.
- **After publishing:** `server/supabase/after/after_v4_w200.sql` (not a migration, not in setup.sql). It is the one admin call, `select public.w200_replace_owned();`, run as the admin's own account while that admin is in the world on an admin character (the SQL Editor's plain postgres gets NOT_ADMIN). Run it only after the new client is out: an old client would drop the replaced ids. Re-runnable. Skills need no call: `skills_v4_sync` converts and refunds per character the first time a v4 page loads.
- **Tests:** off pages now pass `=0` (`wsys_sources`); `jobs_stats` checks a job skill (not Salmon Toss) for the off-job weapon lock; data tests check the default. `skills190_data` 39/0, `weapons200_data` 28/0, `skillsv4_wiring` 48/0, `skillsv4_sql` 27/0, `skillsv4_roles` 5/0, `skillsv4_net` 16/0, `weapons200_wiring` 14/0, `_hands` 18/0, `_sql` 14/0, `wsys_parity` 63/0, `_sources` 54/0, `_evasion` 15/0, `_arrows_sql` 22/0, `_replace_sql` 21/0, `combat93` 34/0, campaign smoke 2/0; `jobs_stats` 70/5 (the same 5 fail with the switches off: 3.4 LUK ALLOC_OVER, 3.6 evasion table / Evade floats).

## 2026-11-16 — Weapons 200: the archer and the rogue strongest at bosses (branch `wsys`)
- **Roy (16.11 18:27):** the archer and the rogue the strongest against bosses, weaker at AOE; boss strength from single-target attacks. Basics / weapons only (the v4 skills are skills190's).
- **Archer:** `rules.js` ARCHER_BOSS (level anchors, linear between): her 200 bow / crossbow's blows (basic and skill) x the factor against a boss or an elite only (`online.js`: the items' per-target `pre`; trash as before). Bow = the rogue's solo boss DPS at 10 30 50 70 110 180 250 280; crossbow ~.95 (its x1.07 a blow and cadence kept).
- **Wizard:** BASIC_SPELL {1: 1.29, 2: 1.17, 3: 1.51, 4: 1.37, 5: 1.08}: her solo boss DPS <= .90 of the rogue's at those levels. Warrior unchanged, under both there.
- **Between the anchors** (sim, every level 10-300): the archer within +-5% at 212/291 levels (.81-1.23 elsewhere); the warrior over one of them at 37-47, 191-199, 258-259, 266-268; the wizard over .90 at 40-43, 135-149, 183-199, 259-273, 284-300 (max 1.04): the jobs' skill unlock steps.
- **Tests:** `wsys_parity` 63/63 (ordering checks, a boss / elite blow in the game); `wsys_sources` 54/54, `weapons200_data` 28/28, `_wiring` 14/14, `_hands` 18/18.

## 2026-11-16 — combat93: alternation and the dual cross read as the published loop blows (branch `weapons200`)
- **Why (coordinator 16.11):** 3 combat93 checks failed (alternation, `set_sparta_dualSword` cross, grips cross). They pass at the commit that added combat93 (6cf843c), fail from `e00f904` (the merge that assembled the published v1.121126 recovery: `js/entities.js` attack queue + gap between moves, `js/catalog.js` loop blows: one blow per move, the dual's blades take turns) and already fail at `rel48`. The game does what v1.121126 does (held attack: the sweep side alternates per blow; dual: R, L, R, one event each), so the test was stale, not the game.
- **Change (test only, `tests/combat93.mjs`):** NEW bench helper `blows(foes, n)` (n moves in a row, pressed between moves); the alternation check and both cross checks use two blows (cross: right blade then left, one event each). No game code changed.
- **Tests:** `combat93` all PASS (rc 0; fps included). `perf_combat` 8/9: "the blink looks the same" (pixels) fails after the master merge of perfmd166 inc 5; no game code changed here.

## 2026-11-16 — hands82 grip: the rogue's raptor claws' plate off the 7 cm edge (branch `weapons200`)
- **Why:** `tests/hands82.mjs grip` failed on `rog_raptor_claws` (fingers inside the handle). The claws' back plate (`js/online/jobmodels.js` fistBlade 'raptor', a box .14 wide) had its half-width at exactly .0700000 m in the hand's space, the edge of `hands.js`'s "wider than a hand closes" (> 7 cm), so whether the fingers closed round the grip or lay against the plate (and the grip radius: 0.044 / 0.048 / 0.052 on the same code) flipped with the pose's float rounding. Bisect (571d0d1 good) named the merge `bc289ea` (move154), whose two parents both pass and which touches neither hands nor models: where the rounding fell, not a cause.
- **Change:** the plate .15 wide (half-width 7.5 cm, 5 mm wider each side). No other model, no engine change.
- **Tests:** `hands82` 6/6, `hands` 147/147, `weapons200_hands` 18/18, `weapons200_wiring` 14/14; `combat93` 3 failures (alternation, dual cross), the same with the old jobmodels.js.

## 2026-11-16 — rigbatch: a live part is merged again after 90 quiet frames (branch `weapons200`)
- **Why (coordinator 16.11, from the weapons200 wiring failure):** a part changed more than 6 times in 90 frames (`FLIP_MAX` / `FLIP_WIN`) was left to draw by itself for good; a burst of quick weapon swaps left a hero's hand meshes (skin, nails, lines) unmerged until the rig was rebuilt.
- **Change** (`js/rigbatch.js`, +11/-1): a live part is still checked each frame, its own state only (`liveCb`, made once per rig: no per-frame allocation; runs only while the live set is not empty); `FLIP_WIN` frames after its last change it leaves the live set and the rig is merged again (one full rebuild, why `'live part quiet'`). A part that keeps changing stays live as before.
- **Draws (her rig, headless wiring page):** before, after a run of holds: 9-10 (6-7 merged proxies + 3 live hand meshes, for good); after: 6-7, the 3 back in the merge 90 frames after the last swap. New check: a hand mesh swapped 10 frames running -> live 1 / unmerged 1, after 90 quiet frames live 0 / unmerged 0.
- **Tests:** `weapons200_wiring` 14/14 (NEW check), `weapons200_hands` 18/18, `perf_combat` 9/9, `seraph_draws` 7/7; `hands82` 5/6, its 1 failure (grip of `rog_raptor_claws`) the same with the old rigbatch.js (from master, not this change).
## 2026-11-16 — Weapons 200: arrows sold for drachmas, the wizard behind the rogue at bosses (branch `wsys`, after the merge)
- **Coordinator's decisions 16.11:** the 200's arrows sold for coins, server-checked, where bows of their level are sold; the replacement call admin-only (its one line at the top of `20261220100000_weapons200_replace.sql`); the wizard out of parity, her solo boss DPS <= ~.95 of the rogue's.
- **Arrows** (switch on): NEW `migrations/20261221100000_weapons200_arrows_shop.sql` `public.w200_arrows_buy(char, base, n, rev)` (the purse, the stack of 500, the rev; `setup.sql` by make-setup); `rules.js` arrowPrice max(1, round(1 + L/25)) an arrow; `sources.js` shop rows (grades 10/20 at the Grove outfitter plus the one round her level above 50; grade 40 at a 30-50 city weaponsmith that sells a 200 bow; above 50 every weaponsmith, bow on its rack or not, the grade whose window holds the town's real level: the online shops' cap of 100 lifted for the arrows only, so 140/200/260 sell in the high towns too).
- **Wizard:** `rules.js` BASIC_SPELL {1: 1.39, 2: 1.17, 3: 1.51, 4: 1.65, 5: 1.65}; the sim counts her spell at its real cadence (~.99 s). Wizard / rogue boss DPS .95 / .82 / .70 / .74 / .78 / .95 / .90 / .95 at 10 / 30 / 50 / 70 / 110 / 180 / 250 / 280.
- **Tests:** NEW `wsys_arrows_sql` 22/22; `wsys_sources` 54/54, `wsys_parity` 45/45, `wsys_replace_sql` 21/21, `wsys_evasion` 15/15, `weapons200_data` 28/28, `_sql` 14/14, `_wiring` 12-13/13 (the draw-count flake).

## 2026-11-16 — Weapons 200 as the game's weapons, sources by level band, evasion by the level gap, basic-attack parity (branch `wsys`)
- **Roy (16.11), four items:** replace every weapon but the three starting ones; sources by level band (1-29 the master's village, 30-50 the cities of those levels, above as today, clothes too); evasion 1 in 10 at the same level, 9 in 10 at 43 below; every job but the wizard about the same normal attack (MapleStory weapon multipliers), the wizard's a cheap spell.
- **Evasion** (LIVE, not behind the switch; `js/online/balance.js` evadeChance, +21/-5): on-level curve p(D) logistic (10% same level, 25% at 10 below, 48% at 20, 90% at 43, 0 from 20 above), LUK shifts it as 1 - (1 - p)^(LUK / on-level LUK); elite x.75, boss x.5 as before.
- **Replacement** (switch on; NEW `js/weapons200/replace.js`, `sources.js`): today's weapons / off hands retired from rolls, shelves, craft; the 200 roll; an old id given becomes its counterpart (same class, kind, nearest level, grade; pair -> two one-handers). Kept: village blade / spear / axe, arrows. Owned items: NEW `migrations/20261220100000_weapons200_replace.sql` (appended to `setup.sql` by hand), `public.w200_replace_owned()` admin call, once, idempotent; nothing runs on its own.
- **Sources** (NEW `js/weapons200/places.js`): 1-29 the class master's hall outfitter; 30-50 one home city each among Kirrha, Delphi, Naupaktos, Olympia, Sparta, Gytheion, Pylos (FNV hash), hubs Delphi 30-44 and Olympia 45-50 sell every kind, no city holds every item of a level; above 50 today's racks / trader / outfitter made of the 200.
- **Parity** (`js/weapons200/rules.js` WEAPON_MUL bow 1.06, crossbow 1.07; BASIC_SPELL by tier; `data.js` regenerated; `tools/weapons200_sim.mjs` table D): simple loadouts within +-5% of the warrior's two-hander at 10-280, the wizard's basic spell ~.95 (was .68 -> .36), her swing .40.
- **Cost:** off: 0 (items 1, 2, 4 load only with ?weapons200=1). On: no per-frame code (shop lists filtered when a shop opens, one plan per catalog size); evasion: the same one call per blow, a few more flops.
- **Tests:** NEW `wsys_evasion` 9/9, `wsys_replace_sql` 21/21, `wsys_sources` 38/38, `wsys_parity` 37/37; `jobs_stats` math 34/34 (its game part 5 failures, same cause on the base commit); `weapons200_data` 28/28, `_sql` 14/14, `_hands` 18/18, `_wiring` 12-13/13 (the draw-count line flakes on the base commit too). Shot `shots/wsys_delphi_weaponsmith.png`.

## 2026-11-16 — Weapons 200, phase 2: hand rules, how the holds play, the model and icon recipe (batch w1a), still behind the switch (branch `weapons200`)
- **Decisions (coordinator 16.11, Roy may overrule; `/mnt/project-files/serpents-oath/docs/weapons-v1-review.md`):** for a hold with one of the 200 in it (NEW `js/weapons200/hands.js` through a `setHands` hook in `js/catalog.js`, +11/-2): warrior dual 1H from 70 (today's), a two-hander beside a shield or a two-hander in each hand from 180 (heavy shield .95 x the two-hander, dual 2H 1.05 x, style `dual2h`); rogue dual daggers from 110; wizard wand/staff alone to 39, from 40 wand + orb (damage path) or WPN staff one-handed + book (support path). Today's items held together: today's rules, unchanged.
- **Play** (NEW `js/weapons200/play.js`): the `dual2h` moves (KEYS.dual 10-13), the `crossbow` moves (crank pose KEYS.greatbow[5], a 3-bolt burst; the greatbow's cadence and damage), counted arrows (1 a shot, 500 a stack, `hero.w200arrows` in the save; `js/online/jobarms.js` +1 line `g.onArrowShot`), the WPN shield's passive block (rules.js SHIELD.blockChance, cap 12%, on top of the guard), the orb circling the hand and the book's pages turning (named nodes of NEW `kit.js` orbOff/bookOff). Item card lines (`js/ui.js` +6/-1, `UI_HANDS`): its hand rule met or not, a quiver's count. `js/main.js`: `{ ui }` passed.
- **Server** (NEW `server/supabase/migrations/20261219100000_weapons200_arrows.sql`, appended to `setup.sql` by hand): a trigger keeps `world.hero.w200arrows` to sa_wpn_NNNN keys, 0..500, never above the row's count; `public.w200_arrows_grant` (admins) the only way up. Sources (drops/shops/craft) not built: Roy's call.
- **Recipe** (NEW `kit.js`, `models/<batch>.js` x17 + index, `icons/<batch>.js` x17 + index, `tools/weapons200_icons.mjs`, `tools/weapons200_sheet.html`; doc section in `docs/weapons/01_DESIGN.md`): batch `w1a` (12 one-handed swords; the registry split makes batch 1 12, not 16) modelled, he/es names, icons baked from the game's own icon path. Shot `shots/weapons200_b01.jpg`.
- **Cost:** off: 0. On: her rig 6-7 draws with any WPN hold, every part merged (sword+shield 7, 2H 6, dual 6; wand+orb and staff+book = today's wand + orb/book focus). Per frame: one updater, 0.075 us idle / ~1 us with an orb or book (3 nodes moved in place), no allocation; `Hero.W` access 0.75 us on and off (min of 5x20k); the W wrappers allocate only when the weapon record changes.
- **Tests:** NEW `tests/weapons200_hands.mjs` 18/18, NEW `tests/weapons200_models.mjs` 44/44 (BATCH=w1a), NEW `tests/weapons200_sql.mjs` 14/14; `weapons200_data` 28/28, `weapons200_wiring` 13/13; `jobs_weapons` (BASE_REF=master) 20/21, the 1 failure (`155 skills`) identical on master.

## 2026-11-16 — Skills v4: the role rule (branch `skills190`)
- **Roy (16.11 18:27):** the archer and the rogue strongest against bosses, less good at AOE; the attacks good against bosses are single target. Coordinator: per tier, boss DPS archer = rogue = top (5%), damage wizard <= .90, warrior <= .80, support wizard lower; clear of 5 foes: wizard and warrior on top, archer and rogue <= .75; knobs in data; a test of the order.
- **Data** (`js/skillsv4/decisions.js ROLE`, `curve.js`): `V4_K` (single target, one knob per job every 5 levels now, 10 ... 280; the rogue stays on today's rogue, the others on the rogue's boss DPS x ROLE.boss), NEW `AOE_K` / `crowdK` (a v4 cast's damage on every foe after the first it strikes: archer .2-1, rogue .2-.83, wizard / warrior 1-1.08), NEW `CALLING_K` (the support calling, shared job-1 skills included: `registry.js` passes `g.jobs.path`). `js/skillcore.js` strike / dot apply the entry's `crowdK` (v4 entries only).
- **Tool / test:** NEW `tools/skillsv4_roles.mjs` (rotation sim with each class's weapon factor, weapons200_sim tableB 'after'; `--tune`), NEW `tests/skillsv4_roles.mjs` (node, every knot from 20); `tests/skillsv4_b04.mjs crowd` (the second foe takes crowdK in the game).
- **Every level** (coordinator, after master 9eecbad): the knobs are one a level, 10 ... 300 (NEW generated `js/skillsv4/curvedata.js`, `--tune --write`), so a skill's unlock step is met where it happens; `weapons200/rules.js ARCHER_BOSS` set to 1 (one owner: the archer's boss strength is the curve's; the online.js hook kept, trash unchanged); the sim counts the wizard's basic spell x `BASIC_SPELL` (wsys). `tests/wsys_parity.mjs`'s two boss-order checks read the v4 sim (the crossbow's trade-off on the bow).
- **Result** at every level 10-300 (boss / top): archer and rogue 1.00 (within 1%), wizard <= .90, warrior <= .80, support .75 (from 40); clear of 5 (from 20): archer and rogue <= .75 of the lower of wizard and warrior. The knobs step at unlock levels (V4_K up to 37% between two levels, AOE_K .15-1).

## 2026-11-16 — Skills v4: final integration of the ten batches (branch `skills190`)
- **Merge:** master 915a780 (b08-b10) into skills190; all 193 manifest skills authored (`isAuthoredV4` for every id).
- **Kit draws** (`js/skillkit.js`): `voxel()` and `shock()` materials (transparent, double-sided) take `forceSinglePass: true`: one draw per piece instead of two, for every batch; b08's own `one()` wrapper left as is.
- **Attack speed** (`js/skillsv4/online.js` haste): the gate after a cast already shortened with `Hero.temp.atkSpeed` (weapon pace); a v4 attack's own wait (no cooldown, `max(.45, dur)`) is now divided by `1 + atkSpeed` too (Mana Overclock SKL-145). Check: `tests/skillsv4_b08.mjs haste`.
- **Wizard T4 / T5:** SKL-144 cost 30 -> 11, SKL-152 38 -> 12: each tier's cheapest attack is her best damage per mana; her curve knobs from 150 retuned on the full kit (single target .95 of today at every level).
- **SQL:** `tools/skillsv4_sql.mjs` regenerated (193 open); its section in `setup.sql` replaced by hand. `make-setup.mjs` was not used: it rebuilds setup.sql only from the migrations folder and would drop hand-appended sections whose files are not there (e.g. start_isle_beach, party_create). `tests/skillsv4_sql.mjs` no longer expects v4 to be the last migration.

## 2026-11-16 — Skills v4: the level curve (branch `skills190`)
- **Coordinator (16.11):** v4 dealt ~1.4x / 2.2x / 2.8x today's damage at ~250; knobs in the v4 registry so each class follows today's curve; the wizard's cheapest attack of each tier sustainable and her best damage per mana; SKL-015's text says self only.
- **Curve** (NEW `js/skillsv4/curve.js`; `registry.js` entryOf k x `v4K(job, level)`): one knob per job every 10 levels (+25 / 115 / 175), by her level (a knob by the skill's tier cannot work: v4's lower-tier skills already reach the next tier's target). Single target before the weapon = today's job x role share (rogue 1, archer .92, wizard .95, warrior .82) at every knot; was 0.95-4.6x today. JOB_MUL, tierK, vitals.js and weapons200 rules untouched.
- **Harmony Pulse** (SKL-164, `b09.js`): still an attack with no cooldown; its 6% group heal at most once every 3 s (`HARMONY`, her game clock; a remote replay never touches it); text he/en/es; check in `tests/skillsv4_b09.mjs extras`.
- **Wizard:** SKL-120 cost 14 -> 13, SKL-131 34 -> 20, SKL-136 40 -> 20 (each tier's cheapest attack: her best damage per mana, ~60 s of nonstop casting from a full pool); the area spells' x.8 of the morning's pass undone (with the curve her AoE fell to ~.9 of the rogue's).

## 2026-11-16 — Skills v4: others see v4 casts, party reach checked, Spell Focus heals, bench helper, balance pass (branch `skills190`)
- **Coordinator (16.11):** other players must see v4 skills as they are; party prims must reach real party members; Spell Focus raises healing; a shared bench fix; a balance pass inside the v4 skills; how v4 skills are obtained per tier.
- **Net** (NEW `js/skillsv4/net.js`; `realtime.js` actOf / queueSkill; `online.js` installs it): the cast act carries the cell number; the receiving page replays the skill's own `run(c)` on a sandboxed visual-only cast. Budget: remotefx.js caps, then within 30 m and <= 12 draws of live replays (skill 3, ultimate 6, max 4), cut at 6 s; else the generic look. `vfx.js`, `b03`, `b04`, `b06` write module state only when `!c.remote`.
- **Party:** no code change needed: prims go through allies.js's signed `'jb'` zone message, taken only from her own party within 40 m and clamped by `sane()`, applied by the receiver to herself; nothing goes to the server.
- **Spell Focus** (SKL-125): `buff.heal .15`; `prims.js healBoost` scales `partyHeal`. **Bench:** NEW `tests/skillsv4_bench.mjs` `HOLD_FOE`, adopted by b01 / b02.
- **Balance:** 33 skills (b01-b04, b06, b07) beu / cost: warrior blessings cheaper and its job 3-5 attacks cheaper / stronger, archer job 3-5 attacks stronger, the wizard's area spells x.8, SKL-112 cost 30 -> 36.
- **Tests:** NEW `tests/skillsv4_net.mjs` (two pages), `skills190_data.mjs` 38/38, `tools/skillsv4_sql.mjs --check` up to date.

## 2026-11-16 — Weapons 200, phase 1: analysis, balance verdict, foundation behind a switch OFF by default (branch `weapons200`)
- **Roy (16.11):** "נשקים חדשים למשחק - סהכ ללוחם - 81 ( כולל מגנים ) לקשת - 40 לאשף - 47 ( כולל ספרים ואורבס ) לנוכל - 32 תוודא שהכל הגיוני, שה-STATS ריאלים ולא OVERPOWERED ... לוחם יהיה פחות חזק מנוכל אולי נגד בוסים, אבל מאד טנקי". This phase: analysis + foundation only; no model, icon, drop, shop or SQL yet.
- **Balance** (NEW `tools/weapons200_sim.mjs`): the package's flat stats are 0.65× today's on-level weapon at 10 and 0.003× at 280, and between classes they invert his roles (2H 1.5-1.8× the 1H sword, dual 2H 1.7-2.1×, dagger+charm 0.4-0.8, crossbow 0.26-0.5). Corrected rule: each item takes the live pipeline's stats at its level (catalog.js itemStats, rarity, CATS dps), the package's numbers kept only as identity and intent (`pkg`). After: warrior boss DPS 0.75-0.89 of the rogue's from 70, EHP 0.87-1.11 of the rogue's with the proposed shield rule, 1.2-2.2× the wizard's.
- **Switch** (NEW `js/weapons200/flags.js`; `js/main.js` +2 lines: the import and one guarded dynamic import, online only): off = only flags.js (1 KB) loads, the game as on master. On: NEW `online.js` registers the 200 as catalog bases `sa_wpn_NNNN` (noRoll + signature: never rolled, sold or dropped; `g.weapons200.grant()` in a dev start only), each playing as an existing kind (crossbow as greatbow, orb/book as focus) and drawn with the placeholder of its kind. NEW `data.js` (generated, `tools/weapons200_gen.mjs --check`), `rules.js` (corrected rule, the package's hand rules kept apart in `canHold`, NOT applied), `registry.js` (one 960×896 icon atlas, recipe batches, placeholder look).
- **Cost:** off: 0 (one 1 KB module, no per-frame code). On: no per-frame code; her rig (rigbatch merge) is 6-7 draws with any WPN loadout = today's set items of the kind (sword+shield 7, two-hander 6, dual 6), every part merged.
- **Tests:** NEW `tests/weapons200_data.mjs` 28/28 (node), NEW `tests/weapons200_wiring.mjs` 13/13 (browser); `combat93_core.mjs` all pass; `jobs_weapons.mjs` (BASE_REF=master) 20/21, the 1 failure (`155 skills`) identical on master. Shot `shots/weapons200_held.png`.

## 2026-11-15 — Skills v4 batch 0: the wiring, 11 reference skills, the server, behind a switch OFF by default (branch `skills190`)
- **Roy (15.11):** "תתעלם מהסקילים שיש היום, זאת מערכת חדשה. כל מי שקנה סקילים, תחזיר לו את המטבעות ... יש סקיל 1 שהוא של כולם וזה הזריקת סלמון, זה מה שמקבלים בהתחלה במקום ה-CHARGE". The coordinator: an old skill with a successor converts (same slot, free), one without is refunded at the price paid (server, once), Salmon Toss for everyone; online only; all of it behind `?skillsv4=1` until the 193 are authored.
- **Switch** (NEW `js/skillsv4/flags.js`; `js/main.js` +2 lines: the import and one guarded dynamic import): off = `js/skillsv4/online.js` never loads (only flags.js does), no SKL record, the save as before.
- **Wiring** (NEW `decisions.js`, `kit.js`, `prims.js`, `registry.js`, `online.js`, `skills/ref.js` + `b01-b10.js` + `index.js`; `index.js` applies the decisions): SKILLS / cast table / sounds / sheet icons for SKL ids, the kit converted on the hero and saved beside the untouched old kit (`hero.jobKitV4`), locks, the trainer sells v4 only, the skills window's v4 tree, primitives (absorb shield, party heal, pull, placed trap, Guardian's Debt redirect over zone event `'sv4'`, clamped). Atlas rebuilt with the 5 icon swaps.
- **Server** (NEW `migrations/20261218100000_skills_v4.sql`, generated by NEW `tools/skillsv4_sql.mjs`, appended by hand to `setup.sql`): `skill_v4_source/legacy/orphan/sync/refund`, `skills_v4_sync` (refund once), `learn_v4_skill`, `job_skill_kept` (a refunded skill leaves the old kit). Until applied the page keeps its conversion and sells nothing.
- **Cost:** switch off: one 1 KB module. On (perf158 fight15, SwiftShader, 2 runs each): draw calls 138/139 vs 137/138, update 26-32 vs 26 ms, alloc same range (740-1020 vs 785-1500 KB/frame); software render 78-101 vs 40-50 ms because the v4 bar casts 6 skills where the dev hero's old bar casts 2 (more VFX fill; not a like-for-like). No per-frame allocation in the v4 code (1 Hz kit check, cheap key refresh).
- **Tests:** NEW `tests/skillsv4_wiring.mjs` 46/46 (browser), NEW `tests/skillsv4_sql.mjs` 25/25 (Postgres), `skills190_data.mjs` 37/37, `skills190_icons.mjs` 9/9; `online_skilltree.mjs` 70/72, the 2 `prof (r37)` failures identical on master. Recipe + checklist: `docs/skills-rework.md` §8.

## 2026-11-15 — Skills v4 (Roy's 193-skill + icon master), phase 1: data and the icon sheet, nothing wired yet (branch `skills190`)
- **Roy (15.11):** "אני שולח לך MD בקשר לכל הסקילים במשחק, סידרתי אותם + נתתי להם אייקונים שאתה צריך ליישם ... דבר ראשון - TIER 1 של אשף, צריך להיות משותף לשניהם". This phase: analysis + foundation only (the brief); no skill is authored, none removed, the game does not import any of it.
- **Data** (NEW `js/skillsv4/`): `data.js` generated from his manifest (`tools/skillsv4_gen.mjs`, `--check`); `names.js` he/es names; `legacy.js` which of today's online skills each SKL-xxx takes the place of (120 matched, 72 new, 96 of today's 217 with no place); `index.js` the table (wizard job 1 shared by both callings, `path` damage/support from job 2), `validateV4()`.
- **Icons** (NEW `tools/skillsv4_atlas.mjs` → `js/skillsv4/sheet.js` one 896×896 WebP data URL, 64 px cells, 438 KB; `atlasmeta.js`; `icons.js` DOM sprite / canvas / `<img>`): Roy's `icons/ICO-xxx_*.png` when present, until then placeholders cut from his `atlas.png` 4 px inside its baked frame; the BUFF "+" drawn by rule where the art lacks it (36), non-BUFF art with a "+" listed (15).
- **Cost:** 0 in the game today (not imported: 0 ms, 0 draws, bundle unchanged). When wired: no draw call (DOM), no per-frame work, one decode of one sheet, ~450 KB of game.js; painting 199 icons 10 ms once (headless).
- **Tests:** NEW `tests/skills190_data.mjs` 20/20 (node), NEW `tests/skills190_icons.mjs` 9/9 (browser); `skills_catalog.mjs` 28/28, `skillsv2_catalog.mjs` 31/31 unchanged. Shot `shots/skills190_icons.png`.

## 2026-11-15 — Starting clothes: no black dress under armour, ordinary items online, three real materials (branch `dress181`)
- **Roy (15.11):** "בהרבה מהבגדים ממשיכים לראות את השמלה השחורה מתחת ... לי יש כרגע בINVENTORY שמלה שחורה שאני לא יכל לעשות איתה כלום חוץ מללבוש אותה ... הבגדים הראשונים (לבן, חום ושחור) צריך ממש לשפר ... הלבנה כמו בקמפיין, השחורה מבד שחור יפה עם טקסטורה, החומה שמלת עור, לכולם אותו STATS בדיוק. כנ"ל לגבי הבגדים של הזכר."
- **Under armour** (`models.js` setDress / equipLimbGear / setOutfit / bareKit): the cause was the body slot's armour state `'war'` = the black battle dress shown under every armour model (and setDress re-showing the `underArmour` parts equipGear had just hidden). Now with a body model on, the battle dress is not drawn: the bare body's linen wrap at the hips only (the loincloth's two panels folded away). Works whichever order dress and armour arrive (equipGear re-runs it), so world, satchel figure (stillpic / pvstill), select screen, inspect, other players and their baked far figures (avatars.js dress → avlod) all follow. `r.dressKind` stays `'war'` (network unchanged). `?under181=0` = as before.
- **Ordinary items** (`dispose.js plainOutfit`, `shops.js` sale list, `online/trade.js NEVER`, `online/tradedev.js`, `online/play.js onlineSave`): online the three creation outfits (`val_dress`, `leather_chiton`, `dark_chiton`) are sold, thrown, traded and banked like any piece; worn = "take it off first"; with nothing in the body slot the existing bare body (body76). The chosen outfit is handed over once with a new world, never given back on load (no infinite sales); the old `battle_dress` is still swapped and stays bound. Campaign dresses stay keepsakes (ownDresses re-gives them). **SQL:** NEW `migrations/20261217100000_dress181_outfits.sql` (+ appended to `setup.sql`): `trade_untradeable()` without the three, `bank_deposit` without `val_dress`. Until Roy runs it the server refuses outfit trades/deposits with its existing messages; selling and throwing need no SQL.
- **Three materials** (NEW `js/startwear.js`, roles tagged in `models.js` makeV/homeSkirt and `online/heroes.js` makeMan; `toneDress`): white linen (weave, folds, neckline gathers, sea-blue key hem, saffron himation, rope belt), black twill with violet sheen + gold key bands and wine mantle, tan leather in stitched panels with laced front, dark welt hem with rivets, strap and buckled belt; both bodies; campaign Val's home dress is the same white (same model). Satchel icons redrawn for leather/dark (`weapons.js outfitIcon`); stats unchanged and identical (none); `val_dress` gains its es name/desc. `?wear181=0` = old looks.
- **Cost:** 10 textures ≤ 48×48 per look (one look on a rig at a time), plain MeshToonMaterial + map → packed into the rig's atlas (rigbatch), no cut-out: no draw call added. Under armour fewer parts are drawn. Measured (online, gfx=low, 480×300, one page, A/B interleaved, steady rep): whole-frame draws in the dark outfit 149 new / 149 old, white 149 / 149; in a cuirass 118 / 118 new vs 189 / 158 old (that A/B is skewed by world streaming, the old state measured first); frame time not usable (550-680 ms a frame here under 4-core contention). Per-frame allocations: none added (all work is on a dress change).
- **Tests:** NEW `tests/dress181.mjs` (under / stats / dispose / look; 30/30), NEW `tests/dress181_sql.mjs` 6/6; updated where they pinned the old rule: `server_checks.mjs` lists 8/8, `trade_sql.mjs` 110/110, `bank_invite_sql.mjs` 34/34; `item_dispose.mjs` 14/14, `look160_slim.mjs` 4/4. Shots `shots/dress181_*`.

## 2026-11-15 — A neck from the shoulders, a head a little less round (branch `body180`)
- **Roy (15.11):** "צריך גם קצת לעשות את הצוואר של הדמות אנושי יותר, כרגע זה פשוט צינור. לחבר שכמות / גדל מאזור העליון של החזה ונהיה קטן יותר לכיוון הראש. את הראש עצמו גם אפשר לשפר מעט, שיהיה מעט פחות עגול."
- **How** (`js/models.js` only: `NECK180`, `neckGeo`, `skullGeo` before `humanoid()`, and 3 lines in `humanoid()`): the neck tube (`tcyl .06/.07`) is now one closed mesh in torso space, wide inside the chest (trapezius slope to both shoulders, kept just inside the bare body's sculpted shoulders `TORSO_PROF`, boxier at the base) narrowing to a slightly forward-leaning column that ends inside the skull; same colour/material, same place in the torso's children, outlined, cast shadow and merged by the rig batch as before. The skull is the same ball pulled only inward: 3% narrower, up to 15% narrower toward the jaw and chin, the nape 6% flatter; eyes, brows, mouth and the face's UVs are laid on it as before (they read its surface). Applies to every `humanoid()` with a face: both heroes (V and the online man/woman, select screen, inventory still, portraits, baked crowd figures) and the human NPCs (`cast.js` townsfolk and gods). Faceless rigs (statues, knights, boss bodies) keep the old neck and skull.
- **Cost:** 0 draw calls (rig batch on: V war 9, V bare 10, man war 9, man bare 10, before = after; batch off: 469/143/115/67, before = after). No per-frame work (build time only, the geometry is cached and shared). Neck 156 vertices (was 88 on V, 40 on the man) + its outline hull; skull vertex count unchanged.
- **Tests:** NEW `tests/body180.mjs` 35/35 (neck base vs top width, base inside the chest and top inside the head in idle/run/attack/sit with head turns and nods, head taller than wide and narrower at the jaw, face on the skull, the new skull nowhere outside the old one, draw counts, no page errors; on master 17/35). `tests/look160_slim.mjs` (warrior) 4/4. Shots `shots/body180_{front,side,back,select,helmet,hood}_{before,after}.jpg` (every helmet and hood of the catalogue, both bodies).

## 2026-11-15 — Grove PQ: the whole party down in Melanthos' throes = no PQ prize (branch `pq172b`)
- **Roy (15.11):** "אם כולם מתים, עדיין מקבלים את כל EXP שקיבלנו עד עכשיו מהמפלצות, ואפילו מקבלים את ה-EXP מהבוס שמת, אבל לא מקבלים את הפרס על ה-PQ." (Waves left as they are.)
- **How** (`js/online/dungeons/instance.js`, `content.js`): during phase 4 (agony) the host watches `people()`; all down for > 1 s → `agonyLost`, broadcast `'al'` to every page. When the throes end `victory()` turns into `agonyLose()`: the boss still falls at 20 s, each page gives its hero the boss kill EXP (`agony.lostExp` 0.25 x reward EXP = 1300; his ETYPE has `expMul 0`, so this is the only boss EXP; tunable), EXP already earned stays, a he/en/es word (`dx.agonyLost`), no cache, no `dungeon_claim`, and after 8 s the run leaves as a failed run. One member alive when he falls: full victory as before. Other PQs untouched (no `agony` data).
- **Server:** no SQL. The prize (EXP 5200, drachma, loot, first clear) is only created and rolled by `dungeon_claim`; it is never called in the lost case. (Deaths are client-reported, so a modified client could still call claim; the server cannot tell a wipe either way.)
- **Cost:** one `people()` scan per frame (the same small list the fight's room check already builds each frame) only while the throes run (≤ 20 s, host only); 0 draw calls.
- **Tests:** `tests/pq172.mjs` extended with the lost case: 54/54 (the 45 earlier checks + 9 new: falls at 19.97 s, EXP [1300], 0 `dungeon_claim`, no cache, word shown, leaves as failed, he/en/es; the won case still won at 19.97 s).

## 2026-11-15 — Potions: no level gate, restore by number and priced by size, a percentage and a combined line, sold by town (branch `potions178`)
- **Roy (15.11):** "skills above the character's level cannot be bought. No high-level potions: every potion can always be bought, play with the price. Most potions restore HP / mana by a NUMBER, the bigger the dearer (but a little better value) ... also percentage potions 30%, 25%, 50%, 100%, and potions giving both mana and health by percent or number, relatively expensive. Potions sold by town: ELAIA mainly starter potions."
- **Rules** (`js/potions.js` header has the table): no gate (`buyable` always; no "From level N", no min tag, no "Meant for level N" in a description). Ladder of ten sizes a kind: NEW `potion_hp1`/`potion_mp1` (+70 / +40), `potion_hp2..10`/`potion_mp2..10` now pure numbers (the 08.11 floors, +165..+3180 / +80..+2090; the 12%/15% behind them and tier 10's 60%/70% gone). Price = points x 3/70 drachma x (points/70)^-0.05 (mana x1.25), rounded so a point never costs more in a bigger draught: health 3..113 (per point -17%), mana 2..90 (-14%). NEW percentage line `potion_{hp,mp}p{25,30,50,100}` and combined `potion_both1..10` (a tier's health + mana, x1.2) and `potion_bothp{30,50,100}` (x1.1): a percentage draught costs what it restores to a level-300 hero x1.25 (64..278; 569 for the 100% combined), so it is dearer a point than the ladder at every level. `potion_hp`/`potion_mp` (40%/50%, 3/4 drachmas) unchanged: start kit, quests, drops 1-9; no longer stocked.
- **Where** (`stockFor`, `shops.js` priest, `online/hallwares.js` potionShelf, `online/jobshops.js`): a town of level lv sells ladder tiers T-2..T+1 (T = tier of lv; Elaia: +70/+165, +40/+80 only), combined by number T-1..T+1 from 10, the percentage line from 15, combined percentage from 18; the halls' potion sellers by her level (to 300). Skills above her level: verified not buyable in every temple, hall trainer and priest (no change).
- **Use** (`main.js` usePotion, `quickbar.js`, `ui.js`): a combined draught restores both pools and fits either potion slot; the tooltip says "+250 HP" / "+165 MP" (he/en/es) or the percentage; HUD key choice unchanged. No per-frame code (shop lists, item table, one drink): 0 draw calls, 0 per-frame allocations.
- **Online / SQL needed:** NEW `server/supabase/migrations/20261216100000_potions178.sql` (+ appended to `setup.sql`): the 23 ids into `private.ac_items` (else an `item_unknown` flag) and `public.potion_ids()`. Until Roy runs it the online shops sell only the old twenty, as before (`potions.js serverKnows`, asked once a minute at most).
- **Tests:** NEW `tests/potions178.mjs` (pure 23, campaign 11, online 6); `tests/potions.mjs`, `vitals.mjs`, `shop174.mjs`, `anticheat.mjs` updated where they pinned the replaced rules. Shots `shots/potions178_{elaia_shop,later_town_shop,tooltip}.jpg`.
## 2026-11-15 — Shafted weapons point up at ease, butt on the floor (branch `pose170c`)
- **Roy (15.11):** "in the inventory preview, holding a weapon of this kind [the trident], the stabbing part should be UP, not down ... go through the internet a bit and see how weapons are held, and make the corrections."
- **How weapons are held (sources):** pike/halberd at "order": butt on the ground beside the right foot, shaft upright, head up, the hand round it; "shoulder": on the shoulder, head up (militaryheritage.com, 17th-c. pike exercise). The hoplite's dory had a butt-spike (sauroter) to stand it upright in the ground (Wikipedia "Dory (spear)"). A drawn sword at ease is held upright at the carry or sloped on the shoulder, its point lowered to the ground at "stand easy" (Canadian Forces drill manual ch. 6). Bows (from general knowledge, not checked online): held by the grip in the bow hand, limbs upright, string toward the body.
- **Change** (`models.js` SHAFT / shaftToGround, switch `?shaftup=0`): the one-handed spear (style `spear`: the trident) no longer hangs point-down like a sword (round 33's one-handed rule); at ease (standing or walking, not running) it is carried upright beside her as the staff is, point up, a hoplite's shield staying on its arm. Standing still, a spear, polearm or staff is held where its butt meets the floor (the hand slides along the shaft; walking the spear's butt clears the ground by 10 cm), so nothing floats (the polearm's butt was 0.68 m up, the staff's 0.47 m) or goes into the ground. Swords, axes, the pair and the great weapons keep their point-down carry (round 33 / Roy 27.10, matching the drill's sword at ease). `preview.js`: with a spear, polearm or staff the frame may widen to 1.6x her body (was 1.3x) so the raised head is not cut off.
- **Not changed:** fighting poses, attacks, running (the trail), the select screen's unchosen poses. Perf: no per-frame allocations (module scratch vector, the grip put back from two fields).
- **Tests:** `tests/pose170.mjs` + 3 checks (spear, polearm, staff at ease: head above hand and shoulder, butt 2-4 cm above the floor) 53/53; inv156 21/21; anim168 16/16. Shots `pose170c_<style>_{before,after}.jpg`.

## 2026-11-15 — The masters' villages rebuilt as small towns, each with its own atmosphere (branch `village175b`)
- **Roy (15.11):** "in the MASTERS' villages it is still not good, all you did was move the fence. I want every village to be a real small town of its own, the master's house in the middle and not so big from outside ... if the rogue's floor is dark, make everything around it dark, really create an atmosphere ... the archer's village very tropical, lots of tall trees ... you may change the style of the houses a little in each master's village."
- **How** (NEW `js/online/mastertowns.js` holds the four towns; `mastervil.js` wires them in place of the old concepts, keeps the sellers, the stock, the pins and the masters' dialogue/quests): the master's house in the middle, scaled down (`masterhouse.js houseExterior(..., sc, {style})`: rogue .7, archer .75, warrior .72; the mage keeps Hecate's basalt temple, now in the middle), the four sellers as booths on the square (citykit `KIT.shopBooth`), 8-14 houses in the town's own style with colliders, a wall with a gate or a palisade, raised terraces with stairs (`villagelevels.js`), one ladder each on a tower (`js/climb.js`, `ladderParts` exported; `main.js` runs `g._mvLadders` after `installClimb`), the town's ground in natural biomes (no laid square tiles), mood/shade/grade on everything around it.
- **Rogue — the Night Market of Autolycus:** a sunken dark quarter: the master's house on a podium in the pit, Nyx's statue, violet braziers, dice, a cistern; four stairs out to the rim streets, townhouses and huts, a dark wall with its gate, lantern lines, dark forest outside (tinted), mist; DARK/VOLCANIC ground, dimmed light. Ladder: the rim watchtower (lookout on top).
- **Archer — the Green Hollow of Atalanta:** tropical: a ring of tall instanced trees (titan, grand oak, plane, palm, fig, willow, reeds, oleander, agave, vines), huts on stilt terraces, the house on a mossy podium, the square's campfire and spit, Artemis' temple, the range, kennel, drying racks, spring pool with lilies; palisade with antler gate; fireflies and leaves. Ladder: the timber lookout.
- **Warrior — Kallimachos' Bronze Drill-Town:** a square curtain wall with four corner towers and a gate, red-roofed barracks, a trampled sand drill court with hoplites and a drill-master, the house on a podium, a raised palaestra (Athena, dummies, racks), stoa and fountain, braziers and red banners, olives/cypresses/stone pines; golden light, dust and embers. Ladder: the NE tower.
- **Mage — the Starlit Crossroads of Circe:** Hecate's black temple in the middle, the moon court with the triple Hekataion where three roads meet, white Cycladic houses, glowing crystal clusters and blue fires, the observatory tower with its armillary sphere, a raised moon terrace with standing stones, Asclepius' shrine (Iaso), a low marble wall open on the three roads; violet night, stars, mist. Ladder: the observatory.
- **Cost** (`tools/perf158.mjs vil_*`, FRAMES=30 WARM=15, SwiftShader, machine at load ~25, so CPU is noisy): view draws master -> branch: rogue 180 -> 163 (village's own 79 -> 64), archer 193 -> 161 (63 -> 44), warrior 175 -> 147 (75 -> 58), mage 147 -> 118 (55 -> 38); main-thread CPU ms/frame rogue 28 -> 32.3, archer 28.3 -> 32.3, warrior 30.7 -> 25.7, mage 24 -> 28 (within this machine's run-to-run spread). How: every fire in a village drawn as one batch (3 draws: two instanced flame cones + one glow points shader, `fireBatch`), trees instanced as one kind each (`citykit buildTrees {one}`), static parts baked. The ~100 per-view budget is not met in total: the rest is the rig pool (~40) and world groups outside the village.
- **Tests:** `tests/village175.mjs` with the town checks (house within 10 m of the middle, sellers within 16 m, ladder top and path, 60+ planted trees) for all four: all pass except "the trainer teaches skills" which fails on master too (shop174 hides skills she knows). `master_houses.mjs` 20/21 and `mastervil_live.mjs` 20/25, the same failures as master (three's compileAsync `isReady` page error; the folk's pointing goal). Shots `shots/village175b_<job>_{before,after,overview}.jpg`.
## 2026-11-14 — V-Sync is the game's own setting; launcher 1.7.7 never syncs Chromium (branch `vsync169`)
- **Roy (14.11):** "First of all let's disconnect the V-SYNC from the LAUNCHER, so there is no connection between them." (His window ran capped at 60; the launcher started Chromium with its V-Sync and frame-rate limit on, and changing it restarted the launcher.)
- **Launcher 1.7.7** (`launcher/app/main.js`, `game-preload.js`, `package.json` 1.7.6 → **1.7.7: needs the launcher self-update to reach players**): `disable-gpu-vsync` + `disable-frame-rate-limit` always on the command line; `gpu.json` only read (missing/broken = on), never written, its old choice handed to the game as its default (`game:fpsctl` → `soShell.fpsCtl {v, vsyncWas}`); the `vsync-restart` relaunch removed; `game:vsync`/`game:setVsync` kept for an older game build (answer "off", keep nothing).
- **Game** (`js/vsync.js`, `fpsopts.js`, `prefs.js` new `vsync` null|bool, `main.js` loop, `perfhud.js`, `perfbench.js`): with launcher 1.7.7 the V-Sync button (same place, same labels) toggles at once the game's own cap at the screen's refresh rate (`soShell.displayHz`, asked every 3 s; Windows' 59/119/143 read as 59.94...; unknown → 60; a worker cannot measure it without Chromium's vsync); Unlimited / Custom limit as before; the loop is then paced by a timer to the due time (`nextFrame`), because without Chromium's vsync a skipped requestAnimationFrame waits for the compositor's idle tick (~16 ms: a 144 cap gave ~50 FPS in Chromium with these switches). Launcher 1.7.6 (no `fpsCtl`) and a browser: exactly as before. F3 / benchmark say `vsync on` (Chromium's), `vsync game N Hz`, or `OFF`.
- **Not verifiable here** (no Electron/Windows): tearing in fullscreen without Chromium's vsync, vblank alignment of the game cap (possible periodic hitch), Windows timer resolution on battery, the launcher window's own CSS animations now unthrottled while it is in front.
- **Tests:** NEW `tests/vsync169.mjs` 39/39 (frameDue + timer pacing at 60/120/144/240 simulated within 1%; real Chromium with the 1.7.7 switches: median frame 16.9/8.1/7.1/4.2 ms, 1.0 callbacks per drawn frame, rAF alone ~50 FPS; game-mode button at once, cap 20 Hz screen 50 ms vs Unlimited 14.7 ms, custom 30 → 33 ms, persisted over reload, old Unlimited kept, legacy launcher and browser unchanged); `launcher/test/launch162.test.mjs` 12/12 (updated: no vsync-restart quit, 1.7.7, switches always on); perfhud 40/40.
## 2026-11-14 — Shops: everything is sold, a skill bought leaves the list, Power and item level stand out (branch `shop174`)
- **Roy (14.11):** "POWER in the STATS in another colour so it shows ... the LEVEL of ITEMS a little more emphasised. No reason people can't buy ITEMS not for their level ... everything can be bought. After you buy a SKILL in a shop it disappears."
- **Buying:** weapons and gear are sold whatever her level in every shop (`shops.js` stock, `online/jobshops.js` halls, `online/jobs/{warrior_quests,mage_quests,archer}.js` set pieces, `encounters.js` wandering trader); NEW `shops.js markLevelReq`: such a row says "Requires level N" (he/en/es, bold on a red ring: `ui.js` row class `lowlv`) and a toast as she buys it; wearing still waits (`rpg.js` canWield/canWear unchanged). Skills and the draughts' higher tiers keep their level gate. No server check exists on buying (the anticheat only logs `carry_level`, info): no SQL.
- **Skills:** a skill she knows is no longer listed (town priest, Path of Ascent, trader, the opening's list, online hall trainers and the economy's priests).
- **Look:** `online/statswin.js` the Power line (now / preview / details) in ember orange with a glow; `style.css` item level bolder: shop tags, the hover card's level chip (`#itemtip .tt-lv`), the sale list's level (`sellwin.js` `b.ilv`). No per-frame code (shop lists and CSS only): 0 draw calls, 0 per-frame allocations added.
- **Tests:** NEW `tests/shop174.mjs` 14/14; `tests/shop_fixes.mjs` #4's first check now expects the new rule (Roy 14.11 reverses it).
## 2026-11-14 — Coins only in the purse, thrown from its coin; the satchel 3 squares narrower (branch `coins171`)
- **Roy (14.11):** "remove seeing how many coins you have (as an ITEM); it must be seen exactly as now in the upper part; clicking the icon next to the number lets you decide how many to throw out"; "the INVENTORY went back to being really wide, it must be narrower, by at least 3 squares".
- **Coins** (`js/ui.js`, `style.css`): no drachma square in Items / Use (`bagItems`); the purse in the head unchanged, its coin is a `.pdrop` button (game hand cursor, tooltip he/en/es) that opens the shops' quantity question (`ui.shopAsk`, now also styled over the satchel) 1..purse, default 1; Drop throws through `toss.js` (same pile, pickup and owner window as a dragged card). `dispose.js`: coins may be dropped (still never sold; its line says so). Online the purse goes to the server first (`onlineProgress.sync`, report_progress) and the pile is made only on its answer; no answer: coins kept. A thrown pile is picked up as thrown, never x1.5 (`Loot.tossed` -> `main.js onLoot/give`; `netloot.js` sends it as a 7th 'ld' field). No SQL.
- **Width** (`style.css`, `js/shopdock.js`): drawer 764 -> 494 px (8 -> 5 columns of the same 83 px squares; the same places per tab, more rows); beside a shop at most 494, beside the trade window at most 494. Cause: inv156 (Roy 13.11, squares x1.8) widened the drawer with the squares (444 -> 764) and kept 8 columns; no earlier narrowing was found lost.
- **Tests:** NEW `tests/coins171.mjs` (master vs branch width/places/purse at 1920x1080 and 800x600, the coin button and question, cancel/Esc, drop, pickup not x1.5, server answer / no answer, net flag); `inv156_inventory.mjs` grid expects 494 px / 5 columns, `inv_drop.mjs` no longer drags a coin card. No per-frame work added (draw calls / CPU unchanged: UI on click only).
## 2026-11-14 — Ladders and ropes: climb trees with a perch to rest on, ladders up Athens' wall (branch `ladder176`)
- **Roy (14.11):** "add a concept of ladders / ropes to the game. Then scatter certain trees that can be climbed with a rope / ladder, to rest up there. Inside the city too: where there are towers etc., one can climb a ladder."
- **How** (NEW `js/climb.js`; hooks: `main.js` 7 lines, `online/realtime.js` + `online/avatars.js` 5 lines, `style.css` 1 line): a climbable is a spot (foot, ladder line, top platform as a terrain deck, rails) built as a world feature (overworld only, never in a cave, dungeon or PQ). [T]/interact or a click on the hovered ladder (hand cursor, ladder lit) climbs; a click from further off walks her there first; the climb runs by itself (1.7 m/s), the same key turns her round midway; on top "Climb down". Pose: hands and feet on the rungs (`climbPose`, after `animateRig`, no `models.js` change).
- **Rules decided:** no blows, skills, rolls or guard on a ladder or while resting (weapons stowed; potions work); a blow while climbing hurts but does not knock her off (no shove, no fall); death on a ladder sets her at its foot; platforms have rails (her `World.resolve` is clamped to the platform while she stands on one, nothing pushes her over the edge); resting = sitting on the perch's edge, +2.5% health and mana a second, any move / blow / hit / interact stands her up.
- **Placed:** 13 climb trees (a large plane tree, ring perch with rail and a red cloth, 4 knotted ropes and 9 rope ladders), deterministic, 16-30 m off the main roads on grass/olive/forest/farm land, >= 600 m apart, clear of every place, cave, field and town. Athens: 3 timber ladders on the city side of the 3 longest curtain-wall stretches (towers there have roofs: the wall walk between two towers is the platform, 6.5 m up). Job master villages untouched.
- **Online:** no server change: her y is her height on the ladder, pose 'climb' / 'sit' in the anim she already sends (y changes count as movement while on a ladder); other players' figures take the climb / sit pose.
- **Cost:** a climb tree in view +2 draws (tree + perch/ladder; tree also 1 shadow draw, perch casts none), measured 37-38 -> 39-40 draws hidden/shown at the tree; a city ladder 1 draw. Idle per-frame cost (`steer`, nothing hovered) 0.1 us; her resolve with the platform check 0.85 us a call; no per-frame allocation (SwiftShader, machine at load ~50).
- **Tests:** NEW `tests/ladder176.mjs` (campaign + online dev start) 19/19 after the last fix (see branch log). Shots `shots/ladder176_{tree,tree_rest,city_tower}.jpg`.
## 2026-11-15 — The Lost Grove of Pan: waves, bigger rooms, clear tasks, a richer Melanthos with death throes (branch `pq172`)
- **Roy (14.11), the level 20-30 PQ (rootbound):** the area behind the door is unimpressive (trees, things to click, water, no squares); every stage 2x bigger with 5x the monsters, a wave every 10 s, stacking; tasks that are illogical / unintuitive / work for nothing fixed; the boss: a run animation, +35% damage unless it would one-shot a level-20 hero outside phase 4, 1.5x HP, ~3x the adds, a surprise PHASE 4 at 0 HP (20 s, immune, a dying bar + banner, 2x strong and fast, an arena blast only pillars stop and a fast charge, ~70% of max HP each, then he dies and the PQ completes), richer animation throughout.
- **Rooms/waves** (`content.js` wv, `pq.js` waves): glade 30x24→42x34, stones 26x22→37x31, stream 28x22→40x31 (x1.98-2.01 area); each sends 5 waves of its own old count (7/6/8), the first when someone is past the doorway, 10 s apart on the run's shared clock (host's S.wv), from the room edges, aggro 60; clear = tasks done AND all waves out and down. HUD: "Wave n/5 · next in s · k standing".
- **Tasks:** no "room clear" toast on the way in; glade/stones/stream goal lines name the whole chain; guards checked by the host too (`strict`); flute stones only after the listening stones; the echo stone sings only the 3rd note, the HUD carries the creatures' song; a wrong note that is the first counts as first (`again`); stream trickles until the wheel, half while roots choke it, full after (`pqart3.js` flow); cleared roots sink; thorns labelled.
- **Way in** (`pqart.js` archDress, `pqart3.js` spring): Pan's spring (one water mesh) with stone rim, reeds, lily pads, a small fall, willow/oaks/cypresses (instanced), flower clumps; two lit things to read (Thyra's note, the spring).
- **Boss:** blow 68→92 (+35%), hpX 3→4.5 (**SQL** `20261215100000_pq172_rootbound_hp.sql`, appended to setup.sql; until run the server keeps 3x), adds ~59→~196 over a 420 s fight (wild cd 24→12, n 3-4→4-6, cap 4/7→12/21; calls in all 3 phases every 11 s, cap 6/9; roar 1→3 boars). NEW `melanthos.js` (gallop, wind-ups, recoveries, turns, hit jolts, phase transitions, death) and `agony.js` (PHASE 4: immune 20 s, x2 dmg/speed, "dirge" arena cry blocked by standing stones, "trample" 3 lane charges, 0.7 max HP each through Player.damage; the server's "done" waits for the throes; no wipe during them).
- **Numbers:** level-20 test hero 448 HP, guard 0.304: worst blow outside phase 4 (gore, enraged) 323 = 72% (no one-shot). Perf (`tools/perf158.mjs pq`, SwiftShader 640x360, machine shared): before (master, glade, its 7 task monsters) main-thread CPU 21.9 ms/frame, 81 draws (view 56 + shadow 38), alloc 411 KB/frame; worst case now (`PQWAVES=1`: all 5 waves out, 29 alive) CPU 35.9 ms, 183 draws (view 150 + shadow 49; enemies 49 view + 25 shadow), alloc 669 KB/frame. **Over the 100-draw budget in that worst case** (open question to Roy).
- **Tests:** NEW `tests/pq172.mjs` 45/45 (area, wave timing/stacking in game time, clear rule, every task rule, stream/roots, boss HP/damage/adds, PHASE 4 immunity, banner+bar, x2, cover, server word deferred, death at 20 s, no page errors).
## 2026-11-14 — The run comes sooner and lower; WASD in her aim's frame (branch `run173`)
- **Roy (14.11):** "after 3 seconds of continuous walking the ramp to the full run starts; the full run 90% of today's speed; the walk -> full run ramp 20% shorter" (`js/runblend.js` AUTO_RUN only): wait 4.5 -> **3 s**, ramp 4.5 -> **3.6 s**, top auto-run 10.4544 -> **9.40896 m/s** (AR_MAX x .9). The run look (anim.run, cadence, weapon trail at 81.5% of the ramp, the online figures' fast-run line `trailRef`) all read autoK, so they move with it. Unchanged: the walk 6.207, the Shift sprint 8.91, what ends the streak (combat, a stop > .3 s, a roll / skill), mounts, boats, online (no auto-run there). The server's anti-cheat ceiling (21 m/s) is far above.
- **Roy (14.11):** "if I run with only W and my mouse aims right, the character runs straight forward, not up the screen; AWSD is the way her legs go": Mouse and keyboard only (`js/main.js` aimRelMove, `?aimrel=0` off): the keys are read in her aim's frame, W toward the cursor, S a backpedal (x .7, as mouse-steered action games / MMOs do), A / D a strafe at full pace; she faces the aim while moving (`js/entities.js` AIM_REL); only forward (within 50 degrees) builds the auto-run. The cursor on her figure (screen) latches the last heading until the mouse moves (walking off a still cursor never turns her round); over the HUD: the last heading stays. Keyboard only, controller, touch, Mouse movement mode (click), mounts, boats: unchanged.
- **Legs** (`js/models.js` gaitPhase / gaitLegs, STRAFE; only rigs with `anim.legFree`: the Player and the online figures, which get her facing over the network as before): the stride follows the way she really goes, a strafe sets the feet to the side (leg splay), a backpedal runs the cycle backwards. Measured planted-foot slip / her way: walk ~.12, backpedal ~.1-.16, strafe ~.4-.48 (was not possible before; a dedicated side-step pose would bring it lower). Every other rig: la 0, identical to before.
- **Perf:** no per-frame allocation; a few trig ops per moving legFree rig; no draw calls.
- **Tests:** NEW `tests/run173.mjs` (game-clock timing of the ramp, top speed ratio, stride vs ground speed, aim-relative W / A / D / S / W+A, facing, foot slip, streak, cursor-on-her latch, keyboard-only unchanged). `tests/move154_movement.mjs`: its pinned numbers moved to the new ones and the aim-relative keys switched off there (it checks the screen-relative walk).
## 2026-11-14 — Masters' villages: four sellers each, the houses inside, terraces (branch `village175`)
- **Roy (14.11):** "every job town needs a weapon shop and a clothes shop. Weapons 10-40, clothes 10-40 ... a skills shop + POTIONS of their own in the MASTERS' villages too. And invest a bit more in the village itself: a more interesting floor, bring the masters' houses into the village itself, an interesting combination of levels."
- **Sellers** (NEW `js/online/hallwares.js`, online only): per village the outfitter (weapons, his list as before + the job's weapons/off hands at item level 10, 15 ... 40), the trainer (as before) and two NEW people: a clothier (`job_clothier`: helmet, body, boots and the back slot at 10 ... 40, a whole set possible at each step) and a potion seller (`job_potions`: the temples' 20 draughts). Names he/en/es: Melanippe/Machaon (warrior), Kyrene/Melampus (archer), Myrrhine/Nyctimene (rogue), Philyra/Perimede (mage). All four on both maps (`g.mapPins`, `ui.js` MK_ICON `skills`/`potions`). Stock and prices through the existing shop API (`jobshops.js`); no shop UI touched; no SQL (no server shop validation; new ids are armour only, existing potion ids).
- **New items:** the catalog had no rogue or mage clothes under 40/45: `set_cutpurse` (rogue, 10-39, Leathers of the Cutpurse, passive Light Fingers = kind `mark`) and `set_acolyte` (mage, 10-44, Garb of the Acolyte, passive Incense Breath = kind `insight`), helmet/body/boots, he/en/es, looks from the hunt/Styx armour kits recoloured; `noRoll` (never dropped) and kept off the towns' racks.
- **Villages** (`mastervil.js`, NEW `js/online/villagelevels.js`): walkable terraces (terrain decks: ground/click-move/camera meet the top; stairs as ramps from the ground at their foot; parapet + colliders open only at the stairs; all static, baked). Warrior: house moved inside the ring wall (wall 30 -> 40 m), on a 1.2 m terrace, stair toward the gate; archer: house kept, fence 19 -> 30 m, house on a 1.2 m terrace; rogue: house moved inside (wall 23.5 -> 37 m), 1.2 m terrace over the road (with the pit: three levels); mage: temple kept, a 1 m terrace on the way in. The new sellers stand on the terraces with stalls/wares. More ground variety from the game's own biome paint (worn earth, rock, garden). Small moves to make room: archer hide racks +0.8 m, archer coop and warrior grove yards, rogue gate lookout to the other side, rogue paving trimmed 1.2 m. Terraces and extras are built after the village's other dice (positions of everything else unchanged).
- **Draws / CPU** (`tools/perf158.mjs vil_*`, FRAMES=40, AB vs master, SwiftShader, machine load ~40 on 4 cores; view draws after/before, main-thread CPU ms/frame after/before): warrior 212/212, 24.5/27.5; archer 220/210 (+10: the two new sellers' rigs in view), 26.0/27.5; rogue 196/198, 27.8/26.3; mage 153/153, 19.8/26.0 (mage before measured in a separate run). Terrace, stalls and wares are static and baked with the village (no draw of their own); CPU within noise.
- **Tests:** NEW `tests/village175.mjs` 68/68 (4 sellers per village with names, pins, shops; weapons at 10..40 by 5; clothier helmet/body/boots at each 10..40 and nothing outside; potions; buying; master's door reachable by click-to-move from the way in; each terrace's top is ground and a path goes up its stair; the new sets registered, never dropped, off town racks; no page errors). Near: `master_houses.mjs` 20/21, `mastervil_live.mjs` 20/25, `shop_fast.mjs` 51/58: the same failures on master (a three.js `isReady` page error while builds are freed; the villagers' goal arrow; shop_fast's Sell-button clicks), none new. Shots `shots/village175_<job>_{before,after}.jpg`.
## 2026-11-15 — How the heroes stand: upright at ease, the circled hand, select screen, satchel figure, temple 1.3x (branch `pose170`)
- **Roy (14.11):** standing still she must stand straight, not with oddly folded legs; the hand he circled is distorted, check every body part for human angles; on the select screen she also stands oddly; the temple 30% bigger there with the characters the same size, more between the columns; in the inventory preview she stands oddly (a copy of her live pose) and turning it zooms her in and out.
- **Stance** (`models.js` STAND / calmStill / calmRest, switch `?stand=0`): out of a fight and standing still the legs, hips and chest leave the weapon's fighting guard (they stayed in it while only the arms took the at-ease carry: hips 25 deg, chest 41-66 deg, feet staggered .51 m for spear/staff, the same for bow/dagger/wand/great weapon/pair); now square, feet under the hips, knees 11-15 deg (V's own bare/sword bearing poiseV unchanged: 12-19 deg). In a fight the guard is unchanged.
- **Hands** (`models.js` foreUp / WRISTUP, switch `?wristup=0`): a carried weapon's hand takes its roll from the forearm, not from world up (the sword hand stood ~95 deg off the forearm); at ease and still the empty left hand (spear, dagger, wand) hangs on its forearm's line, not bent ~45 deg beside the hip (the hand Roy circled); with the hoplite spear and no shield worn, the left arm hangs at ease instead of holding a shield that is not there out in front at chest height (shieldArm sh 0).
- **Select** (`online/selectposes.js` CHOSEN, switch `?selstand=0`): the chosen hero stands at ease, not in the fighting stance. **Temple** (`online/temple.js` tgeo, `sanctuary.js` geo `tk: 1.3, tdx: 20, tdy: 7`): 1.3x, the heroes' canvases unchanged; forced by the screen height: the column tops and frieze reach past the top edge, the temple is shifted 20 px right / 7 px down, the annex panel (unchanged size/place) is drawn in front of the right column, the plinths scale so the heroes stand ~10 px higher.
- **Satchel figure:** campaign (NEW `js/pvstill.js`, `ui.js`; `?pvlive=1` = the live rig as before) a figure of her own dressed and armed as she is, standing at ease, rebuilt only when her gear/weapon/level changes and drawn only when that or the view changes (was: her live rig every second frame). `preview.js` turnSets (switch `?pvturn=0`): the frame is fitted to rings round her hip line (their silhouette), so turning her keeps one camera distance and place; the figure is drawn a little smaller than face-on before (the frame holds her widest side from every side).
- **Not a regression of the performance work:** the same poses with `?opt168=0`, `?opt167=0`, `?opt166=0`, `?opt164=0`, `?nobatch`; the guard legs at ease and the wrist roll predate rel48.
- **Perf:** no new per-frame allocations (calmRest cached per pose array, foreUp and the hand slerp on module scratch); preview rings built with the fit samples (every .35 s), not per frame; the campaign preview draws only on change (fewer preview draws than before); draw calls unchanged.
- **Tests:** NEW `tests/pose170.mjs` (world: every weapon style upright, joints in reach, the off hand straight, `?stand=0` and a fight keep the guard, both hero bodies; preview: online and campaign figure her own, 16 turns one size and place; select: chosen upright, temple 1.3x, annex unchanged). 50/50. `tests/inv156_inventory.mjs` campaign live-rig checks now run under `?pvlive=1`: 21/21; anim168 12/12. Not run: select_v2, select_poses (need the docker Supabase stack, not available here).

## 2026-11-14 — The frame's work outside rendering, the same game (branch `logic167`)
- **Roy (14.11):** "Don't stop until you reach a state where one should get above 160 FPS with my hardware." This pass: the non-render per-frame CPU in the online monster field by the mage's master village (714,-427), nothing seen or played changed.
- **Savings** (NEW `js/opt167.js`, switch `?opt167=0`): people who keep to one spot (`online/jobplaces.js` hall people + pets, `online/bank.js` banker, `online/mastervil.js` folk) and the field's walking animals (`spawner.js`; not gulls/fish) keep their pose while they can reach no pixel (anim168's `animvis.js` visNeed, the monsters' test; a rig the draw finds in view after all is posed there), the missed time (<= .25 s) given back on the first step in view; their logic runs as before. `main.js`: shove pass and edge keys without per-frame arrays/closures, the [E] scan looks at distance before `hidden`/`cond()`, npcs looped without `Object.values`. `ui.js`: minimap width read only after a resize (ResizeObserver), north arrow written on change. `fx.js` trail: only the weapon's bone chain brought up to date. `online/chat.js`: lines looked at only when one is due to fade. Not switched (same result): `online/synergy.js` cheap test first, `online/overhead.js` one reused Set.
- **Result** (SwiftShader, MINI=1 floor-only render, quiet field, main-thread CPU ms/frame): same-page toggle on/off 12x: **6.42 vs 7.63** (-16%), after anim168 merged 6.53 vs 7.42 (-12%); interleaved A/B vs master before the perfmd166 merge 6.9 vs 8.0, alloc 307 vs 375 KB/frame; phases "updaters" 0.5-1.0 vs 2.4-3.1 ms, "effects+mounts" 0.1-0.4 vs 0.8-1.1 ms. The 4-5x floor target is NOT reached in this stream: what remains is mostly rigbatch pre-hook/sync (~34% of the loop) and the hero's animation/hair (~17%), owned by perfmd166/anim168.
- **Probe** `tools/perf158.mjs`: scene `field167` (quiet), `MINI=1`, `TIMELINE=<s>` (counts incl. critters, timers, DOM, heap), `TOGGLE=<n>` (one page, opt167 on/off in turn).
- **Tests:** NEW `tests/logic167.mjs` (off-view pose held / switch off / in view animated for hall people and animals, minimap resize, [E] prompt identical on/off at 15 spots, weapon edges identical, chat fade rule, no page errors) 16/16; anim168 12/12, perf_combat 9/9, aim78 30/30, freeze 13/13, mobs64 56/56, perfhud 40/40.

## 2026-11-14 — Animation cost: rigs posed only where they reach a pixel, lazy rig matrices, braids' frame once (branch `anim168`)
- **Roy (14.11):** "Don't stop until you reach a state where one should get above 160 FPS with my hardware" (his benchmark's "poses held": 4-6 ms a frame in the ONLINE monster field by a master village).
- **How:** NEW `js/animvis.js`: a rig is posed when it is in the view or the shadow it throws (a capsule along the sun down to 30 m below its feet) can fall in the view, with a margin for the camera's own motion; a rig held but found in view at the draw is posed there (`rigbatch.js` pre-hook). Used by `animlod.js` (monsters via `entities.js` finish, NPCs on animLod) and `online/avatars.js` (players' figures). `rigbatch.js`: once merged, every node of a rig gets perf164's lazy world matrix (bones, pivots, parts), material signatures once a frame. `models.js`/`rope.js`: braids/ropes bring only the head's chain up to date and work the torso's frame out once a frame (with wings or a cape: as before); braid dressing without closures/clones.
- **Kill switch:** `?opt168=0`. **Probe:** `tools/perf158.mjs` scenes `field168` (714,-427) and `fight168`.
- **Result** (SwiftShader 640x360, machine shared, load ~12 on 4 cores, so only relative): matrix compositions 7,394 → 2,579 a frame in field168 (the hero's 3,596 → 133); in-page interleaved on/off in field168: hero update 2.40 → 1.05 ms, hero + monsters + render 22.8 → 20.8 ms. perf158 thread CPU field168 25.3 → 25.1 (within noise). The 1 ms animation budget is NOT reached.
- **Increment 2 (rebuilds, sync):** `rigbatch.js`: a rig's watch counts only frames it was really checked (`WATCH168`; one made off view no longer merges as if still), and the pivots that move are learnt per kind of rig tree (`learnIn`), so later rigs of a kind merge once; the sync of still nodes compares a flat typed copy of their numbers (`SNAP168`) and counts children without the filter when a node has no merged copies (`SYNC168`); `REBUILDS` counts rebuilds per `kind|reason` (`root.userData.rbKind`, else `n<nodes>`). Result: a wolf made behind the camera, then in view: 6 merges (5 'pivot moves' rebuilds, 328 ms) → 1; all rigs' sync, cold cache, 0.65 → 0.36 ms (noisy); the flat copy checked against the full check 273,011 times in a turning fight: 0 disagreements. Same switch `?opt168=0`. `js/online/avatars.js` `AVST` (upgrades, downgrades, their ms) and a `crowd` scene in `tools/perf158.mjs` (CROWD=0,50,100,200 RINGS=0,90).
- **Increment 3 (crowd, Roy 14.11: Steam, ~2000 players):** `js/online/avatars.js` `PARK168`: a player's full rig let go is parked (out of the scene, merged copies kept, at most avBudget().full, 20 s) and put back when the same player, same look, is made full again (same frame and AV.builds budget as before); the update makes no objects a frame (positions, candidates, look key, outfit). `rigbatch.js`: a rig of a kind watched in full before is watched 2 frames, not 12. `tools/perf158.mjs crowd` (PARKAB=1: on/off in one page; mean draw calls a frame; churn). Result at N=100 (SwiftShader, load ~50, relative only), on vs off: near 141.8 → 115.5 ms/frame CPU, draw calls 5,407 → 1,055 a frame, upgrade time 50.9 → 10.2 ms a frame; ring 90 m: 129.8 → 110.8 ms, 4,961 → 1,056 calls. Marginal per player near 1.19 → 0.92 ms (this machine). Left: rebuilds when capes deform (posVersion changes, every few frames a rig: rigbatch merge; proposal), full-rig churn from ties in who is nearest (proposal for Roy: hysteresis).
- **Tests:** NEW `tests/anim168.mjs` 16/16 (every node's world matrix bit-identical on/off through every pose family, both hero bodies and a townsman; lazy matrices equal three's; same raycasts; same pixels; no stale rig with the camera turning; monster AI reads no rig part). perf164 14/14, mobs64 56/56, look160_slim 4/4; bodyswing81 3 FAIL + a TypeError, the same on the branch's base (not new).

## 2026-11-14 — Performance method (Roy's MD): owner benchmark, measured isolation, reports (branch `perfmd166`)
- **Roy (14.11):** "What about doing another optimisation for the whole game? Please take this MD and implement it." (PERF_MASTER.md: inventory, baseline, isolation A-N, the two video ideas as experiments, fixes one at a time, report.)
- **Owner benchmark** (NEW `js/perfbench.js`): **Ctrl+Shift+F9** in play (a chord nothing used; F3 / Shift+F3 / Ctrl+Shift+F3 unchanged) records the environment (GPU string, buffers, dpr, every target, refresh, vsync, cap), 6 s of frame-time distribution (median/P95/P99, 1% low, >33/>50 ms), CPU, GPU timer, draws, then the isolation tests H75 H50 E N F1 F2 G C L I B D K, each between baselines (A/B/A; B and D campaign only), puts everything back and shows one text with Copy / Save file. Hooks, all unset by default: `render.js` (R.benchScale/benchSamples/benchHold/benchNoShadow, R.quad), `models.js` ANIM_HOLD, `perfhud.js` TAP/perfEnv, `main.js` BENCH.noUi. How Roy runs it: `reports/perf/OWNER_BENCHMARK.md`.
- **Fixes** (switch `?opt166=0`): `online/mastervil.js` the training dummy's DPS sign (canvas texture + sprite material) is freed with its master village (soak: one left alive per visit, for good); `models.js` fitRobes builds its pose key only when a leg/hip rotation changed (top allocator in Athens: alloc 1808 vs 1936 KB/frame, CPU unchanged within noise); `spawner.js` the field's wild animals go through the rig batch and are culled out of view (`batchRig`, `rbCull`): they were the only rigs drawn part by part (~50 draws each with shadows) and their number grows as the spawner fills the field, which matches Roy's CPU rising while he stood still. Draws, field with 12 animals in view (`perf158 herd`, A/B REP 3): **96 vs 724** per frame, CPU 19.2 vs 21.0 ms here; field with them off-screen: 17.5 vs 19.2 ms. The picture is the rig batch's own standard (a few edge pixels round differently, fewer than the hero's own merge).
- **Benchmark for Roy's next run:** QUALITY tier on line 1, SPLIT (loop phases; render = rig hooks / three matrices / shadow pass / walk+draws+post; audio timer), DRAWS by owner (view/shadow), NODES walked, "CPU vs A" column, the screen refresh asked/measured during the run, a vsync-cap verdict (`main.js` marks are no-ops unless the benchmark measures).
- **Experiments, off by default** (`render.js`): `?shev=N` sun shadow every Nth frame (default 2 as before), `?rscale=0.5..1` lower internal render scale, `?v2b=1` camera snapped to the view-pixel grid with the remainder shifted in screen space (only acts where a view pixel is larger than a device pixel). **Probe** `tools/perf158.mjs`: `XA`/`XB` add a query to one side of an A/B.
- **Reports:** `reports/perf/00`-`08` + `EXECUTIVE_SUMMARY.md` + `02_ISOLATION_RESULTS.csv`. Measured on SwiftShader (no GPU): GPU / 4K costs are NOT MEASURED and wait for Roy's benchmark run.
- **Increment 2 (coordinator 14.11: items 2, 3, 7, 8; item 4 confirmed):** NEW `js/stillgroups.js`: a still top-level group (in the scene 90 frames, held still ~2.5 s) keeps its matrices and is not walked by `scene.updateMatrixWorld` (its moving parts walked on their own), and is hidden for the draw when neither the view nor the sun's shadow box sees it; woken by add/remove, a freeze.js thaw or `stillDirty(o)`, a hand move found within a few frames (`?nostill`). `freeze.js`: `THAW` hook, `isWatched`/`freezeDone`, `thawNode`. `shadowmerge.js` POOL: a town's valid features pooled per 96 m cell for the shadow pass (`?noshadowpool`). `seethru.js`: the candidate rebuild spread ~1,200 nodes a frame. All behind `?opt166=0`. Benchmark: NODES line shows still groups; rows XS / XW switch the two off; ACTORS line (alive / in view). Counts (HIGH): matrix walk Athens 4,071→2,889, fight 7,931→6,935, field 6,854→6,531 node visits; hidden from view+shadow walks 660 / 887 / 63 nodes; Athens shadow draws 142→117. CPU A/B not measurable on the shared machine (fight −3.0 then +0.8 ms). Item 4: the fight's ~90 unnamed transparent draws are mage skill effects (`skillbook.js` peacock/crown/bless through SkillFx), not telegraphs (~5).
- **Tests:** NEW `tests/perf166.mjs` (the same frame pixel for pixel and the same state before / after a whole run and an Esc-stopped one; the chord only; online skips B/D; SPLIT reported and its timers removed; the three fixes on and off) 59/59; perf164 14/14, mobs64 56/56, perf_combat 9/9 after the master merge; earlier on this branch perf158_hires 22/22, freeze 13/13, perfhud 40/40, village_perf 33/33. `Documentation/PERFORMANCE_RULES.md`: rendering patterns section added.
- **Increment 3 (coordinator 15.11: crowd, PQ waves):** `rigbatch.js`: (1a) a merged cloth part that deforms has its merged vertices patched in place (`PATCH`, `?rbpatch=0`) and gear pivots are learnt per gear piece: 'part changed' rebuilds in the crowd 14 → 1; (1c) cloth (`?rbcloth=0`), parts with children (`?rbkids=0`) and gear DataTextures (`?rbdatatex=0`) merge into a player's rig: a full rig ~35-70 → 14-17 draws. `online/avlod.js` (1b) `AVBATCH` (`?avbatch=0`): every baked player look of a level in one BatchedMesh (WEBGL_multi_draw) with its outline sharing the geometry: ~2 draws a look → 2-3 in all. Crowd N=100, same page, all on vs off (REP 3, relative): near 0.253 vs 0.375 ms CPU a player, **0.98 vs 4.91 draws a player**, 349 vs 745 calls a frame; 90 m ring 0.217 vs 0.245 ms, 1.02 vs 4.45 draws. (2) `RBPOOL` (`?rbpool=0`): the merged meshes of every rig wearing the same material (rigs of the same textures share one atlas) are drawn as one skinned mesh over one shared skeleton, each rig a slot of bones and vertex ranges (joined once, ~90k vertices a frame at most; a rig that blinks, is merged again or not drawn draws its own as before). PQ Lost Grove, all 5 waves (29 monsters), same page on/off/on: monsters 76 → 21-25 draws (view 52 → 18, shadow 24 → 3), **frame 182 → 136-155**; perf158 mean calls 128-149 vs 165. The < 100 target is NOT reached: the rest is the hero's hit sparks and rings (`fx.js` impact: ~20-24 sprites a frame while she cleaves), red telegraphs (~15), the grove (~45 view + ~20 shadow) and the hero (~10). Probe: `tools/perf158.mjs` `CENSUS2=1` (draws by path), `CENSUSAB=<rigbatch flag>` (one frame's draws on/off/on, same page), crowd `ABFLAG=<flag>|ALL166`, `REBBY=1`.
- **Increment 3 (i), (ii) (coordinator 15.11):** (i) `rigbatch.js` RBPOOL: a pool draws in the view only the members whose part three's frustum test passes (an index list per pool, rebuilt when the set changes), every member drawn this frame in the shadow pass; a pool with nothing in view is not drawn. (ii) NEW `js/fxrun.js` (`?fxrun=0`, `?opt166=0`): in the main view, consecutive transparent effect draws (MeshBasicMaterial plain or pxify'd, SpriteMaterial) with the same settings drawn as one: hit sparks and rings, telegraphs, skill effects, the monsters' HP plates (up to 8 textures a draw); per-draw numbers as uniforms, vertices in an atlas uploaded before the frame. Grove, five waves, the same fight on/off interleaved: GL draws **98.7 vs 138.8 a frame**, pixel for pixel. Tools: `perf158` `FLAGAB=` (a flag on/off in blocks, the same fight), `FXWHY=1` (what is held and why not), `CENSUSAB=`, `FXSTAT=1`, `CENSUS2=1`. Tests: perf166 115/115 (PART=pool: the six moved monsters' parts out of the pools' view lists, read from `rigbatch.js` poolViewParts; PART=fxrun, NEW PART=plates); perf_combat 8/9 (its glint check counts the glint's own draws: fxrun may draw it with its neighbours; 'a. blink' fails as at the (i) commit), mobs64 56/56, anim168 16/16, perf164 passes, fade77 'local' fails as at the (i) commit.
- **Increment 4 (coordinator 15.11, after master's 19 commits):** merged master (perf166 115/115, perf_combat 9/9, mobs64 56/56, anim168 16/16 there; grove fxrun on/off 110.5 vs 147.9 GL draws a frame). Item 2: `shadowmerge.js` REALMSH (`?realmshadow=0`, `?opt166=0`): a realm's (cave, temple, dungeon, party quest room) still casters merged for the shadow pass without freezing anything: merged once their world matrix and geometry held WAIT frames, each merged caster's world matrix compared before every pass (a move sends the realm back to its own draws that very pass); `overworld.js` enterRealm/leaveRealm register the root. Grove: shadow pass 26 → 10 draws, perf158 mean 90. Test: perf166 NEW PART=realmshadow (the grove: pixel for pixel, 1 mm move). `perf158 FLAGAB` takes shadowmerge flags and `FLAGABSETTLE`.
- **Fix (16.11, skills agents' report): fxrun black voxel pieces.** `skillkit.js voxel()`'s ink outline shares the body's geometry without vertex colours and is drawn first; `fxrun.js` keyed a geometry range's atlas copy by `id:first:count` only, so the body's batched draw read the ink's copy (colour 0). Reproduced (four pieces: 1128 pixels differ from `?fxrun=0`); the key now carries `:c` when colours are written; 0 pixels differ. Test: perf166 PART=voxel (also under PART=fxrun).
- **Increment 5 (c) (coordinator 15.11: the towns under 100 draws, picture standard < 0.1% of pixels, scattered, each within 2/255):** `shadowmerge.js` MULTISH (`?multishadow=0`, `?opt166=0`): a still caster with a material array (the warrior town's god statue, `mastervil.js` statue's shared materials) is merged for the shadow pass too: exactly the groups three's shadow pass draws (a missing or hidden group material skipped), when all drawn groups share one facing; it cast one shadow draw per group (15 in the warrior town). Warrior town shadow pass 34 → 19 a shadow frame (test: −15 at the held moment, the rest of the 40 is the feature's whole set dropping when toggled live). Pixel for pixel in all four towns, the rogue's den at night and Athens. Test: perf166 NEW PART=towns (LEVERS=, SCENES=): each lever on/off at the same held moment twice per scene; draws, shadow draws, share of differing pixels, max channel delta, largest patch.
- **Increment 5 (a):** (1) `rigbatch.js` RBPAGE (`?rbpage=0`, `?opt166=0`): rigs whose textures differ (a town's folk) put them on shared 1024x1024 atlas pages (shelves, a texture as painted put once, a page let go with its last rig) instead of an atlas per texture set, so the pools are one per look, not per set (warrior town 21 -> 3 pool draws). The shader reads texels by integer rectangle (`texelFetch`), so where a texture sits changes nothing: 0 pixels differ in all four towns, the den at night and Athens. (2) `props.js` TEXARR (`?texarr=0`): the kit's tiled parts (`cmat`: one 64x64 tile and material per kind) bake into one mesh per shadow facing, the tiles the layers of one sRGB texture array (repeat, mips, anisotropy as the tiles), each vertex its layer (flat varying); 'flat' parts read an all-white layer. 0 pixels differ (live toggle `texArrSet`). The colour itself was already per vertex in both (tints, `bake`): what split the draws was the textures. perf158 mean calls, all three levers on / off (`XB='&multishadow=0&rbpage=0&texarr=0'`): warrior 97 / 134, archer 138 / 152, rogue 118-127 / 147-155, mage 91 / 101, Athens 280 / 300.
- **Increment 5 (b), dropped (coordinator 16.11: face decals; "drop on any visible change"):** a face's painted decals (eyes, brows, catch-lights, lips; ~4-8 draws a face) merged per rig and render order through the atlas pages and pooled (rogue town 129 -> 103 draws, warrior 108 -> 84, archer 157 -> 139, mage 104 -> 95, Athens 137 -> 131). Picture: 1-5 single pixels a frame differ by up to 74/255 in 4 of the 6 scenes (perf166 PART=towns); a probe (hide each decal in turn) traced them to an eye decal that, merged, loses the depth test against the skin at a grazing pixel (the merged vertices' rounding against the polygon offset). Not kept; the code is not in the tree.
- **(iii) the pool's rejoin cost, and (v) the hull/shadow slot pool (coordinator 16.11): measured, nothing kept.** `tools/perf158.mjs` now prints the rig pools' joins over the measured window (`pool <scene>: joins, join ms, verts, leaves` a frame). fight15 today (master with skills v4 + weapons 200): joins 0.13-0.16 a frame costing **0.06-0.19 ms** a frame (was 0.3-0.5). The drafted settle (a rig merged again waits 45 frames before it rejoins, `?rbsettle`) made it worse in an A/B (join 0.80-0.87 vs 0.06-0.19 ms a frame, CPU 36.9 vs 34.8 ms, calls 109 vs 98): not applied. (v): the 15 monsters' outlines and shadows already draw through the pools (census: `rbpool_hull` 2, `rbpool_shadow` 1, `rbpool` 2 in the shadow pass), so a separate slot pool has nothing left to take.
- **Increment 5 (1) (coordinator 16.11: the archer village's vegetation draws):** NEW `js/vegmerge.js` VEGMERGE (`?vegmerge=0`, `?opt166=0`; attached by `chunks.js` ChunkManager): the chunks' instanced plant meshes of one kind (same shape, material, depth material, shadow flags, colours; all stand at the origin) that three would draw this frame are drawn as one instanced mesh holding their instances as they are. View: chosen in the scene's onBeforeRender (after the camera's matrices, before three lists the frame) by three's own frustum test, hidden for the listing; the shadow pass finds them shown again. Sun's shadow pass (when it is the only caster light): the same by the shadow camera's frustum (`updateMatrices` first, as the pass does). Members the see-through has ghosted, hidden or changed draw themselves; a merged mesh is copied again only when its members or their instance versions change. perf166 (view+shadow draws a frame, off -> on, two held moments): **archer 158 -> 141, 161 -> 143** (shadow 35 -> 29), warrior 109 -> 102, 107 -> 100, rogue 129 -> 124 (den at night 130 -> 125), mage 107 -> 101, 111 -> 103, Athens 91 -> 91; **0 pixels differ** in every scene. `perf166` NEW lever `vegmerge`.
- **Test fix (coordinator 16.11): `perf_combat` "the blink looks the same" was flaky** (two "identical" frames 0-4,333 pixels apart, pass or fail at random since 14.11, with every switch on or off). The frames were page screenshots: whatever the paused game loop drew next, and a blinking rig's merge still settling. Now each frame is read from the drawing buffer right after it is drawn, clock held (performance.now / Date.now stubbed while drawing, as perf166's towns check), shadow map drawn for it, the paused loop let run 20 frames after each blink change. Three runs: noise 0, blink old vs new 3-4 pixels, 9/9 each. No game code changed.
- **Increment 5, Athens' steady state (coordinator 16.11):** `folk.js` FOLKBATCH (`?folkbatch=0`, `?opt166=0`): a town's crowd (FolkSet) draws each level (full / middle figures) as one `THREE.BatchedMesh` (WebGL multi-draw: one call for all its figures whatever their look) and the outline one more (`hullOf`: the batch's own buffers, figure list and matrices, not a copy), instead of an instanced mesh and its hull per look. Each figure's walk numbers and its look's joints / arms are read from a float texture by the figure's id (8 texels a figure) where they were instanced attributes and per-look uniforms; the same swing maths, triangles, atlas and matrices. Only with WEBGL_multi_draw and the pixel shading, else as before; read every frame in `begin()`. `main.js`: the camera's solid-in-the-way rules and the roof list treat a batched crowd as they treated the instanced one (`batchId`). Athens perf166: **139 -> 91** and 144 -> 98 draws (shadow 41 -> 29), **0 pixels differ** at both held moments with nothing left out; the four master towns 0 change (no FolkSet there), 0 pixels. `perf166` NEW lever `folkbatch` (the crowd put again in place, no time passing, for each reading). Frame time (perf158 `city`, A/B on one tree, `XB='&folkbatch=0'`, REP=2, 640x360, SwiftShader): main-thread CPU 26.6 / 31.3 vs 29.8 / 31.3 ms (median 26.6 vs 29.8), loop 28.2 / 32.6 vs 38.7 / 34.8 ms, render submit 16.5 / 19.3 vs 26.7 / 22.4 ms, calls 231 vs 276 (perf158's whole-frame mean, with Athens' passing players), alloc 1938 vs 2264 KB/frame.
- **Skills v4 in busy fights (coordinator 16.11; measured only, nothing changed):** online, level 250, tier 5, the job's own weapon, 8 foes of 8 kinds on her on the marathon road (hp 1e12), every rig merged; each ultimate cast after one untimed warm-up cast (two measured casts for warrior and archer), 150 frames, perf158's loop wrapper (SwiftShader 640x360, main-thread JS ms of the game loop, GL calls). Baseline: loop median 14-20 ms, calls median 77-103 (peak 99-119). Each ultimate: median ms unchanged (within +-1.5 ms), median calls +0..+25 (rogue's and the warrior's SKL-039 the most). **Its own pieces** (skillkit pieces shown vs hidden, b10's way, peak over the cast; budget 6): warrior SKL-016 **10/10**, SKL-024 **6-9**, SKL-031 **6-11**, SKL-039 **6-10**; archer 055 5, 063 4-5, 071 4, 079 3-4; rogue 095 5, 103 4, 111 **7**, 119 6; mage (hecate) 135 **12**, 143 5, 151 **8**, 159 5; mage (asclepius) 167 6, 175 5, 183 4, 191 4. Over budget in a crowd: SKL-016, 024, 031, 039 (warrior), 111 (rogue), 135, 151 (mage) - with one foe (b-tests) they were in budget, so pieces made per foe struck add up. **Hit sparks** (`hitfx.js`, one sprite per part, pool 128): +13..+26 draws at an ultimate's peak, the larger share of the peak (calls max 122-168). **Hitches:** most ultimates have 1-3 frames of 450-4000 ms (SwiftShader) on a second or third cast; the CPU profile of SKL-031 has 4.8 s in `getProgramParameter` under `fxrun.js drawAlone` -> three `getProgram`: a MeshBasicMaterial program (map, `basic,...,uv`) is compiled again each cast, because the kit's own materials (`skillkit.js` `userData.own`, e.g. `shock()`'s ring) are disposed when their piece ends, three releases the program when no live material uses it, and the next cast compiles it again (`info.programs` +1 at the long frame, released after). On a real GPU that is a shader compile + link per cast, well over the 6.2 ms frame. Suggested fix (skills code, not done here): keep one never-disposed material of each kit program alive (or reuse the kit's materials), so the program stays cached. Probes: scratch `v4fight.mjs` / `v4draws.mjs` / `v4prof.mjs` (not committed).
- **Hit sparks batched (coordinator 17.11):** `fxrun.js` FXBLEND (`?fxblend=0`): plain (NormalBlending) and additive sprites share one run key; the run blends ONE, ONE_MINUS_SRC_ALPHA and the shader clamps the colour to 0..1, multiplies it by its alpha and gives an additive draw alpha 0 (the same sums as three's two modes; an additive draw's alpha keeps dstA where three's gives min(1, a*a + dstA): equal over the opaque frame). Busy fight (warrior 250, 8 foes, SKL-016 and SKL-039, two casts each, A/B in the same page): hit sparks at the peak **+4 draws** (the run's 32-draw limit, 128 sparks) vs +18..23; frame peak 115-130 vs 129-159 calls. Tried first and dropped: FXSORT (a sprite joins an earlier open run when its screen rectangle meets none of the draws held after it): pixel-exact but 0-2 draws saved in the fight (each blow's flash overlaps its own sparks). Tests: perf166 PART=fxblend NEW (crowd, tight, early, late: 0 pixels and 0 alpha differ vs off and vs fxrun off; fewer draws), PART=fxrun 16/16, plates 4/4, towns LEVERS=fxblend (warrior town: 0 picture change, 101 = 101 draws; the city run lost its browser twice, not rerun); perf_combat 9/9, combat93 all PASS, hitfx (contact cubes leaks switch) 23/23.

## 2026-11-14 — Party quests' third art pass: no squares, trees, task props, water, lava, monster spots (branch `pqlook165`)
- **Roy (14.11):** "its graphics are at level 0.. the whole game should shout 'take a SCREENSHOT'.. The whole area of the entrance to the PQ also looks awful"; then on the pqlook163 grove shots: "what are all these squares? It looks like a different game. Invest more in the trees, in the OBJECTS that need to be clicked, in the water. Fix the positions of the monsters."
- **How** (NEW `js/online/dungeons/pqart3.js`, called from `pqart.js`): forge lit furnaces, lava rivers/fields and lava falls (all lava one mesh); labyrinth bull reliefs; grove silhouette trees and the game's own trees (`chunks.js` vegKit, one InstancedMesh per kind), a flowing stream with a spring fall, foam and glints; court far columns and moving caustics; loom starfield and gold threads; every lobby plaza laid of irregular stones (`pavePlaza`). NEW `pqprops.js` (from `pq.js` prop()): each task prop gets a base, a cage / frame / crown, and one additive cue (ground glow, column of light, turning gem) shown while its ring is; its static parts baked.
- **Squares removed:** path flags and stepping stones (worn earth now), kerb boxes → pebbles, square point sprites → leaf / round sprites, hard ends of the edge shade, the grove arena's flagstone ring and floor pebble tiles (`pqlook.js`), grove flower boxes, stream blocks, pale water / fall planes, maze and court-lobby diamond tiles (`dress.js`), and the relief's per-cell tint checkerboard (`reliefmesh.js`: tint per corner, smooth).
- **Monster spots** (`instance.js` NEW `settleSpot`, used by `spawn` unless `exact`/`ctx`): a spot on a task prop (2.5 m), in either doorway, at a wall's foot (1.6 m) or on a blocked cell moves to the nearest fine floor spot. Client-side, same on every page; counts, kinds, levels, rules untouched. 13 first-wave/task spots move (forge 3, court 4, maze 2, loom 4).
- **Follow-up (same branch):** the grove arena's root arches (added by pqlook163) now hug the rim from outside, low (they crossed the arena and hid the floor, boss and telegraphs); grove standing stones, mushroom caps and path pebbles round, low and dark (they read as cubes); the labyrinth's bull reliefs set in the north wall's face in the courts and oath chamber, where the game camera sees them (the mural hall keeps its place).
- **Draws** (main pass, fewest per room, master → branch): grove -33%..+9%, forge 0..+8%, court -7%..+4%, maze -9%..+9%, loom -9%..+4%.
- **Tests:** NEW `tests/pqlook165_look.mjs` 59/59; `pqlook163_look.mjs` 56/56; `pq159_bosses.mjs` (kabeiroi, helike, PER=4) 18/18. Shots `shots/pqlook165_<pq>_<view>_{before,after}.jpg`.

## 2026-11-14 — Party quests' second art pass: paths, landmarks, light, motion, monumental entrances (branch `pqlook163`)
- **Roy (14.11):** "I just went through the first PQ.. its graphics are at level 0.. the whole game should shout 'take a SCREENSHOT'.. The whole area of the entrance to the PQ also looks awful, it must be improved significantly."
- **How** (NEW `js/online/dungeons/pqart.js`, called from `pqlook.js` dressRealm / dressLobby): per quest an art table (path, palette, far land, light rays, drift, mood per room, light per boss phase) and per room a landmark (grove: herms, flowering oak, fallen Pan head, waterfall, giant mushrooms, Pan's shrine; forge, court, maze and loom their own). Every room: a textured winding path (follows the relief), dark shade bands along the walls, warm pools and dapples, the land beyond the north/west walls, scrolling waterfalls / molten falls, one drift Points. Arena: the boss's light, a lamp riding on him whose colour (and the fog's tint) follows `R.onPhase` (read only). Solid parts go into pqlook's baked group; the rest is 2-4 extra draws per view.
- **Entrance:** the old lobby plaza/rings/small gate are replaced (for the five quests) by a monumental gate: ragged paved plaza fraying into the land, three steps, two piers with runes and banners, lintel + stepped pediment with a glowing mask, a light curtain in the doorway, a 26 m beam over it (landmark), the god's statues, bronze braziers, the quest's flanking mass (cypresses, basalt chimneys, colonnade, horned towers, golden spindles), a night lamp.
- **Fixed on the way:** the grove arena's heart-tree crown hid the shrine room and its hoard; it now steps aside while the hero is north of the arena (`dress.js` groups it). Gameplay untouched: rooms, floors, colliders, spawns, boss logic, task props.
- **Draws** (main pass, fewest per room, master → branch): grove +9-10%, forge +11-23%, court +8-21%, maze +10-25%, loom +3-11%.
- **Tests:** NEW `tests/pqlook163_look.mjs` (gate + beam, lobby taken down, floor cells and colliders unchanged by the dressing, phase light, crown, dispose, leave). Shots `shots/pqlook163_<pq>_<view>_{before,after}.jpg`.
## 2026-11-14 — Second performance pass: main-thread savings with the same picture (branch `perf164`)
- **Roy (14.11):** "go over the whole game and see where optimisation is possible ... 15-20 FPS in all kinds of places (especially in the MASTER villages) and in COMBAT".
- **Render** (`render.js`): a two-sided see-through plain material (telegraphs, skill effects) is drawn back faces then front faces from `Material.onBeforeRender` without three's two program lookups per mesh per frame (`pxfx.js`, `fx2d.js` hooks tagged `sideFree`); pxRig keeps each rig's mesh list until a node is added or removed (`subVersion`).
- **Rigs** (`rigbatch.js`): a merged part's world matrix (and its outline hull's) is a `LazyMat`, worked out only when read (raycast, hover, getWorldPosition, a held weapon); merged parts shown/hidden from an array. **See-through** (`seethru.js`): a still mesh keeps its bounds and size test between rebuilds, and one found too far is skipped before its materials are looked at.
- **Page** (`main.js`, `ui.js`, `waypoint.js`, `online/overhead.js`, `mouseaim.js`): HUD classes/texts written only on change; what is under the cursor is asked once a frame, at its start (again after any key, click, pointer move or page change). **Terrain** (`terrain.js`): road queries without arrays (same numbers at 49,400 points).
- **Kill switch:** `?opt164=0` (all of the above but the HUD write guards and terrain). **Probe** `tools/perf158.mjs`: `PROF=cpu|heap`, `PSAVE`, `TRACE=1`, `AB=<tree> REP=n` (interleaved medians), scenes `spikes`/`field155`, soak `SETTLE`; `tools/perf164_tree.mjs` (call tree of a saved profile).
- **Result** (SwiftShader 640x360, main-thread CPU ms/frame, interleaved A/B medians vs master): fight15 34.1 vs 37.4, city 23.8 vs 26.8, vil_warrior 20.2 vs 22.7, pq 12.5 vs 13.3; fight alloc 1.58 vs 2.45 MB/frame. The halving targets were NOT reached (see the perf164 report for what remains and the trade-offs).
- **Tests:** NEW `tests/perf164.mjs` 14/14 (pixel-identical frames with each saving on/off, exact lazy matrices, same raycast hits, same see-through candidates). perf158_hires 22/22, freeze 13/13, perf_combat 9/9, perfhud 40/40, mobs64 56/56, aim78 30/30, village_perf 33/33, roads_octilinear 2/2; mouse_aim 26/1, combat57 (13-14 fails), fade77 (2 fails) fail the same on master. Shots: `shots/perf164_fight.png`, `shots/perf164_athens.png`.

## 2026-11-14 — Heroes' clothes slimmer, less bombastic (branch `look160`)
- **Roy (14.11):** "Make all the items a bit slimmer, less bombastic (I mean the clothes)."
- **How** (NEW `js/slimgear.js`, called from `models.js` equipGear / setDress): when a helmet, body or footwear piece is put on a hero (`rig.isV`: Val, online women and men), every vertex standing off the body is pulled in toward it, keeping a share of its stand-off (torso .4, skirt .5, collar .35, upper arm .35, shin .38, head .45; long skirts below mid-thigh keep their fall). The body is measured on the rig itself (surface sampled into reach tables round torso / arm / shin / skull), so nothing is pulled inside it. The battle dress under armour and the three creator outfits are slimmed once the same way (outfits keep their skirts' cut). Copies of geometry, cached per piece and body; no per-frame cost. Weapons, shields, wings, capes, hair, NPCs and monsters untouched. `?slim=0` shows the old look.
- **Changed:** the online man's leather shoulder guards (war kit) now hide under body armour as Val's steel ones do (`heroes.js`), so armour pauldrons can sit closer.
- **Result:** width+depth of every set piece at rest: helmets -18%, body -15%, footwear -8% on average (min 2%, max 29%); sheets in `shots/look160_<job>_before/after.jpg`.
- **Tests:** NEW `tests/look160_slim.mjs` (+ `tests/look160_sheet.html`, contact sheets: views and idle/run/attack/roll/sit/ride poses, both bodies) 4/4.

## 2026-11-14 — Launcher 1.7.6: a self-update never leaves the player without a launcher; launcher.log (branch `launch162`, rebuild of the lost launch146)
- **Roy (13.11):** "after the LAUNCHER does an UPDATE it just QUITs by itself; it should stay and let me press PLAY on CAMPAIGN or BETA". Cause: a release that carried a newer launcher made the launcher start a silent, windowless setup and quit at once; nothing was shown, and a setup that stalled or failed started nothing.
- **Hand-over** (`lib/selfupdate.js`, `lib/updateflow.js`): `handover()` is async and resolves only on the child's `spawn` event; a setup / script that cannot start is `SU_SPAWN`, the job's launcher step fails and the launcher stays open with the existing banner. win-setup: a hidden PowerShell watch script (`setup-watch.ps1`, `-SetupPid`) waits for the setup, records `failed` when it left no result, and starts the launcher if none is running 20 s later.
- **Setup** (`build/installer/launcher-setup.nsi`, `splash/splashwin.c` + rebuilt `SplashWin.dll`): `/S /RELAUNCH` shows the splash on its own ("Updating… NN%", new `SplashWin::Progress`, standalone mode for a windowless silent setup), ALWAYS starts a launcher at the end (new on success; old when the launcher did not quit within 2 min or the install failed), writes `update\setup-update.log` and `update\self-update-result.txt` (ok / busy / failed). The splash stays English-only as before (Latin font).
- **Log** (NEW `lib/logfile.js`): `%APPDATA%\SerpentsOath\launcher\launcher.log` (1 MB, one old generation): start, displays with refresh rate, `app.getGPUInfo('basic')` adapters + feature status, the display the game window opens on, job failures, the self-update steps, crashed child processes, and `QUIT <where>: <why>` for every exit (single-instance, self-update, vsync-restart, window-all-closed, will-quit fallback) + `EXIT code`.
- **Page:** after a failed launcher update (this run or the start after it) the main button is CAMPAIGN (not UPDATE) and BETA ONLINE stays enabled; the banner adds "You can keep playing…" (he/en/es); the status line no longer says "press UPDATE" then. A pending game update is still UPDATE. Game window: `backgroundThrottling: false`. No new GPU switches. Version 1.7.6.
- **Tests:** NEW `launcher/test/launch162.test.mjs` 12/12; selfupdate 20/20, install 25/25 (helpers: the watch spawn recorded apart), hercules 13/13, account 26/26, scan, music, minsize, stickykeys, winshape pass; manifest 9/1 (site-r33 missing, as before). `e2e-selfupdate.mjs` (Linux Electron 43.7.11, run as 1.4.0) 32/33 (updated for the new behaviour; the one miss is the download-progress sampling, timing). NSIS compiled with makensis 3 and the silent setup run under Wine: success (new launcher started, result ok), launcher-busy (2 min, result busy, old kept), unwritable file (result failed, launcher started); splash seen in a silent run. Not run: real Windows, the PowerShell watch script, the PowerShell swap scripts.
## 2026-11-14 — Damage numbers x1.15, DoTs in 4 ticks, the drachma coin, half the town crowds (branch `dmg155`; rebuilt after the 13.11 loss)
- **Roy (13.11):** "enlarge the DMG numbers by 15% again"; "lots and lots of ticks of 1 ... tick every half second, 4 times and that's it"; "DRACHMAS - the LOOT that drops does not look like our icon"; "cut the number of people in half (in the cities)".
- **Numbers:** `js/combattext.js` NEW `FLOAT_TEXT_K` 1.61 (1.4 x 1.15) for the floating numbers/labels (`ui.js` columns + `--ftk`, `style.css` default); the monsters' level tags keep `COMBAT_TEXT_K` 1.4.
- **DoTs:** NEW `js/dotticks.js`. `Enemy.addDot` (weapon specials, set/family passives, campaign skills, synergies, the net copy in `authority.js`) keeps its old stacks for readers but queues what each application added to the old total (dps x time, or a full stack's refresh) per monster per kind, paid in 4 ticks 0.5 s apart, remainder on the last; the 8 update loops (entities, boss, knights, hamadryad, ferry, isle_foes, masterboss, dungeon boss) tick the queue. `skillcore.js` statuses (job / catalog skills) owe their old n ticks and pay them the same way, one number a kind per foe; `left` still counts down at the old rhythm. Rogue Coup de Grâce bursts the queued debt; mage's burn mastery adds to it. Tooltips (`weapons.js` specialText, `catalog.js` sets + families, `skillui.js` pattern line) say "in 4 ticks over 2s" (he/en/es). Monsters' DoTs on the player unchanged.
- **Drachma:** `itemkit.js I.drachma`: one coin, the icon's picture (`EXTRA_ICONS.drachma`) on both faces, dark-gold rim, leaning back 20°, unlit, geometry/materials shared by every drop (was a heap of six silver coins).
- **Towns:** `poi.js planFolk` drops every second plain villager after the first (campaign and online, online after its 40% cut); `citykit.js Crowds.add` keeps every second walker and idler (online after `thinIdle`). Roles with a function untouched.
- **Tests:** NEW `tests/dmg155_dot.mjs` (A + B), `tests/dmg155_town.mjs` (C + D, against master). Shots: `shots/dmg155_drachma.png`, `shots/dmg155_town.jpg`.
## 2026-11-14 — GM / admin commands and the map's halls and PQ pins, rebuilt (branch `gm157`; the lost streams gm144 and map148)
- **Roy (13.11):** "Complete GM / admin command system" (his spec, uploaded 13.11); "the MASTER HALLS ... only after talking to CHIRON the first time and again when taking a second profession ... on the map exactly like other towns. The PQS marked differently from all the other CAVES, an icon of their own."
- **Server:** migration `20261214100000_gm_commands.sql` = `upload-next-sql/gm144.sql` byte for byte (tables gm_commands, gm_audit, gm_confirm, gm_idem, chat_ignores; RPCs gm_registry, gm_exec, gm_command_set), appended to `setup.sql` by hand. `tools/gm/make-registry-sql.mjs [--check]`: the SQL registry block from `js/online/gmcmd/registry.js` (they agree).
- **Page (online only):** `js/online/gmcmd/` registry (156 commands, he/en/es), panel (/cmd window, confirmation dialog), index (chat dispatch through gm_exec with nonce + idempotency key, client-run commands, the server's gm_cmd / gm_notice / gm_timer), strings, style, dev (stand-in server for tests). Hooks: `layer.js` (install/dispose), `chat.js` (ignored players' lines dropped). Until the SQL runs: /cmd says the server part is not installed, new commands get the chat's usual answer, /specialevent answers that it is reserved. `Documentation/GM_COMMANDS.md` (the gm144 audit).
- **Map:** `jobplaces.js` the hall beacons from Chiron's first talk until the first oath and while `flags.secondOath >= 1` without a second job, otherwise `mkPlain: 'village'` (`maps.js`); `lobby.js` PQ pins kind `pq`; `ui.js` sprite `party`, `MK_ICON.pq`, TIER 51, MM_RANK 4, legend after Portal; `i18n.js` "Party dungeon (PQ)".
- **Tests:** NEW `tests/gm157_sql.mjs` (local Postgres, setup.sql), `tests/gm157.mjs` (data + game, stand-in server), `tests/gm157_map.mjs`; `tests/map_icons.mjs` 2.1/2.2 follow the new rule (a fresh character's Den is a village; the halls are halls after Chiron's first talk). Results: gm157_sql 60/60, gm157 data 6/6 + game 23/23, gm157_map 13/13, map_icons 15/15.
## 2026-11-14 — Party quests: the boss stays inside, more and harder boss moves, the rooms and the entrance dressed (branch `pq159`)
- **Roy (14.11):** "the boss in the PQ again broke through the borders of the map... too boring in his attack; his life is fine but he needs more kinds of attacks and to be harder (I killed him alone very easily at level 27)... its graphics are at level 0... the whole area of the entrance to the PQ looks awful".
- **Out of bounds, cause:** main.js's bodies' shove moves every actor; every monster's update undoes a shove into a wall (`keepOut`), the dungeon bosses' update (`DungeonBoss`, and so PartsBoss / DeepBoss) never did, so a hero pressing into the boss walked it through the arena wall (repro: 110 m out). **Fix:** `boss.js` keepOut at the top of its frame, `contain()` at the end of every frame (whole body inside the arena rim, never on a wall / pillar / void), landing spots of burrow / dive / leap on open floor (`bodySpot`); `instance.js containFoes()`: every run monster its page runs ends the frame on open floor.
- **Boss moves:** NEW `pqmoves.js` (leap, volley, fan, rush, summon, rain, cleave2), played by all three boss classes, telegraphed >= MIN_WIND, synced as the old parts (ctx.hit, g.proj inside the boss's update, adds from the runner). `content.js PQ_BOSSES`: 4-5 new parts per boss in the phases (HP unchanged; Ananke's last "two forms" phase unchanged), shorter gaps (gapS ~-25%) and paces. The boss takes x1.25 while it calls the rain.
- **Look:** NEW `pqlook.js`: painted floor textures per quest (realm.js / deeprealm.js, relief mesh wears it too), room dressing baked (forest edge, debris, set piece per arena), one glow mesh, one Points of motes, per-room light/fog moods and key lights; grove walls as mossy banks, round tree crowns (dress.js); the lobby: plaza, road, themed gate, statues, braziers, banners (lobby.js -> dressLobby).
- **Aim:** the added moves (fan, rush, leap) stop turning toward their target once less than MIN_WIND is left, so the last red shape always stands >= 0.8 s before the blow. The boss's fallback floor spot stays inside the arena (Ananke on a fallen plate at the rim was put in the doorway's passage).
- **Look, light:** the forge (x1.4) and the labyrinth (x1.3) get more sky and sun light in every room. Draw calls per room stay within ~+20% of master (the dressing alone, measured hidden vs shown: +4 to +5 calls; bigger jumps in a shot come from the fight's own telegraphs and adds).
- **Tests:** NEW `tests/pq159_bosses.mjs` 45/45 (all five: every part forced near the walls with the boss shoved every frame, telegraph-before-blow, adds cap; env ONLY / PARTS / PER). dungeons_rules / dungeons23_rules: same failures as master (old pre-PQ expectations).
## 2026-11-14 — The satchel: 1.8x squares, card beside the item, closes with the shop, the figure's pose and stutter (branch `inv156`)
- **Roy (13.11, rebuilt after the lost inv147):** "make the INVENTORY squares 1.8x larger"; "the QUEST section can go from the INVENTORY"; "when you leave a shop there is a delay until it also leaves the INVENTORY"; "the ITEMS' info attached to the ITEM you are on (as in MapleStory)". **(14.11):** "the character in the PREVIEW must stand normally, now it is stuck in a weird pose. And the window itself stutters a bit."
- **Satchel** (`style.css`, `js/ui.js`): squares 46 -> 83 px (gap 4 -> 7), the item at 72 px (3x its 24 px sprite, nearest-neighbour, on whole pixels: crisp), drawer 444x600 -> 764x700 (beside a shop `shopdock.js` sizes it to the room left, its grid wraps to fewer columns; beside the trade window up to 764). No Quests tab (a request for it opens Weapons); the quest log (U) is untouched. The hover card sits beside the hovered square (right, else left; top level with it; under / over only when neither side fits).
- **Shop:** `shopdock.js` closes the docked satchel in the same frame as the shop; only a swap to the sale window and back (`data-swap`, set by the shop's own close in `ui.js` / `sellwin.js` / `fusion.js`) keeps the old 400 ms grace. A click in the shop redraws the satchel only when its contents changed; the satchel follows a dragged shop once a frame.
- **Figure:** online, the still (`online/stillpic.js`) now stands in the game's own idle stance (`heroes.js settle(..., aside=false)`; the picture pose `holdAside` stays for the sanctuary / creator / Hall of Fame). Campaign keeps her live rig. Stutter: `preview.js` draws her rig in a scene of its own (lent for the draw, put back at the same place), so a preview frame no longer walks and re-matrixes the whole world (2,869 objects -> her 574), and `rigbatch.js` (`R.only`) swaps only her batch in and leaves the frame's rig sync and culling to the main view; the draws come on every second game frame (was a 45 ms clock: on the 2nd and 3rd frame by turns). Dragged cards move by `translate` (no layout per move). Picture quality unchanged (same lights, same renderer, same size).
- **Measured** (headless swiftshader, campaign, CPU profile, inclusive): the figure's work per game frame while hovering 40 -> 10 ms, while dragging 24 -> 8 ms; world matrix walks in a preview draw 1 -> 0. `ui.invPerf` keeps live counters.
- **Tests:** NEW `tests/inv156_inventory.mjs`.
## 2026-11-14 — Movement and aim: speeds, monster hitbox x1.3, blows face the cursor, the run near monsters (branch `move154`)
- **Roy (13.11):** "the top run 20% slower, the normal walk 5% slower, the time from walk to run 10% shorter"; "enlarge the monsters' HITBOX by 30%; while walking / running, in attacks the character always (no matter what WASD does) looks toward the mouse". **(14.11):** "from walking to running it should not stop near monsters, only if it really entered combat: as long as it was not hit, or the player decided to attack, it can run". (13.11's work was lost with the working copy; rebuilt.)
- **Speed** (`js/runblend.js`): BASE_SPEED 6.534 -> 6.2073 m/s; top auto-run 13.068 -> 10.4544 m/s (AR_MAX 1.6/.95); AUTO_RUN wait 5 -> 4.5 s, ramp 5 -> 4.5 s; trailRef (1 + (AR_MAX-1) x .815) / FAST_RUN (same ramp point as before); SPRINT_CAMPAIGN = 8.91 / BASE_SPEED (the Shift sprint stays 8.91 m/s). `js/online/avatars.js` reads other players' run against AUTO_RUN.trailRef (its teleport cut-off kept at the old 32.3 m/s).
- **Hitbox:** NEW `js/hitbox.js` (HITBOX_K 1.3, hitR / hitH) used only by her hit tests on monsters: the blow's sweep hurtbox and instant cone + slam (`main.js`), skill targeting (`skillcore.js`, `skillstd.js`, `skills.js`, `skillbook.js`, `skillpacks/seg12.js`, `skillsv2/class/rogue`), online basic arrows / orbs (`online/jobarms.js`) and job skills (`archer`, `warrior`, `mage`, `mage_skills`, `mobility`, `jobt1`, `synergy`), the mount's trample (`vehicles.js`), chain procs (`passives.js`), cursor / assist / soft-lock picks (`mouseaim.js`, `aimassist.js`, `combatfeel.js`). The body radius (collision, walking, the monster's own blows) and the training dummies are unchanged. No server change.
- **Facing** (`js/entities.js`): a blow begun on the move (Mouse and keyboard) turns with the cursor for the whole blow, then keeps facing it for AIM_LINGER .6 s (the chain gap) and while the attack is held; the steps follow WASD.
- **Run near monsters** (`main.js` g.engaged, `entities.js` autoRun): the auto-run is cut only once she was hit or struck (and the fight that followed is still on), not by a monster hunting nearby; her own blow / skill still cuts it as before. g.inCombat is unchanged for everything else (stamina, Ctrl speed-up, mounts, fast travel).
- **Tests:** NEW `tests/move154_movement.mjs` 22/22 (measured: walk 6.207 m/s, top 10.453 m/s, ramp 4.6 -> 8.9 s of running, Shift sprint 8.908 m/s; hit at 1.295 x radius, miss at 1.31 x; facing within .03 rad through and after a moving blow; run to its top beside a hunting hound, cut by a hit and by her own blow). `tests/aim78.mjs facing` 11/11 (its after-the-blow check now waits out AIM_LINGER). Shots: `shots/move154_*.jpg`.
## 2026-11-14 — Performance pass: hi-res view, shadow every 2nd frame, see-through rays, leaks (branch `perf158`)
- **Roy (14.11):** "The FPS only gets worse from moment to moment ... 15-20 FPS ... especially in the MASTER villages and in COMBAT"; "the way the character looks in the inventory PREVIEW right now, that is how the game should look".
- **Look:** `render.js` HIRES: the view drawn at the screen's own pixels, 4x MSAA on high / 2x on medium, capped at 8.4 MP, outlines at the preview's width (`?hires=0` the old 2-px grid; the low tier keeps it). `nightsky.js` stars stay one game pixel. Sun shadow map redrawn every 2nd frame (`?opt145=0` every frame; a new/resized map at once). F3 (`perfhud.js`): worst frame, the screen on the GPU row, a row "shaded X MP, view Nx, shadow Y MP, pass P"; the Copy line carries them.
- **CPU:** NEW `js/rayfast.js` (see-through rays walk a triangle grid, three's exact answer; was ~2/3 of a master village's frame), `hover.js` (shape measured only when the widest capsule could be under the mouse; merged copies left out of the bounds), `projectiles.js` (telegraph materials pooled), `shadowmerge.js` (its wait counted in view frames).
- **Leaks** (soak: villages + towns + fights, `tools/perf158.mjs soak`, LEAK=1 names them): master villages kept ~800 geometries per visit (`mastervil.js` dispose), rigs gone for good kept theirs (`rigbatch.js` + NEW `js/gpufree.js`), crowd figure meshes (`folk.js`), each killed monster's HP plate texture (`entities.js`). Per round of the soak: +850 geometries -> +6 by the third round; heap flat.
- **Numbers** (probe NEW `tools/perf158.mjs`, SwiftShader, main-thread CPU ms/frame / draw calls master -> branch): warrior village 68 -> 23 / 314 -> 278; PQ room 29 -> 14 / 123 -> 93; city 54 -> 52 / 359 -> 283; 15-monster fight 43 -> 46 (noise) / 332 -> 308.
- **Tests:** NEW `tests/perf158_hires.mjs` 22/22; perfhud 40/40; combat57 death 22/22; mobs64 56/56; village_perf 33/33; perf_combat 9/9 (now with `&opt145=0&hires=0`); mastervil_live 21/4 and see_through 22/2 fail the same checks on master.

## 2026-11-11 — city_grand_terraces: shop-row keepers reached at their counters (branch `rhodes98`)
- **Failure:** on master after shops95 + terraces88 + stuck87/96, `city_grand_terraces` "people: rhodos: the 5 townsfolk within 50 m are reached from the square" failed with `armourer:none` (in other runs Delphi's armourer, depending on which villagers had spawned near the terrace).
- **Cause:** not the terrace, a wall, a canal or a misplaced booth. The check plans a click-to-move walk to each villager's own spot (snapped up to 2.5 m). A shop-row keeper (shops95) stands behind her counter in a strip about 1.3 m deep between the counter and the back rack, closed at the sides by the wares and the next booth. The 1 m grid click planner can never end a walk in there, so the check fails for every row keeper with a booth on both sides, in every city. In the game, clicking a person doesn't start a walk (clickmove.js hands that click to talking), and she is talked to across the counter from the booth's front.
- **Fix (test only, no game change):** `tests/city_grand_terraces.mjs` reaches a row keeper at the front of her booth (2.3 m out, snapped 1.2 m, as `tests/shops95.mjs` does). NEW check: every shop-row booth within 50 m of a grand terrace is reached at its counter from the square, whether or not its keeper has spawned (deterministic).
- **Tried and dropped:** invisible blocks filling the strip behind the counter. A click on the keeper then snaps to just outside the booth, which the 1 m planner still often can't end on. Online, Rhodes's artificer booth stands on the mouth of the sea-gate road, and the block made `stuck87 online` wedge there (with today's open strip she squeezes through). Moving that booth would drop Rhodes's artificer out of the online row.
- **Tests:** `city_grand_terraces` 97/97, `shops95` 26/26, `stuck87` 28/28 (campaign + online).

## 2026-11-11 — Reward budgets: the open security findings fixed (branch `logic94`)
- **Roy (11.11):** "Do whatever is needed so we are protected" — the findings logic92 left open (SECURITY_AUDIT.md #1, #6, #7, #12, #14, #15), without changing honest players' pace.
- **Server:** NEW migration `20261211140000_reward_budgets.sql` (setup.sql regenerated; standalone `upload-next-sql/logic94.sql`): per-character rolling EXP / drachma budgets (an hour and a day, `private.reward_ledger`; EXP 4,800 kills + 12 bars of level L+5 an hour, drachmas 6,000 kills' coins + 30 sales; the fastest honest hour stacked is <= 0.85 of it) — past them the excess is refused and the GMs alerted (never a ban); the save's item/kit buckets now cut; dungeon rewards capped 4/hour and 12/day per dungeon (REWARD_CAP); dungeon_ack checks the gear's level (NEW `private.item_base_level`, generated by NEW `tools/item_base_levels.mjs`), grade and loot-table levels; job_refund pays characters made after the migration only server-recorded purchases (at most the fee); witnesses never ban, NEW `admin_anticheat_confirm` (GM); exp_potion_boost takes a potion out of the saved satchel.
- **Page:** `js/online/dungeons/*` (REWARD_CAP message he/en/es, error lists), `js/exppotion.js` (tells the server before the save), `js/admindrop.js` (`/flags` shows `#id`, NEW `/confirm <id>`), `js/online/progress.js` (header). Docs: SECURITY_AUDIT.md statuses + budgets, dungeons/DESIGN.md cap.
- **Tests:** NEW `tests/reward_budget_sql.mjs` 49/49; every `*_sql.mjs` passes (trade_sql 110/110: the 5 old failures were an empty `hero.jobKit {}` the server's save adds, not a trade bug; cross_job / hercules / anticheat migration-order checks were stale lists); `anticheat.mjs sql` 119/119 (expectations updated: vacuum alerts, forged purse dropped, item cut). dungeons_rules 128/2 (the 2 calibration failures are on master too).
## 2026-11-11 — Shops: smaller, no flickering logos, one shop row per town, a look per trade (branch `shops95`)
- **Roy:** "What you did was just enlarge them... shrink all shops by about 20%; the shop logos flicker, fix that; shops should have defined places so you don't have to search for them, and it's clear where each one is; maybe change the shop's look so it's clearer which shop sells what."
- **Flicker cause:** city53's board painted the icon on a plane lying exactly on the board's face (box .08 thick, planes at +-.04) and drawn double-sided, so the two depths fought (z-fighting, also in the post pass's depth outline); its canopy stripes overlapped by 2 cm and fought the same way. Fix (`js/citykit.js` iconBoard): each icon one-sided, SIGN_GAP 4 cm clear of the board, with a polygon offset; stripes edge to edge.
- **Smaller:** `makeShopFront` built at SHOP_SCALE .8 (post 5.4 -> 4.3 m); `poi.js` dress moves it in by the same factor so the canopy stays over the keeper. Only the priests (temple door / village shrine) still wear it.
- **Shop row:** `poi.js` planShopRow: every town and village keeps its weaponsmith, armourer, trader, alchemist (+ artificer online) side by side in one row of booths on its square, always in that order left to right, across the square from the waystone where it fits (27/36; else the other side or a turn of the village square), on a walled town's agora the line of stalls along the main road; a street crossing the line leaves a gap. Planned after the rest of the town: every building, temple, terrace, citadel and the folk list are identical to master; only loose market dressing on those spots (stalls, awnings, goods, carts) makes way, a stall kept per merchant. Online, Elaia/Delphi/Mytilene have no room for a fifth booth: the artificer keeps her old place there. Maps/minimap marks follow (tradeSpots); their text and the town-arrival note say "shop row on the square".
- **Booth look** (`citykit.js` makeShopBooth, kit `shopBooth`): awning in the trade's colours, counter, the trade's fixed icon board over the front (no more swinging), pennant in its map colour; wares per trade (weaponsmith: blade/spear rack, glowing brazier, anvil, barrel of spears; armourer: shields, helmet, armour stand, big shield; trader: rug, scales, crates, sacks, gold-banded strongbox; alchemist: bottle shelves, amphorae, green cauldron; artificer: tools, crystals, workbench, grindstone). Bakes into the town's merged meshes (5 draws as a lone prop), colliders on posts, counter, rack and wares.
- **Tests:** NEW `tests/shops95.mjs` 26/26 (row shape/order/side, seats and map marks, planner reach from the waystone to every booth in 16 towns, keepers in their booths, scale, icon depth gap and polygon offset, per-trade looks, draws, online). `city_terraces` 60/60 (shop-front check updated to the 80% size and the booths), `city_grand_terraces` 87/87, `city_exits campaign` 14/14, `npc_overlap` (5 towns, campaign+online) 12/12, `mapicons` 50/1 (the same online icon overlap fails on master).

## 2026-11-11 — BETA ONLINE server security audit + hardening (branch `logic92`)
- **Roy (11.11):** "I want the game as protected as possible, both in the logic of how things work and physically." Server/logic side (the launcher scan is hercules91's).
- **Audit:** NEW `Documentation/SECURITY_AUDIT.md` (findings by severity, fixed / not fixed and why, dashboard settings Roy must change: leaked-password protection, Auth rate limits/CAPTCHA, GitHub branch protection + secret scanning + 2FA).
- **Fix:** NEW migration `20261211130000_security_hardening.sql` (setup.sql regenerated; standalone copy `upload-next-sql/logic92.sql`): anon keeps only the 12 signed-out functions (forum writers etc. revoked; authenticated loses nothing); dungeon satchel grants (incl. drachmas) claimable only by their own character (GM /drops as before); the save check's item/kit allowance is also a per-character bucket (alert only, single-save rule unchanged); `login_email` 30 failures per address / 15 min; anonymous bug reports limited per address and to 2/3 of the hourly cap; `cave_kills_add` and `rt_nudge` rate-limited (same answers); client address from `cf-connecting-ip` first (`private.req_ip`, used by `ac_ip_hash`). No RPC signature or client change. `tests/sql/pg.mjs` gains opt-in `supabaseGrants` (Supabase's default grants).
- **Tests:** NEW `tests/security_sql.mjs` 28/28. Re-run: anticheat sql/notice/vac 118+ passed (1 pre-existing migration-order check), account_sql 57/57, cave_cycles_sql 8/8, forum_sql 83/83, bank_invite 34/34, dungeons 86/86, dungeons23 32/32, dungeons_deep 25/25, roles 64/64, skillsv2 42/42, who_jobs 7/7, startisle 16/16 + early 20/20, jobs_strpoints 18/18, server_checks sql 34/34; trade_sql 105/5, hercules_sql 21/1, cross_job_sql 18/1 fail the same on master (stale migration-order lists / jobKit). `db.test.mjs` not run (no docker daemon).
## 2026-11-11 — HERCULES third-party program check (branch `hercules91`)
- **Roy (11.11):** "add those checks to HERCULES ... as protected as possible, both logically and physically (third-party program checks)". Client/launcher side only (server logic audit: `logic92`).
- **Change:** new `launcher/app/lib/scan.js` (main process, user mode): running programs (Windows: one long-lived PowerShell helper, Win32_Process + version info cached per path, visible window titles/classes, DLLs in the launcher's own processes, running drivers, CheckRemoteDebuggerPresent; macOS `ps`; Linux `/proc`) matched against the signed list `hercules/hercules-signatures.json` (new package file, signed via hercules.json + the release manifest; HERCULES 1.0.0 -> 1.1.0). Plus the launcher's own debug state (inspector, `--remote-debugging-port`, ELECTRON_RUN_AS_NODE, NODE_OPTIONS, devtools). ONLINE only: refused before start while a `block` tool runs (he/en/es message naming it); every 45 s while online, a warning over the game and the online window closed if it still runs 60 s later. CAMPAIGN untouched. Only the matched signature id is reported (`public.hercules_scan_report`, migration `20261211120000_hercules_scan.sql`; low client flag, never a ban). The game's soShell bridge refuses the attestation, handshake and session when the integrity chain broke under a running game (or devtools opened online in a strict run). Terms §3 and Privacy §1 (he/en/es) and the HERCULES explainer say what is checked and sent (Terms version not bumped: Roy's call). Launcher 1.7.4 -> 1.7.5.
- **Verification:** `node --test launcher/test/scan.test.mjs` 14/14; hercules 13/13, install 25/25, account 26/26, minsize 3/3, selfupdate, winshape, stickykeys, music pass; manifest 1 known fail. `tests/hercules_scan_sql.mjs` 21/21. Windows PowerShell helper and Electron e2e not run here (no Windows, no Electron).

## 2026-11-11 — Combat overhaul phases 2-8: swept contact, visual hit-stop, reactions, level-70 grips, pairs retired (branch `combat93`)
- **Roy (11.11):** "Do exactly what is written in the MD" (SerpentsOath_Weapon_Combat_Animation_Overhaul.md), after `combat81`'s audit + body layer.
- **Change:** NEW `js/combatcore.js` (swept arc / thrust / fan / bash contact between frames, per-event windows, hit ledger, grid broadphase, visual stop numbers) and `js/impact.js` (spec 8.2 knockback by family x mass, anti-stunlock, poise). `main.js g.combatSweep` replaces the timed cone for her melee (walls block, whiffs counted, one damage event per blade); hit-stop is a pose freeze (`visHold`) and its old time a fixed pad after the finisher (`catalog.js comboPad`: combo length / DPS / blow sizes unchanged). Arrows sweep their path; online hits carry an event id the runner dedups (`authority.js`). Level 70 (character level): a second one-handed sword / axe (warrior) or dagger (rogue, style `dagger2`) in the off hand (`gear.shield`), 2H + shield from 70 (was 100, texts updated), arcs x .85. Pairs retired: never rolled / sold / crafted / given; an owned pair becomes two halves (same set, level, grade) on load / receipt; GM Twin Blades of Light exempt. Eight dagger archetype items (online rogue, solo, at the outfitter) with `geometryArchetype` data and models.
- **Server:** `server/supabase/migrations/20261203120000_combat93_grips.sql` (copy: `upload-next-sql/combat93.sql`): bases table, pair -> half, hero split, off-hand rule, trigger on characters, one-time migration of worlds / bank / open trades. Idempotent.
- **Tests:** NEW `combat93_core` ALL PASS, `combat93` (browser), `combat93_sql` 28/0, `combat93_bases` (writes the SQL VALUES + vectors). `motion` 26/0, `bodyswing81` 30/0, `attack_speed` 17/0 (no world-slow emulation any more), `knockback` 82/0, `walkatk` 59/0, `swing73` pure 12/0; tests updated to the MD: `swing73` (plain sword push in 8.2's range), `items_test` (2H + shield refused at 69; a pair becomes halves). Final results of the last runs: see the branch report.
- **Not done / partial:** server-side combat authority (none exists); stamina costs for 2H + shield; archetype attack clips; class parameter module, turn limits, sockets / IK, running / strafe attacks (MD phases 3-4). Docs: `COMBAT_IMPLEMENTATION_NOTES.md` section 3-4, `WEAPON_BALANCE_TABLE.md` section 4, `COMBAT_AUDIT.md` 6.1.
## 2026-11-11 — Release version label v1.111126 (branch `ver90`)
- **Roy (11.11):** "call the version you are releasing now v1.111126 (1, a dot, the version's date 11.11.26)".
- **Change:** `js/update.js` new `BUILD_VERSION = '1.111126'` (the label players see); `BUILD_ROUND` stays 46 (update checks, serial, bug reports' `r46`, HERCULES `requires.gameRound`). `launcher/build/make-release.sh` reads it: TAG defaults to `v<BUILD_VERSION>` (else `v<round>` as before) and passes `--version` to `release.mjs pack` (manifest `game.version`). Launcher (`app/main.js` model install/remote carry `version`; `app/ui/launcher.js` instV/remV) shows the version label everywhere it showed the round (installed line, UPDATE/DOWNLOAD sub-line, status lines, "Play version", facts), falling back to the round for old markers/manifests; update decisions stay by serial. In-game: the site notice reads an optional `version` from version.json (fallback: round); the bug report window says "The game version (v1.111126 · r46)" (stored build still `r46`). Launcher 1.7.3 -> 1.7.4.
- **Tests:** launcher unit tests; release.mjs pack/finalize/verify on a temp dir with a throwaway key (manifest game {round 46, version "1.111126", tag "v1.111126"}, asset URLs under /download/v1.111126/); launcher page rendered with old/new models (en/he); update notice + bug report text checked in Chromium.
## 2026-11-11 — Camera lifted clear of mountains beside her (branch `peek89`)
- **Roy (11.11):** "there are various times when you stand right next to a mountain and then see the water through it. 1. limit geography height, or 2. zoom out when standing close." Option 2 (mountain shapes unchanged).
- **Cause:** the fixed follow camera (~29 m out, pitch .98: ~24 m up, ~16 m back) stood inside a slope rising on its side of her, or had the slope inside its 4 m near plane; the cut-away ground showed the far sea under the world (farland.js is not drawn under a chunk). A ridge between them hid her. Not see-through (seethru.js skips terrain) and not LOD holes (chunks have no LOD).
- **Change:** NEW `js/camterrain.js` (pure): the smallest lift s (distance x (1 + .55 s), pitch + .42 s) that keeps the camera 2.5 m above the ground, the ground out of the near plane and her chest in sight; eased in fast, held .6 s, eased back to the player's zoom. `js/main.js` camOffset uses it (follow camera, both styles; not in the realms, at a grave or in talk shots); s = 0 on open ground, so the camera there is exactly as before. `docs/camera_hades.md` row added.
- **Tests:** NEW `tests/cam_terrain89.mjs` (pure, a whole-map sweep in node: 229 of 240,621 walkable points blocked before, 32 with the camera inside the ground, all cleared at lift <= .65, none left for option 1; then the game: the hero walked into the worst mountain edges, every frame checked).
## 2026-11-11 — Grand terraces in every city: higher levels, wide winding stairs (branch `terraces88`)
- **Roy (11.11, reminder of city53):** "In all the cities (not the small ones) make levels (terraces). I don't mind them being higher, with beautiful stairs, so you can climb where you need if you want, even if it's just for beauty."
- **Change:** NEW `js/citykit.js` grandGeo / makeGrandTerrace (kit `grandTerrace`): levels 2.4 m apart (six .4 m treads), 5.2 m flights that wind round it (front, left side, right side, back) so it climbs high on a town's room; stepped stringers under sloped balustrades, urns on the newels, a balustrade round every level (colliders on its line), cypresses, a colonnade + brazier on the crown; marble (Athens, Elaia, Corinth, Delphi, Rhodes, Pella), limestone (Thebes, Larisa, Sparta), limestone with red columns (Knossos). One merged prop: 3 meshes like the garden terrace, ~5-6k triangles. `js/poi.js` planGrandTerrace (after the citadel, own random stream: nothing planned before it moves; 16 m from gates, 8 m from canals/bridges, 4 m from roads, off squares and lots), grandDecks (walkable levels + step decks), layTerraces (garden terrace decks laid after it).
- **Where:** a new site in Athens, Elaia, Rhodes, Pella (3 levels, 7.2 m) and Delphi (2 levels, 4.8 m: the only room inside its walls). Thebes, Sparta, Corinth, Larisa and Knossos had no room left, so their first garden terrace (3 x 1.6 = 4.8 m) is raised in place into a 3-level grand one (7.2 m, same site and kept room). Villages (incl. Piraeus/Mytilene) unchanged; the other garden terraces unchanged. Campaign and online identical.
- **Tests:** NEW `tests/city_grand_terraces.mjs` 87/87 (found, climb up+down flight by flight, no pockets on a .7 m grid, no gaps between decks, random walk, townsfolk spots off the footprint and reached from the square, online same). `tests/city_terraces.mjs` 60/60 (count check now accepts a raised terrace; orient includes grandTerrace). `tests/city_exits.mjs campaign` 14/14.
## 2026-11-11 — The last stuck spots in towns: roads into walls and stoas (branch `stuck96`, base 75a2e51)
- **Roy (11.11):** "every place in cities where the character gets stuck" — the 8 layout snags `tests/stuck87.mjs` still listed (5 towns x campaign/online).
- **Found:** Korinthos road #10 crosses the wall 25 m from the gate it shares (crossings within 30 m share one gate), so the way ran on into the curtain wall and a tower; Knossos and Pella: the way down to the harbour gate started on the square, under the agora's stoa, into its back wall; Delphoi ring street fountain: no longer on master (0 hold-ups there since terraces88); Elaia E exit planter: not a block (the walks 1.2 m either side pass, the walk out starting on it passes; only the walk in ended on a point inside the planter).
- **Change:** `js/poi.js` new `endWays` (after the town is planned): a road sharing a gate ends on the lane inside the wall (which leads to that gate), the harbour way starts behind the stoa. Only `S.streets` (the ways walked: the crowd's paths, the test) change; walls, stoa, paving, houses, lots and trees are untouched (lot-by-lot, tree-by-tree diff vs master, campaign + online: only those 3 streets' points differ). `tests/stuck87.mjs`: a gate walk in ends at the near side of a planter/lamp standing on its inner end point.
- **Tests:** `stuck87` 28/0 (was 18/10; Elaia 12, Korinthos 4, Knossos 2, Pella 7 detours left round visible things); `city_exits` campaign 14/0, online 14/0; `city_grand_terraces` 87/0. Sea-way starts reachable from the agora round the stoa (grid search with her colliders): Knossos 48 m, Pella 44 m.
## 2026-11-11 — Stuck spots at town bridges and gates; water gates opened with landings (branch `stuck87`, base e9bfb10)
- **Roy (11.11):** "areas in cities, e.g. near bridges, make the character get stuck ... the openings (gates) that face a river are blocked; integrate it properly, maybe with a bridge; fix it in the graphics and make it passable".
- **Found (NEW `tests/stuck87.mjs`, the hero walked frame by frame through every town's streets, gates, canal bridges and road bridges within 500 m, campaign + online):** 114 hold-ups before. Causes: canal bridge ends 0.5-1.3 m above the quay (a ledge), parapet colliders straight inside the flared mouths (invisible stubs), parapets/hump running over the quay streets (Larisa), water gates in the wall ring grated shut, a field wall built across Piraeus' new W gate road.
- **Change:** `js/props.js` makeStoneBridge: optional water span `pl` (parapets and hump only over the water, flat cobbled ends with sloped shoulders), end aprons down to the bank (`BRIDGE_APRON`, `bridgeApronY`), parapet colliders follow the flare; water gates with `args[2] === 2` open (no grate) with stone landings each side (`GATE_LANDING`). `js/poi.js`: canal bridges pass `pl` and get matching decks + apron decks; ring water gates are opened with a landing deck unless the landing would overlap a bridge (then grated as before: Larisa, Thebai); `planExits` records the exit ways and `planFarmland` drops a field wall lying across one. `js/overworld.js` walkable: a deck seam up to 0.3 m is a curb step.
- **After:** 68 hold-ups, all but 8 detours round visible lamp posts/planters/fountains; the 8 are layout (Korinthos road #10 into the wall/tower, Knossos road #7 and Pella road #11 into a stoa's back wall, Delphoi ring street fountain, one Elaia planter on the gate line, passed 1.2 m to either side). Athenai 2 and Elaia 1 water gates now walkable. Lots vs HEAD: only those gates' args and the bridges' extra `pl` arg differ.
- **Tests:** `stuck87` 18/10 (the 10 = the 8 layout snags x campaign/online); `city_exits` campaign 14/0, online 14/0 (now also walks a landed water gate); `gates80` campaign 37/3 (same 3 as on HEAD without this change); `r33_physics` slope ledge wall water 17/17; `movement_v2` 33/3 (same 3 on HEAD). Pictures: `/mnt/project-files/serpents-oath/stuck87/`.
## 2026-11-11 — Whole-body attack swings, alternating R->L / L->R (branch `combat81`, base 4b726f9)
- **Roy (11.11):** "in attacks the WHOLE body should do the movement, not just the arm; R->L then L->R alternating for faster attackers; smooth" + his spec SerpentsOath_Weapon_Combat_Animation_Overhaul.md.
- **Changed:** `js/models.js` BODY_SWING / BODY_PROF / bodySwing (body coil + follow-through per damage event, sideways weight shift with planted feet, dip/drive, head follow; class profiles per weapon family; `?bodyswing=0` off), pose fields hx/hd (PN 31), sweepDir no longer overwrites the frame's KS; new `js/attackdefs.js` (read-only attack definitions from STYLE); `js/entities.js` bindStyles; `js/online/jobarms.js` dagger moves 0/1 re-keyed as R->L slash / L->R cut (timing unchanged). Docs: COMBAT_AUDIT.md, COMBAT_IMPLEMENTATION_NOTES.md, WEAPON_BALANCE_TABLE.md. No balance, timing, server or SQL change.
- **Fixes found by the tests:** the shoulder-line lead walked arms through their IK seams (now the turn is on the body); the head's added turn is clamped to +-1.5 rad (a 180-degree Euler flip on the polearm sweep); no sweep on overhead blows (great weapon slam, sword charged chop) or the pair's flurry (`BODY_NOSWEEP`).
- **Tests:** NEW `tests/bodyswing81.mjs` rig + shots 30/0; `tests/motion.mjs` 26/0 (as master). In-game pictures mid-swing (R->L, L->R): scratchpad `c81/shots/`.
## 2026-11-11 — Quests: objective marks, no area, any order, bigger progress text (branch `quests85`)
- **Roy (11.11), campaign and online:** 1. the tracker marks what must be done yellow; instead: not started = empty circle, in progress (1 of 3 boars) = the circle turns yellow, done = struck through. 2. no quest areas (the red dashed ring on the map): a boar counts anywhere; no order between objectives. 3. the semi-transparent yellow progress text 1.8 x bigger.
- **Change:** `js/quests.js` onKill no longer checks the step's ground (r + 40 m); `markGoals` gives no grounds (mob marks anywhere); `mapMarkers` no longer carries `area` (so `ui.js` draws no `.marea` ring; its drawing code is untouched). New `countSteps(q)`: the open set plus every kill / collect objective after it; kills count for all of them from the start (ahead counts in `st.x[i]`), `advance` carries the count of the step it enters and the existing `checkGroup` passes a met objective at once. `stepsOf` gives `started` and shows the counts / done of objectives ahead. Non-kill/collect steps (talk, visit, find, chest, use, ext, return) keep their order: they are where-to-go steps. Hunts (spawns near the step's place) and the arrow's `inside` still use `r` (guidance only). Quest data unchanged.
- **UI:** `ui.js` tracker and `questlog.js` steps add class `go` for an objective under way; `style.css` (end): pips are circles, `li.cur` empty, `li.go` gold; `li.ok` unchanged. `#qbanner` text 22 -> 39.6 px (small screens 18 -> 32.4). `questlog.js` banner wrapper follows `countSteps` (an objective ahead shows its count, "done" when met).
- **Server:** no SQL. The server keeps no quest objective counts, areas or step order (only the start isle's boat step index, an ext step, unaffected).
- **Tests:** NEW `tests/quest_anywhere.mjs` 24/24 (campaign + online; screenshots of the tracker's three states and the banner). Updated for the removed area: `mob_marks.mjs` (far boar now marked) 25/25, `map_stable.mjs` (no `area` on the mark) 24/24. `quest_parallel` 26/26, `quest_ui` 67/67. Screenshots: scratchpad `quests85/` (not committed).
## 2026-11-11 — Skills window smaller, only the jobs taken; STATS window 30% smaller with Combat Power and details (branch `panels83`)
- **Roy (11.11):** skills window: "shrink it significantly, keeping the same principle; don't show skills that don't belong to the current job; a job's skills appear after taking that job". STATS: "shrink about 30%; show how strong the character is overall and its stats (speed, power...), plus a section that sums up all the stats and describes the character's state, like MapleStory".
- **Skills (campaign and online):** same layout, controls, keys, double-click cast, BIND and drag to the bar; smaller grid (`js/ui.js` SKG: 84 x 88 cells, was 116 x 108 / 112 x 120), tiles 44 px, card column 236 px; window 760 x 540 (was 1000 x 700) in the campaign, 740 x 560 (was 1220 x 960) online (`style.css` compact block, `online/jobtreeui.js`). Online the tree holds only the job tiers she has taken and, for the mage, her own path (`jobtreeui.js` taken); the "Other professions" tab (r37) is no longer shown (the skills stay hers, locked as before). The campaign keeps all its trees (it has no jobs).
- **STATS (online only, the window exists only online):** 392 px wide (was 560), tighter rows (each stat's long line is its name's hover). New Combat Power box (`js/charsheet.js`, read from the game's own maths: Hero.stats, Hero.W, swingDamage, paceOf/styleRate/hitsPerSec, skillBase, g.statDamage): the number = her expected damage a second (higher of basic blows and the sword-equal skill blow, with power, attack speed and crits); blow and skill damage range (x.92-1.08), attack rate, move speed (m/s), crit chance and multiplier. "Details" opens the sum-up: state (job, level, health and mana now) and every stat's total with its sources (level, weapon, points, gear, set, blessings), caps marked. `rpg.js` exports `statLayerOf` (read-only). Point rows, Confirm / Clear / Recommended / Lethe, preview and keys unchanged.
- **Tests:** NEW `tests/panels83.mjs` 15/15 (online + campaign); `online_skilltree window` 9/9 and `prof staff` 37/37 (assertions updated to the new rule; prof sql part skipped: the shared Postgres was in use); `jobs_stats math game` 58/58; `hotbar_drag campaign` drags from the smaller window to the bar and keys (27 checks seen passing). Pictures (small): scratchpad `panels83/before`, `panels83/after`.
## 2026-11-11 — Combat and streaming CPU pass (branch `perf86`)
- **Roy (11.11):** "the FPS is still not good enough ... no need to load map parts more than ~10 seconds of travel away ... when there's COMBAT the FPS really drops".
- **Profiled first (`tests/perf_bench.mjs`, NEW):** headless (SwiftShader), fixed random seed, scenes world / city / combat / oncombat; loop, update and render-submit ms, per-section updater ms, draw calls, triangles, JS heap allocated per frame, style/layout (CDP), `PROF=1` CPU + allocation profile, `CENSUS=1` draw census (by owner, past-the-fog draws, materials/geometries/programs made per frame). Found: in a fight the monsters' white hit blink drew each blinking rig part by part (`rigbatch.js` rbPause: a satyr ~147 draws instead of ~3), and a windup glint sprite (`bestiary.js` glint, flickers many times a windup) re-merged the whole monster rig at every flicker (~18 GPU buffer uploads each). The open world was already light (92 draws, 1 drawn past the fog).
- **Change:** `js/rigbatch.js` flashOn: when every merged part wears the one blink material, the merged meshes draw in it (pixel-identical; `?norbflash` = old); sync ignores a non-mesh leaf (sprite) shown/hidden/moved (it holds no merged part). NEW `js/reach.js`: 10 s of the local character's measured travel (never under her walk, teleports ignored); `js/chunks.js` keeps a chunk only within max(draw distance, what the camera sees through the haze = fog.far + camera distance, reach) + 16 m (was draw distance + 58 m always; `?noreach` = old); `js/overworld.js` passes seeR; `js/main.js` ticks the reach. Loading, the minimap and world map unchanged.
- **Numbers (combat, 24 monsters, same seed, master vs branch, headless):** draw calls 1621 -> 398 a frame, loop 244 -> 145 ms, render submit 209 -> 116 ms, heap allocated 2.77 -> 1.04 MB a frame, geometries made 2.5 -> 0.8 a frame. 8 blinking monsters: 1426 -> 146 draws. On foot 21 chunks kept instead of 25 (furthest 165 m instead of 212 m).
- **Tests:** NEW `tests/perf_combat.mjs` 9/9 (blink draws and pixels vs old path, glint no re-merge), NEW `tests/perf_reach.mjs` 8/8 (reach, kept chunks, nothing visible dropped, minimap draws).
## 2026-11-11 — Hands out of sight, the palm's angle (branch `hands82`)
- **Roy (11.11):** "sometimes the characters' hands are not visible"; "fix the palm angle a bit, sometimes it looks funny".
- **Not the batch:** a draw-time check of every hand (Val, other heroes, townsfolk) through random weapon swaps / unequip / stow / outfit / hide-show / lazy checks found every hand drawn, merged with its current shape on its bone; batched vs unbatched game frames match (only the fountain's water differs). The rig batch was not dropping hands.
- **Cause 1, the wrist (`hands.js` roll):** the rest / carry / fighting poses aim the weapon by turning the hand bone, often 85-130 degrees about the handle (sword and great axe at rest, the pair of blades, the spear's left hand). The ball hand hid it; the hand with fingers bent its wrist that far, the palm flat out sideways, and folded in behind the forearm, the bracer and the grip's wraps: out of sight, or a broken-looking wrist. Now a gripping hand turns about its handle (the hand bone's z; the weapon and every bone stay exactly as posed) until its wrist meets the forearm; the wrist keeps only its own play (at most ~65 degrees, was up to 130). `rigbatch.js bendOf`: a hand part that is its own anchor (it turns on the hand bone) still bends its wrist with the forearm.
- **Cause 2, the grip size (`hands.js` surfRadius):** grips were sized to the thinnest part through the hand, the bare core of the handle, so the fingers closed inside the leather bands and rings (fingers inside the handle on most catalog weapons; the trident, village spear, a great axe almost wholly). The handle's surface is now found by rays where the fingers close (guards, discs, blades passed through), sized up to 5.2 cm.
- **Palm at rest (`hands.js` REST_TURN):** the relaxed hand turned 22 degrees about the forearm (palm toward the thigh and a little back, the back of the hand showing forward-out), the wrist laid to it. Attack motion untouched (no bone or timing changed).
- **Verification:** NEW `tests/hands82.mjs` 6/6 (presence through random states for 6 rigs, fingers outside the handle on 101 grips, rest palm, wrist bend); on the previous code it fails grip (most weapons), rest palm and wrist bend (94-126 degrees). `tests/hands.mjs` 147/147 (its batched-wrist check now finds the hand's record wherever its anchor is), `tests/body76.mjs` 31/31. Draw calls unchanged (Val + sword 6 = 6), 3-5 more skeleton bones per armed hero.
## 2026-11-11 — Jobs: no stat requirement, STR only to level 10, the masters in houses, clearer master quests (branch `jobs84`)
- **Roy (11.11):** (1) no stat requirements for job advancement; (2) until level 10 the stats auto-raise only STR, taking a job resets every stat (spent as before), the server is the authority and existing characters migrate safely; (3) each master inside an impressive house in their village, its interior its own map with only the master, out of the door back in front of it, the old separate master spot gone; (4) every master quest clear and achievable (where, how many, nothing outrunning the class; advanced jobs much more effort).
- **(1)-(2):** `js/online/balance.js` ADVANCE_PRIMARY all 0, `joblessStrAdd`; `jobsdev.js` (dev stand-in) and `stats.js` follow the server. SQL `server/supabase/migrations/20261202184000_jobs_no_stat_req.sql`: `private.tier_primary` 0, `private.jobless_str` + trigger `characters_jobless_str` (jobless level change: the points of levels 2-10 into STR, only adds), a one-time idempotent pass on existing jobless characters (<= 10: STR only, same number of points; > 10: unspent points up to 72 into STR; characters with a job untouched). The first job already resets the page (`job_advance`, unchanged). `setup.sql` regenerated. Job dialogue no longer names a stat when none is needed.
- **(3):** NEW `js/online/masterhouse.js` (the house outside: two storeys, porch, door, roofs, per-job colours and touches, a body collider; the hall inside: columns, dais, braziers, the master alone). `masterarea.js` builds the house's hall in place of the outdoor master maps (realm `masterhouse:<hall>`; the duel's floor is the hall's); `mastervil.js` places the house (`C.house`) where the round-4 gate stood or the nearest clear spot (warrior beside the west stoa, archer on the yard's west side, rogue on the rim by the way in), level ground and no trees under it; villagers say "in the great house with the red/green/dark roof". `interiors.js` exports FlameSet/glowPools/brazier. The mage keeps Hecate's temple (already an enterable building with its own interior).
- **(4):** quest texts name the place (deer in the meadow beside Artemis' Grove, bears round Olympia, ...); the archer's deer step keeps a herd of 4 just outside the grove while it is open, slower than her (run 4.6 m/s); counts raised for the advanced tiers (war 3: 30->40, war 4: 40->60, arc 3: 25->40, arc 4: 40->60, mag 3: 25->40 each path, rog 5: 30->60).
- **Tests:** NEW `tests/master_houses.mjs` 21/21 (houses, door label, own map, only the master inside, duel floor, back out, deer herd, jobless STR; SHOTS=1 pictures); NEW `tests/jobs_strpoints_sql.mjs` 18/18 (migration pass, trigger, Lethe, first job reset, SQL vs balance.js); `mastervil_live` 25/25; `village_perf` (warrior, archer, rogue) all within budget; `quest_prereqs` 3049/0; `jobs_places sql` 21/0 (its auto_allocate expectation now STR 72); `jobs_core` 30/0; `server_checks` 42/0. Not run: the long per-job game suites (`jobs_warrior/archer/rogue/mage`, `masterboss`).

## 2026-11-10 — Walled towns: a way out on every side (branch `gates80`)
- **Roy (10.11):** "in all the cities you can exit from every direction; add more exits so it's convenient".
- **Change (`js/poi.js` planExits):** after a walled town is fully planned, each side (N/E/S/W quarter round the square) with no way out gets a city gatehouse (the road gates' `cityGate`) cut into one of its curtain-wall stretches (the stretch's wall replaced by the gate + short walls to its towers, a paved passage, wild scatter kept off the way out); Athens gets two per side, and any town one where two exits stand >110 degrees apart. Only where the way is clear from the lane inside to 26 m out (dry, gentle, no lot/tree/canal/story site); the new gates stay out of the planning grid, `S.gates` (guards) and the world's reservations, so nothing else moves. New: Athens N +2, Elaia N/S/SE +3, Rhodes E/S +2, Pella S +1, Piraeus W +1 (9 gates). Delphi N: no clear way (it still has an exit at its NW corner). Campaign and online share the map; the server never sees positions/walls, so no SQL.
- **Tests:** NEW `tests/gates80.mjs` (grid search with the click-to-move probe, walked with `Player.moveBy`, master vs branch, nothing-else-moved check) 40/40 campaign, 40/40 online; `city_exits` 28/28, `chunk_worker` 45/45; `city_terraces` 74/75 and `city_levels` (crash in startisle MasterBoss) fail the same on master. Pictures: `/mnt/project-files/serpents-oath/city-exits/`.

## 2026-11-10 — See-through: the masters' sanctuary no longer fades whole; tall trees fade instead of a round window (branch `fade77`)
- **Roy (10.11):** (1) "in the MASTERS' area everything suddenly turns transparent, for no reason"; (2) "in the big trees it makes a circle you see the character through, instead of making the tree transparent like the other things".
- **Cause (1):** the Sanctuary of the Four Paths (`online/startisle/build.js`) is baked into one mesh per material, each ~26 m across, all under one prop node whose meshes' centres all sit in the middle, so `seethru.js` took it for one prop: any ray that clipped any column / step / altar faded the whole sanctuary, floors included (repro: 1170 faded meshes on a 76-spot walk, 1134 with no line of sight through them).
- **Fix (`js/seethru.js`):** a prop node is "wide" by its meshes' bounds (not centres), so the sanctuary fades mesh by mesh (floors are never the thing in the way, so never fade); a mesh of a wide node over 6 m in radius fades only round the line of sight (twin define `ST_FRAG`: per-fragment weight by distance to the lines camera -> her, in front of her, not below her feet). Ordinary props (houses, temples) unchanged.
- **Fix (2) (`js/chunks.js` TALL_SEE, `seethru.js okMat`):** the tall trees' round screen window is gone (only the clip of a crown within 11 m of the lens stays); tall trees are instanced see-through occluders like the other trees (the whole tree fades to ~30%).
- **Tests:** NEW `tests/fade77.mjs` 10/10 (before: walk 5 fails; no unjustified / floor / huge fades, local fade leaves the picture far from her unchanged, a real box occluder still fades, a tall tree covers her with see-through off and fades whole with it on); `see_through` 24/24.


## 2026-11-10 — Prote: one way across the island, never back; the island 20% smaller (branch `route79`, from master `f70677a`)
- **Roy (10.11):** the first island's quests make no sense location-wise, NPCs send you back and forth; start at one edge and progress comfortably to the other side, never go back. Then: make it smaller, at least 20%.
- **Before (measured in the game, `tests/route79.mjs` MEASURE=1 on master):** spawn + Kleon west of the middle, the Circle in the middle, Phaedra at Skala on the south shore, crows/geese in the eastern meadows (back to Skala 249 m), billies on the northern ridge, Lykon *by the Circle*, boars in the eastern meadows, Old Tusk and the fire at the ruins on the eastern headland (back to Lykon 296 m and 354 m), then the boat back at Skala's pier (223 m south-west). Walk **2943 m**, of it **928 m** going back to a giver; land levels by distance from the village in any direction, so nets / crows / billies / boars were all level 3.
- **After (west -> east):** village + spawn on the west edge -> Kleon -> the Circle (east of the south-west hill) -> Phaedra at Skala (south shore) -> nets round Skala -> crows/geese in the meadows just east of Skala -> billies on the ridge north of the road -> the boars' road -> Lykon at its end, 40 m before his old tower -> Old Tusk and the fire at the ruins (eastern headland) -> Nausithous' boat at a new landing just past the ruins (the exit). Every new place lies further east; ways back are only the quest hand-ins (55 m to Phaedra, 8 / 0 / 38 m to Lykon). Walk **1051 m**, back to a giver **101 m**. Land level now rises along the way (`startisle.js isleLevelAt`: progress along village -> ruins, LV_STEP 112): nets 2, crows 3, billies 4, boars 5, Old Tusk 6. Island dry land 0.492 -> 0.317 km² (-36%; 844x788 -> 680x624 m): `terrain.js BLOBS.prote` radius x0.8, centre unchanged. Pictures: `/mnt/project-files/serpents-oath/startisle-route/route-before.png`, `route-after.png`.
- **Changed:** `js/startisle.js` (SITES moved; new sites `road`, `lykon`, `landing`; `ROUTE`, `progressAt`, `isleLevelAt` by progress; `pierOf(key)` + `boatPier()`; roads along the way), `js/terrain.js` (prote radius), `online/startisle/index.js` (Lykon at his site facing the road; boatman and boat at the landing; a character saved where the land no longer reaches is woken at the nearest haven on load), `build.js` (the boat gets its own pier at the landing; Skala keeps its pier and fishing boats), `voyage.js` (sails from the landing), `content.js` (hunt grounds: nets r190->110, crows/geese r170->125, billies r170->120, boars `east` r260 -> `road` r100; Old Tusk unchanged), `guide.js` (boars' area named "the road to the old tower"). Quests, rewards, NPCs and their order unchanged. **Text** (he/en/es) changed only where it named the old places: Lykon "by the Circle of the Masters" -> "on the road to the old tower" (Phaedra's line, the billies' step); the boat "Skala's pier" -> "the landing below the old tower" (letter offer and boat step, Lykon's two letter lines and his after-line, Phaedra's after-line, the guide's boat tip and advice). The early paid boat (Roy 07.11) is now also at the landing.
- **Server:** no SQL. The server knows only the island's centre and r 800 (`start_isle` config, unchanged and still covering it), Elaia's quay and the letter quest's boat step index 2 (unchanged); new characters' start is chosen by the page. Characters mid-quest: every arrow follows the people's live places (the quest data is code, saves hold only step indexes).
- **Verification:** NEW `tests/route79.mjs` 21/21 (whole chain in order in the online dev game; monotonic progress; short hand-ins; levels; dry legs without cliffs; walk / returns / island size vs master; people and the fire on dry land outside buildings). `tests/startisle_flow.mjs` (boars' kills at the `road` site) 44/44, `startisle_guide.mjs` (its letter/boat text checks now look for the landing) 16/16, `startisle_spawns` 9/9, `startisle_isle2` 21/21, `startisle_fire` 6/6, `startisle_existing` 12/12, `questmarks` 41/41, `voyage_arrive` 6/6, `map_stable online` 12/12, `quest_prereqs` 3049/0; `make-setup.mjs --check` up to date.

## 2026-11-10 — No square flashing at the cursor on skill spam; the hero faces the mouse (branch `aim78`, from master `f70677a`)
- **Roy (10.11):** 1. spamming Q (and other skills) shows an unclear square on the floor. 2. wherever the mouse is, the character should look there.
- **1, cause:** the aim mark (`mouseaim.js createAimMark`, a 1.1 m corner-bracket quad at the cursor) turned on the moment any skill key went down, but a skill casts on the press, so each tap only flashed the blurry square after the cast (every skill, every job). No other skill FX was found leaving a plane (scene scan). **Fix:** a skill key now shows the mark only once held `MARK_HOLD` (0.3 s); taps / spam never do. The mark itself, the bow / staff mark and the Aim mark setting are unchanged.
- **2:** Mouse and keyboard only (`main.js ctl.look`: the cursor's ground point while it is over the game canvas, not a window / HUD): standing she turns to the cursor (`entities.js` Player, smooth ~0.13 s); a blow and an aimed skill already snapped to the cursor (unchanged), walking she faces the walk (unchanged); the Kneeling Shot already turned to the cursor. Controller, Keyboard only and touch: unchanged. Online: facing goes out in `ry` (realtime.js sends on a 0.05 rad change), so others see it.
- **Verification:** NEW `tests/aim78.mjs` (spam Q x8 with whirl / quake / fireball campaign and pierce / bluearc online: no mark, no untextured plane, no mark pixels; old code fails 8/12 of these; hold still shows it; facing 4 directions, smooth, HUD ignored, Keyboard only ignored, walk faces walk, click while walking snaps to cursor). `tests/mouse_aim.mjs`: mark check holds the key past MARK_HOLD, window check resets facing before the cast; 26/1 = master (pre-existing "scheme keyboard: nearest foe" fail). nomouse67 10/0, kneel65 32/0, combat57 70/0, attack_rate 26/0, skills_cd 25/1 (known dash power fail).

## 2026-11-10 — Weapon off / bare hands, the bare body, a weapon left in the air (branch `body76`)
- **Roy (10.11):** (1) "sometimes the character has no hand"; (2) the starter weapon must come off into the satchel and be droppable, leaving her bare-handed, and the bare-handed blow must work; (3) with nothing in the body slot the hero shows bare skin with a simple linen loincloth (and a breast band on a woman), not the black dress; (4) "I equipped another weapon and the one I had stayed floating in the air forever".
- **Weapon off:** `weapons.js` FISTS (`fistsWeapon()`: 60% of the village blade, reach 1.8); `rpg.js` Hero.unarm / `fists` (saved as weapon 'fists', bare: no free spear back); `entities.js` Player.unequip; the paper doll's main slot (double-click / Delete / drag) calls `onUnequip` (`main.js`, `ui.js`); `dispose.js`: a starter weapon (village spear / blade / axe) out of the hand may be dropped, still never sold; online `avatars.js`, `inspect.js`, `heroes.js`, `jobs.js` take FISTS. `hands.js`: a bare-handed blow closes the hands into fists. `models.js carryV`: no crash when the weapon goes mid-carry. No server change needed (no SQL): nothing server-side requires a weapon.
- **Bare body:** `models.js setDress(r, 'bare')` + `bareKit/bareBody`: chest, shoulder caps, shins, feet in the skin's material, the hip block in linen, a linen front/back loincloth panel, a linen strophion on a woman; an empty body slot is 'bare' in `entities.js` and `online/heroes.js` (also heroOf for a save with its body slot emptied, and the inspect window via the presence's dress). The battle dress as an item, and under a cuirass, is unchanged. Note: an old campaign save with an empty body slot now shows the bare body instead of the black dress.
- **Weapon in the air:** `rigbatch.js` only noticed parts added/removed by child counts; swapping a weapon for one held the same way kept the count, so the batch kept the old weapon (merged, or as its own frozen bone) and never watched the new one. A node's parent is now part of its snapshot; a change re-merges the rig.
- **Hand:** not reproduced (every weapon style, unequip, blows, stow, gear on/off, batched vs not, NaN/empty geometry: hands always present). The weapon-swap staleness above is the only batch defect found near the hands.
- **Verification:** NEW `tests/body76.mjs` (campaign + online dev: 31/31). `hands` 147/147, `inv_use` 54/54, `item_dispose` 14/14 (dispose rule kept consistent with the worn rule), `r33_inv` 74/74 (its "double-click keeps a weapon" check now expects the weapon to come off, as Roy asked).

## 2026-11-10 — The big map's water meets the sea around it without a seam (branch `seam75`, from master `6ea1319`)
- **Roy (10.11):** zoomed out on the big map, the water around it and the map's own water don't connect; you can see they are separate.
- **Cause:** the world map's surround (`mapsurround.js`, round 10.11 bug C) drew its wave lines, flecks and streaks at full strength right at the map's edge (the map's open sea is plain there), pushed a shallow border cell's colour straight out as a stripe cut square at the edge, and had none of the map's per-pixel grain: a visible diamond round the map. (The 3D game's far sea plane is not reachable at the camera's max zoom: fog ends ~100 m out, inside the streamed chunks; `water.js` is unchanged.)
- **Fix:** the surround's sea edge colour is the border's sea colour averaged along the side (slowly widening, fading to the sea's average in ~64 map px); lines / flecks / streaks fade in over 0.3 map widths; the map's own 16 px grain tile (exact, aligned to the map's pixels) is laid over the surround (`ui.js` `.msgrain` div, `style.css`), the surround painted 4.5 % brighter to make up for it. The map picture itself, its pan / zoom limits and markers are unchanged.
- **Verification:** NEW `tests/seam75.mjs` (screenshot along all four edges, branch vs master): colour step 5.5 -> 1.1 (fit) and 6.7 -> 2.4 (max out), grain step 2.6 -> 0.2 / 0.3, within plain map sea's own. Pictures `/mnt/project-files/serpents-oath/water-seam/before.png`, `after.png`. `map_surround.mjs` (10/10), `map_stable.mjs` (24/24), `map_coords.mjs` (7/7) pass.

## 2026-11-10 — No moon on screen; stars only aboard the big ship at night (branch `sky74`, from master `0f31413`)
- **Roy (10.11):** the visible moon (round 58/59) is wrong: he meant atmosphere and lighting, not a moon on the screen; the stars should not show in the normal view either, only on the big ship when sailing at night.
- **Moon:** no disc and no halo anywhere (`skydome.js` dome shader, `nightsky.js` screen layer), campaign and online. Kept: all round-58 night lighting (moonlight colour / strength / direction, blue bounce, fog, day 2x / night 0.5x clock), the clouds lit on the moon's side, the moon's glitter path on the sea. `uMoonK` is still computed (nothing draws a disc from it).
- **Stars:** `sky.js starK` (0..1, eased ~1.5/s) multiplies `uStarK`; it goes to 1 only while the sky's override says `stars: 1`, which only the ferry crossing's realm sky sets (`ferry.js`). So the star layer over the game camera, the dome's stars (bow look-out) and the sea's star glints show only on the crossing's deck at night (not in the cabin, the Kraken's storm, or by day), fading in on boarding and out on making port.
- **Verification:** NEW `tests/sky74.mjs` (branch vs master: lights identical at 0/3/5.4/12/19.6 h, land night no stars / no disc, ship night stars / no disc, fades, shots). `night58_cycle.mjs` updated (stars 0 on land, full with starK=1). `stars59_nightsky.mjs` retired (it asserted the land star layer and the moving moon).
## 2026-11-10 — Weapon swing feel, more knockback, dramatic monster deaths (branch `swing73`)
- **Roy (10.11):** weapon movement should answer clicks like MapleStory / MU Online and be "a bit longer"; monsters need more KNOCKBACK; monster deaths more dramatic.
- **Clicks (`combatfeel.js SWING`, `entities.js`):** measured on master: the swing already starts and the tip moves in the first game frame after the press (spear thrust: 3 frames); the real gap was the buffer: a click in the finisher's last frames or early in its pause (.47 s) was dropped (buffer .35 s). Now a click is kept until the next blow may start (move end + finisher pause, or what is left of the pause) + .4 s. Cadence unchanged (chainAt, pauses, BASIC_SLOW 1.15 untouched); campaign hold-to-charge unchanged.
- **Longer swing (`models.js SWING_SHAPE`, `fx.js TRAIL_LEN`):** one-hit melee moves: a time warp before the hit (leaves the ready pose faster, hangs at the top of the wind-up, snaps into the hit; the hit frame is the same frame), and a follow-through sweep (shoulder line runs on .38 rad x family share, the body .45 of it, eased back in the recovery). Many-hit moves (pair's cross / flurry), the polearm spin, bows (Kneeling Shot and draw untouched) and horseback: unchanged. Trail: last .14 s of the blade path (was .1), lives .28 s (was .2). Swing durations / hit times unchanged.
- **Knockback (`knockback.js`, `entities.js kbHit / kbApply`, `combatfeel.js RECOIL`):** NEW `NUDGE`: a plain blow below the threshold slides the monster (small .5 / humanoid .38 / heavy .16 m x rank, x knock) with a .14 s stagger out of a chase; never a skill / tick / kill / boss / flyer / turret / busy body / online copy (the runner decides from the forwarded flags; positions sync as before). Threshold knockback x1.3 (.55-1.6 m; bodies .8 / 1.05 / .55). Visual recoil .09/.17/.24 -> .14/.2/.26 m.
- **Death (`corpse.js LAUNCH`, `Enemy.damage` keeps `_kill`):** the killing blow flashes (pooled impact sprite + 8 sparks), throws the body back along the blow (1.5 m x size factor sizeRef 1.9 / height, clamped .3-1.2; heavy / finisher / crit x1.35; bosses / giants x.3; stone / ooze / serpent / plant less, spirit none) and up .6 m in an arc with a turn, lands with dust + sparks and the old bounce, lies a beat longer (whole death x1.2), then the old crumble. 4 collision probes once per death cut the flight at walls. Reduced motion: unchanged short fade. No new objects, no network.
- **Tests:** NEW `tests/swing73.mjs` (pure 12/12, campaign 10/10 on the last run; online run before the last two test fixes: swing / buffer / latency / turn checks pass, its knock and death checks failed on test bugs fixed since, not re-run). Measured master -> branch (sword): press -> swing start and tip motion 1 game frame both (spear thrust 3 frames, both); swing .817 s, hit .267 s unchanged; tip arc 345 -> 363 deg (great axe 456 -> 479, dory 61 -> 74); max bone turn a frame 61 -> 53 deg; finisher-end / pause clicks lost -> kept; plain blow slide 0 -> .39 m (spear .2); death throw 1.3 m back, .63 m up. `tests/knockback.mjs` updated for the nudge (not run). Regressions: combat57 70/0, kneel65 32/0, mobs64 56/0, motion 26/0.


## Mana per level about +25% (mana72, Roy 10.11)
js/vitals.js: MP per level neutral 8->10, warrior 8->10, rogue 11->14, archer 12->15, mage 24->30 (flat mana draughts grow with meanMp). Level 1 stays 50 MP (server start pools unchanged). tests/vitals.mjs baseline updated; vitals 83/0, potions 71/0.

## 2026-11-10 — Nothing glows while dragging (branch `dragglow68`)
- **Roy (10.11):** dragging anything onto the keyboard view / the skill bar lit everything up yellow; the same in the satchel. Nothing should ever glow while dragging.
- **What glowed:** (1) every valid target got a gold dashed ring (`.dropok`: bar slots, keyboard keys, the keys tray, skill loadout slots, worn slots, her figure, the bag pane, the trade window's own side) and the others were dimmed (`.dropno-soft`); (2) the target under the pointer a solid gold ring + brightness (`.dropover`) or red ring (`.dropno`); (3) the ordinary `:hover` looks of whatever the pointer passed (bag cells' and worn slots' gold ring + glow, the bar icons' brightness, the keys' lighter face, the loadout slots' glow).
- **Fix:** `js/dragdrop.js` and the satchel engine (`js/ui.js` dndMove) no longer set any of those classes on targets (only the toss ghost keeps its own label); their rules are gone from `style.css` and `js/online/trade.css`; while a drag is on, the pointer is captured by the page root (`DND.hoverOff/hoverOn`, also the trade window's drag-out), so nothing under it takes a `:hover` look. Targets are still found by `elementFromPoint`; drops, refusals (shake + tip), Escape and the ghost are unchanged. Window moves (title-bar drag) and the keyboard's click-to-pick mode are not touched.
- **Verification:** new `tests/dragglow68.mjs` (campaign 36/36, online 20/20: computed box-shadow / outline / filter / animation / opacity / background of every slot, key, cell, worn slot unchanged during the drag, and the drop lands); `tests/hotbar_drag.mjs` check "target is lit" turned into "no target is lit".
## Launcher: steps aside for the HERCULES splash (minimize71, Roy 10.11)
After the launch gate passes, the launcher minimizes before the HERCULES splash, so only the splash and then the game show. It is restored if the game fails to open or load, and (as before) when the game window closes. launcher/app/main.js.
## 2026-11-10 — Launcher setup: a see-through splash instead of the wizard window (branch `splash69`)
- **Roy (10.11, approved mockup without its dark background):** running `SerpentsOath-Setup.exe` shows only the logotype floating on the desktop, a gold loading bar (~400 x 10 px, bronze border, #f6dc8a -> #c99a3a -> #9a6f22, bright leading edge) and a small English status line ("Installing... NN%", then "Ready! Opening the launcher..."); no frame, no buttons; then the launcher opens and the splash closes.
- **How:** new NSIS plugin `SplashWin` (C, mingw; `launcher/build/installer/splash/`: `splashwin.c` window, `render.c` drawing, `gen-assets.py` bakes the logo + Rubik Medium glyphs, `build-plugin.sh`; the DLL is committed in `installer/plugins/amd64-unicode/` so a release build needs no compiler). Per-pixel alpha (layered window + UpdateLayeredWindow), own thread, follows the hidden install page's progress bar (plus a slow creep while one big file unpacks, paused during a question), centred on the mouse's monitor, DPI-scaled, topmost until done, taskbar button with the setup's icon, draggable, soft dark shadows so it reads on light and dark wallpapers. The setup's own window is made see-through/hidden/off-screen; Alt+F4 / taskbar Close go to it (NSIS decides, as with the wizard: ignored while files are copied); if it hangs, the splash offers to end the setup. `launcher-setup.nsi`: `.onGUIInit` shows it, the end of the Install section calls Done + starts the launcher + 1.5 s (moved there from `.onInstSuccess`, which keeps the silent `/RELAUNCH`); the "still open" question box is now `MB_TOPMOST`. Silent/self-update runs, languages, uninstaller, registry, shortcuts unchanged. Launcher version not bumped (not needed: the setup is built from the same version; self-updates run silent and never show it).
- **Verification:** `build-launcher-win.sh` full build OK (payload = ZIP check passes). Wine 9 + Xvfb with a small test payload: splash shows and animates 0 -> 100%, files install, the launcher is started, setup exits 0; the "still open" question shows over the splash; SC_CLOSE during install is ignored and the install completes; `/S /RELAUNCH` shows no window. Preview from the same drawing code: `/mnt/project-files/serpents-oath/installer-splash/installer-splash-v2.png`. Not verifiable here: real see-through on Windows (Wine without a compositor draws the shadows black and briefly shows the hidden NSIS window), the hung-setup prompt, multi-monitor/DPI on real hardware.

## nomouse67 (Roy 10.11): right-click-to-move retired, back to WASD + RMB Guard + LMB attack

Roy updated to v42 and still had click-to-move: prefs.js saves the WHOLE prefs object on any setPref, so every player who changed any setting while v40/v41 had 'mouse' as the default stored controlMode 'mouse', and the v42 default flip did not reach them. Now: js/clickmove.js MOUSE_MOVE_RETIRED = true (mouseModeOn() is always false, ?mouse=1 included), prefs.js CONTROL_MODES = ['wasd'] (a stored 'mouse' reads as 'wasd'), and the Settings > Controls Movement row is gone. Keys are the pre-round-40 ones: WASD walk, Mouse2 = block (Guard), Mouse0 = attack. tests/nomouse67.mjs (10/10, campaign + online, with a stored 'mouse' and ?mouse=1); tests/mouse_move.mjs moved to tests/retired/ (it tests the retired mode).
## 2026-11-10 — Online: no glimpse of the title's 3D scene between Enter world and the loading screen (branch `charsel66`, from master `0cb4bfb`)
- **Roy (v42):** in ONLINE, after choosing a character, the temple "from the inside" shows for a moment before the loading screen.
- **Cause:** `sanctuary.js enter` -> `finish` removed the select screen and only then called `main.js startOnline`, which waits on three server calls (the Companion lease check `rt_hello`, `fetchCharacter`, the world clock) before `startGame` puts up `#loading`. For that wait (one round trip or more; ~2 s with 600 ms lag) nothing covered the page, so the home screen's 3D title scene (`buildTitle`: the ring of columns and statues, still `g.state = 'title'`) was what showed.
- **Fix (`js/main.js`):** `startOnline` puts the loading screen up first, synchronously, in the same task that removes the select (no frame between); `loadingScreen()` returns the one already up, so `startGame` carries on with it; on an error on the way (lease, not found, network) the select is opened again under it and then it is lifted. Campaign untouched (it never had one up before). No delay added.
- **Verification:** new `tests/charsel66_enter.mjs` 13/13 (stand-in Supabase via Playwright routes, 600 ms per call; per-frame sampling: Enter with the leave animation and with `?still=1`, 0 frames without a cover until the world loads (was 20/32 and 16/41 bare frames, screenshots showed the column ring), the loading screen opaque on the first frame without the select, the error path back to the select with its message and 0 bare frames (was 12/34), page load -> restored session -> select 0 bare frames, no page errors). Campaign `?play=1` smoke: reaches play, loading screen gone, no page errors. select_v2 / select_poses not run (need the docker stack).

## 2026-11-10 — Softer telegraphs, projectile reach capped to the shooter's range, 1.5 s hit immunity (branch `mobs64`, from master `9f1bf05`)
- **Roy (v42 feedback):** (1) the monster telegraphs are too harsh on the eye: 80% of their opacity; (2) some monsters' projectiles fly way too far (the birds around level 25/26); (3) the player must never take 10 arrows at once: 1.5 s of hit immunity after a hit.
- **Telegraphs (`projectiles.js TELE_ALPHA = .8`):** `TELE_K = .8 x TELE_ALPHA` (round 23's .8 times the new .8), so every shape that already used TELE_K (projectiles.js lane / circle / cone incl. their growing fill, boss.js, isle_foes.js, knights.js, online/jobs/masterboss.js, and everything that draws through `g.proj`: dungeon bosses, species moves, underfoes, giants, ferry, story) is at 80%; the warnings drawn outside it take TELE_ALPHA directly: `online/dungeons/deep.js` rings (base + all three per-frame pulses), `deeprealm.js` plate cracks, `kabeiroi.js` lava-channel warning, `bestiary.js` windup glint (opacity 1 -> .8). Colours and timings unchanged. Player-skill telegraphs (skillkit.js) untouched.
- **Projectile reach (`projectiles.js capReach(range, kind) = min(kind's reach, range x 1.15 + 1 m)`):** the shooter passes it as `fire(..., { reach })` (Enemy 'aim' in `entities.js`, the species volley in `species/abilities.js`); a straight shot shrinks away over its last 2.5 m and ends in a wisp of dust. The aim lane is drawn to the same reach (`min(max + 5, capReach)`). A lobbed volley now lands at the target's distance within that reach (was always 20 m out). Online: the shot event carries the reach (14th field) to every page; a shot from an older page falls back to its monster's range (or the kind's reach). No server/SQL involvement (shots are client-simulated; nothing server-side to keep in step), so no migration.
- **Before -> after (flown, m):** arrow/18-19 (centaur, bone archer) 32.9 -> 21.6-22.5; arrow/17 (gorgonites) 32.9 -> 20.3; spear/13-14 (jackal raider, stone soldier, petrified hoplite) 30.5 -> 15.7-16.9; spear/21 (Talos, Colossus) 30.5 -> 24.9; bone/13 (skeletons, Bone-Breaker vultures) 27.8 -> 15.8; icicle/12 (frost shades) 26.8 -> 14.7, icicle/15 (Khione's daughters) 26.8 -> 18.0; **bronze/15 (Stymphalian birds, lv ~25) 26.8 -> 18.0**; spark/13 25.4 -> 15.8, spark/15 (tripod) 25.4 -> 17.9; riddle/15 (sphinx) 24.5 -> 18.0; sting/11 23.3 -> 13.6; feather/12 (harpies) 22.4 -> 14.7; web/10 18.6 -> 12.3; song/12 18.6 -> 14.7; roots 16.0 -> 11.2-13.5; web/song 14 18.6 -> 17.0; tongue 9.5 -> 9.0; homing wisp / hex / frost unchanged (already within range: 7.0 / 12.6 / 13.6). Lobs land where aimed (unchanged).
- **Hit immunity (`entities.js HIT_IFRAMES = 1.5`, `HURT_GRACE = HIT_IFRAMES`; was 1 s):** the real cause of "10 arrows at once": the grace test `left <= HURT_GRACE` failed for every other blow of the same frame because `g.time + 1 - g.time` can come out a hair over 1, so a volley landing together all hit (10 arrows: 275 hp lost vs 27.5 now). Now `+ 1e-3`. Starts only on a blow that takes health (also a guarded blow whose remainder gets through, new), never on a swallowed one (no chaining into lasting safety); stings (`o.tick`: fire, poison, lava patches) neither wait for it nor start it; `o.pierce` (scripted / meant-to-kill: sea, knights' lethal red) goes through as before; boss blows are ordinary blows (unchanged). Swallowed blows: `Player.immuneFx` (the faint body glow + pale motes, at most every .12 s); a shot that reaches her goes up in a pale poof (no blood, no thud). seg10's mirror GRACE 1 -> 1.5. Same code in campaign and online (damage is applied by the hit player's own page).
- **Verification:** new `tests/mobs64.mjs` 56/56 (static; campaign + online: telegraph opacities x .64, glint .8, all 100 ranged monster kinds' flight <= range x 1.15 + 1 and fading, a live Stymphalian bird's reach, online shot events with / without reach, 10 arrows = 1 hit, 1.2 s nothing / 1.55 s lands, tick, pierce, guarded chip, no page errors). Regressions: feel62_feel 59/59, knockback 80/80, hitreact 34/34 (its one `isReady` three.js page error is on master too), dungeons_flow 49/49, online_mobs_r36 23/23, combat57 69/70 (float-text overlap: flaky, 13/13 on rerun of that section, same as master), online_authority 38/41 (a / b / c fail on master too: b identically), online_mobs aggro+campaign 20/20, scale 0/1 (the ring is at the cap 180: spawn counts, not touched here; not re-run on master).
## 2026-11-10 — Online: the charged strike is the archer's Kneeling Shot only (branch `charge65`, from master `9f1bf05`)
- **Roy (10.11):** remove the strong (charged) attack online; keep it ONLY for the archer, who cannot move while doing it: he kneels, draws, looses and stands up; none for the other jobs or before a job; tell it in the archer's job quest.
- **Gate (`entities.js Player.canCharge`, `online/kneelshot.js g.chargeGate`):** online a held press winds up a charge only for an ACTIVE archer with a bow (`st.drawHold`) who has learnt the Kneeling Shot (or is on its lesson step). Everyone else (warrior / rogue / mage / no job / an archer without a bow): a held press keeps striking (the combo, as fast as clicks). The campaign has no gate: its charged strike is unchanged (test).
- **The kneel (`entities.js`):** rooted while charging (movement keys only turn her; no walk, no glide) and through the charged shot; a roll breaks the kneel off (decision: the one escape). Getting hit: the old rules. **Pose (`models.js kneelWeight / kneelShot`):** down on one knee (hip .53, front foot flat, back knee on the ground) within the charge's first ~.25 s, stays down through the loose, rises over the shot's last ~.3 s; from the pose state alone, so other players see it through the existing acts (`avatars.js` passes the shot act's length as `atkDur`); no new traffic.
- **Lesson (`online/kneelshot.js`, `jobplaces.js` two hooks):** new client-only quest `q_kneel_shot` "The Kneeling Shot" (he "הירייה המכריעה", es "El disparo de rodilla"): Atalanta teaches it right after the archer's first oath (or from her own option for an archer without it); one step: a Kneeling Shot into a training dummy (`jobarms.js` marks a charged arrow `extra.charged`). `q_job_arc_1` itself is NOT changed (the server's `private.job_quest` checks its last step). Saved in `g.flags.kneel`.
- **Old archers:** the first time a bound save that already holds the archer job (active or second) is seen, it learns it at once, with a one-time tip.
- **Texts (online only):** the strike key's name (`keys.js`), the tutorial's fight line (`online/tutorial.js`, no "hold for a charged blow"), the controller help line (`gamepad.js PAD_HELP`).
- **Server:** no SQL. The server keeps no charged-damage rule (a blow's size is the browser's; `hitguard.js` caps a blow whatever made it).
- **Verification:** `tests/kneel65.mjs` 33/33 (gate x7, kneel/root/rise/loose/hit, roll, remote pose, lesson, migration + tip, campaign, sheet, no errors); `bow_draw` 113/28 = master's own 113/28 (the 28 full-draw angle fails are on master too); regressions below.

## 2026-11-09 — Bigger, more prominent names over players and monsters, MU Online style (branch `names60`, from master `996e470`)
- **Roy (09.11):** "People's names need to be bigger and more prominent. For proportions, see MU Online."
- **Size (`entities.js tagFont / playerFont`):** a share of the screen's height, as MU draws its names (~2.8% of the screen, bold, on a dark name box); the Hades camera keeps one distance, so this also keeps the name's proportion to the body. Monsters `round(H/36)` clamped 18..30 px: 20 at 720 lines (was 15), 25 at 900 (16), 30 at 1080 (17). Players `round(H/32)` clamped 20..32: 23 at 720 (was 18), 28 at 900 (19), 32 at 1080 (20); set once per resize as `--nm-fs` on `#rt-over` (`overhead.js`; the two media queries are gone). At 720 lines her 1.8 m body is ~46 px on screen; the monster's name box 27 px (was ~19).
- **Look:** MU's dark see-through name box (rgba .6) behind every name, weight 800 with the dark stroke + rim. Colours: players near-white `#fffdf6` (was parchment), my party green (unchanged), guild name gold `#ffd56a` on its OWN line under the name (was "· guild" after it, grey; the emblem scales with the name), monsters pale blood-red `#ffb4a4` (was parchment), elite / group leader gold (unchanged).
- **Crowds:** players (`overhead.js declutter`): nearest first (me, my party, a speaker before anyone), a name box that would lie on one already placed is dimmed to 30% (never moved, so no jitter); a monster's name on a NEARER player's name box is dimmed too (`g.nameBoxes`). Monsters keep their rules (5 at most, no overlap, a pack's name once, 9-20 m fade). The quest arrow (`mobmarks.js MOBMARK.gap` .62 -> 1 m) clears the larger name box.
- **Perf:** still page text (sharp, Hebrew RTL by `dir=auto`), no canvas at all; a box is measured once per text / size change (0 layout reads per frame, tested), transform / opacity written only when changed (monster tags now too).
- **Not done (no data / not asked):** PK colours (the game has no PK state), a GM colour (the client only learns who is staff when they wear staff gear), names over NPCs / townsfolk and over myself without a guild (never shown before; rule zero).
- **Verification:** `tests/names60_nameplates.mjs` (45 pass: sizes vs round 59, clamps, campaign 720 / 1080 / Hebrew, online crowd of 24 at 720 and Hebrew 1080, guild line, party, declutter, mixed monsters + players, arrow over name, no layout reads, no page errors); `mob_marks` 25 and `remote_vfx` 17 (their size expectations updated to the new sizes); `readability SCENES=overhead` 13/1 (the 1 failure, the phone item tooltip, fails identically on master). `online_h` / `online_social` not run (no docker here).
## 2026-11-09 — Bigger Windows taskbar icon; launcher 1.7.2 (branch `icon63`, from master)
- **Roy (09.11):** the game's icon on his Windows 11 taskbar looks really small; make it about 40% bigger.
- **Measured:** the old `icon.ico` had almost no transparent padding to trim (emblem bounding box 94-100% wide, 85-88% high at every size); it looked small because the whole emblem, snake heads included, was fitted inside the square, so the round medallion was only 78% of the canvas, and alpha coverage was 50%. A 1.4x linear scale would cut into the medallion itself.
- **What:** new `launcher/build/make-win-icon.py` (Pillow) redraws `launcher/app/icon.ico` from `ui/assets/medusa-emblem.png` (the art the old icons were cut from): same art, colours and centre; the round medallion now fills each canvas to a 1 px (16-32), 1.5 px (40/48), 2 px (64) or 6 px (256) margin, and only the side snouts, top knot and bottom point run to the edge. Scale vs the old icon 1.16x (24 px), 1.19x (32/48/64), 1.21x (256) linear; alpha coverage 50% -> 68% (24), 70-71% (32-64), 73% (256), i.e. 1.35-1.45x the area. Sizes 16, 20, 24, 32, 40, 48, 64, 256 (20/40 new, for 125%/150-175% scaling; 128 dropped, Windows takes 256), each drawn straight from the emblem, 16-48 with a light premultiplied unsharp mask; < 256 stored as 32-bit DIBs, 256 as PNG. The exe (patch_exe.js), the NSIS setup/uninstaller icon, the launcher and game windows (`main.js` ICON) all read this one file. `icon.png`, `ui/assets/icon-*.png` and the macOS .icns are unchanged (macOS icons keep their grid padding); the website favicon is the site's own file, not touched.
- **Launcher 1.7.2 (`launcher/app/package.json`):** the installed launcher updates itself only when `cmpSemver(its version, manifest launcher.latest) < 0`, and `launcher.latest` is this package.json version, so without the bump Roy's 1.7.1 would never fetch the new exe. BUILD_ROUND not changed. Windows may keep showing the old icon on an existing taskbar pin / shortcut from its icon cache until it is re-pinned or the cache refreshed (sign out / restart Explorer).
- **Verification:** before/after sheet with 24/32/48 px mock taskbars on dark and light: `previews/icon63-before-after.png`. The new ico parses in resedit (patched a stock electron.exe: one group, 8 sizes) and in makensis (MUI_ICON/MUI_UNICON test build). launcher tests: account 26/26, hercules 13/13, install 25/25, minsize 3/3, music 5/5, selfupdate 20/20, stickykeys 13/13, winshape 11/11, manifest 9/10 (the failure needs a `../site-r33` checkout that is not in this worktree; unrelated). Electron e2e (e2e-asar, e2e-selfupdate) not run: no Linux Electron binary here. Not seen on a real Windows taskbar.
## 2026-11-09 — The four masters from Roy's new art, the Sanctuary of the Four Paths on the island, no Temple by Elaia (branch `masters61`, from master `388086d`)
- **Roy (09.11):** rebuild the four job masters' models to match `skillrefs/masters-v2/*_master.png`; make the masters' area on the starting island much more impressive; remove the Temple of the Four Paths by Elaia from the big map (keep the master villages exactly as they are).
- **Models (`online/masterrigs.js`, same rig and bone names, same roles and scale):** Hippolyta (warrior: Attic helm with a tall red crest, blonde braids, bare-midriff bronze breastplate, red cape and skirt with gold meander, pteruges, gold greaves, spear, round shield with key ring, laurels and gold gorgon), Atalanta (archer: white and blue chiton with gold key hems, gold wreath and bracers, purple medallion, dark greaves, gold-tipped bow, quiver), Autolycus (rogue: big bearded rogue, scarred bare belly, purple torn cape, tan apron, gorgon buckle, bandolier, pouches, two curved daggers), Damnameneus (mage: small stocky dactyl, white beard and robe, starry blue hooded cape, owl brooch, crescent staff with a glowing orb and banners). Vertices (cast-view, with outlines): warrior 19.2k -> 26.2k, archer 19.7k -> 19.1k, rogue 18.9k -> 23.6k, mage 16.3k -> 24.0k; meshes after the bake 149/112/94/96 -> 164/117/111/121.
- **Sanctuary (`online/startisle/build.js buildCircle`, `index.js` raised land, `startisle.js CIRCLE_EDGE`):** paved court r 26, a stepped round plaza raised 1.2 m (the land itself raised, steps walkable all round), a gate with a gilded pediment, an avenue of statues and braziers, 20 columns with an architrave, the four-colour mosaic and altar, and a station per master (warrior sand ring / shield wall / racks / red banners / braziers; archer targets / colonnade / goddess / blue banners; mage starry tholos / pulsing runes / floating orbs / blue light; rogue purple awnings / crates / barrels / lanterns), fountains, benches, lamps; lit at night. Daises on ring 8 (was 7.2). Static parts baked: the circle feature 19 -> 115 live meshes; scene draw calls in the plaza ~1721 -> ~1846 (+7%), triangles unchanged or lower.
- **Temple removed (`online/jobplaces.js`, `online/jobtour.js`):** no site, building, `tour_<job>` masters, map place / mark, safe yard; Chiron now says each master keeps a village of their own (he / en / es). `jobtour.js` keeps only the skills reel (island master demo, skill tree preview). No quest or step pointed at it; old `flags.jp.tour` is harmless; a save standing there loads on open ground. Master villages untouched.
- **Verification:** jobs_tour (rewritten for the removal) 26/26, startisle_isle2 21/21, startisle_flow 44/44 (ring 7.2 -> 8 m in both), startisle_guide 16/16, jobtrailer 34/34, master_why 1040/1040, mastervil_live 25/25, map_marks 24/24, jobs_places 73/74 and npc_overlap 11/12 (the two misses are outside this work: campaign shelves at Elaia vs the old BASE_REF, one person in a prop in online Rhodos); campaign + online smoke without page errors; on foot (W) from outside the gate up the steps to the altar, click paths from 8 sides to each master 31/32 (one hit the planner's time budget on the slow software renderer); day / night screenshots from the game camera and model views compared with the art.
## 2026-11-09 — Combat feel: lunge, soft lock, recoil, camera jolts, bigger attack poses, idle breathing (branch `feel62`, from master `cfa64bd`)
- **Roy (09.11):** (A) "the whole combat system more fun: mechanics / animations / movement"; combat57's attack drama read as subtle from the game camera ("the whole arm must really move"). (B) "a general breathing motion: humans aren't just static".
- **Already there (kept, numbers moved to one place):** 3-press combo with a heavier finisher and pause, the input buffer (2 presses), hit-stop (main.js slow beat .05 / .075 / .085 s), white blink, hit sparks / slash arcs, knockback, big-hit flinch, per-whoosh pitch variation, roll breaks a swing at any time.
- **New `js/combatfeel.js` (all tunables):** `HITSTOP` (same values; catalog.js counts them), `LUNGE` (a foe ahead within ~50 degrees and 3.4 m pulls the basic blow's step in up to 1.1 m, stopping .75 m off its body; through `Actor.moveBy`, so walls / water stop it and online it is her normal position: no new message), `SOFTLOCK` (mouse aim only, melee only: a click within 26 degrees of a foe in reach turns the blow onto it), `RECOIL` (every landed blow knocks the struck MODEL back .09-.31 m and tips it for .2 s: hitreact.js root layer, visual only), `CAM` (finisher / crit: a directional `g.impact` jolt; the finisher's shake as before), the juice switch.
- **Pref `combatJuice`** full / low / off (Settings > Display "Hit impact", he / en / es; `?juice=`): scales the recoil, the jolts and the player-blow shakes (charged, slam, finisher). The hit-stop and the lunge are mechanics and stay. "Screen shake: off" still kills every shake.
- **Attack poses (`models.js DRAMA` v2, `DRAMA_STYLE`, `DRAMA_MOVE`):** shoulder turn x1.45 (was 1.2), hands x1.22 (1.08), weapon line x1.12 (1.05), deeper wind-up / follow-through, and a whole-body COIL (r.body turns with the shoulder line, 0.3 of its keyed turn; the planted feet stay put: plantLeg gets the coil). Per family: great weapons 1.2, pair 1.1, hoplite .9, polearm .7, bows body only. Hit frames / durations unchanged. The shield bash keeps combat57's arm factors (at x1.22 its sword arm flipped 80 degrees in a frame).
- **Breathing (`models.js BREATH`, in `bodyDyn`):** chest rise / fall .045 rad, shoulders lift 1.4 cm, head nod, a slow weight sway, idle fidgets every 6-20 s (look round, shoulder roll, weight shift); per-figure phase and pace; quicker and deeper in a fight; 35% while walking, fades out in a blow (~.3 s, no pop). V, the online players and humanoid NPCs (torso / head / arms only: no new moving parts for the rig batcher). Monsters: unchanged (their animators' own idles).
- **Crit popup (`style.css ftcrit`):** slams in big and settles (was: grows from a dot).
- **Tests:** NEW `tests/feel62_feel.mjs` (pure + campaign + online, 59 pass), NEW `tests/feel62_sheet.mjs` (frame sheet of a 3-hit combo from the game camera, by hand-stepped frames); `tests/motion.mjs` caps raised where the bigger arcs are faster (reasons in the file; 26 pass). Regressions: combat57 70, attack_rate 26, attack_speed 17, knockback 80, hitreact 34, mouse_move 132, camera_hades 68 all pass; skills_cd 25/1 (the known dash power failure).

## 2026-11-09 — Stars and the moon over the game camera (branch `stars59`, from master `9f9301d`)
- **Roy (09.11):** he wants to SEE the stars and the moon at night. The high game camera never sees the sky (the dome hides itself), so round 58's stars only showed from the boat / talk shots.
- **New `js/nightsky.js` (installed in `main.js` next to the perf HUD):** one full-screen quad drawn into the game's pixel target after the scene (`renderHooks.post`, before the post pass, so it gets the game's grid and grade): a twinkling pixel star field (some brighter crosses, cool and warm tints) strongest toward the top of the screen and fading out round the middle where she stands, a faint navy veil at the top edge, and the moon (pixel disc with its phase, seas, dithered halo) crossing the top from east to west with the hour. Strength = the sky's own `uStarK` / `uMoonK` (night, rain, realms without open sky: interiors, caves, dungeons hide it). Fades out in cutscenes and low camera shots (where the real dome shows). `prefers-reduced-motion`: no twinkle; low tier: fewer stars. Slight parallax with the camera (walk, Hades lean). One draw call when it shows, none by day; no per-frame allocation. `NIGHT.off` switches it off.
- **Water star glints (`skydome.js skyRefl`):** smaller (25 cm), brighter, near-white, sharper flicker: now visible from the game camera.
- **Verification:** `tests/stars59_nightsky.mjs` (midnight draws, the top of the screen changes and the middle round her does not, +1 draw call, noon nothing, dusk / dawn part strength, realm hidden, cutscene fade, moon moves east to west, no page errors, shots at midnight and dusk); regressions `night58_cycle`, `camera_hades`, `mouse_move`.

## 2026-11-09 — Hades-style follow camera (branch `cam56`, from master)
- **Roy (09.11):** "Look at how the camera moves in Hades; I want it like that in ours." Explicitly authorises changing camera MOVEMENT; the angle (yaw PI/4, pitch .98), N-up minimap / map and W = north are unchanged.
- **What (`js/camhades.js`, `main.js` followTarget / hadesTick / snapCam, `prefs.js`):** pref `cameraStyle` `'hades'` (default) | `'classic'` (the old lerp, exact), Settings > Camera toggle (he / en / es). Hades: exact critically damped spring on the look point (no overshoot, frame-rate independent, dt <= 1/20), mouse lean (the main feature, Roy's clarification: the camera drifts up to 3.4 / 2.6 m toward the cursor, dead zone, eased, off over UI / menus / touch / pad / reduce-motion; pref `camLook` slider), smoothed velocity look-ahead (<= 2.2 m, off under reduce-motion and in scenes), hero .7 m below the screen's middle, soft clamp at the mainland edge, a jump over 7 m in a frame snaps (existing camEase cuts). Shake, impact, talk cameras, camWide pull-backs, see-through, click-to-move are untouched. All constants in `HC` at the top of camhades.js. Research and sources: `docs/camera_hades.md` (web research was thin; the movement description is from play experience).
- **Not done:** no new boss-arena pull-back (camWide already exists); no clamp in dungeon realms (no common bounds). Real-GPU feel unverified.
- **Verification:** `tests/camera_hades.mjs` (pure + campaign + online); regressions mouse_move, minimap_north, orientation, map_marks, scenery, city_terraces.
## 2026-11-09 — Night half as long, day twice as long, and a lit, starry night (branch `night58`, from master)
- **Roy (09.11):** night lasts half as long, day twice as long; the night should look atmospheric and lit (stars, a visible moon, moonlight), not pitch dark.
- **Clock (`sky.js DAY_SEGS / hourAtCycle / advanceHour / CYCLE_SECONDS`):** the hour on the dial and every keyframe, schedule, spawn, quest, lamp and `sky.night` threshold are unchanged; only the pace of the hour is uneven. Day (6.2-18.8) runs at 0.5x, dusk (18.8-20.2) and dawn (4.8-6.2) at the old 1x (same 14.8 s ramps), the deep night at about 2.97x. Cycle 5.45 min (was 4.24): day 4.45 min (was 2.22), night incl. dusk/dawn 1.0 min (was 2.0), full dark 31 s (was 91 s). `Sky.update` uses `advanceHour` (exact across segment edges; `sky.pace` for talks still scales it).
- **Online (`online/worldclock.js`):** `hourAt(sec)` is now `hourAtCycle(sec)`, the same function from the server clock; no new traffic, no server change (the server only returns seconds). play.js's 20 s resync is unchanged.
- **Look:** night keyframes (0, 4.6, 5.8, 19.7, 21, 24 h) are brighter and bluer: moon sun 0.6 -> 1.3, hemisphere 1.0 -> 2.0 (blue sky `#6a90ff`, ground `#4a5a9a`), fog `#27386c`, dome zenith lighter, dusk/dawn hemisphere raised so dusk is not darker than midnight. Sky dome: more stars (14% of cells, was 10%), bigger moon (radius .03, was .021) with a wider halo; the sea gets twinkling star glints at night (`skyRefl`, `uStarK` / `uSkyT` moved into `SKY_PARS`). No new objects: draw calls unchanged (975 noon = 975 midnight on master and branch in the same spot).
- **Limits:** the default high game camera never sees the sky (the dome hides itself), so stars and the moon show from the boat, talk shots and low cameras and as sea glints; the lighting change is what the top-down view shows. Interiors, dungeons and realms use `override` and are unchanged. Reduced effects: the dome's cloud quality switch (`GFX.tier === 'low'`) is untouched; the star pass is a few ALU ops in a dome that costs nothing when not on screen.
- **Verification:** `tests/night58_cycle.mjs` (cycle shares before/after from the clock functions, continuity, advanceHour vs hourAtCycle, world clock, stars/moon at noon vs midnight, lit night, draw calls, four screenshots, no page errors).
## 2026-11-09 — Party dungeons: the invisible wall across every doorway (the "cannot get past the first corridor") (branch `pqhall54`, from master `0a393c6`)
- **Roy (09.11, after v41):** in the Rootbound Delve the player still cannot get past the first corridor.
- **Root cause (`js/online/dungeons/realm.js onFloor`):** `realm.blocked` = `!onFloor(LY, x, z, .35)`. A room's floor stops `pad` (.35 m) short of its own edge, but a passage began EXACTLY on that edge, so across every doorway (both ends of every passage, in all five dungeons) lay a .34 m strip that was neither room nor passage: a solid invisible wall. Measured in the live realm: z -13.65 .. -13.99 shut at every x of the corridor mouth; she stopped at z -13.65 whatever she did (WASD or right-click: the planner's A* finds no way and refuses the click). Why every earlier test passed: the headless page runs at a few frames a second and the game clamps a frame to 1/20 s, so she moved .4-.9 m a frame and hopped over the strip; at 60 Hz a frame is .09 m.
- **Fix:** the passage now runs `pad + .6` m into each room at both ends (`pp` in `onFloor`; the .6 covers the round arena's rim curving away from the doorway corners). One function, shared by `deeprealm.js`, so all five dungeons are fixed.
- **Tests:** NEW `tests/rootbound_corridor.mjs` (pins the frame to 1/60 s through `THREE.Clock.getDelta`, 2 cm grid over the live realm's `blocked()`, then walks the whole route by input only: `MODE=keys` WASD, `MODE=mouse` real right-clicks through the click-to-move planner; solo or `PARTY=1`; screenshots along the corridor). Fails on master (stuck at z -13.6), passes with the fix. `tests/dungeons_rules.mjs`: a 1 cm doorway grid for all five dungeons.
- **Not changed (noted):** holding W ALONE (camera yaw PI/4) pushes her diagonally into the west wall of the entry room and she slides into its north-west corner (the passage is in the middle); W+D walks the corridor. The dungeon is dark (fog 6..46 m). The story objective ("Follow the road to the valley of heroes") stays on screen inside the dungeon.
## 2026-11-09 — Walk +10% and no run online, bigger attack animations, basic blows 15% slower, monster death animations, combat text x1.4 (branch `combat57`, from master `9857c8b`)
- **Roy (09.11):** (1) cancel running online and raise the base walk 10%; (2) more dramatic weapon animations; (3) basic attacks ~15% slower; (4) monsters should die visibly, not vanish; (5, later) combat text 40% bigger.
- **Speed (`runblend.js`, `entities.js`, `keys.js`, `online/tutorial.js`, `online/avatars.js`, `online/statswin.js`, `online/jobs/rogue_quests.js`, `main.js`):** `BASE_SPEED` 5.4 -> 5.94 m/s in BOTH games. Online: no sprint on foot (`CAN_SPRINT` false: Shift, a latched pad L3 / touch / quick-slot sprint do nothing, so no pose, no stamina drain, nothing to get stuck; the action stays for a mount's / boat's Shift boost and is labelled "Mount / boat boost" in the key list); remote figures read an old client's `run` as a walk; the stats window's "fast run" note is gone (its pose can no longer occur); the tutorial's "run" step is a "walk a little" step; Cerberus (rogue quest) runs at .92 x her walk. Campaign: its sprint stays at 8.9 m/s absolute (5.94 x 1.5, was 5.4 x 1.65), so its sprint / stamina design is unchanged. Speed buffs (Hermes' Stride, gear, SPD) are ratios of the base and apply as before. Server: none needed, `pos_speed` is 60 m/s and the witness line 120 m/s (top foot speed now ~6 x 1.6 = 9.5 m/s online): no SQL, no migration. Known side effect: online travel is slower than the old sprint (8.9 -> 5.94 m/s); `online/questpace.js` RUN (8.9, the quest-time estimates) was NOT changed (see the report).
- **Attack drama (`models.js` DRAMA, `drawn in drama()`):** on every keyed blow (all styles incl. the jobs' dagger / wand / staff / bows) the body channels are amplified from the move's rest pose: shoulder turn x1.2, chest pitch x1.3, hip drop x1.5, hip drive x1.4, stance x1.3, hop x1.4, hands x1.08, plus a wind-up (weight rocks back and down before the hit frame) and a follow-through (pitch and hips run on after it). Only amplitudes change; every key keeps its time, so hit frames and damage windows are untouched. Limited by `tests/motion.mjs` smoothness gates (Roy 29.10): larger factors broke the per-frame bone-turn caps, so those caps for sword / great / polearm / spear were raised a little (documented in the test).
- **Basic blows +15% (`catalog.js` BASIC_SLOW 1.15):** `ATK_RATE` = .8 / 1.15, so every basic move, the finisher pause and the skills' cast gate take 1.15 x as long (1.4375 x v31). Skills' own durations, the charged strike's length and damage per blow (BLOW_SLOW 1.3) unchanged. DPS: basic-blow damage / second is down ~13% (moves x1.15, hit-stops fixed); `tools/jobsim_all.mjs` output is byte-identical before / after (the sims model skills, not basic blows), so no sim gate moves.
- **Death (`js/corpse.js` new, `Enemy.die`, `main.js`, `models.js isSharedGeo`):** the rig stays and plays a death by body plan (hitreact.js `planOf`): stagger, topple away from the killer / fall / flip / flatten / crumble / melt / wilt / rise, a bounce and dust at the landing, a hold, then a pooled see-through fade with motes; 1.0 - 1.3 s, bosses / giants twice. It is not in `g.enemies`, not hit-testable (raycast off), not collidable; EXP, loot, kill credit, respawn timers and net reports run in `die()` exactly as before; observers play it from the same `die()` (no new traffic). Cap 8 concurrent (the rest vanish as before), fade materials pooled (48), the rig's own geometry and the batch are freed at the end; `prefers-reduced-motion` = a .45 s fade, no topple. Bosses with their own dying sequences (boss.js, isle_foes.js, masterboss.js) are unchanged. `dispose.js` is the item-disposal rules, not geometry: the freeing is in corpse.js.
- **Combat text x1.4 (`combattext.js`, `ui.js`, `style.css`, `entities.js tagFont / level boxes`):** every floating number / label (damage, crit, heal, miss, EXP, level, hurt, status) is 1.4 x its size via `--ftk`; the columns' offsets and lift scale with it; foe name tags and level boxes x1.4. No per-frame allocation added.
- **Verification:** `tests/combat57.mjs` (speed, drama, slow, death, text; 69 checks) plus the suites listed in the report; screenshots in the report.

## 2026-11-09 — Bigger shop fronts, temples square to the grid, climbable stairs and terraces, fewer idle citizens online (branch `city53`, from master `7c3d52b`)
- **Roy (09.11):** "ALL shops must be much more visible in every city" (bigger fronts, signs readable from the game camera, lanterns, awnings, map markers); "temples and similar landmark buildings must face sensibly" (aligned to the grid / plaza / road, the entrance towards the walkable approach); "one city has a beautiful but unclimbable staircase: make it climbable" and "multi-level terraces with working stairs in several cities"; "reduce the idle ambient city NPCs by 60% in ONLINE mode only" (campaign keeps its exact count; shopkeepers, quest and functional NPCs stay).
- **Shops (`citykit.js makeShopFront`, `poi.js dress()`):** every keeper's post is now a 5.4 m shop front: a board on an arm (the trade's icon, both faces, turned to the camera), a pennant in the trade's colour, a glowing lantern and, for the keepers who stand in the open (weaponsmith, trader, alchemist), a striped canopy. The map already had a mark per trade (`maps.js`), checked in four towns.
- **Orientation (`poi.js squareTo`):** temples, podiums, citadels, theatres, stoas, forges, rocks and terraces are turned to a quarter turn of their town's agora axis, facing the square. Also fixed: Pella's and Delphi's citadel was built over the temple (its door inside the keep): the temple is now a keep-out circle, and a citadel keeps clear of terraces, theatres and podiums.
- **Climbable (`citykit.js acroGeo / podiumGeo / terraceGeo`, `poi.js rockDecks / podiumDecks / terraceDecks`):** the Athens acropolis stair (and Thebes' and Corinth's citadel rocks) are walkable decks with .4 m treads (step decks, under the .45 m she may step), colliders on the rails, wall and gateway (four columns a row, 3.4 m clear), a flush gateway and a walkable crown; the Sparta / Knossos temple podiums have a stair to a 3.2 m platform; NEW stepped garden terraces (3 levels, 1.6 m each, a flight of 4 treads up each, parapets, a pavilion with a brazier on the crown) in 11 towns (Athens, Thebes, Sparta, Corinth, Larisa, Knossos x2, Rhodes x2, Pella, Piraeus, Mytilene); Delphi's walls leave no room, and Corinth has no podium temple any more (it no longer fits beside the rock). Her height follows the treads, the minimap and `clickpath.js` take the steps (the planner needs a gap wider than .6 m: the gateway and crown were opened for it).
- **NPCs (`poi.js planFolk`, `citykit.js thinIdle`):** online only (`isOnline()`): of a town's plain villagers 40% stay (at least the first: the quest hook) and of the crowd's idle walkers two in every five (about 63% fewer of each). Campaign: the same code path returns the list untouched (test: the campaign towns' roles and counts equal master's, byte for byte).
- **Rule zero (outside the literal ask):** the temple keep-out circle and the citadel clearance move a few citadels / streets by a few metres in the towns where they overlapped; new colliders on trees that stand on a deck (they were skipped when the tree had a height); the gateway of the rock is wider (4 columns, was 6).
- **Verification:** `tests/city_terraces.mjs` (orientation of every kind in every town, the planner reaches every temple door, rocks / terraces / podiums climbed tread by tread with her height at each ring and the click-to-move planner, shop fronts and map marks, NPC counts campaign vs master vs online): 75 passed. `city_exits` 28 passed; the other suites in the final report. Screenshots examined (Athens rock foot / stair / crown, terraces, podium, shop fronts, Elaia). No BUILD_ROUND bump; camera yaw untouched.

## 2026-11-09 — Party dungeons: the boss's HP by the party's size, so the Rootbound Delve can be finished alone (branch `bosshp52`, from master `7c471e0`)
- **Roy (09.11):** the Rootbound Delve must work end to end, solo included. Audit (`docs/dungeons/rootbound_audit.md`): the boss's HP did not depend on the party; alone at level 20 Rootmaw is ~2 h of perfect uptime and the server closes an instance after 2 h.
- **Changed (SQL, NEW migration `20261201120000_dungeon_party_hp.sql`; standalone `upload-v41-sql/1-v41-setup.sql`):** `boss_hp = round(hp x hpSolo^(1 - (n-1)/(cap-1)))`, n = roster at open (1..6); `hp_solo` per dungeon in the config (rootbound .12, kabeiroi .06, anemoi .065, helike .16, starfall .14), calculated so a LONE player at the floor level kills in ~14 min (gear x.8: 17-18). `private.dg_hp_factor`, `dungeon_open` and `dungeon_hit` replaced (create or replace, nothing deleted, runs again). The plausibility rate and `min_s` use the dungeon's FULL hp, so a lone player is allowed what a member may. Page: `rules.js hpFactor/bossHpFor`, `data.js hpSolo`, `instance.js` reads the boss from the server row (`view.boss_hp`) and scales the mini-boss the same way, `server.js` stand-in has the same factor, `tools/dungeon_scale.mjs`, `docs/dungeons/boss_hp_scaling.md` (table for all 5).
- **Rule zero:** (1) the mini-boss (Overseer etc.) is scaled by the same ratio (otherwise 16 min for it alone); (2) the curve is geometric (not the suggested .35/.55/.75/.9/1) because the level ranges are wide; (3) rewards unchanged for every party size (a solo clear pays in full, intentional); (4) `dungeon_hit`'s rate now reads the config hp, not the row's; (5) open instances keep their HP; (6) without the SQL the page gets full HP from the row: nothing breaks.
- **Verification:** `dungeons_sql` 86, `dungeons23_sql` 32, `dungeons_deep_sql` 25 (all pass, local Postgres); `dungeons_rules` 123/2, `dungeons23_rules` 112/4, `dungeons_deep` 105/2 (the failures are the calibration tools' HP drift, identical on master); `dungeons_flow` 49, `dungeons23_flow` 80, `dungeons_deep_flow` 73, `rootbound_run` 122 (all pass). No BUILD_ROUND bump.

## 2026-11-09 — Weapon stats as plain numbers, and a weak bow without arrows (branch `stats50`, from master `babea91`)
- **Roy (09.11):** "For ALL the weapons give them STATS comfortable to read, NOT percentages. Only plain numbers that rise the higher the weapon's level. Pay attention to the BOW: its power is low (attacking without arrows should be really weak), with arrows it is a combined power and comes out high, like the other jobs."
- **Before (`docs/weapons/02_STATS_AUDIT.md`):** the card showed Power `242` but Attack Speed `+9.4%`, Critical Chance `5.7%`, arrows' Power as `+x%`; the satchel head and the stats window printed crit / attack speed as `%`. A bow with NO arrows hit with the bow's whole damage a second in a sword's cadence: exactly as strong as a sword.
- **Changed:** new pure `js/weaponstats.js` (display ratings: Attack = the blow rounded; Speed / Crit rating = `round(1000 x the real fraction x (1 + .05 (level - 1)))`, so they rise at every level and rarity; `BOW_OWN` .15; labels and the legend line he / en / es). `js/catalog.js` `itemInfo().rated` (+ `bowRatio`, `ratedOf`), `js/ui.js` itemTipHtml (Attack / Speed / Crit rating rows, bow rows "Attack (bow alone)" and "With arrows: combined Attack", arrow row "Attack (adds to the bow)", the legend, "Arrows required for full power" line naming the worn / best arrows; comparison arrows are differences of the same numbers; satchel head: Attack, Defense, Speed, Crit rating, HP; loadout and set lines), `js/online/statswin.js` (Speed and Crit rating lines and per-point lines), `js/online/jobarms.js` (the no-arrow bow blow = `bowAloneDmg`, 15%), `style.css` (3 card lines), `tests/weapon_stats.mjs` (new), `tests/online_stats.mjs` (the window's Speed / Crit rating strings).
- **Real mechanics:** unchanged (itemStats fractions, W.dmg, crit, speed, skills, prices, ids, saves). The ONE balance change is Roy's: a bow (and greatbow) held with no arrows deals 15% of what it dealt; with arrows the blow and the archer's total are exactly as before (bow + arrows = 1.04-1.25 x a sword's blow of the same level, equal damage a second). No server or SQL change: nothing in `server/supabase` pins bow or weapon damage.
- **Rule zero (outside the literal ask):** (1) the weapon card's labels read Attack / Speed / Crit rating instead of Power / Attack Speed / Critical Chance (armour rows of speed and crit too); (2) an arrow card shows Attack instead of Power %, and its empty "Defense 0%" row is gone; (3) the satchel head now has five numbers (Speed added; Power -> Attack; Crit -> Crit rating); (4) the stats window's Speed / Crit lines and each stat's per-point line use the same ratings at her level; (5) the loadout comparison's crit row is a rating; (6) the hero's Power %, Defense, Guard, Evasion, Block, Move and potions stay percentages (not weapon stats).
- **Verification:** `tests/weapon_stats.mjs` (pure, 13 weapon types x levels x rarities, bow vs arrows vs sword table, live blows with and without arrows, cards he / en / es online and he / en campaign, stats window); related suites in the commit message and the final report. Previews `previews/weapons-stats-*.png`.

## 2026-11-09 — City-based monster levels, caves 12+, aggression by level, monsters +10% (branch `lvl51`, from master `babea91`)
- **Roy (09.11):** monsters 7-15 within 20-30 m of every early city's gate, rising outward and blending to the next city, higher around farther cities (concept file `skillrefs/SerpentsOath_City_Based_Monster_Level_Progression.md`); monsters ~10% bigger; "no point in caves for level 3, caves 12 and up, more monsters, slightly more aggressive"; aggression from the level MapleStory makes them proactive.
- **Changed (kill switch `?lvl51=0` / pref `cityLevels`, default on; no DB, no server, no save change):** new `js/cityprofile.js` (the tier registry `CITIES`: 45 places, tiers 1-10, anchors [A,B], reach; `monsterField`: rings doorstep/outskirts/wilderness/frontier and the blend to the next city; campaign lift), `js/online/bestiary.js` (`bandAt` takes the city level instead of the 07.11 outer rings, `caveOf` 12+ and land + 2), `js/monsterdb.js` (campaign `baseLevelAt` lift in the early cities' land, `caveConfig` min 12), `js/aggression.js` + `js/online/mobs.js` (sight/leash table by level replaces the old level-30 rule online), `js/monstersize.js` + `js/entities.js` (x1.10 model, height, radius of every regular monster, campaign and online; bosses, giants, Stone Knights not; knock-back height and HP/damage unchanged), `js/interiors.js` (+50/45/40% cave monsters, cave flag, aggro x1.15), `js/online/mobspots.js` (no spot inside the Temple), `js/prefs.js`, `tools/world_levels.mjs` (table/CSV/PNG/SVG overlay), `docs/world-progression/01-09`, `tests/city_levels.mjs`.
- **Rule zero (changed existing behaviour, each from the brief):** early cities' land is 9-10 at the gate (was Elaia 1-6, Athens 7-11) and the 12-22 outer rings are replaced by the profile (same species bands); every cave 12+ and fuller; monsters 12+ notice her on sight (was 30+; under 10 still passive); monsters 10% bigger. Not changed: shops, quests, boss-cave sites (they read `onlineLevelAt`), HP/damage/EXP/loot, bosses, the island tutorial 1-6, friendly critters, campaign aggression.
- **Verification:** `tests/city_levels.mjs` (tables, online, campaign); updated pins: `tests/mob_rings.mjs` (tables + live run with the profile off), `tests/online_mobs.mjs` (aggro, campaign levels, online levels run with `lvl51=0`), `tests/online_bestiary.mjs` (cave band = land + 2), `tests/worldlife.mjs` (first ground 1-15). Boss caves are exempt from the cave extras. See the final report for the full list.
## 2026-11-10 — Unsellable items say why; steadier quest marks; the big map's sea around (branch `mapfix51`, from master `babea91`)
- **Roy (10.11):** (A) a shield in the satchel that can be neither thrown nor sold, nobody says why; (B) red map marks where nothing is, or that jump; (C) the world map should look like more world lies around it at max zoom-out.
- **A:** the story gift shields (sun-and-moon, Poseidon's scallop) are bound; the throw only toasted, the sale list silently left them out. New `js/dispose.js` (he/en/es reasons) read by `toss.js`, `shops.js sellKept`, the sale window ("Not for sale" rows) and the item card. A stowed shield (hands rule) is no longer "worn": it sells and throws. Trophies with no price (Golden Apple) sell. Test `tests/item_dispose.mjs`.
- **B:** the red mark is the quest arrow. Person marks leapt between the live person and the town middle (now the person's post, `g.npcHome`); hunting goals were a point in a 750 m area (now a ring, `area`); quest spots ignored `g.claims` and wild trees (now skipped / reserved). Test `tests/map_stable.mjs`.
- **C:** `js/mapsurround.js` (cached canvas from the border pixels, sea or land, behind the map in the same turn and zoom), max zoom-out 0.55 of fit, boundary unchanged. Test `tests/map_surround.mjs`, previews `map-surround-*.png`. Notes in `docs/map/fixes51.md`.
- **Rule zero:** new quest spots avoid claimed footprints (saved spots keep theirs); person marks sit on the post, not the town middle, when the person is not loaded; the sale window lists unsellable things; the item card has a reason line; the map's view background is dark behind the surround; the map zooms out further.
- **Not changed:** server / SQL, BUILD_ROUND, camera.

## 2026-11-09 — Integration pass after the big merge: shop rows use the item's own name, key-moving tests pin ?mouse=0 (branch `integ41`, from master `babea91`)
- **Bug (Roy, preview `weapons-card-shop-en.png`):** a shop buy row showed the raw id `set_argive_sword1@37^e` (and `sa_rog_*` ids) with rarity "Common" while its hover card, built from the catalog by id, said "Argive Bronze Sword", Epic. Every offer the game itself builds already carries a resolved name (probed: all town roles and the eight hall shops, campaign and online, levels 1 to 300, none with `[@^_]`), so the row's data was an offer whose `name` is an id or missing (a staged or not-yet-resolved catalog id).
- **Fix:** `weapons.js fixOfferName(o)`: a weapon or gear offer whose name is empty or id-looking (`[@^_]`) takes its name (and rarity, when missing) from the catalog (`itemOf`), the same data the card and the satchel read. Applied where the shop window draws its rows (`ui.js openShop draw`), at the end of `shops.js stock()` (so toasts and tests see it too) and on the sale list rows (`sellList`). No id, price or stat changed.
- **Tests:** new `tests/shop_names.mjs` (every offer of every shop, online and campaign, at ten levels, and a staged raw-id offer drawn in the real shop window) and `tests/integ_combo.mjs` (online rogue with the new HP/MP + half mana + Hermes' Stride + the weapon cards at the four halls; the potion ladder in all 36 temples; mouse-mode default + knockback, campaign and online). `tests/run_gait.mjs` now pins `?mouse=0` (it walks by keys); `tests/items_test.mjs` multi-hit check follows the skill lines of 07.11 (each blow = its first line + later `tick2` lines; the same blows with a pair as with one weapon).
- **Regression sweep:** see the final report of the pass (the suites, one at a time, 280 s each; the machine ran at load 10 to 40 with other agents, so some long suites timed out and are listed as such).
## 2026-11-09 — Rootbound Delve (dungeon 1, levels 20-30) audit: the hall that never cleared, the way out, the warden's window (branch `pq51`, from master `babea91`)
- **Roy (09.11):** "the PQ for levels 20-30 (Rootbound Delve, Deiokos) does not work: you enter and everything is fine, but in practice you cannot get through it"; make sure everything works, that there is an exit at the end, that the rewards arrive; the NPC window should be in the MIDDLE of the screen and a WIDE rectangle.
- **Found (full walk with the keys, `tests/rootbound_run.mjs`; details `docs/dungeons/rootbound_audit.md`):** (1) the hall's trapdoor spider is an AMBUSHER (hidden under its lid until she is within 4 m, even with the dungeon's aggro 26) and a wave ends only when every monster of it is down: one she never walked past kept wave 1 and the first gate shut for ever. (2) the "Leave the dungeon" prompt beside the hoard (and the only exit) left WITHOUT taking the reward: it was never rolled, nothing reached the satchel. (3) the way out at the end was an unmarked "quiet" prompt; no visible exit. (4) the warden's window had no placement of its own (a tall 440 px column).
- **Changed:** `instance.js` (`spawn`: no ambusher inside a run; `exit()` takes the hoard first, `leave()` auto-claims a felled boss's reward, `claim({quiet})`), `realm.js` (dungeon 1's hoard room: an exit portal of pale light, `props.exitPortal`), `texts.js` (`rewardKept`), `ui.js` (the warden's window: centred by CSS, 920 x 520 max landscape, two columns, each scrolls inside; the reward window `dgrw` centred, 520 px).
- **Not changed, flagged:** boss HP is fixed for any party size (`solo` = 45 min at level 30 with perfect uptime, ~2 h at level 20, the instance dies at 2 h: a server rule, see the audit); the results window states the nominal EXP, the game's global `EXP_RATE` .7 applies on top as to every EXP source.
- **SQL:** none. **Rule zero:** the leave prompt beside the hoard now claims first; the five dungeons' NPC windows (same `infoWindow`) all changed shape; no ambusher type in any dungeon's run (the generic spawn); the exit portal only in dungeon 1's mine-style hoard.
- **Verification:** `tests/rootbound_run.mjs` (new), `dungeons_flow`, `dungeons_rules`, `dungeons23_rules`, `dungeons_deep` (known calibration-drift failures, same on master), `dungeons_sql`/`dungeons23_sql`/`dungeons_deep_sql`; previews `previews/pq-window-*.png`.
## 2026-11-09 — The bar takes everything by drag and drop (branch `hotbar51`, from master `babea91`)
- **Roy (09.11):** skills, potions and everything usable must be DRAGGABLE, onto the keyboard view when it is open and onto the bar's own slots (to swap); reset potions must not go on the bar; the system keys (roll and the like) too.
- **Audit:** `docs/hotbar/00_AUDIT.md` (the bar was skill places + two fixed potion keys; keys.js table; click-to-lift keyboard window; the satchel's own toss/equip drag; nothing else draggable).
- **Changed:** new `js/dragdrop.js` (one pointer-events layer: sources/targets registry, ghost, lit targets, Escape, touch hold, shake + tip "Cannot be placed on the bar", he/en/es), new `js/quickbar.js` (quick slots `g.flags.quick`, actions `quickN` in keys.js, rules for what may go on the bar, drops onto slots and keys), `ui.js` (quick slots row + "+" slot while dragging, data-bz targets, skill-window/bar sources, the satchel's drag hands items to the same targets, Escape in it, "Put on a key" button in Use), `keyboard.js` (caps/chips/mini bar drag, "All actions" list, bar mirror), `main.js` (wiring, quick keys, pinned potion), `keys.js`, `style.css`.
- **Persistence:** no schema change: quick slots ride `flags` in the world save (campaign slot, online character world), their keys the existing `keys` table; skills stay in `hero.slots`.
- **Rule zero:** (1) the keys window grew two sections (the bar, all actions) and its keyboard shrinks a little on short screens; (2) HUD gets a hidden "+" slot (shown only while dragging); (3) a draught dropped on the HP/MP key's slot pins the tier that key drinks (default unchanged); (4) Escape now puts back a dragged satchel card. Touch layout untouched (no bar there).
- **Verification:** `tests/hotbar_drag.mjs` campaign 60/60, online 60/60, persist 6/6, no page errors. Existing suites: potions, shop_sell, settings_v2, inv_use, mouse_move (132/132), gamepad (121/121) pass; skills_cd 25/26 (online `dash (buff) power undefined`, the rogue stride skill from the base, not touched here); r33_inv exceeds 280 s (also on master, no result). Previews `previews/hotbar-*.png`.

## 2026-11-09 — Weapon looks (MapleStory / MU style) and the new item card (branch `weap49`, from master `dcbac8b`)
- **Roy (09.11, SUPER CRITICAL):** the rogue's extra weapon bought with the dagger was not understood; the weapon explanations are weak; all weapons look the SAME, even within a type, unlike MapleStory / MU Online.
- **Cause (`docs/weapons/00_AUDIT.md`):** one hand-made model per base for its whole level window and all grades (21 one-handed-sword bases = 21 looks for 1794 items), and the card listed only stats.
- **Changed:** new `js/weaponlooks_data.js` (pure data: 84 styles in 7 types, 9 guards, 7 pommels, 7 ornaments, 4 hafts, 11 materials bronze..celestial by level band, level-band picking, he/en/es style names and flavour lines), `js/weaponlooks.js` (procedural meshes, cached per `base@level`, grade only changes the finish: gem, glow strip, motes), `js/weaponcard.js` (card data), hooks in `js/weapons.js` (`LOOKS`, one `makeWeapon` line, icon cache keeps the level, `userData.look`), `js/rpg.js` (import), `js/online/jobmodels.js` (`bow` exported), `js/ui.js` + `style.css` (the card). Icon, hand (hero and remote players), and loot all go through `makeWeapon`, so one id is one look everywhere. Distinct looks: sword 21 -> 594, axe 20 -> 580, spear 21 -> 794, bow 14 -> 305, dagger 10 -> 290, staff 9 -> 306 (max 1214 tris, no per-frame work).
- **Card (shop and satchel, same function):** big icon, rarity-coloured name, style title, type line with job ("One-handed sword", "Dagger · Rogue"), rarity and level, stats grouped (Offense...) with green/red arrows vs worn, range row, off-hand line, flavour line. he/en/es.
- **Rogue rule:** kept, nothing changed in stats, prices or ids. The charm is OPTIONAL and not a weapon, the dagger works without it, the pair is one item for both hands. The cards now say so; the charm's type line reads "Off-hand (optional) · Charm". No "Buy the pair" button: nothing second is required.
- **Rule zero:** (1) named weapons at levels other than their own, and all set weapons at all levels, now have the procedural looks (hand-made set kits are no longer drawn for them); (2) the card layout changed; (3) charm type line text; (4) the icon cache keeps the item level for these ids (more icons are drawn, once each). Not changed: stats, prices, ids, SQL, shields/charms/arrows/foci looks, authored named items at their own level, Chaos signatures, heirlooms.
- **Verification:** `tests/weapon_looks.mjs` (A/B pure + models 52, C campaign 12, D online he/es 14, all pass, no page errors). Previews in `previews/weapons-*.png`. Related suites: see the final report.
## 2026-11-09 — The nice (fast) run starts at +10% move speed instead of +30% (branch `run49`, from master `dcbac8b`)
- **Roy (09.11):** "please make the nice RUN animation not appear at speed 20, make it already at 10."
- **Reading (ambiguous, stated):** the only speed-keyed run switch is the fast run (weapon swept back, chest pitched, longer stride, rear foot kicked; `models.js` `trailV` / `gaitPhase`), switched by `anim.trail` when her **move speed over base** passes `FAST_RUN` = x1.3 (the stats window's "Move speed x1.3", item/blessing text "+30% move speed"; SPD stat .05% a point). No number "20" exists in code; the number a player reads is that percent, so "20 -> 10" is taken as **+10%** (x1.1). The plain sprint/walk gait is not speed-keyed (it is the Shift key, `anim.run`), and base speed (5.4 m/s) is unchanged.
- **Changed:** new pure `js/runblend.js` (`FAST_RUN` 1.1, `fastRun(up, was)` with a 0.02 hold below the line, `speedPct`, `BASE_SPEED`); `entities.js` uses it (re-exports `BASE_SPEED`, `FAST_RUN`); `online/balance.js` re-exports it (stats window note now "Over +10% speed"); `online/avatars.js`: other players' figures had **no** fast run at all (no speed on the wire); they now read their speed from how far the figure really moves (sprint = 1.65 x base, smoothed) and use the same `fastRun` line. The walk -> run look still eases in/out over ~0.4 s (`trailV` 2.6/s), so it is smooth at the new line.
- **Rule zero:** (1) any sprint at +10% move speed or more now shows the weapon-back run (before +30%): e.g. Hermes' Stride (+30%), speed gear/blessings from +10%, ~200 SPD points; (2) remote players now show it too (new); (3) no movement speed, damage or Movement V2 change.
- **Verification:** `tests/run_gait.mjs` (new: pure line at +0/5/9/10/15/20, local and remote live at +4/9/10/20 and a walk); `tests/runpose.mjs` thresholds moved to 1.09/1.11. `movement_v2` 36/36, `hitreact` 34/34, `runpose` 45 pass + 2 fail (spear "smooth" bare-rig steps, no speed code involved), `orientation` online W/S/D failures identical on master (load-flaky tiny-distance walks).
## 2026-11-09 — Click marker leaves at once; a click on a monster keeps its own cursor and click (branch `mouse50`, from master `83f2009`)
- **Roy (09.11):** "It is important that the marker does NOT stay after a click. You click: there is a marker and it does a quick fade-away. And of course if you click on a monster you get the normal mouse cursor on a monster."
- **Changed:** `js/clickmarker.js` (timeline is now a 100 ms pulse and a 200 ms fade, then gone; the linger and the dim "on the way" ring are removed; arrival or a cancel hides it at once), `js/clickmove.js` (`targetUnder()`: RMB on a foe or a talkable person, by hover.js's own state or a 34 px screen check, starts no walk and no marker and is left to the game, i.e. the Guard as in WASD mode; the hover cursor code is untouched), `tests/mouse_move.mjs` (new timing, 3 new checks, default-pref checks now expect `mouse`), `tests/jobs_testkit.mjs` (the `?mouse=0` pin is only added when the test passes its own `mouse=` value), `docs/input/*`.
- **Rule zero:** the marker no longer shows while she walks; RMB on a monster in Mouse mode raises the Guard instead of walking (as before in WASD mode).
- **Verification:** see the commit message and `docs/input/MOUSE_MOVEMENT_TEST_RESULTS.md`.

## 2026-11-09 — Rogue job 1: the winged-boot skill (Hermes' Stride) gives speed only (branch `rogue48`, from master `c723fb9`)
- **Roy (09.11):** "The skill with the icon of the SHOE (boot) of the rogues, in the FIRST job, should only give speed. Not every skill needs to give DMG."
- **Which:** `dash`, Hermes' Stride / הצעד של הרמס (rogue job 1, level 10, bought in the hall; its icon is `weapons.js` icon `dash`, a winged boot with speed lines). The other job-1 rogue skills (Fangs, Backstab, Quickstep Lunge, Flurry, Hydra's Venom, Cutpurse) have other icons and keep their damage; Dark Fog was already utility.
- **Was:** online a 4.5 m dash that struck the first monster (0.8 BEU, a mobility skill: no cooldown by the rules, mana 15 table / half read). **Now (online only):** a self blessing cast on the move, +30% move speed for 8 s (`bless(... speed ...)`, shares the CAPS.move cap with gear), no damage, no projectile, no damage number, no hit star, no dash movement. Same id, slot, price, level, cooldown 5 s (read x.8 = 4 s, the table's), same mana (table cost 15, halved once by `skillrules.js` MANA_MUL).
- **Changed:** `js/online/jobt1data.js` (`T1.dash.beu` 0, `OLD_HITS.dash` removed, new `STRIDE = { speed: .30, time: 8 }`), `js/online/jobt1.js` (online override of `SKILLS.dash`: speed/time/buff/onMove, new he/en/es description that says it gives speed only, new cast: `bless 'stride'`, gold/shadow ring + wind trail + dust shed at the heels while it lasts, no hit star), `js/online/jobtour.js` (the tour plays it as a buff), `js/online/jobs/rogue.js` (the tier-5 mastery's second charge no longer applies to it: it was dead code while the dash had no cooldown, and would have come alive on a blessing), comment in `rogue_data.js`. New `tests/rogue_speed_skill.mjs`; `tests/jobs_t1.mjs` checks the speed effect.
- **Sync / server:** other players see it through the existing skill-cast announcement (`g.onSkillCast`, remote FX shape "aura" now); no new message type. No SQL / schema change, the server only knows `dash` as a price row (`skill_economy`), no damage is pinned anywhere. Saved skill points and the bar slot are untouched.
- **Texts:** no lesson or quest line (`lessons_*.js`, `rogue_quests.js`) names this skill, so none needed a fix; the tooltip/tree description is the skill's own text and has no damage line (damage profile "utility").
- **Rule zero:** (1) online Hermes' Stride no longer dashes or hits; (2) it now has a real cooldown (4 s read; it had none as a "move"); (3) the tier-5 mastery "Hermes' Stride has 2 charges" no longer applies (it never did in play); (4) the campaign dash is unchanged.
- **Verification:** `tests/rogue_speed_skill.mjs` 37/37; `dash_skill.mjs` (campaign) 10/10; `skillsv2_rogue.mjs` 37 PASS, 0 FAIL before the 280 s cut. **New balance-sim failure, left for Roy:** `tools/jobsim_*` counted the dash as a rotation skill, so with it damage-free the rogue sim reads high (tier 1 at level 25: 2.23 vs 1.89 target, +18%; tiers 2-5 +6..23%), which fails the sim gates of `jobs_t1.mjs` / `jobs_rogue.mjs` (they pass on master). `JOB_MUL.rogue` / `ROG_MUL` were NOT retuned (it would silently cut every rogue skill's damage); `node tools/jobsim_all.mjs --tune` is the retune if wanted. BUILD_ROUND untouched, no push.
## 2026-11-09 — Master villages: where the frame goes, and the first cuts (branch `perf48`, from master `c723fb9`)
- **Roy (09.11):** "in the WARRIORS' village the FPS also drops sharply, we need to understand why." Method and numbers: `docs/village-perf.md`, `tests/village_perf.mjs` (draw calls, an exact census of view-pass and shadow-pass draws, casters, per-village updater cost; Elaia and all four villages).
- **Found (software GL, so counts exact, ms relative, no GPU time):** the warrior village was the heaviest of the four in what it owns (199 view draws, 603 shadow casters, 113k shadow-pass triangles; master 340 calls vs Elaia 266); the per-frame CPU of a village is its people (`animateRig` ~5 ms warrior / 3 ms rogue per frame, everything else <0.1 ms); archer / rogue / mage triangles are mostly the instanced forests round them (world code, untouched).
- **Changed (`js/online/mastervil.js` `kit()`, shared by all four):** small props (<0.25 m) cast no shadow in every village, decided before the bake (warrior casters 603 -> 239, shadow-pass triangles 113k -> 60k; archer 420 -> 84; mage 211 -> 63); people animate by distance (every 2nd / 4th / 8th frame within 16 / 30 / 46 m, none beyond, missed time added); glows, motes, banners and people idle beyond 62 m in every village (was rogue only); people carry `rbCull`; the warriors' 4 decorative dummies are baked (calls 340 -> ~310).
- **Existing behaviour changed (rule zero list):** (1) small props in warrior / archer / mage villages no longer cast a shadow (as rogue already); (2) village people breathe at 30 / 15 / 8 Hz by distance instead of 60; (3) banners, glows and people are idle beyond 62 m of the hall in all villages. Layout, NPCs, quests, entrances, colliders, lamps, hall people unchanged. No server change, no BUILD_ROUND bump.
- **Unproven:** the real GPU cost; face-decal / outline draws per person (~5 draws a person) and the forests' shadow-pass triangles are the next candidates and were not touched.
## 2026-11-09 — Mouse movement mode: right-click to move, WASD kept as the legacy mode, OFF by default (branch `mouse48`, from master `c723fb9`)
- **Roy (08.11):** "movement WITHOUT AWSD. Movement becomes mouse-only"; brief `skillrefs/SerpentsOath_Mouse_Movement_Only.md`; the destination marker "needs to change a little to fit our game".
- **Audit (docs/input/):** G is NOT free (online: Guild window; campaign: the new-skill key pool), so no key was reassigned: Guard already has `L`. The game had no pathfinder; position is client-predicted and broadcast at 5 Hz by `realtime.js`, so no server work.
- **Added:** pref `controlMode` `'wasd'` (default) | `'mouse'` (Settings > Controls > Movement; `?mouse=1/0` for one page; the one constant to flip the default is `prefs.js DEFAULT_CONTROL_MODE`). New `js/clickpath.js` (pure: terrain pick, snap <= 1.2 m, straight walk or one bounded A*, follower, throttle), `js/clickmarker.js` (the marker redrawn in pixel art: gold double chevron over terrain-conforming rings, one pooled instance, spawn 130 / linger 420 / fade 180 ms), `js/clickmove.js` (controller; feeds the game's own `ctl.move`, so Movement V2, sprint, roll, slopes, collision are unchanged). `input.js`: `keyMove`, `rmbHook`. `main.js`: wiring and a Settings row. First-use notice he/en/es.
- **Mouse mode only (rule zero list):** WASD/arrows do not walk her; the right button moves instead of guarding (Guard stays on L); mounts and boats still use the keys; RMB on another player still opens the player menu. With the default nothing changes but one added Settings row.
- **No server / SQL / message / save / key-table / BUILD_ROUND change; camera untouched; no push.**
- **Verification:** `tests/mouse_move.mjs` (unit + live campaign and online dev start) and the movement/input suites: see `docs/input/MOUSE_MOVEMENT_TEST_RESULTS.md`.
- **Left out:** click-driven mounts/boats, click-to-attack/interact, a path preview line, Mouse4/5 defaults.

## 2026-11-08 — Vitals: per-job HP/MP growth, half-cost skills, a cheap potion ladder in every temple, quantity on buy/sell, hover stats in shops (branch `vit47`, from master `25381ef`)
- **Roy (08.11):** "MANA must grow with levels, and HP too, like MapleStory (wizard / warrior / rogue / archer); skills at least 2x cheaper in mana; every kind of mana and health potion sold in every city; mostly flat amounts, a bit of percentage, but cheap; a QUANTITY on buy AND sell; HOVER an item in the shop to see its STATS."
- **Changed:** new `js/vitals.js` (the growth model, `docs/vitals/growth.md`): from level 10 (first job) HP/level warrior 23, rogue 19, archer 18, mage 13; MP/level 8, 11, 12, 24; the neutral blend (100+18(L-1) / 50+8(L-1)) stays for level 1-9, the campaign and `monsterDmgLevel` (pacing untouched).
  `skillrules.js` `ruleMana` halves every skill's mana in one place (basic attacks stay free, ultimates 250 -> 125; `weapons.js` applies it to old and new skills); regen + 0.2% of max MP per second.
  `potions.js`: same 20 ids, tiers 2-9 flat-first (+12% HP / 15% MP), tiers 1 and 10 the percentage ones, price by tier only (3-12 drachmas HP, 4-15 MP), `stockFor` = all ten tiers in every temple (a tier above her level greyed "From level N").
  New `js/shopqty.js` (-, number, +, +10, Max, total; Enter, PageUp/PageDown) in `ui.js` openShop and `sellwin.js`; `shops.js` `qtyOffers`/`buy(npc,key,qty)`, `jobshops.js` and the riding trader forward it. `ui.shopTip`: the satchel's hover card (with the worn-gear comparison) on mouse hover, keyboard focus and the controller's Y.
- **No server / SQL change.** Same potion ids (already in `private.ac_items`), no HP/MP bound exists server-side, no new message. Online max HP/MP follow the job through the stat layer (`online/stats.js` `job`, re-clamped on a job change). Possible only: a big potion purchase (up to 999) can trip the anticheat `item_rate` FLAG (a GM flag, never a refusal).
- **Existing behaviour changed (rule zero list):** (1) a WIZARD has less max HP from level 10 (-2% at 10, -17% at 30, -24% at 100, -27% at 300; the only reduction), warrior / rogue / archer pools rise; (2) every skill costs half mana, ultimates 125; (3) mana regen is higher; (4) potions are far cheaper and tier-priced; tiers 2-9 heal a flat amount + 12%, so a hero far above a band heals less than the old 42-56%; MP flats differ slightly; (5) every temple sells all ten tiers; (6) the sell price (half) follows the lower price; the riding trader sells at the cheap price; (7) X typed in a shop number field no longer closes the shop; Enter / double-click in the sell window sells the chosen quantity (default 1); the sell-window intro text and the potion tooltip wording changed.
- **Tests rewritten for the new numbers:** `tests/potions.mjs` (ladder, stock, prices), `shop_sell.mjs` (intro text), `skillsv2_runtime.mjs`, `jobs_warrior.mjs`, `jobs_rogue.mjs`, `jobs_archer.mjs` (ultimate 125, halved manaFor). New `tests/vitals.mjs` (pure + live campaign and online).
- **Verification:** vitals 83/83 (pure + live campaign and online), potions 71/71, shop_sell 70/70, shop_fixes 40/40, shop_fast 58/58, gamepad 121/121, inv_use 54/54, r33_inv 73/73, jobs_stats 72/72, jobs_mage 159/0 (timed out at 900 s), skills_cd, skillsv2_wizard / warrior green. Known failures unchanged: skills_combat BEU x4 (same on master), online_balance stalker 292 vs 289, online_stats needs docker. jobs_warrior/rogue/archer full runs exceed the time limit here: the 250 -> 125 pins were edited, not fully re-run. Screenshots `previews/vitals-*.png`.
- **Left out:** per-class potion weights, a quantity chooser for gear/skills (single items), BUILD_ROUND bump, any push or release.

## 2026-11-08 — Maple-style monster knockback: a damage threshold per monster, ON by default with a kill switch (branch `kb46`, from master `bd5ee7d`)
- **Roy (08.11):** the MapleStory knockback spec (`skillrefs/SerpentsOath_MapleStyle_Knockback_System.md`), shipped in the next release, enabled.
- **Was:** `Enemy.damage` shoved a monster ~1.3 m (heavy blow ~2.1 m) on **every** hit whatever its size; bosses a little (boss.js x.3).
- **Changed:** new pure `js/knockback.js` (body x rank thresholds in units of `refHit(level)` = a level-matched Normal weapon's plain blow, so they follow the damage curve and never the monster's HP;
  deterministic `decide`: `resolved >= threshold` on ONE hit, DOT / killing blow / `knock: 0` never, boss poise, stationary / flyer no translation, busy states, immunity window, resistance, explicit `o.push`).
  `entities.js`: `Enemy.kbHit / kbApply / kbFx` wrap the two old shove lines (slide 0.4-1.2 m through `moveBy`, dust, a short recovery in the existing `stagger` state, AI / aggro / cooldowns kept).
  `prefs.js` `monsterKnockback` (default on), `online/bestiary.js` row field `kbH`. Docs `docs/knockback/00-06` (table of every monster in 02), `tests/knockback.mjs`.
- **Switch:** `?kb=0` (one page) or the pref; off, the old lines run exactly. Online: the monster's runner decides in `Enemy.damage`; the slide reaches other pages through the existing monster sync. No new message, no DB write, no schema, BUILD_ROUND untouched, camera untouched.
- **Existing behaviour changed (rule zero list):** (1) a hit under the threshold no longer shoves or hops a monster; (2) bosses and giants are no longer shoved; (3) turrets and flyers never translate, and a hit during a move / stun / spawn / charge no longer pushes;
  (4) a slide gives a recovery beat (existing `stagger` state) to a free chasing monster; (5) a skill's later lines are tested alone. Damage, EXP, drops, stun, stagger rules, the 30 percent flinch layer: unchanged.
- **Verification:** see `docs/knockback/04_TEST_PLAN_AND_RESULTS.md`.
- **Left out:** a settings-menu button, a painted 2D streak per knockback, per-row `T.kb` overrides (supported, none used), a 50-monster load test, any release or version bump.

## 2026-11-08 — Early-area scenery: waterfalls, a gorge, an olive hill, an aqueduct, a sea stack, a grotto, a hot spring (branch `scenery46`, from master)
- **Roy (08.11):** "maybe even add some waterfalls and interesting geography in the first areas too, so there is somewhere to look."
- **Changed:** new `js/sceneryland.js` (9 features as pure numbers: cliff terraces + plunge pools + streams, slot gorge with brook, terraced hill, ridge,
  sea stack, knolls, spring basin) and `js/scenery.js` (their looks as world features: animated stepped waterfalls with foam/mist, rope bridge deck,
  olives and dry-stone walls, aqueduct arches, grotto glow). `terrain.js`: 4 hooks (`initTerrain` defines them, `heightAt`, `waterAt`/`waterLevelAt`,
  `buildClear`); `poi.js`: `registerScenery(g)` and the falls' sound lines join the river loop. Positions and how-to in `docs/scenery.md`.
- **Same in campaign and online**, constants only; the chunk worker replays `init` so it holds the same ground. Roads, place rings and every placed spot
  keep their exact ground (tested). No cache keys exist for terrain, none bumped. No server/DB change, BUILD_ROUND untouched, camera untouched.
- **Verification:** `tests/scenery.mjs` 74/74 (both modes); chunk_worker 45/45, roads_octilinear, map_marks, map_coords, minimap_north, map_icons, startisle_spawns,
  mastervil_live all pass; jobs_places 73/74 and mapicons 49/51 with only the known failures (Elaia shelves; crowded Elaia zoom).
- **Existing behaviour changed (rule zero list):** (1) `heightAt`/`waterAt`/`waterLevelAt` now differ from master inside the nine footprints (and up to ~25 m round
  them); nowhere else; (2) `buildClear` keeps crags (and so rugged ground) away from the footprints, which shifts crag terrain within a few tens of metres of them;
  (3) `g.claims` gets the footprints, so planners, spawner, fences and vehicles keep off them, and `chunks.reserve` keeps wild trees off them; (4) the river ambience
  loop also plays near the falls, gorge brook and spring; (5) a rope-bridge deck is registered (`T.addDeck`); (6) the online spur roads are unchanged but sit
  19+ m from the temple falls, whose edit bends their verge by <= 0.25 m outside the inner footprint.
- **Left out:** world-map vista marks (a mapicons risk for no gain), a webm, any new audio asset, anything past the early country.

## 2026-11-08 — World life: camps, fights, patrols and points of life between the places (branch `life46`, from master)
- **Roy (08.11):** "before you prepare the files, add a few things that happen on the map (many monsters, one with the other, maybe..) because it is a bit boring from point to point."
- **Was:** between the towns, hamlets and caves the road held only `mobspots.js` packs and the road director's random encounters; nothing to see for hundreds of metres.
- **Changed:** `js/online/worldlife.js` (new: the TABLE of 33 scene templates, the deterministic layout along the roads, the poses of the cosmetic loops; node-safe),
  `js/online/worldlifeplay.js` (new: the runtime, `g.wlife`), `mobspots.js` (+5 lines: scenes are offered as spots, ticked, filled), `entities.js` (+1 line in the idle state),
  `tests/worldlife.mjs` (new), `docs/worldlife.md` + `docs/worldlife-map.svg` (the table, the rules and the map of every scene). Layout today: 103 scenes (point 49: cart 13,
  ambush place 14, standing stones 13, shrine 6, hermit 2, sleeping guardian 1; camp 12: bandit 7, satyr 3, revelry 1, infested cart 1; den 14: wolf 8, harpy nest 1, centaur herd 5;
  skirmish 17: two-sided duels, baited mule/boar, chases of a deer or hens; patrol 11), 82 of them within 2300 m of the first towns. Species and levels are the bestiary's rows
  of the land's band (Elaia 1-6, Attica 7-11, rings 12-22...), nothing invented; camps and bandit patrols carry a leader at +4. Scene monsters are ordinary authority-owned monsters
  (`wl:<scene>:<window>:<place>`, `sp.make`, `_netSp`, woken 30-95 m, killed for normal EXP, rested, refilled by window); skirmish/dance/orbit/patrol/sleep are idle poses
  that are pure functions of `worldSeconds` (the same on every page); within 18 m they stop and look at her, a blow or touch ends them for that monster. The road ambush
  reuses `encounters.trigger('ambush')`; props reuse `props.js` makers, `g.addChest`, the NPC pipeline (`g.S.npc`/`g.S.say`) and the critters.
- **Not changed:** the network protocol and server (no new message type, no DB), `WILD_CAP` (180, shared with the spots), the spot tables and rings, the bestiary, levels,
  MOB_RULES (under 30 nothing aggroes by sight), EXP/drop rules, encounters.js, BUILD_ROUND. No new art, models or sounds. Not done: scenes beyond 3200 m of the first towns,
  sounder / lamia ruins / harpy duels are in the table but the layout drew few or none of them (the band's rows decide), damage between the monsters (the fights are a pose).
- **Existing behaviour changed (rule zero list):** (1) `MobSpots.near()` also returns the scenes as spots, so `tick` wakes them and counts them against `WILD_CAP`
  (the cap is shared, the room for plain spots near a scene is smaller by the scene's pack); (2) `MobSpots.fill` hands scene spots to `WorldLife.fill`; (3) an idle monster
  with a `netId` asks `g.wlife.drive` first (it returns false for everything that is not a scene monster, so no other monster changes); (4) the road shows more things
  (props, camps, tents, chests, a hermit, shrines, stones) and monsters standing in packs/fights/patrols within 3200 m of the first towns; (5) the road ambush can
  spring at the marked places (same `encounters.js` code, level 7+, once in 40 windows per place, only when the encounters' own checks pass).
- **Verification:** `tests/worldlife.mjs` 43/43 (tables 21, live 22) (valid ground, bestiary rows at their own levels, levels rise outward to 2500 m, first ground gentle,
  worst gap with no scene within 100 m of a road 210 m, wild never over 180, skirmish start/stop/restart/blow/kill, patrol walks, props/chest/hermit, ambush once,
  CPU 0.04 ms a frame with 9 scene monsters awake, first look 2.7 ms, layout 34 ms once, no page errors). Previews `previews/worldlife-camp|skirmish|patrol.png`.
  Existing: mob_rings 26/0, mastervil_live 25/0, online_mobs 62/1 (`scale`, known on master), online_bestiary 40/1 (section 5, known on master).
## 2026-11-08 — Movement V2: acceleration/braking, capped turning, stride that follows a stop (branch `move45`, from master)
- **Roy (08.11):** operate the Movement/Physics Overhaul brief (`skillrefs/Movement_Physics_Overhaul.md`); camera angle must stay exactly as it is.
- **Was:** her ground velocity jumped 0 <-> full speed in one frame (`entities.js` `iceStep`, `k = 1` off ice), the heading took 250 ms to 90 % at any angle
  (`1 - .0001^dt`), `anim.moving` flipped with the key and the stride's speed estimate (14 /s) lagged a speed that changed in one frame.
- **Changed:** new `js/movement.js` (flag, profiles, dt-exact velocity law, wrap-safe capped heading); `entities.js` routes the plain walk, sprint, guard, rope-drag
  and walk-through-a-blow through it (`iceStep` profile, `turnTo`, `mvPost`: stride stays up while braking, cosmetic lean); `models.js` two hooks (`gaitK`, `lean`);
  `prefs.js` pref `movementV2` (default on); `main.js` one line for the dev-only Movement Lab (`?movementlab=1`, `js/movementlab.js`).
  Rollback: `?mv2=0` or `setPref('movementV2', false)`. Docs: `docs/movement/` (AUDIT, ARCHITECTURE, TUNING_GUIDE, TEST_REPORT, REGRESSION_CHECKLIST, CHANGELOG, BASELINE.json).
- **Not changed:** every speed (steady speeds identical, tested), skills, dashes, rolls, knockback, cooldowns, hitboxes, collision, ice, swimming, mounts, the online
  protocol and server, the camera angle/pitch/zoom/yaw and its follow law, BUILD_ROUND. Not done: flight, IK, secondary motion, online reconciliation (docs/movement/ARCHITECTURE.md).
- **Existing behaviour changed (rule zero list):** (1) off ice, her speed now ramps (run 90 % in ~110 ms, stop to 10 % in ~100 ms, ~0.23 m glide at a run, ~0.46 m at a
  sprint) instead of stepping; (2) the heading catches up in ~130 ms with a turn-rate cap instead of 250 ms; (3) after a release the legs keep stepping until the glide ends
  (`anim.moving`/`run` stay true ~100 ms, so online peers see walk/run that long); (4) a small cosmetic lean (<= .09 rad) into starts/stops/turns;
  (5) the stride's speed estimate follows speed changes closely for her only (`gaitK`); (6) pressed flat against a wall she keeps no momentum; (7) after a roll or a
  non-walking skill she starts walking from rest; (8) `tests/orientation.mjs` now holds keys for game time, not wall time (it was load-fragile); other tests untouched.
- **Verification:** `tests/movement_v2.mjs` (36 checks), `tests/movement_baseline.mjs`; dash_all, multihit, walkatk, shift_run, minimap_north, sec_takehits, netaudit_ping,
  mastervil_live, startisle_flow, motion, r33_physics, orientation green; jobs_t1 / runpose failures are identical on the untouched base (docs/movement/TEST_REPORT.md).
## 2026-11-08 — Orientation 2: camera back to PI/4, the MAPS turn with it (branch `orient45`, from master)
- **Roy (08.11):** "The camera is NOT straight! The viewing angle must stay exactly as it was (like MU Online); only the orientation of the MAP may change."
- **Changed:** the `orient44` camera change is undone: the eleven files it touched (`main.js`, `chunks.js`, `water.js`, `farisles.js`, `worldpal.js`,
  `interiors.js`, `spawner.js`, `online/masterarea.js`, `online/mastervil.js`, `online/statue.js`; `js/view.js` stays but now `VIEW_YAW = PI/4`) are
  byte-identical to the tree before the merge (`git diff 5bd4e31^1 -- js` lists only the map files below + view.js). The minimap and the
  world map are now drawn turned by `VIEW_YAW`: map-up = the way W walks (north-west in world axes), A left, S down, D right. `ui.js`
  (`updateMinimap` rot = VIEW_YAW; big map: the picture is turned round its centre with `M.at(u, v)` / `M.uvAt(x, y)` for markers, readout,
  teleport click, centring, zoom keeps its point; the clamp uses the turned box), `maps.js`/`waypoint.js`/`partymap.js` (minimap marks get
  the same turn; the world map's mark placement and right-click go through `M.at/uvAt`), `style.css` (N marker's letter counter-turned,
  `.rose` compass: arrow turned to true north, upright N at its tip). Labels and icons stay upright; the cached terrain raster is only drawn
  rotated, not re-rendered. True north (-z) is up-right on both maps (compass).
- **Also (turned-layout fallout, `mapicons.mjs` went red):** `mapArrange` flips a town's trade row above its sign when it would sit on another place/row, extra spread-ring radii, spacing by an icon's larger side; style.css: with a fine pointer only the icon sprite takes the mouse (touch keeps its 44 px box).
- **Tests:** `orientation.mjs`, `minimap_north.mjs` rewritten for the new truth (W moves up on the screen and on both maps, ...); WD/SA made
  steady (hold 1.2 s, measure the last 0.5 s, from an open spot); new `roads_octilinear.mjs` (all road legs are multiples of 45 degrees on the turned view).
- **Not changed:** world coordinates, saves, server, roads, streets, BUILD_ROUND. Doc: `docs/orientation.md` (final decision).
- **Existing behaviour changed:** the minimap and the big map are no longer north up; they are rotated 45 degrees (the N marker / compass says where north is).

## 2026-11-08 — Orientation: W walks north, the screen is the map (branch `orient44`, from master)
- **Roy (08.11):** W should go north, S south, WA north-west; the minimap/map and the movement were out of sync; paths only at 45 degrees.
- **Was:** north = -z (both maps, north up), but the camera yaw was PI/4 (stood south-east, looked north-west), so W walked north-west and the
  screen was a diamond view of the map. The player cannot rotate the camera (nothing writes `g.cam.yaw`). The roads were already laid in the
  eight world directions (terrain.js `octiRoad`, round 23), which held on screen only because of the 45-degree yaw.
- **Changed:** new `js/view.js` (`VIEW_YAW = 0`): the default camera now stands south and looks north (screen up = north, right = east), so
  W/A/S/D/WA/... walk N/W/S/E/NW/... and the north-up minimap and big map are the screen. Everything that assumed the old yaw takes it from
  view.js: the ground, water, far-isle and leaf shaders' pixel grid (identity at yaw 0), `masterarea.js` / `mastervil.js` VIEW (same look on
  screen), `statue.js` facing + fallback side, `interiors.js` camSide, `spawner.js` findSpot. Doc: `docs/orientation.md` (incl. the Part 2 plan
  for non-octilinear town streets/lanes: not implemented). Test: `tests/orientation.mjs` (36 checks, campaign + online).
- **Not changed:** world coordinates, saves, online positions, server, roads, BUILD_ROUND; the minimap stays north up (existing rule, minimap_north).
- **Existing behaviour changed:** the default view is straight-on (south to north) instead of diagonal; keys walk along the map axes;
  buildings' lit/shaded faces appear turned 45 degrees (sun is a world constant); the terrain/water pixel texture is now axis aligned on
  screen (as before in intent); master areas' gate is south; statue faces south.

## 2026-11-08 — PING no longer reads the main thread's stalls as network time (branch `ping43`, from master)
- **Roy (08.11):** playing online alone, the PING next to the FPS jumps to ~200 ms again and again.
- **Measured (headless, stand-in server, 2x45 s idle + walking, long tasks + every timer callback timed):** the ping is a Phoenix
  heartbeat answered 1 ms away, but it is *read* in a websocket message task that runs only when the main thread is free; every
  long frame / GC / chunk build between send and read is added to it (a 250 ms spin read as 305-580 ms, in the test below).
  The online layer's own periodic work is cheap: autosave (`saveRecord` + JSON, 17 KB) 0.5-2 ms every 20 s (+ a 10-15 s save gap),
  social poll / progress report / party ticks / ping timers each < 25 ms, no timer of the page over 50 ms. The stalls seen are inside
  the frame loop (rendering/update, 60-300 ms on this shared swiftshader machine, not periodic, not tied to the 20 s saves).
- **Changed:** `js/online/realtime.js` startPing: a 50 ms beat notes when the main thread was last alive; an answer handled in the
  tail of a stall can have arrived no earlier than that, so PING.ms = (last alive - sent) + half a beat, never above the plain
  difference. No stall: the plain difference as before (a real 200 ms link still reads 200). `js/netping.js`: `PING.raw` (plain
  difference), `PING.stalled` (answers delayed by the page; kept in the netdiag rows as `pingRaw`, `pingStalled`), `PING.beat`.
- **Not changed:** the ping frame, interval (2 s), timeout, what is sent, any save/broadcast interval or payload, gameplay timing, server.
- **Existing behaviour changed:** the shown PING (HUD, F3, copy line, F4) is lower than before during stalls; when a stall and a
  slow link coincide only the part before the stall is shown (PING.raw has the rest). Tab hidden: no correction.
- **Left (client cannot fix):** the real Supabase round trip (region, ISP, Wi-Fi) and frame stalls of the game itself (a separate job).
- **Test:** `tests/ping_spikes.mjs` (stall injected right after a ping leaves; real 200 ms link delay still shown; autosave < 25 ms;
  no page timer over 50 ms in 25 s). `netaudit_ping`, `save_ambiguous`, `sec_takehits` still pass.
## 2026-11-08 — Rogue master's village: cheaper to draw (branch `rogperf43`, from master)
- **Roy's PC:** ~20 FPS in the thieves' quarter only. **Measured (headless SwiftShader, draw calls/counts only; GPU fill-rate NOT measurable):** draw calls 262 (warrior 340, archer 285, mage 227), 6 point lights (the fixed lamp pool, same everywhere), updater 0.9-1.4 ms; the rogue village had 359 shadow-casting meshes and 22 additive glow sprites + 3 transparent point layers drawn at any distance. No CPU or draw-call outlier found, so the real GPU cause is **inferred** (shadow pass over many tiny props, additive/transparent overdraw, daytime lit lamp pool from the mood's night .3); it could not be confirmed without a GPU.
- **Changed (`js/online/mastervil.js`, rogue B only via `lean: .25`):** meshes with bounding radius < .25 m stop casting shadows (359 -> 98 casters); the fire glow sprites and mist/firefly points are hidden, and the village's animation loop (flames, smoke, motes, villagers) pauses, while the camera is more than 62 m from the village. Nothing else (lights, mood, grade, geometry) touched.
- **Test:** `tests/rogue_village_perf.mjs` (budgets for calls, lights, shadow casters, sprites, points, updater, far-hiding). `mastervil_live.mjs` 25/25. `jobs_places.mjs` 73/74: the campaign "same shelves at Elaia as master" check fails (online-village code does not touch it; not investigated).
## 2026-11-08 — The masters say WHY there is no lesson; Chiron always shows the Herald's Road (branch `masters42`, from master)
- **Roy (08.11):** "The masters must say WHY there is no lesson. You cannot leave the player wondering why things do not work for them." (quest-audit.md: the lesson masters showed nothing below level/tier; the Herald's Road gate was told only when it opened.)
- **Added:** `js/online/masterwhy.js` (pure): every offer a master can give (63 lessons, 20 ultimates' trials, Atalanta's 2 arrow quests, the rank quest Iphigenia gives) with its gates read from the same tables; `talkMaster` (jobplaces.js) adds one menu entry "What can you teach me?" when the master offers no lesson, and she answers in her own voice (he/en/es): job tier, level (with the player's current one), or the lesson that must come first (named); the 3 nearest, the rest counted. Also: a master of her second job (switch the path active), a mage at the other door (Iaso / Damnameneus teaches hers). Chiron: "The Herald's Road (locked)" (`option(p, true)`) with the reason (job sworn / job 2 / level 40, what she has), the normal entry once open.
- **Not changed:** when anything is offered, quest logic, levels, rewards, q_rise, the rogue sneak, the masters' own on-click "too early" lines, other callers of `heraldRoad.option` (a master still shows it only when open).
- **Test:** `tests/master_why.mjs` (static: every offer x every gate; live: Hippolyta, Chiron). `jobs_mobility.mjs quest`, `quest_prereqs.mjs` still pass.
## 2026-11-08 — Map icons: the Hall of Wizard's own sign; the Den on the map from the start (branch `icons42`, from master)
- **Roy (08.11):** icons on the map share a glyph with the Hall of Wizard; and the Den of Autolycus should show from the start.
  Collisions found (same sprite): `hall_mage` = `next` (the goal) = `alchemist` (all `star`); `hall_warrior` = `weaponsmith` (`dual`).
  Left alone, reported: `armourer` = `giant` (`helm`), `next` = `alchemist` (`star`). `js/ui.js`: new `moon` sprite (pale-blue
  crescent and a gold star) for `hall_mage`; `hall_warrior` now `axe` (an existing sprite, no new art). `js/online/jobplaces.js`:
  all four halls register `T.PLACES` at once (the den too), so its marker is on the world map and minimap from a fresh character;
  `h.known()` and `denKnown` still gate the quests' targets. `tests/jobs_places.mjs` "the Den is not (yet) on the map" is now "on the
  map from the start". New `tests/map_icons.mjs` (glyphs distinct, den marker present; sheets in previews/map-icons-before|after.png).

## 2026-11-07 — Skills reference look, second pass: gold (branch `skillvfx41`)
- **Roy / coordinator:** the cast rings read pale and small. Now: ring in warm ember gold with a brighter gold rim and inner line
  (white-yellow only at the heart), 1.5x the radius, class tint a light lean (60% of before); the crescent slash, the hit ray burst
  and embers use the same gold row by default (`Fx2D.goldRow`); `Kit.flash` starburst leans 45% to gold. Look only; `tests/skillvfx.mjs`
  still passes (numbers byte-identical, nothing longer, budgets). The crescent no longer takes the skill's element colour.
  Preview harness: `--close 1` (closer camera, no damage numbers, no plates), `--name`.

## 2026-11-07 — The rogue's den sneak: known den, visible start mark, clearer text (branch `fix41`, from master)
- **Roy (07.11):** 55 m out of the rogue village toward Athens he saw nothing for q_job_rog_1's sneak step (no mark, no dogs, no message).
- **Cause:** the sneak's start is `startOf(spotFor(q, s))` and spotFor needs `T.PLACES.den`, which only `showDen()` creates (after
  talking to Chiron). A character who got to the rogue another way had no den: no start, no target, no hall on the map. Also
  nothing stood at the start in the world (only the tracker's arrow / the followed quest's mark within 90 m).
- **Changed:** `js/online/jobplaces.js`: an updater calls `showDen()` once the rogue's q_job_rog_1 is on, or she is within the
  den's radius + 30 m (the village); hidden as before for everyone else. `js/online/jobquests.js`: a gold ground mark (the
  quests' own `GoalMark`) at the sneak's start while the step waits there (gone once the sneak starts, back when a dog sends her
  back; not doubled when the tracker already draws it); the step text (he/en/es) now says to go to the mark, sneak between the
  dogs to the chest, and return to the mark if one barks.
- **Tests:** `tests/rogue_sneak_start.mjs` (den known, spotFor, mark, 6 m toast, 3 dogs, caught -> mark back, village entry).
## 2026-11-07 — Quest clarity audit: every step says where and what (branch `quests41`, from master)
- **Roy (07.11):** "all quests must be far clearer ... you cannot do a quest almost to the middle and then discover you must talk to Chiron to see something there."
- **Audit:** `docs/quests/quest-audit.md` (all 207 quests; table of problems, fixes, what is left for Roy). The only hidden place is the Den (rogue first-oath sneak: branch fix41 fixes it, not touched here).
- **Changed (step TEXT only, he/en; logic, markers, levels, rewards untouched):** q_four_paths (job step names the four halls and "ask its master for his trial"), q_second_oath (Chiron's square; the hall of another job and the "Second Oath trial" menu entry),
  q_job_war_1 trial, q_job_arc_1 gourds, q_job_mag_1 braziers 2-3, q_oath_rogue sneak, q_oath_mage brazier 2, q_arrows_scythian ranged, q_arrows_hydra venom sacs, q_job_arc_5 scorpion, q_job_rog_3 assassin, q_job_rog_4 flee, q_job_rog_5 argus, q_hermes (each now names its place).
- **Not changed (needs Roy):** q_rise is never offered online (story chapter never runs); the lesson masters show nothing below level/tier; the Herald's Road gate is told only when it opens.
- **Test:** `tests/quest_prereqs.mjs` (static, node): places exist, he/en texts, hidden-place rule, from-prev chains, the clarified texts keep their place names.
## 2026-11-07 — Skills: the reference look in the shared VFX helpers (branch `skillvfx41`, from master 1dc61e5)
- **Roy (07.11):** "the skills still do not look good ... read the skills MD, I sent references; they MUST stay fast." References:
  golden crescent slash with a white-yellow core, glowing laurel / Greek-key ground ring flaring under the caster, ember shards.
- **Changed (look only, central):** `js/fx2d.js`: ground rune ring flare at every non-basic cast (own, remote, trailers), solid
  crescent slash (core + trailing sparks) for arc skills, ray burst + embers on every skill hit, class tints (warrior bronze-gold,
  archer green-gold, rogue violet-bronze, wizard blue-violet-gold) and a warm white core in the palette rows, low-tier thinning;
  `js/skillkit.js`: warmer starburst with ember pixels (flash / impact), dashed rune band on shock rings. `docs/skills/vfx-audit.md`
  has the audit. NOT changed: any skill record, damage, range, cooldown, cast / recovery / hit time, projectile speed, name, the
  192-skill brief (a proposal), packs' own looks, hitfx.js, basic-attack trails, CUSTOM bluearc recipe, remotefx pieces, network.
- **Verified:** `tests/skillvfx.mjs` (all skill records + 96 catalog entries + job table byte-identical to the pre-change hashes in
  `tests/skillvfx_numbers.json`, campaign and online; no 2D effect longer than before; at most +4 sprites a cast; pool cap;
  effects CPU a frame vs the old tree); `tests/skillvfx_preview.mjs` makes `previews/skillvfx-before|after.png` and a webm.
## 2026-11-07 — Outer monster rings round the early towns, levels 12-22 (branch `mobs41`, from master)
- **Roy (07.11):** monsters stop at level 10-12 round the first towns while players arrive at 16+; wants more monsters and more types there.
- **Changed (online only; `js/online/bestiary.js`, `tests/mob_rings.mjs`, `docs/monsters/early-ring-levels.md`):** two new bands, `attica_out`
  (12-16, Hymettus and Parnes Foothills) and `attica_far` (17-22, Marches of Kithairon), 18 new species on existing bodies (satyr, wolf, harpy,
  boar, road bandit, centaur, lycan, scolopendra, stymphalian, lamia, trapdoor spider, gryphon; tinted and renamed, no new models); `RING` /
  `ringAt`: round Athens and Piraeus (from 450 m), the Temple (700) and Elaia (800) the level that picks the species is lifted along a ramp
  11 -> 22 over what the land says (never under it), the ring bands win ties there, fading out within 350 m of any other level 10+ anchor
  and 1450 m past the ring's start.
- **Existing behaviour changed (and why):** (1) inside the rings the species chosen differ (ring bands instead of Attica / Dead Heroes / Isthmus
  kinds, higher levels): that is the ask. (2) `bandAt` gained an optional 4th argument `raw` and returns the lifted level; `seaBandAt` asks for the
  raw one, so sea packs are as before. (3) `caveOf` passes its settled band to `listAt` (new `o.band`), so a cave in a ring is all one band.
  (4) the anchor-fallback in `anchors()` skips ring bands. Not touched: onlineLevelAt, shops, quests, mobspots/zonecount/mobs (densities,
  caps, `WILD_CAP`), campaign, any existing species' stats, EXP formula.
- **Tests:** `PORT=<p> node tests/mob_rings.mjs` (tables + a live headless online page); `tests/online_bestiary.mjs` still passes except
  section 5 "the same spot on both pages", which fails identically on master (pre-existing, unrelated).

## 2026-11-07 — Boat arrival camera fix and coordinates on the big map (branch `fix40`, from master d957fa2)
- **Roy (07.11):** (1) after sailing from Prote to Elaia's quay he saw only water until he left and re-entered the area;
  (2) show the hero's x,z (and the cursor's world x,z) on the big map.
- **Root cause (1):** `js/online/startisle/voyage.js` sail(): the boat scene's per-frame updater kept calling `S.camTo`
  (manual camera, aimed at the boat sailing on out at sea) until `busy` cleared, i.e. through the whole final fade-in, after
  the `S.camFollow(20)` on arrival. The camera ended in manual mode ~4.5 km from her (terrain and chunks around her were
  fine). Fix: a flag set at arrival makes the updater stop steering the camera. Nothing else in the voyage changed.
- **Feature (2):** `js/ui.js` openMap: a small `.mapxz` readout inside the map view (bottom right; her `You x .. z ..` follows
  her with the map's arrow, the `Cursor x .. z ..` follows the mouse and clears on leave); `style.css` `.mapxz`; labels
  `UI.mapAtMe` / `UI.mapAtCur` (he/en/es) in `js/i18n.js`. Works for the world map and the island map (same openMap). The
  minimap tooltip was not touched.
- **Tests:** `tests/voyage_arrive.mjs` (fails on master: camera manual, 4.5 km away; passes now), `tests/map_coords.mjs`.

## 2026-11-07 — Job trailers: the look (branch `jt2`, from master after jobtrailers)
- **Roy (07.11):** the first job trailers looked weak (tiny figures in an open meadow, a distant boss, almost no visible skill
  light); he wants them like the game's launcher trailer: 2-3 skills of the profession against monsters and a boss, impressive.
- **Changed (the look only; `js/jobtrailer.js`, `js/jobtrailer_data.js`, this ledger):** (1) stage: while the trailer plays the
  foliage within 30 m of the stage is sunk out of sight (chunk instance matrices, restored exactly on close; a few far trees
  stay on the horizon; the meadow layer is hidden; no world data touched), the stage search now prefers ground with no walls
  or houses round it, the sky is held at the golden hour (18.3, `sky.hour/frozen`, restored) and the rain is held off
  (`weather.force/want/k`, restored); a warm soft-light grade, a contrast/saturation lift and a vignette sit in the `#jt`
  overlay only. (2) camera: scripted shots (`CAM` in the data file: low and close on her, a push-in on the first skill, an orbit,
  a wide side view as the boss walks in, a low shot up at him over her shoulder, a push-in on the last blow, a pull-up for the
  card), the camera turns with the line from her to the fight and fits both of them in frame, never nearer than 6 m to her (the
  game's near plane is 4 m); pack and boss now start 8-12 m / 15 m away and are tethered to 6.5 / 7 m so they stay in frame;
  the title card moved to the sky. (3) FX: ground rings, a lamp, a screen flash and brightness pulse at every blow, sparks, a
  stronger shake, and the trailer's own remote-fx instance with raised caps (`RFX.*`, restored) so the skills draw in full; the
  skills, damage, stats, requirements card and hooks are untouched.
- **Kept:** length (about 22 s on screen), slow motion on the hits, title card (he/en/es), the requirements card, Esc skip.
- **Verification:** `node tests/jobtrailer.mjs` (see the commit); frames reviewed by eye (`previews/jobtrailers2.png`,
  `jobtrailer2-<job>.webm`).
- **Weak points:** see the report: flat ground colour under the golden light, hero is a small figure in the boss shots, stage
  search is per place so a cluttered spot still falls back to the nearest clear patch.

## 2026-11-07 — Every offensive dash shorter and first-monster-only (branch `dash2`, from master after playtest2)
- **Roy (07.11):** "every skill that is a DASH: make it shorter, EXCEPT the pure-mobility skills (the level 40 or 50 ones). Only
  if a skill's entire point is the dash, leave it as is." Hermes' Stride was done in playtest2 (7 -> 4.5 m, first monster once).
- **Changed (class a: an offensive dash that also damages; reach x ~0.64, the path blow strikes only the first monster passed,
  once a cast):** `js/skilldata/seg*.js` (`move`, new `first: true`; descriptions he/en say "the first monster"):
  skill_005 Quickstep Lunge 6 -> 3.9 (range 8 -> 5.1), skill_014 Lionheart Rush / Nemean Rush 7 -> 4.5, skill_032 Minotaur Charge
  9 -> 5.8 (it already stops at the first foe; no `first`), skill_039 Lightning Step 6 -> 3.9, skill_046 Wraith Dash 7 -> 4.5,
  skill_062 Tempest Wings 11 -> 7, skill_075 Tempest Echo 6 -> 3.9 (the echo, 60% of it, strikes the first foe once too),
  skill_079 Dragon's Afterimage 5 -> 3.2, skill_027 Cinder Path 7 -> 4.5, skill_057 Meteorstep / Triple Shadowstep 4 -> 2.6 per
  dash (each of the 3 dashes strikes the first foe in its way); online `jobs/rogue.js` rog_talaria_dash 6 -> 3.9 (he/en text).
  `js/skillstd.js` `scheduleDash` reads `e.first` (new `firstAlong`); `skillpacks/seg03.js` echo likewise. Descriptions also
  updated in `online/jobs/warrior.js` (014), `archer_arrows.js` (039, 062; he/en/es), `rogue_data.js` (057). remotefx.js and
  fx2d.js read the entry's own `move`/`range`, so the other players' streak and the 2D layer follow with no second table.
- **Left as it was (class b, pure mobility, or ambiguous: question for Roy):** the four level-40 moves (Ajax's Tower Rush 9,
  Golden Hind's Tether 13, Echidna's Slide 8, Iris' Rainbow Bridge 10), Shadow Step / Blink, Pegasus' Bound; the leaps
  (Tempest Vault 011, Windstrider Leap 023, Dragon Spear Dive 050, Valkyrie Rise 056, Perseus' Leap): their damage is the landing,
  not the path; old skillbook Charge (4 m, shared first skill), Arachne's Shuttle (lvl 44 mobility branch, out-and-back, 6 m),
  Charge of the Myrmidons (13 m, ultimate-like), Hoplite Thrust (a lunge of 1.6 m); the skillsv2 catalogue (off by default).
- **Verification:** new `tests/dash_all.mjs` (data of every dash/leap/mobility, distance and one-foe casts of 039, 046, 062); `dash_skill.mjs`,
  `skills_catalog.mjs` pass; `skills_cd.mjs` (26 passed) pass.
## 2026-11-07 — Job trailers at the masters (branch `jobtrailers`, base a14f652)
- **Changed:** `js/jobtrailer.js` (new): a real-time in-engine cinematic per job (warrior, archer, rogue, mage): letterbox,
  a scripted camera, slow motion on the hits, the job's title card (he/en/es) and a requirements card (primary stat, the
  first oath, tiers 2-5 with level and stat, secondary stat, read at run time from `JOB_STATS` / `ADVANCE_PRIMARY` /
  `TIER_LEVEL`), ~20 s (~22 s on screen). A staged hero (her body, the job's weapon) uses 2-3 real skills of the job on a
  pack, then a boss, in the real game's effects; the foes are built directly (never in `g.enemies`: no EXP, loot, sync);
  her real character is frozen and hidden meanwhile and restored exactly. Esc / click skips. `js/jobtrailer_data.js`
  (new): the scripts. `js/online/startisle/index.js`: `talkMaster` plays the trailer in place of `masterdemo.js` (the
  dialogue is kept) and `?trailer=1&job=<job>` plays one on its own (tests, previews). `tests/jobtrailer.mjs` (new).
- **Why:** Roy 07.11: the masters' demonstration "doesn't look good"; wanted short trailers per profession against
  monsters and bosses, and the stats needed for the profession shown.
- **Verification:** `node tests/jobtrailer.mjs` (virtual clock): all four 15-25 s, requirements card numbers match
  balance.js, her state unchanged, Esc skips, no page errors. Previews: `previews/jobtrailers.png`, `jobtrailer-<job>.webm`.
- **Note:** `js/online/startisle/masterdemo.js` is left in place but the island no longer calls it.

## 2026-11-07 — Online world save survives a lost answer (branch `save1`, audit F-13-01 / batch B-13-A)
- **Changed:** `js/online/play.js` `onlineSession.send`: each world save now carries a small `saveTag` key in the world (the
  server keeps unknown keys; no protocol or DB change). A save that fails with TIMEOUT / NETWORK is "unsure"; before the next
  save (and on a STALE_REV with unsure saves outstanding) the row is read once (`characters?select=rev,world`, as stats.js
  does): rev equal = nothing committed, carry on; rev + 1 with one of our tags = our own save landed, adopt the rev and save
  again; anything else = another writer, latch `stale` with the existing toast as before. A plain STALE_REV with nothing
  outstanding still latches at once. New `tests/save_ambiguous.mjs`.
- **Why:** the audit: a committed save whose response is lost kept the old rev, the next save was refused, `stale` latched and
  every later save (items, quests, position, the save on leaving) was skipped for the rest of the session.
- **Not done:** B-13-B (a new "used on another device" notice, `rt.disconnect()`): a real stale already shows the existing
  STALE_REV toast; rewording or disconnecting changes existing behaviour/text, left for Roy.
- **Verification:** see the commit message / report.

## 2026-11-07 — Launcher: one update flow, the launcher's own update and HERCULES inside the update (branch `launcherupd`, base a14f652)
- **Changed:** `launcher/app/lib/updateflow.js` (new): `UpdateFlow.run({ kind, root, manifest, launcherInfo, ... })`, one job
  with one event stream: the game's files (`install.js`, unchanged), then HERCULES (`hercules.js install`, now followed by the
  runtime check `bootstrap` that the old completion notice made the player run), then the launcher itself (`selfupdate.js`:
  download + verification against the signed manifest, wait for an open game window, hand-over, restart) when the release's
  signed launcher block names a newer launcher this one can become here. Kinds: install / update / repair / hercules /
  launcher (the launcher alone: a launcher-only release, or a launcher below `launcher.minimum` with no manifest at all).
  `main.js`: `runJob` runs every job through the flow (`updateLauncher()` and the `launcher-update` prompt are gone; the
  action now runs the launcher-only job as the banner's Try again after a failure); `launcherUpdateAvailable()`; UPDATE and
  "update automatically" also cover the launcher-only and too-old cases (a self-update that did not take is never retried
  by itself); the success-only `herculesNotice` is no longer set (state `herculesNotice` cleared); a failed runtime check
  sets the existing 'failed' repair notice; `hercules.js install()` also returns `info`. `ui/launcher.js`: no "Update
  launcher" button (the banner informs), UPDATE for the launcher alone / too old (with "Play version N"), the launcher step
  in the status line and a third item in the step strip (`index.html` `#ph-launcher`), "Restarting to finish the update…".
  `ui/i18n.js`: `ph_launcher`, `sub_update_launcher`, `s_launcher_update`, reworded `b_su_ready` / `b_su_needed` /
  `s_su_restart` (he/en/es). `docs/launcher-architecture.md` § 5.
- **Why:** Roy 07.11: "in the launcher there is no need to ask to update the launcher; it must happen together with the
  update, period, including the anti-cheat."
- **Verification:** `launcher/test/install.test.mjs` 25/25 (+3: game → HERCULES → launcher in one run with the order of
  events and the hand-over; the launcher step waits for the open game; a failed launcher step leaves the game and HERCULES in
  place and names the step; a launcher that cannot update here is skipped and reported), `hercules.test.mjs` 13/13 (+3: a
  HERCULES failure still blocks and the launcher step never runs; a runtime that fails its check fails the job; Repair
  HERCULES carries the launcher), `selfupdate.test.mjs` 20/20 (+3: launcher.minimum enforcement end to end; launcher-only and
  the cannot-update-here codes; the real page in headless Chromium never shows an "Update launcher" button in any state,
  UPDATE carries it, the restart line, no notice after a finished job, he/es), `minsize.test.mjs` and `music.test.mjs`
  (headless Chromium) pass with the new screens; the other launcher unit tests pass. Electron e2e (`e2e-selfupdate.mjs`
  rewritten for the one flow, `e2e.mjs`, `e2e-buttons.mjs`, `e2e-hercules.mjs` expect no notice) could not run here (no
  Electron). No version bump (Roy decides).
## 2026-11-07 — Starting island: leave early for 500 drachma, the island's own map, four masters (branch `isle2`, base a14f652)
- **Changed (1, the early boat):** `js/online/startisle/index.js` talkBoatman: whenever the letter quest is not at its boat step
  (and she has not crossed) Nausithous names the fare on his label ("Sail to Elaia (500 drachma)") and his talk offers
  "Pay 500 drachma and sail" / "Not yet"; with less than 500 he refuses in words and nothing changes. `voyage.js` sail({early})
  + `EARLY_FARE` 500: the same crossing; the server's `start_isle_depart_early` (new migration
  `server/supabase/migrations/20261129130000_start_isle_depart_early.sql`, a sibling of `start_isle_depart`, which is untouched;
  config `start_isle.early_cost` 500) checks the purse (ISLE_NOT_ENOUGH) and takes the fare in the statement that moves her
  (flags.si.left / early / fare); the page then syncs its purse through the progress report. Without the function (not applied
  yet) the page takes the fare itself and the progress report carries it. `setup.sql` regenerated. The free crossing with the
  letter is exactly as before. Texts he/en/es in `content.js`.
- **Changed (2, the map on the island):** `js/maps.js`: the painter shared (`makeRaster` / `sampleRasterRow` / `paintRaster`,
  the mainland map's own output unchanged) and an island raster (512 px over the island's 1.6 km bounds, its roads only,
  painted in slices while she is there); `isleShown()`, `options()` returns the island image / bounds / marks (only the
  island's: village, Skala, the Circle, the watch-post, the quest marks, her arrow; no mainland, no fog; zoom 1 = whole) and
  `bounds` is a getter (waypoint / party layers follow). `js/main.js` openMap no longer refuses on the island (the "on no map"
  toast and `TX.noMap` gone); `index.js` registers the village as a place (`si_village`, kind village); `guide.js` GX.map tip
  reworded. Off the island nothing changes.
- **Changed (3, four masters):** `content.js` MASTERS: Circe alone for the mage (Iaso gone from the island); her second line
  names the heal too; `masterdemo.js` demoReel: the mage's whole first page (the heal among it; ASCLEPIUS list gone);
  `build.js` DAIS four daises 90° apart (45/135/225/315, the way in open), four path colours, four flame colours; every
  "five" text now "four" (the Circle's subtitle, Kleon's words, the quest 'Four Paths' and its steps, mastersAll, metN "n of
  4", the guide's circle tip). The quest id, the job choice and the mage's path choice (the halls) are unchanged.
- **Why:** Roy 07.11: "an option to leave the first island early... it simply costs 500 money"; "it must be possible to open the
  MAP on the island; it simply shows only the map of the current island"; "the preview of all the professions: not 5, only
  4; no need to show the two options of the wizard".
- **Verification:** `tests/startisle_early_sql.mjs` (new, local Postgres) 20/0; `tests/startisle_sql.mjs` 16/0;
  `node server/supabase/make-setup.mjs --check` ok; `tests/startisle_isle2.mjs` (new: the three asks in one Chromium);
  21/0 (early boat, island map, four masters, one Chromium at a time on a load-55 machine); `startisle_existing` 12/0;
  `startisle_spawns` 9/0 and `startisle_guide` 16/0 (each failed one timing check on the first run under load, passed on
  the rerun); `startisle_flow` (updated for four masters and the island map) 43/1 on its one run: "kallimachos: the basic
  attack plays its combo" (a 1 s pose sampler, load), not rerun (the test takes ~25 min). Preview: `previews/isle2.png`.
## 2026-11-07 — Vet the blows other pages send to my hero, audit F-03-01 / F-03-06 (branch `sec1`, base a14f652)
- **Changed:** `js/online/hitguard.js` (new, pure): `vetHit` + per-sender token bucket. `js/online/authority.js` `takeHits` runs every
  entry addressed to my hero through it: the sender must be a player I know in my zones (presence), within 320 m of the blow's origin,
  of me and of the monster I hold; per-blow base capped at `monsterDmgLevel(L) x 400` (was 1e7; L = the blow's level held to the
  highest level this page knows + 60, `underLevelMul` kept); 60 blows/s per sender (burst 120); the lethal pierce+boss path
  (`maxHp+40`) also needs its origin within 160 m of me; knock (+-60) and slow (<=.7, <=12 s) clamped. A failed entry is dropped
  silently and counted in `g.netAuth.stats.drop` (`peer`, `rate`, `range`). `tests/sec_takehits.mjs` (new).
- **Why:** audit F-03-01 (any signed peer could kill any player with one message) and F-03-06; receiver-side only, honest runners
  always satisfy every bound, no kicks, no server change.
- **Not done (needs Roy / not small):** the same trust in `p.d` (damage to monsters I run) and `mk` kills; zone-channel membership
  (F-01-02, server); protocol version gate (F-01-03); everything in audit A (server/RLS/economy/backups) is server-side or changes
  feel; a monster-known / runner-ownership check on `h` (a page can hold the monster late, so it would drop honest blows).
- **Verification:** `tests/sec_takehits.mjs` 23/23 (13 unit, 10 on two pages); `tests/online_authority.mjs`: the machine ran at ~0.1 frames a second, so its fight checks (b, c, e, i, k) fail identically on untouched master a14f652; no check about takeHits regressed.
## 2026-11-07 — Playtest v38 fixes: the watch-fire, EXP x1.2, attacks 20% slower, the dash, basic-attack VFX (branch `playtest2`, base a14f652)
- **Changed:** (1) `js/online/startisle/build.js` buildRuins: the old tower's stump (16 stones at 3.2 m, .7 m colliders each)
  closed the ring round the watch-fire's brazier, so the level-9 quest step could not be reached on foot; two stones of the
  low west side (toward the road) are left out, a fallen doorway. (2) `js/pacing.js` LOW_BOOST 1.5 -> 1.2 (EXP up to level
  10, main.js giveExp, campaign and online); `js/ui.js` the EXP bar's tooltip +20%; `server/supabase/migrations/
  20261129120000_exp_low_boost_120.sql` replaces `private.exp_level_boost` (1.2 at level 10 and under; the anticheat's EXP
  log divides by it), `setup.sql` regenerated; PROGRESSION.md. (3) `js/catalog.js` ATK_RATE .8 in ATK_SLOW (1.3 / .8): every
  basic blow's move and the finisher's pause x1.25, every job and weapon, campaign and online, the player only; attack-speed
  stats still multiply from there; the skills' cast gate (one basic blow) grows with it; the blow's damage is pinned (what
  sizes a blow reads the cadence model at BLOW_SLOW 1.3: RB, blowOf, the skill-equal blow, the proc rate, `online/jobarms.js`
  bow's close blow), only the displayed damage a second follows. (4) `js/weapons.js` SKILLS.dash range 7 -> 4.5 m, its
  description (he/en/es); `js/skills.js` dash strikes only the first monster passed (nearest the start along the line), once a
  cast. (5) `js/online/remotefx.js` basic: other players' MELEE basic blows online showed nothing but the pose (only a bow's
  arrow and a wand's orb were drawn): a short swing arc in the weapon's trail colours on the move's hit frame; `kinds()` for
  the tests.
- **Why:** Roy 07.11 after version 38: "the fire quest is impossible, it is exactly inside a blocked stone circle"; "EXP up to
  level 10 120% instead of 150%"; "make the attacks 20% slower"; "the DASH must be shorter and must not hit several monsters
  together"; "sometimes you don't see the VFX of the normal attacks".
- **Verification:** new `tests/startisle_fire.mjs` 6/6 (a grid path with her radius from 9 m west reaches the brazier, she
  walks in with moveBy, the game offers the watch-fire, lighting it moves the quest on; 0/4 before the fix), `attack_rate.mjs`
  26/26, `attack_vfx.mjs` 58/58 (ten weapons x campaign/online x standing/walking x press cadence x a wolf in front: every blow
  of hers drew its trail or ring; the shield bash cuts none by design), `dash_skill.mjs` 10/10; existing `quest_exp.mjs`
  formula+sql 14/14 and game 20/20 (local Postgres), `anticheat.mjs sql` 118/1 (the one failure is its stale allowlist of
  migration names after the rules, failing on master too), `attack_speed.mjs` 17/17 (the bow's combo 2.1 -> 2.58 s, every
  weapon within 7% of it), `motion.mjs` 26/26, `remote_vfx.mjs` 17/17, `skill_economy.mjs` model/curve/sources/pace 25/25,
  `startisle_flow.mjs` (see the hand-back). `make-setup.mjs --check` clean. Preview: `previews/playtest2.png`.
- **Not changed:** the skills_v2 catalogue's own dashes (different skills), the charged strike's length, monsters' attack
  speed, the island's quest EXP (expMul) — with x1.2 she reaches the letter's level 8 a little later (the flow test's extra
  kills), a question for Roy.

## 2026-11-07 — CPU costs with 300-450 monsters: see-through rebuild, actor shoves, townAt, rope garbage (branch `perf3`, base a14f652)
- **Changed:** `js/seethru.js` walk/rebuild: the candidate rebuild (twice a second) walked every node of every batched
  character rig (userData.rb; 49k scene nodes with 350 monsters, a 3-10 ms spike each time) although inside a rig only an
  instanced mesh can be a candidate and no rig holds one; a rig's subtree is now skipped unless `hasInst` finds one,
  re-checked every 20th rebuild staggered by id. `js/main.js`: the actors' push-apart loop was every pair (100k pairs a
  frame at 450 actors); `pushPairs` files the actors in 6 m cells and visits the same pairs in the same order (i before j,
  j ascending) within the neighbouring cells, so the shoves are identical (checked bit for bit against the double loop on
  random crowds, 40 rounds). `js/poi.js g.townAt` (asked twice a step by every monster, overworld.js walkable): a town
  plainly too far is skipped before the square root, same answer. `js/rope.js stepRope`: two Vector3 allocations per step
  per rope (every braid, cape, tail and mane, every frame) kept on the rope instead.
- **Why:** Roy after v38 ("still a lot of lags, the FPS a little better"): F3 showed CPU-bound on an RTX 4070 laptop
  (update 7.1 ms, render 7.2, 1% frame 24 ms, 337 monsters) and a GTX 1050 (update 35, render 35, 1% 96 ms, 447 monsters).
- **Verification:** headless Chromium (swiftshader, a loaded shared machine: numbers are relative), campaign forest with
  350 spawned monsters: in-page A/B min/median of 12-30 runs: see-through rebuild 3.4/10 ms -> 0.7/1.1 ms (352 rigs);
  push loop 0.4/1.9 ms -> 0.1/0.5 ms (351 actors); CPU-profile self time of the loop's own code 1.70 -> 0.26 ms/frame,
  seethru walk+consider 0.65 -> 0.34 ms/frame. Tests (load 50-70 on the shared machine): chunk_worker 45/45;
  see_through 23/24 (the one pixel check that fails is timing-flaky: master failed 2 other checks of it in the same hour);
  trees 23/26 (the 3 failures are tall-tree placement data checks, not touched here); skills_combat: the same 5 "001 cast"
  failures on master and on this branch, every per-skill budget check passes (both runs were cut by a 25 min timeout).
## 2026-11-07 — Online performance audit: PING next to the FPS, network diagnostics, a crowd-aware position rate (branch `netaudit`, base a14f652)
- **Added:** `js/netping.js` (ping stats: 30 samples, p95, jitter). `js/online/realtime.js`: a Phoenix heartbeat frame on the existing
  socket every 2 s (not a channel message: no quota, no fan-out; measured round trip), `rt.ping`, `rt.diag` (messages and bytes in /
  out, ms per received message, dup / out-of-order / gaps / late positions, joins, reconnects, tracks), `chanCount()`.
  `js/fpsmeter.js` + `style.css`: the chip shows `ping N ms` (green < 90, amber < 180, red) after the FPS, ONLINE only (the campaign
  chip is unchanged). `js/perfhud.js`: the F3 panel and the `SO perf:` line carry `ping N ms (p95 M)`. `js/netdiag.js` (new, loaded
  only with `?netdiag` or `localStorage.so_netdiag = 1`; nothing runs otherwise): F4 shows / hides the NETWORK DIAGNOSTICS panel
  (CLIENT / NETWORK / SIMULATION / DATABASE / HEALTH, 60 s history, JSON + CSV, N/A for what is not measured), Shift+F4 saves JSON.
  `docs/performance/00..07`; `tests/perf/` (`rt_stub.mjs` a local Realtime stand-in with a network simulator, `synth_players.mjs`,
  `netaudit_load.mjs`, `netaudit_latency.mjs`); `tests/netaudit_ping.mjs`.
- **Changed behaviour (one):** `RT.budget = 70` / `RT.hzMin = 2` (realtime.js): with k other players near, my moving positions go out at
  min(5, 70 / ((k+1)k)) a second, never under 2. Up to 3 others near (4 players): unchanged, 5 a second; 5 others: 2.3; 8 others: 2.
  Why: the Free plan allows 100 messages/s for the whole project and a zone of n players costs n(n-1) x 5 (six players: 150).
  `tests/online_rate.mjs` gained the `h.` cases.
- **Not changed (asked in docs/performance/05):** `report_progress` cadence, presence tracking on rejoin, `AV.delay`, any server code.
- **Why:** Roy 07.11: "Add PING please. Where the FPS is shown, show the PING too." and "We must solve the lag."
- **Verification:** see docs/performance/03 and 06; `tests/netaudit_ping.mjs` 17/17, `tests/online_rate.mjs` (with `h.`) 10/10 (case `a.` is
  load-sensitive on a shared box), perfhud, online_sync / online_authority compared with master on the same box.
## 2026-11-07 — Trailer music in the launcher, with a mute button (branch `trailer`, base eb0df59)
- **Changed:** `tools/trailer-music.mjs` (new): the trailer track as code, rendered offline through WebAudio in Chromium
  (OfflineAudioContext, 48 kHz stereo, compressor + lookahead limiter, peaks at -1 dBFS, a 3 s tail folded onto the start
  so it loops without a seam) and encoded with ffmpeg (Vorbis q4) to `launcher/app/ui/assets/trailer.ogg` (~2:46, 58 bars
  at 84 bpm): a quiet chip intro on the game's own title motif (js/audio.js THEME melA/melB), a build (taiko pulse, choir,
  strings, riser, a breath, the hit), the epic section (taiko, Phrygian-leaning bass ostinato, brass-like saw stacks on a
  D Aeolian/Dorian theme, choir pads, string swells, lyre plucks), the climax with the chip lead on top playing the whole
  title theme, a breath, and the quiet motif's return. `--from/--to/--sr` render a preview window; `--taster` writes 30 s of
  the climax. `launcher/app/ui/index.html`: one `<audio id="music">` and the speaker button `#music-btn` in the title bar
  next to the globe; `launcher.css` its pill (`.t-mus`); `launcher.js` the `music` block: plays behind the sign-in page's
  cinematic and the main page, fades in/out between the pages (one element, never overlapping itself), stops while the
  launch gate / the game runs and while the window is hidden, starts on the first click / key if sound is blocked before a
  gesture; `main.js`: `settings.music` (state.json, on by default) and the `music` action; `i18n.js`: `music_on` /
  `music_off` in he/en/es. `launcher/test/music.test.mjs` (new).
- **Why:** Roy 07.11: "put music in the trailer... pixel-art music combined with something really EPIC... make it possible
  to mute it in the launcher".
- **Verification:** `launcher/test/music.test.mjs` 5/5 (headless Chromium: plays on the main page, the speaker mutes / unmutes
  it with the `music` action and the Hebrew label, a muted kept state starts silent, stops for the launch gate and the running
  game and comes back, one element across sign-in -> main with a dip); `launcher/test/minsize.test.mjs` 3/3 (every screen
  still fits at 1020x680 in he/en/es with the new button); launcher unit tests (account, install, manifest, hercules,
  selfupdate, stickykeys, winshape) 109 pass / 0 fail / 1 pre-existing skip. Electron e2e not run (no Electron here).
  Track: 165.7 s loop, Vorbis q4, 1.97 MB, peaks -1.0 dBFS, mastered RMS -12 dB; previews in `previews/trailer-music.ogg`
  and `previews/trailer-music-climax.ogg` (30 s of the climax).
## 2026-11-07 — World visual upgrade, Phases 2-5, on by default (branch `worldvis`, base 0e3fbf0)
- **Added (`js/wvu/`):**
  - materials.js, terrain.js: 32 painted ground materials in one texture array, wired into the ground shader by biome
  - water.js: the water family world-wide (sea, shelf, deep, rivers, rapids, lakes, marsh, foam, ice)
  - trees.js: all 50 tree concepts, wearing the world's vegetation kinds in place, with local cousins by biome
  - buildings.js: all 50 building concepts in one texture array; the world's farmhouses, huts, market stalls and quay
    warehouses wear them in place
  - kitpieces.js: a 41-piece modular kit
  - docs in `docs/world_upgrade/`: ART_BIBLE, BIOME_PLACEMENT_RULES, PERFORMANCE_BASELINE_VS_AFTER, VISUAL_QA,
    CHANGELOG_AND_DAMAGE_REPORT; ASSET_MANIFEST with real statuses (trees 50 integrated; buildings 11 integrated and
    39 validated; materials 32 integrated and 8 validated; kit 2 integrated and 41 validated)
- **Changed (existing files):**
  - chunks.js: two optional hooks, unset with the flag off
  - main.js, prefs.js: `worldVisualUpgrade` is now on by default; `?wvu=0` or the pref rolls everything back
  - tests/chunk_worker.mjs: with the upgrade on, the plant comparison joins a kind's split cousin meshes back before
    comparing (the old byte comparison stays for the flag off)
- **Kept (Rule Zero):** no lot, NPC, quest, door or road moved; colliders and positions are the same (tested). Town
  buildings keep the CITY_STYLE Roy picked; the 39 unplaced building concepts need new lots, which is Roy's call (list
  in CHANGELOG_AND_DAMAGE_REPORT.md).
- **Why:** Roy 07.11: "finish everything, including the world graphics", on by default.
- **Verification:**
  - `tests/wvu_poc.mjs` 217 checks (kit, tile, water, manifest, off, on)
  - regression tests: see VISUAL_QA.md section 5
  - perf (`tools/perf.mjs`, flag off against on):
    - Elaia: draw calls 371 to 393, triangles 0.56 to 0.47 M
    - forest: draw calls 110 to 113, triangles 1.29 to 1.44 M
    - online: unchanged
  - before / after previews: previews/wvu-final-*.png

## 2026-11-06 — World visual upgrade, Phases 0 and 1 (branch `worldvis`, base 0e3fbf0)
- **Added:** `docs/world_upgrade/BASELINE_AUDIT.md` (audit, map inventory, units, perf baseline, integration points,
  risks, Phase 2-5 batch plan), `docs/world_upgrade/ASSET_MANIFEST.json` (all 140 concept ids + kit; written by
  `tools/wvu-manifest.mjs` from `js/wvu/registry.js`). `js/wvu/`: flag (`worldVisualUpgrade`: `?wvu=1`/`?wvu=0` or the
  pref, default off) and UNITS, kit base (painted textures at 16 texels/m in the world ramp, merged geometry, asset
  contract), B01 village house, T01/T02 olives (from `chunks.js vegParts()`), Doric column kit piece, M28 cobbles,
  M01/M02/M08 water derived from water.js's live shader, and the PoC placement 220 m north of Elaia (free shore: nothing
  moved). Gallery `tools/wvu-lineup.html`, test `tests/wvu_poc.mjs`. All procedural; no image-to-3D tool was available.
- **Changed (existing files):** main.js (2 imports, 1 flag-gated call), prefs.js (one default key + comment), chunks.js
  (one added export `vegParts`). Flag off: no behaviour or picture change.
- **Why:** Roy 06.11, world_upgrade/SerpentsOath_Instructions.md (Phase 0 and Phase 1 only).
- **Verification:** perf at the PoC spot (`tools/perf.mjs`, SwiftShader): flag off = master exactly (campaign 87 calls,
  0.80 M tris, 64 programs; online 84 / 0.76 M / 70); flag on: campaign 115 calls / 0.57 M / 64, online 118 / 0.54 M / 69
  (+28 to +34 draws: Phase 3 must merge or atlas). `tests/wvu_poc.mjs` 32/32 (kit, tile, water, manifest, off, on).
  chunk_worker, city_exits, startisle_existing / guide / spawns pass as on master; startisle_flow 45/45 on a rerun (two
  runs failed the demo-pose timing checks under machine load 60-70); trees fails its streaming-timing checks (tall /
  collide) on master too under the same load (paired run: master 25/26, branch 21/26 with chunks not yet streamed),
  passed them on the branch's first run. Preview: previews/wvu-phase1.png.
## 2026-11-07 — The masters' villages, their own maps and the job-4 duels in the real online game (branch `integ2`)
- **Changed:** `main.js`: every online game builds the four villages (`mastervil.js installMasterVillages(g, 'all')`: warrior B,
  archer C, rogue B, mage A) on the halls' own sites (jobplaces.js HALLS after siteSpot), each master in her own map
  (masterarea.js) entered from the village; the villagers and the quests' arrow point at the entrance. Dev only: `?mastervil=<job>`
  one village, `?mastervil=0` the old halls. Campaign untouched (online-only import). The duels: `mastervil.js duelArena` sets
  `g.masterBossArena`: the arena is `masterArena(key)` (that map's centre and radius); `masterboss.js start` first takes V in
  through the village's entrance when she is not in the map (the archer: Iphigenia asks in the village; after a win V walks out
  to her), hides the map's own master while the boss fights. Iaso (the healer's path) has no map: her duel stays on the open
  ground beside the wizard's village (masterboss.js findArena). Names: the villagers and the duel's phase lines say the short
  name (Hippolyta, not her title); the gate line's Hebrew forms read the master's own body when her hall NPC is hidden; the
  arena map's subtitle says Hippolyta (he/en/es); comments Circe/Kallimachos -> Damnameneus/Hippolyta. The rogue gate's
  cypress is back, beside the gate on its left. The halls' DPS training dummy (16.1) would have gone with the hall build: one
  stands in each village (`trainDummy`, jobplaces.js `dummyOf` exported). The master's talk is off while her duel runs.
  Atalanta's bow (`masterrigs.js makeHuntress`, Roy 07.11): it was the wrong way round; turned round its own long axis through
  the grip (the grip where it was) so the string is toward her and the limbs curve away, .6 rad short of the half turn so the
  string runs just before her body instead of inside it.
- **Why:** Roy 07.11: everything approved (looks, names, villages, own maps, duels); make it the real game; the archer master's bow reversed.
- **Verification:** `tests/mastervil_live.mjs` (new) 25/25. `tests/masterboss.mjs` 31/31 (now fought in the maps),
  `jobs_places` 73/1 (adapted: a hidden master is talked to as in her map; the Grove's centre and Hecate's paving are the
  villages' ground now; the one fail, campaign shelves vs master, fails the same on eb0df59), `jobs_tour` 29/0, `questmarks` 41/0,
  `startisle_flow` 45/0, `startisle_guide` 16/0, `quest_ui` 67/0, `audio33b realms` 4/4. `jobs_warrior` 86/2 to the job-4 quest (an outside browser kill there; `quests shops campaign` again:
  25/1), `jobs_archer` 87/2 to the ultimates (the same kill; `ults campaign` again: 11/1); the fails are the ones the masterboss
  entry lists on its base (cast 34/36, Club of Heracles break, Snare Arrow mastery, Scythian set, campaign vs the old BASE_REF).
  `jobs_rogue` 91 to the quests (browser closed from outside) then `quests campaign` 16/1 (Talaria Dash, campaign ref); `jobs_mage` 176/1 (campaign ref).
  Sheet: previews/masters-final.png.

## 2026-11-07 — Multi-hit lines: skills hit in ticks, numbers stacked (branch `multihit`, base eb0df59)
- **Changed:** `js/skilllines.js` (new): `LINES`, how many lines a damage skill's main blow lands in (168 skills: ordinary
  attacks 3-6, fast blades and big finishers 6-8, ultimates 8-15, skills that already rain 7+ blows 1-2); a smaller blow of
  the same skill by its share squared (at least 1); unlisted skills (Charge, Call Mount, the mage's basic spells, buffs,
  heals) and every basic weapon blow stay one hit; `lineGap` 45-70 ms. `js/main.js` `hitLines`: the blow's multiplier split
  evenly over its lines, each line its own crit roll (her chance and crit damage) and ±8% roll, so the expected total is the
  blow's; the items' pre/post, the weapon's specials, FX2D's star, shove/stun/stagger happen once with the first line
  (post and specials on the whole amount), lifesteal per line (same total); the later lines are `tick2` + `mline` on the
  game clock, never dropped by a skill that cuts in. `js/skillcore.js` passes the skill id and the blow's share;
  old skills are read off her cast. `js/entities.js`: a line's number goes into its column (`o.col`); a later line never
  shakes the camera, hops or staggers the foe again; `js/boss.js` its flinch once a blow. `js/ui.js` + `style.css`: one
  column a blow over the foe, lines bottom-up overlapping 6% (Roy: at most 10%), crits styled as crits, the column rises
  and fades as one, never before its last line is in; a second blow on the same foe starts its own column beside it; the dmgNums setting still hides them.
  `js/online/authority.js`: a line on another page's monster carries [k, i, n] after the 8 old fields (older pages read
  the 8), the runner stacks them too and never re-shoves on a later line. No server change (damage is client-side; the
  totals and the dungeon boss reports are unchanged).
- **Why:** Roy 07.11: "some damage attacks do ticks, not one hit, like today's MapleStory; numbers one above the other,
  overlapping at most 10%; each tick crits by the percentages, a high-crit rogue crits most of them."
- **Verification:** `multihit.mjs` (table, lines, totals crit off/natural, per-line crit 0/50/100% and low vs high crit,
  procs once, kill once, column geometry, second column, dmgNums off, two pages online: lines relayed, one column on the
  runner, hit points equal). Regression against master 348660f on a loaded box (load 25-60): attack_looks 150/1 (two mage
  buffs' looks overlap, no damage); skills_combat: the same checks fail on both (001 cast, budgets 018/096/024, 30-casts
  budget, the cut checks: casts refused under load), 085 and every damage count pass; skill_economy: the same sql and
  archer-lesson fails on both; remote_vfx 17/0; skills_cd could not load its base tree page on either (120 s goto timeout).
  Sheet: previews/multihit.png.
## 2026-11-06 — Trees: a tree kit, more kinds and sizes, denser land (branch `trees`, base 74a9b53)
- **Changed:** `js/treekit.js` (new): eight Greek species, two shapes each, from the wild's own parts (layered leaf clumps,
  knuckled bark, root flares, the leaf/bark shader): sapling (young broadleaf / young cypress, walk-through), fig, bay laurel,
  twisted dead tree / lightning-split snag, holm oak (and a wind-sheared one), Lombardy and white poplar (~11 m), and two
  landmarks: the ancient olive (~8 m tall, ~11 m wide, hollow) and the ancient cypress (~21 m, single or twin). `TREE_KIT`
  catalogue (size class, height, collider). `js/chunks.js`: the kit in the vegetation geometry; the old trees come in ages by
  a hash of the spot (young x.62-.78, old x1.18-1.35, colliders scale with them); `Chunk.grove`, a planting pass on its own
  random stream (8 m cells): denser woods, pine woods, meadows, olive land, scrub hills (x1.6 above 28 m), rows of cypress /
  poplar / plane 6.5-10.5 m off the roads, olives/figs/cypresses/laurels in a ring just outside villages and towns; it keeps
  6+ m from road centres, off paving, fields, town ground, water and the sites' reserved yards (2.5 m ring), and off every
  trunk; one shape a chunk for the kit's kinds (one draw each). Landmarks on the tall trees' pass (`TALL_P`, appended).
  The poplar and the landmarks use the tall trees' material (gentle whole-tree sway, see-through window). `vegKit()` now
  also returns `tallMat`, `tall(kind)`, `kinds`; `citykit.js buildTrees` plants any kind (the master-village mockups can
  reuse it); `poi.js` town/village yards also get figs, laurels and poplars (same random draws).
- **Why:** Roy 06.11: "more trees, in more sizes, more kinds, more impressive, more detailed".
- **Perf (headless swiftshader, quality high, master vs trees):** old wood (-718,-3218): trees 992 -> 1464, draws 60 -> 68,
  tris 2.24M -> 2.38M, render submit 4.0 -> 4.1 ms; olive country (-2094,952): trees 727 -> 905, draws 68 -> 69; Elaia
  219 -> 264 trees, draws 153 -> 152; online start 385 -> 448 trees, draws 101 -> 101.
- **Verification:** `trees.mjs` 26/26, `chunk_worker.mjs` 45/0 (worker = page, bit for bit), `city_exits.mjs`
  28/0, `startisle_flow.mjs` 45/0; `npc_overlap.mjs` 11/1: online Rhodos' priest of Aeolus inside a prop, the same
  failure on master (pre-existing, not trees). Sheet: previews/trees.png.
## 2026-11-06 — FX2D for every skill, on by default (branch `fx2d`)
- **Changed:** `js/fx2d.js` became a data-driven kit: the atlas holds tones, a palette row per skill (its `color`/`bg` +
  an element accent) colours them; `recipeOf(id)` picks the shape (arc/ring/burst/proj/line/bolt/dash/aura, as
  `online/remotefx.js`) and the element (catalog `el`; `ELEMENT` for the book/first skills; id/name words; hue) whose
  motifs it lays out (flames+embers, bolts+sparks, shards, drops, bubbles, leaves, rocks+dust, streaks, runes, twinkles,
  ink smoke), sized by reach, ultimates x1.3 and more. `skills.js castSkill` calls `g.fx2d.cast` on all three cast paths
  (a cut cast drops what had not shown), `main.js hitEnemy` gives a skill's blow an impact star (throttled), other
  players' casts too (`remotefx.js`, half, near the camera). Prometheus' Arc toned down (3 flames, 10 sparks, half-dissolved
  speed lines). One pool of 256 sprites, one draw call; a cast's budget shrinks as the pool fills. Mage basic spells and
  plain swings get no 2D (noise on every blow; hitfx.js marks swings). Pref `fx2d` (default on), Settings > Display
  button (he/en/es); `?fx2d=0/1` overrides for one page.
- **Why:** Roy 06.11 on the bluearc attempt: "looks great, a bit more subtle, run this concept on all our skills".
- **Verification:** `attack_looks.mjs` (all jobs) 151/0, `skills_cd` 26/0, `settings_v2` 58/0 (new button), `remote_vfx`
  17/0; `skill_economy` 114/21 = master's same 21 (lesson-walk + setup.sql checks); `skills_combat` 209/9: 8 are master's
  own (budget / cut, slow headless frames), `037` (Focus vs 18% buff) not reached by the master run (crashed earlier).
  Every skill cast once with the layer on: 154 campaign + 91 job skills, all show it except heal_breath_of_asclepius
  (not cast on the Hecate path the capture used). Sheets: previews/fx2d-all-1..7.png; clip: previews/fx2d-bluearc.gif.
## 2026-11-06 — FX2D: a hand-drawn 2D effect layer, first attempt on Prometheus' Arc (branch `fx2d`)
- **Changed:** `js/fx2d.js` (new): camera-facing flat sprites drawn pixel by pixel on one canvas atlas (hard alpha, a
  limited palette per skill, thin ink outline), moved and switched on a 12 fps beat, one pooled InstancedMesh (160
  sprites, one draw call). First skill: Prometheus' Arc (`skillbook.js bluearc`: `g.fx2d?.bluearc`, `g.fx2d?.impact` per
  foe struck): speed lines outside the 3D arc, flame licks, spark streaks + amber embers, ink smoke, impact stars.
  `main.js`: installs it only when `fx2dOn()` and updates it after `skillFx`. Off by default; `?fx2d=1` turns it on
  (remembered as localStorage `so.fx2d`), `?fx2d=0` off.
- **Why:** Roy 06.11 (a frame from Arcane): try 2D elements around one of V's skills; if it looks good, all skills.
- **Verification:** `tests/attack_looks.mjs warrior` 29/29 (one earlier run had a pose-drift fail on `war_heracles_club`,
  not touched here; the next run passed, and master's tree passed). Preview: previews/fx2d-bluearc.gif + .png (before/after).
## 2026-11-06 — The four job masters' new looks; Hippolyta and Damnameneus (branch `masterlooks`)
- **Changed:** `js/online/masterrigs.js` (new): the masters' own bodies on the game's rig (humanoid + the cast kit, pixel art):
  Atalanta a young huntress (long chestnut braid, short green chiton, laced boots, quiver and bow); the warrior master
  Hippolyta, queen of the Amazons (x1.24, broad, thick limbs, crested helm pushed up, cuirass, shoulder guards, pteruges,
  greaves, red cape, dory and shield); the mage master Damnameneus, an Idaean Dactyl (x0.6, child height, a big head, an old
  face, a white beard to the ground, star robe, tall hat, staff); Autolycus a fat man (wide chest, belly, round face, black
  curls and beard, a sword sheathed at the left hip, purses; his colours still shift). `jobcast.js` PEOPLE uses them (keys
  unchanged: kallimachos, circe); the Plain's night ghosts keep the old hoplite (`makeHoplite`). `r.markH`: quest marks
  (`quests.js`) and the talk mark (`jobplaces.js`, `startisle/index.js` interact `h`) sit over each master's real head.
  Names and lines (he/en/es): Kallimachos -> Hippolyta (she fell on the Plain when her Amazons came to Attica), Circe ->
  Damnameneus (Circe, her island, sister and pigs now spoken of in the third person); gendered Hebrew verbs fixed.
  Kallimachos' Dory and Circe's Wand stay (the historical polemarch and the witch of Aeaea).
- **Why:** Roy 06.11: a beautiful young archer, a big very muscular woman warrior, a small kid-like wizard with a huge white
  beard, a fat black-haired rogue with a sword at his waist.
- **Verification:** see the commit; sheet previews/master-looks.png.
## 2026-11-06 — The four masters' villages, round 5: Roy's picks are the villages; the thieves' quarter; the wizard's darker village (branch `mastervil`, dev flag only)
- **Changed:** `js/online/mastervil.js`: `PICKS` (warrior B, archer C, rogue B, mage A) are the villages; the other mockups (warrior
  A/C, archer A/B, rogue A, mage B) are removed from `CONCEPTS`/`DRESSUP` (data entries only, nothing else used them). Still behind the
  dev flag: `?mastervil=<job>` builds that master's pick (a letter after it is ignored), `?mastervil=all` all four at once (biome
  hook takes several layouts: `jobbiome.js` `mv` may be a list; folk speaker keys per job; the nearest village's grade wins, eased
  by `g.updaters`, back to the base inside a map). Rogue B made a thieves' quarter round the same layout and gate
  (`rogueQuarter`): its own rough wall, trodden ground and dark cobbles, sheds packed in the gaps, awnings over the fence's stalls
  (silver, a chest of coins, rugs), lanterns under the lines and on posts, a dice game, a lookout on the tower and one by the gate,
  a notice board, a trapdoor, loot and coins, more mist, a dimmer light there (`mood`); the cypress that stood in front of its gate
  is left out. Mage A darker over the whole village: every built part shaded darker and cooler (trees and grass the most: `shade`
  in `K.done`, on copies of the materials), the light dimmed and cooled, darker fog, the lamps lit a little (`mood`: the sky's own
  `apply` wrapped, eased by distance, off in maps), a darker grade, darker ground biomes; the temple's place and angle unchanged.
  `js/interiors.js buildTemple`: optional `def.marble` / `dim` / `sky` / `shaft` (without them the town temples are unchanged);
  Hecate's temple inside uses them: basalt for marble, the floor and walls dimmed, a cooler dimmer light, moonlit shafts.
  `js/online/masterarea.js`: the arena more crowded (16 more seated, awning masts, the judges' box with a throne and guards, racks
  and straw men, spears and shields in the sand, water troughs, a sparring yard, lifting stones, a javelin line, chariots and their
  ruts; the fight's centre left open); the grove fuller (the hunters' camp with tents, fire and spit, hides, antlers and hounds,
  Artemis' antler altar, bow racks and straw men at the range, a brook with a plank bridge on the way in, logs, mossy rocks,
  mushrooms, ferns).
- **Why:** Roy 06.11 (round 5): warrior B, archer C, rogue B "but it must be improved, it doesn't look good enough", wizard A "but I
  want this whole area to be a bit darker in general, including the trees, including everything ... the temple's angle, though, A is
  really good ... also make the temple itself inside darker, so it fits its exterior better"; the arena and grove maps less empty.
- **Verification:** a scratch harness on the four picks (Hebrew): master hidden in the village, npcPos = entrance, 3 villagers
  talking and pointing at it, goal arrow, into the master's map and out (gate and walking out), the master's own talk, no page
  errors: warrior 12/12, archer 12/12, rogue 12/12, mage 11/11; `?mastervil=all`: four villages (B C B A) built with entrances
  and folk, the wizard's village darker (sun x.63, sky light x.79 against the warrior's, lamps lit), the quarter dimmer, no
  errors 8/8. `tests/audio33b.mjs realms` 4/4 (town temple interior unchanged), `tests/jobs_places.mjs game` 47/47. Sheet:
  previews/master-villages-final.png.

## 2026-11-06 — The four masters' villages, round 4: each master's own map, entered from the village (branch `mastervil`, dev flag only)
- **Changed:** new `js/online/masterarea.js`: each master keeps a map of their own, entered like the game's other maps
  (`interiors.js` enter/leave; new `def.build` hook builds a realm made elsewhere). The map is the master's live hall
  (`jobplaces.js buildHall`, now exported) built again at the map's origin as a realm feature (so it stands on that map's own
  ground), made richer round it with the village kit (`mastervil.js kit`, now exported): Kallimachos in a sand arena with tiers of
  stone, a seated crowd, banners, braziers, Ares statues; Atalanta in Artemis' grove inside a forest, a range of targets and hay,
  Artemis statues, deer, leaves; Autolycus in the den's pit (its own sunk ground) in a ring of dark cliffs at dusk, violet torches,
  Hermes herms. Circe's map is the temple interior of round 3. The master stands where the hall puts them (`HALLS[..].people`),
  made by `PEOPLE[key].make()`, turns to V and talks the hall's own talk (`talkHere`: Autolycus' colour shift on this rig). A gate at
  the map's rim (walk out or use it) returns V to the village entrance. `masterArena(key)` (exported) gives the map id, the arena
  centre and radius, bounds, arrive and master spots (for the job-4 trial, branch masterboss); `g.masterAreas.enter(key, from)`.
  `mastervil.js`: no master figure in any village; every concept has an entrance (`C.gate`: a gate in the master's colours, or
  the mage's temple door); `masterGuide` (round 3's villagers, generalised): three villagers per village (he/en/es, Hebrew by the
  master's gender) say where the master is, turn (by time) and point at the entrance, and put the goal arrow and map goal on it;
  `People.posOf(master)` answers the entrance.
- **Why:** Roy 06.11 (round 4): "Every master needs an area of their own inside their village that looks like where they are now.
  The battle arena, for example, should be a map of its own."
- **Verification:** a scratch harness on all 10 concepts (warrior A-C, archer A-C, rogue A-B, mage A-B; Hebrew): master hidden in
  the village, npcPos = entrance, 3 villagers talking and pointing at the entrance (within .25 rad), goal arrow on it, the entrance
  takes V into the master's map (realm id = masterArena(key).map), the master's rig there, the hall's own talk (choice menu), out
  again at the entrance by the gate and by walking out, no page errors: all pass. `tests/audio33b.mjs realms` 4/4 (town temple
  interior), `tests/jobs_places.mjs game` 47/47. Sheet: previews/master-areas.png.
- **Also:** round 3's move of mage B's decorative priest off the temple door is reverted (Roy's rule zero: not asked for).

## 2026-11-06 — The four masters' villages, round 3: the wizard inside her temple, villagers point the way (branch `mastervil`, dev flag only)
- **Changed:** `js/online/mastervil.js`: in mage A and B the master no longer stands in the court; she keeps Hecate's basalt temple
  (`C.temple`), inside. Its door (an interact, `kind: 'quiet'` like the town temples) opens the game's own temple interior
  (`interiors.js enterTemple`) with her in the priest's place: the rig is `PEOPLE[key].make()` (so masterlooks' Damnameneus slots in),
  her talk the hall's own (`People.talk`), a triple Hecate on the pedestal, a violet tint. Outside her hall NPC stays hidden and
  `People.posOf(master)` answers the door, so the quests' goal arrow and map goal lead there. Three villagers per village (`C.folk`,
  he/en/es; Hebrew by the master's own gender, read off her rig) say she is inside, turn to the temple and point while they say it,
  and put V's goal arrow (`g.markTarget`: the quest arrow and the map's goal) on the door until she reaches it. The temple blocks the
  walk (one box collider). `interiors.js buildTemple`: optional `def.keeper` / `keeperAt`
  / `statue` (without them the town temples are unchanged).
- **Why:** Roy 06.11 (round 2 review): "I want the wizard to be inside the building, but if you ask a random NPC in his village, he
  points you there."
- **Verification:** a scratch harness on A and B (online dev start, `&mastervil=mage:A|B`, en/he/es): master hidden outside, npcPos =
  door, 3 villagers built and talking through the dialogue, pointing within .2 rad of the door, goal arrow + map goal on the door and
  cleared inside, the interior entered with her rig (and `g.speakers`), her own choice menu, out again at the door, no page errors.
  `tests/audio33b.mjs realms` 4/4 (a town temple interior unchanged) and `tests/jobs_places.mjs game` 47/47. Wizard sheet redone (exterior, villager pointing,
  her inside). There is no mage C concept (A and B only).

## 2026-11-06 — The four masters' villages, phase 1b: art pass on all 10 mockups (branch `mastervil`, dev flag only)
- **Changed:** `js/online/mastervil.js` kit: ground painted as biomes through a dev-only `mv` spec in `jobbiome.js` (ragged
  discs, rects, lanes; the worker rebuilds it from the same spec), laid flagstones / rings / stepping stones, tufts, flowers,
  litter, pebbles, puddles, dry-stone walls, fences, yards (pens, coops, gardens, groves, wood piles, wells), offerings,
  laundry, clutter (`props.js` new `DRESS` export of the kit's amphora / crate / barrel / bale / bush / flowers / pot /
  olive / cypress); `texturize` on everything built here; fire glow sprites, smoke and embers, lamps; motes (dust, leaves,
  fireflies, embers, mist); a per-place post grade. Perf: statues baked with the static parts, critters batched.
- **Why:** Roy 06.11: "invest more in the graphics / detail / texture of all the areas around".
- **Verification:** in-engine renders of all 10 (before/after), main-pass draw calls measured per concept (report); normal
  online start without the flag unchanged (the hook only reads `mv` when the flag passes it).

## 2026-11-06 — The four masters' villages, phase 1: mockups behind a dev flag (branch `mastervil`)
- **Changed:** new `js/online/mastervil.js` (online, dev only): `?mode=online&play=1&mastervil=<warrior|archer|rogue|mage>:<A|B|C>`
  swaps that master's hall build (jobplaces.js) for a concept village + temple, flattens a wider pad, moves the hall's people and
  poses the master (throne, bema, kneeling, drawing a bow, on a platform / beam / tower, at the Hekataion, on the tripod).
  10 concepts (warrior A-C, archer A-C, rogue A-B, mage A-B). `main.js`: one guarded import after installJobPlaces; without the
  flag nothing changes. Live halls, positions, map, server untouched.
- **Why:** Roy 06.11: the masters stand "in the middle of nowhere"; wants a themed small village and a real temple per master,
  chosen from mockups. Sheets: /mnt/project-files/serpents-oath/previews/master-villages-{warrior,archer,rogue,wizard}.png.
- **Verification:** in-engine screenshots of every concept (headless Chromium, noon, no HUD); normal online pages (no flag) load
  as before. No colliders/map/NPC paths yet (phase 2, after Roy picks).

## 2026-11-06 — Job 4: the duel with the path's master (branch `masterboss`)
- **Changed:** `js/online/jobs/masterboss.js` (new): `MasterBoss` (extends boss.js `Boss`; the master's own model from
  `PEOPLE[key].make()`), three phases each (warrior/archer/rogue at 66% / 33%, mage 60% / 30%: a 2.6 s untouchable turn, a
  knock-back wave, a he/en/es line), ground marks for every move (`g.proj` circle/lane, a new ring band with an optional gap), the
  boss bar, boss music. Warrior (Kallimachos): spear thrust, triple charge, shield bash + shockwaves, leaping slam, falling
  spears, war cry (+20% blows, faster, shades of heroes), Wrath (three leaps and a fire ring with one gap). Archer (Atalanta):
  fans of 5/7/9 arrows, arrow rain, silver traps, dash, the golden-apple shot (two crossing in phase 3), the race round the
  ring, Artemis' moon (half the arena, then the other). Rogue (Autolycus): slash, knife fans, poison pools, smoke backstab,
  shadow clones, a five-dash flurry, night in phase 3. Mage (Circe / Iaso): hexes, nova, meteors, sweeping beam (two in
  phase 2+), glyph circles, blink, time-slow, starfall. The arena: `g.masterBossArena(job, path)` when set (the master's own
  place, later), else the flattest open spot by the master's hall, ringed by columns and braziers. Gate:
  `g.masterBoss.gate()` wraps the 'back' option of q_job_war_4, q_job_arc_4 (Iphigenia), q_job_rog_4, q_job_mag_4_hecate /
  _asclepius (`jobs/*_quests.js`; their step texts say the duel waits); a win sets `act[qid].x.mb` and runs the old step
  (the master raises her); a loss is a normal death (30% of the level's EXP, a haven) and the option offers the duel again.
  Solo instance (story fight; authority.js never shares it). Dev: `?mode=online&play=1&masterboss=warrior|archer|rogue|mage
  [&mbpath=asclepius][&mblvl=155]` (`main.js`: story ch2 for it). No server change: job_advance checks only the quest's last
  step, which is unchanged.
- **Why:** Roy: the last part of the job-4 quest a fight with the master, really hard, insane skills for each.
- **Verification:** `tests/masterboss.mjs` (new, 31/31: each of five duels starts from the real option, phases 2 and 3,
  loss keeps the step and offers the retry, win gives job 4; prints the numbers: about 200-240 plain blows of a level-155
  job-3 character in on-level gear (mage: about 420-470 staff blows, its spells x2.1), a x1 blow 11-18% of her life after
  guard). `tests/jobs_archer.mjs` marks the duel won before Iphigenia's job-4 talk. Job tests on the branch: warrior 99/3, archer 94/3,
  rogue 95/3, mage 176/1; every failure also fails on the branch's base 74a9b53 (campaign-vs-old-ref, cast 36/34, Club of Heracles
  break, Snare Arrow mastery, Scythian set, Talaria Dash) except rogue `cast blink`, which passes on a rerun (flaky). Sheet: previews/master-bosses.png.
## 2026-11-06 — Quest marks: gold '!', gold '?', grey '?', and the arrow for things (branch `questmarks`)
- **Changed:** `js/marks.js` HeadMarks: one mark a person, three kinds: '!' (gold, pulsing: a new quest at her level),
  '?' (gold, pulsing: done, the reward / the step ends with her), 'wait' (grey, still '?': under way); the dim '!' + level
  ('lock') is gone; new kind 'arrow' for a thing to use. GoalMark ("go here"): the quest arrow over the ground plate instead
  of the voxel '!'. `js/questarrow.js` (new): the one arrow art, shared by `mobmarks.js` (monsters), marks.js and the maps
  (`ui.js` `pi-qarrow`: map kind 'quest' = the followed goal; 'tutshop' now the '?'). `quests.js markNpc`: priority
  '?' > '!' > 'wait', '!' only when `available()` (level >= needOf(q)), nothing for a quest above her. `main.js`: a story
  spot at a person wears the gold '?' (Charon's markWho too), any other story / quest spot the arrow; explicit `sign` on
  the giants, the wounded man (offers: '!'), the online tutorial's elder and the campaign's priestess / old man ('?');
  `interiors.js` priest shows her real sign. Starting island (online) up to level 3: `markBoost(g)` / `MARKBOOST` (x1.5,
  higher, faster bob, brighter glow, a pulsing gold ring on the ground; the monster arrows grow too). Island guide:
  masters and boatman '?' (a step under way), the signs / quest / kill tips name the grey '?' and the red arrow (he/en/es).
- **Why:** Roy 06.11, MapleStory's model: grey '?' under way, gold '!' a new quest at her level, gold '?' complete; objects,
  places and monsters get our arrow, never '!'; the starting island marks stronger up to level 3.
- **Verification:** `tests/questmarks.mjs` (new, 41/41: each state, priorities, the arrow, the map sprites, the island boost
  at 1/3/4 and off the island, campaign + online dev start, no page errors); `startisle_guide.mjs` 16/16 (updated for the
  masters' / boatman's '?'), `map_marks.mjs` 24/24, `mob_marks.mjs` 25/25. Sheet: previews/quest-marks.png.
## 2026-11-06 — Map icons: hover labels and decluttering (branch `mapicons`, base dfc5169)
- **Changed:** `js/ui.js`: every world-map icon shows a small label (#maptip, the skill tooltip's look) on mouse hover or
  keyboard/controller focus ("Weaponsmith · Elaia", "Priest: skills", "Quest: <title>", "Waystone: <name>", "Dungeon: <name>",
  party members' names); a tap opens the card, which now has the same heading. The minimap's pins show it too
  (`ui.minimapTipAt`). `mapArrange` replaces `mapSpread`: icons laid out on screen by priority (V, goal, followed quest,
  quests, places fixed, travel pins, docks/ferries, caves last); quests and travel pins step aside with a thin leader line
  (`.mapleads`), shops and decorations fold into the icon they would cover ("+N"; a click on it zooms in; its label/card
  lists what is folded in); a town's trades fold into its sign until zoomed in. Icons scale with zoom (0.75 / 0.875 / 1,
  `--mks`); names keep off quests and places (go above their own icon, or wait for a hover); cave names show only up close.
  `js/maps.js`: trade pins carry `town`, online dungeon / boss cave pins `tip`. `js/i18n.js`: `UI.mk` in es, new
  cave/dungeon/bosscave/halls/chiron, `UI.mkTip`. `partymap.js`: members give `data-tip` instead of a native title.
- **Why:** Roy 06.11: hover over icons in town on the map; the map is too crowded.
- **Verification:** `tests/mapicons.mjs` (new) 51/51 (campaign en + he, online dev start en: hover / focus / minimap labels, no two icons on one another at three zooms, trades fold until zoomed in, leader lines, +N zoom, no page errors); `map_marks` 24/24, `questmap` 10/10, `minimap_north` 10/10, `pad2 campaign` 61/61. Sheet: `previews/map-icons.png`.
## 2026-11-06 — Basic blows on the move; mouse buttons bindable (branch `walkatk`, base dfc5169)
- **Changed:** `entities.js` Player: a basic blow (every style) and a held press before its charge no longer root her: she
  walks through it at `catalog.js ATK_WALK_MELEE` (1) with a melee weapon, `ATK_WALK_RANGED` (.65) while a bow draws, a wand's
  orb is cast, or a basic spell replaces the blow (`g.basicIsSpell`, set by `online/jobt1.js` (the spark) and `online/jobs/mage.js`
  (the tier spells); v2 wizard uses the same). No sprint mid-blow; walking, the step-in is skipped; she keeps facing the blow.
  The charged strike's wind-up stays planted. `models.js`: walking, a blow poses the upper body only (legs keep the walk, no
  footwork); `online/avatars.js` keeps remote legs walking under a blow. `keys.js`: `Mouse0..Mouse4` binding codes (defaults:
  left strikes, right shields; `withMouse` migrates older tables, saved flag `mb`), he/en/es names (`MOUSE_NAMES`).
  `input.js`: mouse buttons go through the table, only on the canvas (HUD clicks fire nothing); left still advances dialogue and
  a left click on someone in town still talks (`main.js`, edge `lmb`). `keyboard.js`: the mouse drawn beside the number pad
  (click a button, or press the real right/middle/side button with an action lifted). `main.js` mouse help names the binding.
- **Why:** Roy 06.11: "basic attacks can be done while walking; only an archer, or a wizard's basic spell, slows a little";
  "attacks must also be bindable to the left mouse button".
- **Verification:** `tests/walkatk.mjs` (new). See the branch report for the related suites.
## 2026-11-06 — Monster sounds, phase 2: each foe's own hit / knock / kill (branch `deathsfx`)
- **Changed:** Roy's picks wired in. `js/deathvoice.js`: `DV_PICK` (the one per-family table of the kill sound, B for all),
  `dieDef` (+10%, bosses / giants x1.9 more, a fade-away: releases x1.7 and +.14 reverb), `DV_HURT` / `hurtDef` (hit and knock
  cries in each family's B voice, measured levels), `DV_SFX`. `sound.js` registers them: `enemyDie` plays the kill groan
  (every Enemy death: campaign, online, kills by other players), `monHit` the cry, `deathAt` the Kraken. `hitreact.js` plays
  hit, or knock when the blow throws the foe back (`entities.js` passes heavy / staggering / strong-knock blows on a foe that is
  not heavy; a big hit's flinch counts too); per-foe gaps and the 'mon' group limit as before; `mon_hurt` only as fallback and
  for the Kraken's arms. Gone: `kill_blow` on the killing hit (its weapon impact stays, so a kill is not silent), its kithara
  string, `SFX.die`, `mon_voice` 'die'. Kampe / Echo (`boss.js`, `isle_foes.js`) and the Kraken and its arms (`ferry.js`) play
  their kill groan in place of `kill_blow`; `boss_roar` stays.
- **Why:** Roy 06.11: "B for all", "bosses / giants a bit stronger", "the kill about 10% stronger with a fadeaway", and the
  MapleStory model: every monster has a hit, a knocked-back hit and a kill sound, nothing generic over a death.
- **Verification:** `tests/deathvoice.mjs` (new, 62/62: kills and hits campaign + online + remote kill, no pluck, every sound
  rendered under the old death sound), `tests/hitreact.mjs` types/sound/time/online 31/31 (updated for the new cries),
  `tests/audio33b.mjs` basics/elaia 13/13, `tests/weapon_sounds.mjs` 38/38, `tests/playtest1.mjs` 46/46. Loudest kill (a boss)
  peak -13.2 dBFS vs the old death sound's -2.4.
## 2026-11-06 — Monster death groans, phase 1: options only (branch `deathsfx`, base 5bdbbe8)
- **Changed:** `js/deathvoice.js` (new, not imported by the game yet): 19 death-sound families (canines, big cats, boars, hoofed
  beasts, bears, small critters, birds, serpents, bugs/crabs, sea creatures, oozes, plants, fire, undead, spirits, humanoids,
  stone, giants, bosses), each with three soft groans A / B / C as pure `f(A, t, o)` on the audio.js engine (synthesized, no
  samples), sized by `o.k` / `o.w` (audiodata.js MONSTER_SIZES), a measured `vol` per candidate (`DV_TARGET`), and
  `deathFamilyOf` (+ `DV_OVERRIDE`) mapping audiodata.js `familyOf` onto them.
- **Why:** Roy 06.11: drop the string sound on every monster death (the kithara pluck in `audio.js SFX.kill_blow`, played from
  `entities.js Enemy.hit` and the bosses' `die`); give each monster a very soft groan of its own; he picks from the options.
- **Verification:** every candidate rendered offline through the game's audio.js (OfflineAudioContext, headless Chromium, raw
  master): peaks -18 to -31 dBFS (the string alone -13.8, today's full kill -2.4), loudest 50 ms RMS -28 to -39 (today -11),
  none clips. Audition page built outside the repo. Next: wire Roy's picks (sound.js enemyDie, kill_blow without the pluck).
## 2026-11-05 — No square of light round the artificer by Elaia's weaponsmith (branch `npclight`, base ff06cf4)
- **Changed:** `js/cast.js goldFlicker` flickers a flame part relative to the scale it was built at. The artificer's glowing
  ingot (`makeCrafter`, a `box()` part: unit geometry, its size in its scale) had its scale set outright to ~1 every frame, so
  a .1 m ingot became a ~1.6 m cube of unlit pale-gold light round her tongs. Cones and pivots (the other flames) were unaffected.
- **Why:** Roy 05.11 playtest: "an NPC next to the weapons NPC stands inside a square of light". The artificer (`crafter`) is in
  every town only online (`poi.js planFolk`), so it showed on the online dev start / test page that plays the prologue morning,
  not in a plain campaign save.
- **Verification:** `tests/playtest1.mjs` item 6: every flame on Elaia's people keeps its built size (campaign and online dev
  start), and what the artificer adds to a still frame is her own silhouette.
## 2026-11-05 — Controller pass 2: the whole game playable on a pad (branch `pad2`, base 552550d)
- **Changed:**
  - `js/gamepad.js`: two button layouts (Standard; Triggers: RT strike, A roll, B / LB skills, RB ultimate), stick deadzones with a
    rescaled edge and a sensitivity curve, invert Y, rumble on heavy blows (`rumble`, from `g.shake`), LB / RB = tabs and LT / RT =
    windows (console convention), D-pad wraps at a list's end, the focus comes back by itself when its button is disabled or
    redrawn, A on a text field opens the on-screen keyboard, the chat line opens it by itself, the world map pans with the right
    stick and zooms with LT / RT (a place chosen out of sight is centred), B in the sale window goes back to the wares.
  - `js/padosk.js` (new): on-screen keyboard (Hebrew / English / Spanish letters, Shift, Space, Delete, Done / Send) with quick chat
    messages; left to right in every language.
  - `js/aimassist.js` (new): aim assist for the controller and Keyboard only, never the mouse: a narrow cone (Low 12°, Standard 20°)
    around the right stick / walk / facing, a partial bend (50% / 70%), the foe handed on as the target only when the bent aim
    meets it; no foe outside the cone, to the side or behind. Used by `main.js aimPoint`, `skills.js castSkill`,
    `online/jobarms.js` (ranged blow), `online/jobt1.js` (spark); the aim mark shows the soft target (`mouseaim.js`). Client-side
    only: the server's rules are unchanged.
  - `js/prefs.js` + Settings > Controls > Controller (`main.js padSetHtml`): sensitivity, invert Y, vibration, button layout, aim
    assist (Off / Low / Standard, Standard default); he / en / es.
  - `js/padui.js`: Xbox pads were read as PlayStation ("Xbox Wireless Controller" matched "wireless controller"); keyboard keys drawn
    in hints (`<kbd>Enter</kbd>`, Esc, Space, the arrows) show the pad's own button while the pad is used (`swapKbd`); hint bars
    per window (map, keyboard). `ui.js`: the dialogue says "A to continue" (the pad's glyph). `sellwin.js`: selling the last piece
    no longer drops the focus. `controls.js` / `paddiagram.js`: the HUD labels and the controller picture follow the layout.
- **Why:** Roy 05.11: "it didn't work and it wasn't realistic to use it"; aim assist rule (assist, not an aimbot).
- **Verification:** `tests/pad2.mjs` (new: every flow by the pad alone, the assist cone, layouts, glyphs, mouse / keyboard after
  the pad), `tests/gamepad.mjs` (updated for LB / RB tabs, LT / RT windows).
## 2026-11-05 — Party dungeons 4 and 5: The Drowned Reliquary of Helike, The Starfall Abyss (branch `dungeon45`, base 9e1ba0e)
- **Changed:**
  - Dungeon 4 (levels 120-150, by Kastoria, boss Keteios) and dungeon 5 (150-200, by Chios, boss Ouranos Unmade, the endgame) built: their own lobby, NPC, realm, music, combat room, mechanic room (tide locks `Valves` / `Orrery`, both solo-safe), mini-boss (the Drowned Strategos / Asteria's Shade), boss gate, arena and reward room.
  - Bosses (`deepboss.js`, `keteios.js`, `ouranos.js`): 8 / 6 dangerous parts, 3 / 4 phases, enraged last phase with chained parts, soft enrage, breakable weak points (stagger + damage window or armour), arena-changing blows (flood, wave, undertow; falling plates, wells, beam), every blow telegraphed >= 0.8 s; a short look at the boss at its rise, each phase and its death (camera only, ~2 s).
  - HP (`tools/dungeon_calib.mjs`, a reference party of 6 and a weak party's 15-min ceiling): Keteios 1,334,563,500; Ouranos 2,284,871,700 (DESIGN.md §7.1). Loot tables in Roy's roller shape (existing items only).
  - Server: `20261127120000_dungeons_helike_starfall.sql` (their config rows with loot only, after 20261126120000; no function redefined); setup.sql regenerated.
  - Framework, small and backward compatible (merged onto dungeons 2-3's): `instance.js` (hook points `this.X = EXT[d.id]`, the boss's offset `d.bossOff`, the reward room's own name on the tracker), `lobby.js` (lobby / npc / lobbyTick hooks, before `LOOKS` / `NPC_RIGS`), `bosscore.js` (new DANGER kinds, `off` set, `wind2` lint), `texts.js` (room names, `MECH_TX.valves` / `orrery`), `tools/dungeon_calib.mjs` (new kinds, weak points, `weakCapS`); test fixes in dungeon 1's tests for every dungeon being built.
- **Why:** Roy 05.11, `party-dungeons-brief.md` §5-8; party cap 6 and loot shape (Roy's decisions via the coordinator).
- **Verification:** `tests/dungeons_deep.mjs` (node), `tests/dungeons_deep_flow.mjs` (browser, both dungeons solo), `tests/dungeons_deep_sql.mjs` (local Postgres); dungeon 1's three tests re-run (counts in the report).
## 2026-11-05 — Skills v2: buff stats in combat, buff looks settings, mobility cooldown (branch `sv2-set`; package U)
- **Changed (behind `?skillsv2=1`, off by default):**
  - `js/skillsv2/stats.js` (one line in `install.js`): maxhp, evade, lifesteal, tenacity, reflect, Momentum and Wrath from v2 buffs are real numbers. The engine is wrapped from outside on instances (Hero.stats, Player.damage / slowBy, skillCore.strike / dot, items.post); no core file changed.
  - `js/skillsv2/settings.js` (one line in `install.js`): buff looks quality for self / party / enemy (full, reduced, off). It is a box in Settings > Display through `ui.volumePanel`, kept in `g.flags.sv2q` and in the browser.
  - `js/skillsv2/runtime.js`: a mobility skill's cooldown is its own move (`moveTime`, Roy 05.11), not 6-12 s; its gate closes no longer than the move.
  - RUNTIME_API.md §5, §8, §9.
- **Why:** IMPLEMENTATION_PLAN.md row U, and RUNTIME_API.md "Stats the engine lacks". Roy 05.11: the mobility cooldown rule; mobility levels 40/60/110/170/240 confirmed.
- **Verification:** `tests/skillsv2_stats.mjs`, `tests/skillsv2_settings.mjs` (new), `tests/skillsv2_runtime.mjs` (new `mob` section), skillsv2_catalog, skillsv2_buffs, skills_cd.
## 2026-11-05 — Shop: selling fast, a notice on pieces not for her, drops checked (branch `shop-fast`, base 965ea31)
- **Changed:**
  - `js/sellwin.js`: no question while selling. One click on Sell sells one piece at once (Shift: the whole stack; a
    double click or Enter on a row: one). Rows never move while the window is open; a sold-out row stays, greyed, its
    button "Sold" and dead. A "+N" floats up, coin sound, the top line says what sold. The Epic / Legendary guard (r37's
    question) is now in place: the first click arms the button ("Confirm?"), the second sells; Escape lets it go.
  - `js/shops.js`: `sellItems(…, { soon })` sends the sale window's save (online: the same `save_character_world` +
    `report_progress` as every trade) once the clicks stop (1.2 s) and on close (`flushSales`). No SQL, no server change.
  - Online (`js/online/jobs.js` `fitNote`, `jobshops.js` decorate, `ui.js` openShop, `shops.js` buy): another job's weapon or
    off hand, or her own job's piece over her stats, shows a red line on the offer (he/en/es) and, when bought, a message
    over the shop. The purchase still goes through.
  - Drops: checked, no filter by job (`drops.js` / `catalog.js rollItem`); nothing changed.
- **Why:** Roy 05.11 (shop-fast brief).
- **Verification:** `tests/shop_fast.mjs` (new), `tests/shop_sell.mjs` (its sell part rewritten for the new behavior),
  `tests/shop_fixes.mjs`, `tests/inv_drop.mjs`, `tests/inv_use.mjs`, `tests/items_test.mjs`.
## 2026-11-05 — Party dungeons 2 and 3, cap 6, loot for everyone (branch `dungeon23`, base 9e1ba0e)
- **Changed:**
  - Dungeon 2, *The Kabeiroi Furnace* (40-60, by Pylos): forge theme, levers + fire jets, the Forge Warden, Akmon (9.6 m, 7 parts, 4 phases, lava channels in the overheat).
  - Dungeon 3, *The Vault of the Anemoi* (80-100, by Rhodos): open-sky storm theme, ordered pylons + gusts, the Gale Herald, Thyella (8.4 m, 8 parts, 5 phases, the rim falls, the eye with four lightning rods).
  - Framework (additive): `bossparts.js` PartsBoss (10 new part kinds), realm `THEMES` / lobby `LOOKS` / `NPC_RIGS` hooks, `Pylons` + `makeMech`, shockwave rings / drags / moving and lane patches in `instance.js`, per-dungeon `obj` / `dx` lines, `DG.hitMax` per report.
  - Roy 05.11: dungeon cap 6 (social party stays 8); HP = 6 x reference x 420 for dungeons 1-3 (Rootmaw 519000 -> 801500); a `loot` table per dungeon (ETC + potions guaranteed, a gear roll of the band, any class), rolled and validated on the server; shown in the reward window (he/en/es). Shape: DESIGN.md §4.1.
  - Server: `20261126120000_dungeons_kabeiroi_anemoi.sql` (config update, `dg_roll_loot`, `dungeon_claim` / `dungeon_ack` replaced); setup.sql regenerated.
- **Why:** WP2 + WP3 of `Documentation/dungeons/IMPLEMENTATION_PLAN.md`; Roy's three decisions of 05.11.
- **Verification:** dungeons23_rules 104/0, dungeons23_flow kabeiroi 37/0 and anemoi 40/0, dungeons23_sql 30/0 (local Postgres 16); dungeon 1: dungeons_rules 112/0, dungeons_sql 75/0, dungeons_flow 46/1 under heavy machine load (SLOW=6). The one failure was the after-5-runs count, which counted world NPCs ('quiet' interactables, crowd meshes) that streamed in near the lobby, not dungeon objects. The check now leaves those out (it passes on the logged numbers).
## 2026-11-05 — Roy's playtest fixes: dress, fresh-start weapon, Charge, FPS options (branch `playtest1`, base 965ea31)
- **Changed:**
  - The black battle dress bought in the morning is hers at once. It goes into the satchel and is worn in the body slot.
    (`main.js ownDresses` runs every frame now. The online dev start keeps that dress as its one outfit.)
    Before, it was only drawn on her, and came into the satchel up to 60 frames later, unworn.
  - A new journey's V owns no weapon (`rpg.js Hero.bare`, from `main.js startGame`; also the online dev start's
    prologue). The hand slot and the satchel are empty, and she cannot fight until the morning's sword, her first weapon.
    `Hero.arm()` gives the spear if a town has no weaponsmith. Dev starts in a later chapter keep the spear.
  - Charge is learnt and on the bar from the start (`skillrules.js`: "the CHARGE you get at the start"). The morning's
    list is now sword, shield and dress (340 drachmas). The temple is off the list.
  - Settings > Display: the FPS limit is "Unlimited" or a number the player sets (30-360, slider + number field;
    `js/fpsopts.js`, `prefs.js` fpsCap / fpsCustom). A note says when V-Sync holds the rate.
- **Why:** Roy's playtest 05.11 (a fresh campaign).
- **Docs vs Roy:** DESIGN.md still names a starter weapon (`village_blade`). Roy's word wins: no weapon at the start.
- **Verification:** `tests/playtest1.mjs` (new; all five), `skills_cd` 26/0, shop / inventory / start-isle / perf tests (see the commit).

## 2026-11-05 — Party dungeons: framework + dungeon 1 (branch `dungeons`, base fbd0d53)
- **Changed:** BETA ONLINE party dungeons (`js/online/dungeons/`, off with `?nodungeons`, never in the campaign).
  - Five dungeons in the table. Dungeon 1, *The Rootbound Delve* (levels 20-30), is built end to end:
    - the lobby by Stymphalos: NPC Deiokos, his window, a gathering circle, a map mark;
    - party entry rules on the server, naming the member who blocks it;
    - an instanced realm with its own realtime zone, and a route of 7 rooms: waves, a solo-safe twin winch, a mini-boss, a ready check, the arena, the cache;
    - the boss Rootmaw: 5 parts, 3 phases, every blow telegraphed >= 0.8 s, an emergence, a stagger, a stuck/exposed core, an enrage, a death;
    - an HP bar with a phase strip; personal loot once per member; cleanup.
  - Server: `20261124120000_party_dungeons.sql`. It adds instance, member, reward and log tables and the `dungeon_*` RPCs. Boss HP is the server's tally of capped damage reports, and completion and reward are idempotent. A RESTRICTIVE realtime policy limits `zone:r.dg-*` to the roster.
  - `main.js`: install + update hooks; on rise, a realm with `keepFoes` keeps its monsters.
  - Calibration tool `tools/dungeon_calib.mjs`: Rootmaw HP 519000 = 4 x 308.9 x 420.
- **Why:** Roy 05.11, `party-dungeons-brief.md`.
- **Verification:**
  - `tests/dungeons_rules.mjs` 107/0 (node);
  - `tests/dungeons_flow.mjs` 47/0 (browser: solo run, phases, server hold, reward once, wipe, 5 runs without leaks, switch, campaign);
  - `tests/dungeons_sql.mjs` 74/0 (local Postgres).
  - Docs: `Documentation/dungeons/` (AUDIT, DESIGN, IMPLEMENTATION_PLAN).

## 2026-11-05 — Skills v2: the skill tree and its points (branch `sv2-tree`, base f26c431; packages T + S)
- **Changed (behind `?skillsv2=1`, off by default):**
  - `js/skillsv2/tree.js`: nodes from the catalog, points per TREE.md 3 (earned by level inside the tier, veteran
    points on the next advancement), learn rules, respec (free once per advancement, then 200 + 10/level drachmas),
    the wizard's major path (oath / pick; a changed oath gives her points back), carry-over of the old kit, the server's
    word (`adopt`), the gate (`validateTree`: no dead ends). `PRICE_MODE = 'points'` is Roy's one switch (TREE.md 5).
  - `js/skillsv2/treeview.js` (one line in `install.js`): the K window shows the five tiers as tabs (the wizard's in a
    Damage and a Support group, the move and ultimate shared in both), rows by prerequisite depth, connectors, category
    colours, costs, locks with their reason, a preview (jobtour.js reel), Learn / Reset / major path in the window.
  - `server/supabase/migrations/20261125120000_skills_v2_points.sql` (+ setup.sql): cost table generated from the
    catalog, `learn_v2_skill`, `respec_v2_skills`, `v2_tree_state`, backfill from `job_skill_learnt`. NOT applied.
- **Why:** skills-redesign brief 9; Documentation/skills-v2/TREE.md, IMPLEMENTATION_PLAN.md rows T and S.
- **Client before the migration:** learns stay on the device (world save `flags.sv2t`), queued, sent once the RPC exists.
- **Verification:** `tests/skillsv2_tree.mjs` (new), `tests/skillsv2_sql.mjs` (new, local Postgres), skillsv2_catalog,
  skillsv2_buffs, online_skilltree.

## 2026-11-05 — Soft particles, no flying cubes (branch `soft-fx`, base eef0dd3)
- **Changed:** every spark, chip, ember, mote and dust puff is a small soft round dot instead of a pixel-shaded cube:
  - `js/softfx.js`: one shared radial-gradient texture, `softSprite` / `softDot` helpers.
  - `entities.js` Particles + `fxbatch.js`: still one instanced mesh and one draw call, now camera-facing quads
    (4 vertices instead of 24) with one ShaderMaterial. Counts x0.6, life x0.85, colour tinted (no violet-grey
    shade), smooth fade. `?nofxinst` uses sprites.
  - The skill kit's `debris`, `trail`, `core`, seg10 `cube()`, seg01 `SK.box` motes, seg05/06 bead tethers,
    Nyx's dome stars, the blizzard flakes and the level-up motes (`fx.js`) follow.
  - The bow/weapon charge throws fewer motes and its rings are fainter.
  - Shaped boxes (beams, bars, props) are unchanged.
- **Why:** Roy 05.11 on `bow-preview.png`: "all the squares around the character ... take this out, make it into
  something much more subtle", game-wide.
- **Verification:** new `tests/soft_fx.mjs`; bow_draw, remote_vfx, attack_looks, hitfx, hitreact re-run.
  Preview: `fx-preview.png`.

## 2026-11-05 — Starting island (branch `start-island`, base 257f21a)
- **Changed:** online, new characters start on Prote, a hidden island in the north-east sea (`js/startisle.js`,
  `js/online/startisle/`). It has:
  - the old start village (same plan, statue, Kleon's tutorial);
  - Skala, a harbour hamlet;
  - the Circle of the five masters, each with a live demo using the game's own rig, animations and skill effects;
  - monsters of levels 1–6 only;
  - 7 quests (he/en/es) from level 1 to the level-9 letter for Chiron near Elaia;
  - a one-way boat to Elaia's quay with a fade.
  - The guide (`guide.js`) explains every step through `ui.tip`, gives advice toasts by her level, and puts the
    townsfolk's `!` / `?` head marks over the island's people.
  - Quest helper (whole game): only the current step can be followed; the giver only on the way back (`quests.js` `atGiver`).
  - The mainland's level curve stays anchored at the old start by Elaia.
  - SQL: `20261123120000_starting_island.sql` (Roy applies it; the boat works before it).
  - Rollback: `START_ISLE_ON` / `?oldstart=1`.
- **Why:** Roy's `starting-island-brief.md` and his 05.11 follow-up (very guided, marked quest monsters, the boat
  explained, the quest-helper rule).
- **Verification:** SwiftShader, local only.
  - New tests:
    - startisle_flow 45/0
    - startisle_spawns 9/0
    - startisle_existing 12/0
    - startisle_sql 16/0 (local Postgres)
    - startisle_guide 16/0
    - quest_helper_steps 13/0
  - Regressions passing:
    - chunk_worker 45/0, mob_marks 25/0, statue 22/0, minimap_north 10/0, potions 75/0
    - quest_exp 45/0, quest_parallel 26/0, quest_ui 67/0
    - start_fixes 15/0 (now with `?oldstart=1`), map_marks 24/0 (giver button only on the way back)
    - v31_world 14/14, jobs_tour 29/0
  - online_tutorial 31/1: now runs on the island. The one failure is the mouse-aim check, which base 257f21a also fails
    at this load (30/2).
  - Pre-existing failure, same on base 257f21a: online_bestiary 40/1 (two pages at the stream edge).
  - Load timeouts (the machine was at load ~40): npc_overlap ran out of time with 79 places checked, 0 overlaps.
    online_mobs 61/2: the `spots` ring check passes after the level-anchor fix, and rings 0–3 match base. The `scale`
    check failed while running at fps 0.4; it was not compared against base.
  - Not verified: real multi-client play against the live server, and a real GPU browser.

## 2026-11-05 — Skill rules: one skill under 10, no attack cooldowns (branch `skills-cd`, base 04db653)
- **Changed:** new `js/skillrules.js` (classes, rules); weapons.js / skillcat.js raise every pre-10 skill but Charge to 10
  (owned ones locked until then); attack skills cooldown 0 and damage x0.8, moves cooldown 0, buffs/heals/summons/ultimates
  unchanged; one shared gate of one basic blow per cast (scales with attack speed) plus a skill's own animation; skill blows
  give no mana back; online: Piercing Arrow -> Ricochet Arrow, no shared (non-job) skills (locked 'general', not sold).
- **Why:** Roy 05.11 (four requests and two clarifications). PROGRESSION.md "Skill rules".
- **Verification:** `tests/skills_cd.mjs` (new) and the related job / tree / quest tests against master (see the commit).

## 2026-11-05 — Performance and online pass (branch `perf-online`, base 257f21a)
- **Changed:** `rigbatch.js` sync check skips the transform test for bones and live parts (per-node kind array;
  `?norbfast` = old check) and spends at most 3 ms a frame on first merges (`?rbnobudget` = no budget).
  `online/realtime.js`: own position sent at 1/s instead of 5/s when every other player in the nearby zones is known
  to be more than 300 m away (`?rtnofar` = off); presence signatures verified once per (signature, text, key), not
  on every presence sync. New `tests/online_rate.mjs`, new `tools/rpcbench.mjs` (server call cost, local Postgres).
- **Why:** client's `perf-online-brief.md`: frame pacing in fights, spawn hitches, realtime message rates.
- **Verification:** SwiftShader, CPU ms only, load 30-45. In-page A/B, 120 mobs: rigbatch sync 5.0→3.8 ms (-24%).
  30 monsters spawned in view: worst frame 330-590→49-142 ms (merges spread over ~25 frames). Far player: 4.37→1.00
  msg/s; presence verifies per sync with 30 players: 30→1. `online_rate` 6/6 (master: far rate and verify count
  fail). Pass: freeze, see_through, seraph_draws, hitreact, mob_marks,
  map_marks (24/0 on rerun; 23/1 under load, the fixed-wait flake), mouse_aim, perfhud, online_looks, online_mobs_r36,
  remote_vfx, npc_overlap, online_rate. online_sync 27/2 (master 25/4; the same "B sees A skill" and spot d cases
  fail on both). online_authority branch 38/3, 35/6 vs master 40/1, 39/2, 38/3 at the same load: sections a/b/c fail
  on both (K4). No SQL change.

## 2026-11-04 — GPU/CPU pass (branch `gpu-pass`, base 350f126)
- **Changed:** `seethru.js` no longer raycasts the far land or anything with a world radius ≥1000, and its candidate
  rebuild walks the scene without a closure (skips inside rigs). New `fxbatch.js`: particles drawn as one instanced
  mesh (`?nofxinst` = old path). New `shadowmerge.js`: still (frozen) casters of a town/site merged per 48 m cell
  for the shadow pass only (`?noshadowmerge` = off).
- **Why:** client's `gpu-brief.md`. Audit: see-through raycasts against the 80k-triangle far land were 54–66% of the
  busy main thread; particles cost one draw each; static props cost one shadow draw each.
- **Verification:** A/B interleaved on SwiftShader (CPU ms only): loop median quiet 251→17, town 143→49, 120 mobs
  230→53–106, particles 104→44 ms; fx scene draws 701→~275; Elaia shadow merge 303→262 draws. Frame pixel checks
  identical (Elaia: 1 pixel of 518k). Tests freeze, see_through, seraph_draws, mob_marks, mouse_aim, hitfx,
  hitreact, perfhud, online_looks, online_mobs_r36, remote_vfx pass; map_marks 23/1 is a fixed-wait timing flake
  under load (passes with longer waits). GPU ms not measured: needs the client's F3.

## 2026-11-04 — Studio setup: project documentation (branch `studio`, base 777e434)
- **Added:** root `CLAUDE.md`; `Documentation/` PROJECT_OVERVIEW, ARCHITECTURE, ROADMAP, BACKLOG, DECISIONS,
  KNOWN_ISSUES, RELEASE_NOTES, CHANGE_LEDGER, CONTINUATION_HANDOFF.
- **Why:** client's Studio Charter §3.1, §4.2, §8, §20.6 (small always-loaded context, evidence-based system map,
  one source of truth, continuation handoff).
- **Not changed:** no game, server, launcher or test code. Existing docs (`ENGINE.md`, `DESIGN.md`, `PROGRESSION.md`,
  `server/README.md`, `docs/*.md`, `hercules/README.md`) kept and linked. `.claude/` and
  `Documentation/AI_SKILLS_CATALOG.md` are owned by other setup agents.
- **Verification:** docs only; facts checked against the repository and the v37 handoff (`START-HERE.md`). No tests run.
- 2026-11-04 — NPC overlap fix (branch npc-overlap): shopkeepers, temple keepers, crowd figures and wandering townsfolk keep apart; Chiron/Guild Master/Banker reserve separate square spots online; click/[E] picks the person under the cursor. Test: `tests/npc_overlap.mjs` (0 overlaps in 37 campaign + 42 online places).

## 20.11 Password rule relaxed (Roy)
- launcher/app/ui/rules.js `passwordProblem`: only EMPTY / SHORT (under 8) / LONG (over 72 bytes) remain; WEAK, REPEAT and SAME checks removed. Strength meter unchanged. launcher/test/account.test.mjs updated.
- Not changed: Supabase Auth dashboard password settings (Roy), the website form (separate repo).

## 25.11 Campaign chapters 5-20 (Roy: the 20-chapter campaign package)
- **Added:** `js/campaign/` (campaign only, loaded by `story.js` when the story passes chapter 4): `stage.js` (a chapter's own
  stage realm: one painted ground sheet, baked props), `cboss.js` (data-driven bosses: phases, telegraphed attacks, yield),
  `chapter.js` (runs a chapter: saved beats `cN_*`, flags `cf_*`, side errands, boss retries, the story door in the world),
  `ch05.js` ... `ch20.js` (one chapter each: stage, boss, he/en lines, 1-2 side errands). `tests/campaign_play.mjs` (a bot plays
  a chapter, or `TO=20` several in one session; reports page errors and settled draw calls).
- **Changed:** `story.js` (`CHAPTERS` runs to ch20; chapter 4 no longer waits for ever; `g.stage` stays capped at 4 so the wild
  world is unchanged), `isle.js` (the "to be continued" card and "next update" toast at the end of chapter 4 removed: the story
  goes on), `boss.js` (telegraph helpers exported, no behaviour change).
- **Fixed (existing bug found on the way):** `worldpal.js` painted ground with a forced kind (`paintWorld(m, {kind})`: the Last
  Island, interiors, portal realms) did not compile since worldlook2 (`mnh`/`mxw` declared only in the other branch), so those
  floors were not drawn. One declaration moved.
- **Story decisions:** the King with No Name is Deucalion (named first in chapter 12); chapter 7 is Medusa's sanctuary (the
  third thing); the coin, thread and stone open the way out in chapter 12; only Val is playable, Roye follows from chapter 13;
  foe levels follow the hero (`C.lv`), no forced grind.
- **Not changed:** chapters 1-4's content, Online (the story never runs there; no SQL, no shared table), saves format (beats
  and flags only).
- **Verification:** see the commit message of the merge for the bot's results per chapter. Not tested: real play (balance,
  pacing), dying and retrying a boss, the Hebrew lines on screen, frame times (draw calls only).

## 25.11 Online: bought clothes were gone after leaving (Roy: "bought clothes in ONLINE, put them on, left, they were deleted")
- **Cause:** the rogue's and the mage's clothiers (Myrrhine, Philyra) sell two sets that exist online only (`hallwares.js`:
  `set_cutpurse_*`, `set_acolyte_*`). They were registered by `installJobShops`, which `main.js startGame` reaches AFTER
  `new Hero(save.hero)`; the Hero drops every piece it does not know as it reads a save (`rpg.js`), so the pieces (worn or
  not) were gone on the next entry and the next world save wrote the world back without them. The coins were already paid.
  The server was not at fault: `save_character_world` keeps the pieces (tested). Warrior / archer clothes were not affected.
- **Fixed:** `js/online/play.js onlineSave` registers the two sets before the save is made (as it does the starter axe).
  `js/main.js startOnline` also waits for WEAPONS 200's own load before the save is read (same class: a hero read before
  that module finished would drop its weapons; found by the new test, not seen in play).
- **Test:** `tests/clothes_keep.mjs` (buy at all four villages -> wear -> world through `save_character_world` on the local
  Postgres -> a new page reads it in main.js's order: owned, worn, coins, next save). Fails on master (3 checks), passes here.
- **Not changed:** no SQL, nothing for Roy to run. Pieces already lost cannot be found again on the server (a purchase is
  not logged; the world was overwritten): see `KNOWN_ISSUES.md`.
## 26.11 Warrior & Archer skill rework, 64 skills (Roy 25.11: "Warrior & Archer Skill Redesign"; BETA ONLINE only)
- **Added:** `js/skillsv4/rework.js` (budget 8 / 8 / 8 / 6 / 2, ids, kept / retired), `js/skillsv4/wa/` (`war_data.js`,
  `arc_data.js`: the two tables, every open value marked TBD; `prims.js` persist / every / ghost; `runtime.js` passives, EXP boon,
  dragon colour, stand-in RPCs; `sfx.js`; `icons_data.js`), `js/skillsv4/skills/wa_war.js`, `wa_arc.js` (the 64 behaviours),
  `js/skillsv4/sheet_wa.js` (second icon sheet, built by `tools/skills_wa_atlas.mjs` from the game's own sheet),
  `tools/skills_wa_sql.mjs`, `tools/skillsv4_pre_wa.mjs`, migration `20270101100000_skills_war_arc.sql` (setup.sql regenerated),
  tests `skills_wa_data`, `skills_wa`, `skills_wa_cases`, `skills_wa_sql`. Docs: `docs/skills-rework.md` section 10.
- **Changed (shared files, small hooks):** `js/skillstd.js` (`SURE_CRIT`: a hit row's `crit` is a guaranteed critical),
  `js/skills.js` (a passive is never cast), `js/entities.js` (three online-only foe states: blinded aim, +damage taken, reversed
  walk; inert unless a rework skill sets them), `js/online/netloot.js` (`g.lootMayPick`), `js/online/jobs/partybuff.js` (a rework
  blessing sent to the party), `js/skillsv4/{index,registry,kit,online,ticks,icons}.js`, `skills/index.js`.
  Old tests pinned to the kits they describe (`?skillswa=0`): `skillsv4_b01..b10`, `_wiring`, `_net`, `_ticks`, `_sql`, `skills190_data`.
- **Existing characters:** 15 skills keep their id (hers at no cost, same place on the bar); 65 are retired and paid back in full
  once by `skills_v4_sync` (also 36 pre-v4 skills whose successor is retired); the 49 new ones are bought at the trainers.
- **Not changed:** the campaign (skills, tables, saves), the rogue's and the wizard's kits, the damage cap's data
  (`capdata.js` / `curvedata.js`: regenerating retunes all four professions together; left for Roy: `skill_pct --check` is stale).
- **SQL:** `20270101100000_skills_war_arc.sql`, to run BEFORE publishing. Nothing was run against the live project.
- **Performance:** every field / summon / ring is one entry in one list stepped by one updater on game time (no per-frame
  allocation in the tick paths; module scratch, pooled motes). Draws a cast adds, measured mid-cast with the draw on
  (`SHOTS` run, 960x540, bench of pinned foes): Wrath of the Faultline +2, Sanctuary of Steel +1, Dominion of Flying Blades +1,
  Triad of the Elements +1, Grove of Artemis +1, Heaven's Thunderfall +2. The view itself in that bench (up to 14 foes with their
  plates and damage numbers) read 81-327 draws; that is the bench, not the skills. Frame times were not measured.
- **Verification:** `skills_wa_data` 207 / 0; `skills_wa war` 44 / 0, `skills_wa arc` 47 / 0 (headless, NODRAW, no page error);
  `skills_wa_sql` 32 / 0 and `skillsv4_sql` 27 / 0 on local Postgres; `make-setup --check`, both generators `--check`.
  The set `tests/pick.mjs` names: skills_catalog 28 / 0, skillsv4_wiring 48 / 0, skillsv4_net 16 / 0, skills_cd 26 / 0, attack_speed
  17 / 0, vitals 83 / 0, atkqueue 21 / 0, skills190_icons 9 / 0, server_checks 42 / 0, online_mobs 63 / 0, skillsv4_ticks 15 / 0,
  skills190_data 38 / 0; skills_combat 136 / 7 and skillsv4_roles 2 / 3 (both the same on the base commit); skill_pct 44 / 3 (the
  stale cap data, the archer at 77, and Dominion of Flying Blades' 50% rule the tool does not know). Not run: skillsv4_b01..b10.
  Not tested: two real players in a party (party blessings, the EXP boons on another client), the live server, play balance,
  Dominion of Flying Blades' 50% target in play, the icons and the dragon looks by eye.

