// Roy 06.12 (CAMPAIGN ONLY, DIVINE PATHS: the skill-pick cards): "Design the cards more like cards from ancient Greece (the two references).
// Animated: the cards first appear FACE DOWN, with a back that suits the game, then they FLIP, and only then do you choose. A very small
// running light round the card's edge. You choose one: more light surrounds the chosen card, and the confirm is INSIDE the card at its
// bottom. An ULTIMATE must look different: brighter (like the second reference)."
// Roy 06.12, later (he chose the black marble and gold look, B, of the three first shown): "make the card look EXACTLY like the
// reference I sent, simply in the colours / font and whatever is relevant in terms of our game's design language", and "I really love
// the part with the big picture at the top: make the skill's icon bigger and without margins, so it looks flowing; prepare a new
// illustration for each skill." So there is ONE look now (?cardstyle is no longer read), and it follows the reference's anatomy:
//   the silhouette  a crowned top (a dome with a hoplite helmet in a laurel half-wreath under a crown of beads), notched shoulders,
//                   slightly waisted sides, a shield-pointed foot (a temple between laurel sprays and scrolls);
//   the frame       a thick bevelled metal band (bright edge, body, dark line, hairline), Greek keys in the top corners and down the sides;
//   the art window  a large round window in a metal rim, a laurel branch up each side; in it the skill's illustration (art.js CP_ART,
//                   when there is one) or the skill's icon, enlarged past its own square border and melted into a sky of the element's
//                   colour (stars, a constellation, clouds, a temple on a hill);
//   the cost gem    a hexagonal plate over the window's lower right: the element's symbol and the STAMINA cost;
//   the plate       dark marble: the name (the game's title face), a hairline with diamonds, the ribbon between two sprigs (the role and
//                   the element), the texts with diamond bullets and lit numbers, the numbers' row, the notes;
//   under it        the confirm, once a card is marked (Roy 06.12, later; the cards about 10% smaller for it);
//   round it        two more cards fanned behind, a glow and wisps in the element's colour, sparkles.
// In the game's design language: its plum night and plate (--night, --gw-plate), its bronze and gold (--bronze-dk .. --gold), its hard
// dark outline, its Greek key, its fonts (--font-title for the name, --font-body for the texts, the pixel caps for the ribbon).
// An ULTIMATE is the bright one: radiant gold, rays behind the window, a white marble plate, a stronger glow.
// Everything is SVG and CSS made here (no image files: the release ships none). Motion is only transform / opacity on HTML elements
// (the deal, the flip, the light's turn, the halo's breath, the sparkles); it all goes when the window closes (draft.js removes it).

import { CP_EMBLEM } from './art.js';

const W = 440, H = 730, CX = 220, CY = 225, RR = 139, RP = 127; // the card's drawing units; the art window's centre, rim and picture radius
export const CARD = { W, H, CX, CY, RP };
// the silhouette: the dome, the notched shoulders, the waisted sides, the shield foot
const S = 'M220 11A51 51 0 0 1 266.5 83H354A10 10 0 0 0 364 93H386Q422 95 424 131C421 260 421 460 424 580Q426 606 412 613L408 617C408 666 342 686 281 696C250 702 232 713 220 729C208 713 190 702 159 696C98 686 32 666 32 617L28 613Q14 606 16 580C19 460 19 260 16 131Q18 95 54 93H76A10 10 0 0 0 86 83H173.5A51 51 0 0 1 220 11Z';
const PLATE = 'M70 360H167A145 145 0 0 0 273 360H370Q382 360 382 372V590Q382 616 356 616H84Q58 616 58 590V372Q58 360 70 360Z';
const uri = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, ' '))}")`;
const f1 = (n) => +n.toFixed(1);
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// one laurel leaf along +x (length l, half width w): the body, its lit half, the midrib
const leaf = (l, w) => `<path d="M0 0C${f1(l * .28)} ${-w} ${f1(l * .74)} ${f1(-w * .85)} ${l} 0C${f1(l * .74)} ${f1(w * .85)} ${f1(l * .28)} ${w} 0 0Z" stroke="#2a1608" stroke-width=".7"/><path d="M0 0C${f1(l * .28)} ${-w} ${f1(l * .74)} ${f1(-w * .85)} ${l} 0Z" fill="#fff6d0" fill-opacity=".34"/><path d="M1 0H${f1(l - 2)}" stroke="#4a2a10" stroke-opacity=".7" stroke-width=".7" fill="none"/>`;
// a laurel branch along an arc (centre cx cy, radius R, from angle a0 to a1 in degrees, y down): n pairs of leaves, l0 long at the foot, l1 at the tip
function branch(cx, cy, R, a0, a1, n, l0, l1, spread = 34) {
  const P = (a) => [cx + R * Math.cos(a * Math.PI / 180), cy + R * Math.sin(a * Math.PI / 180)];
  const [x0, y0] = P(a0), [x1, y1] = P(a1), dir = a1 > a0 ? 1 : -1;
  let s = `<path d="M${f1(x0)} ${f1(y0)}A${R} ${R} 0 0 ${dir > 0 ? 1 : 0} ${f1(x1)} ${f1(y1)}" fill="none" stroke="#6b4024" stroke-width="2.6" stroke-linecap="round"/><path d="M${f1(x0)} ${f1(y0)}A${R} ${R} 0 0 ${dir > 0 ? 1 : 0} ${f1(x1)} ${f1(y1)}" fill="none" stroke="#f6d67a" stroke-width="1.1" stroke-linecap="round"/>`;
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + (a1 - a0) * (i + .35) / (n + .6), [x, y] = P(a), l = l0 + (l1 - l0) * t, w = l * .27;
    const tan = Math.atan2(Math.cos(a * Math.PI / 180) * dir, -Math.sin(a * Math.PI / 180) * dir) * 180 / Math.PI;
    if (i === n) { s += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(tan)})">${leaf(f1(l), f1(w))}</g>`; break; }
    for (const k of [-1, 1]) s += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(tan + k * spread)})">${leaf(f1(l), f1(w))}</g>`;
  }
  return s;
}
const mirror = (inner) => `<g transform="translate(${W} 0) scale(-1 1)">${inner}</g>`;
const both = (inner) => inner + mirror(inner);
// emblems (drawn for a fill inherited from the <g> round them)
const HELM = `<path d="M9 41C-1 18 14 1 35 2C48 3 56 12 57 23C51 14 43 10 33 10C20 10 12 21 14 37Z" stroke="#2a1608" stroke-width="1"/><path d="M12 33C9 18 19 6 34 6M17 31C15 20 23 11 35 10M8 26C8 14 17 4 31 3" fill="none" stroke="#4a2a10" stroke-opacity=".75" stroke-width=".9"/>
<path d="M15 52C11 41 11 22 27 15C39 10 51 16 52 29L52 42L48 42L48 33L41 33C38 33 37 35 37 38L38 52C34 55 29 55 27 52L26 45C23 47 21 50 21 52Z" stroke="#2a1608" stroke-width="1"/>
<path d="M17 31C25 26 41 25 52 29" fill="none" stroke="#3a1d0b" stroke-width="1.4"/><path d="M19 27C27 20 41 18 50 23" fill="none" stroke="#fff6d0" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round"/>`;
const TEMPLE = `<path d="M0 12L22 0L44 12Z" stroke="#2a1608" stroke-width="1"/><path d="M8 9.5L22 2.5L36 9.5Z" fill="#2a1608" fill-opacity=".45"/><path d="M1 13H43V17H1ZM4 34H40V37H4ZM0 37H44V41H0Z" stroke="#2a1608" stroke-width=".8"/><path d="M6 18h6v15H6zM19 18h6v15h-6zM32 18h6v15h-6z" stroke="#2a1608" stroke-width=".8"/><path d="M7.5 18v15M20.5 18v15M33.5 18v15" stroke="#fff6d0" stroke-opacity=".6" stroke-width="1.4"/>`;
const KEY = 'M0 10.6H12M10.6 10.6V1.4H2.4V7.6H7.6V4.4', KEYV = 'M10.6 0V12M10.6 10.6H1.4V2.4H7.6V7.6H4.4';
const star4 = (x, y, r, c = '#fff', o = 1) => `<path d="M${x} ${f1(y - r)}Q${x} ${y} ${f1(x + r)} ${y}Q${x} ${y} ${x} ${f1(y + r)}Q${x} ${y} ${f1(x - r)} ${y}Q${x} ${y} ${x} ${f1(y - r)}Z" fill="${c}" fill-opacity="${o}"/>`;
const diamond = (x, y, r, fill, extra = '') => `<path d="M${x} ${y - r}L${x + r * .72} ${y}L${x} ${y + r}L${x - r * .72} ${y}Z" fill="${fill}" ${extra}/>`;

// ------------------------------------------------------------------ what every card shares: gradients, patterns, the big shapes (one hidden svg)
const GOLD = '<stop offset="0" stop-color="#f6d67a"/><stop offset=".1" stop-color="#fff3c4"/><stop offset=".2" stop-color="#e2ad48"/><stop offset=".36" stop-color="#ad7430"/><stop offset=".48" stop-color="#e2ad48"/><stop offset=".56" stop-color="#fff0b8"/><stop offset=".68" stop-color="#e2ad48"/><stop offset=".84" stop-color="#8a5628"/><stop offset="1" stop-color="#e2ad48"/>';
const GOLDU = '<stop offset="0" stop-color="#ffe9a0"/><stop offset=".11" stop-color="#fffbe6"/><stop offset=".24" stop-color="#f6d67a"/><stop offset=".38" stop-color="#e2ad48"/><stop offset=".5" stop-color="#ffe08a"/><stop offset=".58" stop-color="#fffbe6"/><stop offset=".7" stop-color="#f6d67a"/><stop offset=".86" stop-color="#d09a3c"/><stop offset="1" stop-color="#ffe9a0"/>';
function veins(c, a, seed = 11) {
  const r = rnd(seed); let s = '';
  const vein = (w, op) => {
    let x = -20 + r() * 300, y = 80 + r() * 200, d = `M${x.toFixed(0)} ${y.toFixed(0)}`;
    const sx = 18 + r() * 22, sy = 18 + r() * 30;
    while (x < W + 20 && y < H) { x += sx * (.2 + r()); y += sy * (.3 + r()); d += `L${x.toFixed(0)} ${y.toFixed(0)}`; }
    s += `<path d="${d}" fill="none" stroke="${c}" stroke-opacity="${(op * a).toFixed(3)}" stroke-width="${w}" stroke-linejoin="round"/>`;
  };
  for (let k = 0; k < 3; k++) vein(f1(6 + r() * 6), .16);
  for (let k = 0; k < 7; k++) vein(f1(.5 + r() * .8), .45 + r() * .5);
  return s;
}
export const defsHtml = () => `<svg class="dpdefs" width="0" height="0" aria-hidden="true" focusable="false"><defs>
<path id="dpS" d="${S}"/><clipPath id="dpSc"><use href="#dpS"/></clipPath><clipPath id="dpPc"><path d="${PLATE}"/></clipPath>
<clipPath id="dpEc"><circle cx="${CX}" cy="${CY}" r="${RP - 24}"/></clipPath><clipPath id="dpWc"><circle cx="${CX}" cy="${CY}" r="${RP}"/></clipPath><clipPath id="dpDc"><circle cx="220" cy="62" r="37"/></clipPath>
<linearGradient id="dpG" gradientUnits="userSpaceOnUse" x1="40" y1="0" x2="400" y2="${H}">${GOLD}</linearGradient>
<linearGradient id="dpGu" gradientUnits="userSpaceOnUse" x1="40" y1="0" x2="400" y2="${H}">${GOLDU}</linearGradient>
<linearGradient id="dpG2" gradientUnits="userSpaceOnUse" x1="400" y1="0" x2="40" y2="${H}">${GOLD}</linearGradient>
<linearGradient id="dpGu2" gradientUnits="userSpaceOnUse" x1="400" y1="0" x2="40" y2="${H}">${GOLDU}</linearGradient>
<radialGradient id="dpM" gradientUnits="userSpaceOnUse" cx="220" cy="230" r="560"><stop offset="0" stop-color="#3a2530"/><stop offset=".45" stop-color="#231620"/><stop offset="1" stop-color="#120a10"/></radialGradient>
<radialGradient id="dpMu" gradientUnits="userSpaceOnUse" cx="220" cy="230" r="560"><stop offset="0" stop-color="#6a4420"/><stop offset=".4" stop-color="#3a2414"/><stop offset="1" stop-color="#1c110c"/></radialGradient>
<linearGradient id="dpMp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2e1d27"/><stop offset=".5" stop-color="#1f131b"/><stop offset="1" stop-color="#150c12"/></linearGradient>
<linearGradient id="dpMw" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset=".5" stop-color="#f1e8d6"/><stop offset="1" stop-color="#d9caa8"/></linearGradient>
<radialGradient id="dpSh" cx=".5" cy=".5" r=".5"><stop offset=".8" stop-color="#0d070b" stop-opacity="0"/><stop offset="1" stop-color="#0d070b" stop-opacity=".8"/></radialGradient>
<pattern id="dpK" width="12" height="12" patternUnits="userSpaceOnUse" x="58" y="108"><path d="${KEY}" fill="none" stroke="#e2ad48" stroke-width="1.7" stroke-linecap="square"/></pattern>
<pattern id="dpKv" width="12" height="12" patternUnits="userSpaceOnUse" x="41" y="376"><path d="${KEYV}" fill="none" stroke="#e2ad48" stroke-width="1.7" stroke-linecap="square"/></pattern>
<pattern id="dpKu" width="12" height="12" patternUnits="userSpaceOnUse" x="58" y="108"><path d="${KEY}" fill="none" stroke="#ffe9a0" stroke-width="1.8" stroke-linecap="square"/></pattern>
<pattern id="dpKvu" width="12" height="12" patternUnits="userSpaceOnUse" x="41" y="376"><path d="${KEYV}" fill="none" stroke="#ffe9a0" stroke-width="1.8" stroke-linecap="square"/></pattern>
<filter id="dpDs" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="1.6" flood-color="#0d070b" flood-opacity=".85"/></filter>
<filter id="dpBl" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter>
<filter id="dpBs" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6"/></filter>
<g id="dpLau">${branch(CX, CY, 158, 114, 226, 10, 37, 24)}</g>
<g id="dpWre">${branch(220, 62, 59, 98, 208, 6, 25, 16)}</g>
<g id="dpSpr">${branch(160, 590, 82, 72, 128, 5, 21, 13)}</g>
<g id="dpSpg">${branch(96, 426, 15, 100, 262, 4, 10, 7, 38)}</g>
<g id="dpFl">${branch(360, 330, 290, 162, 200, 7, 24, 15)}</g>
<g id="dpHelm">${HELM}</g><g id="dpTem">${TEMPLE}</g>
<g id="dpVn">${veins('#c9a6c8', 1)}</g><g id="dpVw">${veins('#6a5a78', 1.1)}</g>
<g id="dpScr"><path d="M60 622C64 668 120 688 166 690C192 691 200 669 185 662C172 657 162 669 171 677" fill="none" stroke="#0d070b" stroke-width="11" stroke-linecap="round"/><path d="M60 622C64 668 120 688 166 690C192 691 200 669 185 662C172 657 162 669 171 677" fill="none" stroke-width="7.4" stroke-linecap="round"/><path d="M66 640C78 670 124 682 162 684" fill="none" stroke="#fff6d0" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round"/>
<path d="M82 630C92 656 118 668 142 664C156 661 156 646 145 645" fill="none" stroke="#0d070b" stroke-width="8" stroke-linecap="round"/><path d="M82 630C92 656 118 668 142 664C156 661 156 646 145 645" fill="none" stroke-width="4.6" stroke-linecap="round"/></g>
</defs></svg>`;

// the metal band inside the silhouette's edge (from outside in: bright edge, body, dark line, hairline), then the hard dark outline
const frame = (g) => `<g clip-path="url(#dpSc)" fill="none" stroke-linejoin="round"><use href="#dpS" stroke="url(#${g})" stroke-width="44"/><use href="#dpS" stroke="#0d070b" stroke-width="40"/><use href="#dpS" stroke="#6b4024" stroke-width="35"/><use href="#dpS" stroke="url(#${g})" stroke-width="30"/><use href="#dpS" stroke="#3a2010" stroke-opacity=".55" stroke-width="19"/><use href="#dpS" stroke="url(#${g}2)" stroke-width="17"/><use href="#dpS" stroke="#fff8dc" stroke-opacity=".85" stroke-width="5"/></g><use href="#dpS" fill="none" stroke="#0d070b" stroke-width="2.4" stroke-linejoin="round"/>`;
// the dome over the top: a small night sky, a ring, the helmet, the half-wreath, the crown of beads
const crest = (g, c) => `<circle cx="220" cy="62" r="37" fill="${mix('#1a0f17', c, .16)}"/><g clip-path="url(#dpDc)"><circle cx="220" cy="66" r="30" fill="${c}" fill-opacity=".16"/>${[[196, 44], [246, 50], [238, 34], [202, 82], [243, 80]].map(([x, y], i) => star4(x, y, i % 2 ? 2.2 : 3, '#fff6d0', .8)).join('')}</g>
<circle cx="220" cy="62" r="31" fill="none" stroke="url(#${g})" stroke-width="1.4"/><circle cx="220" cy="62" r="37" fill="none" stroke="#0d070b" stroke-width="1.6"/>
<g filter="url(#dpDs)"><g fill="url(#${g})" transform="translate(196 38) scale(.8)"><use href="#dpHelm"/></g></g>
<g filter="url(#dpDs)" fill="url(#${g})"><use href="#dpWre"/>${mirror('<use href="#dpWre"/>')}</g>
<g fill="url(#${g})" stroke="#0d070b" stroke-width=".9">${[[0, 4.6], [-24, 3.2], [24, 3.2], [-46, 2.3], [46, 2.3]].map(([a, r]) => `<circle cx="${f1(220 + 62 * Math.sin(a * Math.PI / 180))}" cy="${f1(62 - 62 * Math.cos(a * Math.PI / 180))}" r="${r}"/>`).join('')}</g>`;
// the round window's rim (over the picture)
const rim = (g, c) => `<circle cx="${CX}" cy="${CY}" r="${RP}" fill="url(#dpSh)"/><g fill="none"><circle cx="${CX}" cy="${CY}" r="${RP + 6}" stroke="#0d070b" stroke-width="15"/><circle cx="${CX}" cy="${CY}" r="${RP + 6}" stroke="#6b4024" stroke-width="12"/><circle cx="${CX}" cy="${CY}" r="${RP + 6}" stroke="url(#${g})" stroke-width="9"/><circle cx="${CX}" cy="${CY}" r="${RP + 6.4}" stroke="url(#${g}2)" stroke-width="3.4"/><circle cx="${CX}" cy="${CY}" r="${RP + 9.6}" stroke="#fff8dc" stroke-opacity=".75" stroke-width="1.2"/><circle cx="${CX}" cy="${CY}" r="${RP + 1.6}" stroke="${mix(c, '#ffffff', .45)}" stroke-opacity=".8" stroke-width="1.2"/></g>`;
// the sky behind an icon: the element's colour over the game's night, stars and a constellation, clouds, a temple on a hill
function sky(i, c, ult) {
  const r = rnd(7 + i * 13), lite = mix(c, '#ffffff', .55), deep = mix('#140b18', c, .2), dim = mix('#1a0f17', c, .22);
  let st = '';
  for (let k = 0; k < 26; k++) { const a = r() * 6.283, d = Math.sqrt(r()) * RP * .98, x = CX + d * Math.cos(a), y = CY - 20 + d * Math.sin(a) * .8; st += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(.5 + r() * .9)}" fill="#fff" fill-opacity="${f1(.35 + r() * .5)}"/>`; }
  const con = [[150, 148], [176, 132], [205, 142], [232, 124], [262, 136], [286, 122]];
  const rays = ult ? `<g fill="#fff6d0" fill-opacity=".2">${Array.from({ length: 14 }, (_, k) => `<path d="M${CX} ${CY}L${f1(CX + 180 * Math.cos((k * 25.7 - 4) * Math.PI / 180))} ${f1(CY + 180 * Math.sin((k * 25.7 - 4) * Math.PI / 180))}L${f1(CX + 180 * Math.cos((k * 25.7 + 4) * Math.PI / 180))} ${f1(CY + 180 * Math.sin((k * 25.7 + 4) * Math.PI / 180))}Z"/>`).join('')}</g>` : '';
  return `<defs><radialGradient id="dpsk${i}" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY + 70}" r="210"><stop offset="0" stop-color="${mix(c, '#1a0f17', ult ? .6 : .72)}"/><stop offset=".5" stop-color="${dim}"/><stop offset="1" stop-color="${deep}"/></radialGradient>
<linearGradient id="dphz${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity="0"/><stop offset="1" stop-color="${c}" stop-opacity=".3"/></linearGradient></defs>
<g clip-path="url(#dpWc)"><rect x="${CX - RP}" y="${CY - RP}" width="${RP * 2}" height="${RP * 2}" fill="url(#dpsk${i})"/>${rays}${st}
<g transform="translate(${CX} ${CY}) scale(${f1(RP / 114)}) translate(-220 -216)"><path d="M${con.map((p) => p.join(' ')).join('L')}" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width=".8"/>${con.map(([x, y], k) => star4(x, y, k % 2 ? 3.4 : 4.6, '#fff', .9)).join('')}
<rect x="80" y="226" width="280" height="110" fill="url(#dphz${i})"/>
<g fill="${mix(c, '#1a0f17', .62)}"><path d="M236 334C258 300 280 296 296 284C306 276 318 272 340 270V334Z"/><g transform="translate(296 250) scale(.72)"><path d="M0 12L22 0L44 12ZM1 13H43V17H1ZM2 37H42V41H2ZM6 18h5v19H6zM15 18h5v19h-5zM24 18h5v19h-5zM33 18h5v19h-5z"/></g></g>
<path d="M236 334C258 300 280 296 296 284C306 276 318 272 340 270" fill="none" stroke="${lite}" stroke-opacity=".45" stroke-width="1"/>
<g fill="${lite}" fill-opacity=".2"><circle cx="118" cy="322" r="26"/><circle cx="150" cy="330" r="22"/><circle cx="186" cy="336" r="18"/><circle cx="96" cy="300" r="16"/><circle cx="222" cy="342" r="16"/></g>
<g fill="${lite}" fill-opacity=".14"><circle cx="134" cy="306" r="16"/><circle cx="170" cy="318" r="13"/></g>
<g fill="none" stroke="${lite}" stroke-opacity=".5" stroke-width="1.2" stroke-linecap="round"><path d="M108 318c6-8 18-8 20 0s-8 10-11 4"/><path d="M146 326c5-7 15-7 17 0s-7 9-9 3"/></g></g></g>`;
}
// the wisps of the element's colour that curl round the card, and its soft glow at the foot
const wisps = (c, ult) => { const l = mix(c, '#ffffff', .4); return `<g fill="none" stroke-linecap="round" filter="url(#dpBs)"><path d="M30 600C-14 560 -6 500 26 470C44 452 40 430 22 424" stroke="${c}" stroke-opacity=".9" stroke-width="5"/><path d="M26 470C10 480 4 500 12 516" stroke="${l}" stroke-opacity=".9" stroke-width="1.6"/><path d="M406 150C440 120 436 80 404 62C388 54 372 60 370 72" stroke="${c}" stroke-opacity=".9" stroke-width="4.6"/><path d="M414 130C430 112 428 92 414 80" stroke="${l}" stroke-opacity=".9" stroke-width="1.5"/><path d="M412 560C442 520 436 470 420 446" stroke="${c}" stroke-opacity=".${ult ? 8 : 55}" stroke-width="2.6"/><path d="M36 190C6 170 2 130 22 110" stroke="${c}" stroke-opacity=".${ult ? 8 : 5}" stroke-width="2.4"/></g>
<ellipse cx="220" cy="716" rx="60" ry="14" fill="${c}" fill-opacity=".55" filter="url(#dpBl)"/>`; };
// what both faces share under their own middle: the glow, the marble slab, the keys in the top corners, the foot's ornament
const slab = (g, c, ult) => `${wisps(c, ult)}<use href="#dpS" fill="url(#dpM${ult ? 'u' : ''})"/><g clip-path="url(#dpSc)"><use href="#dpVn"/>
${ult ? `<g fill="#ffe9a0" fill-opacity=".17">${Array.from({ length: 18 }, (_, k) => `<path d="M${CX} ${CY}L${f1(CX + 700 * Math.cos((k * 20 - 3) * Math.PI / 180))} ${f1(CY + 700 * Math.sin((k * 20 - 3) * Math.PI / 180))}L${f1(CX + 700 * Math.cos((k * 20 + 3) * Math.PI / 180))} ${f1(CY + 700 * Math.sin((k * 20 + 3) * Math.PI / 180))}Z"/>`).join('')}</g>` : ''}
<ellipse cx="220" cy="700" rx="150" ry="70" fill="${c}" fill-opacity=".22" filter="url(#dpBl)"/></g>
${both(`<rect x="58" y="108" width="84" height="12" fill="url(#dpK${ult ? 'u' : ''})"/><path d="M52 105.5H146M56 122.5H140" stroke="url(#${g})" stroke-width="1.1"/>`)}`;
const foot = (g, c) => `<g transform="translate(0 7)">${both(`<path d="M74 626C80 652 104 672 138 678" fill="none" stroke="${mix(c, '#ffffff', .3)}" stroke-opacity=".85" stroke-width="2.4" stroke-linecap="round" filter="url(#dpBs)"/>`)}<g fill="url(#${g})" stroke="url(#${g})" filter="url(#dpDs)"><use href="#dpScr"/>${mirror('<use href="#dpScr"/>')}</g>
<g fill="#fff6d0" fill-opacity=".5">${Array.from({ length: 9 }, (_, k) => `<path d="M220 664L${f1(220 + 46 * Math.cos((-160 + k * 17.5 - 2.4) * Math.PI / 180))} ${f1(664 + 46 * Math.sin((-160 + k * 17.5 - 2.4) * Math.PI / 180))}L${f1(220 + 46 * Math.cos((-160 + k * 17.5 + 2.4) * Math.PI / 180))} ${f1(664 + 46 * Math.sin((-160 + k * 17.5 + 2.4) * Math.PI / 180))}Z"/>`).join('')}</g>
<g filter="url(#dpDs)" fill="url(#${g})"><use href="#dpSpr"/>${mirror('<use href="#dpSpr"/>')}<g transform="translate(194.7 625) scale(1.15)"><use href="#dpTem"/></g></g>
${diamond(220, 700, 9, mix(c, '#ffffff', .35), `stroke="url(#${g})" stroke-width="1.6"`)}${star4(220, 700, 5, '#fff', .9)}</g>`;

// ------------------------------------------------------------------ the markup (draft.js sets the texts over it)
export const ultOf = (s) => s.role === 'ULTIMATE';
const svgOpen = (cls) => `<svg class="${cls}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" focusable="false">`;
// the front's drawing: i = the card's place (its own gradient ids), c = the element's colour, art = an illustration's URL (or '')
export function frontSvg(i, c, ult, art) {
  const g = ult ? 'dpGu' : 'dpG', lite = mix(c, '#ffffff', .5);
  const pic = art ? `<image href="${art}" x="${CX - RP}" y="${CY - RP}" width="${RP * 2}" height="${RP * 2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#dpWc)"/>` : sky(i, c, ult);
  return `${svgOpen('dpsvg')}${slab(g, c, ult)}
${both(`<rect x="41" y="376" width="12" height="216" fill="url(#dpKv${ult ? 'u' : ''})"/><path d="M39.5 372V596M54.5 372V596" stroke="url(#${g})" stroke-width="1.1"/>`)}
<g clip-path="url(#dpSc)"><path d="M20 606H420V740H20Z" fill="${c}" fill-opacity=".13"/></g>${foot(g, c)}
<path d="${PLATE}" fill="#0d070b" stroke="#0d070b" stroke-width="10"/><path d="${PLATE}" fill="url(#${ult ? 'dpMw' : 'dpMp'})" stroke="url(#${g})" stroke-width="6.5"/><path d="${PLATE}" fill="none" stroke="url(#${g}2)" stroke-width="2.6"/>
<g clip-path="url(#dpPc)"><use href="#${ult ? 'dpVw' : 'dpVn'}" opacity="${ult ? .5 : .7}"/><path d="M58 360H382V378H58Z" fill="#fff" fill-opacity=".05"/></g>
<path d="${PLATE}" fill="none" stroke="#fff8dc" stroke-opacity=".7" stroke-width="1"/><path d="M74 366H166A151 151 0 0 0 274 366H366Q376 366 376 376V589Q376 610 355 610H85Q64 610 64 589V376Q64 366 74 366Z" fill="none" stroke="${ult ? '#ad7430' : '#e2ad48'}" stroke-opacity=".55" stroke-width=".9"/>
${pic}${rim(g, c)}
${frame(g)}
<g filter="url(#dpDs)" fill="url(#${g})"><use href="#dpLau"/>${mirror('<use href="#dpLau"/>')}</g>
${crest(g, c)}
<g filter="url(#dpDs)">${diamond(220, 366, 13, `url(#${g})`, 'stroke="#0d070b" stroke-width="1"')}${diamond(220, 366, 7.5, lite, 'stroke="#0d070b" stroke-width=".7"')}</g>
<g stroke="url(#${g})" stroke-width="1.4" fill="none"><path d="M84 410H356"/></g>${diamond(220, 410, 6.5, `url(#${g})`, 'stroke="#0d070b" stroke-width=".8"')}${diamond(220, 410, 3, lite)}${diamond(84, 410, 4, `url(#${g})`)}${diamond(356, 410, 4, `url(#${g})`)}
<g filter="url(#dpDs)"><path d="M116 415H324L336 427L324 439H116L104 427Z" fill="${ult ? '#3a2412' : '#150c11'}" stroke="url(#${g})" stroke-width="2"/><path d="M119 419H321L328.5 427L321 435H119L111.5 427Z" fill="none" stroke="${ult ? '#ffe9a0' : '#e2ad48'}" stroke-opacity=".5" stroke-width=".8"/><g fill="url(#${g})"><use href="#dpSpg" y="1"/>${mirror('<use href="#dpSpg" y="1"/>')}</g></g>
<g filter="url(#dpDs)"><path d="M292 340L305 318H367L380 340L367 362H305Z" fill="#0d070b" stroke="#0d070b" stroke-width="5"/><path d="M292 340L305 318H367L380 340L367 362H305Z" fill="${mix('#1a0f17', c, .3)}" stroke="url(#${g})" stroke-width="3.4"/><path d="M298 340L308 323H364L374 340L364 357H308Z" fill="none" stroke="${lite}" stroke-opacity=".7" stroke-width="1"/></g>
</svg>`;
}
// the back: the same slab and frame; a round shield with the game's own sign (the Medusa head of the game's icon, art.js CP_EMBLEM:
// Roy 06.12, later: "put the game's icon inside, or Medusa only, out of the icon") in a wreath between two bands of keys
export function backSvg(ult) {
  const g = ult ? 'dpGu' : 'dpG', c = ult ? '#ffe9a0' : '#e2ad48', by = 150;
  return `${svgOpen('dpsvg')}${slab(g, c, ult)}${foot(g, c)}
${both(`<path d="M48 150V590M54 150V590" stroke="url(#${g})" stroke-width="1.1" fill="none"/>`)}
<g fill="url(#dpK${ult ? 'u' : ''})"><rect x="64" y="${by + 6}" width="312" height="12"/><rect x="64" y="${by + 422}" width="312" height="12"/></g><path d="M58 ${by + 3}H382M58 ${by + 21}H382M58 ${by + 419}H382M58 ${by + 437}H382" stroke="url(#${g})" stroke-width="1.1"/>
<g transform="translate(0 ${by})"><circle cx="${CX}" cy="${CY}" r="${RP}" fill="${ult ? '#3a2616' : '#1a0f17'}"/><circle cx="${CX}" cy="${CY}" r="${RP - 14}" fill="none" stroke="url(#${g})" stroke-width="1.2"/><circle cx="${CX}" cy="${CY}" r="${RP - 24}" fill="${ult ? '#5a3a1c' : '#2a1b22'}"/>
${Array.from({ length: 24 }, (_, k) => diamond(f1(CX + (RP - 7) * Math.cos(k * 15 * Math.PI / 180)), f1(CY + (RP - 7) * Math.sin(k * 15 * Math.PI / 180)), 3, `url(#${g})`)).join('')}
<image href="${CP_EMBLEM}" x="${CX - RP + 24}" y="${CY - RP + 24}" width="${(RP - 24) * 2}" height="${(RP - 24) * 2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#dpEc)"/><circle cx="${CX}" cy="${CY}" r="${RP - 24}" fill="url(#dpSh)"/><circle cx="${CX}" cy="${CY}" r="${RP - 24}" fill="none" stroke="url(#${g})" stroke-width="2.4"/>${rim(g, c)}
<g filter="url(#dpDs)" fill="url(#${g})"><use href="#dpLau"/>${mirror('<use href="#dpLau"/>')}</g></g>
${frame(g)}${crest(g, c)}</svg>`;
}
export const backHtml = (ult) => `<div class="dpback" aria-hidden="true">${backSvg(ult)}</div>`;
// the two cards fanned behind (their backs' edges show), the halo, the sparkles
export const fanHtml = () => `<span class="dpfan" aria-hidden="true">${['l', 'r'].map((k) => `<span class="dpfc ${k}">${svgOpen('dpsvg')}<use href="#dpS" fill="url(#dpM)"/><g clip-path="url(#dpSc)" fill="none"><use href="#dpS" stroke="#e2ad48" stroke-opacity=".5" stroke-width="40"/><use href="#dpS" stroke="#150c12" stroke-width="37"/><use href="#dpS" stroke="#6b4024" stroke-width="22"/><use href="#dpS" stroke="url(#dpG)" stroke-width="18"/><rect x="34" y="150" width="12" height="440" fill="url(#dpKv)"/><rect x="394" y="150" width="12" height="440" fill="url(#dpKv)"/><g fill="url(#dpG)" opacity=".9"><use href="#dpFl"/>${mirror('<use href="#dpFl"/>')}</g></g><use href="#dpS" fill="none" stroke="#0d070b" stroke-width="2.4"/></svg></span>`).join('')}</span><span class="dphalo" aria-hidden="true"></span>`;
const SPARK = [[4, 9, 15, 0], [95, 13, 11, 1.1], [1, 47, 10, 2.3], [99, 60, 14, .6], [8, 88, 11, 1.7], [90, 92, 9, 2.9], [50, 1, 9, 3.4], [97, 33, 8, 4.1]];
export const sparkHtml = () => `<span class="dpsks" aria-hidden="true">${SPARK.map(([x, y, s, d]) => `<i style="left:${x}%;top:${y}%;--s:${s};--d:${d}s"></i>`).join('')}</span>`;

// ------------------------------------------------------------------ the styles
const MASK_ALL = uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${S}"/></svg>`);
const MASK_RIM = uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><clipPath id="c"><path d="${S}"/></clipPath><path d="${S}" fill="none" stroke="#000" stroke-width="30" clip-path="url(#c)"/></svg>`);
const U = (n) => `calc(var(--u)*${n})`;
const CSS = `
#dpdraft{--ch:min(calc(100vh - 236px),770px,calc((100vw - 40px)/2.224));--gh:max(32px,calc(var(--u)*44));--cw:calc(var(--ch)*${(W / H).toFixed(5)});--u:calc(var(--cw)/${W});--ik:3;
  position:fixed;inset:0;z-index:90;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:10px;overflow:hidden;direction:ltr;pointer-events:auto;font-family:var(--font-body);
  background:rgba(16,8,20,.5);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);animation:dpfade .3s ease-out both}
body:has(#dpdraft) #toast{top:auto;bottom:6%}/* (Roy 06.12: a toast never covers the draft's title: it drops under the cards) */
#dpdraft .dpdefs{position:absolute;width:0;height:0;overflow:hidden}
#dpdraft .dphead{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center}
#dpdraft h2{margin:0;font:var(--gw-title);font-size:28px;color:var(--gw-title-c);letter-spacing:.05em;text-shadow:var(--outline),0 3px 0 #000}
html[lang="he"] #dpdraft h2{font-size:30px;letter-spacing:0}
#dpdraft .dpsub{margin:0;font:600 15px/1.2 var(--font-body);color:var(--gw-text-hi);text-shadow:var(--outline)}
#dpdraft:focus{outline:none}
#dpdraft .dprow{display:flex;gap:${U(96)};align-items:stretch;justify-content:center;padding:4px 6px calc(var(--gh) + 14px)}/* (the room under the cards is the confirm's) */
#dpdraft .dpslot{--num:color-mix(in srgb,var(--el) 62%,#fff);--ink:var(--parch);--ink-hi:var(--parch-hi);--ink-2:var(--parch-2);--ink-3:var(--parch-3);--cap:var(--gold);--ok:var(--ally-hi);
  position:relative;flex:none;width:var(--cw);height:var(--ch);perspective:1700px;animation:dpdeal .46s cubic-bezier(.2,.85,.25,1) calc(var(--i) * 110ms) both}
#dpdraft .dpslot.ult{--num:color-mix(in srgb,var(--el) 45%,#5a2c0a);--ink:#33202a;--ink-hi:#2b1820;--ink-2:#4b302c;--ink-3:#5b3f35;--cap:#8a4e12;--ok:#2f6a1c}
#dpdraft .dpslot.up{animation:none;transition:transform .22s cubic-bezier(.2,.8,.3,1)}
#dpdraft .dpslot.up:hover{transform:translateY(-4px)}
#dpdraft .dpslot.on{transform:translateY(-8px);z-index:2}/* (over its neighbours' fanned cards) */
#dpdraft .dpsvg{position:absolute;inset:0;display:block;width:100%;height:100%;overflow:visible;pointer-events:none}
/* the two cards behind and the glow of the element */
#dpdraft .dpfan{position:absolute;inset:0;opacity:0;transition:opacity .5s;pointer-events:none}
#dpdraft .dpslot.up .dpfan{opacity:1}
#dpdraft.has-on .dpslot.up:not(.on) .dpfan{opacity:.45}
#dpdraft .dpfc{position:absolute;inset:0;transform-origin:50% 62%;filter:brightness(.7) saturate(.85)}
#dpdraft .dpfc.l{transform:translate(-13%,1.5%) rotate(-5deg) scale(.86)}#dpdraft .dpfc.r{transform:translate(13%,1.5%) rotate(5deg) scale(.86)}
#dpdraft .dphalo{position:absolute;inset:-9% -16%;pointer-events:none;opacity:0;transition:opacity .4s;background:radial-gradient(ellipse 50% 50% at 50% 50%,color-mix(in srgb,var(--el) 62%,transparent) 0,color-mix(in srgb,var(--el) 30%,transparent) 55%,transparent 100%)}
#dpdraft .dpslot.up .dphalo{opacity:.4}
#dpdraft .dpslot.ult.up .dphalo{opacity:.75;background:radial-gradient(ellipse 50% 50% at 50% 50%,rgba(255,240,190,.8) 0,color-mix(in srgb,var(--el) 45%,transparent) 55%,transparent 100%)}
#dpdraft .dpslot.up:hover .dphalo,#dpdraft .dpslot.up:has(.dpcard:focus-visible) .dphalo{opacity:.7}
#dpdraft .dpslot.on .dphalo,#dpdraft .dpslot.ult.on .dphalo{opacity:1;animation:dpbreath 2.4s ease-in-out .35s infinite alternate}
#dpdraft.has-on .dpslot:not(.on) .dphalo{opacity:.15}
#dpdraft .dpflip{position:relative;height:100%;transform-style:preserve-3d;animation:dpflip .74s linear var(--fd) both}
#dpdraft .dpslot.ult .dpflip{animation-name:dpflipu;animation-duration:1.1s}
#dpdraft .dpslot.up .dpflip{animation:none;transform:none}
#dpdraft .dpback{position:absolute;inset:0;-webkit-backface-visibility:hidden;backface-visibility:hidden;transform:rotateY(180deg);filter:drop-shadow(0 ${U(10)} ${U(14)} rgba(13,7,11,.7))}
#dpdraft .dpslot.up .dpback{display:none}
#dpdraft .dpcard{position:relative;display:block;direction:ltr;width:100%;height:100%;padding:0;border:0;background:none;font:inherit;color:var(--ink);text-align:center;cursor:var(--cur-hand,pointer);-webkit-backface-visibility:hidden;backface-visibility:hidden}
#dpdraft .dpcard>.dpsvg{filter:drop-shadow(0 ${U(10)} ${U(14)} rgba(13,7,11,.7)) drop-shadow(0 0 ${U(9)} color-mix(in srgb,var(--el) 55%,transparent))}
#dpdraft .dpslot:not(.up) .dpcard{cursor:default}
#dpdraft .dpcard:focus{outline:none}
/* the light round the edge: a turning comet seen through the frame's band (transform only), and the band's own light when marked */
#dpdraft .dprun,#dpdraft .dplit,#dpdraft .dpdim{position:absolute;inset:0;pointer-events:none;-webkit-mask:${MASK_RIM} center/100% 100% no-repeat;mask:${MASK_RIM} center/100% 100% no-repeat}
#dpdraft .dprun{overflow:hidden;z-index:3}
#dpdraft .dprun::before{content:"";position:absolute;left:calc(50% - 150px);top:calc(50% - 150px);width:300px;height:300px;opacity:0;transform:scale(4.2);
  background:conic-gradient(from 0deg,transparent 0 82%,color-mix(in srgb,var(--el) 70%,transparent) 90%,color-mix(in srgb,var(--el) 55%,#fff) 93.5%,#fff 95%,color-mix(in srgb,var(--el) 55%,#fff) 96.5%,transparent 98.5% 100%)}
#dpdraft .dpslot.up .dprun::before{opacity:1;animation:dpspin 6.5s linear infinite}
#dpdraft .dpslot.ult .dprun::before{background:repeating-conic-gradient(from 0deg,transparent 0 33%,color-mix(in srgb,var(--el) 60%,transparent) 41%,#fff6d0 44.5%,#fff 46%,#fff6d0 47.5%,transparent 49% 50%)}
#dpdraft .dpslot.ult.up .dprun::before{animation-duration:5s}
#dpdraft .dplit{z-index:3;opacity:0;transition:opacity .3s;background:linear-gradient(160deg,#fff6d0,#ffe9a0 30%,color-mix(in srgb,var(--el) 40%,#fff6d0) 60%,#fff6d0)}
#dpdraft .dpslot.on .dplit{opacity:.42}
#dpdraft .dpcard:focus-visible .dplit{opacity:.3}
#dpdraft .dpdim{z-index:6;-webkit-mask-image:${MASK_ALL};mask-image:${MASK_ALL};background:rgba(10,5,10,.6);opacity:0;transition:opacity .3s}
#dpdraft.has-on .dpslot:not(.on) .dpdim{opacity:1}
#dpdraft .dpslot.on::after{content:"✔";position:absolute;z-index:6;top:${U(74)};right:${U(8)};width:30px;height:30px;display:grid;place-items:center;border-radius:50%;font:700 15px/1 var(--font-body);color:#1a0f17;background:var(--gw-gold-bg);box-shadow:var(--gw-gold-ring),var(--gw-glow);animation:dppop .3s cubic-bezier(.2,1.4,.4,1) both}
/* the sparkles (each its own small layer: opacity only) */
#dpdraft .dpsks{position:absolute;inset:-3% -6%;pointer-events:none;z-index:4}
#dpdraft .dpsks i{position:absolute;width:calc(var(--u)*var(--s));height:calc(var(--u)*var(--s));margin:calc(var(--u)*var(--s)*-.5);opacity:0;background:color-mix(in srgb,var(--el) 45%,#fff);
  clip-path:polygon(50% 0,58% 42%,100% 50%,58% 58%,50% 100%,42% 58%,0 50%,42% 42%)}
#dpdraft .dpslot.up .dpsks i{animation:dptwinkle 2.8s ease-in-out var(--d) infinite}
#dpdraft .dpslot.ult .dpsks i{background:#fff6d0}
/* the picture: the skill's icon, enlarged past its own border and melted into the sky (pixel art: a whole-number scale) */
#dpdraft .dpic{position:absolute;z-index:1;left:${U(CX)};top:${U(CY)};width:calc(96px*var(--ik));height:calc(96px*var(--ik));margin:calc(-48px*var(--ik));pointer-events:none;mix-blend-mode:screen;
  -webkit-mask:radial-gradient(circle at 50% 50%,#000 ${U(RP * .8)},transparent ${U(RP * .99)});mask:radial-gradient(circle at 50% 50%,#000 ${U(RP * .8)},transparent ${U(RP * .99)})}
#dpdraft .dpic img{display:block;width:100%;height:100%;image-rendering:pixelated;filter:brightness(1.2) contrast(1.15)}
/* the cost gem: the element's symbol and the stamina */
#dpdraft .dpcost{position:absolute;z-index:2;left:${U(336)};top:${U(340)};transform:translate(-50%,-50%);display:inline-flex;align-items:center;gap:${U(6)};font:700 ${U(21)}/1 var(--font-num);color:#fff;text-shadow:0 2px 0 #0d070b,0 0 ${U(8)} var(--el);font-variant-numeric:tabular-nums;white-space:nowrap}
#dpdraft .dpcost .dpg{font-size:${U(17)};color:color-mix(in srgb,var(--el) 70%,#fff)}
/* the name, the ribbon */
#dpdraft .dpn{position:absolute;z-index:2;left:${U(62)};right:${U(62)};top:${U(390)};transform:translateY(-50%);font:700 ${U(27)}/1 var(--font-title);color:var(--gold);letter-spacing:.01em;white-space:nowrap;
  background:linear-gradient(180deg,#fff6d0 8%,#f6d67a 45%,#e2ad48 80%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 ${U(2)} 0 #0d070b)}
#dpdraft .dpn.long{font-size:${U(22)}}
html[lang="he"] #dpdraft .dpn{font-size:${U(28)};letter-spacing:0}html[lang="he"] #dpdraft .dpn.long{font-size:${U(23)}}
#dpdraft .dpslot.ult .dpn{background-image:linear-gradient(180deg,#8a4e12 5%,#6b4024 55%,#3a2010 95%);filter:drop-shadow(0 ${U(1.2)} 0 #fffaf0)}
#dpdraft .dptags{position:absolute;z-index:2;left:${U(112)};right:${U(112)};top:${U(427)};transform:translateY(-50%);display:flex;justify-content:center;align-items:center;gap:${U(6)};white-space:nowrap;
  font:700 ${U(10)}/1 var(--font-pixel);letter-spacing:.1em;text-transform:uppercase;color:var(--gold)}
html[lang="he"] #dpdraft .dptags{font:700 ${U(12.5)}/1 var(--font-body);letter-spacing:.04em}
#dpdraft .dptag{display:inline-flex;gap:${U(4)};align-items:center}
#dpdraft .dptag.el{color:color-mix(in srgb,var(--el) 72%,#fff)}
#dpdraft .dptag.el::before{content:"";width:${U(4)};height:${U(4)};margin-inline-end:${U(3)};background:var(--gold);transform:rotate(45deg)}
#dpdraft .dpg{font-weight:700;font-family:var(--font-body);letter-spacing:0}
/* the texts on the plate */
#dpdraft .dpbody{position:absolute;z-index:2;left:${U(68)};right:${U(68)};top:${U(444)};bottom:${U(129)};display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:${U(3)};font-size:max(11px,${U(12.4)});line-height:1.3}
/* (a long pair of texts is set a touch smaller, so the plate holds every card's lines) */
#dpdraft .dpbody.dense{font-size:max(10.5px,${U(11.4)})}
#dpdraft .dptxt{display:flex;flex-direction:column;gap:${U(5)};align-self:stretch}
#dpdraft .dpcard p{margin:0;font-size:inherit;line-height:inherit;color:var(--ink);text-align:center;text-wrap:pretty}
#dpdraft .dpsec b.dph{color:var(--cap);font-weight:700;margin-inline-end:.35em}
#dpdraft .dpsec b.dph::before{content:"";display:inline-block;width:.5em;height:.5em;margin-inline-end:.45em;background:var(--num);transform:rotate(45deg) translateY(-.08em);box-shadow:0 0 .5em var(--num)}
#dpdraft .dpnum{color:var(--num);font-weight:700}
#dpdraft .dpst{align-self:stretch;margin:0 ${U(-6)};display:flex;justify-content:center;gap:0;padding-top:${U(5)};border-top:1px solid color-mix(in srgb,var(--cap) 40%,transparent)}
#dpdraft .dpst>span{flex:1 1 auto;min-width:0;max-width:${U(80)};padding:0 ${U(4)};display:inline-flex;flex-direction:column;align-items:center;gap:${U(3)};font-size:max(10px,${U(10.4)});line-height:1;color:var(--ink-3);white-space:nowrap}
#dpdraft .dpst>span+span{border-inline-start:1px solid color-mix(in srgb,var(--cap) 30%,transparent)}
#dpdraft .dpst b{font:700 max(11.5px,${U(13.5)})/1 var(--font-body);color:var(--ink-hi)}
#dpdraft .dpft{align-self:stretch;display:flex;flex-wrap:wrap;justify-content:center;align-items:baseline;gap:0 .7em;font-size:max(10.5px,${U(11.2)});line-height:1.25}
#dpdraft .dpmk{color:var(--ink-2)!important;font-size:inherit!important}
#dpdraft .dpflag{color:var(--ok);font-weight:700}
#dpdraft .dpwarn{flex-basis:100%;color:#ff8a7a!important;font-weight:700;font-size:inherit!important}
#dpdraft .dpslot.ult .dpwarn{color:#b02a1a!important}
#dpdraft .dpid{position:absolute;z-index:2;left:0;right:0;top:${U(120)};font-size:10px;color:var(--parch-3);font-family:var(--font-num)}
/* the confirm, under the chosen card (Roy 06.12, later: "the selection confirm needs to be under the card") */
/* the landing (Roy 06.12): a flash of the element's light behind the card and a glint that crosses its face as it comes face on; the
   ultimate's flash is gold, wider, longer, with rays. The glint crosses again when the card is marked. Transform and opacity only. */
#dpdraft .dpburst{position:absolute;inset:-20% -32%;pointer-events:none;opacity:0;animation:dpburst .62s ease-out calc(var(--fd) + 470ms) both;
  background:radial-gradient(ellipse 50% 50% at 50% 50%,#fff 0,color-mix(in srgb,var(--el) 60%,#fff) 20%,color-mix(in srgb,var(--el) 60%,transparent) 44%,transparent 70%)}
#dpdraft .dpslot.ult .dpburst{inset:-30% -56%;animation:dpburstu 1.25s ease-out calc(var(--fd) + 720ms) both;
  background:radial-gradient(ellipse 50% 50% at 50% 50%,#fff 0,#fff3c4 18%,rgba(255,214,110,.75) 36%,color-mix(in srgb,var(--el) 50%,transparent) 54%,transparent 72%)}
#dpdraft .dpslot.ult .dpburst::before{content:"";position:absolute;inset:-12%;background:repeating-conic-gradient(from 0deg,rgba(255,244,200,.6) 0 3deg,transparent 3deg 15deg);
  -webkit-mask:radial-gradient(closest-side,transparent 30%,#000 46%,transparent 96%);mask:radial-gradient(closest-side,transparent 30%,#000 46%,transparent 96%)}
#dpdraft .dpglint{position:absolute;inset:0;z-index:5;overflow:hidden;pointer-events:none;-webkit-mask:${MASK_ALL} center/100% 100% no-repeat;mask:${MASK_ALL} center/100% 100% no-repeat}
#dpdraft .dpglint::before{content:"";position:absolute;top:-20%;bottom:-20%;left:-60%;width:46%;opacity:0;transform:skewX(-18deg);animation:dpglint .58s cubic-bezier(.3,.5,.4,1) calc(var(--fd) + 480ms) both;
  background:linear-gradient(90deg,transparent,rgba(255,250,225,.12) 25%,rgba(255,250,225,.6) 52%,rgba(255,250,225,.1) 70%,transparent)}
#dpdraft .dpslot.ult .dpglint::before{animation-duration:.8s;animation-delay:calc(var(--fd) + 740ms)}
#dpdraft .dpslot.on .dpglint::before{animation:dpglint2 .5s cubic-bezier(.3,.5,.4,1) both}
/* the pick confirmed (Roy 06.12): the marked card rises in a flash, the other two fall away, the window fades (draft.js: .bye) */
#dpdraft.bye{pointer-events:none;animation:dpbye .18s ease-in .3s both}
#dpdraft.bye .dpslot.up:not(.on){animation:dpout .3s cubic-bezier(.5,0,.8,.5) both}
#dpdraft.bye .dpslot.up.on{animation:dpwon .46s cubic-bezier(.2,.8,.3,1) both}
#dpdraft.bye .dpslot.on .dpburst{animation:dpburst2 .46s ease-out both}
#dpdraft .go[hidden]{display:none}
#dpdraft .dpslot>.go{position:absolute;z-index:7;left:50%;top:calc(100% + 8px + var(--gh)/2);min-width:${U(210)};height:var(--gh);padding:0 ${U(18)};border:0;border-radius:var(--gw-rad-btn);cursor:var(--cur-hand,pointer);white-space:nowrap;
  font:700 max(14px,${U(16)})/1 var(--font-body);letter-spacing:.02em;color:#1a0f17;background:var(--gw-gold-bg);box-shadow:var(--gw-gold-ring),var(--gw-glow),0 4px 10px rgba(0,0,0,.6);transform:translate(-50%,-50%);animation:dpgo .34s cubic-bezier(.2,1.2,.4,1) both}
#dpdraft .dpslot>.go:hover{filter:brightness(1.08)}
#dpdraft .dpslot>.go:focus-visible{outline:none;box-shadow:var(--gw-gold-ring),var(--gw-focus)}
#dpdraft .dpslot>.go:active{transform:translate(-50%,calc(-50% + 1px))}
@keyframes dpfade{from{opacity:0}}
@keyframes dpdeal{from{opacity:0;transform:translateY(80px) scale(.86) rotate(calc((var(--i) - 1) * 5deg))}}
/* the turn (Roy 06.12): a small wind-back, the card lifts off the table as it turns, comes round a little too far, rocks back and settles
   (face on at about .5 s; the ultimate's is heavier and slower, face on at about .76 s); cardsfx.js times the landing notes to these */
@keyframes dpflip{0%{transform:translateY(0) translateZ(0) rotateY(-180deg);animation-timing-function:cubic-bezier(.3,0,.6,1)}
  12%{transform:translateY(-5px) translateZ(26px) rotateY(-188deg);animation-timing-function:cubic-bezier(.5,0,.85,.65)}
  40%{transform:translateY(-18px) translateZ(130px) rotateY(-96deg);animation-timing-function:cubic-bezier(.15,.4,.4,1)}
  68%{transform:translateY(-6px) translateZ(34px) rotateY(10deg);animation-timing-function:ease-in-out}
  85%{transform:translateY(0) translateZ(0) rotateY(-3.5deg);animation-timing-function:ease-in-out}
  100%{transform:translateY(0) translateZ(0) rotateY(0deg)}}
@keyframes dpflipu{0%{transform:translateY(0) translateZ(0) rotateY(-180deg);animation-timing-function:cubic-bezier(.3,0,.6,1)}
  17%{transform:translateY(-8px) translateZ(40px) rotateY(-191deg);animation-timing-function:cubic-bezier(.5,0,.85,.65)}
  46%{transform:translateY(-28px) translateZ(190px) rotateY(-94deg);animation-timing-function:cubic-bezier(.15,.4,.4,1)}
  70%{transform:translateY(-8px) translateZ(50px) rotateY(13deg);animation-timing-function:ease-in-out}
  83%{transform:translateY(0) translateZ(0) rotateY(-5deg);animation-timing-function:ease-in-out}
  93%{transform:translateY(0) translateZ(0) rotateY(1.8deg);animation-timing-function:ease-in-out}
  100%{transform:translateY(0) translateZ(0) rotateY(0deg)}}
@keyframes dpglint{0%{opacity:0;transform:translateX(0) skewX(-18deg)}15%,80%{opacity:1}100%{opacity:0;transform:translateX(480%) skewX(-18deg)}}
@keyframes dpglint2{0%{opacity:0;transform:translateX(0) skewX(-18deg)}15%,80%{opacity:.8}100%{opacity:0;transform:translateX(480%) skewX(-18deg)}}
@keyframes dpburst{0%{opacity:0;transform:scale(.5)}22%{opacity:.8}100%{opacity:0;transform:scale(1.25)}}
@keyframes dpburst2{0%{opacity:0;transform:scale(.6)}25%{opacity:.9}100%{opacity:0;transform:scale(1.4)}}
@keyframes dpburstu{0%{opacity:0;transform:scale(.4) rotate(-10deg)}16%{opacity:1}45%{opacity:.75}100%{opacity:0;transform:scale(1.4) rotate(12deg)}}
@keyframes dpout{to{opacity:0;transform:translateY(46px) scale(.9) rotate(calc((var(--i) - 1) * 4deg))}}
@keyframes dpwon{0%{transform:translateY(-8px)}45%{transform:translateY(-16px) scale(1.045)}100%{transform:translateY(-12px) scale(1.02)}}
@keyframes dpbye{to{opacity:0}}
@keyframes dpspin{from{transform:scale(4.2) rotate(0)}to{transform:scale(4.2) rotate(1turn)}}
@keyframes dpbreath{from{opacity:.72}to{opacity:1}}
@keyframes dptwinkle{0%,100%{opacity:0;transform:scale(.4)}50%{opacity:1;transform:scale(1)}}
@keyframes dppop{from{opacity:0;transform:scale(.4)}}
@keyframes dpgo{from{opacity:0;transform:translate(-50%,calc(-50% + 12px)) scale(.9)}}
@media (max-height:900px){#dpdraft{--ik:2;--ch:min(calc(100vh - 126px),calc((100vw - 40px)/2.01));gap:4px;padding:6px}#dpdraft h2{font-size:24px}html[lang="he"] #dpdraft h2{font-size:25px}#dpdraft .dpsub{font-size:13.5px}#dpdraft .dphead{gap:3px}
  #dpdraft .dpbody{bottom:${U(124)};gap:${U(1)};font-size:max(10.5px,${U(12.4)});line-height:1.2}#dpdraft .dptxt{gap:${U(2)}}#dpdraft .dpst{padding-top:${U(3)}}#dpdraft .dpst>span{gap:${U(2)}}#dpdraft .dpbody.dense{font-size:max(10px,${U(11.4)})}#dpdraft .dpfan{display:none}#dpdraft .dprow{gap:${U(62)}}#dpdraft .dpslot.on{transform:translateY(-4px)}}
@media (min-height:1300px){#dpdraft{--ik:4;--ch:min(calc(100vh - 250px),1060px,calc((100vw - 40px)/2.224))}}
@media (prefers-reduced-motion: reduce){#dpdraft,#dpdraft .dpslot,#dpdraft .dpflip,#dpdraft .dpslot .dpburst,#dpdraft .dpslot .dpglint::before,#dpdraft .dpslot>.go,#dpdraft .dpslot.on::after,#dpdraft .dpslot.on .dphalo{animation:none!important}
  #dpdraft .dpslot.up .dprun::before{animation:none}#dpdraft .dpslot.up .dpsks i{animation:none;opacity:.8}#dpdraft .dpslot,#dpdraft .dpslot.up,#dpdraft .dpfan,#dpdraft .dphalo,#dpdraft .dplit,#dpdraft .dpdim{transition:none}#dpdraft .dpslot.on,#dpdraft .dpslot.up:hover{transform:none}}
`;

let styled = false;
export function cardCss() {
  if (styled) return; styled = true;
  const s = document.createElement('style'); s.id = 'dpcards';
  s.textContent = CSS;
  document.head.appendChild(s);
}
