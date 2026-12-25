// test.exe level.g17l frame.bin out_prefix [raw_z_frame.bin]
// Env: BLYSK=x,y,z  BLYSKK=0..1  OGIEN=x,y,z  SKALA=1..3 (default 3)  MSAA=1|4  GDEPTH=1 (test against the "game" depth, perspective levels only: the parallel one has no scenery in it)  D16=1 (that depth is D16 without stencil, like dgVoodoo)  POMIAR=n  GDZIE=1 (where the models are)  SWIAT=file (geometry as the module sees it)  PROBY=1 (limits and errors)  PMDEBUG=1 (D3D debug layer)  NOWE=1 (weld from scratch every frame, as with moving models)  POMIN=n (leave out draw n)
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
#include <d3dcompiler.h>
#pragma comment(lib, "d3dcompiler.lib")
static ID3D11Query* g_ts[7];
static int g_qon;

static void mark(int i) {
    if (g_qon)
        ID3D11DeviceContext_End(rt.ctx, (ID3D11Asynchronous*)g_ts[i]);
}

#define PM_MARK(i) mark(i)
#include <d3d11sdklayers.h>
#include "character.h"
#define CK(x)                                                                                                          \
    do {                                                                                                               \
        HRESULT h_ = (x);                                                                                              \
        if (FAILED(h_)) {                                                                                              \
            printf("BLAD linia %d: 0x%08lX\n", __LINE__, h_);                                                          \
            exit(3);                                                                                                   \
        }                                                                                                              \
    } while (0)

typedef struct {
    float x, y, z, rhw;
    DWORD c, s;
    float t[4];
} GV;

static const char* SH =
    "Texture2D<float> D:register(t0); Texture2D<float4> B:register(t1); cbuffer C:register(b0){float4 q,o;}"
    "struct V{float4 p:SV_Position;float zc:Z;float4 c:C;}; V vs(float4 p:POSITION,float4 c:COLOR,float zc:Z){V v;float w=1/p.w;v.p=float4((p.x/320-1)*w,(1-p.y/240)*w,p.z*w,w);v.c=c;v.zc=zc;return v;}"
    "float noise(float2 p){return frac(sin(dot(floor(p),float2(12.9898,78.233)))*43758.5453);}"
    "float4 ps(V v):SV_Target{int2 p=int2(v.p.xy/o.x)+int2(q.xy);uint w,h;D.GetDimensions(w,h);if(all(p<int2(w,h))){float d=D.Load(int3(p,0));if(d>0&&(d-q.z)/q.w-v.zc>o.y)discard;}return float4(v.c.rgb*o.z,1);}"
    "float4 fs(uint i:SV_VertexID):SV_Position{return float4(i==1?3:-1,i==2?-3:1,0,1);} float4 bg(float4 p:SV_Position,out float z:SV_Depth):SV_Target{int2 g=int2(p.xy/o.x)+int2(q.xy);uint w,h;D.GetDimensions(w,h);float d=all(g<int2(w,h))?D.Load(int3(g,0)):0;z=o.w>0&&d>0?saturate(o.y-(d-q.z)/q.w):1;return B.Load(int3(p.xy/o.x,0));}";

static ID3DBlob* sh(const char* e, const char* t) {
    ID3DBlob *b = NULL, *m = NULL;
    if (FAILED(D3DCompile(SH, strlen(SH), NULL, NULL, NULL, e, t, 0, 0, &b, &m))) {
        puts((char*)ID3D10Blob_GetBufferPointer(m));
        exit(4);
    }
    return b;
}

static float *kv, *kz;
static DWORD* ki;
static int knv, kni, sx, sy;
static WORD bg[640 * 480];
static float amb[3], dir[3], dcol;
static int nd;
static RtDyn dyn[4];

static void normals(float* W, float* N) {
    float c0[3], c1[3];
    rt_unproj(320.f + sx, 240.f + sy, rt.orto ? 0 : -1.f, c0);
    rt_unproj(320.f + sx, 240.f + sy, rt.orto ? 100 : -.8f, c1);
    int* rep = malloc(knv * 4);
    int M = 1 << 19;
    int* H = malloc(M * 4);
    memset(H, 255, M * 4);
    memset(N, 0, knv * 12);
    for (int i = 0; i < knv; i++) {
        DWORD* p = (DWORD*)(kv + i * 4);
        DWORD h = (p[0] * 0x9E3779B1u ^ p[1] * 0x85EBCA77u ^ p[2] * 0xC2B2AE3Du);
        h ^= h >> 13;
        h &= M - 1;
        while (H[h] >= 0 && memcmp(kv + H[h] * 4, p, 12))
            h = (h + 1) & (M - 1);
        if (H[h] < 0)
            H[h] = i;
        rep[i] = H[h];
    }
    for (int t = 0; t < kni; t += 3) {
        float *a = W + ki[t] * 3, *b = W + ki[t + 1] * 3, *c = W + ki[t + 2] * 3, u[3], v[3];
        for (int k = 0; k < 3; k++) {
            u[k] = b[k] - a[k];
            v[k] = c[k] - a[k];
        }
        float n[3] = {u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]};
        float s = n[0] * (c1[0] - c0[0]) + n[1] * (c1[1] - c0[1]) + n[2] * (c1[2] - c0[2]) < 0 ? -1.f : 1.f;
        for (int j = 0; j < 3; j++)
            for (int k = 0; k < 3; k++)
                N[rep[ki[t + j]] * 3 + k] += n[k] * s;
    }
    for (int i = 0; i < knv; i++) {
        if (rep[i] != i) {
            memcpy(N + i * 3, N + rep[i] * 3, 12);
            continue;
        }
        float *n = N + i * 3, l = sqrtf(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) + 1e-20f;
        for (int k = 0; k < 3; k++)
            n[k] /= l;
    }
    free(rep);
    free(H);
}

// Vertex colours as the game makes them; lamps = 0 gives only ambient and directional light.
static DWORD lit(const float* w, const float* n, const float* sp, const float* mv, int lamps) {
    float c[3];
    float d = n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2];
    for (int k = 0; k < 3; k++)
        c[k] = amb[k] + (d > 0 ? d * dcol : 0);
    for (int l = 0; lamps && l < rt.nl + nd; l++) {
        const float *P, *C;
        float R, s;
        if (l < rt.nl) {
            RtLight* L = &rt.L[l];
            P = L->p;
            C = L->c;
            R = L->r;
            float mx = max(L->c[0], max(L->c[1], L->c[2]));
            s = (L->m > 8 ? 1.f : L->m / 8.f) / mx * .9f * mv[l];
        } else {
            RtDyn* D = &dyn[l - rt.nl];
            P = D->P;
            C = D->C;
            R = D->R;
            s = 3.5f * D->K * D->M;
        }
        float v[3], D2 = 0, dt = 0;
        for (int k = 0; k < 3; k++) {
            v[k] = P[k] - w[k];
            D2 += v[k] * v[k];
            dt += v[k] * n[k];
        }
        float g = 1 - D2 / (R * R);
        if (g <= 0 || dt <= 0)
            continue;
        for (int k = 0; k < 3; k++)
            c[k] += C[k] * s * g * dt / sqrtf(D2);
    }
    int q[3];
    for (int k = 0; k < 3; k++)
        q[k] = (int)(min(c[k], 1.f) * 255);
    return 0xFF000000 | q[0] << 16 | q[1] << 8 | q[2];
}

static ID3D11Texture2D *tg, *rs, *stg, *dep;
static ID3D11RenderTargetView* rtv;
static ID3D11DepthStencilView* dsv;
static int TW, TH;
static ID3D11VertexShader *gvs, *gfs;
static ID3D11PixelShader *gps, *gbg;
static ID3D11InputLayout* gil;
static ID3D11Buffer *gvb, *gib, *gcb;
static ID3D11ShaderResourceView* gbs;
static ID3D11DepthStencilState* gds;
static ID3D11RasterizerState* grs;

static void game(const GV* v, float albedo) {
    ID3D11DeviceContext* x = rt.ctx;
    D3D11_MAPPED_SUBRESOURCE m;

    struct {
        float q[4], o[4];
    } c = {{(float)sx, (float)sy, rt.za, rt.zb},
        {TW / 640.f, 3 * rt.S * rt_sqrt(rt.M[6] * rt.M[6] + rt.M[7] * rt.M[7] + rt.M[8] * rt.M[8]), albedo,
            rt.orto ? 0.f : 1.f}};

    CK(ID3D11DeviceContext_Map(x, (ID3D11Resource*)gvb, 0, D3D11_MAP_WRITE_DISCARD, 0, &m));
    {
        float* o = m.pData;
        for (int i = 0; i < knv; i++, o += 6) {
            memcpy(o, &v[i], 20);
            o[5] = rt.orto ? kv[i * 4 + 2] : -v[i].z;
        }
    }
    ID3D11DeviceContext_Unmap(x, (ID3D11Resource*)gvb, 0);
    ID3D11DeviceContext_UpdateSubresource(x, (ID3D11Resource*)gcb, 0, NULL, &c, 0, 0);
    UINT st = 24, of = 0;
    D3D11_VIEWPORT vp = {.5f, .5f, (float)TW, (float)TH, 0, 1};
    ID3D11DeviceContext_IASetVertexBuffers(x, 0, 1, &gvb, &st, &of);
    ID3D11DeviceContext_IASetIndexBuffer(x, gib, DXGI_FORMAT_R32_UINT, 0);
    ID3D11DeviceContext_IASetInputLayout(x, gil);
    ID3D11DeviceContext_IASetPrimitiveTopology(x, D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
    ID3D11DeviceContext_RSSetViewports(x, 1, &vp);
    ID3D11DeviceContext_RSSetState(x, grs);
    ID3D11DeviceContext_OMSetBlendState(x, NULL, NULL, ~0u);
    ID3D11DeviceContext_OMSetRenderTargets(x, 1, &rtv, dsv);
    ID3D11DeviceContext_VSSetConstantBuffers(x, 0, 1, &gcb);
    ID3D11DeviceContext_PSSetConstantBuffers(x, 0, 1, &gcb);
    ID3D11ShaderResourceView* s[2] = {rt.sdep, gbs};
    ID3D11DeviceContext_PSSetShaderResources(x, 0, 2, s);
    ID3D11DeviceContext_ClearDepthStencilView(x, dsv, D3D11_CLEAR_DEPTH | D3D11_CLEAR_STENCIL, 1, 0);
    ID3D11DeviceContext_OMSetDepthStencilState(x, gds, 0);
    ID3D11DeviceContext_VSSetShader(x, gfs, NULL, 0);
    ID3D11DeviceContext_PSSetShader(x, gbg, NULL, 0);
    ID3D11DeviceContext_Draw(x, 3, 0);
    ID3D11DeviceContext_OMSetDepthStencilState(x, gds, 7);
    ID3D11DeviceContext_VSSetShader(x, gvs, NULL, 0);
    ID3D11DeviceContext_PSSetShader(x, gps, NULL, 0);
    ID3D11DeviceContext_DrawIndexed(x, kni, 0, 0);
}

static BYTE* shot(const char* name) {
    ID3D11DeviceContext* x = rt.ctx;
    D3D11_MAPPED_SUBRESOURCE m;
    if (rs != tg)
        ID3D11DeviceContext_ResolveSubresource(
            x, (ID3D11Resource*)rs, 0, (ID3D11Resource*)tg, 0, DXGI_FORMAT_R8G8B8A8_UNORM);
    ID3D11DeviceContext_CopyResource(x, (ID3D11Resource*)stg, (ID3D11Resource*)rs);
    CK(ID3D11DeviceContext_Map(x, (ID3D11Resource*)stg, 0, D3D11_MAP_READ, 0, &m));
    BYTE* p = malloc(TW * TH * 4);
    for (int y = 0; y < TH; y++)
        memcpy(p + y * TW * 4, (BYTE*)m.pData + y * m.RowPitch, TW * 4);
    ID3D11DeviceContext_Unmap(x, (ID3D11Resource*)stg, 0);
    for (int i = 0; i < TW * TH; i++) {
        BYTE t = p[i * 4];
        p[i * 4] = p[i * 4 + 2];
        p[i * 4 + 2] = t;
        p[i * 4 + 3] = 255;
    }
    if (name) {
        BITMAPFILEHEADER f = {0x4D42, 54 + TW * TH * 4, 0, 0, 54};
        BITMAPINFOHEADER b = {40, TW, -TH, 1, 32};
        FILE* q = fopen(name, "wb");
        fwrite(&f, 14, 1, q);
        fwrite(&b, 40, 1, q);
        fwrite(p, 4, TW * TH, q);
        fclose(q);
    }
    return p;
}

static int cmpf(const void* a, const void* b) {
    double d = *(double*)a - *(double*)b;
    return d < 0 ? -1 : d > 0;
}

static double now(void) {
    LARGE_INTEGER a, q;
    QueryPerformanceCounter(&a);
    QueryPerformanceFrequency(&q);
    return a.QuadPart * 1000. / q.QuadPart;
}

static double free_space(void) {
    MEMORYSTATUSEX m = {sizeof m};
    GlobalMemoryStatusEx(&m);
    return m.ullAvailVirtual / 1048576.;
}

static void debug_messages(ID3D11Device* d) {
    ID3D11InfoQueue* q;
    if (FAILED(ID3D11Device_QueryInterface(d, &IID_ID3D11InfoQueue, (void**)&q))) {
        puts("warstwa debug: brak");
        return;
    }
    UINT64 n = ID3D11InfoQueue_GetNumStoredMessages(q);
    int seen[64], ns = 0, cnt[5] = {0};
    for (UINT64 i = 0; i < n; i++) {
        SIZE_T s = 0;
        ID3D11InfoQueue_GetMessage(q, i, NULL, &s);
        D3D11_MESSAGE* m = malloc(s);
        ID3D11InfoQueue_GetMessage(q, i, m, &s);
        cnt[m->Severity]++;
        int k = 0;
        while (k < ns && seen[k] != m->ID)
            k++;
        if (k == ns && ns < 64 && m->Severity <= D3D11_MESSAGE_SEVERITY_WARNING) {
            seen[ns++] = m->ID;
            printf("  debug: %s\n", m->pDescription);
        }
        free(m);
    }
    printf("warstwa debug: uszkodzenia %d, bledy %d, ostrzezenia %d, informacje %d\n", cnt[0], cnt[1], cnt[2], cnt[3]);
    ID3D11InfoQueue_Release(q);
}

int main(int ac, char** av) {
    if (ac < 4)
        return 9;
    if (!rt_init(av[1])) {
        puts("rt_init");
        return 1;
    }
    char nm[300];
    FILE* m = fopen(av[2], "rb");
    int h[6];
    if (!m || fread(h, 4, 6, m) != 6)
        return 2;
    sx = h[1];
    sy = h[2];
    knv = h[3];
    kni = h[4];
    rt.nc = h[5];
    kv = malloc(knv * 16);
    ki = malloc(kni * 4);
    fread(kv, 16, knv, m);
    fread(ki, 4, kni, m);
    fread(rt.C, 16, 16, m);
    fread(bg, 2, 640 * 480, m);
    fclose(m);
    if (getenv("SX"))
        sx = atoi(getenv("SX"));
    if (getenv("SY"))
        sy = atoi(getenv("SY"));
    kz = malloc(knv * 4);
    for (int i = 0; i < knv; i++)
        kz[i] = kv[i * 4 + 2];
    if (ac > 4) {
        m = fopen(av[4], "rb");
        float* t = malloc(knv * 16);
        fread(h, 4, 6, m);
        fread(t, 16, knv, m);
        fclose(m);
        for (int i = 0; i < knv; i++)
            kz[i] = t[i * 4 + 2];
        free(t);
    }
    if (getenv("BLYSK")) {
        RtDyn* D = &dyn[nd++];
        sscanf(getenv("BLYSK"), "%f,%f,%f", &D->P[0], &D->P[1], &D->P[2]);
        D->K = getenv("BLYSKK") ? (float)atof(getenv("BLYSKK")) : 1;
        D->M = 1.6f;
        D->R = 1300;
        D->C[0] = 1;
        D->C[1] = .72f;
        D->C[2] = .42f;
        memcpy(rt_flP, D->P, 12);
        rt_flK = D->K;
        rt_flM = 1.6f;
        rt_flR = 1300;
    }
    if (getenv("OGIEN")) {
        RtDyn* D = &dyn[nd++];
        sscanf(getenv("OGIEN"), "%f,%f,%f", &D->P[0], &D->P[1], &D->P[2]);
        D->K = 1;
        D->M = .7f;
        D->R = 650;
        D->C[0] = 1;
        D->C[1] = .6f;
        D->C[2] = .25f;
        rt_og[0] = *D;
    }
    for (int k = 0; k < 3; k++) {
        amb[k] = .627f * .35f * rt.ot;
    }
    dcol = .941f * rt.kd;
    {
        float d[3] = {-.4f, -.6f, .7f}, l = sqrtf(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
        for (int k = 0; k < 3; k++)
            dir[k] = d[k] / l;
    }
    {
        static WORD b2[640 * 480];
        for (int i = 0; i < 2; i++) {
            memcpy(b2, bg, sizeof bg);
            memcpy(rt.mv, kv, knv * 16);
            memcpy(rt.mi, ki, kni * 4);
            rt.nv = knv;
            rt.ni = kni;
            rt_ncz = 0;
            rt_frame(b2, 1280, sx, sy);
        }
        memcpy(bg, b2, sizeof bg);
    }
    float s = getenv("SKALA") ? (float)atof(getenv("SKALA")) : 3;
    int ms = getenv("MSAA") ? atoi(getenv("MSAA")) : 4;
    TW = (int)(640 * s);
    TH = (int)(480 * s);
    float *W = malloc(knv * 12), *N = malloc(knv * 12);
    for (int i = 0; i < knv; i++)
        rt_unproj(kv[i * 4], kv[i * 4 + 1], rt.orto ? kv[i * 4 + 2] : -kv[i * 4 + 2], W + i * 3);
    normals(W, N);
    GV *g0 = calloc(knv, sizeof(GV)), *g1;
    static float mv[16][RT_MAXL];
    for (int i = 0; i < rt.nc; i++)
        for (int l = 0; l < rt.nl; l++)
            mv[i][l] = rt_model(l, rt.C[i]);
    for (int i = 0; i < knv; i++) {
        g0[i].x = kv[i * 4] - sx;
        g0[i].y = kv[i * 4 + 1] - sy;
        g0[i].z = kz[i];
        g0[i].rhw = rt.orto ? 1 : 1 / kz[i];
    }
    g1 = malloc(knv * sizeof(GV));
    memcpy(g1, g0, knv * sizeof(GV));
    int* own = malloc(knv * 4);
    for (int i = 0; i < knv; i++) {
        float *w = W + i * 3, bd = 1e30f;
        int b = 0;
        for (int j = 0; j < rt.nc; j++) {
            float dx = rt.C[j][0] - w[0], dy = rt.C[j][1] - w[1], d = dx * dx + dy * dy;
            if (d < bd) {
                bd = d;
                b = j;
            }
        }
        own[i] = b;
        g0[i].c = lit(w, N + i * 3, rt.C[b], mv[b], 1);
        g1[i].c = lit(w, N + i * 3, NULL, NULL, 0);
    }

    ID3D11Device* d = rt.dev;
    D3D11_TEXTURE2D_DESC t = {0};
    t.Width = TW;
    t.Height = TH;
    t.MipLevels = t.ArraySize = 1;
    t.Format = DXGI_FORMAT_R8G8B8A8_UNORM;
    t.SampleDesc.Count = ms;
    t.BindFlags = D3D11_BIND_RENDER_TARGET;
    CK(ID3D11Device_CreateTexture2D(d, &t, NULL, &tg));
    CK(ID3D11Device_CreateRenderTargetView(d, (ID3D11Resource*)tg, NULL, &rtv));
    D3D11_TEXTURE2D_DESC t2 = t;
    t2.Format = getenv("D16") ? DXGI_FORMAT_D16_UNORM : DXGI_FORMAT_D24_UNORM_S8_UINT;
    t2.BindFlags = D3D11_BIND_DEPTH_STENCIL;
    CK(ID3D11Device_CreateTexture2D(d, &t2, NULL, &dep));
    CK(ID3D11Device_CreateDepthStencilView(d, (ID3D11Resource*)dep, NULL, &dsv));
    t.SampleDesc.Count = 1;
    CK(ID3D11Device_CreateTexture2D(d, &t, NULL, &rs));
    t.BindFlags = 0;
    t.Usage = D3D11_USAGE_STAGING;
    t.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
    CK(ID3D11Device_CreateTexture2D(d, &t, NULL, &stg));
    if (ms == 1) {
        rs = tg;
    }
    ID3DBlob* b = sh("vs", "vs_5_0");
    CK(ID3D11Device_CreateVertexShader(d, ID3D10Blob_GetBufferPointer(b), ID3D10Blob_GetBufferSize(b), NULL, &gvs));
    D3D11_INPUT_ELEMENT_DESC e[3] = {{"POSITION", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 0},
        {"COLOR", 0, DXGI_FORMAT_B8G8R8A8_UNORM, 0, 16}, {"Z", 0, DXGI_FORMAT_R32_FLOAT, 0, 20}};
    CK(ID3D11Device_CreateInputLayout(d, e, 3, ID3D10Blob_GetBufferPointer(b), ID3D10Blob_GetBufferSize(b), &gil));
    b = sh("fs", "vs_5_0");
    CK(ID3D11Device_CreateVertexShader(d, ID3D10Blob_GetBufferPointer(b), ID3D10Blob_GetBufferSize(b), NULL, &gfs));
    b = sh("ps", "ps_5_0");
    CK(ID3D11Device_CreatePixelShader(d, ID3D10Blob_GetBufferPointer(b), ID3D10Blob_GetBufferSize(b), NULL, &gps));
    b = sh("bg", "ps_5_0");
    CK(ID3D11Device_CreatePixelShader(d, ID3D10Blob_GetBufferPointer(b), ID3D10Blob_GetBufferSize(b), NULL, &gbg));
    D3D11_BUFFER_DESC bd = {knv * 24, D3D11_USAGE_DYNAMIC, D3D11_BIND_VERTEX_BUFFER, D3D11_CPU_ACCESS_WRITE};
    CK(ID3D11Device_CreateBuffer(d, &bd, NULL, &gvb));
    D3D11_BUFFER_DESC bi = {kni * 4, D3D11_USAGE_IMMUTABLE, D3D11_BIND_INDEX_BUFFER};
    D3D11_SUBRESOURCE_DATA si = {ki};
    CK(ID3D11Device_CreateBuffer(d, &bi, &si, &gib));
    D3D11_BUFFER_DESC bc = {32, D3D11_USAGE_DEFAULT, D3D11_BIND_CONSTANT_BUFFER};
    CK(ID3D11Device_CreateBuffer(d, &bc, NULL, &gcb));
    {
        DWORD* px = malloc(640 * 480 * 4);
        for (int i = 0; i < 640 * 480; i++)
            px[i] = 0xFF000000 | (bg[i] & 31) * 255 / 31 << 16 | (bg[i] >> 5 & 63) * 255 / 63 << 8 |
                    (bg[i] >> 11) * 255 / 31;
        gbs = rt_tex(DXGI_FORMAT_R8G8B8A8_UNORM, 640, 480, px, 2560, NULL);
    }
    D3D11_DEPTH_STENCIL_DESC ds = {TRUE, D3D11_DEPTH_WRITE_MASK_ALL, D3D11_COMPARISON_LESS_EQUAL};
    CK(ID3D11Device_CreateDepthStencilState(d, &ds, &gds));
    D3D11_RASTERIZER_DESC rd = {D3D11_FILL_SOLID, D3D11_CULL_NONE};
    rd.DepthClipEnable = rd.MultisampleEnable = TRUE;
    CK(ID3D11Device_CreateRasterizerState(d, &rd, &grs));

    game(g0, .55f);
    _snprintf(nm, 300, "%s_przed.bmp", av[3]);
    BYTE* p0 = shot(nm);
    game(g1, .55f);
    _snprintf(nm, 300, "%s_bez.bmp", av[3]);
    shot(nm);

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
        RtLight* L = &rt.L[l];
        PmLamp* o = &lv.L[l];
        float mx = max(L->c[0], max(L->c[1], L->c[2]));
        memcpy(o->p, L->p, 12);
        o->r = L->r;
        for (int k = 0; k < 3; k++)
            o->c[k] = L->c[k] / mx;
        o->src = L->s;
        memcpy(o->d, L->d, 12);
        o->c0 = L->c0;
        o->c1 = L->c1;
        o->m = L->m;
        o->cien = L->cien;
    }
    double fm = free_space();
    CK(pm_init(rt.dev, rt.ctx, &lv));
    PmDyn pd[4];
    for (int i = 0; i < nd; i++) {
        memcpy(pd[i].p, dyn[i].P, 12);
        pd[i].r = dyn[i].R;
        for (int k = 0; k < 3; k++)
            pd[i].c[k] = dyn[i].C[k] * 3.5f * dyn[i].K * dyn[i].M;
        pd[i].src = 3;
    }

    // The recording has no draw boundaries: cut it where the vertex ranges do not overlap and the model changes.
    static int cv[512], ci[512], cn;
    static float zb[512];
    float zerr = 0;
    int zbad = 0;
    WORD* w16 = malloc(kni * 2);
    int nt = kni / 3;
    DWORD *lo = malloc((nt + 1) * 4), hi = 0;
    lo[nt] = knv;
    for (int q = nt - 1; q >= 0; q--)
        lo[q] = min(lo[q + 1], min(ki[q * 3], min(ki[q * 3 + 1], ki[q * 3 + 2])));
    {
        float zl = 0;
        int ol = -1;
        for (int q = 0; q < nt; q++) {
            int f = ki[q * 3], o = own[f];
            float z = rt.orto ? kv[f * 4 + 2] + 1200 * kz[f] : 0;
            if (!q || (lo[q] > hi && (rt.orto ? fabsf(z - zl) > .01f : o != ol || q * 3 - ci[cn - 1] > 60000))) {
                cv[cn] = q ? lo[q] : 0;
                zb[cn] = z;
                ci[cn++] = q * 3;
                zl = z;
                ol = o;
            }
            for (int j = 0; j < 3; j++)
                hi = max(hi, ki[q * 3 + j]);
        }
    }
    cv[cn] = knv;
    ci[cn] = kni;
    for (int c = 0; c < cn; c++)
        for (int i = ci[c]; i < ci[c + 1]; i++) {
            w16[i] = (WORD)(ki[i] - cv[c]);
            if (rt.orto) {
                int v = ki[i];
                float e = fabsf(kv[v * 4 + 2] + 1200 * kz[v] - zb[c]);
                if (e > zerr)
                    zerr = e;
                zbad += e > .5f;
            }
        }
    D3D11_QUERY_DESC qd = {D3D11_QUERY_TIMESTAMP};
    for (int i = 0; i < 7; i++)
        CK(ID3D11Device_CreateQuery(d, &qd, &g_ts[i]));
    ID3D11Query *dj, *tb, *te;
    CK(ID3D11Device_CreateQuery(d, &qd, &tb));
    CK(ID3D11Device_CreateQuery(d, &qd, &te));
    qd.Query = D3D11_QUERY_TIMESTAMP_DISJOINT;
    CK(ID3D11Device_CreateQuery(d, &qd, &dj));
    int nrep = getenv("POMIAR") ? atoi(getenv("POMIAR")) : 1, nok = 0;
    static double T[8][2000], TA[2000], TD[2000], TC[2000];
    GV* g2 = malloc(knv * sizeof(GV));
    int flat = 0;
    D3D11_VIEWPORT vp = {.5f, .5f, (float)TW, (float)TH, 0, 1};
    BYTE* p1 = NULL;
    int cold = getenv("NOWE") != NULL, skip = getenv("POMIN") ? atoi(getenv("POMIN")) : -1;
    for (int r = 0; r < nrep; r++) {
        if (cold)
            memset(pm.key, 0, sizeof pm.key);
        double a = now();
        pm_begin(sx, sy, pd, nd);
        static int B[512];
        for (int c = 0; c < cn; c++)
            B[c] = c == skip ? 0
                             : pm_add((BYTE*)(g1 + cv[c]), sizeof(GV), cv[c + 1] - cv[c], w16 + ci[c],
                                   ci[c + 1] - ci[c], 16, -1200, zb[c]);
        double z = now();
        TA[r] = z - a;
        if (!r && getenv("SWIAT")) {
            FILE* w = fopen(getenv("SWIAT"), "wb");
            int nn[3] = {cn, pm.nv, pm.ni};
            fwrite(nn, 4, 3, w);
            fwrite(cv, 4, cn + 1, w);
            fwrite(ci, 4, cn + 1, w);
            fwrite(pm.v, sizeof(PmV), pm.nv, w);
            fwrite(pm.ix, 4, pm.ni, w);
            fclose(w);
        }
        if (!r && getenv("GDZIE"))
            printf("kamera: %.2f %.2f %.2f, os z %.4f %.4f %.4f\n", pm.a1[0], pm.a1[1], pm.a1[2], pm.az[0], pm.az[1],
                pm.az[2]);
        if (!r && getenv("GDZIE"))
            for (int l = 0; l < lv.nl; l++)
                printf("lampa %d: %.0f,%.0f,%.0f zasieg %.0f moc %.1f\n", l, lv.L[l].p[0], lv.L[l].p[1], lv.L[l].p[2],
                    lv.L[l].r, lv.L[l].m);
        if (!r && getenv("GDZIE"))
            for (int c = 0; c < cn; c++) {
                float a[5] = {1e9f, 1e9f, 1e9f, 1e9f, 1e9f}, b[5] = {-1e9f, -1e9f, -1e9f, -1e9f, -1e9f};
                for (int i = cv[c]; i < cv[c + 1]; i++)
                    for (int k = 0; k < 5; k++) {
                        float q = k < 3 ? pm.v[i].w[k] : k == 3 ? pm.v[i].x - sx : pm.v[i].y - sy;
                        a[k] = min(a[k], q);
                        b[k] = max(b[k], q);
                    }
                printf("rysowanie %d: swiat %.0f..%.0f %.0f..%.0f %.0f..%.0f ekran %.0f..%.0f %.0f..%.0f\n", c, a[0],
                    b[0], a[1], b[1], a[2], b[2], a[3], b[3], a[4], b[4]);
            }
        memcpy(g2, g1, knv * sizeof(GV));
        flat = 0;
        for (int c = 0; c < cn; c++) {
            if (!B[c]) {
                flat++;
                continue;
            }
            for (int i = cv[c]; i < cv[c + 1]; i++)
                g2[i].c = 0xFF000000 | B[c] * 0x10101;
        }
        TC[r] = now() - z;
        game(g2, .55f);
        if (r == nrep - 1) {
            _snprintf(nm, 300, "%s_plaski.bmp", av[3]);
            shot(nm);
        }
        ID3D11DeviceContext_Begin(rt.ctx, (ID3D11Asynchronous*)dj);
        ID3D11DeviceContext_End(rt.ctx, (ID3D11Asynchronous*)tb);
        g_qon = 1;
        a = now();
        HRESULT hr = pm_draw(rtv, getenv("GDEPTH") ? dsv : NULL, &vp);
        TD[r] = now() - a;
        g_qon = 0;
        ID3D11DeviceContext_End(rt.ctx, (ID3D11Asynchronous*)te);
        ID3D11DeviceContext_End(rt.ctx, (ID3D11Asynchronous*)dj);
        CK(hr);
        if (r == nrep - 1) {
            _snprintf(nm, 300, "%s_po.bmp", av[3]);
            p1 = shot(nm);
        }
        D3D11_QUERY_DATA_TIMESTAMP_DISJOINT q;
        UINT64 u[9];
        while (ID3D11DeviceContext_GetData(rt.ctx, (ID3D11Asynchronous*)dj, &q, sizeof q, 0) == S_FALSE)
            Sleep(0);
        ID3D11Query* Q[9] = {tb, g_ts[0], g_ts[1], g_ts[2], g_ts[3], g_ts[4], g_ts[5], g_ts[6], te};
        for (int i = 0; i < 9; i++)
            while (ID3D11DeviceContext_GetData(rt.ctx, (ID3D11Asynchronous*)Q[i], &u[i], 8, 0) == S_FALSE)
                Sleep(0);
        if (!q.Disjoint) {
            for (int i = 0; i < 7; i++)
                T[i][nok] = (u[i + 1] - u[i]) * 1000. / q.Frequency;
            T[7][nok++] = (u[8] - u[0]) * 1000. / q.Frequency;
        }
    }
    static const char* NM[8] = {"zapis buforow", "mapy cieni", "G-buffer", "widocznosc sceny", "swiatlo i cienie",
        "wlasna glebia", "nalozenie", "RAZEM"};
    printf(
        "%s: %d wierzch, %d trojkatow, %d rysowan (bez podmiany %d), %dx%d MSAA %d, blad glebi %.2f (rogow trojkatow ponad 0.5: %d), sklejanie od nowa %d, do map cieni %d trojkatow w %d scianach\n",
        av[2], knv, kni / 3, cn, flat, TW, TH, ms, zerr, zbad, pm.nweld, pm.smtri, pm.smface);
    for (int i = 0; i < 8 && nok; i++) {
        qsort(T[i], nok, 8, cmpf);
        printf("  %-18s min %.3f  mediana %.3f  p90 %.3f ms\n", NM[i], T[i][0], T[i][nok / 2], T[i][nok * 9 / 10]);
    }
    printf("  trojkatow w module %d, sklejanie od nowa %d\n", pm.ni / 3, pm.nweld);
    printf("  przestrzen adresowa modulu %.0f MB\n", fm - free_space());
    printf("  CPU pm_add: pierwsza %.2f ms", TA[0]);
    qsort(TA, nrep, 8, cmpf);
    qsort(TD, nrep, 8, cmpf);
    qsort(TC, nrep, 8, cmpf);
    printf(" (kopia wierzcholkow z szarym kolorem: min %.2f, mediana %.2f ms)", TC[0], TC[nrep / 2]);
    printf(", min %.2f, mediana %.2f ms; CPU pm_draw min %.2f, mediana %.2f ms\n", TA[0], TA[nrep / 2], TD[0],
        TD[nrep / 2]);
    if (getenv("PROBY")) {
#define ADD(c)                                                                                                         \
    pm_add((BYTE*)(g1 + cv[c]), sizeof(GV), cv[(c) + 1] - cv[c], w16 + ci[c], ci[(c) + 1] - ci[c], 16, -1200, zb[c])
        ID3D11DepthStencilView* gd = getenv("GDEPTH") ? dsv : NULL;
        int half = cn / 2, n = 0, k;
        HRESULT a, b;
        game(g2, .55f);
        pm_begin(sx, sy, pd, nd);
        for (int c = 0; c < half; c++)
            ADD(c);
        a = pm_draw(rtv, gd, &vp);
        for (int c = half; c < cn; c++)
            ADD(c);
        b = pm_draw(rtv, gd, &vp);
        _snprintf(nm, 300, "%s_dwa.bmp", av[3]);
        BYTE* p2 = shot(nm);
        double s = 0;
        int big = 0;
        for (int i = 0; i < TW * TH * 4; i++) {
            int e = abs(p1[i] - p2[i]);
            s += e;
            big += e > 24;
        }
        printf(
            "dwa nalozenia: %08lX %08lX, trzecie puste %08lX, skladowych rozniacych sie >24: %d (cienie drugiej polowy na pierwszej)\n",
            a, b, pm_draw(rtv, gd, &vp), big);
        pm_begin(sx, sy, pd, nd);
        for (k = 0; k < 64; k++)
            for (int c = 0; c < cn; c++)
                n += !ADD(c);
        printf("przepelnienie: odrzucone %d, wierzch %d, indeksy %d, rysowanie %08lX\n", n, pm.nv, pm.ni,
            pm_draw(rtv, gd, &vp));
        GV bad[300];
        memcpy(bad, g1, sizeof bad);
        WORD bi[300];
        for (int i = 0; i < 300; i++)
            bi[i] = (WORD)i;
        pm_begin(sx, sy, pd, nd);
        bad[7].rhw = 0;
        int r0 = pm_add((BYTE*)bad, sizeof(GV), 300, bi, 300, 16, -1200, zb[0]);
        bad[7] = bad[8];
        *(DWORD*)&bad[7].x = 0x7FC00000;
        int r1 = pm_add((BYTE*)bad, sizeof(GV), 300, bi, 300, 16, -1200, zb[0]);
        bad[7].x = 1e30f;
        int r2 = pm_add((BYTE*)bad, sizeof(GV), 300, bi, 300, 16, -1200, zb[0]);
        bi[5] = 300;
        int r3 = pm_add((BYTE*)bad, sizeof(GV), 300, bi, 300, 16, -1200, zb[0]);
        printf("zle dane: rhw=0 -> %d, NaN -> %d, 1e30 -> %d, indeks poza zakresem -> %d, rysowanie %08lX\n", r0, r1,
            r2, r3, pm_draw(rtv, gd, &vp));
        printf(
            "brak celu %08lX, zerowy viewport %08lX\n", pm_draw(NULL, gd, &vp), pm_draw(rtv, gd, &(D3D11_VIEWPORT){0}));
        pm_free();
        printf("po zwolnieniu: pm_add %d, pm_draw %08lX\n", ADD(0), pm_draw(rtv, gd, &vp));
        ID3D11Device_AddRef(d);
        ULONG c0 = ID3D11Device_Release(d);
        DXGI_ADAPTER_DESC ad;
        (void)ad;
        for (k = 0; k < 30; k++) {
            if (FAILED(a = pm_init(rt.dev, rt.ctx, &lv)))
                break;
            pm_begin(sx, sy, pd, nd);
            for (int c = 0; c < cn; c++)
                ADD(c);
            if (FAILED(a = pm_draw(rtv, gd, &vp)))
                break;
            pm_free();
        }
        ID3D11DeviceContext_ClearState(rt.ctx);
        ID3D11DeviceContext_Flush(rt.ctx);
        ID3D11Device_AddRef(d);
        printf("init/free %d razy, %08lX, referencje urzadzenia %lu -> %lu\n", k, a, c0, ID3D11Device_Release(d));
        lv.dep = NULL;
        printf("plansza bez glebi: %08lX\n", pm_init(rt.dev, rt.ctx, &lv));
        if (getenv("PMDEBUG"))
            debug_messages(d);
        return 0;
    }
    if (getenv("PMDEBUG"))
        debug_messages(d);
    pm_free();
    return 0;
}
