// Movement tiles: one outline around the whole area; neighbours come from the previous frame because the game draws tiles one by one.
#define KF_MAX 512
#define KF_R 96
#define KF_G 150
#define KF_B 92
#define KF_RDZEN 0.72f
#define KF_POSW 0.30f
#define KF_ZASIEG 11.f
#define KF_KRZYZ 0.60f
#define KF_KDL 6.f
#define KF_MIN 14.f

typedef struct {
    float x, y, z, rhw;
    DWORD c;
} KfV;

typedef struct {
    float p[4][2];
} KfPole;

static KfPole kf_last[KF_MAX], kf_now[KF_MAX];
static int kf_nl, kf_nn, kf_lsx, kf_lsy, kf_sx, kf_sy;
static float kf_d[2];

static float kf_sqrt(float x) {
    float r;
    __asm { fld x }
    __asm {
        fsqrt
    }
    __asm { fstp r }
    return r;
}

static int kf_eq(const float* a, float x, float y) {
    float dx = a[0] - x, dy = a[1] - y;
    return dx * dx + dy * dy < 2.25f;
}

static void kf_klatka(void) {
    memcpy(kf_last, kf_now, kf_nn * sizeof(KfPole));
    kf_nl = kf_nn;
    kf_nn = 0;
    kf_lsx = kf_sx;
    kf_lsy = kf_sy;
}

static void kf_caly(float q[4][4]) {
    for (int a = 0; a < 2; a++) {
        float lo = 1e9f, hi = -1e9f, E = a ? 480.f : 640.f, S = a ? 50.f : 70.711f, m;
        for (int k = 0; k < 4; k++) {
            if (q[k][a] < lo)
                lo = q[k][a];
            if (q[k][a] > hi)
                hi = q[k][a];
        }
        if (hi - lo > S - 1.5f)
            continue;
        m = (lo + hi) * .5f;
        for (int k = 0; k < 4; k++) {
            if (lo < 1 && q[k][a] < m)
                q[k][a] = hi - S;
            else if (lo >= 1 && hi > E - 2 && q[k][a] > m)
                q[k][a] = lo + S;
        }
    }
}

static int kf_jest(const KfPole* q, const float* d) {
    for (int i = 0; i < kf_nl; i++) {
        int k;
        for (k = 0; k < 4 && kf_eq(kf_last[i].p[k], q->p[k][0] + d[0], q->p[k][1] + d[1]); k++)
            ;
        if (k == 4)
            return 1;
    }
    return 0;
}

static float kf_alfa(float D) {
    float a = 0, g = 1 - D / KF_ZASIEG;
    if (g > 0)
        a = KF_POSW * g * g;
    if (D <= 1.7f)
        return KF_RDZEN;
    if (D < 2.3f) {
        float t = (2.3f - D) / .6f, b = KF_RDZEN * t;
        return b > a ? b : a;
    }
    return a;
}

static void kf_pkt(const float* const* p, float s, float t, float al, KfV* o) {
    float* q = &o->x;
    for (int k = 0; k < 4; k++)
        q[k] = (p[0][k] * (1 - s) + p[1][k] * s) * (1 - t) + (p[3][k] * (1 - s) + p[2][k] * s) * t;
    o->c = ((DWORD)(al * 255 + .5f) << 24) | (KF_R << 16) | (KF_G << 8) | KF_B;
}

#define KF_NV (81 * 6 + 48)

static int kf_pole(const float* const* p, int sx, int sy, KfV* V) {
    KfPole q;
    for (int k = 0; k < 4; k++) {
        q.p[k][0] = p[k][0];
        q.p[k][1] = p[k][1];
    }
    if (!kf_nn) {
        kf_sx = sx;
        kf_sy = sy;
        if (kf_nl) {
            kf_d[0] = kf_last[0].p[0][0] - q.p[0][0];
            kf_d[1] = kf_last[0].p[0][1] - q.p[0][1];
        }
    }
    {
        int i, k;
        for (i = 0; i < kf_nn; i++) {
            for (k = 0; k < 4 && kf_eq(kf_now[i].p[k], q.p[k][0], q.p[k][1]); k++)
                ;
            if (k == 4)
                break;
        }
        if (i < kf_nn)
            return 0;
        if (kf_nn < KF_MAX)
            kf_now[kf_nn++] = q;
    }
    float d[2] = {(float)(sx - kf_lsx), (float)(sy - kf_lsy)};
    if (!kf_jest(&q, d)) {
        d[0] = kf_d[0];
        d[1] = kf_d[1];
        if (!kf_jest(&q, d))
            return 0;
    }
    int cnt[4] = {0}, nb[4] = {0};
    for (int i = 0; i < kf_nl; i++) {
        int h[4] = {0}, n = 0;
        for (int k = 0; k < 4; k++)
            for (int j = 0; j < 4; j++)
                if (kf_eq(kf_last[i].p[j], q.p[k][0] + d[0], q.p[k][1] + d[1])) {
                    h[k] = 1;
                    n++;
                    break;
                }
        for (int k = 0; k < 4; k++) {
            cnt[k] += h[k];
            if (n < 4 && h[k] && h[(k + 1) & 3])
                nb[k] = 1;
        }
    }
    float len[4];
    for (int k = 0; k < 4; k++) {
        float x = q.p[(k + 1) & 3][0] - q.p[k][0], y = q.p[(k + 1) & 3][1] - q.p[k][1];
        len[k] = kf_sqrt(x * x + y * y);
    }
    float w = (len[0] + len[2]) * .5f, h = (len[1] + len[3]) * .5f;
    if (w < KF_MIN || h < KF_MIN)
        return 0;
    static const float K[5] = {0, 1.7f, 2.3f, 5.5f, KF_ZASIEG};
    float S[10], T[10];
    for (int i = 0; i < 5; i++) {
        S[i] = K[i] < w * .5f ? K[i] : w * .5f;
        T[i] = K[i] < h * .5f ? K[i] : h * .5f;
        S[9 - i] = w - S[i];
        T[9 - i] = h - T[i];
    }
    float A[10][10];
    for (int j = 0; j < 10; j++)
        for (int i = 0; i < 10; i++) {
            float l = S[i], r = w - S[i], u = T[j], b = h - T[j], D = 99, e;
            if (!nb[0] && u < D)
                D = u;
            if (!nb[1] && r < D)
                D = r;
            if (!nb[2] && b < D)
                D = b;
            if (!nb[3] && l < D)
                D = l;
            const float cx[4] = {l, r, r, l}, cy[4] = {u, u, b, b};
            for (int k = 0; k < 4; k++)
                if (cnt[k] < 4) {
                    e = kf_sqrt(cx[k] * cx[k] + cy[k] * cy[k]);
                    if (e < D)
                        D = e;
                }
            A[j][i] = kf_alfa(D);
        }
    int n = 0;
    static const int DI[6] = {0, 1, 1, 0, 1, 0}, DJ[6] = {0, 0, 1, 0, 1, 1};
    for (int j = 0; j < 9; j++)
        for (int i = 0; i < 9; i++) {
            if (A[j][i] + A[j][i + 1] + A[j + 1][i] + A[j + 1][i + 1] < 1e-3f)
                continue;
            for (int k = 0; k < 6; k++) {
                int a = i + DI[k], b = j + DJ[k];
                kf_pkt(p, S[a] / w, T[b] / h, A[b][a], &V[n++]);
            }
        }
    for (int k = 0; k < 4; k++)
        if (cnt[k] >= 4) {
            int rx = k == 1 || k == 2, ry = k >= 2;
            const float R[2][4] = {{0, 0, KF_KDL, .75f}, {0, .75f, .75f, KF_KDL}};
            for (int m = 0; m < 2; m++)
                for (int c = 0; c < 6; c++) {
                    float x = R[m][DI[c] ? 2 : 0], y = R[m][DJ[c] ? 3 : 1];
                    if (rx)
                        x = w - x;
                    if (ry)
                        y = h - y;
                    kf_pkt(p, x / w, y / h, KF_KRZYZ, &V[n++]);
                }
        }
    return n;
}
