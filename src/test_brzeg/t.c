#include <windows.h>
#include <stdio.h>
#include <math.h>
#include "../edge.h"
#include "data.h"

typedef struct {
    float x, y, z, r;
    DWORD c, s;
    float u, v, u2, v2;
} V;

static int klip(float (*p)[3], int n, int ax, float lim, int wiecej) {
    float o[16][3];
    int m = 0;
    for (int i = 0; i < n; i++) {
        float *a = p[i], *b = p[(i + 1) % n];
        float da = wiecej ? a[ax] / a[2] - lim : lim - a[ax] / a[2],
              db = wiecej ? b[ax] / b[2] - lim : lim - b[ax] / b[2];
        if (da >= 0)
            memcpy(o[m++], a, 12);
        if ((da >= 0) != (db >= 0)) {
            float fa = wiecej ? a[ax] - lim * a[2] : lim * a[2] - a[ax],
                  fb = wiecej ? b[ax] - lim * b[2] : lim * b[2] - b[ax], t = fa / (fa - fb);
            for (int k = 0; k < 3; k++)
                o[m][k] = a[k] + (b[k] - a[k]) * t;
            m++;
        }
    }
    memcpy(p, o, m * 12);
    return m;
}

int main(void) {
    int ucT = 0, ok = 0, zle = 0, brak = 0, calych = 0, wier[10] = {0};
    float mx = 0;
    for (int sx = 0; sx <= 960; sx += 37)
        for (int sy = 0; sy <= 160; sy += 32) {
            bz_ok = 0;
            for (int pas = 0; pas < 2; pas++)
                for (int i = 0; i < sizeof T / sizeof *T; i++) {
                    float p[16][3];
                    for (int k = 0; k < 4; k++) {
                        p[k][0] = (T[i][k][0] - sx) * T[i][k][2];
                        p[k][1] = (T[i][k][1] - sy) * T[i][k][2];
                        p[k][2] = T[i][k][2];
                    }
                    int n = klip(p, 4, 0, 0, 1);
                    if (n)
                        n = klip(p, n, 0, 639, 0);
                    if (n)
                        n = klip(p, n, 1, 0, 1);
                    if (n)
                        n = klip(p, n, 1, 479, 0);
                    if (n < 3)
                        continue;
                    V v[16] = {0};
                    WORD ix[48];
                    int ni = 0;
                    for (int k = 0; k < n; k++) {
                        v[k].x = p[k][0] / p[k][2];
                        v[k].y = p[k][1] / p[k][2];
                        v[k].z = p[k][2];
                        v[k].r = 1 / p[k][2];
                        v[k].c = 0x40196619;
                    }
                    for (int k = 1; k + 1 < n; k++) {
                        ix[ni++] = 0;
                        ix[ni++] = k;
                        ix[ni++] = k + 1;
                    }
                    float o[4][4];
                    int r = brzeg((BYTE*)v, n, ix, ni, sizeof(V), sx, sy, o);
                    if (!pas)
                        continue;
                    if (!r) {
                        calych++;
                        continue;
                    }
                    ucT++;
                    wier[n]++;
                    if (r < 0) {
                        if (!bz_ok)
                            brak++;
                        else
                            zle++;
                        continue;
                    }
                    float e = 0;
                    for (int k = 0; k < 4; k++) {
                        float ex = o[k][0] + sx - T[i][k][0], ey = o[k][1] + sy - T[i][k][1];
                        e = max(e, sqrtf(ex * ex + ey * ey));
                    }
                    mx = max(mx, e);
                    if (e < 1)
                        ok++;
                    else
                        zle++;
                }
        }
    printf(
        "calych %d, ucietych %d (wierzcholkow 3:%d 4:%d 5:%d 6:%d), odtworzone %d, zle %d, bez wzoru %d, najwiekszy blad %.3f px\n",
        calych, ucT, wier[3], wier[4], wier[5], wier[6], ok, zle, brak, mx);
    {
        V v[4] = {{100, 100, .6f, 1.6f, 0x40902020}, {0, 100, .6f, 1.6f, 0x40902020}, {0, 150, .6f, 1.6f, 0x40902020},
            {100, 150, .6f, 1.6f, 0x40902020}};
        WORD ix[6] = {0, 1, 2, 0, 2, 3};
        float o[4][4];
        printf("czerwone pole: %d (ma byc 0)\n", brzeg((BYTE*)v, 4, ix, 6, sizeof(V), 0, 0, o));
    }
    return 0;
}
