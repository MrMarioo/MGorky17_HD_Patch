// test_e_skin.exe poses model.msh anim.bfr [model.msh anim.bfr ...] : the patch's hook on 0x4C65B0 against the game's own machine code
// Pass 1 runs the untouched game code, then the hooks go in and the same poses run again: new way, after a forced failure, and with the switch off.
#define WIN32_LEAN_AND_MEAN
#define _CRT_SECURE_NO_WARNINGS
#include <windows.h>
#include <stdio.h>
#include <float.h>
static int e_zly;
static DWORD e_off_at;
#define LK_PROBE(at, x) (e_zly && (at) == 3 ? (e_zly = 0, 1) : (x))
#include "../../src/g17mod.c"
#define vtx_sites vtx_sites_gra
#include "skin/game.h"
#define EXE "D:\\Steam\\steamapps\\common\\Gorky 17\\gorky17.exe"

typedef struct {
    GMesh m[16];
    int n, nb, nk;
    char name[64];
    float *bones, *cur, size;
    float** ref;
} Model;

static BYTE* slurp(const char* p, long* n) {
    FILE* f = fopen(p, "rb");
    if (!f) {
        printf("brak %s\n", p);
        exit(3);
    }
    fseek(f, 0, SEEK_END);
    *n = ftell(f);
    rewind(f);
    BYTE* b = malloc(*n + 16);
    fread(b, 1, *n, f);
    fclose(f);
    return b;
}

static void load(Model* M, const char* msh, const char* bfr) {
    long n;
    BYTE* b = slurp(msh, &n);
    const char* s = strrchr(msh, '/');
    strncpy(M->name, s ? s + 1 : msh, 63);
    for (long p = 0; p + 8 <= n;) {
        DWORD sz = r32(b + p);
        if (r32(b + p + 4) == 4) {
            BYTE *c4 = b + p, *c5 = c4 + r32(c4), *c6 = c5 + r32(c5), *c7 = c6 + r32(c6);
            if (M->n < 16)
                M->m[M->n++] = g_mesh(c4, c5, c6, c7, 1);
        }
        p += sz;
    }
    free(b);
    b = slurp(bfr, &n);
    M->nk = r32(b);
    M->nb = ((n - 4) / M->nk) / 48;
    M->bones = malloc(M->nk * M->nb * 48);
    memcpy(M->bones, b + 4, M->nk * M->nb * 48);
    free(b);
    M->cur = malloc(M->nb * 48 + 16);
    float lo = 1e9f, hi = -1e9f;
    for (int o = 0; o < M->n; o++)
        for (int i = 0; i < G(M->m[o].o + 0x20, int); i++) {
            float y = G(M->m[o].o + 0x30, float*)[i * 3 + 1];
            if (y < lo)
                lo = y;
            if (y > hi)
                hi = y;
        }
    M->size = hi - lo;
}

static void pose(Model* M, int k, int np) {
    int a = (int)((LONGLONG)k * M->nk / np), b = min(a + 1, M->nk - 1);
    g_lerp(M->bones + a * M->nb * 12, M->bones + b * M->nb * 12, M->cur, M->nb * 12, (k % 3) * .37f);
}

// box, positions by input vertex, normals
static int g_floats(BYTE* o) {
    return 6 + G(o + 0x20, int) * 3 + G(o + 0x80, int) * 3;
}

static void grab(BYTE* o, float* d) {
    int nv = G(o + 0x20, int);
    BYTE* rec = G(o + 0x78, BYTE*);
    memcpy(d, o + 0x4C, 24);
    d += 6;
    for (int i = 0; i < nv; i++, d += 3)
        memcpy(d, G(rec + i * 32, float*), 12);
    memcpy(d, G(o + 0x84, float*), G(o + 0x80, int) * 12);
}

typedef struct {
    double pos, box, ang;
    long far1, nn, bad, nan;
    int same, n;
} Err;

static void cmp(BYTE* o, const float* a, const float* b, Err* e) {
    int nv = G(o + 0x20, int), nn = G(o + 0x80, int);
    e->n++;
    e->same += !memcmp(a, b, (6 + nv * 3) * 4);
    for (int i = 0; i < 6 + nv * 3; i++) {
        double d = fabs(a[i] - b[i]);
        if (!(d < 1e9)) {
            e->bad++;
            continue;
        }
        if (i < 6) {
            if (d > e->box)
                e->box = d;
        } else if (d > e->pos)
            e->pos = d;
    }
    a += 6 + nv * 3;
    b += 6 + nv * 3;
    for (int i = 0; i < nn; i++, a += 3, b += 3) {
        double la = sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]), lb = sqrt(b[0] * b[0] + b[1] * b[1] + b[2] * b[2]);
        if (!(la > .5 && la < 2))
            continue;
        e->nn++;
        if (!(lb > .5 && lb < 2)) {
            e->nan++;
            continue;
        }
        double c = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / la / lb, g = acos(c > 1 ? 1 : c) * 57.29578;
        if (g > e->ang)
            e->ang = g;
        if (g > 1)
            e->far1++;
    }
}

static double run(Model* M, int nm, int np, Err* e) {
    double sum = 0;
    static float tmp[65536 * 8];
    for (int q = 0; q < nm; q++) {
        Model* m = &M[q];
        if (e)
            memset(&e[q], 0, sizeof *e);
        for (int k = 0; k < np; k++) {
            pose(m, k, np);
            double t = gd_ms();
            for (int o = 0; o < m->n; o++)
                g_skin(m->m[o].o, 0, m->cur);
            sum += gd_ms() - t;
            for (int o = 0; o < m->n; o++) {
                BYTE* g = m->m[o].o;
                float** r = &m->ref[k * m->n + o];
                if (!e) {
                    if (!*r)
                        *r = malloc(g_floats(g) * 4);
                    grab(g, *r);
                } else {
                    grab(g, tmp);
                    cmp(g, *r, tmp, &e[q]);
                }
            }
        }
    }
    return sum / np;
}

static int say(const char* s, Model* M, int nm, Err* e, double ms, int exact) {
    int bad = 0;
    double pos = 0, box = 0, ang = 0;
    long f1 = 0, nn = 0, nf = 0, na = 0;
    int same = 0, n = 0;
    for (int q = 0; q < nm; q++) {
        pos = max(pos, e[q].pos / M[q].size);
        box = max(box, e[q].box / M[q].size);
        ang = max(ang, e[q].ang);
        f1 += e[q].far1;
        nn += e[q].nn;
        nf += e[q].bad;
        na += e[q].nan;
        same += e[q].same;
        n += e[q].n;
    }
    bad = pos > 1e-4 || box > 1e-4 || nf || f1 + na > nn / 200 || (exact && same != n);
    printf(
        "%-34s %.3f ms na poze wszystkich modeli | pozycje: max %.1e wysokosci, ramka %.1e, siatek co do bitu %d z %d | normalne z %ld: ponad 1 st. %ld, nie-liczb %ld%s\n",
        s, ms, pos, box, same, n, nn, f1, na, bad ? "  BLAD" : "");
    return bad;
}

int main(int ac, char** av) {
    if (ac < 2 || strcmp(av[1], "--child"))
        return g_child(ac, av);
    setvbuf(stdout, NULL, _IONBF, 0);
    if (ac < 5)
        return 9;
    const char* exe = getenv("GORKY17_EXE");
    if (!g_load(exe ? exe : EXE)) {
        printf("nie wczytano gorky17.exe\n");
        return 2;
    }
    InitializeCriticalSection(&g_cs);
    g_log = stdout;
    GetCurrentDirectoryA(MAX_PATH, g_dir);
    strcat(g_dir, "\\");
    int np = atoi(av[2]), nm = 0, tris = 0, fails = 0;
    static Model M[40];
    static Err e[40];
    for (int i = 3; i + 1 < ac && nm < 40; i += 2) {
        load(&M[nm], av[i], av[i + 1]);
        M[nm].ref = calloc(np * M[nm].n, sizeof(float*));
        for (int o = 0; o < M[nm].n; o++)
            tris += G(M[nm].m[o].o + 0x24, int);
        nm++;
    }
    printf("modeli %d, trojkatow %d, poz %d\n", nm, tris, np);
    double t = run(M, nm, np, NULL);
    t = run(M, nm, np, e);
    fails += say("kod gry, drugi raz", M, nm, e, t, 1);
    static const BYTE a[] = {0x8B, 0x81, 0x84, 0x00, 0x00, 0x00}, b[] = {0x8B, 0xD1, 0x83, 0xEC, 0x10};
    inline_hook(0x4C6A20, a, sizeof a, (void*)h_NormNeg, "normals-sse");
    inline_hook(0x4C67F0, b, sizeof b, (void*)h_FaceNormals, "face-normals-sse");
    t = run(M, nm, np, e);
    fails += say("gra + dzisiejsze normalne", M, nm, e, t, 1);
    run(M, nm, np, NULL);
    printf("dalej wzorem jest gra z dzisiejszymi normalnymi\n");
    install_locks();
    if (!o_Skin) {
        printf("brak haka\n");
        return 4;
    }
    t = run(M, nm, np, e);
    fails += say("latka: skinning SSE", M, nm, e, t, 0);
    int n = lk[LK_SKIN].n;
    printf("  licznik latki: %d siatek, %d nowa droga, %.3f ms na poze\n", n, lk[LK_SKIN].fresh, lk[LK_SKIN].in / np);
    fails += n != lk[LK_SKIN].fresh;
    for (int q = 0; q < nm; q++)
        if (e[q].pos > 1e-5 * M[q].size)
            printf("  %s: %.1e wysokosci\n", M[q].name, e[q].pos / M[q].size);
    float* keep = M[0].bones;
    int nan = 0;
    {
        float* z = malloc(M[0].nk * M[0].nb * 48);
        memcpy(z, keep, M[0].nk * M[0].nb * 48);
        for (int i = 0; i < M[0].nk * M[0].nb; i++)
            z[i * 12] = (float)sqrt(-1.0);
        M[0].bones = z;
        pose(&M[0], 0, np);
        g_skin(M[0].m[0].o, 0, M[0].cur);
        nan = lk[LK_SKIN].off;
        M[0].bones = keep;
        lk[LK_SKIN].off = 0;
    }
    printf("macierze nie-liczby wykryte: %s\n", nan ? "tak" : "NIE");
    fails += !nan;
    e_zly = 1;
    t = run(M, nm, np, e);
    fails += say("po wymuszonym bledzie", M, nm, e, t, 1);
    fails += !lk[LK_SKIN].off;
    printf("%s\n", fails ? "BLAD" : "OK");
    return fails;
}
