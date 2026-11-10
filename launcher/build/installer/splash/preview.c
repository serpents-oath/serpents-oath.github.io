/* Linux preview of the setup splash: the same drawing code as the plugin (render.c), written out as raw premultiplied
   BGRA so preview.py can put it over a desktop-like picture.  preview OUT.raw SCALE PROGRESS PCT "STATUS" */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "render.h"

int main(int argc, char **argv) {
  if (argc < 6) { fprintf(stderr, "usage: preview OUT.raw SCALE PROGRESS PCT STATUS\n"); return 2; }
  Layout L; splash_layout(&L, atof(argv[2]));
  Canvas base = { L.w, L.h, malloc((size_t)L.w * L.h * 4) }, out = { L.w, L.h, malloc((size_t)L.w * L.h * 4) };
  splash_render_base(&base, &L);
  /* status: UTF-8 -> UTF-16 (BMP only: enough for "..." and the ellipsis) */
  uint16_t s[256]; int n = 0; const unsigned char *u = (const unsigned char *)argv[5];
  while (*u && n < 255) {
    if (*u < 0x80) s[n++] = *u++;
    else if ((*u & 0xe0) == 0xc0) { s[n++] = (uint16_t)(((u[0] & 0x1f) << 6) | (u[1] & 0x3f)); u += 2; }
    else { s[n++] = (uint16_t)(((u[0] & 0x0f) << 12) | ((u[1] & 0x3f) << 6) | (u[2] & 0x3f)); u += 3; }
  }
  s[n] = 0;
  splash_render_frame(&out, &base, &L, atof(argv[3]), s, atoi(argv[4]));
  FILE *f = fopen(argv[1], "wb");
  fwrite(out.px, 4, (size_t)L.w * L.h, f); fclose(f);
  printf("%d %d\n", L.w, L.h);
  return 0;
}
