// ---- sharp inventory icons: the game blits 2D sprites 1:1 into a locked 640x480 RGB565 render target; dgVoodoo then
// scales it up. For sprites that have <game>\mod\ikony_hd\*.hdi we remember where the small one was drawn, put the
// background back in every pixel nothing else has painted over, and before the frame is shown draw a 3x bigger texture
// there with Direct3D. Any D3D error turns the feature off, so the normal small icon returns.
#define DIRECT3D_VERSION 0x0600
#define DIRECTDRAW_VERSION 0x0600
#define COBJMACROS
#include <ddraw.h>
#include <d3d.h>
static const GUID hd_IID_Dev3 = {0xb0ab3b60, 0x33d7, 0x11d1, {0xa9, 0x81, 0x00, 0xc0, 0x4f, 0xd7, 0xb1, 0x74}};
static const GUID hd_IID_Tex2 = {0x93281502, 0x8cf8, 0x11d0, {0x89, 0xab, 0x00, 0xa0, 0xc9, 0x05, 0x41, 0x29}};
#ifndef HD_TEST
#define HD_FW (*(DWORD**)0x54B048)   // framework: [2],[3]=w,h  [16]=IDirect3DDevice3  [18]=IDirectDraw4
#define HD_SOFT (*(DWORD*)0x54B060)  // nonzero = software path, 2D goes to a shadow buffer
#define HD_BASE (*(BYTE**)0x54C060)  // sprite target
#define HD_PITCH (*(int*)0x54C05C)
#define HD_LOCKED (*(BYTE**)0x54B0F4)  // pointer returned by the last lock
#define HD_CLIP ((int*)0x54C080)       // left, top, right, bottom (inclusive)
#endif
typedef struct {
    int w, h, scale, tw, th;
    BYTE* px;
    IDirectDrawSurface4* surf;
    IDirect3DTexture2* tex;
} HdFrame;

typedef struct {
    char name[64];
    BYTE id[32];
    DWORD hash;
    int n;
    HdFrame* f;
} HdIcon;

#define HD_ICONS 220

typedef struct {
    HdFrame* f;
    int x, y, x0, y0, w, h, held, u, v;  // u, v: corner of the picture in its texture
    DWORD tint;
    WORD *bg, *after, *snap;
    BYTE* vis;
} HdRec;

static HdIcon g_hd[HD_ICONS];
static int g_nhd, g_hd_on, g_hd_locked;
#define HD_REC 1500
static HdRec g_rec[HD_REC];
static int g_nrec, g_hd_frame = 1;
static float g_hd_half = .5f;  // half a target pixel in game pixels: Direct3D 6 puts whole numbers at pixel centres

static struct {
    DWORD draws, presents, shown, vis, hid, quads, t0;
    double ms;
} g_hs;

static double hd_ms(void) {
    static LARGE_INTEGER f;
    LARGE_INTEGER t;
    if (!f.QuadPart)
        QueryPerformanceFrequency(&f);
    QueryPerformanceCounter(&t);
    return t.QuadPart * 1000.0 / f.QuadPart;
}

static void hd_off(const char* why, HRESULT hr) {
    g_hd_on = 0;
    g_nrec = 0;
    logf("IKONY: WYLACZONE - %s (0x%08lX)", why, hr);
}

static void hd_load(const char* dir) {
    char p[MAX_PATH];
    WIN32_FIND_DATAA fd;
    _snprintf(p, MAX_PATH, "%s*.hdi", dir);
    HANDLE h = FindFirstFileA(p, &fd);
    if (h == INVALID_HANDLE_VALUE)
        return;
    do {
        if (g_nhd >= HD_ICONS)
            break;
        _snprintf(p, MAX_PATH, "%s%s", dir, fd.cFileName);
        FILE* f = fopen(p, "rb");
        if (!f)
            continue;
        HdIcon* I = &g_hd[g_nhd];
        memset(I, 0, sizeof *I);
        char m[4];
        int ok = fread(m, 1, 4, f) == 4 && (!memcmp(m, "HDI1", 4) || !memcmp(m, "HDI2", 4)) &&
                 fread(&I->n, 4, 1, f) == 1 && I->n > 0 && I->n <= 64 && fread(I->id, 32, 1, f) == 1 &&
                 (m[3] == '1' || fread(&I->hash, 4, 1, f) == 1);
        ok = ok && (I->f = (HdFrame*)calloc(I->n, sizeof(HdFrame)));
        for (int i = 0; ok && i < I->n; i++) {
            HdFrame* q = &I->f[i];
            ok = fread(&q->w, 4, 3, f) == 3 && q->w > 0 && q->h > 0 && q->w <= 640 && q->h <= 480 && q->scale >= 1 &&
                 q->scale <= 4;
            if (!ok)
                break;
            size_t n = (size_t)q->w * q->h * q->scale * q->scale * 4;
            q->px = (BYTE*)malloc(n);
            ok = q->px && fread(q->px, 1, n, f) == n;
            for (q->tw = 1; q->tw < q->w * q->scale; q->tw *= 2)
                ;
            for (q->th = 1; q->th < q->h * q->scale; q->th *= 2)
                ;
        }
        fclose(f);
        if (ok) {
            strncpy(I->name, fd.cFileName, 63);
            g_nhd++;
        } else
            logf("IKONY: zly plik %s", fd.cFileName);
    } while (FindNextFileA(h, &fd));
    FindClose(h);
    g_hd_on = g_nhd > 0;
    logf("IKONY: wczytane %d", g_nhd);
}

// FNV-1a of frame 0 (rows start with their length in words); tells apart sprites with identical headers, e.g. portraits
static DWORD hd_hash(const BYTE* d) {
    const WORD* s = (const WORD*)(d + *(const DWORD*)(d + 12));
    int w = *(const WORD*)(d + 16), h = *(const WORD*)(d + 18);
    DWORD x = 2166136261u;
    for (int y = 0; y < h; y++) {
        int n = w & 0x8000 ? w & 0x7FFF : s[0];
        if (n <= 0 || n > 4096)
            return 0;
        for (int i = 0; i < n; i++)
            x = (x ^ s[i]) * 16777619u;
        s += n;
    }
    return x ? x : 1;
}

static HdFrame* hd_find(BYTE* self, int frame) {
    BYTE* d = *(BYTE**)(self + 0x10);
    int n = *(int*)(self + 8);
    if (!d || frame < 0 || frame >= n || memcmp(d, "spr1", 4))
        return NULL;
    DWORD x = 0;
    for (int i = 0; i < g_nhd; i++)
        if (g_hd[i].n == n && !memcmp(d + 8, g_hd[i].id + 8, 4 + 8 * (n < 2 ? n : 2))) {
            if (g_hd[i].hash) {
                if (!x)
                    x = hd_hash(d);
                if (x != g_hd[i].hash)
                    continue;
            }
            return &g_hd[i].f[frame];
        }
    return NULL;
}

static void hd_copy(WORD* dst, HdRec* r, BYTE* base, int pitch) {
    for (int y = 0; y < r->h; y++)
        memcpy(dst + y * r->w, base + (r->y0 + y) * pitch + r->x0 * 2, r->w * 2);
}

static void hd_free(void) {
    for (int i = 0; i < g_nrec; i++)
        free(g_rec[i].bg);
    g_nrec = 0;
    g_hd_frame++;
}

// clip: left, top, right, bottom (inclusive)
static HdRec* hd_record(HdFrame* f, int x, int y, int fw, int fh, const int* clip, BYTE* base, int pitch) {
    if (!g_hd_locked || HD_SOFT || g_nrec >= HD_REC)
        return NULL;
    int W = (int)HD_FW[2], H = (int)HD_FW[3], x0 = max(max(x, clip[0]), 0), y0 = max(max(y, clip[1]), 0),
        x1 = min(min(x + fw, clip[2] + 1), W), y1 = min(min(y + fh, clip[3] + 1), H);
    if (x1 <= x0 || y1 <= y0)
        return NULL;
    HdRec* r = &g_rec[g_nrec];
    memset(r, 0, sizeof *r);
    r->f = f;
    r->x = x;
    r->y = y;
    r->x0 = x0;
    r->y0 = y0;
    r->w = x1 - x0;
    r->h = y1 - y0;
    r->tint = 0xFFFFFFFF;
    size_t n = (size_t)r->w * r->h;
    r->bg = (WORD*)malloc(n * 7);
    if (!r->bg)
        return NULL;
    r->after = r->bg + n;
    r->snap = r->after + n;
    r->vis = (BYTE*)(r->snap + n);
    hd_copy(r->bg, r, base, pitch);
    return r;
}

// around the game's sprite draw: hd_before returns the record (or NULL), hd_after finishes it
// part: x, y, width, height inside a raw frame, or NULL for all of it.
static HdRec* hd_before(BYTE* self, int x, int y, int frame, const int* part) {
    if (!g_hd_on || !g_hd_locked || HD_SOFT || g_nrec >= HD_REC)
        return NULL;
    HdFrame* f = hd_find(self, frame);
    if (!f)
        return NULL;
    static int once;
    if (once < 12) {
        once++;
        logf("IKONY: rysowanie klatki %dx%d w (%d,%d), base %p locked %p pitch %d clip %d,%d..%d,%d", f->w, f->h, x, y,
            HD_BASE, HD_LOCKED, HD_PITCH, HD_CLIP[0], HD_CLIP[1], HD_CLIP[2], HD_CLIP[3]);
    }
    if (HD_BASE != HD_LOCKED)
        return NULL;
    int clip[4] = {HD_CLIP[0], HD_CLIP[1], HD_CLIP[2], HD_CLIP[3]};
    if (part && *(const WORD*)(*(BYTE**)(self + 0x10) + 16 + frame * 8) & 0x8000) {
        clip[0] = max(clip[0], x);
        clip[1] = max(clip[1], y);
        clip[2] = min(clip[2], x + part[2] - 1);
        clip[3] = min(clip[3], y + part[3] - 1);
        x -= part[0];
        y -= part[1];
    }
    return hd_record(f, x, y, f->w, f->h, clip, HD_BASE, HD_PITCH);
}

static void hd_after(HdRec* r) {
    hd_copy(r->after, r, HD_BASE, HD_PITCH);
    g_nrec++;
    g_hs.draws++;
}

static void hd_lock(BYTE* base, int pitch) {
    double t = hd_ms();
    g_hd_locked = 1;
    for (int i = 0; i < g_nrec; i++)
        if (g_rec[i].held)
            hd_copy(g_rec[i].snap, &g_rec[i], base, pitch);
    g_hs.ms += hd_ms() - t;
}

static void hd_unlock(BYTE* base, int pitch) {
    if (!g_hd_locked)
        return;
    g_hd_locked = 0;
    double t = hd_ms();
    for (int i = g_nrec - 1; i >= 0; i--) {
        HdRec* r = &g_rec[i];
        for (int y = 0; y < r->h; y++) {
            WORD* p = (WORD*)(base + (r->y0 + y) * pitch) + r->x0;
            int o = y * r->w;
            for (int x = 0; x < r->w; x++) {
                if (r->held) {
                    if (p[x] != r->snap[o + x])
                        r->vis[o + x] = 0;
                }  // painted over in a later lock
                else {
                    r->vis[o + x] = p[x] == r->after[o + x];
                    if (r->vis[o + x])
                        p[x] = r->bg[o + x];
                }
            }
        }
        r->held = 1;
    }
    g_hs.ms += hd_ms() - t;
}

static HRESULT CALLBACK hd_fmt(DDPIXELFORMAT* pf, void* u) {
    if ((pf->dwFlags & DDPF_RGB) && (pf->dwFlags & DDPF_ALPHAPIXELS) && pf->dwRGBBitCount == 32 &&
        pf->dwRBitMask == 0xFF0000 && pf->dwRGBAlphaBitMask == 0xFF000000) {
        *(DDPIXELFORMAT*)u = *pf;
        return D3DENUMRET_CANCEL;
    }
    return D3DENUMRET_OK;
}

static HRESULT hd_texture(HdFrame* f, IDirectDraw4* dd, IDirect3DDevice3* dev) {
    HRESULT hr;
    DDSURFACEDESC2 d;
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    if (f->surf && IDirectDrawSurface4_IsLost(f->surf) == DDERR_SURFACELOST) {
        IDirect3DTexture2_Release(f->tex);
        IDirectDrawSurface4_Release(f->surf);
        f->tex = NULL;
        f->surf = NULL;
    }
    if (f->tex)
        return S_OK;
    IDirect3DDevice3_EnumTextureFormats(dev, hd_fmt, &d.ddpfPixelFormat);
    if (!d.ddpfPixelFormat.dwSize)
        return DDERR_INVALIDPIXELFORMAT;
    d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT;
    d.dwWidth = f->tw;
    d.dwHeight = f->th;
    d.ddsCaps.dwCaps = DDSCAPS_TEXTURE;
    d.ddsCaps.dwCaps2 = DDSCAPS2_TEXTUREMANAGE;
    if (FAILED(hr = IDirectDraw4_CreateSurface(dd, &d, &f->surf, NULL)))
        return hr;
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    if (FAILED(hr = IDirectDrawSurface4_Lock(f->surf, NULL, &d, DDLOCK_WAIT | DDLOCK_WRITEONLY, NULL)))
        return hr;
    int w = f->w * f->scale, h = f->h * f->scale;
    for (int y = 0; y < f->th; y++) {
        BYTE* p = (BYTE*)d.lpSurface + y * d.lPitch;
        memset(p, 0, f->tw * 4);
        if (y < h)
            memcpy(p, f->px + y * w * 4, w * 4);
    }
    IDirectDrawSurface4_Unlock(f->surf, NULL);
    hr = IDirectDrawSurface4_QueryInterface(f->surf, &hd_IID_Tex2, (void**)&f->tex);
    logf("IKONY: tekstura %dx%d -> 0x%08lX", f->tw, f->th, hr);
    return hr;
}

// quads for runs of still visible pixels; equal runs in consecutive rows are merged
static int hd_quads(HdRec* r, D3DTLVERTEX* v, int maxq) {
    int nq = 0, W = r->w;

    static struct {
        int a, b, y;
    } act[256];

    int na = 0;
    for (int y = 0; y <= r->h; y++) {
        static struct {
            int a, b;
        } run[256];

        int nr = 0;
        BYTE* s = r->vis + y * W;
        if (y < r->h)
            for (int x = 0; x < W && nr < 256;) {
                if (!s[x]) {
                    x++;
                    continue;
                }
                int a = x;
                while (x < W && s[x])
                    x++;
                run[nr].a = a;
                run[nr++].b = x;
            }
        int same = nr == na;
        for (int i = 0; same && i < nr; i++)
            same = run[i].a == act[i].a && run[i].b == act[i].b;
        if (same && y < r->h)
            continue;
        for (int i = 0; i < na && nq < maxq; i++, nq++) {
            float X0 = (float)(r->x0 + act[i].a), X1 = (float)(r->x0 + act[i].b), Y0 = (float)(r->y0 + act[i].y),
                  Y1 = (float)(r->y0 + y), k = (float)r->f->scale;
            float c[4][2] = {{X0, Y0}, {X1, Y0}, {X1, Y1}, {X0, Y1}};
            static const int ix[6] = {0, 1, 2, 0, 2, 3};
            for (int j = 0; j < 6; j++, v++) {
                float* q = c[ix[j]];
                v->sx = q[0] - g_hd_half;
                v->sy = q[1] - g_hd_half;
                v->sz = 0;
                v->rhw = 1;
                v->color = r->tint;
                v->specular = 0;
                v->tu = ((q[0] - r->x) * k + r->u) / r->f->tw;
                v->tv = ((q[1] - r->y) * k + r->v) / r->f->th;
            }
        }
        na = nr;
        for (int i = 0; i < nr; i++) {
            act[i].a = run[i].a;
            act[i].b = run[i].b;
            act[i].y = y;
        }
    }
    return nq;
}

static void hd_release(HdFrame* f) {
    if (f->tex)
        IDirect3DTexture2_Release(f->tex);
    if (f->surf)
        IDirectDrawSurface4_Release(f->surf);
    f->tex = NULL;
    f->surf = NULL;
}

static void hd_draw(void) {
    static const DWORD rs[][2] = {{D3DRENDERSTATE_ZENABLE, 0}, {D3DRENDERSTATE_ZWRITEENABLE, 0},
        {D3DRENDERSTATE_ALPHABLENDENABLE, 1}, {D3DRENDERSTATE_SRCBLEND, D3DBLEND_SRCALPHA},
        {D3DRENDERSTATE_DESTBLEND, D3DBLEND_INVSRCALPHA}, {D3DRENDERSTATE_CULLMODE, D3DCULL_NONE},
        {D3DRENDERSTATE_ALPHATESTENABLE, 0}, {D3DRENDERSTATE_FOGENABLE, 0}, {D3DRENDERSTATE_FILLMODE, D3DFILL_SOLID},
        {D3DRENDERSTATE_SPECULARENABLE, 0}, {D3DRENDERSTATE_SHADEMODE, D3DSHADE_GOURAUD},
        {D3DRENDERSTATE_COLORKEYENABLE, 0}, {D3DRENDERSTATE_STENCILENABLE, 0}, {D3DRENDERSTATE_TEXTUREPERSPECTIVE, 1},
        {D3DRENDERSTATE_WRAP0, 0}};
    static const DWORD ts[][3] = {{0, D3DTSS_COLOROP, D3DTOP_MODULATE}, {0, D3DTSS_COLORARG1, D3DTA_TEXTURE},
        {0, D3DTSS_COLORARG2, D3DTA_DIFFUSE}, {0, D3DTSS_ALPHAOP, D3DTOP_SELECTARG1},
        {0, D3DTSS_ALPHAARG1, D3DTA_TEXTURE}, {0, D3DTSS_TEXCOORDINDEX, 0}, {0, D3DTSS_ADDRESSU, D3DTADDRESS_CLAMP},
        {0, D3DTSS_ADDRESSV, D3DTADDRESS_CLAMP}, {0, D3DTSS_MAGFILTER, D3DTFG_LINEAR},
        {0, D3DTSS_MINFILTER, D3DTFN_LINEAR}, {0, D3DTSS_MIPFILTER, D3DTFP_NONE}, {1, D3DTSS_COLOROP, D3DTOP_DISABLE},
        {1, D3DTSS_ALPHAOP, D3DTOP_DISABLE}};

    enum { NR = sizeof rs / sizeof rs[0], NT = sizeof ts / sizeof ts[0], MAXQ = 4000 };

    static D3DTLVERTEX* vb;
    DWORD sr[NR], st[NT];
    IDirect3DTexture2* t0 = NULL;
    IDirect3DDevice3* dev = NULL;
    IDirect3DViewport3* vp = NULL;
    HRESULT hr;
    DWORD* fw = HD_FW;
    if (!fw || !fw[16] || !fw[18])
        return;
    if (!vb && !(vb = (D3DTLVERTEX*)malloc(sizeof(D3DTLVERTEX) * 6 * MAXQ)))
        return;
    if (FAILED(hr = IUnknown_QueryInterface((IUnknown*)fw[16], &hd_IID_Dev3, (void**)&dev))) {
        hd_off("to nie jest IDirect3DDevice3", hr);
        return;
    }
    for (int i = 0; i < g_nrec; i++)
        if (FAILED(hr = hd_texture(g_rec[i].f, (IDirectDraw4*)fw[18], dev))) {
            hd_off("tekstura", hr);
            IDirect3DDevice3_Release(dev);
            return;
        }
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
    for (int i = 0; i < NR; i++) {
        IDirect3DDevice3_GetRenderState(dev, rs[i][0], &sr[i]);
        IDirect3DDevice3_SetRenderState(dev, rs[i][0], rs[i][1]);
    }
    for (int i = 0; i < NT; i++) {
        IDirect3DDevice3_GetTextureStageState(dev, ts[i][0], ts[i][1], &st[i]);
        IDirect3DDevice3_SetTextureStageState(dev, ts[i][0], ts[i][1], ts[i][2]);
    }
    IDirect3DDevice3_GetTexture(dev, 0, &t0);
    hr = S_OK;
    int nq = 0;
    IDirect3DTexture2* tex = NULL;
    for (int i = 0; i <= g_nrec && SUCCEEDED(hr); i++) {
        HdRec* r = i < g_nrec ? &g_rec[i] : NULL;
        if (r && !r->held)
            continue;
        if (nq && (!r || r->f->tex != tex || nq > MAXQ / 2)) {
            IDirect3DDevice3_SetTexture(dev, 0, tex);
            for (int a = 0; a < nq && SUCCEEDED(hr); a += 100)
                hr = IDirect3DDevice3_DrawPrimitive(dev, D3DPT_TRIANGLELIST, D3DFVF_TLVERTEX, vb + a * 6,
                    min(100, nq - a) * 6, D3DDP_DONOTUPDATEEXTENTS);
            g_hs.quads += nq;
            nq = 0;
        }
        if (!r)
            break;
        tex = r->f->tex;
        nq += hd_quads(r, vb + nq * 6, MAXQ - nq);
        g_hs.shown++;
        for (int k = 0; k < r->w * r->h; k++)
            if (r->vis[k])
                g_hs.vis++;
            else
                g_hs.hid++;
    }
    IDirect3DDevice3_SetTexture(dev, 0, t0);
    if (t0)
        IDirect3DTexture2_Release(t0);
    for (int i = NT - 1; i >= 0; i--)
        IDirect3DDevice3_SetTextureStageState(dev, ts[i][0], ts[i][1], st[i]);
    for (int i = NR - 1; i >= 0; i--)
        IDirect3DDevice3_SetRenderState(dev, rs[i][0], sr[i]);
    if (SUCCEEDED(sc))
        IDirect3DDevice3_EndScene(dev);
    static int once;
    if (!once) {
        once = 1;
        logf("IKONY: pierwsza ostra ikona: hr 0x%08lX, scena 0x%08lX, widok %lu,%lu %lux%lu, obraz %lux%lu", hr, sc,
            old.dwX, old.dwY, old.dwWidth, old.dwHeight, fw[2], fw[3]);
    }
    if (vpset)
        IDirect3DViewport3_SetViewport2(vp, &old);
    if (vp)
        IDirect3DViewport3_Release(vp);
    IDirect3DDevice3_Release(dev);
    if (FAILED(hr))
        hd_off("DrawPrimitive", hr);
}

static void hd_present(void) {
    if (!g_nhd && !g_hd_on)
        return;
    g_hs.presents++;
    double at = hd_ms();
    if (g_hd_on && g_nrec)
        hd_draw();
    hd_free();
    g_hs.ms += hd_ms() - at;
    DWORD t = GetTickCount();
    if (!g_hs.t0)
        g_hs.t0 = t;
    if (t - g_hs.t0 >= 5000) {
        if (g_hs.draws)
            logf(
                "IKONY: 5 s: klatek %lu, rysowan gry %lu, ostrych %lu, piksele widoczne %lu zasloniete %lu, prostokatow %lu, %.2f ms na klatke",
                g_hs.presents, g_hs.draws, g_hs.shown, g_hs.vis, g_hs.hid, g_hs.quads, g_hs.ms / g_hs.presents);
        memset(&g_hs, 0, sizeof g_hs);
        g_hs.t0 = t;
    }
}
