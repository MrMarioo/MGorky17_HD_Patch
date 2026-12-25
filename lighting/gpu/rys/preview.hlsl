// Test only: the game's pretransformed vertices and the lit background with the scenery depth.
cbuffer C : register(b0) {
    float4 a, b, c;
};  // a: scroll x, y, zoom, target px per game px; b: za, zb, scenery depth on, flat grey; c: HD scale x, y, HD on

Texture2D Tx : register(t0);
SamplerState S : register(s0);
Texture2D<uint4> Lit : register(t1);
Texture2D<float> Dep : register(t2);
Texture2D Hd : register(t3);

struct V {
    float4 p : SV_Position;
    float4 c : C;
    float4 s : S;
    float2 t : T;
};

V vs(float4 p : POSITION, float4 c : COLOR0, float4 s : COLOR1, float2 t : UV) {
    V v;
    float w = 1 / p.w;
    v.p = float4((p.x / 320 - 1) * w, (1 - p.y / 240) * w, p.z * w, w);
    v.c = c;
    v.s = s;
    v.t = t;
    return v;
}

float4 ps(V v) : SV_Target {
    float4 t = Tx.Sample(S, v.t);
    return float4(b.w > 0 ? t.rgb * b.w : t.rgb * v.c.rgb + v.s.rgb, 1);
}

float4 vsBg(uint i : SV_VertexID) : SV_Position {
    return float4(i == 1 ? 3 : -1, i == 2 ? -3 : 1, 0, 1);
}

float3 rgb(uint c) {
    return float3((c >> 16) & 255, (c >> 8) & 255, c & 255) / 255;
}

float4 psBg(float4 q : SV_Position, out float z : SV_Depth) : SV_Target {
    float2 g = (q.xy - 0.5) / a.w;
    g = (g - float2(320, 240)) / a.z + float2(320, 240);
    float2 e = g, bb = e, f = frac(bb);
    int2 i = int2(floor(bb));
    float3 K = 0, L = 0;
    for (int y = 0; y < 2; y++)
        for (int x = 0; x < 2; x++) {
            uint4 u = Lit.Load(int3(clamp(i + int2(x, y), int2(0, 0), int2(639, 479)), 0));
            float w = (x ? f.x : 1 - f.x) * (y ? f.y : 1 - f.y);
            K += rgb(u.y) * w;
            L += rgb(u.z) * w;
        }
    uint W, H;
    Dep.GetDimensions(W, H);
    int2 l = int2(floor(g + 0.5)) + int2(a.xy);
    float d = b.z > 0 && all(l >= 0) && all(l < int2(W, H)) ? Dep.Load(int3(l, 0)) : 0;
    z = d > 0 ? saturate(-0.998 * (d - b.x) / b.y) : 1;
    return float4(saturate(Hd.SampleLevel(S, (g + a.xy + 0.5) * c.xy, 0).rgb * K * 2) + L, 1);
}
