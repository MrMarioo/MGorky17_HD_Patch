#include <windows.h>
#include <stdio.h>
#include <stdarg.h>

static void rt_log(const char* f, ...) {
    va_list a;
    va_start(a, f);
    vprintf(f, a);
    printf("\n");
    va_end(a);
}

#include "rtlib.h"
static float* g_kv;
static DWORD* g_ki;
static int g_knv, g_kni;
static float* g_mesh_v;
static WORD* g_mesh_i;
static unsigned g_mesh_nv, g_mesh_ni;
static int i_cz;
#include <math.h>

static void figury(WORD* buf, int sx, int sy, int nowe) {
    float amb = (float)atof(getenv("AMB") ? getenv("AMB") : "0.35") * .35f * rt.ot;
    int nv = g_knv;
    float *W = malloc(nv * 12), *N = calloc(nv, 12), *C = malloc(nv * 12);
    static float zb[640 * 480];
    for (int i = 0; i < 640 * 480; i++)
        zb[i] = -1e30f;
    for (int i = 0; i < nv; i++) {
        const float* p = g_kv + i * 4;
        rt_unproj(p[0], p[1], rt.orto ? p[2] : -p[2], W + i * 3);
    }
    float cam0[3], cam1[3];
    rt_unproj(320.f + sx, 240.f + sy, rt.orto ? 0 : -1.f, cam0);
    rt_unproj(320.f + sx, 240.f + sy, rt.orto ? 100 : -.8f, cam1);
    float cd[3] = {cam1[0] - cam0[0], cam1[1] - cam0[1], cam1[2] - cam0[2]};
    for (int t = 0; t < g_kni; t += 3) {
        float *a = W + g_ki[t] * 3, *b = W + g_ki[t + 1] * 3, *c = W + g_ki[t + 2] * 3, u[3], v[3], n[3];
        for (int k = 0; k < 3; k++) {
            u[k] = b[k] - a[k];
            v[k] = c[k] - a[k];
        }
        n[0] = u[1] * v[2] - u[2] * v[1];
        n[1] = u[2] * v[0] - u[0] * v[2];
        n[2] = u[0] * v[1] - u[1] * v[0];
        const float *A = g_kv + g_ki[t] * 4, *B = g_kv + g_ki[t + 1] * 4, *E = g_kv + g_ki[t + 2] * 4;
        float ar = (B[0] - A[0]) * (E[1] - A[1]) - (B[1] - A[1]) * (E[0] - A[0]);
        float s = n[0] * cd[0] + n[1] * cd[1] + n[2] * cd[2] < 0 ? -1.f : 1.f;
        (void)ar;
        static float sg;
        if (!t)
            sg = 0;
        for (int j = 0; j < 3; j++)
            for (int k = 0; k < 3; k++)
                N[g_ki[t + j] * 3 + k] += n[k] * s;
    }
    int nc = rt.nc;
    static float mv[16][RT_MAXL];
    for (int i = 0; i < nc; i++)
        for (int l = 0; l < rt.nl; l++) {
            mv[i][l] = nowe ? rt_model(l, rt.C[i]) : rt_vis(l, rt.C[i]);
        }
    if (nowe >= 0)
        for (int i = 0; i < nc; i++) {
            printf("  postac %d (%.0f %.0f %.0f):", i, rt.C[i][0], rt.C[i][1], rt.C[i][2]);
            for (int l = 0; l < rt.nl; l++) {
                float D2 = 0;
                for (int k = 0; k < 3; k++)
                    D2 += (rt.L[l].p[k] - rt.C[i][k]) * (rt.L[l].p[k] - rt.C[i][k]);
                float g = 1 - D2 / (rt.L[l].r * rt.L[l].r);
                printf(" %.2f", g > 0 ? mv[i][l] * g * (rt.L[l].m > 8 ? 1 : rt.L[l].m / 8) * .9f : 0);
            }
            puts("");
        }
    for (int i = 0; i < nv; i++) {
        float *n = N + i * 3, *w = W + i * 3, ln = sqrtf(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) + 1e-9f, bd = 1e30f;
        int bi = 0;
        for (int k = 0; k < 3; k++)
            n[k] /= ln;
        for (int j = 0; j < nc; j++) {
            float dx = rt.C[j][0] - w[0], dy = rt.C[j][1] - w[1], d = dx * dx + dy * dy;
            if (d < bd) {
                bd = d;
                bi = j;
            }
        }
        for (int k = 0; k < 3; k++)
            C[i * 3 + k] = amb;
        for (int l = 0; l < rt.nl; l++) {
            RtLight* L = &rt.L[l];
            float d[3], D2 = 0, dt = 0;
            for (int k = 0; k < 3; k++) {
                d[k] = L->p[k] - w[k];
                D2 += d[k] * d[k];
                dt += d[k] * n[k];
            }
            float g = 1 - D2 / (L->r * L->r);
            if (g <= 0 || dt <= 0)
                continue;
            float mx = max(L->c[0], max(L->c[1], L->c[2])),
                  s = (L->m > 8 ? 1.f : L->m / 8.f) / mx * .9f * g * dt / sqrtf(D2) * mv[bi][l];
            for (int k = 0; k < 3; k++)
                C[i * 3 + k] += L->c[k] * s;
        }
    }
    for (int t = 0; t < g_kni; t += 3) {
        DWORD q[3] = {g_ki[t], g_ki[t + 1], g_ki[t + 2]};
        float P[3][3];
        for (int j = 0; j < 3; j++) {
            P[j][0] = g_kv[q[j] * 4] - sx;
            P[j][1] = g_kv[q[j] * 4 + 1] - sy;
            P[j][2] = rt.orto ? g_kv[q[j] * 4 + 2] : -g_kv[q[j] * 4 + 2];
        }
        float D = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[1][1] - P[0][1]) * (P[2][0] - P[0][0]);
        if (fabsf(D) < 1e-6f)
            continue;
        int x0 = max(0, (int)min(P[0][0], min(P[1][0], P[2][0]))),
            x1 = min(639, (int)max(P[0][0], max(P[1][0], P[2][0]))),
            y0 = max(0, (int)min(P[0][1], min(P[1][1], P[2][1]))),
            y1 = min(479, (int)max(P[0][1], max(P[1][1], P[2][1])));
        for (int y = y0; y <= y1; y++)
            for (int x = x0; x <= x1; x++) {
                float px = x + .5f - P[0][0], py = y + .5f - P[0][1],
                      u = (px * (P[2][1] - P[0][1]) - py * (P[2][0] - P[0][0])) / D,
                      v = ((P[1][0] - P[0][0]) * py - (P[1][1] - P[0][1]) * px) / D;
                if (u < 0 || v < 0 || u + v > 1)
                    continue;
                float z = P[0][2] * (1 - u - v) + P[1][2] * u + P[2][2] * v;
                float* Z = &zb[y * 640 + x];
                if (z <= *Z)
                    continue;
                *Z = z;
                int o[3];
                for (int k = 0; k < 3; k++) {
                    float c = C[q[0] * 3 + k] * (1 - u - v) + C[q[1] * 3 + k] * u + C[q[2] * 3 + k] * v;
                    o[k] = (int)(min(c, 1.f) * 120);
                }
                buf[y * 640 + x] = (WORD)((o[0] >> 3) << 11 | (o[1] >> 2) << 5 | o[2] >> 3);
            }
    }
    free(W);
    free(N);
    free(C);
}

static void save(const char* out, const WORD* buf) {
    char p[300];
    FILE* f = fopen(out, "wb");
    fwrite(buf, 2, 640 * 480, f);
    fclose(f);
    _snprintf(p, 300, "%s.kg", out);
    f = fopen(p, "wb");
    fwrite(rt_K, 4, 640 * 480, f);
    fwrite(rt_G, 4, 640 * 480, f);
    fclose(f);
}

// KAFLE=file: more parts of the same level, one "sx sy in.raw|out" per line; the fixed shadows of the background are computed only once.
static int more_tiles(const char* list, WORD* buf, WORD* src, int frames) {
    char in[300], out[300];
    int sx, sy;
    FILE* l = fopen(list, "r");
    if (!l)
        return 2;
    while (fscanf(l, "%d %d %299[^|]|%299[^\n]", &sx, &sy, in, out) == 4) {
        FILE* f = fopen(in, "rb");
        if (!f || fread(src, 2, 640 * 480, f) != 640 * 480)
            return 2;
        fclose(f);
        for (int i = 0; i < frames && rt.on; i++) {
            memcpy(buf, src, 640 * 480 * 2);
            rt_frame(buf, 1280, sx, sy);
        }
        if (!rt.on)
            return 3;
        save(out, buf);
    }
    fclose(l);
    return 0;
}

int main(int ac, char** av) {
    if (ac < 6)
        return 9;
    if (getenv("NAJPIERW")) {
        for (int r = 0; r < 3; r++) {
            if (!rt_init(getenv("NAJPIERW")))
                return 7;
            rt_free();
        }
    }
    if (getenv("OGIEN")) {
        const char* e = getenv("OGIEN");
        for (int i = 0; i < RT_OG && e; i++) {
            RtDyn* o = &rt_og[i];
            if (sscanf(e, "%f,%f,%f,%f", &o->P[0], &o->P[1], &o->P[2], &o->K) == 4) {
                o->M = .7f;
                o->R = 650;
                o->C[0] = 1;
                o->C[1] = .6f;
                o->C[2] = .25f;
            }
            e = strchr(e, ';');
            if (e)
                e++;
        }
    }
    if (getenv("WYBUCH")) {
        float k = 1;
        sscanf(getenv("WYBUCH"), "%f,%f,%f,%f", &rt_flP[0], &rt_flP[1], &rt_flP[2], &k);
        rt_flK = k;
        rt_flM = 0.7f;
        rt_flR = 650;
        RT_FLC[0] = 1;
        RT_FLC[1] = .62f;
        RT_FLC[2] = .28f;
    }
    if (!(getenv("BLYSK") && sscanf(getenv("BLYSK"), "%f,%f,%f", &rt_flP[0], &rt_flP[1], &rt_flP[2]) == 3
                ? (rt_flK = getenv("BLYSKM") ? (float)atof(getenv("BLYSKM")) : 1)
                : 0,
            rt_init(av[1])))
        return 1;
    if (getenv("WYBUCH")) {
        float k = rt_flK;
        sscanf(getenv("WYBUCH"), "%f,%f,%f", &rt_flP[0], &rt_flP[1], &rt_flP[2]);
        rt_flK = k;
    }
    static WORD buf[640 * 480], src[640 * 480];
    FILE* f = fopen(av[2], "rb");
    if (!f || fread(src, 2, 640 * 480, f) != 640 * 480)
        return 2;
    fclose(f);
    if (ac == 7 && strstr(av[6], ".bin")) {
        FILE* m = fopen(av[6], "rb");
        int h[6];
        if (m && fread(h, 4, 6, m) == 6) {
            g_knv = h[3];
            g_kni = h[4];
            g_kv = malloc(g_knv * 16);
            g_ki = malloc(g_kni * 4);
            fread(g_kv, 16, g_knv, m);
            fread(g_ki, 4, g_kni, m);
            fread(rt.C, 16, 16, m);
            rt.nc = h[5];
            if (getenv("TLO"))
                fread(src, 2, 640 * 480, m);
            fclose(m);
        }
    } else if (ac == 7) {
        FILE* m = fopen(av[6], "rb");
        unsigned nv, ni;
        if (m && fread(&nv, 4, 1, m) && fread(&ni, 4, 1, m)) {
            float* v = (float*)malloc(nv * 16);
            WORD* ix = (WORD*)malloc(ni * 2);
            fread(v, 16, nv, m);
            fread(ix, 2, ni, m);
            fclose(m);
            g_mesh_v = v;
            g_mesh_i = ix;
            g_mesh_nv = nv;
            g_mesh_ni = ni;
        }
    } else if (ac > 6) {
        rt.nc = 0;
        for (int i = 6; i + 3 < ac && rt.nc < 16; i += 4, rt.nc++)
            for (int k = 0; k < 4; k++)
                rt.C[rt.nc][k] = (float)atof(av[i + k]);
    }
    int sx = atoi(av[3]), sy = atoi(av[4]);
    // MRUGA=ms: the moment for which broken lamps are drawn, otherwise at full strength.
    rt_ms = getenv("MRUGA") ? atoi(getenv("MRUGA")) : 1;
    if (!getenv("MRUGA"))
        memset(rt.fm, 0, sizeof rt.fm);
    LARGE_INTEGER q, a, b;
    QueryPerformanceFrequency(&q);
    double best = 1e9, sum = 0;
    // KLATKI=n: fewer frames when only the picture is needed, not the time.
    int frames = getenv("KLATKI") ? atoi(getenv("KLATKI")) : 30;
    for (int i = 0; i < frames && rt.on; i++) {
        memcpy(buf, src, sizeof buf);
        if (g_kv && rt.mesh) {
            memcpy(rt.mv, g_kv, g_knv * 16);
            memcpy(rt.mi, g_ki, g_kni * 4);
            rt.nv = g_knv;
            rt.ni = g_kni;
            if (!getenv("CZESCI")) {
                int s = 0;
                DWORD lo = 0xFFFFFFFF, hi = 0;
                for (int t = 0; t < g_kni; t += 3) {
                    DWORD a = 0xFFFFFFFF, b = 0;
                    for (int j = 0; j < 3; j++) {
                        DWORD q = g_ki[t + j];
                        if (q < a)
                            a = q;
                        if (q > b)
                            b = q;
                    }
                    if (t - s >= 6000 && a > hi) {
                        rt_czesc(lo, hi - lo + 1, s, t - s);
                        s = t;
                        lo = a;
                        hi = b;
                    } else {
                        if (a < lo)
                            lo = a;
                        if (b > hi)
                            hi = b;
                    }
                }
                rt_czesc(lo, hi - lo + 1, s, g_kni - s);
            }
        }
        if (g_mesh_v)
            rt_mesh_add((const BYTE*)g_mesh_v, 16, g_mesh_nv, g_mesh_i, g_mesh_ni, 0, 0);
        QueryPerformanceCounter(&a);
        i_cz = rt_ncz;
        rt_frame(buf, 1280, sx, sy);
        QueryPerformanceCounter(&b);
        double ms = (b.QuadPart - a.QuadPart) * 1000.0 / q.QuadPart;
        if (i) {
            sum += ms;
            if (ms < best)
                best = ms;
        }
    }
    if (getenv("FIG") && g_kv)
        figury(buf, sx, sy, atoi(getenv("FIG")));
    if (!rt.on)
        return 3;
    printf("klatka: srednio %.2f ms, najszybciej %.2f ms | czesci %d, trojkatow do map %d z %d\n",
        sum / (frames > 1 ? frames - 1 : 1), best, i_cz, rt_dr, rt_drw);
    save(av[5], buf);
    return getenv("KAFLE") ? more_tiles(getenv("KAFLE"), buf, src, frames) : 0;
}
