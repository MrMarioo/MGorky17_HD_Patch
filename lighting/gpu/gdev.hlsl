// Lays the light computed by rt.hlsl over the game's background in dgVoodoo's render target.
// vp: target pixel q -> game pixel (q - vp.xy) * vp.zw, zoom included; hd: scroll, HD texels per game pixel / HD size; cl: first and last game pixel the game painted
// sk.x: light samples per game pixel in each direction
cbuffer G : register(b0) {
    float4 vp;
    float4 hd;
    float4 cl;
    float4 sk;
};

Texture2D<uint4> Lit
    : register(
          t0);  // y = K/2, z = glow, both packed RGB8; w = lit colour in 10 bits per channel; upper half of x = lower bits of K
Texture2D<uint> Mask : register(t1);  // 0 where the game painted 2D over the background
Texture2D Hd : register(t2);
SamplerState S : register(s0);

float4 vs(uint i : SV_VertexID) : SV_Position {
    return float4(i == 1 ? 3 : -1, i == 2 ? -3 : 1, 0, 1);
}

float3 rgb(uint c) {
    return float3((c >> 16) & 255, (c >> 8) & 255, c & 255) / 255;
}

float3 rgb10(uint c) {
    return float3(c >> 20, (c >> 10) & 1023, c & 1023) / 1023;
}

float3 kfull(uint4 c) {
    return rgb(c.y) + (float3((c.x >> 26) & 31, (c.x >> 21) & 31, (c.x >> 16) & 31) - 16) / 8160;
}

int2 lim(int2 p) {
    return clamp(p, int2(cl.xy), int2(cl.zw));
}

int2 limS(int2 p) {
    int R = sk.x;
    return clamp(p, int2(cl.xy) * R, int2(cl.zw) * R + R - 1);
}

uint maskS(int2 p) {
    return Mask.Load(int3(uint2(p) / (uint)sk.x, 0));
}

float4 ps(float4 q : SV_Position) : SV_Target {
    // The background keeps its pixels, the light over it is interpolated, so shadow edges follow the target's resolution.
    float2 g = (q.xy - vp.xy) * vp.zw;
    int R = sk.x;
    int2 gp = lim(int2(g));
    if (!Mask.Load(int3(gp, 0)))
        discard;
    int3 p = int3(clamp(int2(g * R), gp * R, gp * R + R - 1), 0);
    uint4 c0 = Lit.Load(p);
    float3 k0 = kfull(c0), g0 = rgb(c0.z), K = 0, G = 0;
    float2 b = g * R - 0.5, f = frac(b);
    int2 i = int2(floor(b));
    float m = 0;
    for (int y = 0; y < 2; y++)
        for (int x = 0; x < 2; x++) {
            int3 n = int3(limS(i + int2(x, y)), 0);
            if (!maskS(n.xy))
                continue;
            float w = (x ? f.x : 1 - f.x) * (y ? f.y : 1 - f.y);
            uint4 c = Lit.Load(n);
            K += kfull(c) * w;
            G += rgb(c.z) * w;
            m += w;
        }
    float3 r = clamp(K / max(m, 1e-3) / max(k0, 0.002), 0, 6);
    return float4(saturate(max(rgb10(c0.w) - g0, 0) * r + G / max(m, 1e-3)), 1);
}

// rt.hlsl darkens its lit colour by this half a step of RGB565; the HD background gets the same, so dark places match.
static const float3 HALF_STEP = 0.5 / float3(31, 63, 31);

// Undoes the limit of 2 that rt.hlsl puts on K (Kh); cut per channel, it would take the colour out of strong lamps.
float3 fullK(float3 c) {
    return c < 1.3 ? c : 1.3 - 0.7 * log(max(1 - (c - 1.3) / 0.7, 1e-3));
}

// The limit rt.hlsl puts on the lit colour of the game's background.
float3 softLimit(float3 o) {
    return o < 2.0 / 3 ? o : 1 - exp(2 - 3 * o) / 3;
}

// Output is premultiplied: SV_Target.a is how much of the target the HD background covers.
float4 psHd(float4 q : SV_Position) : SV_Target {
    float2 g = (q.xy - vp.xy) * vp.zw, b = g * sk.x - 0.5, f = frac(b);
    int2 i = int2(floor(b));
    float3 K = 0, L = 0;
    float m = 0;
    for (int y = 0; y < 2; y++)
        for (int x = 0; x < 2; x++) {
            int3 p = int3(limS(i + int2(x, y)), 0);
            if (!maskS(p.xy))
                continue;
            float w = (x ? f.x : 1 - f.x) * (y ? f.y : 1 - f.y);
            uint4 c = Lit.Load(p);
            K += fullK(kfull(c) * 2) * w;
            L += rgb(c.z) * w;
            m += w;
        }
    if (m <= 0)
        discard;
    float3 h = saturate(softLimit(Hd.SampleLevel(S, (g + hd.xy) * hd.zw, 0).rgb * K / m) + L / m - HALF_STEP) * m;
    int3 p0 = int3(lim(int2(g)), 0);
    if (!Mask.Load(p0))
        return float4(h, m);
    return float4(h + rgb10(Lit.Load(int3(p0.xy * (int)sk.x, 0)).w) * (1 - m), 1);
}
