// rtlib.h - swiatlo na tle planszy liczone na karcie (Direct3D 11, compute shader rt.hlsl -> rt_cs.h)
// rt_init(plik .g17l) raz; rt_frame(bufor RGB565 640x480, pitch, przewiniecie) co klatke, zaraz po narysowaniu tla.
// Kazdy blad wylacza swiatlo (rt_on = 0), gra rysuje wtedy zwykle tlo.
#define COBJMACROS
#include <d3d11.h>
#include <dxgi.h>
#pragma comment(lib, "dxgi.lib")
#pragma comment(lib, "dxguid.lib")
#include "rt_cs.h"
#include "rt_cs2.h"
#include "rt_cs3.h"
#include "sm_vs.h"
#include "sm_ps.h"
#pragma comment(lib, "d3d11.lib")
#define RT_MAXL 32
typedef struct { float m0[4], m1[4], m2[4], i0[4], i1[4], i2[4], prm[4]; int scr[4], dim[4]; float Lp[RT_MAXL][4], Lc[RT_MAXL][4], Ld[RT_MAXL][4], Lx[RT_MAXL][4], Cs[16][4], Lk[RT_MAXL][4]; int Pq[4]; float Oz[4]; } RtCB;
typedef struct { float p[3], c[3], m, r, s, d[3], c0, c1, g, cien; } RtLight;   // cien: sila cieni od lampy, 0 w pliku = pelne   // 64 bajty, jak w pliku
static DWORD rt_K[640*480], rt_G[640*480]; static WORD rt_O[640*480];   // ostatnia klatka: mnoznik, dodatek, to co wpisane do gry
static struct { int on, w, h, nl, csx, csy, nc; float* dep; float C[16][4]; float M[9], T[3], S, za, zb, gz, ot, kd; int orto; float oz[2], mz[2], cienbl; RtLight L[RT_MAXL];
    ID3D11Device* dev; ID3D11DeviceContext* ctx; ID3D11ComputeShader *cs, *cs2, *cs3; ID3D11Buffer *ba, *bb, *st; ID3D11UnorderedAccessView *uba, *ubb, *ust; int pre; ID3D11Buffer* cb;
    ID3D11Texture2D *bg, *out, *stage; ID3D11ShaderResourceView *sbg, *sdep, *sgn; ID3D11UnorderedAccessView* uout; unsigned frame;
    // trojkaty postaci: zbierane w klatce N (ms), rzucaja cien w klatce N+1
    float* mv; DWORD* mi; int nv, ni, mesh; ID3D11Buffer *vb, *ib, *fcb; ID3D11VertexShader* vs; ID3D11PixelShader* ps; ID3D11InputLayout* il;
    ID3D11Texture2D *smt, *smd; ID3D11RenderTargetView* rtv[RT_MAXL*6]; ID3D11DepthStencilView* dsv[RT_MAXL*6]; ID3D11ShaderResourceView* ssm; ID3D11RasterizerState* rs; } rt;
#define RT_MV 600000
#define RT_MI 1800000
#define RT_SM 512
// czesci siatki (jedno wywolanie rysowania gry) z kula obejmujaca w swiecie: sciana mapy cieni rysuje tylko te, ktore moze widziec
static struct { int i0, ni; float c[3], r; } rt_cz[512]; static int rt_ncz, rt_dr, rt_drw;   // rt_dr: trojkaty narysowane do map, rt_drw: tyle byloby bez wybierania
static void rt_czesc(int v0, int nv, int i0, int ni);
// widocznosc lampy l z punktu P swiata (0..1): promienie do 5 punktow kuli swiatla po mapie glebi, jak w rt.hlsl (dla modeli w grze)
static float rt_sqrt(float x) { float r; __asm { fld x } __asm { fsqrt } __asm { fstp r } return r; }
static void rt_proj(const float* w, float* o) { float a[3] = {w[0] * rt.S, w[2] * rt.S, w[1] * rt.S}, v[3]; for (int i = 0; i < 3; i++) v[i] = rt.M[i*3] * a[0] + rt.M[i*3+1] * a[1] + rt.M[i*3+2] * a[2] + rt.T[i];
    if (rt.orto) { o[0] = v[0] + rt.csx; o[1] = v[1] + rt.csy; o[2] = v[2]; return; }   // rzut rownolegly (np. 01__port_heavy): piksel tla wprost
    o[0] = (-v[0] / v[2] + 1) * 320 + rt.csx; o[1] = (v[1] / v[2] + 1) * 240 + rt.csy; o[2] = v[2]; }
static float rt_vis(int l, const float* P) {
    if (!rt.dep || l < 0 || l >= rt.nl) return 1; const RtLight* L = &rt.L[l]; static const float J[5][3] = {{0,0,0},{.7f,.2f,-.4f},{-.6f,.5f,.3f},{.2f,-.7f,.5f},{-.3f,-.4f,-.7f}};
    float zpw = rt.S * rt_sqrt(rt.M[6] * rt.M[6] + rt.M[7] * rt.M[7] + rt.M[8] * rt.M[8]); int ok = 0;
    float a0[3]; rt_proj(P, a0);
    for (int s = 0; s < 5; s++) { float Q[3], a1[3]; for (int i = 0; i < 3; i++) Q[i] = L->p[i] + J[s][i] * L->s; rt_proj(Q, a1);
        float len = rt_sqrt((a1[0] - a0[0]) * (a1[0] - a0[0]) + (a1[1] - a0[1]) * (a1[1] - a0[1])); int st = (int)(len / 2); if (st < 2) st = 2; if (st > 160) st = 160; int hit = 0;
        for (int k = 1; k < st && !hit; k++) { float t = (k + 0.5f) / st; if (t >= 0.97f) break; float W[3], pr[3]; for (int i = 0; i < 3; i++) W[i] = P[i] + (Q[i] - P[i]) * t; rt_proj(W, pr);
            int x = (int)(pr[0] + 0.5f), y = (int)(pr[1] + 0.5f); if (x < 0 || y < 0 || x >= rt.w || y >= rt.h) continue; float sd = rt.dep[y * rt.w + x]; if (sd <= 0) continue;
            float dd = ((sd - rt.za) / rt.zb - pr[2]) / zpw; float lim = 5 + (k * 0.3f < 4 ? k * 0.3f : 4); if (dd > lim && dd < 70) hit = 1; }
        ok += !hit; }
    return ok / 5.f;
}
static float rt_exp(float x) { float t = 1 + x / 256; if (t < 0) return 0; for (int i = 0; i < 8; i++) t *= t; return t; }
// lampa planszy na postaci tak jak na ziemi (rt.hlsl: stozek, slabniecie, zaslanianie). s: kula modelu (srodek, promien). Zwraca mnoznik koloru, ktory rt_add_omni wpisal do swiatel gry;
// gra sama liczy na wierzcholku 1 - (D/r)^2 i kat padania, wiec jej slabniecie jest tu wydzielone. 0.57 = JASN 1.45 x typowe wzmocnienie ziemi 0.39.
static float rt_model(int l, const float* s) {
    const RtLight* L = &rt.L[l]; float d[3], D2 = 0; for (int i = 0; i < 3; i++) { d[i] = L->p[i] - s[i]; D2 += d[i] * d[i]; } float q = D2 / (L->r * L->r); if (q >= 1) return 0;
    float k = 1; if ((L->d[0] || L->d[1] || L->d[2]) && L->c0 > 0) { k = 0; for (int h = -1; h <= 1; h++) { float z = d[2] - h * .6f * s[3], D = rt_sqrt(d[0]*d[0] + d[1]*d[1] + z*z) + 1e-3f, cs = -(L->d[0]*d[0] + L->d[1]*d[1] + L->d[2]*z) / D, t = (cs - L->c0) / (L->c1 - L->c0); if (t < 0) t = 0; if (t > 1) t = 1; k += t * t * (3 - 2 * t) / 3; } }   // stozek: srednia z nog, srodka i glowy
    float M = 0.57f * L->m * (1 - q) * (1 - q) / (1 + q / (0.33f * 0.33f)) * k; if (M < 0.004f) return 0;
    float v = rt_vis(l, s); if (L->cien > 0) v = 1 - (1 - v) * L->cien; float g = 1 - q; if (g < .05f) g = .05f;
    float w = .95f * (1 - rt_exp(-M)) / ((L->m > 8 ? 1.f : L->m / 8.f) * .9f * g); return (w < 1 ? w : 1) * v; }   // nigdy jasniej niz samo swiatlo gry (minimalne swiatlo z gory zostaje minimalne)
// jeden wywolany DrawIndexedPrimitive gry (wierzcholki ekranowe x,y,z,rhw; z = -glebia kamery)
static void rt_mesh_add(const BYTE* v, int stride, DWORD n, const WORD* ix, DWORD ni, int sx, int sy) {
    if (!rt.mesh || rt.nv + (int)n > RT_MV || rt.ni + (int)ni > RT_MI) return; int b = rt.nv;
    for (DWORD i = 0; i < n; i++) { const float* p = (const float*)(v + i * stride); float* o = rt.mv + (rt.nv + i) * 4; o[0] = p[0] + sx; o[1] = p[1] + sy; o[2] = rt.orto ? rt.mz[0] * p[2] + rt.mz[1] : p[2]; o[3] = 0; }   // rzut rownolegly: od razu zc
    for (DWORD i = 0; i < ni; i++) rt.mi[rt.ni + i] = b + ix[i]; rt.nv += n; rt.ni += ni; rt_czesc(b, n, rt.ni - ni, ni);
}
static float rt_flP[3], rt_flK, rt_flM, rt_flR;   // blysk (zdefiniowane nizej)
static float RT_FLC[3];
// swiatla chwilowe po lampach planszy: 0 = strzal (rt_fl*), dalej do RT_OG ogni naraz (plomien, wybuch, palacy sie potwor), kazde z wlasnymi cieniami
#define RT_OG 3
typedef struct { float P[3], K, M, R, C[3]; } RtDyn; static RtDyn rt_og[RT_OG];
static RtDyn rt_dyn(int i) { if (i) return rt_og[i - 1]; RtDyn d; memcpy(d.P, rt_flP, 12); d.K = rt_flK; d.M = rt_flM; d.R = rt_flR; memcpy(d.C, RT_FLC, 12); return d; }
static int rt_ndyn(void) { int n = rt_flK > 0.02f; for (int i = 0; i < RT_OG; i++) if (rt_og[i].K > 0.02f) n = i + 2; return rt.nl + n <= RT_MAXL ? n : 0; }
static void rt_mesh_init(void) {
    HRESULT hr; rt.mv = (float*)malloc(RT_MV * 16); rt.mi = (DWORD*)malloc(RT_MI * 4); if (!rt.mv || !rt.mi) return;
    D3D11_BUFFER_DESC b = {0}; b.Usage = D3D11_USAGE_DYNAMIC; b.CPUAccessFlags = D3D11_CPU_ACCESS_WRITE;
    b.ByteWidth = RT_MV * 16; b.BindFlags = D3D11_BIND_VERTEX_BUFFER; if (FAILED(hr = ID3D11Device_CreateBuffer(rt.dev, &b, NULL, &rt.vb))) { rt_log("SWIATLO: cienie postaci: bufor 0x%08lX", hr); return; }
    b.ByteWidth = RT_MI * 4; b.BindFlags = D3D11_BIND_INDEX_BUFFER; if (FAILED(hr = ID3D11Device_CreateBuffer(rt.dev, &b, NULL, &rt.ib))) return;
    b.ByteWidth = 64; b.BindFlags = D3D11_BIND_CONSTANT_BUFFER; if (FAILED(hr = ID3D11Device_CreateBuffer(rt.dev, &b, NULL, &rt.fcb))) return;
    if (FAILED(ID3D11Device_CreateVertexShader(rt.dev, g_sm_vs, sizeof g_sm_vs, NULL, &rt.vs)) || FAILED(ID3D11Device_CreatePixelShader(rt.dev, g_sm_ps, sizeof g_sm_ps, NULL, &rt.ps))) return;
    D3D11_INPUT_ELEMENT_DESC e = {"POSITION", 0, DXGI_FORMAT_R32G32B32A32_FLOAT, 0, 0, D3D11_INPUT_PER_VERTEX_DATA, 0};
    if (FAILED(ID3D11Device_CreateInputLayout(rt.dev, &e, 1, g_sm_vs, sizeof g_sm_vs, &rt.il))) return;
    D3D11_RASTERIZER_DESC rd = {0}; rd.FillMode = D3D11_FILL_SOLID; rd.CullMode = D3D11_CULL_NONE; rd.DepthClipEnable = TRUE; if (FAILED(ID3D11Device_CreateRasterizerState(rt.dev, &rd, &rt.rs))) return;
    int ns = (rt.nl + 1 + RT_OG) * 6; if (ns > RT_MAXL * 6) ns = RT_MAXL * 6; D3D11_TEXTURE2D_DESC d = {0}; d.Width = d.Height = RT_SM; d.MipLevels = 1; d.ArraySize = ns; d.SampleDesc.Count = 1;
    d.Format = DXGI_FORMAT_R32_FLOAT; d.BindFlags = D3D11_BIND_RENDER_TARGET | D3D11_BIND_SHADER_RESOURCE; if (FAILED(hr = ID3D11Device_CreateTexture2D(rt.dev, &d, NULL, &rt.smt))) { rt_log("SWIATLO: cienie postaci: mapy 0x%08lX", hr); return; }
    d.Format = DXGI_FORMAT_D32_FLOAT; d.BindFlags = D3D11_BIND_DEPTH_STENCIL; if (FAILED(ID3D11Device_CreateTexture2D(rt.dev, &d, NULL, &rt.smd))) return;
    for (int s = 0; s < ns; s++) {
        D3D11_RENDER_TARGET_VIEW_DESC rv = {0}; rv.Format = DXGI_FORMAT_R32_FLOAT; rv.ViewDimension = D3D11_RTV_DIMENSION_TEXTURE2DARRAY; rv.Texture2DArray.FirstArraySlice = s; rv.Texture2DArray.ArraySize = 1;
        D3D11_DEPTH_STENCIL_VIEW_DESC dv = {0}; dv.Format = DXGI_FORMAT_D32_FLOAT; dv.ViewDimension = D3D11_DSV_DIMENSION_TEXTURE2DARRAY; dv.Texture2DArray.FirstArraySlice = s; dv.Texture2DArray.ArraySize = 1;
        if (FAILED(ID3D11Device_CreateRenderTargetView(rt.dev, (ID3D11Resource*)rt.smt, &rv, &rt.rtv[s])) || FAILED(ID3D11Device_CreateDepthStencilView(rt.dev, (ID3D11Resource*)rt.smd, &dv, &rt.dsv[s]))) return;
    }
    if (FAILED(ID3D11Device_CreateShaderResourceView(rt.dev, (ID3D11Resource*)rt.smt, NULL, &rt.ssm))) return;
    rt.mesh = 1; rt_log("SWIATLO: cienie postaci z trojkatow: mapy %d x %dx%d", ns, RT_SM, RT_SM);
}
static void rt_mesh_shadows(void) {   // mapy cieni ze zebranych trojkatow (wywolywane z rt_frame, po ustawieniu stalych)
    static const float FF[6][3] = {{1,0,0},{-1,0,0},{0,1,0},{0,-1,0},{0,0,1},{0,0,-1}}, FR[6][3] = {{0,1,0},{0,-1,0},{-1,0,0},{1,0,0},{1,0,0},{-1,0,0}}, FU[6][3] = {{0,0,1},{0,0,1},{0,0,1},{0,0,1},{0,1,0},{0,1,0}};
    D3D11_MAPPED_SUBRESOURCE m; ID3D11DeviceContext* x = rt.ctx; float zero[4] = {0, 0, 0, 0};
    int nlm = rt.nl + rt_ndyn();   // blysk i ognie: po 6 dodatkowych scian
    for (int s = 0; s < nlm * 6; s++) ID3D11DeviceContext_ClearRenderTargetView(x, rt.rtv[s], zero);
    if (!rt.ni) return;
    if (FAILED(ID3D11DeviceContext_Map(x, (ID3D11Resource*)rt.vb, 0, D3D11_MAP_WRITE_DISCARD, 0, &m))) return; memcpy(m.pData, rt.mv, rt.nv * 16); ID3D11DeviceContext_Unmap(x, (ID3D11Resource*)rt.vb, 0);
    if (FAILED(ID3D11DeviceContext_Map(x, (ID3D11Resource*)rt.ib, 0, D3D11_MAP_WRITE_DISCARD, 0, &m))) return; memcpy(m.pData, rt.mi, rt.ni * 4); ID3D11DeviceContext_Unmap(x, (ID3D11Resource*)rt.ib, 0);
    UINT st = 16, of = 0; ID3D11DeviceContext_IASetVertexBuffers(x, 0, 1, &rt.vb, &st, &of); ID3D11DeviceContext_IASetIndexBuffer(x, rt.ib, DXGI_FORMAT_R32_UINT, 0);
    ID3D11DeviceContext_IASetInputLayout(x, rt.il); ID3D11DeviceContext_IASetPrimitiveTopology(x, D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
    ID3D11DeviceContext_VSSetShader(x, rt.vs, NULL, 0); ID3D11DeviceContext_PSSetShader(x, rt.ps, NULL, 0); ID3D11DeviceContext_RSSetState(x, rt.rs);
    ID3D11Buffer* cbs[2] = {rt.cb, rt.fcb}; ID3D11DeviceContext_VSSetConstantBuffers(x, 0, 2, cbs);
    D3D11_VIEWPORT vp = {0, 0, RT_SM, RT_SM, 0, 1}; ID3D11DeviceContext_RSSetViewports(x, 1, &vp);
    rt_dr = rt_drw = 0; int kryte = rt_ncz ? rt_cz[rt_ncz - 1].i0 + rt_cz[rt_ncz - 1].ni : 0;   // indeksy bez opisu czesci (za duzo czesci) rysowane zawsze
    for (int l = 0; l < nlm; l++) for (int f = 0; f < 6; f++) { int s = l * 6 + f; RtDyn dy; if (l >= rt.nl) { dy = rt_dyn(l - rt.nl); if (dy.K <= 0.02f) continue; } const float* lp = l < rt.nl ? rt.L[l].p : dy.P; float lr = l < rt.nl ? rt.L[l].r : dy.R; int nd = 0; static int od[512], il[512];
        for (int k = 0; k < rt_ncz; k++) { float d[3], a = 0, b = 0, w = 0, R = rt_cz[k].r; for (int j = 0; j < 3; j++) { d[j] = rt_cz[k].c[j] - lp[j]; a += d[j] * FF[f][j]; b += d[j] * FR[f][j]; w += d[j] * FU[f][j]; }
            if (l > rt.nl && d[0]*d[0] + d[1]*d[1] + d[2]*d[2] < R * R * .5f) continue;   // plonacy potwor nie zaslania swiatla ognia, ktory go obejmuje
            if (b < 0) b = -b; if (w < 0) w = -w; float q = 1.41422f * R; if (a < -R || b - a > q || w - a > q || d[0]*d[0] + d[1]*d[1] + d[2]*d[2] > (lr + R) * (lr + R)) continue;   // poza ostroslupem sciany albo poza zasiegiem lampy
            if (nd && od[nd-1] + il[nd-1] == rt_cz[k].i0) il[nd-1] += rt_cz[k].ni; else { od[nd] = rt_cz[k].i0; il[nd++] = rt_cz[k].ni; } }
        rt_drw += rt.ni / 3; if (!nd && kryte >= rt.ni) continue;   // mapa juz wyczyszczona, nic nie rzuca cienia w te strone
        if (FAILED(ID3D11DeviceContext_Map(x, (ID3D11Resource*)rt.fcb, 0, D3D11_MAP_WRITE_DISCARD, 0, &m))) return; float* c = (float*)m.pData; memset(c, 0, 64);
        memcpy(c, lp, 12); memcpy(c + 4, FR[f], 12); memcpy(c + 8, FU[f], 12); memcpy(c + 12, FF[f], 12); ID3D11DeviceContext_Unmap(x, (ID3D11Resource*)rt.fcb, 0);
        ID3D11DeviceContext_ClearDepthStencilView(x, rt.dsv[s], D3D11_CLEAR_DEPTH, 1, 0); ID3D11DeviceContext_OMSetRenderTargets(x, 1, &rt.rtv[s], rt.dsv[s]);
        for (int k = 0; k < nd; k++) { ID3D11DeviceContext_DrawIndexed(x, il[k], od[k], 0); rt_dr += il[k] / 3; } if (kryte < rt.ni) { ID3D11DeviceContext_DrawIndexed(x, rt.ni - kryte, kryte, 0); rt_dr += (rt.ni - kryte) / 3; } }
    ID3D11RenderTargetView* nul = NULL; ID3D11DeviceContext_OMSetRenderTargets(x, 1, &nul, NULL);
}
static void rt_log(const char* f, ...);
static void rt_fail(const char* why, HRESULT hr) { rt.on = 0; rt_log("SWIATLO: WYLACZONE - %s (0x%08lX)", why, hr); }
static void rt_inv(const float* m, float* o) {
    float a=m[0],b=m[1],c=m[2],d=m[3],e=m[4],f=m[5],g=m[6],h=m[7],i=m[8],A=e*i-f*h,B=-(d*i-f*g),C=d*h-e*g,D=a*A+b*B+c*C;
    float r[9]={A,-(b*i-c*h),b*f-c*e,B,a*i-c*g,-(a*f-c*d),C,-(a*h-b*g),a*e-b*d}; for(int k=0;k<9;k++) o[k]=r[k]/D;
}
// blysk (strzal, wybuch, ogien): swiatlo chwilowe, pozycja w swiecie, sila 0..1
static float rt_flP[3], rt_flK, rt_flM = 1, rt_flR = 1100; static float RT_FLC[3] = {1.f, .72f, .42f};   // M, R: moc i zasieg (wybuch wiekszy niz strzal)
static int rt_zok(void) { return !rt.orto || rt.oz[0] != 0; }   // czy wiadomo, jak glebia Direct3D gry przechodzi w zc (rzut rownolegly: z pliku, 0 = jeszcze nie)
static float rt_depzc(float x, float y) { int u = (int)x, v = (int)y; if (!rt.dep || u < 0 || v < 0 || u >= rt.w || v >= rt.h || rt.dep[v * rt.w + u] <= 0) return 0; return (rt.dep[v * rt.w + u] - rt.za) / rt.zb; }
static float rt_hwzc(float z, float x, float y) { if (!rt.orto) return -z; if (rt.oz[0] != 0) { float h = (rt.oz[0] * z + rt.oz[1]) * 1.41421f; if (h < 50) h = 50; if (h > 160) h = 160; return y + 1.41421f * h; } /* efekt: wysokosc nad ziemia z glebi, pilnowana w granicach 50..160 */ return rt_depzc(x, y) + 20; }   // z Direct3D gry -> zc
static void rt_unproj(float x, float y, float zc, float* w) {   // jak unproj w rt.hlsl: piksel tla + zc -> swiat
    float I[9]; rt_inv(rt.M, I); float sx = x - rt.csx, sy = y - rt.csy; float X = rt.orto ? sx : -(sx / 320 - 1) * zc, Y = rt.orto ? sy : -(1 - sy / 240) * zc; float q[3] = {X - rt.T[0], Y - rt.T[1], zc - rt.T[2]}, a[3];
    for (int i = 0; i < 3; i++) a[i] = I[i*3] * q[0] + I[i*3+1] * q[1] + I[i*3+2] * q[2]; w[0] = a[0] / rt.S; w[1] = a[2] / rt.S; w[2] = a[1] / rt.S; }
static void rt_czesc(int v0, int nv, int i0, int ni) {   // kula z prostopadloscianu ekran x glebia (8 rogow przeniesionych do swiata; zbior wypukly, wiec obejmuje wszystko)
    if (rt_ncz >= 512 || nv < 1 || (rt_ncz && rt_cz[rt_ncz-1].i0 + rt_cz[rt_ncz-1].ni != i0) || (!rt_ncz && i0)) return; float lo[3] = {1e9f, 1e9f, 1e9f}, hi[3] = {-1e9f, -1e9f, -1e9f}, a[3] = {1e9f, 1e9f, 1e9f}, b[3] = {-1e9f, -1e9f, -1e9f}, r = 0;
    for (int i = 0; i < nv; i++) { const float* p = rt.mv + (v0 + i) * 4; for (int k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; } }
    for (int c = 0; c < 8; c++) { float W[3], z = c & 4 ? hi[2] : lo[2]; rt_unproj(c & 1 ? hi[0] : lo[0], c & 2 ? hi[1] : lo[1], rt.orto ? z : -z, W); for (int k = 0; k < 3; k++) { if (W[k] < a[k]) a[k] = W[k]; if (W[k] > b[k]) b[k] = W[k]; } }
    for (int k = 0; k < 3; k++) { rt_cz[rt_ncz].c[k] = (a[k] + b[k]) * .5f; r += (b[k] - a[k]) * (b[k] - a[k]); } rt_cz[rt_ncz].r = rt_sqrt(r) * .5f + 1; rt_cz[rt_ncz].i0 = i0; rt_cz[rt_ncz++].ni = ni; }
static ID3D11ShaderResourceView* rt_tex(DXGI_FORMAT fm, int w, int h, const void* px, int pitch, ID3D11Texture2D** keep) {
    D3D11_TEXTURE2D_DESC d = {0}; d.Width = w; d.Height = h; d.MipLevels = 1; d.ArraySize = 1; d.Format = fm; d.SampleDesc.Count = 1;
    d.Usage = px ? D3D11_USAGE_IMMUTABLE : D3D11_USAGE_DEFAULT; d.BindFlags = D3D11_BIND_SHADER_RESOURCE;
    D3D11_SUBRESOURCE_DATA s = {px, pitch, 0}; ID3D11Texture2D* t; ID3D11ShaderResourceView* v = NULL; HRESULT hr;
    if (FAILED(hr = ID3D11Device_CreateTexture2D(rt.dev, &d, px ? &s : NULL, &t))) { rt_fail("tekstura", hr); return NULL; }
    if (FAILED(hr = ID3D11Device_CreateShaderResourceView(rt.dev, (ID3D11Resource*)t, NULL, &v))) rt_fail("widok tekstury", hr);
    if (keep) *keep = t; else ID3D11Texture2D_Release(t); return v;
}
// zwolnienie wszystkiego (przed wczytaniem innej planszy); po nim rt_init od nowa
#define RT_REL(T, x) if (x) { T##_Release(x); x = NULL; }
static void rt_free(void) {
    if (rt.ctx) { ID3D11DeviceContext_ClearState(rt.ctx); ID3D11DeviceContext_Flush(rt.ctx); }
    for (int s = 0; s < RT_MAXL * 6; s++) { RT_REL(ID3D11RenderTargetView, rt.rtv[s]); RT_REL(ID3D11DepthStencilView, rt.dsv[s]); }
    RT_REL(ID3D11ShaderResourceView, rt.ssm); RT_REL(ID3D11Texture2D, rt.smt); RT_REL(ID3D11Texture2D, rt.smd); RT_REL(ID3D11RasterizerState, rt.rs);
    RT_REL(ID3D11InputLayout, rt.il); RT_REL(ID3D11VertexShader, rt.vs); RT_REL(ID3D11PixelShader, rt.ps); RT_REL(ID3D11Buffer, rt.vb); RT_REL(ID3D11Buffer, rt.ib); RT_REL(ID3D11Buffer, rt.fcb);
    RT_REL(ID3D11UnorderedAccessView, rt.ust); RT_REL(ID3D11Buffer, rt.st); RT_REL(ID3D11ComputeShader, rt.cs3); RT_REL(ID3D11UnorderedAccessView, rt.uba); RT_REL(ID3D11UnorderedAccessView, rt.ubb); RT_REL(ID3D11Buffer, rt.ba); RT_REL(ID3D11Buffer, rt.bb);
    RT_REL(ID3D11UnorderedAccessView, rt.uout); RT_REL(ID3D11Texture2D, rt.out); RT_REL(ID3D11Texture2D, rt.stage);
    RT_REL(ID3D11ShaderResourceView, rt.sbg); RT_REL(ID3D11Texture2D, rt.bg); RT_REL(ID3D11ShaderResourceView, rt.sdep); RT_REL(ID3D11ShaderResourceView, rt.sgn);
    RT_REL(ID3D11Buffer, rt.cb); RT_REL(ID3D11ComputeShader, rt.cs); RT_REL(ID3D11ComputeShader, rt.cs2); RT_REL(ID3D11DeviceContext, rt.ctx); RT_REL(ID3D11Device, rt.dev);
    free(rt.dep); free(rt.mv); free(rt.mi); memset(&rt, 0, sizeof rt);
}
static int rt_init(const char* file) {
    FILE* f = fopen(file, "rb"); if (!f) { rt_log("SWIATLO: brak pliku %s", file); return 0; }
    char mg[4]; unsigned ver, w, h; rt.gz = -152; rt.ot = 1; rt.kd = 1; rt.orto = 0; rt.oz[0] = -1; rt.oz[1] = 0; rt.cienbl = 0; float hd[15]; int cs[2];
    if (fread(mg,1,4,f)!=4 || memcmp(mg,"G17L",4) || fread(&ver,4,1,f)!=1 || (ver<1 || ver>6) || fread(&w,4,1,f)!=1 || fread(&h,4,1,f)!=1 || w>4096 || h>4096 || fread(hd,4,15,f)!=15 || fread(cs,4,2,f)!=2 || (ver>=2 && fread(&rt.gz,4,1,f)!=1) || (ver>=3 && fread(&rt.ot,4,1,f)!=1) || (ver>=4 && fread(&rt.kd,4,1,f)!=1) || (ver>=5 && (fread(&rt.orto,4,1,f)!=1 || fread(rt.oz,4,2,f)!=2)) || (ver>=6 && fread(&rt.cienbl,4,1,f)!=1)) { fclose(f); rt_log("SWIATLO: zly plik %s", file); return 0; }
    float* dep = (float*)malloc(w*h*4); BYTE* gn = (BYTE*)malloc(w*h); unsigned nl = 0;
    int ok = dep && gn && fread(dep,4,w*h,f)==w*h && fread(gn,1,w*h,f)==w*h && fread(&nl,4,1,f)==1 && nl<=RT_MAXL && fread(rt.L,sizeof(RtLight),nl,f)==nl; fclose(f);
    if (!ok) { free(dep); free(gn); rt_log("SWIATLO: uciety plik %s", file); return 0; }
    rt.w=w; rt.h=h; rt.nl=nl; memcpy(rt.M,hd,36); memcpy(rt.T,hd+9,12); rt.S=hd[12]; rt.za=hd[13]; rt.zb=hd[14]; rt.csx=cs[0]; rt.csy=cs[1];
    HRESULT hr; D3D_FEATURE_LEVEL fl = D3D_FEATURE_LEVEL_11_0, got;
    // karta: ta z najwieksza wlasna pamiecia (domyslna bywa zintegrowana), RT_KARTA=n wymusza n-ta
    IDXGIAdapter1* ad = NULL; { IDXGIFactory1* fa = NULL; if (SUCCEEDED(CreateDXGIFactory1(&IID_IDXGIFactory1, (void**)&fa))) { SIZE_T best = 0; IDXGIAdapter1* a; const char* ek = getenv("RT_KARTA"); int want = ek ? atoi(ek) : -1;
        for (UINT i = 0; IDXGIFactory1_EnumAdapters1(fa, i, &a) != DXGI_ERROR_NOT_FOUND; i++) { DXGI_ADAPTER_DESC1 d; IDXGIAdapter1_GetDesc1(a, &d); char nm[128]; WideCharToMultiByte(CP_ACP, 0, d.Description, -1, nm, 128, NULL, NULL);
            rt_log("SWIATLO: karta %u: %s, pamiec %u MB%s", i, nm, (unsigned)(d.DedicatedVideoMemory >> 20), (d.Flags & DXGI_ADAPTER_FLAG_SOFTWARE) ? " (programowa)" : "");
            int take = want >= 0 ? (int)i == want : (!(d.Flags & DXGI_ADAPTER_FLAG_SOFTWARE) && d.DedicatedVideoMemory > best);
            if (take) { if (ad) IDXGIAdapter1_Release(ad); ad = a; best = d.DedicatedVideoMemory; } else IDXGIAdapter1_Release(a); }
        IDXGIFactory1_Release(fa); } }
    hr = D3D11CreateDevice((IDXGIAdapter*)ad, ad ? D3D_DRIVER_TYPE_UNKNOWN : D3D_DRIVER_TYPE_HARDWARE, NULL, 0, &fl, 1, D3D11_SDK_VERSION, &rt.dev, &got, &rt.ctx);
    if (ad) { DXGI_ADAPTER_DESC1 d; IDXGIAdapter1_GetDesc1(ad, &d); char nm[128]; WideCharToMultiByte(CP_ACP, 0, d.Description, -1, nm, 128, NULL, NULL); rt_log("SWIATLO: liczy karta %s", nm); IDXGIAdapter1_Release(ad); }
    if (FAILED(hr)) { free(dep); free(gn); rt_fail("D3D11CreateDevice", hr); return 0; }
    rt.on = 1;
    if (FAILED(hr = ID3D11Device_CreateComputeShader(rt.dev, g_rt_cs, sizeof g_rt_cs, NULL, &rt.cs))) rt_fail("shader", hr);
    D3D11_BUFFER_DESC bd = {0}; bd.ByteWidth = (sizeof(RtCB)+15)&~15; bd.Usage = D3D11_USAGE_DEFAULT; bd.BindFlags = D3D11_BIND_CONSTANT_BUFFER;
    if (rt.on && FAILED(hr = ID3D11Device_CreateBuffer(rt.dev, &bd, NULL, &rt.cb))) rt_fail("bufor stalych", hr);
    if (rt.on) rt.sdep = rt_tex(DXGI_FORMAT_R32_FLOAT, w, h, dep, w*4, NULL);
    if (rt.on) rt.sgn = rt_tex(DXGI_FORMAT_R8_UNORM, w, h, gn, w, NULL);
    rt.dep = dep; free(gn);
    if (rt.on) rt.sbg = rt_tex(DXGI_FORMAT_R16_UINT, 640, 480, NULL, 0, &rt.bg);
    if (rt.on) { D3D11_TEXTURE2D_DESC d = {0}; d.Width = 640; d.Height = 480; d.MipLevels = 1; d.ArraySize = 1; d.Format = DXGI_FORMAT_R32G32B32A32_UINT; d.SampleDesc.Count = 1; d.BindFlags = D3D11_BIND_UNORDERED_ACCESS;
        if (FAILED(hr = ID3D11Device_CreateTexture2D(rt.dev, &d, NULL, &rt.out))) rt_fail("wyjscie", hr);
        else if (FAILED(hr = ID3D11Device_CreateUnorderedAccessView(rt.dev, (ID3D11Resource*)rt.out, NULL, &rt.uout))) rt_fail("widok wyjscia", hr);
        d.BindFlags = 0; d.Usage = D3D11_USAGE_STAGING; d.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
        if (rt.on && FAILED(hr = ID3D11Device_CreateTexture2D(rt.dev, &d, NULL, &rt.stage))) rt_fail("odczyt", hr); }
    if (rt.on) { D3D11_BUFFER_DESC b = {0}; b.ByteWidth = 640*480*16; b.Usage = D3D11_USAGE_DEFAULT; b.BindFlags = D3D11_BIND_UNORDERED_ACCESS; b.MiscFlags = D3D11_RESOURCE_MISC_BUFFER_STRUCTURED; b.StructureByteStride = 16;
        D3D11_UNORDERED_ACCESS_VIEW_DESC u = {0}; u.Format = DXGI_FORMAT_UNKNOWN; u.ViewDimension = D3D11_UAV_DIMENSION_BUFFER; u.Buffer.NumElements = 640*480;
        if (FAILED(hr = ID3D11Device_CreateComputeShader(rt.dev, g_rt_cs2, sizeof g_rt_cs2, NULL, &rt.cs2))) rt_fail("shader 2", hr);
        else if (FAILED(hr = ID3D11Device_CreateBuffer(rt.dev, &b, NULL, &rt.ba)) || FAILED(hr = ID3D11Device_CreateBuffer(rt.dev, &b, NULL, &rt.bb))) rt_fail("bufory rozmycia", hr);
        else if (FAILED(hr = ID3D11Device_CreateUnorderedAccessView(rt.dev, (ID3D11Resource*)rt.ba, &u, &rt.uba)) || FAILED(hr = ID3D11Device_CreateUnorderedAccessView(rt.dev, (ID3D11Resource*)rt.bb, &u, &rt.ubb))) rt_fail("widoki rozmycia", hr); }
    if (rt.on) {   // stale czesci planszy (cienie tla od lamp, AO), liczone raz w rt_frame
        D3D11_BUFFER_DESC b = {0}; b.ByteWidth = w * h * (nl + 4) * 4; b.Usage = D3D11_USAGE_DEFAULT; b.BindFlags = D3D11_BIND_UNORDERED_ACCESS; b.MiscFlags = D3D11_RESOURCE_MISC_BUFFER_STRUCTURED; b.StructureByteStride = 4;
        D3D11_UNORDERED_ACCESS_VIEW_DESC u = {0}; u.Format = DXGI_FORMAT_UNKNOWN; u.ViewDimension = D3D11_UAV_DIMENSION_BUFFER; u.Buffer.NumElements = w * h * (nl + 4);
        if (FAILED(hr = ID3D11Device_CreateComputeShader(rt.dev, g_rt_cs3, sizeof g_rt_cs3, NULL, &rt.cs3)) || FAILED(hr = ID3D11Device_CreateBuffer(rt.dev, &b, NULL, &rt.st)) || FAILED(hr = ID3D11Device_CreateUnorderedAccessView(rt.dev, (ID3D11Resource*)rt.st, &u, &rt.ust))) { rt_log("SWIATLO: bez pamieci stalych czesci (0x%08lX), liczone co klatke", hr); RT_REL(ID3D11UnorderedAccessView, rt.ust); RT_REL(ID3D11Buffer, rt.st); } }
    if (rt.on) rt_mesh_init();
    if (rt.on) rt_log("SWIATLO: wczytane %s, %ux%u, swiatel %u, poziom D3D %x", file, w, h, nl, got);
    return rt.on;
}
// buf: piksele RGB565 640x480 (od lewego gornego rogu ekranu), sx,sy: przewiniecie planszy
static void rt_frame(WORD* buf, int pitch, int sx, int sy) {
    if (!rt.on) return; HRESULT hr; RtCB c; memset(&c, 0, sizeof c); float I[9]; rt_inv(rt.M, I);
    for (int k = 0; k < 3; k++) { c.m0[k]=rt.M[k]; c.m1[k]=rt.M[3+k]; c.m2[k]=rt.M[6+k]; c.i0[k]=I[k]; c.i1[k]=I[3+k]; c.i2[k]=I[6+k]; }
    c.m0[3]=rt.T[0]; c.m1[3]=rt.T[1]; c.m2[3]=rt.T[2]; c.prm[0]=rt.S; c.prm[1]=rt.za; c.prm[2]=rt.zb; c.prm[3]=(float)(rt.frame++ % 64);
    c.scr[0]=sx; c.scr[1]=sy; c.scr[2]=rt.csx; c.scr[3]=rt.csy; c.dim[0]=rt.w; c.dim[1]=rt.h; c.dim[2]=rt.nl + rt_ndyn(); c.dim[3]=!rt_zok() ? 0 : rt.mesh ? -1 - rt.nc : rt.nc; /* rzut rownolegly bez dopasowania glebi: bez cieni postaci (kule byly zle i wolne) */ memcpy(c.Cs, rt.C, sizeof c.Cs);
    for (int l = 0; l < RT_MAXL; l++) c.Lk[l][0] = (l < rt.nl && rt.L[l].cien > 0) ? rt.L[l].cien : 1;
    for (int l = 0; l < rt.nl; l++) { RtLight* L = &rt.L[l];
        memcpy(c.Lp[l], L->p, 12); c.Lp[l][3] = L->r; for (int k = 0; k < 3; k++) c.Lc[l][k] = L->c[k]*L->m; c.Lc[l][3] = L->s;
        memcpy(c.Ld[l], L->d, 12); c.Ld[l][3] = (L->d[0]||L->d[1]||L->d[2]) ? L->c0 : 0; c.Lx[l][0] = L->c1; c.Lx[l][1] = L->g; }
    c.Lx[0][2] = rt.gz; c.Lx[0][3] = rt.ot;   // ot: mnoznik jasnosci tla bez lamp (G17L v3)   // poziom ziemi planszy (G17L v2; v1 = truck, -152)
    for (int l = rt.nl; l < c.dim[2]; l++) { RtDyn dy = rt_dyn(l - rt.nl); memcpy(c.Lp[l], dy.P, 12); c.Lp[l][3] = dy.K > 0.02f ? dy.R : 0; for (int k = 0; k < 3; k++) c.Lc[l][k] = dy.C[k] * 32 * dy.K * dy.M; c.Lc[l][3] = 3; c.Lx[l][1] = 0; }   // blysk: bez stozka, bez poswiaty na ekranie
    c.Pq[2] = rt.nl; c.Oz[0] = (float)rt.orto; c.Oz[1] = rt.oz[0]; c.Oz[2] = rt.oz[1]; c.Oz[3] = rt.cienbl;
    if (rt.ust && !rt.pre) {   // raz po wczytaniu planszy: cienie tla od kazdej lampy i AO do pamieci (w pikselach planszy)
        ID3D11UnorderedAccessView* u4[4] = {NULL, NULL, NULL, rt.ust}; ID3D11DeviceContext_CSSetShader(rt.ctx, rt.cs3, NULL, 0); ID3D11DeviceContext_CSSetConstantBuffers(rt.ctx, 0, 1, &rt.cb);
        ID3D11ShaderResourceView* sv2[2] = {rt.sbg, rt.sdep}; ID3D11DeviceContext_CSSetShaderResources(rt.ctx, 0, 2, sv2); ID3D11DeviceContext_CSSetUnorderedAccessViews(rt.ctx, 0, 4, u4, NULL);
        for (int l = 0; l <= rt.nl + 1; l++) { c.Pq[0] = l; c.Pq[1] = 0; ID3D11DeviceContext_UpdateSubresource(rt.ctx, (ID3D11Resource*)rt.cb, 0, NULL, &c, 0, 0); ID3D11DeviceContext_Dispatch(rt.ctx, (rt.w + 7) / 8, (rt.h + 7) / 8, 1); ID3D11DeviceContext_Flush(rt.ctx); }
        rt.pre = 1; rt_log("SWIATLO: stale cienie tla i AO policzone raz (%d lamp, %dx%d)", rt.nl, rt.w, rt.h); }
    c.Pq[0] = -1; c.Pq[1] = rt.pre ? 1 : 0;
    ID3D11DeviceContext_UpdateSubresource(rt.ctx, (ID3D11Resource*)rt.cb, 0, NULL, &c, 0, 0);
    ID3D11DeviceContext_UpdateSubresource(rt.ctx, (ID3D11Resource*)rt.bg, 0, NULL, buf, pitch, 0);
    if (rt.mesh) rt_mesh_shadows();
    ID3D11DeviceContext_CSSetShader(rt.ctx, rt.cs, NULL, 0); ID3D11DeviceContext_CSSetConstantBuffers(rt.ctx, 0, 1, &rt.cb);
    ID3D11ShaderResourceView* sv[4] = {rt.sbg, rt.sdep, rt.sgn, rt.ssm}; ID3D11DeviceContext_CSSetShaderResources(rt.ctx, 0, 4, sv);
    ID3D11UnorderedAccessView* uv[4] = {rt.uout, rt.uba, rt.ubb, rt.ust}; ID3D11DeviceContext_CSSetUnorderedAccessViews(rt.ctx, 0, 4, uv, NULL);
    ID3D11DeviceContext_Dispatch(rt.ctx, 80, 60, 1);
    ID3D11DeviceContext_CSSetShader(rt.ctx, rt.cs2, NULL, 0); ID3D11DeviceContext_Dispatch(rt.ctx, 80, 60, 1);   // rozmycie cienia i zlozenie
    ID3D11DeviceContext_CopyResource(rt.ctx, (ID3D11Resource*)rt.stage, (ID3D11Resource*)rt.out);
    D3D11_MAPPED_SUBRESOURCE m; if (FAILED(hr = ID3D11DeviceContext_Map(rt.ctx, (ID3D11Resource*)rt.stage, 0, D3D11_MAP_READ, 0, &m))) { rt_fail("Map", hr); return; }
    for (int y = 0; y < 480; y++) { const DWORD* s = (const DWORD*)((BYTE*)m.pData + y * m.RowPitch); WORD* d = (WORD*)((BYTE*)buf + y * pitch); DWORD* k = rt_K + y * 640; DWORD* g = rt_G + y * 640; WORD* o = rt_O + y * 640; for (int x = 0; x < 640; x++) { o[x] = d[x] = (WORD)s[x*4]; k[x] = s[x*4+1]; g[x] = s[x*4+2]; } }
    ID3D11DeviceContext_Unmap(rt.ctx, (ID3D11Resource*)rt.stage, 0);
    ID3D11ShaderResourceView* z4[4] = {0}; ID3D11DeviceContext_CSSetShaderResources(rt.ctx, 0, 4, z4);
    rt.nv = rt.ni = rt_ncz = 0;   // nastepna klatka zbiera od nowa
}
