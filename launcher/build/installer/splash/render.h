/* The Serpent's Oath setup splash: the drawing, with no Windows in it (splashwin.c puts it on screen, preview.c draws
   the same pixels on Linux for the preview PNG). Pixels are premultiplied BGRA, top-down: what UpdateLayeredWindow
   takes. */
#ifndef SPLASH_RENDER_H
#define SPLASH_RENDER_H
#include <stdint.h>

typedef struct { int w, h; uint8_t *px; } Canvas;

typedef struct {
  double k;                 /* the screen's scale (1 at 96 dpi), clamped to what the native logo allows */
  int w, h;                 /* the window */
  int lx, ly, lw, lh;       /* the logo */
  int bx, by, bw, bh, bb;   /* the bar (outer box) and its border width */
  int ty;                   /* the status line's baseline */
  int font;                 /* index into FONTS */
} Layout;

void splash_layout(Layout *L, double k);
/* the parts that never change: the logo, its shadow, the bar's shadow (base->px is L->w x L->h, cleared here) */
void splash_render_base(Canvas *base, const Layout *L);
/* one frame: base + the bar at progress 0..1 + the status line (UTF-16, 0-terminated) + "NN%" (pct < 0: none) */
void splash_render_frame(Canvas *out, const Canvas *base, const Layout *L, double progress, const uint16_t *status, int pct);

#endif
