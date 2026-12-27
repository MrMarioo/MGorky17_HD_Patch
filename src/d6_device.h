// IDirectDraw, IDirectDraw4, IDirect3D3, IDirect3DDevice3 and IDirect3DViewport3 of ddraw11.h.
#pragma once
#define D6_D1(p) ((D6Draw*)(p))
#define D6_D4(p) ((D6Draw*)((void**)(p)-1))
#define D6_D3(p) ((D6Draw*)((void**)(p)-2))

static D6Draw* d6_last;
static void d6_take_window(HWND w, int full);

static ULONG d6_dd_release(D6Draw* d) {
    ULONG n = InterlockedDecrement(&d->ref);
    if (!n) {
        if (d6_last == d)
            d6_last = NULL;
        free(d);
    }
    return n;
}

static HRESULT d6_dd_query(D6Draw* d, REFIID r, void** o) {
    void* p = r->Data1 == 0x6C14DB80 || !r->Data1 ? (void*)&d->v1
              : r->Data1 == 0x9C59509A            ? (void*)&d->v4
              : r->Data1 == 0xBB223240            ? (void*)&d->v3
                                                  : NULL;
    *o = p;
    if (!p) {
        logf("WLASNY: DirectDraw bez interfejsu %08lX", r->Data1);
        return E_NOINTERFACE;
    }
    InterlockedIncrement(&d->ref);
    return DD_OK;
}

static D6API d1_QI(void* p, REFIID r, void** o) {
    return d6_dd_query(D6_D1(p), r, o);
}

static ULONG STDMETHODCALLTYPE d1_AddRef(void* p) {
    return InterlockedIncrement(&D6_D1(p)->ref);
}

static ULONG STDMETHODCALLTYPE d1_Release(void* p) {
    return d6_dd_release(D6_D1(p));
}

static D6API d4_QI(void* p, REFIID r, void** o) {
    return d6_dd_query(D6_D4(p), r, o);
}

static ULONG STDMETHODCALLTYPE d4_AddRef(void* p) {
    return InterlockedIncrement(&D6_D4(p)->ref);
}

static ULONG STDMETHODCALLTYPE d4_Release(void* p) {
    return d6_dd_release(D6_D4(p));
}

static D6API d3_QI(void* p, REFIID r, void** o) {
    return d6_dd_query(D6_D3(p), r, o);
}

static ULONG STDMETHODCALLTYPE d3_AddRef(void* p) {
    return InterlockedIncrement(&D6_D3(p)->ref);
}

static ULONG STDMETHODCALLTYPE d3_Release(void* p) {
    return d6_dd_release(D6_D3(p));
}

static D6API d4_CreateSurface(void* p, const DDSURFACEDESC2* d, void** o, void* u) {
    D6Surf* s;
    D6_IN;
    HRESULT hr = d6_create_surface(d, &s);
    *o = s;
    D6_OUT(hr);
}

static D6API d1_CreateSurface(void* p, const DDSURFACEDESC2* d, void** o, void* u) {
    HRESULT hr = d4_CreateSurface(p, d, o, u);
    if (SUCCEEDED(hr))
        *o = &((D6Surf*)*o)->v1;
    return hr;
}

static void d6_mode(DDSURFACEDESC2* d) {
    DWORD n = d->dwSize == sizeof(DDSURFACEDESC2) ? sizeof(DDSURFACEDESC2) : sizeof(DDSURFACEDESC);
    memset(d, 0, n);
    d->dwSize = n;
    d->dwFlags = DDSD_HEIGHT | DDSD_WIDTH | DDSD_PITCH | DDSD_PIXELFORMAT | DDSD_REFRESHRATE;
    d->dwWidth = D6_W;
    d->dwHeight = D6_H;
    d->lPitch = D6_W * 2;
    d->ddpfPixelFormat = d6_565;
}

static D6API d6_EnumModes(void* p, DWORD flags, void* want, void* user, LPDDENUMMODESCALLBACK2 f) {
    DDSURFACEDESC2 d;
    d.dwSize = sizeof d;
    d6_mode(&d);
    f(&d, user);
    return DD_OK;
}

static D6API d6_GetMode(void* p, DDSURFACEDESC2* d) {
    d6_mode(d);
    return DD_OK;
}

static D6API d6_GetCaps(void* p, DWORD* a, DWORD* b) {
    for (int i = 0; i < 2; i++) {
        DWORD* c = i ? b : a;
        if (!c)
            continue;
        DWORD n = min(c[0], sizeof d6_caps);
        memcpy(c, d6_caps, n);
        c[0] = n;
    }
    return DD_OK;
}

static D6API d6_Cooperate(void* p, HWND w, DWORD flags) {
    if (w)
        d6_take_window(w, (flags & DDSCL_FULLSCREEN) != 0);
    return DD_OK;
}

static D6API d1_SetMode(void* p, DWORD w, DWORD h, DWORD b) {
    if (w != D6_W || h != D6_H || b != 16)
        logf("WLASNY: tryb %lux%lu %lu bitow, obraz zostaje %dx%d", w, h, b, D6_W, D6_H);
    return DD_OK;
}

static D6API d4_SetMode(void* p, DWORD w, DWORD h, DWORD b, DWORD hz, DWORD flags) {
    return d1_SetMode(p, w, h, b);
}

static D6API d6_VidMem(void* p, void* caps, DWORD* total, DWORD* left) {
    if (total)
        *total = 1073741824;
    if (left)
        *left = 1066041344;
    return DD_OK;
}

static D6API d6_Interval(void* p, DWORD* v) {
    *v = 60;
    return DD_OK;
}

static D6API d6_Blank(void* p, BOOL* v) {
    *v = TRUE;
    return DD_OK;
}

static ULONG STDMETHODCALLTYPE c_Release(void* p) {
    D6Obj* o = (D6Obj*)p;
    ULONG n = InterlockedDecrement(&o->ref);
    if (!n)
        free(o);
    return n;
}

static ULONG STDMETHODCALLTYPE c_AddRef(void* p) {
    return InterlockedIncrement(&((D6Obj*)p)->ref);
}

static D6API c_QI(void* p, REFIID r, void** o) {
    *o = p;
    c_AddRef(p);
    return DD_OK;
}

static D6API c_SetHWnd(void* p, DWORD flags, HWND w) {
    ((D6Obj*)p)->w = w;
    return DD_OK;
}

static D6API c_GetHWnd(void* p, HWND* w) {
    *w = ((D6Obj*)p)->w;
    return DD_OK;
}

D6_NO4(c_GetClipList)
D6_NO3(c_Initialize)
D6_NO2(c_Changed)
D6_NO3(c_SetClipList)
static void* d6_vtc[9] = {(void*)c_QI, (void*)c_AddRef, (void*)c_Release, (void*)c_GetClipList, (void*)c_GetHWnd,
    (void*)c_Initialize, (void*)c_Changed, (void*)c_SetClipList, (void*)c_SetHWnd};

static D6API d6_CreateClipper(void* p, DWORD flags, void** o, void* u) {
    D6Obj* c = (D6Obj*)calloc(1, sizeof *c);
    c->v = d6_vtc;
    c->ref = 1;
    *o = c;
    return DD_OK;
}

D6_NO5(d6_CreatePalette)
D6_NO3(d6_DuplicateSurface)
D6_NO5(d6_EnumSurfaces)
D6_NO3(d6_FourCC)
D6_NO2(d6_GdiSurface)
D6_NO2(d6_ScanLine)
D6_NO2(d6_Initialize)
D6_NO3(d6_SurfaceFromDC)
D6_NO3(d6_Identifier)

static void* d6_vd1[23] = {(void*)d1_QI, (void*)d1_AddRef, (void*)d1_Release, (void*)d6_ok1, (void*)d6_CreateClipper,
    (void*)d6_CreatePalette, (void*)d1_CreateSurface, (void*)d6_DuplicateSurface, (void*)d6_EnumModes,
    (void*)d6_EnumSurfaces, (void*)d6_ok1, (void*)d6_GetCaps, (void*)d6_GetMode, (void*)d6_FourCC, (void*)d6_GdiSurface,
    (void*)d6_Interval, (void*)d6_ScanLine, (void*)d6_Blank, (void*)d6_Initialize, (void*)d6_ok1, (void*)d6_Cooperate,
    (void*)d1_SetMode, (void*)d6_ok3};
static void* d6_vd4[28] = {(void*)d4_QI, (void*)d4_AddRef, (void*)d4_Release, (void*)d6_ok1, (void*)d6_CreateClipper,
    (void*)d6_CreatePalette, (void*)d4_CreateSurface, (void*)d6_DuplicateSurface, (void*)d6_EnumModes,
    (void*)d6_EnumSurfaces, (void*)d6_ok1, (void*)d6_GetCaps, (void*)d6_GetMode, (void*)d6_FourCC, (void*)d6_GdiSurface,
    (void*)d6_Interval, (void*)d6_ScanLine, (void*)d6_Blank, (void*)d6_Initialize, (void*)d6_ok1, (void*)d6_Cooperate,
    (void*)d4_SetMode, (void*)d6_ok3, (void*)d6_VidMem, (void*)d6_SurfaceFromDC, (void*)d6_ok1, (void*)d6_ok1,
    (void*)d6_Identifier};

static const GUID d6_hal = {0x84E63DE0, 0x46AA, 0x11CF, {0x81, 0x6F, 0x00, 0x00, 0xC0, 0x20, 0x15, 0x6E}};
static const GUID d6_rgb = {0xA4665C60, 0x2673, 0x11CF, {0xA3, 0x1A, 0x00, 0xAA, 0x00, 0xB9, 0x33, 0x56}};

// The names are the ones dgVoodoo reports: the game keeps "driver/device" in the registry and looks for it in this list.
#define D6_DRIVER "dgVoodoo DX API Layer"
#define D6_HAL "Direct3D HAL"
#define D6_RGB "RGB Emulation"

static D6API d3_EnumDevices(void* p, LPD3DENUMDEVICESCALLBACK f, void* user) {
    DWORD a[63], b[63];
    memcpy(a, d6_rgb_hal, sizeof a);
    memcpy(b, d6_rgb_hel, sizeof b);
    if (f((GUID*)&d6_rgb, (char*)"dgVoodoo Emulated RGB Device", (char*)D6_RGB, (D3DDEVICEDESC*)a, (D3DDEVICEDESC*)b,
            user) == D3DENUMRET_CANCEL)
        return DD_OK;
    memcpy(a, d6_hal_hal, sizeof a);
    memcpy(b, d6_hal_hel, sizeof b);
    f((GUID*)&d6_hal, (char*)"dgVoodoo Hardware Accelerated Device", (char*)D6_HAL, (D3DDEVICEDESC*)a,
        (D3DDEVICEDESC*)b, user);
    return DD_OK;
}

static D6API d3_FindDevice(void* p, D3DFINDDEVICESEARCH* s, D3DFINDDEVICERESULT* r) {
    r->guid = s->dwFlags & D3DFDS_GUID ? s->guid : d6_hal;
    int rgb = r->guid.Data1 == d6_rgb.Data1;
    memcpy(&r->ddHwDesc, rgb ? d6_rgb_hal : d6_hal_hal, min(sizeof r->ddHwDesc, sizeof d6_hal_hal));
    memcpy(&r->ddSwDesc, rgb ? d6_rgb_hel : d6_hal_hel, min(sizeof r->ddSwDesc, sizeof d6_hal_hel));
    return DD_OK;
}

static D6API d3_EnumZ(void* p, REFGUID g, LPD3DENUMPIXELFORMATSCALLBACK f, void* user) {
    DDPIXELFORMAT z;
    memset(&z, 0, sizeof z);
    z.dwSize = sizeof z;
    z.dwFlags = DDPF_ZBUFFER;
    z.dwZBufferBitDepth = 16;
    z.dwZBitMask = 0xFFFF;
    f(&z, user);
    return DD_OK;
}

static ULONG STDMETHODCALLTYPE v3_Release(void* p) {
    D6View* v = (D6View*)p;
    ULONG n = InterlockedDecrement(&v->ref);
    if (!n) {
        if (d6.view == v)
            d6.view = NULL;
        free(v);
    }
    return n;
}

static ULONG STDMETHODCALLTYPE v3_AddRef(void* p) {
    return InterlockedIncrement(&((D6View*)p)->ref);
}

static D6API v3_QI(void* p, REFIID r, void** o) {
    *o = p;
    v3_AddRef(p);
    return DD_OK;
}

static D6API v3_Get2(void* p, D3DVIEWPORT2* v) {
    *v = ((D6View*)p)->vp;
    return DD_OK;
}

static D6API v3_Set2(void* p, D3DVIEWPORT2* v) {
    ((D6View*)p)->vp = *v;
    return DD_OK;
}

static D6API v3_Clear2(void* p, DWORD n, const D3DRECT* r, DWORD flags, DWORD color, float z, DWORD stencil) {
    D6_IN;
    if (n > 1 || (n && (r->x1 > 0 || r->y1 > 0 || r->x2 < D6_W || r->y2 < D6_H)))
        d6_missing("Clear2 czesci ekranu");
    if (d6.back && (flags & D3DCLEAR_TARGET)) {
        float c[4] = {(color >> 16 & 255) / 255.f, (color >> 8 & 255) / 255.f, (color & 255) / 255.f, 1};
        D6_C(ClearRenderTargetView)(d6.ctx, d6.back->rt->v, c);
        d6.back->rt->known = 0;
    }
    if (flags & D3DCLEAR_ZBUFFER)
        D6_C(ClearDepthStencilView)(d6.ctx, d6.zv, D3D11_CLEAR_DEPTH, z, 0);
    d6_home();
    D6_OUT(DD_OK);
}

D6_NO2(v3_Initialize)
D6_NO2(v3_Get)
D6_NO2(v3_Set)
D6_NO5(v3_Transform)
D6_NO3(v3_Light)
D6_NO2(v3_SetBackground)
D6_NO3(v3_GetBackground)
D6_NO2(v3_SetDepth)
D6_NO3(v3_GetDepth)
D6_NO4(v3_Clear)
D6_NO2(v3_AddLight)
D6_NO2(v3_DeleteLight)
D6_NO4(v3_NextLight)
static void* d6_vv[21] = {(void*)v3_QI, (void*)v3_AddRef, (void*)v3_Release, (void*)v3_Initialize, (void*)v3_Get,
    (void*)v3_Set, (void*)v3_Transform, (void*)v3_Light, (void*)v3_SetBackground, (void*)v3_GetBackground,
    (void*)v3_SetDepth, (void*)v3_GetDepth, (void*)v3_Clear, (void*)v3_AddLight, (void*)v3_DeleteLight,
    (void*)v3_NextLight, (void*)v3_Get2, (void*)v3_Set2, (void*)v3_SetDepth, (void*)v3_GetDepth, (void*)v3_Clear2};

static D6API d3_CreateViewport(void* p, void** o, void* u) {
    D6View* v = (D6View*)calloc(1, sizeof *v);
    v->v = d6_vv;
    v->ref = 1;
    v->vp.dwSize = sizeof v->vp;
    v->vp.dwWidth = D6_W;
    v->vp.dwHeight = D6_H;
    v->vp.dvMaxZ = 1;
    *o = v;
    return DD_OK;
}

static ULONG STDMETHODCALLTYPE e_AddRef(void* p) {
    return InterlockedIncrement(&d6.device.ref);
}

static ULONG STDMETHODCALLTYPE e_Release(void* p) {
    D6_IN;
    ULONG n = InterlockedDecrement(&d6.device.ref);
    if (!n) {
        for (int i = 0; i < 8; i++)
            if (d6.tx[i]) {
                d6_release(d6.tx[i]);
                d6.tx[i] = NULL;
            }
        d6.view = NULL;
    }
    D6_OUT(n);
}

static D6API e_QI(void* p, REFIID r, void** o) {
    *o = NULL;
    if (r->Data1 && r->Data1 != 0xB0AB3B60) {
        logf("WLASNY: Direct3DDevice bez interfejsu %08lX", r->Data1);
        return E_NOINTERFACE;
    }
    *o = p;
    e_AddRef(p);
    return DD_OK;
}

static D6API e_GetCaps(void* p, DWORD* a, DWORD* b) {
    memcpy(a, d6_hal_hal, min(a[0], sizeof d6_hal_hal));
    memcpy(b, d6_hal_hel, min(b[0], sizeof d6_hal_hel));
    return DD_OK;
}

static D6API e_TextureFormats(void* p, LPD3DENUMPIXELFORMATSCALLBACK f, void* user) {
    static const DWORD k[][6] = {{DDPF_RGB, 16, 0x7C00, 0x3E0, 0x1F, 0},
        {DDPF_RGB | DDPF_ALPHAPIXELS, 16, 0x7C00, 0x3E0, 0x1F, 0x8000},
        {DDPF_RGB | DDPF_ALPHAPIXELS, 16, 0xF00, 0xF0, 0xF, 0xF000}, {DDPF_RGB, 16, 0xF800, 0x7E0, 0x1F, 0},
        {DDPF_RGB, 32, 0xFF0000, 0xFF00, 0xFF, 0},
        {DDPF_RGB | DDPF_ALPHAPIXELS, 32, 0xFF0000, 0xFF00, 0xFF, 0xFF000000}};
    for (int i = 0; i < 6; i++) {
        DDPIXELFORMAT t = {sizeof t, k[i][0], 0, {k[i][1]}, {k[i][2]}, {k[i][3]}, {k[i][4]}, {k[i][5]}};
        if (f(&t, user) == D3DENUMRET_CANCEL)
            break;
    }
    return DD_OK;
}

static D6API e_SetCurrentViewport(void* p, void* v) {
    d6.view = (D6View*)v;
    return DD_OK;
}

static D6API e_GetCurrentViewport(void* p, void** v) {
    *v = d6.view;
    if (!d6.view)
        return D3DERR_NOCURRENTVIEWPORT;
    v3_AddRef(d6.view);
    return DD_OK;
}

static D6API e_GetRenderTarget(void* p, void** o) {
    *o = d6.back;
    if (!d6.back)
        return DDERR_NOTFOUND;
    d6_addref(d6.back);
    return DD_OK;
}

static D6API e_SetRenderTarget(void* p, void* s, DWORD flags) {
    if (s != (void*)d6.back)
        d6_missing("inny cel rysowania");
    return DD_OK;
}

static D6API e_GetDirect3D(void* p, void** o) {
    *o = d6_last ? (void*)&d6_last->v3 : NULL;
    if (!d6_last)
        return DDERR_NOTFOUND;
    InterlockedIncrement(&d6_last->ref);
    return DD_OK;
}

static D6API e_GetRenderState(void* p, DWORD s, DWORD* v) {
    *v = s < 160 ? d6.rs[s] : 0;
    return DD_OK;
}

// TEXTUREMAPBLEND is the older name for the operations of stage 0; D3DTBLEND_MODULATE takes alpha from the texture, or from the vertex without one.
static void d6_mapblend(DWORD v) {
    static const DWORD k[9][2] = {
        {4, 2}, {2, 2}, {4, 2}, {13, 3}, {4, 4}, {2, 2}, {4, 2}, {2, 2}, {7, 3}};  // colour and alpha operation
    if (v > 8)
        v = 2;
    if (v == 5 || v == 6)
        d6_missing("TEXTUREMAPBLEND z maska");
    DWORD* t = d6.ts[0];
    t[D3DTSS_COLOROP] = k[v][0];
    t[D3DTSS_ALPHAOP] = k[v][1];
    t[D3DTSS_COLORARG1] = t[D3DTSS_ALPHAARG1] = D3DTA_TEXTURE;
    t[D3DTSS_COLORARG2] = t[D3DTSS_ALPHAARG2] = D3DTA_CURRENT;
}

static D6API e_SetRenderState(void* p, DWORD s, DWORD v) {
    if (s >= 160)
        return DD_OK;
    d6.rs[s] = v;
    if (s == D3DRENDERSTATE_TEXTUREMAPBLEND)
        d6_mapblend(v);
    else if (s == D3DRENDERSTATE_TEXTUREADDRESSU)
        d6.ts[0][D3DTSS_ADDRESSU] = v;
    else if (s == D3DRENDERSTATE_TEXTUREADDRESSV)
        d6.ts[0][D3DTSS_ADDRESSV] = v;
    else if (s == D3DRENDERSTATE_TEXTUREADDRESS)
        d6.ts[0][D3DTSS_ADDRESSU] = d6.ts[0][D3DTSS_ADDRESSV] = v;
    else if (v && (s == D3DRENDERSTATE_ALPHATESTENABLE || s == D3DRENDERSTATE_FOGENABLE ||
                      s == D3DRENDERSTATE_COLORKEYENABLE || s == D3DRENDERSTATE_STENCILENABLE))
        d6_missing("test alfa, mgla, klucz koloru albo szablon");
    else if (s == D3DRENDERSTATE_CULLMODE && v > 1)
        d6_missing("odrzucanie tylnych scian");
    return DD_OK;
}

static D6API e_GetStage(void* p, DWORD i, DWORD s, DWORD* v) {
    *v = i < 8 && s < 32 ? d6.ts[i][s] : 0;
    return DD_OK;
}

static D6API e_SetStage(void* p, DWORD i, DWORD s, DWORD v) {
    if (i >= 8 || s >= 32)
        return DD_OK;
    d6.ts[i][s] = v;
    if (s == D3DTSS_ADDRESS)
        d6.ts[i][D3DTSS_ADDRESSU] = d6.ts[i][D3DTSS_ADDRESSV] = v;
    if (i == 2 && s == D3DTSS_COLOROP && v != D3DTOP_DISABLE)
        d6_missing("trzecia tekstura naraz");
    return DD_OK;
}

static D6API e_GetTexture(void* p, DWORD i, void** o) {
    D6Surf* s = i < 8 ? d6.tx[i] : NULL;
    *o = s ? &s->vt : NULL;
    if (s)
        d6_addref(s);
    return DD_OK;
}

static D6API e_SetTexture(void* p, DWORD i, void* t) {
    if (i >= 8)
        return DDERR_INVALIDPARAMS;
    D6_IN;
    D6Surf *s = t ? D6_ST(t) : NULL, *old = d6.tx[i];
    if (s)
        d6_addref(s);
    d6.tx[i] = s;
    if (old)
        d6_release(old);
    D6_OUT(DD_OK);
}

static ID3D11BlendState* d6_blend(void) {
    DWORD a = d6.rs[D3DRENDERSTATE_SRCBLEND], b = d6.rs[D3DRENDERSTATE_DESTBLEND];
    if (!d6.rs[D3DRENDERSTATE_ALPHABLENDENABLE])
        a = b = 0;
    else if (a < 1 || a > 11 || b < 1 || b > 11) {
        d6_missing("rodzaj mieszania");
        a = D3DBLEND_SRCALPHA;
        b = D3DBLEND_INVSRCALPHA;
    }
    ID3D11BlendState** s = &d6.bl[a][b];
    if (!*s) {
        D3D11_BLEND_DESC d;
        memset(&d, 0, sizeof d);
        d.RenderTarget[0].BlendEnable = a != 0;
        d.RenderTarget[0].SrcBlend = (D3D11_BLEND)(a ? a : 2);
        d.RenderTarget[0].DestBlend = (D3D11_BLEND)(a ? b : 1);
        d.RenderTarget[0].SrcBlendAlpha = D3D11_BLEND_ONE;
        d.RenderTarget[0].DestBlendAlpha = D3D11_BLEND_ZERO;
        d.RenderTarget[0].BlendOp = d.RenderTarget[0].BlendOpAlpha = D3D11_BLEND_OP_ADD;
        d.RenderTarget[0].RenderTargetWriteMask = 7;
        d6_bad("mieszanie", ID3D11Device_CreateBlendState(d6.dev, &d, s));
    }
    return *s;
}

static ID3D11RasterizerState* d6_raster(int wire, int clip) {
    ID3D11RasterizerState** s = &d6.ra[wire][clip];
    if (!*s) {
        D3D11_RASTERIZER_DESC r;
        memset(&r, 0, sizeof r);
        r.FillMode = wire ? D3D11_FILL_WIREFRAME : D3D11_FILL_SOLID;
        r.CullMode = D3D11_CULL_NONE;
        r.DepthClipEnable = clip;
        r.MultisampleEnable = TRUE;
        d6_bad("rasterizer", ID3D11Device_CreateRasterizerState(d6.dev, &r, s));
    }
    return *s;
}

// Every state is set for every draw: the light and character passes of this patch use the same context in between.
static void d6_bind(DWORD flags, D3D11_PRIMITIVE_TOPOLOGY topo) {
    ID3D11DeviceContext* x = d6.ctx;
    ID3D11ShaderResourceView* sv[2];
    ID3D11SamplerState* sm[2];
    D6Const c;
    D3DVIEWPORT2 q;
    memset(&c, 0, sizeof c);
    memset(&q, 0, sizeof q);
    if (d6.view)
        q = d6.view->vp;
    if (!q.dwWidth || !q.dwHeight) {
        q.dwWidth = D6_W;
        q.dwHeight = D6_H;
    }
    c.view[0] = (float)q.dwX;
    c.view[1] = (float)q.dwY;
    c.view[2] = 2.f / q.dwWidth;
    c.view[3] = 2.f / q.dwHeight;
    for (int i = 0; i < 2; i++) {
        const DWORD* t = d6.ts[i];
        D6Surf* s = d6.tx[i];
        sv[i] = s && s->top->gen == d6.gen ? s->top->srv : NULL;
        sm[i] = d6_sampler(t[D3DTSS_ADDRESSU], t[D3DTSS_ADDRESSV]);
        c.col[i][0] = t[D3DTSS_COLOROP];
        c.col[i][1] = t[D3DTSS_COLORARG1];
        c.col[i][2] = t[D3DTSS_COLORARG2];
        c.col[i][3] = s != NULL;
        c.alp[i][0] = t[D3DTSS_ALPHAOP];
        c.alp[i][1] = t[D3DTSS_ALPHAARG1];
        c.alp[i][2] = t[D3DTSS_ALPHAARG2];
        c.alp[i][3] = s && s->alpha;
    }
    c.misc[0] = d6.rs[D3DRENDERSTATE_SPECULARENABLE] != 0;
    if (!d6.fresh || memcmp(&c, &d6.last, sizeof c)) {
        d6_fill(d6.cb, &c, sizeof c);
        d6.last = c;
        d6.fresh = 1;
    }
    D3D11_VIEWPORT v = {
        (float)q.dwX * D6_S + .5f, (float)q.dwY * D6_S + .5f, (float)q.dwWidth * D6_S, (float)q.dwHeight * D6_S, 0, 1};
    DWORD zf = d6.rs[D3DRENDERSTATE_ZFUNC];
    int zw = d6.rs[D3DRENDERSTATE_ZWRITEENABLE] != 0;
    UINT stride = 40, off = 0;
    D6_C(OMSetRenderTargets)(x, 1, &d6.back->rt->v, d6.zv);
    D6_C(OMSetBlendState)(x, d6_blend(), NULL, ~0u);
    D6_C(OMSetDepthStencilState)
    (x, d6.rs[D3DRENDERSTATE_ZENABLE] ? d6_zstate(zw, zf < 1 || zf > 8 ? 4 : zf) : d6.dsno, 0);
    D6_C(RSSetState)(x, d6_raster(d6.rs[D3DRENDERSTATE_FILLMODE] == D3DFILL_WIREFRAME, !(flags & D3DDP_DONOTCLIP)));
    D6_C(RSSetViewports)(x, 1, &v);
    D6_C(IASetInputLayout)(x, d6.il);
    D6_C(IASetPrimitiveTopology)(x, topo);
    D6_C(IASetVertexBuffers)(x, 0, 1, &d6.vb, &stride, &off);
    D6_C(IASetIndexBuffer)(x, d6.ib, DXGI_FORMAT_R16_UINT, 0);
    D6_C(VSSetShader)(x, d6.vs, NULL, 0);
    D6_C(GSSetShader)(x, NULL, NULL, 0);
    D6_C(HSSetShader)(x, NULL, NULL, 0);
    D6_C(DSSetShader)(x, NULL, NULL, 0);
    D6_C(PSSetShader)(x, d6.ps, NULL, 0);
    D6_C(VSSetConstantBuffers)(x, 0, 1, &d6.cb);
    D6_C(PSSetConstantBuffers)(x, 0, 1, &d6.cb);
    D6_C(PSSetShaderResources)(x, 0, 2, sv);
    D6_C(PSSetSamplers)(x, 0, 2, sm);
}

static void* d6_space(ID3D11Buffer* b, UINT* pos, UINT cap, UINT n, UINT* at) {
    D3D11_MAPPED_SUBRESOURCE m;
    D3D11_MAP how = D3D11_MAP_WRITE_NO_OVERWRITE;
    if (*pos + n > cap) {
        *pos = 0;
        how = D3D11_MAP_WRITE_DISCARD;
    }
    if (d6_bad("Map", D6_C(Map)(d6.ctx, (ID3D11Resource*)b, 0, how, 0, &m)))
        return NULL;
    *at = *pos;
    *pos += n;
    return (BYTE*)m.pData + *at;
}

// Vertices are stored as FVF 0x2C4: x y z rhw, diffuse, specular, two texture coordinates.
static void d6_vertices(float* o, const BYTE* v, DWORD n, DWORD fvf, int stride) {
    int spec = fvf & D3DFVF_DIFFUSE ? 20 : 16, uv = spec + (fvf & D3DFVF_SPECULAR ? 4 : 0), nt = fvf >> 8 & 15;
    if (fvf == 0x2C4) {
        memcpy(o, v, n * 40);
        return;
    }
    for (; n--; o += 10, v += stride) {
        memcpy(o, v, 16);
        ((DWORD*)o)[4] = fvf & D3DFVF_DIFFUSE ? *(DWORD*)(v + 16) : ~0u;
        ((DWORD*)o)[5] = fvf & D3DFVF_SPECULAR ? *(DWORD*)(v + spec) : 0;
        o[6] = o[7] = o[8] = o[9] = 0;
        if (nt)
            memcpy(o + 6, v + uv, nt > 1 ? 16 : 8);
    }
}

// A point is one game pixel, so it becomes a square.
static void d6_points(const float* v, int n) {
    static float q[256 * 6 * 10];
    while (n > 0) {
        int k = min(n, 256);
        float* o = q;
        for (int i = 0; i < k; i++, v += 10)
            for (int j = 0; j < 6; j++, o += 10) {
                memcpy(o, v, 40);
                o[0] = (float)floor(v[0] + .5) + (j == 1 || j == 2 || j == 4);
                o[1] = (float)floor(v[1] + .5) + (j == 2 || j == 4 || j == 5);
            }
        UINT at;
        void* m = d6_space(d6.vb, &d6.vpos, D6_VB, k * 240, &at);
        if (!m)
            return;
        memcpy(m, q, k * 240);
        D6_C(Unmap)(d6.ctx, (ID3D11Resource*)d6.vb, 0);
        D6_C(Draw)(d6.ctx, k * 6, at / 40);
        n -= k;
    }
}

static HRESULT d6_draw(DWORD prim, DWORD fvf, const BYTE* v, DWORD nv, const WORD* ix, DWORD ni, DWORD flags) {
    int nt = fvf >> 8 & 15;
    int stride = 16 + (fvf & D3DFVF_DIFFUSE ? 4 : 0) + (fvf & D3DFVF_SPECULAR ? 4 : 0) + nt * 8;
    UINT at, ia = 0;
    if (!d6.back || !nv)
        return DD_OK;
    if ((fvf & D3DFVF_POSITION_MASK) != D3DFVF_XYZRHW || nt > 2 || nv > 65536 || ni * 6 > D6_IB || prim < 1 || prim > 6)
        return d6_missing("rodzaj wierzcholkow albo prymitywu"), DDERR_INVALIDPARAMS;
    D6_IN;
    d6.draws++;
    d6.back->rt->known = 0;
    if (prim == D3DPT_POINTLIST) {
        d6_bind(flags, D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
        if (fvf != 0x2C4 || ix)
            d6_missing("punkty w innym formacie");
        else
            d6_points((const float*)v, nv);
        D6_OUT(DD_OK);
    }
    float* m = (float*)d6_space(d6.vb, &d6.vpos, D6_VB, nv * 40, &at);
    if (!m)
        D6_OUT(DDERR_OUTOFMEMORY);
    d6_vertices(m, v, nv, fvf, stride);
    D6_C(Unmap)(d6.ctx, (ID3D11Resource*)d6.vb, 0);
    int fan = prim == D3DPT_TRIANGLEFAN;
    DWORD n = ix ? ni : nv, k = fan ? n < 3 ? 0 : (n - 2) * 3 : ix ? ni : 0;
    if (k) {
        WORD* w = (WORD*)d6_space(d6.ib, &d6.ipos, D6_IB, (k * 2 + 3) & ~3u, &ia);
        if (!w)
            D6_OUT(DDERR_OUTOFMEMORY);
        if (fan)
            for (DWORD i = 1; i + 1 < n; i++) {
                *w++ = ix ? ix[0] : 0;
                *w++ = ix ? ix[i] : (WORD)i;
                *w++ = ix ? ix[i + 1] : (WORD)(i + 1);
            }
        else
            memcpy(w, ix, k * 2);
        D6_C(Unmap)(d6.ctx, (ID3D11Resource*)d6.ib, 0);
    }
    d6_bind(flags, fan ? D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST : (D3D11_PRIMITIVE_TOPOLOGY)prim);
    if (k)
        D6_C(DrawIndexed)(d6.ctx, k, ia / 2, at / 40);
    else if (!fan)
        D6_C(Draw)(d6.ctx, nv, at / 40);
    D6_OUT(DD_OK);
}

static D6API e_Draw(void* p, DWORD prim, DWORD fvf, void* v, DWORD n, DWORD flags) {
    return d6_draw(prim, fvf, (const BYTE*)v, n, NULL, 0, flags);
}

static D6API e_DrawIndexed(void* p, DWORD prim, DWORD fvf, void* v, DWORD n, WORD* ix, DWORD ni, DWORD flags) {
    return ni ? d6_draw(prim, fvf, (const BYTE*)v, n, ix, ni, flags) : DD_OK;
}

static D6API e_Validate(void* p, DWORD* n) {
    *n = 1;
    return DD_OK;
}

static D6API e_Ok2(void* p, DWORD a) {
    return DD_OK;
}

D6_NO2(e_GetStats)
D6_NO4(e_NextViewport)
D6_NO4(e_Begin)
D6_NO6(e_BeginIndexed)
D6_NO2(e_Vertex)
D6_NO2(e_Index)
D6_NO2(e_End)
D6_NO3(e_LightState)
D6_NO3(e_Transform)
D6_NO2(e_ClipStatus)
D6_NO6(e_DrawStrided)
D6_NO8(e_DrawIndexedStrided)
D6_NO6(e_DrawVB)
D6_NO6(e_Visibility)
static void* d6_ve[42] = {(void*)e_QI, (void*)e_AddRef, (void*)e_Release, (void*)e_GetCaps, (void*)e_GetStats,
    (void*)e_Ok2, (void*)e_Ok2, (void*)e_NextViewport, (void*)e_TextureFormats, (void*)d6_ok1, (void*)d6_ok1,
    (void*)e_GetDirect3D, (void*)e_SetCurrentViewport, (void*)e_GetCurrentViewport, (void*)e_SetRenderTarget,
    (void*)e_GetRenderTarget, (void*)e_Begin, (void*)e_BeginIndexed, (void*)e_Vertex, (void*)e_Index, (void*)e_End,
    (void*)e_GetRenderState, (void*)e_SetRenderState, (void*)e_LightState, (void*)e_LightState, (void*)e_Transform,
    (void*)e_Transform, (void*)e_Transform, (void*)e_Draw, (void*)e_DrawIndexed, (void*)e_ClipStatus,
    (void*)e_ClipStatus, (void*)e_DrawStrided, (void*)e_DrawIndexedStrided, (void*)e_DrawVB, (void*)e_DrawVB,
    (void*)e_Visibility, (void*)e_GetTexture, (void*)e_SetTexture, (void*)e_GetStage, (void*)e_SetStage,
    (void*)e_Validate};

static void d6_defaults(void) {
    static const DWORD r[][2] = {{3, 1}, {7, 1}, {8, 3}, {9, 2}, {12, 13}, {13, ~0u}, {14, 1}, {16, 1}, {17, 2},
        {18, 4}, {19, 2}, {20, 1}, {21, 2}, {22, 1}, {23, 4}, {25, 8}, {36, 0x3F800000}, {37, 0x3F800000},
        {38, 0x3F800000}, {44, 1}, {45, 1}, {49, 1}, {53, 1}, {54, 1}, {55, 1}, {56, 8}, {58, ~0u}, {59, ~0u},
        {60, ~0u}};
    static const DWORD t[][2] = {
        {1, 1}, {2, 2}, {3, 1}, {4, 1}, {5, 2}, {6, 1}, {12, 1}, {13, 1}, {14, 1}, {16, 1}, {17, 1}, {18, 1}, {21, 1}};
    memset(d6.rs, 0, sizeof d6.rs);
    memset(d6.ts, 0, sizeof d6.ts);
    for (int i = 0; i < (int)(sizeof r / sizeof r[0]); i++)
        d6.rs[r[i][0]] = r[i][1];
    for (int s = 0; s < 8; s++) {
        for (int i = 0; i < (int)(sizeof t / sizeof t[0]); i++)
            d6.ts[s][t[i][0]] = t[i][1];
        d6.ts[s][D3DTSS_TEXCOORDINDEX] = s;
    }
    d6_mapblend(D3DTBLEND_MODULATE);
}

static D6API d3_CreateDevice(void* p, REFCLSID g, void* s, void** o, void* u) {
    D6_IN;
    d6.device.v = d6_ve;
    d6.device.ref = 1;
    d6.back = (D6Surf*)s;
    d6_defaults();
    d6_home();
    *o = &d6.device;
    D6_OUT(DD_OK);
}

D6_NO3(d3_CreateLight)
D6_NO3(d3_CreateMaterial)
D6_NO5(d3_CreateVertexBuffer)
static void* d6_vd3[12] = {(void*)d3_QI, (void*)d3_AddRef, (void*)d3_Release, (void*)d3_EnumDevices,
    (void*)d3_CreateLight, (void*)d3_CreateMaterial, (void*)d3_CreateViewport, (void*)d3_FindDevice,
    (void*)d3_CreateDevice, (void*)d3_CreateVertexBuffer, (void*)d3_EnumZ, (void*)d6_ok1};

static HRESULT d6_create(void** o) {
    if (!d6_start())
        return DDERR_GENERIC;
    D6Draw* d = (D6Draw*)calloc(1, sizeof *d);
    d->v1 = d6_vd1;
    d->v4 = d6_vd4;
    d->v3 = d6_vd3;
    d->ref = 1;
    d6_last = d;
    *o = d;
    return DD_OK;
}

static D6API s4_GetDDInterface(void* p, void** o) {
    *o = d6_last ? (void*)&d6_last->v4 : NULL;
    if (!d6_last)
        return DDERR_NOTFOUND;
    InterlockedIncrement(&d6_last->ref);
    return DD_OK;
}
