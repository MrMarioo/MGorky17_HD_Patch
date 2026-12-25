#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include "../tiles.h"
static int TT[][2] = {{2, 1}, {1, 2}, {2, 2}, {3, 2}, {1, 3}, {2, 3}, {3, 3}, {4, 3}, {0, 4}, {1, 4}, {2, 4}, {3, 4},
    {0, 5}, {1, 5}, {2, 5}};
static const float X[] = {225, 437, 651, 863, 1076, 1289}, Y[] = {5, 156, 307, 457, 608, 758, 908};
static int W, H;
static BYTE *I, *M;
static long nv, npol;

static void tri(KfV* a, KfV* b, KfV* c) {
    float x0 = min(a->x, min(b->x, c->x)) * 3, x1 = max(a->x, max(b->x, c->x)) * 3, y0 = min(a->y, min(b->y, c->y)) * 3,
          y1 = max(a->y, max(b->y, c->y)) * 3;
    float D = (b->x - a->x) * (c->y - a->y) - (b->y - a->y) * (c->x - a->x);
    if (fabsf(D) < 1e-6f)
        return;
    for (int y = max(0, (int)y0); y <= y1 && y < H; y++)
        for (int x = max(0, (int)x0); x <= x1 && x < W; x++) {
            float px = (x + .5f) / 3, py = (y + .5f) / 3,
                  u = ((px - a->x) * (c->y - a->y) - (py - a->y) * (c->x - a->x)) / D,
                  v = ((b->x - a->x) * (py - a->y) - (b->y - a->y) * (px - a->x)) / D;
            if (u < 0 || v <= 0 || u + v > 1 || !M[y * W + x])
                continue;
            float al = ((a->c >> 24) * (1 - u - v) + (b->c >> 24) * u + (c->c >> 24) * v) / 255;
            BYTE* p = I + (y * W + x) * 3;
            for (int k = 0; k < 3; k++)
                p[k] = (BYTE)(p[k] * (1 - al) + ((a->c >> (16 - 8 * k)) & 255) * al);
        }
}

static void klatka(float ox, float oy, int sx, int sy, int rys, int rot) {
    kf_klatka();
    nv = npol = 0;
    for (int i = 0; i < sizeof TT / sizeof *TT; i++) {
        float x0 = X[TT[i][0]] / 3 + ox, x1 = X[TT[i][0] + 1] / 3 + ox, y0 = Y[TT[i][1]] / 3 + oy,
              y1 = Y[TT[i][1] + 1] / 3 + oy;
        float q[4][4] = {{x0, y0, .5f, 1}, {x1, y0, .5f, 1}, {x1, y1, .5f, 1}, {x0, y1, .5f, 1}};
        const float* p[4];
        for (int k = 0; k < 4; k++)
            p[k] = q[(k + rot) & 3];
        static KfV V[KF_NV];
        int n = kf_pole(p, sx, sy, V);
        if (n > KF_NV) {
            printf("ZA DUZO %d\n", n);
            exit(1);
        }
        nv += n;
        npol += n > 0;
        if (rys)
            for (int k = 0; k < n; k += 3)
                tri(V + k, V + k + 1, V + k + 2);
    }
}

int main(int c, char** v) {
    W = atoi(v[4]);
    H = atoi(v[5]);
    I = malloc(W * H * 3);
    M = malloc(W * H);
    FILE* f = fopen(v[1], "rb");
    fread(I, 1, W * H * 3, f);
    fclose(f);
    f = fopen(v[2], "rb");
    fread(M, 1, W * H, f);
    fclose(f);
    klatka(0, 0, 66, 0, 0, 0);
    printf("1. klatka: pol z obrysem %ld (ma byc 0)\n", npol);
    klatka(0, 0, 66, 0, 0, 0);
    long a = nv;
    printf("2. klatka: %ld wierzch %ld\n", npol, nv);
    klatka(-7, 3, 73, -3, 0, 0);
    printf("przewijanie zgodne: %ld, wierzch %ld\n", npol, nv);
    klatka(-15, 3, 73, -3, 0, 0);
    printf("przewijanie opoznione: %ld, wierzch %ld\n", npol, nv);
    klatka(0, 0, 66, 0, 0, 1);
    klatka(0, 0, 66, 0, 0, 1);
    printf("inna kolejnosc rogow: %ld, wierzch %ld\n", npol, nv);
    klatka(0, 0, 66, 0, 0, 0);
    klatka(0, 0, 66, 0, 1, 0);
    f = fopen(v[3], "wb");
    fwrite(I, 1, W * H * 3, f);
    fclose(f);
    return a != nv;
}
