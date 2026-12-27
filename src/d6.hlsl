// vs, ps: draws of the Direct3D 6 calls. full + ps*: copies between the 640x480 image the CPU sees and the big target.
cbuffer Draw : register(b0) {
    float4 view;   // viewport x, y, 2 / width, 2 / height
    uint4 col[2];  // per stage: colour operation, argument 1, argument 2, texture bound
    uint4 alp[2];  // per stage: alpha operation, argument 1, argument 2, texture has alpha
    uint4 misc;    // specular added
};

Texture2D<float4> tex0 : register(t0);
Texture2D<float4> tex1 : register(t1);
SamplerState smp0 : register(s0);
SamplerState smp1 : register(s1);

struct In {
    float4 p : POSITION;
    float4 dif : COLOR0;
    float4 spe : COLOR1;
    float2 a : TEXCOORD0;
    float2 b : TEXCOORD1;
};

struct V {
    float4 p : SV_Position;
    float4 dif : COLOR0;
    float4 spe : COLOR1;
    float2 a : TEXCOORD0;
    float2 b : TEXCOORD1;
};

V vs(In i) {
    V o;
    float w = i.p.w > 0 ? 1 / i.p.w : 1;
    o.p = float4((i.p.x - view.x) * view.z - 1, 1 - (i.p.y - view.y) * view.w, i.p.z, 1) * w;
    o.dif = i.dif;
    o.spe = i.spe;
    o.a = i.a;
    o.b = i.b;
    return o;
}

float4 pick(uint a, float4 dif, float4 cur, float4 tex, float4 spe) {
    uint k = a & 15;
    float4 r = k == 0 ? dif : k == 1 ? cur : k == 2 ? tex : k == 4 ? spe : 1;
    if (a & 16)
        r = 1 - r;
    return a & 32 ? r.aaaa : r;
}

float4 mix(uint op, float4 a, float4 b, float ta, float da) {
    switch (op) {
    case 2:
        return a;
    case 3:
        return b;
    case 5:
        return saturate(a * b * 2);
    case 6:
        return saturate(a * b * 4);
    case 7:
        return saturate(a + b);
    case 8:
        return saturate(a + b - .5);
    case 9:
        return saturate((a + b - .5) * 2);
    case 10:
        return saturate(a - b);
    case 12:
        return lerp(b, a, da);
    case 13:
        return lerp(b, a, ta);
    default:
        return a * b;
    }
}

float4 stage(int i, float4 cur, float4 dif, float4 spe, float4 tex) {
    if (col[i].x == 1)
        return cur;
    if (!col[i].w)
        tex = i ? cur : 1;
    if (!alp[i].w)
        tex.a = i ? cur.a : dif.a;
    float4 c = mix(col[i].x, pick(col[i].y, dif, cur, tex, spe), pick(col[i].z, dif, cur, tex, spe), tex.a, dif.a);
    float4 a = mix(alp[i].x, pick(alp[i].y, dif, cur, tex, spe), pick(alp[i].z, dif, cur, tex, spe), tex.a, dif.a);
    return float4(c.rgb, alp[i].x == 1 ? cur.a : a.a);
}

float4 ps(V i) : SV_Target {
    float4 t0 = tex0.Sample(smp0, i.a), t1 = tex1.Sample(smp1, i.b);
    float4 c = stage(0, i.dif, i.dif, i.spe, t0);
    if (col[0].x != 1)
        c = stage(1, c, i.dif, i.spe, t1);
    if (misc.x)
        c.rgb = saturate(c.rgb + i.spe.rgb);
    return c;
}

cbuffer Copy : register(b1) {
    float4 from;  // source pixel at the target corner, source pixels per target pixel
    int4 lim;     // first and last source pixel
    int4 at;  // x, y: corner of the target rectangle; z: target pixels per game pixel; w: 1 = depth without smoothing
};

Texture2D<uint> new16 : register(t0);
Texture2D<uint> old16 : register(t1);
Texture2D<float4> big : register(t0);
Texture2DMS<float> deep : register(t0);
Texture2D<float4> ramp : register(t1);

float4 full(uint i : SV_VertexID) : SV_Position {
    return float4(i == 1 ? 3 : -1, i == 2 ? -3 : 1, 0, 1);
}

float4 rgb(uint c) {
    return float4((c >> 11) / 31.0, ((c >> 5) & 63) / 63.0, (c & 31) / 31.0, 1);
}

uint psDown(float4 p : SV_Position) : SV_Target {
    int2 q = int2(p.xy) * at.z;
    float3 s = 0;
    for (int y = 0; y < at.z; y++)
        for (int x = 0; x < at.z; x++)
            s += big.Load(int3(q + int2(x, y), 0)).rgb;
    uint3 c = uint3(s / (at.z * at.z) * float3(31, 63, 31) + .5);
    return c.r << 11 | c.g << 5 | c.b;
}

float4 psUp(float4 p : SV_Position) : SV_Target {
    int3 q = int3(int2(p.xy) / at.z, 0);
    uint n = new16.Load(q);
    if (n == old16.Load(q))
        discard;
    return rgb(n);
}

// dgVoodoo samples a stretched Blt at the corner of the target pixel; the patch computes its light for that (GdView.s).
int3 source(float4 p) {
    return int3(clamp(int2(from.xy + (floor(p.xy) - at.xy + .002) * from.zw), lim.xy, lim.zw), 0);
}

float4 psBlt(float4 p : SV_Position) : SV_Target {
    return rgb(new16.Load(source(p)));
}

// Neighbours closer than this lie on one surface: the depth of the backgrounds comes in steps of 256.
static const float DEPTH_STEP = 700;

float depth16(int2 p) {
    return new16.Load(int3(clamp(p, lim.xy, lim.zw), 0));
}

// The game keeps one depth per pixel of 640x480. Across an edge the target pixel takes either the near or the far side, never a mix,
// and the line between them is the half level of the blurred near side, so obstacles get a smooth outline instead of steps.
// The middle of every game pixel stays on its own side, which keeps thin bars.
float psDepth(float4 p : SV_Position) : SV_Depth {
    if (at.w)
        return new16.Load(source(p)) / 65535.0;
    float2 u = from.xy + (p.xy - at.xy) * from.zw - .5, f = frac(u);
    int2 b = int2(floor(u));
    float4 c = float4(depth16(b), depth16(b + int2(1, 0)), depth16(b + int2(0, 1)), depth16(b + 1));
    float4 w = float4((1 - f.x) * (1 - f.y), f.x * (1 - f.y), (1 - f.x) * f.y, f.x * f.y);
    float lo = min(min(c.x, c.y), min(c.z, c.w)), hi = max(max(c.x, c.y), max(c.z, c.w));
    if (hi - lo <= DEPTH_STEP)
        return dot(c, w) / 65535;
    float mid = (lo + hi) / 2;
    static const float K[5] = {1, 4, 6, 4, 1};
    float4 s = 0;
    [unroll] for (int y = 0; y < 6; y++)[unroll] for (int x = 0; x < 6; x++) {
        float n = depth16(b + int2(x - 2, y - 2)) < mid;
        float2 kx = float2(x < 5 ? K[min(x, 4)] : 0, x > 0 ? K[max(x - 1, 0)] : 0);
        float2 ky = float2(y < 5 ? K[min(y, 4)] : 0, y > 0 ? K[max(y - 1, 0)] : 0);
        s += n * float4(kx * ky.x, kx * ky.y);
    }
    s /= 256;
    float4 near = c < mid;
    s = near ? max(s, .58) : min(s, .42);
    float4 k = (w + 1e-3) * (dot(s, w) > .5 ? near : 1 - near);
    return dot(c, k) / dot(k, 1) / 65535;
}

uint psDeep(float4 p : SV_Position) : SV_Target {
    return uint(deep.Load(int2(p.xy) * at.z + at.z / 2, 0) * 65535 + .5);
}

float4 psShow(float4 p : SV_Position) : SV_Target {
    float2 q = from.xy + (p.xy - at.xy) * from.zw;
    int3 c = int3(big.SampleLevel(smp0, q, 0).rgb * 255 + .5);
    return float4(ramp.Load(int3(c.r, 0, 0)).r, ramp.Load(int3(c.g, 0, 0)).g, ramp.Load(int3(c.b, 0, 0)).b, 1);
}
