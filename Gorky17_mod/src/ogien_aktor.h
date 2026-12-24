// Fire light that does not depend on the camera, and the switch for the flash of a hit.
#pragma once
#define BLYSK_TRAFIENIA 0  // 1: keep the white and red light the game puts on the victim of a hit
#define OG_PLOMIEN 5       // effects\flame in EX_T
#define OG_ZASIEG 650.f
// o: burning fighter or the game's own light of a fire; d, k: offset and strength of the fire we last saw drawn there
typedef struct { void* o; int klat; float d[3], k; } OgPam; static OgPam g_ogp[16];
typedef struct { float P[3], k, d; } OgKand; static OgKand g_ogk[24]; static int g_ogkn;
static OgPam* oga_pam(void* o, int nowe) { int s = 0; for (int i = 0; i < 16; i++) { if (g_ogp[i].o == o) return &g_ogp[i]; if (g_ogp[i].klat < g_ogp[s].klat) s = i; } if (!nowe) return NULL; memset(&g_ogp[s], 0, sizeof *g_ogp); g_ogp[s].o = o; return &g_ogp[s]; }
// Strength of the flame frame the game would draw now on this fighter, 0x4DC5D5..0x4DC5EE.
static float oga_sila(const void* o) {
    const DWORD* a = *(const DWORD**)0x63CED0; if (!a || !a[0] || a[0] > 64) return .52f; DWORD t = a[1 + ((DWORD)((int)(ULONG_PTR)o >> 8) + *(DWORD*)0x54C37C) % a[0]]; if (t >= 512) return .52f;
    BYTE* x = ((BYTE**)0x54A5DC)[t]; const char* nm = x ? *(const char**)(x + 0x24) : NULL; if (!nm || IsBadReadPtr(nm, 4)) return .52f; const char* e = strrchr(nm, '.'); if (!e) return .52f; while (e > nm && !isdigit((unsigned char)e[-1])) e--; while (e > nm && isdigit((unsigned char)e[-1])) e--;
    int k = atoi(e); return k > 0 && k < 100 && EX_K[OG_PLOMIEN][k] > 0 ? EX_K[OG_PLOMIEN][k] * .6f : .52f;
}
static int oga_blisko(const float* A) { int b = -1; float bd = 120 * 120; for (int i = 0; i < g_ogn; i++) { float d = 0; for (int j = 0; j < 2; j++) { float e = g_og[i].s[j] / g_og[i].w - A[j]; d += e * e; } if (d < bd) { bd = d; b = i; } } return b; }
// Distance from the visible part of the level in world units, 0 on screen, -1 when it cannot be told.
static float oga_poza(const float* P) {
    float s[3], q[3], sk = 0; rt_proj(P, s); for (int j = 0; j < 2; j++) { float R[3] = {P[0], P[1], P[2]}; R[j] += 100; rt_proj(R, q); float e = rt_sqrt((q[0] - s[0]) * (q[0] - s[0]) + (q[1] - s[1]) * (q[1] - s[1])) / 100; if (e > sk) sk = e; } if (!(sk > .01f && sk < 50)) return -1;
    float ex = s[0] - *(int*)0x54C068, ey = s[1] - *(int*)0x54C06C; ex = ex < 0 ? -ex : ex > 640 ? ex - 640 : 0; ey = ey < 0 ? -ey : ey > 480 ? ey - 480 : 0; return rt_sqrt(ex * ex + ey * ey) / sk;
}
static void oga_kand(const float* A, const OgPam* m, float k, float dz) {
    float P[3]; for (int j = 0; j < 3; j++) P[j] = A[j] + (m && m->k > 0 ? m->d[j] : j == 2 ? dz : 0); float d = oga_poza(P); if (!(d >= 0 && d < OG_ZASIEG) || g_ogkn >= 24) return;
    int i = g_ogkn++; for (; i > 0 && g_ogk[i - 1].d > d; i--) g_ogk[i] = g_ogk[i - 1]; memcpy(g_ogk[i].P, P, 12); g_ogk[i].k = k; g_ogk[i].d = d;
}
static void oga_widac(void* o, const float* A, int b) { OgPam* m = oga_pam(o, 1); float k = g_og[b].k; int nowy = !(m->k > 0); m->klat = g_klat; m->k = nowy ? k : m->k * .9f + k * .1f; for (int j = 0; j < 3; j++) m->d[j] = g_og[b].s[j] / g_og[b].w - A[j]; static int nl; if (nowy && nl++ < 12) logf("OGIEN: plomien dopasowany, przesuniecie %.0f %.0f %.0f, sila %.2f", m->d[0], m->d[1], m->d[2], k); }
// Our fire light comes from the flames the game draws, and off screen it draws none: a fighter's flame needs +0x3130 (0x4DC57F), the flat
// effects are clipped to the screen in 0x40C020. Those fires are added here, where they were last seen relative to the fighter or to the
// game's own light. Runs before og_klatka, when g_og holds the flames drawn in the previous frame.
static void oga_klatka(void) {
    g_ogkn = 0;
    for (BYTE* o = *(BYTE**)0x5A5BC8; o; o = *(BYTE**)(o + 0x2C0)) {
        if (!*(int*)(o + 0x5C) || (*(DWORD**)o)[0x54 / 4] != 0x4DC560 || !*(int*)(o + 0x248DC)) continue;
        const float *x = *(float**)(o + 0x2456C), *y = *(float**)(o + 0x24570), *z = *(float**)(o + 0x24574); if (!x || !y || !z) continue; float A[3] = {*x, *y, *z};
        if (*(BYTE*)(o + 0x3130)) { int b = oga_blisko(A); if (b >= 0) { oga_widac(o, A, b); continue; } }   // seen, but the flame itself may be cut off
        OgPam* m = oga_pam(o, 0); if (m) m->klat = g_klat; oga_kand(A, m, oga_sila(o), 42); }
    int np = *(int*)0x631DA0;
    for (int i = 0; i < np && i < 128; i++) {
        float* t = ((float**)0x6319A0)[i]; if (!t || t[3] < .2f || t[3] < t[5] * 1.5f || t[4] > t[3]) continue; OgPam* m = oga_pam(t, 0); if (m && g_klat - m->klat > 2) { m->k = 0; m->o = NULL; m = NULL; }   // the slot belongs to another light now
        int b = oga_blisko(t + 8); if (b >= 0) { oga_widac(t, t + 8, b); continue; } if (oga_poza(t + 8) <= 0) { if (m) m->klat = g_klat; continue; }
        if (!m) { m = oga_pam(t, 1); } m->klat = g_klat; oga_kand(t + 8, m, m->k > 0 ? m->k * oga_sila(t) / .52f : oga_sila(t), 25); }
    static int byl; int poza = 0; for (int i = 0; i < g_ogkn && g_ogn < RT_OG; i++) { og_dodaj(g_ogk[i].P, g_ogk[i].k, EX_T[OG_PLOMIEN].c); poza++; }
    if (poza && !byl) { static int nl; if (nl++ < 12) logf("OGIEN: poza kadrem swieci, sztuk %d, swiat %.0f %.0f %.0f, sila %.2f, od krawedzi %.0f", poza, g_ogk[0].P[0], g_ogk[0].P[1], g_ogk[0].P[2], g_ogk[0].k, g_ogk[0].d); } byl = poza;
}
// The game adds a light at the victim of every hit: white in 0x491820 (sparks), red 1, 0.2, 0.2 in 0x491410 (blood). A black light leaves
// the sparks, the blood and the life time of the object as they were.
static int cios_patch(DWORD at, const BYTE* sig, int n, const BYTE* im, int k) {
    BYTE* p = (BYTE*)(ULONG_PTR)at; DWORD old; if (IsBadReadPtr(p, n) || memcmp(p, sig, n)) { logf("patch blysk-trafienia at %08lX: SKIPPED", at); return 0; }
    VirtualProtect(p, n, PAGE_EXECUTE_READWRITE, &old); for (int i = 0; i < k; i++) *(DWORD*)(p + im[i]) = 0; VirtualProtect(p, n, old, &old); FlushInstructionCache(GetCurrentProcess(), p, n); logf("patch blysk-trafienia at %08lX: OK", at); return 1;
}
static void cios_install(void) {
    static const BYTE bialy[] = { 0xB8, 0, 0, 0x80, 0x3F, 0x89, 0x47, 0x0C }, ib[] = { 1 }, czerwony[] = { 0x68, 0xCD, 0xCC, 0x4C, 0x3E, 0x68, 0xCD, 0xCC, 0x4C, 0x3E, 0x89, 0x4A, 0x04, 0x8B, 0x40, 0x08, 0x68, 0, 0, 0x80, 0x3F }, ic[] = { 1, 6, 17 };
    if (BLYSK_TRAFIENIA) return; cios_patch(0x491CFB, bialy, sizeof bialy, ib, 1); cios_patch(0x4917C2, czerwony, sizeof czerwony, ic, 3);
}
