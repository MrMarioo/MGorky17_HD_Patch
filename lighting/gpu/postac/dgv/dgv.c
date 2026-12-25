// dgv.exe frame.bin [orto] : draws a recorded frame through the game's dgVoodoo (small window) and puts character.h on top.
// With black light every model sample must turn black and nothing else may change; the rest is reported as an error.
#define WIN32_LEAN_AND_MEAN
#define _CRT_SECURE_NO_WARNINGS
#define COBJMACROS
#include <windows.h>
#include <stdio.h>
#include <math.h>
#define DIRECT3D_VERSION 0x0600
#define DIRECTDRAW_VERSION 0x0600
#include <ddraw.h>
#include <d3d.h>
#include <d3d11.h>
#include "../character.h"
#pragma comment(lib, "d3d11.lib")
#pragma comment(lib, "dxguid.lib")
#pragma comment(lib, "user32.lib")
#define CK(x)                                                                                                          \
    do {                                                                                                               \
        HRESULT h_ = (x);                                                                                              \
        if (FAILED(h_)) {                                                                                              \
            printf("BLAD linia %d: 0x%08lX\n", __LINE__, h_);                                                          \
            exit(3);                                                                                                   \
        }                                                                                                              \
    } while (0)
static const GUID I_DD4 = {0x9c59509a, 0x39bd, 0x11d1, {0x8c, 0x4a, 0x00, 0xc0, 0x4f, 0xd9, 0x30, 0xc5}},
                  I_D3D3 = {0xbb223240, 0xe72b, 0x11d0, {0xa9, 0xb4, 0x00, 0xaa, 0x00, 0xc0, 0x99, 0x3e}},
                  I_HAL = {0x84e63de0, 0x46aa, 0x11cf, {0x81, 0x6f, 0x00, 0x00, 0xc0, 0x20, 0x15, 0x6e}};
static ID3D11Device* g_dev;
static ID3D11DeviceContext* g_ctx;
static BYTE *g_p, g_o[5];

static HRESULT WINAPI h_create(IDXGIAdapter* a, D3D_DRIVER_TYPE t, HMODULE s, UINT f, const D3D_FEATURE_LEVEL* l,
    UINT n, UINT v, ID3D11Device** d, D3D_FEATURE_LEVEL* o, ID3D11DeviceContext** c) {
    BYTE j[5];
    memcpy(j, g_p, 5);
    memcpy(g_p, g_o, 5);
    FlushInstructionCache(GetCurrentProcess(), g_p, 5);
    HRESULT hr = ((HRESULT(WINAPI*)(IDXGIAdapter*, D3D_DRIVER_TYPE, HMODULE, UINT, const D3D_FEATURE_LEVEL*, UINT, UINT,
        ID3D11Device**, D3D_FEATURE_LEVEL*, ID3D11DeviceContext**))g_p)(a, t, s, f, l, n, v, d, o, c);
    memcpy(g_p, j, 5);
    FlushInstructionCache(GetCurrentProcess(), g_p, 5);
    if (SUCCEEDED(hr) && d && *d) {
        g_dev = *d;
        ID3D11Device_GetImmediateContext(g_dev, &g_ctx);
    }
    return hr;
}

static HRESULT CALLBACK zf(DDPIXELFORMAT* p, void* u) {
    if (p->dwFlags == DDPF_ZBUFFER && p->dwZBufferBitDepth == 16) {
        *(DDPIXELFORMAT*)u = *p;
        return 0;
    }
    return 1;
}

typedef struct {
    float x, y, z, rhw;
    DWORD c, s;
    float t[4];
} GV;

#define FVF (D3DFVF_XYZRHW | D3DFVF_DIFFUSE | D3DFVF_SPECULAR | D3DFVF_TEX2)

static BYTE* grab(ID3D11RenderTargetView* r, D3D11_TEXTURE2D_DESC* d) {
    static ID3D11Texture2D *one, *cpu;
    ID3D11Resource* t;
    ID3D11RenderTargetView_GetResource(r, &t);
    ID3D11Texture2D_GetDesc((ID3D11Texture2D*)t, d);
    D3D11_RENDER_TARGET_VIEW_DESC vd;
    ID3D11RenderTargetView_GetDesc(r, &vd);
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
    for (UINT y = 0; y < d->Height; y++)
        memcpy(p + y * d->Width * 4, (BYTE*)m.pData + y * m.RowPitch, d->Width * 4);
    ID3D11DeviceContext_Unmap(g_ctx, (ID3D11Resource*)cpu, 0);
    return p;
}

static void bmp(const char* n, const BYTE* p, int w, int h, int bgr) {
    BYTE* q = malloc(w * h * 4);
    memcpy(q, p, w * h * 4);
    if (!bgr)
        for (int i = 0; i < w * h; i++) {
            q[i * 4] = p[i * 4 + 2];
            q[i * 4 + 2] = p[i * 4];
        }
    BITMAPFILEHEADER f = {0x4D42, 54 + w * h * 4, 0, 0, 54};
    BITMAPINFOHEADER b = {40, w, -h, 1, 32};
    FILE* o = fopen(n, "wb");
    fwrite(&f, 14, 1, o);
    fwrite(&b, 40, 1, o);
    fwrite(q, 4, w * h, o);
    fclose(o);
    free(q);
}

int main(int ac, char** av) {
    if (ac < 2)
        return 9;
    int orto = ac > 2 && !strcmp(av[2], "orto");
    setvbuf(stdout, NULL, _IONBF, 0);
    SetProcessDPIAware();
    FILE* f = fopen(av[1], "rb");
    int h[6];
    if (!f || fread(h, 4, 6, f) != 6)
        return 2;
    int sx = h[1], sy = h[2], nv = h[3], ni = h[4];
    float* kv = malloc(nv * 16);
    DWORD* ki = malloc(ni * 4);
    fread(kv, 16, nv, f);
    fread(ki, 4, ni, f);
    fclose(f);
    GV* g = calloc(nv, sizeof(GV));
    for (int i = 0; i < nv; i++) {
        g[i].x = kv[i * 4] - sx;
        g[i].y = kv[i * 4 + 1] - sy;
        g[i].z = kv[i * 4 + 2];
        g[i].rhw = orto ? 1 : 1 / kv[i * 4 + 2];
        g[i].c = 0xFFFFFFFF;
    }
    static int cv[512], ci[512];
    int cn = 0, nt = ni / 3;
    DWORD *lo = malloc((nt + 1) * 4), hi = 0;
    lo[nt] = nv;
    WORD* ix = malloc(ni * 2);
    for (int q = nt - 1; q >= 0; q--)
        lo[q] = min(lo[q + 1], min(ki[q * 3], min(ki[q * 3 + 1], ki[q * 3 + 2])));
    for (int q = 0; q < nt; q++) {
        if (!q || (lo[q] > hi && q * 3 - ci[cn - 1] > 3000)) {
            cv[cn] = q ? lo[q] : 0;
            ci[cn++] = q * 3;
        }
        for (int j = 0; j < 3; j++)
            hi = max(hi, ki[q * 3 + j]);
    }
    cv[cn] = nv;
    ci[cn] = ni;
    for (int c = 0; c < cn; c++)
        for (int i = ci[c]; i < ci[c + 1]; i++)
            ix[i] = (WORD)(ki[i] - cv[c]);

    WNDCLASSA wc = {0};
    wc.lpfnWndProc = DefWindowProcA;
    wc.lpszClassName = "postac";
    wc.hInstance = GetModuleHandle(NULL);
    RegisterClassA(&wc);
    HWND w = CreateWindowExA(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, "postac", "postac", WS_POPUP, 40, 40, 640, 480, NULL,
        NULL, wc.hInstance, NULL);
    ShowWindow(w, SW_SHOWNOACTIVATE);
    g_p = (BYTE*)GetProcAddress(LoadLibraryA("d3d11.dll"), "D3D11CreateDevice");
    DWORD op;
    memcpy(g_o, g_p, 5);
    VirtualProtect(g_p, 5, PAGE_EXECUTE_READWRITE, &op);
    g_p[0] = 0xE9;
    *(int*)(g_p + 1) = (int)((BYTE*)h_create - g_p - 5);
    IDirectDraw* d1;
    IDirectDraw4* dd;
    IDirect3D3* d3;
    IDirect3DDevice3* dev;
    IDirectDrawSurface4 *pr, *bk, *zb;
    IDirect3DViewport3* vp;
    DDSURFACEDESC2 d;
    HMODULE L = LoadLibraryA(".\\DDraw.dll");
    if (!L) {
        puts("brak DDraw.dll");
        return 4;
    }
    CK(((HRESULT(WINAPI*)(GUID*, IDirectDraw**, IUnknown*))GetProcAddress(L, "DirectDrawCreate"))(NULL, &d1, NULL));
    CK(IDirectDraw_QueryInterface(d1, &I_DD4, (void**)&dd));
    int flip = getenv("FLIP") != NULL;
    int W0 = GetSystemMetrics(0);
    CK(IDirectDraw4_SetCooperativeLevel(dd, w, flip ? DDSCL_EXCLUSIVE | DDSCL_FULLSCREEN : DDSCL_NORMAL));
    // Needs FullScreenMode and AppControlledScreenMode = false in dgVoodoo.conf (x3), so that dgVoodoo keeps the game mode in a window.
    if (flip) {
        CK(IDirectDraw4_SetDisplayMode(dd, 640, 480, 16, 0, 0));
        if (GetSystemMetrics(0) != W0) {
            puts("tryb ekranu zmieniony, koniec");
            return 6;
        }
    }
    if (flip) {
        memset(&d, 0, sizeof d);
        d.dwSize = sizeof d;
        d.dwFlags = DDSD_CAPS | DDSD_BACKBUFFERCOUNT;
        d.dwBackBufferCount = 1;
        d.ddsCaps.dwCaps = DDSCAPS_PRIMARYSURFACE | DDSCAPS_FLIP | DDSCAPS_COMPLEX | DDSCAPS_3DDEVICE;
        CK(IDirectDraw4_CreateSurface(dd, &d, &pr, NULL));
        DDSCAPS2 c = {DDSCAPS_BACKBUFFER};
        CK(IDirectDrawSurface4_GetAttachedSurface(pr, &c, &bk));
    } else {
        memset(&d, 0, sizeof d);
        d.dwSize = sizeof d;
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

    // Black light: no lamps, black vertex colours, empty level depth.
    static float dep[640 * 480];
    static PmLevel lv;
    for (int i = 0; i < 3; i++)
        lv.M[i * 4] = 1;
    lv.S = 1;
    lv.zb = 1;
    lv.orto = orto;
    lv.w = 640;
    lv.h = 480;
    lv.dep = dep;
    int ready = 0;
    // SZARE=1..254: grey light under a white level (one white vertex per part), so that samples multiplied twice show up as too dark.
    int grey = getenv("SZARE") ? atoi(getenv("SZARE")) : 0;
    static const float OFF[] = {0, .5f, .5f / 3, 1 / 3.f, -.5f / 3, -.5f};
    double zmin = 1, zmax = 0;
    for (int i = 0; i < nv; i++) {
        zmin = min(zmin, g[i].z);
        zmax = max(zmax, g[i].z);
    }
    float zq = (float)(zmin + zmax) / 2;
    for (int n = 0; n < 14; n++) {
        MSG m;
        while (PeekMessageA(&m, NULL, 0, 0, PM_REMOVE))
            DispatchMessageA(&m);
        int B0 = 255, mode = n - 2, gd = mode >= 6;
        float off = OFF[mode < 0 ? 0 : mode % 6];
        memset(&d, 0, sizeof d);
        d.dwSize = sizeof d;
        CK(IDirectDrawSurface4_Lock(bk, NULL, &d, DDLOCK_WAIT, NULL));
        for (int y = 0; y < 480; y++)
            for (int x = 0; x < 640; x++)
                ((WORD*)((BYTE*)d.lpSurface + y * d.lPitch))[x] = 0x07E0;
        IDirectDrawSurface4_Unlock(bk, NULL);
        DDBLTFX fx;
        memset(&fx, 0, sizeof fx);
        fx.dwSize = sizeof fx;
        fx.dwFillDepth = 0xFFFF;
        CK(IDirectDrawSurface4_Blt(zb, NULL, NULL, NULL, DDBLT_DEPTHFILL | DDBLT_WAIT, &fx));
        CK(IDirect3DDevice3_BeginScene(dev));
        IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_CULLMODE, D3DCULL_NONE);
        IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ZENABLE, 1);
        IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ZWRITEENABLE, 1);
        IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ZFUNC, D3DCMP_LESSEQUAL);
        IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_SPECULARENABLE, 0);
        GV q[4];
        memset(q, 0, sizeof q);
        for (int j = 0; j < 4; j++) {
            q[j].x = j & 1 ? 700.f : -10.f;
            q[j].y = j & 2 ? 260.f : 180.f;
            q[j].z = zq;
            q[j].rhw = 1;
            q[j].c = 0xFF0000FF;
        }
        if (gd)
            CK(IDirect3DDevice3_DrawPrimitive(dev, D3DPT_TRIANGLESTRIP, FVF, q, 4, 0));
        for (int c = 0; c < cn; c++)
            CK(IDirect3DDevice3_DrawIndexedPrimitive(
                dev, D3DPT_TRIANGLELIST, FVF, g + cv[c], cv[c + 1] - cv[c], ix + ci[c], ci[c + 1] - ci[c], 0));
        // dgVoodoo keeps the last triangles in its own buffer. OPROZNIJ picks the call that should push them to Direct3D 11.
        int fl = getenv("OPROZNIJ") ? atoi(getenv("OPROZNIJ")) : 0;
        LARGE_INTEGER t0, t1, tf;
        QueryPerformanceFrequency(&tf);
        QueryPerformanceCounter(&t0);
        GV o[3];
        memset(o, 0, sizeof o);
        for (int j = 0; j < 3; j++) {
            o[j].x = o[j].y = -50;
            o[j].z = .5f;
            o[j].rhw = 1;
        }
        if (fl == 1) {
            IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ALPHABLENDENABLE, 1);
            IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ALPHABLENDENABLE, 0);
        }
        if (fl == 2) {
            IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ALPHABLENDENABLE, 1);
            CK(IDirect3DDevice3_DrawPrimitive(dev, D3DPT_TRIANGLELIST, FVF, o, 3, 0));
            IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ALPHABLENDENABLE, 0);
        }
        if (fl == 3) {
            CK(IDirect3DDevice3_EndScene(dev));
            CK(IDirect3DDevice3_BeginScene(dev));
        }
        if (fl == 4) {
            CK(IDirectDrawSurface4_Lock(bk, NULL, &d, DDLOCK_WAIT | DDLOCK_READONLY, NULL));
            IDirectDrawSurface4_Unlock(bk, NULL);
        }
        if (fl == 5) {
            D3DVIEWPORT2 v2 = v;
            v2.dwWidth = 8;
            v2.dwHeight = 8;
            IDirect3DViewport3_SetViewport2(vp, &v2);
            CK(IDirect3DDevice3_DrawPrimitive(dev, D3DPT_TRIANGLELIST, FVF, o, 3, 0));
            IDirect3DViewport3_SetViewport2(vp, &v);
        }
        if (fl == 6) {
            DDBLTFX b2;
            memset(&b2, 0, sizeof b2);
            b2.dwSize = sizeof b2;
            RECT r0 = {0, 0, 1, 1};
            b2.dwFillDepth = 0xFFFF;
            CK(IDirectDrawSurface4_Blt(zb, &r0, NULL, NULL, DDBLT_DEPTHFILL | DDBLT_WAIT, &b2));
        }
        QueryPerformanceCounter(&t1);
        if (fl && n >= 11)
            printf("oproznienie %d: %.3f ms\n", fl, (t1.QuadPart - t0.QuadPart) * 1e3 / tf.QuadPart);
        if (n >= 1 && g_ctx) {
            ID3D11RenderTargetView* r = NULL;
            ID3D11DepthStencilView* z = NULL;
            D3D11_VIEWPORT vw[16];
            UINT nw = 16;
            ID3D11DeviceContext_OMGetRenderTargets(g_ctx, 1, &r, &z);
            ID3D11DeviceContext_RSGetViewports(g_ctx, &nw, vw);
            if (!r) {
                puts("brak celu");
                return 5;
            }
            if (!ready) {
                CK(pm_init(g_dev, g_ctx, &lv));
                ready = 1;
                D3D11_RENDER_TARGET_VIEW_DESC rd;
                ID3D11RenderTargetView_GetDesc(r, &rd);
                D3D11_DEPTH_STENCIL_VIEW_DESC zd = {0};
                if (z)
                    ID3D11DepthStencilView_GetDesc(z, &zd);
                D3D11_TEXTURE2D_DESC td;
                free(grab(r, &td));
                {
                    ID3D11Resource* t;
                    ID3D11RenderTargetView_GetResource(r, &t);
                    ID3D11Texture2D_GetDesc((ID3D11Texture2D*)t, &td);
                    ID3D11Resource_Release(t);
                }
                printf(
                    "cel %ux%u format %d widok %d MSAA %u; glebia: widok %d wymiar %d flagi %u; viewport %.2f %.2f %.2f %.2f z %.2f..%.2f (%u)\n",
                    td.Width, td.Height, td.Format, rd.Format, td.SampleDesc.Count, zd.Format, zd.ViewDimension,
                    zd.Flags, vw[0].TopLeftX, vw[0].TopLeftY, vw[0].Width, vw[0].Height, vw[0].MinDepth, vw[0].MaxDepth,
                    nw);
            }
            if (mode >= 0) {
                D3D11_TEXTURE2D_DESC td;
                BYTE* a = grab(r, &td);
                pm.off[0] = pm.off[1] = off;
                pm_begin(sx, sy, NULL, 0);
                GV* g2 = malloc(nv * sizeof(GV));
                memcpy(g2, g, nv * sizeof(GV));
                for (int i = 0; i < nv; i++)
                    g2[i].c = 0xFF000000 | grey * 0x10101;
                if (grey)
                    for (int c = 0; c < cn; c++)
                        g2[cv[c]].c = 0xFFFFFFFF;
                for (int c = 0; c < cn; c++) {
                    int B1 = pm_add(
                        (BYTE*)(g2 + cv[c]), sizeof(GV), cv[c + 1] - cv[c], ix + ci[c], ci[c + 1] - ci[c], 16, 1, 0);
                    if (!B1)
                        printf("pm_add %d odrzucone\n", c);
                    B0 = B1;
                }
                free(g2);
                PmState s0, s1;
                pm_save(&s0);
                HRESULT hr = pm_draw(r, gd ? z : NULL, &vw[0]);
                pm_save(&s1);
                int same = !memcmp(&s0, &s1, sizeof s0);
                {
                    PmState t = s1;
                    pm_restore(&t);
                    pm_restore(&s0);
                }
                BYTE* b = grab(r, &td);
                double e1 = 0, e2 = 0, cov = 0;
                int big = 0, N = td.Width * td.Height, R = td.Format == DXGI_FORMAT_B8G8R8A8_UNORM ? 2 : 0;
                for (int i = 0; i < N; i++) {
                    int ra = a[i * 4 + R], ga = a[i * 4 + 1], ba = a[i * 4 + 2 - R], rb = b[i * 4 + R],
                        gb = b[i * 4 + 1], bb = b[i * 4 + 2 - R];
                    cov += ra;
                    e1 += rb;
                    int k = max(ga - ra - gb, ba - ra - bb);
                    if (k > 0)
                        e2 += k;
                    if (rb > 24 || k > 24)
                        big++;
                }
                printf(
                    "%s przesuniecie %.3f: hr %08lX, stan przywrocony %s, pole modeli %.0f px, nieobjete %.1f px (%.3f%%), zaciemnione tlo %.1f px (%.3f%%), pikseli z bledem >10%%: %d\n",
                    gd ? "glebia dgVoodoo" : "glebia wlasna  ", off, hr, same ? "tak" : "NIE", cov / 255, e1 / 255,
                    e1 / cov * 100, e2 / 255, e2 / cov * 100, big);
                if (grey) {
                    double lo = 0, up = 0;
                    int nlo = 0;
                    for (int i = 0; i < N; i++) {
                        int ra = a[i * 4 + R], rb = b[i * 4 + R];
                        if (ra < 250)
                            continue;
                        double k = rb - ra * grey / (double)B0;
                        if (k < -2) {
                            lo -= k / 255;
                            if (k < -12)
                                nlo++;
                        }
                        if (k > 2)
                            up += k / 255;
                    }
                    printf("   szare %d/%d: za ciemne %.1f px (%.3f%%), z bledem >5%%: %d, za jasne %.1f px\n", grey,
                        B0, lo, lo / (cov / 255) * 100, nlo, up);
                }
                if (mode % 6 == 0) {
                    bmp(gd ? "dgv_gl_przed.bmp" : "dgv_przed.bmp", a, td.Width, td.Height, R);
                    bmp(gd ? "dgv_gl_po.bmp" : "dgv_po.bmp", b, td.Width, td.Height, R);
                }
                free(a);
                free(b);
            }
            ID3D11RenderTargetView_Release(r);
            if (z)
                ID3D11DepthStencilView_Release(z);
        }
        for (int j = 0; j < 4; j++) {
            q[j].x = j & 1 ? 40.f : 10.f;
            q[j].y = j & 2 ? 40.f : 10.f;
            q[j].z = .1f;
            q[j].c = 0xFFFF8020;
        }
        CK(IDirect3DDevice3_DrawPrimitive(dev, D3DPT_TRIANGLESTRIP, FVF, q, 4, 0));
        CK(IDirect3DDevice3_EndScene(dev));
        RECT s1 = {0, 0, 640, 480}, r1 = {40, 40, 680, 520};
        if (flip)
            CK(IDirectDrawSurface4_Flip(pr, NULL, DDFLIP_WAIT));
        else
            CK(IDirectDrawSurface4_Blt(pr, &r1, bk, &s1, DDBLT_WAIT, NULL));
        if (n == 13 && !flip) {
            memset(&d, 0, sizeof d);
            d.dwSize = sizeof d;
            CK(IDirectDrawSurface4_Lock(bk, NULL, &d, DDLOCK_WAIT, NULL));
            printf("kwadrat narysowany po module: %04X (ma byc ok. FC04)\n",
                ((WORD*)((BYTE*)d.lpSurface + 25 * d.lPitch))[25]);
            IDirectDrawSurface4_Unlock(bk, NULL);
        }
    }
    pm_free();
    fflush(stdout);
    ExitProcess(0);
}
