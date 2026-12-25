#define WIN32_LEAN_AND_MEAN
#define _CRT_SECURE_NO_WARNINGS
#define CINTERFACE
#include <windows.h>
#include <stdio.h>
#include <stdarg.h>
#include <string.h>
#include <stdlib.h>
#define DIRECT3D_VERSION 0x0600
#define DIRECTDRAW_VERSION 0x0600
#include <ddraw.h>
#include <d3d.h>
static FILE* g_log;

static void logf(const char* f, ...) {
    va_list a;
    va_start(a, f);
    vfprintf(g_log, f, a);
    va_end(a);
    fputc('\n', g_log);
    fflush(g_log);
}

void sonda_start(void);
void sonda_rec(int);
int sonda_n(void);
void sonda_inject(void);
void sonda_koniec(void);

void slog(const char* f, ...) {
    va_list v;
    va_start(v, f);
    vfprintf(g_log, f, v);
    va_end(v);
    fputc(10, g_log);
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
        r.right = 1920;
        r.bottom = 1440;
    }
    HWND w = CreateWindowExA(WS_EX_TOPMOST, "t", "test ikon", WS_POPUP | WS_VISIBLE, 0, 0, r.right, r.bottom, NULL,
        NULL, wc.hInstance, NULL);
    sonda_start();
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
    int inj = getenv("WSTAW") != NULL;
    LARGE_INTEGER q0, q1, qf;
    QueryPerformanceFrequency(&qf);
    double sum = 0;
    int N = 120;
    static WORD bg[480][640];
    for (int y = 0; y < 480; y++)
        for (int x = 0; x < 640; x++) {
            unsigned h = (x * 73856093u) ^ (y * 19349663u);
            h ^= h >> 13;
            bg[y][x] = (WORD)(((4 + (h & 1)) << 11) | ((10 + (h >> 1 & 3)) << 5) | (5 + (h >> 3 & 1)));
        }
    for (int n = 0; n < N; n++) {
        MSG m;
        while (PeekMessageA(&m, NULL, 0, 0, PM_REMOVE))
            DispatchMessageA(&m);
        if (n == 20)
            sum = 0;
        sonda_rec(n == 25);
        if (n == 25)
            slog("--- klatka 25: Lock tla");
        QueryPerformanceCounter(&q0);
        if (on) {
            DDBLTFX fx;
            memset(&fx, 0, sizeof fx);
            fx.dwSize = sizeof fx;
            fx.dwFillColor = 0xF81F;
            CK(IDirectDrawSurface4_Blt(bk, NULL, NULL, NULL, DDBLT_COLORFILL | DDBLT_WAIT, &fx));
        }
        memset(&d, 0, sizeof d);
        d.dwSize = sizeof d;
        CK(IDirectDrawSurface4_Lock(bk, NULL, &d, DDLOCK_WAIT, NULL));
        for (int y = 0; y < 480; y++)
            memcpy((BYTE*)d.lpSurface + y * d.lPitch, bg[y], 1280);
        IDirectDrawSurface4_Unlock(bk, NULL);
        if (1) {
            if (n == 25)
                slog("--- BeginScene");
            IDirect3DDevice3_BeginScene(dev);
            for (int i = 0; i < 12; i++) {
                if (n == 25)
                    slog("--- DrawPrimitive %d (rysowan D3D11: %d)", i, sonda_n());
                if (inj && i == 6)
                    sonda_inject();
                float X = 60 + i * 40 + i / 6.f, Y = 60 + i * 30 + i / 6.f, W[2] = {6, 300}, H[2] = {300, 6};
                for (int k = 0; k < 2; k++) {
                    D3DTLVERTEX t[4];
                    memset(t, 0, sizeof t);
                    for (int j = 0; j < 4; j++) {
                        t[j].sx = X + (j & 1 ? W[k] : 0);
                        t[j].sy = Y + (j & 2 ? H[k] : 0);
                        t[j].rhw = 1;
                        t[j].color = 0xFFFF8020;
                    }
                    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_CULLMODE, D3DCULL_NONE);
                    CK(IDirect3DDevice3_DrawPrimitive(dev, D3DPT_TRIANGLESTRIP, D3DFVF_TLVERTEX, t, 4, 0));
                }
            }
            if (n == 25)
                slog("--- EndScene");
            IDirect3DDevice3_EndScene(dev);
            if (n == 25)
                slog("--- Flip");
        }
        if (getenv("DRUGI")) {
            memset(&d, 0, sizeof d);
            d.dwSize = sizeof d;
            CK(IDirectDrawSurface4_Lock(bk, NULL, &d, DDLOCK_WAIT, NULL));
            for (int y = 0; y < 18; y++)
                for (int x = 0; x < 12; x++)
                    ((WORD*)((BYTE*)d.lpSurface + (440 + y) * d.lPitch))[20 + n / 4 + x] = 0x07FF;
            IDirectDrawSurface4_Unlock(bk, NULL);
        }
        if (fs)
            CK(IDirectDrawSurface4_Flip(pr, NULL, DDFLIP_WAIT));
        else {
            RECT s1 = {0, 0, 640, 480};
            CK(IDirectDrawSurface4_Blt(pr, &r, bk, &s1, DDBLT_WAIT, NULL));
        }
        QueryPerformanceCounter(&q1);
        sum += (double)(q1.QuadPart - q0.QuadPart) / qf.QuadPart * 1000;
        if (n == 30) {
            Sleep(100);
            shot(fs ? GetDesktopWindow() : w, "w_trakcie.bmp");
        }
    }
    sonda_koniec();
    logf("srednio %.2f ms na klatke, poprawka=%d", sum / (N - 20), on);
    Sleep(150);
    shot(fs ? GetDesktopWindow() : w, av[3]);
    return 0;
}
