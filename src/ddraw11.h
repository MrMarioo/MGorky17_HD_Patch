// The DirectDraw and Direct3D 6 interfaces the game and this patch use, drawn with Direct3D 11. dd_trace.h measured which methods that is.
// The file mod\stary_renderer switches back to dgVoodoo, whose DDraw.dll and D3DImm.dll must then be in the game folder.
#pragma once
#include <d3d11_4.h>
#include <dxgi1_2.h>
#include "d6_caps.h"
#include "d6_vs.h"
#include "d6_ps.h"
#include "d6_full.h"
#include "d6_down.h"
#include "d6_up.h"
#include "d6_blt.h"
#include "d6_depth.h"
#include "d6_deep.h"
#include "d6_show.h"
#define D6API HRESULT STDMETHODCALLTYPE
#define D6_S d6.scale  // target pixels per game pixel, 1 to D6_SMAX
#define D6_SMAX 4
#define D6_W 640
#define D6_H 480
#define D6_MS 4
#define D6_VB (8 << 20)
#define D6_IB (2 << 20)
#define D6_REL(p)                                                                                                      \
    do {                                                                                                               \
        if (p)                                                                                                         \
            IUnknown_Release((IUnknown*)(p));                                                                          \
        (p) = NULL;                                                                                                    \
    } while (0)
#define D6_C(f) ID3D11DeviceContext_##f
#define D6_IN EnterCriticalSection(&d6.cs)
#define D6_OUT(r)                                                                                                      \
    do {                                                                                                               \
        LeaveCriticalSection(&d6.cs);                                                                                  \
        return r;                                                                                                      \
    } while (0)

typedef struct {
    ID3D11Texture2D *t, *low;
    ID3D11RenderTargetView *v, *lowv;
    ID3D11ShaderResourceView* lows;
    WORD* mem;
    int known;
} D6Target;  // t: big target, low and mem: its 640x480 RGB565 image, known: that image is up to date

enum { D6_FRONT, D6_BACK, D6_DEPTH, D6_PLAIN, D6_TEX };

typedef struct D6Surf {
    void **v4, **v1, **vt, **vg;  // IDirectDrawSurface4, IDirectDrawSurface, IDirect3DTexture2, IDirectDrawGammaControl
    struct D6Surf *top, *next, *zbuf;
    LONG ref;  // counted in top: a mip chain or a flip chain lives and dies as one
    int kind, w, h, bytes, level, levels, alpha, sent, gen;
    DWORD caps, caps2, flags;
    DDPIXELFORMAT pf;
    BYTE* mem;
    D6Target* rt;
    ID3D11Texture2D* tex;
    ID3D11ShaderResourceView* srv;
} D6Surf;

typedef struct {
    void **v1, **v4, **v3;  // IDirectDraw, IDirectDraw4, IDirect3D3
    LONG ref;
} D6Draw;

typedef struct {
    void** v;
    LONG ref;
    D3DVIEWPORT2 vp;
} D6View;

typedef struct {
    void** v;
    LONG ref;
    HWND w;
} D6Obj;

typedef struct {
    float view[4];
    UINT col[2][4], alp[2][4], misc[4];
} D6Const;

typedef struct {
    float from[4];
    int lim[4], at[4];
} D6Copy;

static struct {
    int on, dead, lost, hard, gen;  // gen: number of cards taken so far; hard: background depth in steps, as the game wrote it
    CRITICAL_SECTION cs;
    ID3D11Device* dev;
    ID3D11DeviceContext* ctx;
    IDXGIFactory2* fac;
    IDXGISwapChain1* sc;
    ID3D11RenderTargetView* scv;
    UINT sw, sh;
    HWND wnd;
    WNDPROC proc;
    int full, border;  // full: covers the monitor, border: as a plain window the others may cover
    int scale, want;   // want: scale for the next display set-up
    D6Target tg[2];
    ID3D11Texture2D *one, *up, *rd, *z, *zlow, *ramp;
    ID3D11ShaderResourceView *ones, *ups, *zs, *ramps;
    ID3D11DepthStencilView* zv;
    ID3D11RenderTargetView* zlowv;
    ID3D11VertexShader *vs, *vfull;
    ID3D11PixelShader *ps, *down, *put, *blt, *depth, *deep, *show;
    ID3D11InputLayout* il;
    ID3D11Buffer *cb, *cc, *vb, *ib;
    UINT vpos, ipos;
    ID3D11SamplerState* smp[4][4];
    ID3D11BlendState* bl[13][13];
    ID3D11DepthStencilState *ds[2][9], *dsno;
    ID3D11RasterizerState *ra[2][2], *rcopy;
    D6Const last;
    int fresh;
    DWORD rs[160], ts[8][32];
    D6Surf *tx[8], *back;
    D6View* view;
    D6Obj device;
    DWORD mw, mh, mb;
    WORD gamma[3][256];
    double wait, t0;
    int frames, draws, fetches, textures;
    __int64 bytes;
} d6;

static void d6_missing(const char* what) {
    static const char* seen[128];
    static int n;
    for (int i = 0; i < n; i++)
        if (seen[i] == what)
            return;
    if (n < 128)
        seen[n++] = what;
    logf("WLASNY: niezrobione: %s", what);
}

#define D6_NO1(f)                                                                                                      \
    static D6API f(void* a) {                                                                                          \
        return d6_missing(#f), DDERR_UNSUPPORTED;                                                                      \
    }
#define D6_NO2(f)                                                                                                      \
    static D6API f(void* a, DWORD b) {                                                                                 \
        return d6_missing(#f), DDERR_UNSUPPORTED;                                                                      \
    }
#define D6_NO3(f)                                                                                                      \
    static D6API f(void* a, DWORD b, DWORD c) {                                                                        \
        return d6_missing(#f), DDERR_UNSUPPORTED;                                                                      \
    }
#define D6_NO4(f)                                                                                                      \
    static D6API f(void* a, DWORD b, DWORD c, DWORD d) {                                                               \
        return d6_missing(#f), DDERR_UNSUPPORTED;                                                                      \
    }
#define D6_NO5(f)                                                                                                      \
    static D6API f(void* a, DWORD b, DWORD c, DWORD d, DWORD e) {                                                      \
        return d6_missing(#f), DDERR_UNSUPPORTED;                                                                      \
    }
#define D6_NO6(f)                                                                                                      \
    static D6API f(void* a, DWORD b, DWORD c, DWORD d, DWORD e, DWORD g) {                                             \
        return d6_missing(#f), DDERR_UNSUPPORTED;                                                                      \
    }
#define D6_NO8(f)                                                                                                      \
    static D6API f(void* a, DWORD b, DWORD c, DWORD d, DWORD e, DWORD g, DWORD h, DWORD i) {                           \
        return d6_missing(#f), DDERR_UNSUPPORTED;                                                                      \
    }

static D6API d6_ok1(void* a) {
    return DD_OK;
}

static D6API d6_ok3(void* a, DWORD b, DWORD c) {
    return DD_OK;
}

#include "d6_gpu.h"
#include "d6_surface.h"
#include "d6_device.h"
#include "d6_window.h"
