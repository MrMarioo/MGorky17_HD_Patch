// Frame order: gd_bg (background locked and still unlit) -> gd_unlock (just before Unlock) -> gd_post (just after Unlock, before the first model).
#include <emmintrin.h>
#include "gdev_vs.h"
#include "gdev_ps.h"
#include "gdev_pshd.h"
#define GD_ASK 96
#ifndef GD_PROBE
#define GD_PROBE(x, after)
#endif
#define GD_RING 3

typedef struct {
    ID3D11Texture2D* t;
    BYTE on[GD_ASK];
    int busy;
} GdRead;

typedef struct {
    float o[2], k[2];
    int c[4];
    float s;
} GdView;  // screen position X shows game pixel o + X * k; c: first and last game pixel painted; s: shift in target pixels

static struct {
    int init, pend, miss, bad, zle, sx, sy, asked, said;
    GdView w;
    void* tgt[4];
    int nt;
    ID3D11VertexShader* vs;
    ID3D11PixelShader *ps, *pshd;
    ID3D11Buffer* cb;
    ID3D11Texture2D* mt;
    ID3D11ShaderResourceView *msr, *hd;
    ID3D11SamplerState* smp;
    ID3D11RasterizerState* rs;
    ID3D11DepthStencilState* dss;
    ID3D11BlendState* bl;
    GdRead rd[GD_RING];
    ID3D11Query *qd, *q0, *q1;
    int qb;
} gdp;

static struct {
    double cpu, gpu;
    int n, ng, late, touch;
} gd_t;

static __declspec(align(16)) WORD gd_raw[640 * 480];
static BYTE gd_m[640 * 480];

// Light multiplier (K/2 as RGB8) under up to GD_ASK screen points, one or more frames late; 0 in gd_k = not known yet.
static struct {
    short x, y;
} gd_ask[GD_ASK];

static DWORD gd_k[GD_ASK];

static double gd_ms(void) {
    static LARGE_INTEGER f;
    LARGE_INTEGER t;
    if (!f.QuadPart)
        QueryPerformanceFrequency(&f);
    QueryPerformanceCounter(&t);
    return t.QuadPart * 1000.0 / f.QuadPart;
}

static void gd_free(void) {
    RT_REL(ID3D11VertexShader, gdp.vs);
    RT_REL(ID3D11PixelShader, gdp.ps);
    RT_REL(ID3D11PixelShader, gdp.pshd);
    RT_REL(ID3D11Buffer, gdp.cb);
    RT_REL(ID3D11ShaderResourceView, gdp.msr);
    RT_REL(ID3D11Texture2D, gdp.mt);
    RT_REL(ID3D11ShaderResourceView, gdp.hd);
    RT_REL(ID3D11SamplerState, gdp.smp);
    RT_REL(ID3D11RasterizerState, gdp.rs);
    RT_REL(ID3D11DepthStencilState, gdp.dss);
    RT_REL(ID3D11BlendState, gdp.bl);
    RT_REL(ID3D11Query, gdp.qd);
    RT_REL(ID3D11Query, gdp.q0);
    RT_REL(ID3D11Query, gdp.q1);
    for (int i = 0; i < GD_RING; i++)
        RT_REL(ID3D11Texture2D, gdp.rd[i].t);
    memset(&gdp, 0, sizeof gdp);
    memset(gd_k, 0, sizeof gd_k);
}

static int gd_fail(const char* why, HRESULT hr) {
    gd.dead = 1;
    while (gd.n)
        gd_drop(gd.n - 1);
    rt_log("SWIATLO: urzadzenie dgVoodoo ODRZUCONE - %s (0x%08lX), od nastepnej klatki wlasne urzadzenie", why, hr);
    return 0;
}

// True when the level has to be loaded again on another device.
static int gd_stale(void) {
    return rt.gpu && (gd.dead || rt.gen != gd.gen);
}

static int gd_level(const char* file) {
    int ok = rt_init(file);
    if (!rt.gpu || (ok && rt.mesh))
        return ok;
    gd_fail(ok ? "mapy cieni" : "wczytanie planszy", E_FAIL);
    rt_free();
    return rt_init(file);
}

static int gd_init(void) {
    if (gdp.init)
        return 1;
    ID3D11Device* d = rt.dev;
    HRESULT hr;
    if (FAILED(hr = ID3D11Device_CreateVertexShader(d, g_gd_vs, sizeof g_gd_vs, NULL, &gdp.vs)) ||
        FAILED(hr = ID3D11Device_CreatePixelShader(d, g_gd_ps, sizeof g_gd_ps, NULL, &gdp.ps)) ||
        FAILED(hr = ID3D11Device_CreatePixelShader(d, g_gd_pshd, sizeof g_gd_pshd, NULL, &gdp.pshd)))
        return gd_fail("shadery", hr);
    D3D11_BUFFER_DESC b = {0};
    b.ByteWidth = 64;
    b.BindFlags = D3D11_BIND_CONSTANT_BUFFER;
    if (FAILED(hr = ID3D11Device_CreateBuffer(d, &b, NULL, &gdp.cb)))
        return gd_fail("bufor stalych", hr);
    if (!(gdp.msr = rt_tex(DXGI_FORMAT_R8_UINT, 640, 480, NULL, 0, &gdp.mt)))
        return gd_fail("maska", E_FAIL);
    D3D11_SAMPLER_DESC s = {0};
    s.Filter = D3D11_FILTER_MIN_MAG_LINEAR_MIP_POINT;
    s.AddressU = s.AddressV = s.AddressW = D3D11_TEXTURE_ADDRESS_CLAMP;
    s.MaxLOD = D3D11_FLOAT32_MAX;
    if (FAILED(hr = ID3D11Device_CreateSamplerState(d, &s, &gdp.smp)))
        return gd_fail("sampler", hr);
    D3D11_RASTERIZER_DESC r = {0};
    r.FillMode = D3D11_FILL_SOLID;
    r.CullMode = D3D11_CULL_NONE;
    r.DepthClipEnable = TRUE;
    r.MultisampleEnable = TRUE;
    if (FAILED(hr = ID3D11Device_CreateRasterizerState(d, &r, &gdp.rs)))
        return gd_fail("rasterizer", hr);
    D3D11_DEPTH_STENCIL_DESC z;
    memset(&z, 0, sizeof z);
    z.DepthFunc = D3D11_COMPARISON_ALWAYS;
    if (FAILED(hr = ID3D11Device_CreateDepthStencilState(d, &z, &gdp.dss)))
        return gd_fail("glebia", hr);
    D3D11_BLEND_DESC l;
    memset(&l, 0, sizeof l);
    l.RenderTarget[0].BlendEnable = TRUE;
    l.RenderTarget[0].SrcBlend = l.RenderTarget[0].SrcBlendAlpha = D3D11_BLEND_ONE;
    l.RenderTarget[0].DestBlend = l.RenderTarget[0].DestBlendAlpha = D3D11_BLEND_INV_SRC_ALPHA;
    l.RenderTarget[0].BlendOp = l.RenderTarget[0].BlendOpAlpha = D3D11_BLEND_OP_ADD;
    l.RenderTarget[0].RenderTargetWriteMask = 7;
    if (FAILED(hr = ID3D11Device_CreateBlendState(d, &l, &gdp.bl)))
        return gd_fail("mieszanie", hr);
    D3D11_TEXTURE2D_DESC t = {0};
    t.Width = GD_ASK;
    t.Height = t.MipLevels = t.ArraySize = 1;
    t.Format = DXGI_FORMAT_R32G32B32A32_UINT;
    t.SampleDesc.Count = 1;
    t.Usage = D3D11_USAGE_STAGING;
    t.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
    for (int i = 0; i < GD_RING; i++)
        if (FAILED(hr = ID3D11Device_CreateTexture2D(d, &t, NULL, &gdp.rd[i].t)))
            return gd_fail("odczyt punktow", hr);
    D3D11_QUERY_DESC q = {D3D11_QUERY_TIMESTAMP_DISJOINT, 0};
    ID3D11Device_CreateQuery(d, &q, &gdp.qd);
    q.Query = D3D11_QUERY_TIMESTAMP;
    ID3D11Device_CreateQuery(d, &q, &gdp.q0);
    ID3D11Device_CreateQuery(d, &q, &gdp.q1);
    if (hb.on && hb.px) {
        gdp.hd = rt_tex(DXGI_FORMAT_B8G8R8A8_UNORM, hb.W, hb.H, hb.px, hb.W * 4, NULL);
        if (!gdp.hd)
            return gd_fail("tlo HD", E_FAIL);
        free(hb.px);
        hb.px = NULL;
        rt_log("HDTLO: tlo %dx%d na urzadzeniu dgVoodoo", hb.W, hb.H);
    }
    gdp.init = 1;
    return 1;
}

static int gd_bg_view(const BYTE* buf, int pitch, int sx, int sy, const GdView* w) {
    double t = gd_ms();
    if (!rt.on || !rt.gpu || gd.dead || !buf)
        return 0;
    if (gdp.pend) {
        rt.nv = rt.ni = rt_ncz = 0;
        if (++gdp.miss > 30)
            gd_fail("brak odblokowania bufora", 0);
    } else
        gdp.miss = 0;
    for (int y = 0; y < 480; y++)
        memcpy(gd_raw + y * 640, buf + y * pitch, 1280);
    gdp.sx = sx;
    gdp.sy = sy;
    gdp.w = *w;
    gdp.pend = 1;
    gd_t.cpu += gd_ms() - t;
    return 1;
}

static int gd_bg(const BYTE* buf, int pitch, int sx, int sy) {
    static const GdView w = {{0, 0}, {1, 1}, {0, 0, 639, 479}, 0};
    return gd_bg_view(buf, pitch, sx, sy, &w);
}

static void gd_unlock(const BYTE* buf, int pitch) {
    if (!gdp.pend)
        return;
    double t = gd_ms();
    if (!buf || pitch < 1280) {
        gdp.pend = 0;
        rt.nv = rt.ni = rt_ncz = 0;
        return;
    }
    for (int y = 0; y < 480; y++) {
        const __m128i *a = (const __m128i*)(buf + y * pitch), *b = (const __m128i*)(gd_raw + y * 640);
        __m128i* o = (__m128i*)(gd_m + y * 640);
        for (int x = 0; x < 40; x++)
            _mm_storeu_si128(
                o + x, _mm_packs_epi16(_mm_cmpeq_epi16(_mm_loadu_si128(a + x * 2), _mm_load_si128(b + x * 2)),
                           _mm_cmpeq_epi16(_mm_loadu_si128(a + x * 2 + 1), _mm_load_si128(b + x * 2 + 1))));
    }
    gd_t.cpu += gd_ms() - t;
}

// dgVoodoo copies the unlocked buffer into its render target only inside the next draw, so an invisible full-screen quad forces it.
#ifndef GD_TOUCH
#define GD_TOUCH(dev) gd_touch(dev)
#endif
static int gd_ready;  // set by the unlock hook when a Blt has already put the background in the render target

static HRESULT gd_touch(IDirect3DDevice3* dev) {
    static const DWORD rs[][2] = {{D3DRENDERSTATE_ZENABLE, 0}, {D3DRENDERSTATE_ZWRITEENABLE, 0},
        {D3DRENDERSTATE_ALPHABLENDENABLE, 1}, {D3DRENDERSTATE_SRCBLEND, D3DBLEND_SRCALPHA},
        {D3DRENDERSTATE_DESTBLEND, D3DBLEND_INVSRCALPHA}, {D3DRENDERSTATE_CULLMODE, D3DCULL_NONE},
        {D3DRENDERSTATE_ALPHATESTENABLE, 0}, {D3DRENDERSTATE_FOGENABLE, 0}, {D3DRENDERSTATE_FILLMODE, D3DFILL_SOLID},
        {D3DRENDERSTATE_SPECULARENABLE, 0}, {D3DRENDERSTATE_STENCILENABLE, 0}};
    static const DWORD ts[][3] = {{0, D3DTSS_COLOROP, D3DTOP_SELECTARG1}, {0, D3DTSS_COLORARG1, D3DTA_DIFFUSE},
        {0, D3DTSS_ALPHAOP, D3DTOP_SELECTARG1}, {0, D3DTSS_ALPHAARG1, D3DTA_DIFFUSE},
        {1, D3DTSS_COLOROP, D3DTOP_DISABLE}, {1, D3DTSS_ALPHAOP, D3DTOP_DISABLE}};

    enum { NR = sizeof rs / sizeof rs[0], NT = sizeof ts / sizeof ts[0] };

    DWORD sr[NR], st[NT];
    IDirect3DTexture2* t0 = NULL;

    struct {
        float x, y, z, w;
        DWORD c;
    } v[4];

    for (int i = 0; i < 4; i++) {
        v[i].x = i & 1 ? 640.f : -1.f;
        v[i].y = i & 2 ? 480.f : -1.f;
        v[i].z = 0;
        v[i].w = 1;
        v[i].c = 0;
    }
    for (int i = 0; i < NR; i++) {
        IDirect3DDevice3_GetRenderState(dev, rs[i][0], &sr[i]);
        IDirect3DDevice3_SetRenderState(dev, rs[i][0], rs[i][1]);
    }
    for (int i = 0; i < NT; i++) {
        IDirect3DDevice3_GetTextureStageState(dev, ts[i][0], ts[i][1], &st[i]);
        IDirect3DDevice3_SetTextureStageState(dev, ts[i][0], ts[i][1], ts[i][2]);
    }
    IDirect3DDevice3_GetTexture(dev, 0, &t0);
    IDirect3DDevice3_SetTexture(dev, 0, NULL);
    HRESULT hr = IDirect3DDevice3_DrawPrimitive(
        dev, D3DPT_TRIANGLESTRIP, D3DFVF_XYZRHW | D3DFVF_DIFFUSE, v, 4, D3DDP_DONOTUPDATEEXTENTS);
    IDirect3DDevice3_SetTexture(dev, 0, t0);
    if (t0)
        IDirect3DTexture2_Release(t0);
    for (int i = NT - 1; i >= 0; i--)
        IDirect3DDevice3_SetTextureStageState(dev, ts[i][0], ts[i][1], st[i]);
    for (int i = NR - 1; i >= 0; i--)
        IDirect3DDevice3_SetRenderState(dev, rs[i][0], sr[i]);
    return hr;
}

static void gd_points(ID3D11DeviceContext* x) {
    for (int i = 0; i < GD_RING; i++) {
        GdRead* r = &gdp.rd[i];
        if (!r->busy)
            continue;
        D3D11_MAPPED_SUBRESOURCE m;
        HRESULT hr = GD_C(Map)(x, (ID3D11Resource*)r->t, 0, D3D11_MAP_READ, D3D11_MAP_FLAG_DO_NOT_WAIT, &m);
        if (hr == DXGI_ERROR_WAS_STILL_DRAWING) {
            gd_t.late++;
            continue;
        }
        r->busy = 0;
        if (FAILED(hr))
            continue;
        for (int k = 0; k < GD_ASK; k++)
            if (r->on[k])
                gd_k[k] = ((DWORD*)m.pData)[k * 4 + 1] | 0xFF000000;
        GD_C(Unmap)(x, (ID3D11Resource*)r->t, 0);
    }
    if (!gdp.asked)
        return;
    gdp.asked = 0;
    for (int i = 0; i < GD_RING; i++) {
        GdRead* r = &gdp.rd[i];
        if (r->busy)
            continue;
        r->busy = 1;
        for (int k = 0; k < GD_ASK; k++) {
            int px = gd_ask[k].x, py = gd_ask[k].y;
            r->on[k] = px >= 0 && py >= 0 && px < 640 && py < 480;
            if (!r->on[k])
                continue;
            int q = rt.sk;
            D3D11_BOX b = {px * q, py * q, 0, px * q + 1, py * q + 1, 1};
            GD_C(CopySubresourceRegion)(x, (ID3D11Resource*)r->t, 0, k, 0, 0, (ID3D11Resource*)rt.out, 0, &b);
        }
        return;
    }
}

static void gd_clock(ID3D11DeviceContext* x, int end) {
    if (!gdp.qd || !gdp.q0 || !gdp.q1)
        return;
    if (!end) {
        if (gdp.qb == 2) {
            D3D11_QUERY_DATA_TIMESTAMP_DISJOINT d;
            UINT64 a, b;
            UINT nf = D3D11_ASYNC_GETDATA_DONOTFLUSH;
            if (GD_C(GetData)(x, (ID3D11Asynchronous*)gdp.qd, &d, sizeof d, nf) != S_OK ||
                GD_C(GetData)(x, (ID3D11Asynchronous*)gdp.q0, &a, 8, nf) != S_OK ||
                GD_C(GetData)(x, (ID3D11Asynchronous*)gdp.q1, &b, 8, nf) != S_OK)
                return;
            gdp.qb = 0;
            if (!d.Disjoint && d.Frequency) {
                gd_t.gpu += (double)(b - a) * 1000 / d.Frequency;
                gd_t.ng++;
            }
        }
        GD_C(Begin)(x, (ID3D11Asynchronous*)gdp.qd);
        GD_C(End)(x, (ID3D11Asynchronous*)gdp.q0);
        gdp.qb = 1;
    } else if (gdp.qb == 1) {
        GD_C(End)(x, (ID3D11Asynchronous*)gdp.q1);
        GD_C(End)(x, (ID3D11Asynchronous*)gdp.qd);
        gdp.qb = 2;
    }
}

static void gd_compose(ID3D11DeviceContext* x, ID3D11RenderTargetView* rtv, const D3D11_VIEWPORT* v) {
    ID3D11UnorderedAccessView* zu[4] = {0};
    GD_C(CSSetUnorderedAccessViews)(x, 0, 4, zu, NULL);
    int hd = gdp.hd != NULL;
    const GdView* w = &gdp.w;
    float kx = 640 / v->Width * w->k[0], ky = 480 / v->Height * w->k[1], bf[4] = {0};
    float c[16] = {v->TopLeftX + w->s - w->o[0] / kx, v->TopLeftY + w->s - w->o[1] / ky, kx, ky, (float)gdp.sx,
        (float)gdp.sy, hd ? (float)hb.k / hb.W : 0, hd ? (float)hb.k / hb.H : 0, (float)w->c[0], (float)w->c[1],
        (float)w->c[2], (float)w->c[3], (float)rt.sk};
    GD_C(UpdateSubresource)(x, (ID3D11Resource*)gdp.cb, 0, NULL, c, 0, 0);
    GD_C(UpdateSubresource)(x, (ID3D11Resource*)gdp.mt, 0, NULL, gd_m, 640, 0);
    GD_C(OMSetRenderTargets)(x, 1, &rtv, NULL);
    GD_C(OMSetBlendState)(x, gdp.bl, bf, ~0u);
    GD_C(OMSetDepthStencilState)(x, gdp.dss, 0);
    GD_C(RSSetState)(x, gdp.rs);
    GD_C(RSSetViewports)(x, 1, v);
    GD_C(IASetInputLayout)(x, NULL);
    GD_C(IASetPrimitiveTopology)(x, D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
    GD_C(VSSetShader)(x, gdp.vs, NULL, 0);
    GD_C(PSSetShader)(x, hd ? gdp.pshd : gdp.ps, NULL, 0);
    ID3D11ShaderResourceView* sv[3] = {rt.sout, gdp.msr, gdp.hd};
    GD_C(PSSetShaderResources)(x, 0, 3, sv);
    GD_C(PSSetConstantBuffers)(x, 0, 1, &gdp.cb);
    GD_C(PSSetSamplers)(x, 0, 1, &gdp.smp);
    GD_C(Draw)(x, 3, 0);
}

static void gd_describe(ID3D11RenderTargetView* r, ID3D11DepthStencilView* z, const char* when) {
    char s[2][120] = {"brak", "brak"};
    for (int i = 0; i < 2; i++) {
        ID3D11View* v = i ? (ID3D11View*)z : (ID3D11View*)r;
        ID3D11Resource* q = NULL;
        ID3D11Texture2D* t = NULL;
        if (!v)
            continue;
        ID3D11View_GetResource(v, &q);
        DXGI_FORMAT f;
        if (i) {
            D3D11_DEPTH_STENCIL_VIEW_DESC d;
            ID3D11DepthStencilView_GetDesc(z, &d);
            f = d.Format;
        } else {
            D3D11_RENDER_TARGET_VIEW_DESC d;
            ID3D11RenderTargetView_GetDesc(r, &d);
            f = d.Format;
        }
        if (SUCCEEDED(ID3D11Resource_QueryInterface(q, &IID_ID3D11Texture2D, (void**)&t))) {
            D3D11_TEXTURE2D_DESC d;
            ID3D11Texture2D_GetDesc(t, &d);
            sprintf(s[i], "%ux%u, format %d (widok %d), MSAA %u, BindFlags %x", d.Width, d.Height, d.Format, f,
                d.SampleDesc.Count, d.BindFlags);
            ID3D11Texture2D_Release(t);
        }
        ID3D11Resource_Release(q);
    }
    rt_log("KOLEJNOSC: cel dgVoodoo %s: obraz %s | glebia %s", when, s[0], s[1]);
}

// Textures dgVoodoo has already drawn the game's frame into; full screen alternates between a few. No reference is held, so the list is dropped every few seconds and whenever surfaces go away.
static void gd_forget(void) {
    memset(gdp.tgt, 0, sizeof gdp.tgt);
    gdp.nt = 0;
}

static int gd_known(const void* r) {
    for (int i = 0; i < 4; i++)
        if (gdp.tgt[i] == r)
            return 1;
    return 0;
}

static void (*gd_przed)(
    void);  // work of the character renderer, done in the same block of saved state and inside the same clock

static int gd_pass(void) {
    ID3D11DeviceContext* x = rt.ctx;
    static GdState s;
    HRESULT hr;
    if (GetCurrentThreadId() != gd.thr)
        return gd_fail("inny watek", 0);
    if (FAILED(hr = ID3D11Device_GetDeviceRemovedReason(rt.dev)))
        return gd_fail("karta usunieta", hr);
    if (!gd_init())
        return 0;
    GD_PROBE(x, 0);
    gd_save(x, &s);
    if (!gdp.said) {
        gdp.said = 1;
        gd_describe(s.rtv[0], s.dsv, "po tle");
    }
    int ok = 0;
    D3D11_TEXTURE2D_DESC d;
    memset(&d, 0, sizeof d);
    if (s.rtv[0]) {
        ID3D11Resource* r;
        ID3D11Texture2D* t = NULL;
        ID3D11RenderTargetView_GetResource(s.rtv[0], &r);
        if (!gd_known(r))
            gdp.tgt[gdp.nt++ & 3] = r;
        if (SUCCEEDED(ID3D11Resource_QueryInterface(r, &IID_ID3D11Texture2D, (void**)&t))) {
            ID3D11Texture2D_GetDesc(t, &d);
            ID3D11Texture2D_Release(t);
        }
        ID3D11Resource_Release(r);
    }
    // dgVoodoo shifts its viewport by half a pixel to emulate Direct3D 6 pixel centres; the pass needs the whole pixels.
    D3D11_VIEWPORT v = s.vp[0];
    v.TopLeftX = (float)(int)v.TopLeftX;
    v.TopLeftY = (float)(int)v.TopLeftY;
    v.MinDepth = 0;
    v.MaxDepth = 1;
    static UINT lw, lh, ls;
    if (lw != d.Width || lh != d.Height || ls != d.SampleDesc.Count) {
        lw = d.Width;
        lh = d.Height;
        ls = d.SampleDesc.Count;
        rt_log("SWIATLO: cel dgVoodoo %ux%u, format %d, MSAA %u, widok %.2f,%.2f %.0fx%.0f", lw, lh, d.Format, ls,
            s.vp[0].TopLeftX, s.vp[0].TopLeftY, v.Width, v.Height);
    }
    if (d.Width < 640 || d.Height < 480 || !s.nvp || v.Width < 640 || v.Height < 480) {
        gd_release(&s);
        if (++gdp.bad < 3) {
            rt.nv = rt.ni = rt_ncz = 0;
            return 1;
        }
        // The newest captured device does not draw; drop it so gd_pick returns the one before.
        if (gd.n > 1) {
            ID3D11Device* f = gd.dev[gd.n - 1];
            gd.n--;
            ID3D11Device_Release(f);
            gd.gen++;
            rt_log("SWIATLO: urzadzenie bez celu rysowania, probuje wczesniejsze");
            return 1;
        }
        return gd_fail("brak celu rysowania", 0);
    }
    gdp.bad = 0;
    gd_defaults(x);
    gd_clock(x, 0);
    GPU_MARK(0);
    if (gd_przed)
        gd_przed();
    GPU_MARK(6);
    ok = rt_light(gd_raw, 1280, gdp.sx, gdp.sy);
    if (ok) {
        gd_compose(x, s.rtv[0], &v);
        GPU_MARK(9);
        gd_clock(x, 1);
        gd_points(x);
    }
    gd_restore(x, &s);
    gd_release(&s);
    GD_PROBE(x, 1);
    if (!ok)
        return gd_fail("liczenie swiatla", E_FAIL);
    GD_C(Flush)(x);  // starts the GPU now, in parallel with the game, instead of at its next Lock
    while (gd.n > 1)
        gd_drop(0);
    if (!gd.said) {
        gd.said = 1;
        rt_log("SWIATLO: pierwsza klatka na urzadzeniu dgVoodoo gotowa");
    }
    return 1;
}

static int gd_bound(void) {
    ID3D11RenderTargetView* v = NULL;
    ID3D11Resource* r = NULL;
    GD_C(OMGetRenderTargets)(rt.ctx, 1, &v, NULL);
    if (v) {
        ID3D11RenderTargetView_GetResource(v, &r);
        ID3D11Resource_Release(r);
        ID3D11RenderTargetView_Release(v);
    }
    return r && gd_known(r);
}

static void gd_post(void) {
    if (!gdp.pend)
        return;
    gdp.pend = 0;
    double t = gd_ms();
    if (gd_ready && gd_bound()) {
        gd_pass();
        gd_t.cpu += gd_ms() - t;
        gd_t.n++;
        return;
    }
    gd_t.touch++;
    DWORD* fw = HD_FW;
    IDirect3DDevice3* dev = NULL;
    HRESULT hr;
    if (!fw || !fw[16] || FAILED(hr = IUnknown_QueryInterface((IUnknown*)fw[16], &hd_IID_Dev3, (void**)&dev))) {
        gd_fail("brak IDirect3DDevice3", 0);
        return;
    }
    IDirect3DViewport3* vp = NULL;
    D3DVIEWPORT2 old, full;
    int vpset = 0;
    memset(&old, 0, sizeof old);
    old.dwSize = sizeof old;
    if (SUCCEEDED(IDirect3DDevice3_GetCurrentViewport(dev, &vp)) && vp &&
        SUCCEEDED(IDirect3DViewport3_GetViewport2(vp, &old)) &&
        (old.dwX || old.dwY || old.dwWidth != fw[2] || old.dwHeight != fw[3])) {
        full = old;
        full.dwX = full.dwY = 0;
        full.dwWidth = fw[2];
        full.dwHeight = fw[3];
        vpset = SUCCEEDED(IDirect3DViewport3_SetViewport2(vp, &full));
    }
    HRESULT sc = IDirect3DDevice3_BeginScene(dev);
    if (SUCCEEDED(hr = GD_TOUCH(dev))) {
        gdp.zle = 0;
        gd_pass();
    } else {
        rt.nv = rt.ni = rt_ncz = 0;
        if (++gdp.zle > 5)
            gd_fail("DrawPrimitive", hr);
    }
    if (SUCCEEDED(sc))
        IDirect3DDevice3_EndScene(dev);
    if (vpset)
        IDirect3DViewport3_SetViewport2(vp, &old);
    if (vp)
        IDirect3DViewport3_Release(vp);
    IDirect3DDevice3_Release(dev);
    gd_t.cpu += gd_ms() - t;
    gd_t.n++;
}
