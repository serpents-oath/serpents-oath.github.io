// BETA ONLINE: the /cmd window's look (gm144, rebuilt in gm157): the social windows' plate (dark plum, gold hairline, gold
// title: js/online/social/social.css .sowin), wider, with a list on the right and the categories on the left. Injected once as
// a <style> (no stylesheet to ship: the launcher's build bundles the scripts only). The layout is the same in every language;
// only the text lines run right to left (dir=auto on each text).
const CSS = `
.gmwin { width: min(780px, calc(100vw - 16px)); height: min(600px, calc(100vh - 24px)); max-height: none; display: flex; flex-direction: column; }
.gmwin .whead .kk code { font: 400 10px/1 var(--font-num); color: var(--parch-2); padding: 3px 5px; border-radius: 5px; background: rgba(255,255,255,.07); box-shadow: inset 0 0 0 1px rgba(226,173,72,.35); }
.gmwin .gmbody { flex: 1; min-height: 0; display: grid; grid-template-columns: 196px minmax(0, 1fr); }
.gmwin .gmside { display: flex; flex-direction: column; gap: 4px; padding: 12px 10px; border-inline-end: 1px solid rgba(226,173,72,.14); min-height: 0; }
.gmwin .gmq { width: 100%; box-sizing: border-box; height: 36px; padding: 0 10px; border: 0; border-radius: 9px; font: 400 14px/1 var(--font-body); color: var(--parch-hi);
  background: rgba(0,0,0,.28); box-shadow: inset 0 0 0 1px rgba(226,173,72,.35); margin-bottom: 8px; }
.gmwin .gmq:focus { outline: none; box-shadow: inset 0 0 0 1px rgba(246,214,122,.8); }
.gmwin .gmcats { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 3px; }
.gmwin .gmcat { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-height: 31px; padding: 0 10px; border: 0; border-radius: 8px; text-align: start;
  font: 600 13px/1.1 var(--font-body); color: var(--parch); background: none; cursor: var(--cur-hand, pointer); }
.gmwin .gmcat small { font: 400 10px/1 var(--font-num); color: var(--parch-3); }
.gmwin .gmcat:hover { background: rgba(255,255,255,.06); }
.gmwin .gmcat.on { color: #2a1406; background: linear-gradient(#f2c45a, #c98d2a); box-shadow: inset 0 0 0 1px #ffe39a; }
.gmwin .gmcat.on small { color: #4a2a0a; }
.gmwin .gmoff { display: flex; align-items: center; gap: 8px; padding: 8px 4px 0; font: 400 12.5px/1.2 var(--font-body); color: var(--parch-2); cursor: var(--cur-hand, pointer); }
.gmwin .gmoff input { accent-color: #e2ad48; width: 16px; height: 16px; }
.gmwin .gmmain { display: flex; flex-direction: column; min-height: 0; min-width: 0; padding: 12px 12px 8px; }
.gmwin .gmlist { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 6px; }
.gmwin .gmrow { display: block; width: 100%; text-align: start; padding: 7px 10px 8px; border: 0; border-radius: 9px; color: var(--parch); background: rgba(0,0,0,.2);
  box-shadow: inset 0 0 0 1px rgba(226,173,72,.16); cursor: var(--cur-hand, pointer); }
.gmwin .gmrow:hover, .gmwin .gmrow:focus-visible { background: rgba(255,255,255,.06); box-shadow: inset 0 0 0 1px rgba(226,173,72,.45); outline: none; }
.gmwin .gmrow.dim { opacity: .62; }
.gmwin .gmrow .l1 { display: flex; align-items: center; gap: 6px; }
.gmwin .gmname { font: 700 15px/1.2 ui-monospace, Menlo, Consolas, monospace; color: var(--gold); direction: ltr; unicode-bidi: isolate; }
.gmwin .gmrow .sum { display: block; margin-top: 3px; font: 400 13px/1.3 var(--font-body); color: var(--parch); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gmwin .gmbang { display: inline-grid; place-items: center; width: 15px; height: 15px; border-radius: 50%; font: 800 11px/1 var(--font-body); color: #fff; background: #d8433a; }
.gmwin .gmtags { margin-inline-start: auto; display: flex; gap: 5px; }
.gmwin .gmtag { padding: 2px 7px; border-radius: 6px; font: 600 10.5px/1.3 var(--font-body); color: var(--parch-2); background: rgba(255,255,255,.07); }
.gmwin .gmtag.r-gm, .gmwin .gmtag.r-admin, .gmwin .gmtag.r-owner { color: #06302b; background: #46d0bd; }
.gmwin .gmtag.r-admin { background: #e0b04a; color: #2a1406; }
.gmwin .gmtag.r-owner { background: #c06a5a; color: #fff; }
.gmwin .gmtag.r-player { background: rgba(255,255,255,.08); color: var(--parch-2); }
.gmwin .gmpager { display: flex; align-items: center; justify-content: center; gap: 12px; padding-top: 8px; font: 400 11px/1 var(--font-num); color: var(--parch-2); }
.gmwin .gmbtn { display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-height: 28px; min-width: 28px; padding: 0 10px; border: 0; border-radius: 7px;
  font: 600 12.5px/1 var(--font-body); color: var(--parch-hi); background: rgba(255,255,255,.07); box-shadow: inset 0 0 0 1px rgba(226,173,72,.35); cursor: var(--cur-hand, pointer); }
.gmwin .gmbtn:hover { background: rgba(255,255,255,.13); }
.gmwin .gmbtn:disabled { opacity: .4; cursor: default; }
.gmwin .gmbtn.go { color: #2a1406; background: linear-gradient(#f2c45a, #c98d2a); box-shadow: inset 0 0 0 1px #ffe39a; }
.gmwin .gmdet { flex: 1; min-height: 0; overflow: auto; font: 400 14px/1.4 var(--font-body); color: var(--parch); }
.gmwin .gmdet h3 { display: flex; align-items: center; gap: 8px; margin: 10px 0 4px; }
.gmwin .gmdet .new { font: 400 12px/1 var(--font-body); color: var(--parch-2); }
.gmwin .gmdet h4 { margin: 14px 0 6px; font: 700 11px/1 var(--font-body); letter-spacing: .08em; text-transform: uppercase; color: var(--parch-2); }
.gmwin .gmwarn { margin: 10px 0 2px; padding: 8px 10px; border-radius: 8px; font-size: 13px; color: #ffe6e0; background: rgba(150,30,24,.45); box-shadow: inset 0 0 0 1px rgba(255,120,100,.45); }
.gmwin .gmwhy { margin: 10px 0 2px; padding: 8px 10px; border-radius: 8px; font-size: 13px; color: var(--parch); background: rgba(255,255,255,.06); box-shadow: inset 0 0 0 1px rgba(226,173,72,.25); }
.gmwin .gmcode { display: flex; align-items: center; gap: 8px; margin: 5px 0; padding: 7px 8px 7px 10px; border-radius: 8px; background: rgba(0,0,0,.32); box-shadow: inset 0 0 0 1px rgba(226,173,72,.16); }
.gmwin .gmcode code { flex: 1; min-width: 0; font: 400 13.5px/1.3 ui-monospace, Menlo, Consolas, monospace; color: var(--parch-hi); direction: ltr; text-align: left; unicode-bidi: isolate; overflow-wrap: anywhere; }
.gmwin .gmfacts { display: grid; grid-template-columns: auto 1fr; gap: 3px 14px; margin-top: 14px; font-size: 13.5px; }
.gmwin .gmfacts dt { color: var(--parch-2); }
.gmwin .gmfacts dd { margin: 0; }
.gmwin .gmok { color: #7be08a; font-weight: 700; }
.gmwin .gmempty { padding: 24px 8px; text-align: center; color: var(--parch-2); font-size: 13.5px; }
.gmwin .gmempty.bad { color: #ffcf9a; }
.gmconfirm { position: fixed; inset: 0; z-index: 9000; display: grid; place-items: center; background: rgba(8,4,8,.55); }
.gmconfirm .box { width: min(420px, calc(100vw - 32px)); padding: 16px 18px 14px; border-radius: 14px; color: var(--parch); background: var(--gw-plate); box-shadow: var(--gw-frame), 0 16px 40px rgba(0,0,0,.6); font: 400 14px/1.4 var(--font-body); }
.gmconfirm h2 { margin: 0 0 8px; font: 700 18px/1.1 var(--font-title); color: var(--gold); }
.gmconfirm code { display: block; margin: 6px 0; padding: 7px 9px; border-radius: 8px; font: 400 13.5px/1.3 ui-monospace, Menlo, Consolas, monospace; color: var(--parch-hi); background: rgba(0,0,0,.32); direction: ltr; text-align: left; overflow-wrap: anywhere; }
.gmconfirm dl { display: grid; grid-template-columns: auto 1fr; gap: 2px 12px; margin: 8px 0; font-size: 13px; }
.gmconfirm dt { color: var(--parch-2); } .gmconfirm dd { margin: 0; }
.gmconfirm .row { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
.gmconfirm .gmbtn { min-height: 32px; padding: 0 14px; border: 0; border-radius: 8px; font: 600 13px/1 var(--font-body); color: var(--parch-hi); background: rgba(255,255,255,.08); box-shadow: inset 0 0 0 1px rgba(226,173,72,.35); cursor: var(--cur-hand, pointer); }
.gmconfirm .gmbtn.danger { color: #fff; background: #a5302a; box-shadow: inset 0 0 0 1px #ff8a7a; }
.gmconfirm .gmwarn { margin: 8px 0; padding: 8px 10px; border-radius: 8px; font-size: 13px; color: #ffe6e0; background: rgba(150,30,24,.45); box-shadow: inset 0 0 0 1px rgba(255,120,100,.45); }
.gmconfirm small { color: var(--parch-2); }
#gmtimer { position: fixed; top: 64px; left: 50%; transform: translateX(-50%); z-index: 55; padding: 6px 14px; border-radius: 10px; pointer-events: none;
  font: 700 18px/1 var(--font-num); color: var(--gold); background: rgba(20,10,16,.78); box-shadow: inset 0 0 0 1px rgba(226,173,72,.5); text-shadow: 0 2px 0 #000; }
#gmtimer small { display: block; margin-top: 3px; font: 400 11px/1.1 var(--font-body); color: var(--parch); text-align: center; }
#rt-chat .rt-l.gmnotice .rt-x, #rt-chat .rt-l.gmnotice .rt-k { color: #ffd76a; font-weight: 700; }
@media (max-width: 620px) { .gmwin .gmbody { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto 1fr; } .gmwin .gmside { border: 0; padding-bottom: 0; } .gmwin .gmcats { flex-direction: row; overflow-x: auto; } .gmwin .gmcat { flex: none; } }
`;
export function installGmStyle() {
  if (typeof document === 'undefined' || document.getElementById('gm-cmd-css')) return;
  const s = document.createElement('style'); s.id = 'gm-cmd-css'; s.textContent = CSS; document.head.appendChild(s);
}
