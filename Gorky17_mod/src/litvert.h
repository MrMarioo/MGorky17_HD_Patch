// Swiatlo na wierzcholku modelu: zamiennik 0x47E780 (fastcall: ecx = wierzcholek 20 B: x,y,z, kolor +0xC, polysk +0x10), te same wzory w SSE.
// Lampy modelu: wskazniki 0x603A00, liczba 0x6039FC; lampa: 0..8 pozycja w ukladzie modelu, C..14 kolor, 18 1/zasieg^2, 1C moc polysku.
// Polysk daje, jak w oryginale, tylko ostatnia swiecaca lampa. Proba zgodnosci z oryginalnym kodem: src\test_lit
#include <xmmintrin.h>
#include <emmintrin.h>
static void __fastcall h_LitVert(float* v) {
    const BYTE* m = *(const BYTE**)0x602194; const float* nr = *(const float**)(m + 0x84) + (((const BYTE*)v - *(const BYTE**)(m + 0x74)) / 20) * 3;
    const int nl = *(const int*)0x6039FC; const float** L = (const float**)0x603A00; const float px = v[0], py = v[1], pz = v[2], nx = nr[0], ny = nr[1], nz = nr[2];
    __m128 col = _mm_setr_ps(*(float*)0x602164, *(float*)0x602168, *(float*)0x60216C, *(float*)0x526D5C), sp = _mm_setzero_ps(); const __m128 one = _mm_set1_ps(1.f);
    for (int i = 0; i < nl; i++) { const float* l = L[i]; float dx = l[0] - px, dy = l[1] - py, dz = l[2] - pz, dot = nx * dx + ny * dy + nz * dz; if (!(dot > 0)) continue;
        float d2 = dx * dx + dy * dy + dz * dz, k = 1.f - l[6] * d2; if (!(k > 0)) continue;
        float c = dot * _mm_cvtss_f32(_mm_div_ss(one, _mm_sqrt_ss(_mm_set_ss(d2)))), kc = k * c, S = *(float*)0x526D60, P = l[7] / (S - S * c + c) * c;
        __m128 lc = _mm_setr_ps(l[3], l[4], l[5], 0.f); col = _mm_add_ps(col, _mm_mul_ps(lc, _mm_set1_ps(kc))); sp = _mm_mul_ps(lc, _mm_set1_ps(P)); }
    { float d = nz * *(float*)0x602178 + ny * *(float*)0x602174 + nx * *(float*)0x602170; if (d > 0) col = _mm_add_ps(col, _mm_mul_ps(_mm_setr_ps(*(float*)0x60217C, *(float*)0x602180, *(float*)0x602184, 0.f), _mm_set1_ps(d))); }
    const __m128 k255 = _mm_set1_ps(255.f); __m128i a = _mm_cvttps_epi32(_mm_mul_ps(_mm_min_ps(col, one), k255)), b = _mm_cvttps_epi32(_mm_mul_ps(_mm_min_ps(sp, one), k255));
    int A[4], B[4]; _mm_storeu_si128((__m128i*)A, a); _mm_storeu_si128((__m128i*)B, b);
    ((DWORD*)v)[3] = ((DWORD)A[3] << 24) | ((DWORD)A[0] << 16) | ((DWORD)A[1] << 8) | (DWORD)A[2]; ((DWORD*)v)[4] = 0xFF000000 | ((DWORD)B[0] << 16) | ((DWORD)B[1] << 8) | (DWORD)B[2];
}
