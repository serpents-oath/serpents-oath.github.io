// Roy 06.12 (CAMPAIGN ONLY, DIVINE PATHS: the skill-pick cards): "Design the cards more like cards from ancient Greece (the two references).
// Animated: the cards first appear FACE DOWN, with a back that suits the game, then they FLIP, and only then do you choose. A very small
// running light round the card's edge. You choose one: more light surrounds the chosen card, and the confirm is INSIDE the card at its
// bottom. Give me 3 options, I will choose one. An ULTIMATE must look different: brighter (like the second reference)."
// Three complete looks for draft.js showDraft, each with its own front, back and ultimate:
//   a  BRONZE: hammered bronze frame on dark basalt, meander bands, an arched niche for the icon between laurel branches, a hoplite
//      helmet crest, hexagonal plaques (the first reference); the back: a bronze aspis with a serpent device in a laurel wreath.
//   b  MARBLE: black veined marble in a double gold frame, gold meanders down the sides, a gold-ringed octagon for the icon under a crown
//      of moons, gold lettering, a temple at the foot (the second reference); the back: a gold temple in a sunburst. Its ultimate turns
//      to white marble and bright gold.
//   c  VASE: an Attic vase painting: red-figure front (terracotta drawing on black glaze: egg-and-dart band, a meander-framed panel for
//      the icon, the foot's rays), black-figure back (terracotta ground, a black tondo with a terracotta ouroboros).
// Pick a look with ?cardstyle=a|b|c; CARD_STYLE is the default (Roy's final choice is this one line). Everything is CSS and SVG made
// here (no image files: the release ships none); the skill icons come from icons.js. Per-frame motion is only transform / opacity
// (the deal, the flip, the light's turn, the halo's breath), and it all goes when the window closes (draft.js removes the element).
export const CARD_STYLE = 'a';
export const cardStyle = () => { const m = /[?&]cardstyle=([abc])\b/i.exec(location.search); return m ? m[1].toLowerCase() : CARD_STYLE; };

const uri = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, ' '))}")`;
const SVG = (w, h, body, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" ${extra}>${body}</svg>`;
// a laurel branch growing up (stem from the bottom right to the top left), leaves in pairs along it
function laurel(c, n = 8, stroke = c) {
  const P = (t) => { const u = 1 - t; return [u * u * 34 + 2 * u * t * 0 + t * t * 18, u * u * 114 + 2 * u * t * 62 + t * t * 6]; };
  let s = `<path d="M34 114Q0 62 18 6" fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round"/>`;
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 1), [x, y] = P(t), [x2, y2] = P(t + .01), a = Math.atan2(y2 - y, x2 - x) * 180 / Math.PI;
    for (const k of [-1, 1]) s += `<path d="M0 0Q6 -4.6 14 0Q6 4.6 0 0Z" fill="${c}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(a + k * 34).toFixed(1)})"/>`;
  }
  const [x, y] = P(1); s += `<path d="M0 0Q6 -4.6 14 0Q6 4.6 0 0Z" fill="${c}" transform="translate(${x} ${y}) rotate(-80)"/>`;
  return SVG(40, 118, s);
}
// the Greek key: one turn per 12 units (stroke colour c), for repeat-x bands; vertical for repeat-y
const meander = (c, w = 1.7) => SVG(12, 12, `<path d="M0 10.6H12M10.6 10.6V1.4H2.4V7.6H7.6V4.4" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="square"/>`, 'width="12" height="12"');
const meanderV = (c, w = 1.7) => SVG(12, 12, `<path d="M10.6 0V12M10.6 10.6H1.4V2.4H7.6V7.6H4.4" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="square"/>`, 'width="12" height="12"');
// egg-and-dart (ovolo) and the vase foot's rays
const ovolo = (c) => SVG(16, 12, `<path d="M8 1.5C11.5 1.5 13 5 13 7.5S11 11 8 11 3 10 3 7.5 4.5 1.5 8 1.5Z" fill="none" stroke="${c}" stroke-width="1.4"/><path d="M8 4C9.7 4 10.4 6 10.4 7.4S9.5 9.4 8 9.4 5.6 8.8 5.6 7.4 6.3 4 8 4Z" fill="${c}"/><path d="M0 1V11" stroke="${c}" stroke-width="1.2"/><path d="M0 0H16" stroke="${c}" stroke-width="2"/>`, 'width="16" height="12"');
const wave = (c) => SVG(24, 14, `<path d="M0 12C0 6 4 2 9 2S17 6 15 9 10 10 10 8 12 6 13 7M12 12H24" fill="none" stroke="${c}" stroke-width="2.2"/><path d="M0 12.5H24" stroke="${c}" stroke-width="2.2"/>`, 'width="24" height="14"');
const rays = (c) => SVG(14, 16, `<path d="M0 16L7 1 14 16Z" fill="${c}"/>`, 'width="14" height="16"');
// emblems
const amphora = (c) => SVG(40, 52, `<path fill="${c}" d="M14 2h12v3h-2v4c0 2 10 5 10 18 0 11-7 16-9 18v3h2v2H13v-2h2v-3c-2-2-9-7-9-18 0-13 10-16 10-18V5h-2z"/><path d="M15 9c-7-1-10 4-8 11M25 9c7-1 10 4 8 11" fill="none" stroke="${c}" stroke-width="2.2"/><path d="M9 24h22M8 30h24" stroke="rgba(0,0,0,.45)" stroke-width="1.6"/>`);
const helmet = (c, d) => SVG(48, 44, `<path d="M8 15C12 3 36 3 40 15" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/><path fill="${c}" d="M24 9C35 9 41 17 40 28L40 42 31 42 31 32C31 28 28 27 26 29L26 37 22 37 22 29C20 27 17 28 17 32L17 42 8 42 8 28C7 17 13 9 24 9Z"/><path d="M13 24H35" stroke="${d}" stroke-width="2.2"/><path d="M17 28C17 24 22 23 22 27M31 28C31 24 26 23 26 27" fill="none" stroke="${d}" stroke-width="2"/>`);
const temple = (c) => SVG(44, 36, `<path fill="${c}" d="M2 12L22 2 42 12ZM3 13H41V16H3ZM5 31H39V33H5ZM2 33H42V36H2Z"/><path fill="${c}" d="M7 17h4v13H7zM15 17h4v13h-4zM25 17h4v13h-4zM33 17h4v13h-4z"/>`);
const sun = (c) => SVG(60, 60, `${Array.from({ length: 16 }, (_, i) => `<path d="M30 30L28.6 2H31.4Z" fill="${c}" transform="rotate(${i * 22.5} 30 30)" opacity="${i % 2 ? .55 : 1}"/>`).join('')}<circle cx="30" cy="30" r="9" fill="${c}"/>`);
// a crown of moons over the medallion (the second reference)
const moons = (c) => SVG(120, 26, `<circle cx="60" cy="8" r="6" fill="${c}"/>${[[40, 12], [80, 12], [22, 19], [98, 19]].map(([x, y], i) => `<path d="M${x - 4} ${y}a4.5 4.5 0 1 0 9 0a3.2 3.2 0 1 1 -9 0Z" fill="${c}" transform="rotate(${i % 2 ? 30 : -30} ${x} ${y})"/>`).join('')}${[[50, 9], [70, 9], [31, 15], [89, 15], [13, 24], [107, 24]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8" fill="${c}"/>`).join('')}`);
// a serpent coiled as an S (the shield device of the backs) and the ouroboros
const serpent = (c, eye) => `<path d="M58 92C30 96 24 74 40 66S78 54 70 36 44 24 40 30" fill="none" stroke="${c}" stroke-width="9" stroke-linecap="round"/><path d="M58 92C68 91 74 88 78 82" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/><path d="M78 82l5-7" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="38" cy="27" rx="9" ry="6.5" fill="${c}" transform="rotate(-25 38 27)"/><circle cx="35" cy="25" r="1.6" fill="${eye}"/><path d="M30 31l-7 3m7-3l-6-1" stroke="${c}" stroke-width="1.3"/>`;
const ouroboros = (c, eye) => `<path d="M50 14A36 36 0 1 1 22 27" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round"/><path d="M22 27A36 36 0 0 1 31 19" fill="none" stroke="${c}" stroke-width="3.4" stroke-linecap="round"/><ellipse cx="53" cy="14" rx="9" ry="6" fill="${c}"/><circle cx="56" cy="12.5" r="1.5" fill="${eye}"/>${Array.from({ length: 9 }, (_, i) => { const a = (i * 32 + 70) * Math.PI / 180; return `<circle cx="${(50 + 36 * Math.cos(a)).toFixed(1)}" cy="${(50 + 36 * Math.sin(a)).toFixed(1)}" r="1.3" fill="${eye}"/>`; }).join('')}`;
// a few veins of marble (seeded, so every card is the same slab)
function veins(c, a) {
  let seed = 11; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let s = '';
  const vein = (w, op) => {
    let x = -20 + r() * 200, y = -10 + r() * 120, d = `M${x.toFixed(0)} ${y.toFixed(0)}`;
    const sx = 18 + r() * 22, sy = 14 + r() * 26;
    while (x < 330 && y < 440) { x += sx * (.4 + r()); y += sy * (.4 + r()); d += `L${x.toFixed(0)} ${y.toFixed(0)}`; }
    s += `<path d="${d}" fill="none" stroke="${c}" stroke-opacity="${op.toFixed(3)}" stroke-width="${w}" stroke-linejoin="round"/>`;
  };
  for (let k = 0; k < 3; k++) vein(7 + r() * 6, a * .18);
  for (let k = 0; k < 6; k++) vein((.5 + r() * .9).toFixed(1), a * (.35 + r() * .5));
  return SVG(300, 420, s, 'preserveAspectRatio="none"');
}
const noise = (rgb, a) => SVG(160, 160, `<filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 ${rgb[0]} 0 0 0 0 ${rgb[1]} 0 0 0 0 ${rgb[2]} ${a} 0 0 0 ${-a * .42}"/></filter><rect width="160" height="160" filter="url(#n)"/>`, 'width="160" height="160"');

// ------------------------------------------------------------------ the markup (draft.js fills the content between)
export const ultOf = (s) => s.role === 'ULTIMATE';
export const backHtml = () => `<div class="dpback" aria-hidden="true"><span class="dpbf"><span class="bk-top"></span><span class="bk-emb"><span class="bk-ring"></span><span class="bk-dev"></span></span><span class="bk-bot"></span></span></div>`;
export const crestHtml = () => '<span class="dpcrest" aria-hidden="true"></span>';
export const windowOpen = () => '<span class="dpwd"><span class="dpray" aria-hidden="true"></span><span class="dplau l" aria-hidden="true"></span><span class="dplau r" aria-hidden="true"></span>';
export const baseHtml = () => '<span class="dpbase" aria-hidden="true"><span class="dpbo"></span></span>';

// ------------------------------------------------------------------ the styles
// shared: the slot (deal, flip, halo), the light round the edge, the in-card confirm, the dimming of the others
const SHARED = `
#dpdraft{position:fixed;inset:0;z-index:90;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:12px;overflow:auto;direction:ltr;pointer-events:auto;font-family:var(--font-body);
  background:rgba(16,8,20,.4);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);animation:dpfade .3s ease-out both}
body:has(#dpdraft) #toast{top:auto;bottom:6%}/* (Roy 06.12: a toast never covers the draft's title: it drops under the cards) */
#dpdraft .dphead{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center}
#dpdraft h2{margin:0;font:var(--gw-title);font-size:28px;color:var(--gw-title-c);letter-spacing:.05em;text-shadow:var(--outline),0 3px 0 #000}
html[lang="he"] #dpdraft h2{font-size:30px;letter-spacing:0}
#dpdraft .dpsub{margin:0;font:600 15px/1.2 var(--font-body);color:var(--gw-text-hi);text-shadow:var(--outline)}
#dpdraft:focus{outline:none}
#dpdraft .dprow{display:flex;gap:30px;align-items:stretch;justify-content:center;padding:14px 6px 6px}
.dpslot{--cw:min(366px,29.5vw);position:relative;flex:none;width:var(--cw);perspective:1700px;animation:dpdeal .46s cubic-bezier(.2,.85,.25,1) calc(var(--i) * 110ms) both}
.dpslot.up{animation:none;transition:transform .22s cubic-bezier(.2,.8,.3,1)}
.dpslot.up:hover{transform:translateY(-4px)}
.dpslot.on{transform:translateY(-10px)}
.dpslot::before{content:"";position:absolute;inset:-6px;border-radius:calc(var(--rad) + 6px);pointer-events:none;opacity:0;transition:opacity .35s;box-shadow:0 0 26px 8px var(--halo),0 0 70px 18px var(--halo2)}
.dpslot.on::before{opacity:1;animation:dpbreath 2.4s ease-in-out .35s infinite alternate}
.dpslot.ult.up::before{opacity:.55}
.dpslot.ult.on::before{opacity:1}
.dpflip{position:relative;height:100%;transform-style:preserve-3d;animation:dpflip .56s cubic-bezier(.3,.05,.25,1) var(--fd) both}
.dpslot.up .dpflip{animation:none;transform:none}
.dpback{position:absolute;inset:0;border-radius:var(--rad);-webkit-backface-visibility:hidden;backface-visibility:hidden;transform:rotateY(180deg);overflow:hidden}
.dpslot.up .dpback{display:none}
.dpcard{position:relative;display:block;width:100%;height:100%;min-height:min(700px,calc(100vh - 150px));padding:3px;border:0;border-radius:var(--rad);font:inherit;color:var(--ink);text-align:center;
  background:var(--rim);cursor:var(--cur-hand,pointer);-webkit-backface-visibility:hidden;backface-visibility:hidden;box-shadow:0 14px 34px rgba(0,0,0,.55),0 3px 8px rgba(0,0,0,.5)}
.dpslot:not(.up) .dpcard{cursor:default}
.dpcard:focus{outline:none}
.dpcard:focus-visible{outline:2px solid var(--run);outline-offset:4px}
/* the light round the edge: a turning comet clipped to the 3 px rim (transform only) */
.dprun{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none}
.dprun::before{content:"";position:absolute;left:calc(50% - 420px);top:calc(50% - 420px);width:840px;height:840px;opacity:0;
  background:conic-gradient(from 0deg,transparent 0 62%,var(--run2) 76%,var(--run) 85%,#fff 86.5%,var(--run) 88%,transparent 92% 100%)}
.dpslot.up .dprun::before{opacity:1;animation:dpspin 6.5s linear infinite}
.dpslot.ult .dprun::before{background:repeating-conic-gradient(from 0deg,transparent 0 30%,var(--run2) 38%,var(--run) 43%,#fff 44%,var(--run) 45%,transparent 47% 50%)}
.dpslot.ult.up .dprun::before{animation-duration:5s}
.dpslot.on .dpcard{background:var(--rim-on)}
.dpface{position:relative;display:flex;flex-direction:column;align-items:center;gap:9px;height:100%;padding:16px 18px 0;border-radius:calc(var(--rad) - 3px);overflow:hidden}
.dpface::after{content:"";position:absolute;inset:0;border-radius:inherit;background:rgba(8,4,8,.42);opacity:0;transition:opacity .3s;pointer-events:none;z-index:5}
#dpdraft.has-on .dpslot:not(.on) .dpface::after{opacity:1}
.dpslot.on::after{content:"✔";position:absolute;z-index:6;top:-12px;right:-12px;width:30px;height:30px;display:grid;place-items:center;border-radius:50%;font:700 15px/1 var(--font-body);color:var(--seal-ink);background:var(--seal);box-shadow:0 0 0 2px var(--seal-ring),0 2px 6px rgba(0,0,0,.6);animation:dppop .3s cubic-bezier(.2,1.4,.4,1) both}
/* the icon's window and what stands round it */
.dpwd{position:relative;flex:none;display:grid;place-items:center;margin-top:4px}
.dpic{position:relative;z-index:1;display:block;overflow:hidden}
.dpic img{display:block;width:100%;height:100%;transform:scale(1.1)}/* (the icon's own square frame falls outside the window, its corner badge stays) */
.dplau{position:absolute;z-index:2;bottom:-10px;width:44px;height:128px;background:no-repeat center/contain;pointer-events:none}
.dplau.l{left:-38px}.dplau.r{right:-38px;transform:scaleX(-1)}
.dpray{position:absolute;z-index:0;left:50%;top:50%;width:300px;height:300px;margin:-150px 0 0 -150px;border-radius:50%;display:none;pointer-events:none;
  background:repeating-conic-gradient(from 0deg,var(--ray) 0 4deg,transparent 4deg 15deg);-webkit-mask:radial-gradient(closest-side,#000 30%,transparent 100%);mask:radial-gradient(closest-side,#000 30%,transparent 100%)}
.dpslot.ult .dpray{display:block}
.dpslot.ult.up .dpray{animation:dpspin 60s linear infinite}
.dpn{position:relative;z-index:1;font:700 23px/1.12 var(--font-title);color:var(--ink-hi)}
html[lang="he"] .dpn{font-size:24px}
.dptags{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}
.dptag{position:relative;display:inline-flex;gap:5px;align-items:center;font:600 12.5px/1 var(--font-body)}
.dpg{font-weight:700}
.dprule{position:relative;align-self:stretch;flex:none;height:9px;margin:0 6px}
.dpsec{display:flex;flex-direction:column;align-items:center;gap:4px;padding:0 4px}
.dpsec h4{margin:0;font:700 11px/1 var(--font-body);letter-spacing:.12em;text-transform:uppercase;color:var(--head)}
html[lang="he"] .dpsec h4{font-size:12.5px;letter-spacing:0}
.dpcard p{margin:0;font-size:13.5px;line-height:1.45;color:var(--ink);text-align:center}
.dpst{margin-top:auto;max-width:270px;display:flex;flex-wrap:wrap;justify-content:center;gap:6px}
.dpst>span{display:inline-flex;flex-direction:column;align-items:center;gap:3px;width:80px;padding:6px 6px;font-size:11px;color:var(--ink-3)}
.dpst b{font:700 14px/1 var(--font-body);color:var(--ink-hi)}
.dpft{align-self:stretch;display:flex;flex-direction:column;align-items:center;gap:3px;min-height:20px}
.dpmk{font-size:12px!important;color:var(--ink-2)!important}
.dpflag{font-size:12.5px;color:var(--ok);font-weight:700}
.dpwarn{font-size:12px!important;color:#ff8a7a!important;font-weight:700}
.dpid{font-size:10px;color:var(--ink-3);font-family:var(--font-num)}
.dpbase{position:relative;align-self:stretch;flex:none;height:62px;margin:0 -18px;display:grid;place-items:center}
.dpbo{position:absolute;inset:0;transition:opacity .25s,transform .25s}
.dpslot.on .dpbo{opacity:.18;transform:scale(.96)}
/* the confirm, inside the chosen card at its foot */
#dpdraft .go[hidden]{display:none}
.dpslot>.go{position:absolute;z-index:7;left:50%;bottom:13px;min-width:min(236px,calc(var(--cw) - 70px));height:42px;padding:0 22px;border:0;cursor:var(--cur-hand,pointer);
  font:700 16px/1 var(--font-body);letter-spacing:.02em;transform:translateX(-50%);animation:dpgo .34s cubic-bezier(.2,1.2,.4,1) both}
.dpslot>.go:focus-visible{outline:2px solid #fff;outline-offset:3px}
.dpslot>.go:active{transform:translateX(-50%) translateY(1px)}
@keyframes dpfade{from{opacity:0}}
@keyframes dpdeal{from{opacity:0;transform:translateY(80px) scale(.86) rotate(calc((var(--i) - 1) * 5deg))}}
@keyframes dpflip{from{transform:translateZ(0) rotateY(-180deg)}50%{transform:translateZ(90px) rotateY(-90deg)}to{transform:translateZ(0) rotateY(0deg)}}
@keyframes dpspin{to{transform:rotate(1turn)}}
@keyframes dpbreath{from{opacity:.7}to{opacity:1}}
@keyframes dppop{from{opacity:0;transform:scale(.4)}}
@keyframes dpgo{from{opacity:0;transform:translateX(-50%) translateY(12px) scale(.9)}}
@media (max-height:820px){.dpcard{min-height:0}.dpface{gap:6px;padding-top:12px}.dpcard p{font-size:12.5px;line-height:1.35}.dpn{font-size:20px}html[lang="he"] .dpn{font-size:21px}
  .dpbase{height:54px}.dpslot>.go{bottom:9px;height:38px}#dpdraft{gap:10px}#dpdraft .dprow{padding-top:10px}.dpcrest{display:none}}
@media (prefers-reduced-motion: reduce){#dpdraft,.dpslot,.dpflip,.dpslot>.go,.dpslot.on::after,.dpslot.on::before{animation:none!important}
  .dpslot.up .dprun::before{animation:none}.dpslot.ult.up .dpray{animation:none}.dpslot,.dpslot.up{transition:none}.dpslot.on,.dpslot.up:hover{transform:none}}
`;

// A: bronze and black-figure basalt (the first reference)
function styleA() {
  const bronze = 'linear-gradient(140deg,#5a2f14 0%,#b8743f 14%,#f0b47a 22%,#a8642f 34%,#6a3818 50%,#c07a42 66%,#f6c48e 75%,#9a5526 88%,#5e3015 100%)';
  const B = '#d38c4f', D = '#1a1213';
  return `
#dpdraft.cs-a .dpslot{--rad:20px;--rim:#3d2411;--rim-on:linear-gradient(140deg,#ffd9a0,#e39a55 50%,#ffe2b4);--run:#ffc583;--run2:rgba(255,170,90,.0);--halo:rgba(255,168,84,.55);--halo2:rgba(255,130,50,.22);
  --ink:#eadcc3;--ink-hi:#fbecd0;--ink-2:#d2bf9f;--ink-3:#b29c7c;--head:#eaa462;--ok:#9fdc7c;--seal:${bronze};--seal-ink:#2a1608;--seal-ring:#2a1608;--ray:rgba(255,206,130,.55)}
#dpdraft.cs-a .dpface,#dpdraft.cs-a .dpbf{border:9px solid transparent;
  background:${uri(noise([1, .85, .7], .5))} padding-box,radial-gradient(ellipse 90% 60% at 50% 22%,#3c3132 0,#271e20 48%,#161012 100%) padding-box,${bronze} border-box;
  box-shadow:inset 0 0 0 1px #2b1609,inset 0 0 0 2px rgba(255,214,160,.28),inset 0 0 40px rgba(0,0,0,.75)}
#dpdraft.cs-a .dpface{padding:20px 16px 0}
#dpdraft.cs-a .dpface::before{content:"";position:absolute;left:8px;right:8px;top:8px;height:14px;background:${uri(meander(B))} repeat-x center/12px 12px;opacity:.85;border-bottom:1px solid rgba(211,140,79,.6)}
.cs-a .dpcrest{position:absolute;z-index:8;left:50%;top:-24px;width:150px;height:46px;margin-left:-75px;pointer-events:none;filter:drop-shadow(0 2px 2px rgba(0,0,0,.7));background:${uri(helmet('#eaa766', '#3a1d0b'))} no-repeat center 0/42px 38px}
.cs-a .dpcrest::before,.cs-a .dpcrest::after{content:"";position:absolute;top:6px;width:22px;height:60px;background:${uri(laurel('#d88f50'))} no-repeat center/contain}
.cs-a .dpcrest::before{left:40px;transform:rotate(-58deg)}.cs-a .dpcrest::after{right:40px;transform:scaleX(-1) rotate(-58deg)}
#dpdraft.cs-a .dpwd{margin-top:12px}
.cs-a .dpic{width:120px;height:134px;border-radius:60px 60px 8px 8px;background:#0e0a0c;box-shadow:0 0 0 2px #2b1609,0 0 0 6px #b06a35,0 0 0 7px #f2b77c,0 0 0 9px #4a2711,0 0 22px 8px color-mix(in srgb,var(--el) 38%,transparent),0 6px 14px rgba(0,0,0,.8)}
.cs-a .dpic img{object-fit:cover}
.cs-a .dplau{background-image:${uri(laurel('#cf8749'))};filter:drop-shadow(0 1px 0 #2b1609) drop-shadow(0 2px 2px rgba(0,0,0,.6))}
.cs-a .dpn{margin-top:6px;padding:8px 28px 9px;min-width:78%;isolation:isolate;text-shadow:0 2px 0 #000}
.cs-a .dpn::before{content:"";position:absolute;inset:0;z-index:-1;background:${bronze};clip-path:polygon(16px 0,calc(100% - 16px) 0,100% 50%,calc(100% - 16px) 100%,16px 100%,0 50%)}
.cs-a .dpn::after{content:"";position:absolute;inset:2px;z-index:-1;background:linear-gradient(#30252a,#181213);clip-path:polygon(15px 0,calc(100% - 15px) 0,100% 50%,calc(100% - 15px) 100%,15px 100%,0 50%)}
.cs-a .dptag{isolation:isolate;padding:5px 14px;color:#f3d6ae;letter-spacing:.06em;text-transform:uppercase;clip-path:polygon(9px 0,calc(100% - 9px) 0,100% 50%,calc(100% - 9px) 100%,9px 100%,0 50%);background:${bronze}}
html[lang="he"] .cs-a .dptag{letter-spacing:0}
.cs-a .dptag::before{content:"";position:absolute;inset:1.5px;z-index:-1;background:linear-gradient(#3a2a2c,#211819);clip-path:polygon(8px 0,calc(100% - 8px) 0,100% 50%,calc(100% - 8px) 100%,8px 100%,0 50%)}
.cs-a .dptag.el{color:var(--el)}
.cs-a .dptag.el::before{background:radial-gradient(ellipse at 50% 0,color-mix(in srgb,var(--el) 30%,#2a1e20),#1b1415)}
.cs-a .dprule{background:linear-gradient(90deg,transparent,#b8743f 18%,#f0b47a 50%,#b8743f 82%,transparent) center/100% 1px no-repeat}
.cs-a .dprule::after{content:"";position:absolute;left:50%;top:50%;width:8px;height:8px;margin:-4px;background:#f0b47a;transform:rotate(45deg);box-shadow:0 0 0 2px #1b1415,0 0 0 3px #b8743f}
.cs-a .dpst>span{background:linear-gradient(#211819,#171112);clip-path:polygon(6px 0,calc(100% - 6px) 0,100% 6px,100% calc(100% - 6px),calc(100% - 6px) 100%,6px 100%,0 calc(100% - 6px),0 6px);box-shadow:inset 0 0 0 1px rgba(211,140,79,.5)}
.cs-a .dpbase{margin:0 -16px;background:${uri(meander(B))} repeat-x left 0 bottom 6px/12px 12px;border-top:1px solid rgba(211,140,79,.55)}
.cs-a .dpbase::before{content:"";position:absolute;left:0;right:0;bottom:20px;height:1px;background:rgba(211,140,79,.55)}
.cs-a .dpbo{bottom:20px;background:${uri(amphora('#d68e50'))} no-repeat center 3px/30px 38px}
.cs-a .dpbo::before,.cs-a .dpbo::after{content:"";position:absolute;top:-12px;width:16px;height:52px;background:${uri(laurel('#c98146', 6))} no-repeat center/contain}
.cs-a .dpbo::before{left:calc(50% - 50px);transform:rotate(-62deg)}.cs-a .dpbo::after{right:calc(50% - 50px);transform:scaleX(-1) rotate(-62deg)}
.cs-a .dpslot>.go{bottom:22px;isolation:isolate;color:#ffd79a;background:${bronze};clip-path:polygon(16px 0,calc(100% - 16px) 0,100% 50%,calc(100% - 16px) 100%,16px 100%,0 50%);text-shadow:0 0 10px rgba(255,170,80,.8),0 2px 0 #000;filter:drop-shadow(0 0 12px rgba(255,170,90,.75))}
.cs-a .dpslot>.go::before{content:"";position:absolute;inset:2px;z-index:-1;background:linear-gradient(#4a3020,#24160f 60%,#1a100b);clip-path:polygon(15px 0,calc(100% - 15px) 0,100% 50%,calc(100% - 15px) 100%,15px 100%,0 50%)}
.cs-a .dpslot>.go:hover::before{background:linear-gradient(#5c3c26,#2e1c12 60%,#20140d)}
/* the back: a bronze aspis with a serpent device in a laurel wreath */
#dpdraft.cs-a .dpbf{position:absolute;inset:0;border-radius:var(--rad);display:block}
.cs-a .bk-top,.cs-a .bk-bot{position:absolute;left:9px;right:9px;height:16px;background:${uri(meander(B))} repeat-x center/12px 12px;border-block:1px solid rgba(211,140,79,.6)}
.cs-a .bk-top{top:18px}.cs-a .bk-bot{bottom:18px}
#dpdraft.cs-a .dpbf::before{content:"";position:absolute;inset:44px 22px;border:1px solid rgba(211,140,79,.55);border-radius:6px;box-shadow:inset 0 0 0 4px rgba(0,0,0,.25),inset 0 0 0 5px rgba(211,140,79,.25)}
#dpdraft.cs-a .dpbf::after{content:"";position:absolute;inset:36px 14px;background:radial-gradient(circle,#e09a5c 3px,transparent 3.5px) 0 0/100% 100%;
  background:radial-gradient(circle at 8px 8px,#e09a5c 3px,transparent 3.5px) left top/16px 16px no-repeat,radial-gradient(circle at 8px 8px,#e09a5c 3px,transparent 3.5px) right top/16px 16px no-repeat,radial-gradient(circle at 8px 8px,#e09a5c 3px,transparent 3.5px) left bottom/16px 16px no-repeat,radial-gradient(circle at 8px 8px,#e09a5c 3px,transparent 3.5px) right bottom/16px 16px no-repeat}
.cs-a .bk-emb{position:absolute;left:50%;top:50%;width:236px;height:236px;margin:-118px;border-radius:50%;
  background:radial-gradient(circle,#2b2022 0 52%,transparent 52.5%),${bronze};box-shadow:0 0 0 3px #2b1609,0 0 0 5px #d38c4f,0 10px 24px rgba(0,0,0,.7),inset 0 0 0 9px rgba(0,0,0,.25)}
.cs-a .bk-ring{position:absolute;inset:-46px}
.cs-a .bk-ring::before,.cs-a .bk-ring::after{content:"";position:absolute;bottom:6px;width:62px;height:178px;background:${uri(laurel('#cf8749'))} no-repeat center/contain;filter:drop-shadow(0 2px 2px rgba(0,0,0,.6))}
.cs-a .bk-ring::before{left:-12px;transform:rotate(-8deg)}.cs-a .bk-ring::after{right:-12px;transform:scaleX(-1) rotate(-8deg)}
.cs-a .bk-dev{position:absolute;inset:44px;background:${uri(SVG(100, 110, serpent('#e09a5c', '#211819')))} no-repeat center/contain}
.cs-a .dpslot.ult .dpbf{box-shadow:inset 0 0 0 1px #2b1609,inset 0 0 30px rgba(255,220,150,.35),0 0 26px rgba(255,214,140,.55)}
/* ULTIMATE: white gold instead of bronze, a sunburst behind the niche */
#dpdraft.cs-a .dpslot.ult{--rim:#7a5a22;--rim-on:linear-gradient(140deg,#fff,#ffe08a 45%,#fff6d8);--run:#fff1b8;--halo:rgba(255,230,150,.75);--halo2:rgba(255,210,110,.35);--head:#ffd77a;--ink-hi:#fff6dc}
#dpdraft.cs-a .dpslot.ult .dpface{background:${uri(noise([1, .95, .8], .45))} padding-box,radial-gradient(ellipse 90% 55% at 50% 20%,#5a4a3a 0,#30262a 45%,#1a1416 100%) padding-box,
  linear-gradient(140deg,#8a6420,#e8c060 14%,#fff4c8 22%,#d6a840 34%,#8a6420 50%,#e2b850 66%,#fffbe0 75%,#c89830 88%,#7a5418 100%) border-box}
.cs-a .dpslot.ult .dpic{box-shadow:0 0 0 2px #3a2608,0 0 0 6px #e0b450,0 0 0 7px #fff6d0,0 0 0 9px #6a4a14,0 0 30px 12px rgba(255,226,140,.55),0 6px 14px rgba(0,0,0,.8)}
.cs-a .dpslot.ult .dptag:not(.el){color:#3a2606;font-weight:700;background:linear-gradient(#fffbe8,#f4cf6a)}
.cs-a .dpslot.ult .dptag:not(.el)::before{display:none}
.cs-a .dpslot.ult .dpn{color:#ffe9a8}
.cs-a .dpslot.ult .dpn::before{background:linear-gradient(140deg,#8a6420,#e8c060 20%,#fff4c8 35%,#d6a840 60%,#fffbe0 80%,#c89830)}
.cs-a .dpslot.ult>.go{color:#fff3c8;background:linear-gradient(140deg,#c8982e,#ffe9a0 30%,#fff 50%,#f2cd6a 75%,#c8982e);filter:drop-shadow(0 0 14px rgba(255,230,150,.95))}
`;
}

// B: black marble and gold (the second reference); the ultimate turns to white marble and bright gold
function styleB() {
  const gold = 'linear-gradient(135deg,#7a5a1c 0%,#d9b057 18%,#fff0b0 28%,#c79a3e 42%,#8a6522 55%,#e3bd62 70%,#fff5c8 80%,#b8892f 92%,#6e5018 100%)';
  const G = '#d9b25a';
  return `
#dpdraft.cs-b .dpslot{--rad:14px;--rim:#4a3a16;--rim-on:linear-gradient(135deg,#fff7d6,#f3cc6a 50%,#fff7d6);--run:#ffe7a0;--run2:rgba(255,220,130,0);--halo:rgba(255,214,120,.6);--halo2:rgba(255,200,90,.22);
  --ink:#e6e1d6;--ink-hi:#fff6dc;--ink-2:#cfc6b2;--ink-3:#a8a08c;--head:#e3bd62;--ok:#a6e08a;--seal:${gold};--seal-ink:#2a1e06;--seal-ring:#1a1408;--ray:rgba(255,236,170,.6);--mtx:#090b0e}
#dpdraft.cs-b .dpface,#dpdraft.cs-b .dpbf{border:3px solid transparent;
  background:${uri(veins('#e8e4dc', .22))} padding-box center/100% 100%,radial-gradient(ellipse 80% 50% at 50% 25%,#20252c 0,#11151a 55%,#090b0e 100%) padding-box,${gold} border-box;box-shadow:inset 0 0 30px rgba(0,0,0,.7)}
#dpdraft.cs-b .dpface{padding:22px 26px 0}
#dpdraft.cs-b .dpface::before,#dpdraft.cs-b .dpbf::before{content:"";position:absolute;inset:6px;border-radius:9px;border:1px solid rgba(217,178,90,.85);pointer-events:none;
  background:${uri(meanderV(G, 1.5))} repeat-y left 4px top 0/10px 10px,${uri(meanderV(G, 1.5))} repeat-y right 4px top 0/10px 10px;opacity:.8}
.cs-b .dpcrest{position:absolute;z-index:3;left:50%;top:6px;width:150px;height:32px;margin-left:-75px;background:${uri(moons(G))} no-repeat center/contain;filter:drop-shadow(0 0 4px rgba(255,214,120,.5))}
#dpdraft.cs-b .dpwd{margin-top:18px}
.cs-b .dpic{width:126px;height:126px;clip-path:polygon(29% 0,71% 0,100% 29%,100% 71%,71% 100%,29% 100%,0 71%,0 29%);background:${gold}}
.cs-b .dpic img{position:absolute;inset:4px;width:calc(100% - 8px);height:calc(100% - 8px);clip-path:polygon(28.5% 0,71.5% 0,100% 28.5%,100% 71.5%,71.5% 100%,28.5% 100%,0 71.5%,0 28.5%);transform:none;object-fit:cover}
.cs-b .dpic::after{content:"";position:absolute;inset:4px;clip-path:polygon(28.5% 0,71.5% 0,100% 28.5%,100% 71.5%,71.5% 100%,28.5% 100%,0 71.5%,0 28.5%);box-shadow:inset 0 0 18px color-mix(in srgb,var(--el) 55%,transparent)}
.cs-b .dpwd::before{content:"";position:absolute;inset:-14px;border-radius:50%;border:1px solid rgba(217,178,90,.7);box-shadow:0 0 0 5px rgba(9,11,14,.0),0 0 26px color-mix(in srgb,var(--el) 30%,transparent)}
.cs-b .dplau{bottom:-18px;width:40px;height:116px;background-image:${uri(laurel(G))};filter:drop-shadow(0 0 3px rgba(255,214,120,.35))}
.cs-b .dplau.l{left:-44px}.cs-b .dplau.r{right:-44px}
.cs-b .dpn{margin-top:14px;font-size:25px;background:linear-gradient(180deg,#fff6d0 10%,#f0c860 55%,#b8862c 95%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 2px 0 rgba(0,0,0,.85))}
html[lang="he"] .cs-b .dpn{font-size:26px}
.cs-b .dptags{gap:10px}
.cs-b .dptag{padding:5px 24px;color:#f3d888;letter-spacing:.2em;text-transform:uppercase;font-size:12px;border-block:1px solid rgba(217,178,90,.55);background:${uri(laurel(G, 5))} no-repeat left 4px center/9px 24px}
.cs-b .dptag::after{content:"";position:absolute;right:4px;top:0;bottom:0;width:9px;transform:scaleX(-1);background:${uri(laurel(G, 5))} no-repeat center/9px 24px}
html[lang="he"] .cs-b .dptag{letter-spacing:.02em;font-size:13px}
.cs-b .dptag.el{color:var(--el);border-color:color-mix(in srgb,var(--el) 60%,transparent)}
.cs-b .dprule{background:linear-gradient(90deg,transparent,${G} 20%,#fff0b0 50%,${G} 80%,transparent) center/100% 1px no-repeat}
.cs-b .dprule::before,.cs-b .dprule::after{content:"";position:absolute;top:50%;width:6px;height:6px;margin-top:-3px;background:${G};transform:rotate(45deg)}
.cs-b .dprule::before{left:20%}.cs-b .dprule::after{right:20%}
.cs-b .dpsec h4{font-size:10.5px;letter-spacing:.3em}
.cs-b .dpsec h4::before,.cs-b .dpsec h4::after{content:"✦";margin:0 .6em;font-size:9px;letter-spacing:0;color:#fff0b0}
.cs-b .dpst{gap:0;max-width:none;align-self:stretch;margin-inline:-4px;padding:7px 0;border-block:1px solid rgba(217,178,90,.45)}
.cs-b .dpst>span{width:auto;flex:1 1 30%;min-width:30%;padding:4px 2px}
.cs-b .dpst>span:not(:nth-child(3n+1)){box-shadow:inset 1px 0 0 rgba(217,178,90,.35)}
.cs-b .dpst b{color:#f6d77e}
.cs-b .dpbase{margin:0 -26px}
.cs-b .dpbo{background:${uri(temple(G))} no-repeat center 8px/42px 34px,radial-gradient(ellipse 70px 40px at 50% 75%,rgba(255,214,120,.35),transparent 70%)}
.cs-b .dpbo::before,.cs-b .dpbo::after{content:"";position:absolute;top:16px;width:100px;height:1px;background:linear-gradient(90deg,transparent,${G})}
.cs-b .dpbo::before{right:calc(50% + 34px)}.cs-b .dpbo::after{left:calc(50% + 34px);transform:scaleX(-1)}
.cs-b .dpslot>.go{color:#241a06;border-radius:7px;background:${gold};box-shadow:inset 0 0 0 1px rgba(255,255,255,.55),inset 0 0 0 3px rgba(122,90,28,.5),0 0 18px rgba(255,214,120,.6),0 4px 10px rgba(0,0,0,.6);text-shadow:0 1px 0 rgba(255,250,220,.7);letter-spacing:.06em}
/* the back: a gold temple in a sunburst, under the crown of moons */
#dpdraft.cs-b .dpbf{position:absolute;inset:0;border-radius:var(--rad);display:block}
.cs-b .bk-top{position:absolute;left:50%;top:40px;width:190px;height:42px;margin-left:-95px;background:${uri(moons(G))} no-repeat center/contain}
.cs-b .bk-bot{position:absolute;left:24px;right:24px;bottom:40px;height:1px;background:linear-gradient(90deg,transparent,${G},transparent)}
.cs-b .bk-bot::before{content:"";position:absolute;left:50%;top:-5px;width:10px;height:10px;margin-left:-5px;background:${G};transform:rotate(45deg)}
.cs-b .bk-emb{position:absolute;left:50%;top:50%;width:230px;height:230px;margin:-115px;border-radius:50%;background:radial-gradient(circle,rgba(255,226,140,.22),transparent 70%)}
.cs-b .bk-ring{position:absolute;inset:0;border-radius:50%;background:repeating-conic-gradient(from 0deg,rgba(255,226,150,.55) 0 2deg,transparent 2deg 10deg);-webkit-mask:radial-gradient(closest-side,transparent 40%,#000 46%,transparent 100%);mask:radial-gradient(closest-side,transparent 40%,#000 46%,transparent 100%)}
.cs-b .bk-dev{position:absolute;inset:58px;border-radius:50%;border:2px solid ${G};box-shadow:0 0 0 5px rgba(9,11,14,.9),0 0 0 6px rgba(217,178,90,.7),0 0 24px rgba(255,214,120,.4);background:${uri(temple('#f3d27a'))} no-repeat center 44%/66px 54px,radial-gradient(circle,#1c2128,#0b0d10)}
.cs-b .bk-emb::before,.cs-b .bk-emb::after{content:"";position:absolute;bottom:-30px;width:56px;height:160px;background:${uri(laurel(G, 9))} no-repeat center/contain;filter:drop-shadow(0 0 4px rgba(255,214,120,.35))}
.cs-b .bk-emb::before{left:-26px;transform:rotate(-14deg)}.cs-b .bk-emb::after{right:-26px;transform:scaleX(-1) rotate(-14deg)}
#dpdraft.cs-b .dpbf::after{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle,#ffe7a0 1.2px,transparent 1.8px) 30px 120px/86px 132px,radial-gradient(circle,rgba(255,231,160,.6) 1px,transparent 1.6px) 70px 60px/110px 96px;
  -webkit-mask:radial-gradient(ellipse 60% 45% at 50% 50%,transparent 60%,#000 75%);mask:radial-gradient(ellipse 60% 45% at 50% 50%,transparent 60%,#000 75%);opacity:.7}
.cs-b .dpslot.ult .dpbf{box-shadow:inset 0 0 40px rgba(255,236,180,.35),0 0 30px rgba(255,226,150,.6)}
/* ULTIMATE: white marble, bright gold, dark lettering */
#dpdraft.cs-b .dpslot.ult{--rim:#a5842e;--rim-on:linear-gradient(135deg,#fff,#ffe9a0 50%,#fff);--run:#fff6c8;--halo:rgba(255,236,170,.8);--halo2:rgba(255,220,130,.38);
  --ink:#3a3020;--ink-hi:#2a1f0c;--ink-2:#5a4a2c;--ink-3:#7a6846;--head:#9a6e12;--ok:#2f7a20;--ray:rgba(255,206,90,.55)}
#dpdraft.cs-b .dpslot.ult .dpface{background:${uri(veins('#8a8070', .3))} padding-box center/100% 100%,radial-gradient(ellipse 80% 50% at 50% 22%,#fffdf6 0,#f1ebdd 55%,#ddd3bf 100%) padding-box,${gold} border-box;box-shadow:inset 0 0 30px rgba(160,120,40,.35)}
.cs-b .dpslot.ult .dpn{background:linear-gradient(180deg,#d9a636 0%,#8a5e0e 60%,#5a3a06 100%);-webkit-background-clip:text;background-clip:text;filter:drop-shadow(0 1px 0 rgba(255,255,255,.9))}
.cs-b .dpslot.ult .dptag{color:#7a5208}
.cs-b .dpslot.ult .dptag:not(.el){color:#fffbe8;background-color:#c8962e;background-image:linear-gradient(90deg,#b8862a,#f2cd6a 50%,#b8862a);text-shadow:0 1px 0 rgba(90,60,0,.6);border-color:transparent}
.cs-b .dpslot.ult .dptag.el{filter:brightness(.62) saturate(1.4)}
.cs-b .dpslot.ult .dpst b{color:#6a4a0a}
.cs-b .dpslot.ult .dpwarn{color:#b02a1a!important}
.cs-b .dpslot.ult .dpwd::before{border-color:#c8962e;box-shadow:0 0 30px rgba(255,200,90,.6)}
.cs-b .dpslot.ult .dpsec h4::before,.cs-b .dpslot.ult .dpsec h4::after{color:#c8962e}
.cs-b .dpslot.ult .dpcrest{filter:drop-shadow(0 1px 0 rgba(90,60,0,.5))}
.cs-b .dpslot.ult .dpface::after{background:rgba(30,20,10,.32)}
`;
}

// C: an Attic vase: red-figure front (terracotta drawing on black glaze), black-figure back
function styleC() {
  const T = '#d4784a', T2 = '#e89a66', K = '#140d0a';
  return `
#dpdraft.cs-c .dpslot{--rad:10px;--rim:#2a140b;--rim-on:linear-gradient(180deg,#ffd0a8,#f08a50 50%,#ffd0a8);--run:#ffb27a;--run2:rgba(255,140,80,0);--halo:rgba(255,140,80,.55);--halo2:rgba(230,100,50,.22);
  --ink:#f0dcc6;--ink-hi:#ffe9d2;--ink-2:#dcc0a2;--ink-3:#b89878;--head:${T2};--ok:#b8e08a;--seal:${T};--seal-ink:${K};--seal-ring:${K};--ray:rgba(255,190,120,.5);--tc:${T};--tc2:${T2}}
#dpdraft.cs-c .dpface,#dpdraft.cs-c .dpbf{border:8px solid var(--tc);background:linear-gradient(100deg,transparent 30%,rgba(255,235,210,.06) 42%,transparent 54%),radial-gradient(ellipse 90% 60% at 50% 30%,#2a1d18 0,#1a110e 55%,#0f0907 100%);
  box-shadow:inset 0 0 0 2px ${K},inset 0 0 0 4px var(--tc),inset 0 0 0 5px ${K},inset 0 0 36px rgba(0,0,0,.8)}
#dpdraft.cs-c .dpface{padding:34px 18px 0}
#dpdraft.cs-c .dpface::before{content:"";position:absolute;left:5px;right:5px;top:5px;height:16px;background:${uri(ovolo(T))} repeat-x left 0 top 2px/16px 12px;border-bottom:2px solid var(--tc)}
.cs-c .dpcrest{display:none}
#dpdraft.cs-c .dpwd{margin-top:4px;padding:9px;background:${uri(meander(T, 1.8))} repeat 0 0/12px 12px;box-shadow:0 0 0 2px var(--tc),inset 0 0 0 2px var(--tc),0 0 0 4px ${K},0 0 0 5px var(--tc)}
.cs-c .dpic{width:112px;height:112px;background:${K};box-shadow:0 0 0 2px var(--tc),0 0 20px color-mix(in srgb,var(--el) 40%,transparent)}
.cs-c .dplau{display:none}
.cs-c .dpn{margin-top:4px;color:var(--tc2);letter-spacing:.08em;text-transform:uppercase;font-size:22px;text-shadow:0 2px 0 #000}
html[lang="he"] .cs-c .dpn{letter-spacing:0;font-size:24px}
.cs-c .dptag{padding:5px 11px;border-radius:3px;color:${K};background:var(--tc);font-weight:700;letter-spacing:.06em;text-transform:uppercase}
html[lang="he"] .cs-c .dptag{letter-spacing:0}
.cs-c .dptag.el{color:var(--el);background:${K};box-shadow:inset 0 0 0 1.5px var(--el)}
.cs-c .dprule{height:14px;margin:0 -10px;background:${uri(meander(T, 1.6))} repeat-x center/12px 12px;border-block:1.5px solid var(--tc)}
.cs-c .dpsec h4{display:flex;align-items:center;gap:8px;color:var(--tc2)}
.cs-c .dpsec h4::before,.cs-c .dpsec h4::after{content:"";width:22px;height:1.5px;background:var(--tc)}
.cs-c .dpst>span{border-radius:3px;color:#3a1c0c;background:var(--tc);box-shadow:inset 0 0 0 1.5px ${K},inset 0 0 0 3px rgba(255,220,190,.25)}
.cs-c .dpst b{color:${K}}
.cs-c .dpbase{margin:0 -18px;background:${uri(rays(T))} repeat-x left 0 bottom 0/16px 46px;border-top:2px solid var(--tc)}
.cs-c .dpbase::before{content:"";position:absolute;left:0;right:0;top:3px;height:1.5px;background:var(--tc)}
.cs-c .dpbo{display:none}
.cs-c .dpslot>.go{bottom:12px;color:${K};border-radius:4px;background:var(--tc);box-shadow:inset 0 0 0 2px ${K},inset 0 0 0 4px var(--tc2),0 0 0 2px var(--tc),0 0 18px rgba(255,150,90,.65);letter-spacing:.08em;text-transform:uppercase}
html[lang="he"] .cs-c .dpslot>.go{letter-spacing:0}
/* the back: black-figure on terracotta, a black tondo with a terracotta ouroboros */
#dpdraft.cs-c .dpbf{position:absolute;inset:0;border-radius:var(--rad);display:block;border-color:${K};
  background:${uri(noise([.45, .2, .1], .45))},radial-gradient(ellipse 80% 60% at 50% 40%,#e0844f,#c4663a 60%,#a45028);box-shadow:inset 0 0 0 2px var(--tc),inset 0 0 0 4px ${K},inset 0 0 40px rgba(60,20,5,.45)}
.cs-c .bk-top{position:absolute;left:4px;right:4px;top:4px;height:44px;background:${uri(ovolo('#c4663a'))} repeat-x left 0 top 6px/16px 12px,${K};box-shadow:0 2px 0 ${K}}
.cs-c .bk-top::after{content:"";position:absolute;left:0;right:0;bottom:6px;height:14px;background:${uri(meander('#c4663a', 1.6))} repeat-x center/12px 12px}
.cs-c .bk-bot{position:absolute;left:4px;right:4px;bottom:4px;height:56px;background:${uri(rays(K))} repeat-x left 0 bottom 0/18px 36px;border-top:10px solid ${K}}
#dpdraft.cs-c .dpbf::before,#dpdraft.cs-c .dpbf::after{content:"";position:absolute;left:4px;right:4px;height:22px;background:${uri(wave(K))} repeat-x center/24px 14px;border-block:2px solid ${K}}
#dpdraft.cs-c .dpbf::before{top:calc(50% - 196px)}#dpdraft.cs-c .dpbf::after{top:calc(50% + 150px)}
.cs-c .bk-emb{position:absolute;left:50%;top:50%;width:216px;height:216px;margin:-118px -108px;border-radius:50%;background:${K};box-shadow:0 0 0 4px #c4663a,0 0 0 7px ${K}}
.cs-c .bk-ring{position:absolute;inset:10px;border-radius:50%;background:${uri(meander('#c4663a', 1.4))} 0 0/10px 10px;-webkit-mask:radial-gradient(closest-side,transparent 86%,#000 87%);mask:radial-gradient(closest-side,transparent 86%,#000 87%)}
.cs-c .bk-dev{position:absolute;inset:36px;background:${uri(SVG(100, 100, ouroboros('#d77a48', K)))} no-repeat center/contain}
.cs-c .dpslot.ult .dpbf{box-shadow:inset 0 0 0 2px #ffe08a,inset 0 0 0 4px ${K},0 0 30px rgba(255,220,140,.6)}
/* ULTIMATE: gold leaf instead of terracotta, light round the panel */
#dpdraft.cs-c .dpslot.ult{--tc:#f2cf6e;--tc2:#fff0bc;--rim:#7a5a20;--rim-on:linear-gradient(180deg,#fff,#ffe08a 50%,#fff);--run:#fff2c0;--halo:rgba(255,226,150,.78);--halo2:rgba(255,200,100,.35);--head:#fff0bc;--ray:rgba(255,226,150,.6)}
#dpdraft.cs-c .dpslot.ult .dpface{background:radial-gradient(ellipse 70% 40% at 50% 22%,rgba(255,214,120,.28),transparent 70%),linear-gradient(100deg,transparent 30%,rgba(255,245,220,.08) 42%,transparent 54%),radial-gradient(ellipse 90% 60% at 50% 30%,#2e2216 0,#1a120c 55%,#0f0907 100%)}
#dpdraft.cs-c .dpslot.ult .dpface::before{background-image:${uri(ovolo('#f2cf6e'))}}
#dpdraft.cs-c .dpslot.ult .dpwd{background-image:${uri(meander('#f2cf6e', 1.8))};box-shadow:0 0 0 2px var(--tc),inset 0 0 0 2px var(--tc),0 0 0 4px ${K},0 0 0 5px var(--tc),0 0 34px rgba(255,214,120,.55)}
.cs-c .dpslot.ult .dprule{background-image:${uri(meander('#f2cf6e', 1.6))}}
.cs-c .dpslot.ult .dpbase{background-image:${uri(rays('#f2cf6e'))}}
.cs-c .dpslot.ult .dptag:not(.el),.cs-c .dpslot.ult .dpst>span,.cs-c .dpslot.ult>.go{background:linear-gradient(180deg,#fff6d2,#f2cf6e 55%,#d9a944)}
.cs-c .dpslot.ult .dpn{color:#ffe9a8;text-shadow:0 2px 0 #000,0 0 14px rgba(255,214,120,.55)}
`;
}

let styled = false;
export function cardCss() {
  if (styled) return; styled = true;
  const s = document.createElement('style'); s.id = 'dpcards';
  s.textContent = SHARED + styleA() + styleB() + styleC();
  document.head.appendChild(s);
}
