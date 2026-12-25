// Per-pixel lamp light and shadows on characters, drawn over the models in the same frame.
// Every frame: pm_begin, pm_add for each opaque model draw, pm_draw after the last one.
// Needs <d3d11.h> with COBJMACROS. Not thread safe: call from the thread that owns the context.
#include <emmintrin.h>
#include "pm_vs.h"
#include "pm_vsSm.h"
#include "pm_vsFull.h"
#include "pm_psDepth.h"
#include "pm_psG.h"
#include "pm_psSm.h"
#include "pm_psVis.h"
#include "pm_psLight.h"
#include "pm_psMul.h"
#include "pm_psId.h"
#include "pm_psMulMs.h"
#include "pm_psMulId.h"
#define PM_STAT 16
#define PM_DYN 4
#define PM_MAXL (PM_STAT + PM_DYN)
#define PM_MV 200000
#define PM_MI 600000
#define PM_SM 512
#define PM_VW 320
#define PM_VH 240
#define PM_THICK 0.07f
#define PM_CUT 1536
#define PM_PARTS 1024
#ifndef PM_MARK
#define PM_MARK(i)
#endif
#define PMR(T, x)                                                                                                      \
    do {                                                                                                               \
        if (x) {                                                                                                       \
            T##_Release(x);                                                                                            \
            (x) = NULL;                                                                                                \
        }                                                                                                              \
    } while (0)

typedef struct {
    float p[3], r, c[3], src, d[3], c0, c1, m, cien;
} PmLamp;

typedef struct {
    float p[3], r, c[3], src;
} PmDyn;

typedef struct {
    float M[9], T[3], S, za, zb, gz;
    int orto, csx, csy;
    int w, h;
    const float* dep;
    int nl;
    PmLamp L[PM_STAT];
    int maxw;
} PmLevel;

typedef struct {
    float x, y, z, rhw, w[3];
    DWORD n, c;
} PmV;

typedef struct {
    float m0[4], m1[4], m2[4], i0[4], i1[4], i2[4], prm[4], scr[4];
    int dim[4];
    float gs[4], vp[4], go[4], mis[4], cam[4], Lp[PM_MAXL][4], Lc[PM_MAXL][4], Ld[PM_MAXL][4], Lx[PM_MAXL][4];
} PmCB;

static struct {
    int on;
    PmLevel lv;
    ID3D11Device* dev;
    ID3D11DeviceContext* ctx;
    float I[9], ax[3], ay[3], az[3], a1[3], off[2];
    PmV* v;
    DWORD *ix, *rep;
    float* nr;
    int nv, ni, done, sx, sy, nd;
    PmDyn D[PM_DYN];

    struct {
        int i0, ni;
        float c[3], r;
    } part[PM_PARTS];

    int np;

    struct {
        int v0, nv;
    } key[PM_PARTS];

    int nkey;
    DWORD* hash;
    int nweld, smtri, smface;
    ID3D11Buffer *vb, *ib, *vup, *iup, *cb, *fcb;
    ID3D11InputLayout* il;
    ID3D11VertexShader *vs, *vsSm, *vsFull;
    ID3D11PixelShader *psDepth, *psG, *psSm, *psVis, *psLight, *psMul, *psId, *psMulMs, *psMulId;
    ID3D11RasterizerState *rs, *rsb, *rs1;
    ID3D11BlendState *bmul, *bnone;
    ID3D11DepthStencilState *dsLess, *dsLeqOnce, *dsLeq, *dsLight, *dsOff;
    ID3D11ShaderResourceView *sdep, *ssm, *sgn, *sgz, *svz, *svv, *sel;
    ID3D11Texture2D* smt;
    ID3D11RenderTargetView* rsm[PM_MAXL * 6];
    ID3D11DepthStencilView* dsm;
    ID3D11RenderTargetView *rgn, *rgz, *rvz, *rvv[PM_STAT / 4], *rel;
    ID3D11DepthStencilView *dg, *dgr;
    int gw, gh;
    float go[2];
    ID3D11ShaderResourceView* sid;
    ID3D11RenderTargetView* rid;
    D3D11_TEXTURE2D_DESC di;
    ID3D11DepthStencilView *down, *duse;
    D3D11_TEXTURE2D_DESC dd;
    int dgame, dst;
} pm;

static float pm_sqrt(float x) {
    return _mm_cvtss_f32(_mm_sqrt_ss(_mm_set_ss(x)));
}

static HRESULT pm_tex(
    int w, int h, int slices, DXGI_FORMAT f, ID3D11ShaderResourceView** s, ID3D11RenderTargetView** r) {
    D3D11_TEXTURE2D_DESC d = {0};
    d.Width = w;
    d.Height = h;
    d.MipLevels = 1;
    d.ArraySize = slices;
    d.Format = f;
    d.SampleDesc.Count = 1;
    d.BindFlags = D3D11_BIND_SHADER_RESOURCE | D3D11_BIND_RENDER_TARGET;
    ID3D11Texture2D* t;
    HRESULT hr = ID3D11Device_CreateTexture2D(pm.dev, &d, NULL, &t);
    if (FAILED(hr))
        return hr;
    D3D11_SHADER_RESOURCE_VIEW_DESC sd;
    memset(&sd, 0, sizeof sd);
    sd.Format = f;
    sd.ViewDimension = D3D11_SRV_DIMENSION_TEXTURE2DARRAY;
    sd.Texture2DArray.MipLevels = 1;
    sd.Texture2DArray.ArraySize = slices;
    hr = ID3D11Device_CreateShaderResourceView(pm.dev, (ID3D11Resource*)t, slices > 1 ? &sd : NULL, s);
    for (int i = 0; i < slices && SUCCEEDED(hr); i++) {
        D3D11_RENDER_TARGET_VIEW_DESC rd;
        memset(&rd, 0, sizeof rd);
        rd.Format = f;
        rd.ViewDimension = D3D11_RTV_DIMENSION_TEXTURE2DARRAY;
        rd.Texture2DArray.FirstArraySlice = i;
        rd.Texture2DArray.ArraySize = 1;
        hr = ID3D11Device_CreateRenderTargetView(pm.dev, (ID3D11Resource*)t, slices > 1 ? &rd : NULL, &r[i]);
    }
    ID3D11Texture2D_Release(t);
    return hr;
}

static void pm_free_size(void) {
    PMR(ID3D11ShaderResourceView, pm.sgn);
    PMR(ID3D11ShaderResourceView, pm.sgz);
    PMR(ID3D11ShaderResourceView, pm.sel);
    PMR(ID3D11RenderTargetView, pm.rgn);
    PMR(ID3D11RenderTargetView, pm.rgz);
    PMR(ID3D11RenderTargetView, pm.rel);
    PMR(ID3D11DepthStencilView, pm.dg);
    PMR(ID3D11DepthStencilView, pm.dgr);
    pm.gw = pm.gh = 0;
}

static void pm_free(void) {
    pm_free_size();
    free(pm.v);
    free(pm.ix);
    free(pm.rep);
    free(pm.nr);
    free(pm.hash);
    PMR(ID3D11Buffer, pm.vb);
    PMR(ID3D11Buffer, pm.ib);
    PMR(ID3D11Buffer, pm.vup);
    PMR(ID3D11Buffer, pm.iup);
    PMR(ID3D11Buffer, pm.cb);
    PMR(ID3D11Buffer, pm.fcb);
    PMR(ID3D11InputLayout, pm.il);
    PMR(ID3D11VertexShader, pm.vs);
    PMR(ID3D11VertexShader, pm.vsSm);
    PMR(ID3D11VertexShader, pm.vsFull);
    PMR(ID3D11PixelShader, pm.psDepth);
    PMR(ID3D11PixelShader, pm.psG);
    PMR(ID3D11PixelShader, pm.psSm);
    PMR(ID3D11PixelShader, pm.psVis);
    PMR(ID3D11PixelShader, pm.psLight);
    PMR(ID3D11PixelShader, pm.psMul);
    PMR(ID3D11PixelShader, pm.psId);
    PMR(ID3D11PixelShader, pm.psMulMs);
    PMR(ID3D11PixelShader, pm.psMulId);
    PMR(ID3D11RasterizerState, pm.rs);
    PMR(ID3D11RasterizerState, pm.rsb);
    PMR(ID3D11RasterizerState, pm.rs1);
    PMR(ID3D11BlendState, pm.bmul);
    PMR(ID3D11BlendState, pm.bnone);
    PMR(ID3D11DepthStencilState, pm.dsLess);
    PMR(ID3D11DepthStencilState, pm.dsLeqOnce);
    PMR(ID3D11DepthStencilState, pm.dsLeq);
    PMR(ID3D11DepthStencilState, pm.dsLight);
    PMR(ID3D11DepthStencilState, pm.dsOff);
    PMR(ID3D11ShaderResourceView, pm.sdep);
    PMR(ID3D11ShaderResourceView, pm.ssm);
    PMR(ID3D11ShaderResourceView, pm.svz);
    PMR(ID3D11ShaderResourceView, pm.svv);
    for (int i = 0; i < PM_MAXL * 6; i++)
        PMR(ID3D11RenderTargetView, pm.rsm[i]);
    for (int i = 0; i < PM_STAT / 4; i++)
        PMR(ID3D11RenderTargetView, pm.rvv[i]);
    PMR(ID3D11DepthStencilView, pm.dsm);
    PMR(ID3D11RenderTargetView, pm.rvz);
    PMR(ID3D11DepthStencilView, pm.down);
    PMR(ID3D11DepthStencilView, pm.duse);
    PMR(ID3D11ShaderResourceView, pm.sid);
    PMR(ID3D11RenderTargetView, pm.rid);
    PMR(ID3D11Texture2D, pm.smt);
    PMR(ID3D11DeviceContext, pm.ctx);
    PMR(ID3D11Device, pm.dev);
    memset(&pm, 0, sizeof pm);
}

static HRESULT pm_size(int w, int h) {
    if (w == pm.gw && h == pm.gh)
        return S_OK;
    pm_free_size();
    HRESULT hr;
    if (FAILED(hr = pm_tex(w, h, 1, DXGI_FORMAT_R10G10B10A2_UNORM, &pm.sgn, &pm.rgn)))
        return hr;
    if (FAILED(hr = pm_tex(w, h, 1, DXGI_FORMAT_R32_FLOAT, &pm.sgz, &pm.rgz)))
        return hr;
    if (FAILED(hr = pm_tex(w, h, 1, DXGI_FORMAT_R11G11B10_FLOAT, &pm.sel, &pm.rel)))
        return hr;
    D3D11_TEXTURE2D_DESC d = {0};
    d.Width = w;
    d.Height = h;
    d.MipLevels = d.ArraySize = 1;
    d.Format = DXGI_FORMAT_D32_FLOAT;
    d.SampleDesc.Count = 1;
    d.BindFlags = D3D11_BIND_DEPTH_STENCIL;
    ID3D11Texture2D* t;
    if (FAILED(hr = ID3D11Device_CreateTexture2D(pm.dev, &d, NULL, &t)))
        return hr;
    hr = ID3D11Device_CreateDepthStencilView(pm.dev, (ID3D11Resource*)t, NULL, &pm.dg);
    ID3D11Texture2D_Release(t);
    if (FAILED(hr))
        return hr;
    pm.gw = w;
    pm.gh = h;
    return S_OK;
}

static HRESULT pm_create(void) {
    HRESULT hr;
    ID3D11Device* d = pm.dev;
#define PM_TRY(x)                                                                                                      \
    if (FAILED(hr = (x)))                                                                                              \
    return hr
#define PM_VS(n) PM_TRY(ID3D11Device_CreateVertexShader(d, g_pm_##n, sizeof g_pm_##n, NULL, &pm.n))
#define PM_PS(n) PM_TRY(ID3D11Device_CreatePixelShader(d, g_pm_##n, sizeof g_pm_##n, NULL, &pm.n))
    PM_VS(vs);
    PM_VS(vsSm);
    PM_VS(vsFull);
    PM_PS(psDepth);
    PM_PS(psG);
    PM_PS(psSm);
    PM_PS(psVis);
    PM_PS(psLight);
    PM_PS(psMul);
    PM_PS(psId);
    PM_PS(psMulMs);
    PM_PS(psMulId);
    D3D11_INPUT_ELEMENT_DESC e[4] = {{"POSITION", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 0},
        {"WORLD", 0, DXGI_FORMAT_R32G32B32_FLOAT, 0, 16}, {"NORMAL", 0, DXGI_FORMAT_R8G8B8A8_SNORM, 0, 28},
        {"COLOR", 0, DXGI_FORMAT_B8G8R8A8_UNORM, 0, 32}};
    PM_TRY(ID3D11Device_CreateInputLayout(d, e, 4, g_pm_vs, sizeof g_pm_vs, &pm.il));
    D3D11_BUFFER_DESC b = {0};
    b.Usage = D3D11_USAGE_DYNAMIC;
    b.CPUAccessFlags = D3D11_CPU_ACCESS_WRITE;
    b.ByteWidth = PM_MV * sizeof(PmV);
    b.BindFlags = D3D11_BIND_VERTEX_BUFFER;
    PM_TRY(ID3D11Device_CreateBuffer(d, &b, NULL, &pm.vup));
    b.ByteWidth = PM_MI * 4;
    b.BindFlags = D3D11_BIND_INDEX_BUFFER;
    PM_TRY(ID3D11Device_CreateBuffer(d, &b, NULL, &pm.iup));
    // The geometry is drawn many times a frame, so it is copied once from the upload buffers to video memory.
    D3D11_BUFFER_DESC q = b;
    q.Usage = D3D11_USAGE_DEFAULT;
    q.CPUAccessFlags = 0;
    PM_TRY(ID3D11Device_CreateBuffer(d, &q, NULL, &pm.ib));
    q.ByteWidth = PM_MV * sizeof(PmV);
    q.BindFlags = D3D11_BIND_VERTEX_BUFFER;
    PM_TRY(ID3D11Device_CreateBuffer(d, &q, NULL, &pm.vb));
    b.ByteWidth = sizeof(PmCB);
    b.BindFlags = D3D11_BIND_CONSTANT_BUFFER;
    PM_TRY(ID3D11Device_CreateBuffer(d, &b, NULL, &pm.cb));
    b.ByteWidth = 64;
    PM_TRY(ID3D11Device_CreateBuffer(d, &b, NULL, &pm.fcb));
    D3D11_RASTERIZER_DESC r = {0};
    r.FillMode = D3D11_FILL_SOLID;
    r.CullMode = D3D11_CULL_NONE;
    r.DepthClipEnable = TRUE;
    r.MultisampleEnable = TRUE;
    PM_TRY(ID3D11Device_CreateRasterizerState(d, &r, &pm.rs));
    r.DepthBias = -1;
    PM_TRY(ID3D11Device_CreateRasterizerState(d, &r, &pm.rs1));
    r.DepthBias = -32;
    r.SlopeScaledDepthBias = -0.25f;
    PM_TRY(ID3D11Device_CreateRasterizerState(d, &r, &pm.rsb));
    D3D11_BLEND_DESC bd;
    memset(&bd, 0, sizeof bd);
    D3D11_RENDER_TARGET_BLEND_DESC* t = &bd.RenderTarget[0];
    t->RenderTargetWriteMask = 15;
    bd.IndependentBlendEnable = FALSE;
    PM_TRY(ID3D11Device_CreateBlendState(d, &bd, &pm.bnone));
    t->BlendEnable = TRUE;
    t->SrcBlend = D3D11_BLEND_ZERO;
    t->DestBlend = D3D11_BLEND_SRC_COLOR;
    t->SrcBlendAlpha = D3D11_BLEND_ZERO;
    t->DestBlendAlpha = D3D11_BLEND_ONE;
    t->BlendOp = t->BlendOpAlpha = D3D11_BLEND_OP_ADD;
    t->RenderTargetWriteMask = 7;
    PM_TRY(ID3D11Device_CreateBlendState(d, &bd, &pm.bmul));
    D3D11_DEPTH_STENCIL_DESC s;
    memset(&s, 0, sizeof s);
    PM_TRY(ID3D11Device_CreateDepthStencilState(d, &s, &pm.dsOff));
    s.DepthEnable = TRUE;
    s.DepthFunc = D3D11_COMPARISON_LESS;
    s.DepthWriteMask = D3D11_DEPTH_WRITE_MASK_ALL;
    PM_TRY(ID3D11Device_CreateDepthStencilState(d, &s, &pm.dsLess));
    s.DepthWriteMask = D3D11_DEPTH_WRITE_MASK_ZERO;
    s.DepthFunc = D3D11_COMPARISON_GREATER;
    PM_TRY(ID3D11Device_CreateDepthStencilState(d, &s, &pm.dsLight));
    s.DepthFunc = D3D11_COMPARISON_LESS_EQUAL;
    PM_TRY(ID3D11Device_CreateDepthStencilState(d, &s, &pm.dsLeq));
    s.StencilEnable = TRUE;
    s.StencilReadMask = s.StencilWriteMask = 255;
    s.FrontFace.StencilFunc = D3D11_COMPARISON_EQUAL;
    s.FrontFace.StencilPassOp = D3D11_STENCIL_OP_INCR;
    s.FrontFace.StencilFailOp = s.FrontFace.StencilDepthFailOp = D3D11_STENCIL_OP_KEEP;
    s.BackFace = s.FrontFace;
    PM_TRY(ID3D11Device_CreateDepthStencilState(d, &s, &pm.dsLeqOnce));

    D3D11_TEXTURE2D_DESC x = {0};
    x.Width = pm.lv.w;
    x.Height = pm.lv.h;
    x.MipLevels = x.ArraySize = 1;
    x.Format = DXGI_FORMAT_R32_FLOAT;
    x.SampleDesc.Count = 1;
    x.Usage = D3D11_USAGE_IMMUTABLE;
    x.BindFlags = D3D11_BIND_SHADER_RESOURCE;
    D3D11_SUBRESOURCE_DATA sd = {pm.lv.dep, pm.lv.w * 4, 0};
    ID3D11Texture2D* tx;
    PM_TRY(ID3D11Device_CreateTexture2D(d, &x, &sd, &tx));
    hr = ID3D11Device_CreateShaderResourceView(d, (ID3D11Resource*)tx, NULL, &pm.sdep);
    ID3D11Texture2D_Release(tx);
    if (FAILED(hr))
        return hr;
    PM_TRY(pm_tex(PM_SM, PM_SM, (pm.lv.nl + PM_DYN) * 6, DXGI_FORMAT_R32_FLOAT, &pm.ssm, pm.rsm));
    D3D11_TEXTURE2D_DESC z = {0};
    z.Width = z.Height = PM_SM;
    z.MipLevels = z.ArraySize = 1;
    z.Format = DXGI_FORMAT_D32_FLOAT;
    z.SampleDesc.Count = 1;
    z.BindFlags = D3D11_BIND_DEPTH_STENCIL;
    PM_TRY(ID3D11Device_CreateTexture2D(d, &z, NULL, &tx));
    hr = ID3D11Device_CreateDepthStencilView(d, (ID3D11Resource*)tx, NULL, &pm.dsm);
    ID3D11Texture2D_Release(tx);
    if (FAILED(hr))
        return hr;
    PM_TRY(pm_tex(PM_VW, PM_VH, 1, DXGI_FORMAT_R32_FLOAT, &pm.svz, &pm.rvz));
    PM_TRY(pm_tex(PM_VW, PM_VH, PM_STAT / 4, DXGI_FORMAT_R8G8B8A8_UNORM, &pm.svv, pm.rvv));
    return S_OK;
}

static HRESULT pm_init(ID3D11Device* dev, ID3D11DeviceContext* ctx, const PmLevel* lv) {
    pm_free();
    if (!dev || !ctx || !lv || !lv->dep || lv->w < 1 || lv->h < 1 || lv->nl < 0 || lv->nl > PM_STAT ||
        ID3D11Device_GetFeatureLevel(dev) < D3D_FEATURE_LEVEL_11_0)
        return E_INVALIDARG;
    pm.dev = dev;
    pm.ctx = ctx;
    ID3D11Device_AddRef(dev);
    ID3D11DeviceContext_AddRef(ctx);
    pm.lv = *lv;
    if (pm.lv.maxw <= 0)
        pm.lv.maxw = 1920;
    const float* m = lv->M;
    float c0 = m[4] * m[8] - m[5] * m[7], c1 = m[5] * m[6] - m[3] * m[8], c2 = m[3] * m[7] - m[4] * m[6],
          det = m[0] * c0 + m[1] * c1 + m[2] * c2;
    if (det == 0 || lv->S == 0 || lv->zb == 0) {
        pm_free();
        return E_INVALIDARG;
    }
    float I[9] = {c0, m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4], c1, m[0] * m[8] - m[2] * m[6],
        m[2] * m[3] - m[0] * m[5], c2, m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3]};
    for (int i = 0; i < 9; i++)
        pm.I[i] = I[i] / det;
    // world = az * zc + (ax * x + ay * y) * (parallel ? 1 : zc) + a1; the level swaps y and z
    static const int R[3] = {0, 2, 1};
    for (int i = 0; i < 3; i++) {
        const float* q = pm.I + R[i] * 3;
        float s = 1 / lv->S;
        pm.a1[i] = -(q[0] * lv->T[0] + q[1] * lv->T[1] + q[2] * lv->T[2]) * s;
        if (lv->orto) {
            pm.ax[i] = q[0] * s;
            pm.ay[i] = q[1] * s;
            pm.az[i] = q[2] * s;
            pm.a1[i] -= pm.ax[i] * lv->csx + pm.ay[i] * lv->csy;
        } else {
            pm.ax[i] = -q[0] * s / 320;
            pm.ay[i] = q[1] * s / 240;
            pm.az[i] = (q[2] + q[0] * (1 + lv->csx / 320.f) - q[1] * (1 + lv->csy / 240.f)) * s;
        }
    }
    pm.v = (PmV*)malloc(PM_MV * sizeof(PmV));
    pm.ix = (DWORD*)malloc(PM_MI * 4);
    pm.rep = (DWORD*)malloc(PM_MV * 4);
    pm.nr = (float*)malloc(PM_MV * 16);
    pm.hash = (DWORD*)malloc(131072 * 4);
    HRESULT hr = pm.v && pm.ix && pm.rep && pm.nr && pm.hash ? pm_create() : E_OUTOFMEMORY;
    if (FAILED(hr)) {
        pm_free();
        return hr;
    }
    pm.on = 1;
    return S_OK;
}

static void pm_begin(int sx, int sy, const PmDyn* dyn, int nd) {
    pm.nv = pm.ni = pm.np = pm.nkey = pm.done = pm.nweld = pm.smtri = pm.smface = 0;
    pm.sx = sx;
    pm.sy = sy;
    pm.nd = nd > PM_DYN ? PM_DYN : nd;
    if (pm.nd > 0)
        memcpy(pm.D, dyn, pm.nd * sizeof *dyn);
    else
        pm.nd = 0;
}

static int pm_same(const PmV* a, const PmV* b) {
    return a->x == b->x && a->y == b->y && a->z == b->z;
}

// Joins vertices split along texture seams. The result of the previous frame is reused while it still holds.
static void pm_weld(int k, int v0, int n) {
    DWORD* rep = pm.rep + v0;
    const PmV* v = pm.v + v0;
    int i;
    if (pm.key[k].v0 == v0 && pm.key[k].nv == n) {
        for (i = 0; i < n && pm_same(&v[i], &v[rep[i]]); i++)
            ;
        if (i == n)
            return;
    }
    pm.nweld++;
    int bits = 6;
    while ((1 << bits) < n * 2 && bits < 17)
        bits++;
    if (n > 100000) {
        for (i = 0; i < n; i++)
            rep[i] = i;
        return;
    }
    DWORD mask = (1u << bits) - 1;
    memset(pm.hash, 255, (size_t)4 << bits);
    for (i = 0; i < n; i++) {
        const DWORD* p = (const DWORD*)&v[i];
        DWORD h = (p[0] * 0x9E3779B1u ^ p[1] * 0x85EBCA77u ^ p[2] * 0xC2B2AE3Du);
        h ^= h >> 15;
        h &= mask;
        while (pm.hash[h] != ~0u && !pm_same(&v[pm.hash[h]], &v[i]))
            h = (h + 1) & mask;
        if (pm.hash[h] == ~0u)
            pm.hash[h] = i;
        rep[i] = pm.hash[h];
    }
    pm.key[k].v0 = v0;
    pm.key[k].nv = n;
}

// v: pretransformed vertices (x, y, z, rhw), dif: byte offset of the diffuse colour or -1.
// Parallel levels: view depth = za * z + zb.
// Returns the grey level (1..255) the game has to draw this model with instead of its vertex colours, 0 = not taken.
static int pm_add(const BYTE* v, int stride, int n, const WORD* ix, int ni, int dif, float za, float zb) {
    if (!pm.on || n < 3 || ni < 3 || pm.nv + n > PM_MV || pm.ni + ni > PM_MI ||
        pm.np + (ni + PM_CUT - 1) / PM_CUT > PM_PARTS || pm.nkey >= PM_PARTS)
        return 0;
    for (int i = 0; i < ni; i++)
        if (ix[i] >= n)
            return 0;
    int v0 = pm.nv, orto = pm.lv.orto;
    PmV* o = pm.v + v0;
    float lo[3] = {1e9f, 1e9f, 1e9f}, hi[3] = {-1e9f, -1e9f, -1e9f};
    DWORD mr = 0, mg = 0, mb = 0;
    const __m128 ax = _mm_setr_ps(pm.ax[0], pm.ax[1], pm.ax[2], 0), ay = _mm_setr_ps(pm.ay[0], pm.ay[1], pm.ay[2], 0),
                 az = _mm_setr_ps(pm.az[0], pm.az[1], pm.az[2], 0), a1 = _mm_setr_ps(pm.a1[0], pm.a1[1], pm.a1[2], 0);
    __m128 vlo = _mm_set1_ps(1e9f), vhi = _mm_set1_ps(-1e9f);
    for (int i = 0; i < n; i++, o++) {
        const float* p = (const float*)(v + i * stride);
        if (!(p[3] > 0))
            return 0;
        o->x = p[0] + pm.sx;
        o->y = p[1] + pm.sy;
        o->z = p[2];
        o->rhw = p[3];
        float zc = orto ? za * p[2] + zb : -p[2];
        __m128 q = _mm_add_ps(_mm_mul_ps(ax, _mm_set1_ps(o->x)), _mm_mul_ps(ay, _mm_set1_ps(o->y))),
               Z = _mm_set1_ps(zc);
        q = orto ? _mm_add_ps(q, _mm_mul_ps(az, Z)) : _mm_mul_ps(_mm_add_ps(q, az), Z);
        q = _mm_add_ps(q, a1);
        vlo = _mm_min_ps(vlo, q);
        vhi = _mm_max_ps(vhi, q);
        o->n = 0;
        _mm_storeu_ps(o->w, q);
        DWORD c = dif >= 0 ? *(const DWORD*)((const BYTE*)p + dif) : 0xFFFFFFFF, r = c >> 16 & 255, g = c >> 8 & 255,
              b = c & 255;
        o->c = c;
        if (r > mr)
            mr = r;
        if (g > mg)
            mg = g;
        if (b > mb)
            mb = b;
    }
    _mm_storeu_ps(pm.nr, vlo);
    memcpy(lo, pm.nr, 12);
    _mm_storeu_ps(pm.nr, vhi);
    memcpy(hi, pm.nr, 12);
    pm_weld(pm.nkey++, v0, n);
    o = pm.v + v0;
    memset(pm.nr, 0, n * 16);
    DWORD* rep = pm.rep + v0;
    // Direction to the camera at the middle of the model; the game sends only triangles that face it.
    float cx = o[n / 2].x, cy = o[n / 2].y;
    __m128 cam =
        orto ? az : _mm_add_ps(_mm_add_ps(_mm_mul_ps(ax, _mm_set1_ps(cx)), _mm_mul_ps(ay, _mm_set1_ps(cy))), az);
    {
        float c[4];
        _mm_storeu_ps(c, cam);
        float l = 1 / pm_sqrt(c[0] * c[0] + c[1] * c[1] + c[2] * c[2]);
        cam = _mm_mul_ps(cam, _mm_set1_ps(l));
    }
    for (int i = 0; i + 2 < ni; i += 3) {
        DWORD a = rep[ix[i]], b = rep[ix[i + 1]], c = rep[ix[i + 2]];
        __m128 A = _mm_loadu_ps(o[a].w), u = _mm_sub_ps(_mm_loadu_ps(o[b].w), A),
               w = _mm_sub_ps(_mm_loadu_ps(o[c].w), A);
        __m128 x = _mm_sub_ps(_mm_mul_ps(u, _mm_shuffle_ps(w, w, _MM_SHUFFLE(3, 0, 2, 1))),
            _mm_mul_ps(w, _mm_shuffle_ps(u, u, _MM_SHUFFLE(3, 0, 2, 1))));
        x = _mm_shuffle_ps(x, x, _MM_SHUFFLE(3, 0, 2, 1));
        float d[4], e[4];
        _mm_storeu_ps(d, _mm_mul_ps(x, cam));
        _mm_storeu_ps(e, _mm_mul_ps(x, x));
        float f = d[0] + d[1] + d[2], l = e[0] + e[1] + e[2];
        if (!(l > 1e-12f))
            continue;
        f *= _mm_cvtss_f32(_mm_rsqrt_ss(_mm_set_ss(l)));
        // Edge-on triangles come and go between frames, so their weight fades to zero.
        float k = f < 0 ? -f * 4 : f * 4;
        if (k > 1)
            k = 1;
        if (f < 0)
            k = -k;
        x = _mm_mul_ps(x, _mm_set1_ps(k));
        float* N = pm.nr;
        _mm_storeu_ps(N + a * 4, _mm_add_ps(_mm_loadu_ps(N + a * 4), x));
        _mm_storeu_ps(N + b * 4, _mm_add_ps(_mm_loadu_ps(N + b * 4), x));
        _mm_storeu_ps(N + c * 4, _mm_add_ps(_mm_loadu_ps(N + c * 4), x));
    }
    float th = 0;
    for (int k = 0; k < 3; k++)
        if (hi[k] - lo[k] > th)
            th = hi[k] - lo[k];
    th *= PM_THICK * 4;
    DWORD tk = (DWORD)(th < 127 ? th : 127) << 24;
    float cf[4];
    _mm_storeu_ps(cf, cam);
    DWORD cn = tk | ((DWORD)(BYTE)(int)(cf[2] * 127) << 16) | ((DWORD)(BYTE)(int)(cf[1] * 127) << 8) |
               (BYTE)(int)(cf[0] * 127);
    for (int i = 0; i < n; i++) {
        if (rep[i] != (DWORD)i) {
            o[i].n = o[rep[i]].n;
            continue;
        }
        const float* N = pm.nr + i * 4;
        float l = N[0] * N[0] + N[1] * N[1] + N[2] * N[2];
        if (!(l > 1e-20f)) {
            o[i].n = cn;
            continue;
        }
        l = 127 * _mm_cvtss_f32(_mm_rsqrt_ss(_mm_set_ss(l)));
        o[i].n = tk | ((DWORD)(BYTE)_mm_cvtss_si32(_mm_set_ss(N[2] * l)) << 16) |
                 ((DWORD)(BYTE)_mm_cvtss_si32(_mm_set_ss(N[1] * l)) << 8) | (BYTE)_mm_cvtss_si32(_mm_set_ss(N[0] * l));
    }
    float top[3] = {mr / 255.f, mg / 255.f, mb / 255.f}, C[3], R = 0;
    for (int k = 0; k < 3; k++) {
        C[k] = (lo[k] + hi[k]) * .5f;
        R += (hi[k] - lo[k]) * (hi[k] - lo[k]);
    }
    R = pm_sqrt(R) * .5f + 1;
    for (int l = 0; l < pm.lv.nl + pm.nd; l++) {
        const float *P, *c;
        float r, s = 1;
        if (l < pm.lv.nl) {
            const PmLamp* L = &pm.lv.L[l];
            P = L->p;
            c = L->c;
            r = L->r;
            s = (L->m < 8 ? L->m / 8 : 1) * .9f;
        } else {
            const PmDyn* L = &pm.D[l - pm.lv.nl];
            P = L->p;
            c = L->c;
            r = L->r;
        }
        float d =
            pm_sqrt((P[0] - C[0]) * (P[0] - C[0]) + (P[1] - C[1]) * (P[1] - C[1]) + (P[2] - C[2]) * (P[2] - C[2])) - R;
        if (d < 0)
            d = 0;
        if (d >= r)
            continue;
        s *= 1 - d * d / (r * r);
        for (int k = 0; k < 3; k++)
            top[k] += c[k] * s;
    }
    float t = top[0] > top[1] ? top[0] : top[1];
    if (top[2] > t)
        t = top[2];
    int B = (int)(t * 255 + 1);
    if (B > 255)
        B = 255;
    if (B < 1)
        B = 1;
    for (int i = 0; i < n; i++)
        o[i].c = (o[i].c & 0xFFFFFF) | (DWORD)B << 24;
    for (int i = 0; i < ni; i++)
        pm.ix[pm.ni + i] = v0 + ix[i];
    for (int s = 0; s < ni; s += PM_CUT) {
        int e = s + PM_CUT < ni ? s + PM_CUT : ni;
        __m128 l = _mm_set1_ps(1e9f), h = _mm_set1_ps(-1e9f);
        for (int i = s; i < e; i++) {
            __m128 w = _mm_loadu_ps(o[ix[i]].w);
            l = _mm_min_ps(l, w);
            h = _mm_max_ps(h, w);
        }
        float a[4], b[4], r = 0;
        _mm_storeu_ps(a, l);
        _mm_storeu_ps(b, h);
        for (int k = 0; k < 3; k++) {
            pm.part[pm.np].c[k] = (a[k] + b[k]) * .5f;
            r += (b[k] - a[k]) * (b[k] - a[k]);
        }
        pm.part[pm.np].r = pm_sqrt(r) * .5f + 1;
        pm.part[pm.np].i0 = pm.ni + s;
        pm.part[pm.np++].ni = e - s;
    }
    pm.nv += n;
    pm.ni += ni;
    return B;
}

typedef struct {
    ID3D11InputLayout* il;
    ID3D11Buffer *vb, *ib, *vc[2], *pc[2];
    UINT st, of, io, sm, sr;
    DXGI_FORMAT inf;
    D3D11_PRIMITIVE_TOPOLOGY tp;
    ID3D11VertexShader* vs;
    ID3D11HullShader* hs;
    ID3D11DomainShader* ds;
    ID3D11GeometryShader* gs;
    ID3D11PixelShader* ps;
    ID3D11ShaderResourceView* sv[8];
    ID3D11RasterizerState* rs;
    D3D11_VIEWPORT vp[16];
    D3D11_RECT sc[16];
    UINT nvp, nsc;
    ID3D11RenderTargetView* rt[8];
    ID3D11DepthStencilView* dv;
    ID3D11BlendState* bs;
    float bf[4];
    ID3D11DepthStencilState* dss;
} PmState;

static void pm_save(PmState* s) {
    ID3D11DeviceContext* x = pm.ctx;
    memset(s, 0, sizeof *s);
    s->nvp = s->nsc = 16;
    ID3D11DeviceContext_IAGetInputLayout(x, &s->il);
    ID3D11DeviceContext_IAGetVertexBuffers(x, 0, 1, &s->vb, &s->st, &s->of);
    ID3D11DeviceContext_IAGetIndexBuffer(x, &s->ib, &s->inf, &s->io);
    ID3D11DeviceContext_IAGetPrimitiveTopology(x, &s->tp);
    ID3D11DeviceContext_VSGetShader(x, &s->vs, NULL, NULL);
    ID3D11DeviceContext_HSGetShader(x, &s->hs, NULL, NULL);
    ID3D11DeviceContext_DSGetShader(x, &s->ds, NULL, NULL);
    ID3D11DeviceContext_GSGetShader(x, &s->gs, NULL, NULL);
    ID3D11DeviceContext_PSGetShader(x, &s->ps, NULL, NULL);
    ID3D11DeviceContext_VSGetConstantBuffers(x, 0, 2, s->vc);
    ID3D11DeviceContext_PSGetConstantBuffers(x, 0, 2, s->pc);
    ID3D11DeviceContext_PSGetShaderResources(x, 0, 8, s->sv);
    ID3D11DeviceContext_RSGetState(x, &s->rs);
    ID3D11DeviceContext_RSGetViewports(x, &s->nvp, s->vp);
    ID3D11DeviceContext_RSGetScissorRects(x, &s->nsc, s->sc);
    ID3D11DeviceContext_OMGetRenderTargets(x, 8, s->rt, &s->dv);
    ID3D11DeviceContext_OMGetBlendState(x, &s->bs, s->bf, &s->sm);
    ID3D11DeviceContext_OMGetDepthStencilState(x, &s->dss, &s->sr);
}

static void pm_restore(PmState* s) {
    ID3D11DeviceContext* x = pm.ctx;
    ID3D11ShaderResourceView* nul[8] = {0};
    ID3D11DeviceContext_PSSetShaderResources(x, 0, 8, nul);
    ID3D11DeviceContext_OMSetRenderTargets(x, 8, s->rt, s->dv);
    ID3D11DeviceContext_OMSetBlendState(x, s->bs, s->bf, s->sm);
    ID3D11DeviceContext_OMSetDepthStencilState(x, s->dss, s->sr);
    ID3D11DeviceContext_IASetInputLayout(x, s->il);
    ID3D11DeviceContext_IASetVertexBuffers(x, 0, 1, &s->vb, &s->st, &s->of);
    ID3D11DeviceContext_IASetIndexBuffer(x, s->ib, s->inf, s->io);
    ID3D11DeviceContext_IASetPrimitiveTopology(x, s->tp);
    ID3D11DeviceContext_VSSetShader(x, s->vs, NULL, 0);
    ID3D11DeviceContext_HSSetShader(x, s->hs, NULL, 0);
    ID3D11DeviceContext_DSSetShader(x, s->ds, NULL, 0);
    ID3D11DeviceContext_GSSetShader(x, s->gs, NULL, 0);
    ID3D11DeviceContext_PSSetShader(x, s->ps, NULL, 0);
    ID3D11DeviceContext_VSSetConstantBuffers(x, 0, 2, s->vc);
    ID3D11DeviceContext_PSSetConstantBuffers(x, 0, 2, s->pc);
    ID3D11DeviceContext_PSSetShaderResources(x, 0, 8, s->sv);
    ID3D11DeviceContext_RSSetState(x, s->rs);
    ID3D11DeviceContext_RSSetViewports(x, s->nvp, s->vp);
    ID3D11DeviceContext_RSSetScissorRects(x, s->nsc, s->sc);
    IUnknown* u[] = {(IUnknown*)s->il, (IUnknown*)s->vb, (IUnknown*)s->ib, (IUnknown*)s->vs, (IUnknown*)s->hs,
        (IUnknown*)s->ds, (IUnknown*)s->gs, (IUnknown*)s->ps, (IUnknown*)s->vc[0], (IUnknown*)s->vc[1],
        (IUnknown*)s->pc[0], (IUnknown*)s->pc[1], (IUnknown*)s->rs, (IUnknown*)s->dv, (IUnknown*)s->bs,
        (IUnknown*)s->dss};
    for (int i = 0; i < sizeof u / sizeof *u; i++)
        if (u[i])
            u[i]->lpVtbl->Release(u[i]);
    for (int i = 0; i < 8; i++) {
        if (s->sv[i])
            ID3D11ShaderResourceView_Release(s->sv[i]);
        if (s->rt[i])
            ID3D11RenderTargetView_Release(s->rt[i]);
    }
}

static HRESULT pm_upload(ID3D11Buffer* b, const void* p, size_t n) {
    D3D11_MAPPED_SUBRESOURCE m;
    HRESULT hr = ID3D11DeviceContext_Map(pm.ctx, (ID3D11Resource*)b, 0, D3D11_MAP_WRITE_DISCARD, 0, &m);
    if (FAILED(hr))
        return hr;
    memcpy(m.pData, p, n);
    ID3D11DeviceContext_Unmap(pm.ctx, (ID3D11Resource*)b, 0);
    return S_OK;
}

// Sphere against the light cone; the ground outside it gets no light either.
static int pm_incone(const PmLamp* L, const float* c, float r) {
    if (!(L->d[0] || L->d[1] || L->d[2]) || L->c0 <= 0)
        return 1;
    float v[3], a = 0, d2 = 0;
    for (int k = 0; k < 3; k++) {
        v[k] = c[k] - L->p[k];
        a += v[k] * L->d[k];
        d2 += v[k] * v[k];
    }
    if (d2 < r * r)
        return 1;
    float side = pm_sqrt(d2 - a * a > 0 ? d2 - a * a : 0);
    return side * L->c0 - a * pm_sqrt(1 - L->c0 * L->c0) < r && a > -r;
}

static HRESULT pm_shadows(void) {
    static const float FF[6][3] = {{1, 0, 0}, {-1, 0, 0}, {0, 1, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}},
                       FR[6][3] = {{0, 1, 0}, {0, -1, 0}, {-1, 0, 0}, {1, 0, 0}, {1, 0, 0}, {-1, 0, 0}},
                       FU[6][3] = {{0, 0, 1}, {0, 0, 1}, {0, 0, 1}, {0, 0, 1}, {0, 1, 0}, {0, 1, 0}};
    ID3D11DeviceContext* x = pm.ctx;
    float zero[4] = {0};
    D3D11_VIEWPORT vp = {0, 0, PM_SM, PM_SM, 0, 1};
    ID3D11DeviceContext_RSSetViewports(x, 1, &vp);
    ID3D11DeviceContext_VSSetShader(x, pm.vsSm, NULL, 0);
    ID3D11DeviceContext_PSSetShader(x, pm.psSm, NULL, 0);
    ID3D11DeviceContext_OMSetDepthStencilState(x, pm.dsLess, 0);
    for (int l = 0; l < pm.lv.nl + pm.nd; l++) {
        const float* P = l < pm.lv.nl ? pm.lv.L[l].p : pm.D[l - pm.lv.nl].p;
        float r = l < pm.lv.nl ? pm.lv.L[l].r : pm.D[l - pm.lv.nl].r;
        for (int f = 0; f < 6; f++) {
            int s = l * 6 + f, i0 = 0, ni = 0, in = 0, bound = 0;
            ID3D11DeviceContext_ClearRenderTargetView(x, pm.rsm[s], zero);
            for (int k = 0; k <= pm.np; k++) {
                int hit = 0;
                if (k < pm.np) {
                    float a = 0, b = 0, w = 0, d2 = 0, R = pm.part[k].r;
                    for (int j = 0; j < 3; j++) {
                        float d = pm.part[k].c[j] - P[j];
                        a += d * FF[f][j];
                        b += d * FR[f][j];
                        w += d * FU[f][j];
                        d2 += d * d;
                    }
                    if (b < 0)
                        b = -b;
                    if (w < 0)
                        w = -w;
                    // An effect light inside a small model (a burning body part) would put everything in its shadow.
                    hit = a > -R && b - a < 1.41422f * R && w - a < 1.41422f * R && d2 < (r + R) * (r + R) &&
                          !(l > pm.lv.nl && d2 < R * R * .5f) &&
                          (l >= pm.lv.nl || pm_incone(&pm.lv.L[l], pm.part[k].c, R));
                    // Light from the camera side is stopped by the visible half alone.
                    if (hit) {
                        float t = 0, q = 0;
                        for (int j = 0; j < 3; j++) {
                            float e = pm.lv.orto ? pm.az[j] : pm.a1[j] - pm.part[k].c[j];
                            t += e * (P[j] - pm.part[k].c[j]);
                            q += e * e;
                        }
                        hit = t > 0 && t * t > .5f * q * d2 ? 1 : 2;
                    }
                }
                if (hit && ni && in == hit && i0 + ni == pm.part[k].i0) {
                    ni += pm.part[k].ni;
                    continue;
                }
                if (ni) {
                    pm.smtri += ni / 3 * in;
                    if (!bound) {
                        pm.smface++;
                        float c[16] = {0};
                        memcpy(c, P, 12);
                        memcpy(c + 4, FR[f], 12);
                        memcpy(c + 8, FU[f], 12);
                        memcpy(c + 12, FF[f], 12);
                        HRESULT hr = pm_upload(pm.fcb, c, 64);
                        if (FAILED(hr))
                            return hr;
                        ID3D11DeviceContext_ClearDepthStencilView(x, pm.dsm, D3D11_CLEAR_DEPTH, 1, 0);
                        ID3D11DeviceContext_OMSetRenderTargets(x, 1, &pm.rsm[s], pm.dsm);
                        bound = 1;
                    }
                    ID3D11DeviceContext_DrawIndexedInstanced(x, ni, in, i0, 0, 0);
                    ni = 0;
                }
                if (hit) {
                    i0 = pm.part[k].i0;
                    ni = pm.part[k].ni;
                    in = hit;
                }
            }
        }
    }
    return S_OK;
}

// Picks the depth-stencil for the last pass: the game's own (only its stencil is written) or ours, sized like the target.
static HRESULT pm_depth(ID3D11RenderTargetView* rtv, ID3D11DepthStencilView* game) {
    PMR(ID3D11DepthStencilView, pm.duse);
    ID3D11Resource* res;
    D3D11_TEXTURE2D_DESC d;
    ID3D11Texture2D* t;
    ID3D11RenderTargetView_GetResource(rtv, &res);
    HRESULT hr = ID3D11Resource_QueryInterface(res, &IID_ID3D11Texture2D, (void**)&t);
    ID3D11Resource_Release(res);
    if (FAILED(hr))
        return hr;
    ID3D11Texture2D_GetDesc(t, &d);
    ID3D11Texture2D_Release(t);
    if (d.ArraySize != 1 || d.MipLevels != 1)
        return E_INVALIDARG;
    d.Usage = D3D11_USAGE_DEFAULT;
    d.CPUAccessFlags = d.MiscFlags = 0;
    pm.dst = 1;
    if (game) {
        D3D11_DEPTH_STENCIL_VIEW_DESC v;
        ID3D11DepthStencilView_GetDesc(game, &v);
        pm.dst = (v.Format == DXGI_FORMAT_D24_UNORM_S8_UINT || v.Format == DXGI_FORMAT_D32_FLOAT_S8X24_UINT) &&
                 !(v.Flags & D3D11_DSV_READ_ONLY_STENCIL);
    }
    if (!pm.dst) {
        d.Format = DXGI_FORMAT_R32_UINT;
        d.BindFlags = D3D11_BIND_SHADER_RESOURCE | D3D11_BIND_RENDER_TARGET;
        if (!pm.sid || memcmp(&d, &pm.di, sizeof d)) {
            PMR(ID3D11ShaderResourceView, pm.sid);
            PMR(ID3D11RenderTargetView, pm.rid);
            if (FAILED(hr = ID3D11Device_CreateTexture2D(pm.dev, &d, NULL, &t)))
                return hr;
            hr = ID3D11Device_CreateRenderTargetView(pm.dev, (ID3D11Resource*)t, NULL, &pm.rid);
            if (SUCCEEDED(hr))
                hr = ID3D11Device_CreateShaderResourceView(pm.dev, (ID3D11Resource*)t, NULL, &pm.sid);
            ID3D11Texture2D_Release(t);
            if (FAILED(hr))
                return hr;
            pm.di = d;
        }
    }
    if (!game) {
        d.Format = DXGI_FORMAT_D24_UNORM_S8_UINT;
        d.BindFlags = D3D11_BIND_DEPTH_STENCIL;
        if (!pm.down || memcmp(&d, &pm.dd, sizeof d)) {
            PMR(ID3D11DepthStencilView, pm.down);
            if (FAILED(hr = ID3D11Device_CreateTexture2D(pm.dev, &d, NULL, &t)))
                return hr;
            hr = ID3D11Device_CreateDepthStencilView(pm.dev, (ID3D11Resource*)t, NULL, &pm.down);
            ID3D11Texture2D_Release(t);
            if (FAILED(hr))
                return hr;
            pm.dd = d;
        }
    }
    pm.dgame = game != NULL;
    pm.duse = game ? game : pm.down;
    ID3D11DepthStencilView_AddRef(pm.duse);
    return S_OK;
}

static HRESULT pm_passes(ID3D11RenderTargetView* rtv, const D3D11_VIEWPORT* vp) {
    ID3D11DeviceContext* x = pm.ctx;
    HRESULT hr;
    UINT st = sizeof(PmV), of = 0;
    float nil[4] = {-1e9f, 0, 0, 0};
    ID3D11ShaderResourceView* no[8] = {0};
    ID3D11DeviceContext_IASetVertexBuffers(x, 0, 1, &pm.vb, &st, &of);
    ID3D11DeviceContext_IASetIndexBuffer(x, pm.ib, DXGI_FORMAT_R32_UINT, 0);
    ID3D11DeviceContext_IASetInputLayout(x, pm.il);
    ID3D11DeviceContext_IASetPrimitiveTopology(x, D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
    ID3D11DeviceContext_HSSetShader(x, NULL, NULL, 0);
    ID3D11DeviceContext_DSSetShader(x, NULL, NULL, 0);
    ID3D11DeviceContext_GSSetShader(x, NULL, NULL, 0);
    ID3D11DeviceContext_RSSetState(x, pm.rs);
    ID3D11DeviceContext_OMSetBlendState(x, pm.bnone, NULL, ~0u);
    ID3D11Buffer* cb[2] = {pm.cb, pm.fcb};
    ID3D11DeviceContext_VSSetConstantBuffers(x, 0, 2, cb);
    ID3D11DeviceContext_PSSetConstantBuffers(x, 0, 2, cb);
    ID3D11DeviceContext_PSSetShaderResources(x, 0, 8, no);
    PM_MARK(0);
    if (FAILED(hr = pm_shadows()))
        return hr;
    PM_MARK(1);
    ID3D11DeviceContext_PSSetShaderResources(x, 0, 1, &pm.sdep);

    D3D11_VIEWPORT g = {pm.go[0], pm.go[1], (float)pm.gw, (float)pm.gh, 0, 1};
    ID3D11DeviceContext_RSSetViewports(x, 1, &g);
    ID3D11DeviceContext_VSSetShader(x, pm.vs, NULL, 0);
    ID3D11DeviceContext_PSSetShader(x, pm.psG, NULL, 0);
    ID3D11DeviceContext_OMSetDepthStencilState(x, pm.dsLess, 0);
    ID3D11DeviceContext_ClearRenderTargetView(x, pm.rgz, nil);
    ID3D11DeviceContext_ClearDepthStencilView(x, pm.dg, D3D11_CLEAR_DEPTH, 1, 0);
    ID3D11RenderTargetView* r2[2] = {pm.rgn, pm.rgz};
    ID3D11DeviceContext_OMSetRenderTargets(x, 2, r2, pm.dg);
    ID3D11DeviceContext_DrawIndexed(x, pm.ni, 0, 0);
    PM_MARK(2);

    D3D11_VIEWPORT q = {0, 0, PM_VW, PM_VH, 0, 1};
    ID3D11DeviceContext_RSSetViewports(x, 1, &q);
    ID3D11DeviceContext_OMSetDepthStencilState(x, pm.dsOff, 0);
    ID3D11RenderTargetView* r5[1 + PM_STAT / 4] = {pm.rvz};
    int nr = 1 + (pm.lv.nl + 3) / 4;
    for (int i = 1; i < nr; i++)
        r5[i] = pm.rvv[i - 1];
    ID3D11DeviceContext_ClearRenderTargetView(x, pm.rvz, nil);
    ID3D11DeviceContext_OMSetRenderTargets(x, nr, r5, NULL);
    ID3D11ShaderResourceView* a[4] = {pm.sdep, pm.ssm, pm.sgn, pm.sgz};
    ID3D11DeviceContext_PSSetShaderResources(x, 0, 4, a);
    ID3D11DeviceContext_VSSetShader(x, pm.vsFull, NULL, 0);
    ID3D11DeviceContext_PSSetShader(x, pm.psVis, NULL, 0);
    ID3D11DeviceContext_Draw(x, 3, 0);
    PM_MARK(3);

    ID3D11DeviceContext_RSSetViewports(x, 1, &g);
    ID3D11DeviceContext_OMSetDepthStencilState(x, pm.dsLight, 0);
    ID3D11DeviceContext_OMSetRenderTargets(x, 1, &pm.rel, pm.dg);
    ID3D11ShaderResourceView* b[2] = {pm.svz, pm.svv};
    ID3D11DeviceContext_PSSetShaderResources(x, 4, 2, b);
    ID3D11DeviceContext_PSSetShader(x, pm.psLight, NULL, 0);
    ID3D11DeviceContext_Draw(x, 3, 0);
    PM_MARK(4);

    ID3D11DeviceContext_RSSetViewports(x, 1, vp);
    ID3D11DeviceContext_VSSetShader(x, pm.vs, NULL, 0);
    ID3D11RenderTargetView* none = NULL;
    if (!pm.dgame) {
        ID3D11DeviceContext_OMSetRenderTargets(x, 1, &none, pm.down);
        ID3D11DeviceContext_ClearDepthStencilView(x, pm.down, D3D11_CLEAR_DEPTH | D3D11_CLEAR_STENCIL, 1, 0);
        ID3D11DeviceContext_OMSetDepthStencilState(x, pm.dsLess, 0);
        ID3D11DeviceContext_PSSetShader(x, pm.psDepth, NULL, 0);
        ID3D11DeviceContext_DrawIndexed(x, pm.ni, 0, 0);
    } else if (pm.dst)
        ID3D11DeviceContext_ClearDepthStencilView(x, pm.duse, D3D11_CLEAR_STENCIL, 1, 0);
    else {
        ID3D11DeviceContext_OMSetRenderTargets(x, 1, &pm.rid, pm.duse);
        ID3D11DeviceContext_OMSetDepthStencilState(x, pm.dsLeq, 0);
        ID3D11DeviceContext_RSSetState(x, pm.rs1);
        ID3D11DeviceContext_PSSetShader(x, pm.psId, NULL, 0);
        ID3D11DeviceContext_DrawIndexed(x, pm.ni - pm.done, pm.done, 0);
    }
    PM_MARK(5);
    ID3D11DeviceContext_OMSetRenderTargets(x, 1, &rtv, pm.duse);
    ID3D11DeviceContext_PSSetShaderResources(x, 6, 1, &pm.sel);
    ID3D11DeviceContext_OMSetDepthStencilState(x, pm.dst ? pm.dsLeqOnce : pm.dsLeq, 0);
    ID3D11DeviceContext_OMSetBlendState(x, pm.bmul, NULL, ~0u);
    ID3D11DeviceContext_RSSetState(x, !pm.dgame ? pm.rs : pm.dst ? pm.rsb : pm.rs1);
    if (!pm.dst)
        ID3D11DeviceContext_PSSetShaderResources(x, 7, 1, &pm.sid);
    ID3D11DeviceContext_PSSetShader(x,
        pm.dst                       ? pm.psMul
        : pm.di.SampleDesc.Count > 1 ? pm.psMulMs
                                     : pm.psMulId,
        NULL, 0);
    ID3D11DeviceContext_DrawIndexed(x, pm.ni - pm.done, pm.done, 0);
    if (pm.dgame && pm.dst)
        ID3D11DeviceContext_ClearDepthStencilView(x, pm.duse, D3D11_CLEAR_STENCIL, 1, 0);
    PM_MARK(6);
    return S_OK;
}

// game: the depth-stencil view the models were drawn with, or NULL to test against the level depth. Its depth is never written; its stencil, if it has one, is used and left at 0.
// After an error the models of this frame stay flat, so the caller must stop using the grey level from pm_add.
static HRESULT pm_draw(ID3D11RenderTargetView* rtv, ID3D11DepthStencilView* game, const D3D11_VIEWPORT* vp) {
    if (!pm.on || !rtv || !vp || vp->Width < 1 || vp->Height < 1)
        return E_INVALIDARG;
    if (pm.ni == pm.done)
        return S_FALSE;
    int gw = (int)(vp->Width + .5f), gh = (int)(vp->Height + .5f);
    if (gw > pm.lv.maxw) {
        gh = gh * pm.lv.maxw / gw;
        gw = pm.lv.maxw;
    }
    HRESULT hr;
    if (FAILED(hr = pm_size(gw, gh)) ||
        (FAILED(hr = pm_depth(rtv, game)) && (!game || FAILED(hr = pm_depth(rtv, NULL)))))
        return hr;
    PmCB c;
    memset(&c, 0, sizeof c);
    const PmLevel* L = &pm.lv;
    for (int k = 0; k < 3; k++) {
        c.m0[k] = L->M[k];
        c.m1[k] = L->M[3 + k];
        c.m2[k] = L->M[6 + k];
        c.i0[k] = pm.I[k];
        c.i1[k] = pm.I[3 + k];
        c.i2[k] = pm.I[6 + k];
    }
    c.m0[3] = L->T[0];
    c.m1[3] = L->T[1];
    c.m2[3] = L->T[2];
    c.prm[0] = L->S;
    c.prm[1] = L->za;
    c.prm[2] = L->zb;
    c.prm[3] = L->gz;
    c.scr[0] = (float)pm.sx;
    c.scr[1] = (float)pm.sy;
    c.scr[2] = (float)L->csx;
    c.scr[3] = (float)L->csy;
    c.dim[0] = L->w;
    c.dim[1] = L->h;
    c.dim[2] = L->nl;
    c.dim[3] = pm.nd;
    c.gs[0] = (float)gw;
    c.gs[1] = (float)gh;
    c.gs[2] = gw / 640.f;
    c.gs[3] = 3;
    c.vp[0] = vp->TopLeftX;
    c.vp[1] = vp->TopLeftY;
    c.vp[2] = vp->Width;
    c.vp[3] = vp->Height;
    float fx = (float)(int)vp->TopLeftX, fy = (float)(int)vp->TopLeftY;
    c.go[0] = (vp->TopLeftX - fx) * gw / vp->Width;
    c.go[1] = (vp->TopLeftY - fy) * gh / vp->Height;
    c.go[2] = fx;
    c.go[3] = fy;
    pm.go[0] = c.go[0];
    pm.go[1] = c.go[1];
    c.mis[0] = (float)L->orto;
    c.mis[1] = pm.off[0];
    c.mis[2] = pm.off[1];
    c.mis[3] = pm.dgame ? 0.f : 1.f;
    {
        float s = L->orto ? -1 / pm_sqrt(pm.az[0] * pm.az[0] + pm.az[1] * pm.az[1] + pm.az[2] * pm.az[2]) : 1;
        for (int k = 0; k < 3; k++)
            c.cam[k] = L->orto ? pm.az[k] * s : pm.a1[k];
        c.cam[3] = (float)L->orto;
    }
    for (int l = 0; l < L->nl; l++) {
        const PmLamp* p = &L->L[l];
        memcpy(c.Lp[l], p->p, 16);
        memcpy(c.Lc[l], p->c, 16);
        memcpy(c.Ld[l], p->d, 12);
        c.Ld[l][3] = p->d[0] || p->d[1] || p->d[2] ? p->c0 : 0;
        c.Lx[l][0] = p->c1;
        c.Lx[l][1] = p->m;
        c.Lx[l][2] = p->cien > 0 ? p->cien : 1;
    }
    for (int i = 0; i < pm.nd; i++) {
        int l = L->nl + i;
        memcpy(c.Lp[l], pm.D[i].p, 16);
        memcpy(c.Lc[l], pm.D[i].c, 16);
        c.Lx[l][2] = 1;
    }
    if (FAILED(hr = pm_upload(pm.cb, &c, sizeof c)) || FAILED(hr = pm_upload(pm.vup, pm.v, pm.nv * sizeof(PmV))) ||
        FAILED(hr = pm_upload(pm.iup, pm.ix, pm.ni * 4)))
        return hr;
    D3D11_BOX bx = {0, 0, 0, pm.nv * sizeof(PmV), 1, 1};
    ID3D11DeviceContext_CopySubresourceRegion(
        pm.ctx, (ID3D11Resource*)pm.vb, 0, 0, 0, 0, (ID3D11Resource*)pm.vup, 0, &bx);
    bx.right = pm.ni * 4;
    ID3D11DeviceContext_CopySubresourceRegion(
        pm.ctx, (ID3D11Resource*)pm.ib, 0, 0, 0, 0, (ID3D11Resource*)pm.iup, 0, &bx);
    PmState s;
    pm_save(&s);
    hr = pm_passes(rtv, vp);
    pm_restore(&s);
    PMR(ID3D11DepthStencilView, pm.duse);
    if (SUCCEEDED(hr))
        pm.done = pm.ni;
    return hr;
}
