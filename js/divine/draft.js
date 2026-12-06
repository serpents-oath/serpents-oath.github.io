// Roy 05.12 (CAMPAIGN ONLY, DIVINE PATHS): the two windows of the campaign's skills.
//   showDraft   the draft gate (spec 3): three equal cards, nothing hidden, no default pick. Roy 06.12: in the game's window language
//               (style.css uilang: the dark plum plate, gold hairline, gold title, the one gold confirm), the HUD's colours; the pick is
//               mandatory (no Later, Esc does not close it); a click (or Enter / Space on the focused card) MARKS a card, which lights
//               up gold; Confirm under the cards commits (Enter on the marked card too). Arrows / 1-3 move the focus. runtime.js saves
//               the pick before the window closes. No "Before chapter N" line. The world is paused while it is open. Later the same day:
//               no window round the cards: three bigger, taller cards stand on their own (each a plate) over the paused game, which shows
//               through a light blur; every line of a card centred, the icon big at the top, the name, then the role and element chips.
//   openPaths   the skills window (K) in the campaign: the loadout, the collection, the attunement. Roy 06.12, later: the loadout is the
//               skill bar itself (state.js v2): its two rows of 10 cells, each on its key (a card, RISE, a draught, an item or an action),
//               and the mobility place on the roll's key; pick a card, then click a cell (or drag a card onto a cell, here or on the HUD).
//               A card joining or leaving the bar waits for a safe moment (runtime.js equip / safe()).
//               Roy 06.12 (K: "in the game's design language, very similar to the ONLINE window"): drawn after the online skills window
//               (style.css #skillwin): head line, loadout cells with gold key chips, a tab rail by role, the collection's tiles, the chosen
//               card's sheet. showDraft also shows the first skill at the start (one marked card, runtime.js firstSkill).
// Every text has Hebrew and English; the layout is never mirrored (only text lines run right to left in Hebrew).
import { t } from '../i18n.js';
import { actionKey } from '../keys.js';
import { DND } from '../dragdrop.js';
import { BY, EL_NAME, EL_LOOK, ROLE_NAME, MARK_NAME, BASE, OVERLAY, OVERLAY_CH, REWARDS } from './registry.js';
import * as ST from './state.js';
import { CP_ICONS } from './icons.js';

const L = (he, en) => ({ he, en });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tx = (o) => esc(t(o));
const ICON = (id) => CP_ICONS[id.toLowerCase()] || ''; // (the icons travel in the code: the release ships no loose images, tools/divine_icons.py)
export const TXT = {
  title: L('דרכי האלים', 'Divine Paths'), choose: L('בחרי כישור אחד מתוך שלושה', 'Choose 1 of 3'),
  active: L('פעיל', 'Active'), passive: L('פסיבי', 'Passive'), cd: L('טעינה', 'Cooldown'), dur: L('משך', 'Duration'), ticks: L('פגיעות', 'Hits'),
  cap: L('מטרות', 'Targets'), sta: L('סיבולת', 'Stamina'), range: L('טווח', 'Range'), sec: L('ש׳', 's'), m: L('מ׳', 'm'),
  newC: L('חדש', 'New'), seen: L('נראה בעבר', 'Seen before'), works: L('עובד עם {x}', 'Works with {x}'), mark: L('מחיל {x}', 'Applies {x}'),
  confirm: L('אישור הבחירה', 'Confirm choice'), back: L('חזרה', 'Back'), mobFirst: L('ייכנס למקום הגלגול', 'Takes the roll key'),
  lock: L('בחירת קלף {a} נועלת את קלפי ה{b} בבחירות הבאות.', 'Picking a {a} card locks {b} cards out of later offers.'),
  passiveNote: L('הפסיבי של קלף פועל רק כשהקלף נמצא בסרגל הכישורים (באחת משתי השורות) או במקום התנועה.', 'A card\'s passive works only while the card sits on your skill bar (either row) or in the mobility slot.'),
  bar1: L('סרגל הכישורים', 'Skill bar'), bar2: L('השורה העליונה (נפתחת בחץ שבסרגל)', 'Upper row (the bar\'s arrow opens it)'),
  load: L('ציוד הכישורים', 'Loadout'), actives: L('פעילים', 'Active'), mob: L('תנועה (מקש הגלגול)', 'Mobility (roll key)'), pas: L('פסיביים בלבד', 'Passive only'),
  roll: L('גלגול רגיל', 'Plain roll'), owned: L('האוסף שלך', 'Your collection'), empty: L('ריק', 'Empty'), att: L('כיוונון', 'Attunement'),
  pickPlace: L('בחרי כישור מהאוסף ואז לחצי על מקום.', 'Pick a skill from the collection, then click a place.'),
  unsafe: L('אפשר לשנות כישורים רק מחוץ לקרב ובמקום בטוח.', 'Skills can be changed only out of combat, in a safe moment.'),
  notMob: L('במקום הזה רק כישור תנועה.', 'Only a mobility skill goes here.'), mobEmpty: L('מקש הגלגול לא נשאר ריק.', 'The roll key never stays empty.'),
  reward: L('פרס פרק {n}', 'Chapter {n} reward'), from: L('מאת: {x}', 'From: {x}'), drafted: L('נבחר', 'Drafted'), starter: L('מההתחלה', 'Starter'),
  remove: L('הוצאה', 'Remove'), affLock: L('נעול ל{x}', 'Locked to {x}'),
  // (Roy 06.12, the K window in the online window's look)
  all: L('הכול', 'All'), coll: L('אוסף', 'Collection'), onBar: L('בסרגל הכישורים, על המקש {k}: הפסיבי פועל', 'On your skill bar, key {k}: its passive works'),
  onMob: L('במקום התנועה, על מקש הגלגול {k}: הפסיבי פועל', 'In the mobility slot, on the roll key {k}: its passive works'),
  offBar: L('באוסף בלבד: הפסיבי כבוי עד שיונח בסרגל', 'In your collection only: its passive is off until it sits on the bar'),
  noneSel: L('בחרי כישור מהאוסף כדי לראות אותו.', 'Choose a skill from your collection to see it.'), noAtt: L('נפתח עם קלף בחירה ראשון', 'Opens with your first drafted card'),
  first: L('הכישור הראשון שלך', 'Your first skill'), take: L('לקחת את הכישור', 'Take the skill'),
};
const fmt = (o, v) => Object.entries(v).reduce((s, [k, x]) => s.split('{' + k + '}').join(x), t(o));

let styled = false;
function style() {
  if (styled) return; styled = true;
  const s = document.createElement('style'); s.id = 'dpstyle';
  s.textContent = `
#dpdraft{position:fixed;inset:0;z-index:90;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:12px;overflow:auto;direction:ltr;pointer-events:auto;font-family:var(--font-body);
  background:rgba(16,8,20,.4);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
body:has(#dpdraft) #toast{top:auto;bottom:6%}/* (Roy 06.12: a toast never covers the draft's title: it drops under the cards) */
/* Roy 06.12: the window language (style.css uilang, the --gw-* tokens), the HUD's plate and gold. Later the same day: no window round
   them; three cards stand on their own over the paused game, which shows through a light blur; every line of a card centred, its
   icon big at the top, the name under it, then the role and element chips */
#dpdraft .dphead{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center}
#dpdraft h2{margin:0;font:var(--gw-title);font-size:28px;color:var(--gw-title-c);letter-spacing:.05em;text-shadow:var(--outline),0 3px 0 #000}
html[lang="he"] #dpdraft h2{font-size:30px;letter-spacing:0}
#dpdraft .dpsub{margin:0;font:600 15px/1.2 var(--font-body);color:var(--gw-text-hi);text-shadow:var(--outline)}
#dpdraft .dprow{display:flex;gap:18px;align-items:stretch;justify-content:center}
.dpcard{position:relative;width:min(330px,30vw);min-height:min(540px,calc(100vh - 230px));display:flex;flex-direction:column;align-items:center;gap:12px;padding:22px 18px 16px;
  border:0;border-radius:var(--gw-rad);text-align:center;font:inherit;color:var(--gw-text);background:var(--gw-plate);box-shadow:var(--gw-win);cursor:var(--cur-hand,pointer);
  transition:transform .14s,box-shadow .14s}
.dpcard:hover{transform:translateY(-2px);box-shadow:0 0 0 2px var(--gw-edge),inset 0 0 0 1px var(--gw-gold-soft),var(--gw-lit),var(--gw-drop)}
#dpdraft:focus,.dpcard:focus{outline:none}
.dpcard:focus-visible{box-shadow:var(--gw-frame),var(--gw-drop),0 0 0 4px var(--gw-gold-soft)}
.dpcard.on{transform:translateY(-6px);background:linear-gradient(180deg,#3a2a22,#1f1419);box-shadow:0 0 0 2px var(--gw-edge),inset 0 0 0 2px var(--gold),0 0 30px rgba(246,214,122,.45),var(--gw-drop)}
.dpcard.on::after{content:"✔";position:absolute;top:-11px;right:-11px;width:28px;height:28px;display:grid;place-items:center;border-radius:50%;font:700 15px/1 var(--font-body);color:#1a0f17;background:var(--gw-gold-bg);box-shadow:var(--gw-gold-ring)}
.dpcard .dpic{flex:none;width:104px;height:104px;padding:4px;border-radius:var(--gw-rad-md);background:var(--gw-well);box-shadow:inset 0 0 0 2px var(--el),0 0 0 1px var(--gw-edge),0 0 18px color-mix(in srgb,var(--el) 35%,transparent)}
.dpcard .dpic img{display:block;width:96px;height:96px;border-radius:calc(var(--gw-rad-md) - 4px)}
.dpcard.on .dpic{box-shadow:inset 0 0 0 2px var(--el),0 0 0 1px var(--gw-edge),0 0 26px var(--el)}
.dpcard .dpn{font:700 21px/1.15 var(--font-title);color:var(--gw-text-hi)}
html[lang="he"] .dpcard .dpn{font-size:22px}
.dpcard.on .dpn{color:var(--gold)}
.dpcard .dptags{display:flex;flex-wrap:wrap;justify-content:center;gap:5px}
.dpcard .dptag{display:inline-flex;gap:4px;align-items:center;padding:4px 8px;border-radius:var(--gw-rad-chip);font:600 12px/1 var(--font-body);color:var(--gw-text-2);background:var(--gw-quiet);box-shadow:var(--gw-quiet-ring)}
.dpcard .dptag.el{color:var(--el);box-shadow:inset 0 0 0 1px var(--el)}
.dpcard .dpg{font-weight:700}
.dpcard .dprule{align-self:stretch;height:1px;margin:2px 10px;background:var(--gw-gold-faint)}
.dpcard .dpsec{display:flex;flex-direction:column;align-items:center;gap:4px}
.dpcard .dpsec h4{margin:0;font:700 11px/1 var(--font-body);letter-spacing:.08em;text-transform:uppercase;color:var(--gold)}
html[lang="he"] .dpcard .dpsec h4{font-size:12px;letter-spacing:0}
.dpcard p{margin:0;font-size:13.5px;line-height:1.45;color:var(--gw-text);text-align:center}
.dpcard .dpst{margin-top:auto;max-width:246px;display:flex;flex-wrap:wrap;justify-content:center;gap:6px}/* (three to a row; pushed down, so the numbers stand level across the three cards) */
.dpcard .dpst>span{display:inline-flex;flex-direction:column;align-items:center;gap:3px;width:78px;padding:6px 8px;border-radius:var(--gw-rad-sm);background:var(--gw-well);box-shadow:inset 0 0 0 1px var(--gw-gold-faint);font-size:11px;color:var(--gw-text-3)}
.dpcard .dpst b{font:700 14px/1 var(--font-body);color:var(--gw-text-hi)}
.dpcard .dpft{align-self:stretch;display:flex;flex-direction:column;align-items:center;gap:4px;padding-top:10px;border-top:1px solid var(--gw-gold-faint)}
.dpcard .dpmk{font-size:12px;color:var(--gw-text-2)}
.dpcard .dpflag{font-size:12px;color:var(--gw-ok);font-weight:700}
.dpcard .dpwarn{font-size:12px;color:var(--gw-err);font-weight:700}
.dpcard .dpid{font-size:10px;color:var(--gw-text-3);font-family:var(--font-num)}
#dpdraft .dpbtns{display:flex;justify-content:center}
#dpdraft .dpbtns .go{min-width:240px;box-shadow:var(--gw-gold-ring),var(--gw-drop-sm)}
#dpdraft .dpbtns .go:disabled{opacity:.55}
#dpdraft .dpnote{margin:0;font-size:12px;color:var(--gw-text-hi);text-align:center;text-shadow:var(--outline)}
@media (prefers-reduced-motion: reduce){.dpcard{transition:none}.dpcard.on{transform:none}}
/* Roy 06.12 (K: "that whole window should still look in the game's design language and very similar to the window in the ONLINE
   game"): the online skills window's look (style.css #skillwin, the uilang --gw-* tokens), scoped to #dpwin (online code is never loaded
   here): the dark plum plate with the gold hairline, the gold title, the head line, the K chip, the round close; the loadout as dark
   rounded cells with a gold key chip; the tab rail; the collection on a dark well, each card a rounded tile ringed in its element's
   colour (lit when on the bar, gold when chosen); the chosen card's sheet beside it (the online skill card) */
.dpwin{position:fixed;z-index:62;left:50%;top:50%;transform:translate(-50%,-50%);width:min(1000px,calc(100vw - 16px));height:min(700px,calc(100vh - 16px));display:flex;flex-direction:column;
  direction:ltr;pointer-events:auto;font-family:var(--font-body);color:var(--parch);border-radius:16px;background:var(--gw-plate);box-shadow:var(--gw-frame),0 16px 40px rgba(0,0,0,.55);cursor:var(--cur-arrow,default)}
.dpwin button{font-family:inherit;cursor:var(--cur-hand,pointer)}
.dpwin .dphd{flex:none;display:flex;align-items:center;gap:10px;padding:14px 16px 0}
.dpwin h2{margin:0;font:700 19px/1 var(--font-title);color:var(--gold);letter-spacing:.05em;text-shadow:0 2px 0 #000;white-space:nowrap}
html[lang="he"] .dpwin h2{font-size:21px;letter-spacing:0}
.dpwin .dpwpn{display:inline-flex;align-items:center;gap:6px;min-width:0;padding-inline-start:10px;border-inline-start:1px solid rgba(226,173,72,.3);font:500 12.5px/1 var(--font-body);color:var(--parch-3);white-space:nowrap}
.dpwin .dpwpn b{color:var(--parch-hi);font-weight:700}
.dpwin .dpwpn .pi{opacity:.85}
.dpwin .dpkk kbd{min-width:22px;text-align:center;padding:4px 6px 3px;border-radius:5px;font:400 10px/1 var(--font-num);color:var(--parch-2);background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(226,173,72,.35)}
.dpwin .dpx{margin-inline-start:8px;flex:none;width:32px;height:32px;padding:0;display:grid;place-items:center;border:0;border-radius:9px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(226,173,72,.35)}
.dpwin .dpx:hover{background:rgba(255,255,255,.12)}
/* the loadout: the bar's two rows of ten (each cell on its key) and the mobility place on the roll's key */
.dpwin .dpload{flex:none;display:flex;gap:12px;padding:10px 16px 12px;border-bottom:1px solid rgba(226,173,72,.18)}
.dpwin .dprows{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.dpwin .dpcap{margin:0;font:600 10.5px/1.2 var(--font-body);letter-spacing:.06em;text-transform:uppercase;color:var(--gold);opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
html[lang="he"] .dpwin .dpcap{font-size:12px;letter-spacing:0}
.dpwin .dpslots{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:12px 7px;padding:8px 0 2px}
.dpwin .dpmob{flex:none;width:84px;display:flex;flex-direction:column;gap:4px;padding-inline-end:12px;border-inline-end:1px solid rgba(226,173,72,.18)}
.dpwin .dpmob .dpslots{display:flex;flex:1}
.dpwin .dpmob .dps{flex:1}
.dpwin .dps{position:relative;min-width:0;min-height:62px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:6px 3px 4px;border:0;border-radius:10px;
  color:var(--parch);background:#2c1d24;box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--el,#d29a3a) 75%,#2c1d24),inset 0 0 0 3px #150c11;font:600 11px/1.15 var(--font-body);text-align:center}
.dpwin .dps:hover{box-shadow:inset 0 0 0 2px var(--gold),inset 0 0 0 3px #150c11,0 0 0 2px rgba(246,214,122,.4),0 0 14px rgba(246,214,122,.35)}
.dpwin .dps.empty{color:var(--parch-3);background:rgba(255,255,255,.03);box-shadow:inset 0 0 0 1px rgba(226,173,72,.3)}
.dpwin .dps.empty:hover{box-shadow:inset 0 0 0 1px var(--gold),0 0 10px rgba(246,214,122,.25)}
.dpwin .dps.drop{box-shadow:inset 0 0 0 2px var(--gold),inset 0 0 0 3px #150c11,0 0 10px rgba(246,214,122,.3)}/* (a card is chosen: every place takes it) */
.dpwin .dps img,.dpwin .dps .pi{width:32px;height:32px;border-radius:6px}
.dpwin .dps .dpnm{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dpwin .dps.empty .dpnm{font-weight:500;opacity:.8}
.dpwin .dps kbd{position:absolute;top:-8px;inset-inline-start:-5px;min-width:18px;padding:3px 4px 2px;border-radius:5px;font:700 10px/1 var(--font-num);color:#1a0f17;background:var(--gold);box-shadow:0 0 0 2px #150c11}
.dpwin .dps.empty kbd{color:var(--parch-3);background:#2c1d24;box-shadow:0 0 0 2px #150c11,inset 0 0 0 1px rgba(226,173,72,.3)}
.dpwin .dps b{font:700 10px/1 var(--font-num);color:var(--parch-2)}
/* the tab rail (the collection by role) */
.dpwin .dptabs{flex:none;display:flex;gap:4px;margin:10px 16px;padding:3px;border-radius:12px;background:rgba(0,0,0,.25)}
.dpwin .dptab{flex:1 1 0;min-width:0;height:34px;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 8px;border:0;border-radius:9px;background:transparent;
  font:600 13px/1.1 var(--font-body);color:var(--parch-3);white-space:nowrap;overflow:hidden}
.dpwin .dptab small{font:400 9px/1 var(--font-num);opacity:.7}
.dpwin .dptab:hover{color:var(--parch);background:rgba(255,255,255,.05)}
.dpwin .dptab[aria-selected="true"]{color:var(--parch-hi);background:linear-gradient(#4a3322,#3a281c);box-shadow:inset 0 0 0 1px rgba(226,173,72,.55),inset 0 -2px 0 0 var(--gold)}
.dpwin .dptab:focus-visible,.dpwin .dpo:focus-visible .dpic,.dpwin .dps:focus-visible{outline:2px solid var(--teal);outline-offset:2px}
/* the collection (the online tree's well) and the chosen card's sheet */
.dpwin .dpbody{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:12px;padding:0 16px 14px}
.dpwin .dptree{min-height:0;overflow:auto;display:flex;flex-direction:column;gap:10px;padding:12px 12px 10px;border-radius:12px;
  background:radial-gradient(ellipse 60% 50% at 50% 40%,rgba(255,206,120,.07),rgba(255,206,120,0) 72%),rgba(0,0,0,.18);box-shadow:inset 0 0 0 1px rgba(226,173,72,.18)}
.dpwin .scrolly{scrollbar-width:thin;scrollbar-color:rgba(226,173,72,.35) transparent}
.dpwin .dpblurb{margin:0;font:500 12.5px/1.35 var(--font-body);color:var(--parch-3);text-align:center}
.dpwin .dpgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:16px 6px;align-content:start;padding-top:6px}
.dpwin .dpo{position:relative;min-width:0;display:flex;flex-direction:column;align-items:center;gap:5px;padding:0;border:0;background:none;color:var(--parch);font:600 12.5px/1.15 var(--font-body);text-align:center}
.dpwin .dpo .dpic{position:relative;width:60px;height:60px;display:grid;place-items:center;border-radius:10px;background:#33232a;--ring:color-mix(in srgb,var(--el) 80%,#33232a);
  box-shadow:inset 0 0 0 2px var(--ring),inset 0 0 0 3px #150c11,0 2px 6px rgba(0,0,0,.35)}
.dpwin .dpo .dpic img{width:48px;height:48px;border-radius:7px}
.dpwin .dpo:hover .dpic{background:#3d2a32}
.dpwin .dpo.on .dpic{background:radial-gradient(circle at 50% 55%,color-mix(in srgb,var(--el) 26%,transparent),transparent 72%),#33232a;box-shadow:inset 0 0 0 2px var(--ring),inset 0 0 0 3px #150c11,0 0 0 2px color-mix(in srgb,var(--el) 45%,transparent),0 0 12px color-mix(in srgb,var(--el) 30%,transparent)}
.dpwin .dpo:not(.on) .dpic img{filter:saturate(.7) brightness(.85)}
.dpwin .dpo.sel .dpic{--ring:var(--gold);box-shadow:inset 0 0 0 2px var(--gold),inset 0 0 0 3px #150c11,0 0 0 2px rgba(246,214,122,.45),0 0 16px rgba(246,214,122,.4)}
.dpwin .dpo.sel .dpnm{color:var(--gold)}
.dpwin .dpo .dpnm{max-width:100%;text-shadow:0 1px 0 rgba(0,0,0,.6);overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.dpwin .dpo kbd{position:absolute;top:-7px;left:calc(50% - 38px);min-width:18px;padding:3px 4px 2px;border-radius:5px;font:700 10px/1 var(--font-num);color:#1a0f17;background:var(--gold);box-shadow:0 0 0 2px #150c11}
.dpwin .dpo .eg{position:absolute;bottom:-5px;right:-5px;width:20px;height:20px;display:grid;place-items:center;border-radius:6px;font:700 11px/1 var(--font-body);color:var(--el);background:#2c1d24;box-shadow:0 0 0 2px #150c11,inset 0 0 0 1px color-mix(in srgb,var(--el) 60%,transparent)}
.dpwin .dpatt{margin-inline-start:auto;min-width:0;display:flex;gap:6px;align-items:center;flex-wrap:nowrap;overflow:hidden}
.dpwin .dpatt .dpcap{flex:none;margin-inline-end:4px}
.dpwin .dpatt button{flex:none;display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 10px;border:0;border-radius:999px;font:600 12.5px/1 var(--font-body);color:var(--parch-2);background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--el) 55%,transparent)}
.dpwin .dpatt button:hover{background:rgba(255,255,255,.1)}
.dpwin .dpatt button.on{color:#1a0f17;background:var(--el);box-shadow:0 0 0 2px #150c11,0 0 10px color-mix(in srgb,var(--el) 45%,transparent)}
.dpwin .dpatt .dpnone{font:500 12px/1.3 var(--font-body);color:var(--parch-3)}
.dpwin .dpdet{min-height:0;overflow:auto;display:flex;flex-direction:column;gap:9px;padding:12px 14px;border-radius:12px;color:#f1e6cc;font:500 13.5px/1.35 var(--font-body);background:rgba(30,19,26,.6);box-shadow:inset 0 0 0 1px rgba(226,173,72,.28)}
.dpwin .dpdet .dhead{display:flex;align-items:flex-start;gap:12px;padding-bottom:10px;border-bottom:1px solid rgba(226,173,72,.28)}
.dpwin .dpdet .bigic{flex:none;width:60px;height:60px;border:0;display:grid;place-items:center;border-radius:10px;background:radial-gradient(circle at 50% 40%,color-mix(in srgb,var(--el) 28%,transparent),transparent 70%),#140c11;box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--el) 70%,#000),inset 0 0 0 3px #150c11}
.dpwin .dpdet .bigic img{width:48px;height:48px;border-radius:6px}
.dpwin .dpdet h3{margin:0 0 6px;font:700 18px/1.15 var(--font-body);color:var(--gold)}
.dpwin .dpdet .tags{display:flex;flex-wrap:wrap;gap:4px}
.dpwin .dpdet .tags span{display:inline-flex;align-items:center;gap:4px;padding:3px 7px;border-radius:6px;font:600 11.5px/1.2 var(--font-body);color:#c9b896;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(226,173,72,.3)}
.dpwin .dpdet .tags span.el{color:var(--el);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--el) 70%,transparent)}
.dpwin .dpdet .sstate{display:flex;align-items:center;gap:7px;margin:0;padding:7px 10px;border-radius:8px;font:600 13px/1.3 var(--font-body);color:var(--parch-2);background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(226,173,72,.25)}
.dpwin .dpdet .sstate.on{color:#9be07a;background:rgba(143,224,122,.08);box-shadow:inset 0 0 0 1px rgba(143,224,122,.35)}
.dpwin .dpdet h4{margin:0 0 2px;font:700 11px/1 var(--font-body);letter-spacing:.08em;text-transform:uppercase;color:var(--gold)}
html[lang="he"] .dpwin .dpdet h4{font-size:12px;letter-spacing:0}
.dpwin .dpdet p{margin:0;font:500 13px/1.4 var(--font-body);color:#f1e6cc}
.dpwin .dpdet .src{font-size:12.5px;color:#c9b896}
.dpwin .dpdet .meta{display:flex;flex-wrap:wrap;gap:4px 12px;font:600 12.5px/1.2 var(--font-body);color:#c9b896}
.dpwin .dpdet .meta b{color:#f1e6cc}
.dpwin .dpdet .dpmkl{font-size:12.5px;color:#c9b896}
.dpwin .dpdet .skbind{margin-top:auto;display:flex;align-items:center;gap:8px;padding-top:10px;border-top:1px solid rgba(226,173,72,.28)}
.dpwin .dpdet .skbind .bk{flex:none;min-width:40px;height:36px;display:grid;place-items:center;padding:0 8px;border-radius:9px;font:700 15px/1 var(--font-num);color:var(--gold);background:#2c1d24;box-shadow:inset 0 0 0 1px var(--gold),inset 0 0 0 2px #150c11}
.dpwin .dpdet .skbind .bk.none{color:var(--parch-3);background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(226,173,72,.3)}
.dpwin .dpdet .skbind .hint{font:500 11.5px/1.3 var(--font-body);color:#c9b896}
.dpwin .dpdet.none{align-items:center;justify-content:center;text-align:center;color:var(--parch-3)}
@media (max-width:760px){.dpwin .dpbody{grid-template-columns:minmax(0,1fr)}.dpwin .dpdet{max-height:240px}.dpwin .dpslots{gap:10px 4px}.dpwin .dps .dpnm{display:none}}`;
  document.head.appendChild(s);
}
// "works with": an owned card of the same element, or one whose mark this card's reaction consumes (and back)
function worksWith(D, s) {
  const own = D.owned.map((id) => BY.get(id)).filter((x) => x && x.id !== s.id);
  const same = own.find((x) => x.el === s.el && x.el !== 'neutral');
  if (same) return same;
  if (s.role === 'AOE' && s.src === 'draft') return own.find((x) => x.el !== s.el && x.coef > 0) || null;
  if (s.mark) return own.find((x) => x.role === 'AOE' && x.src === 'draft' && x.el !== s.el) || null;
  return null;
}
function cardHtml(D, gate, offer, s, i) {
  const E = EL_LOOK[s.el], debug = /[?&]cpid=1/.test(location.search), seen = (D.exp[s.id] || 0) > 1, w = worksWith(D, s);
  const stat = (k, v) => `<span><span dir="auto">${tx(TXT[k])}</span><b dir="ltr">${esc(v)}</b></span>`; // (label over value)
  const sec = t(TXT.sec), m = t(TXT.m);
  let lock = '';
  if (gate >= OVERLAY_CH && !D.aff && OVERLAY.includes(s.el)) { const other = OVERLAY.find((x) => x !== s.el); lock = `<p class="dpwarn" dir="auto">${esc(fmt(TXT.lock, { a: t(EL_NAME[s.el]), b: t(EL_NAME[other]) }))}</p>`; }
  const mobNote = s.role === 'MOBILITY' && !D.load.mob && BASE.includes(s.el) ? `<p class="dpflag" dir="auto">${tx(TXT.mobFirst)}</p>` : '';
  // (Roy 06.12) every line centred: the icon big at the top in an element-ringed well, the name, the role and element chips; Active
  // and Passive under captions; the numbers as small wells (label over value); the mark, "new / seen / works with" and the notes at the foot
  return `<button type="button" class="dpcard" data-i="${i}" data-id="${esc(s.id)}" style="--el:${E.c}" aria-label="${tx(s.n)}" aria-pressed="false">
    <span class="dpic"><img src="${ICON(s.id)}" alt="" draggable="false"></span><span class="dpn" dir="auto">${tx(s.n)}</span>
    <span class="dptags"><span class="dptag" dir="auto">${tx(ROLE_NAME[s.role])}</span><span class="dptag el"><span class="dpg" aria-hidden="true">${E.g}</span><span dir="auto">${tx(EL_NAME[s.el])}</span></span></span>
    <span class="dprule" aria-hidden="true"></span>
    ${debug ? `<span class="dpid">${esc(s.id)}</span>` : ''}
    <span class="dpsec"><h4 dir="auto">${tx(TXT.active)}</h4><p dir="auto">${tx(s.a)}</p></span>
    <span class="dpsec"><h4 dir="auto">${tx(TXT.passive)}</h4><p dir="auto">${tx(s.p)}</p></span>
    <span class="dpst">${stat('cd', s.cd + ' ' + sec)}${s.dur ? stat('dur', s.dur + ' ' + sec) : ''}${s.ticks ? stat('ticks', s.ticks) : ''}${s.cap ? stat('cap', s.cap) : ''}${s.range ? stat('range', s.range + ' ' + m) : ''}${stat('sta', s.sta)}</span>
    <span class="dpft">${s.mark ? `<p class="dpmk" dir="auto">${esc(fmt(TXT.mark, { x: t(MARK_NAME[s.mark]) }))}</p>` : ''}
    <span class="dpflag" dir="auto">${tx(seen ? TXT.seen : TXT.newC)}${w ? ' · ' + esc(fmt(TXT.works, { x: t(w.n) })) : ''}</span>${mobNote}${lock}</span>
  </button>`;
}

// the draft gate; resolves with the confirmed id (Roy 06.12: the pick is mandatory, it never resolves without one).
// o (Roy 06.12, the first skill at the start): { sub: the line under the title, confirm: the button's text, marked: the first card
// starts marked }; the same window with one card (offer.ids of any length 1-3)
export function showDraft(g, D, gate, offer, o = {}) {
  style();
  return new Promise((resolve) => {
    const wasPaused = g.paused; g.paused = true; g.draftOpen = true;
    const el = document.createElement('div'); el.id = 'dpdraft'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    const cards = offer.ids.map((id) => BY.get(id));
    const n = cards.length;
    let sel = o.marked ? 0 : -1, on = o.marked ? 0 : -1, done = false;
    el.innerHTML = `<div class="dphead"><h2 dir="auto">${tx(TXT.title)}</h2><p class="dpsub" dir="auto">${tx(o.sub || TXT.choose)}</p></div>
      <div class="dprow">${cards.map((s, i) => cardHtml(D, gate, offer, s, i)).join('')}</div>
      <div class="dpbtns"><button type="button" class="slab go" disabled>${tx(o.confirm || TXT.confirm)}</button></div>
      <p class="dpnote" dir="auto">${tx(TXT.passiveNote)}</p>`;
    (document.getElementById('ui') || document.body).appendChild(el);
    const btns = [...el.querySelectorAll('.dpcard')], go = el.querySelector('.go');
    const paint = () => { btns.forEach((b, i) => { b.classList.toggle('sel', i === sel); b.classList.toggle('on', i === on); b.setAttribute('aria-pressed', String(i === on)); }); go.disabled = on < 0; };
    const focus = (i) => { sel = (i + n) % n; btns[sel].focus(); paint(); };
    const markCard = (i) => { sel = i; on = i; paint(); };
    const finish = (id) => { if (done || !id) return; done = true; window.removeEventListener('keydown', key, true); el.remove(); g.draftOpen = false; g.paused = wasPaused; resolve(id); };
    btns.forEach((b, i) => b.addEventListener('click', () => markCard(i))); // a click marks (a second click keeps it marked); Confirm commits
    go.addEventListener('click', () => { if (on >= 0) finish(cards[on].id); });
    const key = (e) => {
      const k = e.key;
      if (k === 'ArrowRight' || k === 'ArrowDown') focus(sel + 1); else if (k === 'ArrowLeft' || k === 'ArrowUp') focus(sel - 1);
      else if ((k === '1' || k === '2' || k === '3') && +k <= n) focus(+k - 1);
      else if (k === 'Enter' || k === ' ') { if (document.activeElement === go) { if (on >= 0) finish(cards[on].id); } else if (sel < 0) focus(0); else if (on === sel) finish(cards[sel].id); else markCard(sel); }
      else if (k === 'Escape') { /* the pick is mandatory: Esc never closes it (and never reaches the game's menu) */ }
      else return;
      e.preventDefault(); e.stopPropagation();
    };
    window.addEventListener('keydown', key, true); paint();
    el.tabIndex = -1; setTimeout(() => el.focus({ preventScroll: true }), 30); // (the focus inside the window, no card looks chosen; arrows / 1-3 then walk the cards)
    g.ui?.kit?.sfx?.('inv_open');
  });
}

// ---------------------------------------------------------------- the skills window (campaign)
let win = null, pick = null, tab = 'all', dragWired = false;
export function closePaths() { if (!win) return; win.remove(); win = null; pick = null; }
export function togglePaths(g) { if (win) closePaths(); else openPaths(g); }
export function openPaths(g) {
  style(); if (win) { render(g); return; }
  win = document.createElement('div'); win.className = 'dpwin'; win.id = 'dpwin'; win.setAttribute('role', 'dialog'); win.setAttribute('aria-labelledby', 'dpttl');
  (document.getElementById('ui') || document.body).appendChild(win);
  win.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('dpx')) { closePaths(); return; }
    if (b.dataset.tab) { tab = b.dataset.tab; render(g); return; }
    if (b.dataset.att) { const r = g.divine.attune(b.dataset.att); if (r) g.ui?.toast?.(tx(r === 'unsafe' ? TXT.unsafe : TXT.owned), 2500); render(g); return; }
    if (b.dataset.own) { pick = pick === b.dataset.own ? null : b.dataset.own; render(g); return; }
    if (b.dataset.kind) {
      const kind = b.dataset.kind, i = +b.dataset.i, D = g.divine.state;
      const cur = kind === 'mob' ? D.load.mob : D.load.bar[i];
      const id = pick || null;
      if (!id && !cur) return;
      const r = g.divine.equip(id, kind, i);
      if (r) g.ui?.toast?.(tx(r === 'unsafe' ? TXT.unsafe : r === 'notMobility' ? TXT.notMob : r === 'mobEmpty' ? TXT.mobEmpty : TXT.pickPlace), 2600);
      pick = null; render(g);
    }
  });
  if (!dragWired) { // (Roy 06.12, later: a card of the collection, or a cell, drags onto the bar's cells, here or on the HUD)
    dragWired = true;
    DND.source('#dpwin .dpo[data-own]', { payload: (el) => ({ kind: 'skill', id: el.dataset.own, label: el.dataset.own }) });
    DND.source('#dpwin .dps[data-bz]:not(.empty)', { payload: (el) => ({ kind: 'slot', zone: 'S', i: +el.dataset.bi, id: el.dataset.bi, label: el.textContent }), off: (p) => g.ui?.barApi?.off(p) });
  }
  g.divine.onSync = () => { if (win) render(g); }; // (a drop on the HUD's bar, a reward: the window follows)
  render(g);
}
// a place: kind 'bar' (cell i, on the hero's place `pl`) or 'mob'; `v` what sits there (a card; else the bar's own view of that place: RISE,
// a draught, an item, an action). Drawn as the online window's loadout cell: a dark rounded cell ringed in the card's element, its key
// on a gold chip at the corner
function slotBtn(D, kind, i, id, key, pl, view) {
  const s = id && BY.get(id), dz = kind === 'bar' ? ` data-bz="S" data-bi="${pl}"` : '';
  const pic = s ? `<img src="${ICON(id)}" alt="" draggable="false">` : view?.icon ? `<img src="${esc(view.icon)}" alt="" draggable="false">` : view?.pi ? `<i class="pi" style="background:var(--pi-${esc(view.pi)}) center/28px 28px no-repeat"></i>` : '';
  const name = s ? tx(s.n) : id && view?.name ? tx(view.name) : tx(kind === 'mob' ? TXT.roll : TXT.empty);
  const el = s ? ` style="--el:${EL_LOOK[s.el].c}"` : '';
  return `<button type="button" class="dps${id ? '' : ' empty'}${pick && (kind === 'bar' || BY.get(pick)?.role === 'MOBILITY') ? ' drop' : ''}" data-kind="${kind}" data-i="${i}"${dz}${el} title="${name}">${key && key !== '—' ? `<kbd>${esc(key)}</kbd>` : ''}${pic}<span class="dpnm" dir="auto">${name}${view?.count != null ? ` <b dir="ltr">×${esc(view.count)}</b>` : ''}</span></button>`;
}
const ROLES = ['MOBILITY', 'AOE', 'BOSS', 'BUFF', 'UTILITY', 'ULTIMATE'];
// the chosen card's sheet (the online window's skill card): icon, name, role / element / source chips, where it sits, Active, Passive,
// the numbers, the key it is on
function detHtml(g, D, s) {
  if (!s) return `<div class="dpdet none scrolly"><p dir="auto">${tx(TXT.noneSel)}</p><p class="src" dir="auto">${tx(TXT.pickPlace)}</p></div>`;
  const E = EL_LOOK[s.el], at = ST.placeOf(D, s.id), CP = g.divine.CELL_PLACE;
  const key = at ? (at[0] === 'mob' ? actionKey('dodge') : actionKey('skill' + CP[at[1]])) : null;
  const src = s.src === 'reward' ? fmt(TXT.reward, { n: s.ch }) + ' · ' + fmt(TXT.from, { x: t(REWARDS[s.ch].from) }) : s.src === 'draft' ? t(TXT.drafted) : t(TXT.starter);
  const sec = t(TXT.sec), m = t(TXT.m), num = (k, v) => `<span><span dir="auto">${tx(TXT[k])}</span> <b dir="ltr">${esc(v)}</b></span>`;
  const state = at ? fmt(at[0] === 'mob' ? TXT.onMob : TXT.onBar, { k: key || '—' }) : t(TXT.offBar);
  return `<div class="dpdet scrolly" style="--el:${E.c}">
    <div class="dhead"><span class="bigic"><img src="${ICON(s.id)}" alt="" draggable="false"></span><div><h3 dir="auto">${tx(s.n)}</h3>
      <div class="tags"><span dir="auto">${tx(ROLE_NAME[s.role])}</span><span class="el"><span aria-hidden="true">${E.g}</span><span dir="auto">${tx(EL_NAME[s.el])}</span></span></div></div></div>
    <p class="sstate${at ? ' on' : ''}" dir="auto">${esc(state)}</p>
    <div><h4 dir="auto">${tx(TXT.active)}</h4><p dir="auto">${tx(s.a)}</p></div>
    <div><h4 dir="auto">${tx(TXT.passive)}</h4><p dir="auto">${tx(s.p)}</p></div>
    <div class="meta">${num('cd', s.cd + ' ' + sec)}${num('sta', s.sta)}${s.dur ? num('dur', s.dur + ' ' + sec) : ''}${s.ticks ? num('ticks', s.ticks) : ''}${s.cap ? num('cap', s.cap) : ''}${s.range ? num('range', s.range + ' ' + m) : ''}</div>
    ${s.mark ? `<p class="dpmkl" dir="auto">${esc(fmt(TXT.mark, { x: t(MARK_NAME[s.mark]) }))}</p>` : ''}
    <p class="src" dir="auto">${esc(src)}</p>
    <div class="skbind"><span class="bk${key ? '' : ' none'}" dir="ltr">${esc(key || '—')}</span><span class="hint" dir="auto">${tx(TXT.pickPlace)}</span></div>
  </div>`;
}
function render(g) {
  if (!win) return;
  const D = g.divine.state, en = g.divine.enabled();
  const CP = g.divine.CELL_PLACE, bv = new Map((g.barView?.() || []).map((e) => [e.i, e]));
  const cell = (c) => slotBtn(D, 'bar', c, D.load.bar[c], actionKey('skill' + CP[c]), CP[c], bv.get(CP[c]));
  const own = D.owned.map((id) => BY.get(id));
  const roles = ROLES.filter((r) => own.some((s) => s.role === r)); if (tab !== 'all' && !roles.includes(tab)) tab = 'all';
  const shown = tab === 'all' ? own : own.filter((s) => s.role === tab);
  const keyOf = (id) => { const at = ST.placeOf(D, id); return at ? (at[0] === 'mob' ? actionKey('dodge') : actionKey('skill' + CP[at[1]])) : null; };
  const atts = BASE.filter((el) => D.owned.some((id) => BY.get(id).src === 'draft' && BY.get(id).el === el));
  const kk = actionKey('skills');
  const tabBtn = (id, label, n) => `<button type="button" class="dptab" role="tab" data-tab="${id}" aria-selected="${tab === id}"><span dir="auto">${label}</span><small dir="ltr">${n}</small></button>`;
  const sc = win.querySelector('.dptree')?.scrollTop || 0;
  win.innerHTML = `<div class="dphd"><h2 id="dpttl" dir="auto">${tx(TXT.title)}</h2>
      <span class="dpwpn"><i class="pi" aria-hidden="true" style="width:20px;height:20px;background-image:var(--pi-bolt)"></i><span dir="auto">${tx(TXT.coll)}:</span> <b dir="ltr">${D.owned.length}/40</b></span>
      <span class="dpkk">${kk && kk !== '—' ? `<kbd>${esc(kk)}</kbd>` : ''}</span>
      <div class="dpatt"><span class="dpcap" dir="auto">${tx(TXT.att)}${D.aff ? ' · ' + esc(fmt(TXT.affLock, { x: t(EL_NAME[D.aff]) })) : ''}</span>${atts.length ? atts.map((el) => `<button type="button" data-att="${el}" class="${D.att === el ? 'on' : ''}" style="--el:${EL_LOOK[el].c}" aria-pressed="${D.att === el}"><span aria-hidden="true">${EL_LOOK[el].g}</span><span dir="auto">${tx(EL_NAME[el])}</span></button>`).join('') : `<span class="dpnone" dir="auto">${tx(TXT.noAtt)}</span>`}</div>
      <button type="button" class="dpx" aria-label="${tx(L('סגירה', 'Close'))}" title="${tx(L('סגירה', 'Close'))}"><i class="pi" aria-hidden="true" style="width:24px;height:24px;background-image:var(--pi-close)"></i></button></div>
    <div class="dpload">
      <div class="dpmob"><p class="dpcap" dir="auto" title="${tx(TXT.mob)}">${tx(ROLE_NAME.MOBILITY)}</p><div class="dpslots">${slotBtn(D, 'mob', 0, D.load.mob, actionKey('dodge'))}</div></div>
      <div class="dprows"><p class="dpcap" dir="auto">${tx(TXT.bar1)}</p><div class="dpslots cells">${D.load.bar.slice(0, ST.ROW).map((_, c) => cell(c)).join('')}</div>
        <p class="dpcap" dir="auto">${tx(TXT.bar2)}</p><div class="dpslots cells">${D.load.bar.slice(ST.ROW).map((_, c) => cell(ST.ROW + c)).join('')}</div></div>
    </div>
    <div class="dptabs" role="tablist">${tabBtn('all', tx(TXT.all), own.length)}${roles.map((r) => tabBtn(r, tx(ROLE_NAME[r]), own.filter((s) => s.role === r).length)).join('')}</div>
    <div class="dpbody">
      <div class="dptree scrolly">
        <p class="dpblurb" dir="auto">${tx(TXT.passiveNote)}</p>
        <div class="dpgrid">${shown.map((s) => { const k = keyOf(s.id); return `<button type="button" class="dpo${pick === s.id ? ' sel' : ''}${en.has(s.id) ? ' on' : ''}" data-own="${esc(s.id)}" style="--el:${EL_LOOK[s.el].c}" aria-pressed="${pick === s.id}"><span class="dpic"><img src="${ICON(s.id)}" alt="" draggable="false"><span class="eg" aria-hidden="true">${EL_LOOK[s.el].g}</span></span>${k && k !== '—' ? `<kbd>${esc(k)}</kbd>` : ''}<span class="dpnm" dir="auto">${tx(s.n)}</span></button>`; }).join('')}</div>
      </div>
      ${detHtml(g, D, pick && BY.get(pick))}
    </div>`;
  const tr = win.querySelector('.dptree'); if (tr) tr.scrollTop = sc;
}
