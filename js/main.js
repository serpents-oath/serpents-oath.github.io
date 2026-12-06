// The Serpent's Oath: open world. Boot, the main loop, camera, HUD sync, the script API the story uses.
import './online/guard.js'; // BETA ONLINE: first, so in online mode nothing below can write the campaign's saves
import { online } from './online/client.js';
import { updateWind } from './wind.js';
import * as THREE from './three.module.min.js';
import { createRenderer, LOOK, pxRig, GFX, GFX_LEVELS, setGfx } from './render.js';
import { rigProbes } from './rigbatch.js'; // (opt2811: warmWorld)
import { seeThruFrame, seeThruCount, seeThruGhosts, seeThruSettle } from './seethru.js'; // Roy 03.11: nothing may hide her or a cave sign
import { fpsOn, setFps, markFrame } from './fpsmeter.js';
import { syncHideUi } from './hideui.js'; // Roy 05.12: Settings > Display > Hide all UI (one class on <html>, style.css)
import { pref, setPref, PREF_TEXT, SPEED_RANGE, frameDue, SENS_RANGE, PAD_LAYOUTS, AIM_ASSIST } from './prefs.js'; // Roy 02.11: the general settings (camera lock, speeds, shake, numbers, frame cap)
import { padDiagram } from './paddiagram.js'; // Roy 02.11: the controller, drawn, in Settings > Controls
import { padOn, setPad, pollPad, padArmed, onPadAuto, rumble } from './gamepad.js';
import { bindPadWindows, glyph as padGlyph } from './padui.js';
import { ctlMode, ctlZoom, ctlRow, initCtl, syncFromPad, CTL_TEXT } from './controls.js'; // Roy 31.10: mouse / keyboard only / controller
import * as T from './terrain.js';
import { makeCamTerrain, liftNeeded, liftOffset, camTerrainStep } from './camterrain.js'; // peek89 (Roy 11.11): the follow camera lifted clear of a mountain beside her
import { HC, makeHadesCam, hadesStep } from './camhades.js'; // Roy 09.11: the Hades-style follow camera (docs/camera_hades.md); cameraStyle 'classic' skips it
import { World } from './overworld.js';
import { Player, Enemy, Ally, Heart, Loot, Particles, angTo, STYLE, registerMonsters, ETYPES } from './entities.js';
import { input, initInput, moveVector, consume, clearEdges, buildTouch, held, pressEdge } from './input.js';
import { keys, actionKey, actionKeys, ACTION, skillSlotOf, quickSlotOf, regSkillActions, keyLabel } from './keys.js';
import { openKeyboard, keyboardOpen, redrawKeyboard, KX } from './keyboard.js';
import { createBar } from './quickbar.js'; // Roy 09.11: the bar takes skills, draughts, items and default actions by drag and drop (dragdrop.js)
import { DND, DX } from './dragdrop.js';
import { createUI, sleep } from './ui.js';
import { installQuestItems } from './questitems.js';
import { installQuestLog } from './questlog.js'; // Roy 30.10: the quest log (U), the tracker's folds, the "1/20 Harpy Feather" banner
import { ClickMove, moveModeRow } from './clickmove.js'; // Roy 08.11: Mouse movement mode (right-click to move; docs/input/): off unless Settings > Controls > Movement says Mouse (or ?mouse=1)
import { mouseAim, createAimMark, mouseScheme, overUI, overUIFrame } from './mouseaim.js'; // Roy 03.11: skills and blows aim at the cursor in Mouse and keyboard mode (castSkill, jobarms.js), and the aim mark
import { assistAim, assistScheme } from './aimassist.js'; // Roy 05.11: the controller's and Keyboard only's aim assist
import { createHover } from './hover.js'; // v31b: the sword over a monster, the speech bubble over someone to talk to
import { audio, battleSong, LOOP_NAMES } from './audio.js';
import { installCorpses } from './corpse.js'; // combat57: the monsters' death animations
import { installHitReact } from './hitreact.js'; // v31b (Roy): the monsters' hit reactions and their own hurt sounds
import { installSound } from './sound.js'; // round 33: the sound director (music states, the air, voices, monsters)
import { display, initDisplay } from './display.js';
import { setLang, resolveLang, t, UI, LANG } from './i18n.js';
import { installCampSta, tick as campStaTick, gain as campStaGain, STA_HIT } from './campsta.js'; // Roy 03.12: the campaign's skills cost stamina, no mana (campsta.js)
import { installCampHit } from './camphit.js'; // Roy 06.12: the campaign's monsters answer every blow (camphit.js; never online)
import { installCampTtk } from './campttk.js'; // Roy 04.12: the campaign's time to kill and its levels along the story (campttk.js; never online)
import { makeV, makeStatue, animateRig, box, tcyl, ball, mat, stowWeapons, sweepOf } from './models.js';
import { save, cloudReady, loadSlots, deleteSlot, setActiveSlot, activeSlot, player, slotThumb, saveThumb, storeLang, chooseDifficulty, difficultyState } from './save.js'; // v31b: three save slots
import { ctxFor, validRecord } from './campdiff.js'; // Roy 03.12: the campaign's difficulty (g.camp: the tier's context, set by this page's campaign starts only)
import { createHome, areaOf } from './home.js'; // v31b: the home screen (Roy's pick 25.10: option 2, Night Harbour)
import { isOnline } from './mode.js'; // v31b: the launcher's BETA ONLINE
import { installOnlineStats } from './online/stats.js'; // BETA ONLINE Phase E: stat points and the O window (installed below, online only)
import { installOnlineProgress } from './online/progress.js'; // BETA ONLINE Phase E: level, EXP and time played to the server (online only)
import { installJobs } from './online/jobs.js'; import { installJobsUi } from './online/jobsui.js'; // BETA ONLINE JOBS (Roy's jobs spec, phases 1-2; installed below, online only)
import { installJobT1 } from './online/jobt1.js'; // BETA ONLINE JOBS phase 6: the four jobs' first-tier skills (installed below, online only)
import { installMage } from './online/jobs/mage.js'; // BETA ONLINE JOBS phase 7: the mage's tiers 2-5 (installed below, online only)
import { installJobRogue } from './online/jobs/rogue.js'; // BETA ONLINE JOBS phase 7: the rogue's tiers 2-5, her quests and her set (installed below, online only)
import { installJobWarrior } from './online/jobs/warrior.js'; import { installWarriorQuests } from './online/jobs/warrior_quests.js'; // BETA ONLINE JOBS phase 7: the warrior's tiers 2-5, its quests and shops (installed below, online only)
import { installJobArms } from './online/jobarms.js'; // BETA ONLINE JOBS phase 4: the archer's, rogue's and mage's weapons and off hands (installed below, online only)
import { FACEMERGE } from './fxrun.js'; // (FACEMERGE.hero: the hero's own face is never held, set where the frame is drawn) // perfmd166 inc 3 (ii): consecutive effect draws (hit sparks, rings, telegraphs, skill effects) drawn as one, the main view only (?fxrun=0)
import { packOn, installCombatSfx } from './combatsfx.js'; // Roy 11.11: the combat sound pack, only with ?sfx=pack or ?sfxlab=1 (off: nothing changes)
import { LAB_ON, labQuery, installSfxLab } from './sfxlab.js'; // Roy 11.11: the SFX lab, index.html?sfxlab=1 only
import { installKneelShot } from './online/kneelshot.js'; // charge65 (Roy 10.11): online, the charged strike is the archer's Kneeling Shot only (installed below, online only)
import { installJobArcher } from './online/jobs/archer.js'; // BETA ONLINE JOBS phase 7: the archer's tiers 2-5 (installed below, online only)
import { installJobMobility } from './online/jobs/mobility.js'; import { installMobilityQuest } from './online/jobs/mobility_quest.js'; import { installQuestSkills } from './online/questskills.js'; // BETA ONLINE JOBS (Roy 30.10): each job's own move at its tier 2 (installed below, online only)
import { installLessons } from './online/lessons.js'; // BETA ONLINE JOBS, the skill economy (Roy 30.10): the lessons and the server's skill fees (installed below, online only)
import { installSynergy } from './online/synergy.js'; // BETA ONLINE JOBS phase 8: party statuses, reactions, the boss Break gauge, the caps (installed below, online only)
import { installStaff } from './online/staff.js'; // BETA ONLINE, STAFF (Roy 31.10): installed below, online only
import { isAdmin as staffAdmin, isStaff as staffAny } from './online/staffrole.js';
import { CombatFx } from './fx.js';
import { installHitFx } from './hitfx.js'; // v31b (Roy 27.10): a blow's effect on a monster, delicate, at the contact point
import { Hero, REG_SLOTS, isRegSlot, swingDamage, skillBase, critRoll, lootFor, monsterLevel, weaponEdge, killGrowth, setCampRemap, setCampGrowth, setCampNoMana, campGive, WEAPONS, ITEMS, SKILLS, GEAR } from './rpg.js';
import { expBoost } from './pacing.js'; // (Roy 2.11: x1.5 EXP up to level 10)
import { drawTitleArt } from './titleart.js';
import { makeItemModel, makeGearModel, makeWeapon, iconFor, RARITY, meetsNeeds, specialText, ULTS, cleaveFor, forgedWeapon, gradeOf, OUTFITS, swingLook, heroicOnly } from './weapons.js';
import { bestPotion, parseId as parsePotion, heal as potionHeal, iconName as potionIconName } from './potions.js';
import { bossKind, bossDrops, itemMul } from './drops.js';
import { TX, L } from './text.js';
import { checkForUpdate, BUILD_ROUND, BUILD_VERSION } from './update.js';
import { herculesUiReady } from './hercules.js'; // HERCULES Anti-Cheat: the in-game badge, after the HUD is up
import { installPerfHud, perfFrame, perfArm, perfContext } from './perfhud.js';
import { installPerfBench, BENCH } from './perfbench.js'; // perfmd166: the owner benchmark, Ctrl+Shift+F9 (does nothing until pressed)
import { reachTick } from './reach.js'; // perf86 (Roy 11.11): 10 s of her travel
import { OPT167 } from './opt167.js'; // logic167: the frame's work outside rendering (?opt167=0: as before)
import { installNightSky } from './nightsky.js';
import { installLevelUpFx } from './levelupfx.js'; // Roy 19.11: the official level-up animation (Golden Groundburst, VFX-LEVELUP-001)
import { fpsHtml, wireFps } from './fpsopts.js'; // Roy 05.11: the frame rate limit: Unlimited or the player's own number (Settings > Display)
import { gpuqHold, gpuqMark } from './gpuq.js'; // Roy 06.12 (stutter, GPU-bound with V-Sync off): at most one frame waiting on the graphics card
import { vsyncHtml, wireVsync, frameCap, nextFrame } from './vsync.js'; // the launcher's "Unlimited (no V-Sync)" (Settings > Display)
import { animLod } from './animlod.js'; // Perf (Roy 31.10): F3, the FPS / draw calls / players overlay
import { openBugReport, bugReportOpen, initBugReports, currentFps, BUGX } from './bugreport.js'; // Roy 26.10: Report a bug (settings, Game topic)
import { castSkill, SkillFx } from './skills.js';
import { linesFor, lineGap } from './skilllines.js'; // Roy 07.11: a skill's blow in lines (hitLines)
import { levelLocked, lockLvlText, castGap, FIRST_SKILL } from './skillrules.js'; // Roy 05.11: one skill under level 10, no cooldown on attacks
const cdRing = (s) => s.cd || castGap(s); // (what the bar's ring runs over: the cooldown, else the wait of the skill's own animation)
import { CATALOG, toSkill as catSkill } from './skillcat.js'; // v31: the Path of Ascent
import { renderTray } from './skillui.js';
import { setStatus, itemInfo } from './catalog.js';
import { skillIconFor, weaponCat } from './skilltree.js';
import { Projectiles } from './projectiles.js';
import { DeathFx } from './deathfx.js'; // v31b: her grave and her ghost while the death card is up
import { Weather } from './weather.js';
import { Shops, coinIncome } from './shops.js';
import { createShopDock } from './shopdock.js';
import { SHOP_ROLES } from './poi.js';
import { GoalMark, HeadMarks, TalkDots, MARKCAM, markBoost, markers as oneMark } from './marks.js'; // (oneMark: one mark per spot, marks.js markers)
import { npcBump } from './npcbump.js'; // Roy 12.11 (npc132): no walking through villagers and quest folk
import { Fusion } from './fusion.js';
import { Fateforge } from './fateforge.js'; // the Fateforge (Roy 19.11): Fate Threads upgrade equipment, a tab of the alchemist's window
import { registerSites, Story } from './story.js';
import { registerPOIs } from './poi.js';
import { WVU_ON } from './wvu/flag.js'; // Roy 06.11 world visual upgrade: the feature flag (the pref, on by default since Roy 07.11; ?wvu=0 rolls back)
import { installWorldVisualUpgrade } from './wvu/install.js';
import { Ferry } from './ferry.js';
import { Roamers } from './roamers.js';
import { Knights } from './knights.js';
import { Hamadryads, registerHamadryad } from './hamadryad.js';
import { Vistas } from './vistas.js';
import { installClimb, treeSpots, addClimbTree, cityLadders } from './climb.js'; // ladder176 (Roy 14.11): ladders and ropes, the climb trees, the city wall
import { Encounters } from './encounters.js';
import { Interiors } from './interiors.js';
import { installMimic } from './mimic.js'; // Roy 19.11: the Cowardly Mimic, a chest variant that runs away (off by default: ?mimic=1)
import { GiantsQuest } from './giants.js';
import { Vehicles } from './vehicles.js';
import { MOUNTS, MOUNT_SKILL } from './mounts.js';
import { disposeInfo } from './dispose.js';
import { installToss } from './toss.js'; // Roy 29.10: throw an item on the ground by dragging it out of the satchel
import { eatOf } from './eatfood.js'; // Roy 27.11: a draught whose picture is food is eaten, not drunk (models.js eatPose)
import { installExpPotion } from './exppotion.js'; // Roy 29.10: the EXP potion, double EXP for 30 minutes of play
import { Portals } from './portals.js';
import { registerBosses } from './boss.js';
import { registerUnderfoes } from './underfoes.js';
import { Quests } from './quests.js';
import { Spawner } from './spawner.js';
import { storyFight, Calm } from './flow.js';
import { registerFences } from './fences.js';
import { WorldMap } from './maps.js';
import { Waypoint } from './waypoint.js'; // round 33: V's own map mark
import { CX, activeCheats, enterCode, cheatOn, cheatTick, mapTeleport, townSpot } from './cheats.js';
import { initItems } from './passives.js'; // round 33: the equipment's passives and legendary impacts
import { EQUIP_TEXT, GEO } from './catalog.js';
import * as SAT from './satchel.js'; // Roy 29.10: the satchel's slots per tab (48, rows bought up to 96)
import { translateSettingsRow } from './online/translate.js'; // Roy 30.10: spontaneous translation (online only)
import { installFx2d } from './fx2d.js'; // FX2D: the hand-drawn 2D effect layer over the skills (on by default, prefs fx2d)
import { hitStopFor, CAM as FEEL_CAM, juiceK } from './combatfeel.js'; import { HitLedger, Grid, collisionOf, windowOf, contactIn, contactPoint, hitEventId, visualStopFor, MASTERY_ARC, REACH } from './combatcore.js'; import { familyOf } from './impact.js'; // feel62 (Roy 09.11): the numbers of how a basic blow feels, one place
import { skillsV2On } from './skillsv2/flags.js'; // SKILLS V2: the switch (off by default; Documentation/skills-v2/MIGRATION.md)
import { skillsV4On } from './skillsv4/flags.js'; // SKILLS V4 (Roy 15.11): the switch (off by default; docs/skills-rework.md, Skills v4)
import { weapons200On } from './weapons200/flags.js'; // WEAPONS 200 (Roy 16.11): the switch (off by default; js/weapons200/online.js)
import { hitR, hitH } from './hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)

const canvas = document.getElementById('view');
const R = createRenderer(canvas);
R.camera.far = 260; R.camera.updateProjectionMatrix(); R.post.uniforms.cFar.value = 260;
initInput(canvas);
initCtl(); // the control mode kept in this browser (controls.js)
initDisplay();
display.onChange((on) => { const b = document.querySelector('#pause [data-a=disp]'); if (b) b.textContent = t(on ? UI.dispFull : UI.dispWin); });
const ui = createUI(document.getElementById('ui'));
ui.onTrackPick = (id, mode) => { const ok = g.quests?.track(id, mode); if (ok) { ui.setTracker(g.quests.trackerRows()); g.autosave?.(); } return ok; };
// second tiny renderer for the speaker portrait in the dialogue box (same pixel/outline treatment)
const RP = createRenderer(ui.portraitCanvas, LOOK.native ? { fixed: [112, 112], alpha: true, shadows: false, fov: 7.5, outlinePx: 1.6 } : { fixed: [56, 56], alpha: true, shadows: false, fov: 7.5, outlinePx: 1 }); // HD: one portrait px per css px
RP.camera.layers.set(1);

// round 33 (Roy: "the game starts a bit zoomed in; only when you zoom out do you reach our default maximum zoom out"): the
// default view is the farthest the wheel goes. Only the wheel changes it (no scene or talk does), and it is kept for the session
const ZOOM_OUT = .87 / 1.15, ZOOM_IN = .6 / 1.15; // zoom170 (Roy 14.11: "the whole game 15% zoomed in, everything I see is a bit too far"): the whole wheel range 15% nearer
// v31 (Roy): rowing a boat of her own the camera steps back 30% less than it does for the giants (giants.js camWide: up to
// +80% close to them, so +56% here; it was +35%)
const BOAT_ZOOM = 1 + .8 * .7;
const g = {
  R, ui, scene: null, world: null, player: null, hero: null, enemies: [], allies: [], critters: [], pickups: [], npcs: {}, props: [],
  waiters: [], updaters: [], interactables: [], cutscene: false, freeze: false, paused: true, time: 0, state: 'title',
  cam: {
    mode: 'follow', pos: new THREE.Vector3(), look: new THREE.Vector3(), tPos: new THREE.Vector3(), tLook: new THREE.Vector3(),
    k: 4, shake: 0, locked: false, yaw: Math.PI / 4, yawCur: Math.PI / 4, pitch: .98, zoom: ZOOM_OUT, autoZoom: 1, // round 33 (Roy): a game starts as far out as the wheel goes
  },
  flashV: 0, fadeV: 0, fadeTarget: 0, fadeSpeed: 2, fx: null, markTarget: null, cloud: false, speakers: {}, extraRigs: [],
  stage: 0, discovered: new Set(), flags: {},
  // shared registries the world modules fill (see ENGINE.md)
  claims: [], waystones: [], docks: [], villagers: new Map(), hiddenMarks: [], critBonus: 0, playerHidden: null,
};
installQuestLog(g, ui); ui.onQuestLog = () => g.questLog?.toggle(); // (g.questLog: the window; it reads g.quests live, every game)
window.__g = g; g.R = R; g.audio = audio; installPerfHud(g); installPerfBench(g); installNightSky(g); // (round 59: the stars and the moon over the game camera, nightsky.js)
installLevelUpFx(g); ui.levelUpFx = (lv) => g.levelUpFx?.play(lv); // Roy 19.11: the official level-up animation, played from ui.levelUp (levelupfx.js)
g.clickMove = new ClickMove(g, canvas, { ui }); // (clickmove.js: nothing runs in WASD mode)
// Perf audit 07.11: the network diagnostics overlay (js/netdiag.js, F4) is loaded only when asked for (?netdiag, or
// localStorage so_netdiag = 1); otherwise nothing of it runs
try { if (/[?&]netdiag\b/.test(location.search) || localStorage.getItem('so_netdiag') === '1') import('./netdiag.js').then((m) => { g.netDiag = m.installNetDiag(g); }).catch((e) => console.warn('[netdiag]', e)); } catch { /* storage off */ }
// Perf (Roy 31.10, "the game will just crash"): the graphics card can take the picture back (out of video memory, a driver
// reset). three.js keeps the page alive and draws again when it is given back; the player is told what happened instead of
// a frozen black screen, and the grid is set up again on its return
canvas.addEventListener('webglcontextlost', () => { g.glLost = (g.glLost || 0) + 1; console.warn('[gl] context lost', g.glLost); try { ui.toast?.(t(L('כרטיס המסך איפס את התמונה. מחזירים אותה…', 'The graphics card reset the picture. Bringing it back…')), 6000); } catch { /* */ } });
canvas.addEventListener('webglcontextrestored', () => { console.warn('[gl] context restored'); try { R.resize(); ui.toast?.(t(L('התמונה חזרה.', 'The picture is back.')), 3000); } catch { /* */ } }); // (tests read the rendered camera, and the sound: round 33b)
Object.defineProperty(window, '__S', { get: () => S });

// ---------------- helpers the modules share ----------------
const projV = new THREE.Vector3();
function toScreen(x, y, z) { projV.set(x, y, z).project(R.camera); if (projV.z > 1) return null; return [(projV.x * .5 + .5) * innerWidth, (-projV.y * .5 + .5) * innerHeight]; }
// Roy 02.11 (prefs.js dmgNums off): no numbers over the heads for blows dealt, taken or blocked; words (MISS, Open!) and
// EXP, healing and levels still show
const COMBAT_NUM = /^(dmg|crit|hurt|miss|burn|poison)\b/;
// Roy 27.11 (item 12, CAMPAIGN ONLY): "no need to show DMG at all in the campaign, only the monsters' health bar": the campaign hides
// these numbers always (as the dmgNums pref does); online they follow the pref as before
const DMG_NUMS_OFF = !isOnline();
// Roy 03.12 (green numbers when a monster hits her): a FOE's own heal ('+12' over its head when it drinks her life, or a healer
// mends its pack; callers pass o.foe) is a combat number over the foe, not her healing: with the numbers off (the whole campaign,
// or the pref online) it hides with the blows, so no green number shows where her red one is hidden. Her own heals still show.
const hideNum = (text, kind, o) => (DMG_NUMS_OFF || !pref('dmgNums')) && (COMBAT_NUM.test(kind || 'dmg') && (typeof text === 'number' || /^[\d.,]+[kM]?$/.test(String(text))) || (o?.foe === true && kind === 'heal' && /^\+?[\d.,]+[kM]?$/.test(String(text))));
g.floatAt = (pos, text, kind, h = 2, o) => { if (hideNum(text, kind, o)) return; const s = toScreen(pos.x, pos.y + h, pos.z); if (s) ui.floatText(s[0], s[1], text, kind === 'burn' || kind === 'poison' ? 'dmg' : kind, kind === 'burn' || kind === 'poison' ? { up: true, ...o } : o); }; // o.up: straight up, no drift (a skill's ticks, round 31)
g.shake = (s) => { if (s > .12) rumble(Math.min(1, s * 1.6), 70 + Math.min(.6, s) * 300); return (g.cam.shake = Math.max(g.cam.shake, s)); }; // (Roy 05.11: the controller rumbles with a heavy blow, gamepad.js)
// round 33 (SHIP): an impact jolt (the Kraken's arm on the deck): the frame is knocked down and rings out in a few quick,
// damped bounces, instead of the random jitter. No shake setting exists; a 'reduce motion' system preference softens it
const reduceMotion = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
g.impact = (s, dx = 0, dz = 0) => { const k = reduceMotion ? .3 : 1; if (!g.cam.imp || g.cam.imp.s * Math.exp(-6 * g.cam.imp.t) < s * k) g.cam.imp = { t: 0, s: s * k, dx, dz }; return true; };
g.flash = (v, color = '#ffffff') => { g.flashV = v; R.post.uniforms.flashColor.value.set(color); };
g.hurtV = 0; g.hurtPulse = (v) => (g.hurtV = Math.max(g.hurtV, v)); // red rim of the screen when V is hit (render.js)
// round 24 (Roy: "the whole game stutters, after the hit and on the third blow"): a shader is built the first time a material
// of its kind is drawn, and freed when the last material using it is disposed, so every combat effect used to stall its frame
// until one was alive. Idle, a moment after the game starts, the effect materials are compiled in the background
// (compileAsync) and kept alive on probes so their programs are never freed; the footstep and ambience buffers that audio.js
// renders on first use are rendered too, one small slice at a time.
function idleWarm() {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  (async () => {
    await wait(1200);
    if (!g.fxProbes) try { // (opt2811: already compiled under the loading screen, warmWorld)
      const probes = g.cfx.probes(); g.scene.add(probes); g.fxProbes = probes; // (kept: it holds the programs)
      await R.renderer.compileAsync(probes, R.camera, g.scene);
      probes.removeFromParent();
    } catch (e) { console.warn('warm', e); }
    const q = []; // audio buffers, the current ground first
    const surf = ['grass', 'dirt', 'stone', 'leaves', 'sand', 'gravel', 'mud', 'wood', 'floor', 'marble', 'cave', 'snow', 'ice', 'water', 'wade', 'rug'];
    for (const s of surf) { q.push(() => audio._stepBufs?.(s, false)); q.push(() => audio._stepBufs?.(s, true)); }
    for (const k of ['rustle', 'river', 'fire', 'crickA', 'crickB', 'babble']) q.push(() => audio._tex?.(k));
    for (let n = 0; n < q.length; n++) {
      await wait(n < 8 ? 300 : 1200);
      while (g.state !== 'play' || g.paused || g.enemies.some((e) => !e.dead && e.state === 'chase')) await wait(1500); // never in the middle of a fight
      if (!audio.ctx) { n--; await wait(3000); continue; }
      try { q[n](); } catch { /* a missing buffer just renders when it is first needed */ }
    }
  })();
}
const LEVEL_SLOW = .7; // Roy 19.11: the level-up slow motion: the game at x0.7 for exactly as long as the level-up animation plays (levelupfx.js)
let stopT = 0; const hitstop = (s) => (stopT = Math.max(stopT, s));
let sceneTalk = false; // Roy 06.12 (campaign): a scene with words in it keeps her weapon on her back until it ends (the stow below)
g.hitstop = hitstop;
// Roy 06.12 (CAMPAIGN ONLY, camphit.js CHAIN): the combo finisher's slow-motion beat: the world at x k for s seconds of real time.
// One at a time (the longer wins, never past .2 s), never stacked with a hit-stop, never online, paused or in a scene
let slowT = 0, slowK = 1;
g.slowmo = (s, k) => { if (isOnline() || g.paused || g.cutscene || !(s > 0)) return false; slowT = Math.min(.2, Math.max(slowT, s)); slowK = Math.max(.05, Math.min(1, k)); return true; };
function fade(to, dur = 1) { g.fadeTarget = to; g.fadeSpeed = 1 / Math.max(.01, dur); return S.until(() => Math.abs(g.fadeV - to) < .01); }
g.fade = fade;
g.nearestEnemy = (p, r) => { let best = null, bd = r; for (const e of g.enemies) { if (e.dead || e.state === 'spawn' || e.noAim || e.hidden) continue; const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z); if (d < bd) { bd = d; best = e; } } return best; }; // noAim: a calm colossus is never auto-aimed (knights.js)
// o: {run, heavy} (entities.js). Knee-deep water is 'wade', ankle-deep 'water'; the ground's own kind otherwise (overworld.js surfaceAt)
g.footstep = (pos, depth, o = {}) => { const s = depth > .35 ? 'wade' : depth > .08 ? 'water' : g.world.surfaceAt(pos.x, pos.z); if (audio.step) audio.step(s, o); else if (audio.footstep) audio.footstep(s); else audio.sfxPlay('step'); };
// the arc of blow i of V's current move: the finisher and the charged strike cut the big vertical arc, the
// two-blade moves alternate sides, a shield bash cuts none and the polearm's spin rings her (horseback passes its own i)
g.slashFx = (p, i = 0) => {
  const st = p.style, M = p.atk >= 0 && p.move, x = (M && M.h[i]?.[2]) || {}, at = new THREE.Vector3(p.pos.x, p.pos.y, p.pos.z);
  if (x.snd === 'bash') return;
  const span = (p.W?.reach || 2.3) + (x.reach || 0) + (p.charged ? 1.4 : 0) + .3; // the arc runs out to the blade's tip, not a fixed 1.5 m
  const look = swingLook(p.W); // round 30: the weapon's own swing (a legendary's glows and throws motes)
  // round 33 (stage 9): a pair's blow names the blade that strikes (models.js 'cross' and 'flurry' alternate right, left;
  // the finisher and the charged strike bring both down), so the trail rides that blade (fx.js trail)
  const hand = !p.rig?.weaponL || !M ? null : p.charged ? 'B' : M.hand || (M.move === 'cross' || M.move === 'flurry' ? (i % 2 ? 'L' : 'R') : 'B'); // (M.hand: a loop blow names its blade)
  if ((x.arc || 0) >= Math.PI) { for (let k = 0; k < 3; k++) g.cfx?.slash(at, p.facing + k * 2.09, 1, span, look, hand); return; }
  g.cfx?.slash(at, p.facing, p.charged ? 2 : M?.fx ?? (M && M.h.length > 1 ? i : M ? p.combo : i) % 2, span, look, hand); // fx: the sweep's side when a move sets it (models.js KEYS)
  if (p.charged) g.cfx?.slash(new THREE.Vector3(p.pos.x, p.pos.y + .25, p.pos.z), p.facing + .3, 2, span, look, hand);
};
g.impactFx = (pos, colors, heavy) => {
  if (g.hitFx) return void g.hitFx.burst(pos, null, { big: heavy }); // v31b (hitfx.js): the new hit effect, no cubes
  g.cfx?.impact(pos, colors || ['#ffffff'], heavy);
  g.fx.spawn(pos, heavy ? 16 : 11, { colors: colors || ['#ffffff'], speed: heavy ? 6.5 : 5, life: .38, gravity: 9, size: .12, spread: .2 });
};
g.spawnEnemy = (type, x, z, o = {}) => {
  const lvl = o.level || ETYPES[type]?.fixedLv || monsterLevel(x, z, g.stage, o.elite); // (BETA ONLINE bestiary: a species' own level)
  const C = g.enemyClass?.[type] || Enemy;
  const e = new C(g, type, x, z, { ...o, level: lvl, night: o.night ?? g.world.sky.isNight, noNight: o.night === false }); // (round 33: night is a layer, monsterdb.js; night: false holds a spawn to the day)
  g.enemies.push(e);
  if (!warmedTypes.has(type)) { warmedTypes.add(type); g.scene.userData.warm?.(e.rig.root); } // a new kind of foe: its shaders link in the background
  return e;
};
const warmedTypes = new Set();
g.spawnHeart = (x, z) => g.pickups.push(new Heart(g, x, z));
// the ring on the ground marks special finds only: weapons, gear, quest and key items, maps, scrolls, relics, anything rare+.
// the everyday haul (meat, hides, wool, horns, drachmas, potions) just lies there
const SPECIAL_KIND = new Set(['quest', 'key', 'map', 'scroll', 'relic']);
const lootSpecial = (id) => { const it = ITEMS[id]; return !!(WEAPONS[id] || GEAR[id] || (it && (SPECIAL_KIND.has(it.kind) || (it.rarity && it.rarity !== 'common')))); };
g.dropLoot = (id, n, x, z, special) => {
  if (g.campSta) [id, n] = campGive(id, n, g.hero?.level); // Roy 03.12: no mana potions in the campaign (rpg.js)
  { const q = g.dropSpot?.(x, z, 1.1); if (q) { x = q.x; z = q.z; } } // round 22 (interiors.js dropSpot): never inside a wall or a cave's rock
  let model = null;
  if (WEAPONS[id]) { // a dropped weapon stands stuck in the ground, point down
    try { const w = makeWeapon(id).right; model = new THREE.Group(); w.rotation.x = Math.PI * .5 + .12; w.position.y = .55; w.scale.setScalar(.8); model.add(w); } catch { model = null; }
  } else if (GEAR[id]) { // round 28: a dropped piece of gear lies on the ground, centred and shrunk to the size of a satchel find
    try {
      const m = makeGearModel(id), bb = new THREE.Box3().setFromObject(m), c = bb.getCenter(new THREE.Vector3()), sz = Math.max(.01, ...bb.getSize(new THREE.Vector3()).toArray());
      const k = .75 / sz; m.position.set(-c.x * k, .45 - c.y * k, -c.z * k); m.scale.setScalar(k);
      model = new THREE.Group(); model.add(m);
    } catch { model = null; }
  } else try { model = makeItemModel(id); } catch { /* fallback ring only */ }
  const it = ITEMS[id] || WEAPONS[id] || GEAR[id];
  g.pickups.push(new Loot(g, id, n, x + (Math.random() - .5), z + (Math.random() - .5), model, it?.rarity ? RARITY[it.rarity] : it?.color, special ?? lootSpecial(id)));
};
g.dropLoot.safe = true; // (interiors.js then leaves dropLoot alone)
g.onLoot = (id, n, Lt) => give(id, n, false, !!Lt?.tossed); // (coins171: thrown drachmas come back as they were thrown, never x1.5)
ui.disposeWhy = (id) => { const i = disposeInfo(g.hero, id); return i.sell?.text || i.drop?.text || null; }; // Roy 10.11: why it cannot be sold or thrown, on the item's card (dispose.js)
installToss(g, { autosave: () => autosave(), refresh: () => { if (ui.invOpen) ui.refreshInventory(invData()); syncHud(true); }, toast: (x, ms) => ui.toast(x, ms), t }); // (g.toss, g.tossLoot: toss.js)
installExpPotion(g, { toast: (x, ms) => ui.toast(x, ms), sfx: (n) => audio.sfxPlay(n === 'potion' && audio.has?.('potion') === false ? 'pickup' : n), autosave: () => autosave(), syncHud: (f) => syncHud(f) }); // (g.expPotion, g.expMult)

// the player's hit: one blow h = [at, mul, extras] of combo move `combo` (see STYLE in entities.js); the weapon
// decides reach and how many foes it cuts through, the move its arc, weight and knockback; specials ride on top
// combat93 (Roy 11.11, his combat spec 7.1 / 7.4: "the damage event is triggered by actual contact, not by an animation timer"):
// her basic MELEE blows are no longer a cone tested at the hit frame. g.combatSweep (below, called by entities.js Player.update
// every simulation step) sweeps each damage event's weapon through its active window (combatcore.js) and calls
// g.playerHit(p, combo, h, ev) with the targets it touched this step (ev.list), once per (move, event, target) (the ledger),
// and once with ev.close and an empty list when the window shut on nothing (a whiff: 0 damage, the miss whoosh). The
// presentation that belongs to the hit FRAME (the charged strike's burst, the great weapon's slam ring) is g.hitPulse.
// Called without ev (horseback, vehicles.js, and every ranged / spell basic blow, which the job layers take before this),
// it is the old instant cone, unchanged.
g.hitPulse = (p, combo, h) => {
  const st = p.style, [, , x = {}] = h || st.steps[combo]?.h[0] || st.steps[0].h[0];
  const cm = p.charged ? p.chargeMul || 1 : 1;
  const fwd = (k, y = .3) => new THREE.Vector3(p.pos.x + Math.sin(p.facing) * k, p.pos.y + y, p.pos.z + Math.cos(p.facing) * k);
  if (cm > 1) {
    g.shake((.25 + cm * .06) * juiceK()); audio.sfxPlay('charge_slam', { vol: 1.3 }); // her blows 30% louder (Roy; entities.js LOUD)
    const c = fwd(1.6);
    g.impactFx(c, ['#fff6c0', '#ffd24a', '#ffffff'], true);
    g.fx.spawn(c, 26, { colors: ['#ffd24a', '#fff6c0', '#c8a060'], speed: 7, life: .5, gravity: 10, size: .14, spread: 1.2 });
  }
  // a great weapon brought down on the ground: a shock ring and dust, and everything right around the blow is caught
  const slam = x.slam ? fwd(1.6, .05) : null;
  if (slam) {
    g.shake(.3 * juiceK()); if (audio.has?.('quake_slam') !== false) audio.sfxPlay('quake_slam', { vol: .55 * 1.3 });
    g.skillFx?.ring(slam, { r0: .3, r1: x.slam + .5, color: '#f0e0b8', life: .45 });
    // on the dragon wings (round 26) the blow comes down out of the air: a gust off the wings' downstroke, not dust
    // thrown up and a split in the ground under a planted stance
    if (p.rig?.hovering) g.fx.spawn(slam, 16, { colors: ['#ffffff', '#e8eef4', '#c8d4e0'], speed: 5, life: .4, gravity: -.5, size: .08, spread: x.slam * .5 });
    else {
      g.fx.spawn(slam, 20, { colors: ['#a89874', '#d8c8a0', '#8a7b62'], speed: 4.5, life: .55, gravity: 9, size: .14, spread: x.slam * .5 });
      if (cm > 1) g.skillFx?.smash(slam, 1.1); // a charged great-weapon blow leaves a small split in the ground
    }
  }
  return slam;
};
g.playerHit = (p, combo, h, ev) => {
  const H = g.hero, W = H.W, st = p.style, reach = W.reach || 2.3;
  const [, mul, x] = h || st.steps[combo]?.h[0] || st.steps[0].h[0]; // horseback swings pass no blow: the first one
  const cm = p.charged ? p.chargeMul || 1 : 1; // a charged strike reaches further and hits much harder
  const range = reach + (x.reach || 0) + (cm > 1 ? 1.4 : 0), arc = Math.min(Math.PI, (x.arc ?? st.arc) * (cm > 1 ? 1.35 : 1)), heavy = !!x.heavy || cm > 1;
  const fin = cm > 1;
  let any = false; g.feelCrit = false;
  const extra = { knock: x.knock, stagger: x.stagger, snd: x.snd, fin, fam: ev?.fam || null, hand: ev?.hand || null, hitEv: ev?.id ?? null };
  if (ev) { // combat93: the swept contacts of this step (combatSweep), already validated (reach, sight, elevation, once each)
    for (const T of ev.list) {
      if (T.kind === 'e') { hitEnemy(T.o, mul * cm * (ev.handK || 1), heavy, p.pos, extra); any = true; }
      else if (T.kind === 'c') { hurtAnimal(T.o, heavy || cm > 1 ? 2 : 1); any = true; }
    }
    if (any && ev.first) {
      g.visualStop(visualStopFor(fin, heavy), ev.list); // spec 5.2: a POSE hit-stop on her and the struck (combatcore.js VSTOP), not the world
      const jk = juiceK(), jolt = Math.max(fin ? FEEL_CAM.finJolt : 0, g.feelCrit ? FEEL_CAM.critJolt : 0) * jk;
      if (fin && jk > 0) g.shake(FEEL_CAM.finShake * jk);
      if (jolt > 0) g.impact?.(jolt, Math.sin(p.facing), Math.cos(p.facing));
    }
    return any;
  }
  const slam = g.hitPulse(p, combo, h);
  // an ordinary swing lands on the two nearest foes in its arc; only the great weapons sweep through more
  const struck = [];
  for (const e of g.enemies) {
    if (e.dead || e.state === 'spawn' || e.hidden) continue; // (hidden: under the ground, or a stone hoplite up out of sight)
    const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
    if (Math.abs(e.pos.y - p.pos.y) > 3.5 && !e.flying) continue;
    let da = Math.abs(angTo(p.pos, e.pos) - p.facing) % (Math.PI * 2); if (da > Math.PI) da = Math.PI * 2 - da;
    if ((d < range + hitR(e) && (da < arc || d < 1)) || (slam && Math.hypot(e.pos.x - slam.x, e.pos.z - slam.z) < x.slam + hitR(e))) struck.push([d + da * 1.5, e]);
  }
  struck.sort((a, b) => a[0] - b[0]);
  for (const [, e] of struck.slice(0, W.cleave ?? cleaveFor(W))) { hitEnemy(e, mul * cm, heavy, p.pos, extra); any = true; }
  // the wild herds can be hunted too (never the town dogs and hens)
  for (const c of g.critters || []) {
    if (c.dead || !HUNT[c.kind] || c.A?.tame || c.air) continue;
    const d = Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z);
    let da = Math.abs(angTo(p.pos, c.pos) - p.facing) % (Math.PI * 2); if (da > Math.PI) da = Math.PI * 2 - da;
    if (d < range + c.radius && (da < arc || d < 1)) { hurtAnimal(c, heavy || cm > 1 ? 2 : 1); any = true; }
  }
  // and the sheep, goats and oxen in the farm pens outside the towns (citykit buildHerds)
  for (const hs of g.farmHerds || []) {
    if (Math.hypot(hs.x - p.pos.x, hs.z - p.pos.z) > hs.r + range + 2) continue;
    for (const c of hs.list) {
      if (c.dead || !HUNT[c.kind]) continue;
      const d = Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z);
      let da = Math.abs(angTo(p.pos, c.pos) - p.facing) % (Math.PI * 2); if (da > Math.PI) da = Math.PI * 2 - da;
      if (d < range + c.radius && (da < arc || d < 1)) { hurtAnimal(c, heavy || cm > 1 ? 2 : 1); any = true; }
    }
  }
  if (any) { // the finisher lands with a bigger stop (combat93: a pose stop, combatcore.js VSTOP; the world runs on)
    g.visualStop(visualStopFor(fin, heavy), null);
    // feel62: the camera answers the blow (juice: combatfeel.js CAM, scaled by the combatJuice switch; 'Screen shake: off' still stops all of it)
    const jk = juiceK(), jolt = Math.max(fin ? FEEL_CAM.finJolt : 0, g.feelCrit ? FEEL_CAM.critJolt : 0) * jk;
    if (fin && jk > 0) g.shake(FEEL_CAM.finShake * jk);
    if (jolt > 0) g.impact?.(jolt, Math.sin(p.facing), Math.cos(p.facing));
  }
  return any;
};
// combat93: the visual hit-stop (spec 5.2: "selective local visual hit-stop rather than pausing the entire world"): her pose and the
// struck bodies' poses hold for s seconds (entities.js visHold); time, damage, AI and the online world run on
g.visualStop = (s, list) => {
  const p = g.player; if (p) { if (!(p.visHold > 0)) p.visHoldT = p.atk; p.visHold = Math.max(p.visHold || 0, s); }
  if (list) for (const T of list) if (T.o && T.kind === 'e') T.o.visHold = Math.max(T.o.visHold || 0, s);
  g.stats_vstop = (g.stats_vstop || 0) + 1;
};
// ---- combat93: the swept melee contact (combatcore.js), one simulation step [t0, t1] (move fractions) of her move M
const _ledger = new HitLedger(), _grid = new Grid(8), _cand = [], _hb = { x: 0, z: 0, y: 0, r: .5, h: 2, fly: false }, _P = { x: 0, z: 0, y: 0, facing: 0 };
g.combatFamily = (p) => { const W = g.hero?.W; return W ? familyOf(W.style, null, W.geo) : null; }; // combat93: the weapon family of her basic blow (js/impact.js)
g.combatLedger = _ledger; g.combatStats = { contacts: 0, whiffs: 0, blocked: 0, events: 0 };
// line of sight from her to a contact point on the world's own collision (walls, buildings, a realm's rock) and the ground (a ridge)
function sightClear(p, cx, cz, ey) {
  const W = g.world, dx = cx - p.pos.x, dz = cz - p.pos.z, L = Math.hypot(dx, dz); if (L < .6) return true;
  const top = Math.max(p.pos.y, ey) + 1.6, n = Math.ceil(L / .45);
  for (let i = 1; i < n; i++) {
    const k = i / n, x = p.pos.x + dx * k, z = p.pos.z + dz * k;
    if (k * L < .35 || (1 - k) * L < .2) continue;
    if (W.collide?.blocked?.(x, z, .05) || W.realm?.blocked?.(x, z)) return false;
    if (W.ground && W.ground(x, z) > top) return false;
  }
  return true;
}
// (a monster ('e'): its hitbox, Roy 13.11 hitbox.js: x1.3 its body radius and height)
const hurtbox = (o, kind) => { _hb.x = o.pos.x; _hb.z = o.pos.z; _hb.y = o.pos.y; _hb.r = kind === 'e' ? hitR(o) : o.radius || .5; _hb.h = kind === 'e' ? hitH(o) : 1.3; _hb.fly = !!o.flying; return _hb; };
g.combatSweep = (p, M, t0, t1) => {
  const st = p.style, W = g.hero.W, cm = p.charged ? p.chargeMul || 1 : 1;
  let C = p._cw;
  if (!C || C.inst !== p.atkInst) { // the move's damage events: windows, profiles (once per move)
    _ledger.prune(p.atkInst - 4);
    const pose = M.pose ?? p.combo;
    C = p._cw = { inst: p.atkInst, wins: M.h.map((h, i) => {
      const [a, b] = windowOf(M, i), dir = sweepOf(st.anim || W.style, cm > 1 ? null : M.move, pose, h[0], p.rig?.wkind || p.rig?.geo || null, cm > 1 ? null : p.atkVar || null); // (combat1201: wkind, the weapon's own keys: models.js KIND_KEYS)
      const prof = collisionOf(M, i, st, dir, { reach: (W.reach || 2.3) + ((h[2] || {}).reach || 0) + (cm > 1 ? 1.4 : 0), charged: cm > 1 });
      if (p.closeBash && prof.shape === 'ranged') Object.assign(prof, { shape: 'bash', r1: REACH.bash, w: REACH.bashW, arc: 1 }); // (a ranged weapon's blow at close quarters: a bash)
      if (W.stance === 'mastery' && prof.arc) prof.arc *= MASTERY_ARC; // (spec 9.2: 2H + shield, shorter arcs)
      const GA = W.geo && GEO[W.geo]; // combat93 (spec 11): the dagger's archetype: a claw rakes wide, a punch dagger thrusts straight
      if (GA && prof.shape === 'arc' && prof.arc < Math.PI - 1e-3) { if (GA.thrust) Object.assign(prof, { shape: 'thrust', w: REACH.thrustW, arc: .55 }); else prof.arc = Math.min(Math.PI - .01, prof.arc * GA.arc); }
      return { a, b, prof, n: 0, closed: prof.shape === 'ranged', id: hitEventId(p.atkInst, i), hand: handOf(p, M, i) };
    }) };
  }
  _P.x = p.pos.x; _P.z = p.pos.z; _P.y = p.pos.y; _P.facing = p.facing;
  const maxT = W.cleave ?? cleaveFor(W), fam = g.combatFamily?.(p) || null;
  for (let i = 0; i < C.wins.length; i++) {
    const w = C.wins[i]; if (w.closed || t1 < w.a) continue;
    const span = Math.max(1e-6, w.b - w.a), sa = Math.max(0, (Math.max(t0, w.a) - w.a) / span), sb = Math.min(1, (t1 - w.a) / span);
    const hits = [];
    const R = w.prof.r1 + 3;
    const test = (o, kind) => {
      if (_ledger.has(w.id, o)) return;
      const s = contactIn(_P, hurtbox(o, kind), w.prof, sa, sb); if (s < 0) return;
      const cp = contactPoint(_P, _hb, w.prof);
      if (!sightClear(p, cp.x, cp.z, o.pos.y)) { g.combatStats.blocked++; return; }
      hits.push({ s, o, kind });
    };
    _grid.build(g.enemies, g.frameNo ?? g.time).query(p.pos.x, p.pos.z, R, _cand);
    for (const e of _cand) if (!(e.dead || e.state === 'spawn' || e.hidden)) test(e, 'e');
    for (const c of g.critters || []) if (!(c.dead || !HUNT[c.kind] || c.A?.tame || c.air) && Math.abs(c.pos.x - p.pos.x) < R && Math.abs(c.pos.z - p.pos.z) < R) test(c, 'c');
    for (const hs of g.farmHerds || []) if (Math.hypot(hs.x - p.pos.x, hs.z - p.pos.z) <= hs.r + R) for (const c of hs.list) if (!c.dead && HUNT[c.kind]) test(c, 'c');
    for (const d of g.dummies || []) if (d.pos && !d.dead) test(d, 'd');
    if (hits.length) {
      hits.sort((u, v) => u.s - v.s);
      const room = Math.max(0, maxT - w.n), list = [];
      for (const H of hits) { if (list.length >= room) break; if (_ledger.mark(w.id, H.o)) list.push(H); }
      if (list.length) {
        const first = w.n === 0; w.n += list.length; g.combatStats.contacts += list.length; g.combatStats.events += first ? 1 : 0;
        g.playerHit(p, p.combo, M.h[i], { i, id: w.id, list, first, fam, hand: w.hand, handK: g.handDamageK?.(p, w.hand) ?? 1, s: w.a + list[0].s * span });
      }
    }
    if (t1 >= w.b) { w.closed = true; if (!w.n) { g.combatStats.whiffs++; g.playerHit(p, p.combo, M.h[i], { i, id: w.id, list: [], close: true, fam, hand: w.hand }); } }
  }
};
// combat93 (spec 9.1, "calculate damage independently from the attacking hand"): her W.dmg is the main hand's item (x the dual grip's
// K, catalog.js); a blow of the left blade deals the off item's share, a both-blades blow the mean of the two
g.handDamageK = (p, hand) => {
  const H = g.hero, off = H?.W?.offW; if (!off || hand === 'R' || !hand) return 1;
  const m = forgedWeapon(H.weapon), o = forgedWeapon(off); if (!m || !o || !(m.dmg > 0) || !(o.dmg > 0)) return 1;
  const r = o.dmg / m.dmg; return hand === 'L' ? r : (1 + r) / 2;
};
// which hand strikes event i of move M: 'R', 'L' or 'B' (both blades of a pair: one combined event). A pair's cross and flurry
// alternate (models.js keys: right blade, then left); its finisher and charged strike bring both down
function handOf(p, M, i) {
  if (!p.rig?.weaponL && !g.hero?.offWeapon?.()) return 'R';
  if (p.charged) return 'B';
  if (M.hand) return M.hand;
  if (M.move === 'cross' || M.move === 'flurry') return i % 2 ? 'L' : 'R';
  return M.h.length > 1 ? (i % 2 ? 'L' : 'R') : 'B';
}
// what each animal takes to bring down (hits) and leaves behind; no EXP for a beast that never fights back (Roy)
const HUNT = {
  sheep: { hits: 2, loot: [['wool', 1, .9], ['raw_meat', 1, .5]], fur: ['#f2eee4', '#d8d2c4'] },
  goat: { hits: 2, loot: [['goat_horn', 1, .8], ['raw_meat', 1, .5]], fur: ['#c8b8a0', '#8a7860'] },
  deer: { hits: 3, loot: [['deer_hide', 1, .85], ['raw_meat', 1, .6]], fur: ['#a8763e', '#e8d8b8'] },
  ox: { hits: 4, loot: [['raw_meat', 2, .9], ['raw_meat', 1, .5]], fur: ['#8a5a3a', '#6e462c'] },
};
function hurtAnimal(c, n) {
  if (cheatOn(g, 'onehit')) n = 99; // code 1
  const H = HUNT[c.kind];
  c.hits = (c.hits || 0) + n; c.flee = 3.5;
  audio.sfxPlay('hit', { vol: .6 });
  g.fx.spawn(new THREE.Vector3(c.pos.x, c.pos.y + .6, c.pos.z), 8, { colors: [...H.fur, '#b0282c'], speed: 2.5, life: .4, gravity: 8 });
  if (c.hits < H.hits) return;
  g.fx.spawn(new THREE.Vector3(c.pos.x, c.pos.y + .5, c.pos.z), 22, { colors: H.fur, speed: 3, life: .7, gravity: 4, spread: .8 });
  for (const [id, k, ch] of H.loot) if (Math.random() < ch) g.dropLoot(id, k, c.pos.x, c.pos.z);
  g.quests?.onKill({ type: c.kind, pos: c.pos, animal: true });
  c.dispose();
}
function hitEnemy(e, mul, heavy, from, extra = {}) {
  const H = g.hero, W = H.W;
  if (g.statDamage) mul *= g.statDamage(extra); // BETA ONLINE Phase E: STR on physical hits, INT on magic ones (js/online/stats.js); never set in the campaign
  // round 31 (Roy): a skill's blow rolls its crit like a swing does (her crit, her weapon's, a skill's own critAdd)
  const { dmg, crit, top } = swingDamage(H, mul, Math.random, (g.critBonus || 0) + (extra.critAdd || 0) + (extra.tick2 ? 0 : g.items?.critAdd(e) || 0), extra.skill ? skillBase(W) : undefined);
  if (crit && !extra.skill) g.feelCrit = true; // feel62: playerHit's camera jolt on a crit (combatfeel.js CAM)
  let amount = dmg;
  // round 33: the worn sets' and the weapon family's effect on this blow (passives.js)
  const info = { heavy, crit, fin: !!extra.fin, skill: !!extra.skill };
  if (extra.skill && !extra.tick2) g.fx2d?.hit(e, extra); // FX2D: a skill's blow gets the 2D impact star (fx2d.js)
  if (g.items && !extra.tick2) { const P = g.items.pre(e, info); amount = amount * P.mul + P.add; }
  // an old weapon dulls against monsters far above it (see weaponEdge); say so now and then
  const edge = weaponEdge(W, e.level || 1); amount *= edge;
  if (edge < .8 && !e.story && performance.now() > (g.weakHintAt || 0)) { g.weakHintAt = performance.now() + 60000; ui.toast(t(TX.weakWeapon), 5000); }
  const SPECIALS = g.jobs?.specialsOff?.() ? [] : W.specials || []; // BETA ONLINE JOBS (spec 3.8): a weapon over her secondary stat works without its effects
  for (const s of SPECIALS) if (s.type === 'execute' && e.hp / e.maxHp < s.below) { amount *= s.mult; audio.sfxPlay('proc_execute'); }
  // code 1: her blows kill outright (a ward of the dead still holds: those fights are scripted around it)
  if (cheatOn(g, 'onehit')) { amount = Math.max(amount, e.hp * 4 + 10); if (e.T?.mimic) extra = { ...extra, magic: true }; }
  // round 33: what this blow should be (her level and gear, the move's weight; no roll, no crit, no short blessing): the number's shade
  const expect = (extra.skill ? skillBase(W) : W.dmg) * Math.max(.01, H.stats.power - (H.temp?.power || 0)) * mul;
  const r = e.damage(amount, from, { heavy, crit, style: W.style, el: W.element, expect, ...extra, rollTop: !!top }); // (rollTop: the roll's top 5%, the purple number: dmgfont, rpg.js TOP_BAND)
  g.fightAt = g.time; g.hasAttacked = true; // she's fighting (see combatTick), and has struck
  if (r !== true) return r;
  if (!extra.tick2) g.items?.post(e, amount, info); // (a skill's second tick never procs)
  const ls = H.stats.lifesteal; if (ls) g.player.hp += amount * ls;
  if (extra.tick2) return r; // (a skill's second tick: the mana and the weapon's specials came with the first)
  // Roy 05.11 (skillrules.js): with no cooldowns a skill's own blows give no mana back (2 a blow made Cyclone of Ares, 5 blows on
  // each foe, cost less than it returned in any pack of 2+: free, endless casting). Basic blows still give 2: they refill the pool
  if (!extra.skill) { if (g.campSta) campStaGain(g, STA_HIT); else H.mp = Math.min(H.maxMp, H.mp + 2); } // (Roy 03.12: a landed basic blow gives back stamina in the campaign)
  if (!extra.skill) g.skillFx?.chainProc?.(e); // round 31: Chain Lightning, charged into her weapon (skillbook.js chainProc)
  weaponProcs(e, amount, SPECIALS);
  return r;
}
// the weapon's specials after a blow that landed (burn, poison, chill, stagger, lifesteal, mana, chain), once a blow
function weaponProcs(e, amount, SPECIALS) {
  const H = g.hero;
  for (const s of SPECIALS) {
    const roll = Math.random();
    if (s.type === 'burn' && roll < s.chance) { e.addDot('burn', s.dps * (1 + (H.level - 1) * .05), s.dur); audio.sfxPlay('proc_burn'); }
    else if (s.type === 'poison' && roll < s.chance) { e.addDot('poison', s.dps * (1 + (H.level - 1) * .05), s.dur, s.stacks); audio.sfxPlay('proc_poison'); }
    else if (s.type === 'chill' && roll < s.chance) { e.slowBy(s.slow, s.dur); audio.sfxPlay('proc_chill'); g.fx.spawn(new THREE.Vector3(e.pos.x, e.pos.y + 1, e.pos.z), 6, { colors: ['#c8f6ff', '#ffffff'], speed: 2, life: .5 }); }
    else if (s.type === 'stagger' && roll < s.chance && !e.T.noStagger) { e.state = 'stagger'; e.t = s.dur; audio.sfxPlay('proc_stagger'); }
    else if (s.type === 'lifesteal') { g.player.hp += amount * s.pct; }
    else if (s.type === 'mana') { if (g.campSta) campStaGain(g, s.perHit); else H.mp = Math.min(H.maxMp, H.mp + s.perHit); }
    else if (s.type === 'chain' && roll < s.chance) g.skillFx.chain(e, s.jumps, s.range, amount * s.mult);
  }
}
// Roy 07.11 (skilllines.js): a skill's blow lands in lines, a beat apart inside its animation, MapleStory-style. The blow's
// multiplier is split evenly over the lines and each line rolls her crit on its own (the same chance and crit damage the one
// blow rolled), so the expected total is the blow's. Everything else the blow does happens once, with the first line, as it
// did for the one blow: the items' pre (with the first line's crit) and post (on the whole blow's amount), the weapon's
// specials (on the whole amount), FX2D's star, the shove, stun and stagger. Lifesteal follows each line's damage (the same
// total). The later lines carry tick2 (no procs, no shove: as the old ticks) and mline (entities.js: no camera shake, hop or
// stagger again); every line's number goes into one column over the foe (col: ui.js floatText).
let colSerial = 0;
function hitLines(e, mul, heavy, from, extra, n) {
  const H = g.hero, W = H.W, mul0 = mul;
  if (g.statDamage) mul *= g.statDamage(extra);
  const base = skillBase(W), expect = base * Math.max(.01, H.stats.power - (H.temp?.power || 0)) * mul;
  n = Math.min(n, Math.max(1, Math.floor(expect / 2))); // (a tiny blow never splits into more lines than whole points: a line is at least 1)
  if (n < 2) return hitEnemy(e, mul0, heavy, from, extra);
  const cAdd = (g.critBonus || 0) + (extra.critAdd || 0) + (g.items?.critAdd(e) || 0);
  const rolls = []; for (let i = 0; i < n; i++) rolls.push(swingDamage(H, mul / n, Math.random, cAdd, base));
  const info = { heavy, crit: rolls[0].crit, fin: !!extra.fin, skill: true };
  g.fx2d?.hit(e, extra);
  const P = g.items ? g.items.pre(e, info) : { mul: 1, add: 0 };
  const edge = weaponEdge(W, e.level || 1);
  if (edge < .8 && !e.story && performance.now() > (g.weakHintAt || 0)) { g.weakHintAt = performance.now() + 60000; ui.toast(t(TX.weakWeapon), 5000); }
  const SPECIALS = g.jobs?.specialsOff?.() ? [] : W.specials || [];
  let ex = 1; for (const s of SPECIALS) if (s.type === 'execute' && e.hp / e.maxHp < s.below) { ex *= s.mult; audio.sfxPlay('proc_execute'); }
  const amt = rolls.map((r, i) => (r.dmg * P.mul + (i ? 0 : P.add)) * edge * ex);
  if (cheatOn(g, 'onehit')) { amt[0] = Math.max(amt[0], e.hp * 4 + 10); if (e.T?.mimic) extra = { ...extra, magic: true }; }
  const col = { k: ++colSerial, n }, line = (i) => ({ heavy, crit: rolls[i].crit, style: W.style, el: W.element, expect: expect / n, ...extra, rollTop: !!rolls[i].top, col: { ...col, i } });
  const r = e.damage(amt[0], from, line(0));
  g.fightAt = g.time; g.hasAttacked = true;
  if (r !== true) return r; // (a miss, a ward, a block: the whole blow, as before)
  const total = amt.reduce((a, b) => a + b, 0), ls = H.stats.lifesteal;
  g.items?.post(e, total, info);
  if (ls) g.player.hp += amt[0] * ls;
  const at = from?.clone ? from.clone() : from, gap = lineGap(n);
  for (let i = 1; i < n; i++) g.skillFx?.after(i * gap, () => { // (owner null: a skill that cuts in never drops lines already dealt)
    if (e.dead) return;
    const r2 = e.damage(amt[i], at, { ...line(i), tick2: true, mline: true, knock: 0, stun: 0, stagger: 0 });
    if (r2 === true) { g.fightAt = g.time; if (ls) g.player.hp += amt[i] * ls; audio.sfxPlay('sk_tick', { el: extra.el || W.element, pos: e.pos, vol: .8 }); } // (Roy 19.11: each line ticks)
  }, null);
  weaponProcs(e, total, SPECIALS);
  return r;
}
// the lines of a blow: the table's count for the skill dealing it (the core passes its id and the blow's share of the skill's
// main blow; an old skill's blow is read off her cast: its timers' owner, else the skill she is playing, its share by its power).
// A proc's own blow (an echo, a jump, a reaction, a shard) and a basic spell's are one line
function linesOf(x, mul) {
  if (x.echo || x.jumped || x.reaction || x.shard || x.tick2 || x.dot || x.chainZap || x.basicMg) return 1;
  if (x.lines != null) return Math.max(1, x.lines | 0);
  const p = g.player, id = x.sid ?? g.skillFx?.owner?.id ?? (p?.skillT >= 0 ? p.skillId : null); if (!id) return 1;
  const pw = SKILLS[id]?.power;
  return linesFor(id, x.lineK ?? (x.sid == null && pw > 0 ? mul / pw : 1));
}
// skills.js: a skill's blow, weighed by skillBase. Round 31 (Roy): extra.ticks splits it into that many blows a beat apart (each rolls
// its own crit; the shove and the stun come with the first), for the skills whose hit reads as more than one
g.hitEnemy = (e, mul, heavy, from, extra = {}) => {
  { const L = linesOf(extra, mul); if (L > 1) return hitLines(e, mul, heavy, from, { ...extra, ticks: 0, skill: true }, L); } // Roy 07.11: lines (skilllines.js)
  const n = Math.max(1, extra.ticks | 0); if (n === 1) return hitEnemy(e, mul, heavy, from, { ...extra, skill: true });
  const part = mul / n, at = from?.clone ? from.clone() : from;
  for (let i = 1; i < n; i++) g.skillFx?.after(i * .13, () => { if (!e.dead) hitEnemy(e, part, heavy, at, { ...extra, ticks: 0, skill: true, tick2: true, knock: 0, stun: 0, stagger: 0 }); });
  return hitEnemy(e, part, heavy, from, { ...extra, ticks: 0, skill: true });
};
g.basicHit = hitEnemy; // BETA ONLINE JOBS (jobarms.js): an arrow or a wand's orb lands as her basic blow
// a skill's blow of a set size (Riposte sends back what it swallowed): it still rolls her crit
g.hitRaw = (e, amount, from, extra = {}) => {
  if (!e || e.dead) return false; const H = g.hero, { crit, mult } = critRoll(H, g.critBonus || 0);
  const r = e.damage(Math.max(1, Math.round(amount * mult)), from, { crit, skill: true, style: H.W.style, ...extra });
  g.fightAt = g.time; g.hasAttacked = true; return r;
};

g.onEnemyKilled = (e) => {
  // round 33 (spec 9.4, 12.1): one reward per death, however often a death is reported (monsterdb.js reward): EXP with the night's x1.3
  // once, the species' own drops (and a leader's), then the coin, potions and gear of lootFor
  if (e._rewarded) return;
  const H = g.hero, R = g.mdb ? g.mdb.reward(e) : null; e._rewarded = true;
  g.items?.onKill(e);
  g.ffLoot?.onKill(e); // BETA ONLINE (Roy 20.11): the Fate Threads' kill / boss claim, rolled by the server (js/online/fateforge.js; never in the campaign)
  const exp = R ? R.exp : e.exp;
  if (exp && !e.noExp && !g.partyExp?.(exp, e)) giveExp(exp, e.pos); // (BETA ONLINE: a party shares it, js/online/social/index.js)
  for (const [id, n] of lootFor(e.type, e.level, Math.random, e.elite, H.level)) if (!(e.story && WEAPONS[id])) g.dropLoot(id, n, e.pos.x, e.pos.z);
  if (R) for (const [id, n] of R.drops) if (ITEMS[id]) g.dropLoot(id, n, e.pos.x, e.pos.z);
  if (!e.story) {
    H.kills = (H.kills || 0) + 1;
    if (H.kills % 50 === 0 && H.kills <= 500) ui.toast(t(TX.wildGrows(Math.round((killGrowth(H.kills).hp - 1) * 100))), 5000);
    rareDrop(e);
  }
  if (e.drop) for (const [id, n] of e.drop) g.dropLoot(id, n, e.pos.x, e.pos.z, true); // a boss's own spoils
  { const bk = !e._lootless && bossKind(e); if (bk) { for (const [id, n] of bossDrops(bk, e.level, Math.random, H.level)) { g.dropLoot(id, n, e.pos.x, e.pos.z, true); bossGem(e, id); } g.vehicles?.bossLoot?.(e); } } // round 28: Epic / Legendary (drops.js); round 30: a rare mount, now and then; BETA ONLINE (Roy 28.10): none on a page whose player hurt a boss another felled (_lootless: the killer's loot, online/netloot.js)
  g.quests?.onKill(e);
  g.spawner?.onKilled(e);
  e.onDeath?.(e);
};
// a graded find from a boss gets its own flare, so it is not missed among the spoils
function bossGem(e, id) {
  const gr = gradeOf(id); if (!gr) return;
  const c = gr > 1 ? ['#ffd24a', '#fff6d0', '#ffffff'] : ['#c07cff', '#e8d0ff', '#ffffff'];
  g.fx.spawn(new THREE.Vector3(e.pos.x, e.pos.y + 1, e.pos.z), gr > 1 ? 70 : 40, { colors: c, speed: 5, gravity: -2, life: 1.6, spread: 1.2 });
  audio.sfxPlay('levelup');
}
// one kill in a thousand leaves an ancient relic, the thing the travelling traders want most (see the trader's shop)
function rareDrop(e) {
  if (Math.random() >= (g.dropRate ?? .001) * itemMul()) return; // (BETA ONLINE: x DROPS.online.items)
  const at = new THREE.Vector3(e.pos.x, e.pos.y + 1, e.pos.z);
  g.fx.spawn(at, 60, { colors: ['#7af0dc', '#fff6d0', '#c07cff'], speed: 5, gravity: -2, life: 1.6, spread: 1.2 });
  g.skillFx?.beam?.(e.pos, 1.4, '#7af0dc');
  audio.sfxPlay('levelup'); ui.toast(t(TX.rareDrop), 5000);
  g.dropLoot('relic', 1, e.pos.x, e.pos.z);
}
// a treasure map, opened in the satchel: it marks a cave whose chest is sure to hold something precious
function readTreasureMap() {
  const H = g.hero, p = g.player.pos, open = (c) => !g.flags['cave_' + c.id];
  const caves = (g.caves || []).filter((c) => open(c) && c.id !== g.flags.tmap && !c.den); // (not Damalis' den: round 22)
  if (!caves.length) { ui.toast(t(L('המפה דהויה מדי. אי אפשר לקרוא אותה.', 'The map is too faded to read.')), 4000); return; }
  // one far enough to be a journey, not the farthest in the world
  caves.sort((a, b) => Math.abs(Math.hypot(a.x - p.x, a.z - p.z) - 900) - Math.abs(Math.hypot(b.x - p.x, b.z - p.z) - 900));
  const c = caves[0];
  H.takeItem('treasure_map', 1);
  g.flags.tmap = c.id; c.kind = 'treasure';
  markTreasure();
  audio.sfxPlay('quest_done');
  readOut([{ big: true, text: L('מפת אוצר', 'Treasure Map') }, L('קווי הדיו מובילים אל מערה בין הגבעות. ליד הפתח צויר סימן של תיבה. היא מסומנת עכשיו על המפה שלך.', 'The ink lines lead to a cave in the hills. A chest is drawn by its mouth. It is marked on your map now.')]);
  autosave();
}
async function readOut(lines) { const prev = g.cutscene; await S.narrate(lines, { clear: true }); g.cutscene = prev; }
function markTreasure() {
  g.hiddenMarks = (g.hiddenMarks || []).filter((m) => m.id !== 'tmap');
  const c = (g.caves || []).find((q) => q.id === g.flags.tmap);
  if (!c || g.flags['cave_' + c.id]) { delete g.flags.tmap; return; }
  c.kind = 'treasure';
  g.hiddenMarks.push({ id: 'tmap', kind: 'quest', x: c.x, z: c.z, name: t(L('מערת האוצר', 'Treasure cave')), until: Infinity, known: true });
}
g.markTreasure = markTreasure;
// an ancient scroll: one hint of what lies ahead, never the same twice
const LORE = [
  L('על מגן המתים: שום להב בידי בני חיים אינו חודר את הצל שעוטף את הגורגונה. רק רוחות שקמות מן העפר שוחקות אותו.', 'On the ward of the dead: no living blade pierces the shadow round the Gorgon. Only spirits risen from the dust wear it down.'),
  L('באי שאין ממנו חזרה, שלושה מפתחות פותחים את הדרך: הרוח, הגאות והזיכרון.', 'On the Island of No Return, three keys open the way: the Wind, the Tide and the Memory.'),
  L('בדלפי מדברים על כישוף שמקים את המתים לצדך. לא מלמדים אותו את מי שעוד לא ירדה אל השאול.', 'In Delphi they speak of a spell that raises the dead to your side. It is not taught to one who has not yet gone down to the Underworld.'),
  L('שלושה כוחות עליונים מחכים לגיבורה: שבועת הנחש בתבאי, "קומו" בדלפי, וזעם האולימפוס בדיון.', 'Three great powers wait for a heroine: the Oath in Thebes, the Rising in Delphi, and the Wrath of Zeus in Dion.'),
  L('מי שמביט לגורגונה בעיניים הופך לאבן. אבל בגן הפסלים, חלק מהפסלים עוד זוכרים איך קראו להם.', 'Whoever meets the Gorgon\'s eyes turns to stone. But in the garden of statues, some still remember their names.'),
  L('הפסלים בגן של האי האחרון פונים כולם לאותו כיוון. אולי כדאי לבדוק למה.', 'The statues in the garden of the last island all face the same way. It may be worth finding out why.'),
  L('המרכבה של הרוכב השחור נוסעת רק בדרכים שהשאול פותח לה. מה שהוא לוקח לא הולך לאיבוד. הוא נשמר.', 'The black knight\'s chariot rides only roads the Underworld opens for it. What it takes is not lost. It is kept.'),
  L('ציור קיר עתיק במקדש של הגורגונה מספר איך היא הייתה פעם כוהנת. מי שמבינה את הסיפור מבינה גם את הקללה.', 'An old mural in the Gorgon\'s shrine tells how she was once a priestess. Whoever understands the story understands the curse.'),
];
function readScroll() {
  const H = g.hero, read = new Set(g.flags.loreRead || []);
  let i = LORE.findIndex((_, k) => !read.has(k)); if (i < 0) i = Math.floor(Math.random() * LORE.length);
  read.add(i); g.flags.loreRead = [...read];
  H.takeItem('lore_scroll', 1);
  audio.sfxPlay('ui');
  readOut([{ big: true, text: L('מגילה עתיקה', 'Ancient Scroll') }, LORE[i]]);
  autosave();
}
const EXP_RATE = .7; // the owner asked for levels to come 30% slower
function giveExp(n, pos) {
  if (g.noLevels) return; // Roy 05.12 (campaign only, campttk.js): no levels and no EXP in the campaign; her power follows the chapter
  const H = g.hero; const before = H.level;
  n = Math.max(1, Math.round(n * EXP_RATE * (1 + (H.stats.exp || 0)) * (g.expMult?.() || 1) * expBoost(H.level))); // (x2 while an EXP potion runs: exppotion.js; x1.5 up to level 10: pacing.js expBoost, Roy 2.11)
  const up = H.gainExp(n);
  if (pos) g.floatAt(pos, n, 'exp', 2.6);
  if (up) {
    g.onlineProgress?.levelUp(); // BETA ONLINE Phase E: the new level goes to the server at once (js/online/progress.js)
    // round 29 (Roy): the blow that lifts her a level lands in slow motion, and the level-up plays right after it
    // Roy 19.11: the slow motion is now 30% (x0.7) and lasts exactly as long as the level-up animation: it starts and ends with it,
    // on every level-up, in her own game only (the loop: LEVEL_SLOW while g.levelUpFx is active)
    const celebrate = () => {
    ui.levelUp(H.level, TX.levelUpSub(H));
    g.player.cheerT = 0; audio.sfxPlay('levelup');
    // (Roy 19.11: the old pillar burst and cube sparks gave way to the official level-up animation, which ui.levelUp plays: levelupfx.js)
    const newly = [...Object.values(WEAPONS).filter((w) => H.weapons.includes(w.id)), ...Object.values(GEAR).filter((x) => H.gearOwned.includes(x.id))]
      .filter((w) => w.minLevel > before && w.minLevel <= H.level);
    if (newly.length) ui.toast(t(TX.canWield(newly.map((w) => t(w.name)).join(', '))), 5000);
    autosave();
    };
    celebrate();
  }
  syncHud(true);
}
g.giveExp = giveExp;
// items, weapons and skills reach the satchel through here
function give(id, n = 1, quiet = false, asThrown = false) {
  const H = g.hero;
  if (typeof id === 'string' && id.startsWith('f~')) forgedWeapon(id); // forged and gift weapons exist only once registered
  id = heroicOnly(id); // round 30: a winged set's piece comes Heroic only
  if (H && g.questItemRoom) { const r = g.questItemRoom(id); if (r < n) { if (r <= 0) { g.questItemRefused?.(id); return; } n = r; } } // Roy 30.10 (questitems.js): never more of a quest's own item than its count, on every path in
  if (H && !SAT.fits(H, id, n)) { satchelFull(id, n); return; } // Roy 29.10: a full tab: it stays on the ground at her feet, with a message
  if (WEAPONS[id]) {
    const got = H.addWeapon(id); if (!got) return;
    if (!quiet) iconFor(id).then((icon) => ui.itemGet({ name: WEAPONS[id].name, icon, rarity: WEAPONS[id].rarity, id })).catch(() => ui.itemGet({ name: WEAPONS[id].name, rarity: WEAPONS[id].rarity, id }));
    if (!quiet && got === 'spare') ui.toast(t(TX.spareCopy(WEAPONS[id].name, H.copies(id))), 3500);
    else if (!quiet && H.canWield(id) && WEAPONS[id].tier > H.W.tier) ui.toast(t(TX.equipHint), 4500);
  } else if (GEAR[id]) {
    const got = H.addGear(id); if (!got) return;
    if (!quiet) iconFor(id).then((icon) => ui.itemGet({ name: GEAR[id].name, icon, rarity: GEAR[id].rarity, id })).catch(() => ui.itemGet({ name: GEAR[id].name, rarity: GEAR[id].rarity, id }));
    if (!quiet && got === 'spare') ui.toast(t(TX.spareCopy(GEAR[id].name, H.copies(id))), 3500);
    else if (!quiet) ui.toast(t(TX.gearHint), 4500);
  } else if (ITEMS[id]) {
    if (id === 'drachma' && !asThrown) n = coinIncome(n); // BETA ONLINE (Roy 27.10): every coin earned online counts x1.5 (drops, chests, quest rewards; campaign x1)
    H.addItem(id, n);
    if (!quiet) iconFor(id).then((icon) => ui.itemGet({ name: ITEMS[id].name, icon, rarity: 'common', count: n, id })).catch(() => ui.itemGet({ name: ITEMS[id].name, count: n, id }));
    g.quests?.onItem(id);
  }
  syncHud(true); autosave();
}
g.give = give;
// Roy 29.10: no room in the tab (satchel.js): what she was given lies at her feet (she can make room and pick it up), and she is told
const satNm = (id) => t((WEAPONS[id] || GEAR[id] || ITEMS[id])?.name || { he: id, en: id });
const satFmt = (s, o) => Object.entries(o).reduce((a, [k, v]) => a.split('{' + k + '}').join(v), t(s));
function satchelFull(id, n) {
  const p = g.player?.pos, tab = SAT.tabOf(id);
  if (p) { const k0 = g.pickups.length; g.dropLoot(id, n, p.x + .6, p.z + .4, true); const Lt = g.pickups.length > k0 ? g.pickups[g.pickups.length - 1] : null; if (Lt) Lt.away = 1.6; } // (away: it waits until she steps off once, toss.js)
  ui.toast(satFmt(SAT.TX.fullGround, { tab: t(SAT.TAB_NAME[tab]), x: satNm(id) + (n > 1 ? ' ×' + n : '') }), 4200); audio.sfxPlay('ui');
}
g.satchelFits = (id, n) => !g.hero || SAT.fits(g.hero, id, n);
let satToldT = 0;
g.satchelFullHere = (id) => { const now = performance.now(); if (now - satToldT < 4000) return; satToldT = now; ui.toast(satFmt(SAT.TX.fullHere, { tab: t(SAT.TAB_NAME[SAT.tabOf(id)]) }), 3800); };
g.satchel = SAT;
installQuestItems(g); // Roy 30.10: quest-only items (drops for the quest's holder only, capped at the count, gone at hand-in)
g.learnSkill = (id, quiet) => {
  if (g.campOld) id = g.campOld(id); // Roy 27.11 (campaign only): a grant by an old skill's id gives its v4 successor (campv4data.js)
  if (!g.hero.learn(id)) return;
  // round 30 (Roy: unlimited places): no keyed place free, so the new skill takes a key nothing sits on (keys.js freeKey)
  { const H = g.hero, s = SKILLS[id], at = H.slots.indexOf(id);
    if (!s.ult || H.ult === id) {
      const has = at >= 0 && keys.keyOf('skill' + at), code = !has && keys.freeKey();
      if (code && bindSkill(id, code).ok) keysChanged(true);
    } }
  if (!quiet) {
    audio.sfxPlay('levelup');
    iconFor(id).then((icon) => ui.itemGet({ name: SKILLS[id].name, icon, rarity: 'epic', id })).catch(() => {});
    const slot = g.hero.slots.indexOf(id);
    const k = slot >= 0 ? keys.keyOf('skill' + slot) : null; // the key that skill's place sits on (keys.js); none: bind it in the satchel
    ui.toast(t(TX.skillLearned(SKILLS[id], k ? actionKey('skill' + slot) : null)) + (levelLocked(SKILLS[id], g.hero.level) ? ' · ' + t(lockLvlText(SKILLS[id])) : ''), 6500); // (Roy 05.11: one learnt under the level it opens at says so)
    skillHowSoon(); // v31 T4: the first skill learnt brings the skill system's card, once
  }
  syncHud(true); autosave();
};

// ---------------- interactions ----------------
// {pos, label, r, h, onUse, cond, kind, key}; returns the handle
g.addInteract = (it) => { it.r = it.r || 2.4; g.interactables.push(it); return it; };
g.removeInteract = (it) => { const i = g.interactables.indexOf(it); if (i >= 0) g.interactables.splice(i, 1); };

// ---------------- camera ----------------
const camOff = new THREE.Vector3();
function camDist() {
  const z = g.cam.zoom * g.cam.autoZoom * (g.cam.kick || 1);
  const hv = Math.max(18 * z, 10.5 * z / R.aspect);
  return hv / 2 / Math.tan(THREE.MathUtils.degToRad(R.camera.fov / 2));
}
function camOffset(yaw) {
  const d = camDist(), p = g.cam.pitch;
  if (CTR.st.s > 0) { liftOffset(CTR.o, yaw, p, d, CTR.st.s); return camOff.set(CTR.o[0], CTR.o[1], CTR.o[2]); } // (peek89: lifted clear of a slope)
  return camOff.set(Math.sin(yaw) * Math.cos(p) * d, Math.sin(p) * d, Math.cos(yaw) * Math.cos(p) * d);
}
// peek89 (Roy 11.11, "you stand right next to a mountain and then see the water through it ... zoom out when standing close"):
// camterrain.js finds the smallest lift (the camera pulled up and out) that keeps it above the ground, the ground out of its
// near plane and her in sight, and eases it in and back out. Overworld play camera only (not in the realms, a grave, a talk shot).
const CTR = { st: makeCamTerrain(), o: [0, 0, 0], l: [0, 0, 0], h: [0, 0, 0], dt: 0, snap: false };
function camTerrainTick() {
  const p = g.player, S = CTR.st;
  if (!p || CTR.off || g.world.realm || !g.world.ground || g.cam.focus) { camTerrainStep(S, 0, CTR.dt, true); return; }
  const L = g.cam.tLook, q = followPos(); CTR.l[0] = L.x; CTR.l[1] = L.y; CTR.l[2] = L.z; CTR.h[0] = q.x; CTR.h[1] = p.pos.y + 1.1; CTR.h[2] = q.z;
  const want = liftNeeded((x, z) => g.world.ground(x, z), CTR.l, CTR.h, g.cam.yawCur, g.cam.pitch, camDist(), R.camera.fov, R.aspect, S);
  camTerrainStep(S, want, CTR.dt, CTR.snap);
}
g.camTerrain = CTR; // (tests/cam_terrain89.mjs; .off: the old camera, for its before/after pictures)
// v31b: g.cam.focus {x, y, z, k, pitch} (deathfx.js: her grave and ghost) holds the follow camera on that point instead of
// on her, k times as far, at that pitch; null: back on her. (Roy 26.10: no zoom on her death: deathfx keeps k at 1)
const camOffF = new THREE.Vector3();
function followOffset(yaw) {
  const F = g.cam.focus; if (!F) return camOffset(yaw);
  const d = camDist() * (F.k || 1), p = F.pitch ?? g.cam.pitch;
  return camOffF.set(Math.sin(yaw) * Math.cos(p) * d, Math.sin(p) * d, Math.cos(yaw) * Math.cos(p) * d);
}
function followTarget() {
  const F = g.cam.focus;
  if (F) { g.cam.tLook.set(F.x, F.y, F.z); g.cam.tPos.copy(g.cam.tLook).add(followOffset(g.cam.yawCur)); return; }
  const p = followPos(), A = g.cam.anchor;
  if (A) g.cam.tLook.set(A.x, Math.max(g.player.pos.y, g.world.realm ? -1e9 : g.world.ground?.(A.x, A.z) ?? -1e9) + .8, A.z); // the free camera (camLock off): its own spot
  else if (HADES.on) g.cam.tLook.set(HADES.s.outX, HADES.s.outY, HADES.s.outZ);
  else g.cam.tLook.set(p.x, (g.player.pos.y) + .8, p.z);
  camTerrainTick();
  g.cam.tPos.copy(g.cam.tLook).add(camOffset(g.cam.yawCur));
}
// Hades-style follow (camhades.js): HADES.s is the smoothed look point, stepped once a frame (hadesTick) while she exists, in any mode, so it is
// already beside her when a scene ends. HADES.on: this frame's follow target comes from it (not in classic style, at a grave or with the free camera)
HC.EDGE_HALF = T.HALF;
const HADES = { s: makeHadesCam(), on: false, o: { snap: false, ahead: true, edge: true, cs: 0, cx: 0, cy: 0 } }; // (o: the options, reused each frame)
function hadesTick(dt, snap) {
  const p = g.player; if (!p) { HADES.on = false; return; }
  const q = followPos(), realm = !!g.world.realm;
  HADES.on = pref('cameraStyle') === 'hades' && !g.cam.focus && !g.cam.anchor;
  const O = HADES.o, cs = pref('camLook'), look = cs > 0 && !reduceMotion && !snap && g.state === 'play' && !g.paused && !g.cutscene && !input.touch && ctlMode() === 'mouse' && input.mouseIn && input.overCanvas && !(ui.speaker && ui.speaker !== 'none') && !document.querySelector('#ui > .overlay:not(.hidden), #ui > .kbov:not(.hidden)');
  O.snap = snap; O.ahead = !reduceMotion && !g.cutscene; O.edge = !realm; O.cs = look ? cs : 0;
  if (look) { O.cx = (input.mx / innerWidth) * 2 - 1; O.cy = (input.my / innerHeight) * 2 - 1; } else { O.cx = O.cy = 0; }
  hadesStep(HADES.s, q.x, p.pos.y + .8, q.z, g.cam.yawCur, dt, O);
}
g.hades = HADES; // (tests/camera_hades.mjs)
const followPos = () => (g.player.mounted ? g.player.mounted.pos : g.player.boat ? g.player.boat.pos : g.player.pos);
function snapCam() { g.cam.anchor = null; g.cam.yawCur = g.cam.yaw; if (g.player) hadesTick(0, true); CTR.snap = true; CTR.dt = 0; followTarget(); CTR.snap = false; g.cam.pos.copy(g.cam.tPos); g.cam.look.copy(g.cam.tLook); g.cam.locked = true; g.camCut = true; }
g.snapCam = snapCam;
g.seeThruCount = seeThruCount; g.seeThruGhosts = seeThruGhosts; g.seeThruSettle = seeThruSettle; g.seeThruTick = (force) => seeThruTick(force); // (tests/see_through.mjs)
g.camDist = camDist; // (deathfx.js: how far the follow camera stands, to find a clear view of the grave)
function cameraInput(dt) {
  // the wheel, at the player's speed and way round (prefs.js camSpeed, zoomInvert); keyboard only: - and = zoom (controls.js)
  let w = input.wheel * (pref('zoomInvert') ? -1 : 1) * pref('camSpeed'); input.wheel = 0;
  { const z = ctlZoom(); if (z) w += z * Math.min(1, dt * 8); }
  if (w) g.cam.zoom = THREE.MathUtils.clamp(g.cam.zoom * (1 + w * .08), ZOOM_IN, ZOOM_OUT); // the wheel comes in to ZOOM_IN (.6 before zoom170) and back out to the default, as far as it goes
  edgePan();
  const want = (g.player?.boat ? BOAT_ZOOM : g.player?.mounted ? g.player.mounted.camK || 1.15 : 1) * (g.camWide || 1); // camWide: a colossus close by (knights.js)
  g.cam.autoZoom += (want - g.cam.autoZoom) * (1 - Math.exp(-1.5 * dt));
  g.cam.yawCur += (g.cam.yaw - g.cam.yawCur) * (1 - Math.exp(-14 * dt));
}

// ---------------- the free camera ----------------
// Roy 02.11 ("an option to turn off the camera lock on the character, so the camera can be moved with the mouse by pushing it
// to the screen edges, like League of Legends; the default must be camera locked"): with Settings > Camera's lock off
// (prefs.js camLock), in Mouse and keyboard mode, the follow camera looks at its own spot on the ground (g.cam.anchor)
// instead of at her. The cursor within PAN_EDGE px of a side of the window pans it that way (faster the nearer the edge, at
// Camera speed), in the camera's own screen directions; it stays put while she walks, up to PAN_MAX m from her (then she
// drags it along, so the world around her keeps streaming). The Centre camera key (` by default, keys.js) puts it back on her
// and, held, keeps it there; so does the HUD's button. Any cut (snapCam: a teleport, a realm, a scene) starts it on her again.
// Locked (the default), in Keyboard only or Controller mode, on touch, in a scene or at her grave: no anchor, as always.
const PAN_EDGE = 26, PAN_MAX = 45;
let panLast = 0, camBtn = null;
const camFree = () => !pref('camLock') && ctlMode() === 'mouse' && !input.touch && g.state === 'play' && !g.cutscene && !g.cam.focus && g.cam.mode === 'follow' && !!g.player;
function recentre() { const me = g.player && followPos(); if (me && g.cam.anchor) { g.cam.anchor.x = me.x; g.cam.anchor.z = me.z; } }
g.recentreCam = recentre;
function edgePan() {
  const now = performance.now(), rdt = panLast ? Math.min(.05, (now - panLast) / 1000) : 0; panLast = now;
  if (!camFree()) { g.cam.anchor = null; camBtnShow(false); return; }
  const me = followPos(), A = g.cam.anchor ||= { x: me.x, z: me.z };
  if (held('camcentre')) recentre();
  else if (input.mouseIn && !document.querySelector('#ui > .overlay:not(.hidden), #ui > .kbov:not(.hidden)')) {
    const W = innerWidth, H = innerHeight, e = PAN_EDGE, mx = input.mx, my = input.my;
    const ramp = (d) => (d < e ? .4 + .6 * (1 - Math.max(0, d) / e) : 0); // nearer the edge, faster
    const ex = ramp(W - 1 - mx) - ramp(mx), ey = ramp(H - 1 - my) - ramp(my); // (right / down positive, as the screen)
    if (ex || ey) {
      const y = g.cam.yawCur, v = 30 * pref('camSpeed') * (g.cam.zoom / ZOOM_OUT) * rdt;
      A.x += (Math.cos(y) * ex + Math.sin(y) * ey) * v; // screen right is (cos y, -sin y) on the ground, screen up (-sin y, -cos y)
      A.z += (-Math.sin(y) * ex + Math.cos(y) * ey) * v;
    }
  }
  const dx = A.x - me.x, dz = A.z - me.z, d = Math.hypot(dx, dz);
  if (d > PAN_MAX) { A.x = me.x + dx / d * PAN_MAX; A.z = me.z + dz / d * PAN_MAX; }
  camBtnShow(d > 3);
}
// the HUD's "Centre camera" button: shown while the free camera is away from her
function camBtnShow(on) {
  if (!on && !camBtn) return;
  if (!camBtn) {
    camBtn = document.createElement('button'); camBtn.type = 'button'; camBtn.id = 'camcentre'; camBtn.className = 'gw-btn';
    camBtn.onclick = () => { audio.sfxPlay('ui'); recentre(); camBtn.blur(); };
    document.getElementById('ui').appendChild(camBtn);
  }
  if (on) { const lbl = `${t(PREF_TEXT.centre)} (${actionKey('camcentre')})`; if (camBtn.textContent !== lbl) camBtn.textContent = lbl; }
  camBtn.hidden = !on;
}

// ---------------- objective markers ----------------
// round 33 (Roy): marks.js draws them, in the look ?marks=1|2|3 picks. The goal ("go here") is the big gold '!' standing on
// its glowing plate; a story person or quest to talk to wears a small bobbing '!' (or '?') over the head; anyone else she
// can talk to keeps the small diamond, now in the same gold, holding still
// v31 (Roy): a mark over someone under a roof (the sellers at their stalls, a keeper under a colonnade) floats just over the
// roof instead of poking up through it. One look straight down over the spot finds the roof's top; it is kept per person
// (or spot) until they move a metre (none found: looked at again in 3 s), and at most two new looks are taken a frame
// Roy 26.10 (stutter in town among the people): each look ran three's raycast through every triangle of every mesh whose
// bounds it passed: the far land's 80k triangles (bounds kilometres wide: every look, ~40 ms headless), the town's merged
// blocks (2-7k each), the crowd's figures (bounds the whole town), a look or two a frame as the townsfolk walked. Now
// the crowd and anything wider than a kilometre are left out, a mesh's triangles are filed once into a grid over its
// ground plan (roofGrid), so a look down tests only the few under that spot, and what a look finds is kept per metre of
// ground (roofCell: a roof for good, open sky for 6 s), so the looks die away as the town is walked
const roofK = new Map(), roofCell = new Map(), roofRC = new THREE.Raycaster(), roofO = new THREE.Vector3(), roofDn = new THREE.Vector3(0, -1, 0), roofS = new THREE.Sphere();
const roofGrids = new WeakMap(), roofMi = new THREE.Matrix4(), roofA = new THREE.Vector3(), roofB = new THREE.Vector3();
// a geometry's triangles by the cells of a grid over its plan (x, z), in its own space: { x0, z0, cs, nx, nz, start, tri }
function roofGrid(geo) {
  let G = roofGrids.get(geo); const P = geo.attributes.position, I = geo.index?.array;
  if (G && G.X === P.array && G.I === I) return G; // (rebuilt if its buffers were replaced)
  const nt = Math.floor((I ? I.length : P.count) / 3), bb = geo.boundingBox || (geo.computeBoundingBox(), geo.boundingBox);
  const cs = Math.max(.75, Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 48), nx = Math.max(1, Math.ceil((bb.max.x - bb.min.x) / cs) + 1), nz = Math.max(1, Math.ceil((bb.max.z - bb.min.z) / cs) + 1);
  const x0 = bb.min.x, z0 = bb.min.z, X = P.array, st = P.isInterleavedBufferAttribute ? P.data.stride : 3, of = P.isInterleavedBufferAttribute ? P.offset : 0, vi = (t, k) => (I ? I[t * 3 + k] : t * 3 + k) * st + of;
  const box = (t, f) => { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (let k = 0; k < 3; k++) { const v = vi(t, k), x = X[v], z = X[v + 2]; if (x < a) a = x; if (x > b) b = x; if (z < c) c = z; if (z > d) d = z; } const i0 = Math.max(0, Math.floor((a - x0) / cs)), i1 = Math.min(nx - 1, Math.floor((b - x0) / cs)), j0 = Math.max(0, Math.floor((c - z0) / cs)), j1 = Math.min(nz - 1, Math.floor((d - z0) / cs)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * nx + i); };
  const start = new Uint32Array(nx * nz + 1); for (let t = 0; t < nt; t++) box(t, (c) => start[c + 1]++);
  for (let c = 0; c < nx * nz; c++) start[c + 1] += start[c];
  const fill = start.slice(0, nx * nz), tri = new Uint32Array(start[nx * nz]); for (let t = 0; t < nt; t++) box(t, (c) => { tri[fill[c]++] = t; });
  G = { x0, z0, cs, nx, nz, start, tri, X, I, vi }; roofGrids.set(geo, G);
  return G;
}
// the highest triangle of o straight under (x, z) between heights yTop and yBot (world), or null; undefined: o can't be
// looked through this way (turned about a level axis or upside down, packed positions), three's raycast does it. Same
// answer as three's: its faces culled by the material's side the same way (a look down sees a front face facing up)
function roofDown(o, x, z, yTop, yBot) {
  const e = o.matrixWorld.elements, geo = o.geometry;
  if (Math.abs(e[1]) + Math.abs(e[9]) > 1e-4 || e[5] <= 0 || !geo?.attributes.position || geo.attributes.position.normalized || geo.drawRange.count !== Infinity || geo.morphAttributes.position) return undefined;
  roofMi.copy(o.matrixWorld).invert(); roofA.set(x, yTop, z).applyMatrix4(roofMi); roofB.set(x, yBot, z).applyMatrix4(roofMi);
  const G = roofGrid(geo), lx = roofA.x, lz = roofA.z, hi = Math.max(roofA.y, roofB.y), lo = Math.min(roofA.y, roofB.y);
  const i = Math.floor((lx - G.x0) / G.cs), j = Math.floor((lz - G.z0) / G.cs); if (i < 0 || j < 0 || i >= G.nx || j >= G.nz) return null;
  const side = Array.isArray(o.material) ? THREE.DoubleSide : o.material.side, X = G.X, c = j * G.nx + i;
  let best = -Infinity;
  for (let k = G.start[c]; k < G.start[c + 1]; k++) {
    const t = G.tri[k], a = G.vi(t, 0), b = G.vi(t, 1), d = G.vi(t, 2);
    const ax = X[a], az = X[a + 2], bx = X[b] - ax, bz = X[b + 2] - az, cx = X[d] - ax, cz = X[d + 2] - az, px = lx - ax, pz = lz - az;
    const den = bx * cz - cx * bz; if (Math.abs(den) < 1e-9) continue; // (a wall, seen edge on)
    const ny = bz * cx - bx * cz; if (side === THREE.FrontSide ? ny <= 0 : side === THREE.BackSide ? ny >= 0 : false) continue; // (facing away from a look down: three skips it too)
    const u = (px * cz - cx * pz) / den, v = (bx * pz - px * bz) / den; if (u < 0 || v < 0 || u + v > 1) continue;
    const y = X[a + 1] + u * (X[b + 1] - X[a + 1]) + v * (X[d + 1] - X[a + 1]); if (y >= lo && y <= hi && y > best) best = y;
  }
  if (best === -Infinity) return null;
  return roofA.set(lx, best, lz).applyMatrix4(o.matrixWorld).y;
}
let roofN = 0, roofT = 0, roofAll = null, roofAllT = -9;
function markOwn(o) { for (let q = o; q; q = q.parent) if (q.userData.mark) return true; return false; }
function roofSolids() { // the scene's solid meshes with their world bounds, gathered once every 2 s (not once a look)
  if (roofAll && g.time - roofAllT < 2) return roofAll;
  roofAll = []; roofAllT = g.time;
  g.scene.traverseVisible((o) => {
    if (!o.isMesh || o.userData.outline || o.userData.terrain || (o.material?.transparent && o.material.opacity < .6) || markOwn(o)) return;
    if ((o.isInstancedMesh || o.isBatchedMesh) && /^(folk|crowd_)/.test(o.name)) return; // (the crowd: folk.js FolkSet, citykit.js Crowds; perfmd166 FOLKBATCH: batched)
    if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); roofS.copy(o.boundingSphere); }
    else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); roofS.copy(o.geometry.boundingSphere); } // (the box: a look that misses it skips the triangles)
    roofS.applyMatrix4(o.matrixWorld); if (roofS.radius < 1000) roofAll.push({ o, c: roofS.center.clone(), r: roofS.radius }); // (no roof is a kilometre wide: the far land, the sea)
  });
  return roofAll;
}
function overRoof(key, x, z, y) {
  const e = roofK.get(key), lift = (e) => (e?.top != null ? Math.max(y, e.top + .3) : y);
  if (e && Math.abs(e.x - x) + Math.abs(e.z - z) < 1 && (e.top != null || g.time - e.t < 3)) return lift(e);
  const now = performance.now(); if (now - roofT > 12) { roofT = now; roofN = 0; }
  const ck = `${Math.round(x)},${Math.round(z)},${Math.round(y)}`, C = roofCell.get(ck);
  if (C && (C.top != null || g.time - C.t < 6)) { const n = { x, z, top: C.top, t: g.time }; roofK.set(key, n); return lift(n); }
  if (roofN >= 2) return lift(e);
  roofN++;
  const ms = []; for (const q of roofSolids()) if (Math.hypot(q.c.x - x, q.c.z - z) < q.r + .5 && q.c.y + q.r > y - .2) ms.push(q.o);
  roofO.set(x, y + 7, z); roofRC.set(roofO, roofDn); roofRC.near = 0; roofRC.far = 7.15; // (down to just over the head)
  let top = null; const rest = [];
  for (const o of ms) { const h = o.isInstancedMesh ? undefined : roofDown(o, x, z, y + 7, y - .15); if (h === undefined) rest.push(o); else if (h != null && (top == null || h > top)) top = h; }
  if (rest.length) for (const h of roofRC.intersectObjects(rest, false)) { if (top == null || h.point.y > top) top = h.point.y; break; }
  const n = { x, z, top, t: g.time }; roofK.set(key, n); if (roofK.size > 400) roofK.delete(roofK.keys().next().value);
  roofCell.set(ck, { top, t: g.time }); if (roofCell.size > 6000) roofCell.delete(roofCell.keys().next().value);
  return lift(n);
}
g.overRoof = overRoof;
let markers = null;
function buildMarkers() { g.markers = markers = { goal: new GoalMark(), heads: new HeadMarks(8), dots: new TalkDots(14), trades: new TalkDots(8, { onTop: true }) }; }
// a side quest V chose to follow takes the arrow; otherwise the story keeps it
function objectiveTarget() { return g.markTarget || storyGoal() || null; } // round 22: quests have their own yellow arrow (quests.js)
// Roy 01.12 ("after chapter 3 I was lost"): from chapter 3 on, a chapter goal out in the open world (the way back into a
// chapter's stage, the gate to the Underworld, Charon's boat, the shore under the gate) wears the same gold mark when no
// step has its own. Campaign only; no new object a frame (the story's own goal is handed on)
const STORY_GOAL_MARK = !isOnline();
function storyGoal() { const s = g.story; return STORY_GOAL_MARK && s?.goal && !g.world.realm && s.chN() >= 3 ? s.goal : null; }
const whoV = new THREE.Vector3();
function updateMarkers(dt) {
  if (!markers) return;
  const p = g.player;
  const show = !g.cutscene && g.state === 'play' && p && !p.dead;
  const tgt = show ? objectiveTarget() : null;
  const dist = tgt ? Math.hypot(tgt.x - p.pos.x, tgt.z - p.pos.z) : 0;
  const near = tgt && dist < 2.2;
  const yaw = g.cam.yawCur, T0 = g.time; MARKCAM.tilt = -g.cam.pitch * .45; MARKCAM.tiltGoal = -g.cam.pitch * .82;
  // g.markWho (story.js): the goal is a person to go and talk to, so her mark rides over the head instead of the ground
  // arrow: the gold '?' (Roy 06.11: the step is done once V reaches her, MapleStory's "go to her")
  const who = show && tgt && g.markWho ? g.markWho() : null;
  const goalOn = !!tgt && !near && dist < 90 && !who;
  const boost = show && markBoost(g); // the starting island up to level 3 (Roy 06.11, marks.js)
  markers.goal.update(g.scene, goalOn ? tgt : null, goalOn ? g.world.ground(tgt.x, tgt.z) : 0, T0, dt, yaw, boost);
  markers.heads.begin(); markers.dots.begin(); markers.trades.begin();
  if (who) { who.getWorldPosition(whoV); const e = who.matrixWorld.elements; if (Math.hypot(whoV.x - p.pos.x, whoV.z - p.pos.z) < 90 && oneMark.ask(null, whoV.x, whoV.z, '?', 1, T0)) markers.heads.put(g.scene, '?', whoV.x, overRoof(who, whoV.x, whoV.z, whoV.y + 2.35), whoV.z, T0, yaw, 0, 0, Math.atan2(e[8], e[10]), { boost, gy: g.world.ground(whoV.x, whoV.z) }); }
  const story = (it) => it.kind === 'story' || it.kind === 'quest';
  const close = show ? g.interactables.filter((it) => !it.hidden && (!it.cond || it.cond()) && it.kind !== 'quiet' && Math.hypot(it.pos.x - p.pos.x, it.pos.z - p.pos.z) < (story(it) ? 60 : 26)) : [];
  for (const it of close) {
    if (tgt === it.pos && goalOn) continue;
    const y = (it.pos.y || g.world.ground(it.pos.x, it.pos.z)) + (it.h ?? 2.5);
    if (story(it) && it.sign !== 'dot') {
      // Roy 06.11: a person wears the gold '?' (the step ends with her: S.interact(npc.pos, ...)) or what the spot says
      // (it.sign: '!' an offer, '?', 'wait'); a thing or a place, the quest arrow. Her mark turns the way she looks.
      let face = null, person = !!it.person;
      for (const n of Object.values(g.npcs)) if (n.rig && (n.pos === it.pos || Math.hypot(n.pos.x - it.pos.x, n.pos.z - it.pos.z) < 1.2)) { face = n.pos === it.pos ? n.rig.root.rotation.y : null; person = true; break; }
      const kind = it.sign || (person ? '?' : 'arrow');
      if (kind !== 'lock' && (kind === 'arrow' || oneMark.ask(it.pos, it.pos.x, it.pos.z, kind, 2, T0))) markers.heads.put(g.scene, kind, it.pos.x, y - .05, it.pos.z, T0, yaw, 0, it.pos.x, face, { boost, gy: kind === 'arrow' ? null : g.world.ground(it.pos.x, it.pos.z) });
    }
    else if (oneMark.ask(it.pos, it.pos.x, it.pos.z, 'dot', 4, T0)) markers.dots.put(g.scene, it.pos.x, y, it.pos.z);
  }
  // everyone else she can talk to wears the still gold diamond; the town trades too (round 33, Roy), in the place of their
  // old floating badge (poi.js sets badgeOn; the stall sign keeps the trade's icon), drawn over awnings and roofs as the
  // badge was. The priest who keeps shop inside her temple: over the temple door.
  if (show) {
    const folk = [];
    for (const v of g.villagers.values()) {
      if (v.tutSign || v.questSign) continue; // quests.js draws the "!" / "?" sign over this one (one mark per spot)
      if (v.badge) {
        if (!v.badgeOn) continue;
        if (v.inside) { if (oneMark.ask(v.pos, v.badge.position.x, v.badge.position.z, 'dot', 3, T0)) markers.trades.put(g.scene, v.badge.position.x, v.badge.position.y, v.badge.position.z); }
        else if (!v.hidden && v.rig.root.visible && oneMark.ask(v.pos, v.pos.x, v.pos.z, 'dot', 3, T0)) markers.trades.put(g.scene, v.pos.x, overRoof(v, v.pos.x, v.pos.z, (v.pos.y || g.world.ground(v.pos.x, v.pos.z)) + 2.55 * (v.rig.s?.scale || 1)), v.pos.z);
        continue;
      }
      if (v.hidden || !v.rig.root.visible) continue;
      const d = Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z);
      if (d < (SHOP_ROLES.has(v.role) ? 30 : 16)) folk.push([SHOP_ROLES.has(v.role) ? 0 : 1, d, v]);
    }
    folk.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, , v] of folk) if (oneMark.ask(v.pos, v.pos.x, v.pos.z, 'dot', 5, T0)) markers.dots.put(g.scene, v.pos.x, overRoof(v, v.pos.x, v.pos.z, (v.pos.y || g.world.ground(v.pos.x, v.pos.z)) + 2.55 * (v.rig.s?.scale || 1)), v.pos.z, .8);
  }
  markers.heads.end(); markers.dots.end(); markers.trades.end(R.camera); // (R.camera: marks.js DOTRUN, the over-roof pool's order)
  // the on-screen guide leads only the very first objective (g.flags.guide unset). Once that is reached (guide 1) it shows
  // by V one last time and flies into the minimap (guide 2), whose gold star leads from then on
  if (near && tgt && !g.flags.guide) g.flags.guide = 1;
  const a = ui.objArrow, gd = g.flags.guide || 0;
  if (!tgt || near || gd >= 2 || guideFlying) { hideA(a); return; }
  R.camera.updateMatrixWorld();
  projV.set(tgt.x, (p.pos.y) + 1.2, tgt.z);
  // behind = behind the camera itself. (projV.z > 1 also flags goals past the far plane, which flipped the pointer of a far
  // goal, such as after a respawn, to point straight down)
  const behind = projT.copy(projV).applyMatrix4(R.camera.matrixWorldInverse).z > 0;
  projV.project(R.camera);
  let x = projV.x, y = projV.y;
  if (behind) { x = -x; y = -y; }
  const W = innerWidth, H = innerHeight;
  if (gd === 1) {
    if (ui.mapOpen) { hideA(a); return; }
    const v = projT.set(p.pos.x, p.pos.y + 1.2, p.pos.z).project(R.camera), vx = (v.x * .5 + .5) * W, vy = (-v.y * .5 + .5) * H;
    const k = behind ? 1e3 : 1, ang = Math.atan2((-y * k * .5 + .5) * H - vy, (x * k * .5 + .5) * W - vx);
    const sx = THREE.MathUtils.clamp(vx + Math.cos(ang) * 110, 70, W - 70), sy = THREE.MathUtils.clamp(vy + Math.sin(ang) * 110, 90, H - 130);
    g.flags.guide = 2; guideFlying = true; hideA(a);
    ui.guideFly(sx, sy, ang).then(() => { guideFlying = false; ui.toast(t(GUIDE_TOAST), 6500); });
    return;
  }
  if (!behind && Math.abs(x) < .9 && (y > 0 ? y < .86 : y > -.62)) { hideA(a); return; }
  // pinned to the screen edge, and kept above the skill bar
  const m = Math.max(Math.abs(x) / .86, Math.abs(y) / (y > 0 ? .68 : .58)); x /= m; y /= m;
  a.style.left = (x * .5 + .5) * W + 'px'; a.style.top = (-y * .5 + .5) * H + 'px';
  a.style.setProperty('--a', Math.atan2(-y * H, x * W).toFixed(3) + 'rad');
  const dl = dist > 30 ? t(L(`${Math.round(dist)} מ'`, `${Math.round(dist)}m`)) : '';
  if (a.lastChild.textContent !== dl) a.lastChild.textContent = dl;
  if (a.classList.contains('hidden')) a.classList.remove('hidden');
}
let guideFlying = false;
const hideA = (a) => { if (!a.classList.contains('hidden')) a.classList.add('hidden'); }; // perf164: written only when it changes (every write restyled the page)
const projT = new THREE.Vector3();
const GUIDE_TOAST = L('מעכשיו <b>כוכב הזהב במפה הקטנה</b> מראה את הדרך. כשהיעד רחוק, הכוכב מחכה על שפת המפה ומצביע אליו.',
  'From now on <b>the gold star on the minimap</b> shows the way. When the goal is far off, it waits on the rim, pointing toward it.');
g.guideTarget = () => objectiveTarget();

// ---------------- how to play ----------------
let howOpen = null;
function showHowTo() {
  return new Promise((res) => {
    const list = input.touch ? TX.howTouch : TX.howDesk;
    const items = list.map(([k, d]) => `<li><b>${t(typeof k === 'function' ? k() : k)}</b><span>${t(d)}</span></li>`).join(''); // desktop keys are read from the bindings (i18n.js howDesk)
    // nopause: no pause of its own. It opens from the settings: in the campaign those already hold the game still (g.paused stays
    // set while it shows), online nothing does
    const o = ui.overlay('howto', `<h2>${t(UI.howTitle)}</h2><ul>${items}</ul><p class="help">${t(TX.howObj)}</p><button class="slab" data-a="go">${t(UI.howGo)}</button>`);
    const go = () => {
      if (!howOpen) return; howOpen = null;
      audio.sfxPlay('ui'); ui.closeOverlay('howto'); clock.getDelta(); clearEdges(); save({ howSeen: true }); res();
    };
    howOpen = go;
    o.querySelector('[data-a=go]').onclick = go;
    setTimeout(() => o.querySelector('button').focus(), 30);
  });
}

// v31 T4 (Roy 23.10: "when you get the first skill (when you buy it) you should get an explanation of the skill system, how the
// tree works etc."): once, the first time a skill is learnt (bought from a teacher, a quest's reward or a story gift; never the
// quiet ones a save restores), a card in the how-to-play style: the tree and its four branches, the path between skills, the
// level, the teachers, the keys and the ultimate, mana. It waits for the shop / dialogue / scene to finish (g.waiters only run in
// open play) and is kept in the save (skillHowSeen), so it never comes back; ?nohow=1 (the dev and test starts) skips it like
// the how-to card.
const SKILL_HOW = {
  title: L('הכישורים: איך זה עובד', 'Skills: how they work'),
  intro: L('למדת את הכישור הראשון שלך, VAL! ככה עובדים הכישורים:', 'You just learnt your first skill, VAL! This is how skills work:'),
  rows: () => [
    [input.touch ? L('תיק ← כישורים', 'Bag → Skills') : L(`${actionKeys(['skills'])}`, `${actionKeys(['skills'])}`), L('עץ הכישורים: ארבעה ענפים, לחימה פיזית, תנועה, נזק אזורי ומתנות האלים.', 'The skill tree: four branches, Physical Combat, Mobility, Area Damage and Divine Gifts.')],
    [L('דרך', 'Path'), L('כל ענף יוצא מכישור ראשון. קו מחבר כל כישור לזה שלפניו: קודם לומדים את מה שלפניו.', 'Each branch grows from a first skill. A line joins every skill to the one before it: learn that one first.')],
    [L('רמה', 'Level'), L('לכל כישור יש רמה. עד שתגיעי אליה הוא נשאר נעול, גם כשהדרך אליו פתוחה.', 'Every skill has a level. Until you reach it the skill stays locked, even with its path open.')],
    [L('מורה', 'Teacher'), L('לומדים כישור אצל מורה: כוהן במקדש, משימה או הסיפור. העץ אומר לך איפה.', 'You learn each skill from a teacher: a temple priest, a quest or the story. The tree tells you where.')],
    [input.touch ? L('קשת הכישורים', 'Skill arc') : L(actionKeys(regSkillActions()), actionKeys(regSkillActions())), L('הכישורים שלמדת יושבים על המקשים. בעץ: בחרי כישור ובחרי לו מקש.', 'Your learnt skills sit on these keys. In the tree: pick a skill and choose its key.')],
    [input.touch ? L('כוח עליון', 'Ultimate') : L(actionKeys(['skill3']), actionKeys(['skill3'])), L('הכוח העליון: כישור אחד חזק במיוחד בסוף ענף.', 'The ultimate: one especially strong skill at the end of a branch.')],
    [L('מאנה', 'Mana'), L('כל כישור עולה מאנה (הפס הכחול) ונטען אחרי כל שימוש.', 'Every skill costs mana (the blue bar) and recharges after each use.')],
  ],
  help: L('העץ תמיד מראה מה למדת, מה מוכן ללמידה ומה עוד נעול.', "The tree always shows what you've learnt, what is ready to learn and what is still locked."),
};
function showSkillHow() {
  return new Promise((res) => {
    const items = SKILL_HOW.rows().map(([k, d]) => `<li><b>${t(k)}</b><span>${t(d)}</span></li>`).join('');
    // (nopause: a window like the others now, the game runs on under it)
    const o = ui.overlay('skillhow', `<h2>${t(SKILL_HOW.title)}</h2><p class="lead">${t(SKILL_HOW.intro)}</p><ul>${items}</ul><p class="help">${t(SKILL_HOW.help)}</p><button class="slab" data-a="go">${t(UI.tipGot)}</button>`);
    o.querySelector('.frame').setAttribute('aria-labelledby', 'skillhowttl'); o.querySelector('h2').id = 'skillhowttl';
    let done = false;
    const go = () => { if (done) return; done = true; howOpen = null; audio.sfxPlay('ui'); ui.closeOverlay('skillhow'); clock.getDelta(); clearEdges(); res(); };
    howOpen = go; // (Enter closes it too, as the how-to card)
    o.querySelector('[data-a=go]').onclick = go;
    setTimeout(() => o.querySelector('button').focus(), 30);
  });
}
g.showSkillHow = showSkillHow; // (tests)
function skillHowSoon() {
  if (g.skillHowShown) return;
  g.skillHowShown = true; save({ skillHowSeen: true });
  S.until(() => g.state === 'play' && !g.cutscene && !document.querySelector('#ui .overlay')).then(() => S.wait(.9)).then(() => (g.state === 'play' && !g.cutscene ? showSkillHow() : null));
}

const HOW_HINT = {
  desk: () => { const k = ['Esc', ...actionKeys(['pause']).split(' ').filter((x) => x !== '—' && x !== 'Esc')].join(' / '); return isOnline() ? L(`<b>איך משחקים</b>: המקשים וההסברים מחכים בהגדרות (${k}).`, `<b>How to play</b>: the keys and controls wait in the settings (${k}).`) : L(`<b>איך משחקים</b>: המקשים וההסברים מחכים בתפריט ההפסקה (${k}).`, `<b>How to play</b>: the keys and controls wait in the pause menu (${k}).`); },
  touch: isOnline() ? L('<b>איך משחקים</b>: כל הכפתורים מוסברים בהגדרות (הכפתור למעלה).', '<b>How to play</b>: every button is explained in the settings (the button at the top).') // nopause: online the settings don't pause
    : L('<b>איך משחקים</b>: כל הכפתורים מוסברים בתפריט ההפסקה (כפתור ההפסקה למעלה).', '<b>How to play</b>: every button is explained in the pause menu (the pause button at the top).'),
};

// ---------------- script API (the story and quests use this) ----------------
const S = {
  wait: (sec) => new Promise((res) => g.waiters.push({ t: sec, res })),
  until: (fn) => new Promise((res) => g.waiters.push({ fn, res })),
  say: async (who, line) => { const prev = g.cutscene; g.cutscene = true; await ui.say(who, line); g.cutscene = prev; },
  talk: async (lines) => { const prev = g.cutscene; g.cutscene = true; for (const [w, l] of lines) await ui.say(w, l); g.cutscene = prev; },
  choose: async (who, line, opts) => { const prev = g.cutscene; g.cutscene = true; const r = await ui.choose(who, line, opts); g.cutscene = prev; return r; },
  narrate: async (lines, o) => { g.cutscene = true; await ui.narrate(lines, o); },
  card: (a, b) => ui.card(a, b),
  objective: (txt) => ui.objective(txt),
  toast: (html, ms) => ui.toast(t(html), ms),
  // round 33 (Roy): How to play no longer opens by itself after the first talk; it waits in the pause menu, and a first-time
  // explanation (ui.tip, once ever) says where
  howTo: async () => { if (g.howShown) return; g.howShown = true; save({ howSeen: true }); ui.tip('howto', input.touch ? HOW_HINT.touch : HOW_HINT.desk()); },
  near: (pos, r = 2.5) => g.player && Math.hypot(g.player.pos.x - pos.x, g.player.pos.z - pos.z) < r,
  reach: async (pos, r = 2.5) => { g.markTarget = pos; await S.until(() => S.near(pos, r) && !g.player.dead); g.markTarget = null; g.flags.guide ||= 1; },
  goTo: async (pos, cond) => { g.markTarget = pos; await S.until(cond); g.markTarget = null; g.flags.guide ||= 1; },
  // o: more fields for the spot, e.g. { sign: 'dot' }: a chore (the washing line), not a person or an errand, wears the
  // still gold diamond instead of the '!' (v31, Roy)
  interact: (pos, label, r = 2.4, h, kind, o) => new Promise((res) => {
    const it = g.addInteract({ ...o, pos, label, r, h, kind: kind || 'story', onUse: () => { g.removeInteract(it); res(); } });
  }),
  // a fight that retries from a checkpoint if V falls, and never holds the story up (flow.js); `this` is the story's
  // view of this API (chapter 3 wraps it)
  fight(spawns, opts = {}) { return storyFight(g, this, spawns, opts); },
  speaker: (name, rig, animate) => { g.speakers[name] = rig; if (animate) g.extraRigs.push({ rig, anim: { moving: false } }); },
  ally: (rig, x, z) => { const a = new Ally(g, rig, x, z); g.allies.push(a); return a; },
  npc: (name, rig, pos, facing = 0) => {
    rig.root.position.set(pos.x, g.world.ground(pos.x, pos.z), pos.z); rig.root.rotation.y = facing; g.scene.add(rig.root);
    const n = { rig, pos: rig.root.position, facing, anim: { moving: false }, name };
    g.npcs[name] = n; g.speakers[name] = rig; return n;
  },
  removeNpc: (name) => { const n = g.npcs[name]; if (!n) return; n.rig.root.removeFromParent(); delete g.npcs[name]; delete g.speakers[name]; },
  walk: (who, to, speed = 4) => new Promise((res) => {
    const a = who; const target = new THREE.Vector3(to.x, 0, to.z);
    const u = { fn: (dt) => {
      const d = Math.hypot(target.x - a.pos.x, target.z - a.pos.z);
      if (d < .15) { if (a.anim) a.anim.moving = false; res(); return false; }
      const ang = Math.atan2(target.x - a.pos.x, target.z - a.pos.z);
      const st = Math.min(d, speed * dt); a.pos.x += Math.sin(ang) * st; a.pos.z += Math.cos(ang) * st;
      a.pos.y = g.world.ground(a.pos.x, a.pos.z) + (a.yOff || 0);
      if (a.rig) a.rig.root.rotation.y = ang; a.facing = ang; if (a.anim) { a.anim.moving = true; a.anim.speed = speed / 5; }
      return true;
    } };
    a.walkTarget = true; g.updaters.push(u);
  }).then(() => { who.walkTarget = false; }),
  face: (who, target) => { const ang = Math.atan2(target.x - who.pos.x, target.z - who.pos.z); who.facing = ang; if (who.rig) who.rig.root.rotation.y = ang; },
  // round 30 (Roy): a new shot sets off gently: its pull (k) builds up over 0.7 s from nothing (main.js camera, g.cam.kT),
  // so a move eases in as well as out. Only a real change of shot restarts it, not a scene steering its shot every frame
  camTo: (pos, look, k = 2) => {
    if (k >= 20) g.cam.kT = -9; // (a pull this hard means "there now", under a fade: no build-up)
    else if (g.cam.mode !== 'manual' || g.cam.tPos.distanceTo(pos) > 1.5 || g.cam.tLook.distanceTo(look) > 3) g.cam.kT = g.time;
    g.cam.mode = 'manual'; g.cam.locked = false; g.cam.tPos.copy(pos); g.cam.tLook.copy(look); g.cam.k = k;
  },
  camFollow: (k = 4) => { if (g.cam.mode !== 'follow' || g.cam.locked) g.cam.kT = g.time; g.cam.mode = 'follow'; g.cam.locked = false; g.cam.k = k; },
  ground: (x, z) => g.world.ground(x, z),
  fade,
  flash: (v, c) => g.flash(v, c),
  shake: (s) => g.shake(s),
  every: (fn) => g.updaters.push({ fn }),
  music: (n) => { g.musicAuto = !n; if (n) audio.play(n); else audio.play(null); },
  sfx: (n, o) => audio.sfxPlay(n, o), // o: { vol, delay, pan }, e.g. a far-off boom
  setCutscene: (v) => { g.cutscene = v; },
  fx: (pos, n, o) => g.fx.spawn(pos, n, o),
  get g() { return g; },
  V3: (x, y, z) => new THREE.Vector3(x, y, z),
  THREE,
  isTouch: () => input.touch,
  give: (id, n) => give(id, n),
  learn: (id) => g.learnSkill(id),
  exp: (n) => giveExp(n, g.player.pos),
};
g.S = S;
ui.attachGame(g); // round 33: the preview window draws her rig, the skills window reads her weapon and state
if (isOnline()) installOnlineStats(g, { client: online, ui }); // BETA ONLINE Phase E: g.onlineStats, g.statsWin, g.statDamage (never in the campaign)
if (isOnline()) installOnlineProgress(g, { client: online }); // BETA ONLINE Phase E: g.onlineProgress, rpc/report_progress (never in the campaign)
if (isOnline()) { installJobs(g, { ui }); installJobsUi(g, { ui }); installJobArms(g, { ui }); installJobT1(g, { ui }); installMage(g, { ui }); installJobRogue(g, { ui }); } // BETA ONLINE JOBS: g.jobs (jobs.js), its buttons and windows (jobsui.js), the jobs' weapons (jobarms.js); never in the campaign
if (!isOnline() && LAB_ON) installJobArms(g, { ui }); // Roy 11.11: the SFX lab (?sfxlab=1) shows the bow, dagger and staff in the campaign; never otherwise
if (isOnline()) installJobArcher(g, { ui }); // BETA ONLINE JOBS phase 7: the archer's tiers 2-5 (js/online/jobs/archer.js; after jobt1.js); never in the campaign
if (isOnline()) installKneelShot(g, { ui }); else g.chargeGate = () => false; // Roy 06.12 (campaign: "there's no heavy attack, like ONLINE"): a held press winds up nothing, it strikes on, blow after blow (entities.js canCharge); the right button / LT is the guard as before. charge65: g.chargeGate (only the archer's Kneeling Shot charges online), Atalanta's lesson q_kneel_shot (js/online/kneelshot.js; after the archer's basicHit hooks)
if (isOnline()) { installJobWarrior(g, { ui }); installWarriorQuests(g, { ui }); } if (isOnline()) import('./online/jobs/masterboss.js').then((m) => m.installMasterBoss(g, { ui })).catch((e) => console.warn('masterboss', e)); // Roy 06.11: the duel with the master at the end of the road to job 4 (online only) // BETA ONLINE JOBS phase 7 (warrior): its skills of tiers 2-5 (jobs/warrior.js), quests, trials and shops (jobs/warrior_quests.js); never in the campaign
if (isOnline()) { installJobMobility(g); installMobilityQuest(g, { ui }); installQuestSkills(g); } // BETA ONLINE JOBS (Roy 30.10: "every job its own MOBILITY skill, a skill of job 2"): js/online/jobs/mobility.js, after the four jobs; the only way to them is the Herald's Road (jobs/mobility_quest.js, a 4-stage quest; questskills.js grants a quest's skill)
if (isOnline()) installLessons(g, { ui }); // BETA ONLINE JOBS, the skill economy phase 1 (Roy 30.10): the 16 lessons of job 2 and g.skillEcon (js/online/lessons.js; skillecon.js the table)
if (isOnline()) installSynergy(g, { ui }); // BETA ONLINE JOBS phase 8 (spec 12): shared statuses, reactions, Break, caps (js/online/synergy.js; after every job module it hooks); never in the campaign
if (isOnline()) installStaff(g, { ui, client: online }); // BETA ONLINE, STAFF (Roy 31.10): GM / admin roles, the codes online, every job's clothes, the Seraph set (js/online/staff.js; after the jobs' Hero hooks)
if (isOnline() && skillsV4On()) import('./skillsv4/online.js').then((m) => m.installSkillsV4(g, { ui })).catch((e) => console.warn('skillsv4', e)); // SKILLS V4 batch 0 (Roy 15.11): the new skill system, online only, ON (Roy 16.11; ?skillsv4=0 off for one page: flags.js) (js/skillsv4/online.js)
const weapons200Ready = isOnline() && weapons200On() ? import('./weapons200/online.js').then((m) => m.installWeapons200(g, { ui })).catch((e) => console.warn('weapons200', e)) : null; /* (Roy 25.11: startOnline waits for it, so a hero is never read before its weapons are known) */ // WEAPONS 200 phase 1 (Roy 16.11): the 200-item catalog's foundation, online only, ON (Roy 16.11; ?weapons200=0 off for one page: flags.js) (js/weapons200/online.js)

// ---------------- HUD sync ----------------
let skKey = '', skAt = 0;
// what the skill bar shows that changes from frame to frame (cooldowns, mana against each cost, a waiting recast, the hands)
// Roy 03.12 (campsta.js): the campaign pays its skills in stamina (the ST bar), online in mana
const affordable = (s) => (g.campSta ? g.player.st >= s.mana : g.hero.mp >= s.mana);
function skillsKey(H) {
  let k = (H.W?.style || '') + '|' + H.weapon + '|' + (H.gear?.shield || '') + '|' + H.level;
  const rc = g.skillFx?.recasts;
  for (const id of H.slots) { const s = id && SKILLS[id]; if (!s) { k += ',-'; continue; } const cd = H.cds[id] || 0; k += ',' + id + ':' + (cd > 0 ? Math.ceil(cd / cdRing(s) * 1000) : 0) + (levelLocked(s, H.level) ? 'L' : '') + (affordable(s) ? 'm' : '') + (rc?.[id]?.ready ? 'r' : ''); }
  return k;
}
// invuse (Roy 03.12, "the HUD must not make any unnecessary reaction"): the stats key is four numbers, not a joined string, and the quick
// slots and the two potion keys (their data is built with spreads / maps / filters: bestPotion, bar.view) are made again at most every
// 100 ms (10 Hz, PERFORMANCE_RULES rule 4) or at once when something asks (force: a drink, a drop, a key change, an icon arriving)
let hudHp = NaN, hudMp = NaN, hudExp = NaN, hudLv = NaN, hudQAt = -1e9;
function syncHud(force) {
  const H = g.hero, p = g.player; if (!H || !p) return;
  const hp = Math.ceil(H.hp), mp = Math.floor(H.mp);
  if (force || hp !== hudHp || mp !== hudMp || H.exp !== hudExp || H.level !== hudLv) { hudHp = hp; hudMp = mp; hudExp = H.exp; hudLv = H.level; ui.setStats({ hp: H.hp, maxHp: H.maxHp, mp: H.mp, maxMp: H.maxMp, exp: H.exp, expNext: H.expNext, level: H.level }); }
  const now = performance.now();
  if (force || now - hudQAt >= 100) {
    hudQAt = now;
    ui.setQuick?.(g.bar ? g.bar.view() : []); // Roy 09.11: the bar's quick slots (quickbar.js)
    { const hi = keyPotion('hp'), mi = g.campSta ? null : keyPotion('mp'); ui.setPotions({ hp: hi ? H.count(hi) : 0, mp: mi ? H.count(mi) : 0, hpId: hi, mpId: mi }); } // the slot shows the draught its key will drink and how many of it
  }
  // perf (Roy 2.11): the bar's data is made again only when that changes, and twice a second for the rest (key labels, icons)
  const sk = skillsKey(H);
  if (force || sk !== skKey || now - skAt > 500) { skKey = sk; skAt = now; ui.setSkills(H.slots.map((id, i) => {
    const th = g.divine?.thingAt(i); if (th) return thingEntry(th, i); // (Roy 06.12, campaign: an item or an action on the bar's cell)
    if (!id) return null; const s = SKILLS[id]; if (!s) return null; const cd = H.cds[id] || 0;
    const lockLv = levelLocked(s, H.level) ? s.lockLvl : 0; // Roy 05.11: owned under the level it opens at now (skillrules.js): grey until then
    const blocked = !meetsNeeds(s, H.W.style, H) || !!lockLv; // round 23: a shield skill needs a worn shield
    const rc = !!g.skillFx?.recasts?.[id]?.ready; // round 31: a double cast's second cast is waiting (free)
    // (Roy 05.11: a skill with no cooldown shows the short wait of its own animation as its ring; cdTotal 0 hides the tooltip's cooldown line)
    return { key: actionKey('skill' + i, true), id, name: s.name, icon: skillIconOf(id), color: s.color, cd: cd > 0 && !rc ? Math.min(1, cd / cdRing(s)) : 0, ready: rc || (cd <= 0 && affordable(s) && !blocked), mana: s.mana, noMana: !rc && !affordable(s), recast: rc, needs: s.needs, wrongWeapon: blocked, lockLvl: lockLv, desc: s.desc, cdTotal: s.cd, cdRing: cdRing(s), power: s.power, ult: !!s.ult };
  }), barSlots(true), g.divine ? g.divine.CELL_PLACE.slice(10) : undefined); }
  if (ui.weaponStyle !== H.W.style) ui.setWeaponStyle?.(H.W.style);
  if (p) { g.campSta && campStaTick(g); ui.setStamina?.(p.st / p.stMax, p.tired, g.campSta ? p.st : undefined, p.stMax); }
}
g.syncHud = syncHud;
// round 30 (Roy: "the skill bar shows all bound skills"): the places on the bar, in order: every place on a key (a skill, or one of
// the first six still empty), regular ones by place, the ultimate's last (only once she has one). A skill with no key waits in the satchel and the key tray.
// ulthide (Roy 19.11: "until there is a ULT skill there is no point showing it on the HUD"): she has an ultimate when one sits on
// place 3 (rpg.js Hero.setUlt, online jobs.js / skillsv4 put it there) and the skill table knows it
function hasUlt(H) { const id = H?.slots?.[3]; return !!(id && SKILLS[id]); }
function barSlots(hud = false) { // hud: for the HUD's own bar (syncHud); the skills window's strip and the keys window's bar keep the ULT place
  if (g.divine) return hud ? g.divine.CELL_PLACE.slice(0, 10) : g.divine.CELL_PLACE.slice(); // Roy 06.12 (campaign): the bar's 20 cells, the HUD's row first (js/divine/runtime.js)
  const H = g.hero, out = [];
  const n = Math.max(H.slots.length, 6);
  for (let i = 0; i < n; i++) if (i !== 3 && keys.keyOf('skill' + i) && (H.slots[i] || i < 6)) out.push(i);
  if (keys.keyOf('skill3') && (!hud || hasUlt(H))) out.push(3); // ulthide (Roy 19.11): no ULT square until she has an ultimate; F stays its key
  return out;
}
// the skill on a place, cast (the bar's own button, a key, the touch arc). Round 30: a skill marked anyState (the mount's call, which
// the MOUNTS work adds) is cast from the saddle, the water or the boat too; castSkill and its own cast decide what it does there.
function castFromSlot(i) { const th = g.divine?.thingAt(i); if (th) { useThing(th); return; } castSkillId(g.hero?.slots[i]); }
// Roy 06.12, later (CAMPAIGN ONLY): the bar's cells hold items and actions too (js/divine/state.js): 'i:<item>' is used as the satchel's
// Use does, 'a:potion0' / 'a:potion1' drink as the potion keys do (the draught the key chooses), any other 'a:<action>' is pressed once
function useThing(v) {
  if (g.state !== 'play' || g.cutscene || g.paused) return false;
  const id = v.slice(2);
  if (v[0] === 'i') return useBarItem(id);
  if (id === 'potion0' || id === 'potion1') { usePotion(id === 'potion1' ? 'mp' : 'hp'); return true; }
  return pulseAct(id);
}
// what a cell holding an item / an action shows (the skill tile's look: its icon, key and how many she carries)
function thingEntry(v, i) {
  const H = g.hero, id = v.slice(2), key = actionKey('skill' + i, true);
  if (v[0] === 'i' || id === 'potion0' || id === 'potion1') {
    const pid = v[0] === 'i' ? id : keyPotion(id === 'potion1' ? 'mp' : 'hp') || (id === 'potion1' ? 'potion_mp' : 'potion_hp'), it = ITEMS[pid], n = H.count(pid);
    const pot = parsePotion(pid); // (a draught: the potion slot's own picture, drawn at once; another item: its rendered icon)
    return { key, id: v, name: it?.name || { en: pid }, icon: pot ? null : itemIconUrl(pid), iconVar: pot ? `var(--pi-${potionIconName(pid)})` : null, pi: pot ? potionIconName(pid) : null, color: it?.color || '#d29a3a', cd: 0, ready: n > 0, noMana: n <= 0, count: n, thing: true, desc: it?.desc };
  }
  const A = ACTION[id];
  return { key, id: v, name: A?.name || { en: id }, iconVar: A?.pi ? `var(--pi-${A.pi})` : 'none', pi: A?.pi || null, short: A?.short, color: '#d29a3a', cd: 0, ready: true, thing: true };
}
// round 33: one cast for a skill, wherever it is asked from (the bar, a key, the touch arc, a double-click in the skills window)
function castSkillId(id) {
  const H = g.hero, p = g.player, s = id && SKILLS[id];
  if (!s || !p || !H.skills.includes(id)) return false;
  if (p.ladder) return false; // ladder176: nothing is cast on a ladder or while resting (climb.js)
  if (g.jobs?.skillLock?.(id)) { ui.toast(g.jobs.lockText(id), 2600); audio.sfxPlay('ui'); return false; } // BETA ONLINE JOBS (spec 7.3): another job's skill, a higher tier, the other path, another job's weapon
  if (s.switchMain) { g.jobs?.switchMain?.(); return true; } // BETA ONLINE JOBS: the Switch Main skill (online/jobswitch.js): a jump, a spin and the other job; its own refusals toast
  if (id === MOUNT_SKILL || s.mount) { g.vehicles.callMount(); return true; } // Call mount (mounts.js): riding, swimming and in town too (vehicles.js)
  if (g.townPeace && !s.peaceOk) { peaceHint(); return false; }
  if (!s.anyState && (p.mounted || p.swimming || p.rig.unarmed)) return false;
  p.drag?.letGo?.(); return castSkill(g, id) !== false;
}
g.castFromSlot = castFromSlot;
g.castSkillId = castSkillId;
// Ctrl is the speed key now, and the browser keeps Ctrl+W for itself: save, and ask before the tab closes mid-game
window.addEventListener('beforeunload', (e) => { if (g.state !== 'play' || g.leaving) return; try { g.autosave?.(); } catch {} if (/Electron/.test(navigator.userAgent)) return; e.preventDefault(); e.returnValue = ''; }); // (the desktop app would just refuse to close: it only saves)
g.onNoStamina = () => { ui.staminaFlash?.(); };
const skillIcons = {};
for (const id of Object.keys(SKILLS)) iconFor(id).then((u) => { skillIcons[id] = u; }).catch(() => {});
// hotfix (Roy 19.11, "no skill icons"): a skill registered after this file loaded (SKILLS V4 online, skillsv4/registry.js) was
// never asked for its icon, so the bar showed empty tiles; ask once, on first sight, and redraw when it is ready
const skillIconAsked = new Set();
function skillIconOf(id) {
  if (id && !(id in skillIcons) && SKILLS[id] && !skillIconAsked.has(id)) { skillIconAsked.add(id); iconFor(id).then((u) => { skillIcons[id] = u; syncHud(true); redrawKeyboard(); }).catch(() => {}); }
  return skillIcons[id];
}

// ---------------- player death ----------------
g.onPlayerDeath = async () => {
  const note = g.deathNote; g.deathNote = null; // round 23: what killed her, when it says so (sea.js: a shark, a whale)
  if (g.deathHook) { const h = g.deathHook; g.deathHook = null; h(); return; } // a death the story has plans for
  g.cutscene = true;
  g.deathFx?.start(); // v31b (Roy): her grave rises where she fell and her ghost over it, waiting, until the card's button
  // round 30 (Roy): a fall costs 30% of this level's EXP (of what the level asks for), never below its start: no level is lost
  const H0 = g.hero, lost = H0.expNext > 0 ? Math.min(H0.exp, Math.round(H0.expNext * .3)) : 0;
  if (lost > 0) { H0.exp -= lost; syncHud(true); autosave(); }
  await sleep(1150); // (long enough to see her fall, the grave come up and her ghost start to rise before the card; Roy 26.10: quick. Was 1.5 s)
  audio.play('fate');
  const lostTxt = lost > 0 ? `<p class="exp-lost">${t(L(`איבדת ${lost} נקודות ניסיון.`, `You lost ${lost} EXP.`))}</p>` : '';
  const o = ui.overlay('gameover', `<h2>${t(UI.fell)}</h2><p>${note ? t(note) + ' ' : ''}${t(g.storyFight ? TX.fellFight : TX.fellSub)}</p>${lostTxt}<button class="slab" data-a="retry">${t(TX.rise)}</button>`);
  o.querySelector('[data-a=retry]').onclick = async () => {
    audio.sfxPlay('ui'); ui.closeOverlay('gameover');
    await fade(1, .5);
    g.deathFx?.stop(); // (under the black: the ghost, the grave and the camera's hold go; her body is back)
    const p = g.player, H = g.hero;
    H.hp = H.maxHp; H.mp = H.maxMp; p.dead = false; p.inv = 2; if (g.campSta) p.st = p.stMax;
    if (!g.storyFight) {
      for (const e of g.enemies) if (!e.story && !g.world.realm?.keepFoes) e.dispose(); // (a party dungeon keeps its monsters: the others still fight them, online/dungeons/realm.js)
      g.enemies = g.enemies.filter((e) => !e.dead);
      const c = g.world.realm ? g.realmCheckpoint || g.world.realm.points.shore : g.confine?.haven?.() || g.startIsle?.haven?.(p.pos) || g.masterHaven?.(p.pos) || nearestHaven(p.pos); // (a fall in the tutorial wakes her inside its bounds)
      await teleport(c.x, c.z);
      if (!g.world.realm) { g.world.resolve?.(p.pos, p.radius || .4); p.snapGround(); snapCam(); autosave(); } // (out of any house wall at the town's heart)
    }
    if (g.storyFight || g.world.realm) snapCam(); // (no teleport snapped it: from the grave back onto her)
    g.respawned = true; g.cutscene = false; g.musicAuto = true;
    syncHud(true); fade(0, .8);
  };
  o.querySelector('button').focus();
};
// round 23 (Roy): a fall wakes her in the nearest town (any settlement, her home too), or at the story's own checkpoint
// when that is nearer (a long talk shouldn't send her back down the road)
const HAVENS = new Set(['home', 'city', 'town', 'village']);
function nearestHaven(at) {
  let best = g.checkpoint || T.PLACES.elaia, bd = g.checkpoint ? Math.hypot(best.x - at.x, best.z - at.z) : Infinity;
  for (const pl of Object.values(T.PLACES)) if (HAVENS.has(pl.kind)) { const d = Math.hypot(pl.x - at.x, pl.z - at.z); if (d < bd) { bd = d; best = pl; } }
  return best;
}
g.onPlayerHurt = () => { g.fightAt = g.time; syncHud(); };

// ---------------- in a fight, in town, and the left-Ctrl speed-up ----------------
// g.inCombat: a monster within 18 m is after V (hunting, winding up, striking, shooting, charging), a story fight is on,
// or she struck or took a blow in the last 4 s. Running costs stamina only then (entities.js), the left-Ctrl speed-up waits it
// out, and anything else may read it. g.townPeace: she is inside a town's walls (or a temple) with nothing after her:
// her weapons stay slung and there are no blows and no skills (Roy). g.timeK: how fast the game runs (left Ctrl: x1.5 out of a fight).
const COMBAT_R = 18, COMBAT_HOLD = 4, FAST_K = 1.5, CALM_STATES = new Set(['idle', 'return', 'spawn', 'patrol', 'lurk']);
// round 30: g.inCombat() is a function now (was a flag), and g.hasAttacked says whether she has struck a monster in this
// fight (set in hitEnemy, cleared when the fight is over). Fast travel waits for the fight to end; the mounts read both
// (a mount may still be called while she has only been chased, never once she has struck; one she sits on stays)
let combatNow = false;
g.inCombat = () => combatNow; g.hasAttacked = false; g.townPeace = false; g.timeK = 1;
// Roy 14.11: "from walking to running, it should not stop near monsters, only if it really entered combat: as long as it was not
// hit, or the player decided to attack, it can run". g.engaged(): she took a blow or struck one (g.fightAt) and the fight that
// followed is still on (combatNow); a monster merely hunting her nearby is not enough. Only her auto-run reads it (entities.js).
let engagedNow = false;
g.engaged = () => engagedNow;
function combatTick(rdt) {
  const p = g.player; if (!p || g.state !== 'play') return;
  let hunted = false;
  for (const e of g.enemies) {
    if (e.dead || e.frozen || CALM_STATES.has(e.state)) continue;
    if (Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < (e.boss ? 45 : COMBAT_R)) { hunted = true; break; }
  }
  combatNow = !p.dead && (hunted || !!g.storyFight || g.time - (g.fightAt ?? -99) < COMBAT_HOLD);
  engagedNow = combatNow && (engagedNow || g.time - (g.fightAt ?? -99) < COMBAT_HOLD);
  if (!combatNow) g.hasAttacked = false;
  const W = g.world, inTown = W.realm ? W.realm.kind === 'temple' : !!g.townAt?.(p.pos.x, p.pos.z);
  g.townPeace = inTown && !hunted && !g.storyFight;
  const want = g.fast && !combatNow && !isOnline() ? FAST_K : 1; // (never online: one shared world, Roy 31.10)
  g.timeK += (want - g.timeK) * Math.min(1, rdt * 6); if (Math.abs(want - g.timeK) < .01) g.timeK = want; // eases in and out over a moment
  ui.setFast?.(g.fast ? (want > 1 ? 'on' : 'held') : null);
}
function toggleFast() {
  if (isOnline()) { g.fast = false; return; } // game speed x1.5 is the campaign's only (Roy 31.10)
  g.fast = !g.fast; audio.sfxPlay('ui');
  ui.toast(t(g.fast ? L('מהירות x1.5 (לא בזמן קרב). לחצי על Ctrl השמאלי כדי לכבות.', 'Speed x1.5 (never during a fight). Left Ctrl to turn it off.') : L('מהירות רגילה', 'Normal speed')), 2600);
}
let peaceT = 0; // the "no fighting in town" note, now and then
// the talk spot of the person under the mouse (hover.js), when it is live and she is within its reach (null otherwise)
function hoverTalk(p) {
  const n = hover.state === 'npc' ? hover.who : null; if (!n?.pos) return null;
  const it = n.interact || n.it || g.interactables.find((q) => q.pos === n.pos) || null;
  if (!it || it.hidden || (it.cond && !it.cond())) return null;
  return Math.hypot(p.pos.x - it.pos.x, p.pos.z - it.pos.z) < it.r ? it : null;
}
function peaceHint() { if (g.time < peaceT) return; peaceT = g.time + 8; ui.toast(t(L('בעיר, הנשק נשאר על הגב.', 'In town, your weapons stay on your back.')), 2600); }

// ---------------- teleport / fast travel ----------------
async function teleport(x, z, o = {}) {
  const p = g.player;
  if (p.mounted) g.vehicles.dismount(true);
  if (p.boat) g.vehicles.leaveBoat(true);
  p.pos.set(x, 0, z);
  if (o.realm !== undefined) { /* handled by portals */ }
  g.world.preload(x, z);
  p.snapGround(); snapCam();
  for (const a of g.allies) { a.pos.set(x + 1.5, 0, z + 1); a.snapGround(); }
  g.spawner?.reset();
}
g.teleport = teleport;

// ---------------- saving ----------------
let saveT = 0, mmAt = 0; // (mmAt: when the minimap was last drawn)
function saveRecord() {
  const p = g.player;
  return {
    v: 2, wh: T.HALF, lang: LANG, pos: g.world.realm ? g.realmReturn : [Math.round(p.pos.x * 10) / 10, Math.round(p.pos.z * 10) / 10],
    hour: Math.round(g.world.sky.hour * 100) / 100, hero: g.hero.toJSON(), stage: g.stage, story: g.story?.state(), divine: g.divine?.record?.(), // (Roy 05.12, campaign only: js/divine/state.js; online has none)
    quests: g.quests?.state(), discovered: [...g.discovered], flags: g.flags, vehicles: g.vehicles?.state(),
    fog: g.map?.fogState(), checkpoint: g.checkpoint ? [g.checkpoint.x, g.checkpoint.z] : null,
    // v31b: the key bindings, music and sound are the player's, for every slot (save.js PLAYER_FIELDS, saved when they change);
    // the slot keeps its play time and a summary for its card on the home screen (home.js)
    pt: Math.round(g.playTime || 0), sum: slotSummary(),
  };
}
g.onlineRecord = () => (g.hero && g.player?.pos ? saveRecord() : null);
function autosave() {
  if (!g.hero || g.state !== 'play' || g.noSave) return;
  if (g.online) { g.online.save(saveRecord()); g.onlineProgress?.report(); return; } // BETA ONLINE: the character's world (js/online/play.js) and its level, EXP and time played (progress.js) go to the server, never to a slot
  save(saveRecord());
  // and a small picture of the game view for that card (local only), taken after the next frame is drawn
  if (!g.thumbT || performance.now() - g.thumbT > 30000) g.wantThumb = true;
}
function slotSummary() {
  const realm = g.world.realm, pos = realm ? g.realmReturn : [g.player.pos.x, g.player.pos.z];
  return { ch: g.story?.ch || 'prologue', lv: g.hero.level, area: areaOf(pos, realm?.id) };
}
// the picture: the view canvas, right after it was drawn (the drawing buffer is not kept), down to 192x108 JPEG
function takeThumb() {
  g.wantThumb = false; g.thumbT = performance.now();
  const n = activeSlot(); if (!n || g.noSave) return;
  try {
    const c = document.createElement('canvas'); c.width = 192; c.height = 108;
    const src = R.renderer.domElement, sw = src.width, sh = src.height, k = Math.min(sw / 192, sh / 108);
    c.getContext('2d').drawImage(src, (sw - 192 * k) / 2, (sh - 108 * k) / 2, 192 * k, 108 * k, 0, 0, 192, 108);
    saveThumb(n, c.toDataURL('image/jpeg', .72));
  } catch (e) { /* no picture this time */ }
}
g.autosave = autosave;

// ---------------- discovery ----------------
function checkDiscovery() {
  const p = g.player.pos;
  for (const [k, pl] of Object.entries(T.PLACES)) {
    if (g.discovered.has(k) || pl.x == null) continue;
    const r = Math.max(pl.r || 40, 45);
    if (Math.hypot(p.x - pl.x, p.z - pl.z) < r) {
      g.discovered.add(k); ui.discover(pl.name, pl.sub || TX.kindName(pl.kind));
      giveExp(pl.kind === 'landmark' ? 40 + g.hero.level * 4 : 25 + g.hero.level * 3, null);
      g.quests?.onDiscover(k); autosave();
    }
  }
}

// ---------------- main loop ----------------
const clock = new THREE.Clock();
const raycaster = new THREE.Raycaster(); const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const ndc = new THREE.Vector2(); const aimPt = new THREE.Vector3();
const hover = g.hover = createHover(g, canvas, input);
let touchUI = null;
g.mouseAim = (reach) => mouseAim(g, reach);
if (/[?&]movementlab=1\b/.test(location.search)) import('./movementlab.js').then((m) => m.startLab(g)).catch((e) => console.warn('[movementlab]', e)); // developer-only (Movement V2 tuning overlay, docs/movement/TUNING_GUIDE.md); a normal page never loads it
g.assistAim = (reach) => assistAim(g, reach); // (the controller and Keyboard only: skills.js, online/jobarms.js, jobt1.js)
// (g.mouseAim: skills.js castSkill, online/jobarms.js, jobt1.js: null outside Mouse and keyboard, over a window, or with the mouse never moved)
let aimMark = null;
function aimPoint() {
  if (input.touch) return g.nearestEnemy(g.player.pos, 6)?.pos || null;
  // keyboard only and the controller (Roy 05.11: aim assist, not an aimbot; aimassist.js): the right stick's way, else the walk,
  // else her facing, bent a little toward a foe inside a narrow cone that way; never a foe behind or to the side
  if (assistScheme()) { const W = g.hero?.W, am = assistAim(g, W?.ranged ? (W.reach || 8) + 1 : 4.5); return am ? aimPt.set(am.pt.x, am.pt.y, am.pt.z) : null; }
  if (ctlMode() === 'keyboard' || (padOn() && input.padUsed)) return null;
  if (!input.mouseMoved) return null;
  ndc.set(input.mx / innerWidth * 2 - 1, -(input.my / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, R.camera);
  groundPlane.constant = -g.player.pos.y;
  return raycaster.ray.intersectPlane(groundPlane, aimPt) ? aimPt : null;
}
// screen-relative stick/WASD -> world direction for the current camera yaw
function worldMove() {
  const mv = moveVector(), y = g.cam.yawCur;
  return { x: Math.cos(y) * mv.x + Math.sin(y) * mv.y, y: -Math.sin(y) * mv.x + Math.cos(y) * mv.y };
}
g.worldMove = worldMove;

// run173 (Roy 14.11: "if I run with only W and my mouse aims to the right, the character runs straight forward, not up the screen;
// AWSD is the way her legs go rather than a screen direction"): Mouse and keyboard, the cursor on the game (ctl.look), the keys
// walking her (not the stick, not Mouse movement mode's click): the keys are read in her aim's frame, W toward the cursor, S back
// (she backpedals, still facing it), A / D a strafe to her left / right. ctl.rel is the aim's heading (entities.js Player keeps her
// facing it while she moves). The cursor on her figure (aimOnHer; then until the mouse moves AIMREL.move px), or over a window / the
// HUD: the last heading stays (no jitter as it crosses her); before the mouse has aimed at all: as before. Keyboard only, the controller, touch, a mount and a
// boat: no ctl.rel, as before. ?aimrel=0 turns it off (A/B).
// movefeel (Roy 19.11: "AWSD actively go the way they are meant to go, and the mouse points where the character looks"): the keys
// are NOT turned into her aim's frame any more: W / A / S / D walk her up / left / down / right on the screen as before run173
// (worldMove); the aim only sets where she faces while she walks (ctl.rel, entities.js; her legs stride the way she really goes,
// models.js gaitPhase legFree). The latch on her figure and the heading kept over the HUD are as before.
// motion221 (Roy 21.11): ctl.rel no longer turns her while she walks; she faces the aim only while she attacks or holds the
// attack button (entities.js aimHold / AIM_REL note). ctl.rel is still set here (the run's direction rule reads it).
const AIMREL = { on: (() => { try { return new URLSearchParams(location.search).get('aimrel') !== '0'; } catch { return true; } })(), dead: 1.2, px: 28, h: 1.8, move: 6, lock: { on: false, x: 0, y: 0 } };
let relYaw = null; const _rf = new THREE.Vector3(), _rh = new THREE.Vector3();
// the cursor on her figure on the screen (within AIMREL.px of the line from her feet to her head) or its ground point within AIMREL.dead m
function aimOnHer(p, look) {
  const dx = look.x - p.pos.x, dz = look.z - p.pos.z; if (dx * dx + dz * dz < AIMREL.dead * AIMREL.dead) return true;
  const c = R.camera; _rf.copy(p.pos).project(c); _rh.copy(p.pos); _rh.y += AIMREL.h; _rh.project(c);
  const W = innerWidth / 2, H = innerHeight / 2, ax = (_rf.x + 1) * W, ay = (1 - _rf.y) * H, bx = (_rh.x + 1) * W, by = (1 - _rh.y) * H, ux = bx - ax, uy = by - ay;
  const k = Math.max(0, Math.min(1, ((input.mx - ax) * ux + (input.my - ay) * uy) / (ux * ux + uy * uy || 1)));
  return Math.hypot(input.mx - ax - ux * k, input.my - ay - uy * k) < AIMREL.px;
}
function aimRelMove(ctl, p) {
  const m = ctl.move;
  if (!AIMREL.on || !mouseScheme() || !input.keyMove || input.stick.x || input.stick.y || input.padStick.x || input.padStick.y || p.mounted || p.boat) { relYaw = null; return; }
  const keys = !!(m.x || m.y), on = AIMREL.onHer = !!ctl.look && aimOnHer(p, ctl.look), L = AIMREL.lock;
  // the cursor on her latches the heading until the mouse moves (or she stands with it off her): walking off a still cursor (the
  // follow camera lets her drift on the screen) never turns her round onto it
  if (L.on && (Math.abs(input.mx - L.x) + Math.abs(input.my - L.y) > AIMREL.move || (!keys && !on))) L.on = false;
  if (on && !L.on) { L.on = true; L.x = input.mx; L.y = input.my; }
  if (ctl.look && !L.on) relYaw = Math.atan2(ctl.look.x - p.pos.x, ctl.look.z - p.pos.z);
  else if (L.on && relYaw === null) relYaw = p.facing;
  AIMREL.yaw = relYaw; // (read by tests/run173.mjs)
  if (relYaw === null || !keys) return;
  ctl.rel = relYaw; // (movefeel: the keys stay the screen's; only her facing reads the aim)
}
g.aimRel = AIMREL;
// motion221 (Roy 21.11: "holding the mouse button must not keep attacking forever"): is a mouse button that strikes held down?
// (online a held strike repeated the blow for as long as it was held; a held mouse button is now one blow per press and only
// turns her to the cursor. The campaign's hold-to-charge and the archer's Kneeling Shot are untouched: entities.js)
const MOUSE_CODES = ['Mouse0', 'Mouse1', 'Mouse2', 'Mouse3', 'Mouse4'];
function mouseAttackHeld() {
  for (let i = 0; i < 5; i++) if (input.keys.has(MOUSE_CODES[i]) && keys.actionOf(MOUSE_CODES[i]) === 'attack') return true;
  return false;
}

// round 33 (Roy: "I got stuck... if she presses every key and can't move, put her a bit aside where she can"):
// while she pushes three or more different ways for 1.5 s and stays within 40 cm, she is set down on the nearest open spot.
// One way only (walking into a wall) never counts, so a wall is never a door.
const stuck = { x: 0, z: 0, t: 0, dirs: 0, idle: 0 };
function unstick(dt, ctl) {
  const p = g.player, mv = ctl?.move;
  const pushing = mv && Math.hypot(mv.x, mv.y) > .5 && !p.busy() && !p.drag;
  stuck.idle = pushing ? 0 : stuck.idle + dt; // a short let-go between keys keeps counting
  if (stuck.idle > 1 || Math.hypot(p.pos.x - stuck.x, p.pos.z - stuck.z) > .4) { stuck.x = p.pos.x; stuck.z = p.pos.z; stuck.t = 0; stuck.dirs = 0; return; }
  if (!pushing) return;
  stuck.t += dt; stuck.dirs |= 1 << (Math.round(Math.atan2(mv.x, mv.y) / (Math.PI / 4)) & 7);
  let n = 0; for (let b = stuck.dirs; b; b &= b - 1) n++;
  if (stuck.t < 1.5 || n < 3) return;
  const W = g.world, q = g.dropSpot?.(p.pos.x + mv.x * .8, p.pos.z + mv.y * .8, .9);
  if (q && Math.hypot(q.x - p.pos.x, q.z - p.pos.z) > .2) {
    p.pos.x = q.x; p.pos.z = q.z; p.snapGround?.();
    g.fx.spawn(new THREE.Vector3(q.x, W.ground(q.x, q.z) + .4, q.z), 12, { colors: ['#e8dcc0', '#ffffff'], speed: 2.5, life: .45, gravity: 2, size: .14, spread: .5 });
  }
  stuck.x = p.pos.x; stuck.z = p.pos.z; stuck.t = 0; stuck.dirs = 0;
}

// the draught a HUD key (1 / 2) drinks: the highest tier she carries whose level band she has reached, else the lowest she
// carries (potions.js bestPotion); null when she carries none. The slot's icon and count show this one.
const keyPotion = (kind) => { const pin = g.flags?.potPin?.[kind]; if (pin && g.hero.count(pin) > 0) return pin; return bestPotion(kind, g.hero.level, (id) => g.hero.count(id)); }; // (Roy 09.11: a draught dropped on the potion's slot is the one its key drinks while she carries it)
// id: a particular draught (the satchel's Use tab); none: the key's choice
function usePotion(kind, pid) {
  if (g.campSta && (kind === 'mp' || (pid && ITEMS[pid] && potionHeal(ITEMS[pid].restore, 1, 1).mp))) return; // Roy 03.12: no mana potions in the campaign
  const H = g.hero, p = g.player, id = pid || keyPotion(kind) || (kind === 'hp' ? 'potion_hp' : 'potion_mp');
  if (p.drinkT >= 0 || p.busy() || !H.count(id)) { if (!H.count(id)) audio.sfxPlay('ui'); return; }
  const r = ITEMS[id].restore, gives = potionHeal(r, 1, 1); // potions178: what this draught restores (health, mana or both: potions.js)
  if ((!gives.hp || H.hp >= H.maxHp) && (!gives.mp || H.mp >= H.maxMp)) return; // (nothing it restores is missing)
  H.takeItem(id); p.drinkT = 0; p.anim.drinkColor = ITEMS[id].color || (kind === 'hp' ? '#d42a36' : '#2f6dff');
  const food = p.anim.eat = eatOf(id); // (Roy 27.11: food is eaten: the same clock and effect, its own pose, sound and crumbs)
  if (food) eatBites(p, food); else audio.sfxPlay(audio.has?.('potion') === false ? 'pickup' : 'potion');
  setTimeout(() => {
    const got = potionHeal(r, H.maxHp, H.maxMp); // (its number, or its percentage of her pool, potions.js)
    if (got.hp) { const v = got.hp; H.hp = Math.min(H.maxHp, H.hp + v); g.floatAt(p.pos, Math.round(v), 'heal', 2.2); }
    if (got.mp) { H.mp = Math.min(H.maxMp, H.mp + got.mp); }
    g.fx.spawn(new THREE.Vector3(p.pos.x, p.pos.y + 1, p.pos.z), 14, { colors: kind === 'hp' ? ['#ff6a6a', '#ffd0d0'] : ['#6aa0ff', '#d0e0ff'], speed: 2, gravity: -3, life: .8 });
    // the potion takes hold: a coloured ring at her feet and motes spiralling up her body
    g.skillFx?.ring(p.pos, { r0: .3, r1: 1.8, color: kind === 'hp' ? '#ff6a7a' : '#6aa0ff', life: .6 });
    for (let i = 0; i < 3; i++) setTimeout(() => g.fx.spawn(new THREE.Vector3(p.pos.x, p.pos.y + .3 + i * .5, p.pos.z), 8, { colors: kind === 'hp' ? ['#ff8a8a', '#ffffff'] : ['#8ab8ff', '#ffffff'], speed: 1.2, gravity: -4, life: .7, spread: .6 }), i * 120);
    syncHud(true);
  }, 380); // half the old 760 ms: the drink is twice as fast (Roy 05.11)
  syncHud(true);
}

// Roy 27.11: the two bites of a food draught (models.js eatPose: on the food at 37% and 60% of the drink's clock,
// entities.js DRINK_TIME .383 s): a soft crunch each (no eating sound in the set: the map's crinkle, quieter) and a few
// crumbs of the food's colours from the pooled particles, in front of her mouth.
function eatBites(p, food) {
  const crunch = audio.has?.('map_close') === false ? 'pickup' : 'map_close', cols = [food.c, food.c2, food.c3];
  for (const ms of [142, 230]) {
    audio.sfxPlay(crunch, { vol: .7, delay: ms / 1000 });
    setTimeout(() => { if (p.drinkT < 0 || p.anim.eat !== food) return; const f = p.facing; g.fx.spawn(new THREE.Vector3(p.pos.x + Math.sin(f) * .3, p.pos.y + 1.45, p.pos.z + Math.cos(f) * .3), 5, { colors: cols, speed: 1.1, up: .4, gravity: 5, life: .45, size: .07, spread: .12 }); }, ms);
  }
}

// the actor pairs within reach of a shove (see the loop): cells of PP_CELL m, each actor's index filed by where it stands,
// then for every actor (in order) the later ones in its own and the eight cells about it, ascending. Nothing is kept between
// frames but the arrays (no garbage per frame).
const PP_CELL = 6, ppMap = new Map(), ppPool = [], ppNear = [];
const ppKey = (a) => (Math.floor(a.pos.x / PP_CELL) + 32768) * 65536 + (Math.floor(a.pos.z / PP_CELL) + 32768);
function pushPairs(actors, fn) {
  const n = actors.length;
  if (n < 24) { for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) fn(actors[i], actors[j]); return; } // (a handful: the plain loop is cheaper than the filing)
  for (const l of ppMap.values()) { l.length = 0; ppPool.push(l); } ppMap.clear();
  for (let i = 0; i < n; i++) { const a = actors[i]; if (!a) continue; const k = ppKey(a); let l = ppMap.get(k); if (!l) { l = ppPool.pop() || []; ppMap.set(k, l); } l.push(i); }
  for (let i = 0; i < n; i++) {
    const a = actors[i]; if (!a) continue;
    const cx = Math.floor(a.pos.x / PP_CELL) + 32768, cz = Math.floor(a.pos.z / PP_CELL) + 32768; ppNear.length = 0;
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) { const l = ppMap.get((cx + ox) * 65536 + cz + oz); if (l) for (let q = 0; q < l.length; q++) if (l[q] > i) ppNear.push(l[q]); }
    if (ppNear.length > 1) ppNear.sort((x, y) => x - y);
    for (let q = 0; q < ppNear.length; q++) fn(a, actors[ppNear[q]]);
  }
}

// actors push each other apart (the loop's shove, see there)
const PP_ACT = []; let ppP = null;
const EDGE_KEYS = ['attack', 'dodge', 'interact', 'potion0', 'potion1', 'whistle', 'attackCancel'];
function dodgeAll(dir) { for (const e of g.enemies) e.onPlayerDodge(dir); }
function ppShove(a, b) {
  const p = ppP;
  if (!a || !b || a.mounted || a.boat || a.ghostly || b.ghostly) return; // round 22: RISE's risen push nobody
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
  if (Math.abs(dx) > 3 || Math.abs(dz) > 3) return;
  const d = Math.hypot(dx, dz), m = a.radius + b.radius;
  if (d > 0 && d < m) { const push = (m - d) / 2; if (a !== p || a.roll < 0) { a.pos.x -= dx / d * push; a.pos.z -= dz / d * push; if (a !== p) g.world.resolve?.(a.pos, a.radius); } b.pos.x += dx / d * push; b.pos.z += dz / d * push; g.world.resolve?.(b.pos, b.radius); } // a shove never ends inside a wall
}
const capSt = { last: 0 };
function loop() {
  const lt0 = performance.now(); // (the F3 overlay: the frame's own work, perfhud.js)
  if (gpuqHold(loop, lt0)) return; // (gpuq.js: the GPU is still drawing two frames; asked again in a moment, the queue never builds)
  const cap = frameCap(pref('fpsCap'), lt0), due = frameDue(capSt, lt0, cap); // Roy 02.11: the frame rate limit (prefs.js): a refresh before the next frame is due draws nothing; vsync169: with the game's own V-Sync (launcher 1.7.7+), at most the screen's rate
  nextFrame(loop, capSt, cap, lt0); // (vsync169: requestAnimationFrame as always; without Chromium's V-Sync and with a limit, a timer to when the next frame is due: vsync.js)
  if (!due) return;
  if (BENCH.sec) BENCH.begin(lt0); // (perfmd166: the owner benchmark's split of a frame, BASE only; BENCH.sec is null otherwise)
  R.cpuStart = lt0; // (render.js's quality governor: how much of a frame the main thread is busy)
  overUIFrame(); // perf164: what is under the cursor is asked once a frame (mouseaim.js overUI)
  markFrame(lt0); // (the FPS counter counts the frames drawn: fpsmeter.js)
  let dt = Math.min(clock.getDelta(), 1 / 20);
  pollPad(g.state); // the controller, when it is on in Settings (gamepad.js)
  if (howOpen && consume('advance')) howOpen();
  ui.update(); BENCH.sec && BENCH.mark('input+ui');
  if (g.state !== 'play') hover.tick(null); // (no sword or bubble left on the title)
  if (g.state === 'title') { if (!document.getElementById('title')) { titleUpdate(dt); R.render(g.scene); } return; } // (v31b: the home screen covers the whole view; nothing to draw under it)
  if (g.state === 'loading') { R.render(g.scene); return; }
  // BETA ONLINE Phase H: the other players, their names, the chat (js/online/layer.js), loaded only in online play, so the
  // campaign never opens a socket; every frame, menus included, so the others keep moving while a window is open
  if (g.state === 'play') { if (!g.rtStarted) { g.rtStarted = true; if (isOnline()) import('./online/layer.js').then((m) => m.startOnlineLayer(g, { audio })).catch((e) => console.warn('[online]', e)); } g.rtFrame?.(dt); }
  BENCH.sec && BENCH.mark('online');
  if (consume('pause') && g.state === 'play' && !keyboardOpen() && !bugReportOpen()) { if (ui.mapOpen) closeMap(); else if (ui.invOpen) closeInv(); else if (ui.questOpen) ui.closeQuestOffer?.(); else if (howOpen) howOpen(); else if (document.getElementById('mounthelp')) document.querySelector('#mounthelp [data-a=go]')?.click(); /* nopause: Esc puts the how-to and mount cards away too (the game runs under them; they only come up with nothing else open, so a map or satchel over them is newer and goes first) */ else if (!document.getElementById('pause') && ui.closeFrontWin?.()) { /* the skills or preview window closed */ } else togglePause(); }
  if (consume('map') && g.state === 'play' && !g.cutscene && !document.getElementById('pause')) { if (ui.mapOpen) closeMap(); else openMap(); }
  if (consume('inventory') && g.state === 'play' && !g.cutscene && !document.getElementById('pause')) { if (ui.invOpen) closeInv(); else openInv(); }
  if (consume('fast') && g.state === 'play' && !document.getElementById('pause')) toggleFast();
  if (consume('quests') && g.state === 'play') g.questLog?.toggle(); // Roy 30.10: U, the quest log (questlog.js; it never pauses)
  if (consume('stats') && g.statsWin) g.statsWin.toggle(); // BETA ONLINE: O, the stats window (js/online/statswin.js; it never pauses)
  g.calm?.tick(); // no fighting while she talks (flow.js): dialogue and scenes only (nopause: a window is not a talk)
  { const menu = g.paused || ui.mapOpen || ui.invOpen || ui.questOpen || keyboardOpen(), P = g.player; // v31b: the cursor over a monster or a person (hover.js)
    hover.tick(R.camera, g.state === 'play' && !menu && !g.cutscene && !!P && !P.dead && !document.getElementById('pause'), !!P && !P.rig?.unarmed && !g.townPeace); }
  // nopause (Roy 26.10: "nothing pauses, in the campaign only the settings do; online not even the settings"): the map, the
  // satchel, the skills, the shops and scrolls, the key window and every other window leave the game running under them.
  // Only g.paused stops the world: the campaign's settings window (Esc / P, main.js togglePause) and the tests' hand-stepping.
  FACEMERGE.hero = g.player?.rig?.root || null;
  if (g.paused) { g.player?.cancelCharge?.(); g.ptLast = 0; R.render(g.scene); BENCH.sec && BENCH.mark('render'); renderPortrait(); gpuqMark(R.renderer); perfFrame(lt0); return; } // (the settings drop a wind-up)
  if (g.cutscene && (ui.mapOpen || ui.invOpen)) { if (ui.mapOpen) closeMap(); if (ui.invOpen) closeInv(); } // a scene (or her fall) starting under them puts them away
  { const now = performance.now(); if (g.state === 'play' && g.ptLast) g.playTime = (g.playTime || 0) + Math.min(1, (now - g.ptLast) / 1000); g.ptLast = now; } // v31b: the slot's play time (real time; not while paused)
  if (g.levelUpFx?.active) dt *= LEVEL_SLOW; // the level-up beat (see giveExp): only while her level-up animation plays; the online layer took its real dt above (g.rtFrame)
  if (slowT > 0 && !(stopT > 0)) { slowT -= dt; dt *= slowK; } // (Roy 06.12, campaign: g.slowmo, the finisher's beat)
  if (stopT > 0) { stopT -= dt; dt *= .16; } // (round 24: a hit-stop is a slow beat, not a dead freeze: .05 read as a stutter)
  combatTick(dt); dt *= g.timeK; // left Ctrl: x1.5 out of a fight
  g.time += dt;
  updateWind(g, dt); // round 33 (physics): the one wind for hair, cloth, trees, grass and rain (wind.js)

  for (let i = g.waiters.length - 1; i >= 0; i--) {
    const w = g.waiters[i];
    if (w.fn ? w.fn() : (w.t -= dt) <= 0) { g.waiters.splice(i, 1); w.res(); }
  }
  for (let i = g.updaters.length - 1; i >= 0; i--) if (g.updaters[i].fn(dt) === false) g.updaters.splice(i, 1);
  BENCH.sec && BENCH.mark('updaters');

  cameraInput(dt);
  const p = g.player, H = g.hero;
  lifeSigns(p);
  // cooldowns tick even in cutscenes
  for (const k in H.cds) H.cds[k] = Math.max(0, H.cds[k] - dt);
  if (H.gcd > 0) H.gcd = Math.max(0, H.gcd - dt); // Roy 05.11 (B): the shared skill gate, one basic blow (skills.js castSkill)
  if (p) {
    let ctl = null;
    const free = !g.cutscene && !p.dead;
    if (free) {
      ctl = { move: worldMove(), attack: consume('attack'), dodge: consume('dodge'), block: input.blockHeld, aim: aimPoint(),
        sprint: held('sprint') || input.sprintHeld, attackHeld: input.attackHeld, attackCancel: consume('attackCancel') };
      ctl.attackMouse = input.attackHeld && mouseAttackHeld(); // motion221: a held MOUSE button is one blow per press (entities.js)
      // aim78 (Roy 10.11: "wherever the mouse is, the character looks there"): Mouse and keyboard only, the cursor on the game
      // (not over a window or the HUD): standing she turns to it (entities.js Player); the controller, Keyboard only and touch have none
      ctl.look = ctl.aim && mouseScheme() && input.mouseIn !== false && (ui.mapOpen ? ui.mapLook?.(input.mx, input.my) : !overUI(input.mx, input.my)) ? ctl.aim : null; // (the open map: she looks at the cursor where the map lets her, ui.mapLook)
      aimRelMove(ctl, p); // run173 / movefeel: Mouse and keyboard, she faces the aim while WASD walk her the screen's way
      // Roy 04.11 ("you can't click them"): the person under the mouse (hover.js, the speech-bubble cursor) is the one a click
      // in town, or [E], talks to when she is within their reach, even with someone else a step nearer
      // (Roy 06.11: a left click talks whatever the left button is bound to: then what the button holds does not fire)
      const lmb = consume('lmb'), hvIt = hoverTalk(p) || g.climb?.hoverIt(p), click = (ctl.attack || lmb) && !!hvIt && (g.townPeace || p.rig.unarmed || !!hvIt.climb); // (ladder176: a click on a ladder climbs it, climb.js)
      if (click) { ctl.attack = false; ctl.attackHeld = false; input.attackHeld = false; const a0 = lmb && keys.actionOf('Mouse0'); if (a0 && a0 !== 'attack') input.edges.delete(a0); }
      if (p.rig.unarmed) { ctl.attack = false; ctl.attackHeld = false; ctl.block = false; ctl.dodge = false; } // the opening, before she dresses for the road: no fighting, no rolling
      if (g.townPeace) { if (ctl.attack) peaceHint(); ctl.attack = false; ctl.attackHeld = false; ctl.block = false; ctl.attackCancel = true; } // no swing, wind-up or guard in town
      if (input.edges.size) for (const e of [...input.edges]) { const i = skillSlotOf(e); if (i < 0) continue; input.edges.delete(e); castFromSlot(i); } // every place, however many (round 30)
      if (consume('potion0')) usePotion('hp');
      if (consume('potion1')) usePotion('mp');
      if (input.edges.size) for (const e of [...input.edges]) { const i = quickSlotOf(e); if (i < 0) continue; input.edges.delete(e); g.bar.use(i); } // Roy 09.11: a quick slot's key
      if (consume('whistle')) g.vehicles.whistle();
      // interactions: nearest available
      let shown = hvIt, sd = Infinity;
      if (!shown && OPT167.on) for (const it of g.interactables) { // logic167: the distance first, the conditions only of those in reach (the same one found)
        const d = Math.hypot(p.pos.x - it.pos.x, p.pos.z - it.pos.z);
        if (!(d < it.r && d < sd) || it.hidden || (it.cond && !it.cond())) continue;
        shown = it; sd = d;
      } else if (!shown) for (const it of g.interactables) {
        if (it.hidden || (it.cond && !it.cond())) continue;
        const d = Math.hypot(p.pos.x - it.pos.x, p.pos.z - it.pos.z);
        if (d < it.r && d < sd) { shown = it; sd = d; }
      }
      if (click) { ui.prompt(null); shown.onUse?.(shown); }
      const vehPrompt = !shown ? g.vehicles.prompt() : null;
      let label = shown ? shown.label : vehPrompt?.label;
      if (typeof label === 'function') label = label();
      // a door (it.door: true, or the place's name, or a function giving it): "[T] to enter" and the name beside it
      const door = shown?.door && label && !label.locked ? (typeof shown.door === 'function' ? shown.door() : shown.door) : null;
      const key = input.touch || !keys.keyOf('interact') ? '' : `[${actionKey('interact')}] `;
      ui.prompt(label ? key + t(door ? (key ? TX.toEnter : TX.enterDoor) : label) : null, door && door !== true ? t(door) : '');
      if (touchUI) touchUI.use.classList.toggle('hidden', !label);
      if (consume('interact')) {
        if (shown) { ui.prompt(null); shown.onUse?.(shown); }
        else if (vehPrompt) vehPrompt.use();
      }
    } else { ui.prompt(null); if (touchUI) touchUI.use.classList.add('hidden'); }
    if (ctl) g.climb?.steer(dt, ctl, p); // ladder176: the ladder under the mouse, the walk to a clicked one (climb.js)
    g.clickMove?.frame(dt, ctl); // Mouse movement mode: a followed destination steers ctl.move (clickmove.js); WASD mode: nothing
    if (g.pqInvert && ctl?.move) { ctl.move.x = -ctl.move.x; ctl.move.y = -ctl.move.y; } // a party quest's reversed controls (online/dungeons)
    ui.setCutscene(g.cutscene); // the bottom dock (stats + skills) clears the screen for scenes
    if (touchUI) { touchUI.el.classList.toggle('cut', !!g.cutscene); if (g.cutscene) input.stick.x = input.stick.y = 0; }
    if (p.mounted || p.boat) { p.cancelAttack?.(); g.vehicles.control(dt, ctl); } // no wind-up, swing or charged blow carries onto the saddle
    else if (p.ladder) g.climb.update(dt, ctl); // ladder176: on a ladder or resting on a perch, climb.js moves and poses her
    else { p.update(dt, ctl); unstick(dt, ctl); g.confine?.(p); } // g.confine: the tutorial's bounds (online/tutorial.js)
    (aimMark ||= createAimMark(g, g.scene)).update(dt); // the aim mark on the ground (mouseaim.js)
    if (ui.mapOpen) ui.mapPlayer?.({ x: p.pos.x, z: p.pos.z, facing: p.facing, angle: p.facing }); // her arrow follows her on the open map, every frame
    g.deathFx?.update(dt); // v31b: after her own update (it sinks her body into the grave)
  }
  BENCH.sec && BENCH.mark('player');
  for (const k of EDGE_KEYS) consume(k); // (logic167: the list kept, not made each frame)
  for (const e of input.edges) if (skillSlotOf(e) >= 0 || quickSlotOf(e) >= 0) input.edges.delete(e);
  g.onPlayerDodge = dodgeAll; // (logic167: the one function, not a new one each frame)
  // far wild monsters think four times less often
  g.hitReact?.pre(g.enemies); // v31b: last frame's hit-reaction layer off before they animate (hitreact.js)
  for (const e of g.enemies) {
    if (e.wild && Math.abs(e.pos.x - p.pos.x) + Math.abs(e.pos.z - p.pos.z) > 75) { e._acc = (e._acc || 0) + dt; if ((e._f = (e._f || 0) + 1) % 4) continue; e.update(Math.min(.2, e._acc)); e._acc = 0; }
    else e.update(dt);
  }
  g.hitReact?.post(g.enemies, dt); // ...and this frame's on, after
  g.corpses?.update(dt); // combat57: the dying monsters' bodies play out (corpse.js), they are no longer in g.enemies
  if (g.enemies.some((e) => e.dead)) g.enemies = g.enemies.filter((e) => !e.dead);
  g.proj.update(dt);
  g.mdb?.tick(g, dt); // round 33: monsters' lingering clouds, the level signs at the cave mouths
  BENCH.sec && BENCH.mark('monsters');
  // weapons go on her back while she swims, and while she talks (or a scene plays) with no monster about
  {
    const talk = (ui.speaker && ui.speaker !== 'none') || ui.talking || g.cutscene;
    const danger = g.storyFight || g.enemies.some((e) => !e.dead && e.state !== 'idle' && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 30);
    // Roy 06.12 (CAMPAIGN: "sometimes when Val talks the sword gets stuck in her belly; in dialogues the sword should be on her back"): in a
    // scene where someone speaks, the weapon goes on her back even with a fight on (danger), from the first line until the scene ends (no
    // flicker between lines), then back in her hand. A scene has no free control (g.cutscene), so she never fights with it stowed.
    if (g.cutscene && !isOnline() && ((ui.speaker && ui.speaker !== 'none') || ui.talking)) sceneTalk = true; else if (!g.cutscene) sceneTalk = false;
    stowWeapons(p.rig, p.swimming || g.townPeace || !!p.drag || !!p.ladder || (talk && (!danger || sceneTalk)) || (p.dead && !!g.deathFx?.active)); // (fallen: nothing in her hands to drive into the ground as she goes down, deathfx.js)
  }
  // actors push each other apart
  // Perf (perf3 07.11: CPU-bound with 300-450 monsters): the pairs were every actor against every other (100k pairs a frame
  // at 450), nearly all of them more than 3 m apart. Now each actor is filed in a 6 m cell and only the actors of the
  // neighbouring cells are looked at: the same pairs in the same order (i before j, j ascending) as the plain double loop,
  // so the shoves come out the same; a pair never nearer than 3 m is the only kind left out, and that one was skipped anyway
  // (a shove moves an actor under 1.5 m, so the cells are judged by where everyone stood as the loop began).
  // (logic167: the list and the shove are kept between frames, nothing is made for them each frame; the same pairs, the same shoves)
  const actors = PP_ACT, px0 = p?.pos.x, pz0 = p?.pos.z;
  actors.length = 0; actors.push(p); for (const a of g.allies) actors.push(a); for (const e of g.enemies) actors.push(e);
  ppP = p; pushPairs(actors, ppShove); ppP = null; actors.length = 0;
  // round 33 (physics): a shove moves her under the same rules as a step (never into a wall, up a cliff or off the ground)
  if (p && !p.mounted && !p.boat && (p.pos.x !== px0 || p.pos.z !== pz0)) {
    const dx = p.pos.x - px0, dz = p.pos.z - pz0; p.pos.x = px0; p.pos.z = pz0;
    if (!p.moveBy(dx, dz)) { g.world.resolve(p.pos, p.radius); p.snapGround(); }
  }
  (g.npcBump ||= npcBump(g)).update(dt); // Roy 12.11 (npc132): villagers and quest folk are solid (npcbump.js)
  for (const a of g.allies) a.update(dt);
  for (const c of g.critters) c.update(dt);
  animLod.begin(g); // Perf (Roy 31.10): the people far off, hidden or off screen are animated less often or not at all (animlod.js)
  for (const nk in g.npcs) { const n = g.npcs[nk]; if (n.rig && n.rig.armL && !n.rig.static) { n.update?.(dt); const ad = animLod.step(n.rig, dt, n.pos, ui.speaker === n.name || !!n.anim?.talk); if (ad) animateRig(n.rig, ad, n.anim); } else if (n.rig?.root) pxRig(n.rig.root); } // (logic167: no array made each frame)
  for (const x of g.extraRigs) if (x.rig.armL) animateRig(x.rig, dt, x.anim);
  BENCH.sec && BENCH.mark('shoves+npcs+allies');
  g.pickups = g.pickups.filter((h) => h.update(dt));
  g.fx.update(dt);
  g.cfx.update(dt, R.camera);
  g.hitFx?.update(dt); // v31b (hitfx.js)
  g.skillFx.update(dt, R.camera);
  g.fx2d?.update(dt, R.camera); // FX2D: the hand-drawn 2D effect layer (fx2d.js)
  g.vehicles.update(dt);
  BENCH.sec && BENCH.mark('effects+mounts');
  g.poi?.update?.(dt);
  BENCH.sec && BENCH.mark('townsfolk');
  faceTalk(dt);
  g.portals.update(dt);
  g.quests.update(dt);
  if (!g.cutscene) g.spawner.update(dt);
  g.roamers?.update(dt);
  g.knights?.update(dt);
  g.hamadryads?.update(dt); // v31: the oaks that wake (hamadryad.js)
  g.vistas_?.update(dt);
  g.encounters?.update(dt);
  g.interiors?.update(dt);
  g.ferry?.update(dt);
  g.giants?.update(dt);
  g.dungeons?.update(dt); // BETA ONLINE: party dungeons, the lobbies and the run inside (online/dungeons/index.js; ?nodungeons turns them off)
  g.bossCaves?.update(dt); // BETA ONLINE: the boss caves' signs, map marks and fights; after the knights and giants, as it widens the camera too (online/bosscaves.js)
  g.tartarus?.update(dt); // BETA ONLINE (Roy 19.11): the TARTARUS special event (online/events/tartarus/index.js); after the knights, as it widens the camera too
  BENCH.sec && BENCH.mark('quests+spawns+places');

  // camera
  const kd = g.time - (g.cam.kT ?? -9), kr = kd < 0 ? 1 : Math.min(1, kd / .7), k = 1 - Math.exp(-g.cam.k * kr * kr * (3 - 2 * kr) * dt); // (the pull builds up: S.camTo)
  const dc = g.cam.mode === 'follow' && p ? dialogCam(p) : g.cam.mode === 'follow' ? null : endDialogCam();
  if (dc) { // (round 33: put at the shot; camEase glides the drawn camera there)
    g.cam.locked = false; g.cam.pos.copy(dc); g.cam.look.copy(dcL);
  } else if (g.cam.mode === 'follow' && p) {
    hadesTick(dt); CTR.dt = dt; followTarget();
    if (g.time - DC.endT < .05 && !g.cam.locked) { g.cam.pos.copy(g.cam.tPos); g.cam.look.copy(g.cam.tLook); g.cam.locked = true; } // back from a talk shot: the follow camera's own place (camEase glides there)
    if (g.cam.locked) {
      if (HADES.on) g.cam.look.copy(g.cam.tLook); // (Hades style: the spring in camhades.js is the follow; camEase below rounds it off)
      else g.cam.look.lerp(g.cam.tLook, 1 - Math.exp(-9 * (g.cheatSpeed || 1) * dt)); // keeps up with the speed cheat
      g.cam.pos.copy(g.cam.look).add(followOffset(g.cam.yawCur));
    } else {
      g.cam.pos.lerp(g.cam.tPos, k); g.cam.look.lerp(g.cam.tLook, k);
      if (g.cam.pos.distanceTo(g.cam.tPos) < .4 && g.cam.look.distanceTo(g.cam.tLook) < .2) g.cam.locked = true;
    }
  } else { g.cam.pos.lerp(g.cam.tPos, k); g.cam.look.lerp(g.cam.tLook, k); }
  talkFrame(dt, false); // (round 33: the dialogue camera frames its own shot; the talk-shot adjustments stay off for it)
  R.camera.position.copy(g.cam.pos);
  if (TF.w > .002 && Math.abs(TF.back) > .01) { // backing off for a talk shot rises a little as it goes, and never under the ground
    tfE.subVectors(g.cam.pos, TF.c).normalize(); if (TF.back > 0 && tfE.y < .2) { tfE.y = .2; tfE.normalize(); }
    const cp = R.camera.position.addScaledVector(tfE, TF.back * TF.w), gy = g.world.ground(cp.x, cp.z) + 1.2;
    if (cp.y < gy) cp.y = gy;
  }
  if (TF.w > .002 && Math.abs(TF.yaw) > .001) { // round them, clear of what was in the way
    R.camera.position.sub(TF.c).applyAxisAngle(UP, TF.yaw * TF.w).add(TF.c);
    const gy = g.world.ground(R.camera.position.x, R.camera.position.z) + 1.2; if (R.camera.position.y < gy) R.camera.position.y = gy;
  }
  if (TF.w > .002 && TF.aw > .002) R.camera.position.lerp(TF.ap, TF.aw * TF.w); // (round in front of a giant's face)
  const camLook = TF.w > .002 ? tfL.copy(g.cam.look).lerp(TF.c, TF.w) : ceLook.copy(g.cam.look);
  camEase(dt, R.camera.position, camLook, !!dc);
  if (!pref('shake')) { g.cam.shake = 0; g.cam.imp = null; } // Roy 02.11: Screen shake off (prefs.js): no shake, no jolt
  if (g.cam.shake > 0) { g.cam.shake = Math.max(0, g.cam.shake - dt); const s = g.cam.shake * 1.2; R.camera.position.x += (Math.random() - .5) * s; R.camera.position.y += (Math.random() - .5) * s; }
  if (g.cam.imp) { const I = g.cam.imp; I.t += dt; const e = I.s * Math.exp(-6 * I.t), w = Math.sin(I.t * 26) * e; // (camera and its aim together: a jolt, not a tilt)
    if (e < .004) g.cam.imp = null; else { R.camera.position.y -= w * .55; camLook.y -= w * .55; R.camera.position.x += w * I.dx * .25; camLook.x += w * I.dx * .25; R.camera.position.z += w * I.dz * .25; camLook.z += w * I.dz * .25; } }
  R.camera.lookAt(camLook);
  nearFit(p); BENCH.sec && BENCH.mark('camera');
  seeThruTick(); BENCH.sec && BENCH.mark('see-through');
  const cd = R.camera.position.distanceTo(g.cam.look); R.focusDist = cd; // (render.js V2B experiment, ?v2b=1: the distance its grid is snapped at)
  g.weather?.update(dt);
  const wet = g.world.realm ? 0 : g.world.sky.rain || 0; // rain pulls the haze in
  g.scene.fog.near = cd + (g.world.realm?.fogNear ?? 14 - wet * 6); g.scene.fog.far = cd + (g.world.realm?.fogFar ?? 75 - wet * 28);
  R.post.uniforms.fogN.value = g.scene.fog.near + (g.scene.fog.far - g.scene.fog.near) * .35; R.post.uniforms.fogF.value = g.scene.fog.far * .97;
  // the world streams around the focus point (the camera target)
  if (p) reachTick(p.mounted?.pos || p.boat?.pos || p.pos, dt); // perf86: her reach, 10 s of her travel (reach.js: how long chunks are kept)
  g.world.update(dt, g.cam.look, R.camera, g.time);
  cheatTick(g);
  R.post.uniforms.sat.value = LOOK.sat - g.world.sky.night * .22;
  updateMarkers(dt);
  g.waypoint?.update(dt);
  ambience(dt);
  BENCH.sec && BENCH.mark('world+sky+markers');

  // periodic: discovery, HUD, minimap, autosave
  g.tick = (g.tick || 0) + 1;
  if (g.tick % 10 === 0 && p && !g.world.realm) checkDiscovery();
  if (!BENCH.noUi) syncHud(); // (BENCH.noUi: the owner benchmark's test L, a few seconds; perfbench.js)
  if (!BENCH.noUi && (lt0 - mmAt >= 40 || lt0 < mmAt)) { mmAt = lt0; g.map.drawMinimap(p.pos, p.facing, g.world.realm); } // 25 a second whatever the frame rate (it was every 4th frame: 30 a second at 120 FPS)
  if (g.tick % 90 === 0 && g.flags.tmap && g.flags['cave_' + g.flags.tmap]) markTreasure();
  ownDresses(); // (every frame: a dress just bought is hers at once; past the first check this is two lookups)
  if (g.tick % 30 === 0) { ui.setClock(g.world.realm ? null : g.world.sky.hour); if (!g.world.realm) g.map.reveal(p.pos.x, p.pos.z); ui.setTracker(g.quests?.trackerRows?.() || []); }
  saveT += dt; if (saveT > 20) { saveT = 0; autosave(); }
  BENCH.sec && BENCH.mark('hud+minimap');

  g.flashV = Math.max(0, g.flashV - dt * 2.5); g.hurtV = Math.max(0, g.hurtV - dt * 1.7);
  R.post.uniforms.hurt.value = g.hurtV;
  if (g.fadeV < g.fadeTarget) g.fadeV = Math.min(g.fadeTarget, g.fadeV + dt * g.fadeSpeed); else g.fadeV = Math.max(g.fadeTarget, g.fadeV - dt * g.fadeSpeed);
  R.post.uniforms.flash.value = g.flashV; R.post.uniforms.fade.value = g.fadeV;
  R.render(g.scene); BENCH.sec && BENCH.mark('render');
  if (g.wantThumb) takeThumb(); // v31b: the save slot's picture
  renderPortrait(); BENCH.sec && BENCH.mark('portrait');
  gpuqMark(R.renderer); // (gpuq.js: a fence after the frame's last draw)
  perfFrame(lt0);
}

// ---------------- music and ambient sound follow the place and the hour ----------------
let ambT = 0;
function ambience(dt) {
  if (g.sound && g.sound.update(dt) !== false) return; // round 33: sound.js runs the music, the air and the voices (this below is its fallback)
  ambT -= dt; if (ambT > 0) return; ambT = .5;
  const p = g.player; if (!p) return;
  audio.setWeapon?.(g.hero?.W); // her swings and blows sound of the weapon in hand (round 22, audio.js weaponVoice)
  const w = g.world, sky = w.sky, night = sky.night > .5;
  const fighting = g.enemies.some((e) => e.state === 'chase' || e.state === 'windup' || e.state === 'attack');
  if (g.musicAuto !== false) {
    let song = night ? 'overworld_night' : 'overworld_day';
    const bio = w.biomeAt(p.pos.x, p.pos.z);
    if (w.realm) song = w.realm.music || 'underworld';
    else if (p.boat) song = 'sea';
    else if (g.inTown) song = 'town';
    else if (p.pos.y > 60 || bio === T.B.SNOW) song = 'mountain';
    // every monster type has its own theme and the strongest type in the fight plays (round 15; an elite counts as a strong one of its type)
    if (fighting) song = battleSong(g.enemies.filter((e) => !e.dead && (e.state === 'chase' || e.state === 'windup' || e.state === 'attack')), p.pos, g.time);
    if (song !== g.song) { g.song = song; audio.play(song); g.mAge = 0; }
  }
  // each piece starts strong, sinks slowly into the background, and swells again when monsters come close
  g.mAge = (g.mAge || 0) + .5;
  const near = g.enemies.some((e) => !e.dead && e.state !== 'spawn' && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < (e.state === 'idle' ? 14 : 24));
  if (near || fighting) g.mAge = Math.min(g.mAge, 8);
  // when nothing is happening the music steps well back (a fifth of full) so steps, wind, rain and water carry the
  // mood; a fight, a boss, a scene or a new place brings it back up
  const lvl = g.cutscene || near || fighting || g.song === 'boss' ? 1 : g.mAge < 10 ? 1 : Math.max(.2, 1 - (g.mAge - 10) / 18);
  if (Math.abs(lvl - (g.mLvl ?? 1)) > .02) { audio.setMusicLevel?.(lvl, lvl > (g.mLvl ?? 1) ? .8 : 4); g.mLvl = lvl; }
  if (!audio.setLoop) return;
  if (g.ambOverride) { for (const n of LOOP_NAMES) audio.setLoop(n, g.ambOverride[n] || 0); return; } // a scene sets its own air (opening.js: the storm, then silence)
  const sea = w.realm ? w.realm.sea || 0 : seaNear(p.pos); // a realm by the sea says how near it is (isle.js)
  audio.setLoop('sea', sea * .7); audio.setLoop('surf', sea > .5 ? (sea - .5) * 1.2 : 0);
  const bio = w.biomeAt(p.pos.x, p.pos.z);
  const forest = bio === T.B.FOREST || bio === T.B.PINE ? 1 : bio === T.B.MEADOW || bio === T.B.OLIVE ? .4 : 0;
  audio.setLoop('forest', forest * (night ? .2 : .6));
  audio.setLoop('birds', (night ? 0 : .5) * (forest + (bio === T.B.FARM ? .4 : 0)));
  audio.setLoop('night', night && !w.realm ? .6 : 0);
  const rain = w.realm && !w.realm.rain ? 0 : sky.rain || 0; // a realm with its own rain (the storm isle) is wet too
  audio.setLoop('wind', (p.pos.y > 40 || bio === T.B.ROCK || bio === T.B.SNOW ? .7 : bio === T.B.BEACH ? .3 : .16) + rain * .25);
  audio.setLoop('river', g.nearRiver ? .6 : p.swimming ? .35 : 0);
  audio.setLoop('rain', rain * (g.player.inside ? .35 : .95));
  if (rain > .3) { audio.setLoop('birds', 0); }
  audio.setLoop('underworld', w.realm && w.realm.kind !== 'temple' ? w.realm.drone ?? .7 : 0);
  audio.setLoop('crowd', g.inTown && !night ? .35 : 0);
}
// round 30 (Roy): her two dresses (weapons.js OUTFITS) are hers for good once she has the black one: bought at the
// armourer in the morning (shops.js tutorial), or any save past the prologue. Both sit in the body slot's list and
// either can be put on again
function ownDresses() {
  const H = g.hero; if (!H || H.gearOwned.includes('battle_dress') && H.gearOwned.includes('val_dress')) return;
  const T = g.flags.tutShop;
  if (isOnline()) { // BETA ONLINE (Roy 27.10): only the outfit chosen at creation (play.js onlineSave). The online dev start (no character,
    // ?mode=online&play=1) plays the campaign's prologue: the dress bought there is its one outfit, worn (Roy 05.11)
    if (T?.got?.dress && !H.gearOwned.includes('battle_dress') && !H.gear.body && H.addGear('battle_dress') && H.wear('battle_dress', 'body')) { g.player?.wearGear?.(); syncHud(true); }
    return;
  }
  const got = T ? !!T.got?.dress : !g.story || g.story.ch !== 'prologue';
  if (!got) return;
  // Roy 05.11 (playtest: "I bought the black suit; it's not in the INVENTORY and the PREVIEW doesn't show it on me"): the dress
  // she has just bought was only drawn on her (shops.js tutApply), never hers as an item: it came into the satchel up to 60
  // frames later, unworn, and the body slot stayed empty. Now the first time she owns it, it is put on in the body slot (the
  // satchel shows it worn and the preview wears it); an outfit she chose later is left as it is
  const first = !H.gearOwned.includes('battle_dress');
  for (const id of OUTFITS) if (!H.gearOwned.includes(id)) H.addGear(id);
  if (first && !H.gear.body && H.wear('battle_dress', 'body')) { g.player?.wearGear?.(); syncHud(true); }
}
g.ownDresses = ownDresses;
function seaNear(p) {
  let s = 0; const w = g.world;
  for (const [dx, dz] of [[0, 0], [18, 0], [-18, 0], [0, 18], [0, -18], [30, 30], [-30, -30], [30, -30], [-30, 30]]) { const l = w.waterLevel(p.x + dx, p.z + dz); if (l != null && Math.abs(l) < .05) s++; }
  return Math.min(1, s / 4);
}

// ---------------- dialogue camera (round 33 CAMERA, Roy: "parts of talks with all kinds of NPCs where the camera jumps") ----------------
// One raised two-shot, framed once per conversation, from the side of the pair nearest where the camera already is (so it
// turns as little as it can: never more than ~35 degrees past square-on to them), clear of walls, roofs and awnings (it goes
// round them, or in closer). While they talk it aims at whoever is speaking (the listener stays in the frame beside them),
// and when the speaker changes it pans across. This only says where the camera should be: it is put there at once and
// camEase carries the drawn camera after it on one soft spring (no snap, no cut; the same spring at any frame rate), in,
// across and back out to the follow camera at the end. A shopkeeper's talk (Roy: "merchants of all kinds don't need the
// dialogue view") stays in the follow camera.
const dcA = new THREE.Vector3(), dcB = new THREE.Vector3(), dcP = new THREE.Vector3(), dcL = new THREE.Vector3(), dcS = new THREE.Vector3(), dcM = new THREE.Vector3(), dcU = new THREE.Vector3(), dcV = new THREE.Vector3();
const DC = { on: false, other: null, mid: new THREE.Vector3(), dir: new THREE.Vector3(), dist: 8, hgt: 4.6, lastLine: -9, endT: -9, spk: null, grp: [] };
g.dlgCam = DC; // (for tests)
const TRADE_ROLES = new Set(['merchant', 'trader', 'weaponsmith', 'armourer', 'alchemist', 'priest', 'smith']);
function tradeKey(key) { // a speaker key that belongs to a shopkeeper (a town's, a temple's priest, the wandering trader)
  if (!key || key === 'V') return false;
  if (key === 'enc_trader' || /_priest\d*$/.test(key)) return true;
  const n = key.startsWith('tf_') ? g.villagers?.get(key.slice(3)) : null;
  return !!n && TRADE_ROLES.has(n.role);
}
function keyOfRig(r) { for (const k in g.speakers) if (g.speakers[k] === r) return k; return null; }
function dialogPartner(p) {
  let best = null, bd = 6;
  for (const r of Object.values(g.speakers || {})) {
    if (!r?.root?.parent || !r.root.visible || r === p.rig) continue;
    r.root.getWorldPosition(dcB); const d = Math.hypot(dcB.x - p.pos.x, dcB.z - p.pos.z);
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}
function endDialogCam() { if (DC.on) { DC.on = false; DC.endT = g.time; DC.spk = null; } return null; }
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const TALK_OFF = .5; // (Roy 05.12: radians, ~29 degrees: the least a talk shot stands off the line through the two)
function frameTalk(p, other) { // where the camera stands for this conversation (decided once)
  other.root.getWorldPosition(dcB); dcA.set(p.pos.x, p.pos.y, p.pos.z);
  const d = Math.max(.6, Math.hypot(dcB.x - dcA.x, dcB.z - dcA.z)), ux = (dcB.x - dcA.x) / d, uz = (dcB.z - dcA.z) / d;
  const mx = (dcA.x + dcB.x) / 2, mz = (dcA.z + dcB.z) / 2, my = Math.max(dcA.y, dcB.y);
  DC.mid.set(mx, my, mz);
  // Roy 05.12 ("the camera jumps from one side to the other to set itself; take the dialogue from the side the character comes
  // from, so it only has to centre them"): the shot keeps the bearing the camera already has on the pair, turned only as far as
  // keeps the one nearer the camera from covering the other (TALK_OFF off the line through them). It used to come square-on to
  // the pair and turn back toward the camera by at most 35 degrees: walking straight up to someone, a swing of 55 degrees round them
  const cp = R.camera.position, a0 = Math.atan2(cp.x - mx, cp.z - mz), aX = Math.atan2(ux, uz), rel = wrapA(a0 - aX), side = Math.abs(rel) < Math.PI / 2;
  const offL = side ? Math.abs(rel) : Math.PI - Math.abs(rel), sg = rel < 0 ? -1 : 1;
  const aT = offL >= TALK_OFF ? a0 : aX + sg * (side ? TALK_OFF : Math.PI - TALK_OFF);
  const back = 7 + d * .55, hgt = 4.6 + d * .2, dist = Math.hypot(back, hgt - .95), e0 = Math.atan2(hgt - .95, back);
  // clear of anything solid between them and the camera (a roof, an awning, a wall): the nearest turn that sees both, then
  // the same from higher up (looking down over it), then further round, then in closer; never from under a roof (Corinth's
  // temple keeper stands under the colonnade: the only clear line in front was from inside its eaves, so the camera sat in
  // the roof tiles, while her open side was clear all the way); a talk with nowhere to film it from stays in the play view
  DC.grp.length = 0; DC.grp.push(p.rig, other);
  const ms = solidsNear(dcM.set(mx, my + 1, mz), dist + 3);
  const at = (a, e, k = 1) => dcP.set(mx + Math.sin(a) * Math.cos(e) * dist * k, my + .95 + Math.sin(e) * dist * k, mz + Math.cos(a) * Math.cos(e) * dist * k);
  let best = null, bt = -1;
  const tries = [[e0, [0, .3, -.3, .6, -.6, .9, -.9]], [.72, [0, .3, -.3, .6, -.6]], [e0, [1.2, -1.2, 1.5, -1.5]], [.72, [.9, -.9, 1.2, -1.2]], [.98, [0, .4, -.4, .8, -.8]], [1.2, [0, .6, -.6]]];
  const roofed = (q) => { dcU.copy(q); dcU.y += 5; if (segHit(q, dcU, ms)) return true; dcV.set(mx - q.x, 0, mz - q.z).setLength(.8).add(q); dcU.copy(dcV); dcU.y += 5; return segHit(dcV, dcU, ms); };
  search: for (const [e, das] of tries) for (const da of das) {
    if (roofed(at(aT + da, e))) continue;
    const t = seeFrom(DC.grp, dcP, ms);
    if (t === Infinity) { best = [aT + da, e, 1]; bt = Infinity; break search; }
    if (t > bt + .3) { bt = t; best = [aT + da, e, 1]; }
  }
  if (bt !== Infinity && best) { // in closer along the best line, as long as something is still in the way, down to ~4 m
    best[2] = 0;
    for (let k = Math.min(.9, (bt - .3) / dist); k >= .45; k -= .08) if (!roofed(at(best[0], best[1], k)) && seeFrom(DC.grp, dcP, ms) === Infinity) { best[2] = k; break; }
  }
  DC.mid.set(mx, my, mz); DC.d = d;
  if (!best || !best[2]) { DC.none = true; return false; }
  DC.none = false; const [a, e, k] = best;
  DC.dir.set(Math.sin(a), 0, Math.cos(a)); DC.dist = Math.cos(e) * dist * k; DC.hgt = .95 + Math.sin(e) * dist * k;
  return true;
}
function dialogCam(p) {
  const who = ui.speaker, live = !!who && who !== 'none';
  if (g.state !== 'play' || p.mounted || p.boat || g.walkTalk) return endDialogCam(); // walkTalk: lines said on the move (story.js)
  if (!live) { // between two lines (and a moment after the last): hold the shot
    if (DC.on && g.time - DC.lastLine < .45 && DC.other?.root?.parent) return shotOut();
    return endDialogCam();
  }
  let other = null;
  if (who === 'V') other = g.dlgPartner && g.time - g.dlgT < 25 && g.dlgPartner.root?.parent ? g.dlgPartner : dialogPartner(p);
  else other = speakerRig(who);
  if (!other || other === p.rig || !other.root.parent) return endDialogCam();
  if (who !== 'V' || !g.dlgPartner) g.dlgPartner = other;
  g.dlgT = g.time;
  other.root.getWorldPosition(dcB);
  const d = Math.hypot(dcB.x - p.pos.x, dcB.z - p.pos.z); if (d > 9 || d < .3) return endDialogCam();
  p.facing = Math.atan2(dcB.x - p.pos.x, dcB.z - p.pos.z);
  if (tradeKey(who) || tradeKey(keyOfRig(other))) return endDialogCam(); // a shop's talk: the follow camera
  // a new conversation, someone new to it standing away from the pair in the shot, or the pair walked off out of it
  const mx = (dcB.x + p.pos.x) / 2, mz = (dcB.z + p.pos.z) / 2;
  if (!(DC.on || DC.none && DC.other === other && g.time - DC.lastLine < 1) || Math.hypot(mx - DC.mid.x, mz - DC.mid.z) > (DC.other !== other ? 2.5 : 3)) frameTalk(p, other);
  DC.other = other; DC.lastLine = g.time;
  if (DC.none) return endDialogCam(); // (nowhere clear to film it from: the play view, which always sees her)
  DC.on = true;
  DC.spk = who === 'V' ? p.rig : other;
  return shotOut();
}
function shotOut() { // the shot's place, and its aim: most of the way from the middle of the pair to the one talking
  const M = DC.mid, s = DC.spk || DC.other;
  if (s?.root?.parent) s.root.getWorldPosition(dcS); else dcS.copy(M);
  const w = .72;
  dcL.set(M.x + (dcS.x - M.x) * w, M.y + .95, M.z + (dcS.z - M.z) * w);
  dcP.set(M.x + DC.dir.x * DC.dist, M.y + DC.hgt, M.z + DC.dir.z * DC.dist);
  // the frame left clear above the dialogue box: aim below their middle by as much as puts it at the centre of that part
  if ((DC.boxT ?? -9) < g.time - .5 || DC.boxT > g.time) {
    DC.boxT = g.time; const db = document.getElementById('dialog')?.getBoundingClientRect();
    DC.clear = db && db.height > 0 ? Math.min(.92, Math.max(.4, db.top / innerHeight)) : .68;
  }
  const dist = dcP.distanceTo(dcL), pitch = Math.asin(Math.min(1, (dcP.y - dcL.y) / dist));
  dcL.y -= (1 - DC.clear) * dist * Math.tan(THREE.MathUtils.degToRad(R.camera.fov / 2)) / Math.cos(pitch);
  return dcP;
}

// ---------------- round 30 (Roy): every move into and out of a talk or a scene eases in and out, never a snap ----------------
// The scene cameras (S.camTo), the follow camera catching up after a scene, the dialogue camera and the talk shots all
// move by exponential approach: it eases out, but sets off at full speed in a single frame (the "pop" Roy saw when the
// first talk with Roye ended and the camera swooped from the yard shot down behind her). What is drawn now follows that
// camera (its place and the point it looks at) as a critically damped spring on the gap, fed its speed, so a steady move
// carries through unchanged and only the starts and stops are rounded off: soft (w 4.2, and 2.8 for the long swoops into a talk shot and back behind her) in scenes and talks and for a
// moment after, tight (w 26, a few centimetres) in play. A real cut (the camera put somewhere new: more than 6 m in one
// frame, the view turned over 40 degrees, g.camCut, or a black screen) is still a cut.
const CE = { has: false, p: new THREE.Vector3(), pv: new THREE.Vector3(), l: new THREE.Vector3(), lv: new THREE.Vector3(), rp: new THREE.Vector3(), rl: new THREE.Vector3(), w: 26, calmT: 9 };
const ceLook = new THREE.Vector3(), ceF = new THREE.Vector3(), ceA = new THREE.Vector3(), ceB = new THREE.Vector3(), ceE = new THREE.Vector3(), ceEv = new THREE.Vector3();
function ceStep(x, xv, r0, r1, dt, w) { // the raw point went r0 -> r1 at a steady rate this frame; exact over the step at any frame rate
  const ex = Math.exp(-w * dt);
  ceB.subVectors(r1, r0).divideScalar(dt); // raw velocity
  ceE.subVectors(r0, x); ceEv.subVectors(ceB, xv); // the gap and how fast it grows
  ceA.copy(ceEv).addScaledVector(ceE, w); // e' + w e
  const e1 = ceF.copy(ceE).addScaledVector(ceA, dt).multiplyScalar(ex), e1v = ceEv.addScaledVector(ceA, -w * dt).multiplyScalar(ex);
  x.subVectors(r1, e1); xv.subVectors(ceB, e1v);
}
function camEase(dt, pos, look, dcOn) {
  if (!(dt > 0)) return;
  const talk = (ui.speaker && ui.speaker !== 'none') || ui.talking;
  const scene = g.cutscene || talk || dcOn || TF.w > .01 || g.cam.mode !== 'follow' || !g.cam.locked;
  CE.calmT = scene ? 0 : CE.calmT + dt;
  // round 33 (CAMERA): the dialogue camera and the way back from it are one soft spring (w 2.6): it sets off from rest the
  // moment a talk starts (the stiffness drops at once, never easing down from the play value while it already moves), its
  // shot changes are never taken for cuts, and afterwards it stiffens back to the play value step by step, not in one go
  const talkSoft = dcOn || g.time - DC.endT < 3.5;
  const glide = dcOn || (g.cam.mode === 'follow' && !g.cam.locked) || talkSoft; // (into a talk shot, or back down behind her after one: the long swoops)
  const wT = CE.calmT < .5 ? (talkSoft ? 2.6 : glide ? 2.8 : 4.2) : 26;
  if (wT < CE.w) CE.w = dcOn ? wT : CE.w + (wT - CE.w) * (1 - Math.exp(-dt * 8));
  else CE.w = Math.min(wT, CE.w + dt * (talkSoft ? 9 : 16) * (.4 + CE.w / 26));
  ceA.subVectors(look, pos).normalize(); ceB.subVectors(CE.rl, CE.rp).normalize();
  const cut = !CE.has || g.camCut || g.fadeV > .98 || (!talkSoft && (pos.distanceTo(CE.rp) > 6 || ceA.dot(ceB) < .77));
  g.camCut = false;
  if (cut) { CE.has = true; CE.p.copy(pos); CE.l.copy(look); CE.pv.set(0, 0, 0); CE.lv.set(0, 0, 0); CE.rp.copy(pos); CE.rl.copy(look); return; }
  // (a talk shot's change of place or aim is a step, not a speed to match: fed as one, a jump of 20 m in a frame would fling the
  // camera off at hundreds of metres a second, which is the jump Roy saw as a talk started; anything moving under 20 m/s is still followed)
  const aim = talkSoft ? camRoute(pos) : pos; // (around a roof or wall between where the camera is and where it is going)
  if (talkSoft) { if (aim.distanceTo(CE.rp) > 20 * dt) CE.rp.copy(aim); if (look.distanceTo(CE.rl) > 20 * dt) CE.rl.copy(look); }
  ceStep(CE.p, CE.pv, CE.rp, aim, dt, CE.w); ceStep(CE.l, CE.lv, CE.rl, look, dt, CE.w);
  CE.rp.copy(aim); CE.rl.copy(look);
  pos.copy(CE.p); look.copy(CE.l);
}
g.camEase = CE; // (for tests)
// round 33 (CAMERA): a talk shot and the play camera can stand on either side of a roof (Corinth's temple keeper waits under
// the colonnade; the play camera looks down on her over it): the straight glide between them went through the tiles. When
// the straight line is blocked the glide goes by a corner instead, along then down, or up then along, whichever has both
// legs clear, and heads straight for the shot as soon as the way is open (one spring throughout, so the turn is soft)
const RT = { wp: new THREE.Vector3(), on: false, t: -9, to: new THREE.Vector3(), ms: null, msT: -9, msC: new THREE.Vector3() };
const rtD = new THREE.Vector3(), rtA = new THREE.Vector3(), rtB = new THREE.Vector3(), rtM = new THREE.Vector3();
function segHit(a, b, ms) { // something solid on the straight line from a to b (looked for from both ends: faces are one-sided)
  rtD.subVectors(b, a); const l = rtD.length(); if (l < .3) return false; rtD.divideScalar(l);
  for (let i = 1; i < 16; i++) { const k = l * i / 16; if (g.world.ground(a.x + rtD.x * k, a.z + rtD.z * k) > a.y + rtD.y * k - .3) return true; }
  for (let s = 0; s < 2; s++) {
    if (s) rtD.negate(); tfRC.set(s ? b : a, rtD); tfRC.near = 0; tfRC.far = l;
    for (const h of tfRC.intersectObjects(ms, false)) {
      const o = h.object;
      if (o.isInstancedMesh) o.getMatrixAt(h.instanceId, tfIM); else if (o.isBatchedMesh) o.getMatrixAt(h.batchId, tfIM); else tfIM.identity(); // (batched: folk.js FOLKBATCH's crowd)
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if (tfIM.premultiply(o.matrixWorld).getMaxScaleOnAxis() * o.geometry.boundingSphere.radius < .5) continue;
      return true;
    }
  }
  return false;
}
function camRoute(to) {
  const p = CE.p;
  if (!CE.has) return to;
  if (g.time - RT.t < .1 && RT.to.distanceTo(to) < 1.5) return RT.on ? RT.wp : to; // (looked at ten times a second)
  RT.t = g.time; RT.to.copy(to);
  rtM.addVectors(p, to).multiplyScalar(.5); const r = p.distanceTo(to) / 2 + 4;
  if (!RT.ms || g.time - RT.msT > 1 || RT.msC.distanceTo(rtM) > 3) { RT.ms = solidsNear(rtM, r + 3); RT.msT = g.time; RT.msC.copy(rtM); }
  const ms = RT.ms;
  if (!segHit(p, to, ms)) { RT.on = false; return to; }
  if (RT.on && !segHit(p, RT.wp, ms) && !segHit(RT.wp, to, ms)) return RT.wp; // (still on its way to the corner)
  const hi = Math.max(p.y, to.y);
  rtA.set(to.x, hi, to.z); rtB.set(p.x, hi, p.z); // along at the higher height, then down; or up first, then along
  for (const w of [rtA, rtB]) if (!segHit(p, w, ms) && !segHit(w, to, ms)) { RT.wp.copy(w); RT.on = true; return RT.wp; }
  RT.on = false; return to; // (no corner clear either: straight, as before)
}
// (for tests: the camera went through something solid between two places)
g.camPathHit = (a, b) => { rtM.addVectors(a, b).multiplyScalar(.5); return segHit(a, b, solidsNear(rtM, a.distanceTo(b) / 2 + 3)); };

// ---------------- the near plane: round 22 (Roy), the camera saw inside their faces ----------------
// The 4 m near plane (kept far for the depth the outlines read) sliced the head of anyone the camera came closer to than
// that: a talk shot pulled in off a house wall (TF.clr goes down to 1.8 m), a story glide past her head. It comes in to
// clear whoever is that close, and goes back out after
const nfV = new THREE.Vector3();
// Roy 03.11: nothing may hide her or a cave sign (seethru.js): the cutout around them, set from the final camera
const sgGroups = [];
function seeThruTick(force) {
  sgGroups.length = 0;
  if (!g.world.realm) { for (const s of g.caveSigns?.list?.values() || []) sgGroups.push(s.g); if (g.bossCaves?.signGroups) sgGroups.push(...g.bossCaves.signGroups()); }
  seeThruFrame(g, R, sgGroups, force);
}
function nearFit(p) {
  const cp = R.camera.position; let nr = 4;
  const near1 = (r) => {
    if (!r?.root?.parent || !r.root.visible || !r.head) return;
    r.root.getWorldPosition(nfV); const s = r.root.scale.y || 1; nfV.y += 1.1 * s; // (a person's middle; 1.2 m round it holds the head and arms)
    const d = nfV.distanceTo(cp) - 1.2 * s; if (d < nr) nr = Math.max(.3, d);
  };
  near1(p?.rig); for (const r of Object.values(g.speakers || {})) near1(r); for (const n of Object.values(g.npcs || {})) near1(n?.rig);
  if (Math.abs(nr - R.camera.near) > .02) { R.camera.near = nr; R.camera.updateProjectionMatrix(); R.post.uniforms.cNear.value = nr; }
}

// ---------------- talk shots: the people talking in the very middle of the screen ----------------
// Roy (round 20, "super critical"): in every conversation the characters stand in the middle of the screen, across and
// up and down. Whatever camera the scene set up keeps its place; while a line is up its aim turns to the middle of the
// group (the speaker and whom they talk to, feet to heads), and the camera comes in or backs off along its own line of
// sight until the group just fills the space above the dialogue box.
const tfBox = new THREE.Box3(), tfV = new THREE.Vector3(), tfC = new THREE.Vector3(), tfE = new THREE.Vector3(), tfL = new THREE.Vector3();
const TF = { w: 0, c: new THREE.Vector3(), back: 0, has: false, grp: [], top: .75, topT: -9, yaw: 0, yawT: 0, clr: Infinity };
const UP = new THREE.Vector3(0, 1, 0);
g.talkShot = TF; // (for tests)
const tfB2 = new THREE.Box3();
const tfM = new THREE.Matrix4(), tfM2 = new THREE.Matrix4();
function boxSeen(o, inv) { // what of a rig can be seen (hidden outfits, stowed gear and helpers left out); inv: in that space
  if (!o.visible || o.userData.noFrame) return;
  if (o.isMesh && !o.userData.outline && o.geometry) {
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    tfBox.union(tfB2.copy(o.geometry.boundingBox).applyMatrix4(inv ? tfM2.multiplyMatrices(inv, o.matrixWorld) : o.matrixWorld));
  }
  for (const c of o.children) boxSeen(c, inv);
}
function rigBounds(r) { // feet-to-head height and reach of a rig, measured now and then (they crouch, kneel, rise)
  const b = r._tb ||= { t: -99, y0: 0, h: 1.9, rad: .45 };
  if (Math.abs(g.time - b.t) > 1.5) {
    b.t = g.time; r.root.updateMatrixWorld(true); tfBox.makeEmpty(); boxSeen(r.root); r.root.getWorldPosition(tfV);
    if (!tfBox.isEmpty() && tfBox.max.y - tfBox.min.y < 80) {
      b.y0 = tfBox.min.y - tfV.y; b.h = tfBox.max.y - tfBox.min.y;
      b.rad = Math.min(b.h * .35, Math.max(.3, Math.hypot(tfBox.max.x - tfBox.min.x, tfBox.max.z - tfBox.min.z) / 2));
    }
    if (r.head && b.h > 4.5) { // a giant's head, in its own space (it nods and turns): its middle and half its height
      tfM.copy(r.head.matrixWorld).invert(); tfBox.makeEmpty(); boxSeen(r.head, tfM);
      if (!tfBox.isEmpty()) { (b.hl ||= new THREE.Vector3()).addVectors(tfBox.min, tfBox.max).multiplyScalar(.5); r.head.getWorldScale(tfV); b.hs = (tfBox.max.y - tfBox.min.y) / 2 * tfV.y; }
    }
  }
  return b;
}
const tfRC = new THREE.Raycaster(), tfIM = new THREE.Matrix4(), tfP = new THREE.Vector3(), tfD = new THREE.Vector3();
// how far from the people in grp toward cam the camera can stand with nothing solid in between: the ground under the line,
// then the scene's meshes (their own bodies, and anything under a metre across, grass, pebbles, sparks, don't count)
const tfS = new THREE.Sphere();
function solidsNear(c, r) { // the scene's meshes that might stand within r of c
  const ms = [];
  g.scene.traverseVisible((o) => {
    if (!o.isMesh || o.userData.outline || (o.material?.transparent && o.material.opacity < .6 && !o.userData.stGhost)) return;
    if (!o.isInstancedMesh && !o.isBatchedMesh) {
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      tfS.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); if (tfS.center.distanceTo(c) - tfS.radius > r) return;
    }
    ms.push(o);
  });
  return ms;
}
function clearTo(grp, cam, ms) {
  let best = Infinity;
  for (const r of grp) {
    if (!r?.root) continue;
    const b = rigBounds(r); r.root.getWorldPosition(tfP);
    if (b.h > 4.5 && !r.frameWhole && r.head && b.hl) r.head.localToWorld(tfP.copy(b.hl)); else tfP.y += b.y0 + b.h * .75; // (its face; a person's chest)
    tfD.subVectors(cam, tfP); const l = tfD.length(); if (l < .5) continue; tfD.divideScalar(l);
    let t = l;
    for (let i = 1; i <= 16; i++) { const k = l * i / 16; if (g.world.ground(tfP.x + tfD.x * k, tfP.z + tfD.z * k) > tfP.y + tfD.y * k - .15) { t = k; break; } }
    tfRC.set(tfP, tfD); tfRC.near = .25; tfRC.far = t;
    for (const h of tfRC.intersectObjects(ms, false)) {
      const o = h.object; let own = false;
      for (let q = o; q && !own; q = q.parent) for (const x of grp) if (x?.root === q) { own = true; break; }
      if (own) continue;
      if (o.isInstancedMesh) o.getMatrixAt(h.instanceId, tfIM); else if (o.isBatchedMesh) o.getMatrixAt(h.batchId, tfIM); else tfIM.identity(); // (batched: folk.js FOLKBATCH's crowd)
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if (tfIM.premultiply(o.matrixWorld).getMaxScaleOnAxis() * o.geometry.boundingSphere.radius < .5) continue;
      t = h.distance; break;
    }
    best = Math.min(best, t);
  }
  return best;
}
// round 33 (CAMERA): how far from these rigs toward pos a camera sees them with nothing solid in between (story.js frames
// the prologue's yard with it); Infinity: nothing in the way at all
const sfP = new THREE.Vector3(), sfD = new THREE.Vector3();
function rayBlock(from, to, grp, ms) { // how far from `from` (a person) toward `to` (the camera) the first solid thing is (Infinity: nothing)
  // cast from the camera's end, as the eye looks: a wall's faces are drawn on the side the camera sees (one-sided), so a
  // line out from someone standing against or in a wall would pass out through it unseen
  sfD.subVectors(from, to); const l = sfD.length(); if (l < .5) return Infinity; sfD.divideScalar(l);
  for (let i = 1; i <= 16; i++) { const k = l * i / 16; if (g.world.ground(to.x + sfD.x * k, to.z + sfD.z * k) > to.y + sfD.y * k - .15) return l - k; }
  tfRC.set(to, sfD); tfRC.near = 0; tfRC.far = l - .3;
  let far = -1;
  for (const h of tfRC.intersectObjects(ms, false)) {
    const o = h.object; let own = false;
    for (let q = o; q && !own; q = q.parent) for (const x of grp) if (x?.root === q) { own = true; break; }
    if (own) continue;
    if (o.isInstancedMesh) o.getMatrixAt(h.instanceId, tfIM); else if (o.isBatchedMesh) o.getMatrixAt(h.batchId, tfIM); else tfIM.identity();
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    if (tfIM.premultiply(o.matrixWorld).getMaxScaleOnAxis() * o.geometry.boundingSphere.radius < .5) continue;
    far = Math.max(far, h.distance);
  }
  return far < 0 ? Infinity : l - far; // (the one nearest them)
}
// can a camera at pos see these people: each looked at from its head, chest and hips, and seen when at least two of the three
// are in clear view (a wall at their back or a column at their side hides one line, not the person). Infinity: all seen;
// else the distance to what is in the way
function seeFrom(rigs, pos, ms) {
  let best = Infinity;
  for (const r of rigs) {
    if (!r?.root) continue; r.root.getWorldPosition(tfV); const sc = r.root.scale.y || 1;
    let hid = 0, t = Infinity;
    for (const hy of [1.55, 1.15, .75]) { const k = rayBlock(sfP.set(tfV.x, tfV.y + hy * sc, tfV.z), pos, [r], ms); /* (the other one standing in front counts) */ if (k < Infinity) { hid++; t = Math.min(t, k); } }
    if (hid >= 2) best = Math.min(best, t);
  }
  return best;
}
g.shotClear = (rigs, pos) => {
  const c = new THREE.Vector3(); let n = 0; for (const r of rigs) if (r?.root) { r.root.getWorldPosition(tfV); c.add(tfV); n++; }
  return n ? seeFrom(rigs, pos, solidsNear(c.divideScalar(n), c.distanceTo(pos) + 3)) : Infinity;
};
function talkGroup(out) {
  out.length = 0;
  const who = ui.speaker, p = g.player;
  if (!who || who === 'none' || g.state !== 'play' || g.walkTalk) return out;
  const seen = (r) => r?.root?.parent && r.root.visible;
  const spk = speakerRig(who), vS = p && spk === p.rig;
  if (seen(spk)) out.push(spk);
  // V talks to whoever she was talking to (the last one to talk to her, or the nearest who can talk); anyone else to V
  if (spk && !vS && seen(spk)) { TF.last = spk; TF.lastT = g.time; }
  const other = !vS ? p?.rig : g.dlgPartner && g.time - g.dlgT < 25 && seen(g.dlgPartner) ? g.dlgPartner
    : TF.last && Math.abs(g.time - TF.lastT) < 30 && seen(TF.last) ? TF.last : dialogPartner(p);
  if (seen(other) && other !== spk) {
    if (!out.length) out.push(other);
    else { // only if they are in the scene: within a few of the speaker's own heights
      spk.root.getWorldPosition(tfV); other.root.getWorldPosition(tfC);
      const hs = rigBounds(spk).h, ho = rigBounds(other).h;
      // (a giant and V: the one talking fills the middle; framed together she would be a speck at its feet)
      if (Math.max(hs, ho) < 3 * Math.min(hs, ho) && Math.hypot(tfV.x - tfC.x, tfV.z - tfC.z) < Math.max(10, hs * 5, ho * 5)) out.push(other);
    }
  }
  return out;
}
function talkFrame(dt, dcOn) {
  // only two people talking face to face (Roy, round 22): not a cutscene's own shot, not a line in the middle of a
  // fight, and not a beast, a monster, a giant or a god twice her size
  const grp = dcOn && !g.cutscene && !g.storyFight ? talkGroup(TF.grp) : (TF.grp.length = 0, TF.grp);
  if (grp.length !== 2 || !grp.includes(g.player?.rig) || grp.some((r) => !r.armL || rigBounds(r).h > 3.4)) grp.length = 0;
  const on = grp.length > 0;
  TF.w += ((on ? 1 : 0) - TF.w) * (1 - Math.exp(-dt * (on ? 5 : 3)));
  if (!on) { TF.back *= Math.exp(-dt * 3); TF.clrHas = TF.aHas = false; if (TF.w < .002) { TF.w = 0; TF.has = false; TF.yaw = TF.yawT = 0; } return; }
  let y0 = Infinity, y1 = -Infinity, sx = 0, sz = 0;
  let big = false; const fresh0 = !TF.clrHas;
  // (a tall god beside her, Hades: he alone sets the height, so he fills the shot and she stands in it to her shoulders)
  const lead = grp.length > 1 ? grp.find((r) => r.frameWhole) : null;
  for (const r of grp) { // (a giant: its face in the middle, the rest of it below the box: framed whole it would be far off)
    const b = rigBounds(r); r.root.getWorldPosition(tfV);
    if (lead && r !== lead) { sx += tfV.x; sz += tfV.z; continue; }
    if (b.h > 4.5 && !r.frameWhole) { // by its head (a club raised over it is not its face; frameWhole: a tall god, shown whole)
      big = true; if (r.head && b.hl) r.head.localToWorld(tfV.copy(b.hl)); else tfV.y += b.y0 + b.h * .86;
      const hs = b.hl ? b.hs : b.h * .08; y0 = Math.min(y0, tfV.y - hs * 1.15); y1 = Math.max(y1, tfV.y + hs * 1.15); // its face
    } else { y0 = Math.min(y0, tfV.y + b.y0); y1 = Math.max(y1, tfV.y + b.y0 + b.h); }
    sx += tfV.x; sz += tfV.z;
  }
  // someone else in the shot mid-conversation (a giant answering V): a cut to the new shot, not a long swoop across
  const key = grp.length + (grp[0]?.root.id ?? 0) * 7 + (grp[1]?.root.id ?? 0) * 13, cut = TF.has && TF.w > .5 && key !== TF.key; TF.key = key;
  tfC.set(sx / grp.length, (y0 + y1) / 2, sz / grp.length);
  // (round 23, Roy: Philon's lines swung the camera back to his camp: a centre left from a talk far away is a cut, not a pan)
  if (!TF.has || TF.c.distanceToSquared(tfC) > 36) { TF.c.copy(tfC); TF.has = true; } else TF.c.lerp(tfC, 1 - Math.exp(-dt * 6));
  // how far back the camera has to be for the group to clear the dialogue box (and the screen's sides)
  const E = g.cam.pos, D = Math.max(.5, E.distanceTo(TF.c)), tn = Math.tan(THREE.MathUtils.degToRad(R.camera.fov / 2));
  tfE.subVectors(TF.c, E).normalize(); const rx = -tfE.z, rz = tfE.x, rl = Math.hypot(rx, rz) || 1;
  let hw = 0;
  for (const r of grp) { r.root.getWorldPosition(tfV); hw = Math.max(hw, Math.abs((tfV.x - TF.c.x) * rx + (tfV.z - TF.c.z) * rz) / rl + rigBounds(r).rad); }
  if (g.time - TF.topT > .5 || g.time < TF.topT) { // (the box's top edge, read twice a second)
    TF.topT = g.time; const db = document.getElementById('dialog')?.getBoundingClientRect();
    TF.top = db && db.height > 0 ? Math.min(.95, Math.max(.6, db.top / innerHeight)) : .75;
  }
  const fy = Math.max(.2, (TF.top - .5) * 2 - .06), need = Math.max(((y1 - y0) / 2 + .08) * Math.sqrt(1 - tfE.y * tfE.y) / (tn * fy), hw / (tn * R.camera.aspect * .9));
  // in or out along the scene's own line of sight until they fill the space above the box: every talk shot the same
  // size, whatever the scene set up (closer only so far, and out less in the halls below and never in caves and temples)
  // (never in toward a giant: the way in may run through the other one)
  const back0 = need < D ? (big ? 0 : -Math.min(D * .7, Math.max(0, D - 2.5), D - need)) : g.interiors?.cur ? 0 : Math.min(D * (g.world.realm ? 1 : 3), 150, need - D);
  // nothing solid between them and the camera (a house wall, a hill, a roof): looked at on each new shot and twice a
  // second. In the way: the camera goes round them (a little, then more, then to the other side) to the first spot that
  // sees them at the distance it wants, or the one that sees most and in past what is in the way
  if (cut || !TF.clrHas || Math.abs(g.time - TF.clrT) > .5) {
    const fresh = cut || !TF.clrHas; TF.clrT = g.time; TF.clrHas = true;
    const want = D + back0, t0 = performance.now();
    const test = (yaw) => {
      tfE.subVectors(E, TF.c).applyAxisAngle(UP, yaw).normalize(); if (back0 > 0 && tfE.y < .2) { tfE.y = .2; tfE.normalize(); }
      return clearTo(grp, tfL.copy(TF.c).addScaledVector(tfE, want), ms);
    };
    const ms = solidsNear(TF.c, want + 3);
    if (fresh) TF.yawT = 0;
    let t = TF.aOn ? Infinity : test(TF.yawT);
    if (t < want - .1 && !lead && (fresh || t < want * .8)) { // (Hades: the scene's own angle on him, in closer if a wall's behind)
      let by = TF.yawT, bt = t;
      for (const y of [.35, -.35, .7, -.7, 1.05, -1.05, 1.45, -1.45, 2.1, -2.1, Math.PI]) {
        const ty = test(y); if (ty > bt + .3) { bt = ty; by = y; } if (ty >= want - .1) break;
      }
      TF.yawT = by; t = bt;
    }
    TF.clr = t >= want - .1 ? Infinity : Math.max(1.8, t - .35); TF.clrMs = performance.now() - t0;
  }
  TF.yaw = cut || fresh0 ? TF.yawT : TF.yaw + (TF.yawT - TF.yaw) * (1 - Math.exp(-dt * 3));
  let back = back0; if (TF.clr < Infinity) back = Math.min(back, TF.clr - D);
  if (cut) { TF.c.copy(tfC); TF.back = back; } else TF.back += (back - TF.back) * (1 - Math.exp(-dt * 4));
  // a giant talking with its back or its cheek to the camera (a shot set up over its shoulder, or the camera backed off
  // past it): the camera goes round in front of its face, a little below it, from the side it was on, clear of the other
  const solo = big && grp.length === 1 && grp[0] !== g.player?.rig ? grp[0] : null;
  if (solo) frontShot(solo, Math.max(need, 6), cut || !TF.aHas); else TF.aOn = false;
  TF.aHas = !!solo;
  const aw = TF.aOn ? 1 : 0; TF.aw = cut ? aw : TF.aw + (aw - TF.aw) * (1 - Math.exp(-dt * 4));
}
const tfF = new THREE.Vector3(), tfRay = new THREE.Ray(), tfHit = new THREE.Vector3();
TF.ap = new THREE.Vector3(); TF.aw = 0; TF.aOn = false; TF.ay = 0;
function frontShot(r, dist, fresh) {
  const b = rigBounds(r);
  if (r.head && b.hl) r.head.localToWorld(tfF.copy(b.hl)); else { r.root.getWorldPosition(tfF); tfF.y += b.y0 + b.h * .86; }
  if (fresh) { // (decided once a line: the way its face looks, and how far round from that the camera stands)
    const e = (r.head || r.root).matrixWorld.elements, fa = Math.atan2(e[8], e[10]), E = g.cam.pos;
    const d = Math.atan2(Math.sin(Math.atan2(E.x - tfF.x, E.z - tfF.z) - fa), Math.cos(Math.atan2(E.x - tfF.x, E.z - tfF.z) - fa));
    TF.aOn = Math.abs(d) > 1.2;
    if (TF.aOn) {
      const s = Math.sign(d) || 1, boxes = [];
      for (const o of Object.values(g.speakers || {})) if (o !== r && o.root.visible && o.root.parent && rigBounds(o).h > 4.5) {
        o.root.updateMatrixWorld(true); tfBox.makeEmpty(); boxSeen(o.root); if (!tfBox.isEmpty()) boxes.push(tfBox.clone());
      }
      TF.ay = fa + s * .45;
      for (const k of [.45, .15, .75, -.15, -.45, -.75, 1.05, -1.05]) {
        const a = fa + s * k; tfRay.origin.copy(tfF); tfRay.direction.set(Math.sin(a) * .98, -.2, Math.cos(a) * .98).normalize();
        if (!boxes.some((bx) => tfRay.intersectBox(bx, tfHit) && tfHit.distanceTo(tfF) < dist)) { TF.ay = a; break; }
      }
    }
  }
  if (!TF.aOn) return;
  TF.ap.set(tfF.x + Math.sin(TF.ay) * dist * .98, tfF.y - dist * .2, tfF.z + Math.cos(TF.ay) * dist * .98);
  const gy = g.world.ground(TF.ap.x, TF.ap.z) + 1.2; if (TF.ap.y < gy) TF.ap.y = gy;
}

// ---------------- life: who looks at whom, who is talking ----------------
function speakerRig(who) {
  if (!who || who === 'none') return null;
  if (who === 'V') return g.player?.rig || (g.state === 'title' ? titleRig : null);
  const r = g.speakers?.[who];
  return r && r.root.visible && r.root.parent ? r : null;
}
const lookV = new THREE.Vector3();
function lifeSigns(p) {
  const spk = speakerRig(ui.speaker), talking = ui.talking ? spk : null, saying = ui._adv ? spk : null; // (saying: the line is on screen, typed or not: the face talks, models.js talkFace; a choice has no _adv)
  const spkPos = spk ? spk.root.getWorldPosition(lookV) : null;
  const near = (pos, r) => p && Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) < r;
  const listen = (rig, anim, pos) => {
    anim.talk = talking === rig; anim.say = saying === rig;
    anim.look = spk && spk !== rig ? spkPos : p && rig !== p.rig && near(pos, 7) ? p.pos : null;
  };
  for (const n of Object.values(g.npcs)) listen(n.rig, n.anim, n.pos);
  for (const a of g.allies) listen(a.rig, a.anim, a.pos);
  for (const x of g.extraRigs) listen(x.rig, x.anim, x.rig.root.position);
  if (p) {
    p.anim.talk = talking === p.rig; p.anim.say = saying === p.rig;
    let look = spk && spk !== p.rig ? spkPos : null;
    if (!look) for (const n of Object.values(g.npcs)) if (near(n.pos, 4)) { look = n.pos; break; }
    p.anim.look = look;
  }
}

// people in a conversation turn their whole body toward each other, not only their heads:
// the speaker faces V (V faces whoever she talks to), everyone listening faces the speaker
const ftA = new THREE.Vector3(), ftB = new THREE.Vector3();
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function faceTalk(dt) {
  const p = g.player;
  if (!p || g.state !== 'play' || !ui.speaker || ui.speaker === 'none' || g.walkTalk) return;
  const spk = speakerRig(ui.speaker); if (!spk) return;
  spk.root.getWorldPosition(ftA);
  const vSpeaks = spk === p.rig, k = Math.min(1, dt * 7);
  const seen = new Set();
  const turn = (rig, holder) => {
    if (!rig || seen.has(rig) || rig === p.rig || !rig.armL || rig.static || rig.noTurn || holder?.anim?.sit || holder?.mounted) return;
    seen.add(rig);
    const r = rig.root; if (r.parent !== g.scene) return;
    r.getWorldPosition(ftB);
    const involved = rig === spk || rig === g.dlgPartner;
    if (!involved && Math.hypot(ftB.x - p.pos.x, ftB.z - p.pos.z) > 7) return;
    // the speaker and V's partner look at V; bystanders look at whoever is talking
    const tx = rig === spk || vSpeaks ? p.pos.x : ftA.x, tz = rig === spk || vSpeaks ? p.pos.z : ftA.z;
    if (Math.hypot(tx - ftB.x, tz - ftB.z) < .4) return;
    const ang = Math.atan2(tx - ftB.x, tz - ftB.z);
    r.rotation.y += wrapPi(ang - r.rotation.y) * k;
    if (holder && 'facing' in holder) holder.facing = r.rotation.y;
  };
  for (const n of Object.values(g.npcs)) turn(n.rig, n);
  for (const a of g.allies) turn(a.rig, a);
  if (g.villagers) for (const n of g.villagers.values()) turn(n.rig, n);
  for (const x of g.extraRigs) turn(x.rig, x);
  for (const r of Object.values(g.speakers)) turn(r, null);
}

// ---------------- speaker portrait ----------------
// The portrait is shot again only when the speaker changes or every PORTRAIT_EVERY s; a shot that came out empty (the rig not
// drawn yet: portraitBlank reads a few pixels back) is taken again, up to 20 frames.
const PORTRAIT_EVERY = 1.5;
const pv = new THREE.Vector3(), pq = new THREE.Quaternion(), pdir = new THREE.Vector3(), pscale = new THREE.Vector3();
let portraitKey = null;
let shotRig = null, shotWho = null, shotT = -9, shotRetry = 0;
const shotPx = new Uint8Array(4);
ui.portraitShots = 0;
g.portraitCam = RP.camera;
function portraitBlank() {
  try {
    const gl = RP.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    for (const [x, y] of [[.5, .5], [.5, .35], [.4, .6], [.6, .6], [.5, .75], [.35, .45], [.65, .45]]) {
      gl.readPixels(Math.floor(w * x), Math.floor(h * y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, shotPx);
      if (shotPx[3] > 0) return false;
    }
    return true;
  } catch { return false; }
}
// one shot of rig: on the portrait layer, eyes open and mouth at rest (put back after), the camera before the face
function shootPortrait(rig) {
  if (!portraitKey) { portraitKey = new THREE.DirectionalLight('#fff1dc', 1.3); portraitKey.layers.set(1); g.scene.add(portraitKey, portraitKey.target); }
  const root = rig.root, head = rig.hHead || rig.head, undo = [];
  const set = (o, k, v) => { const was = o[k]; if (was !== v) { o[k] = v; undo.push(() => { o[k] = was; }); } };
  root.traverse((o) => { if (!o.layers.isEnabled(1)) { o.layers.enable(1); undo.push(() => o.layers.disable(1)); } });
  if (rig.eyes) for (const e of rig.eyes) set(e.scale, 'y', 1);
  if (rig.mouth && rig.mouthH != null) set(rig.mouth.scale, 'y', rig.mouthH);
  if (rig.hdLips) for (const l of rig.hdLips) set(l.scale, 'y', 1);
  const px = rig.hd?.px;
  if (px) {
    for (const [open, shut] of px.lids) { set(open, 'visible', true); set(shut, 'visible', false); }
    set(px.mouth[0], 'visible', true); set(px.mouth[1], 'visible', false);
    for (const m of px.mouth) set(m.scale, 'y', 1);
  }
  if (rig.head && rig.mouth && rig.armL) { set(rig.head.rotation, 'x', 0); set(rig.head.rotation, 'y', 0); }
  const rb = root.userData.rb; set(root.userData, 'rbPause', true); if (rb) set(rb, 'culled', false);
  root.updateMatrixWorld(true);
  const anchor = head || root;
  anchor.getWorldPosition(pv); anchor.getWorldScale(pscale);
  const sc = head ? pscale.y : .75;
  pv.y += (head ? .2 : .4) * sc;
  root.getWorldQuaternion(pq);
  pdir.set(-.45, .1, 1).normalize().applyQuaternion(pq);
  RP.camera.position.copy(pv).addScaledVector(pdir, 7 * sc);
  RP.camera.lookAt(pv.x, pv.y - .06 * sc, pv.z);
  portraitKey.position.copy(RP.camera.position).add(pdir.set(-2, 3, 0).applyQuaternion(pq)); portraitKey.target.position.copy(pv);
  const bg = g.scene.background; g.scene.background = null;
  const fog = g.scene.fog; g.scene.fog = null;
  try { RP.render(g.scene); }
  finally { g.scene.background = bg; g.scene.fog = fog; for (let i = undo.length - 1; i >= 0; i--) undo[i](); root.updateMatrixWorld(true); }
  ui.portraitShots++;
}
function renderPortrait() {
  const rig = !ui.dialog.classList.contains('hidden') && ui.speaker ? speakerRig(ui.speaker) : null;
  ui.showPortrait(!!rig, ui.speakerColor);
  if (!rig || !g.scene) return;
  const now = g.time || 0, same = shotRig === rig && shotWho === ui.speaker && now - shotT < PORTRAIT_EVERY;
  shotT = now;
  if (same && !shotRetry) return;
  if (!same) { shotRig = rig; shotWho = ui.speaker; shotRetry = 20; }
  shootPortrait(rig);
  shotRetry = portraitBlank() ? shotRetry - 1 : 0;
}

// ---------------- map and satchel ----------------
function openMap() {
  if (g.world.realm) { ui.toast(t(TX.noMapHere), 2500); return; } // (Roy 07.11: on the starting island the map opens too and shows the island alone: maps.js isleShown)
  g.map.open({
    onPick: (wp) => fastTravel(wp),
    travelCost: { id: 'drachma', n: FAST_TRAVEL_FEE, name: ITEMS.drachma.name, icon: iconFor('drachma') }, // (Roy 19.11: the price on the map's "Travel here")
    onGround: cheatOn(g, 'tp') ? (x, z) => mapTeleport(g, x, z, closeMap, { town: true }) : g.staff?.tpMode && staffAny() ? (x, z) => { const q = townSpot(g, x, z) || { x, z }; g.staff.logTp(q.x, q.z); mapTeleport(g, q.x, q.z, closeMap); } : null, // (STAFF: "/tp" alone, online/staff.js; the server logs it)
    groundHint: t(CX.tpHint), // code 20
  });
}
function closeMap() { ui.closeMap(); clock.getDelta(); clearEdges(); }
// Roy 19.11 ("make teleporting to a city cost 700 money"): a waystone's fast travel (the only way a player teleports to a town;
// free until now) costs FAST_TRAVEL_FEE drachmas. The map's "Travel here" shows the price (ui.js showPop, opts.travelCost); with
// less in the purse she is told so (the satchel's "Not enough drachmas: 700 needed.") and stays; the drachmas go only when the
// journey starts. Campaign: from the satchel. Online: the server takes them from the character's purse (g.fastTravelPay,
// js/online/travelfee.js: rpc fast_travel_pay) and the purse here follows its answer. Not charged: the staff's /warp /tp and the
// map's code-20 click (mapTeleport), deaths, the story's and quests' own moves, doors, portals, ferries, dungeons.
const FAST_TRAVEL_FEE = 700;
g.fastTravelFee = FAST_TRAVEL_FEE;
let travelPaying = false;
async function payFastTravel() {
  const H = g.hero, fee = FAST_TRAVEL_FEE;
  const broke = () => { ui.toast(satFmt(SAT.TX.noMoney, { p: fee.toLocaleString('en-US') }), 3500); audio.sfxPlay('ui'); return false; };
  if (H.count('drachma') < fee) return broke();
  if (g.fastTravelPay) { const r = await g.fastTravelPay(fee); if (r === 'broke') return broke(); return !!r; }
  H.takeItem('drachma', fee); g.syncHud?.(true);
  return true;
}
async function fastTravel(wp) {
  closeMap();
  if (g.inCombat() || g.storyFight || g.enemies.some((e) => e.state === 'chase' && e.pos.distanceTo(g.player.pos) < 20)) { ui.toast(t(TX.noTravelFight), 3000); return; } // round 30 (Roy): no fast travel in a fight
  if (travelPaying) return;
  travelPaying = true;
  try { if (!(await payFastTravel())) return; } finally { travelPaying = false; }
  g.cutscene = true; audio.sfxPlay('fast_travel');
  await fade(1, .5);
  // Roy 3.11: a town's waystone brings her into the town itself, the middle of its square (the stone stands on the square's
  // edge); a waystone out of town (none at present) by the stone as before
  const sq = townSpot(g, wp.x, wp.z);
  await teleport(sq ? sq.x : wp.x + 2.5, sq ? sq.z : wp.z + 2.5);
  if (sq) { const p = g.player; g.world.resolve(p.pos, p.radius); p.snapGround(); p.facing = Math.atan2(wp.x - sq.x, wp.z - sq.z); }
  g.cutscene = false; fade(0, .7); autosave();
}
g.fastTravel = fastTravel;
g.invData = () => invData(); // (BETA ONLINE JOBS: jobs.js refreshes the open satchel)
g.openInv = (tab, o) => openInv(tab, o); g.closeInv = () => closeInv(); // (BETA ONLINE trade: the satchel opens beside the trade window, trade.js)
function invData() {
  const H = g.hero;
  return {
    hero: { level: H.level, hp: H.hp, maxHp: H.maxHp, mp: H.mp, maxMp: H.maxMp, exp: H.exp, expNext: H.expNext, power: H.stats.power, guard: H.stats.guard },
    weapons: H.weapons.map((id) => ({ ...WEAPONS[id], id, copies: H.copies(id), icon: iconFor(id), equipped: id === H.weapon && !H.bare, locked: !H.canWield(id), lockWhy: H.lockText?.(id) || null, reqs: g.jobs?.gearReqs?.(id) || null, weak: g.jobs?.weaponWeak?.(id) ? g.jobs.weakText(id) : null, isNew: H.newWeapons.has(id), specialText: specialText(WEAPONS[id].special) })), // (weak: BETA ONLINE JOBS, spec 3.8)
    equipped: H.bare ? null : H.weapon, weaponStyle: H.W.style, // (bare: no weapon yet, the hand slot is empty)
    offWeapon: H.offWeapon?.() || null, // combat93: a second weapon in the off hand (rpg.js Hero.equipOff, level 70)
    gear: [...H.gearOwned.map((id) => ({ ...GEAR[id], id, copies: H.copies(id), icon: iconFor(id), equipped: H.gear[GEAR[id].slot] === id, locked: !H.canWear(id), lockWhy: H.lockText?.(id) || null, reqs: g.jobs?.gearReqs?.(id) || null, weak: g.jobs?.gearWeak?.(id) ? g.jobs.weakText(id) : null, isNew: H.newGear.has(id) })), ...(g.vehicles?.mountList?.() || [])], // round 30: the mounts (vehicles.js, mounts.js)
    equippedGear: { ...H.gear, mount: g.vehicles?.equipped || null },
    items: Object.entries(H.items).filter(([, n]) => n > 0).map(([id, n]) => ({ ...ITEMS[id], id, icon: iconFor(id), count: n })),
    skills: Object.values(SKILLS).filter((s) => !g.campOld || g.campOld(s.id) === s.id).map((s) => { const has = H.skills.includes(s.id), jl = has && g.jobs?.skillLock?.(s.id), ll = has && !jl && levelLocked(s, H.level); return { ...s, icon: iconFor(s.id), learned: has && !jl && !ll, unlocked: has && !jl && !ll, note: jl ? g.jobs.lockText(s.id) : ll ? lockLvlText(s) : has ? null : s.source, slot: H.slots.indexOf(s.id) }; }) // (ll: Roy 05.11, owned under the level it opens at now: grey, "opens at level 10") // (jl: BETA ONLINE JOBS, a skill of another job stays known but grey, spec 7.3 / 17.4)
      .sort((a, b) => (b.learned - a.learned) || ((a.ult ? 1 : 0) - (b.ult ? 1 : 0)) || ((a.rank || 0) - (b.rank || 0)) || ((a.unlock || 1) - (b.unlock || 1))),
    slots: H.slots.slice(),
    keys: input.touch ? undefined : H.slots.map((_, i) => actionKey('skill' + i)), // each skill place's key as the player bound it (keys.js); touch: the arc's I..IV
    bar: input.touch ? undefined : barSlots(), // round 30: the places the bar shows (every bound skill)
    bindKeys: !input.touch, // round 23: BIND opens the keyboard window; the touch arc keeps the place picker
    quests: g.quests.list(),
    story: !isOnline() && g.story?.view ? g.story.view() : null, // Roy 01.12: the quests window's Story section (campaign only)
    mounts: g.vehicles?.mountCollection?.() || null, // round 33: all nine mounts, owned or not (the satchel's Mounts section)
    bag: Object.fromEntries(SAT.BAG.tabs.map((k) => [k, { used: SAT.used(H, k), cap: SAT.cap(H, k), next: SAT.rowPrice(SAT.rows(H, k)) }])), // Roy 29.10: each tab's slots
    setStatus: setStatus(H), // round 33: the sets she wears (catalog.js): pieces, bonus %, next threshold, passive
  };
}
// round 33 (spec §20-22): the skills window (K), its own window now. Binding is the satchel's old binding, unchanged.
function skillData() {
  const H = g.hero, d = invData();
  // v31: the Path of Ascent's skills that are not taught yet (their behaviour is still a placeholder) are shown in the tree, locked
  const soon = CATALOG.filter((e) => !SKILLS[e.id] && !g.campOld).map((e) => ({ ...catSkill(e), icon: iconFor(e.id), learned: false, unlocked: false, soon: true, note: null, slot: -1 }));
  return { level: H.level, ...(g.noLevels ? { gate: H.gateLevel } : {}), skills: [...d.skills, ...soon], slots: d.slots, keys: d.keys, bar: d.bar, bindKeys: d.bindKeys, cds: H.cds }; // (gate: Roy 05.12, the campaign's chapter gate: the story over opens every skill, rpg.js gateLevel)
}
function openSkillsWin() {
  const H = g.hero; if (!H || g.state !== 'play' || g.cutscene) return;
  if (g.divine) { import('./divine/draft.js').then((m) => m.togglePaths(g)).catch((e) => console.warn('divine ui', e)); return; } // Roy 05.12 (campaign only): the Divine Paths window
  ui.openSkills({
    data: skillData,
    onAssignSkill: (id, slot) => { if (slot === 3) { if (!SKILLS[id]?.ult || !H.skills.includes(id)) return false; H.setUlt(id); } else { if (SKILLS[id]?.ult) return false; H.assign(slot, id); } syncHud(true); autosave(); },
    onBindSkill: (id) => openKeys(id),
    onKeys: () => openKeys(),
    onCast: (id) => (g.state === 'play' && !g.cutscene && !g.paused ? g.castSkillId(id) : false),
  });
}
ui.onOpenSkills = openSkillsWin;
function openInv(tab, o) { ui.openInventory({ ...invOpts(tab), ...o }); } // (o: the caller's own options, the shop dock's)
function invOpts(tab) {
  const H = g.hero;
  return {
    tab: tab || 'weapons', data: invData(),
    onEquip: (id) => {
      if (!H.canWield(id)) { ui.toast(t(H.lockText?.(id) || TX.needLevel(WEAPONS[id].minLevel)), 2500); return; } // (lockText: online staff-only pieces, js/online/staff.js)
      g.player.equip(id); H.newWeapons.delete(id); audio.sfxPlay('equip');
      ui.refreshInventory(invData()); syncHud(true); autosave();
    },
    onEquipOff: (id) => { // combat93 (Roy's combat spec 9): a weapon into the off hand (null: out of it); the rule's reason when it does not take
      if (!H.equipOff(id)) { const r = H.lastRefusal, x = r === 'needLevel' ? TX.needLevel(forgedWeapon(id)?.minLevel || 1) : EQUIP_TEXT[r]; if (x?.he) ui.toast(t(x), 3200); return false; }
      g.player.wearGear(); audio.sfxPlay('equip'); ui.refreshInventory(invData()); syncHud(true); autosave();
    },
    onUnequip: () => { // body76 (Roy 10.11): the weapon in hand back into the satchel; she is left bare-handed (rpg.js Hero.unarm)
      if (H.bare || !g.player?.unequip?.()) return false;
      audio.sfxPlay('equip'); ui.refreshInventory(invData()); syncHud(true); autosave();
    },
    onDiscard: (id) => { // found weapons can be thrown away so the satchel doesn't overflow
      if (!WEAPONS[id]?.forged || id === H.weapon) return false;
      H.loseCopies(id, 1);
      ui.refreshInventory(invData()); autosave();
    },
    onBuyRow: (tab) => { // Roy 29.10: another row of 8 slots for a tab, for drachmas (satchel.js rowPrice); online the purse reaches the server with the save (progress.js)
      const H = g.hero, r = SAT.buyRow(H, tab), num = (x) => Number(x).toLocaleString('en-US');
      if (!r.ok) { ui.toast(r.why === 'money' ? satFmt(SAT.TX.noMoney, { p: num(r.price) }) : satFmt(SAT.TX.maxed, { c: num(SAT.cap(H, tab)) }), 3500); return r; }
      ui.toast(satFmt(SAT.TX.bought, { c: num(SAT.cap(H, tab)), tab: t(SAT.TAB_NAME[tab]) }), 3500); audio.sfxPlay('pickup');
      ui.refreshInventory(invData()); syncHud(true); autosave(); return r;
    },
    onToss: (id, n) => g.toss.toss(id, n), tossInfo: (id) => ({ block: g.toss.tossBlock(id), have: g.toss.have(id), valuable: g.toss.valuable(id) }), // Roy 29.10: dragged out of the satchel onto the world (toss.js)
    onEquipGear: (id, slot) => {
      if (MOUNTS[id] || slot === 'mount') { if (!g.vehicles.equipMount(MOUNTS[id] ? id : null)) return false; audio.sfxPlay('equip'); ui.refreshInventory(invData()); autosave(); return; } // round 30: the Mount slot
      if (id && !H.canWear(id)) { ui.toast(t(H.lockText?.(id) || TX.needLevel(GEAR[id].minLevel)), 2500); return false; }
      if (!H.wear(id, typeof slot === 'string' ? slot : null)) { if (H.lastRefusal && EQUIP_TEXT[H.lastRefusal]?.he) ui.toast(t(EQUIP_TEXT[H.lastRefusal]), 3200); return false; } // round 33: the hands rule says why
      g.player.wearGear(); audio.sfxPlay(audio.has?.('gear_equip') === false ? 'equip' : 'gear_equip');
      ui.refreshInventory(invData()); syncHud(true); autosave();
    },
    onUse: (id) => {
      if (g.onUseItem?.(id)) { ui.closeInventory?.(); return false; } // BETA ONLINE: an online module's own readable item (js/online/craft/: the torn chart)
      if (id === 'treasure_map' || id === 'lore_scroll') { ui.closeInventory?.(); (id === 'treasure_map' ? readTreasureMap : readScroll)(); return false; }
      if (id === 'exp_potion') { const ok = g.expPotion.drink(); ui.refreshInventory(invData()); return ok ? undefined : false; } // Roy 29.10 (exppotion.js)
      { const P = parsePotion(id); if (P) usePotion(P.kind, id); } ui.refreshInventory(invData()); // (any tier, straight from the Use tab)
    },
    onAssignSkill: (id, slot) => { if (slot === 3) { if (!SKILLS[id]?.ult || !H.skills.includes(id)) return false; H.setUlt(id); } else { if (SKILLS[id]?.ult) return false; H.assign(slot, id); } ui.refreshInventory(invData()); syncHud(true); autosave(); },
    onBindSkill: (id) => openKeys(id),
    onBindItem: (id) => openKeys(null, id), // Roy 09.11: the satchel's "Put on a key" (the keyboard / pad way)
    onKeys: () => openKeys(),
    onTrack: (id) => { const ok = g.quests.track(id); if (ok) { ui.setTracker(g.quests.trackerRows()); autosave(); } return ok; },
  };
}
function closeInv() { ui.closeInventory(); clock.getDelta(); clearEdges(); }
ui.mapBtn.onclick = () => { if (g.state === 'play' && !g.cutscene) ui.mapOpen ? closeMap() : openMap(); };
ui.invBtn.onclick = () => { if (g.state === 'play' && !g.cutscene) ui.invOpen ? closeInv() : openInv(); };
ui.onSkill = (i) => { if (g.state === 'play' && !g.cutscene && !g.paused) castFromSlot(i); };
ui.onPotion = (i) => { if (g.state === 'play' && !g.cutscene && !g.paused) usePotion(i === 1 ? 'mp' : 'hp'); };

// ---------------- key bindings (round 23, Roy) ----------------
// BIND next to a skill opens the keyboard window holding that skill; the pause menu and the skills window open it to remap
// anything. The table is keys.js; which skill sits in which of the six places is the hero's (rpg.js slots).
function describeAction(a) {
  const A = ACTION[a]; if (!A) return null;
  if (A.group === 'quick') { // Roy 09.11: a quick slot: its item or its default action
    const e = g.bar?.get(A.quick); if (!e) return { name: KX.emptySlot, short: '', pi: null, empty: true };
    if (e.k === 'a') return describeAction(e.id);
    const it = ITEMS[e.id]; return { name: it?.name || { en: e.id }, short: '', icon: itemIconUrl(e.id), pi: parsePotion(e.id) ? undefined : 'potion', color: it?.color };
  }
  if (A.group !== 'skill') return A;
  const th = g.divine?.thingAt(A.slot); // (Roy 06.12, campaign: a cell's item or action)
  if (th) { if (th[0] === 'a') return describeAction(th.slice(2)); const it = ITEMS[th.slice(2)]; return { name: it?.name || { en: th }, short: '', icon: itemIconUrl(th.slice(2)), pi: 'potion', color: it?.color }; }
  const id = g.hero?.slots[A.slot], s = id && SKILLS[id];
  if (!s) return { name: KX.emptySlot, short: '', pi: null, empty: true };
  return { name: s.name, short: '', icon: skillIconFor(id, weaponCat(g.hero, itemInfo)) || skillIconOf(id) || null, pi: 'bolt', color: s.color };
}
// actions the tray can hold: every fixed action, and the skill places that hold a skill (round 30: however many there are)
const bindable = () => [...Object.keys(ACTION).filter((a) => ACTION[a].group !== 'skill'), ...(g.hero?.slots || []).map((id, i) => (id || g.divine?.thingAt(i) ? 'skill' + i : null)).filter(Boolean), ...(g.bar?.list() || []).map((e, i) => (e && e.k === 'i' ? 'quick' + i : null)).filter(Boolean)]; // (a quick slot holding an action mirrors that action's own key: it has none of its own to wait for)
// put a learnt skill on a key (round 30, Roy: unlimited places, any key). The key's own action, if it has one, goes to the tray
// (keys.place hands it back when it is left with no key); a skill already on that key leaves the bar for this one, and its
// cooldown stays with it (H.cds is by skill, not by place). An ultimate always goes to place 3, so only one is ever on a key.
function bindSkill(id, code) {
  const H = g.hero, s = SKILLS[id];
  if (!H || !s || !H.skills.includes(id) || !code || keys.isLocked(code)) return { ok: false };
  const onSlot = skillSlotOf(keys.actionOf(code));
  let n, out = null;
  const free = (i) => { if (i < 0) return; H.slots[i] = null; for (const c of keys.keysOf('skill' + i)) if (c !== code) keys.clear(c); }; // a place left empty gives up its keys
  if (s.ult && !s.campCP) { // (a Divine Paths ultimate, campaign: a card of her loadout like the others, divine/runtime.js; place 3 stays RISE's)
    n = 3; if (H.ult !== id) { out = H.ult; H.setUlt(id); }
    if (isRegSlot(onSlot) && H.slots[onSlot]) { out = H.slots[onSlot]; H.slots[onSlot] = null; } // the regular skill on that key is replaced
  } else {
    const was = H.slots.indexOf(id);
    if (isRegSlot(onSlot)) { // that key holds a regular place: this skill takes it (and leaves its old one)
      n = onSlot; if (was !== n) { out = H.slots[n]; if (was >= 0) free(was); H.assign(n, id); }
    } else { n = was >= 0 ? was : H.newSlot(); H.assign(n, id); } // a fixed action, the ultimate or nothing on that key: a place of its own
  }
  const displaced = keys.place('skill' + n, code, { only: true });
  return { ok: true, slot: n, displaced: displaced && skillSlotOf(displaced) >= 0 && !H.slots[skillSlotOf(displaced)] ? null : displaced, out: out && out !== id ? SKILLS[out]?.name : null };
}
g.bindSkill = bindSkill;
// ---------------- the bar takes everything (Roy 09.11; quickbar.js, dragdrop.js) ----------------
const itemIconCache = {};
function itemIconUrl(id) { if (itemIconCache[id]) return itemIconCache[id]; iconFor(id).then((u) => { if (u) { itemIconCache[id] = u; syncHud(true); redrawKeyboard(); } }).catch(() => {}); return null; }
// itemicons (Roy 19.11): an icon first given as its stand-in and drawn properly later (weapons.js iconFor, "so:icon") takes its place on the bar and the keys screen
document.addEventListener('so:icon', (ev) => { const { url, ids } = ev.detail || {}; let hit = false; for (const k of ids || []) if (k in itemIconCache) { itemIconCache[k] = url; hit = true; } if (hit) { syncHud(true); redrawKeyboard(); } });
// a draught, the EXP potion, a map or scroll: what the Use tab does with it
function useBarItem(id) {
  if (g.state !== 'play' || g.cutscene || g.paused) return false;
  if (!g.hero.count(id)) { audio.sfxPlay('ui'); return false; }
  if (id === 'treasure_map' || id === 'lore_scroll') { (id === 'treasure_map' ? readTreasureMap : readScroll)(); return true; }
  const P = parsePotion(id); if (P) { usePotion(P.kind, id); return true; }
  if (id === 'exp_potion') { const ok = g.expPotion.drink(); syncHud(true); return !!ok; }
  if (g.onUseItem?.(id)) return true;
  audio.sfxPlay('ui'); return false;
}
// a default action on a quick slot, clicked: once (a held one a moment; sprint toggles, as the controller's button does)
function pulseAct(a) {
  if (g.state !== 'play' || g.cutscene || g.paused || !ACTION[a]) return false;
  switch (a) {
    case 'up': case 'down': case 'left': case 'right': return false;
    case 'sprint': input.sprintHeld = !input.sprintHeld; return true;
    case 'block': input.blockHeld = true; setTimeout(() => { if (!held('block')) input.blockHeld = false; }, 650); return true;
    case 'attack': pressEdge('attack'); return true;
    default: pressEdge(a); return true;
  }
}
function barView() {
  const H = g.hero, out = [];
  for (const i of barSlots()) {
    const id = H.slots[i], s = id && SKILLS[id];
    const th = g.divine?.thingAt(i), te = th && thingEntry(th, i); // (Roy 06.12, campaign: a cell's item or action)
    if (te) { out.push({ zone: 'S', i, id: th, empty: false, name: te.name, icon: te.icon, pi: te.pi, short: te.short, key: keys.keyOf('skill' + i), count: te.count, color: te.color }); continue; }
    out.push({ zone: 'S', i, id: id || '', empty: !s, name: s?.name, icon: s ? skillIconFor(id, weaponCat(H, itemInfo)) || skillIconOf(id) || null : null, key: keys.keyOf('skill' + i), color: s?.color });
  }
  if (g.divine) return out; // (the campaign: no fixed potion part, no quick slots: the cells hold them)
  for (const p of [0, 1]) out.push({ zone: 'P', i: p, id: 'potion' + p, empty: false, name: ACTION['potion' + p].name, pi: p ? 'potion-mp' : 'potion', key: keys.keyOf('potion' + p) });
  for (const q of g.bar.view()) out.push({ zone: 'Q', i: q.i, id: q.id, empty: false, name: q.name, icon: q.icon, pi: q.pi, short: q.short, key: q.key, count: q.count });
  return out;
}
g.barView = barView;
g.bar = createBar(g, {
  keys, ACTION, ITEMS, SKILLS, skillSlotOf, quickSlotOf, parsePotion, hero: () => g.hero, bindSkill,
  useItem: useBarItem, pulse: pulseAct, sync: () => syncHud(true), save: () => autosave(), keysChanged: (q) => keysChanged(q),
  toast: (m) => ui.toast?.(typeof m === 'string' ? m : t(m), 2200), iconOf: (k, id) => itemIconUrl(id),
  freePlace: (i) => { const H = g.hero; if (H.slots[i]) return; for (const c of keys.keysOf('skill' + i)) keys.clear(c); },
});
ui.barApi = g.bar;
// Roy 06.12, later (CAMPAIGN ONLY): the bar's 20 cells (js/divine/state.js) take a skill, a draught, an item or an action alike: a drop on a
// cell (zone S, data-bi its place) puts it there through the Divine Paths loadout (moving it, or swapping with what was there); online
// and every other zone keep quickbar.js as before
const CELL_UNSAFE = L('אפשר לשנות כישורים רק מחוץ לקרב ובמקום בטוח.', 'Skills can be changed only out of combat, in a safe moment.');
const cellVal = (p) => { // what a dragged thing puts in a cell: { v, from } or { why }
  const n = g.bar.norm(p), D = g.divine.state;
  if (n.t === 'skill') return g.hero?.skills.includes(n.id) ? { v: n.id } : { why: DX.notLearnt };
  if (n.t === 'S') { const c = g.divine.cellOf(n.i), v = D.load.bar[c]; return v ? { v, from: c } : { why: DX.refuse }; }
  if (n.t === 'item') return { v: 'i:' + n.id };
  if (n.t === 'act') return { v: 'a:' + n.id };
  if (n.t === 'Q') { const e = g.bar.get(n.i); return e ? { v: e.k + ':' + e.id } : { why: DX.refuse }; }
  return { why: n.why || DX.refuse };
};
const cellPut = (v, place) => { const r = g.divine.equip(v, 'bar', g.divine.cellOf(place)); if (r) return { ok: false, why: r === 'unsafe' ? CELL_UNSAFE : DX.wrongSlot }; keysChanged(true); return { ok: true }; };
const cellsApi = {
  ...g.bar,
  accept: (p, zone, i) => { if (!g.divine || zone !== 'S') return g.bar.accept(p, zone, i); const r = cellVal(p); return !r.v ? { ok: false, why: r.why } : r.from === g.divine.cellOf(i) ? { ok: true, noop: true } : { ok: true }; },
  drop: (p, zone, i) => { if (!g.divine || zone !== 'S') return g.bar.drop(p, zone, i); const a = cellsApi.accept(p, zone, i); return !a.ok || a.noop ? a : cellPut(cellVal(p).v, i); },
  off: (p) => {
    if (!g.divine || p?.kind !== 'slot' || p.zone !== 'S') return g.bar.off(p);
    if (!g.divine.state.load.bar[g.divine.cellOf(p.i)]) return false;
    const r = cellPut(null, p.i); if (!r.ok) ui.toast?.(t(r.why), 2200); return r.ok;
  },
  // onto a key of the keyboard window: a cell's key moves to that key; a skill or an item goes into the cell that key holds
  dropKey: (p, code) => {
    if (!g.divine) return g.bar.dropKey(p, code);
    const n = g.bar.norm(p), held = skillSlotOf(keys.actionOf(code));
    if (n.t === 'S') return { ok: true, displaced: keys.place('skill' + n.i, code, { from: p.kind === 'key' ? p.code : null, only: p.kind !== 'key' }), action: 'skill' + n.i };
    if (n.t === 'skill' || n.t === 'item') {
      const r = cellVal(p); if (!r.v) return { ok: false, why: r.why };
      const at = g.divine.state.load.bar.indexOf(r.v);
      if (at >= 0) { const pl = g.divine.CELL_PLACE[at]; return { ok: true, displaced: keys.place('skill' + pl, code, { only: true }), action: 'skill' + pl }; }
      if (held < 0) return { ok: false, why: DX.wrongSlot };
      const put = cellPut(r.v, held); return put.ok ? { ok: true, action: 'skill' + held } : put;
    }
    return g.bar.dropKey(p, code);
  },
};
if (!isOnline()) ui.barApi = cellsApi; // (online: quickbar.js as before)
ui.onQuick = (i) => { if (g.state === 'play' && !g.cutscene && !g.paused) g.bar.use(i); };
function keysChanged(quiet) {
  if (!g.noSave) save({ keys: keys.toJSON() });
  if (!quiet) autosave(); // round 30: a binding can move a skill between places (the hero's slots), so they are kept with the keys
  syncHud(true);
  if (ui.invOpen) ui.refreshInventory(invData());
  if (ui.skillsOpen) ui.refreshSkills();
  redrawKeyboard(); // (the keys window, when a drop on the bar changed what it shows)
}
function openKeys(skillId, itemId) {
  const s = skillId && SKILLS[skillId];
  audio.sfxPlay('ui');
  return openKeyboard(document.getElementById('ui'), {
    describe: describeAction, tray: () => keys.unbound(bindable()), bindSkill,
    pickSkill: s ? { id: s.id, name: s.name, icon: skillIconOf(s.id), color: s.color } : null,
    pickItem: itemId && ITEMS[itemId] ? { id: itemId, name: ITEMS[itemId].name } : null,
    bar: g.bar, barView,
    onChange: keysChanged,
    onClose: () => { clock.getDelta(); clearEdges(); const ph = document.querySelector('#pause .keyhelp'); if (ph) ph.innerHTML = t(deskHelp()).replace(/\n/g, '<br>'); },
  });
}
g.openKeys = openKeys;
// help lines written from the keys as they are bound now
function deskHelp() {
  const k = (a) => actionKey(a), sk = actionKeys(regSkillActions());
  if (ctlMode() === 'keyboard') return { // keyboard only: the strike and shield keys, - / = zoom
    he: `${actionKeys(['up', 'left', 'down', 'right'])} תנועה · ${k('attack')} מכה (לכיוון שהדמות פונה) · ${k('block')} מגן · ${k('dodge')} גלגול\n${sk} כישורים · ${k('skill3')} כוח עליון · ${k('potion0')}/${k('potion1')} שיקויים · ${k('interact')} לדבר / לרכוב / לעלות לסירה\n${k('whistle')} לקרוא לרכוב · ${k('map')} מפה · ${k('inventory')} תיק · ${k('skills')} כישורים · ${k('quests')} משימות · - / = זום · ${k('pause')} / Esc ${isOnline() ? 'הגדרות' : 'הפסקה'}`,
    en: `${actionKeys(['up', 'left', 'down', 'right'])} move · ${k('attack')} strike (where you face) · ${k('block')} shield · ${k('dodge')} roll\n${sk} skills · ${k('skill3')} ultimate · ${k('potion0')}/${k('potion1')} potions · ${k('interact')} talk / ride / board\n${k('whistle')} call mount · ${k('map')} map · ${k('inventory')} satchel · ${k('skills')} skills · ${k('quests')} quest log · - / = zoom · ${k('pause')} / Esc ${isOnline() ? 'settings' : 'pause'}`,
    es: `${actionKeys(['up', 'left', 'down', 'right'])} mover · ${k('attack')} golpe (hacia donde miras) · ${k('block')} escudo · ${k('dodge')} rodar\n${sk} habilidades · ${k('skill3')} definitiva · ${k('potion0')}/${k('potion1')} pociones · ${k('interact')} hablar / montar / embarcar\n${k('whistle')} montura · ${k('map')} mapa · ${k('inventory')} morral · ${k('skills')} habilidades · ${k('quests')} misiones · - / = zoom · ${k('pause')} / Esc ${isOnline() ? 'ajustes' : 'pausa'}`,
  };
  // Roy 06.11: the strike and the shield as the mouse holds them (keys.js Mouse0 / Mouse2: "click" while they are where they started)
  const mb = (a, code, word) => (keys.actionOf(code) === a ? word : keys.keysOf(a).find((c) => /^Mouse/.test(c)) ? keyLabel(keys.keysOf(a).find((c) => /^Mouse/.test(c))) : k(a));
  return L(
    `${actionKeys(['up', 'left', 'down', 'right'])} תנועה · ${mb('attack', 'Mouse0', 'קליק')} מכה · ${mb('block', 'Mouse2', 'קליק ימני')} מגן · ${k('dodge')} גלגול\n${sk} כישורים · ${k('skill3')} כוח עליון · ${k('potion0')}/${k('potion1')} שיקויים · ${k('interact')} לדבר / לרכוב / לעלות לסירה\n${k('whistle')} לקרוא לרכוב · ${k('map')} מפה · ${k('inventory')} תיק · ${k('skills')} כישורים · ${k('quests')} משימות · גלגלת זום · ${k('pause')} / Esc ${isOnline() ? 'הגדרות' : 'הפסקה'}`,
    `${actionKeys(['up', 'left', 'down', 'right'])} move · ${mb('attack', 'Mouse0', 'click')} strike · ${mb('block', 'Mouse2', 'right-click')} shield · ${k('dodge')} roll\n${sk} skills · ${k('skill3')} ultimate · ${k('potion0')}/${k('potion1')} potions · ${k('interact')} talk / ride / board\n${k('whistle')} call mount · ${k('map')} map · ${k('inventory')} satchel · ${k('skills')} skills · ${k('quests')} quest log · wheel zoom · ${k('pause')} / Esc ${isOnline() ? 'settings' : 'pause'}`); // (nopause: online the settings don't pause)
}

// ---------------- pause ----------------
// v31 T9 (Roy 23.10: "our settings should be split into topics at the top, each topic opening what belongs to it below; it
// feels very crowded now"): the pause window is a row of topics (tabs) over one pane; Resume and Save & quit stay at its
// foot whatever the topic. Every control is the one it was (same data-a, same handler, same save), only moved:
//   Game      how to play, first-time explanations, cheat codes, where the save is kept
//   Sound     music and effects on/off, the five volume sliders with their mutes, the audio options (sound.js)
//   Display   full screen (where the browser allows it), graphics quality
//   Controls  the keys window (desktop) and the key / touch help
// v31b (Roy 24.10, items 2-3): no Language topic; the language is chosen in the launcher only (i18n.js resolveLang).
// Roy 02.11: a Camera topic (prefs.js: the camera lock and edge pan, camera and mouse speed, the wheel's way round)
const PAUSE_TABS = [['game', L('משחק', 'Game', 'Juego')], ['sound', L('שמע', 'Sound', 'Sonido')], ['display', L('תצוגה', 'Display', 'Pantalla')], ['camera', L('מצלמה', 'Camera', 'Cámara')], ['controls', L('שליטה', 'Controls', 'Controles')]];
const PX = { explain: L('הסברים', 'Explanations') };
const PAUSE_TAB_KEY = 'so_pause_tab';
let pauseTab = (() => { try { const v = localStorage.getItem(PAUSE_TAB_KEY); return PAUSE_TABS.some(([id]) => id === v) ? v : 'game'; } catch { return 'game'; } })();
// v31b (Roy 24.10: "the home screen's Settings must hold every setting the game has"): the home screen opens this same window
// (mode 'home'): the same topics and controls minus Language (the launcher's) and minus the cheat codes (they belong to a
// journey: g.flags), titled Settings, with one Back button at its foot in place of Resume / Save & quit.
// Roy 02.11 ("on the home screen the settings should be different: key bindings aren't relevant there; only general game
// settings; keep the choice of controller or keyboard, nothing beyond that; and of course graphics, sound and so on"): in home
// mode Controls holds only the control mode (the row of three, with the controller's picture when it is picked); the keys
// window, the controller switch and the key help lines are the game's own Settings only.
let pauseHome = null; // home mode: the function that gives the focus back to the home screen when the window closes
function togglePause(tab, mode) {
  if (document.getElementById('pause')) { closePause(); return; }
  const home = mode === 'home' || (mode === undefined && g.state === 'title');
  if (!home) pauseHome = null;
  const holds = home || !isOnline(); // nopause (Roy 26.10): the campaign's settings are the one window that pauses; online they don't
  g.paused = holds;
  const TABS = home ? PAUSE_TABS.filter(([id]) => id !== 'lang') : PAUSE_TABS;
  if (typeof tab === 'string' && TABS.some(([id]) => id === tab)) pauseTab = tab;
  if (!TABS.some(([id]) => id === pauseTab)) pauseTab = 'game';
  const help = t(input.touch ? TX.helpTouch : deskHelp()).replace(/\n/g, '<br>');
  const pane = (id, html) => `<div class="ppane" role="tabpanel" id="ppane-${id}" aria-labelledby="ptab-${id}" data-tab="${id}" hidden>${html}</div>`;
  const o = ui.overlay('pause', `<h2>${t(holds && !home ? UI.paused : UI.settings)}</h2>
    <div class="ptabs" role="tablist" aria-label="${t(UI.settings)}">${TABS.map(([id, nm]) => `<button type="button" role="tab" class="ptab" id="ptab-${id}" data-tab="${id}" aria-controls="ppane-${id}" aria-selected="false" tabindex="-1">${t(nm)}</button>`).join('')}</div>
    <div class="ppanes">
    ${pane('game', `<button class="slab ghost" data-a="how">${t(UI.howTitle)}</button><button class="slab ghost" data-a="bug">${t(BUGX.button)}</button><p class="help sync">${t(g.cloud ? UI.sync : UI.syncLocal)}</p>`)}
    ${pane('sound', `<div class="pduo"><button class="slab ghost" data-a="music">${t(audio.musicOn ? UI.musicOn : UI.musicOff)}</button>
      <button class="slab ghost" data-a="sfx">${t(audio.sfxOn ? UI.sfxOn : UI.sfxOff)}</button></div>`)}
    ${pane('display', `${display.can ? `<button class="slab ghost" data-a="disp">${t(display.full ? UI.dispFull : UI.dispWin)}</button>` : ''}
      <button class="slab ghost" data-a="gfx">${t(gfxLabel())}</button>
      <button class="slab ghost" data-a="fps">${t(fpsLabel())}</button>
      ${fpsHtml()}${vsyncHtml()}
      <button class="slab ghost" data-a="shake" aria-pressed="${pref('shake')}">${t(pref('shake') ? PREF_TEXT.shakeOn : PREF_TEXT.shakeOff)}</button>
      <button class="slab ghost" data-a="juice">${t(PREF_TEXT['juice_' + pref('combatJuice')] || PREF_TEXT.juice_full)}</button>
      <button class="slab ghost" data-a="dmgnums" aria-pressed="${pref('dmgNums')}">${t(pref('dmgNums') ? PREF_TEXT.dmgOn : PREF_TEXT.dmgOff)}</button>
      <button class="slab ghost" data-a="fx2d" aria-pressed="${pref('fx2d')}">${t(pref('fx2d') ? PREF_TEXT.fx2dOn : PREF_TEXT.fx2dOff)}</button>
      <button class="slab ghost" data-a="aimhint" aria-pressed="${pref('aimHint')}">${t(pref('aimHint') ? PREF_TEXT.aimOn : PREF_TEXT.aimOff)}</button>
      <button class="slab ghost" data-a="hideui" aria-pressed="${pref('hideUI')}">${t(pref('hideUI') ? PREF_TEXT.hideOn : PREF_TEXT.hideOff)}</button>`)}
    ${pane('camera', `<fieldset class="volbox cambox"><legend>${t(PREF_TEXT.camera)}</legend>
      <button class="slab ghost" data-a="camlock" aria-pressed="${pref('camLock')}">${t(pref('camLock') ? PREF_TEXT.lockOn : PREF_TEXT.lockOff)}</button>
      <small class="sethelp camhelp">${t(PREF_TEXT.lockHelp).replace('{k}', `<kbd class="gw-kbd">${actionKey('camcentre')}</kbd>`)}</small>
      <label class="volrow"><span class="vl">${t(PREF_TEXT.speed)}</span><input type="range" data-a="camspeed" min="${SPEED_RANGE[0] * 100}" max="${SPEED_RANGE[1] * 100}" step="5" value="${Math.round(pref('camSpeed') * 100)}" style="--v:${speedPct(pref('camSpeed'))}%" aria-label="${t(PREF_TEXT.speedFull)}"><output>${Math.round(pref('camSpeed') * 100)}%</output></label>
      <small class="sethelp">${t(PREF_TEXT.speedHelp)}</small>
      <button class="slab ghost" data-a="camstyle" aria-pressed="${pref('cameraStyle') === 'hades'}">${t(pref('cameraStyle') === 'hades' ? PREF_TEXT.styleHades : PREF_TEXT.styleClassic)}</button>
      <small class="sethelp">${t(PREF_TEXT.styleHelp)}</small>
      <label class="volrow"><span class="vl">${t(PREF_TEXT.lookLbl)}</span><input type="range" data-a="camlook" min="0" max="200" step="5" value="${Math.round(pref('camLook') * 100)}" style="--v:${pref('camLook') * 50}%" aria-label="${t(PREF_TEXT.lookLbl)}"><output>${Math.round(pref('camLook') * 100)}%</output></label>
      <small class="sethelp">${t(PREF_TEXT.lookHelp)}</small>
      <button class="slab ghost" data-a="zoominv" aria-pressed="${pref('zoomInvert')}">${t(pref('zoomInvert') ? PREF_TEXT.invOn : PREF_TEXT.invOff)}</button></fieldset>`)}
    ${pane('controls', `${input.touch || home ? '' : `<button class="slab ghost" data-a="keys">${t(KX.title)}</button>`}<div class="ctlslot"></div>${input.touch || home ? '' : '<div class="mvslot"></div>'}${home ? '' : `<button class="slab ghost" data-a="pad">${t(padLabel())}</button>`}<div class="padhelp"${padOn() ? '' : ' hidden'}></div>${input.touch ? '' : padSetHtml()}${home ? `<p class="help ctlhelp"${padOn() ? ' hidden' : ''}>${t(CTL_TEXT[ctlMode() + 'D'])}</p>` : `<p class="help keyhelp"${padOn() ? ' hidden' : ''}>${help}</p>`}`)}
    </div>
    <div class="pfoot">${home ? `<button class="slab" data-a="resume">${t(L('חזרה', 'Back'))}</button>` : `<button class="slab" data-a="resume">${t(UI.resume)}</button><button class="slab ghost" data-a="quit">${t(TX.saveQuit)}</button>`}</div>`);
  o.querySelector('.frame').classList.add('pauseframe');
  if (home) o.classList.add('homeset');
  const padBox = o.querySelector('.padhelp'), drawPad = (show = padOn()) => { padBox.hidden = !show; padBox.replaceChildren(...(show ? [padDiagram(t, LANG)] : [])); }; // (show: the controller tile marked, before Save: Roy 2.11)
  drawPad();
  // Roy 02.11, the general settings (prefs.js): each button flips its option and says it; the speed slider as the volumes
  const flip = (a, k, on, off, after) => { const b = o.querySelector(`[data-a=${a}]`); b.onclick = () => { const v = setPref(k, !pref(k)); b.textContent = t(v ? on : off); b.setAttribute('aria-pressed', String(v)); audio.sfxPlay('ui'); after?.(v); }; };
  flip('camlock', 'camLock', PREF_TEXT.lockOn, PREF_TEXT.lockOff, (v) => { if (v) g.cam.anchor = null; }); // locked again: back on her (followTarget glides there)
  { const b = o.querySelector('[data-a=camstyle]'); b.onclick = () => { const v = setPref('cameraStyle', pref('cameraStyle') === 'hades' ? 'classic' : 'hades'); b.textContent = t(v === 'hades' ? PREF_TEXT.styleHades : PREF_TEXT.styleClassic); b.setAttribute('aria-pressed', String(v === 'hades')); audio.sfxPlay('ui'); }; }
  { const r = o.querySelector('[data-a=camlook]'); r.oninput = () => { const v = setPref('camLook', +r.value / 100); r.style.setProperty('--v', v * 50 + '%'); r.nextElementSibling.textContent = Math.round(v * 100) + '%'; }; }
  flip('zoominv', 'zoomInvert', PREF_TEXT.invOn, PREF_TEXT.invOff);
  flip('shake', 'shake', PREF_TEXT.shakeOn, PREF_TEXT.shakeOff);
  { const b = o.querySelector('[data-a=juice]'); b.onclick = () => { const L = ['full', 'low', 'off'], v = setPref('combatJuice', L[(L.indexOf(pref('combatJuice')) + 1) % L.length]); b.textContent = t(PREF_TEXT['juice_' + v]); audio.sfxPlay('ui'); }; } // feel62: Full / Reduced / Off (combatfeel.js)
  flip('dmgnums', 'dmgNums', PREF_TEXT.dmgOn, PREF_TEXT.dmgOff);
  flip('fx2d', 'fx2d', PREF_TEXT.fx2dOn, PREF_TEXT.fx2dOff); // Roy 06.11: the 2D effects over the skills (fx2d.js)
  flip('aimhint', 'aimHint', PREF_TEXT.aimOn, PREF_TEXT.aimOff);
  flip('hideui', 'hideUI', PREF_TEXT.hideOn, PREF_TEXT.hideOff); // Roy 05.12: hideui.js
  if (!input.touch) wirePadSet(o, drawPad); // Roy 05.11: Settings > Controls > Controller
  wireFps(o, () => audio.sfxPlay('ui')); // Roy 05.11: Unlimited, or a limit of her own (fpsopts.js)
  wireVsync(o, () => audio.sfxPlay('ui'));
  { const sp = o.querySelector('[data-a=camspeed]'), out = sp.parentElement.querySelector('output');
    sp.addEventListener('input', () => { const v = setPref('camSpeed', +sp.value / 100); sp.style.setProperty('--v', speedPct(v) + '%'); out.textContent = Math.round(v * 100) + '%'; });
    sp.addEventListener('keydown', (e) => { if (/^(Arrow|Page|Home|End)/.test(e.key)) e.stopPropagation(); }); }
  o.querySelector('[data-a=resume]').onclick = closePause;
  o.querySelector('[data-a=how]').onclick = async () => { ui.closeOverlay('pause'); await showHowTo(); togglePause(undefined, home ? 'home' : null); o2focus('how'); }; // back to the menu it came from
  o.querySelector('[data-a=bug]').onclick = () => bugReport(); // over the settings window; closing it comes back here
  const kb = o.querySelector('[data-a=keys]');
  if (kb) kb.onclick = () => openKeys(); // over the pause menu; closing it comes back here, help line rewritten
  o.querySelector('[data-a=music]').onclick = (e) => { audio.setMusic(!audio.musicOn); e.target.textContent = t(audio.musicOn ? UI.musicOn : UI.musicOff); save({ music: audio.musicOn }); };
  o.querySelector('[data-a=sfx]').onclick = (e) => { audio.setSfx(!audio.sfxOn); e.target.textContent = t(audio.sfxOn ? UI.sfxOn : UI.sfxOff); save({ sfx: audio.sfxOn }); };
  // the volume panel (ui.js, with sound.js's sliders, mutes and options) goes to Sound; its explanations switch to Game
  const vp = ui.volumePanel(), tipsBox = vp.querySelector('.setbox');
  if (tipsBox) { const lg = tipsBox.querySelector('legend'); if (lg) lg.textContent = t(PX.explain); o.querySelector('#ppane-game [data-a=how]').after(tipsBox); }
  o.querySelector('#ppane-sound').append(vp);
  const disp = o.querySelector('[data-a=disp]');
  if (disp) disp.onclick = async () => { const on = await display.set(!display.full); disp.textContent = t(on ? UI.dispFull : UI.dispWin); };
  // round 33: graphics quality (render.js GFX), auto -> high -> medium -> low, kept in this browser and applied at once
  o.querySelector('[data-a=gfx]').onclick = (e) => { setGfx(GFX_LEVELS[(GFX_LEVELS.indexOf(GFX.setting) + 1) % GFX_LEVELS.length]); e.target.textContent = t(gfxLabel()); };
  const padSw = o.querySelector('[data-a=pad]');
  if (padSw) padSw.onclick = (e) => { // the controller (gamepad.js), Roy 27.10 (the game's Settings only: home mode picks it in the row)
    setPad(!padOn()); e.target.textContent = t(padLabel()); drawPad(); const kh0 = o.querySelector('.keyhelp'); if (kh0) kh0.hidden = padOn();
    syncFromPad(); drawCtl(); if (g.state === 'play' && g.flags) g.flags.ctl = ctlMode();
    if (padOn() && !navigator.getGamepads?.().some((p) => p?.connected)) ui.toast(t({ he: 'חברו שלט ולחצו על כפתור כלשהו', en: 'Connect a controller and press any button', es: 'Conecta un mando y pulsa cualquier botón' }), 3200);
  };
  // Roy 31.10: the control mode (controls.js), three to pick from; online the character keeps it too (g.flags.ctl)
  const drawCtl = () => { const slot = o.querySelector('.ctlslot'); if (!slot) return; slot.replaceChildren(ctlRow(t, (m) => {
    if (g.state === 'play' && g.flags) { g.flags.ctl = m; autosave(); }
    if (padSw) padSw.textContent = t(padLabel());
    drawPad();
    const kh = o.querySelector('.keyhelp'); if (kh) { kh.innerHTML = t(input.touch ? TX.helpTouch : deskHelp()).replace(/\n/g, '<br>'); kh.hidden = padOn(); }
    const ch = o.querySelector('.ctlhelp'); if (ch) { ch.textContent = t(CTL_TEXT[m + 'D']); ch.hidden = padOn(); }
  })); };
  drawCtl();
  // Roy 10.11: the Movement: WASD / Mouse row is gone (mouse movement retired, clickmove.js MOUSE_MOVE_RETIRED)
  o.querySelector('.ctlslot')?.addEventListener('ctlmark', (e) => { drawPad(e.detail === 'pad'); const ch = o.querySelector('.ctlhelp'); if (ch) { ch.textContent = t(CTL_TEXT[e.detail + 'D']); ch.hidden = e.detail === 'pad'; } });
  o.querySelector('[data-a=fps]').onclick = (e) => { setFps(!fpsOn()); e.target.textContent = t(fpsLabel()); }; // the FPS counter (fpsmeter.js)
  if (isOnline()) translateSettingsRow(o.querySelector('#ppane-game'), { sfx: (n) => audio.sfxPlay?.(n) }); // Roy 30.10: spontaneous translation of other players' messages
  if (!home && isOnline()) g.jobs?.settingsRow?.(o.querySelector('#ppane-game')); // BETA ONLINE JOBS (spec 5.5): Switch Main changes the gear set too, on or off
  if (!home && (!isOnline() || staffAdmin())) o.querySelector('.sync').before(ui.codesPanel({ text: CX, list: () => activeCheats(g), enter: (c) => enterCode(g, c) })); // online: no Codes (Roy 26.10), but for an unlocked admin (Roy 31.10: every code; each one asked of the server, cheats.js)
  if (!home && isOnline() && staffAny() && g.staff) { // STAFF (Roy 31.10): the Seraph set, for GMs and admins (js/online/staff.js; the server says yes first)
    const sb = document.createElement('button'); sb.type = 'button'; sb.className = 'slab ghost staffset'; sb.textContent = t(g.staff.text.outfitBtn);
    sb.onclick = async () => { sb.disabled = true; const r = await g.staff.giveOutfit(); sb.disabled = false; ui.toast(t(r.ok ? g.staff.text.outfit : r.error === 'NOT_STAFF' ? g.staff.text.notStaff : g.staff.text.net), 3500); };
    o.querySelector('.sync').before(sb);
  }
  if (!home) o.querySelector('[data-a=quit]').onclick = async () => {
    ui.closeOverlay('pause'); g.leaving = true;
    // BETA ONLINE: leaving saves at once and paints the character's picture again with what it wears (js/online/play.js)
    if (g.online) { ui.toast?.(t({ he: 'שומרים…', en: 'Saving…', es: 'Guardando…' }), 4000); try { await g.onlineProgress?.flush(); await g.online.leave(g.state === 'play' ? saveRecord() : null); } finally { location.reload(); } return; }
    autosave(); setTimeout(() => location.reload(), 900);
  };
  // the topics: a click, or the arrow keys / Home / End on the row (left to right in every language), as the satchel's tabs
  const tabs = [...o.querySelectorAll('.ptab')];
  const show = (id, focus) => {
    pauseTab = id; try { localStorage.setItem(PAUSE_TAB_KEY, id); } catch { /* */ }
    for (const b of tabs) { const on = b.dataset.tab === id; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); }
    for (const p of o.querySelectorAll('.ppane')) p.hidden = p.dataset.tab !== id;
    o.querySelector('.ppanes').scrollTop = 0;
  };
  tabs.forEach((b) => b.addEventListener('click', () => { if (b.dataset.tab !== pauseTab) { audio.sfxPlay('ui'); show(b.dataset.tab); } }));
  o.querySelector('.ptabs').addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement); if (i < 0) return;
    let n = null;
    if (e.key === 'ArrowRight') n = i + 1; else if (e.key === 'ArrowLeft') n = i - 1;
    else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = tabs.length - 1;
    if (n == null) return;
    e.preventDefault(); e.stopPropagation(); n = (n + tabs.length) % tabs.length; show(tabs[n].dataset.tab, true);
  });
  show(pauseTab);
  o.querySelector('[data-a=resume]').focus();
}
// Roy 05.11 (the controller pass): Settings > Controls > Controller: stick sensitivity, invert Y, vibration, the button layout,
// and the aim assist (prefs.js; gamepad.js, aimassist.js). Shown with every control mode but touch (the aim assist is the
// keyboard-only player's too); left to right in every language, as the rest of the window.
const LAYOUT_NAME = { standard: PREF_TEXT.layStandard, triggers: PREF_TEXT.layTriggers };
const ASSIST_NAME = { off: PREF_TEXT.assistOff, low: PREF_TEXT.assistLow, std: PREF_TEXT.assistStd };
const layLabel = () => t(PREF_TEXT.layout) + t(LAYOUT_NAME[pref('padLayout')]);
const assistLabel = () => t(PREF_TEXT.assist) + t(ASSIST_NAME[pref('aimAssist')]);
const sensPct = (v) => Math.round((v - SENS_RANGE[0]) / (SENS_RANGE[1] - SENS_RANGE[0]) * 100);
function padSetHtml() {
  const v = pref('padSens');
  return `<fieldset class="volbox padset"><legend>${t(PREF_TEXT.pad)}</legend>
    <label class="volrow"><span class="vl">${t(PREF_TEXT.sens)}</span><input type="range" data-a="padsens" min="${SENS_RANGE[0] * 100}" max="${SENS_RANGE[1] * 100}" step="5" value="${Math.round(v * 100)}" style="--v:${sensPct(v)}%" aria-label="${t(PREF_TEXT.sensFull)}"><output>${Math.round(v * 100)}%</output></label>
    <small class="sethelp">${t(PREF_TEXT.sensHelp)}</small>
    <button class="slab ghost" data-a="padinvy" aria-pressed="${pref('padInvY')}">${t(pref('padInvY') ? PREF_TEXT.invYOn : PREF_TEXT.invYOff)}</button>
    <button class="slab ghost" data-a="padrumble" aria-pressed="${pref('padRumble')}">${t(pref('padRumble') ? PREF_TEXT.rumbleOn : PREF_TEXT.rumbleOff)}</button>
    <button class="slab ghost" data-a="padlayout">${layLabel()}</button>
    <button class="slab ghost" data-a="aimassist">${assistLabel()}</button>
    <small class="sethelp">${t(PREF_TEXT.assistHelp)}</small></fieldset>`;
}
function wirePadSet(o, redraw) {
  const q = (a) => o.querySelector(`[data-a=${a}]`); if (!q('padsens')) return;
  const tog = (a, k, on, off) => { const b = q(a); b.onclick = () => { const v = setPref(k, !pref(k)); b.textContent = t(v ? on : off); b.setAttribute('aria-pressed', String(v)); audio.sfxPlay('ui'); if (k === 'padRumble' && v) rumble(.5, 160); }; };
  tog('padinvy', 'padInvY', PREF_TEXT.invYOn, PREF_TEXT.invYOff);
  tog('padrumble', 'padRumble', PREF_TEXT.rumbleOn, PREF_TEXT.rumbleOff);
  q('padlayout').onclick = (e) => { setPref('padLayout', PAD_LAYOUTS[(PAD_LAYOUTS.indexOf(pref('padLayout')) + 1) % PAD_LAYOUTS.length]); e.currentTarget.textContent = layLabel(); audio.sfxPlay('ui'); redraw?.(); };
  q('aimassist').onclick = (e) => { setPref('aimAssist', AIM_ASSIST[(AIM_ASSIST.indexOf(pref('aimAssist')) + 1) % AIM_ASSIST.length]); e.currentTarget.textContent = assistLabel(); audio.sfxPlay('ui'); };
  const sp = q('padsens'), out = sp.parentElement.querySelector('output');
  sp.addEventListener('input', () => { const v = setPref('padSens', +sp.value / 100); sp.style.setProperty('--v', sensPct(v) + '%'); out.textContent = Math.round(v * 100) + '%'; });
  sp.addEventListener('keydown', (e) => { if (/^(Arrow|Page|Home|End)/.test(e.key)) e.stopPropagation(); });
}
const GFX_NAME = { high: L('גבוהה', 'High'), medium: L('בינונית', 'Medium'), low: L('נמוכה', 'Low') };
const padLabel = () => (padOn() ? { he: 'שלט: מופעל', en: 'Controller: On', es: 'Mando: sí' } : { he: 'שלט: כבוי', en: 'Controller: Off', es: 'Mando: no' });
// a controller plugged in while the setting is off: say once where to turn it on
addEventListener('gamepadconnected', () => { if (g.padHinted) return; g.padHinted = true; if (padArmed()) ui.toast?.(t({ he: 'זוהה שלט: לחצו על כפתור כלשהו כדי לשחק בו', en: 'Controller found: press any button to use it', es: 'Mando detectado: pulsa cualquier botón para usarlo' }), 4200); else if (!padOn()) ui.toast?.(t({ he: 'זוהה שלט: אפשר להפעיל אותו בהגדרות > שליטה', en: 'Controller found: turn it on in Settings > Controls', es: 'Mando detectado: actívalo en Ajustes > Controles' }), 4200); });
// the first press on a pad nobody switched on or off turns it on for this session (gamepad.js); the side menu's windows (padui.js)
onPadAuto(() => { syncFromPad(false); const m = padGlyph('Menu'); ui.toast?.(t({ he: `שלט פעיל. ${m} פותח את תפריט הצד`, en: `Controller on. ${m} opens the side menu`, es: `Mando activo. ${m} abre el menú lateral` }), 3600); }); // (the pad's own name for it: Options on a PlayStation pad)
bindPadWindows({ g, ui, online: isOnline(), openInv, closeInv, openMap, togglePause, showHowTo: () => { showHowTo(); } });
const speedPct = (v) => Math.round((v - SPEED_RANGE[0]) / (SPEED_RANGE[1] - SPEED_RANGE[0]) * 100); // (the slider's gold fill)
const fpsLabel = () => (fpsOn() ? { he: 'מונה FPS: מופעל', en: 'FPS counter: On', es: 'Contador de FPS: sí' } : { he: 'מונה FPS: כבוי', en: 'FPS counter: Off', es: 'Contador de FPS: no' });
function gfxLabel() {
  const n = GFX_NAME[GFX.tier];
  return GFX.setting === 'auto' ? L(`גרפיקה: אוטומטית (${n.he})`, `Graphics: Auto (${n.en})`) : L(`גרפיקה: ${n.he}`, `Graphics: ${n.en}`);
}
// Report a bug (js/bugreport.js): the window over the settings, with what goes along by itself: the round, the launcher's
// version, the language, and where she is (the nearest named place, level, rough position) and the frame rate
function bugReport() {
  perfArm(); // (the F3 overlay measures, unseen, while the report is written: its snapshot goes in the context, perfhud.js)
  return openBugReport({
    root: document.getElementById('ui'), build: 'r' + BUILD_ROUND, version: BUILD_VERSION, launcher: window.soShell?.version || null, lang: LANG,
    signedIn: isOnline() && online.signedIn(), onClose: () => { clock.getDelta(); clearEdges(); },
    context: () => {
      const c = { screen: g.state, fps: currentFps(), gfx: GFX.tier, touch: !!input.touch || undefined };
      if (g.state === 'play' && g.hero && g.player) {
        const realm = g.world?.realm, p = g.player.pos, at = realm ? g.realmReturn : [p.x, p.z];
        c.area = areaOf(at, realm?.id)?.en; c.realm = realm?.id; c.level = g.hero.level; c.chapter = g.story?.ch;
        c.pos = [Math.round(p.x / 10) * 10, Math.round(p.z / 10) * 10];
      }
      try { Object.assign(c, perfContext()); } catch { /* no snapshot */ } // perf: FPS, frame / CPU / GPU ms, refresh, draws, verdict; gpuName
      return c;
    },
  });
}
const o2focus = (a) => { const b = document.querySelector(`#pause [data-a=${a}]`); const p = b?.closest('.ppane'); if (p?.hidden) document.querySelector(`#pause .ptab[data-tab="${p.dataset.tab}"]`)?.click(); b?.focus(); };
function closePause() { ui.closeOverlay('pause'); g.paused = false; clock.getDelta(); clearEdges(); const back = pauseHome; if (back && g.state === 'title') back(); }
ui.pauseBtn.onclick = () => togglePause();

// ---------------- title ----------------
let titleRig = null, titleT = 0;
function buildTitle() {
  g.scene = new THREE.Scene();
  g.scene.background = new THREE.Color('#1a2150'); g.scene.fog = new THREE.Fog('#1a2150', 16, 46);
  const hemi = new THREE.HemisphereLight('#a9b8ff', '#3a2c3a', 1.15); hemi.layers.enable(1); g.scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffd9a0', 1.6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera; sc.left = -14; sc.right = 14; sc.top = 14; sc.bottom = -14; sc.near = 1; sc.far = 50; sun.shadow.bias = -.002;
  sun.position.set(-6, 14, 8); g.scene.add(sun, sun.target);
  const grp = new THREE.Group(); g.scene.add(grp);
  tcyl(grp, 7.2, 7.6, .5, '#a69d8a', 0, -.3, 0, 28).receiveShadow = true;
  tcyl(grp, 6.2, 6.4, .3, '#c9c0ab', 0, .02, 0, 28).receiveShadow = true;
  tcyl(grp, 3, 3, .06, '#d8cfba', 0, .19, 0, 24).receiveShadow = true;
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; const b = box(grp, .08, .02, 1.4, '#b3a98f', Math.cos(a) * 4.4, .18, Math.sin(a) * 4.4); b.rotation.y = -a; b.receiveShadow = true; }
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * (1.05 + i / 7 * .9), x = Math.cos(a) * 6.6, z = Math.sin(a) * 6.6;
    const h = [5.2, 2.4, 5.2, 3.1, 5.2, 1.6, 5.2, 4][i];
    box(grp, 1.2, .3, 1.2, '#cfc6b2', x, .3, z); tcyl(grp, .42, .48, h, '#e2dccd', x, .45 + h / 2, z, 10);
    if (h > 5) box(grp, 1.25, .35, 1.25, '#d8d0bf', x, .45 + h + .17, z);
  }
  for (const [x, z, r] of [[-4.6, -3.6, .6], [4.4, -3.8, -.5], [-5.2, 1.6, 1.2]]) {
    const s = makeStatue('#cfc8b8'); s.root.position.set(x, .78, z); s.root.rotation.y = r; s.armR.rotation.x = -1.2 - Math.random() * .6; s.legL.rotation.x = .3; grp.add(s.root);
    tcyl(grp, .55, .6, .6, '#9d9585', x, .48, z, 8);
  }
  titleRig = null; // the title is the carved tablet now; no V on it
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + .4;
    for (let j = 0; j < 9; j++) { const r = 3.6 + Math.sin(j * .9) * .25, aa = a + j * .07; ball(grp, j === 0 ? .13 : .1 - j * .006, j === 0 ? '#c99a3f' : '#4a7a4e', Math.cos(aa) * r, .26, Math.sin(aa) * r, 0); }
  }
  g.fx = new Particles(g.scene);
  R.post.uniforms.fade.value = 0;
}
function titleUpdate(dt) {
  titleT += dt;
  const a = Math.sin(titleT * .09) * .55;
  const dist = Math.max(11, 6.5 / R.aspect);
  R.camera.position.set(Math.sin(a) * dist, 3.6 + Math.sin(titleT * .3) * .3, Math.cos(a) * dist);
  R.camera.lookAt(0, R.aspect < 1 ? 1.2 : 1.5, 0);
  if (titleRig) animateRig(titleRig, dt, { moving: false, block: Math.sin(titleT * .5) > .7 });
  if (Math.random() < .2) g.fx.spawn(new THREE.Vector3((Math.random() - .5) * 14, .2, (Math.random() - .5) * 12), 1, { color: '#34d1bf', speed: .4, life: 2.4, gravity: -.4, size: .07 });
  g.fx.update(dt);
}
// v31b (Roy 24.10, item 6): the campaign opens on the home screen (home.js): Continue -> the save picker, New Game -> a free
// slot, or (three saves) which one to delete and a second "cannot be undone"; Settings is the game's own settings window.
// The language is not chosen here (the launcher's, v31b-lang); no "press any button" step (audio.js wakes on the first gesture).
function showTitle() {
  g.state = 'title'; syncHideUi(false); buildTitle(); g.camp = null; // (Roy 03.12: no tier carries over from a campaign start)
  audio.init(); audio.play('home', { fade: 2.5 });
  ui.pauseBtn.setAttribute('aria-label', t(isOnline() ? UI.settings : UI.paused)); // nopause: online the button opens settings that don't pause
  const pl = player(); // the player's music / sound choices (an old save's are moved here by loadSlots)
  { const p0 = player(); if (p0.music === false) audio.setMusic(false); if (p0.sfx === false) audio.setSfx(false); }
  createHome(document.getElementById('ui'), homeOpts());
  if (pl.music === false) audio.setMusic(false);
  if (pl.sfx === false) audio.setSfx(false);
  // Esc closes the settings window over the home screen (in the game the loop does it; on the home screen the loop does not run it)
  window.addEventListener('keydown', (e) => {
    if (g.state !== 'title' || e.key !== 'Escape' || keyboardOpen() || howOpen || bugReportOpen()) return;
    if (document.getElementById('pause')) { e.preventDefault(); e.stopPropagation(); audio.sfxPlay('ui'); closePause(); }
  }, true);
}
// ?hour=0..24: the home screen at that hour (tests, screenshots); else the computer's clock (online: the world clock)
function homeHour() { const hq = new URLSearchParams(location.search).get('hour'); return hq != null && hq !== '' && Number.isFinite(+hq) ? ((+hq % 24) + 24) % 24 : null; }
const homeStill = () => !!new URLSearchParams(location.search).get('still');
const homeBusy = () => !!document.querySelector('#ui > .overlay, #ui > .kbov:not(.hidden)') || keyboardOpen();
function homeOpts(extra = {}) {
  return {
    hour: homeHour(), still: homeStill(),
    online: isOnline(), // the launcher's BETA ONLINE: a sign-in in place of the saves
    auth: isOnline() ? online : null, // js/online/client.js: register, sign in, sign out, the stored session
    onSignedIn: isOnline() ? (n) => showSanctuary(n) : null, // BETA ONLINE Phase C: signed in -> the sanctuary (character select)
    loadSlots: async () => {
      const sl = await loadSlots();
      const p2 = player(); if (p2.music === false) audio.setMusic(false); if (p2.sfx === false) audio.setSfx(false);
      return sl;
    },
    cloud: async () => (g.cloud = await cloudReady()),
    thumb: slotThumb,
    deleteSlot,
    sfx: (n, v) => audio.sfxPlay(n, v),
    busy: homeBusy,
    onSettings: (back) => { audio.sfxPlay('ui'); pauseHome = back; togglePause(undefined, 'home'); },
    canQuit: !!window.soShell?.launcher, // the desktop app only (a browser tab cannot close itself)
    onQuit: () => { try { window.close(); } catch { /* */ } },
    veil: veilOut, // Roy 19.11: the home screen fades out to black before the world loads (see loadingScreen)
    chooseDifficulty, // Roy 03.12: home.js's selector writes the permanent choice through the save repository (save.js), nowhere else
    onPlay: (n, data) => { setActiveSlot(n); ensureTouch(); startSlot(data); },
    onNew: (n, rec) => { setActiveSlot(n); ensureTouch(); startSlot(null, rec); },
    ...extra,
  };
}
// ---------------- BETA ONLINE: the sanctuary (choose or create a character), entering the world (js/online/) ----------------
// (loaded only in online mode)
let worldClock = null;
async function onlineMods() {
  const [S, P, C, M] = await Promise.all([import('./online/sanctuary.js'), import('./online/play.js'), import('./online/worldclock.js'), import('./online/messages.js')]);
  worldClock ||= C.createWorldClock(online);
  return { S, P, C, M };
}
async function showSanctuary(n = {}) {
  const { S } = await onlineMods();
  S.openSanctuary(document.getElementById('ui'), {
    client: online, clock: worldClock, hour: homeHour(), still: homeStill(), select: n.select || null,
    notice: n.msg ? { text: n.msg, kind: n.kind || '' } : null,
    sfx: (nm, v) => audio.sfxPlay(nm, v), music: (nm) => audio.play(nm, { fade: 2.5 }),
    busy: homeBusy,
    onSettings: (back) => { audio.sfxPlay('ui'); pauseHome = back; togglePause(undefined, 'home'); },
    canQuit: !!window.soShell?.launcher, onQuit: () => { try { window.close(); } catch { /* */ } },
    onSignOut: () => { audio.play('home', { fade: 2.5 }); createHome(document.getElementById('ui'), homeOpts({ notice: { key: 'onOutDone', kind: 'ok' } })); },
    veil: veilOut, // Roy 19.11: the select fades out to black as she enters (see loadingScreen)
    onEnter: (row) => startOnline(row.id),
  });
}
// the character's row and skills from the server, made into the save the game starts from (js/online/play.js)
async function startOnline(id) {
  g.camp = null; // Roy 03.12: the campaign's difficulty never reaches online (campdiff.js)
  // (Roy, v42: "after choosing a character the temple shows from the inside for a moment, before the loading screen") the
  // select screen has just gone (sanctuary.js finish) and the server calls below take a moment; the loading screen goes up
  // now, in the same task, so the title's 3D scene behind the select is never seen. startGame keeps it; an error takes the
  // select back under it first, then lifts it. (Roy 19.11: it is the black veil now, faded in over the select: sanctuary opts.veil)
  const ld = loadingScreen(); ld.solid(); // (the select's fade has had its 450 ms; a busy machine's is finished at once)
  musicAhead(true); // Roy 19.11 (the select's music plays on under the loading screen; see musicAhead)
  const back = async (n) => { musicAhead(false); try { await showSanctuary(n); } finally { ld.done(); } };
  const { P, M } = await onlineMods();
  ensureTouch();
  let data;
  // the Companion app may hold this character (a lease on the server): the realtime hello refuses it. Asked here with a key the
  // server never accepts: it checks the lease first, so CHARACTER_IN_COMPANION comes back, else KEY_INVALID (nothing is written)
  try { await online.rpc('rt_hello', { p_character: id, p_key: 'x'.repeat(86) }); } catch (e) { if (e?.code === 'CHARACTER_IN_COMPANION') return back({ msg: M.errorText(e, LANG), kind: 'err', select: id }); }
  try { data = await P.fetchCharacter(online, id); if (!worldClock.synced) await worldClock.sync(); }
  catch (e) { return back({ msg: M.errorText(e, LANG), kind: 'err', select: id }); }
  const { row, skills } = data, pl = player();
  // Roy 25.11 (bought clothes gone after leaving): the Hero drops every piece it does not know as it reads a save (rpg.js), so
  // everything that registers items must be in before the save is made: WEAPONS 200 loads on its own (above), the clothiers'
  // sets in play.js onlineSave
  await weapons200Ready;
  const sv = P.onlineSave(row, skills, { hour: homeHour() ?? worldClock.hour(), keys: pl.keys, howSeen: pl.howSeen, wh: T.HALF });
  // a new character (no place saved yet): the online spawn, a hamlet near Elaia (play.js onlineSpawn); a fall wakes it there
  if (!sv.pos) sv.spawn = (gg) => { const at = P.onlineSpawn(gg, T); gg.onlineSpawnAt = at; gg.checkpoint ||= { x: at.x, z: at.z }; return at; };
  g.heroRig = P.heroRigOf(row); // (entities.js Player, deathfx.js: the character's own body)
  g.online = P.onlineSession(g, online, row, { toast: (x) => ui.toast(x, 7000), lang: () => LANG, clock: worldClock });
  g.onlineChar = { id: row.id, name: row.name, drachma: row.drachma, body: row.appearance?.body }; // (drachma: the purse the server had, progress.js; body: the jobs' Hebrew feminine titles)
  UI.fell = { he: `${row.name}: נפילה`, en: `${row.name} is down`, es: `${row.name} ha caído` };
  g.playTime = 0;
  await startGame(sv);
}
// a slot's journey (or a new one), with the player's own keys and the cards already read
async function startSlot(data, rec) {
  const pl = player(), mine = { keys: pl.keys, howSeen: pl.howSeen, skillHowSeen: pl.skillHowSeen };
  // Roy 03.12 (campaign difficulty): the tier is this slot's own saved one (a new journey: the one just confirmed). The home screen
  // never lets a save without a valid, locked choice get here; if one does, nothing starts (no silent default).
  const dr = data ? data.campaignDifficulty : rec, c = validRecord(dr) && (!data || difficultyState(data).state === 'ok') ? ctxFor(dr.id) : null;
  if (!c) { console.warn('[difficulty] no valid saved difficulty: the game does not start'); return showTitle(); }
  g.camp = c;
  g.playTime = data?.pt || 0;
  await startGame(data ? { ...data, ...mine } : mine);
  if (!data) autosave(); // the new journey takes its slot at once
}
function ensureTouch() {
  const touchy = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (touchy && !touchUI) touchUI = buildTouch(document.getElementById('ui'), TX.touchLabels());
}

// ---------------- loading the world ----------------
// Roy 19.11 ("rather not see a loading screen; I prefer FADE OUT + FADE IN"): no loading screen. The home screen / the
// character select fades out to black (VEIL_OUT s: homeOpts / sanctuary opts.veil), the world loads under the black veil,
// and once its first frame is drawn (the scene's shaders compiled, warmWorld) the veil goes and the game's own fade brings
// the world in (VEIL_IN s). A load that runs past VEIL_HINT s shows a small green serpent chasing its own tail in the
// bottom-right corner (Roy 19.11: "a loading circle, in green, that is a snake trying to catch its own tail ... small, at the
// side of the screen"), so it never looks frozen: a CSS rotation, which the compositor runs even while the main thread is
// busy building the world.
const VEIL_OUT = .4, VEIL_IN = .6, VEIL_HINT = 2.5, WARM_CAP = 4000;
function loadingScreen() {
  // (online: the select's veil, or startOnline's; the same one goes on)
  const was = document.getElementById('loading');
  if (was?.__ld) return was.__ld;
  const el = document.createElement('div'); el.id = 'loading'; el.setAttribute('role', 'status'); el.setAttribute('aria-label', t(TX.loadingWorld));
  el.style.setProperty('--veil-out', VEIL_OUT + 's'); el.style.setProperty('--veil-hint', VEIL_HINT + 's');
  el.innerHTML = `<div class="ld-hint" aria-hidden="true">${serpentRing()}</div>`;
  document.getElementById('ui').appendChild(el);
  return (el.__ld = { shown: Promise.resolve(), set: () => {}, solid: () => el.classList.add('solid'), done: () => el.remove() });
}
// the loading serpent (an ouroboros that never quite closes): pixel art on a 20 x 20 grid, drawn once as crisp SVG squares
// (crispEdges, so sharp at any DPI). The head leads clockwise, the way the ring spins, with a gap of ~50 degrees to the tail
// tip it is chasing; the body tapers from the head's neck to a one-pixel tail; a dark outline, an inner shade, a light outer
// edge and a scale pattern; an eye with a glint, and a forked red tongue flicking into the gap. The game's greens (--ally).
let serpentSvg = '';
function serpentRing() {
  if (serpentSvg) return serpentSvg;
  const N = 20, C = N / 2, R = 6.6, GAP = 1.05, aH = -Math.PI / 2, span = 2 * Math.PI - GAP, grid = [];
  const wrap = (a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const hx = C + Math.cos(aH) * R, hy = C + Math.sin(aH) * R;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const px = x + .5 - C, py = y + .5 - C, r = Math.hypot(px, py), back = wrap(aH - Math.atan2(py, px)); // 0 at the head, growing toward the tail
    let k = null;
    if (back <= span) { const s = 1 - back / span, w = .55 + 1.25 * Math.pow(s, .8); if (Math.abs(r - R) <= w) k = r < R - w * .35 ? 'in' : r > R + w * .45 ? 'out' : (Math.round(back * R) % 3 === 0 ? 'sc' : 'b'); }
    if (Math.hypot((x + .5 - hx) / 1.25, y + .5 - hy) <= 1.9 && x + .5 - hx > -2.6) k = (y + .5 - hy > .9 ? 'in' : 'b'); // the head: wider than the neck, longer than it is tall, its jaw shaded
    grid.push(k);
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? null : grid[y * N + x]);
  const put = (xy, k) => { grid[xy[1] * N + xy[0]] = k; };
  // the head sits at the top, facing right (clockwise): eye up and toward the snout, a forked tongue straight into the gap
  const X = Math.floor(hx), Y = Math.floor(hy);
  put([X + 1, Y - 1], 'eye');
  for (const [dx, dy] of [[3, 0], [4, 0], [5, -1], [5, 1]]) put([X + dx, Y + dy], 'tg');
  const COL = { o: '#10260e', b: '#56c051', sc: '#3f9a3b', in: '#2f7a2a', out: '#93e383', eye: '#0b0f08', tg: '#e8604f' };
  const out = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!at(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const k = at(x + dx, y + dy); return k && k !== 'tg'; })) out.push([x, y]);
  for (const [x, y] of out) grid[y * N + x] = 'o';
  let rects = '';
  for (let y = 0; y < N; y++) for (let x = 0; x < N;) { const k = grid[y * N + x]; let e = x + 1; while (k && e < N && grid[y * N + e] === k) e++; if (k) rects += `<rect x="${x}" y="${y}" width="${e - x}" height="1" fill="${COL[k]}"/>`; x = e; }
  return (serpentSvg = `<svg class="ld-snake" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges">${rects}<rect x="${X + 1.5}" y="${Y - 1}" width=".5" height=".5" fill="#e9ffd8"/></svg>`);
}
// the veil fading in over what is on screen (the home screen, the select); resolves once it is black
function veilOut() {
  if (document.getElementById('loading')?.__ld) return document.getElementById('loading').__ld.shown;
  const ld = loadingScreen(), el = document.getElementById('loading');
  el.classList.add('clear'); void el.offsetWidth; el.classList.remove('clear');
  // black when its transition ends; a busy machine that has not drawn the fade by then (counted from its first frame) goes on
  // anyway, and the veil is made solid at once, so the scene behind the home screen is never seen
  return (ld.shown = new Promise((r) => {
    let on = false; const go = () => { if (on) return; on = true; el.classList.add('solid'); r(); };
    el.addEventListener('transitionend', go, { once: true });
    requestAnimationFrame(() => setTimeout(go, VEIL_OUT * 1000 + 250));
  }));
}
// the world's first frame under the veil: every material in the scene compiled (capped: a slow machine never waits long),
// then one frame drawn, black through the game's fade, so lifting the veil shows black and the fade in starts without a hitch
async function warmWorld() {
  g.fadeV = g.fadeTarget = 1; R.post.uniforms.fade.value = 1;
  // opt2811: the crowd of the town she starts in is built now, hidden, its meshes shown to these frames only (citykit.js prebuild)
  let unwarm = null; try { unwarm = g.poiCrowds?.prebuild?.(); } catch (e) { console.warn('crowd prebuild', e); }
  // opt2811: the effects' probes (idleWarm's, 1.2 s into play before) compiled with the world, under the loading screen
  let probes = null; try { probes = g.cfx.probes(); g.scene.add(probes); } catch (e) { console.warn('warm', e); probes = null; }
  // opt2811: the programs the rigs' merges draw with (rigbatch.js rigProbes), for her, the people and any monster here, drawn by these frames
  let rbw = null; try { rbw = rigProbes([g.player?.rig?.root, ...Object.values(g.npcs || {}).map((n) => n?.rig?.root), ...g.enemies.map((e) => e.rig?.root)]); g.scene.add(rbw); } catch (e) { console.warn('rig warm', e); rbw = null; }
  try { await Promise.race([R.renderer.compileAsync(g.scene, R.camera), new Promise((r) => setTimeout(r, WARM_CAP))]); } catch { /* drawn below anyway */ }
  await frame(); await frame();
  if (unwarm) { await frame(); unwarm(); await frame(); } // (a third frame: the sun's shadow map is not drawn every frame, render.js SHADOW_EVERY)
  if (probes) { probes.removeFromParent(); g.fxProbes = probes; } // (kept: it holds the programs)
  if (rbw) { rbw.removeFromParent(); g.rbProbes = rbw; } // (kept likewise)
}
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
// Roy 19.11 ("while the game loads after choosing a character, the music gets stuck"): the world's build blocks the main
// thread for seconds at a time, and the music is scheduled from it. While loading, the song is laid down LOAD_AHEAD seconds
// ahead on the audio clock (audio.js setAhead), so it plays on through every stall; off again AHEAD_TAIL ms into the world
const LOAD_AHEAD = 45, AHEAD_TAIL = 6000;
let aheadT = 0;
function musicAhead(on) {
  clearTimeout(aheadT);
  if (on) audio.setAhead(LOAD_AHEAD);
  else aheadT = setTimeout(() => audio.setAhead(0), AHEAD_TAIL);
}

async function startGame(sv) {
  // saves from before the world shrank: scale stored positions to the new size
  const wh = sv.wh || 9600, moved = sv.hero && wh !== T.HALF;
  if (moved) {
    // towns keep their size while the land between them shrinks: inside one, keep her offset from its centre
    T.initTerrain();
    const k = T.HALF / wh, sc = (a) => {
      if (!Array.isArray(a)) return a;
      const p = T.placeList.find((q) => q.kind !== 'sea' && Math.hypot(a[0] - q.x / k, a[1] - q.z / k) < q.r + 40);
      return p ? [p.x + a[0] - p.x / k, p.z + a[1] - p.z / k] : [a[0] * k, a[1] * k];
    };
    sv.pos = sc(sv.pos); sv.checkpoint = sc(sv.checkpoint);
    if (sv.vehicles) { if (sv.vehicles.horse) { sv.vehicles.horse.x *= k; sv.vehicles.horse.z *= k; } sv.vehicles.boats = []; sv.vehicles.aboard = null; }
    if (sv.quests) sv.quests.spots = {};
  }
  g.state = 'loading'; syncHideUi(false);
  musicAhead(true); // Roy 19.11: the music plays on through the load (audio.js setAhead)
  const ld = loadingScreen();
  ld.set(.03, TX.ldLand); await frame();
  T.initTerrain();
  ld.set(.15, TX.ldPlaces); await frame();
  // monsters and animals from the bestiary, if it is present
  registerBosses(g);
  registerUnderfoes(g); // the Underworld's own monsters
  try { const B = await import('./bestiary.js'); registerMonsters(B.MONSTERS || {}); g.CRITTERS = B.CRITTERS || {}; g.animateCritter = B.animateCritter; } catch (e) { console.warn('bestiary', e); g.CRITTERS = {}; }
  // round 33 (Roy's monster-ecology spec): the new species, the region graph, the species drops as real items (monsterdb.js)
  try {
    const MD = await import('./monsterdb.js'), B = await import('./bestiary.js'), W = await import('./weapons.js'), SH = await import('./shops.js'), K = await import('./species/kit.js'), RP = await import('./rpg.js');
    const MON = MD.buildSpecies(); registerMonsters(MON);
    for (const [id, M] of Object.entries(MON)) if (!B.BESTIARY[id]) B.BESTIARY[id] = { name: M.name, info: M.info, cls: M.stats.kind, r33: true };
    registerHamadryad(ETYPES, B.BESTIARY); // v31: the Hamadryad Oak (hamadryad.js), before its META is made
    MD.decorateOld(ETYPES, B.BESTIARY); MD.buildRegions(); RP.setRegionLevel?.(MD.regionLevelAt, MD.baseLevelAt);
    if (isOnline()) { const OL = await import('./online/levels.js'), PL = await import('./online/play.js'); OL.installOnlineLevels(g, RP, MD, PL.onlineSpawn); const OB = await import('./online/bestiary.js'), AB = await import('./species/abilities.js'), SL = await import('./species/list.js'); OB.install(g, { ETYPES, META: MD.META, BESTIARY: B.BESTIARY, SPECIES: SL.SPECIES, PLANS: K.PLANS, ABIL: AB.ABIL, FEATS: AB.FEATS, MD, levels: OL, terrain: T }); } // BETA ONLINE: the online world's own levels, 1-300; its own bestiary (Roy 28.10: each region its own monsters, each at one level)
    MD.registerItems(W.ITEMS, W.ITEM_BUILD, SH.SELL, K.matIcon);
    g.mdb = MD;
  } catch (e) { console.warn('monsterdb', e); }
  if (isOnline()) { try { (await import('./online/bosscaves.js')).installBossCaves(g); } catch (e) { console.warn('bosscaves', e); } }
  if (isOnline()) { try { const m = await import('./online/dungeons/index.js'); if (m.DUNGEONS_ON()) m.installDungeons(g); } catch (e) { console.warn('dungeons', e); } } // BETA ONLINE: party dungeons (Roy 05.11), dungeon 1 by Stymphalos; ?nodungeons turns them off // BETA ONLINE (Roy 27.10): the boss caves, levels 30-300 (planned with the caves, poi.js)
  if (isOnline()) { try { (await import('./online/events/tartarus/index.js')).installTartarus(g); } catch (e) { console.warn('tartarus', e); } } // BETA ONLINE (Roy 19.11): the TARTARUS special event: every page watches for it (online/events/tartarus/index.js)
  // scene
  g.scene = new THREE.Scene();
  // round 24: anything about to join the scene with a material the renderer has not met yet (a new biome's trees, the far land, a
  // new foe) first has its shaders linked in the background (compileAsync); this returns that promise, or null when all are known
  const warmSeen = new WeakSet();
  g.scene.userData.warm = (obj) => {
    let fresh = false;
    obj.traverse((o) => { const mt = o.material; if (mt && !Array.isArray(mt) && !warmSeen.has(mt)) { warmSeen.add(mt); fresh = true; } });
    if (!fresh) return null;
    try { return R.renderer.compileAsync(obj, R.camera, g.scene).catch(() => {}); } catch { return null; }
  };
  g.world = new World(g.scene, { hour: sv.hour ?? 8.5 });
  g.fx = new Particles(g.scene); g.cfx = new CombatFx(g.scene); g.skillFx = new SkillFx(g); g.skillCore.onTray = (list) => g.expPotion.tray(list, (l) => renderTray(l, iconFor)); /* (exppotion.js: its clock and HUD tile ride this beat) */ if (skillsV2On()) import('./skillsv2/install.js').then((m) => m.installSkillsV2(g)).catch((e) => console.warn('skillsv2', e)); /* SKILLS V2 (off by default, ?skillsv2=1): the Buff Bar and the buffs' looks (js/skillsv2/install.js) */ g.proj = new Projectiles(g); g.weather = new Weather(g);
  g.deathFx = DeathFx(g);
  installFx2d(g); // FX2D (Roy 06.11): the hand-drawn 2D layer over the skills (fx2d.js; Settings > Display, ?fx2d=0/1)
  installHitFx(g); // v31b (hitfx.js): the hit effect, five styles (?hitfx=1..5)
  buildMarkers();
  keys.load(sv.keys); // round 23: the bindings this save keeps (none: today's keys); before the hero, who seats new skills on keyed places
  await g.onlineStats?.beforeHero?.(sv); // BETA ONLINE Phase E: the character's spent points first, so HP and Mana start against the right maximum
  // Roy 05.11 (playtest): a new journey (no hero saved, the story at its prologue; the online dev start's prologue too) sets out
  // with no weapon (rpg.js Hero.bare: the morning's sword is her first) and with Charge learnt and on the bar (skillrules.js:
  // "the CHARGE you get at the start", the only skill before level 10); the morning's list no longer sends her to the temple for it
  const newJourney = !sv.hero && !sv.online && (!sv.story?.ch || sv.story.ch === 'prologue');
  // Roy 27.11 (item 10, CAMPAIGN ONLY): the campaign's skills are v4 skills (campv4.js); registered before the hero is made so her
  // old ones turn into their successors as she loads (rpg.js setCampRemap). Never online.
  if (!isOnline()) setCampGrowth(true); // Roy 27.11 (item 13, campaign only): more strength with every level (rpg.js CAMP_GROWTH)
  if (!isOnline()) ui.setNoLevels?.(true); // Roy 05.12 (campaign only): no level, EXP bar or level-up shown (ui.js; her power follows the chapter: campttk.js)
  if (!isOnline()) installCampHit(g); // Roy 06.12 (campaign only): red blink, stagger, knockback by the blow, hit-stop, sparks (camphit.js)
  if (!isOnline()) installCampTtk(g); // Roy 04.12 (campaign only): monsters' HP for 5-7 blows, bosses' for 5-10 / 20 minutes, the chapters' level floor (campttk.js)
  if (!isOnline()) { setCampNoMana(true); await installCampSta(g); ui.setCampSta?.(true); } // Roy 03.12 (campaign only): stamina instead of mana, no mana potions (campsta.js, rpg.js)
  if (!isOnline()) { try { (await import('./campweapons.js')).installCampWeapons(); } catch (e) { console.warn('campweapons', e); } } // Roy 27.11 (item 11, campaign only): the story's weapons, each a step over the last
  if (!isOnline()) { try { (await import('./campgear.js')).installCampGear(g); } catch (e) { console.warn('campgear', e); } } // Roy 03.12 (campaign only): the campaign's own 60 weapons and 60 sets (campgear.js)
  if (!isOnline()) { try { (await import('./sidequests.js')).installSideQuests(g, ui); } catch (e) { console.warn('sidequests', e); } } // Roy 05.12 (campaign only): the side quests between the chapters and after chapter 20, keepsakes, titles (sidequests.js; before the quests are made)
  // Roy 05.12 (CAMPAIGN ONLY): DIVINE PATHS, the campaign's new skill system (js/divine/: 60 CP skills, chapter rewards, draft gates),
  // in place of the v4 campaign skills (campv4.js is no longer installed in the campaign; online never loaded it)
  if (!isOnline()) { try { await (await import('./divine/runtime.js')).installDivine(g, sv); } catch (e) { console.warn('divine', e); } }
  g.hero = new Hero(sv.hero || (newJourney ? { bare: true } : {}));
  g.divine?.syncHero(); // Roy 05.12 (campaign only): her bar from the Divine Paths loadout (js/divine/runtime.js)
  if (sv.hero?.devKit) g.hero.devKit = true; // Roy 29.10: the lvl= test start owns every weapon and piece: no satchel slot limit for it (satchel.js free), as the MAX code
  initItems(g); // round 33 (passives.js)
  g.onEquipNotes = (notes) => { for (const k of notes || []) if (EQUIP_TEXT[k]?.he) ui.toast(t(EQUIP_TEXT[k]), 3200); };
  if (g.hero.amuletRefund) { const n = g.hero.amuletRefund; g.hero.amuletRefund = 0; setTimeout(() => ui.toast?.(t(L(`תליוני הצוואר הוסרו מהמשחק: קיבלת ${n} דרכמות תמורתם.`, `Amulets are gone from the game: you were paid ${n} drachmas for yours.`)), 6000), 4000); }
  if (g.hero.expRefund) { const n = g.hero.expRefund; g.hero.expRefund = 0; setTimeout(() => ui.toast?.(t(L(`שיקויי הניסיון הוסרו מהקמפיין: קיבלת ${n} דרכמות תמורתם.`, `EXP potions are gone from the campaign: you were paid ${n} drachmas for yours.`)), 6000), 9000); } // (coordinator 05.12: no EXP in the campaign, rpg.js EXPP_DRACHMA)
  if (g.hero.manaRefund) { const n = g.hero.manaRefund; g.hero.manaRefund = 0; setTimeout(() => ui.toast?.(t(L(`שיקויי המאנה הוסרו מהמשחק: קיבלת ${n} דרכמות תמורתם.`, `Mana potions are gone from the game: you were paid ${n} drachmas for yours.`)), 6000), 7000); }
  g.stage = sv.stage || 0; g.flags = sv.flags || {};
  g.divine?.adoptQuick(); // Roy 06.12, later (campaign only): a save's old quick slots move into the bar's free cells (js/divine/runtime.js)
  g.jobs?.attach?.(g.hero, sv.hero || {}); // BETA ONLINE JOBS: the active job's skills, bar and gear sets from the save (jobs.js)
  if (isOnline()) { try { await (await import('./online/jobplaces.js')).installJobPlaces(g, { ui }); } catch (e) { console.warn('jobplaces', e); } if (g.jobPlaces && qs.get('mastervil') !== '0') { try { (await import('./online/mastervil.js')).installMasterVillages(g, qs.get('mastervil') || 'all'); } catch (e) { console.warn('mastervil', e); } } } // (Roy 07.11: the four masters' villages and their own maps are the online game, js/online/mastervil.js; dev: ?mastervil=<job> builds only that one, ?mastervil=0 the old halls) BETA ONLINE JOBS phases 3, 5: Chiron, the four halls, their quests and shops (before the land streams; never in the campaign)
  if (isOnline()) { try { (await import('./online/startisle/index.js')).installStartIsle(g, { ui }); } catch (e) { console.warn('startisle', e); } } // BETA ONLINE (Roy 05.11): Prote, the starting island (before the places are laid out: poi.js lays its village out; js/startisle.js START_ISLE_ON)
  // round 19 set the caves into hills, and their ids moved with them: what a save keeps by cave id (a looted chest, a cave
  // seen on the map, the treasure map's cave) would now land on some other cave, so it starts over and an
  // unread treasure map goes back into the satchel
  if ((g.flags.caveGen || 0) < 2) {
    if (g.flags.tmap && !g.flags['cave_' + g.flags.tmap]) g.hero.addItem('treasure_map', 1);
    for (const k of Object.keys(g.flags)) if (k.startsWith('cave_') || k.startsWith('caveSeen_')) delete g.flags[k];
    delete g.flags.tmap; g.flags.caveGen = 2;
  }
  g.discovered = new Set(sv.discovered || []);
  g.howShown = !!sv.howSeen;
  g.skillHowShown = !!sv.skillHowSeen; // v31 T4
  g.checkpoint = sv.checkpoint ? { x: sv.checkpoint[0], z: sv.checkpoint[1] } : null;
  // places, story sites, villages and everything that flattens ground must exist before chunks are built
  g.story = new Story(g, S, sv.story);
  registerSites(g);
  g.poi = registerPOIs(g);
  if (WVU_ON) installWorldVisualUpgrade(g); // Roy 06.11: the world upgrade (js/wvu/install.js: ground, water, trees, buildings, the PoC spot); off: nothing runs
  if (isOnline()) import('./online/social/index.js').then((m) => m.initSocial(g)).catch((e) => console.warn('social', e)); // BETA ONLINE Phase I: party, guild, friends (the guild master stands in Elaia)
  if (isOnline()) import('./online/craft/index.js').then((m) => m.installCraft(g)).catch((e) => console.warn('craft', e)); // BETA ONLINE (Roy 27.10): crafting: materials from high-level monsters, the artificer in every town, the hidden forges (never in the campaign)
  if (isOnline()) import('./online/statue.js').then((m) => m.placeStatue(g)).catch((e) => console.warn('statue', e)); // BETA ONLINE (Roy 27.10): the statue in the starting hamlet, a glass of water and question marks (never in the campaign)
  g.vehicles = new Vehicles(g, sv.vehicles);
  g.portals = new Portals(g);
  g.quests = new Quests(g, sv.quests);
  g.shops = new Shops(g);
  g.fusion = new Fusion(g);
  g.fateforge = new Fateforge(g); // (online: js/online/fateforge.js makes the server do each attempt)
  if (isOnline()) { // (until the server's side is installed an attempt is refused, never rolled here: an unsigned upgrade is a forged one there)
    const wait = async () => ({ ok: false, code: 'FF_BUSY' }); g.fateforge.remote = { attempt: wait, craft: wait };
    import('./online/fateforge.js').then((m) => m.installFateforgeOnline(g)).catch((e) => console.warn('fateforge', e));
  }
  g.shopDock = createShopDock(g);
  g.spawner = new Spawner(g);
  g.roamers = new Roamers(g);
  g.knights = new Knights(g); // round 15: the Knight Who Found Peace (knights.js)
  g.hamadryads = new Hamadryads(g); // v31: the Hamadryad Oaks, some of the grand oaks of the old forests (hamadryad.js)
  g.vistas_ = new Vistas(g);
  try { installClimb(g); for (const q of treeSpots(g)) addClimbTree(g, q); cityLadders(g); } catch (e) { console.warn('climb.js', e); } // ladder176 (before the land is streamed: the trees' yards are reserved)
  for (const f of g._mvLadders || []) { try { f(); } catch (e) { console.warn('mastervil ladders', e); } } // village175b (Roy 15.11): the masters' towns' ladders (mastervil.js), once the climbing is installed
  g.encounters = new Encounters(g);
  g.interiors = new Interiors(g);
  try { installMimic(g); } catch (e) { console.warn('mimic.js', e); } // Roy 19.11 (mimic.js): the chests' Cowardly Mimic variant
  g.ferry = new Ferry(g);
  try { installCorpses(g); } catch (e) { console.warn('corpse.js', e); } // combat57 (Roy 09.11): monster death animations
  try { installHitReact(g); } catch (e) { console.warn('hitreact.js', e); } // v31b (before the sound director: it defers the hurt voice to it)
  try { installSound(g); } catch (e) { console.warn('sound.js', e); } // round 33 (after g.footstep / g.playerHit / g.hitEnemy exist)
  if (packOn()) { try { installCombatSfx(g); } catch (e) { console.warn('combatsfx.js', e); } } // Roy 11.11: ?sfx=pack (after the sound director: its hooks are the outer ones)
  if (LAB_ON) { try { installSfxLab(g, { ui }); } catch (e) { console.warn('sfxlab.js', e); } } // Roy 11.11: ?sfxlab=1
  g.giants = new GiantsQuest(g); // round 19: the giants at war on the road to the Acheron, and the barbecue that stops them
  g.calm = new Calm(g);
  registerFences(g); // after every place, cave and story site is laid out, so the fences keep clear of them
  markTreasure();
  g.map = new WorldMap(g, sv.fog);
  g.waypoint = new Waypoint(g); // round 33: right-click on the map plants V's own mark (saved in g.flags.waypoint)
  ld.set(.25, TX.ldWorld); await frame();
  // the heroine
  const start = sv.pos ? { x: sv.pos[0], z: sv.pos[1] } : sv.spawn?.(g) || g.story.startPos(); // (spawn: BETA ONLINE, a new character)
  g.player = { pos: new THREE.Vector3(start.x, 0, start.z) };
  // stream the land around her with a progress bar
  const W = g.world;
  for (let i = 0; i < 400; i++) {
    const left = W.chunks.update(start.x, start.z, 30);
    ld.set(.25 + .6 * (1 - Math.min(1, left / 30)), TX.ldWorld);
    await frame();
    if (left <= 0) break;
  }
  W.updateFeatures(start.x, start.z, true);
  g.player = new Player(g, start.x, start.z, g.hero);
  g.player.facing = start.facing ?? Math.PI;
  // a save from the bigger world that now lands in water or inside a wall: put her on the nearest road
  if (moved && !g.world.realm && (W.depthAt(start.x, start.z) > .8 || W.collide.blocked(start.x, start.z, .5))) {
    let bx = start.x, bz = start.z, bd = Infinity;
    for (const r of T.roads) for (const [x, z] of r.pts) { const d = Math.hypot(x - start.x, z - start.z); if (d < bd) { bd = d; bx = x; bz = z; } }
    teleport(bx, bz);
  }
  ld.set(.95, TX.ldReady); await frame();
  g.map.startBuilding();
  snapCam();
  await warmWorld(); // Roy 19.11: the first world frame is ready (black) before the veil lifts
  ld.done();
  g.state = 'play'; syncHideUi(true); g.paused = false; g.musicAuto = true; idleWarm();
  musicAhead(false); // (a few seconds on: the first frames in the world still compile and warm)
  ui.showHud(true); ui.showMinimap(true); syncHud(true); ui.setClock(W.sky.hour);
  herculesUiReady({ round: BUILD_ROUND, mode: isOnline() ? 'online' : 'campaign' }); // the HUD is up: the HERCULES badge, once per launch (js/hercules.js)
  g.fadeV = 1; fade(0, VEIL_IN); // (Roy 19.11: the fade in from black, was 1.2 s after the loading screen)
  if (sv.online && g.flags?.ctl) initCtl(g.flags.ctl); // the character's own control mode (controls.js)
  if (!sv.online) g.story.run(); // (BETA ONLINE: online characters do not play the main story, Roy 26.10)
  else import('./online/tutorial.js').then((m) => { g.tutorial = m.runTutorial(g, S, { input, running: () => Math.hypot(moveVector().x, moveVector().y) > .3 }); }).catch((e) => console.warn('[tutorial]', e)); // BETA ONLINE: Elder Kleon's first steps (Roy 26.10)
}

// dev helpers: ?play=1 &lang=he &touch=1 &god=1 &nohow=1 &x=..&z=.. &hour=.. &stage=.. &lvl=.. &gear=..
labQuery(); // Roy 11.11: ?sfxlab=1 fills in its dev start (js/sfxlab.js); without it nothing changes
const qs = new URLSearchParams(location.search);
// v31b: the language is the launcher's (i18n.js resolveLang: ?lang=, soShell.lang, 'serpents-oath-lang', ...); it is also kept
// in 'serpents-oath-lang' and in the old save's lang field (save.js storeLang), where older launchers read it.
setLang(resolveLang(qs.get('lang')));
storeLang(LANG);
if (!qs.get('play')) showTitle();
if (qs.get('play')) {
  g.state = 'title'; syncHideUi(false); buildTitle(); audio.init();
  if (qs.get('touch')) touchUI = buildTouch(document.getElementById('ui'), TX.touchLabels());
  if (qs.get('god')) g.godmode = true;
  if (qs.get('droprate')) g.dropRate = +qs.get('droprate');
  const sv = { howSeen: !!qs.get('nohow'), skillHowSeen: !!qs.get('nohow'), wh: T.HALF }; // dev positions are in today's world: no shrink migration
  if (qs.get('x')) sv.pos = [+qs.get('x'), +qs.get('z')];
  if (qs.get('place')) { T.initTerrain(); const p = T.PLACES[qs.get('place')]; sv.pos = [p.x + (+qs.get('dx') || 0), p.z + (+qs.get('dz') || 0)]; }
  if (qs.get('hour')) sv.hour = +qs.get('hour');
  if (qs.get('stage')) sv.stage = +qs.get('stage');
  if (qs.get('story')) sv.story = { ch: qs.get('story'), done: (qs.get('done') || '').split(',').filter(Boolean) };
  if (qs.get('masterboss') && !qs.get('story')) { sv.story = { ch: 'ch2', done: [] }; sv.hour ??= 11; } // (online/jobs/masterboss.js dev start: no opening scene, straight to the duel)
  if (qs.get('lvl')) sv.hero = { devKit: true, ultsEarned: true, level: +qs.get('lvl'), weapons: Object.keys(WEAPONS), skills: Object.keys(SKILLS), slots: ['whirl', 'fate', 'thunder'], ult: qs.get('ult') || 'oath' };
  // &gear=id,id,...: wear these pieces (the lvl test hero owns every piece)
  if (sv.hero) { sv.hero.gearOwned = Object.keys(GEAR); if (qs.get('gear')) sv.hero.gear = Object.fromEntries(qs.get('gear').split(',').filter((id) => GEAR[id]).map((id) => [GEAR[id].slot, id])); }
  g.noSave = !!qs.get('nosave');
  // Roy 03.12 (dev / tests, campaign only, never on a save): ?diff=mortal|hero|demigod|titan runs this page at that tier; without it the dev start has no tier (the baseline)
  if (!isOnline() && g.noSave && qs.get('diff')) g.camp = ctxFor(qs.get('diff'));
  if (!g.noSave) sv.keys = player().keys; // the dev start still keeps the player's own keys
  if (!g.noSave && !activeSlot()) g.noSave = true; // (and saves only into a slot already chosen on the home screen)
  startGame(sv);
}
checkForUpdate(); // (a newer round on the site: a notice, never a block)
initBugReports({ client: online, mode: isOnline() ? 'online' : 'campaign' }); // reports written offline last time are sent now
loop();
