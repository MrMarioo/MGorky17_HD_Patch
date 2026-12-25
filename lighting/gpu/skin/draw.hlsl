ByteAddressBuffer O : register(t0);

cbuffer C : register(b0) {
    uint base;
    float3 mid;
    float scale;
    float3 pad;
};

struct V {
    float4 p : SV_Position;
    float3 n : N;
};

float4 place(float3 p) {
    p = (p - mid) * scale;
    return float4(p.xy, 0.5 + p.z * 0.4, 1);
}

V vs(float2 uv : UV, uint s : SLOT) {
    V o;
    uint a = base + s * 24;
    o.p = place(asfloat(O.Load3(a)));
    o.n = asfloat(O.Load3(a + 12));
    return o;
}

float4 ps(V i) : SV_Target {
    float3 n = normalize(i.n);
    float l = saturate(dot(n, normalize(float3(0.5, 0.6, -0.7)))) * 0.85 + 0.15;
    return float4(l * (0.7 + 0.3 * n.x), l * 0.85, l * (0.8 - 0.2 * n.y), 1);
}

float4 vs_depth(float3 p : POS) : SV_Position {
    return place(p);
}

float ps_depth(float4 p : SV_Position) : SV_Target {
    return p.z;
}
