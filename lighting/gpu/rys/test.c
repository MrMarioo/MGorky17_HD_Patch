// test.exe scene.txt out_prefix : renders one scene three ways (game now, stage B, full meshes) and checks the shadows against ray tracing.
#define COBJMACROS
#define _CRT_SECURE_NO_WARNINGS
#include <windows.h>
#include <stdio.h>
#include <stdarg.h>
#include <math.h>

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
#include "baza/rt_csc.h"
#include <d3dcompiler.h>
#include <d3d11sdklayers.h>
#pragma comment(lib, "d3dcompiler.lib")
#pragma comment(lib, "gdiplus.lib")
#pragma comment(lib, "user32.lib")
#include "../postac/character.h"
#define ry_log(...) (printf(__VA_ARGS__), printf("\n"))
#define sk_log ry_log
#include "draw.h"
#include "scene.h"
#include "load.h"
#define CK(x)                                                                                                          \
    do {                                                                                                               \
        HRESULT h_ = (x);                                                                                              \
        if (FAILED(h_)) {                                                                                              \
            printf("BLAD linia %d: 0x%08lX\n", __LINE__, h_);                                                          \
            exit(3);                                                                                                   \
        }                                                                                                              \
    } while (0)

#include "picture.h"

static ID3D11ShaderResourceView* tex(const BYTE* p, int w, int h) {
    D3D11_TEXTURE2D_DESC d = {w, h, 0, 1, DXGI_FORMAT_B8G8R8A8_UNORM, {1, 0}, 0,
        D3D11_BIND_SHADER_RESOURCE | D3D11_BIND_RENDER_TARGET, 0, D3D11_RESOURCE_MISC_GENERATE_MIPS};
    ID3D11Texture2D* t;
    ID3D11ShaderResourceView* v;
    CK(ID3D11Device_CreateTexture2D(rt.dev, &d, NULL, &t));
    CK(ID3D11Device_CreateShaderResourceView(rt.dev, (ID3D11Resource*)t, NULL, &v));
    ID3D11DeviceContext_UpdateSubresource(rt.ctx, (ID3D11Resource*)t, 0, NULL, p, w * 4, 0);
    ID3D11DeviceContext_GenerateMips(rt.ctx, v);
    ID3D11Texture2D_Release(t);
    return v;
}

typedef struct {
    BYTE* v;
    WORD* ix;
    int n, ni, tex, act, flat;
    float za, zb;
} Call;

static Call call[256];
static int ncall, cur_act, g_tex, grab;
static ID3D11ShaderResourceView* stx[16];
static char stn[16][64];
static int ntx;

static struct {
    float top[9], topt[3];
    int flat, a0, a1;
    const void* model;
    int act, nb;
    float* bones;
} mo[64];

static int nmo;

static void __cdecl c_draw(void) {
    if (!grab || ncall >= 256)
        return;
    Call* c = &call[ncall++];
    c->n = G(0x54B0D4, int);
    c->ni = G(0x5B2B7C, int);
    c->v = malloc(c->n * 40 + 4);
    memcpy(c->v, G(0x54B0D0, void*), c->n * 40);
    c->ix = malloc(c->ni * 2 + 2);
    memcpy(c->ix, G(0x40E89F, void*), c->ni * 2);
    c->tex = g_tex;
    c->act = cur_act;
    float *s = (float*)0x602120, *V = (float*)0x620A28, *P = (float*)0x5B2A60, g[3], o[3];
    for (int i = 0; i < 3; i++)
        g[i] = V[i * 3] * s[0] + V[i * 3 + 1] * s[1] + V[i * 3 + 2] * s[2] + G(0x620A18 + i * 4, float);
    rt_proj(s, o);
    c->za = -1200;
    c->zb = o[2] + 1200 * G(0x508348, float) * (P[6] * g[0] + P[7] * g[1] + P[8] * g[2] + G(0x5B2A58, float));
}

static void __cdecl c_tex(int t, int st) {
    g_tex = t;
}

static void __cdecl c_spec(int v) {
    G(0x54B07C, int) = v;
}

static int __cdecl c_gspec(void) {
    return G(0x54B07C, int);
}

static ID3D11ShaderResourceView* hd;
static float hdk[2];

static int texid(const char* n) {
    for (int i = 0; i < ntx; i++)
        if (!strcmp(stn[i], n))
            return i;
    char p[300];
    int w, h;
    _snprintf(p, 300, "../../../textures/new/%s.png", n);
    BYTE* b = img(p, &w, &h);
    stx[ntx] = tex(b, w, h);
    free(b);
    strcpy(stn[ntx], n);
    return ntx++;
}

static ID3D11Texture2D *tg, *rs, *stg, *dtx;
static ID3D11RenderTargetView* rtv;
static ID3D11DepthStencilView* dsv;
static ID3D11VertexShader *gvs, *bvs;
static ID3D11PixelShader *gps, *bps;
static ID3D11InputLayout* gil;
static ID3D11Buffer *gvb, *gib, *gcb;
static ID3D11DepthStencilState* gds;
static ID3D11RasterizerState* grs;
static ID3D11SamplerState* smp;
static ID3D11ShaderResourceView* slit;

static ID3DBlob* sh(const char* e, const char* t) {
    ID3DBlob *b = NULL, *m = NULL;
    if (FAILED(D3DCompileFromFile(L"preview.hlsl", NULL, NULL, e, t, 0, 0, &b, &m))) {
        puts((char*)ID3D10Blob_GetBufferPointer(m));
        exit(4);
    }
    return b;
}

static void target(void) {
    ID3D11Device* d = rt.dev;
    D3D11_TEXTURE2D_DESC t = {W3, H3, 1, 1, DXGI_FORMAT_R8G8B8A8_TYPELESS, {4, 0}, 0, D3D11_BIND_RENDER_TARGET};
    CK(ID3D11Device_CreateTexture2D(d, &t, NULL, &tg));
    D3D11_RENDER_TARGET_VIEW_DESC rv = {DXGI_FORMAT_R8G8B8A8_UNORM, D3D11_RTV_DIMENSION_TEXTURE2DMS};
    CK(ID3D11Device_CreateRenderTargetView(d, (ID3D11Resource*)tg, &rv, &rtv));
    t.Format = DXGI_FORMAT_D16_UNORM;
    t.BindFlags = D3D11_BIND_DEPTH_STENCIL;
    CK(ID3D11Device_CreateTexture2D(d, &t, NULL, &dtx));
    CK(ID3D11Device_CreateDepthStencilView(d, (ID3D11Resource*)dtx, NULL, &dsv));
    t.Format = DXGI_FORMAT_R8G8B8A8_UNORM;
    t.SampleDesc.Count = 1;
    t.BindFlags = 0;
    CK(ID3D11Device_CreateTexture2D(d, &t, NULL, &rs));
    t.Usage = D3D11_USAGE_STAGING;
    t.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
    CK(ID3D11Device_CreateTexture2D(d, &t, NULL, &stg));
    ID3DBlob* b = sh("vs", "vs_5_0");
    CK(ID3D11Device_CreateVertexShader(d, ID3D10Blob_GetBufferPointer(b), ID3D10Blob_GetBufferSize(b), NULL, &gvs));
    D3D11_INPUT_ELEMENT_DESC e[4] = {{"POSITION", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 0},
        {"COLOR", 0, DXGI_FORMAT_B8G8R8A8_UNORM, 0, 16}, {"COLOR", 1, DXGI_FORMAT_B8G8R8A8_UNORM, 0, 20},
        {"UV", 0, DXGI_FORMAT_R32G32_FLOAT, 0, 24}};
    CK(ID3D11Device_CreateInputLayout(d, e, 4, ID3D10Blob_GetBufferPointer(b), ID3D10Blob_GetBufferSize(b), &gil));
    b = sh("vsBg", "vs_5_0");
    CK(ID3D11Device_CreateVertexShader(d, ID3D10Blob_GetBufferPointer(b), ID3D10Blob_GetBufferSize(b), NULL, &bvs));
    b = sh("ps", "ps_5_0");
    CK(ID3D11Device_CreatePixelShader(d, ID3D10Blob_GetBufferPointer(b), ID3D10Blob_GetBufferSize(b), NULL, &gps));
    b = sh("psBg", "ps_5_0");
    CK(ID3D11Device_CreatePixelShader(d, ID3D10Blob_GetBufferPointer(b), ID3D10Blob_GetBufferSize(b), NULL, &bps));
    D3D11_BUFFER_DESC q = {65536 * 40, D3D11_USAGE_DYNAMIC, D3D11_BIND_VERTEX_BUFFER, D3D11_CPU_ACCESS_WRITE};
    CK(ID3D11Device_CreateBuffer(d, &q, NULL, &gvb));
    q.ByteWidth = 400000;
    q.BindFlags = D3D11_BIND_INDEX_BUFFER;
    CK(ID3D11Device_CreateBuffer(d, &q, NULL, &gib));
    q.ByteWidth = 48;
    q.BindFlags = D3D11_BIND_CONSTANT_BUFFER;
    CK(ID3D11Device_CreateBuffer(d, &q, NULL, &gcb));
    D3D11_DEPTH_STENCIL_DESC z = {TRUE, D3D11_DEPTH_WRITE_MASK_ALL, D3D11_COMPARISON_LESS_EQUAL};
    CK(ID3D11Device_CreateDepthStencilState(d, &z, &gds));
    D3D11_RASTERIZER_DESC r = {D3D11_FILL_SOLID, D3D11_CULL_NONE, FALSE, 0, 0, 0, TRUE, FALSE, TRUE};
    CK(ID3D11Device_CreateRasterizerState(d, &r, &grs));
    D3D11_SAMPLER_DESC s = {D3D11_FILTER_MIN_MAG_MIP_LINEAR, D3D11_TEXTURE_ADDRESS_WRAP, D3D11_TEXTURE_ADDRESS_WRAP,
        D3D11_TEXTURE_ADDRESS_WRAP, 0, 8, 0, {0}, 0, 1000};
    CK(ID3D11Device_CreateSamplerState(d, &s, &smp));
    CK(ID3D11Device_CreateComputeShader(d, g_rt_csc, sizeof g_rt_csc, NULL, &rt_csc));
    D3D11_TEXTURE2D_DESC l = {640, 480, 1, 1, DXGI_FORMAT_R32G32B32A32_UINT, {1, 0}, 0, D3D11_BIND_SHADER_RESOURCE};
    ID3D11Texture2D* lt;
    CK(ID3D11Device_CreateTexture2D(d, &l, NULL, &lt));
    CK(ID3D11Device_CreateShaderResourceView(d, (ID3D11Resource*)lt, NULL, &slit));
}

static const D3D11_VIEWPORT* view(void) {
    static D3D11_VIEWPORT v;
    v.TopLeftX = v.TopLeftY = .5f;
    v.Width = (float)W3;
    v.Height = (float)H3;
    v.MaxDepth = 1;
    return &v;
}

static void consts(float grey) {
    D3D11_MAPPED_SUBRESOURCE m;
    float c[12] = {(float)sx, (float)sy, zoom, W3 / 640.f, rt.za, rt.zb, rt.orto ? 0.f : 1.f, grey, hdk[0], hdk[1]};
    CK(ID3D11DeviceContext_Map(rt.ctx, (ID3D11Resource*)gcb, 0, D3D11_MAP_WRITE_DISCARD, 0, &m));
    memcpy(m.pData, c, 48);
    ID3D11DeviceContext_Unmap(rt.ctx, (ID3D11Resource*)gcb, 0);
}

static void common(void) {
    ID3D11DeviceContext* x = rt.ctx;
    ID3D11DeviceContext_RSSetViewports(x, 1, view());
    ID3D11DeviceContext_RSSetState(x, grs);
    ID3D11DeviceContext_OMSetRenderTargets(x, 1, &rtv, dsv);
    ID3D11DeviceContext_OMSetDepthStencilState(x, gds, 0);
    ID3D11DeviceContext_OMSetBlendState(x, NULL, NULL, ~0u);
    ID3D11DeviceContext_VSSetConstantBuffers(x, 0, 1, &gcb);
    ID3D11DeviceContext_PSSetConstantBuffers(x, 0, 1, &gcb);
    ID3D11DeviceContext_PSSetSamplers(x, 0, 1, &smp);
    ID3D11DeviceContext_IASetPrimitiveTopology(x, D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
}

static void background(void) {
    ID3D11DeviceContext* x = rt.ctx;
    rt.nc = 0;
    for (int i = 0; i < na; i++)
        memcpy(rt.C[rt.nc++], act[i].sph, 16);
    rt.frame = 0;
    rt_light(bg565, 1280, sx, sy);
    ID3D11Resource* r;
    ID3D11ShaderResourceView_GetResource(slit, &r);
    ID3D11DeviceContext_CopyResource(x, r, (ID3D11Resource*)rt.out);
    ID3D11Resource_Release(r);
    ID3D11ShaderResourceView* z6[6] = {0};
    ID3D11DeviceContext_CSSetShaderResources(x, 0, 6, z6);
    ID3D11UnorderedAccessView* zu[4] = {0};
    ID3D11DeviceContext_CSSetUnorderedAccessViews(x, 0, 4, zu, NULL);
    common();
    consts(0);
    ID3D11DeviceContext_ClearDepthStencilView(x, dsv, D3D11_CLEAR_DEPTH, 1, 0);
    ID3D11ShaderResourceView* s[4] = {NULL, slit, rt.sdep, hd};
    ID3D11DeviceContext_PSSetShaderResources(x, 0, 4, s);
    ID3D11DeviceContext_IASetInputLayout(x, NULL);
    ID3D11DeviceContext_VSSetShader(x, bvs, NULL, 0);
    ID3D11DeviceContext_PSSetShader(x, bps, NULL, 0);
    ID3D11DeviceContext_Draw(x, 3, 0);
}

static void tl(const Call* c, float grey) {
    ID3D11DeviceContext* x = rt.ctx;
    D3D11_MAPPED_SUBRESOURCE m;
    UINT st = 40, of = 0;
    common();
    consts(grey);
    CK(ID3D11DeviceContext_Map(x, (ID3D11Resource*)gvb, 0, D3D11_MAP_WRITE_DISCARD, 0, &m));
    memcpy(m.pData, c->v, c->n * 40);
    ID3D11DeviceContext_Unmap(x, (ID3D11Resource*)gvb, 0);
    CK(ID3D11DeviceContext_Map(x, (ID3D11Resource*)gib, 0, D3D11_MAP_WRITE_DISCARD, 0, &m));
    memcpy(m.pData, c->ix, c->ni * 2);
    ID3D11DeviceContext_Unmap(x, (ID3D11Resource*)gib, 0);
    ID3D11DeviceContext_IASetInputLayout(x, gil);
    ID3D11DeviceContext_IASetVertexBuffers(x, 0, 1, &gvb, &st, &of);
    ID3D11DeviceContext_IASetIndexBuffer(x, gib, DXGI_FORMAT_R16_UINT, 0);
    ID3D11DeviceContext_VSSetShader(x, gvs, NULL, 0);
    ID3D11DeviceContext_PSSetShader(x, gps, NULL, 0);
    ID3D11DeviceContext_PSSetShaderResources(x, 0, 1, &stx[c->tex]);
    ID3D11DeviceContext_DrawIndexed(x, c->ni, 0, 0);
}

static BYTE* shot(const char* name) {
    ID3D11DeviceContext* x = rt.ctx;
    D3D11_MAPPED_SUBRESOURCE m;
    ID3D11DeviceContext_ResolveSubresource(
        x, (ID3D11Resource*)rs, 0, (ID3D11Resource*)tg, 0, DXGI_FORMAT_R8G8B8A8_UNORM);
    ID3D11DeviceContext_CopyResource(x, (ID3D11Resource*)stg, (ID3D11Resource*)rs);
    CK(ID3D11DeviceContext_Map(x, (ID3D11Resource*)stg, 0, D3D11_MAP_READ, 0, &m));
    BYTE* p = malloc(W3 * H3 * 4);
    for (int y = 0; y < H3; y++)
        for (int i = 0; i < W3; i++) {
            BYTE *o = p + (y * W3 + i) * 4, *s = (BYTE*)m.pData + y * m.RowPitch + i * 4;
            o[0] = s[2];
            o[1] = s[1];
            o[2] = s[0];
            o[3] = 255;
        }
    ID3D11DeviceContext_Unmap(x, (ID3D11Resource*)stg, 0);
    if (name)
        png(name, p, W3, H3);
    return p;
}

// 0x44D200 as the draw module sees it: note the matrix and the pose of every model instead of drawing it.
static BYTE o_model[16];

static void __stdcall m_seen(BYTE* mod, DWORD* pose, int idx, int flat, int a0, int a1) {
    if (!grab || nmo >= 64)
        return;
    float R[9], T[3];
    ((void(__fastcall*)(void*, void*, float*, float*))0x44BF50)(mod, 0, R, T);
    ((void(__cdecl*)(float*, float*, int))0x4427F0)(R, T, 0);
    memcpy(mo[nmo].top, (void*)0x5B2B40, 36);
    memcpy(mo[nmo].topt, (void*)0x5B2B30, 12);
    ((void(__cdecl*)(void))0x442B80)();
    mo[nmo].flat = flat;
    mo[nmo].a0 = a0;
    mo[nmo].a1 = min(a1, G(mod + 0x20, int) - 1);
    mo[nmo].model = mod;
    mo[nmo].act = cur_act;
    mo[nmo].nb = 0;
    mo[nmo].bones = NULL;
    if (pose) {
        Model* M = act[cur_act].M;
        mo[nmo].nb = M->nb;
        mo[nmo].bones = malloc(M->nb * 48);
        memcpy(mo[nmo].bones, (void*)pose[1], M->nb * 48);
    }
    nmo++;
}

// Records the model and skips the original 0x44D200 (thiscall, five arguments).
static int __fastcall h_only(BYTE* mod, void* edx, DWORD* pose, int idx, int flat, int a0, int a1) {
    m_seen(mod, pose, idx, flat, a0, a1);
    return 1;
}

static double now(void) {
    static LARGE_INTEGER f;
    LARGE_INTEGER t;
    if (!f.QuadPart)
        QueryPerformanceFrequency(&f);
    QueryPerformanceCounter(&t);
    return t.QuadPart * 1000.0 / f.QuadPart;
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
    float* d = (float*)0x602188;
    float l = sqrtf(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
    for (int i = 0; i < 3; i++)
        c->dd[i] = d[i] / l;
}

static int ry_dyn(RyDyn* o) {
    int n = 0;
    for (int i = 0; i < nd; i++, n++) {
        memset(&o[n], 0, sizeof *o);
        memcpy(o[n].p, dyn[i].P, 12);
        o[n].r = dyn[i].R;
        for (int k = 0; k < 3; k++)
            o[n].c[k] = dyn[i].C[k] * 3.5f * dyn[i].K * dyn[i].M;
        o[n].src = 3;
        o[n].fire = i > 0;
    }
    for (int i = 0; i < first && n < 12; i++, n++) {
        float* t = (float*)((BYTE*)0x612A00 + i * 0x30);
        memset(&o[n], 0, sizeof *o);
        memcpy(o[n].p, t + 8, 12);
        o[n].r = t[11];
        memcpy(o[n].c, t + 3, 12);
        o[n].plain = 1;
    }
    return n;
}

static int collect(int* id, int* tx) {
    int n = 0;
    for (int i = 0; i < nmo; i++) {
        const BYTE* arr = G((BYTE*)mo[i].model + 0x24, BYTE*);
        for (int k = mo[i].a0; k <= mo[i].a1; k++) {
            tx[n] = G(arr + k * 0x88 + 0x6C, int);
            id[n] = ry_add(arr + k * 0x88, mo[i].bones, mo[i].nb, mo[i].top, mo[i].topt, mo[i].act,
                mo[i].act == przez_gre ? RY_CAST : 0);
            if (id[n] < 0)
                printf("odrzucona siatka %d modelu %d\n", k, i);
            n++;
        }
    }
    return n;
}

#include "rays.h"

static int dcmp(const void* a, const void* b) {
    double x = *(double*)a, y = *(double*)b;
    return x < y ? -1 : x > y;
}

// GPU time of the background light: shadows from the camera-facing triangles (with their maps) against lookups in the module's atlas.
static void czas_tla(const Call* c, int n) {
    ID3D11DeviceContext* x = rt.ctx;
    ID3D11Query* q[3];
    D3D11_QUERY_DESC d = {D3D11_QUERY_TIMESTAMP};
    for (int i = 0; i < 3; i++) {
        if (i == 2)
            d.Query = D3D11_QUERY_TIMESTAMP_DISJOINT;
        CK(ID3D11Device_CreateQuery(rt.dev, &d, &q[i]));
    }
    for (int v = 0; v < 2; v++) {
        enum { N = 80 };

        double t[N];
        int k = 0;
        for (int f = 0; f < N; f++) {
            rt_cien = v ? ry_bind_shadows : NULL;
            if (!v)
                for (int i = 0; i < n; i++) {
                    rt.mz[0] = c[i].za;
                    rt.mz[1] = c[i].zb;
                    rt_mesh_add(c[i].v, 40, c[i].n, c[i].ix, c[i].ni, sx, sy);
                }
            ID3D11DeviceContext_Begin(x, (ID3D11Asynchronous*)q[2]);
            ID3D11DeviceContext_End(x, (ID3D11Asynchronous*)q[0]);
            rt_light(bg565, 1280, sx, sy);
            ID3D11DeviceContext_End(x, (ID3D11Asynchronous*)q[1]);
            ID3D11DeviceContext_End(x, (ID3D11Asynchronous*)q[2]);
            D3D11_QUERY_DATA_TIMESTAMP_DISJOINT j;
            UINT64 a, b;
            while (ID3D11DeviceContext_GetData(x, (ID3D11Asynchronous*)q[2], &j, sizeof j, 0) != S_OK)
                Sleep(0);
            while (ID3D11DeviceContext_GetData(x, (ID3D11Asynchronous*)q[0], &a, 8, 0) != S_OK)
                Sleep(0);
            while (ID3D11DeviceContext_GetData(x, (ID3D11Asynchronous*)q[1], &b, 8, 0) != S_OK)
                Sleep(0);
            if (!j.Disjoint)
                t[k++] = (b - a) * 1e3 / j.Frequency;
        }
        qsort(t, k, 8, dcmp);
        printf("swiatlo tla, %s: GPU min %.2f mediana %.2f ms\n", v ? "cienie z modulu" : "cienie jak dotad", t[0],
            t[k / 2]);
    }
    for (int i = 0; i < 3; i++)
        ID3D11Query_Release(q[i]);
}

int main(int ac, char** av) {
    if (ac < 2 || strcmp(av[1], "--child"))
        return g_child(ac, av);
    setvbuf(stdout, NULL, _IONBF, 0);
    SetUnhandledExceptionFilter(g_crash);
    if (ac < 4 || !g_load(EXE))
        return 2;
    g_jmp(0x40E6D0, c_draw);
    g_jmp(0x47E780, h_LitVert);
    g_jmp(0x40A1D0, c_tex);
    g_jmp(0x40A3F0, c_spec);
    g_jmp(0x40A430, c_gspec);
    memcpy(o_model, (void*)0x44D200, 16);
    char pre[300];
    strcpy(pre, av[3]);
    int az = 0;
    const Level* L = scena_czytaj(av[2], &az);
    if (!L)
        return 2;
    {
        int w, h;
        BYTE* b = img(L->bg, &w, &h);
        if (w != rt.w || h != rt.h)
            printf("tlo %dx%d, plansza %dx%d\n", w, h, rt.w, rt.h);
        for (int y = 0; y < 480; y++)
            for (int x = 0; x < 640; x++) {
                BYTE* q = b + (min(y + sy, h - 1) * w + min(x + sx, w - 1)) * 4;
                bg565[y * 640 + x] = (WORD)((q[2] >> 3) << 11 | (q[1] >> 2) << 5 | q[0] >> 3);
            }
        if (L == &LV_TRUCK) {
            long n;
            BYTE* g = slurp("../01__port_truck.g17h", &n);
            int* q = (int*)(g + 4);
            printf("tlo HD %d x %d\n", q[0], q[1]);
            hd = tex(g + 16, q[0], q[1]);
            free(g);
        } else
            hd = tex(b, w, h);
        hdk[0] = 1.f / rt.w;
        hdk[1] = 1.f / rt.h;
        free(b);
    }
    target();
    for (int k = 0; k < 3; k++) {
        G(0x602164 + k * 4, float) = g_amb[k] * .35f * rt.ot;
        G(0x60217C + k * 4, float) = g_dir[k] * rt.kd;
    }
    G(0x602188, float) = 1;
    G(0x60218C, float) = .5f;
    G(0x602190, float) = .7f;
    if (!G(0x526D5C, float))
        G(0x526D5C, float) = 1;
    {
        float* d = (float*)0x602188;
        ((void(__cdecl*)(void))0x47F4D0)();
        for (int k = 0; k < 3; k++) {
            G(0x602164 + k * 4, float) = g_amb[k] * .35f * rt.ot;
            G(0x60217C + k * 4, float) = g_dir[k] * rt.kd;
        }
        printf("kierunkowe %.2f %.2f %.2f\n", d[0], d[1], d[2]);
    }

    for (cur_act = 0; cur_act < na; cur_act++) {
        Actor* a = &act[cur_act];
        float sp[4];
        grab = 0;
        lights(NULL);
        int r0 = a_draw(a);
        memcpy(sp, a->sph, 16);
        lights(sp);
        grab = 1;
        printf("aktor %d widoczny %d kula %.0f %.0f %.0f r %.0f\n", cur_act, r0, sp[0], sp[1], sp[2], sp[3]);
        a_pose(a);
        a_base(a);
        m_seen(a->M->mo, a->M->nb ? a->pose : NULL, 0, 0, 0, 100000);
        if (a->W) {
            w_attach(a);
            g_jmp(0x44D200, h_only);
            ((void(__fastcall*)(void*, void*))0x4293F0)(a->fake, 0);
            memcpy((void*)0x44D200, o_model, 16);
        }
        a_draw(a);
    }
    for (int i = 0; i < ncall; i++) {
        float lo[2] = {1e9f, 1e9f}, hi[2] = {-1e9f, -1e9f};
        for (int q = 0; q < call[i].n; q++)
            for (int k = 0; k < 2; k++) {
                float z = ((float*)(call[i].v + q * 40))[k];
                lo[k] = min(lo[k], z);
                hi[k] = max(hi[k], z);
            }
        printf("siatka %d aktor %d: %d wierzch %d trojk ekran %.0f..%.0f %.0f..%.0f\n", i, call[i].act, call[i].n,
            call[i].ni / 3, lo[0], hi[0], lo[1], hi[1]);
    }
    {
        int n = 0, m = 0;
        double q = 0;
        for (int i = 0; i < ncall; i++)
            for (int k = 0; k < call[i].n; k++) {
                BYTE* p = call[i].v + k * 40 + 20;
                int v = max(p[0], max(p[1], p[2]));
                n++;
                m += v > 8;
                q += v;
            }
        printf("polysk gry: %.1f%% wierzcholkow powyzej 8/255, srednio %.2f/255\n", 100. * m / n, q / n);
    }
    printf("wywolan gry %d, modeli %d\n", ncall, nmo);

    char nm[300];
    BYTE *p1, *p2, *p3;
    Call* full;
    int nfull;
    for (int i = 0; i < ncall; i++) {
        rt.mz[0] = call[i].za;
        rt.mz[1] = call[i].zb;
        rt_mesh_add(call[i].v, 40, call[i].n, call[i].ix, call[i].ni, sx, sy);
    }
    background();
    for (int i = 0; i < ncall; i++)
        tl(&call[i], 0);
    _snprintf(nm, 300, "%s_1.png", pre);
    p1 = shot(nm);
    {
        static PmLevel lv;
        memset(&lv, 0, sizeof lv);
        memcpy(lv.M, rt.M, 36);
        memcpy(lv.T, rt.T, 12);
        lv.S = rt.S;
        lv.za = rt.za;
        lv.zb = rt.zb;
        lv.gz = rt.gz;
        lv.orto = rt.orto;
        lv.csx = rt.csx;
        lv.csy = rt.csy;
        lv.w = rt.w;
        lv.h = rt.h;
        lv.dep = rt.dep;
        lv.nl = rt.nl;
        for (int l = 0; l < rt.nl; l++) {
            RtLight* A = &rt.L[l];
            PmLamp* o = &lv.L[l];
            float mx = max(A->c[0], max(A->c[1], A->c[2]));
            memcpy(o->p, A->p, 12);
            o->r = A->r;
            for (int k = 0; k < 3; k++)
                o->c[k] = A->c[k] / mx;
            o->src = A->s;
            memcpy(o->d, A->d, 12);
            o->c0 = A->c0;
            o->c1 = A->c1;
            o->m = A->m;
            o->cien = A->cien;
        }
        CK(pm_init(rt.dev, rt.ctx, &lv));
        PmDyn pd[4];
        for (int i = 0; i < nd; i++) {
            memcpy(pd[i].p, dyn[i].P, 12);
            pd[i].r = dyn[i].R;
            for (int k = 0; k < 3; k++)
                pd[i].c[k] = dyn[i].C[k] * 3.5f * dyn[i].K * dyn[i].M;
            pd[i].src = 3;
        }
        // The vertex colours sent to stage B hold only ambient and directional light.
        full = malloc(sizeof call);
        int nf = nfull = ncall;
        memcpy(full, call, sizeof call);
        ncall = 0;
        int fl = G(0x61EA00, int);
        (void)fl;
        for (cur_act = 0; cur_act < na; cur_act++) {
            G(0x61EA00, int) = first;
            a_draw(&act[cur_act]);
        }
        for (int i = 0; i < nf; i++) {
            rt.mz[0] = full[i].za;
            rt.mz[1] = full[i].zb;
            rt_mesh_add(full[i].v, 40, full[i].n, full[i].ix, full[i].ni, sx, sy);
        }
        background();
        pm_begin(sx, sy, pd, nd);
        for (int i = 0; i < ncall; i++) {
            int B = pm_add(call[i].v, 40, call[i].n, call[i].ix, call[i].ni, 16, call[i].za, call[i].zb);
            if (!B)
                printf("etap B odrzucil %d: %d wierzch %d indeksow\n", i, call[i].n, call[i].ni);
            tl(&call[i], B / 255.f);
        }
        CK(pm_draw(rtv, NULL, view()));
        _snprintf(nm, 300, "%s_2.png", pre);
        p2 = shot(nm);
    }
    static RyLevel rl;
    memcpy(rl.M, rt.M, 36);
    memcpy(rl.T, rt.T, 12);
    rl.S = rt.S;
    rl.za = rt.za;
    rl.zb = rt.zb;
    rl.orto = rt.orto;
    rl.csx = rt.csx;
    rl.csy = rt.csy;
    rl.w = rt.w;
    rl.h = rt.h;
    rl.dep = rt.dep;
    rl.nl = rt.nl;
    for (int l = 0; l < rt.nl; l++) {
        RtLight* A = &rt.L[l];
        RyLamp* o = &rl.L[l];
        float mx = max(A->c[0], max(A->c[1], A->c[2]));
        memcpy(o->p, A->p, 12);
        o->r = A->r;
        for (int k = 0; k < 3; k++)
            o->c[k] = A->c[k] / mx;
        o->src = A->s;
        memcpy(o->d, A->d, 12);
        o->c0 = A->c0;
        o->c1 = A->c1;
        o->m = A->m;
        o->cien = A->cien;
    }
    CK(ry_init(rt.dev, &rl));
    RyCam cam;
    cam_game(&cam);
    RyDyn rd[RY_MAXL];
    int rn = ry_dyn(rd), id[128], tx[128];
    ry_begin(&cam, rd, rn);
    int n = collect(id, tx);
    CK(ry_prepare(rt.ctx, view()));
    printf("rysowan %d, kafli cienia %d, trojkatow w mapach %d\n", ry.nd_, ry.nt, ry.smtri);
    rt_cien = ry_bind_shadows;
    background();
    for (int i = 0; i < n; i++) {
        common();
        ID3D11DeviceContext_PSSetShaderResources(rt.ctx, 0, 1, &stx[tx[i]]);
        if (id[i] >= 0 && !(ry.d[id[i]].flags & RY_CAST))
            CK(ry_draw(rt.ctx, id[i], view(), 0));
    }
    if (przez_gre >= 0)
        for (int i = 0; i < nfull; i++)
            if (full[i].act == przez_gre)
                tl(&full[i], 0);
    _snprintf(nm, 300, "%s_3.png", pre);
    p3 = shot(nm);
    czas_tla(full, nfull);
    prawda(pre, az, p1, p3);
    return 0;
}
