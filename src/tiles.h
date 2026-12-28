// Battle fields. The game draws each one with 0x47CFD0 and ends the series with 0x408A30, which restores the blend mode. The calls are collected and drawn
// as one outline around each area. The game's own function still projects them: its triangles are taken in DrawIndexedPrimitive instead of being drawn.
// The empty file mod\stare_pola leaves the fields to the game.
#define KF_MAX 1024
#define KF_SIDE 128
#define KF_AREAS 16
#define KF_CORE 0.72f
#define KF_GLOW 0.30f
#define KF_REACH 11.f
#define KF_CROSS 0.60f
#define KF_ARM 6.f
#define KF_FILL 0.10f
#define KF_PART 0.25f
#define KF_NV (81 * 6 + 48 + 6)
#define KF_BUF (KF_NV * 24)

typedef struct {
    float x, y, z, rhw;
    DWORD c;
} KfV;

typedef struct {
    int x, y, area, n, whole;
    float fill;
    float p[18][4];  // triangles sent by the game, cut by the edge of the screen
    float c[4][4];   // whole field: (x, y), (x + 1, y), (x + 1, y + 1), (x, y + 1)
} KfTile;

typedef struct {
    float r, g, b;
    DWORD c;
    int shaded;
} KfArea;

typedef void(__cdecl* KfDraw)(int x, int y, float r, float g, float b, float a, int shape);
typedef void(__cdecl* KfEnd)(void);
static KfDraw o_KfDraw;
static KfEnd o_KfEnd;

static struct {
    int n, areas, depth;
    void* dev;
    KfTile *take, old;
    int old_ok;
    KfArea area[KF_AREAS];
} kf;

static KfTile kf_t[KF_MAX];
static WORD kf_map[KF_SIDE + 2][KF_SIDE + 2];
static KfV kf_v[KF_BUF];

// The game's colour settings (0x4188A0) and the calmer colours used for the outline.
#define KF_RGB(r, g, b) ((r) << 16 | (g) << 8 | (b))

static const struct {
    DWORD at, c;
    int shaded;
} KF_C[] = {
    {0x5BB9A4, KF_RGB(0x60, 0x96, 0x5C), 0},  // cftPlayerWalkRange
    {0x5BB9BC, KF_RGB(0x60, 0x96, 0x5C), 0},  // cftEnemyWalkRange
    {0x5BB974, KF_RGB(0xBE, 0x54, 0x44), 1},  // cftAttackRange, alpha = chance to hit
    {0x5BB95C, KF_RGB(0xC4, 0xB0, 0x4C), 0},  // cftEffectRange
    {0x5BB944, KF_RGB(0xA8, 0xA8, 0xA0), 0},  // cftTileCross
    {0x5BB92C, KF_RGB(0xAA, 0xA0, 0x58), 0},  // cftTilePGCross
    {0x5BB914, KF_RGB(0x60, 0x78, 0xBE), 0},  // cftFighterArea
};

static int kf_byte(float v) {
    return v <= 0 ? 0 : v >= 1 ? 255 : (int)(v * 255 + .5f);
}

static int kf_area(float r, float g, float b) {
    for (int i = 0; i < kf.areas; i++)
        if (kf.area[i].r == r && kf.area[i].g == g && kf.area[i].b == b)
            return i;
    if (kf.areas == KF_AREAS)
        return -1;
    KfArea a = {r, g, b, (DWORD)(kf_byte(r) << 16 | kf_byte(g) << 8 | kf_byte(b)), 0};
    for (int i = 0; i < sizeof KF_C / sizeof KF_C[0]; i++) {
        const BYTE* s = (const BYTE*)KF_C[i].at;
        if (s[0] == (a.c >> 16) && s[1] == (a.c >> 8 & 255) && s[2] == (a.c & 255)) {
            a.c = KF_C[i].c;
            a.shaded = KF_C[i].shaded;
            break;
        }
    }
    kf.area[kf.areas] = a;
    return kf.areas++;
}

static float kf_dist(float x, float y) {
    float d = x * x + y * y;
    return _mm_cvtss_f32(_mm_sqrt_ss(_mm_set_ss(d)));
}

static float kf_alpha(float D) {
    float g = 1 - D / KF_REACH, a = g > 0 ? KF_GLOW * g * g : 0;
    if (D <= 1.7f)
        return KF_CORE;
    if (D < 2.3f) {
        float b = KF_CORE * (2.3f - D) / .6f;
        return b > a ? b : a;
    }
    return a;
}

static void kf_point(const KfTile* t, float s, float r, float al, KfV* o) {
    float* q = &o->x;
    for (int k = 0; k < 4; k++)
        q[k] = (t->c[0][k] * (1 - s) + t->c[1][k] * s) * (1 - r) + (t->c[3][k] * (1 - s) + t->c[2][k] * s) * r;
    o->c = (DWORD)(al * 255 + .5f) << 24 | kf.area[t->area].c;
}

static const int KF_DI[6] = {0, 1, 1, 0, 1, 0}, KF_DJ[6] = {0, 0, 1, 0, 1, 1};

static int kf_has(const KfTile* t, int dx, int dy) {
    return kf_map[t->y + 1 + dy][t->x + 1 + dx] >> t->area & 1;
}

static int kf_build(const KfTile* t, KfV* V) {
    static const int EX[4] = {0, 1, 0, -1}, EY[4] = {-1, 0, 1, 0};
    int edge[4], inside[4], n = 0;
    for (int k = 0; k < 4; k++)
        edge[k] = !kf_has(t, EX[k], EY[k]);
    for (int k = 0; k < 4; k++) {
        int sx = k == 1 || k == 2 ? 1 : -1, sy = k >= 2 ? 1 : -1;
        inside[k] = kf_has(t, sx, 0) && kf_has(t, 0, sy) && kf_has(t, sx, sy);
    }
    float len[4];
    for (int k = 0; k < 4; k++)
        len[k] = kf_dist(t->c[(k + 1) & 3][0] - t->c[k][0], t->c[(k + 1) & 3][1] - t->c[k][1]);
    float w = (len[0] + len[2]) * .5f, h = (len[1] + len[3]) * .5f;
    if (w < 1 || h < 1)
        return 0;
    if (t->fill > 0)
        for (int c = 0; c < 6; c++)
            kf_point(t, (float)KF_DI[c], (float)KF_DJ[c], t->fill, &V[n++]);
    static const float K[5] = {0, 1.7f, 2.3f, 5.5f, KF_REACH};
    float S[10], T[10], A[10][10];
    for (int i = 0; i < 5; i++) {
        S[i] = K[i] < w * .5f ? K[i] : w * .5f;
        T[i] = K[i] < h * .5f ? K[i] : h * .5f;
        S[9 - i] = w - S[i];
        T[9 - i] = h - T[i];
    }
    for (int j = 0; j < 10; j++)
        for (int i = 0; i < 10; i++) {
            float l = S[i], r = w - S[i], u = T[j], b = h - T[j], D = 99;
            const float side[4] = {u, r, b, l}, cx[4] = {l, r, r, l}, cy[4] = {u, u, b, b};
            for (int k = 0; k < 4; k++) {
                if (edge[k] && side[k] < D)
                    D = side[k];
                float e = inside[k] ? 99 : kf_dist(cx[k], cy[k]);
                if (e < D)
                    D = e;
            }
            A[j][i] = kf_alpha(D);
        }
    for (int j = 0; j < 9; j++)
        for (int i = 0; i < 9; i++) {
            if (A[j][i] + A[j][i + 1] + A[j + 1][i] + A[j + 1][i + 1] < 1e-3f)
                continue;
            for (int c = 0; c < 6; c++) {
                int a = i + KF_DI[c], b = j + KF_DJ[c];
                kf_point(t, S[a] / w, T[b] / h, A[b][a], &V[n++]);
            }
        }
    for (int k = 0; k < 4; k++)
        for (int m = 0; m < 2 && inside[k]; m++)
            for (int c = 0; c < 6; c++) {
                float x = KF_DI[c] ? (m ? .75f : KF_ARM) : 0, y = KF_DJ[c] ? (m ? KF_ARM : .75f) : m ? .75f : 0;
                kf_point(t, (k == 1 || k == 2 ? w - x : x) / w, (k >= 2 ? h - y : y) / h, KF_CROSS, &V[n++]);
            }
    return n;
}

// Corners of a field cut by the edge of the screen, carried over from the complete field m: on the ground plane x/z, y/z and 1/z are linear.
static int kf_corners(KfTile* t, const KfTile* m, float sx, float sy) {
    float q[4][4], ratio = m->c[0][2] * m->c[0][3];
    int flat = m->c[0][3] == 1.f;
    for (int k = 0; k < 4; k++) {
        float w = 1 / m->c[k][3];
        q[k][0] = m->c[k][0] * w;
        q[k][1] = m->c[k][1] * w;
        q[k][2] = m->c[k][2];
        q[k][3] = w;
    }
    for (int k = 0; k < 4; k++) {
        float u = (float)(t->x - m->x + (k == 1 || k == 2)), v = (float)(t->y - m->y + (k >= 2)), o[4];
        for (int j = 0; j < 4; j++)
            o[j] = q[0][j] + u * (q[1][j] - q[0][j]) + v * (q[3][j] - q[0][j]);
        if (o[3] < 1e-3f)
            return 0;
        t->c[k][0] = o[0] / o[3] + sx;
        t->c[k][1] = o[1] / o[3] + sy;
        t->c[k][2] = flat ? o[2] : o[3] * ratio;
        t->c[k][3] = 1 / o[3];
    }
    float turn = 0;
    for (int k = 0; k < 4; k++)
        turn += t->c[k][0] * t->c[(k + 1) & 3][1] - t->c[(k + 1) & 3][0] * t->c[k][1];
    for (int i = 0; i < t->n; i++)
        for (int k = 0; k < 4; k++) {
            const float *a = t->c[k], *b = t->c[(k + 1) & 3];
            float dx = b[0] - a[0], dy = b[1] - a[1], s = dx * (t->p[i][1] - a[1]) - dy * (t->p[i][0] - a[0]);
            if ((turn < 0 ? -s : s) < -3 * kf_dist(dx, dy))
                return 0;
        }
    return 1;
}

static int rt_stride(DWORD fvf);
static HRESULT rysuj_kolor(IDirect3DDevice3* dev, void* V, int n);

static void kf_flush(void) {
    int n = kf.n, nv = 0, cut = 0, part = 0, whole = 0, sx = *(int*)0x54C068, sy = *(int*)0x54C06C;
    HRESULT hr = S_OK;
    kf.dev = NULL;
    for (int i = 0; i < n; i++) {
        KfTile* t = kf.take = &kf_t[i];
        const KfArea* a = &kf.area[t->area];
        o_KfDraw(t->x, t->y, a->r, a->g, a->b, 1, 0);
        whole += t->whole;
    }
    kf.take = NULL;
    for (int i = 0; i < n && kf.dev; i++) {
        KfTile* t = &kf_t[i];
        if (!t->n)
            continue;
        if (nv > KF_BUF - KF_NV) {
            hr = rysuj_kolor(kf.dev, kf_v, nv);
            nv = 0;
        }
        int ok = t->whole;
        if (!ok) {
            const KfTile* m = NULL;
            for (int j = 0, best = 1 << 30; whole && j < n; j++) {
                int dx = kf_t[j].x - t->x, dy = kf_t[j].y - t->y, d = dx * dx + dy * dy;
                if (kf_t[j].whole && d < best) {
                    best = d;
                    m = &kf_t[j];
                }
            }
            if (m)
                ok = kf_corners(t, m, 0, 0);
            else if (kf.old_ok)
                ok = kf_corners(t, &kf.old, (float)-sx, (float)-sy);
            cut++;
        }
        if (ok) {
            nv += kf_build(t, kf_v + nv);
            continue;
        }
        part++;
        for (int j = 0; j < t->n; j++, nv++) {
            memcpy(&kf_v[nv], t->p[j], 16);
            kf_v[nv].c = (DWORD)(KF_PART * 255) << 24 | kf.area[t->area].c;
        }
    }
    if (nv)
        hr = rysuj_kolor(kf.dev, kf_v, nv);
    // Without the scroll added it would only fit the picture it was taken from.
    for (int i = 0; i < n; i++)
        if (kf_t[i].whole) {
            kf.old = kf_t[i];
            for (int k = 0; k < 4; k++) {
                kf.old.c[k][0] += sx;
                kf.old.c[k][1] += sy;
            }
            kf.old_ok = 1;
            break;
        }
    static DWORD seen[KF_AREAS];
    static int ns, np;
    for (int i = 0; i < kf.areas; i++) {
        const KfArea* a = &kf.area[i];
        DWORD c = kf_byte(a->r) << 16 | kf_byte(a->g) << 8 | kf_byte(a->b);
        int j = 0;
        while (j < ns && seen[j] != c)
            j++;
        if (j == ns && ns < KF_AREAS) {
            seen[ns++] = c;
            logf("POLA: kolor gry %06lX -> %06lX, pol %d, uciete %d, bez wzoru %d, hr 0x%08lX", c, a->c, n, cut, part,
                hr);
        }
    }
    if (part && np < 12) {
        np++;
        logf("POLA: bez wzoru %d z %d, uciete %d, przewiniecie %d,%d", part, n, cut, sx, sy);
    }
    for (int i = 0; i < n; i++)
        kf_map[kf_t[i].y + 1][kf_t[i].x + 1] = 0;
    kf.n = kf.areas = 0;
}

static void __cdecl h_KfDraw(int x, int y, float r, float g, float b, float a, int shape) {
    int depth = *(int*)0x54B0E8, i;
    if (kf.n && kf.depth != depth)
        kf_flush();
    if (shape || x < 0 || y < 0 || x >= KF_SIDE || y >= KF_SIDE || kf.n == KF_MAX || (i = kf_area(r, g, b)) < 0) {
        o_KfDraw(x, y, r, g, b, a, shape);
        return;
    }
    if (kf_map[y + 1][x + 1] >> i & 1)
        return;
    kf_map[y + 1][x + 1] |= 1 << i;
    KfTile* t = &kf_t[kf.n++];
    t->x = x;
    t->y = y;
    t->area = i;
    t->n = t->whole = 0;
    float flash = *(float*)0x5BBBC8, share = flash > 0 ? a / flash : 1;
    t->fill = kf.area[i].shaded ? KF_FILL * (share < 1 ? share : 1) : 0;
    kf.depth = depth;
}

static void __cdecl h_KfEnd(void) {
    if (kf.n && !kf.take && *(int*)0x54B0E8 == kf.depth)
        kf_flush();
    o_KfEnd();
}

// Fields left over when no blend mode was restored after them.
static void kf_frame(void) {
    if (!kf.n)
        return;
    memset(kf_map, 0, sizeof kf_map);
    kf.n = kf.areas = 0;
}

// Called from DrawIndexedPrimitive; 1 = the triangles belong to a collected field.
static int kf_take(void* dev, DWORD fvf, const BYTE* v, DWORD n, const WORD* ix, DWORD ni) {
    KfTile* t = kf.take;
    int st = rt_stride(fvf);
    if (!t)
        return 0;
    if (t->n || !v || !ix || ni < 3 || ni > 18)
        return 1;
    float x0 = 1e9f, y0 = 1e9f, x1 = -1e9f, y1 = -1e9f;
    for (DWORD i = 0; i < ni; i++) {
        if (ix[i] >= n)
            return 1;
        const float* p = (const float*)(v + ix[i] * st);
        memcpy(t->p[i], p, 16);
        x0 = min(x0, p[0]);
        x1 = max(x1, p[0]);
        y0 = min(y0, p[1]);
        y1 = max(y1, p[1]);
    }
    t->n = ni;
    kf.dev = dev;
    if (ni == 6 && ix[0] == ix[3] && ix[2] == ix[4] && x0 > 1 && y0 > 1 && x1 < 638 && y1 < 478) {
        static const int at[4] = {0, 1, 2, 5};
        t->whole = 1;
        for (int k = 0; k < 4; k++)
            memcpy(t->c[k], t->p[at[k]], 16);
    }
    return 1;
}

static void kf_install(void) {
    static const BYTE draw[] = {0x83, 0xEC, 0x40, 0xD9, 0x05, 0xB0, 0xBB, 0x5B, 0x00},
                      end[] = {0xA1, 0xE8, 0xB0, 0x54, 0x00};
    char p[MAX_PATH];
    _snprintf(p, MAX_PATH, "%smod\\stare_pola", g_dir);
    if (GetFileAttributesA(p) != INVALID_FILE_ATTRIBUTES) {
        logf("POLA: plik stare_pola, rysuje gra");
        return;
    }
    if (memcmp((void*)0x47CFD0, draw, sizeof draw) || memcmp((void*)0x408A30, end, sizeof end)) {
        logf("POLA: inna wersja exe, rysuje gra");
        return;
    }
    o_KfDraw = (KfDraw)inline_hook(0x47CFD0, draw, sizeof draw, (void*)h_KfDraw, "pola");
    o_KfEnd = (KfEnd)inline_hook(0x408A30, end, sizeof end, (void*)h_KfEnd, "pola-koniec");
}
