// Copy of h_NormNeg and h_FaceNormals from src/g17mod.c, the code that runs in the game today; used as the timing reference.
#include <xmmintrin.h>

static void __fastcall h_NormNeg(BYTE* self) {
    int n = *(int*)(self + 0x80);
    float* p = *(float**)(self + 0x84);
    if (!p || n <= 0)
        return;
    const __m128 half = _mm_set1_ps(0.5f), three = _mm_set1_ps(3.0f), neg = _mm_set1_ps(-1.0f);
    int i = 0;
    for (; i + 4 <= n; i += 4, p += 12) {  // 4 vectors per step: AoS -> SoA
        __m128 a = _mm_loadu_ps(p), b = _mm_loadu_ps(p + 4), c = _mm_loadu_ps(p + 8);
        // a = x0 y0 z0 x1, b = y1 z1 x2 y2, c = z2 x3 y3 z3
        float t[12];
        _mm_storeu_ps(t, a);
        _mm_storeu_ps(t + 4, b);
        _mm_storeu_ps(t + 8, c);
        __m128 x = _mm_set_ps(t[9], t[6], t[3], t[0]);
        __m128 y = _mm_set_ps(t[10], t[7], t[4], t[1]), z = _mm_set_ps(t[11], t[8], t[5], t[2]);
        __m128 l2 = _mm_add_ps(_mm_add_ps(_mm_mul_ps(x, x), _mm_mul_ps(y, y)), _mm_mul_ps(z, z));
        __m128 r = _mm_rsqrt_ps(l2);
        r = _mm_mul_ps(_mm_mul_ps(half, r), _mm_sub_ps(three, _mm_mul_ps(l2, _mm_mul_ps(r, r))));
        r = _mm_mul_ps(r, neg);
        x = _mm_mul_ps(x, r);
        y = _mm_mul_ps(y, r);
        z = _mm_mul_ps(z, r);
        float X[4], Y[4], Z[4];
        _mm_storeu_ps(X, x);
        _mm_storeu_ps(Y, y);
        _mm_storeu_ps(Z, z);
        for (int k = 0; k < 4; k++) {
            p[k * 3] = X[k];
            p[k * 3 + 1] = Y[k];
            p[k * 3 + 2] = Z[k];
        }
    }
    for (; i < n; i++, p += 3) {
        __m128 l2 = _mm_set_ss(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]), r = _mm_rsqrt_ss(l2);
        r = _mm_mul_ss(_mm_mul_ss(half, r), _mm_sub_ss(three, _mm_mul_ss(l2, _mm_mul_ss(r, r))));
        float s = -_mm_cvtss_f32(r);
        p[0] *= s;
        p[1] *= s;
        p[2] *= s;
    }
}

static void __fastcall h_FaceNormals(BYTE* self) {
    BYTE* faces = *(BYTE**)(self + 0x7C);
    if (!faces)
        return;
    int nv = *(int*)(self + 0x80);
    float* vn = *(float**)(self + 0x84);
    if (nv > 0)
        memset(vn, 0, (size_t)nv * 12);
    int nf = *(int*)(self + 0x24);
    for (int i = 0; i < nf; i++) {
        BYTE* f = faces + i * 32;
        float* fn = (float*)f;
        BYTE *A = *(BYTE**)(f + 0x10), *B = *(BYTE**)(f + 0x14), *C = *(BYTE**)(f + 0x18);
        const float *pa = *(float**)A, *pb = *(float**)B, *pc = *(float**)C;
        float ax = pa[0] - pb[0], ay = pa[1] - pb[1], az = pa[2] - pb[2];
        float bx = pc[0] - pb[0], by = pc[1] - pb[1], bz = pc[2] - pb[2];
        float nx = bz * ay - by * az, ny = bx * az - bz * ax, nz = ax * by - bx * ay;
        float s = 1.0f / _mm_cvtss_f32(_mm_sqrt_ss(_mm_set_ss(nx * nx + ny * ny + nz * nz)));
        nx *= s;
        ny *= s;
        nz *= s;
        fn[0] = nx;
        fn[1] = ny;
        fn[2] = nz;
        fn[3] = -(nz * pa[2] + ny * pa[1] + nx * pa[0]);
        float* v;
        v = vn + *(int*)(A + 8) * 3;
        v[0] += nx;
        v[1] += ny;
        v[2] += nz;
        v = vn + *(int*)(B + 8) * 3;
        v[0] += nx;
        v[1] += ny;
        v[2] += nz;
        v = vn + *(int*)(C + 8) * 3;
        v[0] += nx;
        v[1] += ny;
        v[2] += nz;
    }
    h_NormNeg(self);
}
