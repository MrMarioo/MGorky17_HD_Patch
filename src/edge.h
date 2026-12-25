// Rebuilds movement tiles clipped by the screen edge from the pattern of a complete tile.
static float bz_q[4][3];
static int bz_ok, bz_sx, bz_sy;

static int bz_solve(const float* p, float* u, float* v) {
    float a[3], b[3], d[3], aa = 0, bb = 0, ab = 0, da = 0, db = 0;
    for (int k = 0; k < 3; k++) {
        a[k] = bz_q[1][k] - bz_q[0][k];
        b[k] = bz_q[3][k] - bz_q[0][k];
        d[k] = p[k] - bz_q[0][k];
        aa += a[k] * a[k];
        bb += b[k] * b[k];
        ab += a[k] * b[k];
        da += d[k] * a[k];
        db += d[k] * b[k];
    }
    float D = aa * bb - ab * ab;
    if (D < 1e-6f * aa * bb || D <= 0)
        return 0;
    *u = (da * bb - db * ab) / D;
    *v = (db * aa - da * ab) / D;
    return 1;
}

static float bz_floor(float x) {
    int i = (int)x;
    return (float)(x < i ? i - 1 : i);
}

static int brzeg(const BYTE* v, DWORD n, const WORD* ix, DWORD ni, int st, int sx, int sy, float out[4][4]) {
    if (ni < 3 || ni > 18 || ni % 3)
        return 0;
    float x0 = 1e9f, x1 = -1e9f, y0 = 1e9f, y1 = -1e9f, c[3] = {0, 0, 0}, cu, cv;
    for (DWORD i = 0; i < ni; i++) {
        if (ix[i] >= n)
            return 0;
        const float* p = (const float*)(v + ix[i] * st);
        const BYTE* q = (const BYTE*)p + 16;
        if (p[3] == 1.0f || p[3] <= 0 || q[1] < 8 || q[1] * 2 < q[0] * 3 || q[1] * 2 < q[2] * 3)
            return 0;
        if (p[0] < x0)
            x0 = p[0];
        if (p[0] > x1)
            x1 = p[0];
        if (p[1] < y0)
            y0 = p[1];
        if (p[1] > y1)
            y1 = p[1];
        float w = 1 / p[3];
        c[0] += (p[0] + sx) * w / ni;
        c[1] += (p[1] + sy) * w / ni;
        c[2] += w / ni;
    }
    if (x0 > 1 && y0 > 1 && x1 < 638 && y1 < 478) {
        if (ni == 6 && ix[0] == ix[3] && ix[2] == ix[4] && x1 - x0 > 30 && y1 - y0 > 15) {
            const WORD k4[4] = {ix[0], ix[1], ix[2], ix[5]};
            for (int k = 0; k < 4; k++) {
                const float* p = (const float*)(v + k4[k] * st);
                float w = 1 / p[3];
                bz_q[k][0] = (p[0] + sx) * w;
                bz_q[k][1] = (p[1] + sy) * w;
                bz_q[k][2] = w;
            }
            bz_ok = 1;
            bz_sx = sx;
            bz_sy = sy;
        }
        return 0;
    }
    if (!bz_ok)
        return -1;
    if (!bz_solve(c, &cu, &cv))
        return -1;
    float U = bz_floor(cu), W = bz_floor(cv);
    if (U < -60 || U > 60 || W < -60 || W > 60)
        return -1;
    for (int k = 0; k < 4; k++) {
        float a = U + (k == 1 || k == 2), b = W + (k >= 2), q[3];
        for (int j = 0; j < 3; j++)
            q[j] = bz_q[0][j] + a * (bz_q[1][j] - bz_q[0][j]) + b * (bz_q[3][j] - bz_q[0][j]);
        if (q[2] < 1e-3f)
            return -1;
        out[k][0] = q[0] / q[2] - sx;
        out[k][1] = q[1] / q[2] - sy;
        out[k][2] = q[2];
        out[k][3] = 1 / q[2];
    }
    for (DWORD i = 0; i < ni; i++) {
        const float* p = (const float*)(v + ix[i] * st);
        float w = 1 / p[3], q[3] = {(p[0] + sx) * w, (p[1] + sy) * w, w}, a, b;
        if (!bz_solve(q, &a, &b) || a < U - .08f || a > U + 1.08f || b < W - .08f || b > W + 1.08f)
            return -1;
    }
    return 1;
}
