// A pixel-art gorgoneion (Medusa's head with its crown of snakes on a bronze shield), drawn pixel by pixel so it stays
// crisp when the canvas is scaled with image-rendering: pixelated. The launcher's CAMPAIGN medallion (option 7, v31b;
// from the launcher mock-ups, mockups/launcher/shared/gorgon.js). medal.js animates it.
// SO_GORGON.draw(canvas, { pal: 'bronze' | 'stone', t: seconds, glow: 0..1, shield: bool })
(() => {
  'use strict';
  const PAL = {
    bronze: { skin: '#eac184', mid: '#c98e48', dk: '#8a5726', out: '#2a160c', white: '#f8f0dc', iris: '#34d1bf', irisDim: '#1f7d72', mouth: '#4a0f12', tongue: '#d0423e', fang: '#fff6e0',
      s1: '#86b04e', s2: '#5b8a36', sdk: '#1d3014', sbelly: '#c9d77a', seye: '#ff6a4a',
      rimHi: '#ffe39a', rim: '#e2ad48', rimMid: '#b87a2c', rimDk: '#6b4024', band: '#8e5a24', field: '#4a2a14', fieldHi: '#6e4220', rivet: '#fff1b8', line: '#22120a' },
    stone: { skin: '#e9e2d2', mid: '#cbbfa6', dk: '#9d8f76', out: '#6a5d4a', white: '#f6f1e6', iris: '#3fb0a2', irisDim: '#6f958c', mouth: '#7b5a4a', tongue: '#b4685a', fang: '#fbf8f0',
      s1: '#e3dac6', s2: '#cdc1a8', sdk: '#6e604c', sbelly: '#f3eee2', seye: '#6e604c', noTongue: true },
  };
  function draw(cv, o = {}) {
    const W = cv.width, H = cv.height, P = PAL[o.pal || 'bronze'], t = o.t || 0, glow = o.glow || 0;
    const buf = new Map();
    const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
    const put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return; buf.set(y * W + x, c); };
    const disc = (cx, cy, r, c) => { for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + .2) put(x, y, c); };
    const cx = W / 2 - .5, cy = H / 2 - .5;
    // ---- the shield (option 2)
    if (o.shield) {
      const R = W / 2 - 1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), lit = Math.cos(a + 2.36); // light from the top left
        let c = null;
        if (r > R + .5) continue;
        if (r > R - 1) c = P.line;
        else if (r > R - 4.5) c = lit > .55 ? P.rimHi : lit > -.2 ? P.rim : lit > -.7 ? P.rimMid : P.rimDk;
        else if (r > R - 5.5) c = P.line;
        else if (r > R - 9.5) c = lit > .3 ? P.rimMid : P.band;
        else if (r > R - 10.5) c = P.line;
        else c = (r < R * .55 && lit > 0) || (lit > .6 && r < R - 12) ? P.fieldHi : P.field;
        put(x, y, c);
      }
      for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, rr = R - 7.5; const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr; put(x, y, P.rivet); put(x + 1, y, P.rimDk); put(x, y + 1, P.rimDk); }
      // a few hammer marks on the field
      for (let i = 0; i < 26; i++) { const a = i * 2.39996, rr = 6 + (i * 7.3) % (R - 18); put(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, i % 2 ? P.fieldHi : P.line); }
    }
    // ---- the head; S scales it into the canvas (a 48 px design)
    const S = (o.shield ? (W - 22) : W * .82) / 48, gx = cx, gy = cy + 1 * S;
    // snakes: [angle (deg, 0 = right, -90 = up), length]
    const snakes = [[-176, 13], [-158, 15], [-140, 16], [-121, 17], [-102, 17], [-84, 17], [-65, 17], [-46, 16], [-27, 15], [-8, 13], [150, 11], [30, 11]];
    const body = [];
    snakes.forEach(([deg, L], i) => {
      const a = deg * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), px = -uy, py = ux, ph = i * 1.7;
      const pts = [];
      for (let s = 0; s <= L; s += .5) { const k = s / L, w = Math.sin(s * .55 + ph + t * 3.2) * 2.6 * Math.min(1, k * 1.6); pts.push([(gx + (ux * (9 + s) + px * w) * S), (gy + (uy * (9.5 + s) + py * w) * S), k]); }
      body.push({ pts, c: i % 2 ? P.s2 : P.s1, ux, uy, px, py, L, ph });
    });
    for (const b of body) for (const [x, y, k] of b.pts) disc(x, y, (k < .65 ? 2.1 : 1.6) * S, P.sdk);
    for (const b of body) for (const [x, y, k] of b.pts) disc(x, y, (k < .65 ? 1.2 : .8) * S, b.c);
    for (const b of body) { // belly highlight + head with eye and tongue
      for (const [x, y, k] of b.pts) if (k > .2 && k < .8) put(x - b.px * S * .9, y - b.py * S * .9, P.sbelly);
      const [hx, hy] = b.pts[b.pts.length - 1]; const d = [b.pts[b.pts.length - 1][0] - b.pts[b.pts.length - 3][0], b.pts[b.pts.length - 1][1] - b.pts[b.pts.length - 3][1]], dl = Math.hypot(...d) || 1, fx = d[0] / dl, fy = d[1] / dl;
      disc(hx, hy, 2.6 * S, P.sdk); disc(hx, hy, 1.7 * S, b.c); put(hx + fx * S * .6 - fy * S, hy + fy * S * .6 + fx * S, P.seye); put(hx + fx * S * .6 + fy * S, hy + fy * S * .6 - fx * S, P.seye);
      if (!P.noTongue && Math.sin(t * 5 + b.ph * 3) > .2) for (let q = 1; q <= 2; q++) put(hx + fx * (2.6 + q) * S, hy + fy * (2.6 + q) * S, P.tongue);
    }
    // face
    const fe = (rx, ry, fn) => { for (let y = Math.floor(gy - ry * S - 1); y <= gy + ry * S + 1; y++) for (let x = Math.floor(gx - rx * S - 1); x <= gx + rx * S + 1; x++) { const u = (x - gx) / (rx * S), v = (y - gy) / (ry * S); if (u * u + v * v <= 1) fn(x, y, u, v); } };
    fe(11.2, 12.2, (x, y) => put(x, y, P.out));
    fe(10.2, 11.2, (x, y, u, v) => put(x, y, u + v * .9 > .75 ? P.dk : u + v * .8 > .2 ? P.mid : P.skin));
    const R = (x, y, w, h, c) => { for (let j = 0; j < h * S; j++) for (let i = 0; i < w * S; i++) put(gx + x * S + i, gy + y * S + j, c); };
    // the wild hair line over the brow
    for (let i = -9; i <= 9; i += 3) R(i - 1, -11 + Math.abs(i) * .12, 3, 2, P.sdk);
    // brows, frowning
    for (let i = 0; i < 5; i++) { R(-8 + i, -5 + i * .45, 1, 1.4, P.out); R(7 - i, -5 + i * .45, 1, 1.4, P.out); }
    // eyes
    R(-8, -3, 5, 3, P.out); R(4, -3, 5, 3, P.out); R(-7.5, -2.5, 4, 2, P.white); R(4.5, -2.5, 4, 2, P.white);
    const ic = glow > .05 ? P.iris : P.irisDim; R(-6.5, -2.5, 2, 2, ic); R(5.5, -2.5, 2, 2, ic);
    if (glow > .05) { const g = hex(P.iris); for (const [ex] of [[-5.5], [6.5]]) for (let r = 2; r <= 5; r++) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = Math.round(gx + (ex + Math.cos(a) * r) * S), y = Math.round(gy + (-1.5 + Math.sin(a) * r * .7) * S), key = y * W + x;
      if (!buf.has(key)) continue; const c = hex(buf.get(key)), m = glow * (1 - r / 6) * .55; buf.set(key, '#' + c.map((v, j) => Math.round(v + (g[j] - v) * m).toString(16).padStart(2, '0')).join('')); } }
    // nose and cheeks
    R(-.5, -1, 1.5, 5, P.mid); R(-2, 3.5, 1, 1, P.dk); R(1.5, 3.5, 1, 1, P.dk); R(-1, 4, 3, 1, P.mid);
    R(-9, 2, 3, 2, P.mid); R(7, 2, 3, 2, P.mid);
    // the grin: lips, fangs, the tongue out
    R(-6, 6, 13, 1, P.out); R(-6, 7, 13, 3, P.mouth); R(-6, 10, 13, 1, P.out); R(-7, 6, 1, 3, P.out); R(7, 6, 1, 3, P.out);
    R(-5, 7, 1, 2.5, P.fang); R(5, 7, 1, 2.5, P.fang); R(-3, 7, 1, 1, P.fang); R(3, 7, 1, 1, P.fang);
    R(-1.5, 8, 4, 4.5, P.tongue); R(-1.5, 12.5, 1.5, 1.5, P.tongue); R(1, 12.5, 1.5, 1.5, P.tongue); R(0, 9, 1, 2.5, P.mouth);
    // the knot of two snakes under the chin
    for (let s = 0; s <= 12; s += .5) { const x = (s - 6) * 1.3, y = 13.5 + Math.sin(s * .9 + t * 2) * 1.6; disc(gx + x * S, gy + y * S, 1.8 * S, P.sdk); }
    for (let s = 0; s <= 12; s += .5) { const x = (s - 6) * 1.3, y = 13.5 + Math.sin(s * .9 + t * 2) * 1.6; disc(gx + x * S, gy + y * S, .9 * S, s < 6 ? P.s1 : P.s2); }
    // write out
    const ctx = cv.getContext('2d'), img = ctx.createImageData(W, H), d = img.data;
    for (const [k, c] of buf) { const [r, g, b] = hex(c); d[k * 4] = r; d[k * 4 + 1] = g; d[k * 4 + 2] = b; d[k * 4 + 3] = 255; }
    ctx.putImageData(img, 0, 0);
  }
  window.SO_GORGON = { draw };
})();
