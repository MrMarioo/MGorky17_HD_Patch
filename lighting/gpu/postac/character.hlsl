#define MAXL 20
#define STAT 16
#define VW 320
#define VH 240

cbuffer C : register(b0) {
    float4 m0, m1, m2;  // level view matrix rows + translation
    float4 i0, i1, i2;  // inverse
    float4 prm;         // S, za, zb, ground z
    float4 scr;         // scroll x, y, level centre shift x, y
    int4 dim;           // level w, h, static lamps, dynamic lamps
    float4 gs;          // light buffer w, h, light px per source px, scenery tolerance (world units)
    float4 vp;          // target viewport x, y, w, h
    float4 go;          // fractional viewport shift in light buffer px, whole viewport shift in target px
    float4 mis;         // parallel projection, pixel centre offset x, y, own depth
    float4 cam;         // camera position, or in a parallel level direction away from the camera (w = 1)
    float4 Lp[MAXL];    // position, radius
    float4 Lc[MAXL];    // colour, source size
    float4 Ld[MAXL];    // direction, cone start (0 = omni)
    float4 Lx[MAXL];    // cone end, lamp power m, shadow strength, unused
};

cbuffer F : register(b1) {
    float4 fp, fr, fu, ff;
};

Texture2D<float> Dep : register(t0);
Texture2DArray<float> Sm : register(t1);
Texture2D<float4> GN : register(t2);
Texture2D<float> GZ : register(t3);
Texture2D<float> VZ : register(t4);
Texture2DArray<float4> VV : register(t5);
Texture2D<float4> El : register(t6);
Texture2DMS<uint> IdMs : register(t7);
Texture2D<uint> IdS : register(t7);

float3 unproj(float2 uv, float zc) {
    float2 s = uv - scr.zw;
    float X = mis.x > 0 ? s.x : -(s.x / 320 - 1) * zc, Y = mis.x > 0 ? s.y : -(1 - s.y / 240) * zc;
    float3 q = float3(X - m0.w, Y - m1.w, zc - m2.w);
    return float3(dot(i0.xyz, q), dot(i2.xyz, q), dot(i1.xyz, q)) / prm.x;
}

float viewz(float3 w) {
    return dot(m2.xyz, float3(w.x, w.z, w.y) * prm.x) + m2.w;
}

float3 proj(float3 w) {
    float3 a = float3(w.x, w.z, w.y) * prm.x;
    float X = dot(m0.xyz, a) + m0.w, Y = dot(m1.xyz, a) + m1.w, Z = dot(m2.xyz, a) + m2.w;
    if (mis.x > 0)
        return float3(X + scr.z, Y + scr.w, Z);
    return float3((-X / Z + 1) * 320 + scr.z, (Y / Z + 1) * 240 + scr.w, Z);
}

float zperw() {
    return prm.x * length(m2.xyz);
}

float sceneZ(int2 p, out bool ok) {
    ok = all(p >= 0) && all(p < dim.xy);
    float d = ok ? Dep.Load(int3(p, 0)) : 0;
    ok = d > 0;
    return (d - prm.y) / prm.z;
}

struct VI {
    float4 p : POSITION;
    float3 w : WORLD;
    float4 n : NORMAL;
    float4 c : COLOR;
};

struct VO {
    float4 p : SV_Position;
    float3 n : NORMAL;
    float zc : ZC;
    float4 c : COLOR;
};

VO vs(VI v) {
    VO o;
    float2 s = v.p.xy - scr.xy + mis.yz;
    float w = 1 / v.p.w;
    o.p = float4((s.x / 320 - 1) * w, (1 - s.y / 240) * w, v.p.z * w, w);
    o.n = v.n.xyz;
    o.zc = viewz(v.w);
    o.c = v.c;
    return o;
}

void clipScene(float2 lp, float zc) {
    if (mis.w <= 0)
        return;
    bool ok;
    float z = sceneZ(int2(floor(lp)) + int2(scr.xy), ok);
    if (ok && z - zc > gs.w * zperw())
        discard;
}

void psDepth(VO i) {
    clipScene((i.p.xy - go.zw) * float2(640, 480) / vp.zw, i.zc);
}

struct GO {
    float4 n : SV_Target0;
    float z : SV_Target1;
};

GO psG(VO i) {
    clipScene((i.p.xy - go.xy) / gs.z, i.zc);
    GO o;
    o.n = float4(normalize(i.n) * 0.5 + 0.5, 1);
    o.z = i.zc;
    return o;
}

struct SV {
    float4 p : SV_Position;
    float3 d : D;
};

// The game sends only the half of a model that faces the camera. A second copy, pushed away from the camera by n.w,
// stands in for the missing half, or light from the side would pass through it.
SV vsSm(VI v, uint copy : SV_InstanceID) {
    float3 away = cam.w > 0 ? cam.xyz : normalize(v.w - cam.xyz);
    SV o;
    float3 d = v.w + away * (copy * v.n.w * 127 / 4) - fp.xyz;
    o.d = d;
    float z = dot(d, ff.xyz);
    o.p = float4(dot(d, fr.xyz), dot(d, fu.xyz), z * 1.0001 - 0.5, z);
    return o;
}

float psSm(SV i) : SV_Target {
    return length(i.d);
}

float4 vsFull(uint i : SV_VertexID) : SV_Position {
    return float4(i == 1 ? 3 : -1, i == 2 ? -3 : 1, 1, 1);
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
    return 0.57 * Lx[l].y * (1 - q) * (1 - q) / (1 + q / (0.33 * 0.33)) * k;
}

static const float3 J[4] = {float3(.7, .2, -.4), float3(-.6, .5, .3), float3(.2, -.7, .5), float3(-.3, -.1, -.6)};

float sceneVis(int l, float3 P, float3 a0) {
    float hits = 0, zw = zperw();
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
            float3 pr = proj(lerp(P, Q, t));
            bool ok;
            float z = sceneZ(int2(floor(pr.xy + 0.5)), ok);
            if (!ok) {
                if (any(pr.xy < 0) || any(pr.xy >= dim.xy))
                    break;
                continue;
            }
            float dd = (z - pr.z) / zw;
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
    float z = -1e9;
    int2 best = 0;
    float sc = gs.x / VW;
    int n = clamp((int)ceil(sc), 1, 4);
    for (int y = 0; y < n; y++)
        for (int x = 0; x < n; x++) {
            int2 g = int2(floor((floor(sp.xy) + (float2(x, y) + 0.5) / n) * sc));
            float t = GZ.Load(int3(g, 0));
            if (t > z) {
                z = t;
                best = g;
            }
        }
    if (z < -1e8)
        discard;
    o.z = z;
    float3 P = unproj((best + 0.5 - go.xy) / gs.z - mis.yz + scr.xy, z), a0 = proj(P);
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

static const float3 FF[6] = {
    float3(1, 0, 0), float3(-1, 0, 0), float3(0, 1, 0), float3(0, -1, 0), float3(0, 0, 1), float3(0, 0, -1)};
static const float3 FR[6] = {
    float3(0, 1, 0), float3(0, -1, 0), float3(-1, 0, 0), float3(1, 0, 0), float3(1, 0, 0), float3(-1, 0, 0)};
static const float3 FU[6] = {
    float3(0, 0, 1), float3(0, 0, 1), float3(0, 0, 1), float3(0, 0, 1), float3(0, 1, 0), float3(0, 1, 0)};

float smTap(float2 px, int slice, float ref) {
    px = clamp(px, 1, 511) - 0.5;
    int2 b = int2(floor(px));
    float2 f = px - b;
    float4 s;
    s.x = Sm.Load(int4(b, slice, 0));
    s.y = Sm.Load(int4(b + int2(1, 0), slice, 0));
    s.z = Sm.Load(int4(b + int2(0, 1), slice, 0));
    s.w = Sm.Load(int4(b + int2(1, 1), slice, 0));
    float4 h = (s > 0 && s < ref) ? 1 : 0;
    return lerp(lerp(h.x, h.y, f.x), lerp(h.z, h.w, f.x), f.y);
}

float charVis(int l, float3 P, float3 n) {
    float3 d = P - Lp[l].xyz;
    float3 ad = abs(d);
    int f = ad.x >= ad.y && ad.x >= ad.z ? (d.x > 0 ? 0 : 1) : ad.y >= ad.z ? (d.y > 0 ? 2 : 3) : (d.z > 0 ? 4 : 5);
    float tex = max(max(ad.x, ad.y), ad.z) * 2 / 512;
    d += n * (tex * 1.5 + 0.6);
    float ma = dot(d, FF[f]), D = length(d), bias = 0.8 + tex * 0.5;
    float2 px = float2(dot(d, FR[f]) / ma * 0.5 + 0.5, 0.5 - dot(d, FU[f]) / ma * 0.5) * 512;
    int slice = l * 6 + f;
    float sum = 0, cnt = 0;
    for (int y = -1; y <= 1; y++)
        for (int x = -1; x <= 1; x++) {
            float s = Sm.Load(int4(clamp(int2(px + float2(x, y) * 3), 0, 511), slice, 0));
            if (s > 0 && s < D - bias) {
                sum += s;
                cnt += 1;
            }
        }
    if (cnt == 0) {
        sum = D;
        cnt = 1;
    }
    float dB = sum / cnt, rad = clamp((D - dB) / max(dB, 1) * Lc[l].w / tex, 1.5, 6.0), o = 0;
    [unroll] for (int i = 0; i < 16; i++) {
        float an = i * 2.39996, rr = rad * sqrt((i + 0.5) / 16);
        o += smTap(px + float2(cos(an), sin(an)) * rr, slice, D - bias);
    }
    return 1 - o / 16;
}

float4 psLight(float4 sp : SV_Position) : SV_Target {
    int2 g = int2(sp.xy);
    float z = GZ.Load(int3(g, 0));
    float3 n = normalize(GN.Load(int3(g, 0)).xyz * 2 - 1);
    float3 P = unproj((sp.xy - go.xy) / gs.z - mis.yz + scr.xy, z);
    // Cubic B-spline over 4x4 texels, only those lying on the same surface.
    float2 v = sp.xy * VW / gs.x - 0.5;
    int2 vb = int2(floor(v)) - 1;
    float2 f = frac(v), f2 = f * f, f3 = f2 * f;
    float zw = zperw(), ws = 0;
    float2 bw[4] = {1 - 3 * f + 3 * f2 - f3, 4 - 6 * f2 + 3 * f3, 1 + 3 * f + 3 * f2 - 3 * f3, f3};
    float4 sv[STAT / 4];
    int j;
    for (j = 0; j < STAT / 4; j++)
        sv[j] = 0;
    for (int y = 0; y < 4; y++)
        for (int x = 0; x < 4; x++) {
            int2 q = clamp(vb + int2(x, y), int2(0, 0), int2(VW - 1, VH - 1));
            float w = (bw[x].x * bw[y].y + 0.01) * exp(-abs(VZ.Load(int3(q, 0)) - z) / zw / 8);
            ws += w;
            [unroll] for (j = 0; j < STAT / 4; j++) if (j * 4 < dim.z) sv[j] += VV.Load(int4(q, j, 0)) * w;
        }
    for (j = 0; j < STAT / 4; j++)
        sv[j] = ws > 1e-6 ? sv[j] / ws : 1;
    float3 E = 0;
    [loop] for (int l = 0; l < dim.z + dim.w; l++) {
        float3 dv = Lp[l].xyz - P;
        float D = length(dv), nl = dot(n, dv) / D;
        if (nl <= 0 || D >= Lp[l].w)
            continue;
        float q, a, vis = 1;
        if (l < dim.z) {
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
        vis *= charVis(l, P, n);
        E += Lc[l].xyz * a * nl * (1 - (1 - vis) * Lx[l].z);
    }
    return float4(E, 1);
}

// Destination holds texture * c.a (flat); the output scales it to texture * min(c.rgb + lamps, 1).
float4 factor(VO i) {
    clipScene((i.p.xy - go.zw) * float2(640, 480) / vp.zw, i.zc);
    int2 g = int2(floor((i.p.xy - go.zw) * gs.xy / vp.zw));
    float zw = zperw(), tol = 1.5 * zw;
    float3 E = 0;
    float z = GZ.Load(int3(g, 0));
    if (abs(z - i.zc) < tol)
        E = El.Load(int3(g, 0)).xyz;
    else {
        float best = 1e9;
        for (int y = -1; y <= 1; y++)
            for (int x = -1; x <= 1; x++) {
                int2 h = clamp(g + int2(x, y), int2(0, 0), int2(gs.xy) - 1);
                float d = abs(GZ.Load(int3(h, 0)) - i.zc);
                if (d < best) {
                    best = d;
                    E = El.Load(int3(h, 0)).xyz;
                }
            }
        if (best > 40 * zw)
            E = 0;
    }
    return float4(saturate(min(i.c.rgb + E, 1) / max(i.c.a, 1 / 255.0)), 1);
}

float4 psMul(VO i) : SV_Target {
    return factor(i);
}

// Without a stencil psId first stores which triangle ends up in every sample, and only that one is multiplied.
uint psId(VO i, uint id : SV_PrimitiveID) : SV_Target {
    return id;
}

float4 psMulMs(VO i, uint id : SV_PrimitiveID, out uint cov : SV_Coverage) : SV_Target {
    uint w, h, n;
    IdMs.GetDimensions(w, h, n);
    cov = 0;
    for (uint s = 0; s < n; s++)
        if (IdMs.Load(int2(i.p.xy), s) == id)
            cov |= 1u << s;
    if (!cov)
        discard;
    return factor(i);
}

float4 psMulId(VO i, uint id : SV_PrimitiveID) : SV_Target {
    if (IdS.Load(int3(i.p.xy, 0)) != id)
        discard;
    return factor(i);
}
