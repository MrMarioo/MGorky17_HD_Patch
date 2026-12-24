// Mapy cieni postaci: trojkaty modeli z gry (piksel tla + glebia Direct3D) -> swiat -> szesc scian kostki wokol lampy, zapis odleglosci
cbuffer C : register(b0) { float4 m0, m1, m2, i0, i1, i2, prm; int4 scr, dim; float4 Lp[32], Lc[32], Ld[32], Lx[32], Cs[16], Lk[32]; int4 Pq; float4 Oz; };   // uklad jak w rt.hlsl
cbuffer F : register(b1) { float4 lp; float4 fr, fu, ff; };   // pozycja lampy, osie sciany (prawo, gora, przod)
float3 unproj(float2 uv, float zc) {
    float2 s = uv - scr.zw; float X = Oz.x > 0 ? s.x : -(s.x / 320 - 1) * zc, Y = Oz.x > 0 ? s.y : -(1 - s.y / 240) * zc;
    float3 q = float3(X - m0.w, Y - m1.w, zc - m2.w);
    float3 a = float3(dot(i0.xyz, q), dot(i1.xyz, q), dot(i2.xyz, q));
    return float3(a.x, a.z, a.y) / prm.x;
}
struct V { float4 p : SV_Position; float3 d : D; };
V vs(float4 v : POSITION) {
    V o; float3 W = unproj(v.xy, Oz.x > 0 ? v.z : -v.z); float3 d = W - lp.xyz; o.d = d;
    float z = dot(d, ff.xyz); o.p = float4(dot(d, fr.xyz), dot(d, fu.xyz), z * 1.0001 - 0.5, z); return o;   // 90 stopni, blisko 0.5
}
float ps(V i) : SV_Target { return length(i.d); }
