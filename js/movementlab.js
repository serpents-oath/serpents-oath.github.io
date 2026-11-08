// Movement Lab: a developer-only overlay for Movement V2 (docs/movement/TUNING_GUIDE.md). Only loaded when the page is opened with
// ?movementlab=1 (main.js); a normal player never gets it. It shows the stick (white), her real velocity (green) and her heading
// (amber) from above, the mode, speed against the target, frame-time percentiles, the profile's curves as editable numbers, a
// V2-vs-old switch and presets kept in this browser (localStorage `so_mvlab`). It changes nothing but the cosmetic feel numbers
// in MV.cfg and the V2 flag; speeds, skills and collision are not in reach of it.
import { MV, DEFAULTS } from './movement.js';

const KEY = 'so_mvlab';
const FIELDS = [['accel90', 'accel to 90% (ms)', 40, 400], ['brake10', 'brake to 10% (ms)', 40, 400], ['reverse90', 'reversal to 90% (ms)', 60, 500], ['turn90', 'sideways to 90% (ms)', 40, 400], ['face90', 'heading to 90% (ms)', 40, 500], ['maxTurn', 'turn cap (rad/s)', 4, 40], ['leanK', 'lean (rad per m/s2)', 0, .02], ['leanMax', 'lean cap (rad)', 0, .2]];
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* storage off */ } };

export function startLab(g) {
  if (g.movementLab || !/[?&]movementlab=1\b/.test(location.search)) return g.movementLab;
  const root = document.createElement('div');
  root.id = 'movementlab';
  root.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99999;width:250px;font:11px/1.35 monospace;color:#eee;background:rgba(10,10,16,.82);border:1px solid #556;padding:6px;border-radius:4px;user-select:none;pointer-events:auto';
  root.innerHTML = '<div style="display:flex;justify-content:space-between"><b>Movement Lab</b><label><input type="checkbox" data-a="on"> V2</label></div>'
    + '<canvas width="240" height="110" style="display:block;background:#161620;margin:4px 0"></canvas><div data-a="txt" style="white-space:pre"></div>'
    + '<select data-a="prof"><option>ground</option><option>sprint</option><option>combat</option></select><div data-a="fields"></div>'
    + '<div style="margin-top:4px"><button data-a="save">Save preset</button> <button data-a="restore">Restore</button> <button data-a="reset">Defaults</button></div>';
  document.body.appendChild(root);
  const $ = (a) => root.querySelector(`[data-a=${a}]`), cv = root.querySelector('canvas'), cx = cv.getContext('2d');
  const on = $('on'), prof = $('prof'), fields = $('fields'), txt = $('txt');
  on.checked = MV.on; on.onchange = () => MV.setOn(on.checked);
  const build = () => {
    fields.innerHTML = '';
    for (const [k, label, lo, hi] of FIELDS) {
      const row = document.createElement('div'), inp = document.createElement('input'), val = document.createElement('span');
      inp.type = 'range'; inp.min = lo; inp.max = hi; inp.step = hi <= .2 ? .001 : hi <= 40 ? .5 : 5; inp.value = MV.cfg[prof.value][k]; inp.style.cssText = 'width:100px;vertical-align:middle';
      val.textContent = ' ' + inp.value + ' ' + label;
      inp.oninput = () => { MV.cfg[prof.value][k] = +inp.value; val.textContent = ' ' + inp.value + ' ' + label; };
      row.append(inp, val); fields.appendChild(row);
    }
  };
  prof.onchange = build; build();
  $('save').onclick = () => save({ cfg: MV.cfg, on: MV.on });
  $('restore').onclick = () => { const s = load(); if (s) { MV.cfg = s.cfg; MV.on = !!s.on; on.checked = MV.on; build(); } };
  $('reset').onclick = () => { MV.reset(); build(); };
  const ft = []; let last = performance.now(), px = 0, pz = 0, vx = 0, vz = 0, tick = 0;
  const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };
  const arrow = (x0, y0, dx, dy, col, sc) => { cx.strokeStyle = col; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(x0, y0); cx.lineTo(x0 + dx * sc, y0 + dy * sc); cx.stroke(); cx.beginPath(); cx.arc(x0 + dx * sc, y0 + dy * sc, 2.5, 0, 7); cx.fillStyle = col; cx.fill(); };
  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = now - last; last = now; ft.push(dt); if (ft.length > 300) ft.shift();
    const p = g.player; if (!p || (++tick & 1)) return;
    const d = Math.max(dt, 1) / 1000; vx += ((p.pos.x - px) / d - vx) * .5; vz += ((p.pos.z - pz) / d - vz) * .5; px = p.pos.x; pz = p.pos.z;
    const m = g.worldMove ? g.worldMove() : { x: 0, y: 0 }, sp = Math.hypot(vx, vz);
    cx.clearRect(0, 0, 240, 110); cx.strokeStyle = '#334'; cx.strokeRect(.5, .5, 239, 109);
    arrow(120, 55, m.x, m.y, '#fff', 40); arrow(120, 55, vx, vz, '#5f5', 6); arrow(120, 55, Math.sin(p.facing), Math.cos(p.facing), '#fb3', 30);
    const T = MV.tele;
    txt.textContent = `mode ${MV.on ? T.mode : 'old'}  speed ${sp.toFixed(2)} / ${(MV.on ? T.target : Math.hypot(m.x, m.y)).toFixed(2)} m/s\nframe ms p50 ${pct(ft, .5).toFixed(1)}  p95 ${pct(ft, .95).toFixed(1)}  p99 ${pct(ft, .99).toFixed(1)}\nwhite stick  green velocity  amber heading`;
  };
  requestAnimationFrame(frame);
  g.movementLab = { root, DEFAULTS };
  return g.movementLab;
}
