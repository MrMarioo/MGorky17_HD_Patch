#include "shadow.hlsl"
#define MAXL 28
#define STAT 16
#define VW 320
#define VH 240

cbuffer C : register(b0) {
    float4 u0, u1, u2;  // frame camera inverse: world = (dot(u0, g), dot(u1, g), dot(u2, g)), g = game view space
    float4 sc;          // screen centre x, y, 1 / scale x, y
    float4 md;          // perspective, 1 / depth factor, device depth per world unit, source size factor
    float4 pr;          // screen half size x, y, depth factor
    float4 m0, m1, m2;  // level camera (scenery depth map): matrix rows + translation
    float4 prm;         // S, za, zb, parallel
    float4 lsh;         // level centre shift x, y
    int4 dim;           // level w, h, static lamps, all lights
    float4 gs;          // light buffer w, h, light px per game px
    float4 vp;          // target viewport x, y, w, h
    float4 go;          // fractional viewport shift in light buffer px, whole viewport shift in target px
    float4 Am, Dr, Dd;  // ambient + gloss exponent, directional colour, direction towards the light
    float4 Lp[MAXL];    // position, radius
    float4 Lc[MAXL];    // colour, source radius
    float4 Ld[MAXL];    // direction, cone start (0 = omni)
    float4 Lx
        [MAXL];  // cone end, lamp power m, shadow strength, kind: 0 level lamp, 1 flash, 1.25 fire, 2 the game's own light
    float4 Lw
        [MAXL];  // vertical wall that blocks the lamp: floor normal towards the lamp, offset; zero = none; w = gloss of the game's own light
};

struct Rys {
    float4 f0, f1, f2;
    float4 w0, w1, w2;
    float4 uv;
    uint base, grp, p0, p1;
};  // model -> game view space, model -> world, uv scale and offset

StructuredBuffer<Rys> RD : register(t0);
ByteAddressBuffer SK : register(t1);
Texture2D<float> Dep : register(t2);
Texture2D<float4> GN : register(t3);
Texture2D<float> GZ : register(t4);
Texture2D<float> VZ : register(t5);
Texture2DArray<float4> VV : register(t6);

float4 clip(float3 m, Rys d) {
    float4 p = float4(m, 1);
    float3 g = float3(dot(d.f0, p), dot(d.f1, p), dot(d.f2, p));
    float z = g.z * pr.z, w = md.x > 0 ? z : 1;
    float2 s = float2(sc.x * w + g.x / sc.z, sc.y * w + g.y / sc.w);  // screen position times w
    return float4(s.x / pr.x - w, w - s.y / pr.y, z * w, w);
}

struct VO {
    float4 p : SV_Position;
    float2 t : UV;
    float z : Z;
};

VO vs(float2 t : UV, uint slot : SLOT, uint id : DRAW) {
    Rys d = RD[id];
    VO o;
    o.p = clip(asfloat(SK.Load3(d.base + slot * 24)), d);
    o.t = t * d.uv.xy + d.uv.zw;
    o.z = o.p.z / o.p.w;
    return o;
}

struct GI {
    float4 p : SV_Position;
    float3 n : NORMAL;
    float z : Z;
};

GI vsG(float3 m : POSITION, float3 n : NORMAL, uint id : DRAW) {
    Rys d = RD[id];
    GI o;
    o.p = clip(m, d);
    o.n = float3(dot(d.w0.xyz, n), dot(d.w1.xyz, n), dot(d.w2.xyz, n));
    o.z = o.p.z / o.p.w;
    return o;
}

struct GO {
    float4 n : SV_Target0;
    float z : SV_Target1;
};

GO psG(GI i) {
    GO o;
    o.n = float4(normalize(i.n) * 0.5 + 0.5, 1);
    o.z = i.p.z;
    return o;
}

float4 vsSm(float3 m : POSITION, uint2 id : DRAW) : SV_Position {
    Rys d = RD[id.x];
    Kafel k = KA[id.y];
    float4 p = float4(m, 1);
    float3 v = float3(dot(d.w0, p), dot(d.w1, p), dot(d.w2, p)) - k.L;
    float z = dot(v, k.f);
    return float4(dot(v, k.r) / k.ht, dot(v, k.u) / k.ht, k.zf / (k.zf - k.zn) * (z - k.zn), z);
}

float4 vsFull(uint i : SV_VertexID) : SV_Position {
    return float4(i == 1 ? 3 : -1, i == 2 ? -3 : 1, 1, 1);
}

float3 world(float2 px, float z) {  // px: light buffer pixel position
    float2 s = ((px - go.xy) / gs.z - sc.xy) * sc.zw * (md.x > 0 ? z : 1);
    float4 g = float4(s, z * md.y, 1);
    return float3(dot(u0, g), dot(u1, g), dot(u2, g));
}

float3 proj(float3 w) {
    float3 a = float3(w.x, w.z, w.y) * prm.x;
    float X = dot(m0.xyz, a) + m0.w, Y = dot(m1.xyz, a) + m1.w, Z = dot(m2.xyz, a) + m2.w;
    if (prm.w > 0)
        return float3(X + lsh.x, Y + lsh.y, Z);
    return float3((-X / Z + 1) * 320 + lsh.x, (Y / Z + 1) * 240 + lsh.y, Z);
}

float sceneZ(int2 p, out bool ok) {
    ok = all(p >= 0) && all(p < dim.xy);
    float d = ok ? Dep.Load(int3(p, 0)) : 0;
    ok = d > 0;
    return (d - prm.y) / prm.z;
}

float power(int l, float D, float3 dv, out float q) {
    q = D * D / (Lp[l].w * Lp[l].w);
    if (q >= 1)
        return 0;
    float k = 1;
    if (Ld[l].w > 0) {
        float cs = -dot(Ld[l].xyz, dv) / D;
        k = saturate((cs - Ld[l].w) / (Lx[l].x - Ld[l].w));
        k = k * k * (3 - 2 * k);
    }
    if (any(Lw[l].xy))
        k *= saturate((dot(Lp[l].xy - dv.xy, Lw[l].xy) - Lw[l].z) / 4 + 0.5);
    return 0.57 * Lx[l].y * (1 - q) * (1 - q) / (1 + q / (0.33 * 0.33)) * k;
}

static const float3 J[4] = {float3(.7, .2, -.4), float3(-.6, .5, .3), float3(.2, -.7, .5), float3(-.3, -.1, -.6)};

float sceneVis(int l, float3 P, float3 a0) {
    float hits = 0, zw = prm.x * length(m2.xyz);
    for (int s = 0; s < 4; s++) {
        float3 Q = Lp[l].xyz + J[s] * Lc[l].w;
        float3 a1 = proj(Q);
        float len = length(a1.xy - a0.xy);
        int st = clamp((int)(len / 2), 2, 64);
        bool hit = false;
        [loop] for (int k = 1; k < st && !hit; k++) {
            float t = (k + (s + 0.5) / 4) / st;
            if (t >= 0.97)
                break;
            float3 p = proj(lerp(P, Q, t));
            bool ok;
            float z = sceneZ(int2(floor(p.xy + 0.5)), ok);
            if (!ok) {
                if (any(p.xy < 0) || any(p.xy >= dim.xy))
                    break;
                continue;
            }
            float dd = (z - p.z) / zw;
            hit = dd > 5 + min(4, t * len * 0.15) && dd < 70;
        }
        hits += hit ? 1 : 0;
    }
    return 1 - hits / 4;
}

// Runs at VW x VH: which part of every static lamp the scenery hides from the visible character surface.
struct WO {
    float z : SV_Target0;
    float4 v[STAT / 4] : SV_Target1;
};

WO psVis(float4 sp : SV_Position) {
    WO o;
    float r[STAT];
    for (uint j = 0; j < STAT; j++)
        r[j] = 1;
    float z = 2;
    int2 best = 0;
    float k = gs.x / VW;
    int n = clamp((int)ceil(k), 1, 4);
    for (int y = 0; y < n; y++)
        for (int x = 0; x < n; x++) {
            int2 g = int2(floor((floor(sp.xy) + (float2(x, y) + 0.5) / n) * k));
            float t = GZ.Load(int3(g, 0));
            if (t < z) {
                z = t;
                best = g;
            }
        }
    if (z > 1.5)
        discard;
    o.z = z;
    float3 P = world(best + 0.5, z), a0 = proj(P);
    [loop] for (int l = 0; l < dim.z; l++) {
        float3 dv = Lp[l].xyz - P;
        float q;
        if (power(l, length(dv), dv, q) < 0.004)
            continue;
        r[l] = sceneVis(l, P, a0);
    }
    for (j = 0; j < STAT / 4; j++)
        o.v[j] = float4(r[j * 4], r[j * 4 + 1], r[j * 4 + 2], r[j * 4 + 3]);
    return o;
}

float shadow(int l, float3 P, float3 n, float D) {
    return cienPostaci(l, P + n * (0.5 + D * 0.0015), Lc[l].w * md.w, float2(0.3, 1.0), 0);
}

float3 light(float2 sp, out float3 gloss) {
    int2 g = int2(sp);
    float z = GZ.Load(int3(g, 0));
    float3 n = normalize(GN.Load(int3(g, 0)).xyz * 2 - 1);
    float3 P = world(sp, z);
    // Cubic B-spline over 4x4 texels, only those lying on the same surface.
    float2 v = sp * VW / gs.x - 0.5;
    int2 vb = int2(floor(v)) - 1;
    float2 f = frac(v), f2 = f * f, f3 = f2 * f;
    float ws = 0;
    float2 bw[4] = {1 - 3 * f + 3 * f2 - f3, 4 - 6 * f2 + 3 * f3, 1 + 3 * f + 3 * f2 - 3 * f3, f3};
    float4 sv[STAT / 4];
    int j;
    for (j = 0; j < STAT / 4; j++)
        sv[j] = 0;
    for (int y = 0; y < 4; y++)
        for (int x = 0; x < 4; x++) {
            int2 q = clamp(vb + int2(x, y), int2(0, 0), int2(VW - 1, VH - 1));
            float w = (bw[x].x * bw[y].y + 0.01) * exp(-abs(VZ.Load(int3(q, 0)) - z) / md.z / 8);
            ws += w;
            [unroll] for (j = 0; j < STAT / 4; j++) if (j * 4 < dim.z) sv[j] += VV.Load(int4(q, j, 0)) * w;
        }
    for (j = 0; j < STAT / 4; j++)
        sv[j] = ws > 1e-6 ? sv[j] / ws : 1;
    gloss = 0;
    float3 E = Am.rgb + Dr.rgb * saturate(dot(n, Dd.xyz));
    [loop] for (int l = 0; l < dim.w; l++) {
        float3 dv = Lp[l].xyz - P;
        float D = length(dv), nl = dot(n, dv) / D;
        if (Lx[l].w == 1.25)
            nl = lerp(nl, 0.5, smoothstep(110, 40, D));  // flames wrap a burning body, their centre lies inside it
        if (nl <= 0 || D >= Lp[l].w)
            continue;
        // As in 0x47E780: no view direction, and the last light in reach replaces the gloss of the previous ones.
        if (Lx[l].w > 1.5)
            gloss = min(Lc[l].xyz * Lw[l].w * nl / (Am.w - Am.w * nl + nl), 1);
        float q, a, vis = 1;
        if (Lx[l].w < 0.5) {
            float M = power(l, D, dv, q);
            if (M < 0.004)
                continue;
            float g1 = 1 - q;
            a = min(min(1, Lx[l].y / 8) * 0.9 * g1, 0.95 * (1 - exp(-M)) * g1 / max(g1, 0.05));
            vis = sv[(uint)l >> 2][(uint)l & 3];
        } else
            a = 1 - D * D / (Lp[l].w * Lp[l].w);
        if (a * nl < 0.002 || vis <= 0)
            continue;
        if (Lx[l].w < 1.5)
            vis *= shadow(l, P, n, D);
        E += Lc[l].xyz * a * nl * (1 - (1 - vis) * Lx[l].z);
    }
    return E;
}

struct LO {
    float4 e : SV_Target0;
    float4 gloss : SV_Target1;
};

LO psLight(float4 sp : SV_Position) {
    LO o;
    float3 g;
    o.e = float4(min(light(sp.xy, g), 4), 1);
    o.gloss = float4(g, 1);
    return o;
}

Texture2D Tx : register(t0);
Texture2D<float4> Eg : register(t10);
Texture2D<float4> El : register(t11);
Texture2D<float> Ez : register(t12);
SamplerState Ts : register(s0);

cbuffer Q : register(b1) {
    float4 pv;
    float4 pg;
    float4 pt;
};  // viewport x, y, w, h; light buffer w, h, tolerance, alpha reference

int2 lookup(float2 sp, float z) {
    int2 g = int2(floor((sp - floor(pv.xy)) * pg.xy / pv.zw));
    g = clamp(g, int2(0, 0), int2(pg.xy) - 1);
    float d0 = abs(Ez.Load(int3(g, 0)) - z);
    if (d0 < pg.z)
        return g;
    float best = 1e9;
    int2 b = g;
    for (int y = -1; y <= 1; y++)
        for (int x = -1; x <= 1; x++) {
            int2 h = clamp(g + int2(x, y), int2(0, 0), int2(pg.xy) - 1);
            float d = abs(Ez.Load(int3(h, 0)) - z);
            if (d < best) {
                best = d;
                b = h;
            }
        }
    return b;
}

float4 ps(VO i) : SV_Target {
    float4 t = Tx.Sample(Ts, i.t);
    if (t.a < pg.w)
        discard;
    int3 g = int3(lookup(i.p.xy, i.p.z), 0);
    return float4(t.rgb * min(El.Load(g).xyz, 1) + Eg.Load(g).xyz, t.a);
}
