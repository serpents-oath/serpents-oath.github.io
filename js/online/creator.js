// BETA ONLINE, Phase D: character creation (spec 6), on the sanctuary's stage. The harbour and the temple stay; the new
// hero stands large on the temple's top step, between two columns near where Val stands on the home screen, facing the one making it with its weapon lowered at rest (Roy 27.10 09:19, selectposes.js), turned by hand to show every side
// (drag it, or the turn buttons and keys). On the reading side: the choices (spec 6.3: body, three hairstyles, a hair colour (Roy 26.10 18:50:
// six, white among them), four skin tones, the eyes' type and colour, three outfits (Roy 29.10), a
// sword, spear or axe; switching the body keeps the same place in the hair and outfit lists), then the name: Check Name
// asks the server (AVAILABLE / NAME TAKEN / INVALID NAME with the rule broken; editing the name clears the answer), and
// Create stays shut until the name in the field is available. Create asks once more (the name is for good), then the server
// makes the character (create_character: everything checked again there), the game paints its portrait for the website
// (portrait.js, set_character_portrait) and the sanctuary opens with the new hero chosen.
// Keys: up / down move between the rows, left / right change a row's choice, Enter checks the name or
// presses a button, Esc leaves a field, closes the window or goes back. The mouse: every choice, button and the hero.
// uilang (Roy 27.10 07:30): the choices are one large window floating over the sanctuary (the game's window language,
// style.css uilang), not a half-screen drawer; the camera comes closer (the harbour and the temple at 3x instead of 2x, so not
// all of the temple shows) and the new hero stands on its plinth between two columns, beside the window, its plinth lit.
// The window is on the right in every language (Roy 27.10 07:41), the hero on the left.
import { LANG } from '../i18n.js';
import { icon, hint } from '../home.js';
import { makeHero, dropHero, armHero, setEyes } from './heroes.js';
import { setDress } from '../models.js';
import { VAL_LOOK, ROWS, BODIES, HAIRS, HAIR_COLORS, SKINS, OUTFITS, step, withBody, validAppearance, cleanAppearance, SKIN_HEX, HAIR_TONES, EYE_HEX, OUTFIT_DRESS } from './appearance.js';
import { characterNameProblem, CHAR_NAME } from './names.js';
import { ot, ruleText } from './strings.js';
import { errorText } from './messages.js';
import { uploadPortrait } from './portrait.js';
import { heroStage } from './sanctuary.js';
import { rest, restPose, idleState, creatorIdle, idleOf } from './selectposes.js'; // (Roy 27.10 09:19: the hero faces the one making it, the weapon lowered, at rest; Roy 29.10: and lives there, selectposes.js creatorIdle)

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lang = () => (LANG === 'he' ? 'he' : LANG === 'es' ? 'es' : 'en');
const PREV = [80, 144], FRAME = 2.8; // the new hero: 2.8 m from the feet up in 144 pixels (the scale of 2.6 m in 134: room above for a spear standing at rest, selectposes.js), shown at 3x like the temple behind it (the select's pixel size, closer)
const ZOOM = 2, PX = +(2.59 * ZOOM).toFixed(2); // (Roy 2.11: "only the two columns and the hero, in proportion": one bay fills the place left of the window, and the hero is drawn at the select's own scale times ZOOM, 133 css px a metre there) // the stage drawn 1.5 times larger: a canvas pixel of the harbour and the temple is 3 css pixels (2 on the select)
const HERO_AT = [440, 632]; // where the hero's feet go on the 1280 x 720 stage: left of the window, near the foot (Roy 27.10 07:41: the window on the RIGHT in every language)

// ctx: client, sfx, temple, cssX(scene x), still, back(), made(row, note)
export function openCreator(scene, ctx) {
  const st = { a: { ...VAL_LOOK }, name: '', status: '', rule: '', err: '', checkedFor: null, busy: false, modal: false, yaw: 0, yawTo: 0, focusRow: 0, phase: '' };
  const HS = heroStage({ size: PREV, frame: FRAME });
  // Roy 31.10 ("the character becomes darker / more red"): the hero is lit by the stage's hour with most of its colour cast
  // taken off, so a skin, a hair colour or a cloth reads as itself at dusk and at night too
  const NEUTRAL = .65, light = () => HS.light(ctx.temple.palette, { neutral: NEUTRAL });
  light();
  // the camera: the stage (the harbour and the temple canvases) scaled by ZOOM about a point chosen so that one bay's plinth lands at
  // HERO_AT; of the five bays, the one that lands nearest (the zoom must still cover the whole stage, so the point is held inside it).
  // The hero stands on that plinth (temple.js box.stand), between its two columns.
  const FEET = ctx.temple.box?.stand ?? ctx.temple.geo.sy;
  const W = 1280, H = 720, T = HERO_AT;
  const clampv = (v, a, b) => Math.max(a, Math.min(b, v));
  const cam = [0, 1, 2, 3, 4].map((i) => {
    const P = [ctx.cssX(ctx.temple.bayX(i)), FEET * 2 + 2];
    const O = [0, 1].map((k) => clampv((ZOOM * P[k] - T[k]) / (ZOOM - 1), 0, k ? H : W)); // (O + ZOOM (P - O) = T, held inside)
    const at = [ZOOM * P[0] - (ZOOM - 1) * O[0], ZOOM * P[1] - (ZOOM - 1) * O[1]];
    return { i, O, at, miss: Math.hypot(at[0] - T[0], at[1] - T[1]) };
  }).sort((a, b) => a.miss - b.miss)[0];
  const stageEl = scene.closest('.hstage');
  // the scale as a transform from the top-left corner
  const tx = -(ZOOM - 1) * cam.O[0], ty = -(ZOOM - 1) * cam.O[1];
  stageEl?.style.setProperty('--cz', `translate(${tx}px, ${ty}px) scale(${ZOOM})`);
  let rig = null, rigKey = '';
  // the idle (Roy 29.10: "she shouldn't just stand there": she looks round, shifts her weight, examines and plays with her
  // weapon, selectposes.js creatorIdle): its clock lives here, not on the rig, so a new look goes on in the same moment.
  // ?still=1 (tests, pictures) holds her at rest as before; reduced motion keeps only small glances and a gentle look.
  const frozen = ctx.frozen ?? ctx.still, soft = !!ctx.still && !frozen, idle = idleState();
  const box = document.createElement('div'); box.className = 'creator';
  const how = { inPlace: 0, graft: 0, rebuild: 0 }; // (tests/creator_looks.mjs: how each change of look went on)
  Object.defineProperties(box, { __hs: { value: HS }, __warm: { value: () => (warmStart ? warmQ.length + warmBusy : -1) }, __rig: { value: () => rig }, __st: { value: st }, __idle: { value: () => idleOf(idle) }, __how: { value: how }, __step: { value: (dt) => { st.yaw += (st.yawTo - st.yaw) * Math.min(1, dt * 8); live(dt); } } }); // (tests: tests/select_poses.mjs, tests/creator_idle.mjs)
  scene.appendChild(box);
  const prev = document.createElement('canvas'); prev.width = PREV[0]; prev.height = PREV[1]; prev.className = 'cprev';
  // Roy 31.10 ("sharpen the character's look, even a bit more 4K"): the preview's canvas holds as many pixels as it covers on
  // the screen (its css size times the stage's scale times devicePixelRatio), and the hero is drawn at up to twice that and
  // filtered down (supersampled), within a budget of render pixels; the outlines keep a firm width on screen (about three and a half
  // device pixels at 1080p). It was 80 x 144 pixels blown up 4.5 times at 1920 x 1080. ?creatorpx=1 draws it the old way.
  const OLD_PX = /[?&]creatorpx=1\b/.test(location.search), SS_MAX = 2, BUDGET = 5.2e6; // (Roy 2.11: the hero larger, PX 5.2: room for 2x at 1440p)
  let sharpKey = '';
  function sharpen() {
    if (OLD_PX) return false;
    const fit = scene.closest('.hstage')?.getBoundingClientRect().width / 1280 || 1, dpr = Math.min(3, window.devicePixelRatio || 1);
    const dev = PX * fit * dpr; // device pixels per pixel of PREV
    const ow = Math.max(PREV[0], Math.round(PREV[0] * dev)), oh = Math.max(PREV[1], Math.round(PREV[1] * dev));
    const ss = Math.max(1, Math.min(SS_MAX, Math.sqrt(BUDGET / (ow * oh)))), k = (ow / PREV[0]) * ss;
    const key = `${ow}x${oh}@${k.toFixed(3)}`; if (key === sharpKey) return false;
    sharpKey = key;
    HS.setScale(k, Math.max(1, Math.max(1.5, dev * .8) * ss)); // (the lines: ~3.5 device pixels at 1080p, 5 at 1440p)
    // (a canvas's size set clears it: the caller draws the hero again in the same task, so no empty frame is ever shown)
    if (prev.width !== ow) prev.width = ow; if (prev.height !== oh) prev.height = oh;
    prev.classList.add('hd');
    return true;
  }

  // Roy 29.10: "every time something is changed, the model's animation restarts; it must be static and stable": a change of
  // look goes on the hero standing there, in the middle of what it is doing (the idle's clock, its act, the breath, the
  // cloth and the braids as they hang, the turn): the eyes, the outfit and the weapon are changed on the rig itself; a skin
  // or hair colour takes the materials of a hero built aside with the new look (the same parts, one for one); only a new
  // body or hairstyle (other parts) is a new rig, and it takes over the pose the old one stood in.
  function buildRig() {
    const key = JSON.stringify(st.a); if (key === rigKey && rig) return rig;
    if (!rig) { rig = solo(makeHero(st.a)); rest(rig, 30); }
    else restyle(JSON.parse(rigKey));
    rigKey = key; return rig;
  }
  // the hero here is drawn part by part, never batched (rigbatch.js: merged per bone into skinned copies, which pays off for a
  // crowd, not for one figure): a batched rig merged again on every change of material (a skin, a hair colour, a cloth tone),
  // each time new skinned shaders to compile and new buffers to upload in the frame of the click (Roy 31.10, the flicker)
  const solo = (r) => { r.root.userData.rb = 'off'; return r; };
  const BONES = ['body', 'hip', 'torso', 'head', 'armL', 'armR', 'elbowL', 'elbowR', 'handL', 'handR', 'legL', 'legR', 'kneeL', 'kneeR'];
  function restyle(was) {
    const a = st.a, diff = Object.keys(a).filter((k) => a[k] !== was[k]);
    if (diff.includes('body') || diff.includes('hair')) return rebuild();
    if (diff.includes('weapon')) { armHero(rig, a.weapon); rig._ciB = null; if (frozen) restPose(rig); } // (the idle's hold on the old weapon let go; held still, the new one lowered at rest at once: a spear on its butt, not a sword's point-down hold)
    if (diff.includes('skin') || diff.includes('hair_color')) { if (!graft()) return rebuild(); }
    else { if (diff.includes('eyes') || diff.includes('eye_color')) setEyes(rig, a); if (diff.includes('outfit')) setDress(rig, OUTFIT_DRESS[a.outfit]); how.inPlace++; }
    rig.look = { ...a };
  }
  // the parts that make the look, in order (not the weapon and the shield it moves about, nor the batch's merged copies,
  // models.js rigbatch)
  function parts(r) {
    const skip = new Set([r.weaponR, r.weaponL, r.shieldL, r.shieldBase, r.shieldBack, r.shield, r.sword].filter(Boolean)), out = [];
    const walk = (o) => { if (skip.has(o) || o.userData.rbProxy) return; if (o.isMesh) out.push(o); for (const c of o.children) walk(c); };
    walk(r.root); return out;
  }
  function graft() {
    let fresh = null;
    try {
      fresh = makeHero(st.a);
      const A = parts(rig), B = parts(fresh);
      // (a hand's mesh takes the shape of its grip, js/hands.js: the live hand holds the weapon, the one built aside is open;
      // the same part all the same)
      const hand = (o) => { for (; o; o = o.parent) if (o.userData?.hand) return true; return false; };
      if (A.length !== B.length || A.some((m, i) => m.geometry !== B[i].geometry && !(hand(m) && hand(B[i]) && m.name === B[i].name) && (m.geometry.attributes.position.count !== B[i].geometry.attributes.position.count || m.parent?.name !== B[i].parent?.name))) return false;
      A.forEach((m, i) => { m.material = B[i].material; if ('dm0' in B[i].userData) m.userData.dm0 = B[i].userData.dm0; else delete m.userData.dm0; });
      if (rig.hd && fresh.hd) for (const k of ['eo', 'lo', 'skin', 'fm']) rig.hd[k] = fresh.hd[k];
      rig.s = fresh.s; rig._toned = fresh._toned;
      how.graft++; return true;
    } catch (e) { console.warn('creator look', e); return false; } finally { if (fresh) dropHero(fresh); }
  }
  function rebuild() {
    const old = rig, nr = solo(makeHero(st.a)); rest(nr, 30);
    nr.phase = old.phase; // (the breath goes on where it was)
    for (const k of BONES) if (old[k] && nr[k]) nr[k].quaternion.copy(old[k].quaternion);
    if (old.body && nr.body) nr.body.position.copy(old.body.position);
    if (old._ciU) nr._ciU = old._ciU.map(([o, q]) => { const k = BONES.find((b) => old[b] === o); return k && nr[k] ? [nr[k], q.clone(), nr[k].position.clone()] : null; }).filter(Boolean);
    nr.root.rotation.y = old.root.rotation.y;
    dropHero(old); rig = nr; how.rebuild++;
  }
  const calm = () => (drag || Math.abs(st.yawTo - st.yaw) > .03 ? 0 : 1); // (turned by hand: the idle steps aside)
  function live(dt) { const r = buildRig(); creatorIdle(r, idle, dt, { calm: calm(), soft }); r.root.rotation.y = st.yaw; HS.draw(r, prev); }
  function drawPreview() { if (!frozen) return live(0); const r = buildRig(); r.root.rotation.y = st.yaw; HS.draw(r, prev); }
  // the window resized or moved to another screen: the canvas follows (checked a few times a second), drawn again at once
  let sharpT = 0;
  function resharp(dt) { sharpT += dt; if (sharpT < .25) return false; sharpT = 0; if (!box.querySelector('.cstage')) return false; return sharpen(); }

  // ---- the page
  // the window brought to `to` in place: the same elements kept wherever they are the same kind (and, for a chip, the same
  // choice), their attributes and text changed; only what is new is added, only what is gone removed. The hero's stage
  // (data-keep) keeps its canvas; a field keeps what is typed in it while it has the focus; .focus stays where it is.
  const sameNode = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && (a.nodeType !== 1 || (a.dataset.row === b.dataset.row && a.dataset.v === b.dataset.v && a.dataset.a === b.dataset.a && (a.classList[0] || '') === (b.classList[0] || '')));
  function morph(a, b) {
    if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    for (const at of [...a.attributes]) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
    for (const at of b.attributes) {
      let v = at.value; if (at.name === 'class' && a.classList.contains('focus') && !b.classList.contains('focus')) v += ' focus';
      if (a.getAttribute(at.name) !== v) a.setAttribute(at.name, v);
    }
    if (a.tagName === 'INPUT') { const v = b.getAttribute('value') ?? ''; if (document.activeElement !== a && a.value !== v) a.value = v; a.disabled = b.hasAttribute('disabled'); return; }
    if (a.hasAttribute('data-keep')) return;
    morphKids(a, b);
  }
  function morphKids(a, b) {
    const A = [...a.childNodes], B = [...b.childNodes];
    B.forEach((y, i) => { const x = A[i]; if (x && sameNode(x, y)) morph(x, y); else if (x) a.replaceChild(y, x); else a.appendChild(y); });
    for (let i = B.length; i < A.length; i++) A[i].remove();
  }
  const valName = (row, v) => ot(row === 'eye_color' ? 'iris_' + v : v);
  const SWATCH = { hair_color: (v) => HAIR_TONES[v]?.base, skin: (v) => SKIN_HEX[v], eye_color: (v) => EYE_HEX[v] }; // (Roy 29.10: a narrow window: these rows are swatches, the one chosen named after them)
  function rowHTML([key, list], ri) {
    const chips = list.map((v) => {
      const on = st.a[key] === v, hex = SWATCH[key]?.(v) || null, sw = hex ? `<i class="sw" style="background:${hex}"></i>` : '';
      // a colour is a swatch only (six of them fit on one line), its name said for it and written after the row
      const swOnly = !!SWATCH[key];
      return `<button type="button" class="chip${swOnly ? ' swo' : ''}${on ? ' on' : ''}" role="radio" aria-checked="${on}" tabindex="-1" data-row="${key}" data-v="${v}"${swOnly ? ` aria-label="${valName(key, v)}" title="${valName(key, v)}"` : ''}>${sw}${swOnly ? '' : `<span>${valName(key, v)}</span>`}</button>`;
    }).join('') + (SWATCH[key] ? `<span class="cnow">${valName(key, st.a[key])}</span>` : '');
    const sub = key === 'weapon' ? `<span class="wdesc">${ot('w_' + st.a.weapon)}</span>` : '';
    return `<div class="crow" role="radiogroup" tabindex="0" data-row="${key}" data-ri="${ri}" aria-label="${ot('row_' + key)}: ${valName(key, st.a[key])}">
      <span class="clab">${ot('row_' + key)}</span><span class="chips">${chips}</span>${sub}</div>`;
  }
  function statusHTML() {
    const s = st.status;
    if (!s) return `<p class="nstat" role="status" aria-live="polite"><span class="nhint">${ot('nameHint')}</span></p>`;
    const cls = s === 'AVAILABLE' ? 'ok' : s === 'CHECKING' ? '' : 'err';
    const ic = s === 'AVAILABLE' ? icon('check') : s === 'CHECKING' ? icon('hourglass') : icon('warn');
    const sub = s === 'INVALID' ? ruleText(st.rule) : s === 'TAKEN' ? ot('st_TAKEN_sub') : s === 'ERROR' ? st.err : s === 'NEED' ? '' : '';
    return `<p class="nstat ${cls}" role="status" aria-live="polite">${ic}<b>${ot('st_' + s)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</p>`;
  }
  // (the key hints: Esc is on the Back button at the top, so the narrower window keeps them on one line, Roy 31.10)
  const canCreate = () => st.status === 'AVAILABLE' && st.checkedFor === st.name.trim() && !st.busy;
  function render() {
    const P = ctx.temple.palette, ae = document.activeElement, keepRow = ae?.dataset?.row, keepA = ae?.dataset?.a, inName = ae?.name === 'cname', sel = inName ? [ae.selectionStart, ae.selectionEnd] : null;
    const rows = ROWS(st.a).map(rowHTML).join('');
    const html = `<div class="cpanel gw" role="group" aria-labelledby="cr-t">
        <div class="chead"><div class="ctl"><h2 id="cr-t" class="gw-title">${ot('crTitle')}</h2><p class="csub">${ot('crSub')}</p></div>
          <button type="button" class="cbk" data-a="back">${icon('back')}<span>${ot('back')}</span><kbd>Esc</kbd></button></div>
        <div class="cbody"><div class="crows">${rows}</div>
        <div class="cname"><label class="fld"><span>${ot('name')}</span>
          <span class="nline"><input class="in" name="cname" type="text" autocomplete="off" spellcheck="false" maxlength="${CHAR_NAME.max + 8}" dir="auto" value="${esc(st.name)}" ${st.busy ? 'disabled' : ''}>
          <button type="button" class="cbtn chk" data-a="check" ${st.busy ? 'disabled' : ''}>${ot('check')}</button></span></label>
          ${statusHTML()}</div></div>
        <div class="cfoot"><button type="button" class="cbtn go" data-a="create" ${canCreate() ? '' : 'disabled aria-disabled="true"'}>${icon('plus')}${ot('createGo')}</button>
        ${st.phase ? `<p class="cphase" role="status">${icon('hourglass')}${esc(st.phase)}</p>` : ''}
        <div class="ckeys">${hint('↑ ↓', ot('keysRows'))}${hint('← →', ot('keysPick'))}${hint('Enter', ot('check'))}</div></div>
      </div>
      <div class="cstage" data-keep style="left:${cam.at[0] - PREV[0] * PX / 2}px;top:${cam.at[1] - HS.foot * PX}px;width:${PREV[0] * PX}px;height:${PREV[1] * PX}px"></div>
      <div class="cturn" style="left:${cam.at[0] - 110}px;top:${Math.min(H - 50, cam.at[1] + 44)}px">
        <button type="button" class="cbtn tb" data-a="turnL" aria-label="${ot('turnL')}" title="${ot('turnL')}">${icon('turnL')}</button>
        <span class="tlab">${ot('turn')}</span>
        <button type="button" class="cbtn tb" data-a="turnR" aria-label="${ot('turnR')}" title="${ot('turnR')}">${icon('turnR')}</button></div>
      ${st.modal ? confirmHTML() : ''}`;
    // Roy 31.10 ("it still flickers and blinks every time you click any option"): the window was written anew on every
    // change, so the new window played its opening (cwin: from transparent, 12 px lower) on every click, and the hero's
    // stage and the turn buttons were made again around the canvas. Now it is written once; after that only what differs
    // is changed on the elements that are there (a chip's mark, a name, a status line), nothing is taken off the page.
    if (!box.firstElementChild) {
      box.innerHTML = html;
      box.querySelector('.cstage').appendChild(prev);
      prev.setAttribute('aria-hidden', 'true');
      sharpen();
    } else { const t = document.createElement('template'); t.innerHTML = html; morphKids(box, t.content); }
    void P;
    if (ae && box.contains(ae)) return; // (the focus is where it was: the same element)
    // the focus goes back where it was (a row, a button, the name field with its caret)
    if (st.modal) return;
    if (inName) { const i = box.querySelector('input[name=cname]'); if (i && !i.disabled) { i.focus({ preventScroll: true }); try { i.setSelectionRange(...sel); } catch { /* */ } } }
    else if (keepRow && ae?.classList.contains('crow')) focusAt(box.querySelector(`.crow[data-row="${keepRow}"]`));
    else if (keepRow && ae?.classList.contains('chip')) focusAt(box.querySelector(`.crow[data-row="${keepRow}"]`));
    else if (keepA) focusAt(box.querySelector(`[data-a="${keepA}"]:not(:disabled)`) || box.querySelector('input[name=cname]'));
  }
  function confirmHTML() {
    const rows = ROWS(st.a).map(([k]) => `<li><span>${ot('row_' + k)}</span><b>${valName(k, st.a[k])}</b></li>`).join('');
    return `<div class="dim"></div><div class="modal cconf" role="dialog" aria-modal="true" aria-labelledby="cconf-t" aria-describedby="cconf-d">
      <div class="top">${icon('plus')}${ot('crTitle')}</div><div class="bd">
      <h3 id="cconf-t">${ot('confTitle', { name: `<bdi>${esc(st.name.trim())}</bdi>` })}</h3>
      <ul class="csum">${rows}</ul>
      <p id="cconf-d">${ot('confBody')}</p>
      <div class="btns"><button type="button" class="mb keep" data-a="cancel">${ot('confBack')}</button><button type="button" class="mb ok" data-a="confirm">${icon('check')}<span>${ot('confGo')}</span></button></div></div></div>`;
  }
  const focusAt = (e) => e?.focus({ preventScroll: true });
  box.addEventListener('focusin', (e) => { for (const b of box.querySelectorAll('.focus')) b.classList.remove('focus'); const b = e.target.closest('.crow, .cbtn, .cbk, .mb, .in'); if (b) b.classList.add('focus'); });

  // ---- choices
  function setLook(next, sound = true) {
    if (!validAppearance(next)) return;
    const was = st.a; st.a = cleanAppearance(next);
    if (JSON.stringify(was) === JSON.stringify(st.a)) return;
    if (sound) ctx.sfx?.('equip', .45);
    render(); drawPreview();
  }
  function stepRow(key, d) { setLook(step(st.a, key, d)); }
  function pick(key, v) { setLook(key === 'body' ? withBody(st.a, v) : { ...st.a, [key]: v }); }

  // ---- the name
  function nameEdited(v) {
    st.name = v; const had = st.status;
    if (st.status && st.status !== 'CHECKING') { st.status = ''; st.rule = ''; st.err = ''; st.checkedFor = null; }
    if (had !== st.status) { const s = box.querySelector('.nstat'); if (s) s.outerHTML = statusHTML(); syncCreate(); }
  }
  function syncCreate() { const b = box.querySelector('[data-a=create]'); if (b) { const ok = canCreate(); b.disabled = !ok; if (ok) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true'); } }
  let checkN = 0;
  async function check() {
    if (st.busy) return;
    const name = st.name.trim(), n = ++checkN;
    const bad = characterNameProblem(name);
    if (bad) { st.status = 'INVALID'; st.rule = bad; st.checkedFor = name; ctx.sfx?.('ui', .4); render(); return; }
    st.status = 'CHECKING'; st.checkedFor = null; render(); ctx.sfx?.('ui', .5);
    try {
      const r = String(await ctx.client.rpc('check_character_name', { p_name: name }));
      if (n !== checkN || !box.isConnected) return;
      if (st.name.trim() !== name) { st.status = ''; render(); return; } // (edited while it was asked)
      if (r === 'AVAILABLE') { st.status = 'AVAILABLE'; st.checkedFor = name; ctx.sfx?.('discover', .5); }
      else if (r === 'TAKEN') { st.status = 'TAKEN'; st.checkedFor = name; ctx.sfx?.('ui', .4); }
      else if (r.startsWith('INVALID:')) { st.status = 'INVALID'; st.rule = r.slice(8); st.checkedFor = name; ctx.sfx?.('ui', .4); }
      else { st.status = 'ERROR'; st.err = errorText('UNEXPECTED', lang()); }
    } catch (e) { if (n !== checkN || !box.isConnected) return; st.status = 'ERROR'; st.err = errorText(e, lang()); }
    render();
  }

  // ---- create
  function askCreate() {
    if (!canCreate()) { if (!st.status) { st.status = 'NEED'; render(); } ctx.sfx?.('ui', .4); return; }
    ctx.sfx?.('ui'); st.modal = true; render(); focusAt(box.querySelector('.modal .mb.ok'));
  }
  function closeConfirm() { st.modal = false; ctx.sfx?.('ui', .6); render(); focusAt(box.querySelector('[data-a=create]')); }
  async function create() {
    if (st.busy) return;
    const name = st.name.trim(), a = cleanAppearance(st.a);
    st.modal = false; st.busy = true; st.phase = ot('creating'); render();
    let row;
    try {
      row = await ctx.client.rpc('create_character', { p_name: name, p_appearance: a });
      if (Array.isArray(row)) row = row[0];
    } catch (e) {
      if (!box.isConnected) return;
      st.busy = false; st.phase = '';
      const c = e?.code || '';
      if (c === 'NAME_TAKEN') { st.status = 'TAKEN'; st.checkedFor = name; }
      else if (c.startsWith('NAME_INVALID:')) { st.status = 'INVALID'; st.rule = c.slice(13); st.checkedFor = name; }
      else { st.status = 'ERROR'; st.err = errorText(e, lang()); }
      ctx.sfx?.('ui', .4); render(); focusAt(box.querySelector('input[name=cname]')); return;
    }
    ctx.sfx?.('magic', .7);
    st.phase = ot('portrait'); render();
    let note = { text: ot('made', { name: row?.name || name }), kind: 'ok' };
    try { await uploadPortrait(ctx.client, row.id, a); } catch (e) { console.warn('portrait', e?.code || e); note = { text: `${note.text} ${ot('portraitFail')}`, kind: 'ok' }; }
    if (!box.isConnected) return;
    ctx.made(row, note);
  }

  // ---- the mouse
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !box.contains(b) || b.disabled) return;
    if (b.classList.contains('chip')) { if (st.busy) return; pick(b.dataset.row, b.dataset.v); focusAt(box.querySelector(`.crow[data-row="${b.dataset.row}"]`)); return; }
    act(b.dataset.a);
  });
  box.addEventListener('input', (e) => { if (e.target.name === 'cname') nameEdited(e.target.value); });
  // drag the hero round
  let drag = null;
  box.addEventListener('pointerdown', (e) => { if (!e.target.closest('.cstage')) return; drag = { x: e.clientX, y0: st.yawTo }; e.preventDefault(); box.querySelector('.cstage')?.setPointerCapture?.(e.pointerId); });
  box.addEventListener('pointermove', (e) => { if (!drag) return; const k = innerWidth / 1280; st.yawTo = drag.y0 + (e.clientX - drag.x) / (k * 90); });
  const endDrag = () => { drag = null; };
  box.addEventListener('pointerup', endDrag); box.addEventListener('pointercancel', endDrag);
  function turn(d) { st.yawTo += d * Math.PI / 4; ctx.sfx?.('ui', .3); }

  function act(a) {
    if (a === 'back') { if (st.busy) return; ctx.sfx?.('ui'); return ctx.back(); }
    if (st.busy) return;
    if (a === 'check') return check();
    if (a === 'create') return askCreate();
    if (a === 'cancel') return closeConfirm();
    if (a === 'confirm') return create();
    if (a === 'turnL') return turn(-1);
    if (a === 'turnR') return turn(1);
  }

  // ---- the keys (the sanctuary hands them on while this is open)
  const order = () => [...box.querySelectorAll('.crow, input[name=cname], [data-a=check], [data-a=create], [data-a=turnL]')].filter((x) => !x.disabled);
  function onKey(e) {
    const k = e.key, a = document.activeElement, stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (st.modal) {
      const bs = [...box.querySelectorAll('.modal .mb')];
      if (k === 'Escape') { stop(); return closeConfirm(); }
      if (k === 'Tab' || k === 'ArrowLeft' || k === 'ArrowRight') { stop(); const i = bs.indexOf(a); focusAt(bs[(i + 1) % bs.length] || bs[0]); return; }
      if (k === 'Enter' || k === ' ') { stop(); if (!e.repeat && a?.dataset?.a) act(a.dataset.a); return; }
      return;
    }
    if (a?.name === 'cname') { // the name field keeps its keys: letters, Space, Backspace, the side arrows
      e.stopPropagation();
      if (k === 'Enter') { e.preventDefault(); if (canCreate()) askCreate(); else check(); }
      else if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); move(k === 'ArrowDown' ? 1 : -1); }
      else if (k === 'Escape') { e.preventDefault(); focusAt(box.querySelector('[data-a=check]')); }
      return;
    }
    if (k === 'Escape' || (k === 'Backspace' && !a?.matches?.('input'))) { stop(); return act('back'); }
    const side = k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0;
    if (a?.classList.contains('crow') && side) { stop(); if (!st.busy) stepRow(a.dataset.row, side); return; }
    if (side && (a?.dataset?.a === 'turnL' || a?.dataset?.a === 'turnR')) { stop(); turn(side); focusAt(box.querySelector(`[data-a=${side < 0 ? 'turnL' : 'turnR'}]`)); return; }
    if (side && (a?.dataset?.a === 'check')) { stop(); if (side === -1) focusAt(box.querySelector('input[name=cname]')); return; }
    if (k === 'ArrowDown' || k === 'ArrowUp') { stop(); return move(k === 'ArrowDown' ? 1 : -1); }
    if (k === 'Tab') return; // (the browser's own order)
    if (k === 'Enter' || k === ' ') {
      stop(); if (e.repeat && !/turn/.test(a?.dataset?.a || '')) return;
      if (a?.dataset?.a) return act(a.dataset.a);
      if (a?.classList.contains('crow')) return stepRow(a.dataset.row, 1);
      return;
    }
    if (!a || a === document.body) { if (side || k === 'ArrowDown') { stop(); focusAt(order()[0]); } }
  }
  function move(d) {
    const list = order(); const a = document.activeElement;
    let i = list.indexOf(a); if (a?.dataset?.a === 'turnR') i = list.indexOf(box.querySelector('[data-a=turnL]'));
    if (a?.dataset?.a === 'back') i = -1;
    const j = i + d;
    if (j < 0) { focusAt(box.querySelector('[data-a=back]')); ctx.sfx?.('ui', .3); return; }
    if (j >= list.length) return;
    focusAt(list[j]); ctx.sfx?.('ui', .3);
  }

  // ---- the frame: the hero turning toward where it is turned, breathing, living through its idle (frozen: at rest)
  let acc = 0;
  function frame(dt) {
    if (st.hold) return; // (tests: the idle stepped by hand, box.__step)
    if (resharp(dt)) { const r = buildRig(); r.root.rotation.y = st.yaw; HS.draw(r, prev); }
    acc += dt;
    const before = st.yaw;
    st.yaw += (st.yawTo - st.yaw) * Math.min(1, dt * 8);
    if (!frozen) { if (acc >= (soft ? .08 : .05) || Math.abs(st.yaw - before) >= .002) { live(Math.min(.25, acc)); acc = 0; } return; }
    if (acc < 1e9 && Math.abs(st.yaw - before) < .002) return;
    const r = buildRig(); rest(r, Math.max(1, Math.round(acc * 60))); acc = 0;
    r.root.rotation.y = st.yaw; HS.draw(r, prev);
  }

  // ---- the warm-up (Roy 31.10, the flicker): the first time a look is shown, the browser built its materials (a skin's face,
  // a hair colour's and a cloth tone's recoloured textures), compiled their shaders and sent the textures to the GPU, all in
  // the frame of the click: a stall of a few hundred milliseconds where the hero froze. While the window waits for the
  // first clicks, each look one click away (the other body; this body's cloth tones, skins, hair colours and hairstyles;
  // then the other body's) is built aside and drawn once unseen, one per idle moment; the caches keep what they made.
  const warmQ = [], warmed = new Set();
  for (const body of [st.a.body, ...BODIES.filter((b) => b !== st.a.body)]) {
    const a0 = withBody(st.a, body), add = (a, tone) => warmQ.push([cleanAppearance(a), tone]);
    if (body !== st.a.body) add(a0);
    add(a0, 'leather'); add(a0, 'dark');
    for (const v of SKINS) add({ ...a0, skin: v });
    for (const v of HAIR_COLORS) add({ ...a0, hair_color: v });
    for (const v of HAIRS[body]) add({ ...a0, hair: v });
    for (const v of OUTFITS[body]) add({ ...a0, outfit: v });
  }
  // (gently: only in the browser's idle time, the building and the drawing of a look in two separate moments, and never
  // within a moment of a click or a key; on a slow machine it simply takes longer)
  let warmT = 0, touched = 0, warmBusy = 0;
  const idleCb = (f) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 4000 }) : setTimeout(() => f({ timeRemaining: () => 50 }), 120));
  const calmNow = (dl) => performance.now() - touched > 600 && (dl?.didTimeout || (dl?.timeRemaining?.() ?? 50) >= 10);
  box.addEventListener('pointerdown', () => { touched = performance.now(); }, true); box.addEventListener('keydown', () => { touched = performance.now(); }, true);
  function warmNext(dl) {
    warmT = 0; if (!box.isConnected || st.busy) return;
    if (!calmNow(dl)) { warmT = idleCb(warmNext); return; }
    let job; while ((job = warmQ.shift())) { const k = JSON.stringify(job); if (!warmed.has(k) && k !== JSON.stringify([st.a, undefined])) { warmed.add(k); break; } }
    if (!job) return;
    let r = null; warmBusy = 1;
    const next = () => { if (r) dropHero(r); r = null; warmBusy = 0; if (box.isConnected) warmT = idleCb(warmNext); };
    try { r = makeHero(job[0]); if (job[1]) setDress(r, job[1]); } catch (e) { console.warn('creator warm-up', e); return next(); }
    const draw = (dl2) => { warmT = 0; if (!box.isConnected) return next(); if (!calmNow(dl2)) { warmT = idleCb(draw); return; } HS.warm(r).catch((e) => console.warn('creator warm-up', e)).finally(next); };
    warmT = idleCb(draw);
  }
  // (held still, ?still=1: no warm-up, tests and pictures; nor on a software renderer, where a compile takes seconds of the
  // processor the page needs, unless ?warm=1, tests/creator_steady.mjs)
  const softGL = () => { try { const gl = HS.R.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return /SwiftShader|llvmpipe|Software/i.test(String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER))); } catch { return false; } };
  const warmStart = frozen || (softGL() && !/[?&]warm=1\b/.test(location.search)) ? 0 : setTimeout(() => { warmT = idleCb(warmNext); }, 1200);

  render(); drawPreview();
  focusAt(box.querySelector('.crow'));
  return {
    onKey, frame, state: st, bay: cam.i, // (the sanctuary lights this plinth)
    relight() { light(); drawPreview(); },
    destroy() { clearTimeout(warmStart); if (warmT) { (window.cancelIdleCallback || clearTimeout)(warmT); } warmQ.length = 0; if (rig) dropHero(rig); rig = null; HS.dispose(); box.remove(); stageEl?.style.removeProperty('--cz'); },
  };
}
