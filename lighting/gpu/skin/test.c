// test.exe [-img out.bmp] [-w mult] [-n poses] model.msh anim.bfr [model.msh anim.bfr ...] : GPU skinning against the game's machine code
#define COBJMACROS
#define _CRT_SECURE_NO_WARNINGS
#define INITGUID
#include <windows.h>
#include <stdio.h>
#include <math.h>
#include <float.h>
#define sk_log(...) (printf(__VA_ARGS__), printf("\n"))
#include "skin.h"
#include "skin_sse.h"
#include "normals_now.h"
#include "../../../src/litvert.h"
#include "game.h"
#include "draw_vs.h"
#include "draw_ps.h"
#include "depth_vs.h"
#include "depth_ps.h"
#define EXE "D:\\Steam\\steamapps\\common\\Gorky 17\\gorky17.exe"
#define R(p)                                                                                                           \
    do {                                                                                                               \
        if (p)                                                                                                         \
            IUnknown_Release((IUnknown*)p);                                                                            \
        p = NULL;                                                                                                      \
    } while (0)

static ID3D11Device* dev;
static ID3D11DeviceContext* ctx;
static LARGE_INTEGER qf;

static double now(void) {
    LARGE_INTEGER t;
    QueryPerformanceCounter(&t);
    return t.QuadPart * 1000.0 / qf.QuadPart;
}

static int cmpd(const void* a, const void* b) {
    double x = *(double*)a - *(double*)b;
    return x < 0 ? -1 : x > 0;
}

typedef struct {
    double min, med;
} Stat;

static Stat stat(double* v, int n) {
    qsort(v, n, 8, cmpd);
    Stat s = {v[0], v[n / 2]};
    return s;
}

static BYTE* slurp(const char* p, long* n) {
    FILE* f = fopen(p, "rb");
    if (!f) {
        printf("brak %s\n", p);
        exit(3);
    }
    fseek(f, 0, SEEK_END);
    *n = ftell(f);
    fseek(f, 0, SEEK_SET);
    BYTE* b = malloc(*n + 16);
    fread(b, 1, *n, f);
    fclose(f);
    return b;
}

typedef struct {
    GMesh m[16];
    int n;
    char name[64];
    float* bones;
    int nb, nk;
    float *cur, size;
} Model;

static void load(Model* M, const char* msh, const char* bfr, float wmul) {
    long n;
    BYTE* b = slurp(msh, &n);
    const char* s = strrchr(msh, '/');
    strncpy(M->name, s ? s + 1 : msh, 63);
    M->n = 0;
    for (long p = 0; p + 8 <= n;) {
        DWORD sz = r32(b + p);
        if (r32(b + p + 4) == 4) {
            BYTE *c4 = b + p, *c5 = c4 + r32(c4), *c6 = c5 + r32(c5), *c7 = c6 + r32(c6);
            if (M->n < 16)
                M->m[M->n++] = g_mesh(c4, c5, c6, c7, wmul);
        }
        p += sz;
    }
    free(b);
    b = slurp(bfr, &n);
    M->nk = r32(b);
    M->nb = ((n - 4) / M->nk) / 48;
    int st = (n - 4) / M->nk;
    M->bones = malloc(M->nk * M->nb * 48);
    // frames are nb matrices each, the 24-byte bounds table follows all of them
    memcpy(M->bones, b + 4, M->nk * M->nb * 48);
    (void)st;
    free(b);
    M->cur = malloc(M->nb * 48 + 16);
    float lo = 1e9f, hi = -1e9f;
    for (int o = 0; o < M->n; o++)
        for (int i = 0; i < G(M->m[o].o + 0x20, int); i++) {
            float y = G(M->m[o].o + 0x30, float*)[i * 3 + 1];
            if (y < lo)
                lo = y;
            if (y > hi)
                hi = y;
        }
    M->size = hi - lo;
}

static void pose(Model* M, int k, float t) {
    int a = k % M->nk, b = min(a + 1, M->nk - 1);
    g_lerp(M->bones + a * M->nb * 12, M->bones + b * M->nb * 12, M->cur, M->nb * 12, t);
}

static ID3D11Buffer* stg;
static ID3D11Query *qd, *q0, *q1;

static const float* readback(ID3D11Buffer* b, DWORD bytes) {
    D3D11_BOX x = {0, 0, 0, bytes, 1, 1};
    ID3D11DeviceContext_CopySubresourceRegion(ctx, (ID3D11Resource*)stg, 0, 0, 0, 0, (ID3D11Resource*)b, 0, &x);
    D3D11_MAPPED_SUBRESOURCE m;
    if (FAILED(ID3D11DeviceContext_Map(ctx, (ID3D11Resource*)stg, 0, D3D11_MAP_READ, 0, &m)))
        exit(4);
    return m.pData;
}

static void unread(void) {
    ID3D11DeviceContext_Unmap(ctx, (ID3D11Resource*)stg, 0);
}

static double gpu_ms(void) {
    D3D11_QUERY_DATA_TIMESTAMP_DISJOINT d;
    UINT64 a, b;
    while (ID3D11DeviceContext_GetData(ctx, (ID3D11Asynchronous*)qd, &d, sizeof d, 0) == S_FALSE)
        ;
    while (ID3D11DeviceContext_GetData(ctx, (ID3D11Asynchronous*)q0, &a, 8, 0) == S_FALSE)
        ;
    while (ID3D11DeviceContext_GetData(ctx, (ID3D11Asynchronous*)q1, &b, 8, 0) == S_FALSE)
        ;
    return d.Disjoint ? -1 : (b - a) * 1000.0 / d.Frequency;
}

static int device(void) {
    IDXGIFactory1* fa;
    IDXGIAdapter1 *a, *ad = NULL;
    SIZE_T best = 0;
    if (FAILED(CreateDXGIFactory1(&IID_IDXGIFactory1, (void**)&fa)))
        return 0;
    const char* e = getenv("RT_KARTA");
    for (UINT i = 0; IDXGIFactory1_EnumAdapters1(fa, i, &a) == S_OK; i++) {
        DXGI_ADAPTER_DESC1 d;
        IDXGIAdapter1_GetDesc1(a, &d);
        int t = e ? (int)i == atoi(e) : !(d.Flags & 2) && d.DedicatedVideoMemory > best;
        if (t) {
            R(ad);
            ad = a;
            best = d.DedicatedVideoMemory;
        } else
            R(a);
    }
    D3D_FEATURE_LEVEL fl = D3D_FEATURE_LEVEL_11_0;
    UINT fg = getenv("SK_DEBUG") ? D3D11_CREATE_DEVICE_DEBUG : 0;
    if (FAILED(D3D11CreateDevice(
            (IDXGIAdapter*)ad, D3D_DRIVER_TYPE_UNKNOWN, NULL, fg, &fl, 1, D3D11_SDK_VERSION, &dev, NULL, &ctx)))
        return 0;
    DXGI_ADAPTER_DESC1 d;
    IDXGIAdapter1_GetDesc1(ad, &d);
    printf("karta: %ls\n", d.Description);
    D3D11_BUFFER_DESC b = {SK_OUT_SLOTS * SK_STRIDE, D3D11_USAGE_STAGING, 0, D3D11_CPU_ACCESS_READ};
    ID3D11Device_CreateBuffer(dev, &b, NULL, &stg);
    D3D11_QUERY_DESC q = {D3D11_QUERY_TIMESTAMP_DISJOINT};
    ID3D11Device_CreateQuery(dev, &q, &qd);
    q.Query = D3D11_QUERY_TIMESTAMP;
    ID3D11Device_CreateQuery(dev, &q, &q0);
    ID3D11Device_CreateQuery(dev, &q, &q1);
    return 1;
}

typedef struct {
    double maxp, sump, maxn, sumn;
    long np, nn, bad_ref, bad_gpu, over1, ns, sover1;
    double smax, ssum;
} Err;

static int g_thin;

static void err_n(Err* e, const float* a, const float* b) {
    int fa = _finite(a[0]) && _finite(a[1]) && _finite(a[2]), fb = _finite(b[0]) && _finite(b[1]) && _finite(b[2]);
    if (!fa)
        e->bad_ref++;
    if (!fb)
        e->bad_gpu++;
    if (!fa || !fb)
        return;
    double cx = (double)a[1] * b[2] - (double)a[2] * b[1], cy = (double)a[2] * b[0] - (double)a[0] * b[2],
           cz = (double)a[0] * b[1] - (double)a[1] * b[0],
           dt = (double)a[0] * b[0] + (double)a[1] * b[1] + (double)a[2] * b[2],
           g = atan2(sqrt(cx * cx + cy * cy + cz * cz), dt) * 57.29578;
    if (g > e->maxn)
        e->maxn = g;
    e->sumn += g;
    e->nn++;
    if (g > 1)
        e->over1++;
    if (!g_thin) {
        e->ns++;
        e->ssum += g;
        if (g > e->smax)
            e->smax = g;
        if (g > 1)
            e->sover1++;
    }
}

static void err_p(Err* e, const float* a, const float* b) {
    double x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2], d = sqrt(x * x + y * y + z * z);
    if (!(d <= e->maxp))
        e->maxp = d;
    e->sump += d;
    e->np++;
}

static void line(const char* s, Err* e, float size) {
    printf(
        "  %-34s pozycja max %.2e sr %.2e (max = %.1e wysokosci) | normalna: max %.3f sr %.4f st., ponad 1 st. %.3f%%; punkty dobrze okreslone (%.2f%%) max %.4f sr %.6f st., ponad 1 st. %ld | nieskonczone: gra %ld, my %ld\n",
        s, e->maxp, e->np ? e->sump / e->np : 0, e->maxp / size, e->maxn, e->nn ? e->sumn / e->nn : 0,
        e->nn ? 100.0 * e->over1 / e->nn : 0, e->nn ? 100.0 * e->ns / e->nn : 0, e->smax, e->ns ? e->ssum / e->ns : 0,
        e->sover1, e->bad_ref, e->bad_gpu);
}

// thin[i] = rounding decides the normal of weld target i: it touches a sliver face, or its face normals cancel out (sum under 0.01)
static BYTE thin[65536];

static void find_thin(BYTE* o) {
    static double sum[65536][3];
    memset(sum, 0, sizeof sum);
    BYTE *f = G(o + 0x7C, BYTE*), *vt = G(o + 0x74, BYTE*);
    memset(thin, 0, sizeof thin);
    for (int i = 0; i < G(o + 0x24, int); i++, f += 32) {
        const float* p[3];
        double n = 0, e = 0;
        for (int c = 0; c < 3; c++)
            p[c] = *G(f + 16 + c * 4, float**);
        for (int c = 0; c < 3; c++) {
            const float *a = p[c], *b = p[(c + 1) % 3];
            double l = 0;
            for (int z = 0; z < 3; z++)
                l += ((double)a[z] - b[z]) * ((double)a[z] - b[z]);
            if (l > e)
                e = l;
        }
        for (int z = 0; z < 3; z++) {
            int u = (z + 1) % 3, v = (z + 2) % 3;
            double x = ((double)p[0][u] - p[1][u]) * ((double)p[2][v] - p[1][v]) -
                       ((double)p[0][v] - p[1][v]) * ((double)p[2][u] - p[1][u]);
            n += x * x;
        }
        for (int c = 0; c < 3; c++) {
            int v = (int)((BYTE*)p[c] - vt) / 20;
            if (!(sqrt(n) > 1e-3 * e))
                thin[v] = 1;
            for (int z = 0; z < 3; z++)
                sum[v][z] += ((float*)f)[z];
        }
    }
    for (int i = 0; i < G(o + 0x20, int); i++)
        if (!(sum[i][0] * sum[i][0] + sum[i][1] * sum[i][1] + sum[i][2] * sum[i][2] > 1e-4))
            thin[i] = 1;
}

// out: slot -> data; ref read through the game's records
static void compare(BYTE* o, const float* out, Err* e) {
    int nv = G(o + 0x20, int), ns = 0;
    BYTE *rec = G(o + 0x78, BYTE*), *vt = G(o + 0x74, BYTE*);
    const float* nr = G(o + 0x84, const float*);
    static int slot[65536];
    memset(slot, 255, nv * 4);
    for (int i = 0; i < nv; i++) {
        int v = (int)(G(rec + i * 32, BYTE*) - vt) / 20;
        if (slot[v] >= 0)
            continue;
        slot[v] = ns;
        g_thin = thin[v];
        err_p(e, G(rec + i * 32, float*), out + ns * 6);
        err_n(e, nr + G(rec + i * 32 + 8, int) * 3, out + ns * 6 + 3);
        ns++;
    }
}

static void precision(int p) {
    _controlfp(p, _MCW_PC);
}

static ID3D11VertexShader *dvs, *zvs;
static ID3D11PixelShader *dps, *zps;
static ID3D11InputLayout *dil, *zil;
static ID3D11Buffer *dcb, *rb;
static ID3D11ShaderResourceView* rsrv;
static ID3D11Texture2D *tc, *tz, *tr, *tcs, *trs;
static ID3D11RenderTargetView *vc, *vr;
static ID3D11DepthStencilView* vz;
static ID3D11RasterizerState* rs;
#define W 480

static void draw_init(void) {
    ID3D11Device_CreateVertexShader(dev, g_d_vs, sizeof g_d_vs, NULL, &dvs);
    ID3D11Device_CreatePixelShader(dev, g_d_ps, sizeof g_d_ps, NULL, &dps);
    ID3D11Device_CreateVertexShader(dev, g_z_vs, sizeof g_z_vs, NULL, &zvs);
    ID3D11Device_CreatePixelShader(dev, g_z_ps, sizeof g_z_ps, NULL, &zps);
    D3D11_INPUT_ELEMENT_DESC a[2] = {{"UV", 0, DXGI_FORMAT_R32G32_FLOAT, 0, 0},
        {"SLOT", 0, DXGI_FORMAT_R32_UINT, 0, 8}},
                             z = {"POS", 0, DXGI_FORMAT_R32G32B32_FLOAT, 0, 0};
    ID3D11Device_CreateInputLayout(dev, a, 2, g_d_vs, sizeof g_d_vs, &dil);
    ID3D11Device_CreateInputLayout(dev, &z, 1, g_z_vs, sizeof g_z_vs, &zil);
    D3D11_BUFFER_DESC b = {48, D3D11_USAGE_DEFAULT, D3D11_BIND_CONSTANT_BUFFER};
    ID3D11Device_CreateBuffer(dev, &b, NULL, &dcb);
    D3D11_BUFFER_DESC r = {SK_OUT_SLOTS * SK_STRIDE, D3D11_USAGE_DEFAULT,
        D3D11_BIND_SHADER_RESOURCE | D3D11_BIND_VERTEX_BUFFER, 0, D3D11_RESOURCE_MISC_BUFFER_ALLOW_RAW_VIEWS};
    ID3D11Device_CreateBuffer(dev, &r, NULL, &rb);
    D3D11_SHADER_RESOURCE_VIEW_DESC sv;
    memset(&sv, 0, sizeof sv);
    sv.Format = DXGI_FORMAT_R32_TYPELESS;
    sv.ViewDimension = D3D11_SRV_DIMENSION_BUFFEREX;
    sv.BufferEx.Flags = 1;
    sv.BufferEx.NumElements = SK_OUT_SLOTS * 6;
    ID3D11Device_CreateShaderResourceView(dev, (ID3D11Resource*)rb, &sv, &rsrv);
    D3D11_TEXTURE2D_DESC t = {W, W, 1, 1, DXGI_FORMAT_B8G8R8A8_UNORM, {1, 0}, 0, D3D11_BIND_RENDER_TARGET};
    ID3D11Device_CreateTexture2D(dev, &t, NULL, &tc);
    t.Format = DXGI_FORMAT_R32_FLOAT;
    ID3D11Device_CreateTexture2D(dev, &t, NULL, &tr);
    t.Format = DXGI_FORMAT_D32_FLOAT;
    t.BindFlags = D3D11_BIND_DEPTH_STENCIL;
    ID3D11Device_CreateTexture2D(dev, &t, NULL, &tz);
    t.Usage = D3D11_USAGE_STAGING;
    t.BindFlags = 0;
    t.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
    t.Format = DXGI_FORMAT_B8G8R8A8_UNORM;
    ID3D11Device_CreateTexture2D(dev, &t, NULL, &tcs);
    t.Format = DXGI_FORMAT_R32_FLOAT;
    ID3D11Device_CreateTexture2D(dev, &t, NULL, &trs);
    ID3D11Device_CreateRenderTargetView(dev, (ID3D11Resource*)tc, NULL, &vc);
    ID3D11Device_CreateRenderTargetView(dev, (ID3D11Resource*)tr, NULL, &vr);
    ID3D11Device_CreateDepthStencilView(dev, (ID3D11Resource*)tz, NULL, &vz);
    D3D11_RASTERIZER_DESC rd = {D3D11_FILL_SOLID, D3D11_CULL_NONE};
    rd.DepthClipEnable = 1;
    ID3D11Device_CreateRasterizerState(dev, &rd, &rs);
}

static void draw(SkJob* j, int nj, ID3D11Buffer* vb, ID3D11ShaderResourceView* s, const float* mid, float scale,
    int depth, void* out) {
    float bg[4] = {0.12f, 0.12f, 0.14f, 1}, one[4] = {1, 1, 1, 1};
    D3D11_VIEWPORT vp = {0, 0, W, W, 0, 1};
    ID3D11DeviceContext_OMSetRenderTargets(ctx, 1, depth ? &vr : &vc, vz);
    ID3D11DeviceContext_ClearRenderTargetView(ctx, depth ? vr : vc, depth ? one : bg);
    ID3D11DeviceContext_ClearDepthStencilView(ctx, vz, D3D11_CLEAR_DEPTH, 1, 0);
    ID3D11DeviceContext_RSSetViewports(ctx, 1, &vp);
    ID3D11DeviceContext_RSSetState(ctx, rs);
    ID3D11DeviceContext_IASetPrimitiveTopology(ctx, D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
    ID3D11DeviceContext_IASetInputLayout(ctx, depth ? zil : dil);
    ID3D11DeviceContext_VSSetShader(ctx, depth ? zvs : dvs, NULL, 0);
    ID3D11DeviceContext_PSSetShader(ctx, depth ? zps : dps, NULL, 0);
    ID3D11DeviceContext_VSSetConstantBuffers(ctx, 0, 1, &dcb);
    if (!depth)
        ID3D11DeviceContext_VSSetShaderResources(ctx, 0, 1, &s);
    for (int i = 0; i < nj; i++) {
        struct {
            DWORD b;
            float m[3], s, p[7];
        } c = {j[i].out, {mid[0], mid[1], mid[2]}, scale};

        ID3D11DeviceContext_UpdateSubresource(ctx, (ID3D11Resource*)dcb, 0, NULL, &c, 0, 0);
        UINT st = depth ? 24 : 12, of = depth ? j[i].out : 0;
        ID3D11DeviceContext_IASetVertexBuffers(ctx, 0, 1, depth ? &vb : &j[i].m->vb, &st, &of);
        ID3D11DeviceContext_IASetIndexBuffer(ctx, depth ? j[i].m->sib : j[i].m->ib, DXGI_FORMAT_R16_UINT, 0);
        ID3D11DeviceContext_DrawIndexed(ctx, j[i].m->nf * 3, 0, 0);
    }
    ID3D11Texture2D* sg = depth ? trs : tcs;
    ID3D11DeviceContext_CopyResource(ctx, (ID3D11Resource*)sg, (ID3D11Resource*)(depth ? tr : tc));
    D3D11_MAPPED_SUBRESOURCE m;
    ID3D11DeviceContext_Map(ctx, (ID3D11Resource*)sg, 0, D3D11_MAP_READ, 0, &m);
    for (int y = 0; y < W; y++)
        memcpy((BYTE*)out + y * W * 4, (BYTE*)m.pData + y * m.RowPitch, W * 4);
    ID3D11DeviceContext_Unmap(ctx, (ID3D11Resource*)sg, 0);
    ID3D11ShaderResourceView* z = NULL;
    ID3D11Buffer* zb = NULL;
    UINT z0 = 0;
    ID3D11DeviceContext_VSSetShaderResources(ctx, 0, 1, &z);
    ID3D11DeviceContext_IASetVertexBuffers(ctx, 0, 1, &zb, &z0, &z0);
}

static void bmp(const char* f, DWORD* p, int w, int h) {
    BITMAPFILEHEADER a = {0x4D42, 54 + w * h * 4, 0, 0, 54};
    BITMAPINFOHEADER b = {40, w, -h, 1, 32};
    FILE* o = fopen(f, "wb");
    if (!o)
        return;
    fwrite(&a, 14, 1, o);
    fwrite(&b, 40, 1, o);
    fwrite(p, 4, w * h, o);
    fclose(o);
}

static double time_native(Model* M, int what, int rep) {
    static double t[4096];
    int n = 0;
    if (rep > 4096)
        rep = 4096;
    for (int k = 0; k < rep; k++) {
        pose(M, k * 7, 0.5f);
        double s = 0;
        for (int o = 0; o < M->n; o++) {
            BYTE* m = M->m[o].o;
            if (what) {
                G(0x5B8928, BYTE) = 1;
                g_skin(m, 0, M->cur);
                G(0x5B8928, BYTE) = 0;
            }
            double a = now();
            switch (what) {
            case 0:
                G(0x5B8928, BYTE) = 1;
                g_skin(m, 0, M->cur);
                G(0x5B8928, BYTE) = 0;
                break;
            case 1:
                g_normals(m);
                break;
            case 2:
                sk_sse(m, M->cur);
                break;
            case 3:
                h_FaceNormals(m);
                break;
            case 4:
                h_FaceNormals(m);
                a = now();
                G(0x602194, void*) = m;
                G(0x54B0D4, int) = 0;
                g_assemble(G(m + 0x7C, void*), G(m + 0x24, int), NULL);
                break;
            case 5:
                h_FaceNormals(m);
                a = now();
                G(0x602194, void*) = m;
                G(0x54B0D4, int) = 0;
                g_assemble(G(m + 0x7C, void*), G(m + 0x24, int), h_LitVert);
                break;
            }
            s += now() - a;
        }
        t[n++] = s;
    }
    return stat(t, n).med;
}

static void camera(Model* M) {
    static float eye[3] = {20, 30, -400};
    G(0x5AC528, void*) = eye;
    G(0x5AC584, BYTE) = 1;
    G(0x5B2B68, DWORD) = 0;
    for (int i = 0; i < 9; i++)
        G(0x5455B8 + i * 4, float) = (i % 4) == 0;
    G(0x5455A8, float) = 0;
    G(0x5455AC, float) = 0;
    G(0x5455B0, float) = -400;
    static float L[4][12];
    for (int l = 0; l < 4; l++) {
        L[l][0] = (l & 1) ? 90.f : -90.f;
        L[l][1] = 120;
        L[l][2] = (l & 2) ? 90.f : -90.f;
        L[l][3] = L[l][4] = L[l][5] = 0.5f;
        L[l][6] = 1e-6f;
        L[l][7] = 0.2f;
        ((void**)0x603A00)[l] = L[l];
    }
    G(0x6039FC, int) = 4;
    G(0x526D60, float) = 16;
    G(0x526D5C, float) = 1;
    (void)M;
}

// The same input computed three times by the game's code and three times by SSE. Any difference inside one group cannot come from the algorithm.
static int stress(Model* M, int nm, int sec) {
    double t0 = now();
    long n = 0, bs = 0, rx = 0, rs = 0, vx = 0, vs = 0, suf = 0, comp[6] = {0};
    static BYTE keep[2][65536 * 20];
    G(0x5B8928, BYTE) = 1;
    precision(_PC_53);
    for (int k = 0; now() - t0 < sec * 1000.0; k++)
        for (int q = 0; q < nm; q++) {
            Model* m = &M[q];
            pose(m, k * 7 + q, (k % 5) * 0.2f);
            for (int o = 0; o < m->n; o++) {
                BYTE* g = m->m[o].o;
                float a[6][6];
                unsigned cw[6];
                DWORD cpu[6];
                n++;
                for (int r = 0; r < 6; r++) {
                    if (r & 1)
                        sk_sse(g, m->cur);
                    else
                        g_skin(g, 0, m->cur);
                    memcpy(a[r], g + 0x4C, 24);
                    cw[r] = _controlfp(0, 0);
                    cpu[r] = GetCurrentProcessorNumber();
                    int nv = G(g + 0x20, int);
                    BYTE* v = G(g + 0x74, BYTE*);
                    if (r < 2)
                        memcpy(keep[r], v, nv * 20);
                    else if (memcmp(keep[r & 1], v, nv * 20)) {
                        if (r & 1)
                            vs++;
                        else
                            vx++;
                    }
                    // A spurious "smaller" result at vertex i restarts the minimum there, so the final value equals the minimum of the vertices from i on.
                    if (r == 4)
                        for (int p = 0; p < 6; p += 2)
                            for (int z = 0; z < 6; z++)
                                if (a[p][z] != a[1][z] && fabsf(a[p][z] - a[1][z]) > 1e-4f) {
                                    comp[z]++;
                                    if (z == 1) {
                                        BYTE* rec = G(g + 0x78, BYTE*);
                                        float lo = 1e9f;
                                        for (int i = nv - 1; i >= 0; i--) {
                                            float y = G(rec + i * 32, float*)[1];
                                            if (y < lo)
                                                lo = y;
                                            if (lo == a[p][z]) {
                                                suf++;
                                                break;
                                            }
                                        }
                                    }
                                }
                }
                for (int r = 2; r < 6; r++)
                    if (memcmp(a[r], a[r & 1], 24)) {
                        if (r & 1)
                            rs++;
                        else
                            rx++;
                        SYSTEMTIME s;
                        GetLocalTime(&s);
                        for (int z = 0; z < 6; z++)
                            if (a[r][z] != a[r & 1][z])
                                printf(
                                    "  %02d:%02d:%02d.%03d %s obiekt %d %s powtorka %d skladowa %d: %.7g i %.7g, cw %x %x, rdzen %lu %lu\n",
                                    s.wHour, s.wMinute, s.wSecond, s.wMilliseconds, m->name, o, r & 1 ? "SSE" : "x87",
                                    r, z, a[r & 1][z], a[r][z], cw[r & 1], cw[r], cpu[r & 1], cpu[r]);
                    }
                for (int z = 0; z < 6; z++)
                    if (fabsf(a[4][z] - a[5][z]) > 1e-3f * m->size) {
                        bs++;
                        break;
                    }
            }
        }
    G(0x5B8928, BYTE) = 0;
    printf(
        "  wierzcholki inne: x87 %ld, SSE %ld; zle skladowe ramki x87: %ld %ld %ld %ld %ld %ld; zle min Y rowne minimum od pewnego wierzcholka do konca: %ld\n",
        vx, vs, comp[0], comp[1], comp[2], comp[3], comp[4], comp[5], suf);
    printf("ramki: prob %ld, SSE inne niz gra %ld, x87 niepowtarzalne %ld, SSE niepowtarzalne %ld\n", n, bs, rx, rs);
    return bs || rx || rs;
}

static int run(int ac, char** av) {
    if (getenv("SK_RDZEN"))
        SetThreadAffinityMask(GetCurrentThread(), (DWORD_PTR)1 << atoi(getenv("SK_RDZEN")));
    const char *img = NULL, *exe = getenv("GORKY17_EXE");
    float wm = 1;
    int np = 60;
    Model* M = calloc(16, sizeof(Model));
    int nm = 0;
    QueryPerformanceFrequency(&qf);
    double t0 = now();
    if (!g_load(exe ? exe : EXE)) {
        printf("nie wczytano gorky17.exe\n");
        return 2;
    }
    if (!device() || !sk_init(dev)) {
        printf("brak Direct3D 11\n");
        return 2;
    }
    draw_init();
    SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_HIGHEST);
    int fails = 0;
    DWORD* sheet = NULL;
    int cols = 0;
    for (int i = 2; i + 1 < ac; i += 2) {
        if (!strcmp(av[i], "-img")) {
            img = av[i + 1];
            continue;
        }
        if (!strcmp(av[i], "-w")) {
            wm = (float)atof(av[i + 1]);
            continue;
        }
        if (!strcmp(av[i], "-n")) {
            np = atoi(av[i + 1]);
            continue;
        }
        if (nm < 16)
            load(&M[nm++], av[i], av[i + 1], wm);
    }
    if (img)
        sheet = calloc(W * W * nm * 3, 4);
    if (getenv("SK_STRES"))
        return stress(M, nm, atoi(getenv("SK_STRES")));
    static float ref24[65536 * 6];
    for (int q = 0; q < nm; q++) {
        Model* m = &M[q];
        Err eg = {0}, ec = {0}, es = {0}, e24 = {0};
        int tv = 0, tf = 0, ts = 0, ti = 0, cut = 0;
        long bbad = 0;
        float bmax = 0, bgpu = 0;
        DWORD b0 = sk.upload_bytes;
        double tu = now();
        sk_frame();
        SkMesh* sm[16];
        for (int o = 0; o < m->n; o++)
            if (!(sm[o] = sk_get(m->m[o].o))) {
                printf("nie wczytano siatki\n");
                return 5;
            }
        tu = now() - tu;
        for (int o = 0; o < m->n; o++) {
            BYTE* g = m->m[o].o;
            tv += G(g + 0x20, int);
            tf += G(g + 0x24, int);
            ts += sm[o]->nslot;
            ti += *(WORD*)(G(g + 0x28, BYTE*) + (G(g + 0x20, int) - 1) * 8 + 2);
            cut += m->m[o].nf0 - G(g + 0x24, int);
        }
        for (int k = 0; k < np; k++) {
            int fr = (int)((LONGLONG)k * m->nk / np);
            pose(m, fr, (k % 3) * 0.37f);
            static const float* out;
            SkJob j[16];
            for (int pass = 0; pass < 2; pass++) {
                sk.cheap = pass;
                sk_frame();
                for (int o = 0; o < m->n; o++)
                    if (!sk_add(m->m[o].o, m->cur, m->nb, &j[o])) {
                        printf("sk_add odmowil\n");
                        return 5;
                    }
                sk_flush(ctx);
                DWORD tot = sk.nout * 24;
                float* keep = malloc(tot);
                memcpy(keep, readback(sk.out, tot), tot);
                unread();
                out = keep;
                for (int o = 0; o < m->n; o++) {
                    BYTE* g = m->m[o].o;
                    precision(_PC_53);
                    g_skin(g, 0, m->cur);
                    find_thin(g);
                    compare(g, out + j[o].out / 4, pass ? &ec : &eg);
                    if (!pass) {
                        int nv = G(g + 0x20, int);
                        float bb[6], b2[6];
                        memcpy(bb, g + 0x4C, 24);
                        BYTE* rec = G(g + 0x78, BYTE*);
                        BYTE* vt = G(g + 0x74, BYTE*);
                        const float* nr = G(g + 0x84, const float*);
                        static int of[65536];
                        memset(of, 255, nv * 4);
                        int ns = 0;
                        for (int i = 0; i < nv; i++) {
                            int v = (int)(G(rec + i * 32, BYTE*) - vt) / 20;
                            if (of[v] < 0) {
                                memcpy(ref24 + ns * 6, G(rec + i * 32, float*), 12);
                                memcpy(ref24 + ns * 6 + 3, nr + G(rec + i * 32 + 8, int) * 3, 12);
                                of[v] = ns++;
                            }
                        }
                        D3D11_BOX bx = {j[o].out, 0, 0, j[o].out + ns * 24, 1, 1};
                        ID3D11DeviceContext_UpdateSubresource(ctx, (ID3D11Resource*)rb, 0, &bx, ref24, 0, 0);
                        G(0x5B8928, BYTE) = 1;
                        h_Skin(g, NULL, m->cur);
                        G(0x5B8928, BYTE) = 0;
                        h_FaceNormals(g);
                        compare(g, ref24, &es);
                        memcpy(b2, g + 0x4C, 24);
                        for (int z = 0; z < 6; z++) {
                            float d = fabsf(bb[z] - b2[z]);
                            if (d > bmax)
                                bmax = d;
                            if (d > 1e-3f * m->size) {
                                if (!bbad++)
                                    printf("  RAMKA: obiekt %d klatka %d skladowa %d: gra %.6f SSE %.6f\n", o, fr, z,
                                        bb[z], b2[z]);
                            }
                        }
                        precision(_PC_24);
                        g_skin(g, 0, m->cur);
                        compare(g, ref24, &e24);
                        precision(_PC_53);
                    }
                }
                if (!pass && (k % (np / 3 > 0 ? np / 3 : 1)) == np / 6 && cols / W < nm * 3) {
                    static DWORD a[W * W], b[W * W];
                    static float za[W * W], zb[W * W];
                    float lo[3] = {1e9f, 1e9f, 1e9f}, hi[3] = {-1e9f, -1e9f, -1e9f}, mid[3], sc = 0;
                    for (int o = 0; o < m->n; o++)
                        for (int z = 0; z < 3; z++) {
                            float* g = (float*)(m->m[o].o + 0x4C);
                            if (g[z] < lo[z])
                                lo[z] = g[z];
                            if (g[z + 3] > hi[z])
                                hi[z] = g[z + 3];
                        }
                    for (int z = 0; z < 3; z++) {
                        mid[z] = (lo[z] + hi[z]) / 2;
                        if (hi[z] - lo[z] > sc)
                            sc = hi[z] - lo[z];
                    }
                    sc = 1.85f / sc;
                    draw(j, m->n, sk.out, sk.osrv, mid, sc, 0, a);
                    draw(j, m->n, rb, rsrv, mid, sc, 0, b);
                    draw(j, m->n, sk.out, sk.osrv, mid, sc, 1, za);
                    draw(j, m->n, rb, rsrv, mid, sc, 1, zb);
                    int dc = 0, dm = 0, dz = 0, cov = 0;
                    for (int i = 0; i < W * W; i++) {
                        int w = 0;
                        for (int c = 0; c < 3; c++) {
                            int d = abs(((BYTE*)&a[i])[c] - ((BYTE*)&b[i])[c]);
                            if (d > w)
                                w = d;
                        }
                        if (w > 1)
                            dc++;
                        if (w > dm)
                            dm = w;
                        if (fabsf(za[i] - zb[i]) > 1e-4f)
                            dz++;
                        if (zb[i] < 1)
                            cov++;
                    }
                    printf(
                        "  obraz %s klatka %d: pikseli modelu %d, innych o wiecej niz 1: %d (max %d), glebia (mapa cieni) inna: %d\n",
                        m->name, fr, cov, dc, dm, dz);
                    if (sheet)
                        for (int y = 0; y < W; y++)
                            memcpy(sheet + y * W * nm * 3 + cols, a + y * W, W * 4);
                    cols += W;
                }
                free(keep);
            }
            sk.cheap = 0;
        }
        printf(
            "%s: obiektow %d, wierzcholkow %d, po sklejeniu %d, trojkatow %d (gra uciela %d), wplywow %d, kosci %d, klatek %d, poz %d; upload %.0f KB, %.2f ms (raz)\n",
            m->name, m->n, tv, ts, tf, cut, ti, m->nb, m->nk, np, (sk.upload_bytes - b0) / 1024.0, tu);
        line("GPU, normalne ze scian", &eg, m->size);
        line("GPU, normalne z kosci (tanie)", &ec, m->size);
        line("SSE + dzisiejsze normalne", &es, m->size);
        line("ten sam kod gry, FPU 24 bity", &e24, m->size);
        printf("  bounding box SSE: najwieksza roznica %.2e\n", bmax);
        if (eg.maxp > 1e-3 * m->size || es.maxp > 1e-3 * m->size || eg.bad_gpu || bbad)
            fails++;
        camera(m);
        double c[6];
        for (int w = 0; w < 6; w++)
            c[w] = time_native(m, w, 120);
        static double cp[400], gt[400];
        for (int k = 0; k < 400; k++) {
            pose(m, k * 7, 0.5f);
            ID3D11DeviceContext_Begin(ctx, (ID3D11Asynchronous*)qd);
            ID3D11DeviceContext_End(ctx, (ID3D11Asynchronous*)q0);
            double a = now();
            sk_frame();
            for (int o = 0; o < m->n; o++)
                sk_add(m->m[o].o, m->cur, m->nb, NULL);
            sk_flush(ctx);
            cp[k] = now() - a;
            ID3D11DeviceContext_End(ctx, (ID3D11Asynchronous*)q1);
            ID3D11DeviceContext_End(ctx, (ID3D11Asynchronous*)qd);
            gt[k] = gpu_ms();
        }
        Stat sc = stat(cp, 400), sg = stat(gt, 400);
        printf(
            "  CPU us: x87 skinning %.0f, SSE skinning %.0f | normalne: gra %.0f, dzis %.0f | skladanie+rzut %.0f, z oswietleniem SSE %.0f (4 lampy)\n  GPU: karta min %.0f med %.0f us, CPU na zlecenie min %.0f med %.0f us\n",
            c[0] * 1000, c[2] * 1000, c[1] * 1000, c[3] * 1000, c[4] * 1000, c[5] * 1000, sg.min * 1000, sg.med * 1000,
            sc.min * 1000, sc.med * 1000);
        fflush(stdout);
    }
    {
        static double cp[300], gt[300], tp[300];
        int tris = 0;
        for (int q = 0; q < nm; q++)
            for (int o = 0; o < M[q].n; o++)
                tris += G(M[q].m[o].o + 0x24, int);
        for (int k = 0; k < 300; k++) {
            for (int q = 0; q < nm; q++)
                pose(&M[q], k * 5, 0.5f);
            ID3D11DeviceContext_Begin(ctx, (ID3D11Asynchronous*)qd);
            ID3D11DeviceContext_End(ctx, (ID3D11Asynchronous*)q0);
            double a = now();
            sk_frame();
            int bad = 0;
            for (int q = 0; q < nm; q++)
                for (int o = 0; o < M[q].n; o++)
                    bad += !sk_add(M[q].m[o].o, M[q].cur, M[q].nb, NULL);
            sk_flush(ctx);
            cp[k] = now() - a;
            ID3D11DeviceContext_End(ctx, (ID3D11Asynchronous*)q1);
            ID3D11DeviceContext_End(ctx, (ID3D11Asynchronous*)qd);
            gt[k] = gpu_ms();
            tp[k] = (double)bad;
        }
        Stat a = stat(cp, 300), b = stat(gt, 300), c = stat(tp, 300);
        printf(
            "RAZEM GPU %d modeli, %d trojkatow w jednej klatce: karta min %.3f med %.3f ms, CPU min %.3f med %.3f ms, odmow %g\n",
            nm, tris, b.min, b.med, a.min, a.med, c.med);
    }
    {
        static double tm[5][200];
        for (int k = 0; k < 200; k++) {
            for (int q = 0; q < nm; q++)
                pose(&M[q], k * 5, 0.5f);
            for (int w = 0; w < 5; w++) {
                double a = now();
                for (int q = 0; q < nm; q++)
                    for (int o = 0; o < M[q].n; o++) {
                        BYTE* g = M[q].m[o].o;
                        switch (w) {
                        case 0:
                            G(0x5B8928, BYTE) = 1;
                            g_skin(g, 0, M[q].cur);
                            G(0x5B8928, BYTE) = 0;
                            break;
                        case 1:
                            sk_sse(g, M[q].cur);
                            break;
                        case 2:
                            h_FaceNormals(g);
                            break;
                        default:
                            G(0x602194, void*) = g;
                            G(0x54B0D4, int) = 0;
                            G(0x6039FC, int) = 4;
                            g_assemble(G(g + 0x7C, void*), G(g + 0x24, int), w == 3 ? NULL : (void*)h_LitVert);
                        }
                    }
                tm[w][k] = now() - a;
            }
        }
        printf(
            "RAZEM CPU ms (mediana z 200 klatek): skinning x87 %.3f, SSE %.3f | normalne dzis %.3f | skladanie+rzut %.3f, z oswietleniem %.3f\n",
            stat(tm[0], 200).med, stat(tm[1], 200).med, stat(tm[2], 200).med, stat(tm[3], 200).med,
            stat(tm[4], 200).med);
    }
    if (nm) {
        BYTE* g = M[0].m[0].o;
        DWORD u = sk.uploads;
        sk_get(g);
        int same = sk.uploads == u;
        float* r = G(g + 0x30, float*);
        float old = r[0];
        r[0] += 1;
        sk_get(g);
        int first = sk.uploads == u + 1;
        r[0] = old;
        sk_get(g);
        u = sk.uploads;
        int nv = G(g + 0x20, int), odd = nv / 96 + 1;
        r[odd * 3] += 1;
        sk_get(g);
        int miss = nv > 96 ? sk.uploads == u : 1;
        u = sk.uploads;
        sk_forget(g);
        sk_get(g);
        int forg = sk.uploads == u + 1;
        r[odd * 3] -= 1;
        sk_forget(g);
        sk_get(g);
        BYTE keep[0x88];
        memcpy(keep, g, 0x88);
        BYTE* h = M[nm - 1].m[0].o;
        u = sk.uploads;
        memcpy(g, h, 0x88);
        SkMesh* z = sk_get(g);
        int reuse = z && sk.uploads > u && z->nv == G(h + 0x20, int);
        memcpy(g, keep, 0x88);
        double a = now();
        for (int i = 0; i < 10000; i++)
            sk_get(g);
        a = (now() - a) / 10;
        printf(
            "klucz: bez zmian bez uploadu %d, zmieniona probka wykryta %d, zmiana poza probka wymaga sk_forget %d i po nim dziala %d, ten sam adres z innym modelem %d; koszt sprawdzenia %.2f us\n",
            same, first, miss, forg, reuse, a);
        if (!same || !first || !forg || (!reuse && nm > 1))
            fails++;
    }
    {
        long diff = 0;
        int cnt = 0;
        for (int q = 0; q < nm; q++) {
            pose(&M[q], 11, 0.37f);
            for (int o = 0; o < M[q].n; o++) {
                BYTE* g = M[q].m[o].o;
                int nn = G(g + 0x80, int);
                static BYTE a[65536 * 12], b[65536 * 20];
                sk_sse(g, M[q].cur);
                h_FaceNormals(g);
                memcpy(a, G(g + 0x84, void*), nn * 12);
                memcpy(b, G(g + 0x74, void*), G(g + 0x20, int) * 20);
                memset(G(g + 0x84, void*), 0, nn * 12);
                BYTE old[5];
                memcpy(old, (void*)0x4C67F0, 5);
                g_jmp(0x4C67F0, (void*)h_FaceNormals);
                h_Skin(g, NULL, M[q].cur);
                memcpy((void*)0x4C67F0, old, 5);
                diff += memcmp(a, G(g + 0x84, void*), nn * 12) != 0 ||
                        memcmp(b, G(g + 0x74, void*), G(g + 0x20, int) * 20) != 0;
                cnt++;
            }
        }
        printf("h_Skin z normalnymi przez 0x4C67F0: siatek %d, innych %ld\n", cnt, diff);
        if (diff)
            fails++;
    }
    if (sheet && img)
        bmp(img, sheet, W * nm * 3, W);
    printf("%s, %.1f s\n", fails ? "BLAD" : "OK", (now() - t0) / 1000);
    sk_free();
    return fails;
}

int main(int ac, char** av) {
    if (ac < 2 || strcmp(av[1], "--child"))
        return g_child(ac, av);
    setvbuf(stdout, NULL, _IOFBF, 1 << 16);
    int r = run(ac, av);
    fflush(stdout);
    return r;
}
