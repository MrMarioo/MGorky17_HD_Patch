// Counts every DirectDraw/Direct3D 6 call and its distinct arguments; writes <game>\dd_trace.txt. Only built with /DDD_TRACE.
#define CINTERFACE
#define COBJMACROS
#define DIRECT3D_VERSION 0x0600
#define DIRECTDRAW_VERSION 0x0600
#include <ddraw.h>
#include <d3d.h>

typedef struct {
    const char* type;
    int slot;
    void* orig;
    LONG n[3];
} TrFn;

typedef struct {
    TrFn* f;
    DWORD ret;
    DWORD a[10];
} TrCall;

typedef struct {
    char key[200];
    LONG n[3];
} TrArg;

static __declspec(thread) TrCall tr_st[32];
static __declspec(thread) int tr_sp;
static TrFn tr_fn[512];
static int tr_nfn;
static TrArg tr_arg[3000];
static int tr_narg;
static void* tr_vt[32];
static int tr_nvt;
static CRITICAL_SECTION tr_cs;
static BYTE* tr_code;
static DWORD tr_next, tr_patch0, tr_patch1;
static const char* const TR_NAMES[][46] = {
    {"DD", "QI", "AddRef", "Release", "Compact", "CreateClipper", "CreatePalette", "CreateSurface", "DuplicateSurface",
        "EnumDisplayModes", "EnumSurfaces", "FlipToGDISurface", "GetCaps", "GetDisplayMode", "GetFourCCCodes",
        "GetGDISurface", "GetMonitorFrequency", "GetScanLine", "GetVerticalBlankStatus", "Initialize",
        "RestoreDisplayMode", "SetCooperativeLevel", "SetDisplayMode", "WaitForVerticalBlank", "GetAvailableVidMem",
        "GetSurfaceFromDC", "RestoreAllSurfaces", "TestCooperativeLevel", "GetDeviceIdentifier"},
    {"SURF", "QI", "AddRef", "Release", "AddAttachedSurface", "AddOverlayDirtyRect", "Blt", "BltBatch", "BltFast",
        "DeleteAttachedSurface", "EnumAttachedSurfaces", "EnumOverlayZOrders", "Flip", "GetAttachedSurface",
        "GetBltStatus", "GetCaps", "GetClipper", "GetColorKey", "GetDC", "GetFlipStatus", "GetOverlayPosition",
        "GetPalette", "GetPixelFormat", "GetSurfaceDesc", "Initialize", "IsLost", "Lock", "ReleaseDC", "Restore",
        "SetClipper", "SetColorKey", "SetOverlayPosition", "SetPalette", "Unlock", "UpdateOverlay",
        "UpdateOverlayDisplay", "UpdateOverlayZOrder", "GetDDInterface", "PageLock", "PageUnlock", "SetSurfaceDesc",
        "SetPrivateData", "GetPrivateData", "FreePrivateData", "GetUniquenessValue", "ChangeUniquenessValue"},
    {"D3D", "QI", "AddRef", "Release", "EnumDevices", "CreateLight", "CreateMaterial", "CreateViewport", "FindDevice",
        "CreateDevice", "CreateVertexBuffer", "EnumZBufferFormats", "EvictManagedTextures"},
    {"DEV", "QI", "AddRef", "Release", "GetCaps", "GetStats", "AddViewport", "DeleteViewport", "NextViewport",
        "EnumTextureFormats", "BeginScene", "EndScene", "GetDirect3D", "SetCurrentViewport", "GetCurrentViewport",
        "SetRenderTarget", "GetRenderTarget", "Begin", "BeginIndexed", "Vertex", "Index", "End", "GetRenderState",
        "SetRenderState", "GetLightState", "SetLightState", "SetTransform", "GetTransform", "MultiplyTransform",
        "DrawPrimitive", "DrawIndexedPrimitive", "SetClipStatus", "GetClipStatus", "DrawPrimitiveStrided",
        "DrawIndexedPrimitiveStrided", "DrawPrimitiveVB", "DrawIndexedPrimitiveVB", "ComputeSphereVisibility",
        "GetTexture", "SetTexture", "GetTextureStageState", "SetTextureStageState", "ValidateDevice"},
    {"VIEW", "QI", "AddRef", "Release", "Initialize", "GetViewport", "SetViewport", "TransformVertices",
        "LightElements", "SetBackground", "GetBackground", "SetBackgroundDepth", "GetBackgroundDepth", "Clear",
        "AddLight", "DeleteLight", "NextLight", "GetViewport2", "SetViewport2", "SetBackgroundDepth2",
        "GetBackgroundDepth2", "Clear2"},
    {"TEX", "QI", "AddRef", "Release", "GetHandle", "PaletteChanged", "Load"},
    {"CLIP", "QI", "AddRef", "Release", "GetClipList", "GetHWnd", "Initialize", "IsClipListChanged", "SetClipList",
        "SetHWnd"},
    {"PAL", "QI", "AddRef", "Release", "GetCaps", "GetEntries", "Initialize", "SetEntries"},
    {"GAMMA", "QI", "AddRef", "Release", "GetGammaRamp", "SetGammaRamp"},
};

static const char* tr_name(const char* type, int slot) {
    for (int i = 0; i < 9; i++)
        if (!strncmp(type, TR_NAMES[i][0], strlen(TR_NAMES[i][0])) && slot < 45 && TR_NAMES[i][slot + 1])
            return TR_NAMES[i][slot + 1];
    return "?";
}

static int tr_who(DWORD ret) {
    return ret >= 0x401000 && ret < 0x508000 ? 0 : ret >= tr_patch0 && ret < tr_patch1 ? 1 : 2;
}

static void tr_note(int who, const char* fmt, ...) {
    char k[200];
    va_list a;
    va_start(a, fmt);
    _vsnprintf(k, 199, fmt, a);
    k[199] = 0;
    va_end(a);
    int i = 0;
    while (i < tr_narg && strcmp(tr_arg[i].key, k))
        i++;
    if (i == tr_narg) {
        if (tr_narg == 3000)
            return;
        strcpy(tr_arg[tr_narg++].key, k);
    }
    tr_arg[i].n[who]++;
}

static void tr_pf(const DDPIXELFORMAT* p, char* o) {
    sprintf(o, "pf %lX cc %08lX %lub %lX/%lX/%lX/%lX", p->dwFlags, p->dwFourCC, p->dwRGBBitCount, p->dwRBitMask,
        p->dwGBitMask, p->dwBBitMask, p->dwRGBAlphaBitMask);
}

static void tr_desc(const void* d, char* o) {
    const DDSURFACEDESC2* s = (const DDSURFACEDESC2*)d;
    char p[100];
    tr_pf(&s->ddpfPixelFormat, p);
    int big = s->dwSize == sizeof(DDSURFACEDESC2);
    sprintf(o, "flags %lX %lux%lu pitch %lX caps %lX/%lX bb %lu mip %lu %s", s->dwFlags, s->dwWidth, s->dwHeight,
        s->dwFlags & 8 ? s->lPitch : 0, s->ddsCaps.dwCaps, big ? s->ddsCaps.dwCaps2 : 0,
        s->dwFlags & 0x20 ? s->dwBackBufferCount : 0, s->dwFlags & 0x20000 ? s->dwMipMapCount : 0, p);
}

static void tr_object(void* obj, const char* type);

static const char* tr_surf(DWORD p) {
    static __declspec(thread) char o[2][60];
    static __declspec(thread) int k;
    if (!p)
        return "-";
    char* r = o[k++ & 1];
    DDSURFACEDESC2 d;
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    IDirectDrawSurface4* s = (IDirectDrawSurface4*)p;
    int sp = tr_sp;
    if (FAILED(s->lpVtbl->GetSurfaceDesc(s, &d)))
        strcpy(r, "?");
    else
        sprintf(r, "[%lux%lu c%lX %lub]", d.dwWidth, d.dwHeight, d.ddsCaps.dwCaps, d.ddpfPixelFormat.dwRGBBitCount);
    tr_sp = sp;
    return r;
}

static const char* tr_rect(DWORD p) {
    static __declspec(thread) char o[2][40];
    static __declspec(thread) int k;
    if (!p)
        return "all";
    RECT* q = (RECT*)p;
    char* r = o[k++ & 1];
    if (q->left == 0 && q->top == 0)
        sprintf(r, "0,0 %ldx%ld", q->right, q->bottom);
    else
        strcpy(r, "part");
    return r;
}

static __declspec(thread) int tr_in;

static void tr_args(TrCall* c, int who, HRESULT hr) {
    const char* t = c->f->type;
    const char* n = tr_name(t, c->f->slot);
    DWORD* a = c->a;
    char d[300];
    if (!strcmp(t, "DEV3")) {
        if (!strcmp(n, "SetRenderState") || !strcmp(n, "SetLightState") || !strcmp(n, "GetRenderState"))
            tr_note(who, "%s %lu = %lX", n, a[1], n[0] == 'G' ? 0 : a[2]);
        else if (!strcmp(n, "SetTextureStageState"))
            tr_note(who, "%s %lu %lu = %lX", n, a[1], a[2], a[3]);
        else if (!strcmp(n, "SetTexture") || !strcmp(n, "GetTexture"))
            tr_note(who, "%s stage %lu %s", n, a[1], a[2] ? "obj" : "NULL");
        else if (!strcmp(n, "DrawPrimitive"))
            tr_note(who, "DP prim %lu fvf %lX flags %lX", a[1], a[2], a[5]);
        else if (!strcmp(n, "DrawIndexedPrimitive"))
            tr_note(who, "DIP prim %lu fvf %lX flags %lX", a[1], a[2], a[7]);
        else if (!strcmp(n, "SetTransform"))
            tr_note(who, "SetTransform %lu", a[1]);
        else if (!strcmp(n, "SetRenderTarget"))
            tr_note(who, "SetRenderTarget %s", tr_surf(a[1]));
    } else if (!strncmp(t, "SURF", 4)) {
        if (!strcmp(n, "Blt")) {
            DDBLTFX* fx = (DDBLTFX*)a[5];
            sprintf(d, "%s Blt %s %s <- %s %s flags %lX", t, t[4] == '4' ? tr_surf(a[0]) : "v1", tr_rect(a[1]),
                t[4] == '4' ? tr_surf(a[2]) : "v1", tr_rect(a[3]), a[4]);
            if (fx)
                sprintf(d + strlen(d), " fx dd %lX rop %lX fill %lX", fx->dwDDFX, fx->dwROP,
                    a[4] & (DDBLT_COLORFILL | DDBLT_DEPTHFILL) ? fx->dwFillColor : 0);
            tr_note(who, "%s hr %lX ret %lX", d, hr, who == 0 ? c->ret : 0);
        } else if (!strcmp(n, "BltFast"))
            tr_note(who, "%s BltFast %s %lu,%lu <- %s flags %lX ret %lX", t, tr_surf(a[0]), a[1], a[2], tr_surf(a[3]),
                a[5], who == 0 ? c->ret : 0);
        else if (!strcmp(n, "Lock"))
            tr_note(who, "%s Lock %s %s flags %lX hr %lX ret %lX", t, t[4] == '4' ? tr_surf(a[0]) : "v1",
                tr_rect(a[1]), a[3], hr, who == 0 ? c->ret : 0);
        else if (!strcmp(n, "Flip"))
            tr_note(who, "Flip %s %lX flags %lX hr %lX", tr_surf(a[0]), a[1], a[2], hr);
        else if (!strcmp(n, "GetAttachedSurface"))
            tr_note(who, "GetAttachedSurface of %s caps %lX hr %lX", tr_surf(a[0]), *(DWORD*)a[1], hr);
        else if (!strcmp(n, "AddAttachedSurface"))
            tr_note(who, "AddAttachedSurface %s + %s hr %lX", tr_surf(a[0]), tr_surf(a[1]), hr);
        else if (!strcmp(n, "GetSurfaceDesc") && t[4] == '4') {
            tr_desc((void*)a[1], d);
            tr_note(who, "GetSurfaceDesc -> %s", d);
        } else if (!strcmp(n, "GetDC") || !strcmp(n, "IsLost") || !strcmp(n, "Restore") || !strcmp(n, "SetPalette") ||
                   !strcmp(n, "SetColorKey") || !strcmp(n, "GetCaps") || !strcmp(n, "GetPixelFormat"))
            tr_note(who, "%s %s %s hr %lX", t, n, t[4] == '4' ? tr_surf(a[0]) : "v1", hr);
    } else if (!strncmp(t, "DD", 2)) {
        if (!strcmp(n, "CreateSurface")) {
            tr_desc((void*)a[1], d);
            tr_note(who, "%s CreateSurface %s hr %lX ret %lX", t, d, hr, who == 0 ? c->ret : 0);
        } else if (!strcmp(n, "SetCooperativeLevel") || !strcmp(n, "SetDisplayMode") || !strcmp(n, "GetCaps") ||
                   !strcmp(n, "CreatePalette") || !strcmp(n, "GetAvailableVidMem") || !strcmp(n, "TestCooperativeLevel") ||
                   !strcmp(n, "WaitForVerticalBlank") || !strcmp(n, "EnumDisplayModes"))
            tr_note(who, "%s %s %lX %lX %lX %lX %lX hr %lX ret %lX", t, n, a[1], a[2], a[3], a[4], a[5], hr, c->ret);
    } else if (!strncmp(t, "VIEW", 4)) {
        if (!strcmp(n, "Clear2") || !strcmp(n, "Clear"))
            tr_note(who, "%s n %lu flags %lX color %lX z %g rect %s", n, a[1], a[3], a[4], *(float*)&a[5], tr_rect(a[2]));
        else if (!strcmp(n, "SetViewport2")) {
            D3DVIEWPORT2* v = (D3DVIEWPORT2*)a[1];
            tr_note(who, "SetViewport2 %lu,%lu %lux%lu clip %g,%g %gx%g z %g..%g", v->dwX, v->dwY, v->dwWidth,
                v->dwHeight, v->dvClipX, v->dvClipY, v->dvClipWidth, v->dvClipHeight, v->dvMinZ, v->dvMaxZ);
        }
    } else if (!strcmp(t, "D3D3")) {
        if (!strcmp(n, "CreateDevice") || !strcmp(n, "FindDevice") || !strcmp(n, "EnumZBufferFormats") ||
            !strcmp(n, "CreateVertexBuffer"))
            tr_note(who, "D3D3 %s %08lX hr %lX", n, IsBadReadPtr((void*)a[1], 4) ? 0 : *(DWORD*)a[1], hr);
    }
    if (c->f->slot == 0)
        tr_note(who, "%s QI %08lX hr %lX ret %lX", t, *(DWORD*)a[1], hr, c->ret);
}

static void tr_outputs(TrCall* c, HRESULT hr) {
    const char* t = c->f->type;
    const char* n = tr_name(t, c->f->slot);
    DWORD* a = c->a;
    if (FAILED(hr))
        return;
    if (c->f->slot == 0 && a[2]) {
        static const struct {
            DWORD d;
            const char* t;
        } K[] = {{0x6C14DB80, "DD1"}, {0x9C59509A, "DD4"}, {0xBB223240, "D3D3"}, {0xB0AB3B60, "DEV3"},
            {0x0B2B8630, "SURF4"}, {0x6C14DB81, "SURF1"}, {0x93281502, "TEX2"}, {0x69C11C3E, "GAMMA"}, {0, NULL}};
        int i = 0;
        while (K[i].t && K[i].d != *(DWORD*)a[1])
            i++;
        if (K[i].t)
            tr_object(*(void**)a[2], K[i].t);
    } else if (!strcmp(t, "DD4") && !strcmp(n, "CreateSurface"))
        tr_object(*(void**)a[2], "SURF4");
    else if (!strcmp(t, "DD1") && !strcmp(n, "CreateSurface"))
        tr_object(*(void**)a[2], "SURF1");
    else if (!strcmp(n, "CreateClipper"))
        tr_object(*(void**)a[2], "CLIP");
    else if (!strcmp(n, "CreatePalette"))
        tr_object(*(void**)a[3], "PAL");
    else if (!strcmp(n, "CreateViewport"))
        tr_object(*(void**)a[1], "VIEW3");
    else if (!strcmp(n, "CreateDevice"))
        tr_object(*(void**)a[3], "DEV3");
    else if (!strcmp(t, "SURF4") && !strcmp(n, "GetAttachedSurface"))
        tr_object(*(void**)a[2], "SURF4");
}

static void* __cdecl tr_pre(TrFn* f, DWORD* fr) {
    int who = tr_who(fr[0]);
    InterlockedIncrement(&f->n[who]);
    if (tr_in || tr_sp >= 31)
        return f->orig;
    TrCall* c = &tr_st[tr_sp++];
    c->f = f;
    c->ret = fr[0];
    memcpy(c->a, fr + 1, sizeof c->a);
    extern void tr_leave(void);
    fr[0] = (DWORD)tr_leave;
    return f->orig;
}

static void tr_report(void);

static DWORD __cdecl tr_post(HRESULT hr) {
    TrCall c = tr_st[--tr_sp];
    tr_in = 1;
    EnterCriticalSection(&tr_cs);
    __try {
        tr_outputs(&c, hr);
        tr_args(&c, tr_who(c.ret), hr);
    } __except (1) {
        tr_note(2, "WYJATEK w %s %s", c.f->type, tr_name(c.f->type, c.f->slot));
    }
    LeaveCriticalSection(&tr_cs);
    tr_in = 0;
    if (GetTickCount() > tr_next)
        tr_report();
    return c.ret;
}

__declspec(naked) void tr_enter(void) {
    __asm {
        pushad
        lea eax, [esp + 36]
        push eax
        push dword ptr [esp + 36]
        call tr_pre
        add esp, 8
        mov [esp + 32], eax
        popad
        ret
    }
}

__declspec(naked) void tr_leave(void) {
    __asm {
        sub esp, 4
        pushad
        push eax
        call tr_post
        add esp, 4
        mov [esp + 32], eax
        popad
        ret
    }
}

static void tr_object(void* obj, const char* type) {
    if (!obj)
        return;
    void** vt = *(void***)obj;
    for (int i = 0; i < tr_nvt; i++)
        if (tr_vt[i] == vt)
            return;
    if (tr_nvt == 32)
        return;
    tr_vt[tr_nvt++] = vt;
    static const struct {
        const char* t;
        int n;
    } N[] = {{"DD1", 23}, {"DD4", 28}, {"SURF4", 45}, {"SURF1", 36}, {"D3D3", 12}, {"DEV3", 42}, {"VIEW3", 21},
        {"TEX2", 6}, {"CLIP", 9}, {"PAL", 7}, {"GAMMA", 5}};
    int n = 0;
    for (int i = 0; i < 11; i++)
        if (!strcmp(N[i].t, type))
            n = N[i].n;
    logf("SLAD: %s vtable %p, metod %d", type, vt, n);
    for (int s = 0; s < n && tr_nfn < 512; s++) {
        TrFn* f = &tr_fn[tr_nfn++];
        f->type = type;
        f->slot = s;
        f->orig = vt[s];
        BYTE* c = tr_code;
        tr_code += 10;
        c[0] = 0x68;
        *(DWORD*)(c + 1) = (DWORD)f;
        c[5] = 0xE9;
        *(DWORD*)(c + 6) = (DWORD)tr_enter - (DWORD)(c + 10);
        DWORD old;
        VirtualProtect(&vt[s], 4, PAGE_EXECUTE_READWRITE, &old);
        vt[s] = c;
        VirtualProtect(&vt[s], 4, old, &old);
    }
}

static void tr_hex(FILE* f, const char* n, const void* p, int len) {
    fprintf(f, "%s (%d)", n, len);
    for (int i = 0; i < len / 4; i++)
        fprintf(f, "%s%lX", i % 16 ? " " : "\n  ", ((const DWORD*)p)[i]);
    fprintf(f, "\n");
}

static HRESULT CALLBACK tr_cb_pf(DDPIXELFORMAT* p, void* c) {
    char o[120];
    tr_pf(p, o);
    fprintf((FILE*)c, "  %s size %lu\n", o, p->dwSize);
    return D3DENUMRET_OK;
}

static HRESULT CALLBACK tr_cb_dev(GUID* g, char* de, char* n, D3DDEVICEDESC* h, D3DDEVICEDESC* s, void* c) {
    fprintf((FILE*)c, "device {%08lX} [%s] [%s]\n", g->Data1, de, n);
    tr_hex((FILE*)c, "  hal", h, h->dwSize);
    tr_hex((FILE*)c, "  hel", s, s->dwSize);
    return D3DENUMRET_OK;
}

static HRESULT CALLBACK tr_cb_mode(DDSURFACEDESC2* d, void* c) {
    fprintf((FILE*)c, "%lux%lux%lu@%lu ", d->dwWidth, d->dwHeight, d->ddpfPixelFormat.dwRGBBitCount, d->dwRefreshRate);
    return DDENUMRET_OK;
}

static BOOL WINAPI tr_cb_drv(GUID* g, char* d, char* n, void* c, HMONITOR m) {
    fprintf((FILE*)c, "driver %08lX [%s] [%s] monitor %p\n", g ? g->Data1 : 0, d, n, m);
    return TRUE;
}

static void tr_probe(void) {
    DWORD* fw = *(DWORD**)0x54B048;
    if (!fw || !fw[0x40 / 4] || !fw[0x48 / 4] || !fw[0x4C / 4])
        return;
    char p[MAX_PATH];
    sprintf(p, "%sdd_caps.txt", g_dir);
    FILE* f = fopen(p, "w");
    IDirectDraw4* dd = (IDirectDraw4*)fw[0x48 / 4];
    IDirect3D3* d3 = (IDirect3D3*)fw[0x4C / 4];
    IDirect3DDevice3* dev = (IDirect3DDevice3*)fw[0x40 / 4];
    typedef HRESULT(WINAPI * EnumEx)(LPDDENUMCALLBACKEXA, void*, DWORD);
    EnumEx e = (EnumEx)GetProcAddress(GetModuleHandleA("ddraw.dll"), "DirectDrawEnumerateExA");
    if (e)
        e(tr_cb_drv, f, 7);
    DDCAPS a, b;
    memset(&a, 0, sizeof a);
    memset(&b, 0, sizeof b);
    a.dwSize = b.dwSize = 0x17C;
    fprintf(f, "GetCaps hr %lX\n", dd->lpVtbl->GetCaps(dd, &a, &b));
    tr_hex(f, "ddcaps driver", &a, 0x17C);
    tr_hex(f, "ddcaps hel", &b, 0x17C);
    D3DDEVICEDESC h, s;
    memset(&h, 0, sizeof h);
    memset(&s, 0, sizeof s);
    h.dwSize = s.dwSize = sizeof h;
    fprintf(f, "Device GetCaps hr %lX\n", dev->lpVtbl->GetCaps(dev, &h, &s));
    tr_hex(f, "hal", &h, sizeof h);
    tr_hex(f, "hel", &s, sizeof s);
    d3->lpVtbl->EnumDevices(d3, tr_cb_dev, f);
    fprintf(f, "texture formats\n");
    dev->lpVtbl->EnumTextureFormats(dev, tr_cb_pf, f);
    fprintf(f, "z formats\n");
    d3->lpVtbl->EnumZBufferFormats(d3, &IID_IDirect3DHALDevice, tr_cb_pf, f);
    fprintf(f, "modes ");
    dd->lpVtbl->EnumDisplayModes(dd, 0, NULL, f, tr_cb_mode);
    DWORD tot = 0, fr = 0;
    DDSCAPS2 cp;
    memset(&cp, 0, sizeof cp);
    cp.dwCaps = DDSCAPS_TEXTURE;
    dd->lpVtbl->GetAvailableVidMem(dd, &cp, &tot, &fr);
    fprintf(f, "\nvidmem %lu %lu\nrender states:", tot, fr);
    for (int i = 1; i < 152; i++) {
        DWORD v = 0;
        if (SUCCEEDED(dev->lpVtbl->GetRenderState(dev, i, &v)))
            fprintf(f, " %d=%lX", i, v);
    }
    for (int st = 0; st < 2; st++) {
        fprintf(f, "\nstage %d:", st);
        for (int i = 1; i < 25; i++) {
            DWORD v = 0;
            if (SUCCEEDED(dev->lpVtbl->GetTextureStageState(dev, st, i, &v)))
                fprintf(f, " %d=%lX", i, v);
        }
    }
    fprintf(f, "\n");
    fclose(f);
}

static void tr_report(void) {
    static int probed;
    tr_next = GetTickCount() + 4000;
    tr_in = 1;
    if (!probed && *(DWORD**)0x54B048 && (*(DWORD**)0x54B048)[0x40 / 4]) {
        probed = 1;
        __try {
            tr_probe();
        } __except (1) {
            logf("SLAD: wyjatek w tr_probe");
        }
    }
    tr_in = 0;
    char p[MAX_PATH];
    sprintf(p, "%sdd_trace.txt", g_dir);
    FILE* f = fopen(p, "w");
    if (!f)
        return;
    fprintf(f, "exe patch other\n");
    for (int i = 0; i < tr_nfn; i++) {
        TrFn* q = &tr_fn[i];
        if (q->n[0] + q->n[1] + q->n[2])
            fprintf(f, "%7ld %7ld %7ld %s.%s (%d)\n", q->n[0], q->n[1], q->n[2], q->type, tr_name(q->type, q->slot),
                q->slot);
    }
    fprintf(f, "\n");
    for (int i = 0; i < tr_narg; i++)
        fprintf(f, "%7ld %7ld %7ld %s\n", tr_arg[i].n[0], tr_arg[i].n[1], tr_arg[i].n[2], tr_arg[i].key);
    fclose(f);
}

static void tr_start(void* dd) {
    if (!tr_code) {
        InitializeCriticalSection(&tr_cs);
        tr_code = (BYTE*)VirtualAlloc(NULL, 8192, MEM_COMMIT | MEM_RESERVE, PAGE_EXECUTE_READWRITE);
        MEMORY_BASIC_INFORMATION m;
        VirtualQuery((void*)tr_start, &m, sizeof m);
        IMAGE_NT_HEADERS* nt =
            (IMAGE_NT_HEADERS*)((BYTE*)m.AllocationBase + ((IMAGE_DOS_HEADER*)m.AllocationBase)->e_lfanew);
        tr_patch0 = (DWORD)m.AllocationBase;
        tr_patch1 = tr_patch0 + nt->OptionalHeader.SizeOfImage;
    }
    tr_object(dd, "DD1");
}
