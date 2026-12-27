// Draws the game's characters from their full meshes on a Direct3D 11 device: skinning, shadows, light and the final pass.
// Frame: ry_begin, ry_add for every mesh, ry_prepare, ry_bind_shadows for the background light, ry_draw in the game's own drawing order.
#pragma once
#include "skin.h"
#include "ry_vs.h"
#include "ry_vsG.h"
#include "ry_vsSm.h"
#include "ry_vsFull.h"
#include "ry_ps.h"
#include "ry_psG.h"
#include "ry_psVis.h"
#include "ry_psLight.h"
#ifndef ry_log
#define ry_log(...) ((void)0)
#endif
#define RY_STAT 16
#define RY_MAXL 28
#define RY_DRAWS 256
#define RY_GROUPS 48
#define RY_TILES 256
#define RY_ATLAS 4096
#define RY_MOC                                                                                                         \
    1.f  // share of a light that a character's shadow takes away from another character or from itself; a lamp's own "cien" scales it
#define RY_SRCK .6f  // size of the light source for the soft edge, relative to the level file
#define RY_CAST 1    // the mesh only casts shadows, the game draws it
#define RY_VW 320
#define RY_VH 240

typedef struct {
    float p[3], r, c[3], src, d[3], c0, c1, m, cien, sc[3];
} RyLamp;  // level lamp; colour with its largest part 1

#define RY_OWN 8

typedef struct {
    float p[3], r, c[3], src;
    int fire, plain;
    const void* own[RY_OWN];
    float gloss;
} RyDyn;  // flash or fire (own: actors burning in it, they cast no shadow from it); plain: the game's own light, no shadows

typedef struct {
    float M[9], T[3], S, za, zb;
    int orto, csx, csy, w, h;
    float gz, unit;
    const float* dep;
    int nl;
    RyLamp L[RY_STAT];
    const float* fk;  // strength of every lamp in this frame, 1 = full
} RyLevel;

typedef struct {        // values of the current frame, filled by rh_cam in hook.h
    float P[9], PT[3];  // 0x5B2A60, 0x5B2A50: game view space -> projection space
    float V[9], VT[3];  // 0x620A28, 0x620A18: world -> game view space
    float cx, cy, sx, sy, k;
    int persp;
    float hw, hh;  // 0x545594, 0x545590, 0x54559C, 0x545598, 0x508348, 0x5455A0, half screen size
    float uv[4], amb[3], dir[3], dd[3], gloss;
} RyCam;

typedef struct {
    float f[3][4], w[3][4], uv[4];
    UINT base, grp, flags, pad;
} RyD;

typedef struct {
    float L[3], zn, r[3], zf, u[3], ht, f[3], dc, o[2], n, lim, sh[3], pad;
} RyKafel;

typedef struct {
    float u0[4], u1[4], u2[4], sc[4], md[4], pr[4], m0[4], m1[4], m2[4], prm[4], lsh[4];
    int dim[4];
    float gs[4], vp[4], go[4], Am[4], Dr[4], Dd[4], Lp[RY_MAXL][4], Lc[RY_MAXL][4], Ld[RY_MAXL][4], Lx[RY_MAXL][4],
        Lw[RY_MAXL][4];
} RyCB;

static struct {
    int on;
    RyLevel lv;
    ID3D11Device* dev;
    RyCam cam;
    RyDyn D[RY_MAXL];
    int nd;
    RyD d[RY_DRAWS];
    SkJob job[RY_DRAWS];
    int nd_, ready;

    struct {
        float lo[3], hi[3], c[3], r;
        int n;
        const void* who;
        const char* name;
        float low[2][3],
            sh[3];  // lowest point of the skinned and of the rigid meshes, shift of the shadow on the background
    } g[RY_GROUPS];

    int ng;
    RyKafel t[RY_TILES];
    UINT tl[RY_MAXL][2];
    int tg[RY_TILES], nt, drop;
    float srck, zpw;
    int smdraws, smtri;
    ID3D11VertexShader *vs, *vsG, *vsSm, *vsFull;
    ID3D11PixelShader *ps, *psG, *psVis, *psLight;
    ID3D11InputLayout *il, *ilG, *ilS;
    ID3D11Buffer *cb, *cq, *bd, *bt, *bl, *ids, *ism;
    ID3D11ShaderResourceView *sbd, *sbt, *sbl, *sdep, *satlas, *sgn, *sgz, *svz, *svv, *sel, *sgl;
    ID3D11DepthStencilView *datlas, *dg, *dgr;
    ID3D11RenderTargetView *rgn, *rgz, *rvz, *rvv[RY_STAT / 4], *rel, *rgl;
    int gw, gh;
    ID3D11RasterizerState *rsm, *rcull;
    ID3D11DepthStencilState *dless, *dlight, *doff;
    ID3D11BlendState* bnone;
    ID3D11SamplerState* scmp;
    void (*mark)(int);
} ry;

#define RY_REL(p) SK_REL(p)
#define RY_TRY(x)                                                                                                      \
    if (FAILED(hr = (x))) {                                                                                            \
        ry_log("RYS: blad 0x%08lX w linii %d", hr, __LINE__);                                                          \
        return hr;                                                                                                     \
    }

static HRESULT ry_tex(int w, int h, int n, DXGI_FORMAT f, ID3D11ShaderResourceView** s, ID3D11RenderTargetView** r) {
    HRESULT hr;
    D3D11_TEXTURE2D_DESC d = {
        w, h, 1, n, f, {1, 0}, D3D11_USAGE_DEFAULT, D3D11_BIND_SHADER_RESOURCE | D3D11_BIND_RENDER_TARGET, 0, 0};
    ID3D11Texture2D* t;
    RY_TRY(ID3D11Device_CreateTexture2D(ry.dev, &d, NULL, &t));
    hr = ID3D11Device_CreateShaderResourceView(ry.dev, (ID3D11Resource*)t, NULL, s);
    for (int i = 0; i < n && SUCCEEDED(hr); i++) {
        D3D11_RENDER_TARGET_VIEW_DESC v;
        memset(&v, 0, sizeof v);
        v.Format = f;
        v.ViewDimension = n > 1 ? D3D11_RTV_DIMENSION_TEXTURE2DARRAY : D3D11_RTV_DIMENSION_TEXTURE2D;
        if (n > 1) {
            v.Texture2DArray.FirstArraySlice = i;
            v.Texture2DArray.ArraySize = 1;
        }
        hr = ID3D11Device_CreateRenderTargetView(ry.dev, (ID3D11Resource*)t, &v, r + i);
    }
    ID3D11Texture2D_Release(t);
    return hr;
}

static HRESULT ry_depth(int w, int h, DXGI_FORMAT t, DXGI_FORMAT dv, DXGI_FORMAT sv, ID3D11DepthStencilView** d,
    ID3D11DepthStencilView** ro, ID3D11ShaderResourceView** s) {
    HRESULT hr;
    D3D11_TEXTURE2D_DESC x = {w, h, 1, 1, t, {1, 0}, D3D11_USAGE_DEFAULT,
        D3D11_BIND_DEPTH_STENCIL | (s ? D3D11_BIND_SHADER_RESOURCE : 0), 0, 0};
    ID3D11Texture2D* p;
    RY_TRY(ID3D11Device_CreateTexture2D(ry.dev, &x, NULL, &p));
    D3D11_DEPTH_STENCIL_VIEW_DESC v;
    memset(&v, 0, sizeof v);
    v.Format = dv;
    v.ViewDimension = D3D11_DSV_DIMENSION_TEXTURE2D;
    hr = ID3D11Device_CreateDepthStencilView(ry.dev, (ID3D11Resource*)p, &v, d);
    if (SUCCEEDED(hr) && ro) {
        v.Flags = D3D11_DSV_READ_ONLY_DEPTH;
        hr = ID3D11Device_CreateDepthStencilView(ry.dev, (ID3D11Resource*)p, &v, ro);
    }
    if (SUCCEEDED(hr) && s) {
        D3D11_SHADER_RESOURCE_VIEW_DESC q;
        memset(&q, 0, sizeof q);
        q.Format = sv;
        q.ViewDimension = D3D11_SRV_DIMENSION_TEXTURE2D;
        q.Texture2D.MipLevels = 1;
        hr = ID3D11Device_CreateShaderResourceView(ry.dev, (ID3D11Resource*)p, &q, s);
    }
    ID3D11Texture2D_Release(p);
    return hr;
}

static HRESULT ry_buf(UINT size, UINT stride, UINT bind, ID3D11Buffer** b, ID3D11ShaderResourceView** s) {
    HRESULT hr;
    D3D11_BUFFER_DESC d = {size, D3D11_USAGE_DYNAMIC, bind, D3D11_CPU_ACCESS_WRITE,
        s ? D3D11_RESOURCE_MISC_BUFFER_STRUCTURED : 0, s ? stride : 0};
    RY_TRY(ID3D11Device_CreateBuffer(ry.dev, &d, NULL, b));
    return s ? ID3D11Device_CreateShaderResourceView(ry.dev, (ID3D11Resource*)*b, NULL, s) : S_OK;
}

static void ry_size_free(void) {
    RY_REL(ry.sgn);
    RY_REL(ry.rgn);
    RY_REL(ry.sgz);
    RY_REL(ry.rgz);
    RY_REL(ry.sel);
    RY_REL(ry.rel);
    RY_REL(ry.sgl);
    RY_REL(ry.rgl);
    RY_REL(ry.dg);
    RY_REL(ry.dgr);
    ry.gw = ry.gh = 0;
}

static void ry_free(void) {
    ry_size_free();
    RY_REL(ry.vs);
    RY_REL(ry.vsG);
    RY_REL(ry.vsSm);
    RY_REL(ry.vsFull);
    RY_REL(ry.ps);
    RY_REL(ry.psG);
    RY_REL(ry.psVis);
    RY_REL(ry.psLight);
    RY_REL(ry.il);
    RY_REL(ry.ilG);
    RY_REL(ry.ilS);
    RY_REL(ry.cb);
    RY_REL(ry.cq);
    RY_REL(ry.sbd);
    RY_REL(ry.sbt);
    RY_REL(ry.sbl);
    RY_REL(ry.bd);
    RY_REL(ry.bt);
    RY_REL(ry.bl);
    RY_REL(ry.ids);
    RY_REL(ry.ism);
    RY_REL(ry.sdep);
    RY_REL(ry.satlas);
    RY_REL(ry.svz);
    RY_REL(ry.rvz);
    RY_REL(ry.svv);
    for (int i = 0; i < RY_STAT / 4; i++)
        RY_REL(ry.rvv[i]);
    RY_REL(ry.datlas);
    RY_REL(ry.rsm);
    RY_REL(ry.rcull);
    RY_REL(ry.dless);
    RY_REL(ry.dlight);
    RY_REL(ry.doff);
    RY_REL(ry.bnone);
    RY_REL(ry.scmp);
    RY_REL(ry.dev);
    memset(&ry, 0, sizeof ry);
    sk_free();
}

static HRESULT ry_create(void) {
    HRESULT hr;
    ID3D11Device* d = ry.dev;
#define RY_VS(n) RY_TRY(ID3D11Device_CreateVertexShader(d, g_ry_##n, sizeof g_ry_##n, NULL, &ry.n))
#define RY_PS(n) RY_TRY(ID3D11Device_CreatePixelShader(d, g_ry_##n, sizeof g_ry_##n, NULL, &ry.n))
    RY_VS(vs);
    RY_VS(vsG);
    RY_VS(vsSm);
    RY_VS(vsFull);
    RY_PS(ps);
    RY_PS(psG);
    RY_PS(psVis);
    RY_PS(psLight);
    D3D11_INPUT_ELEMENT_DESC a[3] = {{"UV", 0, DXGI_FORMAT_R32G32_FLOAT, 0, 0}, {"SLOT", 0, DXGI_FORMAT_R32_UINT, 0, 8},
        {"DRAW", 0, DXGI_FORMAT_R32_UINT, 1, 0, D3D11_INPUT_PER_INSTANCE_DATA, 1}};
    RY_TRY(ID3D11Device_CreateInputLayout(d, a, 3, g_ry_vs, sizeof g_ry_vs, &ry.il));
    D3D11_INPUT_ELEMENT_DESC g[3] = {{"POSITION", 0, DXGI_FORMAT_R32G32B32_FLOAT, 0, 0},
        {"NORMAL", 0, DXGI_FORMAT_R32G32B32_FLOAT, 0, 12},
        {"DRAW", 0, DXGI_FORMAT_R32_UINT, 1, 0, D3D11_INPUT_PER_INSTANCE_DATA, 1}};
    RY_TRY(ID3D11Device_CreateInputLayout(d, g, 3, g_ry_vsG, sizeof g_ry_vsG, &ry.ilG));
    D3D11_INPUT_ELEMENT_DESC s[2] = {{"POSITION", 0, DXGI_FORMAT_R32G32B32_FLOAT, 0, 0},
        {"DRAW", 0, DXGI_FORMAT_R32G32_UINT, 1, 0, D3D11_INPUT_PER_INSTANCE_DATA, 1}};
    RY_TRY(ID3D11Device_CreateInputLayout(d, s, 2, g_ry_vsSm, sizeof g_ry_vsSm, &ry.ilS));
    RY_TRY(ry_buf(sizeof(RyCB), 0, D3D11_BIND_CONSTANT_BUFFER, &ry.cb, NULL));
    RY_TRY(ry_buf(48, 0, D3D11_BIND_CONSTANT_BUFFER, &ry.cq, NULL));
    RY_TRY(ry_buf(sizeof ry.d, sizeof(RyD), D3D11_BIND_SHADER_RESOURCE, &ry.bd, &ry.sbd));
    RY_TRY(ry_buf(sizeof ry.t, sizeof(RyKafel), D3D11_BIND_SHADER_RESOURCE, &ry.bt, &ry.sbt));
    RY_TRY(ry_buf(sizeof ry.tl, 8, D3D11_BIND_SHADER_RESOURCE, &ry.bl, &ry.sbl));
    {
        UINT id[RY_DRAWS];
        for (int i = 0; i < RY_DRAWS; i++)
            id[i] = i;
        D3D11_BUFFER_DESC b = {sizeof id, D3D11_USAGE_IMMUTABLE, D3D11_BIND_VERTEX_BUFFER, 0, 0, 0};
        D3D11_SUBRESOURCE_DATA q = {id, 0, 0};
        RY_TRY(ID3D11Device_CreateBuffer(d, &b, &q, &ry.ids));
    }
    RY_TRY(ry_buf(RY_TILES * 32 * 8, 0, D3D11_BIND_VERTEX_BUFFER, &ry.ism, NULL));
    {
        D3D11_TEXTURE2D_DESC x = {ry.lv.w, ry.lv.h, 1, 1, DXGI_FORMAT_R32_FLOAT, {1, 0}, D3D11_USAGE_IMMUTABLE,
            D3D11_BIND_SHADER_RESOURCE, 0, 0};
        D3D11_SUBRESOURCE_DATA q = {ry.lv.dep, ry.lv.w * 4, 0};
        ID3D11Texture2D* t;
        RY_TRY(ID3D11Device_CreateTexture2D(d, &x, &q, &t));
        hr = ID3D11Device_CreateShaderResourceView(d, (ID3D11Resource*)t, NULL, &ry.sdep);
        ID3D11Texture2D_Release(t);
        RY_TRY(hr);
    }
    RY_TRY(ry_depth(RY_ATLAS, RY_ATLAS, DXGI_FORMAT_R16_TYPELESS, DXGI_FORMAT_D16_UNORM, DXGI_FORMAT_R16_UNORM,
        &ry.datlas, NULL, &ry.satlas));
    RY_TRY(ry_tex(RY_VW, RY_VH, 1, DXGI_FORMAT_R32_FLOAT, &ry.svz, &ry.rvz));
    RY_TRY(ry_tex(RY_VW, RY_VH, RY_STAT / 4, DXGI_FORMAT_R8G8B8A8_UNORM, &ry.svv, ry.rvv));
    D3D11_RASTERIZER_DESC r = {D3D11_FILL_SOLID, D3D11_CULL_NONE, TRUE, 0, 0, 0, TRUE, FALSE, TRUE, FALSE};
    RY_TRY(ID3D11Device_CreateRasterizerState(d, &r, &ry.rsm));
    r.CullMode = D3D11_CULL_BACK;
    RY_TRY(ID3D11Device_CreateRasterizerState(d, &r, &ry.rcull));
    D3D11_DEPTH_STENCIL_DESC z;
    memset(&z, 0, sizeof z);
    RY_TRY(ID3D11Device_CreateDepthStencilState(d, &z, &ry.doff));
    z.DepthEnable = TRUE;
    z.DepthFunc = D3D11_COMPARISON_LESS;
    z.DepthWriteMask = D3D11_DEPTH_WRITE_MASK_ALL;
    RY_TRY(ID3D11Device_CreateDepthStencilState(d, &z, &ry.dless));
    z.DepthFunc = D3D11_COMPARISON_GREATER;
    z.DepthWriteMask = D3D11_DEPTH_WRITE_MASK_ZERO;
    RY_TRY(ID3D11Device_CreateDepthStencilState(d, &z, &ry.dlight));
    D3D11_BLEND_DESC b;
    memset(&b, 0, sizeof b);
    b.RenderTarget[0].RenderTargetWriteMask = 15;
    RY_TRY(ID3D11Device_CreateBlendState(d, &b, &ry.bnone));
    D3D11_SAMPLER_DESC c;
    memset(&c, 0, sizeof c);
    c.Filter = D3D11_FILTER_COMPARISON_MIN_MAG_LINEAR_MIP_POINT;
    c.AddressU = c.AddressV = c.AddressW = D3D11_TEXTURE_ADDRESS_CLAMP;
    c.ComparisonFunc = D3D11_COMPARISON_LESS_EQUAL;
    c.MaxLOD = D3D11_FLOAT32_MAX;
    return ID3D11Device_CreateSamplerState(d, &c, &ry.scmp);
}

static HRESULT ry_init(ID3D11Device* dev, const RyLevel* lv) {
    ry_free();
    if (lv->nl < 0 || lv->nl > RY_STAT || !lv->dep)
        return E_INVALIDARG;
    if (!sk_init(dev)) {
        sk_free();
        return E_FAIL;
    }
    ry.dev = dev;
    ID3D11Device_AddRef(dev);
    ry.lv = *lv;
    ry.srck = RY_SRCK;
    HRESULT hr = ry_create();
    if (FAILED(hr)) {
        ry_free();
        return hr;
    }
    ry.on = 1;
    return S_OK;
}

static HRESULT ry_size(int w, int h) {
    HRESULT hr;
    if (ry.gw == w && ry.gh == h)
        return S_OK;
    ry_size_free();
    RY_TRY(ry_tex(w, h, 1, DXGI_FORMAT_R10G10B10A2_UNORM, &ry.sgn, &ry.rgn));
    RY_TRY(ry_tex(w, h, 1, DXGI_FORMAT_R32_FLOAT, &ry.sgz, &ry.rgz));
    RY_TRY(ry_tex(w, h, 1, DXGI_FORMAT_R11G11B10_FLOAT, &ry.sel, &ry.rel));
    RY_TRY(ry_tex(w, h, 1, DXGI_FORMAT_R11G11B10_FLOAT, &ry.sgl, &ry.rgl));
    RY_TRY(ry_depth(w, h, DXGI_FORMAT_D32_FLOAT, DXGI_FORMAT_D32_FLOAT, 0, &ry.dg, &ry.dgr, NULL));
    ry.gw = w;
    ry.gh = h;
    return S_OK;
}

static void ry_mul(const float* a, const float* at, const float* b, const float* bt, float* o, float* ot) {
    for (int i = 0; i < 3; i++) {
        for (int j = 0; j < 3; j++)
            o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
        ot[i] = a[i * 3] * bt[0] + a[i * 3 + 1] * bt[1] + a[i * 3 + 2] * bt[2] + at[i];
    }
}

static int ry_inv(const float* m, const float* t, float* o, float* ot) {
    float a = m[0], b = m[1], c = m[2], d = m[3], e = m[4], f = m[5], g = m[6], h = m[7], i = m[8], A = e * i - f * h,
          B = -(d * i - f * g), C = d * h - e * g, D = a * A + b * B + c * C;
    if (D == 0)
        return 0;
    float r[9] = {
        A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d};
    for (int k = 0; k < 9; k++)
        o[k] = r[k] / D;
    for (int k = 0; k < 3; k++)
        ot[k] = -(o[k * 3] * t[0] + o[k * 3 + 1] * t[1] + o[k * 3 + 2] * t[2]);
    return 1;
}

static float ry_len(const float* v) {
    return sqrtf(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
}

static void ry_begin(const RyCam* cam, const RyDyn* dyn, int nd) {
    ry.cam = *cam;
    ry.nd = nd > RY_MAXL - ry.lv.nl ? RY_MAXL - ry.lv.nl : nd < 0 ? 0 : nd;
    memcpy(ry.D, dyn, ry.nd * sizeof *dyn);
    ry.nd_ = ry.ng = ry.nt = ry.ready = 0;
    sk_frame();
}

static void ry_point(const SkPoint* s, const float* bones, float* o) {
    for (int j = 0; j < 3; j++)
        o[j] = s->p[j] * s->p[3];
    for (int e = 0; e < s->n; e++) {
        const float* q = bones + s->b[e] * 12;
        for (int j = 0; j < 3; j++)
            o[j] += (s->p[0] * q[j] + s->p[1] * q[3 + j] + s->p[2] * q[6 + j] + q[9 + j]) * s->w[e];
    }
}

// top, topt: matrix on the game's stack (0x5B2B40, 0x5B2B30). grp: one character with everything it carries. Returns the draw number, -1 when the game has to draw the mesh itself.
static int ry_add(
    const void* mesh, const float* bones, int nb, const float* top, const float* topt, int grp, int flags) {
    static const float id[12] = {1, 0, 0, 0, 1, 0, 0, 0, 1};
    if (!ry.on || ry.ready || ry.nd_ >= RY_DRAWS || grp < 0 || grp >= RY_GROUPS)
        return -1;
    if (!nb) {
        bones = id;
        nb = 1;
    }
    float Vi[9], Vt[3], F[9], Ft[3], W[9], Wt[3];
    if (!ry_inv(ry.cam.V, ry.cam.VT, Vi, Vt))
        return -1;
    ry_mul(ry.cam.P, ry.cam.PT, top, topt, F, Ft);
    ry_mul(Vi, Vt, top, topt, W, Wt);
    int i = ry.nd_;
    if (!sk_add(mesh, bones, nb, &ry.job[i]))
        return -1;
    RyD* d = &ry.d[i];
    memset(d, 0, sizeof *d);
    for (int r = 0; r < 3; r++) {
        memcpy(d->f[r], F + r * 3, 12);
        d->f[r][3] = Ft[r];
        memcpy(d->w[r], W + r * 3, 12);
        d->w[r][3] = Wt[r];
    }
    memcpy(d->uv, ry.cam.uv, 16);
    d->base = ry.job[i].out;
    d->grp = grp;
    d->flags = flags;
    while (ry.ng <= grp) {
        for (int k = 0; k < 3; k++) {
            ry.g[ry.ng].lo[k] = 1e30f;
            ry.g[ry.ng].hi[k] = -1e30f;
        }
        ry.g[ry.ng].who = NULL;
        ry.g[ry.ng].name = NULL;
        ry.g[ry.ng].low[0][2] = ry.g[ry.ng].low[1][2] = 1e30f;
        ry.g[ry.ng++].n = 0;
    }
    ry.g[grp].n++;
    const SkMesh* m = ry.job[i].m;
    float sc = ry_len(W), s2 = ry_len(W + 3);
    if (s2 > sc)
        sc = s2;
    s2 = ry_len(W + 6);
    if (s2 > sc)
        sc = s2;
    for (int k = 0; k < m->nbs; k++) {
        const float* b = m->bs + k * 4;
        if (b[3] < 0)
            continue;
        const float* q = k ? bones + (k - 1) * 12 : id;
        float c[3], w[3];
        for (int j = 0; j < 3; j++)
            c[j] = b[0] * q[j] + b[1] * q[3 + j] + b[2] * q[6 + j] + q[9 + j];
        for (int j = 0; j < 3; j++) {
            w[j] = W[j * 3] * c[0] + W[j * 3 + 1] * c[1] + W[j * 3 + 2] * c[2] + Wt[j];
            float e = b[3] * sc;
            if (w[j] - e < ry.g[grp].lo[j])
                ry.g[grp].lo[j] = w[j] - e;
            if (w[j] + e > ry.g[grp].hi[j])
                ry.g[grp].hi[j] = w[j] + e;
        }
        float* low = ry.g[grp].low[m->maxbone < 0];
        if (!ry.lv.nl || w[2] - b[3] * sc >= low[2])
            continue;
        for (int i = m->lr[k]; i < m->lr[k + 1]; i++) {
            ry_point(&m->lp[i], bones, c);
            float z = W[6] * c[0] + W[7] * c[1] + W[8] * c[2] + Wt[2];
            if (z >= low[2])
                continue;
            for (int j = 0; j < 3; j++)
                low[j] = W[j * 3] * c[0] + W[j * 3 + 1] * c[1] + W[j * 3 + 2] * c[2] + Wt[j];
        }
    }
    ry.nd_++;
    return i;
}

// Keep equal to CIEN_POZA in rt.hlsl: a character outside the light still needs a tile when its shadow is visible.
#define RY_POZA 120.f

static int ry_incone(const RyLamp* L, const float* c, float r) {
    if (!(L->d[0] || L->d[1] || L->d[2]) || L->c0 <= 0)
        return 1;
    float v[3], a = 0, q = 0;
    for (int k = 0; k < 3; k++) {
        v[k] = c[k] - L->p[k];
        a += v[k] * L->d[k];
        q += v[k] * v[k];
    }
    if (q < r * r)
        return 1;
    float s = sqrtf(q - a * a > 0 ? q - a * a : 0);
    return s * L->c0 - a * sqrtf(1 - L->c0 * L->c0) < r && a > -r;
}

static void ry_tile(
    const float* L, const float* f, const float* up, float ht, float zn, float zf, float dc, float lim, int grp) {
    if (ry.nt >= RY_TILES) {
        ry.drop++;
        return;
    }
    RyKafel* k = &ry.t[ry.nt];
    float l;
    memcpy(k->L, L, 12);
    memcpy(k->f, f, 12);
    k->r[0] = f[1] * up[2] - f[2] * up[1];
    k->r[1] = f[2] * up[0] - f[0] * up[2];
    k->r[2] = f[0] * up[1] - f[1] * up[0];
    l = ry_len(k->r);
    for (int i = 0; i < 3; i++)
        k->r[i] /= l;
    k->u[0] = k->r[1] * f[2] - k->r[2] * f[1];
    k->u[1] = k->r[2] * f[0] - k->r[0] * f[2];
    k->u[2] = k->r[0] * f[1] - k->r[1] * f[0];
    k->ht = ht;
    k->zn = zn;
    k->zf = zf;
    k->dc = dc;
    k->lim = lim;
    memcpy(k->sh, ry.g[grp].sh, 12);
    ry.tg[ry.nt++] = grp;
}

static int ry_cmp(const void* a, const void* b) {
    float d = *(const float*)a - *(const float*)b;
    return (d > 0) - (d < 0);
}

// World position of a background pixel at depth z, the inverse of proj in rt.hlsl.
static void ry_back(const float* I, const float* It, float x, float y, float z, float* w) {
    const RyLevel* L = &ry.lv;
    float sx = x - L->csx, sy = y - L->csy,
          v[3] = {L->orto ? sx : -(sx / 320 - 1) * z, L->orto ? sy : -(1 - sy / 240) * z, z}, a[3];
    for (int i = 0; i < 3; i++)
        a[i] = (I[i * 3] * v[0] + I[i * 3 + 1] * v[1] + I[i * 3 + 2] * v[2] + It[i]) / L->S;
    w[0] = a[0];
    w[1] = a[2];
    w[2] = a[1];
}

// World units at the usual camera scale 0.0057, or in a level file that sets its own unit.
#define RY_FEET 32.f  // farthest gap, along the line of sight, between a sole and the floor under it
#define RY_LIFT 8.f   // how much of a jump the shadow follows, above the usual gap of the character

// The soles of some models hang a little above the painted floor. On the screen such a character stands where the line of sight through the sole
// meets the floor, so the shadow on the background is moved there; the model and the shadows on characters stay where the game puts them.
static void ry_feet(int g) {
    static struct {
        const void* who;
        float t, base;
        int seen;
    } mem[RY_GROUPS * 2];

    const RyLevel* L = &ry.lv;
    const float* s = ry.g[g].low[ry.g[g].low[0][2] > 1e29f];
    float *o = ry.g[g].sh, I[9], It[3], v[3], a[3] = {s[0] * L->S, s[2] * L->S, s[1] * L->S}, d[25], q[3];
    o[0] = o[1] = o[2] = 0;
    if (!L->nl || s[2] > 1e29f || !ry_inv(L->M, L->T, I, It))
        return;
    for (int i = 0; i < 3; i++)
        v[i] = L->M[i * 3] * a[0] + L->M[i * 3 + 1] * a[1] + L->M[i * 3 + 2] * a[2] + L->T[i];
    float x = L->orto ? v[0] + L->csx : (-v[0] / v[2] + 1) * 320 + L->csx,
          y = L->orto ? v[1] + L->csy : (v[1] / v[2] + 1) * 240 + L->csy, t = 1e9f;
    int n = 0;
    for (int j = -2; j <= 2; j++)
        for (int i = -2; i <= 2; i++) {
            int u = (int)floorf(x + .5f) + i, w = (int)floorf(y + .5f) + j;
            if (u >= 0 && w >= 0 && u < L->w && w < L->h && L->dep[w * L->w + u] > 0)
                d[n++] = L->dep[w * L->w + u];
        }
    float e[3], f[3], l = 0;
    ry_back(I, It, x, y, v[2], e);
    ry_back(I, It, x, y, v[2] * (L->orto ? 1 : 1.01f) - (L->orto ? 1 : 0), f);
    for (int i = 0; i < 3; i++)
        f[i] -= e[i];
    l = ry_len(f) * (f[2] > 0 ? -1 : 1);
    for (int i = 0; i < 3; i++)
        f[i] /= l;
    if (n > 12) {
        qsort(d, n, 4, ry_cmp);
        ry_back(I, It, x, y, (d[n / 2] - L->za) / L->zb, q);
        t = (q[0] - s[0]) * f[0] + (q[1] - s[1]) * f[1] + (q[2] - s[2]) * f[2];
    }
    int k = 0, at = -1;
    for (; k < RY_GROUPS * 2 && at < 0; k++)
        if (mem[k].who == ry.g[g].who)
            at = k;
    if (at < 0)
        for (k = 0; k < RY_GROUPS * 2; k++)
            if (at < 0 || mem[k].seen < mem[at].seen)
                at = k;
    int fresh = mem[at].who != ry.g[g].who || (int)sk.frame - mem[at].seen > 30;
    float raw = t, *b = &mem[at].base, u = L->orto || (L->unit > 0 && L->unit != 1) ? 1 : .0057f / L->S;
    if (t < -6 * u || t > RY_FEET * u)
        t = fresh ? (s[2] - L->gz) / -f[2] : mem[at].t;
    if (t < 0)
        t = 0;
    *b = fresh || t < *b ? t : *b + (t - *b) * .005f;
    if (t > *b + RY_LIFT * u)
        t = *b + RY_LIFT * u;
    mem[at].t = fresh ? t : mem[at].t + (t - mem[at].t) * .2f;
    mem[at].who = ry.g[g].who;
    mem[at].seen = (int)sk.frame;
    for (int i = 0; i < 3; i++)
        o[i] = f[i] * mem[at].t;
    static int said;
    if (fresh && said++ < 300)
        ry_log("CIEN: %.40s podeszwa %.1f, podloga planszy %.1f, do podlogi %.1f, cien przesuniety o %.1f",
            ry.g[g].name ? ry.g[g].name : "?", s[2], L->gz, raw, mem[at].t);
}

// Marks the characters that cast no shadow from a fire: the ones burning in it. A fire on the ground has no owner, so it leaves out the character
// it stands on and keeps that choice while it can: the centre of a flame moves with every frame of its animation.
static void ry_owners(const RyDyn* D, int i, char* out) {
    static const void* was[RY_MAXL];
    memset(out, 0, RY_GROUPS);
    const void* prev = was[i];
    was[i] = NULL;
    if (!D->fire)
        return;
    if (D->own[0]) {
        for (int g = 0; g < ry.ng; g++)
            for (int k = 0; k < RY_OWN && ry.g[g].who; k++)
                if (D->own[k] == ry.g[g].who)
                    out[g] = 1;
        return;
    }
    int own = -1;
    float b = 1e9f;
    for (int g = 0; g < ry.ng; g++) {
        if (!ry.g[g].n)
            continue;
        float x = ry.g[g].c[0] - D->p[0], y = ry.g[g].c[1] - D->p[1], h = sqrtf(x * x + y * y);
        if (h >= ry.g[g].r * .7f)
            continue;
        if (prev && prev == ry.g[g].who) {
            own = g;
            break;
        }
        if (h < b) {
            b = h;
            own = g;
        }
    }
    if (own >= 0) {
        out[own] = 1;
        was[i] = ry.g[own].who;
    }
}

static void ry_tiles(void) {
    static const float FF[6][3] = {{1, 0, 0}, {-1, 0, 0}, {0, 1, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}},
                       Z[3] = {0, 0, 1}, X[3] = {1, 0, 0};
    ry.nt = ry.drop = 0;
    int nl = ry.lv.nl + ry.nd;
    for (int g = 0; g < ry.ng; g++) {
        float q = 0;
        if (!ry.g[g].n)
            continue;
        for (int k = 0; k < 3; k++) {
            ry.g[g].c[k] = (ry.g[g].lo[k] + ry.g[g].hi[k]) * .5f;
            float e = (ry.g[g].hi[k] - ry.g[g].lo[k]) * .5f;
            q += e * e;
        }
        ry.g[g].r = sqrtf(q);
        ry_feet(g);
    }
    for (int l = 0; l < nl; l++) {
        ry.tl[l][0] = ry.nt;
        const RyLamp* A = l < ry.lv.nl ? &ry.lv.L[l] : NULL;
        const RyDyn* D = A ? NULL : &ry.D[l - ry.lv.nl];
        const float* L = A ? A->p : D->p;
        float R = A ? A->r : D->r;
        char own[RY_GROUPS] = {0};
        if (D)
            ry_owners(D, l - ry.lv.nl, own);
        for (int g = 0; g < ry.ng && !(D && D->plain); g++) {
            if (!ry.g[g].n)
                continue;
            float v[3], d, r = ry.g[g].r;
            for (int k = 0; k < 3; k++)
                v[k] = ry.g[g].c[k] - L[k];
            d = ry_len(v);
            if (d > R + RY_POZA + r || (A && !ry_incone(A, ry.g[g].c, r + RY_POZA)) || own[g])
                continue;
            if (d > r * 1.25f) {
                for (int k = 0; k < 3; k++)
                    v[k] /= d;
                ry_tile(L, v, fabsf(v[2]) > .95f ? X : Z, r / sqrtf(d * d - r * r) * 1.02f, d - r > 1 ? d - r : 1,
                    d + r, d, 1, g);
            } else
                for (int f = 0; f < 6; f++)
                    ry_tile(L, FF[f], f > 3 ? X : Z, 1.08f, 2, d + r, d, 1 / 1.08f, g);
        }
        ry.tl[l][1] = ry.nt - ry.tl[l][0];
    }
    int s = ry.nt <= 64 ? 512 : 256, c = RY_ATLAS / s;
    for (int i = 0; i < ry.nt; i++) {
        ry.t[i].o[0] = (float)(i % c * s);
        ry.t[i].o[1] = (float)(i / c * s);
        ry.t[i].n = (float)s;
    }
}

typedef struct {
    ID3D11InputLayout* il;
    ID3D11Buffer *vb[2], *ib, *vc[1], *pc[2];
    UINT st[2], of[2], io, sm, sr;
    DXGI_FORMAT inf;
    D3D11_PRIMITIVE_TOPOLOGY tp;
    ID3D11VertexShader* vs;
    ID3D11HullShader* hs;
    ID3D11DomainShader* ds;
    ID3D11GeometryShader* gs;
    ID3D11PixelShader* ps;
    ID3D11ShaderResourceView *vv[9], *sv[13];
    ID3D11SamplerState* sa[2];
    ID3D11RasterizerState* rs;
    D3D11_VIEWPORT vp[16];
    D3D11_RECT sc[16];
    UINT nvp, nsc;
    ID3D11RenderTargetView* rt[8];
    ID3D11DepthStencilView* dv;
    ID3D11BlendState* bs;
    float bf[4];
    ID3D11DepthStencilState* dss;
    ID3D11Predicate* pr;
    BOOL pv;
} RyState;

static void ry_save(ID3D11DeviceContext* x, RyState* s) {
    memset(s, 0, sizeof *s);
    s->nvp = s->nsc = 16;
    ID3D11DeviceContext_IAGetInputLayout(x, &s->il);
    ID3D11DeviceContext_IAGetVertexBuffers(x, 0, 2, s->vb, s->st, s->of);
    ID3D11DeviceContext_IAGetIndexBuffer(x, &s->ib, &s->inf, &s->io);
    ID3D11DeviceContext_IAGetPrimitiveTopology(x, &s->tp);
    ID3D11DeviceContext_VSGetShader(x, &s->vs, NULL, NULL);
    ID3D11DeviceContext_HSGetShader(x, &s->hs, NULL, NULL);
    ID3D11DeviceContext_DSGetShader(x, &s->ds, NULL, NULL);
    ID3D11DeviceContext_GSGetShader(x, &s->gs, NULL, NULL);
    ID3D11DeviceContext_PSGetShader(x, &s->ps, NULL, NULL);
    ID3D11DeviceContext_VSGetConstantBuffers(x, 0, 1, s->vc);
    ID3D11DeviceContext_PSGetConstantBuffers(x, 0, 2, s->pc);
    ID3D11DeviceContext_VSGetShaderResources(x, 0, 9, s->vv);
    ID3D11DeviceContext_PSGetShaderResources(x, 0, 13, s->sv);
    ID3D11DeviceContext_PSGetSamplers(x, 0, 2, s->sa);
    ID3D11DeviceContext_RSGetState(x, &s->rs);
    ID3D11DeviceContext_RSGetViewports(x, &s->nvp, s->vp);
    ID3D11DeviceContext_RSGetScissorRects(x, &s->nsc, s->sc);
    ID3D11DeviceContext_OMGetRenderTargets(x, 8, s->rt, &s->dv);
    ID3D11DeviceContext_OMGetBlendState(x, &s->bs, s->bf, &s->sm);
    ID3D11DeviceContext_OMGetDepthStencilState(x, &s->dss, &s->sr);
    ID3D11DeviceContext_GetPredication(x, &s->pr, &s->pv);
    ID3D11DeviceContext_SetPredication(x, NULL, FALSE);
}

static void ry_restore(ID3D11DeviceContext* x, RyState* s) {
    static ID3D11ShaderResourceView* nul[13];
    ID3D11DeviceContext_PSSetShaderResources(x, 0, 13, nul);
    ID3D11DeviceContext_VSSetShaderResources(x, 0, 9, nul);
    ID3D11DeviceContext_OMSetRenderTargets(x, 8, s->rt, s->dv);
    ID3D11DeviceContext_OMSetBlendState(x, s->bs, s->bf, s->sm);
    ID3D11DeviceContext_OMSetDepthStencilState(x, s->dss, s->sr);
    ID3D11DeviceContext_IASetInputLayout(x, s->il);
    ID3D11DeviceContext_IASetVertexBuffers(x, 0, 2, s->vb, s->st, s->of);
    ID3D11DeviceContext_IASetIndexBuffer(x, s->ib, s->inf, s->io);
    ID3D11DeviceContext_IASetPrimitiveTopology(x, s->tp);
    ID3D11DeviceContext_VSSetShader(x, s->vs, NULL, 0);
    ID3D11DeviceContext_HSSetShader(x, s->hs, NULL, 0);
    ID3D11DeviceContext_DSSetShader(x, s->ds, NULL, 0);
    ID3D11DeviceContext_GSSetShader(x, s->gs, NULL, 0);
    ID3D11DeviceContext_PSSetShader(x, s->ps, NULL, 0);
    ID3D11DeviceContext_VSSetConstantBuffers(x, 0, 1, s->vc);
    ID3D11DeviceContext_PSSetConstantBuffers(x, 0, 2, s->pc);
    ID3D11DeviceContext_VSSetShaderResources(x, 0, 9, s->vv);
    ID3D11DeviceContext_PSSetShaderResources(x, 0, 13, s->sv);
    ID3D11DeviceContext_PSSetSamplers(x, 0, 2, s->sa);
    ID3D11DeviceContext_RSSetState(x, s->rs);
    ID3D11DeviceContext_RSSetViewports(x, s->nvp, s->vp);
    ID3D11DeviceContext_RSSetScissorRects(x, s->nsc, s->sc);
    ID3D11DeviceContext_SetPredication(x, s->pr, s->pv);
    IUnknown* u[] = {(IUnknown*)s->pr, (IUnknown*)s->il, (IUnknown*)s->vb[0], (IUnknown*)s->vb[1], (IUnknown*)s->ib,
        (IUnknown*)s->vs, (IUnknown*)s->hs, (IUnknown*)s->ds, (IUnknown*)s->gs, (IUnknown*)s->ps, (IUnknown*)s->vc[0],
        (IUnknown*)s->pc[0], (IUnknown*)s->pc[1], (IUnknown*)s->sa[0], (IUnknown*)s->sa[1], (IUnknown*)s->rs,
        (IUnknown*)s->dv, (IUnknown*)s->bs, (IUnknown*)s->dss};
    for (int i = 0; i < sizeof u / sizeof *u; i++)
        RY_REL(u[i]);
    for (int i = 0; i < 9; i++)
        RY_REL(s->vv[i]);
    for (int i = 0; i < 13; i++)
        RY_REL(s->sv[i]);
    for (int i = 0; i < 8; i++)
        RY_REL(s->rt[i]);
}

static HRESULT ry_up(ID3D11DeviceContext* x, ID3D11Buffer* b, const void* p, size_t n) {
    D3D11_MAPPED_SUBRESOURCE m;
    HRESULT hr = ID3D11DeviceContext_Map(x, (ID3D11Resource*)b, 0, D3D11_MAP_WRITE_DISCARD, 0, &m);
    if (SUCCEEDED(hr)) {
        memcpy(m.pData, p, n);
        ID3D11DeviceContext_Unmap(x, (ID3D11Resource*)b, 0);
    }
    return hr;
}

static void ry_consts(RyCB* c, const D3D11_VIEWPORT* vp) {
    memset(c, 0, sizeof *c);
    const RyLevel* L = &ry.lv;
    const RyCam* m = &ry.cam;
    float Pi[9], Pt[3], Vi[9], Vt[3], U[9], Ut[3], r[3];
    ry_inv(m->P, m->PT, Pi, Pt);
    ry_inv(m->V, m->VT, Vi, Vt);
    ry_mul(Vi, Vt, Pi, Pt, U, Ut);
    memcpy(c->u0, U, 12);
    memcpy(c->u1, U + 3, 12);
    memcpy(c->u2, U + 6, 12);
    c->u0[3] = Ut[0];
    c->u1[3] = Ut[1];
    c->u2[3] = Ut[2];
    c->sc[0] = m->cx;
    c->sc[1] = m->cy;
    c->sc[2] = 1 / m->sx;
    c->sc[3] = 1 / m->sy;
    for (int j = 0; j < 3; j++)
        r[j] = m->P[6] * m->V[j] + m->P[7] * m->V[3 + j] + m->P[8] * m->V[6 + j];
    ry.zpw = ry_len(r) * fabsf(m->k);
    c->md[0] = (float)m->persp;
    c->md[1] = 1 / m->k;
    c->md[2] = ry.zpw;
    c->md[3] = ry.srck;
    c->pr[0] = m->hw;
    c->pr[1] = m->hh;
    c->pr[2] = m->k;
    c->pr[3] = 0;
    for (int k = 0; k < 3; k++) {
        c->m0[k] = L->M[k];
        c->m1[k] = L->M[3 + k];
        c->m2[k] = L->M[6 + k];
        c->Am[k] = m->amb[k];
        c->Dr[k] = m->dir[k];
        c->Dd[k] = m->dd[k];
    }
    c->Am[3] = m->gloss;
    c->m0[3] = L->T[0];
    c->m1[3] = L->T[1];
    c->m2[3] = L->T[2];
    c->prm[0] = L->S;
    c->prm[1] = L->za;
    c->prm[2] = L->zb;
    c->prm[3] = (float)L->orto;
    c->lsh[0] = (float)L->csx;
    c->lsh[1] = (float)L->csy;
    c->dim[0] = L->w;
    c->dim[1] = L->h;
    c->dim[2] = L->nl;
    c->dim[3] = L->nl + ry.nd;
    c->gs[0] = (float)ry.gw;
    c->gs[1] = (float)ry.gh;
    c->gs[2] = ry.gw / (2 * m->hw);
    c->vp[0] = vp->TopLeftX;
    c->vp[1] = vp->TopLeftY;
    c->vp[2] = vp->Width;
    c->vp[3] = vp->Height;
    c->go[0] = (vp->TopLeftX - floorf(vp->TopLeftX)) * ry.gw / vp->Width;
    c->go[1] = (vp->TopLeftY - floorf(vp->TopLeftY)) * ry.gh / vp->Height;
    for (int l = 0; l < L->nl; l++) {
        const RyLamp* p = &L->L[l];
        memcpy(c->Lp[l], p->p, 16);
        memcpy(c->Lc[l], p->c, 16);
        memcpy(c->Ld[l], p->d, 12);
        c->Ld[l][3] = p->d[0] || p->d[1] || p->d[2] ? p->c0 : 0;
        c->Lx[l][0] = p->c1;
        c->Lx[l][1] = p->m * (L->fk ? L->fk[l] : 1);
        c->Lx[l][2] = RY_MOC * (p->cien > 0 ? p->cien : 1);
        memcpy(c->Lw[l], p->sc, 12);
    }
    for (int i = 0; i < ry.nd; i++) {
        int l = L->nl + i;
        memcpy(c->Lp[l], ry.D[i].p, 16);
        memcpy(c->Lc[l], ry.D[i].c, 16);
        c->Lx[l][2] = RY_MOC;
        c->Lw[l][3] = ry.D[i].gloss;
        c->Lx[l][3] = ry.D[i].plain ? 2.f : ry.D[i].fire ? 1.25f : 1.f;
    }
}

static void ry_view(ID3D11DeviceContext* x, float a, float b, float w, float h) {
    D3D11_VIEWPORT v = {a, b, w, h, 0, 1};
    ID3D11DeviceContext_RSSetViewports(x, 1, &v);
}

#define RY_MARK(n)                                                                                                     \
    if (ry.mark)                                                                                                       \
    ry.mark(n)

static HRESULT ry_passes(ID3D11DeviceContext* x, const D3D11_VIEWPORT* vp) {
    HRESULT hr;
    float zero[4] = {0}, far1[4] = {2, 2, 2, 2};
    UINT st[2] = {SK_STRIDE, 8}, of[2] = {0, 0};
    ID3D11ShaderResourceView *nul[13] = {0}, *vs[9] = {ry.sbd, sk.osrv, 0, 0, 0, 0, 0, 0, ry.sbt};
    ID3D11Buffer* vb[2] = {sk.out, ry.ism};
    ID3D11DeviceContext_HSSetShader(x, NULL, NULL, 0);
    ID3D11DeviceContext_DSSetShader(x, NULL, NULL, 0);
    ID3D11DeviceContext_GSSetShader(x, NULL, NULL, 0);
    ID3D11DeviceContext_IASetPrimitiveTopology(x, D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
    ID3D11DeviceContext_VSSetConstantBuffers(x, 0, 1, &ry.cb);
    ID3D11DeviceContext_PSSetConstantBuffers(x, 0, 1, &ry.cb);
    ID3D11DeviceContext_OMSetBlendState(x, ry.bnone, zero, ~0u);
    ID3D11DeviceContext_PSSetShaderResources(x, 0, 13, nul);
    ID3D11DeviceContext_RSSetState(x, ry.rsm);

    static UINT im[RY_TILES * 32][2];

    static struct {
        int d, n, i, t;
    } dl[RY_TILES * 32];

    int n = 0, ni = 0;
    for (int t = 0; t < ry.nt; t++)
        for (int i = 0; i < ry.nd_; i++)
            if ((int)ry.d[i].grp == ry.tg[t] && ni < RY_TILES * 32) {
                im[ni][0] = i;
                im[ni][1] = t;
                dl[n].d = i;
                dl[n].t = t;
                dl[n++].i = ni++;
            }
    if (ni && FAILED(hr = ry_up(x, ry.ism, im, ni * 8)))
        return hr;
    ID3D11DeviceContext_ClearDepthStencilView(x, ry.datlas, D3D11_CLEAR_DEPTH, 1, 0);
    ID3D11DeviceContext_OMSetRenderTargets(x, 0, NULL, ry.datlas);
    ID3D11DeviceContext_OMSetDepthStencilState(x, ry.dless, 0);
    ID3D11DeviceContext_IASetInputLayout(x, ry.ilS);
    ID3D11DeviceContext_IASetVertexBuffers(x, 0, 2, vb, st, of);
    ID3D11DeviceContext_VSSetShader(x, ry.vsSm, NULL, 0);
    ID3D11DeviceContext_PSSetShader(x, NULL, NULL, 0);
    ID3D11DeviceContext_VSSetShaderResources(x, 0, 9, vs);
    ry.smdraws = n;
    ry.smtri = 0;
    for (int k = 0, t = -1; k < n; k++) {
        if (dl[k].t != t) {
            t = dl[k].t;
            ry_view(x, ry.t[t].o[0], ry.t[t].o[1], ry.t[t].n, ry.t[t].n);
        }
        const SkJob* j = &ry.job[dl[k].d];
        ID3D11DeviceContext_IASetIndexBuffer(x, j->m->sib, DXGI_FORMAT_R16_UINT, 0);
        ID3D11DeviceContext_DrawIndexedInstanced(x, j->m->nf * 3, 1, 0, j->out / SK_STRIDE, dl[k].i);
        ry.smtri += j->m->nf;
    }
    RY_MARK(1);
    ID3D11RenderTargetView* g[2] = {ry.rgn, ry.rgz};
    ID3D11DeviceContext_ClearRenderTargetView(x, ry.rgz, far1);
    ID3D11DeviceContext_ClearDepthStencilView(x, ry.dg, D3D11_CLEAR_DEPTH, 1, 0);
    ID3D11DeviceContext_OMSetRenderTargets(x, 2, g, ry.dg);
    vb[1] = ry.ids;
    st[1] = 4;
    ID3D11DeviceContext_IASetInputLayout(x, ry.ilG);
    ID3D11DeviceContext_IASetVertexBuffers(x, 0, 2, vb, st, of);
    ID3D11DeviceContext_VSSetShader(x, ry.vsG, NULL, 0);
    ID3D11DeviceContext_PSSetShader(x, ry.psG, NULL, 0);
    ID3D11DeviceContext_RSSetState(x, ry.rcull);
    ry_view(x, vp->TopLeftX - floorf(vp->TopLeftX), vp->TopLeftY - floorf(vp->TopLeftY), (float)ry.gw, (float)ry.gh);
    for (int i = 0; i < ry.nd_; i++) {
        if (ry.d[i].flags & RY_CAST)
            continue;
        const SkJob* j = &ry.job[i];
        ID3D11DeviceContext_IASetIndexBuffer(x, j->m->sib, DXGI_FORMAT_R16_UINT, 0);
        ID3D11DeviceContext_DrawIndexedInstanced(x, j->m->nf * 3, 1, 0, j->out / SK_STRIDE, i);
    }
    RY_MARK(2);
    ID3D11RenderTargetView* v[1 + RY_STAT / 4] = {ry.rvz};
    for (int i = 0; i < RY_STAT / 4; i++)
        v[1 + i] = ry.rvv[i];
    ID3D11DeviceContext_ClearRenderTargetView(x, ry.rvz, far1);
    ID3D11DeviceContext_OMSetRenderTargets(x, 1 + RY_STAT / 4, v, NULL);
    ID3D11DeviceContext_OMSetDepthStencilState(x, ry.doff, 0);
    ID3D11DeviceContext_RSSetState(x, ry.rsm);
    ID3D11ShaderResourceView* p[13] = {
        NULL, NULL, ry.sdep, ry.sgn, ry.sgz, NULL, NULL, NULL, ry.sbt, ry.sbl, ry.satlas};
    ID3D11DeviceContext_PSSetShaderResources(x, 0, 13, p);
    ID3D11DeviceContext_PSSetSamplers(x, 1, 1, &ry.scmp);
    ID3D11DeviceContext_VSSetShader(x, ry.vsFull, NULL, 0);
    ID3D11DeviceContext_PSSetShader(x, ry.psVis, NULL, 0);
    ry_view(x, 0, 0, RY_VW, RY_VH);
    ID3D11DeviceContext_Draw(x, 3, 0);
    RY_MARK(3);
    ID3D11RenderTargetView* e[2] = {ry.rel, ry.rgl};
    ID3D11DeviceContext_OMSetRenderTargets(x, 2, e, ry.dgr);
    ID3D11DeviceContext_ClearRenderTargetView(x, ry.rel, zero);
    ID3D11DeviceContext_ClearRenderTargetView(x, ry.rgl, zero);
    ID3D11DeviceContext_OMSetDepthStencilState(x, ry.dlight, 0);
    p[5] = ry.svz;
    p[6] = ry.svv;
    ID3D11DeviceContext_PSSetShaderResources(x, 0, 13, p);
    ID3D11DeviceContext_PSSetShader(x, ry.psLight, NULL, 0);
    ry_view(x, 0, 0, (float)ry.gw, (float)ry.gh);
    ID3D11DeviceContext_Draw(x, 3, 0);
    RY_MARK(4);
    return S_OK;
}

// Everything that does not touch the game's targets. vp: the viewport ry_draw will get.
static HRESULT ry_prepare(ID3D11DeviceContext* x, const D3D11_VIEWPORT* vp) {
    if (!ry.on || ry.ready)
        return E_FAIL;
    if (!ry.nd_)
        return S_FALSE;
    HRESULT hr;
    if (FAILED(hr = ry_size((int)(vp->Width + .5f), (int)(vp->Height + .5f))))
        return hr;
    ry_tiles();
    static RyCB c;
    ry_consts(&c, vp);
    if (FAILED(hr = ry_up(x, ry.cb, &c, sizeof c)) || FAILED(hr = ry_up(x, ry.bd, ry.d, ry.nd_ * sizeof(RyD))) ||
        FAILED(hr = ry_up(x, ry.bt, ry.t, ry.nt * sizeof(RyKafel))) ||
        FAILED(hr = ry_up(x, ry.bl, ry.tl, sizeof ry.tl)))
        return hr;
    sk_flush(x);
    RY_MARK(0);
    static RyState s;
    ry_save(x, &s);
    hr = ry_passes(x, vp);
    ry_restore(x, &s);
    if (SUCCEEDED(hr))
        ry.ready = 1;
    return hr;
}

// Shadow maps for the background light: compute stage t3..t5 and s0.
static void ry_bind_shadows(ID3D11DeviceContext* x) {
    ID3D11ShaderResourceView* s[3] = {ry.satlas, ry.sbt, ry.sbl};
    ID3D11DeviceContext_CSSetShaderResources(x, 3, 3, s);
    ID3D11DeviceContext_CSSetSamplers(x, 0, 1, &ry.scmp);
}

// Draws one mesh into the targets that are bound now, with the texture and sampler in slot 0, blend and depth states of the game.
static HRESULT ry_draw(ID3D11DeviceContext* x, int i, const D3D11_VIEWPORT* vp, float aref) {
    if (!ry.ready || i < 0 || i >= ry.nd_ || ry.d[i].flags & RY_CAST)
        return E_FAIL;
    float q[12] = {vp->TopLeftX, vp->TopLeftY, vp->Width, vp->Height, (float)ry.gw, (float)ry.gh, 1.5f * ry.zpw, aref};
    HRESULT hr = ry_up(x, ry.cq, q, sizeof q);
    if (FAILED(hr))
        return hr;
    const SkJob* j = &ry.job[i];
    UINT st[2] = {12, 4}, of[2] = {0, 0};
    ID3D11Buffer *vb[2] = {j->m->vb, ry.ids}, *cb[2] = {ry.cb, ry.cq};
    ID3D11ShaderResourceView *vs[2] = {ry.sbd, sk.osrv}, *ps[3] = {ry.sgl, ry.sel, ry.sgz};
    ID3D11DeviceContext_IASetInputLayout(x, ry.il);
    ID3D11DeviceContext_IASetVertexBuffers(x, 0, 2, vb, st, of);
    ID3D11DeviceContext_IASetIndexBuffer(x, j->m->ib, DXGI_FORMAT_R16_UINT, 0);
    ID3D11DeviceContext_IASetPrimitiveTopology(x, D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
    ID3D11DeviceContext_VSSetShader(x, ry.vs, NULL, 0);
    ID3D11DeviceContext_PSSetShader(x, ry.ps, NULL, 0);
    ID3D11DeviceContext_VSSetConstantBuffers(x, 0, 1, cb);
    ID3D11DeviceContext_PSSetConstantBuffers(x, 0, 2, cb);
    ID3D11DeviceContext_VSSetShaderResources(x, 0, 2, vs);
    ID3D11DeviceContext_PSSetShaderResources(x, 10, 3, ps);
    ID3D11DeviceContext_RSSetState(x, ry.rcull);
    ID3D11DeviceContext_DrawIndexedInstanced(x, j->m->nf * 3, 1, 0, 0, i);
    return S_OK;
}
