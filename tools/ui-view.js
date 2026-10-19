// UI viewer: builds every UI state with fake data. ?s=<state>&lang=he|en&tab=<inv tab>&freeze=1 ; "touch" in the URL adds touch controls.
import { createUI } from '../js/ui.js';
import { setLang, t, UI } from '../js/i18n.js';
import { buildTouch, input } from '../js/input.js';
import * as WP from '../js/weapons.js';
const { WEAPONS, ITEMS, SKILLS, iconFor, specialText } = WP;

const qs = new URLSearchParams(location.search);
const S = qs.get('s') || 'hud';
const LANG = qs.get('lang') || 'en';
const touch = location.href.includes('touch');
if (qs.get('freeze')) document.body.classList.add('shot');
setLang(LANG);

// ---------- seeded random ----------
let seed = 42; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------- fake game world behind the UI ----------
function paintWorld() {
  const c = document.getElementById('view'); const W = Math.ceil(innerWidth / 3), H = Math.ceil(innerHeight / 3);
  c.width = W; c.height = H; const x = c.getContext('2d');
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const n = Math.sin(i * 0.11) * Math.cos(j * 0.13) + Math.sin((i + j) * 0.05) + rnd() * 0.5;
    const path = Math.abs((i - W * 0.5) - (j - H * 0.5) * 0.8) < 9 + Math.sin(j * 0.2) * 2;
    x.fillStyle = path ? (n > 0.6 ? '#7a6248' : '#6a5440') : n > 1 ? '#4a5e2c' : n > 0.2 ? '#3f5326' : '#36481f';
    x.fillRect(i, j, 1, 1);
  }
  for (let k = 0; k < 26; k++) { // trees
    const tx = rnd() * W, ty = rnd() * H, s = 6 + rnd() * 6;
    x.fillStyle = '#1e2c14'; x.beginPath(); x.moveTo(tx, ty - s * 2); x.lineTo(tx - s, ty); x.lineTo(tx + s, ty); x.fill();
    x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(tx, ty, s * 1.5, 3);
  }
  // V in the middle
  const cx = W / 2 | 0, cy = H / 2 | 0;
  x.fillStyle = '#2fc0ac'; x.fillRect(cx - 2, cy - 9, 5, 4); x.fillStyle = '#e8c2a0'; x.fillRect(cx - 1, cy - 6, 3, 2);
  x.fillStyle = '#1a1a1a'; x.fillRect(cx - 2, cy - 4, 5, 6); x.fillStyle = '#9aa3b0'; x.fillRect(cx + 3, cy - 3, 4, 4);
  // dusk tint + vignette
  x.fillStyle = 'rgba(40,20,50,.22)'; x.fillRect(0, 0, W, H);
  const g = x.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.7); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.5)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
}
paintWorld();

// ---------- placeholder world map (256 px, pixelated) ----------
function makeMap() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  const isl = [[0.3, 0.35, 0.22], [0.66, 0.3, 0.16], [0.58, 0.7, 0.2], [0.18, 0.78, 0.09], [0.86, 0.62, 0.07], [0.45, 0.12, 0.06]];
  const H = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N; let h = -0.35;
    for (const [a, b, r] of isl) { const d = Math.hypot(u - a, v - b) / r; h += Math.max(0, 1 - d * d) * 1.1; }
    h += (Math.sin(i * 0.21) * Math.cos(j * 0.17) + Math.sin(i * 0.07 + j * 0.11)) * 0.07 + (rnd() - 0.5) * 0.04;
    H[j * N + i] = h;
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const h = H[j * N + i];
    x.fillStyle = h < -0.15 ? '#2c5a78' : h < 0 ? '#3d7894' : h < 0.06 ? '#5f9ab0' : h < 0.13 ? '#d9c48c' : h < 0.45 ? '#79a24c' : h < 0.65 ? '#55803a' : h < 0.85 ? '#8f7f5c' : h < 1 ? '#a9a090' : '#efefe8';
    x.fillRect(i, j, 1, 1);
  }
  x.fillStyle = '#8a6a40';
  const road = (a, b) => { for (let k = 0; k <= 60; k++) { const f = k / 60; x.fillRect(Math.round((a[0] + (b[0] - a[0]) * f) * N), Math.round((a[1] + (b[1] - a[1]) * f) * N), 1, 1); } };
  road([0.22, 0.4], [0.36, 0.3]); road([0.36, 0.3], [0.4, 0.42]); road([0.52, 0.66], [0.64, 0.74]);
  return c;
}
function makeFog() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 64, 64); x.globalCompositeOperation = 'destination-out';
  for (const [u, v, r] of [[0.3, 0.36, 0.2], [0.42, 0.48, 0.12], [0.58, 0.68, 0.16], [0.66, 0.32, 0.1]]) {
    for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) if (Math.hypot(i / 64 - u, j / 64 - v) < r + (rnd() - 0.5) * 0.03) x.fillRect(i, j, 1, 1);
  }
  return c;
}
const MAP = makeMap();
const FOG = makeFog();
// world coordinates: the map covers x,z in [-512, 512]
const BOUNDS = { x0: -512, z0: -512, x1: 512, z1: 512 };
const W = (u, v, o) => ({ x: (u - 0.5) * 1024, z: (v - 0.5) * 1024, ...o });
const PLAYER = W(0.31, 0.43, { angle: 2.3 });

// ---------- data ----------
const LVL = 7;
const weapons = Object.values(WEAPONS).map((w) => ({ ...w, icon: iconFor(w.id), specialText: specialText(w.special) }));
const items = Object.values(ITEMS).slice(0, 14).map((it, i) => ({ ...it, icon: iconFor(it.id), count: it.kind === 'potion' ? (i ? 2 : 5) : 1 + (i % 3 === 0 ? 2 : 0) }));
const skills = Object.values(SKILLS).map((s) => ({ ...s, icon: iconFor(s.id), unlocked: (s.unlock || 1) <= LVL }));
const SK = (id) => SKILLS[id] || skills[0];
const gi = (id, slot, name, rarity, bonus, minLevel, extra) => ({ id, slot, name, rarity, bonus, minLevel, ...extra });
const gear = WP.GEAR ? Object.values(WP.GEAR).map((g, i) => ({ ...g, icon: iconFor(g.id), isNew: g.id === 'corinthian_helm' })) : [
  gi('bronze_helm', 'head', { he: 'קסדת ארד', en: 'Bronze Helm' }, 'common', { guard: 0.05, hp: 15 }, 1, { desc: { he: 'קסדה פשוטה של חייל מהכפר.', en: "A plain soldier's helm from the village." } }),
  gi('corinth_helm', 'head', { he: 'קסדה קורינתית', en: 'Corinthian Helm' }, 'rare', { guard: 0.1, hp: 30, power: 0.04 }, 5, { isNew: true }),
  gi('spartan_helm', 'head', { he: 'קסדת ספרטני', en: 'Spartan Helm' }, 'epic', { guard: 0.15, power: 0.08, lifesteal: 0.02 }, 12),
  gi('hades_helm', 'head', { he: 'קסדת האדס', en: 'Helm of Hades' }, 'legendary', { guard: 0.2, crit: 0.1, hpRegen: 1.5 }, 20),
  gi('owl_amulet', 'neck', { he: 'קמע הינשוף', en: 'Owl Amulet' }, 'rare', { mp: 20, mpRegen: 0.5, exp: 0.1 }, 3, { desc: { he: 'ינשוף כסף של אתנה. מחדד את המחשבה.', en: "Athena's silver owl. It sharpens the mind." } }),
  gi('ruby_amulet', 'neck', { he: 'קמע האודם', en: 'Ruby Amulet' }, 'epic', { power: 0.08, crit: 0.05 }, 6),
  gi('sapphire_amulet', 'neck', { he: 'קמע הספיר', en: 'Sapphire Amulet' }, 'legendary', { mp: 40, mpRegen: 1.2, hp: -10 }, 18),
];
const quests = [
  { id: 'q1', main: true, tracked: true, title: { he: 'השבועה של הנחש', en: "The Serpent's Oath" }, giver: 'priestess', text: { he: 'הכוהנת אומרת שהרוכב השחור הפליג מערבה. מצאי את הסירה בנמל.', en: 'The Priestess says the Black Rider sailed west. Find a boat at the harbour.' }, steps: [{ text: { he: 'לדבר עם הכוהנת', en: 'Speak with the Priestess' }, done: true }, { text: { he: 'למצוא את הדייג בנמל', en: 'Find the fisherman at the harbour' } }], reward: { exp: 300, items: [{ id: 'bronze_spear', name: WEAPONS[Object.keys(WEAPONS)[3]].name, rarity: 'rare', icon: iconFor(Object.keys(WEAPONS)[3]) }] } },
  { id: 'q2', title: { he: 'זאבים בשדות', en: 'Wolves in the Fields' }, giver: 'philon', text: { he: 'להקת זאבים תוקפת את העדרים של פילון.', en: "A wolf pack is raiding Philon's flocks." }, progress: '3/5', reward: { exp: 80, gold: 40 } },
  { id: 'q3', title: { he: 'עשב המולי', en: 'The Moly Herb' }, text: { he: 'אספי עשב מולי ליד המעיין.', en: 'Gather moly herb by the spring.' }, progress: '0/1', reward: 'Healing Draught ×2' },
  { id: 'q4', done: true, title: { he: 'הדרך לכפר', en: 'The Road Home' }, text: { he: 'חזרת לכפר.', en: 'You made it back to the village.' } },
];
const slotsHud = () => [
  { key: 'Q', id: 'whirl', name: SKILLS.whirl.name, icon: iconFor('whirl'), color: SKILLS.whirl.color, cd: 0, ready: true, mana: 20 },
  { key: 'E', id: 'dash', name: SKILLS.dash.name, icon: iconFor('dash'), color: SKILLS.dash.color, cd: 0.62, ready: false, mana: 12 },
  { key: 'R', id: 'fate', name: SKILLS.fate.name, icon: iconFor('fate'), color: SKILLS.fate.color, cd: 0, ready: false, mana: 25 },
  { key: 'F', id: 'flurry', name: SK('flurry').name, icon: iconFor('flurry'), color: SK('flurry').color, cd: 0, ready: true, mana: SK('flurry').mana, needs: SK('flurry').needs },
];

// ---------- build ----------
const ui = createUI(document.getElementById('ui'));
window.ui = ui;
if (touch) {
  const tu = buildTouch(document.getElementById('ui'), { attack: t(UI.btnAtk), block: t(UI.btnBlock), dodge: t(UI.btnDodge), interact: t(UI.btnUse) });
  tu.use.classList.remove('hidden');
  const btns = tu.el.querySelector('.btns');
  for (const cls of ['s1', 's2', 's3', 's4', 'p1', 'whistle']) {
    if (!btns.querySelector('.tb.' + cls)) btns.insertAdjacentHTML('beforeend', `<button class="tb ${cls}" data-k="${cls}">${cls[0] === 's' ? '<span class="cd"></span>' : ''}</button>`);
  }
}
function hud() {
  ui.showHud(true);
  ui.setWeaponStyle('blade');
  ui.setStats({ hp: 64, maxHp: 120, mp: 18, maxMp: 60, exp: 420, expNext: 700, level: LVL });
  ui.setSkills(slotsHud());
  ui.setPotions({ hp: 3, mp: 0 });
  ui.setClock(17.6);
  ui.objective({ he: 'לרדת אל הנמל ולמצוא את הדייג', en: 'Go down to the harbour and find the fisherman' });
  ui.setTracker(quests.filter((q) => !q.done).map((q) => ({ title: q.title, text: q.tracked ? q.steps?.[1]?.text : null, progress: q.progress, main: q.main })));
  ui.updateMinimap({ image: MAP, fog: FOG, fogVersion: 1, bounds: BOUNDS, markers, player: PLAYER, radius: 150 });
}
function drawPortrait() {
  const c = ui.portraitCanvas, x = c.getContext('2d'); x.clearRect(0, 0, 56, 56);
  const R = (col, a, b, w, h) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
  R('#1a110b', 17, 8, 22, 40); R('#2fc0ac', 18, 9, 20, 9); R('#7af0dc', 20, 10, 6, 2); R('#e8c2a0', 21, 17, 14, 16);
  R('#2fc0ac', 15, 17, 5, 30); R('#2fc0ac', 36, 17, 5, 30); R('#1d8a7f', 16, 20, 3, 26); R('#1d8a7f', 37, 20, 3, 26);
  R('#2b1a0e', 23, 22, 4, 2); R('#2b1a0e', 30, 22, 4, 2); R('#3b2a4a', 26, 29, 5, 2); R('#c9a080', 21, 31, 14, 2);
  R('#1a1a1a', 19, 36, 18, 14); R('#d6dae2', 26, 40, 4, 4); R('#e8c2a0', 25, 33, 6, 3);
}
function freeze() {
  if (!qs.get('freeze')) return;
  const st = document.createElement('style');
  st.textContent = `.ft{animation-delay:-.32s!important;animation-play-state:paused!important}
  .ft.crit{animation-delay:-.4s!important} .levelup{animation-delay:-.6s!important;animation-play-state:paused!important}
  .levelup .rays{animation-play-state:paused!important} .discover,.ds-rule{animation-delay:-1.2s!important;animation-play-state:paused!important}
  .itemget{animation-delay:-1s!important;animation-play-state:paused!important} #card.show{animation-delay:-1s!important;animation-play-state:paused!important}
  #objective.new{animation:none!important} .mk *{animation-play-state:paused!important} .mk.next .ring{animation-delay:-.45s!important} .mk.next .ring.r2{animation-delay:-1.3s!important}`;
  document.head.appendChild(st);
}
function floats() {
  const W = innerWidth, H = innerHeight;
  ui.floatText(W * 0.56, H * 0.48, 24, 'dmg'); ui.floatText(W * 0.6, H * 0.42, 57, 'crit'); ui.floatText(W * 0.47, H * 0.44, 35, 'exp');
  ui.floatText(W * 0.44, H * 0.53, 20, 'heal'); ui.floatText(W * 0.63, H * 0.55, '', 'miss');
}
function overlayMenu(kind) {
  if (kind === 'pause') {
    const help = t(touch ? UI.helpTouch : UI.helpDesktop).replace(/\n/g, '<br>');
    ui.overlay('pause', `<h2>${t(UI.paused)}</h2><button class="slab" data-a="resume">${t(UI.resume)}</button><button class="slab ghost">${t(UI.howTitle)}</button><button class="slab ghost">${t(UI.musicOn)}</button><button class="slab ghost">${t(UI.sfxOn)}</button><button class="slab ghost">${t(UI.restart)}</button><button class="slab ghost">${t(UI.quit)}</button><p class="help">${help}</p><p class="help sync">${t(UI.syncLocal)}</p>`);
  } else if (kind === 'howto') {
    const list = touch ? UI.howTouch : UI.howDesk;
    ui.overlay('howto', `<h2>${t(UI.howTitle)}</h2><ul>${list.map(([k, d]) => `<li><b>${t(k)}</b><span>${t(d)}</span></li>`).join('')}</ul><p class="help">${t(UI.howObj)}</p><button class="slab" data-a="go">${t(UI.howGo)}</button>`);
  } else if (kind === 'gameover') {
    ui.overlay('gameover', `<h2>${t(UI.fell)}</h2><p>${t(UI.fellSub)}</p><button class="slab" data-a="retry">${t(UI.retry)}</button>`);
  }
}

const L = (he, en) => ({ he, en });
const markers = [
  W(0.27, 0.36, { id: 'athens', kind: 'city', label: L('אתונה', 'Athens') }),
  W(0.6, 0.66, { id: 'thebes', kind: 'city', label: L('תבאי', 'Thebes'), known: false, next: true, chapter: 3 }),
  W(0.7, 0.24, { id: 'sparta', kind: 'city', label: L('ספרטה', 'Sparta'), known: false }),
  W(0.37, 0.46, { id: 'pylos', kind: 'town', label: L('פילוס', 'Pylos') }),
  W(0.2, 0.44, { id: 'olive', kind: 'village', label: L('כפר הזיתים', 'Olive Village') }),
  W(0.18, 0.79, { id: 'fish', kind: 'village', label: L('כפר הדייגים', 'Fishers\' Hamlet'), known: false }),
  W(0.31, 0.3, { id: 'home', kind: 'home', label: L('הבית', 'Home') }),
  W(0.38, 0.22, { id: 'temple', kind: 'landmark', label: L('מקדש אתנה', 'Temple of Athena') }),
  W(0.64, 0.33, { id: 'lab', kind: 'landmark', label: L('המבוך', 'The Labyrinth'), known: false }),
  W(0.86, 0.6, { id: 'oracle', kind: 'story', label: L('מערת האורקל', 'Oracle Cave'), known: false }),
  W(0.24, 0.31, { id: 'w1', kind: 'waystone', label: L('אבן השוק', 'Market Stone'), text: L('אבן עתיקה רוחשת.', 'An old stone, humming softly.') }),
  W(0.52, 0.6, { id: 'w2', kind: 'waystone', label: L('אבן החוף', 'Shore Stone') }),
  W(0.8, 0.66, { id: 'w3', kind: 'waystone', label: L('אבן הצוק', 'Cliff Stone'), known: false }),
  W(0.45, 0.12, { id: 'p1', kind: 'portal', label: L('שער השאול', 'Gate of the Underworld'), known: false }),
  W(0.43, 0.49, { id: 'd1', kind: 'dock', label: L('הנמל', 'Harbour') }),
  W(0.33, 0.47, { id: 'h1', kind: 'horse' }),
  W(0.47, 0.53, { id: 'q1', kind: 'quest', label: quests[0].title, tracked: true, active: true }),
  W(0.23, 0.47, { id: 'q2', kind: 'quest', label: quests[1].title }),
];
const mapOpts = () => ({ image: MAP, fog: FOG, bounds: BOUNDS, markers, player: PLAYER, onPick: (id) => console.log('pick', id), zoom: +(qs.get('zoom') || 2.2) });
const invOpts = (tab) => ({
  tab, data: { weapons, equipped: 'village_blade', items, skills, slots: ['whirl', 'dash', 'fate', 'flurry'], quests, gear, equippedGear: { head: gear[1]?.id, neck: null }, level: LVL, stats: { hp: 64, maxHp: 120, mp: 18, maxMp: 60, exp: 420, expNext: 700, level: LVL } },
  onEquip: (id) => console.log('equip', id), onEquipGear: (id, slot) => console.log('gear', id, slot), onUse: (id) => console.log('use', id), onAssignSkill: (...a) => console.log('assign', a), onTrack: (id) => console.log('track', id),
});

async function run() {
  await document.fonts.ready;
  if (S !== 'title') hud();
  if (touch) ui.setSkills(slotsHud()), ui.setPotions({ hp: 3, mp: 0 });
  switch (S) {
    case 'hud':
      ui.prompt(touch ? t({ he: 'לדבר', en: 'Talk' }) : '[T] ' + t({ he: 'לדבר', en: 'Talk' }));
      ui.objArrow.classList.remove('hidden'); ui.objArrow.style.left = innerWidth * 0.86 + 'px'; ui.objArrow.style.top = innerHeight * 0.62 + 'px'; ui.objArrow.style.transform = 'rotate(0.4rad)';
      ui.setAlly(0.7, 'rain');
      floats();
      ui.itemGet({ name: WEAPONS[Object.keys(WEAPONS)[20]].name, icon: iconFor(Object.keys(WEAPONS)[20]), rarity: 'legendary' });
      ui.itemGet({ name: ITEMS.potion_hp.name, icon: iconFor('potion_hp'), rarity: 'common', count: 2 });
      ui.itemGet({ name: WEAPONS[Object.keys(WEAPONS)[8]].name, icon: iconFor(Object.keys(WEAPONS)[8]), rarity: 'epic' });
      ui.levelUp(LVL + 1);
      break;
    case 'disc': ui.discover({ he: 'מפרץ הסירנות', en: 'Bay of the Sirens' }, { he: 'מקום חדש התגלה', en: 'New place discovered' }); floats(); break;
    case 'dialog':
      drawPortrait(); ui.showPortrait(true, '#34d1bf');
      ui.say('V', { he: 'הוא לקח את Rain מעבר לים. אני לא אחכה שהגלים יחזירו אותו. תראה לי את הדרך, ואני כבר אמצא את הסירה.', en: "He took Rain across the sea. I won't wait for the waves to bring him back. Show me the way, and I'll find the boat myself." });
      setTimeout(() => ui._adv?.(), 50);
      break;
    case 'dialog2':
      ui.say('philon', { he: 'הנמל למטה, ליד הצוקים. הדייג הזקן חייב לי טובה.', en: 'The harbour is down by the cliffs. The old fisherman owes me a favour.' });
      setTimeout(() => ui._adv?.(), 50);
      break;
    case 'choice':
      drawPortrait(); ui.showPortrait(true, '#34d1bf');
      ui.choose('rider', { he: 'את באמת חושבת שתוכלי לעצור אותי?', en: 'Do you truly think you can stop me?' }, [{ he: 'אני לא צריכה לעצור אותך. רק להחזיר אותו.', en: "I don't need to stop you. Only to bring him back." }, { he: 'תוריד את הקסדה ונראה.', en: "Take off the helm and we'll see." }, { he: '(לשתוק)', en: '(Say nothing)' }]);
      break;
    case 'narr': ui.narrate([{ he: 'בלילה ההוא, הים נשם כמו חיה פצועה, והרוכב השחור לקח את מה שלא היה שלו.', en: 'That night the sea breathed like a wounded beast, and the Black Rider took what was not his.' }]); break;
    case 'narrbig': ui.narrate([{ big: true, text: { he: 'מערכה שנייה', en: 'Act Two' } }]); break;
    case 'card': ui.card({ he: 'מערכה שנייה', en: 'Act Two' }, { he: 'ממלכת המתים', en: 'The Kingdom of the Dead' }); break;
    case 'map': ui.openMap(mapOpts()); if (qs.get('pop')) setTimeout(() => document.querySelector(qs.get('pop') === 'next' ? '.nextban' : '.mk.t-waystone')?.click(), 300); if (qs.get('legend')) document.querySelector('.mt.leg').click(); break;
    case 'inv': ui.openInventory(invOpts(qs.get('tab') || 'weapons')); if (qs.get('sel')) setTimeout(() => document.querySelectorAll('.tile')[+qs.get('sel')]?.click(), 100); break;
    case 'quest': ui.questOffer({ giver: 'philon', title: quests[1].title, text: { he: 'להקת זאבים תוקפת את העדרים שלי כל לילה. אם תגרשי אותם, אתן לך את מה שנשאר מהזהב של אבי.', en: "A wolf pack raids my flocks every night. Drive them off and you can have what's left of my father's gold." }, reward: { exp: 80, gold: 40, items: [{ id: 'potion_hp', name: ITEMS.potion_hp.name, icon: iconFor('potion_hp'), rarity: 'common', count: 2 }] } }).then((v) => console.log('quest', v)); break;
    case 'pause': case 'howto': case 'gameover': overlayMenu(S); break;
    case 'loading': {
      ui.showHud(false);
      const el = document.createElement('div'); el.id = 'loading';
      el.innerHTML = `<div class="ld-box"><p class="ld-title">${t({ he: 'בונים את העולם', en: 'Building the world' })}</p><div class="ld-bar"><div class="ld-fill" style="width:62%"></div></div><p class="ld-sub">${t({ he: 'מציבים כפרים ומקדשים…', en: 'Raising villages and temples…' })}</p></div>`;
      document.getElementById('ui').appendChild(el); break;
    }
    case 'title': {
      const el = document.createElement('div'); el.id = 'title';
      el.innerHTML = `<div class="logo"><h1>The Serpent's Oath</h1></div><p class="choose">בחרו שפה · Choose a language</p><div class="langs"><button class="slab he" data-l="he">עברית</button><button class="slab en" data-l="en">English</button></div><p class="sync">${t(UI.syncLocal)}</p>`;
      document.getElementById('ui').appendChild(el); break;
    }
  }
  freeze();
  document.title = 'ready';
}
run();

// state picker
const states = ['hud', 'disc', 'dialog', 'dialog2', 'choice', 'narr', 'narrbig', 'card', 'map', 'inv', 'quest', 'pause', 'howto', 'gameover', 'title', 'loading'];
document.getElementById('picker').innerHTML = states.map((s) => `<a href="?s=${s}&lang=${LANG}${touch ? '&touch=1' : ''}">${s}</a>`).join('') +
  ['weapons', 'gear', 'items', 'skills', 'quests'].map((tb) => `<a href="?s=inv&tab=${tb}&lang=${LANG}${touch ? '&touch=1' : ''}">${tb}</a>`).join('') +
  `<a href="?s=${S}&lang=${LANG === 'he' ? 'en' : 'he'}${touch ? '&touch=1' : ''}">${LANG === 'he' ? 'EN' : 'HE'}</a>`;
input.touch = touch;
