#include <windows.h>
#include <stdio.h>
#include <stdarg.h>
#include "../tiles.h"

static void logf(const char* f, ...) {
    va_list a;
    va_start(a, f);
    vprintf(f, a);
    puts("");
    va_end(a);
}

static int rt_stride(DWORD fvf) {
    return 16 + ((fvf & 0x40) ? 4 : 0) + ((fvf & 0x80) ? 4 : 0) + ((fvf >> 8) & 0xF) * 8;
}

static float R[4][4];

static int siatka_ruch(void* d, DWORD fvf, const BYTE* v, const WORD* ix, DWORD ni) {
    const int K[4] = {0, 1, 2, 5};
    for (int i = 0; i < 4; i++)
        memcpy(R[i], v + ix[K[i]] * rt_stride(fvf), 16);
    kf_caly(R);
    return 1;
}

#include "code.h"

typedef struct {
    float x, y, z, r;
    DWORD c, s;
    float u, v, u2, v2;
} V;

static void p(const char* n, int ma, int nv, const float (*q)[2], int ni, const WORD* ix, DWORD c, float z) {
    V v[8] = {0};
    for (int i = 0; i < nv; i++) {
        v[i].x = q[i][0];
        v[i].y = q[i][1];
        v[i].z = z;
        v[i].r = 1;
        v[i].c = c;
    }
    int r = siatka_orto(0, 0x2C4, (BYTE*)v, nv, ix, ni);
    printf("%s %-34s -> %d", r == ma ? "OK " : "ZLE", n, r);
    if (r)
        printf("  pole %.1f..%.1f x %.1f..%.1f", R[0][0], R[1][0], R[0][1], R[2][1]);
    puts("");
}

int main(void) {
    const WORD a[6] = {0, 1, 2, 0, 2, 3}, b[6] = {0, 1, 3, 1, 2, 3}, c[9] = {0, 1, 2, 0, 2, 3, 0, 3, 4};
    const DWORD G = 0x40196619;
    const float f[4][2] = {{100, 100}, {170.7f, 100}, {170.7f, 150}, {100, 150}},
                l[4][2] = {{0, 100}, {30, 100}, {30, 150}, {0, 150}},
                d5[5][2] = {{100, 100}, {135, 100}, {170.7f, 100}, {170.7f, 150}, {100, 150}},
                rog[4][2] = {{600, 460}, {640, 460}, {640, 480}, {600, 480}},
                m[4][2] = {{100, 100}, {130, 100}, {130, 150}, {100, 150}},
                t[4][2] = {{100, 125}, {135, 100}, {170.7f, 125}, {135, 150}},
                e[4][2] = {{1.4f, 303}, {72.1f, 303}, {72.1f, 353}, {1.4f, 353}};
    p("cale pole", 1, 4, f, 6, a, G, .4914f);
    p("inny podzial na trojkaty", 1, 4, f, 6, b, G, .4914f);
    p("piec wierzcholkow", 1, 5, d5, 9, c, G, .4914f);
    p("uciete lewa krawedzia", 1, 4, l, 6, a, G, .4914f);
    p("uciete w rogu ekranu", 1, 4, rog, 6, a, G, .4914f);
    p("pole ze zrzutu 00:15:34", 1, 4, e, 6, b, G, .4914f);
    p("male w srodku ekranu", 0, 4, m, 6, a, G, .4914f);
    p("romb", 0, 4, t, 6, a, G, .4914f);
    p("niebieskie pole ataku", 0, 4, f, 6, a, 0x40202090, .4914f);
    p("czerwone pole", 0, 4, f, 6, a, 0x40902020, .4914f);
    p("biala tekstura", 0, 4, f, 6, a, 0xFFFFFFFF, .4914f);
    p("panel (z 0)", 0, 4, f, 6, a, G, 0);
    return 0;
}
