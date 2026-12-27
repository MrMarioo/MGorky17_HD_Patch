// Background and depth locks without a GPU readback, SSE skinning, and the timing log for all of them. Included by g17mod.c after hdicon.h.
// dgVoodoo copies a surface back from the GPU on every Lock once the GPU has written to it. The game therefore gets surfaces
// that only the CPU ever writes, and a Blt moves them to the real ones. A failed part returns to the old way until the game ends.
#pragma once
#include <intrin.h>
#include "skin_sse.h"
#define LK_HELPER (*(IDirectDrawSurface4**)0x54B0B0)  // the game's own zoom surface, may be missing
#define LK_CUR (*(IDirectDrawSurface4**)0x54B0B4)     // surface locked by 0x407ED0
#define LK_USED (*(DWORD*)0x54B0F8)  // 1 = LK_CUR is LK_HELPER and the game itself blits it after the unlock
#define LK_ZOOMED (*(BYTE*)0x54C058)
#define LK_FW_Z 15  // framework slot of the depth surface
#ifndef LK_PROBE
#define LK_PROBE(at, hr) (hr)
#endif
typedef char(__cdecl* HdLock_t)(void**, DWORD*, char, char);
typedef void(__cdecl* HdVoid_t)(void);
typedef char(__cdecl* LkZ_t)(void**, DWORD*, char);
typedef void(__fastcall* LkSkin_t)(BYTE*, void*, const float*);
static HdLock_t o_HdLock;
static HdVoid_t o_HdUnlock, o_HdPresent, o_ZUnlock, o_FreeHelper;
static LkZ_t o_ZLock;
static LkSkin_t o_Skin;
static BYTE* g_lk;
static int g_lkp;

enum { LK_Z, LK_BG, LK_PANEL, LK_SKIN, LK_KINDS };

static struct {
    const char *name, *file;
    int off, n, fresh, lost;
    double in, out, max;
} lk[LK_KINDS] = {
    {"glebia", "stary_lock_glebi"}, {"tlo", "stary_lock_tla"}, {"panel", NULL}, {"skinning", "stary_skinning"}};

static struct {
    int kind, ours, own, frames, timed, prev, zoom;
    double t0, last, sum, max, flip, was;
} lkf;

static double gd_ms(void);
static int gd_ready;
static void gd_forget(void);

// Close attacks zoom the camera about the screen centre (0x51EC6C, 1 to 2). The background is drawn unzoomed and stretched
// afterwards, models are projected zoomed. lk_plane_x/y turn a screen position into the unzoomed one.
static float lk_zoom(void) {
    float z = *(float*)0x51EC6C;
    return z > 1 && z < 64 ? z : 1;
}

static float lk_plane_x(float x) {
    return 320 + (x - 320) / lk_zoom();
}

static float lk_plane_y(float y) {
    return 240 + (y - 240) / lk_zoom();
}

static void lk_off(int k, const char* why, HRESULT hr) {
    if (!lk[k].off)
        logf("LOCKI: %s WYLACZONE - %s (0x%08lX), stara droga do konca gry", lk[k].name, why, hr);
    lk[k].off = 1;
}

static void lk_add(int k, double in, double out, int fresh) {
    lk[k].in += in;
    lk[k].out += out;
    lk[k].fresh += fresh;
    if (in + out > lk[k].max)
        lk[k].max = in + out;
}

// A lost surface (Alt+Tab, mode change) is not a fault: this frame goes the old way and the next one tries again.
static int lk_lost(int k, IDirectDrawSurface4* s) {
    if (!s || IDirectDrawSurface4_IsLost(s) != DDERR_SURFACELOST)
        return 0;
    gd_forget();
    HRESULT hr = IDirectDrawSurface4_Restore(s);
    static int nl;
    if (nl++ < 10)
        logf("LOCKI: %s, powierzchnia utracona, odtworzenie 0x%08lX", lk[k].name, hr);
    return 1;
}

static IDirectDrawSurface4* lk_target(void) {
    typedef HRESULT(STDMETHODCALLTYPE * GRT)(void*, IDirectDrawSurface4**);
    DWORD* fw = HD_FW;
    IDirectDrawSurface4* s = NULL;
    if (!fw || !fw[16])
        return NULL;
    void* dev = (void*)(ULONG_PTR)fw[16];
    return SUCCEEDED(((GRT)(*(void***)dev)[15])(dev, &s)) ? s : NULL;
}

static HRESULT lk_cpu_copy(IDirectDrawSurface4* to, IDirectDrawSurface4* from) {
    DDSURFACEDESC2 a, b;
    HRESULT hr;
    memset(&a, 0, sizeof a);
    a.dwSize = sizeof a;
    b = a;
    if (FAILED(hr = IDirectDrawSurface4_Lock(from, NULL, &a, DDLOCK_WAIT | DDLOCK_READONLY, NULL)))
        return hr;
    if (SUCCEEDED(hr = IDirectDrawSurface4_Lock(to, NULL, &b, DDLOCK_WAIT, NULL))) {
        DWORD n = min(a.lPitch, b.lPitch);
        for (DWORD y = 0; y < min(a.dwHeight, b.dwHeight); y++)
            memcpy((BYTE*)b.lpSurface + y * b.lPitch, (BYTE*)a.lpSurface + y * a.lPitch, n);
        IDirectDrawSurface4_Unlock(to, NULL);
    }
    IDirectDrawSurface4_Unlock(from, NULL);
    return hr;
}

static int lk_give(int k, IDirectDrawSurface4* to, IDirectDrawSurface4* from) {
    HRESULT hr = LK_PROBE(10 + k, IDirectDrawSurface4_Blt(to, NULL, from, NULL, DDBLT_WAIT, NULL));
    if (SUCCEEDED(hr)) {
        lk[k].lost = 0;
        return 1;
    }
    if (lk_lost(k, from) || hr == DDERR_SURFACELOST || IDirectDrawSurface4_IsLost(to) == DDERR_SURFACELOST) {
        if (++lk[k].lost > 120)
            lk_off(k, "powierzchnia stale utracona", hr);
        return 0;
    }
    lk_off(k, SUCCEEDED(lk_cpu_copy(to, from)) ? "Blt, klatka uratowana kopia CPU" : "Blt i kopia CPU", hr);
    return 0;
}

// Clears the target so dgVoodoo notices pixels the game writes back unchanged; needed only when the game locks the target itself.
static __declspec(noinline) void bufor_czysc(void) {
    static int zle, nl;
    if (zle || HD_SOFT)
        return;
    IDirectDrawSurface4* s = lk_target();
    if (!s)
        return;
    DDBLTFX fx;
    memset(&fx, 0, sizeof fx);
    fx.dwSize = sizeof fx;
    fx.dwFillColor = 0xF81F;
    HRESULT hr = IDirectDrawSurface4_Blt(s, NULL, NULL, NULL, DDBLT_COLORFILL | DDBLT_WAIT, &fx);
    IDirectDrawSurface4_Release(s);
    if (!nl) {
        nl = 1;
        logf("BUFOR: czyszczenie przed tlem, hr 0x%08lX", hr);
    }
    if (FAILED(hr))
        zle = 1;
}

static IDirectDrawSurface4* lk_bg_seen = (IDirectDrawSurface4*)-1;
static int lk_bg_fit;

static int lk_bg_ok(void) {
    if (lk[LK_BG].off || HD_SOFT || LK_ZOOMED)
        return 0;
    IDirectDrawSurface4 *h = LK_HELPER, *t;
    if (h == lk_bg_seen)
        return lk_bg_fit;
    lk_bg_seen = h;
    lk_bg_fit = 0;
    if (!h) {
        logf("LOCKI: gra nie ma powierzchni 0x54B0B0, tlo stara droga");
        return 0;
    }
    if (!(t = lk_target())) {
        lk_bg_seen = (IDirectDrawSurface4*)-1;
        return 0;
    }
    DDSURFACEDESC2 a, b;
    memset(&a, 0, sizeof a);
    a.dwSize = sizeof a;
    b = a;
    HRESULT hr = IDirectDrawSurface4_GetSurfaceDesc(h, &a), h2 = IDirectDrawSurface4_GetSurfaceDesc(t, &b);
    IDirectDrawSurface4_Release(t);
    lk_bg_fit = SUCCEEDED(hr) && SUCCEEDED(h2) && a.dwWidth == b.dwWidth && a.dwHeight == b.dwHeight &&
                a.ddpfPixelFormat.dwRGBBitCount == b.ddpfPixelFormat.dwRGBBitCount &&
                a.ddpfPixelFormat.dwGBitMask == b.ddpfPixelFormat.dwGBitMask;
    logf("LOCKI: powierzchnia 0x54B0B0 jest, %lux%lu %lu bitow, cel %lux%lu %lu bitow, tlo %s", a.dwWidth, a.dwHeight,
        a.ddpfPixelFormat.dwRGBBitCount, b.dwWidth, b.dwHeight, b.ddpfPixelFormat.dwRGBBitCount,
        lk_bg_fit ? "nowa droga" : "stara droga (inny format)");
    return lk_bg_fit;
}

static void ko_panel(void);

static char __cdecl h_HdLock(void** b, DWORD* p, char c, char d) {
    DWORD ret = (DWORD)(ULONG_PTR)_ReturnAddress();
    int k = ret == 0x420786 ? LK_BG : ret == 0x420940 ? LK_PANEL : -1;
    char r = 0;
    lkf.kind = k;
    lkf.ours = 0;
    if (k == LK_PANEL)
        ko_panel();
    double t = gd_ms();
    if (k == LK_BG && !d && lk_bg_ok()) {
        r = (char)LK_PROBE(LK_BG, o_HdLock(b, p, c, 1));
        if (r)
            lkf.ours = 1;
        else {
            LK_USED = 0;
            if (!lk_lost(k, LK_HELPER))
                lk_off(k, "Lock", 0);
        }
    }
    if (!r) {
        if (k == LK_BG)
            bufor_czysc();
        r = o_HdLock(b, p, c, d);
    }
    if (k >= 0) {
        lkf.was = gd_ms() - t;
        if (k == LK_BG && r) {
            lkf.frames++;
            lkf.zoom += d != 0;
        }
    }
    if (r && g_hd_on && !(k == LK_BG && d)) {
        g_lk = (BYTE*)*b;
        g_lkp = (int)*p;
        hd_lock(g_lk, g_lkp);
    }
    return r;
}

static int gd_waiting(void);

static void lk_unlock(void) {
    gd_ready = 0;
    int k = lkf.kind, ours = lkf.ours && LK_CUR && LK_CUR == LK_HELPER;
    lkf.kind = -1;
    lkf.ours = 0;
    double t = gd_ms();
    IDirectDrawSurface4* s;
    o_HdUnlock();
    if (k == LK_BG && !ours && LK_USED && gd_waiting()) {
        int* c = HD_CLIP;
        ((void(__cdecl*)(int, int, int, int))0x408540)(c[0], c[1], c[2], c[3]);
        gd_ready = 1;
    }  // the game's own stretched Blt, moved before the light
    if (ours) {
        LK_USED = 0;
        if ((s = lk_target()) != NULL) {
            gd_ready = lk_give(LK_BG, s, LK_HELPER);
            IDirectDrawSurface4_Release(s);
        } else
            lk_off(LK_BG, "brak celu rysowania", 0);
    }
    if (k >= 0) {
        lk[k].n++;
        lk_add(k, lkf.was, gd_ms() - t, ours);
    }
}

static void hb_pre(void);
static void hb_post(void);
static void gd_before_unlock(void);
static void gd_post(void);
static void rp_after_bg(void);
static double g_hb_ms;

static void __cdecl h_HdUnlock(void) {
    lkf.own++;
    if (gd_waiting()) {
        if (g_hd_locked)
            hd_unlock(g_lk, g_lkp);
        gd_before_unlock();
        lk_unlock();
        gd_post();
    } else {
        double t = gd_ms();
        int bg = lkf.kind == LK_BG;
        hb_pre();
        g_hb_ms += gd_ms() - t;
        if (g_hd_locked)
            hd_unlock(g_lk, g_lkp);
        lk_unlock();
        t = gd_ms();
        hb_post();
        g_hb_ms += gd_ms() - t;
        if (bg)
            rp_after_bg();
    }
    lkf.own--;
}

static IDirectDrawSurface4 *lk_z, *lk_zreal;

static struct {
    int v[9];
    char level[64];
} lk_zkey;

static int lk_z_ours, lk_z_new, lk_z_count;
static WORD* lk_zp;
static int lk_zpitch;

static void lk_z_free(void) {
    if (lk_z)
        IDirectDrawSurface4_Release(lk_z);
    lk_z = lk_zreal = NULL;
}

static int lk_z_get(void) {
    DWORD* fw = HD_FW;
    if (lk[LK_Z].off || HD_SOFT || !fw || !fw[LK_FW_Z] || !fw[18])
        return 0;
    IDirectDrawSurface4* real = (IDirectDrawSurface4*)(ULONG_PTR)fw[LK_FW_Z];
    if (lk_z && lk_zreal == real) {
        if (lk_lost(LK_Z, lk_z)) {
            lk_z_new = 1;
            return 0;
        }
        return 1;
    }
    lk_z_free();
    DDSURFACEDESC2 d;
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    HRESULT hr = IDirectDrawSurface4_GetSurfaceDesc(real, &d);
    if (hr == DDERR_SURFACELOST)
        return 0;
    if (FAILED(hr) || d.ddpfPixelFormat.dwZBufferBitDepth != 16 || d.dwWidth != 640 || d.dwHeight != 480) {
        lk_off(LK_Z, "inna powierzchnia glebi", hr);
        return 0;
    }
    d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT;
    memset(&d.ddsCaps, 0, sizeof d.ddsCaps);
    d.ddsCaps.dwCaps = DDSCAPS_ZBUFFER | DDSCAPS_VIDEOMEMORY;
    if (FAILED(hr = LK_PROBE(20, IDirectDraw4_CreateSurface((IDirectDraw4*)(ULONG_PTR)fw[18], &d, &lk_z, NULL)))) {
        lk_z = NULL;
        lk_off(LK_Z, "utworzenie drugiej glebi", hr);
        return 0;
    }
    lk_zreal = real;
    lk_z_new = 1;
    logf("LOCKI: druga powierzchnia glebi gotowa, glebia nowa droga");
    return 1;
}

// Screen parts outside the background keep whatever was there, so they are set to "far" whenever the view changes.
static void lk_z_far(WORD* p, int pitch) {
    int s[9] = {*(int*)0x54C068, *(int*)0x54C06C, *(int*)0x54C078, *(int*)0x54C07C, LK_ZOOMED, *(int*)0x54C080,
        *(int*)0x54C084, *(int*)0x54C088, *(int*)0x54C08C};
    int lev = strcmp(lk_zkey.level, g_level) != 0;
    lk_zp = p;
    lk_zpitch = pitch;
    if (!lk_z_new && !lev && !memcmp(s, lk_zkey.v, sizeof s))
        return;
    lk_z_new = 0;
    if (lev)
        lk_z_count = 1;
    memcpy(lk_zkey.v, s, sizeof s);
    strcpy(lk_zkey.level, g_level);
    for (int y = 0; y < 480; y++)
        memset((BYTE*)p + y * pitch, 0xFF, 1280);
}

static char __cdecl h_ZLock(void** b, DWORD* p, char c) {
    if ((DWORD)(ULONG_PTR)_ReturnAddress() != 0x420705) {
        lkf.was = -1;
        return o_ZLock(b, p, c);
    }
    double t = gd_ms();
    char r = 0;
    lk_z_ours = 0;
    if (lk_z_get()) {
        DWORD* fw = HD_FW;
        fw[LK_FW_Z] = (DWORD)(ULONG_PTR)lk_z;
        r = (char)LK_PROBE(LK_Z, o_ZLock(b, p, c));
        fw[LK_FW_Z] = (DWORD)(ULONG_PTR)lk_zreal;
        if (r) {
            lk_z_ours = 1;
            lk_z_far((WORD*)*b, (int)*p);
        } else if (!lk_lost(LK_Z, lk_z))
            lk_off(LK_Z, "Lock", 0);
    }
    if (!r)
        r = o_ZLock(b, p, c);
    lkf.was = gd_ms() - t;
    if (!r)
        lkf.was = -1;
    return r;
}

static void __cdecl h_ZUnlock(void) {
    int ours = lk_z_ours && lk_z && *(IDirectDrawSurface4**)0x54B0B8 == lk_z;
    lk_z_ours = 0;
    if (ours && lk_z_count) {
        lk_z_count = 0;
        int n = 0;
        for (int y = 0; y < 480; y++)
            for (int x = 0; x < 640; x++)
                n += lk_zp[y * lk_zpitch / 2 + x] != 0xFFFF;
        logf("LOCKI: glebia planszy %s: gra zapisala %.2f%% ekranu", g_level, n / 3072.0);
    }
#ifdef DEPTH_DUMP
    static int nth;
    if (ours && ++nth % 120 == 0) {
        char p[MAX_PATH];
        _snprintf(p, MAX_PATH, "%smod\\depth_%s.bin", g_dir, g_level);
        FILE* f = fopen(p, "wb");
        for (int y = 0; f && y < 480; y++)
            fwrite(lk_zp + y * lk_zpitch / 2, 2, 640, f);
        if (f)
            fclose(f);
    }
#endif
    double t = gd_ms();
    o_ZUnlock();
    if (ours)
        lk_give(LK_Z, lk_zreal, lk_z);
    if (lkf.was >= 0) {
        lk[LK_Z].n++;
        lk_add(LK_Z, lkf.was, gd_ms() - t, ours);
    }
    lkf.was = -1;
}

// 0x408510 runs before the game releases its Direct3D objects; a surface kept past it would keep the old IDirectDraw4 alive.
static void __cdecl h_FreeHelper(void) {
    gd_forget();
    lk_z_free();
    lk_bg_seen = (IDirectDrawSurface4*)-1;
    o_FreeHelper();
}

static void __fastcall lk_Skin(BYTE* self, void* edx, const float* m) {
    double t = gd_ms();
    int f = !lk[LK_SKIN].off;
    if (f) {
        h_Skin(self, edx, m);
        const float* q = (const float*)(self + 0x4C);
        if (LK_PROBE(LK_SKIN, *(void**)(self + 0x7C) && m && *(int*)(self + 0x20) > 0 &&
                                  !(q[0] <= q[3] && q[1] <= q[4] && q[2] <= q[5] && q[0] > -1e6f && q[1] > -1e6f &&
                                      q[2] > -1e6f && q[3] < 1e6f && q[4] < 1e6f && q[5] < 1e6f))) {
            lk_off(LK_SKIN, "zly wynik SSE", 0);
            f = 0;
        }
    }
    if (!f)
        o_Skin(self, edx, m);
    lk[LK_SKIN].n++;
    lk_add(LK_SKIN, gd_ms() - t, 0, f);
}

static const char* lk_way(int k, const char* old, const char* neu) {
    return !lk[k].n ? "-" : !lk[k].fresh ? old : lk[k].fresh == lk[k].n ? neu : "nowa i stara";
}

static void lk_report(double now) {
    if (!lkf.t0)
        lkf.t0 = now;
    if (now - lkf.t0 < 5000)
        return;
    if (lkf.frames) {
        double f = lkf.frames;
        char s[400];
        int n = 0;
        for (int k = 0; k < LK_PANEL + 1; k++)
            n += _snprintf(s + n, sizeof s - n, " | %s [%s] %.3f+%.3f, najdluzej %.2f", lk[k].name,
                lk_way(k, "stara", "nowa"), lk[k].in / f, lk[k].out / f, lk[k].max);
        logf(
            "LOCKI: 5 s: klatek %d (zoom %d), %.1f kl./s, klatka %.2f ms, najdluzsza %.1f, pokazanie %.2f%s | %s [%s] %.3f ms, siatek %.1f, ms na klatke, blokada+oddanie",
            lkf.frames, lkf.zoom, lkf.timed ? 1000 * lkf.timed / lkf.sum : 0, lkf.timed ? lkf.sum / lkf.timed : 0,
            lkf.max, lkf.flip / f, s, lk[LK_SKIN].name, lk_way(LK_SKIN, "gra", "SSE"), lk[LK_SKIN].in / f,
            lk[LK_SKIN].n / f);
    }
    gd_forget();
    for (int k = 0; k < LK_KINDS; k++) {
        lk[k].n = lk[k].fresh = 0;
        lk[k].in = lk[k].out = lk[k].max = 0;
    }
    lkf.frames = lkf.timed = lkf.zoom = lkf.prev = 0;
    lkf.sum = lkf.max = lkf.flip = 0;
    lkf.t0 = now;
}

static void ko_flush(void);

static void __cdecl h_HdPresent(void) {
    static int nf;
    lkf.own++;
    hd_present();
    lkf.own--;
    double a = gd_ms();
    o_HdPresent();
    double b = gd_ms();
    int fight = lkf.frames != nf;
    if (fight) {
        lkf.flip += b - a;
        if (lkf.prev && lkf.last) {
            double d = b - lkf.last;
            lkf.sum += d;
            lkf.timed++;
            if (d > lkf.max)
                lkf.max = d;
        }
    }
    lkf.prev = fight;
    lkf.last = b;
    ko_flush();
    lk_report(b);
    nf = lkf.frames;
}

static int lk_same(DWORD at, const BYTE* s, int n) {
    return !IsBadReadPtr((void*)(ULONG_PTR)at, n) && !memcmp((void*)(ULONG_PTR)at, s, n);
}

static void install_locks(void) {
    static const BYTE s1[] = {0x8A, 0x44, 0x24, 0x10, 0x53, 0x33, 0xDB}, s2[] = {0xA1, 0xB4, 0xB0, 0x54, 0x00},
                      s3[] = {0x8B, 0x0D, 0x48, 0xB0, 0x54, 0x00}, sz[] = {0xA1, 0x60, 0xB0, 0x54, 0x00},
                      sh[] = {0xA1, 0xB0, 0xB0, 0x54, 0x00}, sk[] = {0x8B, 0x41, 0x7C, 0x83, 0xEC, 0x44};
    for (int k = 0; k < LK_KINDS; k++)
        if (lk[k].file) {
            char p[MAX_PATH];
            _snprintf(p, MAX_PATH, "%smod\\%s", g_dir, lk[k].file);
            lk[k].off = GetFileAttributesA(p) != INVALID_FILE_ATTRIBUTES;
            logf("LOCKI: %s %s", lk[k].name, lk[k].off ? "stara droga (plik wylaczajacy w mod)" : "nowa droga");
        }
    if (lk_same(0x407ED0, s1, sizeof s1) && lk_same(0x408160, s2, sizeof s2) && lk_same(0x407DC0, s3, sizeof s3) &&
        lk_same(0x4081E0, sz, sizeof sz) && lk_same(0x4083F0, sz, sizeof sz) && lk_same(0x408510, sh, sizeof sh)) {
        o_HdLock = (HdLock_t)inline_hook(0x407ED0, s1, sizeof s1, (void*)h_HdLock, "bufor-lock");
        o_HdUnlock = (HdVoid_t)inline_hook(0x408160, s2, sizeof s2, (void*)h_HdUnlock, "bufor-unlock");
        o_HdPresent = (HdVoid_t)inline_hook(0x407DC0, s3, sizeof s3, (void*)h_HdPresent, "bufor-present");
        o_ZLock = (LkZ_t)inline_hook(0x4081E0, sz, sizeof sz, (void*)h_ZLock, "glebia-lock");
        o_ZUnlock = (HdVoid_t)inline_hook(0x4083F0, sz, sizeof sz, (void*)h_ZUnlock, "glebia-unlock");
        o_FreeHelper = (HdVoid_t)inline_hook(0x408510, sh, sizeof sh, (void*)h_FreeHelper, "bufor-zwolnienie");
    } else
        logf("LOCKI: inna wersja exe, blokady bez zmian");
    o_Skin = (LkSkin_t)inline_hook(0x4C65B0, sk, sizeof sk, (void*)lk_Skin, "skinning-sse");
}
