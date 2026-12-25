// SSE replacement for 0x4C65B0 (thiscall mesh, one stack argument: bone matrices, ret 4). Keeps the bounding box at +0x4C..+0x60.
#pragma once
#include <xmmintrin.h>
#include <emmintrin.h>

static __forceinline __m128 sk_one(const float* m, __m128 x, __m128 y, __m128 z) {
    __m128 t = _mm_loadu_ps(m + 8);
    t = _mm_shuffle_ps(t, t, _MM_SHUFFLE(3, 3, 2, 1));
    return _mm_add_ps(_mm_add_ps(_mm_mul_ps(_mm_loadu_ps(m), x), _mm_mul_ps(_mm_loadu_ps(m + 3), y)),
        _mm_add_ps(_mm_mul_ps(_mm_loadu_ps(m + 6), z), t));
}

static void sk_sse(BYTE* o, const float* mats) {
    int n = *(int*)(o + 0x20);
    if (!*(void**)(o + 0x7C) || !mats)
        return;
    const BYTE *rg = *(const BYTE**)(o + 0x28), *in = *(const BYTE**)(o + 0x2C);
    const float* r = *(const float**)(o + 0x30);
    BYTE* rec = *(BYTE**)(o + 0x78);
    __m128 lo = _mm_set1_ps(100000.f), hi = _mm_set1_ps(-100000.f);
    for (int i = 0; i < n; i++, rg += 8, r += 3, rec += 32) {
        __m128 x = _mm_load1_ps(r), y = _mm_load1_ps(r + 1), z = _mm_load1_ps(r + 2), a;
        const BYTE *e = in + ((const WORD*)rg)[0] * 8, *q = in + ((const WORD*)rg)[1] * 8;
        a = _mm_mul_ps(_mm_load1_ps((const float*)(rg + 4)), _mm_unpacklo_ps(_mm_unpacklo_ps(x, z), y));
        for (; e < q; e += 8)
            a = _mm_add_ps(
                a, _mm_mul_ps(sk_one(mats + *(const int*)e * 12, x, y, z), _mm_load1_ps((const float*)(e + 4))));
        float* d = *(float**)rec;
        _mm_storel_pi((__m64*)d, a);
        _mm_store_ss(d + 2, _mm_movehl_ps(a, a));
        lo = _mm_min_ps(a, lo);
        hi = _mm_max_ps(a, hi);
    }
    float t[4];
    _mm_storeu_ps(t, lo);
    memcpy(o + 0x4C, t, 12);
    _mm_storeu_ps(t, hi);
    memcpy(o + 0x58, t, 12);
}

// Hook target for 0x4C65B0. Normals go through 0x4C67F0, which g17mod.c already replaces; 0x5B8928 is the game's switch that skips them.
static void __fastcall h_Skin(BYTE* self, void* edx, const float* mats) {
    (void)edx;
    if (!*(void**)(self + 0x7C) || !mats)
        return;
    sk_sse(self, mats);
    if (!*(BYTE*)0x5B8928)
        ((void(__fastcall*)(BYTE*))0x4C67F0)(self);
}
