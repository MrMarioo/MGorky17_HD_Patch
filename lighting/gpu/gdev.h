#ifndef GDEV_H
#define GDEV_H
#define COBJMACROS
#include <windows.h>
#include <d3d11_1.h>
#include <dxgi.h>
#include <intrin.h>
#define GD_MAX 2  // the newest device normally draws; the one before it is the spare

// dead: the shared path failed once and stays off; allow: the unlock hook the pass depends on is installed
static struct {
    ID3D11Device* dev[GD_MAX];
    int n, gen, dead, allow, said;
    DWORD thr;
} gd;

typedef HRESULT(WINAPI* GdCreate_t)(IDXGIAdapter*, D3D_DRIVER_TYPE, HMODULE, UINT, const D3D_FEATURE_LEVEL*, UINT, UINT,
    ID3D11Device**, D3D_FEATURE_LEVEL*, ID3D11DeviceContext**);
typedef HRESULT(WINAPI* GdCreateSc_t)(IDXGIAdapter*, D3D_DRIVER_TYPE, HMODULE, UINT, const D3D_FEATURE_LEVEL*, UINT,
    UINT, const DXGI_SWAP_CHAIN_DESC*, IDXGISwapChain**, ID3D11Device**, D3D_FEATURE_LEVEL*, ID3D11DeviceContext**);
static GdCreate_t gd_oCreate;
static GdCreateSc_t gd_oCreateSc;

static int gd_from_dgvoodoo(void* ret) {
    HMODULE m = NULL;
    char p[MAX_PATH] = "", w[MAX_PATH] = "";
    if (!GetModuleHandleExA(
            GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCSTR)ret, &m) ||
        !GetModuleFileNameA(m, p, MAX_PATH))
        return 0;
    const char* b = strrchr(p, '\\');
    b = b ? b + 1 : p;
    UINT n = GetWindowsDirectoryA(w, MAX_PATH);
    return (!_stricmp(b, "ddraw.dll") || !_stricmp(b, "d3dimm.dll")) && (!n || _strnicmp(p, w, n));
}

static void gd_stranger(void* ret) {
    static int n;
    HMODULE m = NULL, me = NULL;
    char p[MAX_PATH] = "?";
    DWORD fl = GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT;
    GetModuleHandleExA(fl, (LPCSTR)gd_stranger, &me);
    if (GetModuleHandleExA(fl, (LPCSTR)ret, &m) && m == me)
        return;
    if (m)
        GetModuleFileNameA(m, p, MAX_PATH);
    if (n++ < 3)
        rt_log("SWIATLO: urzadzenie D3D11 utworzone przez %s, to nie dgVoodoo, pominiete", p);
}

static void gd_drop(int i) {
    ID3D11Device* d = gd.dev[i];
    for (gd.n--; i < gd.n; i++)
        gd.dev[i] = gd.dev[i + 1];
    ID3D11Device_Release(d);
}

// Makes the light and the characters run on this device; the caller draws the game with it.
static void gd_adopt(ID3D11Device* d) {
    for (int i = 0; i < gd.n; i++)
        if (gd.dev[i] == d)
            return;
    D3D_FEATURE_LEVEL fl = ID3D11Device_GetFeatureLevel(d);
    rt_log("SWIATLO: urzadzenie rysujace gre przechwycone, poziom D3D %x, watek %lu", fl, GetCurrentThreadId());
    if (fl < D3D_FEATURE_LEVEL_11_0)
        return;
    if (gd.n == GD_MAX)
        gd_drop(0);
    ID3D11Device_AddRef(d);
    gd.dev[gd.n++] = d;
    gd.gen++;
    gd.thr = GetCurrentThreadId();
}

static void gd_seen(HRESULT hr, ID3D11Device** pd, void* ret) {
    if (FAILED(hr) || !pd || !*pd)
        return;
    if (!gd_from_dgvoodoo(ret)) {
        gd_stranger(ret);
        return;
    }
    gd_adopt(*pd);
}

static HRESULT WINAPI gd_hCreate(IDXGIAdapter* a, D3D_DRIVER_TYPE t, HMODULE s, UINT f, const D3D_FEATURE_LEVEL* l,
    UINT n, UINT v, ID3D11Device** d, D3D_FEATURE_LEVEL* o, ID3D11DeviceContext** c) {
    HRESULT hr = gd_oCreate(a, t, s, f, l, n, v, d, o, c);
    gd_seen(hr, d, _ReturnAddress());
    return hr;
}

static HRESULT WINAPI gd_hCreateSc(IDXGIAdapter* a, D3D_DRIVER_TYPE t, HMODULE s, UINT f, const D3D_FEATURE_LEVEL* l,
    UINT n, UINT v, const DXGI_SWAP_CHAIN_DESC* sd, IDXGISwapChain** sc, ID3D11Device** d, D3D_FEATURE_LEVEL* o,
    ID3D11DeviceContext** c) {
    HRESULT hr = gd_oCreateSc(a, t, s, f, l, n, v, sd, sc, d, o, c);
    gd_seen(hr, d, _ReturnAddress());
    return hr;
}

// Accepts only the hotpatch prologue (mov edi,edi; push ebp; mov ebp,esp) or a jump left by another hook.
static void* gd_hook(BYTE* p, void* fn) {
    static const BYTE pro[5] = {0x8B, 0xFF, 0x55, 0x8B, 0xEC};
    int jmp;
    if (!p)
        return NULL;
    jmp = p[0] == 0xE9;
    if (!jmp && memcmp(p, pro, 5))
        return NULL;
    BYTE* tr = (BYTE*)VirtualAlloc(NULL, 32, MEM_COMMIT | MEM_RESERVE, PAGE_EXECUTE_READWRITE);
    if (!tr)
        return NULL;
    DWORD old;
    if (jmp) {
        tr[0] = 0xE9;
        *(int*)(tr + 1) = (int)(p + 5 + *(int*)(p + 1) - (tr + 5));
    } else {
        memcpy(tr, p, 5);
        tr[5] = 0xE9;
        *(int*)(tr + 6) = (int)(p + 5 - (tr + 10));
    }
    if (!VirtualProtect(p, 5, PAGE_EXECUTE_READWRITE, &old))
        return NULL;
    p[0] = 0xE9;
    *(int*)(p + 1) = (int)((BYTE*)fn - (p + 5));
    VirtualProtect(p, 5, old, &old);
    FlushInstructionCache(GetCurrentProcess(), p, 5);
    return tr;
}

// Call before DirectDrawCreate and outside DllMain.
static void gd_install(void) {
    static int done;
    if (done)
        return;
    done = 1;
    HMODULE m = LoadLibraryA("d3d11.dll");
    if (!m) {
        rt_log("SWIATLO: brak d3d11.dll");
        return;
    }
    BYTE *a = (BYTE*)GetProcAddress(m, "D3D11CreateDevice"),
         *b = (BYTE*)GetProcAddress(m, "D3D11CreateDeviceAndSwapChain");
    gd_oCreateSc = (GdCreateSc_t)gd_hook(b, (void*)gd_hCreateSc);
    gd_oCreate = (GdCreate_t)gd_hook(a, (void*)gd_hCreate);
    rt_log("SWIATLO: hak D3D11CreateDevice %s, AndSwapChain %s", gd_oCreate ? "OK" : "POMINIETY",
        gd_oCreateSc ? "OK" : "POMINIETY");
}

// The own-device path picks the card with the most memory; sharing dgVoodoo's device only pays off on that same card.
static int gd_best_card(ID3D11Device* d) {
    IDXGIDevice* x = NULL;
    IDXGIAdapter* a = NULL;
    IDXGIFactory1* f = NULL;
    DXGI_ADAPTER_DESC me;
    int ok = 1;
    memset(&me, 0, sizeof me);
    if (FAILED(ID3D11Device_QueryInterface(d, &IID_IDXGIDevice, (void**)&x)))
        return 0;
    if (FAILED(IDXGIDevice_GetAdapter(x, &a))) {
        IDXGIDevice_Release(x);
        return 0;
    }
    IDXGIAdapter_GetDesc(a, &me);
    IDXGIAdapter_Release(a);
    IDXGIDevice_Release(x);
    char nm[128];
    WideCharToMultiByte(CP_ACP, 0, me.Description, -1, nm, 128, NULL, NULL);
    if (SUCCEEDED(CreateDXGIFactory1(&IID_IDXGIFactory1, (void**)&f))) {
        IDXGIAdapter1* b;
        for (UINT i = 0; IDXGIFactory1_EnumAdapters1(f, i, &b) != DXGI_ERROR_NOT_FOUND; i++) {
            DXGI_ADAPTER_DESC1 e;
            IDXGIAdapter1_GetDesc1(b, &e);
            if (!(e.Flags & DXGI_ADAPTER_FLAG_SOFTWARE) && memcmp(&e.AdapterLuid, &me.AdapterLuid, sizeof(LUID)) &&
                e.DedicatedVideoMemory > me.DedicatedVideoMemory)
                ok = 0;
            IDXGIAdapter1_Release(b);
        }
        IDXGIFactory1_Release(f);
    }
    rt_log("SWIATLO: dgVoodoo rysuje na karcie %s%s", nm, ok ? "" : ", jest mocniejsza");
    return ok;
}

static ID3D11Device* gd_pick(void) {
    if (gd.dead || !gd.allow || !gd.n)
        return NULL;
    while (gd.n && !gd_best_card(gd.dev[gd.n - 1]))
        gd_drop(gd.n - 1);
    if (!gd.n) {
        gd.dead = 1;
        return NULL;
    }
    return gd.dev[gd.n - 1];
}

#define GD_NS 5

typedef struct {
    ID3D11InputLayout* il;
    D3D11_PRIMITIVE_TOPOLOGY tp;
    ID3D11Buffer *vb, *ib, *vcb[2], *pcb, *ccb;
    UINT vs_, vo, io;
    DXGI_FORMAT fi;
    ID3D11VertexShader* vs;
    ID3D11PixelShader* ps;
    ID3D11GeometryShader* gs;
    ID3D11HullShader* hs;
    ID3D11DomainShader* ds;
    ID3D11ComputeShader* cs;
    ID3D11ShaderResourceView *psr[GD_NS], *csr[GD_NS];
    ID3D11SamplerState* smp;
    ID3D11UnorderedAccessView* uav[4];
    ID3D11RasterizerState* rs;
    UINT nvp;
    D3D11_VIEWPORT vp[16];
    ID3D11RenderTargetView* rtv[8];
    ID3D11DepthStencilView* dsv;
    ID3D11BlendState* bl;
    float bf[4];
    UINT bm, sr;
    ID3D11DepthStencilState* dss;
    ID3D11Predicate* pr;
    BOOL pv;
    UINT cf[4], cn[4];
} GdState;  // cf, cn: Direct3D 11.1 constant buffer windows, VS 0-1, PS 0, CS 0

#define GD_C(f) ID3D11DeviceContext_##f
#define GD_R(p)                                                                                                        \
    if (p)                                                                                                             \
    IUnknown_Release((IUnknown*)(p))

static void gd_windows(ID3D11DeviceContext* x, GdState* s, int set) {
    ID3D11DeviceContext1* y = NULL;
    if (FAILED(ID3D11DeviceContext_QueryInterface(x, &IID_ID3D11DeviceContext1, (void**)&y)))
        return;
    if (!set) {
        ID3D11Buffer* g[4] = {0};
        ID3D11DeviceContext1_VSGetConstantBuffers1(y, 0, 2, g, s->cf, s->cn);
        ID3D11DeviceContext1_PSGetConstantBuffers1(y, 0, 1, g + 2, s->cf + 2, s->cn + 2);
        ID3D11DeviceContext1_CSGetConstantBuffers1(y, 0, 1, g + 3, s->cf + 3, s->cn + 3);
        for (int i = 0; i < 4; i++)
            GD_R(g[i]);
    }
    ID3D11Buffer* b[4] = {s->vcb[0], s->vcb[1], s->pcb, s->ccb};
    for (int i = 0; i < 4; i++) {
        if (!b[i] || (!s->cf[i] && (s->cn[i] == 0 || s->cn[i] >= 4096)))
            continue;
        static int once;
        if (!once) {
            once = 1;
            rt_log("SWIATLO: dgVoodoo uzywa okien w buforach stalych (%d: %u, %u)", i, s->cf[i], s->cn[i]);
        }
        if (set) {
            if (i < 2)
                ID3D11DeviceContext1_VSSetConstantBuffers1(y, i, 1, &b[i], &s->cf[i], &s->cn[i]);
            else if (i == 2)
                ID3D11DeviceContext1_PSSetConstantBuffers1(y, 0, 1, &b[i], &s->cf[i], &s->cn[i]);
            else
                ID3D11DeviceContext1_CSSetConstantBuffers1(y, 0, 1, &b[i], &s->cf[i], &s->cn[i]);
        }
    }
    ID3D11DeviceContext1_Release(y);
}

static void gd_save(ID3D11DeviceContext* x, GdState* s) {
    memset(s, 0, sizeof *s);
    s->nvp = 16;
    GD_C(IAGetInputLayout)(x, &s->il);
    GD_C(IAGetPrimitiveTopology)(x, &s->tp);
    GD_C(IAGetVertexBuffers)(x, 0, 1, &s->vb, &s->vs_, &s->vo);
    GD_C(IAGetIndexBuffer)(x, &s->ib, &s->fi, &s->io);
    GD_C(VSGetShader)(x, &s->vs, NULL, NULL);
    GD_C(PSGetShader)(x, &s->ps, NULL, NULL);
    GD_C(GSGetShader)(x, &s->gs, NULL, NULL);
    GD_C(HSGetShader)(x, &s->hs, NULL, NULL);
    GD_C(DSGetShader)(x, &s->ds, NULL, NULL);
    GD_C(CSGetShader)(x, &s->cs, NULL, NULL);
    GD_C(VSGetConstantBuffers)(x, 0, 2, s->vcb);
    GD_C(PSGetConstantBuffers)(x, 0, 1, &s->pcb);
    GD_C(CSGetConstantBuffers)(x, 0, 1, &s->ccb);
    GD_C(PSGetShaderResources)(x, 0, GD_NS, s->psr);
    GD_C(CSGetShaderResources)(x, 0, GD_NS, s->csr);
    GD_C(PSGetSamplers)(x, 0, 1, &s->smp);
    GD_C(CSGetUnorderedAccessViews)(x, 0, 4, s->uav);
    GD_C(RSGetState)(x, &s->rs);
    GD_C(RSGetViewports)(x, &s->nvp, s->vp);
    GD_C(OMGetRenderTargets)(x, 8, s->rtv, &s->dsv);
    GD_C(OMGetBlendState)(x, &s->bl, s->bf, &s->bm);
    GD_C(OMGetDepthStencilState)(x, &s->dss, &s->sr);
    GD_C(GetPredication)(x, &s->pr, &s->pv);
    gd_windows(x, s, 0);
}

static void gd_defaults(ID3D11DeviceContext* x) {
    ID3D11ShaderResourceView* z[GD_NS] = {0};
    ID3D11RenderTargetView* n = NULL;
    GD_C(OMSetRenderTargets)(x, 1, &n, NULL);
    GD_C(PSSetShaderResources)(x, 0, GD_NS, z);
    GD_C(CSSetShaderResources)(x, 0, GD_NS, z);
    GD_C(GSSetShader)(x, NULL, NULL, 0);
    GD_C(HSSetShader)(x, NULL, NULL, 0);
    GD_C(DSSetShader)(x, NULL, NULL, 0);
    GD_C(OMSetBlendState)(x, NULL, NULL, ~0u);
    GD_C(OMSetDepthStencilState)(x, NULL, 0);
    GD_C(SetPredication)(x, NULL, FALSE);
}

static void gd_release(GdState* s) {
    GD_R(s->il);
    GD_R(s->vb);
    GD_R(s->ib);
    GD_R(s->vcb[0]);
    GD_R(s->vcb[1]);
    GD_R(s->pcb);
    GD_R(s->ccb);
    GD_R(s->vs);
    GD_R(s->ps);
    GD_R(s->gs);
    GD_R(s->hs);
    GD_R(s->ds);
    GD_R(s->cs);
    GD_R(s->smp);
    GD_R(s->rs);
    GD_R(s->dsv);
    GD_R(s->bl);
    GD_R(s->dss);
    GD_R(s->pr);
    for (int i = 0; i < GD_NS; i++) {
        GD_R(s->psr[i]);
        GD_R(s->csr[i]);
    }
    for (int i = 0; i < 4; i++)
        GD_R(s->uav[i]);
    for (int i = 0; i < 8; i++)
        GD_R(s->rtv[i]);
}

static void gd_restore(ID3D11DeviceContext* x, GdState* s) {
    static const UINT keep[4] = {~0u, ~0u, ~0u, ~0u};
    ID3D11UnorderedAccessView* zu[4] = {0};
    ID3D11ShaderResourceView* z[GD_NS] = {0};
    GD_C(CSSetUnorderedAccessViews)(x, 0, 4, zu, NULL);
    GD_C(CSSetShaderResources)(x, 0, GD_NS, z);
    GD_C(PSSetShaderResources)(x, 0, GD_NS, z);
    GD_C(OMSetRenderTargets)(x, 8, s->rtv, s->dsv);
    GD_C(OMSetBlendState)(x, s->bl, s->bf, s->bm);
    GD_C(OMSetDepthStencilState)(x, s->dss, s->sr);
    GD_C(RSSetState)(x, s->rs);
    GD_C(RSSetViewports)(x, s->nvp, s->vp);
    GD_C(IASetInputLayout)(x, s->il);
    GD_C(IASetPrimitiveTopology)(x, s->tp);
    GD_C(IASetVertexBuffers)(x, 0, 1, &s->vb, &s->vs_, &s->vo);
    GD_C(IASetIndexBuffer)(x, s->ib, s->fi, s->io);
    GD_C(VSSetShader)(x, s->vs, NULL, 0);
    GD_C(PSSetShader)(x, s->ps, NULL, 0);
    GD_C(GSSetShader)(x, s->gs, NULL, 0);
    GD_C(HSSetShader)(x, s->hs, NULL, 0);
    GD_C(DSSetShader)(x, s->ds, NULL, 0);
    GD_C(CSSetShader)(x, s->cs, NULL, 0);
    GD_C(VSSetConstantBuffers)(x, 0, 2, s->vcb);
    GD_C(PSSetConstantBuffers)(x, 0, 1, &s->pcb);
    GD_C(CSSetConstantBuffers)(x, 0, 1, &s->ccb);
    gd_windows(x, s, 1);
    GD_C(CSSetUnorderedAccessViews)(x, 0, 4, s->uav, keep);
    GD_C(PSSetShaderResources)(x, 0, GD_NS, s->psr);
    GD_C(CSSetShaderResources)(x, 0, GD_NS, s->csr);
    GD_C(PSSetSamplers)(x, 0, 1, &s->smp);
    GD_C(SetPredication)(x, s->pr, s->pv);
}
#endif
