/* SplashWin: the NSIS plugin behind the launcher setup's splash (Roy 10.11). Instead of the setup wizard, a frameless
   see-through window: the logotype floating on the desktop with a gold loading bar and a small English status line
   under it (the drawing is render.c, the same code the Linux preview uses).

   How it is used (launcher-setup.nsi):
     .onGUIInit      SplashWin::Show "Installing<ellipsis>"   hides the setup's own window and shows the splash
     end of Install  SplashWin::Done "Ready! ..."              bar to 100%, that text, no longer topmost
   The splash closes itself (a short fade) when the setup's window goes away (the plugin's GUI-unload callback).
   Silent runs never reach .onGUIInit, so they never show it there.

   Launcher 1.7.6 (Roy 13.11: the launcher's self-update closed the launcher and nothing came back): the silent
   self-update (/S /RELAUNCH) shows it too, "standalone": a silent setup has no window of its own (hwndParent NULL), so
     install section  SplashWin::Show "Updating<ellipsis>"   the splash alone (nothing to hide, nothing to follow)
                      SplashWin::Progress "NN"              the setup's own milestones (the bar also creeps on between them)
                      SplashWin::Done "..."                 as above
   and it closes when the setup ends (the plugin's unload callback). Closing it by hand is ignored there: the update
   must not be cut off half way (it can be minimized).

   - per-pixel alpha: a WS_EX_LAYERED window filled with UpdateLayeredWindow from a premultiplied 32-bit DIB;
   - its own thread and message loop, so the splash keeps animating whatever the setup's threads are doing;
   - progress: read from the setup's own (hidden) install-page progress bar (control 1004 in the inner dialog);
   - centred on the monitor under the mouse, scaled by the system DPI (the setup is DPI-aware), topmost while
     installing, in the taskbar with the setup's icon (resource 103) and title, draggable;
   - closing it (Alt+F4, the taskbar's "Close window") is passed on to the setup's window, which decides exactly as it
     did with the wizard; if the setup's window does not answer within 3 s (hung), the player is asked whether to end
     the setup, so the splash never takes the way out away.
   Unicode, x64 (Target amd64-unicode). Build: build-plugin.sh. */
#define WIN32_LEAN_AND_MEAN
#define UNICODE
#define _UNICODE
#include <windows.h>
#include <commctrl.h>
#include <stdlib.h>
#include <string.h>
#include "render.h"

/* ---- the NSIS plugin interface (NSIS 3, pluginapi.h) ---- */
typedef struct _stack_t { struct _stack_t *next; WCHAR text[1]; } stack_t;
enum NSPIM { NSPIM_UNLOAD, NSPIM_GUIUNLOAD };
typedef UINT_PTR (*NSISPLUGINCALLBACK)(enum NSPIM);
typedef struct {
  void *exec_flags;
  int (__stdcall *ExecuteCodeSegment)(int, HWND);
  void (__stdcall *validate_filename)(LPWSTR);
  int (__stdcall *RegisterPluginCallback)(HMODULE, NSISPLUGINCALLBACK);
} extra_parameters;
#define PLUGINFN(name) __declspec(dllexport) void __cdecl name(HWND hwndParent, int string_size, LPWSTR variables, \
                                                               stack_t **stacktop, extra_parameters *extra)

static int popstr(stack_t **st, WCHAR *out, int n) {
  stack_t *t = st ? *st : NULL;
  out[0] = 0;
  if (!t) return 1;
  lstrcpynW(out, t->text, n);
  *st = t->next;
  GlobalFree((HGLOBAL)t);
  return 0;
}

/* ---- state shared between the setup's threads and the splash thread ---- */
#define WM_SPLASH_CLOSE (WM_APP + 1)
#define WM_SPLASH_DONE (WM_APP + 2)
static HINSTANCE g_inst;
static HWND g_parent, g_wnd;
static HANDLE g_thread, g_ready;
static CRITICAL_SECTION g_cs;
static WCHAR g_status[256];
static volatile LONG g_done, g_closing;
static int g_standalone; /* a silent setup: no setup window to hide or follow (1.7.6) */

static Layout L;
static Canvas g_base, g_frame;
static HDC g_memdc;
static HBITMAP g_dib;
static void *g_bits;
static POINT g_pos;
static double g_shown, g_target, g_creep;
static int g_alpha, g_lastpct = -2, g_lastpx = -1, g_lastalpha = -1;
static HWND g_prog;

static void paint(void) {
  uint16_t s[256];
  EnterCriticalSection(&g_cs);
  for (int i = 0; i < 256; i++) { s[i] = (uint16_t)g_status[i]; if (!s[i]) break; }
  LeaveCriticalSection(&g_cs);
  s[255] = 0;
  int pct = (int)(g_shown * 100 + 1e-6);
  splash_render_frame(&g_frame, &g_base, &L, g_shown, s, pct);
  memcpy(g_bits, g_frame.px, (size_t)L.w * L.h * 4);
  SIZE sz = { L.w, L.h };
  POINT zero = { 0, 0 };
  BLENDFUNCTION bf = { AC_SRC_OVER, 0, (BYTE)g_alpha, AC_SRC_ALPHA };
  UpdateLayeredWindow(g_wnd, NULL, &g_pos, &sz, g_memdc, &zero, 0, &bf, ULW_ALPHA);
}

static void poll_progress(void) {
  if (g_standalone) return; /* (FindWindowEx with no parent would search the whole desktop) */
  if (!g_prog || !IsWindow(g_prog)) {
    HWND inner = FindWindowExW(g_parent, NULL, L"#32770", NULL);
    g_prog = inner ? GetDlgItem(inner, 1004) : NULL;
  }
  if (!g_prog) return;
  DWORD_PTR pos = 0, hi = 0;
  if (!SendMessageTimeoutW(g_prog, PBM_GETPOS, 0, 0, SMTO_ABORTIFHUNG, 100, &pos)) return;
  if (!SendMessageTimeoutW(g_prog, PBM_GETRANGE, FALSE, 0, SMTO_ABORTIFHUNG, 100, &hi) || (LONG)hi <= 0) return;
  double t = (double)(LONG)pos / (double)(LONG)hi;
  if (t > 1) t = 1;
  if (t > g_target) g_target = t;
  if (t > 0 && g_creep == 0) g_creep = t;
}

/* the setup's own window out of sight: see-through already (Show), and also hidden and off-screen whenever the setup
   shows or places it again (where the see-through does not take, e.g. no desktop composition) */
static void hide_parent(void) {
  RECT r;
  if (GetWindowRect(g_parent, &r) && r.left > -30000)
    SetWindowPos(g_parent, NULL, -32000, -32000, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS);
  if (IsWindowVisible(g_parent)) ShowWindowAsync(g_parent, SW_HIDE);
}

static LRESULT CALLBACK wndproc(HWND h, UINT m, WPARAM w, LPARAM l) {
  switch (m) {
  case WM_TIMER: {
    if (!g_standalone && !g_closing && !IsWindow(g_parent)) g_closing = 1;
    if (!g_standalone && !g_closing && g_parent) hide_parent();
    if (g_closing) {
      g_alpha -= 40;
      if (g_alpha <= 0) { DestroyWindow(h); return 0; }
    } else if (g_alpha < 255) {
      g_alpha += 32;
      if (g_alpha > 255) g_alpha = 255;
    }
    if (g_done) g_target = 1;
    else {
      poll_progress();
      /* NSIS moves its bar per install instruction, so it stands still while one big file (the launcher's exe, its
         app.asar) is unpacked: once the install has started, the bar also creeps on by itself (towards 90%, ever
         slower), and the real progress takes over whenever it is ahead; never while the setup asks something (its
         window is disabled under the question box) */
      if ((g_target > 0 || g_creep > 0) && (g_standalone || IsWindowEnabled(g_parent))) {
        g_creep += (0.9 - g_creep) * (16.0 / 6000.0);
        if (g_creep > g_target) g_target = g_creep;
      }
    }
    if (g_shown < g_target) {
      double step = (g_target - g_shown) * 0.12;
      if (step < 0.004) step = 0.004;
      g_shown = g_shown + step > g_target ? g_target : g_shown + step;
    }
    int px = (int)(g_shown * L.bw * 4), pct = (int)(g_shown * 100 + 1e-6);
    if (px != g_lastpx || pct != g_lastpct || g_alpha != g_lastalpha) {
      g_lastpx = px; g_lastpct = pct; g_lastalpha = g_alpha;
      paint();
    }
    return 0;
  }
  case WM_SPLASH_DONE:
    SetWindowPos(h, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
    g_lastpct = -2;
    return 0;
  case WM_SPLASH_CLOSE:
    g_closing = 1;
    return 0;
  case WM_NCHITTEST:
    return HTCAPTION; /* drag it anywhere */
  case WM_CLOSE: {
    /* Alt+F4 / taskbar close: the setup's own window decides, exactly as with the wizard */
    DWORD_PTR r;
    if (g_closing || g_standalone) return 0;
    if (IsWindow(g_parent) && SendMessageTimeoutW(g_parent, WM_NULL, 0, 0, SMTO_ABORTIFHUNG, 3000, &r)) {
      PostMessageW(g_parent, WM_CLOSE, 0, 0);
      return 0;
    }
    WCHAR title[256];
    GetWindowTextW(h, title, 256);
    if (MessageBoxW(h, L"Setup is not responding. End it now?", title,
                    MB_YESNO | MB_ICONWARNING | MB_TOPMOST | MB_DEFBUTTON2) == IDYES)
      TerminateProcess(GetCurrentProcess(), 1);
    return 0;
  }
  case WM_DESTROY:
    KillTimer(h, 1);
    PostQuitMessage(0);
    return 0;
  }
  return DefWindowProcW(h, m, w, l);
}

static DWORD WINAPI splash_thread(LPVOID arg) {
  (void)arg;
  /* where and how big: the monitor under the mouse, the system DPI */
  HDC sdc = GetDC(NULL);
  double k = GetDeviceCaps(sdc, LOGPIXELSX) / 96.0;
  ReleaseDC(NULL, sdc);
  splash_layout(&L, k);
  POINT cur;
  GetCursorPos(&cur);
  MONITORINFO mi = { sizeof mi };
  GetMonitorInfoW(MonitorFromPoint(cur, MONITOR_DEFAULTTOPRIMARY), &mi);
  g_pos.x = mi.rcWork.left + (mi.rcWork.right - mi.rcWork.left - L.w) / 2;
  g_pos.y = mi.rcWork.top + (mi.rcWork.bottom - mi.rcWork.top - L.h) / 2;

  g_base.w = g_frame.w = L.w;
  g_base.h = g_frame.h = L.h;
  g_base.px = malloc((size_t)L.w * L.h * 4);
  g_frame.px = malloc((size_t)L.w * L.h * 4);
  BITMAPINFO bi = { { sizeof(BITMAPINFOHEADER), L.w, -L.h, 1, 32, BI_RGB } };
  HDC dc = GetDC(NULL);
  g_memdc = CreateCompatibleDC(dc);
  g_dib = CreateDIBSection(dc, &bi, DIB_RGB_COLORS, &g_bits, NULL, 0);
  ReleaseDC(NULL, dc);
  if (!g_base.px || !g_frame.px || !g_dib) { SetEvent(g_ready); return 1; }
  SelectObject(g_memdc, g_dib);
  splash_render_base(&g_base, &L);

  HINSTANCE exe = GetModuleHandleW(NULL);
  WNDCLASSEXW wc = { sizeof wc };
  wc.lpfnWndProc = wndproc;
  wc.hInstance = g_inst;
  wc.hCursor = LoadCursorW(NULL, (LPCWSTR)IDC_APPSTARTING);
  wc.hIcon = (HICON)LoadImageW(exe, MAKEINTRESOURCEW(103), IMAGE_ICON, GetSystemMetrics(SM_CXICON), GetSystemMetrics(SM_CYICON), 0);
  wc.hIconSm = (HICON)LoadImageW(exe, MAKEINTRESOURCEW(103), IMAGE_ICON, GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON), 0);
  wc.lpszClassName = L"SerpentsOathSetupSplash";
  RegisterClassExW(&wc);
  WCHAR title[256] = L"The Serpent's Oath";
  if (g_parent) GetWindowTextW(g_parent, title, 256);
  g_wnd = CreateWindowExW(WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_APPWINDOW, wc.lpszClassName, title,
                          WS_POPUP | WS_SYSMENU | WS_MINIMIZEBOX, g_pos.x, g_pos.y, L.w, L.h, NULL, NULL, g_inst, NULL);
  if (!g_wnd) { SetEvent(g_ready); return 1; }
  if (wc.hIcon) SendMessageW(g_wnd, WM_SETICON, ICON_BIG, (LPARAM)wc.hIcon);
  if (wc.hIconSm) SendMessageW(g_wnd, WM_SETICON, ICON_SMALL, (LPARAM)wc.hIconSm);
  g_alpha = 0;
  paint();
  ShowWindow(g_wnd, SW_SHOWNORMAL);
  SetForegroundWindow(g_wnd);
  SetTimer(g_wnd, 1, 16, NULL);
  SetEvent(g_ready);

  MSG msg;
  while (GetMessageW(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageW(&msg); }

  g_wnd = NULL;
  DeleteDC(g_memdc);
  DeleteObject(g_dib);
  free(g_base.px);
  free(g_frame.px);
  return 0;
}

/* close with the fade and wait for it (at most 1.5 s) */
static void close_splash(void) {
  if (!g_thread) return;
  if (g_wnd) PostMessageW(g_wnd, WM_SPLASH_CLOSE, 0, 0);
  /* never leave the thread running in a DLL that is about to be unloaded */
  if (WaitForSingleObject(g_thread, 1500) == WAIT_TIMEOUT) TerminateThread(g_thread, 0);
  CloseHandle(g_thread);
  g_thread = NULL;
}

static UINT_PTR plugin_callback(enum NSPIM msg) {
  (void)msg; /* GUI unload (the setup's window is gone) and unload: either way the splash goes */
  close_splash();
  return 0;
}

static void keep_loaded(extra_parameters *extra) {
  if (extra && extra->RegisterPluginCallback) extra->RegisterPluginCallback(g_inst, plugin_callback);
}

/* SplashWin::Show "status": hide the setup's own window (fully see-through, click-through, not in the taskbar or
   Alt+Tab; it keeps running the install page) and show the splash */
PLUGINFN(Show) {
  (void)string_size; (void)variables;
  WCHAR s[256];
  popstr(stacktop, s, 256);
  keep_loaded(extra);
  if (g_thread) return;
  EnterCriticalSection(&g_cs);
  lstrcpynW(g_status, s, 256);
  LeaveCriticalSection(&g_cs);
  g_parent = hwndParent;
  g_standalone = hwndParent == NULL || !IsWindow(hwndParent);
  g_ready = CreateEventW(NULL, TRUE, FALSE, NULL);
  g_thread = CreateThread(NULL, 0, splash_thread, NULL, 0, NULL);
  if (!g_thread) return;
  WaitForSingleObject(g_ready, 5000);
  CloseHandle(g_ready);
  if (!g_wnd) return; /* no splash: leave the setup's own window as it is (the old one-window installer) */
  if (hwndParent) {
    LONG_PTR ex = GetWindowLongPtrW(hwndParent, GWL_EXSTYLE);
    SetWindowLongPtrW(hwndParent, GWL_EXSTYLE, (ex & ~WS_EX_APPWINDOW) | WS_EX_TOOLWINDOW | WS_EX_LAYERED | WS_EX_TRANSPARENT);
    SetLayeredWindowAttributes(hwndParent, 0, 0, LWA_ALPHA);
    hide_parent();
  }
}

/* SplashWin::Done "status": the bar to 100%, the final text, and no longer topmost (the launcher opens over it) */
PLUGINFN(Done) {
  (void)hwndParent; (void)string_size; (void)variables;
  WCHAR s[256];
  popstr(stacktop, s, 256);
  keep_loaded(extra);
  EnterCriticalSection(&g_cs);
  lstrcpynW(g_status, s, 256);
  LeaveCriticalSection(&g_cs);
  InterlockedExchange(&g_done, 1);
  if (g_wnd) PostMessageW(g_wnd, WM_SPLASH_DONE, 0, 0);
}

/* SplashWin::Progress "NN": the bar at least at NN% (0-100); standalone (silent) runs report their milestones here */
PLUGINFN(Progress) {
  (void)hwndParent; (void)string_size; (void)variables;
  WCHAR s[32];
  popstr(stacktop, s, 32);
  keep_loaded(extra);
  int v = _wtoi(s);
  if (v < 0) v = 0;
  if (v > 100) v = 100;
  double t = v / 100.0;
  if (t > g_target) g_target = t;
  if (t > 0 && g_creep < t) g_creep = t;
}

/* SplashWin::Close: fade out now (otherwise it goes when the setup's window does) */
PLUGINFN(Close) {
  (void)hwndParent; (void)string_size; (void)variables; (void)stacktop;
  keep_loaded(extra);
  close_splash();
}

BOOL WINAPI DllMain(HINSTANCE inst, DWORD reason, LPVOID res) {
  (void)res;
  if (reason == DLL_PROCESS_ATTACH) { g_inst = inst; InitializeCriticalSection(&g_cs); DisableThreadLibraryCalls(inst); }
  return TRUE;
}
