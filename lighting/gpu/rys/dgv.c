// dgv.exe scene.txt : the game's own drawing code (0x44D200 .. 0x40E6D0) through its dgVoodoo in a small window, mixed with ry_draw on the same targets.
#define COBJMACROS
#define _CRT_SECURE_NO_WARNINGS
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdio.h>
#include <stdarg.h>
#include <math.h>
#define DIRECT3D_VERSION 0x0600
#define DIRECTDRAW_VERSION 0x0600
#include <ddraw.h>
#include <d3d.h>

static void rt_log(const char* f, ...) {
    va_list a;
    if (!getenv("LOG"))
        return;
    va_start(a, f);
    vprintf(f, a);
    printf("\n");
    va_end(a);
}

#include "baza/rtlib.h"
#include <d3d11sdklayers.h>
#include <psapi.h>
#pragma comment(lib, "gdiplus.lib")
#pragma comment(lib, "user32.lib")
#pragma comment(lib, "gdi32.lib")
#pragma comment(lib, "dxguid.lib")
#define ry_log(...) (printf(__VA_ARGS__), printf("\n"))
#define sk_log ry_log
#include "draw.h"
#include "hook.h"
#include "scene.h"
#include "load.h"
#include "picture.h"
#define CK(x)                                                                                                          \
    do {                                                                                                               \
        HRESULT h_ = (x);                                                                                              \
        if (FAILED(h_)) {                                                                                              \
            printf("BLAD linia %d: 0x%08lX\n", __LINE__, h_);                                                          \
            fflush(stdout);                                                                                            \
            ExitProcess(3);                                                                                            \
        }                                                                                                              \
    } while (0)
static const GUID I_DD4 = {0x9c59509a, 0x39bd, 0x11d1, {0x8c, 0x4a, 0x00, 0xc0, 0x4f, 0xd9, 0x30, 0xc5}},
                  I_D3D3 = {0xbb223240, 0xe72b, 0x11d0, {0xa9, 0xb4, 0x00, 0xaa, 0x00, 0xc0, 0x99, 0x3e}},
                  I_HAL = {0x84e63de0, 0x46aa, 0x11cf, {0x81, 0x6f, 0x00, 0x00, 0xc0, 0x20, 0x15, 0x6e}},
                  I_TEX = {0x93281502, 0x8cf8, 0x11d0, {0x89, 0xab, 0x00, 0xa0, 0xc9, 0x05, 0x41, 0x29}};
#define FVF 0x2C4

static ID3D11Device* g_dev;
static ID3D11DeviceContext* g_ctx;
static BYTE *g_p, g_o[5];
static int g_ncr;

static HRESULT WINAPI h_create(IDXGIAdapter* a, D3D_DRIVER_TYPE t, HMODULE s, UINT f, const D3D_FEATURE_LEVEL* l,
    UINT n, UINT v, ID3D11Device** d, D3D_FEATURE_LEVEL* o, ID3D11DeviceContext** c) {
    typedef HRESULT(WINAPI * F)(IDXGIAdapter*, D3D_DRIVER_TYPE, HMODULE, UINT, const D3D_FEATURE_LEVEL*, UINT, UINT,
        ID3D11Device**, D3D_FEATURE_LEVEL*, ID3D11DeviceContext**);
    BYTE j[5];
    memcpy(j, g_p, 5);
    memcpy(g_p, g_o, 5);
    FlushInstructionCache(GetCurrentProcess(), g_p, 5);
    HRESULT hr = getenv("DEBUG") ? ((F)g_p)(a, t, s, f | D3D11_CREATE_DEVICE_DEBUG, l, n, v, d, o, c) : E_FAIL;
    if (FAILED(hr))
        hr = ((F)g_p)(a, t, s, f, l, n, v, d, o, c);
    memcpy(g_p, j, 5);
    FlushInstructionCache(GetCurrentProcess(), g_p, 5);
    if (SUCCEEDED(hr) && d && *d) {
        g_dev = *d;
        ID3D11Device_GetImmediateContext(g_dev, &g_ctx);
        g_ncr++;
        {
            IDXGIDevice* x;
            IDXGIAdapter* q;
            DXGI_ADAPTER_DESC z;
            if (SUCCEEDED(ID3D11Device_QueryInterface(g_dev, &IID_IDXGIDevice, (void**)&x)) &&
                SUCCEEDED(IDXGIDevice_GetAdapter(x, &q)) && SUCCEEDED(IDXGIAdapter_GetDesc(q, &z)))
                printf("karta: %ls\n", z.Description);
        }
    }
    return hr;
}

static int debug_dump(void) {
    ID3D11InfoQueue* q;
    int bad = 0;
    if (FAILED(ID3D11Device_QueryInterface(g_dev, &IID_ID3D11InfoQueue, (void**)&q)))
        return -1;
    UINT64 n = ID3D11InfoQueue_GetNumStoredMessages(q);
    for (UINT64 i = 0; i < n; i++) {
        SIZE_T z = 0;
        ID3D11InfoQueue_GetMessage(q, i, NULL, &z);
        D3D11_MESSAGE* m = malloc(z);
        ID3D11InfoQueue_GetMessage(q, i, m, &z);
        if (m->Severity <= D3D11_MESSAGE_SEVERITY_WARNING) {
            if (bad++ < 12)
                printf("D3D11: %s\n", m->pDescription);
        }
        free(m);
    }
    ID3D11InfoQueue_ClearStoredMessages(q);
    ID3D11InfoQueue_Release(q);
    return bad;
}

static double now(void) {
    static LARGE_INTEGER f;
    LARGE_INTEGER t;
    if (!f.QuadPart)
        QueryPerformanceFrequency(&f);
    QueryPerformanceCounter(&t);
    return t.QuadPart * 1000.0 / f.QuadPart;
}

static double adresy(void) {
    double s = 0;
    MEMORY_BASIC_INFORMATION b;
    for (BYTE* p = 0; VirtualQuery(p, &b, sizeof b) && (DWORD)p < 0x7FFE0000; p = (BYTE*)b.BaseAddress + b.RegionSize)
        if (b.State != MEM_FREE)
            s += b.RegionSize;
    return s / 1048576;
}

static IDirectDraw4* dd;
static IDirect3DDevice3* dev;
static IDirectDrawSurface4 *bk, *zb;
static char stn[16][64];
static int ntx, tfmt;

static HRESULT CALLBACK zf(DDPIXELFORMAT* p, void* u) {
    if (p->dwFlags == DDPF_ZBUFFER && p->dwZBufferBitDepth == 16) {
        *(DDPIXELFORMAT*)u = *p;
        return 0;
    }
    return 1;
}

// The game's texture object: +8 = IDirect3DTexture2, +0x24 = name. Created like 0x409580: managed texture with all levels, RGB565 (tfmt 1: ARGB8888).
static int texid(const char* n) {
    for (int i = 0; i < ntx; i++)
        if (!strcmp(stn[i], n))
            return i;
    char p[300];
    int w, h;
    _snprintf(p, 300, "../../../textures/new/%s.png", n);
    BYTE* b = img(p, &w, &h);
    if (getenv("TRAWA"))
        for (int i = 0; i < w * h; i++)
            b[i * 4] = b[i * 4 + 1] = b[i * 4 + 2] = (i / 64 + i / w / 64) & 1 ? 200 : 90;
    DDSURFACEDESC2 d;
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT | DDSD_MIPMAPCOUNT;
    d.dwWidth = w;
    d.dwHeight = h;
    d.dwMipMapCount = 1;
    while ((w >> d.dwMipMapCount) && (h >> d.dwMipMapCount))
        d.dwMipMapCount++;
    d.ddsCaps.dwCaps = DDSCAPS_TEXTURE | DDSCAPS_MIPMAP | DDSCAPS_COMPLEX;
    d.ddsCaps.dwCaps2 = DDSCAPS2_TEXTUREMANAGE;
    d.ddpfPixelFormat.dwSize = 32;
    d.ddpfPixelFormat.dwFlags = tfmt ? DDPF_RGB | DDPF_ALPHAPIXELS : DDPF_RGB;
    d.ddpfPixelFormat.dwRGBBitCount = tfmt ? 32 : 16;
    d.ddpfPixelFormat.dwRBitMask = tfmt ? 0xFF0000 : 0xF800;
    d.ddpfPixelFormat.dwGBitMask = tfmt ? 0xFF00 : 0x7E0;
    d.ddpfPixelFormat.dwBBitMask = tfmt ? 0xFF : 0x1F;
    d.ddpfPixelFormat.dwRGBAlphaBitMask = tfmt ? 0xFF000000 : 0;
    IDirectDrawSurface4 *s, *t, *u;
    CK(IDirectDraw4_CreateSurface(dd, &d, &s, NULL));
    t = s;
    for (;;) {
        DDSURFACEDESC2 q;
        memset(&q, 0, sizeof q);
        q.dwSize = sizeof q;
        CK(IDirectDrawSurface4_Lock(t, NULL, &q, DDLOCK_WAIT, NULL));
        for (int y = 0; y < h; y++)
            for (int x = 0; x < w; x++) {
                BYTE* c = b + (y * w + x) * 4;
                if (tfmt)
                    ((DWORD*)((BYTE*)q.lpSurface + y * q.lPitch))[x] = 0xFF000000 | *(DWORD*)c;
                else
                    ((WORD*)((BYTE*)q.lpSurface + y * q.lPitch))[x] =
                        (WORD)((c[2] >> 3) << 11 | (c[1] >> 2) << 5 | c[0] >> 3);
            }
        IDirectDrawSurface4_Unlock(t, NULL);
        DDSCAPS2 c = {DDSCAPS_TEXTURE | DDSCAPS_MIPMAP};
        if (w < 2 || h < 2 || FAILED(IDirectDrawSurface4_GetAttachedSurface(t, &c, &u)))
            break;
        t = u;
        w /= 2;
        h /= 2;
        for (int y = 0; y < h; y++)
            for (int x = 0; x < w; x++)
                for (int k = 0; k < 4; k++)
                    b[(y * w + x) * 4 + k] =
                        (BYTE)((b[(y * 2 * w * 2 + x * 2) * 4 + k] + b[(y * 2 * w * 2 + x * 2 + 1) * 4 + k] +
                                   b[((y * 2 + 1) * w * 2 + x * 2) * 4 + k] +
                                   b[((y * 2 + 1) * w * 2 + x * 2 + 1) * 4 + k] + 2) /
                               4);
    }
    free(b);
    BYTE* o = calloc(1, 0x40);
    CK(IDirectDrawSurface4_QueryInterface(s, &I_TEX, (void**)(o + 8)));
    G(0x54A5DC + ntx * 4, void*) = o;
    strcpy(stn[ntx], n);
    return ntx++;
}

// Same work as the planned hook on 0x44D200: model matrix, then either the note for ry_add or the game's own drawing.
static struct {
    float top[9], topt[3];
    int act, nb, n, id[16], tx[16];
    BYTE* arr;
    float* bones;
} mo[32];

static int nmo, cur_act, tryb, nasze;
static BYTE o_model[16];

static void collect(BYTE* mod, DWORD* pose) {
    float R[9], T[3];
    ((void(__fastcall*)(void*, void*, float*, float*))0x44BF50)(mod, 0, R, T);
    ((void(__cdecl*)(float*, float*, int))0x4427F0)(R, T, 0);
    memcpy(mo[nmo].top, (void*)0x5B2B40, 36);
    memcpy(mo[nmo].topt, (void*)0x5B2B30, 12);
    ((void(__cdecl*)(void))0x442B80)();
    Model* M = act[cur_act].M;
    mo[nmo].act = cur_act;
    mo[nmo].n = min(G(mod + 0x20, int), 16);
    mo[nmo].arr = G(mod + 0x24, BYTE*);
    mo[nmo].nb = pose ? M->nb : 0;
    if (pose) {
        mo[nmo].bones = realloc(mo[nmo].bones, M->nb * 48);
        memcpy(mo[nmo].bones, (void*)pose[1], M->nb * 48);
    }
    nmo++;
}

static int __fastcall h_only(BYTE* mod, void* edx, DWORD* pose, int idx, int flat, int a0, int a1) {
    collect(mod, pose);
    return 1;
}

static void collect_all(void) {
    nmo = 0;
    for (cur_act = 0; cur_act < na; cur_act++) {
        Actor* a = &act[cur_act];
        a_pose(a);
        a_base(a);
        collect(a->M->mo, a->M->nb ? a->pose : NULL);
        if (a->W) {
            w_attach(a);
            g_jmp(0x44D200, h_only);
            ((void(__fastcall*)(void*, void*))0x4293F0)(a->fake, 0);
            memcpy((void*)0x44D200, o_model, 16);
        }
    }
}

static void cam_game(RyCam* c) {
    memcpy(c->P, (void*)0x5B2A60, 36);
    memcpy(c->PT, (void*)0x5B2A50, 12);
    memcpy(c->V, (void*)0x620A28, 36);
    memcpy(c->VT, (void*)0x620A18, 12);
    c->cx = G(0x545594, float);
    c->cy = G(0x545590, float);
    c->sx = G(0x54559C, float);
    c->sy = G(0x545598, float);
    c->k = G(0x508348, float);
    c->persp = G(0x5455A0, BYTE);
    c->hw = 320;
    c->hh = 240;
    c->uv[0] = G(0x51C9B4, float);
    c->uv[1] = G(0x51C9B8, float);
    c->uv[2] = G(0x54B09C, float);
    c->uv[3] = G(0x54B0A0, float);
    memcpy(c->amb, (void*)0x602164, 12);
    memcpy(c->dir, (void*)0x60217C, 12);
    c->dd[2] = 1;
}

static double t_probe, t_save, t_draw;
static int n_probe;

static void probe(int t, int opis) {
    double t0 = now();
    if (!rh_probe(t))
        puts("brak celu po rh_probe");
    t_probe += now() - t0;
    n_probe++;
    if (!opis)
        return;
    ID3D11ShaderResourceView* s[16];
    ID3D11DeviceContext_PSGetShaderResources(g_ctx, 0, 16, s);
    for (int i = 0; i < 16; i++)
        if (s[i]) {
            D3D11_SHADER_RESOURCE_VIEW_DESC d;
            ID3D11ShaderResourceView_GetDesc(s[i], &d);
            ID3D11Resource* r;
            ID3D11ShaderResourceView_GetResource(s[i], &r);
            D3D11_TEXTURE2D_DESC q = {0};
            if (d.ViewDimension == D3D11_SRV_DIMENSION_TEXTURE2D ||
                d.ViewDimension == D3D11_SRV_DIMENSION_TEXTURE2DARRAY)
                ID3D11Texture2D_GetDesc((ID3D11Texture2D*)r, &q);
            ID3D11Resource_Release(r);
            printf("  t%d: format %d wymiar %d, %ux%u, poziomow %u, tablica %u\n", i, d.Format, d.ViewDimension,
                q.Width, q.Height,
                d.ViewDimension == D3D11_SRV_DIMENSION_TEXTURE2D ? d.Texture2D.MipLevels : d.Texture2DArray.MipLevels,
                q.ArraySize);
            ID3D11ShaderResourceView_Release(s[i]);
        }
    {
        ID3D11SamplerState* q[4];
        ID3D11DeviceContext_PSGetSamplers(g_ctx, 0, 4, q);
        for (int i = 0; i < 4; i++)
            if (q[i]) {
                D3D11_SAMPLER_DESC d;
                ID3D11SamplerState_GetDesc(q[i], &d);
                printf("  s%d: filtr 0x%X adres %d %d, aniso %u, lod %.1f..%.1f przesuniecie %.2f\n", i, d.Filter,
                    d.AddressU, d.AddressV, d.MaxAnisotropy, d.MinLOD, d.MaxLOD, d.MipLODBias);
                ID3D11SamplerState_Release(q[i]);
            }
        ID3D11BlendState* b;
        float f[4];
        UINT m;
        ID3D11DeviceContext_OMGetBlendState(g_ctx, &b, f, &m);
        if (b) {
            D3D11_BLEND_DESC d;
            ID3D11BlendState_GetDesc(b, &d);
            printf("  mieszanie %d maska zapisu %d a2c %d\n", d.RenderTarget[0].BlendEnable,
                d.RenderTarget[0].RenderTargetWriteMask, d.AlphaToCoverageEnable);
            ID3D11BlendState_Release(b);
        }
        ID3D11DepthStencilState* z;
        ID3D11DeviceContext_OMGetDepthStencilState(g_ctx, &z, &m);
        if (z) {
            D3D11_DEPTH_STENCIL_DESC d;
            ID3D11DepthStencilState_GetDesc(z, &d);
            printf("  glebia: test %d zapis %d funkcja %d\n", d.DepthEnable, d.DepthWriteMask, d.DepthFunc);
            ID3D11DepthStencilState_Release(z);
        }
        ID3D11RasterizerState* r;
        ID3D11DeviceContext_RSGetState(g_ctx, &r);
        if (r) {
            D3D11_RASTERIZER_DESC d;
            ID3D11RasterizerState_GetDesc(r, &d);
            printf("  raster: cull %d ccw %d clip %d nozyce %d msaa %d bias %d %.2f\n", d.CullMode,
                d.FrontCounterClockwise, d.DepthClipEnable, d.ScissorEnable, d.MultisampleEnable, d.DepthBias,
                d.SlopeScaledDepthBias);
            ID3D11RasterizerState_Release(r);
        }
        ID3D11Resource* o;
        ID3D11RenderTargetView_GetResource(rh.rtv, &o);
        D3D11_TEXTURE2D_DESC e;
        ID3D11Texture2D_GetDesc((ID3D11Texture2D*)o, &e);
        ID3D11Resource_Release(o);
        D3D11_RENDER_TARGET_VIEW_DESC w;
        ID3D11RenderTargetView_GetDesc(rh.rtv, &w);
        printf("  cel %ux%u format %d widok %d probek %u, viewport %.2f %.2f %.2f %.2f z %.2f..%.2f\n", e.Width,
            e.Height, e.Format, w.Format, e.SampleDesc.Count, rh.vp.TopLeftX, rh.vp.TopLeftY, rh.vp.Width, rh.vp.Height,
            rh.vp.MinDepth, rh.vp.MaxDepth);
    }
}

static struct {
    ID3D11RenderTargetView* rtv;
    ID3D11DepthStencilView* dsv;
    D3D11_VIEWPORT vp;
    int on;
} duzy;

static int ours(int m, int opis) {
    ID3D11ShaderResourceView* tv[16];
    for (int k = 0; k < mo[m].n; k++) {
        int t = mo[m].tx[k] = G(mo[m].arr + k * 0x88 + 0x6C, int), j;
        for (j = 0; j < k && mo[m].tx[j] != t; j++)
            ;
        if (j < k) {
            tv[k] = tv[j];
            continue;
        }
        probe(t, opis && !k);
        if (!rh.sv)
            return 0;
        tv[k] = rh.sv;
        rh.sv = NULL;
    }
    double t0 = now();
    RyState s;
    ry_save(g_ctx, &s);
    double t1 = now();
    int ok = 1;
    const D3D11_VIEWPORT* vp = &rh.vp;
    if (duzy.on) {
        vp = &duzy.vp;
        ID3D11DeviceContext_OMSetRenderTargets(g_ctx, 1, &duzy.rtv, duzy.dsv);
        ID3D11DeviceContext_RSSetViewports(g_ctx, 1, vp);
    }
    for (int k = 0; k < mo[m].n; k++) {
        ID3D11SamplerState* q = s.sa[0];
        ID3D11DeviceContext_PSSetSamplers(g_ctx, 0, 1, &q);
        ID3D11DeviceContext_PSSetShaderResources(g_ctx, 0, 1, &tv[k]);
        if (mo[m].id[k] < 0 || FAILED(ry_draw(g_ctx, mo[m].id[k], vp, 0)))
            ok = 0;
    }
    double t2 = now();
    ry_restore(g_ctx, &s);
    t_draw += t2 - t1;
    t_save += now() - t2 + t1 - t0;
    for (int k = 0; k < mo[m].n; k++) {
        int j;
        for (j = 0; j < k && mo[m].tx[j] != mo[m].tx[k]; j++)
            ;
        if (j == k)
            SK_REL(tv[k]);
    }
    return ok;
}

static BYTE* grab(D3D11_TEXTURE2D_DESC* d) {
    static ID3D11Texture2D *one, *cpu;
    ID3D11Resource* t;
    ID3D11RenderTargetView_GetResource(rh.rtv, &t);
    ID3D11Texture2D_GetDesc((ID3D11Texture2D*)t, d);
    D3D11_RENDER_TARGET_VIEW_DESC vd;
    ID3D11RenderTargetView_GetDesc(rh.rtv, &vd);
    d->Format = vd.Format;
    if (!one) {
        D3D11_TEXTURE2D_DESC q = *d;
        q.SampleDesc.Count = 1;
        q.SampleDesc.Quality = 0;
        q.MiscFlags = 0;
        CK(ID3D11Device_CreateTexture2D(g_dev, &q, NULL, &one));
        q.BindFlags = 0;
        q.Usage = D3D11_USAGE_STAGING;
        q.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
        CK(ID3D11Device_CreateTexture2D(g_dev, &q, NULL, &cpu));
    }
    if (d->SampleDesc.Count > 1)
        ID3D11DeviceContext_ResolveSubresource(g_ctx, (ID3D11Resource*)one, 0, t, 0, d->Format);
    else
        ID3D11DeviceContext_CopyResource(g_ctx, (ID3D11Resource*)one, t);
    ID3D11DeviceContext_CopyResource(g_ctx, (ID3D11Resource*)cpu, (ID3D11Resource*)one);
    ID3D11Resource_Release(t);
    D3D11_MAPPED_SUBRESOURCE m;
    CK(ID3D11DeviceContext_Map(g_ctx, (ID3D11Resource*)cpu, 0, D3D11_MAP_READ, 0, &m));
    BYTE* p = malloc(d->Width * d->Height * 4);
    int R = d->Format == DXGI_FORMAT_B8G8R8A8_UNORM;
    for (UINT y = 0; y < d->Height; y++)
        for (UINT x = 0; x < d->Width; x++) {
            BYTE *o = p + (y * d->Width + x) * 4, *s = (BYTE*)m.pData + y * m.RowPitch + x * 4;
            o[0] = s[R ? 0 : 2];
            o[1] = s[1];
            o[2] = s[R ? 2 : 0];
            o[3] = 255;
        }
    ID3D11DeviceContext_Unmap(g_ctx, (ID3D11Resource*)cpu, 0);
    return p;
}

static WORD bg565[640 * 480], z16[640 * 480];
static int prep_ok;
static RyLevel rl;

static void lock_fill(IDirectDrawSurface4* s, const WORD* p) {
    DDSURFACEDESC2 d;
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    CK(IDirectDrawSurface4_Lock(s, NULL, &d, DDLOCK_WAIT, NULL));
    for (int y = 0; y < 480; y++)
        memcpy((BYTE*)d.lpSurface + y * d.lPitch, p + y * 640, 1280);
    IDirectDrawSurface4_Unlock(s, NULL);
}

#include "dgv_checks.h"
