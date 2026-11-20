// BETA ONLINE: the special events' look (specialevents, Roy 19.11): the SPECIAL EVENT banner (top centre, bronze and gold),
// the small tracker it folds into, and the /specialevent list window (the /cmd window's plate: js/online/gmcmd/style.js
// .gmwin, a list of event cards). Injected once as a <style>. The layout is the same in every language; only the text lines
// run right to left (dir=auto on each text). Reduced motion (the system's setting, or the game's "reduce intense effects"
// which puts .reduce on the banner): no scale-in, no sweep.
const CSS = `
#sebanner { position: fixed; left: 50%; top: 13%; transform: translate(-50%, -50%); z-index: 60; pointer-events: none; text-align: center;
  width: min(64vw, 900px); max-height: 17vh; padding: 12px 34px 14px; box-sizing: border-box; overflow: hidden; border-radius: 12px;
  background: linear-gradient(rgba(38,20,34,.94), rgba(22,12,20,.94)); box-shadow: 0 0 0 2px #7a4f18, 0 0 0 3px #f2c45a, 0 0 0 5px #3b2410, 0 10px 34px rgba(0,0,0,.55);
  animation: se-in .42s cubic-bezier(.2,1.3,.4,1) both; }
#sebanner::before, #sebanner::after { content: ''; position: absolute; left: 14px; right: 14px; height: 6px; opacity: .8;
  background: repeating-linear-gradient(90deg, #e2ad48 0 6px, transparent 6px 10px, #e2ad48 10px 12px, transparent 12px 18px); }
#sebanner::before { top: 5px; } #sebanner::after { bottom: 5px; }
#sebanner .sweep { position: absolute; top: 0; bottom: 0; width: 34%; left: -40%; background: linear-gradient(100deg, transparent, rgba(255,236,170,.28), transparent); animation: se-sweep 1.1s .35s ease-out 1 both; }
#sebanner .h { font: 800 clamp(22px, 4.4vh, 46px)/1.05 var(--font-title, var(--font-body)); letter-spacing: .14em; color: #ffe39a; text-shadow: 0 2px 0 #5a3408, 0 0 18px rgba(246,196,90,.55); }
#sebanner .n { margin-top: 3px; font: 800 clamp(15px, 2.7vh, 28px)/1.1 var(--font-title, var(--font-body)); letter-spacing: .1em; color: #fff6dc; text-transform: uppercase; }
#sebanner .l { margin-top: 4px; font: 600 clamp(11px, 1.7vh, 16px)/1.2 var(--font-body); color: var(--parch-2, #d8c9a8); }
#sebanner.out { animation: se-out .45s ease-in both; }
#sebanner.reduce, #sebanner.reduce.out { animation: none; } #sebanner.reduce .sweep { display: none; }
#setracker { position: fixed; left: 50%; top: 9px; transform: translateX(-50%); z-index: 59; pointer-events: none; display: flex; align-items: center; gap: 8px; max-width: min(70vw, 560px);
  padding: 5px 12px 6px; border-radius: 9px; white-space: nowrap; background: rgba(30,16,26,.88); box-shadow: 0 0 0 1px #7a4f18, 0 0 0 2px rgba(242,196,90,.75), 0 4px 14px rgba(0,0,0,.4); }
#setracker .h { font: 800 10.5px/1 var(--font-body); letter-spacing: .12em; color: #f2c45a; }
#setracker .n { font: 700 13px/1 var(--font-body); color: #fff6dc; }
#setracker .l { font: 600 12px/1 var(--font-num, var(--font-body)); color: var(--parch-2, #d8c9a8); overflow: hidden; text-overflow: ellipsis; }
@keyframes se-in { from { opacity: 0; transform: translate(-50%, -50%) scale(.6); } to { opacity: 1; transform: translate(-50%, -50%) scale(1); } }
@keyframes se-out { to { opacity: 0; transform: translate(-50%, -160%) scale(.5); } }
@keyframes se-sweep { to { left: 110%; } }
@media (prefers-reduced-motion: reduce) { #sebanner, #sebanner.out { animation: none; } #sebanner .sweep { display: none; } }
.gmwin.sewin { width: min(640px, calc(100vw - 16px)); height: auto; max-height: min(600px, calc(100vh - 24px)); }
.sewin .sebody { flex: 1; min-height: 0; overflow: auto; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
.sewin .secard { padding: 10px 12px 11px; border-radius: 10px; background: rgba(0,0,0,.22); box-shadow: inset 0 0 0 1px rgba(226,173,72,.2); }
.sewin .secard.live { box-shadow: inset 0 0 0 1px rgba(246,214,122,.75), 0 0 14px rgba(226,173,72,.18); }
.sewin .secard .l1 { display: flex; align-items: center; gap: 8px; }
.sewin .secard h3 { margin: 0; font: 700 17px/1.2 var(--font-title, var(--font-body)); color: var(--gold, #f2c45a); }
.sewin .secard .id { font: 400 11px/1 ui-monospace, Menlo, Consolas, monospace; color: var(--parch-3, #a8987a); direction: ltr; unicode-bidi: isolate; }
.sewin .secard .st { margin-inline-start: auto; padding: 3px 8px; border-radius: 6px; font: 700 11.5px/1.3 var(--font-body); color: var(--parch-2, #d8c9a8); background: rgba(255,255,255,.07); white-space: nowrap; }
.sewin .secard .st.s-scheduled { color: #06302b; background: #46d0bd; }
.sewin .secard .st.s-announced, .sewin .secard .st.s-running { color: #2a1406; background: linear-gradient(#f2c45a, #c98d2a); }
.sewin .secard p { margin: 5px 0 0; font: 400 13px/1.35 var(--font-body); color: var(--parch, #efe2c4); }
.sewin .secard .meta { margin-top: 5px; font: 400 11.5px/1.3 var(--font-body); color: var(--parch-3, #a8987a); }
.sewin .secard .warn { margin-top: 6px; padding: 5px 8px; border-radius: 7px; font: 600 12px/1.3 var(--font-body); color: #ffd9b8; background: rgba(216,67,58,.18); box-shadow: inset 0 0 0 1px rgba(216,67,58,.45); }
.sewin .secard .row { margin-top: 9px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.sewin .secard .row .sp { flex: 1; }
.sewin .secard label.dl { display: inline-flex; align-items: center; gap: 6px; font: 600 12.5px/1 var(--font-body); color: var(--parch-2, #d8c9a8); cursor: var(--cur-hand, pointer); }
.sewin .secard label.dl input { accent-color: #e2ad48; width: 16px; height: 16px; }
.sewin .sefoot { display: flex; align-items: center; gap: 10px; padding: 0 12px 10px; font: 400 11.5px/1.3 var(--font-body); color: var(--parch-3, #a8987a); }
.sewin .sefoot span { flex: 1; }
.sewin .gmbtn[disabled] { opacity: .45; cursor: default; }
`;
let done = false;
export function installSeStyle() {
  if (done || typeof document === 'undefined') return; done = true;
  const s = document.createElement('style'); s.id = 'so-se-css'; s.textContent = CSS; document.head.appendChild(s);
}
