// test.exe BG UI Z LOAD SCROLL FRAMES [dump.raw]   - windowed only, see variants.js for the variant numbers
#define WIN32_LEAN_AND_MEAN
#define _CRT_SECURE_NO_WARNINGS
#define CINTERFACE
#define COBJMACROS
#include <windows.h>
#include <stdio.h>
#include <stdarg.h>
#include <string.h>
#include <stdlib.h>
#include <math.h>
#define DIRECT3D_VERSION 0x0600
#define DIRECTDRAW_VERSION 0x0600
#include <ddraw.h>
#include <d3d.h>
#include "counter.h"

void slog(const char* f, ...) {
    va_list a;
    va_start(a, f);
    vprintf(f, a);
    va_end(a);
    putchar('\n');
    fflush(stdout);
}

#include "ui2d.h"
static const GUID I_DD4 = {0x9c59509a, 0x39bd, 0x11d1, {0x8c, 0x4a, 0x00, 0xc0, 0x4f, 0xd9, 0x30, 0xc5}},
                  I_D3D3 = {0xbb223240, 0xe72b, 0x11d0, {0xa9, 0xb4, 0x00, 0xaa, 0x00, 0xc0, 0x99, 0x3e}},
                  I_HAL = {0x84e63de0, 0x46aa, 0x11cf, {0x81, 0x6f, 0x00, 0x00, 0xc0, 0x20, 0x15, 0x6e}};
#define CK(x)                                                                                                          \
    do {                                                                                                               \
        HRESULT _h = (x);                                                                                              \
        if (FAILED(_h)) {                                                                                              \
            slog("BLAD linia %d: 0x%08lX", __LINE__, _h);                                                              \
            exit(1);                                                                                                   \
        }                                                                                                              \
    } while (0)
static IDirectDraw4* dd;
static IDirect3DDevice3* dev;
static IDirectDrawSurface4 *pr, *bk, *zb, *zs, *sysb, *sysu, *vidb;
static IDirect3DViewport3* vp;
static WORD bg[480][640], pan[480][640], zv[480][640], *item;
static int iw, ih;
static int g_red, g_awaria;

static double now(void) {
    static LARGE_INTEGER f;
    LARGE_INTEGER q;
    if (!f.QuadPart)
        QueryPerformanceFrequency(&f);
    QueryPerformanceCounter(&q);
    return q.QuadPart * 1e3 / f.QuadPart;
}

static HRESULT CALLBACK zf(DDPIXELFORMAT* p, void* u) {
    if (p->dwFlags == DDPF_ZBUFFER && p->dwZBufferBitDepth == 16) {
        *(DDPIXELFORMAT*)u = *p;
        return 0;
    }
    return 1;
}

static void rd(const char* n, void* p, size_t s) {
    FILE* f = fopen(n, "rb");
    if (!f || fread(p, 1, s, f) != s) {
        slog("BLAD plik %s", n);
        exit(1);
    }
    fclose(f);
}

static void write_bg(BYTE* p, int pitch, int sc) {
    for (int y = 0; y < 480; y++) {
        WORD* o = (WORD*)(p + y * pitch);
        memcpy(o, bg[y] + sc, (640 - sc) * 2);
        if (sc)
            memcpy(o + 640 - sc, bg[y], sc * 2);
    }
}

static void spr(BYTE* p, int pitch, const WORD* s, int w, int h, int X, int Y) {
    for (int y = 0; y < h; y++) {
        WORD* o = (WORD*)(p + (Y + y) * pitch) + X;
        const WORD* q = s + y * w;
        for (int x = 0; x < w;) {
            if (q[x] == 0xF81F) {
                x++;
                continue;
            }
            int a = x;
            while (x < w && q[x] != 0xF81F)
                x++;
            memcpy(o + a, q + a, (x - a) * 2);
        }
    }
}

// Same darkening levels as 0x41BD00 (item shadow, reads the target).
static void shadow(BYTE* p, int pitch, int X, int Y) {
    for (int y = 0; y < ih + 3; y++)
        for (int x = 0; x < iw + 3; x++) {
#define M(a, b) ((a) >= 0 && (b) >= 0 && (a) < iw && (b) < ih && item[(b) * iw + (a)] != 0xF81F)
            int l = M(x, y) ? 0 : M(x - 1, y - 1) ? 1 : M(x - 2, y - 2) ? 2 : M(x - 3, y - 3) ? 3 : 0;
            if (!l)
                continue;
            WORD* o = (WORD*)(p + (Y + y) * pitch) + X + x;
            WORD c = *o;
            if (g_red && c == U2_KEY) {
                u2_dim[Y + y][X + x] = (BYTE)l;
                u2_dimrow[Y + y] = 1;
                continue;
            }
            *o = (WORD)(((c >> 1) & 0x7BEF) + (l == 2 ? (c >> 3) & 0x18E3 : l == 3 ? (c >> 2) & 0x39E7 : 0));
        }
}

static void write_ui(BYTE* p, int pitch, int n) {
    int X = 150 + n % 97, Y = 200 + n % 41;
    spr(p, pitch, pan[0], 640, 480, 0, 0);
    shadow(p, pitch, X, Y);
    spr(p, pitch, item, iw, ih, X, Y);
    shadow(p, pitch, 300, 425);
    spr(p, pitch, item, iw, ih, 300, 425);
}

static void fill(IDirectDrawSurface4* s, DWORD c) {
    DDBLTFX fx;
    memset(&fx, 0, sizeof fx);
    fx.dwSize = sizeof fx;
    fx.dwFillColor = c;
    CK(IDirectDrawSurface4_Blt(s, NULL, NULL, NULL, DDBLT_COLORFILL | DDBLT_WAIT, &fx));
}

static BYTE* lock(IDirectDrawSurface4* s, RECT* r, DWORD fl, int* pitch) {
    DDSURFACEDESC2 d;
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    CK(IDirectDrawSurface4_Lock(s, r, &d, DDLOCK_WAIT | fl, NULL));
    *pitch = d.lPitch;
    return (BYTE*)d.lpSurface;
}

static void sceny(int n, int load) {
    enum { SEG = 50, RNG = 25 };

    static D3DTLVERTEX v[(SEG + 1) * (RNG + 1)];
    static WORD ix[SEG * RNG * 6];
    int ni = 0;
    for (int r = 0; r < RNG; r++)
        for (int s = 0; s < SEG; s++) {
            int a = r * (SEG + 1) + s;
            WORD q[6] = {a, a + 1, a + SEG + 1, a + 1, a + SEG + 2, a + SEG + 1};
            memcpy(ix + ni, q, 12);
            ni += 6;
        }
    CK(IDirect3DDevice3_BeginScene(dev));
    IDirect3DDevice3_SetTexture(dev, 0, NULL);
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_CULLMODE, D3DCULL_NONE);
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ZENABLE, 1);
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ZWRITEENABLE, 1);
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ALPHABLENDENABLE, 0);
    for (int m = 0; m < 16; m++) {
        float cx = 60 + (m % 8) * 72.f + n % 7, cy = 150 + (m / 8) * 170.f;
        for (int r = 0; r <= RNG; r++)
            for (int s = 0; s <= SEG; s++) {
                float a = s * 6.2831853f / SEG, b = r * 3.1415927f / RNG, R = 28 + 4 * sinf(a * 5 + n * .05f);
                D3DTLVERTEX* o = &v[r * (SEG + 1) + s];
                o->sx = cx + R * sinf(b) * cosf(a);
                o->sy = cy - 60 * cosf(b);
                o->sz = .5f - .01f * sinf(b) * sinf(a);
                o->rhw = 1;
                int L = (int)(90 + 80 * sinf(b) * sinf(a));
                o->color = 0xFF000000 | L << 16 | (L * 3 / 4) << 8 | (L / 2 + m * 5);
                o->specular = 0;
            }
        CK(IDirect3DDevice3_DrawIndexedPrimitive(
            dev, D3DPT_TRIANGLELIST, D3DFVF_TLVERTEX, v, (SEG + 1) * (RNG + 1), ix, ni, 0));
    }
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ALPHABLENDENABLE, 1);
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_SRCBLEND, D3DBLEND_SRCALPHA);
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_DESTBLEND, D3DBLEND_INVSRCALPHA);
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ZENABLE, 0);
    for (int i = 0; i < load; i++) {
        D3DTLVERTEX t[4];
        memset(t, 0, sizeof t);
        for (int j = 0; j < 4; j++) {
            t[j].sx = j & 1 ? 640.f : 0;
            t[j].sy = j & 2 ? 480.f : 0;
            t[j].rhw = 1;
            t[j].color = 0x01804020;
        }
        CK(IDirect3DDevice3_DrawPrimitive(dev, D3DPT_TRIANGLESTRIP, D3DFVF_TLVERTEX, t, 4, 0));
    }
    CK(IDirect3DDevice3_EndScene(dev));
}

static IDirectDrawSurface4* surf(DWORD caps) {
    IDirectDrawSurface4* s;
    DDSURFACEDESC2 d;
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT;
    d.dwWidth = 640;
    d.dwHeight = 480;
    d.ddsCaps.dwCaps = caps;
    d.ddpfPixelFormat.dwSize = 32;
    d.ddpfPixelFormat.dwFlags = DDPF_RGB;
    d.ddpfPixelFormat.dwRGBBitCount = 16;
    d.ddpfPixelFormat.dwRBitMask = 0xF800;
    d.ddpfPixelFormat.dwGBitMask = 0x7E0;
    d.ddpfPixelFormat.dwBBitMask = 0x1F;
    CK(IDirectDraw4_CreateSurface(dd, &d, &s, NULL));
    return s;
}

static void do_bg(int v, int sc) {
    int p;
    BYTE* b;
    RECT all = {0, 0, 640, 480};
    switch (v) {
    case 0:
        b = lock(bk, NULL, 0, &p);
        write_bg(b, p, sc);
        IDirectDrawSurface4_Unlock(bk, NULL);
        break;
    case 1:
        b = lock(bk, NULL, DDLOCK_WRITEONLY, &p);
        write_bg(b, p, sc);
        IDirectDrawSurface4_Unlock(bk, NULL);
        break;
    case 2:
        fill(bk, 0xF81F);
        b = lock(bk, NULL, DDLOCK_WRITEONLY, &p);
        write_bg(b, p, sc);
        IDirectDrawSurface4_Unlock(bk, NULL);
        break;
    case 3:
        b = lock(bk, NULL, DDLOCK_WRITEONLY | DDLOCK_DISCARDCONTENTS, &p);
        write_bg(b, p, sc);
        IDirectDrawSurface4_Unlock(bk, NULL);
        break;
    case 4:
        fill(bk, 0xF81F);
        b = lock(bk, NULL, 0, &p);
        write_bg(b, p, sc);
        IDirectDrawSurface4_Unlock(bk, NULL);
        break;
    case 5:
        b = lock(sysb, NULL, DDLOCK_WRITEONLY, &p);
        write_bg(b, p, sc);
        IDirectDrawSurface4_Unlock(sysb, NULL);
        CK(IDirectDrawSurface4_Blt(bk, NULL, sysb, NULL, DDBLT_WAIT, NULL));
        break;
    case 6:
        b = lock(sysb, NULL, DDLOCK_WRITEONLY, &p);
        write_bg(b, p, sc);
        IDirectDrawSurface4_Unlock(sysb, NULL);
        CK(IDirectDrawSurface4_BltFast(bk, 0, 0, sysb, &all, DDBLTFAST_WAIT));
        break;
    case 7:
        write_bg((BYTE*)u2_bg, 1280, sc);
        if (g_awaria || FAILED(u2_submit_bg(dev, 1)))
            CK(u2_fallback(bk, 0));
        break;
    case 8:
        write_bg((BYTE*)u2_bg, 1280, sc);
        if (g_awaria || FAILED(u2_submit_bg(dev, 0)))
            CK(u2_fallback(bk, 0));
        break;
    case 10:
        b = lock(vidb, NULL, DDLOCK_WRITEONLY, &p);
        write_bg(b, p, sc);
        IDirectDrawSurface4_Unlock(vidb, NULL);
        CK(IDirectDrawSurface4_Blt(bk, NULL, vidb, NULL, DDBLT_WAIT, NULL));
        break;
    case 9: {
        D3DRECT r = {0, 0, 640, 480};
        CK(IDirect3DViewport3_Clear2(vp, 1, &r, D3DCLEAR_TARGET, 0xFF00FF, 1, 0));
        b = lock(bk, NULL, DDLOCK_WRITEONLY, &p);
        write_bg(b, p, sc);
        IDirectDrawSurface4_Unlock(bk, NULL);
        break;
    }
    }
}

static void do_ui(int v, int n) {
    int p;
    BYTE* b;
    RECT all = {0, 0, 640, 480};
    switch (v) {
    case 0:
        b = lock(bk, NULL, 0, &p);
        write_ui(b, p, n);
        IDirectDrawSurface4_Unlock(bk, NULL);
        break;
    case 1:
        b = lock(bk, NULL, DDLOCK_WRITEONLY, &p);
        write_ui(b, p, n);
        IDirectDrawSurface4_Unlock(bk, NULL);
        break;
    case 2:
        b = lock(bk, NULL, DDLOCK_WRITEONLY | DDLOCK_DISCARDCONTENTS, &p);
        write_ui(b, p, n);
        IDirectDrawSurface4_Unlock(bk, NULL);
        break;
    case 3:
        b = lock(bk, NULL, DDLOCK_NOOVERWRITE, &p);
        write_ui(b, p, n);
        IDirectDrawSurface4_Unlock(bk, NULL);
        break;
    case 4: {
        RECT r = {0, 200, 640, 480};
        b = lock(bk, &r, 0, &p);
        write_ui(b - 200 * p, p, n);
        IDirectDrawSurface4_Unlock(bk, &r);
        break;
    }
    case 5:
    case 6:
        fill(sysu, 0xF81F);
        b = lock(sysu, NULL, 0, &p);
        write_ui(b, p, n);
        IDirectDrawSurface4_Unlock(sysu, NULL);
        if (v == 5)
            CK(IDirectDrawSurface4_Blt(bk, NULL, sysu, NULL, DDBLT_WAIT | DDBLT_KEYSRC, NULL));
        else
            CK(IDirectDrawSurface4_BltFast(bk, 0, 0, sysu, &all, DDBLTFAST_WAIT | DDBLTFAST_SRCCOLORKEY));
        break;
    case 7:
    case 8:
        g_red = 1;
        u2_begin_ui();
        write_ui((BYTE*)u2_ui, 1280, n);
        if (g_awaria || FAILED(u2_submit_ui(dev, v == 7)))
            CK(u2_fallback(bk, 1));
        g_red = 0;
        break;
    }
}

static void write_z(BYTE* b, int p, int sc) {
    for (int y = 0; y < 480; y++) {
        WORD* o = (WORD*)(b + y * p);
        memcpy(o, zv[y] + sc, (640 - sc) * 2);
        if (sc)
            memcpy(o + 640 - sc, zv[y], sc * 2);
    }
}

static void do_z(int v, int sc) {
    static WORD cur[480][640], old[480][640];
    static int have;
    int p;
    BYTE* b;
    RECT all = {0, 0, 640, 480};
    if (v >= 1 && v <= 3) {
        b = lock(zb, NULL, v == 1 ? DDLOCK_WRITEONLY : v == 2 ? 0 : DDLOCK_WRITEONLY | DDLOCK_DISCARDCONTENTS, &p);
        write_z(b, p, sc);
        IDirectDrawSurface4_Unlock(zb, NULL);
    }
    if (v == 7) {
        b = lock(zs, NULL, DDLOCK_WRITEONLY, &p);
        write_z(b, p, sc);
        IDirectDrawSurface4_Unlock(zs, NULL);
        CK(IDirectDrawSurface4_Blt(zb, NULL, zs, NULL, DDBLT_WAIT, NULL));
        return;
    }
    if (v >= 4) {
        write_z((BYTE*)cur, 1280, sc);
        if (!have || v == 4 || memcmp(cur, old, sizeof cur)) {
            have = 1;
            memcpy(old, cur, sizeof cur);
            b = lock(zs, NULL, DDLOCK_WRITEONLY, &p);
            for (int y = 0; y < 480; y++)
                memcpy(b + y * p, cur[y], 1280);
            IDirectDrawSurface4_Unlock(zs, NULL);
        }
        CK(v == 6 ? IDirectDrawSurface4_BltFast(zb, 0, 0, zs, &all, DDBLTFAST_WAIT)
                  : IDirectDrawSurface4_Blt(zb, NULL, zs, NULL, DDBLT_WAIT, NULL));
    }
}

static int cmp(const void* a, const void* b) {
    double x = *(double*)a, y = *(double*)b;
    return x < y ? -1 : x > y;
}

int main(int ac, char** av) {
    int a[6];
    if (ac < 7)
        return 1;
    for (int i = 0; i < 6; i++)
        a[i] = atoi(av[i + 1]);
    int BG = a[0], UI = a[1], ZL = a[2], LOAD = a[3], SCR = a[4], N = min(a[5], 2000);
    static char dn[260];
    if (ac > 7)
        strcpy(dn, av[7]);
    g_awaria = getenv("AWARIA") != NULL;
    rd("bg.raw", bg, sizeof bg);
    rd("panel.raw", pan, sizeof pan);
    {
        int h[2];
        rd("item.raw", h, 8);
        iw = h[0];
        ih = h[1];
        BYTE* t = (BYTE*)malloc(8 + iw * ih * 2);
        rd("item.raw", t, 8 + iw * ih * 2);
        item = (WORD*)(t + 8);
    }
    for (int y = 0; y < 480; y++)
        for (int x = 0; x < 640; x++)
            zv[y][x] = (WORD)(((x / 24 + y / 24) & 3) ? 65000 : 30000);
    SetProcessDPIAware();
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = DefWindowProcA;
    wc.lpszClassName = "ui2d";
    wc.hInstance = GetModuleHandle(NULL);
    RegisterClassA(&wc);
    RECT r = {0, 0, 1920, 1440};
    HWND w = CreateWindowExA(
        WS_EX_NOACTIVATE, "ui2d", "ui2d", WS_POPUP, 0, 0, r.right, r.bottom, NULL, NULL, wc.hInstance, NULL);
    SetWindowPos(w, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
    lk_start();
    IDirectDraw* d1;
    IDirect3D3* d3;
    DDSURFACEDESC2 d;
    HMODULE L = LoadLibraryA(".\\DDraw.dll");
    typedef HRESULT(WINAPI * CR)(GUID*, IDirectDraw**, IUnknown*);
    CK(((CR)GetProcAddress(L, "DirectDrawCreate"))(NULL, &d1, NULL));
    CK(IDirectDraw_QueryInterface(d1, &I_DD4, (void**)&dd));
    CK(IDirectDraw4_SetCooperativeLevel(dd, w, DDSCL_NORMAL));
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    d.dwFlags = DDSD_CAPS;
    d.ddsCaps.dwCaps = DDSCAPS_PRIMARYSURFACE;
    CK(IDirectDraw4_CreateSurface(dd, &d, &pr, NULL));
    IDirectDrawClipper* cl;
    CK(IDirectDraw4_CreateClipper(dd, 0, &cl, NULL));
    IDirectDrawClipper_SetHWnd(cl, 0, w);
    IDirectDrawSurface4_SetClipper(pr, cl);
    bk = surf(DDSCAPS_OFFSCREENPLAIN | DDSCAPS_3DDEVICE);
    vidb = surf(DDSCAPS_OFFSCREENPLAIN | DDSCAPS_VIDEOMEMORY);
    sysb = surf(DDSCAPS_OFFSCREENPLAIN | DDSCAPS_SYSTEMMEMORY);
    sysu = surf(DDSCAPS_OFFSCREENPLAIN | DDSCAPS_SYSTEMMEMORY);
    {
        DDCOLORKEY k = {0xF81F, 0xF81F};
        CK(IDirectDrawSurface4_SetColorKey(sysu, DDCKEY_SRCBLT, &k));
    }
    DDPIXELFORMAT zp;
    CK(IDirectDraw4_QueryInterface(dd, &I_D3D3, (void**)&d3));
    IDirect3D3_EnumZBufferFormats(d3, &I_HAL, zf, &zp);
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT;
    d.dwWidth = 640;
    d.dwHeight = 480;
    d.ddsCaps.dwCaps = DDSCAPS_ZBUFFER | DDSCAPS_VIDEOMEMORY;
    d.ddpfPixelFormat = zp;
    CK(IDirectDraw4_CreateSurface(dd, &d, &zb, NULL));
    CK(IDirectDrawSurface4_AddAttachedSurface(bk, zb));
    if (ZL >= 4) {
        if (ZL == 4)
            d.ddsCaps.dwCaps = DDSCAPS_ZBUFFER | DDSCAPS_SYSTEMMEMORY;
        CK(IDirectDraw4_CreateSurface(dd, &d, &zs, NULL));
    }
    CK(IDirect3D3_CreateDevice(d3, &I_HAL, bk, &dev, NULL));
    CK(IDirect3D3_CreateViewport(d3, &vp, NULL));
    CK(IDirect3DDevice3_AddViewport(dev, vp));
    D3DVIEWPORT2 V;
    memset(&V, 0, sizeof V);
    V.dwSize = sizeof V;
    V.dwWidth = 640;
    V.dwHeight = 480;
    V.dvClipX = -1;
    V.dvClipY = 1;
    V.dvClipWidth = V.dvClipHeight = 2;
    V.dvMaxZ = 1;
    CK(IDirect3DViewport3_SetViewport2(vp, &V));
    CK(IDirect3DDevice3_SetCurrentViewport(dev, vp));
    DWORD c2 = getenv("TEXDYN") ? DDSCAPS2_HINTDYNAMIC : DDSCAPS2_TEXTUREMANAGE;
    if (BG == 7 || BG == 8)
        CK(u2_make(dd, 16, c2, &u2_sb, &u2_tb));
    if (UI == 7 || UI == 8)
        CK(u2_make(dd, 32, c2, &u2_su, &u2_tu));
    static double T[6][2000];
    int W = 60;
    double t0 = 0, t1 = 0;
    int rows[2] = {0, 0};
    for (int n = 0; n < N; n++) {
        MSG m;
        while (PeekMessageA(&m, NULL, 0, 0, PM_REMOVE))
            DispatchMessageA(&m);
        if (n == W) {
            memset(lk, 0, sizeof lk);
            lk_finish();
            t0 = now();
        }
        double q[7];
        int sc = SCR ? n % 640 : 0, p;
        q[0] = now();
        lk_hook(0);
        {
            D3DRECT zr = {0, 0, 640, 480};
            CK(IDirect3DViewport3_Clear2(vp, 1, &zr, D3DCLEAR_ZBUFFER, 0, 1, 0));
        }
        do_z(ZL, sc);
        q[1] = now();
        lk_hook(1);
        do_bg(BG, sc);
        rows[0] += u2_rows;
        u2_rows = 0;
        q[2] = now();
        lk_hook(2);
        sceny(n, LOAD);
        q[3] = now();
        lk_hook(3);
        do_ui(UI, n);
        rows[1] += u2_rows;
        u2_rows = 0;
        q[4] = now();
        lk_hook(4);
        if (n == N - 1 && dn[0])
            lk_dump = dn;
        {
            RECT s = {0, 0, 640, 480};
            CK(IDirectDrawSurface4_Blt(pr, &r, bk, &s, DDBLT_WAIT, NULL));
        }
        q[5] = now();
        if (n >= W) {
            for (int i = 0; i < 5; i++)
                T[i][n - W] = q[i + 1] - q[i];
            T[5][n - W] = q[5] - q[0];
        }
    }
    lk_finish();
    t1 = now();
    int K = N - W;
    printf("WYNIK bg=%d ui=%d z=%d load=%d scr=%d fps_ms=%.3f", BG, UI, ZL, LOAD, SCR, (t1 - t0) / K);
    static const char* nm[6] = {"z", "tlo", "3d", "ui", "blt", "klatka"};
    for (int i = 0; i < 6; i++) {
        qsort(T[i], K, 8, cmp);
        printf(" %s=%.3f/%.3f", nm[i], T[i][0], T[i][K / 2]);
    }
    for (int i = 0; i < 5; i++)
        printf(" | %s dr%.1f rd%.1f(%.2f) wr%.1f(%.2f) cp%.1f up%.1f rs%.1f fl%.1f", nm[i], lk[i].draw / (double)K,
            lk[i].rd / (double)K, lk[i].rdms / K, lk[i].wr / (double)K, lk[i].wrms / K, lk[i].copy / (double)K,
            lk[i].upd / (double)K, lk[i].res / (double)K, lk[i].flush / (double)K);
    printf(" | wiersze %.0f %.0f\n", rows[0] / (double)N, rows[1] / (double)N);
    fflush(stdout);
    DestroyWindow(w);
    ExitProcess(0);
}
