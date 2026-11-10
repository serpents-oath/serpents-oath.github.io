/* The Serpent's Oath setup splash: the drawing (see render.h). Roy 10.11: the logotype floating on the desktop, a gold
   loading bar under it and a small status line, on a see-through window; readable on any wallpaper (soft dark shadows
   under the logo, the bar and the text). Bar as the approved mockup: ~400 x 10 px, dark track, 2 px bronze border, gold
   vertical gradient #f6dc8a -> #c99a3a -> #9a6f22 with a bright leading edge. */
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include "render.h"
#include "splash_assets.h"

#define BASE_LOGO_W 430.0
#define BASE_BAR_W 400.0
#define BASE_BAR_H 10.0
#define BASE_PAD 30.0

static int R(double v) { return (int)floor(v + 0.5); }

void splash_layout(Layout *L, double k) {
  double kmax = (double)LOGO_W / BASE_LOGO_W; /* never scale the logo above its native pixels */
  if (k < 1) k = 1;
  if (k > kmax) k = kmax;
  L->k = k;
  int pad = R(BASE_PAD * k);
  L->lw = R(BASE_LOGO_W * k);
  L->lh = R(BASE_LOGO_W * k * LOGO_H / LOGO_W);
  L->w = L->lw + 2 * pad;
  /* the status font nearest 13 px x k */
  double want = 13 * k, best = 1e9;
  for (int i = 0; i < NFONTS; i++) {
    double d = fabs(FONTS[i].px - want);
    if (d < best) { best = d; L->font = i; }
  }
  const Font *f = &FONTS[L->font];
  L->lx = pad;
  L->ly = pad;
  L->bw = R(BASE_BAR_W * k);
  L->bh = R(BASE_BAR_H * k);
  L->bb = k >= 1.5 ? 3 : 2;
  L->bx = (L->w - L->bw) / 2;
  L->ty = L->ly + L->lh + R(10 * k) + f->ascent;
  L->by = L->ty + R(7 * k);
  L->h = L->by + L->bh + pad;
}

/* ---- pixels ---- */
static void put(Canvas *c, int x, int y, double r, double g, double b, double a) {
  /* source-over, colour 0..1 not premultiplied, a 0..1 */
  if (x < 0 || y < 0 || x >= c->w || y >= c->h || a <= 0) return;
  if (a > 1) a = 1;
  uint8_t *p = c->px + 4 * (y * c->w + x);
  double ia = 1 - a;
  p[0] = (uint8_t)R(b * a * 255 + p[0] * ia);
  p[1] = (uint8_t)R(g * a * 255 + p[1] * ia);
  p[2] = (uint8_t)R(r * a * 255 + p[2] * ia);
  p[3] = (uint8_t)R(a * 255 + p[3] * ia);
}

/* separable box blur (3 passes ~ gaussian) of a float mask, radius r */
static void blur(float *m, int w, int h, int r) {
  if (r < 1) return;
  float *t = malloc(sizeof(float) * (w > h ? w : h));
  for (int pass = 0; pass < 3; pass++) {
    for (int y = 0; y < h; y++) {
      float *row = m + y * w; double s = 0;
      for (int x = -r; x <= r; x++) s += (x >= 0 && x < w) ? row[x] : 0;
      for (int x = 0; x < w; x++) {
        t[x] = (float)(s / (2 * r + 1));
        int a = x - r, b = x + r + 1;
        if (a >= 0) s -= row[a];
        if (b < w) s += row[b];
      }
      memcpy(row, t, sizeof(float) * w);
    }
    for (int x = 0; x < w; x++) {
      double s = 0;
      for (int y = -r; y <= r; y++) s += (y >= 0 && y < h) ? m[y * w + x] : 0;
      for (int y = 0; y < h; y++) {
        t[y] = (float)(s / (2 * r + 1));
        int a = y - r, b = y + r + 1;
        if (a >= 0) s -= m[a * w + x];
        if (b < h) s += m[b * w + x];
      }
      for (int y = 0; y < h; y++) m[y * w + x] = t[y];
    }
  }
  free(t);
}

/* a dark shadow from a mask (blurred, offset by dy), under what is drawn next */
static void shadow(Canvas *c, float *m, int r, int dy, double alpha) {
  blur(m, c->w, c->h, r);
  for (int y = 0; y < c->h; y++)
    for (int x = 0; x < c->w; x++) {
      int sy = y - dy;
      if (sy < 0 || sy >= c->h) continue;
      float v = m[sy * c->w + x];
      if (v > 0.002f) put(c, x, y, 0.02, 0.015, 0.01, v * alpha);
    }
}

/* the logo, area-resampled from its native pixels to L->lw x L->lh (premultiplied, so soft edges stay right) */
static void draw_logo(Canvas *c, const Layout *L, float *mask) {
  int dw = L->lw, dh = L->lh;
  double sx = (double)LOGO_W / dw, sy = (double)LOGO_H / dh;
  float *hz = calloc((size_t)dw * LOGO_H * 4, sizeof(float));
  for (int y = 0; y < LOGO_H; y++)
    for (int x = 0; x < dw; x++) {
      double a = x * sx, b = a + sx, acc[4] = {0, 0, 0, 0};
      for (int i = (int)a; i < b && i < LOGO_W; i++) {
        double wgt = fmin(b, i + 1) - fmax(a, i);
        const uint8_t *p = LOGO_BGRA + 4 * (y * LOGO_W + i);
        for (int ch = 0; ch < 4; ch++) acc[ch] += p[ch] * wgt;
      }
      for (int ch = 0; ch < 4; ch++) hz[4 * (y * dw + x) + ch] = (float)(acc[ch] / sx);
    }
  for (int y = 0; y < dh; y++)
    for (int x = 0; x < dw; x++) {
      double a = y * sy, b = a + sy, acc[4] = {0, 0, 0, 0};
      for (int i = (int)a; i < b && i < LOGO_H; i++) {
        double wgt = fmin(b, i + 1) - fmax(a, i);
        for (int ch = 0; ch < 4; ch++) acc[ch] += hz[4 * (i * dw + x) + ch] * wgt;
      }
      int X = L->lx + x, Y = L->ly + y;
      uint8_t *p = c->px + 4 * (Y * c->w + X);
      double sa = acc[3] / sy / 255, ia = 1 - sa;
      for (int ch = 0; ch < 4; ch++) p[ch] = (uint8_t)R(acc[ch] / sy + p[ch] * ia);
      if (mask) mask[Y * c->w + X] = (float)sa;
    }
  free(hz);
}

/* coverage of a rounded rectangle at pixel (x, y), 4x4 supersampled */
static double rrect(int x, int y, double x0, double y0, double x1, double y1, double rad) {
  int in = 0;
  for (int j = 0; j < 4; j++)
    for (int i = 0; i < 4; i++) {
      double px = x + (i + 0.5) / 4, py = y + (j + 0.5) / 4;
      if (px < x0 || px > x1 || py < y0 || py > y1) continue;
      double cx = px < x0 + rad ? x0 + rad : px > x1 - rad ? x1 - rad : px;
      double cy = py < y0 + rad ? y0 + rad : py > y1 - rad ? y1 - rad : py;
      if ((px - cx) * (px - cx) + (py - cy) * (py - cy) <= rad * rad) in++;
    }
  return in / 16.0;
}

void splash_render_base(Canvas *c, const Layout *L) {
  memset(c->px, 0, (size_t)c->w * c->h * 4);
  float *m = calloc((size_t)c->w * c->h, sizeof(float));
  /* logo shadow: draw the logo once into a scratch canvas just for its alpha, then shadow, then the logo */
  Canvas tmp = { c->w, c->h, calloc((size_t)c->w * c->h, 4) };
  draw_logo(&tmp, L, m);
  free(tmp.px);
  shadow(c, m, R(5 * L->k), R(3 * L->k), 0.5);
  /* bar shadow: a soft dark halo around the bar, so it reads on a light wallpaper too */
  memset(m, 0, sizeof(float) * c->w * c->h);
  double g = 2 * L->k;
  for (int y = L->by - 8; y < L->by + L->bh + 8; y++)
    for (int x = L->bx - 8; x < L->bx + L->bw + 8; x++)
      if (x >= 0 && y >= 0 && x < c->w && y < c->h)
        m[y * c->w + x] = (float)rrect(x, y, L->bx - g, L->by - g, L->bx + L->bw + g, L->by + L->bh + g, 3 * L->k);
  shadow(c, m, R(3 * L->k), R(1 * L->k), 0.55);
  free(m);
  draw_logo(c, L, NULL);
}

/* ---- text ---- */
static const Glyph *glyph(const Font *f, uint16_t ch) {
  for (int i = 0; i < f->nglyph; i++) if (f->g[i].ch == ch) return &f->g[i];
  for (int i = 0; i < f->nglyph; i++) if (f->g[i].ch == '?') return &f->g[i];
  return &f->g[0];
}
static int text_width(const Font *f, const uint16_t *s) {
  int a = 0;
  for (; *s; s++) a += glyph(f, *s)->adv16;
  return (a + 8) / 16;
}
/* glyph coverage into a mask at baseline (x, y) */
static void text_mask(float *m, int w, int h, const Font *f, const uint16_t *s, int x, int y) {
  int pen16 = x * 16;
  for (; *s; s++) {
    const Glyph *g = glyph(f, *s);
    int gx = (pen16 + 8) / 16 + g->x0, gy = y + g->y0;
    for (int j = 0; j < g->h; j++)
      for (int i = 0; i < g->w; i++) {
        int X = gx + i, Y = gy + j;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        float v = f->cov[g->off + j * g->w + i] / 255.0f;
        if (v > m[Y * w + X]) m[Y * w + X] = v;
      }
    pen16 += g->adv16;
  }
}

static double mix(double a, double b, double t) { return a + (b - a) * t; }

void splash_render_frame(Canvas *c, const Canvas *base, const Layout *L, double p, const uint16_t *status, int pct) {
  memcpy(c->px, base->px, (size_t)c->w * c->h * 4);
  if (p < 0) p = 0;
  if (p > 1) p = 1;
  double k = L->k, rad = 2 * k;
  int b = L->bb;
  double x0 = L->bx, y0 = L->by, x1 = L->bx + L->bw, y1 = L->by + L->bh;
  double ix0 = x0 + b, iy0 = y0 + b, ix1 = x1 - b, iy1 = y1 - b;
  double fx = ix0 + (ix1 - ix0) * p; /* the fill's right edge */
  /* bronze border, dark track */
  for (int y = L->by - 1; y <= L->by + L->bh; y++)
    for (int x = L->bx - 1; x <= L->bx + L->bw; x++) {
      double o = rrect(x, y, x0, y0, x1, y1, rad);
      if (o <= 0) continue;
      double t = (y + 0.5 - y0) / (y1 - y0); /* bronze, a little lighter on top */
      put(c, x, y, mix(0.62, 0.42, t), mix(0.48, 0.30, t), mix(0.24, 0.13, t), o);
      double in = rrect(x, y, ix0, iy0, ix1, iy1, rad > 1 ? rad - 1 : 0);
      if (in > 0) put(c, x, y, 0.075, 0.063, 0.043, in);
      /* the gold fill: vertical gradient #f6dc8a -> #c99a3a -> #9a6f22 */
      if (in > 0 && x < fx) {
        double cov = fmin(1, fx - x) * in;
        double v = (y + 0.5 - iy0) / (iy1 - iy0);
        double r, g, bl;
        if (v < 0.5) { double u = v / 0.5; r = mix(0xf6, 0xc9, u); g = mix(0xdc, 0x9a, u); bl = mix(0x8a, 0x3a, u); }
        else { double u = (v - 0.5) / 0.5; r = mix(0xc9, 0x9a, u); g = mix(0x9a, 0x6f, u); bl = mix(0x3a, 0x22, u); }
        put(c, x, y, r / 255, g / 255, bl / 255, cov);
      }
    }
  /* the bright leading edge with a soft glow */
  if (p > 0.002) {
    double ew = 2 * k, gr = 5 * k;
    for (int y = (int)(y0 - gr); y <= (int)(y1 + gr); y++)
      for (int x = (int)(fx - ew - gr); x <= (int)(fx + gr); x++) {
        double px = x + 0.5, py = y + 0.5;
        double dx = px < fx - ew ? fx - ew - px : px > fx ? px - fx : 0;
        double dy = py < y0 + 1 ? y0 + 1 - py : py > y1 - 1 ? py - (y1 - 1) : 0;
        double d = sqrt(dx * dx + dy * dy);
        if (d < 0.5) put(c, x, y, 1.0, 0.97, 0.84, 1);
        else put(c, x, y, 1.0, 0.86, 0.47, 0.5 * exp(-(d / (0.55 * gr)) * (d / (0.55 * gr))));
      }
  }
  /* status line (left) and percent (right), pale gold on a dark shadow */
  const Font *f = &FONTS[L->font];
  float *m = calloc((size_t)c->w * c->h, sizeof(float));
  uint16_t num[8]; int n = 0;
  if (pct >= 0) {
    if (pct > 100) pct = 100;
    char tmp[8]; int t = 0, v = pct;
    do { tmp[t++] = (char)('0' + v % 10); v /= 10; } while (v);
    while (t) num[n++] = (uint16_t)tmp[--t];
    num[n++] = '%';
  }
  num[n] = 0;
  if (status) text_mask(m, c->w, c->h, f, status, L->bx, L->ty);
  if (n) text_mask(m, c->w, c->h, f, num, L->bx + L->bw - text_width(f, num), L->ty);
  float *sm = malloc(sizeof(float) * c->w * c->h);
  memcpy(sm, m, sizeof(float) * c->w * c->h);
  /* a 1 px dark outline (dilated mask) + a soft drop shadow: readable on white and on black */
  float *ol = calloc((size_t)c->w * c->h, sizeof(float));
  for (int y = 1; y < c->h - 1; y++)
    for (int x = 1; x < c->w - 1; x++) {
      float v = 0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { float q = m[(y + j) * c->w + x + i]; if (q > v) v = q; }
      ol[y * c->w + x] = v;
    }
  shadow(c, sm, R(2 * k), R(1 * k), 0.85);
  for (int i = 0; i < c->w * c->h; i++) if (ol[i] > 0) put(c, i % c->w, i / c->w, 0.04, 0.03, 0.02, ol[i] * 0.55);
  int split = L->bx + L->bw - (n ? text_width(f, num) : 0);
  for (int i = 0; i < c->w * c->h; i++)
    if (m[i] > 0) {
      int x = i % c->w;
      if (n && x >= split) put(c, x, i / c->w, 1.0, 0.86, 0.50, m[i]);   /* percent: gold */
      else put(c, x, i / c->w, 0.96, 0.91, 0.76, m[i]);                   /* status: pale parchment */
    }
  free(ol); free(sm); free(m);
}
