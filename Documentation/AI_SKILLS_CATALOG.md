# AI Skills Catalog: Serpent's Oath

The Claude Code skills and agents for this repo: what is installed, what was rejected and why, and how to update them safely.

- **Last discovery and update check:** 2026-11-04
- **Confirmed stack:** three.js **r180**, vendored (`js/three.module.min.js` and `js/three.core.min.js`, `REVISION="180"`); WebGLRenderer (`js/render.js`); plain ES modules with no bundler in development; an esbuild IIFE bundle for release (`launcher/build/build-content.mjs`); an Electron launcher in plain JS (`launcher/app`, version 1.7.0); Supabase for online play (Postgres with RLS and `SECURITY DEFINER` functions, realtime, and two Deno edge functions, under `server/supabase/`; `js/vendor/supabase-js-2.117.3.mjs`); tests are Playwright-core scripts with headless Chromium (`tests/*.mjs`), `node --test` (`launcher/test`, `tests/*.test.mjs`), and a local Postgres 16 (`tests/sql/pg.mjs`). There is no physics library, no UI framework (DOM and CSS), and no React, Phaser, Babylon, Unity, Godot or Unreal.

## Most useful installed skills

| Purpose | Skill | Invocation |
|---|---|---|
| Online database: schema, RLS, indexes, locking | `supabase-postgres-best-practices` | loads when the task involves SQL or RLS; `/supabase-postgres-best-practices` |
| Frame time and draw calls in three.js | `threejs-performance` | `/threejs-performance` |
| Custom shaders, `onBeforeCompile`, shader chunks | `threejs-shaders` | `/threejs-shaders` |
| Project workflows (written here) | `studio-start`, `feature`, `bugfix`, `architecture-review`, `performance-audit`, `visual-review`, `gameplay-review`, `regression-test`, `release-check`, `documentation-update` | `/<name>` |

Specialist agents (`.claude/agents/`): `technical-architect` (read-only), `gameplay-engineer`, `rendering-performance-engineer`, `online-backend-engineer`, `ui-ux-techart`, `qa-release-engineer`.

## Catalog (every candidate evaluated)

The version is the HEAD commit of the source repo at download time (a shallow, blobless clone). Downloads went only to a scratch folder and were read as data; no script from any of them was run.

| Skill | Status | Domain | Source | Version | License | Relevance | Security review | Overlap | Invocation |
|---|---|---|---|---|---|---|---|---|---|
| supabase-postgres-best-practices | **Installed** | Online / DB | https://github.com/supabase/agent-skills/tree/main/skills/supabase-postgres-best-practices | `c9be0e931b79` (2026-10-02), skill v1.1.1 | MIT | 30+ migrations, RLS, `SECURITY DEFINER` functions, trade and bank locking | Markdown only (SKILL.md + 34 reference files). No scripts or hooks. Contains links only, no commands that reach the network. Copied verbatim. | none | `/supabase-postgres-best-practices` |
| threejs-performance | **Installed** | Rendering / perf | https://github.com/cloudai-x/threejs-skills/tree/main/skills/threejs-performance | `0e181866f095` (2026-10-19) | MIT | The game is CPU-bound on render submission: draw calls, instancing, BatchedMesh, shader stalls | Markdown only. **Local addition:** a one-line project note says it targets r186 and the project uses r180, and to skip R3F and WebGPU. | `performance-audit` (project-specific: our probes) | `/threejs-performance` |
| threejs-shaders | **Installed** | Rendering / GLSL | https://github.com/cloudai-x/threejs-skills/tree/main/skills/threejs-shaders | `0e181866f095` | MIT | 24 modules use `onBeforeCompile` / `ShaderMaterial` (`seethru.js`, `pxfx.js`, `fountainfx.js`...) | Markdown only. Same local r180 note. | none | `/threejs-shaders` |
| supabase (main skill) | Rejected | Online | https://github.com/supabase/agent-skills/tree/main/skills/supabase | `c9be0e931b79` | MIT | Useful security checklist | It instructs schema changes via MCP `execute_sql` and the CLI against the database, creating `.mcp.json`, and fetching the changelog before each task. That conflicts with the rule "never write to the live DB" while a Supabase MCP is connected. Its RLS and `SECURITY DEFINER` checklist is summarized in `.claude/agents/online-backend-engineer.md`. | postgres skill | n/a |
| threejs-fundamentals, -geometry, -materials, -lighting, -textures, -loaders, -animation, -interaction, -postprocessing, -asset-pipeline | Deferred | Rendering | https://github.com/cloudai-x/threejs-skills | `0e181866f095` | MIT | General API reference. The game builds its own procedural rigs, so there are few loaders or glTF | Markdown only. About 500 lines each, so the context cost is high for little gain today. | each other | install one only when a task needs it |
| threejs-react-three-fiber | Rejected | Rendering | same | same | MIT | No React | n/a | n/a | n/a |
| threejs-game-skills (9 skills: director, gameplay-systems, debug-profiler, qa-release, ui-designer, aaa-graphics, 3d/image/audio generators) | Rejected | Game / three.js | https://github.com/majidmanzarpour/threejs-game-skills | `8286774b22a2` (2026-09-27) | MIT | Three.js games, but built around a Vite + TypeScript scaffold | Python scripts and an `install.sh`. `probe_asset_credentials.sh` reads API-key env vars. The generators call paid external APIs (Tripo, Gemini, ElevenLabs). debug-profiler and qa-release overlap our probes and skills. | performance-audit, regression-test | n/a |
| threejs-game-skills (GameSkill tuned build) | Rejected | Game / three.js | https://gameskill.dev/skills/threejs-game-skills | built from `8286774b22a2` | MIT | Same as above | Same scripts plus a Vite scaffold. The ZIP was not downloaded. | as above | n/a |
| game-performance, multiplayer-netcode, shader-programming, threejs-scenes | Deferred (not verified) | Perf / net / GLSL | https://claudeskills.page/skills/gamedev/ | none published | "MIT" (site footer) | Topics fit | No source repo or commit. Published 2026-11-04 by "Claude Skills editors". The download host was blocked by the network proxy (403), so the files could not be inspected. game-performance bundles a Python script. Revisit when a git source with history exists. | threejs-performance, performance-audit | n/a |
| unity / unreal / godot / phaser / ecs-architecture (Bevy) and the other claudeskills.page gamedev skills | Rejected | Engines | https://claudeskills.page/skills/gamedev/ | n/a | n/a | Wrong engine or stack | n/a | n/a | n/a |
| web-games | Rejected | Web game | https://github.com/sickn33/agentic-awesome-skills/tree/main/skills/game-development/web-games | `48de968b4615` (2026-11-04) | MIT (code) + CC BY 4.0 (content) | Generic advice on choosing a framework. The engine is already chosen | Markdown only | studio skills | n/a |
| multiplayer, game-development, 3d-games, game-design, game-art, game-audio | Rejected | Generic gamedev | same repo, `skills/game-development/` | `48de968b4615` | MIT + CC BY 4.0 | Short generic principles (server authority, lag compensation) that are already in the agents and the code | Markdown only | online-backend-engineer, gameplay-review | n/a |
| 2d-games, mobile-games, pc-games, vr-ar, engine-selection | Rejected | Gamedev | same repo | same | same | Not this game | n/a | n/a | n/a |
| web-shaders | Rejected | GLSL | https://github.com/owenob1/web-shaders-agent-kit | `f0277588972b` (2026-07-13) | MIT | Shaders | The SKILL.md is markdown, but the kit recommends adding MCP servers (context7 via `npx`, shadertoy with an API key). It overlaps the installed threejs-shaders. | threejs-shaders | n/a |
| Three.js-Claude-Skill-Package (24 skills) | Rejected | Rendering | https://github.com/OpenAEC-Foundation/Three.js-Claude-Skill-Package | `6c190f0db95d` (2026-03-30) | MIT | three.js | Markdown. Large (300 to 400 lines each). Includes IFC, XR, R3F and drei. Duplicates the cloudai skills. | threejs-performance | n/a |
| electron-best-practices | Rejected | Launcher | https://github.com/jwynia/agent-skills/tree/main/skills/tech/development/tooling/electron-best-practices | `e02ec7e226a6` (2026-02-24) | MIT in the skill's frontmatter; no repo LICENSE file | Electron, but for React + electron-vite + Forge + TS | Deno scripts (scaffold, analyze). Different architecture from our plain-JS launcher with its own build scripts. | qa-release-engineer | n/a |
| playwright-cli | Rejected | QA | https://github.com/microsoft/playwright-cli/tree/main/skills/playwright-cli | `f50f57905b9f` (2026-11-04) | Apache-2.0 | Browser automation | Needs the `@playwright/cli` tool installed globally (a system-wide change). Our tests are standalone playwright-core scripts with their own harness. | regression-test | n/a |
| webapp-testing | Rejected | QA | https://github.com/anthropics/skills/tree/main/skills/webapp-testing | `ca45fc496a34` (2026-10-28) | Apache-2.0 | Local web testing | Python Playwright plus a `with_server.py` helper that starts processes. The project uses Node playwright-core. | regression-test | n/a |
| frontend-design | Deferred | UI | https://github.com/anthropics/claude-plugins-official/tree/main/plugins/frontend-design | `fa4eb54397ee` (2026-11-03) | Apache-2.0 | Web UI aesthetics. Game UI follows our own art direction | Markdown. Already available in this environment as the plugin skill `frontend-design:frontend-design`, so no project copy. | visual-review | `/frontend-design:frontend-design` |
| playwright (plugin) | Rejected | QA | https://github.com/anthropics/claude-plugins-official/tree/main/external_plugins/playwright | `fa4eb54397ee` | per plugin | Browser control | An MCP server (`npx @playwright/mcp@latest`, unpinned). We already drive Chromium from scripts. | regression-test | n/a |
| security-guidance (plugin) | Rejected | Security | https://github.com/anthropics/claude-plugins-official/tree/main/plugins/security-guidance | `fa4eb54397ee` | per plugin | Security warnings | Hooks on SessionStart and UserPromptSubmit run Python, install the Agent SDK, and make LLM review calls (network). Hooks and settings belong to the settings owner. Built-in `/security-review` covers it. | built-in `/security-review` | n/a |
| code-review, pr-review-toolkit, feature-dev, code-simplifier (plugins) | Deferred | Review | https://github.com/anthropics/claude-plugins-official/tree/main/plugins | `fa4eb54397ee` | per plugin | Review workflows | Not inspected in depth. Built-in `/code-review` and `/simplify` already exist, and `feature` is a project skill. | built-ins | n/a |
| context7 (plugin) | Rejected | Docs | https://github.com/anthropics/claude-plugins-official/tree/main/external_plugins/context7 | `fa4eb54397ee` | per plugin | Live library docs | An MCP server with network docs lookups. three.js is vendored and pinned. | n/a | n/a |
| skill-creator | Deferred | Meta | https://github.com/anthropics/skills/tree/main/skills/skill-creator | `ca45fc496a34` | Apache-2.0 | Writing new skills | Already available as `anthropic-skills:skill-creator`. | n/a | n/a |
| chrome-devtools skills (awesome-copilot and others) | Rejected | Perf | listed on skillselion.com (`github/awesome-copilot/chrome-devtools`) | not checked | unknown | Profiling | They wrap the chrome-devtools MCP server. Our `tools/cpuprof.mjs` and `tools/frameprof.mjs` already use CDP profiles headless. | performance-audit | n/a |
| skills.sh registry and the `skills` CLI | Not verified | Registry | https://www.skills.sh/docs | n/a | n/a | Discovery | skills.sh was refused by the network proxy. The CLI was not run: skills were copied by hand after reading them, as charter 6.5 prefers. | n/a | n/a |

## Domain coverage (charter 6.3)
- **Engine and architecture, game loop, scene and asset lifecycle:** project skills `architecture-review` and `feature`, and the `technical-architect` agent. No external skill fit the custom engine-on-three.js design.
- **Rendering, WebGL, shaders, instancing, profiling:** `threejs-performance`, `threejs-shaders`, the `performance-audit` skill (our probes), and `rendering-performance-engineer`. WebGPU: not used; the GPU brief forbids WebGPU-only.
- **Gameplay systems** (combat, skills, items, AI, quests, economy): `gameplay-review`, `bugfix`, and `gameplay-engineer`. External skills were generic or for other engines.
- **World and content, pixel art, assets:** `visual-review` and `ui-ux-techart`. There is no external asset pipeline: the art is procedural (`js/pxart.js`, `js/worldpal.js`).
- **Online and live** (server authority, anti-cheat, RLS, persistence): `supabase-postgres-best-practices` and `online-backend-engineer`. A netcode skill is deferred (no verified source).
- **Quality and release:** `regression-test`, `release-check`, `documentation-update`, and `qa-release-engineer`.

## Capabilities that are not skills (charter 6.8)
| Need | Provided by |
|---|---|
| Headless browser | Local tools: `playwright-core` (scratchpad npm, `$PW_CORE`) and Chromium at `/opt/pw-browsers/chromium` (SwiftShader, **not a real GPU**) |
| Real-GPU numbers | Manual, by the client: the F3 overlay's "Copy" line (`js/perfhud.js`) |
| Database tests | A local Postgres 16 (`tests/sql/pg.mjs`). Docker for the full Supabase stack (`server/supabase/test/stack.mjs`) |
| Live Supabase | **Manual, by the client**: he runs the delivered SQL. A Supabase MCP connector exists in this environment but must not be used for writes. |
| Release publishing | **Manual, by the client** (GitHub release). The studio only prepares the files. |
| Release build | Local tools: esbuild, NSIS (`makensis`), 7z, rcodesign (macOS) |

## Safe update procedure
1. Update only when asked, in planned maintenance, or when a task needs a newer capability. Never update in the middle of feature work.
2. Clone the source again into a scratch folder (`git clone --depth 1 --filter=blob:none`) and record the new commit.
3. `diff -r` the new skill folder against `.claude/skills/<name>/`. Read every changed line, and look for new scripts, hooks, MCP config, network calls, or instructions that conflict with the studio rules (no live DB writes, the client publishes, Hebrew to the client).
4. Re-apply the local r180 note in the two three.js skills. Copy the folder, then update the Version column and the check date above.
5. Commit as its own commit ("skills: update <name> to <commit>"). Delete the scratch clone by its explicit path.
