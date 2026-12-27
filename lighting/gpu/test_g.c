// The whole patch with real models: fighters built like the game's are drawn by its own method 0x42A1E0 in the game's frame order.
// Usage: test_g.exe okno|pelny scene.txt log.txt [picture]. Scene lines: plansza name bg.raw width sx sy frames zoom | aktor model texture frame x y angle weapon|- wtexture|- burning(0/1) | ekran ... (the same, x y in background pixels) | blysk x y z | jedzie dx dy
// slad x y height x y height puffs size r g b texture blend (1 add, 2 alpha): a trail drawn by the game's own 0x4CD300, texture = efekty\name_size_format.raw | pola x y columns rows kind: battle fields, x y in background pixels, in the next lines in fields from the first; kind 0 walk, 1 enemy walk, 2 attack, 3 effect, 4 cross, 5 use, 6 area
// OD_KLATKI=n saves every frame from n on. KTO=1 logs which characters cast a shadow from the fire in every frame. GRA_OGIEN=1 draws the flames with the game's own 0x4DC560. PLOMIEN=dx,dy,dz,w,h: place of the flame relative to the burning actor and half of its size in pixels.
// Environment: WYL=file,file switches in mod\, BEZOG=1 fire outside the screen as before the change, GDZGON=n shared device dies at frame n, UTRATA=n surfaces restored at frame n, RYBLAD=n module fails at frame n, SIATKI=n meshes freed at frame n, PRZEWIN=px scroll per frame, WYJATEK=n fault while collecting at frame n, BEZNAZWY=1 effect textures without a name, BEZKOSCI=1 no bones for any fighter (the game does it for objects without animation)
// BEZPLIKU=1: every level as if it had no light file, 2: every second one, positions only in the world (aktor). LAMPY=n: static lights of the game around the first fighter. CIENIE=1: the game's own shadows, in the order of 0x420500. POLYSK=0: moving lights without gloss.
#define main e_main
#include "test_e.c"
#undef main
#undef EXE
#pragma comment(lib, "gdiplus.lib")
#include <math.h>
#define h_FaceNormals sc_FaceNormals
#define h_NormNeg sc_NormNeg
#include "rys/scene.h"
#undef h_FaceNormals
#include "rys/picture.h"
#define FMAX 10
static const GUID I_TEX = {0x93281502, 0x8cf8, 0x11d0, {0x89, 0xab, 0x00, 0xa0, 0xc9, 0x05, 0x41, 0x29}};
static Actor act[FMAX];
static int na, pali[FMAX], k0[FMAX];
static char stn[32][64];
static int ntx = 2;
static float bl[3];
static int blysk;
static int jdx, jdy;
static DWORD vt[64];
static BYTE plo[15][0x40];
static DWORD pl[16];
static float wys[FMAX];  // height above the ground
static int ekr[FMAX];    // position given in background pixels instead of the world

static void na_ziemi(float x, float y, float* o) {
    float p[3], e[3];
    rt_unproj(x, y, rt.orto ? 0 : -.8f, p);
    rt_unproj(x, y, rt.orto ? 100 : -1.f, e);
    float t = (rt.gz - p[2]) / (e[2] - p[2]);
    for (int i = 0; i < 3; i++)
        o[i] = p[i] + (e[i] - p[i]) * t;
}

static int __fastcall v_one(void* o, void* e) {
    (void)o;
    (void)e;
    return 1;
}

static int texid(const char* n) {
    for (int i = 2; i < ntx; i++)
        if (!strcmp(stn[i], n))
            return i;
    char p[300];
    int w, h;
    _snprintf(p, 300, "../../../textures/new/%s.png", n);
    if (GetFileAttributesA(p) == INVALID_FILE_ATTRIBUTES)
        _snprintf(p, 300, "../../../textures/postacie/inne/%s.png", n);
    BYTE* b = img(p, &w, &h);
    DDSURFACEDESC2 d;
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT | DDSD_MIPMAPCOUNT;
    d.dwWidth = w;
    d.dwHeight = h;
    d.dwMipMapCount = 1;
    while ((w >> d.dwMipMapCount) && (h >> d.dwMipMapCount))
        d.dwMipMapCount++;
    d.ddsCaps.dwCaps = DDSCAPS_TEXTURE | DDSCAPS_MIPMAP | DDSCAPS_COMPLEX;
    d.ddsCaps.dwCaps2 = DDSCAPS2_TEXTUREMANAGE;
    d.ddpfPixelFormat.dwSize = 32;
    d.ddpfPixelFormat.dwFlags = DDPF_RGB;
    d.ddpfPixelFormat.dwRGBBitCount = 16;
    d.ddpfPixelFormat.dwRBitMask = 0xF800;
    d.ddpfPixelFormat.dwGBitMask = 0x7E0;
    d.ddpfPixelFormat.dwBBitMask = 0x1F;
    IDirectDrawSurface4 *s, *t, *u;
    CK(IDirectDraw4_CreateSurface(dd, &d, &s, NULL));
    t = s;
    for (;;) {
        DDSURFACEDESC2 q;
        memset(&q, 0, sizeof q);
        q.dwSize = sizeof q;
        CK(IDirectDrawSurface4_Lock(t, NULL, &q, DDLOCK_WAIT, NULL));
        for (int y = 0; y < h; y++)
            for (int x = 0; x < w; x++) {
                BYTE* c = b + (y * w + x) * 4;
                ((WORD*)((BYTE*)q.lpSurface + y * q.lPitch))[x] =
                    (WORD)((c[2] >> 3) << 11 | (c[1] >> 2) << 5 | c[0] >> 3);
            }
        IDirectDrawSurface4_Unlock(t, NULL);
        DDSCAPS2 c = {DDSCAPS_TEXTURE | DDSCAPS_MIPMAP};
        if (w < 2 || h < 2 || FAILED(IDirectDrawSurface4_GetAttachedSurface(t, &c, &u)))
            break;
        t = u;
        w /= 2;
        h /= 2;
        for (int y = 0; y < h; y++)
            for (int x = 0; x < w; x++)
                for (int k = 0; k < 4; k++)
                    b[(y * w + x) * 4 + k] =
                        (BYTE)((b[(y * 2 * w * 2 + x * 2) * 4 + k] + b[(y * 2 * w * 2 + x * 2 + 1) * 4 + k] +
                                   b[((y * 2 + 1) * w * 2 + x * 2) * 4 + k] +
                                   b[((y * 2 + 1) * w * 2 + x * 2 + 1) * 4 + k] + 2) /
                               4);
    }
    free(b);
    BYTE* o = calloc(1, 0x40);
    CK(IDirectDrawSurface4_QueryInterface(s, &I_TEX, (void**)(o + 8)));
    static char nm[32][96];
    sprintf(nm[ntx], "gfx_3d\\%s.3df", n);
    *(char**)(o + 0x24) = nm[ntx];
    G(0x54A5DC + ntx * 4, void*) = o;
    strcpy(stn[ntx], n);
    return ntx++;
}

static float levf(const char* s, const char* k) {
    const char* p = s;
    size_t n = strlen(k);
    while ((p = strstr(p, k)) && p[n] != '=' && p[n] != ' ')
        p += n;
    return p ? (float)atof(strchr(p, '=') + 1) : 0;
}

static Level g_lev;
static int g_first;

static void level_files(const char* lev) {  // camera from .lev, the level's own lights from .lts
    char p[300], s[400];
    long n;
    const char* k = strrchr(lev, '_') + 1;
    _snprintf(p, 300, "../../dat_%s/%s.lev", k, lev);
    char* b = (char*)slurp(p, &n);
    b[n] = 0;
    Level* L = &g_lev;
    memset(L, 0, sizeof *L);
    L->front = levf(b, "frontPlane");
    L->back = levf(b, "backPlane");
    L->view[0] = levf(b, "viewX");
    L->view[1] = levf(b, "viewY");
    L->view[2] = levf(b, "viewZ");
    L->aim[0] = levf(b, "aimX");
    L->aim[1] = levf(b, "aimY");
    L->aim[2] = levf(b, "aimZ");
    L->angle = levf(b, "angle");
    L->scale = levf(b, "cameraScale");
    L->persp = L->angle > 0;
    free(b);
    _snprintf(p, 300, "../../dat_%s/%s.lts", k, lev);
    FILE* f = fopen(p, "r");
    float a[7];
    int c = 0;
    while (f && fgets(s, 400, f)) {
        if (sscanf(s, "pos: %f,%f,%f, color: %f,%f,%f, range: %f", a, a + 1, a + 2, a + 3, a + 4, a + 5, a + 6) == 7) {
            float* o = (float*)((BYTE*)0x612A00 + c++ * 0x30);
            memset(o, 0, 0x30);
            memcpy(o + 3, a + 3, 12);
            memcpy(o + 8, a, 12);
            o[11] = a[6];
        }
        sscanf(s, "ambient=%f,%f,%f", (float*)0x602164, (float*)0x602168, (float*)0x60216C);
        sscanf(s, "directionalColor=%f,%f,%f", (float*)0x60217C, (float*)0x602180, (float*)0x602184);
        sscanf(s, "shadowLight=%f,%f,%f", (float*)0x6039F0, (float*)0x6039F4, (float*)0x6039F8);
        sscanf(s, "shadowIntensity=%f", (float*)0x526D78);
    }
    if (f)
        fclose(f);
    else
        logf("brak %s", p);
    G(0x61EA00, int) = g_first = c;
    logf("plansza %s: swiatel gry %d, otoczenie %.2f, kierunkowe %.2f, kat %.1f", lev, c, G(0x602164, float),
        G(0x60217C, float), L->angle);
}

static void fighter(int i) {
    Actor* a = &act[i];
    if (!a->fake)
        a->fake = calloc(1, 0x25000);
    BYTE* f = a->fake;
    G(f, void*) = vt;
    G(f + 0x5C, int) = 1;
    if (i + 2 != na || !envi("PUSTE", 0))
        G(f + 0x2C0, void*) = i + 1 < na ? act[i + 1].fake : NULL;
    G(f + 0x311C, int) = 0xFF;
    G(f + 0x3120, int) = 0;
    G(f + 0x2456C, void*) = &a->pos[0];
    G(f + 0x24570, void*) = &a->pos[1];
    G(f + 0x24574, void*) = &a->pos[2];
    G(f + 0x2457C, void*) = &a->ang;
    memcpy(f + 0x24588, a->pose, 8);
    if (a->M->nb == 1 || envi("BEZKOSCI", 0))
        G(f + 0x2458C, void*) = NULL;
    G(f + 0x245AC, int) = a->k % a->M->nk;
    G(f + 0x245C4, void*) = a->M->mo;
    G(f + 0x248DC, int) = pali[i];
}

static int __fastcall zly(void* o, void* e) {
    if (rh.mode == 1) {
        float t[9], tt[3];
        rh_matrix(act[0].M->mo, t, tt);
        *(volatile int*)0 = 0;
    }
    return ((int(__fastcall*)(void*, void*))0x42A1E0)(o, 0);
}

static int f_name(const BYTE* o) {
    const DWORD* A = pl;
    return A[1 + ((DWORD)((int)(ULONG_PTR)o >> 8) + G(0x54C37C, DWORD)) % A[0]];
}

static float q_h = 1;

static void quad(int tex, const float* P, float r) {
    static const WORD q[6] = {0, 1, 2, 0, 2, 3};
    D3DTLVERTEX v[6];
    float s[3];
    rt_proj((float*)P, s);
    float z = rt.orto ? .45f : -s[2], cx = 320 + (s[0] - g_sx - 320) * g_z, cy = 240 + (s[1] - g_sy - 240) * g_z;
    r *= g_z;
    if (cx + r < 0 || cx - r > 640 || cy + r < 0 || cy - r > 480)
        return;
    memset(v, 0, sizeof v);
    for (int i = 0; i < 6; i++) {
        int c = q[i];
        v[i].sx = cx + (c == 1 || c == 2 ? r : -r);
        v[i].sy = cy + (c > 1 ? r : -r) * q_h;
        v[i].sz = z;
        v[i].rhw = rt.orto ? 1 : 1 / z;
        v[i].color = 0xFFFFFFFF;
        v[i].tu = (float)(c == 1 || c == 2);
        v[i].tv = (float)(c > 1);
    }
    IDirect3DDevice3_SetTexture(dev, 0, *(IDirect3DTexture2**)(G(0x54A5DC + tex * 4, BYTE*) + 8));
    rs(D3DRENDERSTATE_ALPHABLENDENABLE, 1);
    rs(D3DRENDERSTATE_SRCBLEND, D3DBLEND_ONE);
    rs(D3DRENDERSTATE_DESTBLEND, D3DBLEND_ONE);
    rs(D3DRENDERSTATE_ZWRITEENABLE, 0);
    rs(D3DRENDERSTATE_ZENABLE, 0);
    {
        static WORD ix[6] = {0, 1, 2, 3, 4, 5};
        if (tex == 1)
            IDirect3DDevice3_DrawIndexedPrimitive(dev, D3DPT_TRIANGLELIST, D3DFVF_TLVERTEX, v, 6, ix, 6, 0);
        else
            IDirect3DDevice3_DrawPrimitive(dev, D3DPT_TRIANGLELIST, D3DFVF_TLVERTEX, v, 6, 0);
    }
    rs(D3DRENDERSTATE_ZENABLE, 1);
    rs(D3DRENDERSTATE_ALPHABLENDENABLE, 0);
    rs(D3DRENDERSTATE_ZWRITEENABLE, 1);
    G(0x51C9D4, int) = -2;
}

static int flame_tex(void) {  // a soft round spot for the flame and the shot
    for (int t = 0; t < 2; t++) {
        DDSURFACEDESC2 d;
        IDirectDrawSurface4* s;
        memset(&d, 0, sizeof d);
        d.dwSize = sizeof d;
        d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT;
        d.dwWidth = d.dwHeight = 64;
        d.ddsCaps.dwCaps = DDSCAPS_TEXTURE;
        d.ddsCaps.dwCaps2 = DDSCAPS2_TEXTUREMANAGE;
        d.ddpfPixelFormat.dwSize = 32;
        d.ddpfPixelFormat.dwFlags = DDPF_RGB;
        d.ddpfPixelFormat.dwRGBBitCount = 16;
        d.ddpfPixelFormat.dwRBitMask = 0xF800;
        d.ddpfPixelFormat.dwGBitMask = 0x7E0;
        d.ddpfPixelFormat.dwBBitMask = 0x1F;
        CK(IDirectDraw4_CreateSurface(dd, &d, &s, NULL));
        memset(&d, 0, sizeof d);
        d.dwSize = sizeof d;
        CK(IDirectDrawSurface4_Lock(s, NULL, &d, DDLOCK_WAIT, NULL));
        for (int y = 0; y < 64; y++)
            for (int x = 0; x < 64; x++) {
                float r = 1 - (float)sqrt((x - 31.5) * (x - 31.5) + (y - 31.5) * (y - 31.5)) / 31;
                if (r < 0)
                    r = 0;
                ((WORD*)((BYTE*)d.lpSurface + y * d.lPitch))[x] =
                    (WORD)((int)(31 * min(1, r * 2)) << 11 | (int)(63 * r) << 5 | (int)(31 * r * r * r));
            }
        IDirectDrawSurface4_Unlock(s, NULL);
        IDirect3DTexture2* q;
        CK(IDirectDrawSurface4_QueryInterface(s, &I_TEX, (void**)&q));
        if (t) {
            static DWORD o[16];
            o[2] = (DWORD)q;
            o[9] = (DWORD) "gfx_3d\\effects\\chaingun\\blysk01.3df";
            G(0x54A5DC + 4, void*) = o;
        } else
            for (int i = 0; i < 15; i++) {
                static char nm[15][64];
                sprintf(nm[i], "gfx_3d\\effects\\flame\\plom%04d.3df", i + 1);
                G(plo[i] + 8, void*) = q;
                G(plo[i] + 0x24, char*) = nm[i];
                G(0x54A5DC + (100 + i) * 4, void*) = plo[i];
                pl[i + 1] = 100 + i;
            }
    }
    // Real frames of the flame, 128x256 RGB565, when ogien\pNN.raw exist.
    for (int i = 0; i < 15; i++) {
        char p[MAX_PATH];
        sprintf(p, "%sogien\\p%02d.raw", g_dir, i + 1);
        FILE* h = fopen(p, "rb");
        if (!h)
            break;
        static BYTE b[65536];
        size_t n = fread(b, 1, sizeof b, h);
        fclose(h);
        if (n != sizeof b)
            break;
        DDSURFACEDESC2 d;
        IDirectDrawSurface4* s;
        memset(&d, 0, sizeof d);
        d.dwSize = sizeof d;
        d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT;
        d.dwWidth = 128;
        d.dwHeight = 256;
        d.ddsCaps.dwCaps = DDSCAPS_TEXTURE;
        d.ddsCaps.dwCaps2 = DDSCAPS2_TEXTUREMANAGE;
        d.ddpfPixelFormat.dwSize = 32;
        d.ddpfPixelFormat.dwFlags = DDPF_RGB;
        d.ddpfPixelFormat.dwRGBBitCount = 16;
        d.ddpfPixelFormat.dwRBitMask = 0xF800;
        d.ddpfPixelFormat.dwGBitMask = 0x7E0;
        d.ddpfPixelFormat.dwBBitMask = 0x1F;
        CK(IDirectDraw4_CreateSurface(dd, &d, &s, NULL));
        memset(&d, 0, sizeof d);
        d.dwSize = sizeof d;
        CK(IDirectDrawSurface4_Lock(s, NULL, &d, DDLOCK_WAIT, NULL));
        for (int y = 0; y < 256; y++)
            memcpy((BYTE*)d.lpSurface + y * d.lPitch, b + y * 256, 256);
        IDirectDrawSurface4_Unlock(s, NULL);
        IDirect3DTexture2* q;
        CK(IDirectDrawSurface4_QueryInterface(s, &I_TEX, (void**)&q));
        G(plo[i] + 8, void*) = q;
    }
    pl[0] = 15;
    G(0x63CED0, void*) = pl;
    return 0;
}

static struct {
    float a[3], b[3], r, k[3];
    int n, tex, tryb;
} sl[4];

static int nsl;
static float po[8][5];
static int npo;

static int efekt(const char* n) {  // efekty\name_size_565.raw or _4444.raw
    static int nr = 60;

    static struct {
        char n[64];
        int i;
    } m[8];

    static int nm;
    for (int i = 0; i < nm; i++)
        if (!strcmp(m[i].n, n))
            return m[i].i;
    int w = 0, f = 0;
    const char* p = strchr(n, '_');
    sscanf(p, "_%d_%d", &w, &f);
    char q[300];
    long len;
    _snprintf(q, 300, "%sefekty\\%s.raw", g_dir, n);
    BYTE* b = (BYTE*)slurp(q, &len);
    DDSURFACEDESC2 d;
    IDirectDrawSurface4* s;
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT;
    d.dwWidth = d.dwHeight = w;
    d.ddsCaps.dwCaps = DDSCAPS_TEXTURE;
    d.ddsCaps.dwCaps2 = DDSCAPS2_TEXTUREMANAGE;
    d.ddpfPixelFormat.dwSize = 32;
    d.ddpfPixelFormat.dwFlags = DDPF_RGB | (f == 4444 ? DDPF_ALPHAPIXELS : 0);
    d.ddpfPixelFormat.dwRGBBitCount = 16;
    d.ddpfPixelFormat.dwRBitMask = f == 4444 ? 0xF00 : 0xF800;
    d.ddpfPixelFormat.dwGBitMask = f == 4444 ? 0xF0 : 0x7E0;
    d.ddpfPixelFormat.dwBBitMask = f == 4444 ? 0xF : 0x1F;
    if (f == 4444)
        d.ddpfPixelFormat.dwRGBAlphaBitMask = 0xF000;
    CK(IDirectDraw4_CreateSurface(dd, &d, &s, NULL));
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    CK(IDirectDrawSurface4_Lock(s, NULL, &d, DDLOCK_WAIT, NULL));
    for (int y = 0; y < w; y++)
        memcpy((BYTE*)d.lpSurface + y * d.lPitch, b + y * w * 2, w * 2);
    IDirectDrawSurface4_Unlock(s, NULL);
    free(b);
    BYTE* o = calloc(1, 0x40);
    char* nz = calloc(1, 96);
    CK(IDirectDrawSurface4_QueryInterface(s, &I_TEX, (void**)(o + 8)));
    sprintf(nz, "gfx_3d\\Effects\\%.*s\\a01.3df", (int)(p - n), n);
    *(char**)(o + 0x24) = envi("BEZNAZWY", 0) ? NULL : nz;
    G(0x54A5DC + nr * 4, void*) = o;
    strcpy(m[nm].n, n);
    m[nm++].i = nr;
    return nr++;
}

static void slad(
    int i) {  // the trail object of the game: 32 puffs of 16 bytes from +0x320, animation (count, textures, +0x404 blend) at +0x2D0
    static BYTE o[0x520], an[0x408];
    float a[3], b[3];
    memset(o, 0, sizeof o);
    memset(an, 0, sizeof an);
    G(an, int) = 1;
    G(an + 4, int) = sl[i].tex;
    G(an + 0x404, int) = sl[i].tryb;
    na_ziemi(sl[i].a[0], sl[i].a[1], a);
    na_ziemi(sl[i].b[0], sl[i].b[1], b);
    a[2] += sl[i].a[2];
    b[2] += sl[i].b[2];
    G(o + 0x2D0, void*) = an;
    G(o + 0x2E8, int) = 32;
    G(o + 0x2EC, int) = sl[i].n;
    G(o + 0x300, float) = sl[i].r;
    G(o + 0x304, float) = 1;
    G(o + 0x308, float) = 1;
    for (int k = 0; k < 3; k++)
        G(o + 0x310 + k * 4, float) = sl[i].k[k];
    for (int j = 0; j < sl[i].n; j++) {
        float t = sl[i].n > 1 ? (float)j / (sl[i].n - 1) : 0;
        for (int k = 0; k < 3; k++)
            G(o + 0x320 + j * 16 + k * 4, float) = a[k] + (b[k] - a[k]) * t;
        o[0x32C + j * 16] = 1;
    }
    ((void(__cdecl*)(void))0x45DC40)();
    ((void(__fastcall*)(void*, void*))0x4CD300)(o, 0);
    ((void(__cdecl*)(void))0x45D7C0)();
    G(0x51C9D4, int) = -2;
}

// Stands in for 0x47CFD0: an untextured field of 51 x 51 units, vertex layout of the game's.
static float po_o[3];

static void __cdecl pole_gry(int x, int y, float r, float g, float b, float a, int shape) {
    static struct {
        float x, y, z, w;
        DWORD c, s;
        float t[4];
    } v[4];

    static WORD ix[6] = {0, 1, 2, 0, 2, 3};
    memset(v, 0, sizeof v);
    for (int k = 0; k < 4; k++) {
        float P[3] = {po_o[0] + (x - 60 + (k == 1 || k == 2)) * 51, po_o[1] + (y - 60 + (k > 1)) * 51, po_o[2] + 1},
              s[3];
        rt_proj(P, s);
        v[k].x = 320 + (s[0] - g_sx - 320) * g_z;
        v[k].y = 240 + (s[1] - g_sy - 240) * g_z;
        v[k].z = rt.orto ? .499f : -s[2];
        v[k].w = rt.orto ? 1 : -1 / s[2];
        v[k].c = (DWORD)(a * 255) << 24 | (DWORD)(r * 255) << 16 | (DWORD)(g * 255) << 8 | (DWORD)(b * 255);
    }
    IDirect3DDevice3_DrawIndexedPrimitive(dev, D3DPT_TRIANGLELIST, 0x2C4, v, 4, ix, 6, 0);
}

static void pola(void) {
    static const DWORD at[7] = {0x5BB9A4, 0x5BB9BC, 0x5BB974, 0x5BB95C, 0x5BB944, 0x5BB92C, 0x5BB914};
    static const BYTE kol[7][3] = {
        {20, 140, 50}, {20, 140, 50}, {210, 76, 76}, {210, 210, 0}, {200, 200, 200}, {178, 178, 50}, {50, 50, 178}};
    na_ziemi(po[0][0], po[0][1], po_o);
    for (int k = 0; k < 7; k++)
        memcpy((void*)at[k], kol[k], 3);
    G(0x5BBBC8, float) = .3f;
    IDirect3DDevice3_SetTexture(dev, 0, NULL);
    rs(D3DRENDERSTATE_ALPHABLENDENABLE, 1);
    rs(D3DRENDERSTATE_SRCBLEND, D3DBLEND_SRCALPHA);
    rs(D3DRENDERSTATE_DESTBLEND, D3DBLEND_INVSRCALPHA);
    rs(D3DRENDERSTATE_ZWRITEENABLE, 0);
    int stare = getenv("STARE_POLA") != NULL;
    o_KfDraw = pole_gry;
    for (int i = 0; i < npo; i++) {
        const BYTE* c = kol[(int)po[i][4]];
        int w = (int)po[i][2], h = (int)po[i][3];
        for (int j = 0; j < w * h; j++) {
            int x = 60 + (i ? (int)po[i][0] : 0) + j % w, y = 60 + (i ? (int)po[i][1] : 0) + j / w;
            float al = .3f * (po[i][4] == 2 ? 1 - .12f * (j / w) : 1);
            (stare ? pole_gry : h_KfDraw)(x, y, c[0] / 255.f, c[1] / 255.f, c[2] / 255.f, al, 0);
        }
    }
    if (!stare)
        kf_flush();
    rs(D3DRENDERSTATE_ALPHABLENDENABLE, 0);
    rs(D3DRENDERSTATE_ZWRITEENABLE, 1);
    G(0x51C9D4, int) = -2;
}

// Runs the game's own instructions that fill the colour of the two hit lights, as the patch has left them.
static void cios_proba(void) {
    static float L[2][16];
    static float poz[3] = {7, 8, 9};
    BYTE* c = (BYTE*)VirtualAlloc(NULL, 4096, MEM_COMMIT, PAGE_EXECUTE_READWRITE);
    float *a = L[0], *b = L[1], *q = poz;
    memcpy(c, (void*)0x4917C2, 27);
    c[27] = 0xE8;
    *(int*)(c + 28) = (int)(0x4445D0 - (DWORD)(ULONG_PTR)(c + 32));
    c[32] = 0xC3;
    BYTE* d = c + 64;
    memcpy(d, (void*)0x491CFB, 14);
    d[14] = 0xC3;
    __asm { pushad }
    __asm {
        mov edi, a
    }
    __asm { lea edx, [edi + 0x20] }
    __asm {
        mov eax, q
    }
    __asm { mov ecx, [eax + 4] }
    __asm {
        mov ebx, c
    }
    __asm { call ebx }
    __asm {
        popad
    }
    __asm { pushad }
    __asm {
        mov edi, b
    }
    __asm { mov ebx, d }
    __asm {
        call ebx
    }
    __asm { popad }
    logf("CIOS: czerwone swiatlo krwi %.2f %.2f %.2f (pozycja y z %.0f %.0f), biale swiatlo iskier %.2f %.2f %.2f",
        a[3], a[4], a[5], a[9], a[10], b[3], b[4], b[5]);
}

static void podglad(int* x, int* y, int W, int H, int N) {
    static int sp;
    if (!IsWindow(g_w)) {
        fclose(g_log);
        ExitProcess(0);
    }
    Sleep(12);
    okno_miejsce();
    memcpy(&M(DWORD*, 0x54B048)[4], &g_r, 16);
    if (GetForegroundWindow() != g_w)
        return;
#define KL(k) (GetAsyncKeyState(k) & 0x8000)
    if (KL(VK_ESCAPE))
        DestroyWindow(g_w);
    *x += KL(VK_RIGHT) ? 6 : KL(VK_LEFT) ? -6 : 0;
    *y += KL(VK_DOWN) ? 6 : KL(VK_UP) ? -6 : 0;
    *x = max(0, min(W - 640, *x));
    *y = max(0, min(H - 480, *y));
    int s = KL(VK_SPACE) != 0;
    if (s && !sp && e_n > 10)
        e_n = N - 1;
    sp = s;
}

static int duzy(
    const char* n, int W, int H) {  // what gd_compose lays over the game's background, in a target of any size
    if (!rt.on || !rt.gpu)
        return 0;
    ID3D11DeviceContext* x = rt.ctx;
    static GdState s;
    ID3D11Texture2D *a = NULL, *b = NULL;
    ID3D11RenderTargetView* r = NULL;
    D3D11_TEXTURE2D_DESC d = {0};
    d.Width = W;
    d.Height = H;
    d.MipLevels = d.ArraySize = d.SampleDesc.Count = 1;
    d.Format = DXGI_FORMAT_B8G8R8A8_UNORM;
    d.BindFlags = D3D11_BIND_RENDER_TARGET;
    CK(ID3D11Device_CreateTexture2D(rt.dev, &d, NULL, &a));
    CK(ID3D11Device_CreateRenderTargetView(rt.dev, (ID3D11Resource*)a, NULL, &r));
    d.BindFlags = 0;
    d.Usage = D3D11_USAGE_STAGING;
    d.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
    CK(ID3D11Device_CreateTexture2D(rt.dev, &d, NULL, &b));
    gd_save(x, &s);
    gd_defaults(x);
    D3D11_VIEWPORT v = {0, 0, (float)W, (float)H, 0, 1};
    gd_compose(x, r, &v);
    GD_C(CopyResource)(x, (ID3D11Resource*)b, (ID3D11Resource*)a);
    gd_restore(x, &s);
    gd_release(&s);
    D3D11_MAPPED_SUBRESOURCE m;
    CK(GD_C(Map)(x, (ID3D11Resource*)b, 0, D3D11_MAP_READ, 0, &m));
    char p[320];
    _snprintf(p, 320, "%s_%d.raw", n, W);
    FILE* f = fopen(p, "wb");
    for (int y = 0; y < H; y++)
        fwrite((BYTE*)m.pData + y * m.RowPitch, 4, W, f);
    fclose(f);
    GD_C(Unmap)(x, (ID3D11Resource*)b, 0);
    ID3D11RenderTargetView_Release(r);
    ID3D11Texture2D_Release(a);
    ID3D11Texture2D_Release(b);
    return 0;
}

// PUSTE=n: n actors that draw nothing (weapons in the backpacks) stand in the list before the last character.
static void __fastcall v_nic(void* a, void* b) {}

// The shadow texture of the game, 0x40CB80; the table of texture formats it searches is normally made while the game starts.
static int cienie;

static void cienie_start(void) {
    static DWORD fmt[15] = {1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 5, 2, 11, 3};
    static DDPIXELFORMAT pf = {32, DDPF_RGB, 0, 16, 0xF800, 0x7E0, 0x1F, 0};
    G(0x54AF9C, int) = 1;
    G(0x54B058, void*) = fmt;
    G(0x54B05C, void*) = &pf;
    g_jmp(0x402930, malloc);
    g_jmp(0x4028A0, free);
    cienie = (char)((int(__cdecl*)(int))0x40CB80)(0x100);
    logf("cienie gry: tekstura %d, bok %d", cienie, G(0x54BE1C, int));
}

static void cienie_zbierz(void) {
    void* S = (void*)0x56F1F8;
    ((void(__fastcall*)(void*, void*))0x418CA0)(S, 0);
    G(0x571611, BYTE) = 1;
    ((void(__cdecl*)(void*, int, float, int))0x44F4C0)((void*)0x6039F0, 0, 1, 1);
    ((void(__fastcall*)(void*, void*, void*))0x418D10)(S, 0, NULL);
    for (BYTE* o = G(0x5A5BC8, BYTE*); o; o = G(o + 0x2C0, BYTE*)) {
        G(0x592778, void*) = o;
        ((void(__fastcall*)(void*, void*))G(G(o, BYTE*) + 0x50, DWORD))(o, 0);
        ((void(__fastcall*)(void*, void*))0x41A010)(S, 0);
    }
    G(0x571611, BYTE) = 0;
    ((void(__fastcall*)(void*, void*))0x418D00)(S, 0);
}

static void g_puste(void) {
    static DWORD v2[64];
    static BYTE o[200][0x300];
    int n = min(envi("PUSTE", 0), 200);
    if (!n || na < 2)
        return;
    memcpy(v2, vt, sizeof v2);
    v2[0x50 / 4] = v2[0x54 / 4] = (DWORD)v_nic;
    for (int i = 0; i < n; i++) {
        G(o[i], void*) = v2;
        G(o[i] + 0x5C, int) = 1;
        G(o[i] + 0x2C0, void*) = i + 1 < n ? (void*)o[i + 1] : act[na - 1].fake;
    }
    G((BYTE*)act[na - 2].fake + 0x2C0, void*) = o[0];
}

// ramka n s: the frame of the active hero around fighter n, field of size s; the corners 0x497980 would take from the level come from ra_rog.
static int ra = -1;
static float ras;

static void __cdecl ra_rog(float a, float b, float* o) {
    o[0] = act[ra].pos[0] + (a - .5f) * ras;
    o[1] = act[ra].pos[1] + (b - .5f) * ras;
    o[2] = act[ra].pos[2] + 1;
}

static void ra_klatka(int first) {
    static BYTE* mo;
    if (ra < 0 || ra >= na)
        return;
    if (!mo) {
        Model* m = mdl("kwadrat");
        mo = m->mo;
        for (int i = 0; i < m->n; i++)
            G(m->arr + i * 0x88 + 0x6C, int) = -1;
        g_jmp(0x497980, ra_rog);
        G(0x601118, int) = texid("sel");
        G(0x60111C, BYTE) |= 1;
        G(0x63BEB4, void*) = mo;
        G(0x63BEB8, BYTE) = 1;
        G(0x601134, DWORD) = strtoul(getenv("KOLOR") ? getenv("KOLOR") : "FFFFFF", NULL, 16);
    }
    if (first) {
        G(0x602110, BYTE) = 0;
        ((void(__cdecl*)(int, int))0x47D890)(0, 0);
        ((void(__cdecl*)(void))0x47D7E0)();
        G(0x602110, BYTE) = 0;
        for (int i = 0; i < 7; i++)
            ((void(__cdecl*)(int, int))0x47D890)(0, 0);
    }
    ((void(__cdecl*)(int, int))0x47D890)(0, 0);
    ((void(__cdecl*)(void))0x47DD50)();
}

int main(int ac, char** av) {
    if (ac < 4)
        return 9;
    if (!getenv("GRA_ADRESY"))
        return start();
    g_fs = !strcmp(av[1], "pelny");
    SetProcessDPIAware();
    char dir[MAX_PATH];
    GetCurrentDirectoryA(MAX_PATH, dir);
    strcat(dir, "\\");
    int gdzgon = envi("GDZGON", -1), utrata = envi("UTRATA", -1), ryblad = envi("RYBLAD", -1),
        siatki = envi("SIATKI", -1), przewin = envi("PRZEWIN", 0);
    if (!g_load("D:\\Steam\\steamapps\\common\\Gorky 17\\gorky17.exe")) {
        printf("nie wczytano gorky17.exe\n");
        return 2;
    }
    e_plant();
    M(DWORD, 0x54B0E0) = 0x42FC80;
    M(float, 0x51EC6C) = 1;
    M(float, 0x54C064) = 1;
    {
        static WORD own[640 * 480];
        M(void*, 0x54C054) = own;
    }
    char wyl[200] = "";
    if (getenv("WYL"))
        strncpy(wyl, getenv("WYL"), 199);
    char wp[8][MAX_PATH];
    int nw = 0;
    for (char* q = strtok(wyl, ","); q && nw < 8; q = strtok(NULL, ",")) {
        sprintf(wp[nw], "%smod\\%s", dir, q);
        FILE* f = fopen(wp[nw++], "wb");
        if (f)
            fclose(f);
    }
    InitializeCriticalSection(&g_cs);
    g_log = fopen(av[3], "w");
    SetUnhandledExceptionFilter(crash_handler);
    strcpy(g_dir, dir);
    g_dirlen = strlen(g_dir);
    g_jmp(0x47E780, h_LitVert);
    g_jmp(0x4C67F0, h_FaceNormals);
    install_locks();
    install_hdicons();
    install_light();
    rm_install();
    if (!o_HdLock || !o_ZLock || !o_Skin || !o_RtBg) {
        logf("brak hakow");
        return 4;
    }
    o_RtBg = s_bg;
    e_pres = o_HdPresent;
    o_HdPresent = s_present;
    gd_install();
    for (int i = 0; i < nw; i++)
        DeleteFileA(wp[i]);
    cios_proba();
    if (envi("CIOS", 0)) {
        fclose(g_log);
        return 0;
    }
    ((void(__cdecl*)(void))0x446DF0)();
    if (okno(g_fs))
        return 1;
    static DWORD fw[128];
    DDSCAPS2 zc = {DDSCAPS_ZBUFFER};
    IDirectDrawSurface4* zb;
    IDirect3DViewport3* vp;
    CK(IDirectDrawSurface4_GetAttachedSurface(bk, &zc, &zb));
    IDirect3DDevice3_GetCurrentViewport(dev, &vp);
    fw[0] = (DWORD)g_w;
    fw[1] = g_fs;
    fw[2] = 640;
    fw[3] = 480;
    memcpy(&fw[4], &g_r, 16);
    fw[10] = 640;
    fw[11] = 480;
    fw[12] = (DWORD)pr;
    fw[13] = (DWORD)bk;
    fw[14] = (DWORD)bk;
    fw[15] = (DWORD)zb;
    fw[16] = (DWORD)dev;
    fw[17] = (DWORD)vp;
    fw[18] = (DWORD)dd;
    M(DWORD*, 0x54B048) = fw;
    M(BYTE, 0x571610) = 1;
    M(int, 0x54C080) = M(int, 0x54C084) = 0;
    M(int, 0x54C088) = 639;
    M(int, 0x54C08C) = 479;
    e_helper();
    G(0x51C998, int) = 1;
    G(0x526D5C, float) = 1;
    ((void(__cdecl*)(void))0x440FD0)();
    // The clipping pool of 0x4413C0; faces that cross the screen edge need it.
    ((void(__fastcall*)(void*, void*, int, int))0x4C2860)((void*)0x5AC540, NULL, 0x800, 0x200);
    G(0x5AC57C, void*) = _aligned_malloc(0x5000, 32);
    if (flame_tex())
        return 1;
    if (envi("CIENIE", 0))
        cienie_start();
    vt[0x50 / 4] = 0x42A1E0;
    vt[0x54 / 4] = envi("BEZOG", 0) ? 1 : 0x4DC560;
    vt[0x60 / 4] = (DWORD)v_one;
    FILE* sc = fopen(av[2], "r");
    char ln[600], lev[100], bg[200], a[64], b[64], c[64], d[64];
    int nsc = 0;
    if (!sc)
        return 5;
    int W = 0, H = 0, tx = 0, ty = 0, N = 0;
    float zs = 1, x, y, g;
    int k, p;
    *lev = 0;
    SetCurrentDirectoryA(dir);
    SetCurrentDirectoryA("../rys");
    for (int more = 1; more;) {
        more = fgets(ln, 600, sc) != NULL;
        int nowa = !more || !strncmp(ln, "plansza", 7);
        if (nowa && *lev) {
            char out[300];
            sprintf(out, "%s%s%d", dir, ac > 4 ? av[4] : "g", nsc++);
            logf("--- %s, postaci %d, zoom %.2f", lev, na, zs);
            e_level(lev);
            if (envi("BEZPLIKU", 0) == 2)
                memset((void*)0x602188, 0, 12);
            if (envi("BEZPLIKU", 0) == 1 || (envi("BEZPLIKU", 0) == 2 && !(nsc % 2))) {
                strcat(g_level, "_bez");
                ((void(__cdecl*)(void))0x47F580)();
                G(0x602188, float) = 1;
                G(0x60218C, float) = .3f;
                G(0x602190, float) = .7f;
                level_files(lev);
                for (int i = 0; i < envi("LAMPY", 0); i++) {
                    float* o = (float*)((BYTE*)0x612A00 + G(0x61EA00, int)++ * 0x30);
                    memset(o, 0, 0x30);
                    for (int k = 0; k < 3; k++)
                        o[3 + k] = .1f + .1f * ((i + k) % 3);
                    o[8] = act[0].pos[0] + 90 * cosf(i * 2.4f) * (1 + i * .06f);
                    o[9] = act[0].pos[1] + 90 * sinf(i * 2.4f) * (1 + i * .06f);
                    o[10] = (float)envi("ZIEMIA", 0) + 30 + 10 * (i % 5);
                    o[11] = 110.f + 8 * (i % 7);
                }
            }
            int zd = 0;
            e_depth(W, H, 0);
            M(int, 0x54C078) = W;
            M(int, 0x54C07C) = H;
            double t0 = gd_ms();
            for (int i = 0; i < na; i++)
                if (!act[i].fake)
                    act[i].fake = calloc(1, 0x25000);
            G(0x5A5BC8, void*) = na ? act[0].fake : NULL;
            g_puste();
            for (e_n = 0; e_n < N; e_n++) {
                MSG q;
                if (g_podg)
                    podglad(&tx, &ty, W, H, N);
                for (double w = gd_ms(); gd_ms() - w < envi("PRACA", 0);)
                    YieldProcessor();
                while (PeekMessageA(&q, NULL, 0, 0, PM_REMOVE))
                    DispatchMessageA(&q);
                e_tick += 33;
                G(0x54C37C, DWORD) = e_n / 3;
                int last = e_n == N - 1;
                g_z = zs;
                g_sx = tx - jdx * (N - 1 - e_n) - przewin * (N - 1 - e_n);
                g_sy = ty - jdy * (N - 1 - e_n);
                M(float, 0x51EC6C) = g_z;
                M(int, 0x54C068) = g_sx;
                M(int, 0x54C06C) = g_sy;
                e_camera(g_z, 1);
                e_camera(g_z, 1);
                g_sx = M(int, 0x54C068);
                g_sy = M(int, 0x54C06C);
                g_camera(&g_lev, W, H, g_sx, g_sy);
                if (envi("SK1", 0) && e_n == 6)
                    rt.sk = 1;
                if (!zd && rt.on && e_n) {
                    zd = 1;
                    e_depth(W, H, 0);
                    if (envi("LAMPA", -1) >= 0)
                        for (int j = 0; j < rt.nl; j++)
                            if (j != envi("LAMPA", -1))
                                rt.L[j].cien = 1e-4f;
                    for (int i = 0; i < na; i++) {
                        float* q = act[i].pos;
                        if (ekr[i])
                            na_ziemi(q[0], q[1], q);
                        q[2] = rt.gz + wys[i];
                        logf("postac %d swiat %.0f %.0f %.0f", i, q[0], q[1], q[2]);
                    }
                }
                if (e_n == gdzgon)
                    gd_fail("PROBA", 0);
                if (e_n == utrata)
                    logf("odtworzenie wszystkich powierzchni 0x%08lX", IDirectDraw4_RestoreAllSurfaces(dd));
                if (e_n == ryblad) {
                    rh.vp.Width = 40000;
                    logf("PROBA: niemozliwy rozmiar celu");
                }
                {
                    int w = envi("WYJATEK", -2);
                    if (e_n == w)
                        vt[0x50 / 4] = (DWORD)zly;
                    if (e_n == w + 1) {
                        vt[0x50 / 4] = 0x42A1E0;
                        logf("PROBA: po wyjatku, stos macierzy %d", G(0x5B2B64, int));
                    }
                }
                if (e_n == siatki) {
                    for (int i = 0; i < na; i++)
                        for (int m = 0; m < act[i].M->n; m++)
                            sk_forget(act[i].M->arr + m * 0x88);
                    logf("PROBA: siatki zapomniane");
                }
                for (int i = 0; i < na; i++) {
                    act[i].k = envi("STOI", 0) ? k0[i] : max(0, k0[i] - (N - 1 - e_n));
                    a_pose(&act[i]);
                    fighter(i);
                    if (act[i].W)
                        w_attach(&act[i]);
                }
                int cg = cienie && G(0x571610, BYTE);
                if (cg)
                    cienie_zbierz();
                if (cg && last) {
                    BYTE* S = (BYTE*)0x56F1F8;
                    logf("cienie gry: rzucajacych %d, srodek %.1f %.1f, skala %.5f %.5f", G(S + 0x2000, int),
                        G(0x545594, float), G(0x545590, float), G(0x54559C, float), G(0x545598, float));
                    for (int i = 0; i < 3; i++)
                        logf("  widok %.5f %.5f %.5f | %.3f, swiat %.5f %.5f %.5f | %.3f", G(0x5B2A60 + i * 12, float),
                            G(0x5B2A64 + i * 12, float), G(0x5B2A68 + i * 12, float), G(0x5B2A50 + i * 4, float),
                            G(0x620A28 + i * 12, float), G(0x620A2C + i * 12, float), G(0x620A30 + i * 12, float),
                            G(0x620A18 + i * 4, float));
                    for (int i = 0; i < G(S + 0x2000, int); i++)
                        logf("  scian %d, ziemia %.3f, swiatlo %.3f %.3f %.3f", G(S + i * 32 + 4, int),
                            G(S + i * 32 + 8, float), G(S + i * 32 + 12, float), G(S + i * 32 + 16, float),
                            G(S + i * 32 + 20, float));
                    for (int i = 0; i < 4; i++)
                        logf("  ekran grupy %d: %d %d %d %d", i, G(S + 0x2008 + i * 16, int),
                            G(S + 0x200C + i * 16, int), G(S + 0x2010 + i * 16, int), G(S + 0x2014 + i * 16, int));
                }
                DWORD *buf = &M(DWORD, 0x53D574), *pit = &M(DWORD, 0x53D570);
                if ((char)e_call(0x4081E0, 0x420705, (DWORD)buf, (DWORD)pit, 1, 0)) {
                    e_paint(e_z, e_zw, e_zh);
                    ((void(__fastcall*)(void*))0x42FE20)((void*)0x54C010);
                    e_call(0x4083F0, 0x42074B, 0, 0, 0, 0);
                } else
                    logf("blokada glebi nieudana, klatka %d", e_n);
                if ((char)e_call(0x407ED0, 0x420786, (DWORD)buf, (DWORD)pit, 1, g_z > 1)) {
                    ((void(__fastcall*)(void*, void*))0x430720)((void*)0x54C010, NULL);
                    if (!M(DWORD, 0x54B0F8))
                        ((void(__fastcall*)(void*))0x42FE20)((void*)0x54C010);
                    e_call(0x408160, 0x4207CE, 0, 0, 0, 0);
                    if (M(DWORD, 0x54B0F8)) {
                        const int* c2 = (const int*)0x54C080;
                        e_call(0x408540, 0x4207F6, c2[0], c2[1], c2[2], c2[3]);
                    }
                } else
                    logf("blokada tla nieudana, klatka %d", e_n);
                IDirect3DDevice3_BeginScene(dev);
                ((void(__cdecl*)(void))0x406CD0)();
                ((void(__cdecl*)(int))0x408A50)(0);
                rs(D3DRENDERSTATE_CULLMODE, D3DCULL_NONE);
                rs(D3DRENDERSTATE_ZENABLE, 1);
                rs(D3DRENDERSTATE_ZWRITEENABLE, 1);
                rs(D3DRENDERSTATE_ZFUNC, D3DCMP_LESSEQUAL);
                rs(D3DRENDERSTATE_SHADEMODE, D3DSHADE_GOURAUD);
                G(0x51C9D4, int) = -2;
                double td = gd_ms();
                G(0x571612, BYTE) = (BYTE)cg;
                for (int i = 0; i < na; i++) {
                    G(0x592778, void*) = act[i].fake;
                    ((void(__fastcall*)(void*, void*))vt[0x50 / 4])(act[i].fake, 0);
                }
                G(0x571612, BYTE) = 0;
                static double sd;
                static int nd;
                if (!e_n)
                    sd = nd = 0;
                if (e_n > N / 2) {
                    sd += gd_ms() - td;
                    nd++;
                }
                if (last)
                    logf("rysowanie postaci: %.3f ms CPU na klatke", nd ? sd / nd : 0);
                if (cg)
                    ((void(__fastcall*)(void*, void*))0x41AFF0)((void*)0x56F1F8, 0);
                ra_klatka(!e_n);
                for (int i = 0; i < na; i++)
                    if (pali[i] && G(act[i].fake + 0x3130, BYTE)) {
                        if (envi("GRA_OGIEN", 0)) {
                            ((void(__fastcall*)(void*, void*))0x42A830)(act[i].fake, 0);
                            {
                                int was = G(act[i].fake + 0x311C, int);
                                G(act[i].fake + 0x311C, int) = 255;
                                G(0x63CEB4, float) = 1;
                                ((void(__fastcall*)(void*, void*))0x4DC560)(act[i].fake, 0);
                                G(act[i].fake + 0x311C, int) = was;
                            }
                            G(0x51C9D4, int) = -2;
                            if (last) {
                                int* b = (int*)((BYTE*)act[i].fake + 0x64);
                                logf("plomien gry: obrys %d %d %d %d, glebia %.4f", b[0], b[1], b[2], b[3],
                                    G(act[i].fake + 0x325C, float));
                            }
                            continue;
                        }
                        float O[5] = {0, 0, 42, 26, 26};
                        if (getenv("PLOMIEN"))
                            sscanf(getenv("PLOMIEN"), "%f,%f,%f,%f,%f", O, O + 1, O + 2, O + 3, O + 4);
                        float P[3] = {act[i].pos[0] + O[0], act[i].pos[1] + O[1], act[i].pos[2] + O[2]};
                        q_h = O[4] / O[3];
                        quad(f_name(act[i].fake), P, O[3]);
                        q_h = 1;
                    }
                if (blysk && e_n >= N - 5)
                    quad(1, bl, 12);
                if (npo)
                    pola();
                for (int i = 0; i < nsl; i++)
                    slad(i);
                if (last) {
                    for (int i = 1; i <= RT_OG; i++) {
                        RtDyn d = rt_dyn(i);
                        if (d.K > .02f)
                            logf("swieci ogien: %.0f %.0f %.0f, sila %.2f", d.P[0], d.P[1], d.P[2], d.K);
                    }
                    char s[300] = "";
                    for (int i = 0; i < na; i++)
                        sprintf(s + strlen(s), " %d", G(act[i].fake + 0x3130, BYTE));
                    logf(
                        "widoczne (+0x3130):%s, ognie %d, bryl %d, latka %d gra %d", s, g_ogn, rt.nc, rh.ours, rh.game);
                }
                if (envi("KTO", 0) && e_n > 9) {
                    char s[200] = "";
                    for (int l = ry.lv.nl; l < ry.lv.nl + ry.nd; l++)
                        if (ry.D[l - ry.lv.nl].fire) {
                            char c[RY_GROUPS] = {0};
                            for (int t = 0; t < (int)ry.tl[l][1]; t++)
                                c[ry.tg[ry.tl[l][0] + t]] = 1;
                            for (int g = 0; g < ry.ng; g++)
                                sprintf(s + strlen(s), " %d", c[g]);
                            sprintf(s + strlen(s), " swiatlo %.0f %.0f %.0f", ry.D[l - ry.lv.nl].p[0],
                                ry.D[l - ry.lv.nl].p[1], ry.D[l - ry.lv.nl].p[2]);
                        }
                    logf("KTO %d:%s", e_n, s);
                }
                IDirect3DDevice3_EndScene(dev);
                if (ac > 4 && envi("OD_KLATKI", 0) && e_n >= envi("OD_KLATKI", 0)) {
                    sprintf(e_name, "%s_%02d.bmp", out, e_n);
                    e_save = 1;
                } else if (last && ac > 4) {
                    sprintf(e_name, "%s.bmp", out);
                    e_save = 1;
                }
                ((void(__cdecl*)(void))0x407DC0)();
                if (last && ac > 4 && envi("DUZY", 0)) {
                    duzy(out, 1920, 1440);
                    duzy(out, 640, 480);
                }
            }
            logf("WYNIK %s: swiatlo %s %s, postacie %s, awaria %d, ms na klatke %.2f", lev, rt.on ? "dziala" : "nie ma",
                rt.gpu ? "dgVoodoo" : "wlasne", ry.on ? "latka" : "gra", rh.dead, (gd_ms() - t0) / N);
            na = 0;
            G(0x631DA0, int) = 0;
            memset(act, 0, sizeof act);
            blysk = 0;
            jdx = jdy = 0;
            nsl = npo = 0;
        }
        if (!more)
            break;
        {
            static float gl[8][12];
            float v[7];
            int c = G(0x631DA0, int);
            if (c < 8 && sscanf(ln, "gra %f %f %f %f %f %f %f", v, v + 1, v + 2, v + 3, v + 4, v + 5, v + 6) == 7) {
                memset(gl[c], 0, 48);
                memcpy(gl[c] + 8, v, 12);
                memcpy(gl[c] + 3, v + 3, 12);
                gl[c][11] = v[6];
                gl[c][7] = (float)envi("POLYSK", 1);
                ((void**)0x6319A0)[c] = gl[c];
                G(0x631DA0, int) = c + 1;
            }
        }
        {
            static int low;
            if (!low++ && getenv("WYSOKO"))
                for (DWORD z = 64 << 20; z >= 65536; z >>= 2)
                    for (;;) {
                        BYTE* r = VirtualAlloc(NULL, z, MEM_RESERVE, PAGE_NOACCESS);
                        if (!r)
                            break;
                        if ((DWORD)r >= 0x80000000) {
                            VirtualFree(r, 0, MEM_RELEASE);
                            break;
                        }
                    }
        }
        if (sscanf(ln, "plansza %99s %199s %d %d %d %d %f", lev, bg, &W, &tx, &ty, &N, &zs) == 7) {
            char p2[400];
            sprintf(p2, "%s%s", dir, bg);
            if (!tlo(p2, W)) {
                logf("brak %s", p2);
                return 2;
            }
            FILE* f = fopen(p2, "rb");
            fseek(f, 0, SEEK_END);
            H = ftell(f) / 2 / W;
            fclose(f);
            bgh = H;
            level_files(lev);
        }
        int e = !strncmp(ln, "ekran", 5);
        if (e)
            memcpy(ln, "aktor", 5);
        float up = 0;
        if (sscanf(ln, "aktor %63s %63s %d %f %f %f %63s %63s %d %f", a, b, &k, &x, &y, &g, c, d, &p, &up) >= 9 &&
            na < FMAX) {
            Actor* o = &act[na];
            o->M = mdl(a);
            o->tex = texid(b);
            if (*c != '-') {
                o->W = mdl(c);
                o->wtex = texid(d);
            }
            o->pos[0] = x;
            o->pos[1] = y;
            o->pos[2] = (float)envi("ZIEMIA", 0) + up;
            wys[na] = up;
            o->ang = g;
            k0[na] = k;
            ekr[na] = e;
            pali[na++] = p;
            for (int i = 0; i < o->M->n; i++)
                G(o->M->arr + i * 0x88 + 0x6C, int) = o->tex;
            if (o->W)
                for (int i = 0; i < o->W->n; i++)
                    G(o->W->arr + i * 0x88 + 0x6C, int) = o->wtex;
        }
        sscanf(ln, "ramka %d %f", &ra, &ras);
        if (sscanf(ln, "blysk %f %f %f", bl, bl + 1, bl + 2) == 3)
            blysk = 1;
        sscanf(ln, "jedzie %d %d", &jdx, &jdy);
        if (npo < 8) {
            float* q = po[npo];
            q[4] = 0;
            if (sscanf(ln, "pola %f %f %f %f %f", q, q + 1, q + 2, q + 3, q + 4) >= 4)
                npo++;
        }
        {
            float *u = sl[nsl & 3].a, *w = sl[nsl & 3].b, *c2 = sl[nsl & 3].k;
            char t[64];
            if (nsl < 4 && sscanf(ln, "slad %f %f %f %f %f %f %d %f %f %f %f %63s %d", u, u + 1, u + 2, w, w + 1, w + 2,
                               &sl[nsl].n, &sl[nsl].r, c2, c2 + 1, c2 + 2, t, &sl[nsl].tryb) == 13)
                sl[nsl++].tex = efekt(t);
        }
    }
    ((void(__cdecl*)(void))0x408510)();
    logf("KONIEC");
    fflush(g_log);
    ExitProcess(0);
}
