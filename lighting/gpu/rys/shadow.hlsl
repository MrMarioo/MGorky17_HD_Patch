// Shadows of characters: one perspective depth tile per (lamp, character), shared by the character light and the background light.
struct Kafel {
    float3 L;
    float zn;  // lamp position, near plane
    float3 r;
    float zf;  // right axis, far plane
    float3 u;
    float ht;  // up axis, tangent of half the field of view
    float3 f;
    float dc;  // forward axis, distance to the middle of the character
    float2 o;
    float n;
    float lim;  // tile origin and size in texels, accepted part of the field of view (below 1 for cube faces)
    float3 sh;
    float pad;  // from the soles to the floor seen under them
};
#ifndef KA_T
#define KA_T t8
#define KL_T t9
#define KD_T t10
#define KS_S s1
#endif
StructuredBuffer<Kafel> KA : register(KA_T);
StructuredBuffer<uint2> KL : register(KL_T);  // per lamp: first tile, number of tiles
Texture2D<float> KD : register(KD_T);
SamplerComparisonState KS : register(KS_S);
#define KA_ATLAS 4096.0
static const float2 VG[16] = {float2(0.1768, 0.0000), float2(-0.2258, 0.2068), float2(0.0345, -0.3938),
    float2(0.2844, 0.3711), float2(-0.5223, -0.0924), float2(0.4947, -0.3146), float2(-0.1656, 0.6155),
    float2(-0.3154, -0.6076), float2(0.6849, 0.2499), float2(-0.7125, 0.2937), float2(0.3434, -0.7337),
    float2(0.2544, 0.8085), float2(-0.7613, -0.4432), float2(0.8981, -0.1950), float2(-0.5465, 0.7782),
    float2(-0.1277, -0.9760)};

// Lit share of a lamp of radius src seen from P past one character. bias: world units plus map texels.
float kafVis(Kafel k, float3 P, float src, float2 bias) {
    float3 d = P - k.L;
    float z = dot(d, k.f);
    if (z <= k.zn)
        return 1;
    float2 q = float2(dot(d, k.r), dot(d, k.u)) / (z * k.ht);
    if (max(abs(q.x), abs(q.y)) > k.lim)
        return 1;
    float2 px = float2(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5) * k.n;
    float pw = k.n / (2 * k.ht);  // texels per unit of tangent
    float zr = z - bias.x - bias.y * z / pw;
    if (zr <= k.zn)
        return 1;
    float A = k.zf / (k.zf - k.zn), db = min(k.dc, zr), rs = clamp(src * (z - db) / (db * z) * pw, 2, 14), sum = 0,
          cnt = 0;
    float ref = A * (1 - k.zn / min(zr, k.zf));
    [unroll] for (int i = 0; i < 12; i++) {
        float s = KD.Load(int3(k.o + clamp(px + VG[i] * rs * 1.15, 0, k.n - 1), 0));
        if (s < ref) {
            sum += k.zn / (1 - s / A);
            cnt += 1;
        }
    }
    if (cnt == 0)
        return 1;
    db = sum / cnt;
    float rad = clamp(src * (z - db) / (db * z) * pw, 1.0, 12), o = 0;
    [unroll] for (i = 0; i < 16; i++) o +=
        KD.SampleCmpLevelZero(KS, (k.o + clamp(px + VG[i] * rad, 0.5, k.n - 0.5)) / KA_ATLAS, ref);
    return o / 16;
}

// floorShift: 1 for the background, whose shadows start where the soles are seen on the floor.
float cienPostaci(int l, float3 P, float src, float2 bias, float floorShift) {
    uint2 t = KL[l];
    float v = 1;
    [loop] for (uint i = 0; i < t.y && v > 0.01; i++) v *=
        kafVis(KA[t.x + i], P - KA[t.x + i].sh * floorShift, src, bias);
    return v;
}
