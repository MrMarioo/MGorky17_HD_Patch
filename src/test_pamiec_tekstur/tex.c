// Measures how much address space one 2048x2048 texture takes through dgVoodoo.
// Usage: tex.exe format(p8|565|8888|dxt1|dxt5) placement(managed|video|staged) count; count 0 lists the texture formats
#define WIN32_LEAN_AND_MEAN
#define INITGUID
#include <windows.h>
#include <ddraw.h>
#include <d3d.h>
#include <stdio.h>
#include <string.h>
#pragma comment(lib, "user32.lib")
#pragma comment(lib, "dxguid.lib")
#define CK(x)                                                                                                          \
    do {                                                                                                               \
        HRESULT h_ = (x);                                                                                              \
        if (FAILED(h_)) {                                                                                              \
            printf("BLAD %08lX linia %d\n", h_, __LINE__);                                                             \
            return 1;                                                                                                  \
        }                                                                                                              \
    } while (0)
typedef HRESULT(WINAPI* DDC)(GUID*, IDirectDraw**, IUnknown*);
static IDirectDraw4* dd;
static IDirect3DDevice3* dev;
static IDirectDrawSurface4 *prim, *back;
static HWND w;
static IDirectDrawPalette* pal;
static int nfmt;

static void mem(double* o) {
    MEMORY_BASIC_INFORMATION b;
    BYTE* p = (BYTE*)0x10000;
    memset(o, 0, 24);
    while (VirtualQuery(p, &b, sizeof b)) {
        double m = b.RegionSize / 1048576.0;
        if (b.State == MEM_FREE)
            o[0] += m;
        else if (b.Type == MEM_PRIVATE)
            o[1] += m;
        else if (b.Type == MEM_MAPPED)
            o[2] += m;
        if ((DWORD)(p + b.RegionSize) <= (DWORD)p)
            break;
        p += b.RegionSize;
    }
}

static void pump(void) {
    MSG m;
    while (PeekMessageA(&m, NULL, 0, 0, PM_REMOVE))
        DispatchMessageA(&m);
}

static void fmt(const char* f, DDPIXELFORMAT* p) {
    memset(p, 0, sizeof *p);
    p->dwSize = sizeof *p;
    if (!strncmp(f, "dxt", 3)) {
        p->dwFlags = DDPF_FOURCC;
        p->dwFourCC = MAKEFOURCC('D', 'X', 'T', f[3]);
        return;
    }
    p->dwFlags = DDPF_RGB;
    if (!strcmp(f, "p8")) {
        p->dwFlags |= DDPF_PALETTEINDEXED8;
        p->dwRGBBitCount = 8;
    } else if (!strcmp(f, "565")) {
        p->dwRGBBitCount = 16;
        p->dwRBitMask = 0xF800;
        p->dwGBitMask = 0x7E0;
        p->dwBBitMask = 0x1F;
    } else {
        p->dwRGBBitCount = 32;
        p->dwRBitMask = 0xFF0000;
        p->dwGBitMask = 0xFF00;
        p->dwBBitMask = 0xFF;
        p->dwFlags |= DDPF_ALPHAPIXELS;
        p->dwRGBAlphaBitMask = 0xFF000000;
    }
}

static int make(const char* f, DWORD caps, DWORD caps2, IDirectDrawSurface4** o) {
    DDSURFACEDESC2 d;
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT | DDSD_MIPMAPCOUNT;
    d.dwWidth = d.dwHeight = 2048;
    d.dwMipMapCount = 12;
    d.ddsCaps.dwCaps = DDSCAPS_TEXTURE | DDSCAPS_MIPMAP | DDSCAPS_COMPLEX | caps;
    d.ddsCaps.dwCaps2 = caps2;
    fmt(f, &d.ddpfPixelFormat);
    CK(IDirectDraw4_CreateSurface(dd, &d, o, NULL));
    if (pal && !strcmp(f, "p8"))
        CK(IDirectDrawSurface4_SetPalette(*o, pal));
    return 0;
}

static int fill(const char* f, IDirectDrawSurface4* s, int k) {
    IDirectDrawSurface4 *t = s, *u;
    int h = 2048;
    for (;;) {
        DDSURFACEDESC2 q;
        memset(&q, 0, sizeof q);
        q.dwSize = sizeof q;
        CK(IDirectDrawSurface4_Lock(t, NULL, &q, DDLOCK_WAIT, NULL));
        int dxt = !strncmp(f, "dxt", 3),
            n = dxt ? (h / 4 ? h / 4 : 1) * (h / 4 ? h / 4 : 1) * (f[3] == '1' ? 8 : 16) : h * q.lPitch;
        for (int i = 0; i < n; i++)
            ((BYTE*)q.lpSurface)[i] = (BYTE)(i * 7 + k * 31 + (i >> 11));
        IDirectDrawSurface4_Unlock(t, NULL);
        DDSCAPS2 c = {DDSCAPS_TEXTURE | DDSCAPS_MIPMAP};
        if (h < 2 || FAILED(IDirectDrawSurface4_GetAttachedSurface(t, &c, &u)))
            return 0;
        t = u;
        h /= 2;
    }
}

static int draw(IDirect3DTexture2** t, int n) {
    D3DTLVERTEX v[4];
    memset(v, 0, sizeof v);
    for (int i = 0; i < 4; i++) {
        v[i].sx = (i & 1) * 600.f;
        v[i].sy = (i >> 1) * 440.f;
        v[i].sz = .5f;
        v[i].rhw = 1;
        v[i].color = 0xFFFFFFFF;
        v[i].tu = (float)(i & 1);
        v[i].tv = (float)(i >> 1);
    }
    CK(IDirect3DDevice3_BeginScene(dev));
    for (int i = 0; i < n; i++) {
        CK(IDirect3DDevice3_SetTexture(dev, 0, t[i]));
        CK(IDirect3DDevice3_DrawPrimitive(dev, D3DPT_TRIANGLESTRIP, D3DFVF_TLVERTEX, v, 4, 0));
    }
    CK(IDirect3DDevice3_EndScene(dev));
    RECT r = {0, 0, 640, 480}, z;
    GetClientRect(w, &z);
    MapWindowPoints(w, NULL, (POINT*)&z, 2);
    IDirectDrawSurface4_Blt(prim, &z, back, &r, DDBLT_WAIT, NULL);
    return 0;
}

static HRESULT CALLBACK onfmt(DDPIXELFORMAT* p, void* u) {
    (void)u;
    printf("format %d: flagi %05lX, bitow %lu, maski %lX %lX %lX %lX, fourcc %.4s\n", nfmt++, p->dwFlags,
        p->dwRGBBitCount, p->dwRBitMask, p->dwGBitMask, p->dwBBitMask, p->dwRGBAlphaBitMask,
        p->dwFlags & DDPF_FOURCC ? (char*)&p->dwFourCC : "-");
    return D3DENUMRET_OK;
}

int main(int c, char** a) {
    const char *f = a[1], *m = a[2];
    int n = atoi(a[3]);
    double x[3], y[3], q[3];
    static IDirect3DTexture2* tx[64];
    static IDirectDrawSurface4* sf[64];
    WNDCLASSA k = {0};
    k.lpfnWndProc = DefWindowProcA;
    k.lpszClassName = "tx";
    RegisterClassA(&k);
    w = CreateWindowExA(
        WS_EX_NOACTIVATE, "tx", "pamiec tekstur", WS_POPUP | WS_CAPTION, 40, 40, 330, 260, NULL, NULL, NULL, NULL);
    ShowWindow(w, SW_SHOWNOACTIVATE);
    IDirectDraw* d1;
    DDC cr = (DDC)GetProcAddress(LoadLibraryA("DDraw.dll"), "DirectDrawCreate");
    CK(cr(NULL, &d1, NULL));
    CK(IDirectDraw_QueryInterface(d1, &IID_IDirectDraw4, (void**)&dd));
    CK(IDirectDraw4_SetCooperativeLevel(dd, w, DDSCL_NORMAL));
    DDSURFACEDESC2 d;
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    d.dwFlags = DDSD_CAPS;
    d.ddsCaps.dwCaps = DDSCAPS_PRIMARYSURFACE;
    CK(IDirectDraw4_CreateSurface(dd, &d, &prim, NULL));
    d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT;
    d.dwWidth = 640;
    d.dwHeight = 480;
    d.ddsCaps.dwCaps = DDSCAPS_OFFSCREENPLAIN | DDSCAPS_3DDEVICE | DDSCAPS_VIDEOMEMORY;
    CK(IDirectDraw4_CreateSurface(dd, &d, &back, NULL));
    IDirect3D3* d3;
    CK(IDirectDraw4_QueryInterface(dd, &IID_IDirect3D3, (void**)&d3));
    CK(IDirect3D3_CreateDevice(d3, &IID_IDirect3DHALDevice, back, &dev, NULL));
    IDirect3DViewport3* vp;
    CK(IDirect3D3_CreateViewport(d3, &vp, NULL));
    CK(IDirect3DDevice3_AddViewport(dev, vp));
    D3DVIEWPORT2 v2;
    memset(&v2, 0, sizeof v2);
    v2.dwSize = sizeof v2;
    v2.dwWidth = 640;
    v2.dwHeight = 480;
    v2.dvClipX = -1;
    v2.dvClipY = 1;
    v2.dvClipWidth = v2.dvClipHeight = 2;
    v2.dvMaxZ = 1;
    CK(IDirect3DViewport3_SetViewport2(vp, &v2));
    CK(IDirect3DDevice3_SetCurrentViewport(dev, vp));
    if (n == 0) {
        CK(IDirect3DDevice3_EnumTextureFormats(dev, onfmt, NULL));
        fflush(stdout);
        ExitProcess(0);
    }
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_CULLMODE, D3DCULL_NONE);
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ZENABLE, 0);
    PALETTEENTRY e[256];
    for (int i = 0; i < 256; i++) {
        e[i].peRed = (BYTE)i;
        e[i].peGreen = (BYTE)(255 - i);
        e[i].peBlue = (BYTE)(i * 3);
        e[i].peFlags = 0;
    }
    CK(IDirectDraw4_CreatePalette(dd, DDPCAPS_8BIT | DDPCAPS_ALLOW256, e, &pal, NULL));
    DWORD VC = DDSCAPS_VIDEOMEMORY | DDSCAPS_LOCALVIDMEM;
    int st = !strcmp(m, "staged");
    IDirectDrawSurface4* tmp = NULL;
    IDirect3DTexture2* tt = NULL;
    // one texture first, so that the driver's one-time buffers are not counted
    for (int i = 0; i <= n; i++) {
        if (i == 1) {
            draw(tx, 1);
            pump();
            Sleep(500);
            mem(x);
        }
        if (make(f, st || !strcmp(m, "video") ? VC : 0, !strcmp(m, "managed") ? DDSCAPS2_TEXTUREMANAGE : 0, &sf[i]))
            return 1;
        CK(IDirectDrawSurface4_QueryInterface(sf[i], &IID_IDirect3DTexture2, (void**)&tx[i]));
        if (st) {
            if (!tmp) {
                if (make(f, DDSCAPS_SYSTEMMEMORY, 0, &tmp))
                    return 1;
                CK(IDirectDrawSurface4_QueryInterface(tmp, &IID_IDirect3DTexture2, (void**)&tt));
            }
            if (fill(f, tmp, i))
                return 1;
            CK(IDirect3DTexture2_Load(tx[i], tt));
        } else if (fill(f, sf[i], i))
            return 1;
    }
    mem(y);
    for (int i = 0; i < 90; i++) {
        if (draw(tx, n + 1))
            return 1;
        pump();
        Sleep(10);
    }
    mem(q);
    printf(
        "%-5s %-8s na teksture 2048: po wczytaniu %5.1f MB (prywatna %5.1f, zmapowana %5.1f), po 90 klatkach %5.1f MB (prywatna %5.1f)\n",
        f, m, (x[0] - y[0]) / n, (y[1] - x[1]) / n, (y[2] - x[2]) / n, (x[0] - q[0]) / n, (q[1] - x[1]) / n);
    if (c > 4) {
        DDSURFACEDESC2 z;
        memset(&z, 0, sizeof z);
        z.dwSize = sizeof z;
        CK(IDirectDrawSurface4_Lock(back, NULL, &z, DDLOCK_WAIT | DDLOCK_READONLY, NULL));
        unsigned s = 2166136261u;
        for (int j = 0; j < 480; j++)
            for (int i = 0; i < 640 * 4; i++)
                s = (s ^ ((BYTE*)z.lpSurface)[j * z.lPitch + i]) * 16777619u;
        IDirectDrawSurface4_Unlock(back, NULL);
        printf("      suma obrazu %08x\n", s);
    }
    fflush(stdout);
    ExitProcess(0);
}
