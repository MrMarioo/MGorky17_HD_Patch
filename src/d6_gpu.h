// Direct3D 11 side of ddraw11.h: device, targets, copies between the CPU image and the target, showing a frame.
#pragma once

static double gd_ms(void);
static void gd_adopt(ID3D11Device* d);
static void dr_good(void);
static void dr_modules(void);
static void d6_lose(HRESULT why);

static int d6_bad(const char* what, HRESULT hr) {
    static int n;
    if (SUCCEEDED(hr))
        return 0;
    if (n++ < 40)
        logf("WLASNY: BLAD %s 0x%08lX", what, hr);
    return 1;
}

static ID3D11Texture2D* d6_texture(DXGI_FORMAT f, UINT w, UINT h, UINT mips, UINT ms, UINT bind, D3D11_USAGE u) {
    D3D11_TEXTURE2D_DESC d;
    ID3D11Texture2D* t = NULL;
    memset(&d, 0, sizeof d);
    d.Width = w;
    d.Height = h;
    d.MipLevels = mips;
    d.ArraySize = 1;
    d.Format = f;
    d.SampleDesc.Count = ms;
    d.Usage = u;
    d.BindFlags = bind;
    d.CPUAccessFlags = u == D3D11_USAGE_STAGING ? D3D11_CPU_ACCESS_READ : 0;
    d6_bad("CreateTexture2D", ID3D11Device_CreateTexture2D(d6.dev, &d, NULL, &t));
    return t;
}

static ID3D11ShaderResourceView* d6_srv(ID3D11Texture2D* t, DXGI_FORMAT f, int ms) {
    D3D11_SHADER_RESOURCE_VIEW_DESC d;
    ID3D11ShaderResourceView* v = NULL;
    if (!t)
        return NULL;
    memset(&d, 0, sizeof d);
    d.Format = f;
    d.ViewDimension = ms > 1 ? D3D11_SRV_DIMENSION_TEXTURE2DMS : D3D11_SRV_DIMENSION_TEXTURE2D;
    if (ms <= 1)
        d.Texture2D.MipLevels = ~0u;
    d6_bad("CreateShaderResourceView", ID3D11Device_CreateShaderResourceView(d6.dev, (ID3D11Resource*)t, &d, &v));
    return v;
}

static ID3D11RenderTargetView* d6_rtv(ID3D11Texture2D* t, DXGI_FORMAT f, int ms) {
    D3D11_RENDER_TARGET_VIEW_DESC d;
    ID3D11RenderTargetView* v = NULL;
    if (!t)
        return NULL;
    memset(&d, 0, sizeof d);
    d.Format = f;
    d.ViewDimension = ms > 1 ? D3D11_RTV_DIMENSION_TEXTURE2DMS : D3D11_RTV_DIMENSION_TEXTURE2D;
    d6_bad("CreateRenderTargetView", ID3D11Device_CreateRenderTargetView(d6.dev, (ID3D11Resource*)t, &d, &v));
    return v;
}

static ID3D11Buffer* d6_buffer(UINT size, UINT bind) {
    D3D11_BUFFER_DESC d;
    ID3D11Buffer* b = NULL;
    memset(&d, 0, sizeof d);
    d.ByteWidth = size;
    d.Usage = D3D11_USAGE_DYNAMIC;
    d.BindFlags = bind;
    d.CPUAccessFlags = D3D11_CPU_ACCESS_WRITE;
    d6_bad("CreateBuffer", ID3D11Device_CreateBuffer(d6.dev, &d, NULL, &b));
    return b;
}

static void d6_targets_free(void) {
    for (int i = 0; i < 2; i++) {
        D6_REL(d6.tg[i].v);
        D6_REL(d6.tg[i].t);
    }
    D6_REL(d6.ones);
    D6_REL(d6.one);
    D6_REL(d6.zv);
    D6_REL(d6.zs);
    D6_REL(d6.z);
}

// Everything whose size depends on the scale.
static int d6_targets(void) {
    enum { RTV = D3D11_BIND_RENDER_TARGET, SRV = D3D11_BIND_SHADER_RESOURCE };

    const DXGI_FORMAT rgba = DXGI_FORMAT_R8G8B8A8_UNORM;
    UINT w = D6_W * D6_S, h = D6_H * D6_S;
    for (int i = 0; i < 2; i++) {
        D6Target* r = &d6.tg[i];
        r->t = d6_texture(DXGI_FORMAT_R8G8B8A8_TYPELESS, w, h, 1, D6_MS, RTV | SRV, D3D11_USAGE_DEFAULT);
        r->v = d6_rtv(r->t, rgba, D6_MS);
        r->known = 0;
    }
    d6.one = d6_texture(rgba, w, h, 1, 1, SRV, D3D11_USAGE_DEFAULT);
    d6.ones = d6_srv(d6.one, rgba, 1);
    d6.z = d6_texture(DXGI_FORMAT_R16_TYPELESS, w, h, 1, D6_MS, D3D11_BIND_DEPTH_STENCIL | SRV, D3D11_USAGE_DEFAULT);
    d6.zs = d6_srv(d6.z, DXGI_FORMAT_R16_UNORM, D6_MS);
    if (!d6.tg[0].v || !d6.tg[1].v || !d6.ones || !d6.zs)
        return 0;
    D3D11_DEPTH_STENCIL_VIEW_DESC zd;
    memset(&zd, 0, sizeof zd);
    zd.Format = DXGI_FORMAT_D16_UNORM;
    zd.ViewDimension = D3D11_DSV_DIMENSION_TEXTURE2DMS;
    return !d6_bad("glebia", ID3D11Device_CreateDepthStencilView(d6.dev, (ID3D11Resource*)d6.z, &zd, &d6.zv));
}

static int d6_make(void) {
    enum { RTV = D3D11_BIND_RENDER_TARGET, SRV = D3D11_BIND_SHADER_RESOURCE };

    ID3D11Device* d = d6.dev;
    const DXGI_FORMAT u16 = DXGI_FORMAT_R16_UINT;
    if (!d6.scale)
        d6.scale = d6.want = 3;
    if (!d6_targets()) {
        d6_targets_free();
        if (d6.scale < 2)
            return 0;
        d6.scale = d6.want = 1;
        if (!d6_targets())
            return 0;
    }
    for (int i = 0; i < 2; i++) {
        D6Target* r = &d6.tg[i];
        r->low = d6_texture(u16, D6_W, D6_H, 1, 1, RTV | SRV, D3D11_USAGE_DEFAULT);
        r->lowv = d6_rtv(r->low, u16, 1);
        r->lows = d6_srv(r->low, u16, 1);
        r->mem = (WORD*)calloc(D6_W * D6_H, 2);
        if (!r->lowv || !r->lows || !r->mem)
            return 0;
    }
    d6.up = d6_texture(u16, D6_W, D6_H, 1, 1, SRV, D3D11_USAGE_DEFAULT);
    d6.ups = d6_srv(d6.up, u16, 1);
    d6.rd = d6_texture(u16, D6_W, D6_H, 1, 1, 0, D3D11_USAGE_STAGING);
    d6.zlow = d6_texture(u16, D6_W, D6_H, 1, 1, RTV, D3D11_USAGE_DEFAULT);
    d6.zlowv = d6_rtv(d6.zlow, u16, 1);
    d6.ramp = d6_texture(DXGI_FORMAT_R16G16B16A16_UNORM, 256, 1, 1, 1, SRV, D3D11_USAGE_DEFAULT);
    d6.ramps = d6_srv(d6.ramp, DXGI_FORMAT_R16G16B16A16_UNORM, 1);
    if (!d6.ups || !d6.rd || !d6.zlowv || !d6.ramps)
        return 0;
    static const D3D11_INPUT_ELEMENT_DESC el[] = {
        {"POSITION", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 0, D3D11_INPUT_PER_VERTEX_DATA, 0},
        {"COLOR", 0, DXGI_FORMAT_B8G8R8A8_UNORM, 0, 16, D3D11_INPUT_PER_VERTEX_DATA, 0},
        {"COLOR", 1, DXGI_FORMAT_B8G8R8A8_UNORM, 0, 20, D3D11_INPUT_PER_VERTEX_DATA, 0},
        {"TEXCOORD", 0, DXGI_FORMAT_R32G32_FLOAT, 0, 24, D3D11_INPUT_PER_VERTEX_DATA, 0},
        {"TEXCOORD", 1, DXGI_FORMAT_R32G32_FLOAT, 0, 32, D3D11_INPUT_PER_VERTEX_DATA, 0}};
    if (d6_bad("shader", ID3D11Device_CreateVertexShader(d, g_d6_vs, sizeof g_d6_vs, NULL, &d6.vs)) ||
        d6_bad("shader", ID3D11Device_CreateVertexShader(d, g_d6_full, sizeof g_d6_full, NULL, &d6.vfull)) ||
        d6_bad("shader", ID3D11Device_CreatePixelShader(d, g_d6_ps, sizeof g_d6_ps, NULL, &d6.ps)) ||
        d6_bad("shader", ID3D11Device_CreatePixelShader(d, g_d6_down, sizeof g_d6_down, NULL, &d6.down)) ||
        d6_bad("shader", ID3D11Device_CreatePixelShader(d, g_d6_up, sizeof g_d6_up, NULL, &d6.put)) ||
        d6_bad("shader", ID3D11Device_CreatePixelShader(d, g_d6_blt, sizeof g_d6_blt, NULL, &d6.blt)) ||
        d6_bad("shader", ID3D11Device_CreatePixelShader(d, g_d6_depth, sizeof g_d6_depth, NULL, &d6.depth)) ||
        d6_bad("shader", ID3D11Device_CreatePixelShader(d, g_d6_deep, sizeof g_d6_deep, NULL, &d6.deep)) ||
        d6_bad("shader", ID3D11Device_CreatePixelShader(d, g_d6_show, sizeof g_d6_show, NULL, &d6.show)) ||
        d6_bad("uklad", ID3D11Device_CreateInputLayout(d, el, 5, g_d6_vs, sizeof g_d6_vs, &d6.il)))
        return 0;
    d6.cb = d6_buffer(sizeof(D6Const), D3D11_BIND_CONSTANT_BUFFER);
    d6.cc = d6_buffer(sizeof(D6Copy), D3D11_BIND_CONSTANT_BUFFER);
    d6.vb = d6_buffer(D6_VB, D3D11_BIND_VERTEX_BUFFER);
    d6.ib = d6_buffer(D6_IB, D3D11_BIND_INDEX_BUFFER);
    D3D11_RASTERIZER_DESC r;
    memset(&r, 0, sizeof r);
    r.FillMode = D3D11_FILL_SOLID;
    r.CullMode = D3D11_CULL_NONE;
    r.ScissorEnable = TRUE;
    r.MultisampleEnable = TRUE;
    d6_bad("rasterizer", ID3D11Device_CreateRasterizerState(d, &r, &d6.rcopy));
    D3D11_DEPTH_STENCIL_DESC z;
    memset(&z, 0, sizeof z);
    z.DepthFunc = D3D11_COMPARISON_ALWAYS;
    d6_bad("glebia", ID3D11Device_CreateDepthStencilState(d, &z, &d6.dsno));
    return d6.cb && d6.cc && d6.vb && d6.ib && d6.rcopy && d6.dsno;
}

static void d6_ramp(void) {
    WORD t[256][4];
    for (int i = 0; i < 256; i++) {
        for (int c = 0; c < 3; c++)
            t[i][c] = d6.gamma[c][i];
        t[i][3] = 0xFFFF;
    }
    D6_C(UpdateSubresource)(d6.ctx, (ID3D11Resource*)d6.ramp, 0, NULL, t, sizeof t, 0);
}

// Gives up everything that lives on the card. The game has released its surfaces by now.
static void d6_drop(void) {
    if (d6.textures)
        logf("WLASNY: %d tekstur zostalo na starej karcie", d6.textures);
    dr_modules();
    d6_targets_free();
    for (int i = 0; i < 2; i++) {
        D6_REL(d6.tg[i].lowv);
        D6_REL(d6.tg[i].lows);
        D6_REL(d6.tg[i].low);
        free(d6.tg[i].mem);
        d6.tg[i].mem = NULL;
    }
    IUnknown** one[] = {(IUnknown**)&d6.ups, (IUnknown**)&d6.up, (IUnknown**)&d6.rd, (IUnknown**)&d6.zlowv,
        (IUnknown**)&d6.zlow, (IUnknown**)&d6.ramps, (IUnknown**)&d6.ramp, (IUnknown**)&d6.vs, (IUnknown**)&d6.vfull,
        (IUnknown**)&d6.ps, (IUnknown**)&d6.down, (IUnknown**)&d6.put, (IUnknown**)&d6.blt, (IUnknown**)&d6.depth,
        (IUnknown**)&d6.deep, (IUnknown**)&d6.show, (IUnknown**)&d6.il, (IUnknown**)&d6.cb, (IUnknown**)&d6.cc,
        (IUnknown**)&d6.vb, (IUnknown**)&d6.ib, (IUnknown**)&d6.rcopy, (IUnknown**)&d6.dsno, (IUnknown**)&d6.scv};
    for (int i = 0; i < sizeof one / sizeof *one; i++)
        D6_REL(*one[i]);
    for (int i = 0; i < 16; i++)
        D6_REL(d6.smp[i / 4][i % 4]);
    for (int i = 0; i < 169; i++)
        D6_REL(d6.bl[i / 13][i % 13]);
    for (int i = 0; i < 18; i++)
        D6_REL(d6.ds[i / 9][i % 9]);
    for (int i = 0; i < 4; i++)
        D6_REL(d6.ra[i / 2][i % 2]);
    d6.vpos = d6.ipos = 0;
    d6.fresh = 0;
    // A window takes a new flip chain only after the old one is really gone.
    D6_C(ClearState)(d6.ctx);
    D6_REL(d6.sc);
    d6.sw = d6.sh = 0;
    D6_C(Flush)(d6.ctx);
    ULONG c = ID3D11DeviceContext_Release(d6.ctx), v = ID3D11Device_Release(d6.dev);
    d6.ctx = NULL;
    d6.dev = NULL;
    d6.gen++;
    D6_REL(d6.fac);
    logf("WLASNY: stara karta zwolniona, zostalo odwolan %lu i %lu", c, v);
}

// The same card the light module would pick on its own: the one with the most memory.
static int d6_take_card(void) {
#ifdef FAIL_TEST
    return 0;
#endif
    d6.dead = 1;
    typedef HRESULT(WINAPI * Fac_t)(REFIID, void**);
    HMODULE m = LoadLibraryA("dxgi.dll");
    Fac_t mk = m ? (Fac_t)GetProcAddress(m, "CreateDXGIFactory1") : NULL;
    if (!mk || d6_bad("CreateDXGIFactory1", mk(&IID_IDXGIFactory2, (void**)&d6.fac)))
        return 0;
    IDXGIAdapter1 *a, *best = NULL;
    SIZE_T most = 0;
    char nm[128] = "?";
    for (UINT i = 0; IDXGIFactory2_EnumAdapters1(d6.fac, i, &a) == S_OK; i++) {
        DXGI_ADAPTER_DESC1 e;
        IDXGIAdapter1_GetDesc1(a, &e);
        if (!(e.Flags & DXGI_ADAPTER_FLAG_SOFTWARE) && (!best || e.DedicatedVideoMemory > most)) {
            D6_REL(best);
            best = a;
            most = e.DedicatedVideoMemory;
            WideCharToMultiByte(CP_ACP, 0, e.Description, -1, nm, sizeof nm, NULL, NULL);
        } else
            IDXGIAdapter1_Release(a);
    }
    static const D3D_FEATURE_LEVEL fl[] = {D3D_FEATURE_LEVEL_11_1, D3D_FEATURE_LEVEL_11_0};
    D3D_FEATURE_LEVEL got = 0;
    HRESULT hr = D3D11CreateDevice((IDXGIAdapter*)best, best ? D3D_DRIVER_TYPE_UNKNOWN : D3D_DRIVER_TYPE_HARDWARE, NULL,
        0, fl, 2, D3D11_SDK_VERSION, &d6.dev, &got, &d6.ctx);
    D6_REL(best);
    if (d6_bad("D3D11CreateDevice", hr))
        return 0;
    ID3D11Multithread* mt = NULL;
    if (SUCCEEDED(ID3D11DeviceContext_QueryInterface(d6.ctx, &IID_ID3D11Multithread, (void**)&mt))) {
        ID3D11Multithread_SetMultithreadProtected(mt, TRUE);
        ID3D11Multithread_Release(mt);
    }
    if (!d6_make()) {
        logf("WLASNY: brak zasobow Direct3D 11, zostaje dgVoodoo");
        D6_REL(d6.ctx);
        D6_REL(d6.dev);
        return 0;
    }
    for (int c = 0; c < 3 && !d6.lost; c++)
        for (int i = 0; i < 256; i++)
            d6.gamma[c][i] = (WORD)(i * 257);
    d6_ramp();
    d6.dead = 0;
    logf("WLASNY: wlasny renderer na karcie %s, poziom %x, cel %dx%d, MSAA %d", nm, got, D6_W * D6_S, D6_H * D6_S,
        D6_MS);
    gd_adopt(d6.dev);
    return 1;
}

static int d6_start(void) {
    if (d6.dev && !d6.lost)
        return 1;
    if (d6.dead)
        return 0;
    if (!d6.lost)
        return d6_take_card();
    if (d6.dev)
        d6_drop();
    // The driver needs a moment to come back.
    for (int i = 0; i < 60; i++) {
        if (d6_take_card()) {
            d6.lost = 0;
            logf("WLASNY: karta odtworzona po %.1f s", i * .5);
            return 1;
        }
        Sleep(500);
    }
    return 0;
}

// Called when the game sets up its display again: nothing is drawn yet and the old picture is no longer needed.
static void d6_rescale(void) {
    int old = d6.scale;
    if (d6.want == old)
        return;
    D6_C(ClearState)(d6.ctx);
    d6.fresh = 0;
    for (d6.scale = d6.want;; d6.scale = old) {
        d6_targets_free();
        memset(gdp.tgt, 0, sizeof gdp.tgt);
        gdp.nt = 0;
        D6_C(Flush)(d6.ctx);
        if (d6_targets() || d6.scale == old)
            break;
        logf("WLASNY: brak pamieci na %dx%d, zostaje poprzednia rozdzielczosc", D6_W * D6_S, D6_H * D6_S);
    }
    d6.want = d6.scale;
    logf("WLASNY: cel %dx%d, MSAA %d", D6_W * D6_S, D6_H * D6_S, D6_MS);
}

// Target, depth and viewport the rest of the patch expects to find bound between two calls of the game.
static void d6_home(void) {
    g_hd_half = .5f / D6_S;
    D3D11_VIEWPORT v = {.5f, .5f, (float)(D6_W * D6_S), (float)(D6_H * D6_S), 0, 1};
    if (!d6.back)
        return;
    D6_C(OMSetRenderTargets)(d6.ctx, 1, &d6.back->rt->v, d6.zv);
    D6_C(RSSetViewports)(d6.ctx, 1, &v);
}

static void d6_fill(ID3D11Buffer* b, const void* p, UINT n) {
    D3D11_MAPPED_SUBRESOURCE m;
    if (d6_bad("Map", D6_C(Map)(d6.ctx, (ID3D11Resource*)b, 0, D3D11_MAP_WRITE_DISCARD, 0, &m)))
        return;
    memcpy(m.pData, p, n);
    D6_C(Unmap)(d6.ctx, (ID3D11Resource*)b, 0);
}

static ID3D11DepthStencilState* d6_zstate(int write, int func) {
    if (!d6.ds[write][func]) {
        D3D11_DEPTH_STENCIL_DESC z;
        memset(&z, 0, sizeof z);
        z.DepthEnable = TRUE;
        z.DepthWriteMask = write ? D3D11_DEPTH_WRITE_MASK_ALL : D3D11_DEPTH_WRITE_MASK_ZERO;
        z.DepthFunc = (D3D11_COMPARISON_FUNC)func;
        d6_bad("glebia", ID3D11Device_CreateDepthStencilState(d6.dev, &z, &d6.ds[write][func]));
    }
    return d6.ds[write][func];
}

static ID3D11SamplerState* d6_sampler(DWORD u, DWORD v) {
    if (u < 1 || u > 4)
        u = 1;
    if (v < 1 || v > 4)
        v = 1;
    ID3D11SamplerState** s = &d6.smp[u - 1][v - 1];
    if (!*s) {
        D3D11_SAMPLER_DESC d;
        memset(&d, 0, sizeof d);
        d.Filter = D3D11_FILTER_MIN_MAG_MIP_LINEAR;
        d.AddressU = (D3D11_TEXTURE_ADDRESS_MODE)u;
        d.AddressV = (D3D11_TEXTURE_ADDRESS_MODE)v;
        d.AddressW = D3D11_TEXTURE_ADDRESS_CLAMP;
        d.MaxLOD = D3D11_FLOAT32_MAX;
        d.MaxAnisotropy = 1;
        d.ComparisonFunc = D3D11_COMPARISON_NEVER;
        d6_bad("sampler", ID3D11Device_CreateSamplerState(d6.dev, &d, s));
    }
    return *s;
}

static void d6_pass(ID3D11PixelShader* ps, ID3D11RenderTargetView* v, ID3D11DepthStencilView* z,
    ID3D11ShaderResourceView* a, ID3D11ShaderResourceView* b, const RECT* r, const D6Copy* c) {
    ID3D11DeviceContext* x = d6.ctx;
    ID3D11ShaderResourceView *in[2] = {a, b}, *no[2] = {0};
    ID3D11SamplerState* s = d6_sampler(3, 3);
    D3D11_VIEWPORT vp = {0, 0, (float)r->right, (float)r->bottom, 0, 1};
    d6_fill(d6.cc, c, sizeof *c);
    D6_C(PSSetShaderResources)(x, 0, 2, no);
    D6_C(OMSetRenderTargets)(x, v != NULL, &v, z);
    D6_C(OMSetBlendState)(x, NULL, NULL, ~0u);
    D6_C(OMSetDepthStencilState)(x, z ? d6_zstate(1, 8) : d6.dsno, 0);
    D6_C(RSSetState)(x, d6.rcopy);
    D6_C(RSSetViewports)(x, 1, &vp);
    D6_C(RSSetScissorRects)(x, 1, r);
    D6_C(IASetInputLayout)(x, NULL);
    D6_C(IASetPrimitiveTopology)(x, D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
    D6_C(VSSetShader)(x, d6.vfull, NULL, 0);
    D6_C(GSSetShader)(x, NULL, NULL, 0);
    D6_C(HSSetShader)(x, NULL, NULL, 0);
    D6_C(DSSetShader)(x, NULL, NULL, 0);
    D6_C(PSSetShader)(x, ps, NULL, 0);
    D6_C(PSSetConstantBuffers)(x, 1, 1, &d6.cc);
    D6_C(PSSetSamplers)(x, 0, 1, &s);
    D6_C(PSSetShaderResources)(x, 0, 2, in);
    D6_C(Draw)(x, 3, 0);
    D6_C(PSSetShaderResources)(x, 0, 2, no);
}

static const RECT d6_low = {0, 0, D6_W, D6_H};

static int d6_read(ID3D11Texture2D* from, WORD* to) {
    D3D11_MAPPED_SUBRESOURCE m;
    double t = gd_ms();
    D6_C(CopyResource)(d6.ctx, (ID3D11Resource*)d6.rd, (ID3D11Resource*)from);
    if (d6_bad("odczyt", D6_C(Map)(d6.ctx, (ID3D11Resource*)d6.rd, 0, D3D11_MAP_READ, 0, &m)))
        return 0;
    for (int y = 0; y < D6_H; y++)
        memcpy(to + y * D6_W, (BYTE*)m.pData + y * m.RowPitch, D6_W * 2);
    D6_C(Unmap)(d6.ctx, (ID3D11Resource*)d6.rd, 0);
    d6.wait += gd_ms() - t;
    d6.fetches++;
    return 1;
}

static void d6_resolve(D6Target* r) {
    D6_C(ResolveSubresource)(d6.ctx, (ID3D11Resource*)d6.one, 0, (ID3D11Resource*)r->t, 0, DXGI_FORMAT_R8G8B8A8_UNORM);
}

static void d6_fetch(D6Target* r) {
    D6Copy c = {{0}, {0}, {0, 0, D6_S}};
    if (r->known)
        return;
    d6_resolve(r);
    d6_pass(d6.down, r->lowv, NULL, d6.ones, NULL, &d6_low, &c);
    r->known = d6_read(r->low, r->mem);
    d6_home();
}

// Only pixels the CPU has changed reach the big target, the rest keeps its full resolution.
static void d6_push(D6Target* r) {
    D6Copy c = {{0}, {0}, {0, 0, D6_S}};
    RECT all = {0, 0, D6_W * D6_S, D6_H * D6_S};
    D6_C(UpdateSubresource)(d6.ctx, (ID3D11Resource*)d6.up, 0, NULL, r->mem, D6_W * 2, 0);
    d6_pass(d6.put, r->v, NULL, d6.ups, r->lows, &all, &c);
    D6_C(CopyResource)(d6.ctx, (ID3D11Resource*)r->low, (ID3D11Resource*)d6.up);
    d6_home();
}

static void d6_zfetch(WORD* to) {
    D6Copy c = {{0}, {0}, {0, 0, D6_S}};
    d6_pass(d6.deep, d6.zlowv, NULL, d6.zs, NULL, &d6_low, &c);
    d6_read(d6.zlow, to);
    d6_home();
}

// Stretches a 16-bit CPU image into the target (v) or into the depth buffer (z).
static void d6_stretch(ID3D11RenderTargetView* v, ID3D11DepthStencilView* z, const RECT* to, const BYTE* mem, int pitch,
    const RECT* from) {
    D3D11_BOX b = {0, 0, 0, from->right, from->bottom, 1};
    RECT r = {to->left * D6_S, to->top * D6_S, to->right * D6_S, to->bottom * D6_S};
    D6Copy c = {{(float)from->left, (float)from->top, (float)(from->right - from->left) / (r.right - r.left),
                    (float)(from->bottom - from->top) / (r.bottom - r.top)},
        {from->left, from->top, from->right - 1, from->bottom - 1}, {r.left, r.top, D6_S, d6.hard}};
    D6_C(UpdateSubresource)(d6.ctx, (ID3D11Resource*)d6.up, 0, &b, mem, pitch, 0);
    d6_pass(z ? d6.depth : d6.blt, v, z, d6.ups, NULL, &r, &c);
    d6_home();
}

static int d6_chain(void) {
    RECT r;
    if (!d6.wnd || !GetClientRect(d6.wnd, &r) || r.right < 1 || r.bottom < 1)
        return 0;
    UINT w = r.right, h = r.bottom;
    if (d6.sc && w == d6.sw && h == d6.sh)
        return 1;
    D6_REL(d6.scv);
    if (!d6.sc) {
        DXGI_SWAP_CHAIN_DESC1 s;
        memset(&s, 0, sizeof s);
        s.Width = w;
        s.Height = h;
        s.Format = DXGI_FORMAT_R8G8B8A8_UNORM;
        s.SampleDesc.Count = 1;
        s.BufferUsage = DXGI_USAGE_RENDER_TARGET_OUTPUT;
        s.BufferCount = 2;
        s.SwapEffect = DXGI_SWAP_EFFECT_FLIP_DISCARD;
        HRESULT hr = IDXGIFactory2_CreateSwapChainForHwnd(d6.fac, (IUnknown*)d6.dev, d6.wnd, &s, NULL, NULL, &d6.sc);
        if (FAILED(hr)) {
            s.SwapEffect = DXGI_SWAP_EFFECT_DISCARD;
            hr = IDXGIFactory2_CreateSwapChainForHwnd(d6.fac, (IUnknown*)d6.dev, d6.wnd, &s, NULL, NULL, &d6.sc);
        }
        if (d6_bad("CreateSwapChainForHwnd", hr))
            return 0;
        IDXGIFactory2_MakeWindowAssociation(d6.fac, d6.wnd, DXGI_MWA_NO_WINDOW_CHANGES | DXGI_MWA_NO_ALT_ENTER);
    } else if (d6_bad("ResizeBuffers", IDXGISwapChain1_ResizeBuffers(d6.sc, 0, w, h, DXGI_FORMAT_UNKNOWN, 0)))
        return 0;
    ID3D11Texture2D* t = NULL;
    if (d6_bad("GetBuffer", IDXGISwapChain1_GetBuffer(d6.sc, 0, &IID_ID3D11Texture2D, (void**)&t)))
        return 0;
    d6.scv = d6_rtv(t, DXGI_FORMAT_R8G8B8A8_UNORM, 1);
    ID3D11Texture2D_Release(t);
    d6.sw = w;
    d6.sh = h;
    logf("WLASNY: okno %ux%u", w, h);
    return d6.scv != NULL;
}

// The 4:3 picture in the middle of a client area of w x h.
static RECT d6_frame(int w, int h) {
    int fw = min(w, h * D6_W / D6_H), fh = min(h, w * D6_H / D6_W);
    RECT r = {(w - fw) / 2, (h - fh) / 2, (w + fw) / 2, (h + fh) / 2};
    return r;
}

static void d6_present(D6Target* r, int wait) {
    static const float black[4] = {0, 0, 0, 1};
    HRESULT gone = d6.lost ? S_OK : ID3D11Device_GetDeviceRemovedReason(d6.dev);
#ifdef RESET_TEST
    static int nth;
    if (++nth % RESET_TEST == 0)
        gone = E_FAIL;
#endif
    if (FAILED(gone))
        d6_lose(gone);
    if (d6.lost || !d6_chain())
        return;
    RECT q = d6_frame(d6.sw, d6.sh);
    D6Copy c = {{0, 0, 1.f / (q.right - q.left), 1.f / (q.bottom - q.top)}, {0}, {q.left, q.top, 1}};
    d6_resolve(r);
    D6_C(ClearRenderTargetView)(d6.ctx, d6.scv, black);
    d6_pass(d6.show, d6.scv, NULL, d6.ones, d6.ramps, &q, &c);
    HRESULT hr = IDXGISwapChain1_Present(d6.sc, wait, 0);
    d6_bad("Present", hr);
    if (hr == DXGI_ERROR_DEVICE_REMOVED || hr == DXGI_ERROR_DEVICE_RESET) {
        d6_lose(ID3D11Device_GetDeviceRemovedReason(d6.dev));
        return;
    }
    dr_good();
    d6_home();
    d6.frames++;
    double t = gd_ms();
    if (!d6.t0)
        d6.t0 = t;
    if (t - d6.t0 < 5000)
        return;
    logf("WLASNY: 5 s: klatek %d, rysowan %.0f na klatke, odczytow celu %d po %.2f ms, tekstur %d, %.0f MB na karcie",
        d6.frames, (double)d6.draws / d6.frames, d6.fetches, d6.fetches ? d6.wait / d6.fetches : 0, d6.textures,
        d6.bytes / 1048576.0);
    d6.frames = d6.draws = d6.fetches = 0;
    d6.wait = 0;
    d6.t0 = t;
}
