#define WIN32_LEAN_AND_MEAN
#define _CRT_SECURE_NO_WARNINGS
#define CINTERFACE
#include <windows.h>
#include <stdio.h>
#include <stdarg.h>
#include <string.h>
#include <stdlib.h>
static FILE* g_log;

static void logf(const char* f, ...) {
    va_list a;
    va_start(a, f);
    vfprintf(g_log, f, a);
    va_end(a);
    fputc('\n', g_log);
    fflush(g_log);
}

static DWORD g_fw[32];
static DWORD* p_fw = g_fw;
static BYTE* t_base;
static int t_pitch, t_clip[4] = {0, 0, 639, 479};
#define HD_TEST
#define HD_FW p_fw
#define HD_SOFT 0
#define HD_BASE t_base
#define HD_PITCH t_pitch
#define HD_LOCKED t_base
#define HD_CLIP t_clip
#include "../hdicon.h"
static const GUID I_DD4 = {0x9c59509a, 0x39bd, 0x11d1, {0x8c, 0x4a, 0x00, 0xc0, 0x4f, 0xd9, 0x30, 0xc5}},
                  I_D3D3 = {0xbb223240, 0xe72b, 0x11d0, {0xa9, 0xb4, 0x00, 0xaa, 0x00, 0xc0, 0x99, 0x3e}},
                  I_HAL = {0x84e63de0, 0x46aa, 0x11cf, {0x81, 0x6f, 0x00, 0x00, 0xc0, 0x20, 0x15, 0x6e}};
#define CK(x)                                                                                                          \
    do {                                                                                                               \
        HRESULT _h = (x);                                                                                              \
        if (FAILED(_h)) {                                                                                              \
            logf("BLAD linia %d: 0x%08lX", __LINE__, _h);                                                              \
            return 1;                                                                                                  \
        }                                                                                                              \
    } while (0)

static HRESULT CALLBACK zf(DDPIXELFORMAT* p, void* u) {
    if (p->dwFlags == DDPF_ZBUFFER && p->dwZBufferBitDepth == 16) {
        *(DDPIXELFORMAT*)u = *p;
        return 0;
    }
    return 1;
}

static void sprite(BYTE* d, int f, int X, int Y) {
    BYTE* h = d + 12 + f * 8;
    WORD* s = (WORD*)(d + *(DWORD*)h);
    int H = *(WORD*)(h + 6);
    for (int y = 0; y < H; y++) {
        WORD* p = s + 1;
        int x = X;
        while (*p) {
            int c = *p++;
            if (c >= 0xC000) {
                c &= 0x3FFF;
                memcpy(t_base + (Y + y) * t_pitch + x * 2, p, c * 2);
                p += c;
            }
            x += c;
        }
        s += *s;
    }
}

static void rect(int x0, int y0, int w, int h, WORD c) {
    for (int y = y0; y < y0 + h; y++)
        for (int x = x0; x < x0 + w; x++)
            ((WORD*)(t_base + y * t_pitch))[x] = c;
}

static void shot(HWND w, const char* n) {
    RECT r;
    GetClientRect(w, &r);
    POINT o = {0, 0};
    ClientToScreen(w, &o);
    HDC s = GetDC(NULL), m = CreateCompatibleDC(s);
    BITMAPINFO b;
    memset(&b, 0, sizeof b);
    b.bmiHeader.biSize = 40;
    b.bmiHeader.biWidth = r.right;
    b.bmiHeader.biHeight = -r.bottom;
    b.bmiHeader.biPlanes = 1;
    b.bmiHeader.biBitCount = 32;
    void* p;
    HBITMAP h = CreateDIBSection(s, &b, 0, &p, NULL, 0);
    SelectObject(m, h);
    BitBlt(m, 0, 0, r.right, r.bottom, s, o.x, o.y, SRCCOPY);
    GdiFlush();
    BITMAPFILEHEADER f = {0x4D42, 54 + r.right * r.bottom * 4, 0, 0, 54};
    FILE* q = fopen(n, "wb");
    fwrite(&f, 14, 1, q);
    fwrite(&b, 40, 1, q);
    fwrite(p, 4, r.right * r.bottom, q);
    fclose(q);
    logf("zrzut %ldx%ld", r.right, r.bottom);
}

static struct {
    const char* n;
    int f, x, y;
} PL[] = {{"sullivan", 2, 8, 8}, {"sullivan", 3, 300, 8}, {"ovitz", 2, 54, 8}, {"ovitz", 3, 346, 8},
    {"trantigne", 2, 100, 8}, {"trantigne", 3, 392, 8}, {"bt", 2, 146, 8}, {"bt", 3, 438, 8}, {"macfadden", 2, 192, 8},
    {"macfadden", 3, 484, 8}, {"medusa", 2, 238, 8}, {"medusa", 3, 530, 8}, {"kozov", 0, 8, 62}, {"lamare", 0, 98, 62},
    {"nato oficer", 0, 188, 62}, {"nato g3 capitan", 0, 278, 62}, {"nato g3 soldier", 0, 368, 62},
    {"thief_a", 0, 458, 62}, {"thief_b", 0, 548, 62}, {"riffle", 1, 8, 160}, {"bagnet", 1, 86, 160},
    {"pistolet", 1, 164, 160}, {"shotgun", 1, 242, 160}, {"flamethrower", 1, 320, 160}, {"liquidthrower", 1, 398, 160},
    {"grenade", 1, 476, 160}, {"bandaz", 1, 554, 160}, {"key", 1, 8, 210}, {"riffleammo", 1, 86, 210},
    {"axe", 1, 164, 210}, {"hammer", 1, 242, 210}, {"crowbar", 1, 320, 210}, {"bejsbol", 1, 398, 210},
    {"rewolwer", 1, 476, 210}, {"vodka", 1, 554, 210}, {"matches", 1, 8, 260}, {"flaregun", 1, 86, 260},
    {"ionrifle", 1, 164, 260}, {"napalmthrower", 1, 242, 260}, {"bagnet", 0, 8, 320}, {"pistolet", 0, 215, 320},
    {"bandaz", 0, 440, 320}, {"zarcie", 0, 8, 390}, {"blaster", 0, 215, 392}};

#define NP (sizeof PL / sizeof PL[0])
static BYTE* D[NP];
static BYTE SE[NP][20];

int main(int ac, char** av) {
    int fs = !strcmp(av[1], "pelny"), on = atoi(av[2]);
    char ln[64];
    sprintf(ln, "test_%s_%d.log", av[1], on);
    g_log = fopen(ln, "w");
    SetProcessDPIAware();
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = DefWindowProcA;
    wc.lpszClassName = "t";
    wc.hInstance = GetModuleHandle(NULL);
    RegisterClassA(&wc);
    RECT r = {0, 0, 1440, 1080};
    if (!fs) {
        r.right = 1280;
        r.bottom = 960;
    }
    HWND w = CreateWindowExA(WS_EX_TOPMOST, "t", "test ikon", WS_POPUP | WS_VISIBLE, 0, 0, r.right, r.bottom, NULL,
        NULL, wc.hInstance, NULL);
    for (int i = 0; i < (int)NP; i++) {
        char q[99];
        sprintf(q, "spr\\%s.spr", PL[i].n);
        FILE* f = fopen(q, "rb");
        D[i] = calloc(1, 200000);
        fread(D[i], 1, 200000, f);
        fclose(f);
        *(int*)(SE[i] + 8) = *(int*)(D[i] + 8);
        *(BYTE**)(SE[i] + 16) = D[i];
    }
    if (on)
        hd_load("ikony_hd\\");
    IDirectDraw* d1;
    IDirectDraw4* dd;
    IDirect3D3* d3;
    IDirect3DDevice3* dev;
    IDirectDrawSurface4 *pr, *bk, *zb;
    IDirect3DViewport3* vp;
    DDSURFACEDESC2 d;
    HMODULE L = LoadLibraryA(".\\DDraw.dll");
    char mp[260];
    GetModuleFileNameA(L, mp, 260);
    logf("ddraw: %s", mp);
    typedef HRESULT(WINAPI * C)(GUID*, IDirectDraw**, IUnknown*);
    CK(((C)GetProcAddress(L, "DirectDrawCreate"))(NULL, &d1, NULL));
    CK(IDirectDraw_QueryInterface(d1, &I_DD4, (void**)&dd));
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    DDPIXELFORMAT zp;
    if (fs) {
        CK(IDirectDraw4_SetCooperativeLevel(dd, w, DDSCL_EXCLUSIVE | DDSCL_FULLSCREEN));
        CK(IDirectDraw4_SetDisplayMode(dd, 640, 480, 16, 0, 0));
        d.dwFlags = DDSD_CAPS | DDSD_BACKBUFFERCOUNT;
        d.dwBackBufferCount = 1;
        d.ddsCaps.dwCaps = DDSCAPS_PRIMARYSURFACE | DDSCAPS_FLIP | DDSCAPS_COMPLEX | DDSCAPS_3DDEVICE;
        CK(IDirectDraw4_CreateSurface(dd, &d, &pr, NULL));
        DDSCAPS2 c = {DDSCAPS_BACKBUFFER};
        CK(IDirectDrawSurface4_GetAttachedSurface(pr, &c, &bk));
    } else {
        CK(IDirectDraw4_SetCooperativeLevel(dd, w, DDSCL_NORMAL));
        d.dwFlags = DDSD_CAPS;
        d.ddsCaps.dwCaps = DDSCAPS_PRIMARYSURFACE;
        CK(IDirectDraw4_CreateSurface(dd, &d, &pr, NULL));
        IDirectDrawClipper* cl;
        CK(IDirectDraw4_CreateClipper(dd, 0, &cl, NULL));
        IDirectDrawClipper_SetHWnd(cl, 0, w);
        IDirectDrawSurface4_SetClipper(pr, cl);
        memset(&d, 0, sizeof d);
        d.dwSize = sizeof d;
        d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT;
        d.dwWidth = 640;
        d.dwHeight = 480;
        d.ddsCaps.dwCaps = DDSCAPS_OFFSCREENPLAIN | DDSCAPS_3DDEVICE;
        d.ddpfPixelFormat.dwSize = 32;
        d.ddpfPixelFormat.dwFlags = DDPF_RGB;
        d.ddpfPixelFormat.dwRGBBitCount = 16;
        d.ddpfPixelFormat.dwRBitMask = 0xF800;
        d.ddpfPixelFormat.dwGBitMask = 0x7E0;
        d.ddpfPixelFormat.dwBBitMask = 0x1F;
        CK(IDirectDraw4_CreateSurface(dd, &d, &bk, NULL));
    }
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
    CK(IDirect3D3_CreateDevice(d3, &I_HAL, bk, &dev, NULL));
    CK(IDirect3D3_CreateViewport(d3, &vp, NULL));
    CK(IDirect3DDevice3_AddViewport(dev, vp));
    D3DVIEWPORT2 v;
    memset(&v, 0, sizeof v);
    v.dwSize = sizeof v;
    v.dwWidth = 640;
    v.dwHeight = 480;
    v.dvClipX = -1;
    v.dvClipY = 1;
    v.dvClipWidth = v.dvClipHeight = 2;
    v.dvMaxZ = 1;
    CK(IDirect3DViewport3_SetViewport2(vp, &v));
    CK(IDirect3DDevice3_SetCurrentViewport(dev, vp));
    g_fw[2] = 640;
    g_fw[3] = 480;
    g_fw[16] = (DWORD)(ULONG_PTR)dev;
    g_fw[18] = (DWORD)(ULONG_PTR)dd;
    LARGE_INTEGER q0, q1, qf;
    QueryPerformanceFrequency(&qf);
    double sum = 0;
    int N = 120;
    for (int n = 0; n < N; n++) {
        MSG m;
        while (PeekMessageA(&m, NULL, 0, 0, PM_REMOVE))
            DispatchMessageA(&m);
        if (n == 20)
            sum = 0;
        QueryPerformanceCounter(&q0);
        D3DRECT rc = {0, 0, 640, 480};
        CK(IDirect3DViewport3_Clear2(vp, 1, &rc, D3DCLEAR_TARGET, 0x303840, 1, 0));
        IDirect3DDevice3_BeginScene(dev);
        D3DTLVERTEX t[3];
        memset(t, 0, sizeof t);
        float ph = n * .02f;
        t[0].sx = 40;
        t[0].sy = 300;
        t[1].sx = 330 + 20 * ph;
        t[1].sy = 40;
        t[2].sx = 600;
        t[2].sy = 440;
        for (int i = 0; i < 3; i++) {
            t[i].rhw = 1;
            t[i].color = i == 0 ? 0xFF503020 : i == 1 ? 0xFF305030 : 0xFF203060;
        }
        CK(IDirect3DDevice3_DrawPrimitive(dev, D3DPT_TRIANGLELIST, D3DFVF_TLVERTEX, t, 3, 0));
        IDirect3DDevice3_EndScene(dev);
        for (int pass = 0; pass < 2; pass++) {
            memset(&d, 0, sizeof d);
            d.dwSize = sizeof d;
            CK(IDirectDrawSurface4_Lock(bk, NULL, &d, DDLOCK_WAIT, NULL));
            t_base = d.lpSurface;
            t_pitch = d.lPitch;
            if (on)
                hd_lock(t_base, t_pitch);
            if (!pass) {
                for (int i = 0; i < (int)NP; i++) {
                    HdRec* r = on ? hd_before(SE[i], PL[i].x, PL[i].y, PL[i].f) : NULL;
                    sprite(D[i], PL[i].f, PL[i].x, PL[i].y);
                    if (r)
                        hd_after(r);
                }
            } else
                rect(420 + n / 4, 275, 12, 18, 0xF81F);
            if (on)
                hd_unlock(t_base, t_pitch);
            IDirectDrawSurface4_Unlock(bk, NULL);
        }
        if (on)
            hd_present();
        if (fs)
            CK(IDirectDrawSurface4_Flip(pr, NULL, DDFLIP_WAIT));
        else {
            RECT s = {0, 0, 640, 480};
            CK(IDirectDrawSurface4_Blt(pr, &r, bk, &s, DDBLT_WAIT, NULL));
        }
        QueryPerformanceCounter(&q1);
        sum += (double)(q1.QuadPart - q0.QuadPart) / qf.QuadPart * 1000;
    }
    logf("srednio %.2f ms na klatke, on=%d, rysowan %lu, ostrych %lu, widoczne %lu zasloniete %lu, prostokatow %lu",
        sum / (N - 20), g_hd_on, g_hs.draws, g_hs.shown, g_hs.vis, g_hs.hid, g_hs.quads);
    Sleep(150);
    shot(fs ? GetDesktopWindow() : w, av[3]);
    return 0;
}
