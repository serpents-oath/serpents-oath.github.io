// Round 33 (Roy's audio spec): the sound director. It listens to the game and tells audio.js what to play: the music's
// state (scripted > Kraken > boss > a fight > the ship > a town > exploring, with a grace period so a fight does not flap
// on and off), the air of each place, the townsfolk's chatter, V's steps, her weapon's category, her skills' signatures
// and impacts, and every monster's voice and steps. installSound(g) hooks in from outside (wrapping a few g.* functions
// and the Enemy prototype), so the files other people work on barely change; main.js calls g.sound.update(dt) each frame
// (from ambience). Every hook is guarded: a failure here never breaks the game, it only falls back to the old behaviour.
import { audio, addSongs, SONGS, battleSong, LOOP_NAMES, BUSES, AUDIO_OPTS, townSong, hasTheme, REGION_OF, addSfx } from './audio.js';
import { DV_SFX, DV_MIN_SIZE, deathFamilyOf } from './deathvoice.js';
import { citySongs } from './music.js';
import * as AD from './audiodata.js';
import { Enemy } from './entities.js';
import * as FERRY from './ferry.js'; // (a namespace import: if ferry.js stops exporting KrakenArm, nothing breaks)
import { catOf } from './catalog.js';
import { SKILLS } from './weapons.js';
import * as T from './terrain.js';
import { L } from './text.js';
import { t } from './i18n.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const FIGHT = new Set(['chase', 'windup', 'attack', 'leap', 'rush', 'pounce', 'sgChargeWind', 'sgCharge', 'sgCrouch', 'sgAir', 'sgFall', 'special']);
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
// round 33b: a biome's name by its number (terrain.js B), for songs33's REGION_OF
const BIO_NAME = Object.fromEntries(Object.entries(T.B || {}).map(([k, v]) => [v, k]));
// an elite (a miniboss), a giant or a boss: only these bring the full battle themes in the songs33 score
const isBig = (e) => !!(e.elite || e.boss || e.giant || (e.T && (e.T.boss || e.T.bossScale || e.T.giant)));
// Roy 06.11 (deathvoice.js): every monster's own hit / knock / kill sounds, the MapleStory way
for (const [n, d] of Object.entries(DV_SFX)) addSfx(n, d);
const SIZE_ORDER = ['tiny', 'small', 'medium', 'large', 'huge', 'colossal'];
const safe = (fn) => { try { return fn(); } catch (e) { if (!safe.warned) { safe.warned = true; console.warn('sound.js', e); } return undefined; } };

// the settings panel's words (Hebrew and English)
const TX = {
  amb: L('אווירה', 'Ambience'), voice: L('קולות', 'Voices'), mute: L('השתק', 'Mute'), unmute: L('בטל השתקה', 'Unmute'), muted: L('מושתק', 'Muted'),
  opts: L('אפשרויות שמע', 'Audio options'), reduce: L('הפחתת אפקטים עזים', 'Reduce intense effects'), calm: L('הפחתת אווירה', 'Reduce ambience'),
  mono: L('שמע מונו', 'Mono audio'), reset: L('שחזור ברירות מחדל', 'Restore defaults'), on: L('פועל', 'On'), off: L('כבוי', 'Off'),
  reduceHelp: L('שאגות, רעמים ופיצוצים שקטים יותר', 'Quieter roars, thunder and blasts'), calmHelp: L('רוח, גשם והמון שקטים בחצי', 'Wind, rain and crowds at half'),
  monoHelp: L('שני הערוצים יחד, לרמקול אחד או לאוזן אחת', 'Both channels together, for one speaker or one ear'),
};

class SoundDirector {
  constructor(g) {
    this.g = g; this.acc = 0; this.mus = { track: null, since: 0, fightT: 0, calmT: 99, combat: false, region: null, regionCand: null, regionT: 0 };
    this.prof = new Map(); this.prevCd = {}; this.skill = null; this.wId = undefined; this.chatT = new Map(); this.kr = {}; this.ok = true;
  }
  // ---------------------------------------------------------------- per frame (main.js ambience)
  update(dt) {
    const g = this.g, p = g.player; if (!p || !this.ok) return false;
    safe(() => this.listener());
    safe(() => this.weapon());
    safe(() => this.skills());
    safe(() => this.kraken(dt));
    this.acc += dt; this.since = (this.since || 0) + dt;
    if (this.acc < .25) return true;
    const step = this.acc; this.acc = 0;
    try { this.music(step); this.air(); this.chatter(step); } catch (e) { this.ok = false; console.warn('sound.js: falling back to the old music', e); return false; }
    return true;
  }
  listener() {
    const g = this.g, p = g.player.pos, cam = g.R && g.R.camera;
    let rx = 1, rz = 0; if (cam && cam.matrixWorld) { const m = cam.matrixWorld.elements; rx = m[0]; rz = m[2]; }
    audio.setListener?.(p.x, p.z, rx, rz);
  }
  // her weapon's category (catalog.js) for the swing / hit layers, and the sound of taking a new one up
  weapon() {
    const H = this.g.hero; if (!H) return;
    const id = H.weapon, W = H.W, cat = AD.weaponCategory(W, safe(() => catOf(id)));
    audio.setWeapon?.(W, cat);
    audio.setOffhand?.(!!H.gear?.shield); // a shield in the off hand: the blade finisher's shove is the shield bash's (weaponsfx.js)
    if (this.wId !== undefined && id !== this.wId && !this.g.cutscene) audio.sfxPlay('wc_equip', { wc: cat, vol: .8 });
    this.wId = id;
  }
  // a skill starting shows as its cooldown jumping up (castSkill sets H.cds[id] = s.cd): its signature plays then
  skills() {
    const H = this.g.hero; if (!H || !H.cds) return;
    for (const id in H.cds) {
      const v = H.cds[id] || 0, was = this.prevCd[id] ?? 0; this.prevCd[id] = v;
      if (v > was + .2) {
        const A = AD.skillAudio(id, this.skillDef(id)); this.skill = { id, A, at: this.g.time, n: 0, last: -9 };
        if (A.kind !== 'call') audio.sfxPlay('sk_sig', { el: A.el, kind: A.kind, root: A.root, motif: A.motif, vol: 1 });
      }
    }
  }
  skillDef(id) { return SKILLS ? SKILLS[id] : null; }
  // the skill whose blow this is: the one she is casting, else the last cast a moment ago (its bolts, its arc's tail)
  skillHit(e, extra) {
    const g = this.g, p = g.player, S = this.skill; if (!S || !e || !e.pos) return;
    const live = p.skillId === S.id && p.skillT >= 0, recent = g.time - S.at < 4.5; if (!live && !recent) return;
    const R = AD.SKILL_KIND_RULES[S.A.kind] || AD.SKILL_KIND_RULES.strike;
    if (extra && extra.tick2) { audio.sfxPlay('sk_tick', { el: S.A.el, root: S.A.root, pos: e.pos, vol: .8 }); return; }
    if (S.n >= R.impactMax || g.time - S.last < R.impactGap) return;
    S.n++; S.last = g.time;
    audio.sfxPlay('sk_hit', { el: S.A.el, root: S.A.root, pos: e.pos, vol: .9 });
  }
  // ---------------------------------------------------------------- music
  regionId(x, z) {
    const sp = this.g.spawner, r = sp && sp.regionAt ? sp.regionAt(x, z) : null;
    const id = r && r.R && (r.R.id || r.R.key || r.R.name);
    return AD.REGION_MUSIC[id] ? id : this.lastRegion || 'attica';
  }
  realmKey(R) { return R.kind || (String(R.id || '').startsWith('interior:cave') ? 'cave' : String(R.id || '').startsWith('interior:temple') ? 'temple' : R.id); }
  fighters() {
    const g = this.g, p = g.player.pos, out = [];
    for (const e of g.enemies) if (!e.dead && FIGHT.has(e.state) && !e.peaceful && Math.abs(e.pos.x - p.x) < 45 && Math.abs(e.pos.z - p.z) < 45) out.push(e);
    return out;
  }
  // what should be playing now, by priority (audiodata.js MUSIC_RULES)
  want(dt) {
    const g = this.g, p = g.player, w = g.world, M = this.mus, R = w.realm, night = (w.sky && w.sky.night || 0) > AD.MUSIC_RULES.nightAt;
    // a fight: in after a moment of real fighting, out only after a quiet grace (shorter when she fell)
    const foes = this.fighters();
    if (foes.length && !p.dead) { M.fightT += dt; M.calmT = 0; } else { M.fightT = 0; M.calmT += dt; }
    if (!M.combat && M.fightT >= AD.MUSIC_RULES.combatEnter) M.combat = true;
    if (M.combat && M.calmT >= (p.dead ? AD.MUSIC_RULES.combatGraceDeath : AD.MUSIC_RULES.combatGrace)) M.combat = false;
    if (foes.length) M.foes = foes;
    // the Kraken
    const v = g.ferry && g.ferry.voy;
    if (R && this.realmKey(R) === 'ferry' && v) {
      if (v.kr && !v.kr.done) return { id: 'kraken', why: 'kraken', fade: AD.MUSIC_RULES.fade.kraken };
      if (v.warned && !v.kr) return { id: 'kraken_rise', why: 'kraken', fade: AD.MUSIC_RULES.fade.kraken };
    }
    const ship = (R && this.realmKey(R) === 'ferry') || !!p.boat;
    // round 33b: the package's score (audiodata.js MUSIC_SET 'songs33'); whatever it cannot place (the ship, a realm with
    // no theme of its own) falls through to our own rules below, which stay as they were for 'r33'
    if (AD.MUSIC_SET === 'songs33') { const W = safe(() => this.want33(M, R, ship, night, dt)); if (W) return W; }
    if (M.combat && !ship) {
      const list = (M.foes || []).filter((e) => !e.dead);
      if (list.some((e) => e.T && (e.T.boss || e.T.bossScale) || e.boss)) return { id: battleSong(list, p.pos, g.time), why: 'boss', fade: AD.MUSIC_RULES.fade.combatIn };
      if (g.inTown && !R) return { id: this.citySong(g.inTown, true), why: 'combat', fade: AD.MUSIC_RULES.fade.combatIn };
      if (R) { const k = AD.REALM_MUSIC[this.realmKey(R)]; return { id: k ? 'rc_' + k : battleSong(list, p.pos, g.time), why: 'combat', fade: AD.MUSIC_RULES.fade.combatIn }; }
      return { id: 'rc_' + this.regionNow(p.pos, dt), why: 'combat', fade: AD.MUSIC_RULES.fade.combatIn };
    }
    if (ship) return { id: AD.SHIP_MUSIC.trackId, why: 'ship', fade: AD.MUSIC_RULES.fade.ship };
    if (R) {
      const key = this.realmKey(R), base = AD.REALM_MUSIC[key];
      if (base) { const area = AD.REALM_AREAS[key] && AD.REALM_AREAS[key][R.music]; return { id: area || 'rx_' + base, why: 'realm', fade: AD.MUSIC_RULES.fade.realm }; }
      return { id: R.music && SONGS[R.music] ? R.music : 'rx_cave', why: 'realm', fade: AD.MUSIC_RULES.fade.realm }; // a realm made later names its own
    }
    if (g.inTown) return { id: this.citySong(g.inTown, false), why: 'town', fade: AD.MUSIC_RULES.fade.town };
    const reg = this.regionNow(p.pos, dt);
    return { id: (night ? 'rn_' : 'rx_') + reg, why: 'explore', fade: AD.MUSIC_RULES.fade.explore };
  }
  // round 33b, the songs33 score, by priority (the Kraken and the ship are decided above and below, as before):
  //   a fight with an elite, a giant or a boss in it: that foe's full battle theme (battleSong)
  //   a realm: its own theme (realm.music: rl_underworld / rl_tartarus, rl_cave, rl_temple, rl_isle / _ruin / _deep)
  //   a town, else a landmark (within .9 of its radius), else the land (REGION_OF by the biome; reg_highland above y 60)
  // each in its _combat arrangement while a fight lasts (the same enter / grace timings) and, in the open, its _night one
  want33(M, R, ship, night, dt) {
    const g = this.g, p = g.player, F = AD.MUSIC_RULES.fade, combat = M.combat && !ship;
    if (combat) { const big = (M.foes || []).filter((e) => !e.dead && isBig(e)); if (big.length) return { id: battleSong(big, p.pos, g.time), why: 'boss', fade: F.combatIn }; }
    if (ship) return null;
    if (R) {
      const k = R.music; if (!k || !hasTheme(k)) return null;
      return combat ? { id: k + '_combat', why: 'combat', fade: F.combatIn } : { id: k, why: 'realm', fade: F.realm };
    }
    this.regionNow(p.pos, dt); // (still kept: the air and the steps read the region)
    const P = this.place33(p.pos, dt), mode = combat ? '_combat' : night ? '_night' : '', town = P.startsWith('town:');
    let id;
    if (town) { const tid = P.slice(5), tp = T.PLACES && T.PLACES[tid]; id = townSong(tid, tp || {}, this.townBio(tid, tp), mode); }
    else id = P + mode;
    if (!SONGS[id]) return null;
    if (combat) return { id, why: 'combat', fade: F.combatIn };
    return town ? { id, why: 'town', fade: F.town } : { id, why: 'explore', fade: F.explore };
  }
  // the place whose theme plays (songs33): 'town:<id>', 'lm_<landmark>' or 'reg_<land>', steady like the region: a new
  // one counts after 3 s, and a fight keeps the place it began in
  place33(pos, dt) {
    const g = this.g, w = g.world, M = this.mus;
    let place;
    if (g.inTown) place = 'town:' + g.inTown;
    else {
      place = REGION_OF[BIO_NAME[w.biomeAt(pos.x, pos.z)]] || 'reg_meadow';
      if (pos.y > 60) place = 'reg_highland';
      for (const [id, q] of Object.entries(T.PLACES || {})) if ((q.kind === 'landmark' || q.kind === 'sea') && q.x != null && hasTheme('lm_' + id) && Math.hypot(pos.x - q.x, pos.z - q.z) < (q.r || 50) * .9) { place = 'lm_' + id; break; }
    }
    if (!M.place33) M.place33 = place;
    const hold = M.combat && M.why === 'combat';
    if (place !== M.place33) { if (M.placeCand !== place) { M.placeCand = place; M.placeT = 0; } M.placeT += dt; if (M.placeT >= 3 && !hold) { M.place33 = place; M.placeCand = null; } } else M.placeCand = null;
    return M.place33;
  }
  // a town's land, read once at its centre (its theme never changes): only a town with no theme of its own uses it
  townBio(tid, tp) { const c = this.townBios || (this.townBios = {}); if (!(tid in c)) c[tid] = tp && tp.x != null ? BIO_NAME[this.g.world.biomeAt(tp.x, tp.z)] || '' : ''; return c[tid]; }
  // the region she is in, steady: a new one counts after 3 s inside it (riding along a border is one change, not ten)
  regionNow(pos, dt) {
    const M = this.mus, r = this.regionId(pos.x, pos.z);
    if (!M.region) M.region = r;
    const hold = M.combat && M.why === 'combat'; // a fight keeps the region it began in; the new one takes over when it ends
    if (r !== M.region) { if (M.regionCand !== r) { M.regionCand = r; M.regionT = 0; } M.regionT += dt; if (M.regionT >= 3 && !hold) { M.region = r; M.regionCand = null; } } else M.regionCand = null;
    this.lastRegion = M.region; return M.region;
  }
  citySong(city, combat) {
    const id = (combat ? 'twc_' : 'tw_') + city;
    if (!SONGS[id]) safe(() => addSongs(citySongs(city, AD.cityMusic(city))));
    return SONGS[id] ? id : combat ? 'twc_' + AD.cityMusic(city).theme : 'tw_' + AD.cityMusic(city).theme;
  }
  music(dt) {
    const g = this.g, M = this.mus; M.since += dt;
    // a scene, the opening, a story fight with its own music: they play what they play
    if (g.musicAuto === false || g.state !== 'play' || g.storyFight || g.cutscene || g.player.dead) { M.scripted = true; this.level(dt); return; } // (her fall plays 'fate')
    if (M.scripted) { M.scripted = false; M.track = audio.current || null; } // back from a scene: whatever it left counts as playing
    const W = this.want(dt); if (!W || !W.id || !SONGS[W.id]) { this.level(dt); return; }
    if (W.id !== M.track) {
      const place = (w) => w === 'explore' || w === 'town' || w === 'realm';
      const placeOnly = (place(W.why) && place(M.why)) || (W.why === 'combat' && M.why === 'combat'); // (a fight that moves across a border swaps once, not twice)
      if (!placeOnly || M.since >= AD.MUSIC_RULES.minHold) {
        const fade = M.why === 'combat' || M.why === 'boss' ? AD.MUSIC_RULES.fade.combatOut : W.fade;
        audio.play(W.id, { fade }); M.track = W.id; M.why = W.why; M.since = 0; g.song = W.id; g.mAge = 0;
      }
    }
    this.level(dt);
  }
  // round 15's swell, kept: a piece starts strong and sinks back when nothing happens, and swells again near danger
  level(dt) {
    const g = this.g, p = g.player;
    g.mAge = (g.mAge || 0) + dt;
    const near = g.enemies.some((e) => !e.dead && e.state !== 'spawn' && Math.abs(e.pos.x - p.pos.x) < 24 && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < (e.state === 'idle' ? 14 : 24));
    if (near || this.mus.combat) g.mAge = Math.min(g.mAge, 8);
    const hot = this.mus.why === 'kraken' || this.mus.why === 'boss' || this.mus.why === 'combat';
    const lvl = g.cutscene || near || hot || this.mus.why === 'ship' ? 1 : g.mAge < 10 ? 1 : Math.max(.25, 1 - (g.mAge - 10) / 18);
    if (Math.abs(lvl - (g.mLvl ?? 1)) > .02) { audio.setMusicLevel?.(lvl, lvl > (g.mLvl ?? 1) ? .8 : 4); g.mLvl = lvl; }
  }
  // ---------------------------------------------------------------- the air
  air() {
    const g = this.g, p = g.player, w = g.world, sky = w.sky || {}, night = (sky.night || 0) > .5, R = w.realm;
    if (!audio.setLoop) return;
    if (g.ambOverride) { for (const n of LOOP_NAMES) audio.setLoop(n, g.ambOverride[n] || 0); return; } // a scene's own air (opening.js)
    let prof;
    if (R) { const k = this.realmKey(R); prof = k === 'ferry' ? 'ship' : AD.REGION_MUSIC[AD.REALM_MUSIC[k]] ? AD.REGION_MUSIC[AD.REALM_MUSIC[k]].ambienceProfileId : 'cave'; }
    else if (g.inTown) prof = AD.cityMusic(g.inTown).crowd;
    else prof = (AD.REGION_MUSIC[this.mus.region || this.regionId(p.pos.x, p.pos.z)] || AD.REGION_MUSIC.attica).ambienceProfileId;
    const P = { ...(AD.AMBIENCE[prof] || AD.AMBIENCE.meadow) }, want = {};
    for (const n of LOOP_NAMES) want[n] = P[n] || 0;
    // the land under her: forests rustle, open heights blow, the shore breaks (the old rules, on top of the region's own)
    if (!R) {
      const B = T.B || {}, bio = w.biomeAt(p.pos.x, p.pos.z);
      const forest = bio === B.FOREST || bio === B.PINE ? 1 : bio === B.MEADOW || bio === B.OLIVE ? .4 : 0;
      want.forest = Math.max(want.forest, forest * .6); want.birds = Math.max(want.birds, .5 * (forest + (bio === B.FARM ? .4 : 0)));
      const exposed = p.pos.y > 40 || bio === B.ROCK || bio === B.SNOW ? .7 : bio === B.BEACH ? .3 : .16;
      want.wind = Math.max(want.wind, exposed);
      const sea = this.seaNear(p.pos); want.sea = Math.max(want.sea, sea * .7); want.surf = sea > .5 ? (sea - .5) * 1.2 : 0;
      want.river = g.nearRiver ? .6 : p.swimming ? .35 : 0;
      if (g.inTown) { want.birds = Math.max(want.birds, .2); }
    } else {
      const sea = R.sea || 0; want.sea = Math.max(want.sea, sea * .7); want.surf = sea > .5 ? (sea - .5) * 1.2 : 0;
      if (this.realmKey(R) !== 'temple' && this.realmKey(R) !== 'ferry') want.underworld = Math.max(want.underworld, R.drone ?? .7);
      if (this.realmKey(R) === 'ferry') { want.underworld = 0; }
    }
    if (night) { want.birds = 0; want.cicadas = 0; want.forest *= AD.NIGHT_SWAP.forestK; want.crowd *= AD.NIGHT_SWAP.crowd; if (!R) want.night = Math.max(want.night, AD.NIGHT_SWAP.night); }
    // weather: rain (sheltered indoors: much quieter), gusts with it; birds keep quiet in the wet
    const rain = R && !R.rain ? 0 : sky.rain || 0, inside = !!p.inside;
    want.rain = Math.max(want.rain, rain * (inside ? .3 : .95)); want.wind = (want.wind + rain * .25) * (inside ? .45 : 1);
    if (rain > .3) { want.birds = 0; want.cicadas *= .3; }
    if (inside) { want.birds *= .4; want.cicadas *= .4; want.surf *= .5; }
    // round 33b (songs33): the town's murmur is the recording now (audio.js crowd). Loudest at the busy heart of the town,
    // soft toward its edge; zooming the camera out (.6 close .. .87 far) takes it down to a third; hushed at night (x.3);
    // and it steps back while someone speaks to V, as the chatter did. The wind blows less inside a town (x.45).
    if (AD.MUSIC_SET === 'songs33') {
      let crowd = 0;
      if (g.inTown && !R) {
        const S = g.townAt && g.townAt(p.pos.x, p.pos.z, 8), rr = S ? (S.vR ?? S.r * .85) : 1;
        const heart = S ? clamp(1 - Math.hypot(p.pos.x - S.cx, p.pos.z - S.cz) / Math.max(12, rr), 0, 1) : .3;
        const zk = clamp((.87 - (g.cam ? g.cam.zoom ?? .87 : .87)) / .27, 0, 1);
        crowd = (.03 + .15 * heart * heart) * (.33 + .67 * zk) * (night ? .3 : 1) * (this.talking() ? .5 : 1);
        want.wind *= .45;
      }
      want.crowd = crowd; this.crowdLvl = crowd;
    }
    for (const n of LOOP_NAMES) audio.setLoop(n, clamp(want[n] || 0, 0, 1.2));
  }
  seaNear(p) {
    let s = 0; const w = this.g.world; if (!w.waterLevel) return 0;
    for (const [dx, dz] of [[0, 0], [18, 0], [-18, 0], [0, 18], [0, -18], [30, 30], [-30, -30], [30, -30], [-30, 30]]) { const l = w.waterLevel(p.x + dx, p.z + dz); if (l != null && Math.abs(l) < .05) s++; }
    return Math.min(1, s / 4);
  }
  // ---------------------------------------------------------------- the townsfolk's chatter
  // pairs talking in the street murmur (never words), placed where they stand; heard from nearer when the camera is close
  // (zoom .6) than when it is pulled back (.87); everything steps back while someone speaks to V
  talking() { const g = this.g, ui = g.ui || {}; return !!((ui.speaker && ui.speaker !== 'none') || ui.talking || g.cutscene); }
  chatter() {
    const g = this.g, talk = this.talking();
    audio.setVoiceDuck?.(talk ? .25 : 1);
    if (AD.MUSIC_SET === 'songs33') return; // round 33b: the crowd recording (air) replaces the per-villager murmur
    if (!g.villagers || !g.villagers.size || g.world.realm) return;
    const p = g.player.pos, zoom = g.cam ? g.cam.zoom || .6 : .6, zk = clamp((zoom - .6) / .27, 0, 1), max = 16 - zk * 6, vol = 1 - zk * .45;
    for (const npc of g.villagers.values()) {
      if (npc.hidden || npc.mode !== 'chat' || !npc.anim || !npc.anim.talk) continue;
      const dx = npc.pos.x - p.x, dz = npc.pos.z - p.z; if (Math.abs(dx) > max || Math.abs(dz) > max) continue;
      const now = g.time, next = this.chatT.get(npc.id) || 0; if (now < next) continue;
      this.chatT.set(npc.id, now + 1.1 + (hash(npc.id + now.toFixed(0)) % 140) / 100);
      audio.sfxPlay('chat', { pos: npc.pos, max, vol, p: .75 + (hash(npc.id) % 60) / 100 });
    }
  }
  // ---------------------------------------------------------------- the Kraken (ferry.js voyage state)
  // The Kraken's theme builds as its arms strike: krakenStrike(k) is the one call a fight needs (the KrakenArm hook below
  // makes it; a rebuilt ferry.js can call g.sound?.krakenStrike?.(1) itself on each blow). The build falls back slowly
  // toward a floor that rises the longer the fight lasts.
  krakenStrike(k = 1) { const K = this.kr; if (this.g.time - (K.lastStrike || -9) < .4) return; K.lastStrike = this.g.time; K.int = Math.min(2.2, (K.int ?? .15) + .55 * k); audio.setIntensity?.(K.int, .5); }
  kraken(dt = 0) {
    const v = this.g.ferry && this.g.ferry.voy, K = this.kr, on = this.mus.track === 'kraken';
    if (on) {
      if (!K.on) { K.on = true; K.t = 0; K.int = .15; audio.setIntensity?.(K.int, .2); }
      K.t += dt; const floor = Math.min(1, K.t / 120);
      if (K.int > floor) { K.int = Math.max(floor, K.int - dt * .035); if ((K.tick = (K.tick || 0) + dt) > .5) { K.tick = 0; audio.setIntensity?.(K.int, 1.5); } }
      else if (K.int < floor) { K.int = floor; audio.setIntensity?.(K.int, 2); }
    } else if (K.on) { K.on = false; K.int = 0; audio.setIntensity?.(0, 2); }
    if (!v) { if (!K.on) this.kr = {}; return; }
    if (v.warned && !K.warned) { K.warned = true; audio.sfxPlay('kraken_rise_sfx'); }
    if (v.kr && !K.kr) { K.kr = true; audio.sfxPlay('kraken_roar'); }
    if (v.kr && v.kr.done && !K.done) { K.done = true; audio.sfxPlay('kraken_sink'); }
  }
  // ---------------------------------------------------------------- monsters (Enemy.prototype hooks)
  profile(e) {
    let P = this.prof.get(e.type);
    if (!P) { P = AD.monsterAudio(e.type, e.T || {}); this.prof.set(e.type, P); }
    return P;
  }
  enemyTick(e, dt) {
    const g = this.g, p = g.player; if (!p || e.dead || !e.pos || !e.T || e.hidden) return;
    const A = e._au || (e._au = { st: e.state, x: e.pos.x, z: e.pos.z, acc: 0, vcd: 1 + Math.random() * 3, step: 0 });
    const P = this.profile(e), dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz), st = e.state;
    A.vcd -= dt;
    if (st !== A.st) { const was = A.st; A.st = st; if (d < P.reach) this.enemyState(e, P, was, st, d); }
    const mv = Math.hypot(e.pos.x - A.x, e.pos.z - A.z); A.x = e.pos.x; A.z = e.pos.z;
    if (d > P.reach || mv > 3) return; // (a teleport is not a step)
    // idle voices, now and then, when she is near enough to hear
    if ((st === 'idle' || st === 'wander') && A.vcd <= 0 && d < P.reach * .7) { A.vcd = 6 + Math.random() * 10; if (Math.random() < P.idle) this.voice(e, P, 'idle', .6); }
    // steps: by the ground covered, a stride to the creature's size; none for the tiny, the floating or the far
    if (P.step === 'none' || P.size === 'tiny' || d > P.reach * .65) return;
    A.acc += mv; const stride = { small: .55, medium: .85, large: 1.3, huge: 2.1, colossal: 3 }[P.size] || .85;
    if (A.acc >= stride) { A.acc = 0; A.step ^= 1; audio.sfxPlay('mon_step', { step: P.step, w: P.w * (st === 'chase' ? 1.1 : .8), k: (P.size === 'small' ? 1.3 : P.size === 'large' ? .8 : P.size === 'huge' || P.size === 'colossal' ? .6 : 1) * (A.step ? 1.04 : .96), pos: e.pos, max: P.reach * .65 }); }
  }
  enemyState(e, P, was, st) {
    if (P.stone || e.T.mimic) { // the stone knights: grinding, rolling, a heavy leap (their slam is entities.js 'bash')
      const S = e.T.stone || {};
      if (st === 'sgChargeWind') audio.sfxPlay('stone_grind', { pos: e.pos, dur: (S.charge && S.charge.wind) || .8 });
      else if (st === 'sgCharge') audio.sfxPlay('stone_roll', { pos: e.pos, dur: Math.min(2.2, ((S.charge && S.charge.max) || 12) / ((S.charge && S.charge.speed) || 13) + .3), speed: (S.charge && S.charge.speed) || 13, max: 46 });
      else if (st === 'sgCrouch') audio.sfxPlay('stone_grind', { pos: e.pos, dur: (S.leap && S.leap.crouch) || .5, vol: .8 });
      else if (st === 'sgAir') audio.sfxPlay('stone_whoosh', { pos: e.pos, dur: (S.leap && S.leap.rise) || .4 });
      else if (st === 'sgFall') audio.sfxPlay('stone_whoosh', { pos: e.pos, dur: (S.leap && S.leap.fall) || .25, vol: 1.2 });
      else if (st === 'chase' && (was === 'idle' || was === 'wander')) audio.sfxPlay('stone_grind', { pos: e.pos, dur: .7, vol: .8 });
      return;
    }
    if (st === 'chase' && (was === 'idle' || was === 'wander' || was === 'spawn')) { if (e._au.vcd <= 2) this.voice(e, P, 'aggro', 1); e._au.vcd = 4; }
    else if (st === 'windup' && Math.random() < .45 && e._au.vcd <= 0) { this.voice(e, P, 'attack', .8); e._au.vcd = 1.6; }
  }
  voice(e, P, kind, vol = 1) { audio.sfxPlay('mon_voice', { voice: P.voice, f0: P.f0 * (.94 + Math.random() * .12), w: P.w, kind, pos: e.pos, max: P.reach, vol }); }
  enemyHurt(e) {
    const P = this.profile(e), A = e._au || (e._au = { st: e.state, x: e.pos.x, z: e.pos.z, acc: 0, vcd: 0, step: 0 }), now = this.g.time;
    if (this.g.hitReact?.on) return; // v31b: each type's own hurt sound (hitreact.js) plays instead
    if (now - (A.hurt || -9) < .55) return; A.hurt = now;
    this.monHit(e, false);
  }
  // Roy 06.11 (deathvoice.js): a foe's three sounds. Its death plays only its own kill groan (nothing generic over it); a blow
  // plays 'hit' or, when it knocks the foe back, 'knock' (hitreact.js decides; the weapon's impact plays apart, as before)
  dvFam(e) {
    const boss = !!(e.boss || e.T?.boss || e.T?.bossScale || e.T?.giant), key = e.type + (boss ? '!' : '');
    let F = this.dvf?.get(key); if (F) return F;
    const P = this.profile(e), fam = deathFamilyOf(P.fam, e.type, { ...(e.T || {}), boss }), m = DV_MIN_SIZE[fam];
    const size = m && SIZE_ORDER.indexOf(P.size) < SIZE_ORDER.indexOf(m) ? m : P.size, Z = AD.MONSTER_SIZES[size] || AD.MONSTER_SIZES.medium;
    F = { fam, k: Z.k, w: Z.w, reach: P.reach }; (this.dvf || (this.dvf = new Map())).set(key, F); return F;
  }
  dvPlay(e, kind) {
    const F = this.dvFam(e), n = 'dv_' + kind + '_' + F.fam, D = DV_SFX[n]; if (!D) return;
    audio.sfxPlay(n, { k: F.k * (.96 + Math.random() * .08), w: F.w, vol: D.vol, pos: e.pos, max: F.reach * (kind === 'die' ? 1.3 : 1) });
  }
  monHit(e, knock) { if (!e._noVoice) this.dvPlay(e, knock ? 'knock' : 'hit'); }
  enemyDie(e) { this.dvPlay(e, 'die'); }
  // a death with no Enemy behind it (the Kraken): its family's kill groan, at a size
  deathAt(fam, pos, size = 'colossal') {
    const n = 'dv_die_' + fam, D = DV_SFX[n], Z = AD.MONSTER_SIZES[size]; if (!D || !Z) return;
    audio.sfxPlay(n, { k: Z.k, w: Z.w, vol: D.vol, ...(pos ? { pos, max: 60 } : {}) });
  }
}

// the hooks. Each wraps a function and calls the old one first; the sound comes after and can never stop it.
export function installSound(g) {
  const S = new SoundDirector(g); g.sound = S;
  // her steps: the real ground (overworld.js surfaceAt), a town's paving, a jetty or a ship's deck, shallow water; never
  // on horseback or in the air (a mount makes its own sounds)
  const step0 = g.footstep;
  if (step0) g.footstep = (pos, depth, o = {}) => {
    const p = g.player;
    if (p && (p.mounted || p.boat)) return;
    let s = null;
    try {
      s = depth > .35 ? 'wade' : depth > .08 ? 'water' : null;
      if (!s && !g.world.realm) { if (T.deckAt && T.deckAt(pos.x, pos.z) != null) s = 'wood'; else if (T.paveAt && T.paveAt(pos.x, pos.z) > 0) s = 'tile'; }
      if (!s) s = g.world.surfaceAt(pos.x, pos.z);
      const reg = !g.world.realm && S.mus.region; if ((reg === 'thera' || reg === 'forge') && (s === 'gravel' || s === 'dirt' || s === 'stone')) s = 'ash';
      s = AD.stepOf(s);
    } catch (e) { return step0(pos, depth, o); }
    if (audio.step) audio.step(s, o); else step0(pos, depth, o);
  };
  // a blow that found no one: the thin tail of a miss
  const ph0 = g.playerHit;
  if (ph0) g.playerHit = (...a) => { const r = ph0(...a); if (!r && !g.player?.mounted) safe(() => audio.sfxPlay('wc_miss', { vol: .9 })); return r; };
  // a skill's blows: its element's impact (limited per cast), its second ticks a soft pulse
  const he0 = g.hitEnemy;
  if (he0) g.hitEnemy = (e, mul, heavy, from, extra = {}) => { const r = he0(e, mul, heavy, from, extra); safe(() => S.skillHit(e, extra)); return r; };
  const hr0 = g.hitRaw;
  if (hr0) g.hitRaw = (e, amount, from, extra = {}) => { const r = hr0(e, amount, from, extra); safe(() => S.skillHit(e, extra)); return r; };
  // the monsters (the Kraken's arms have their own set)
  const P = Enemy.prototype;
  if (!P._soundHooked) {
    P._soundHooked = true;
    const up0 = P.update, dmg0 = P.damage, die0 = P.die;
    P.update = function (dt, ...rest) { const r = up0.call(this, dt, ...rest); if (this.g && this.g.sound && !this._noVoice) safe(() => this.g.sound.enemyTick(this, dt)); return r; };
    P.damage = function (amount, ...rest) { const hp = this.hp, r = dmg0.call(this, amount, ...rest); if (this.hp < hp && !this.dead && this.g && this.g.sound && !this._noVoice) safe(() => this.g.sound.enemyHurt(this)); return r; };
    P.die = function (...a) { const was = this.dead, r = die0.apply(this, a); if (!was && this.g && this.g.sound && !this._noVoice) safe(() => this.g.sound.enemyDie(this)); return r; };
  }
  const KA = FERRY.KrakenArm && FERRY.KrakenArm.prototype;
  if (KA && !KA._soundHooked) {
    KA._soundHooked = true; KA._noVoice = true;
    const kup = KA.update, kdmg = KA.damage, kem = KA.emerge;
    if (kem) KA.emerge = function (...a) { const r = kem.apply(this, a); safe(() => audio.sfxPlay('kraken_arm', { pos: this.base || this.pos, max: 60 })); return r; };
    if (kup) KA.update = function (...a) {
      const m0 = this.mode, r = kup.apply(this, a), m = this.mode;
      if (m !== m0) safe(() => {
        const o = { pos: this.base || this.pos, max: 60 };
        if (m === 'slam' || m === 'sweep') { if (g.time > (this._kSlam || 0)) { this._kSlam = g.time + .8; audio.sfxPlay('kraken_slam', { ...o, vol: .7 }); } S.krakenStrike(m === 'slam' ? 1 : .8); }
        else if (m === 'grab' || m === 'ink') S.krakenStrike(.6);
        else if (m === 'hold') audio.sfxPlay('kraken_grab', o);
        else if (m === 'sink' || m === 'sub') audio.sfxPlay('kraken_arm', { ...o, vol: .5 });
      });
      return r;
    };
    if (kdmg) KA.damage = function (amount, ...rest) { const hp = this.hp, r = kdmg.call(this, amount, ...rest); if (this.hp < hp && g.time > (this._kHurt || 0)) { this._kHurt = g.time + 1.2; safe(() => audio.sfxPlay('kraken_hurt', { pos: this.base || this.pos, max: 60, vol: .8 })); } return r; };
  }
  // the settings: two more sliders (ambience, voices), a mute on each, and the options, added to the volume panel
  if (g.ui && g.ui.volumePanel && !g.ui._soundPanel) {
    g.ui._soundPanel = true;
    const vp0 = g.ui.volumePanel;
    g.ui.volumePanel = (...a) => { const el = vp0(...a); safe(() => audioPanel(el, g)); return el; };
  }
  return S;
}

// the panel: the volume box gets Ambience and Voices sliders and a mute on every row; a second box holds the options
function audioPanel(root, g) {
  const box = root.querySelector('fieldset.volbox') || root; if (!box) return;
  const mk = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; };
  const LBL = { amb: TX.amb, voice: TX.voice };
  for (const k of ['amb', 'voice']) {
    if (box.querySelector(`input[data-k="${k}"]`)) continue; // (the panel may already have it)
    const v = Math.round((audio.getVolume?.(k) ?? 1) * 100);
    const row = mk(`<label class="volrow"><span class="vl">${t(LBL[k])}</span><input type="range" min="0" max="100" step="5" value="${v}" data-k="${k}" style="--v:${v}%" aria-label="${t(LBL[k])}"><output>${v}%</output></label>`);
    const inp = row.querySelector('input'), out = row.querySelector('output');
    inp.addEventListener('input', () => { const x = +inp.value; inp.style.setProperty('--v', x + '%'); out.textContent = x + '%'; audio.setVolume?.(k, x / 100); });
    inp.addEventListener('keydown', (e) => { if (/^(Arrow|Page|Home|End)/.test(e.key)) e.stopPropagation(); });
    box.appendChild(row);
  }
  // a mute on each row (the slider keeps its place)
  box.querySelectorAll('input[type=range][data-k]').forEach((inp) => {
    const k = inp.dataset.k; if (!BUSES.includes(k) || inp.parentElement.querySelector('.mutesw')) return;
    const b = mk(`<button type="button" class="slab ghost mutesw" style="min-width:0;padding:2px 8px;font-size:14px"></button>`);
    const draw = () => { const m = audio.getMute?.(k); b.textContent = t(m ? TX.muted : TX.mute); b.title = t(m ? TX.unmute : TX.mute); b.setAttribute('aria-label', t(m ? TX.unmute : TX.mute)); b.setAttribute('aria-pressed', String(!!m)); inp.style.opacity = m ? .45 : 1; };
    b.onclick = (e) => { e.preventDefault(); audio.setMute?.(k, !audio.getMute?.(k)); draw(); };
    draw(); inp.parentElement.appendChild(b);
    const row = inp.parentElement; row.style.gridTemplateColumns = '92px 1fr 56px auto';
  });
  if (root.querySelector('.audopts')) return;
  const opts = mk(`<fieldset class="volbox audopts"><legend>${t(TX.opts)}</legend></fieldset>`);
  const HELP = { reduce: TX.reduceHelp, calm: TX.calmHelp, mono: TX.monoHelp };
  for (const k of AUDIO_OPTS) {
    const b = mk(`<button type="button" class="slab ghost"></button>`), help = mk(`<small class="sethelp"></small>`);
    help.textContent = t(HELP[k]);
    const draw = () => { const on = audio.getOpt?.(k); b.textContent = `${t(TX[k])}: ${t(on ? TX.on : TX.off)}`; b.setAttribute('aria-pressed', String(!!on)); };
    b.onclick = () => { audio.setOpt?.(k, !audio.getOpt?.(k)); draw(); audio.sfxPlay?.('ui'); };
    draw(); opts.append(b, help);
  }
  const rs = mk(`<button type="button" class="slab ghost"></button>`); rs.textContent = t(TX.reset);
  rs.onclick = () => {
    audio.resetVolume?.();
    root.querySelectorAll('input[type=range][data-k]').forEach((inp) => { const v = Math.round((audio.getVolume?.(inp.dataset.k) ?? 1) * 100); inp.value = v; inp.style.setProperty('--v', v + '%'); const o = inp.parentElement.querySelector('output'); if (o) o.textContent = v + '%'; inp.style.opacity = 1; const m = inp.parentElement.querySelector('.mutesw'); if (m) { m.textContent = t(TX.mute); m.setAttribute('aria-pressed', 'false'); } });
    opts.querySelectorAll('button[aria-pressed]').forEach((b, i) => { const k = AUDIO_OPTS[i]; if (k) b.textContent = `${t(TX[k])}: ${t(TX.off)}`; b.setAttribute('aria-pressed', 'false'); });
    audio.sfxPlay?.('ui');
  };
  opts.append(rs);
  const anchor = root.querySelector('.setbox'); if (anchor) anchor.before(opts); else root.appendChild(opts);
}
