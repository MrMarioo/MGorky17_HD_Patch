// Fire light that does not depend on the camera, and the switch for the flash of a hit.
#pragma once
#define BLYSK_TRAFIENIA 0  // 1: keep the white and red light the game puts on the victim of a hit
#define OG_PLOMIEN 5       // effects\flame in EX_T
#define OG_ZASIEG 650.f

// o: burning fighter or the game's own light of a fire; d, k: offset and strength of the fire we last saw drawn there
typedef struct {
    void* o;
    int klat;
    float d[3], k;
} OgPam;

static OgPam g_ogp[16];

typedef struct {
    float P[3], k, d;
    const void* o;
} OgKand;

static OgKand g_ogk[24];
static int g_ogkn;

static OgPam* oga_pam(void* o, int nowe) {
    int s = 0;
    for (int i = 0; i < 16; i++) {
        if (g_ogp[i].o == o)
            return &g_ogp[i];
        if (g_ogp[i].klat < g_ogp[s].klat)
            s = i;
    }
    if (!nowe)
        return NULL;
    memset(&g_ogp[s], 0, sizeof *g_ogp);
    g_ogp[s].o = o;
    return &g_ogp[s];
}

// Strength of the flame frame the game would draw now on this fighter, 0x4DC5D5..0x4DC5EE.
static float oga_sila(const void* o) {
    const DWORD* a = *(const DWORD**)0x63CED0;
    if (!a || !a[0] || a[0] > 64)
        return .52f;
    DWORD t = a[1 + ((DWORD)((int)(ULONG_PTR)o >> 8) + *(DWORD*)0x54C37C) % a[0]];
    if (t >= 512)
        return .52f;
    BYTE* x = ((BYTE**)0x54A5DC)[t];
    const char* nm = x ? *(const char**)(x + 0x24) : NULL;
    if (!nm || IsBadReadPtr(nm, 4))
        return .52f;
    const char* e = strrchr(nm, '.');
    if (!e)
        return .52f;
    while (e > nm && !isdigit((unsigned char)e[-1]))
        e--;
    while (e > nm && isdigit((unsigned char)e[-1]))
        e--;
    int k = atoi(e);
    return k > 0 && k < 100 && EX_K[OG_PLOMIEN][k] > 0 ? EX_K[OG_PLOMIEN][k] * .6f : .52f;
}

static int oga_blisko(const float* A) {
    int b = -1;
    float bd = 120 * 120;
    for (int i = 0; i < g_ogn; i++) {
        float d = 0;
        for (int j = 0; j < 2; j++) {
            float e = g_og[i].s[j] / g_og[i].w - A[j];
            d += e * e;
        }
        if (d < bd) {
            bd = d;
            b = i;
        }
    }
    return b;
}

// Distance from the visible part of the level in world units, 0 on screen, -1 when it cannot be told.
static float oga_poza(const float* P) {
    float s[3], q[3], sk = 0;
    rt_proj(P, s);
    for (int j = 0; j < 2; j++) {
        float R[3] = {P[0], P[1], P[2]};
        R[j] += 100;
        rt_proj(R, q);
        float e = rt_sqrt((q[0] - s[0]) * (q[0] - s[0]) + (q[1] - s[1]) * (q[1] - s[1])) / 100;
        if (e > sk)
            sk = e;
    }
    if (!(sk > .01f && sk < 50))
        return -1;
    float ex = s[0] - *(int*)0x54C068, ey = s[1] - *(int*)0x54C06C;
    ex = ex < 0 ? -ex : ex > 640 ? ex - 640 : 0;
    ey = ey < 0 ? -ey : ey > 480 ? ey - 480 : 0;
    return rt_sqrt(ex * ex + ey * ey) / sk;
}

static void oga_kand(const void* o, const float* A, const OgPam* m, float k, float dz) {
    float P[3];
    for (int j = 0; j < 3; j++)
        P[j] = A[j] + (m && m->k > 0 ? m->d[j] : j == 2 ? dz : 0);
    float d = oga_poza(P);
    if (!(d >= 0 && d < OG_ZASIEG) || g_ogkn >= 24)
        return;
    int i = g_ogkn++;
    for (; i > 0 && g_ogk[i - 1].d > d; i--)
        g_ogk[i] = g_ogk[i - 1];
    memcpy(g_ogk[i].P, P, 12);
    g_ogk[i].k = k;
    g_ogk[i].d = d;
    g_ogk[i].o = o;
}

// The game draws a flame as a flat picture over the fighter's screen box, at the depth of its point nearest to the camera, so in front of the body.
// The light belongs on the body: the point of its vertical axis behind the bright spot F of the flame, moved a little sideways with it.
static void oga_os(const float* A, const float* F, float* P) {
    float f[3], a[3], b[3], U[3] = {A[0], A[1], A[2] + 100};
    rt_proj(F, f);
    rt_proj(A, a);
    rt_proj(U, b);
    float d = b[1] - a[1], t = d > 1 || d < -1 ? (f[1] - a[1]) / d : .4f;
    if (t < .25f)
        t = .25f;
    if (t > 1.2f)
        t = 1.2f;
    U[2] = A[2] + 100 * t;
    rt_proj(U, b);
    rt_unproj(f[0], b[1], b[2], P);
    float x = P[0] - A[0], y = P[1] - A[1], h = rt_sqrt(x * x + y * y);
    if (h > 12) {
        P[0] = A[0] + x * 12 / h;
        P[1] = A[1] + y * 12 / h;
    }
    P[2] = U[2];
}

static void oga_widac(void* o, const float* A, const float* P, float k) {
    OgPam* m = oga_pam(o, 1);
    int nowy = !(m->k > 0);
    m->klat = g_klat;
    m->k = nowy ? k : m->k * .9f + k * .1f;
    for (int j = 0; j < 3; j++)
        m->d[j] = P[j] - A[j];
    static int nl;
    if (nowy && nl++ < 12)
        logf("OGIEN: plomien dopasowany, przesuniecie %.0f %.0f %.0f, sila %.2f", m->d[0], m->d[1], m->d[2], k);
}

static int oga_gdzie(const void* o, float* A) {
    const float *x = *(float**)((BYTE*)o + 0x2456C), *y = *(float**)((BYTE*)o + 0x24570),
                *z = *(float**)((BYTE*)o + 0x24574);
    if (!x || !y || !z)
        return 0;
    float u = rt_unit();
    A[0] = *x / u;
    A[1] = *y / u;
    A[2] = *z / u;
    return 1;
}

// 0x4DC560 draws the state effects of the fighter in ecx, the flame among them.
typedef void(__fastcall* Stany_t)(void*, void*);
static Stany_t o_Stany;
static void* g_ogw;

static void __fastcall h_Stany(void* o, void* e) {
    g_ogw = *(int*)((BYTE*)o + 0x248DC) ? o : NULL;
    o_Stany(o, e);
    g_ogw = NULL;
}

static void oga_install(void) {
    static const BYTE sig[] = {0x81, 0xEC, 0x18, 0x01, 0x00, 0x00};
    o_Stany = (Stany_t)inline_hook(0x4DC560, sig, sizeof sig, (void*)h_Stany, "ogien-wlasciciel");
}

// Adds the flame being drawn as a light on the body of its fighter; 0 when it burns on the ground.
static int oga_rysuje(const float* F, float k, const float* c) {
    float A[3], P[3];
    if (!g_ogw || !oga_gdzie(g_ogw, A))
        return 0;
    oga_os(A, F, P);
    oga_widac(g_ogw, A, P, k);
    og_wlasc(og_dodaj(P, k, c), g_ogw);
    return 1;
}

static int oga_ma(const void* o) {
    for (int i = 0; i < g_ogn; i++)
        for (int k = 0; k < RT_OWN; k++)
            if (g_og[i].own[k] == o)
                return 1;
    return 0;
}

// Our fire light comes from the flames the game draws, and off screen it draws none: a fighter's flame needs +0x3130 (0x4DC57F), the flat
// effects are clipped to the screen in 0x40C020. Those fires are added here, where they were last seen relative to the fighter or to the
// game's own light. Runs before og_klatka, when g_og holds the flames drawn in the previous frame.
static void oga_klatka(void) {
    g_ogkn = 0;
    for (BYTE* o = *(BYTE**)0x5A5BC8; o; o = *(BYTE**)(o + 0x2C0)) {
        if (!*(int*)(o + 0x5C) || (*(DWORD**)o)[0x54 / 4] != 0x4DC560 || !*(int*)(o + 0x248DC))
            continue;
        float A[3];
        if (!oga_gdzie(o, A))
            continue;
        if (oga_ma(o))
            continue;  // a visible fighter may still have its flame cut off
        OgPam* m = oga_pam(o, 0);
        if (m)
            m->klat = g_klat;
        oga_kand(o, A, m, oga_sila(o), 42);
    }
    int np = *(int*)0x631DA0;
    for (int i = 0; i < np && i < 128; i++) {
        float* t = ((float**)0x6319A0)[i];
        if (!t || t[3] < .2f || t[3] < t[5] * 1.5f || t[4] > t[3])
            continue;
        float u = rt_unit(), A[3] = {t[8] / u, t[9] / u, t[10] / u};
        OgPam* m = oga_pam(t, 0);
        if (m && g_klat - m->klat > 2) {
            m->k = 0;
            m->o = NULL;
            m = NULL;
        }  // the slot belongs to another light now
        int b = oga_blisko(A);
        if (b >= 0) {
            float P[3];
            for (int j = 0; j < 3; j++)
                P[j] = g_og[b].s[j] / g_og[b].w;
            oga_widac(t, A, P, g_og[b].k);
            continue;
        }
        if (oga_poza(A) <= 0) {
            if (m)
                m->klat = g_klat;
            continue;
        }
        if (!m) {
            m = oga_pam(t, 1);
        }
        m->klat = g_klat;
        oga_kand(NULL, A, m, m->k > 0 ? m->k * oga_sila(t) / .52f : oga_sila(t), 25);
    }
    static int byl;
    int poza = 0;
    for (int i = 0; i < g_ogkn && g_ogn < RT_OG; i++) {
        og_wlasc(og_dodaj(g_ogk[i].P, g_ogk[i].k, EX_T[OG_PLOMIEN].c), g_ogk[i].o);
        poza++;
    }
    if (poza && !byl) {
        static int nl;
        if (nl++ < 12)
            logf("OGIEN: poza kadrem swieci, sztuk %d, swiat %.0f %.0f %.0f, sila %.2f, od krawedzi %.0f", poza,
                g_ogk[0].P[0], g_ogk[0].P[1], g_ogk[0].P[2], g_ogk[0].k, g_ogk[0].d);
    }
    byl = poza;
}

// The game adds a light at the victim of every hit: white in 0x491820 (sparks), red 1, 0.2, 0.2 in 0x491410 (blood). A black light leaves
// the sparks, the blood and the life time of the object as they were.
static int cios_patch(DWORD at, const BYTE* sig, int n, const BYTE* im, int k) {
    BYTE* p = (BYTE*)(ULONG_PTR)at;
    DWORD old;
    if (IsBadReadPtr(p, n) || memcmp(p, sig, n)) {
        logf("patch blysk-trafienia at %08lX: SKIPPED", at);
        return 0;
    }
    VirtualProtect(p, n, PAGE_EXECUTE_READWRITE, &old);
    for (int i = 0; i < k; i++)
        *(DWORD*)(p + im[i]) = 0;
    VirtualProtect(p, n, old, &old);
    FlushInstructionCache(GetCurrentProcess(), p, n);
    logf("patch blysk-trafienia at %08lX: OK", at);
    return 1;
}

static void cios_install(void) {
    static const BYTE bialy[] = {0xB8, 0, 0, 0x80, 0x3F, 0x89, 0x47, 0x0C}, ib[] = {1},
                      czerwony[] = {0x68, 0xCD, 0xCC, 0x4C, 0x3E, 0x68, 0xCD, 0xCC, 0x4C, 0x3E, 0x89, 0x4A, 0x04, 0x8B,
                          0x40, 0x08, 0x68, 0, 0, 0x80, 0x3F},
                      ic[] = {1, 6, 17};
    if (BLYSK_TRAFIENIA)
        return;
    cios_patch(0x491CFB, bialy, sizeof bialy, ib, 1);
    cios_patch(0x4917C2, czerwony, sizeof czerwony, ic, 3);
}
