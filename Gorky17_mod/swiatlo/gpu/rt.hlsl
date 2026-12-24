#define MAXL 32
#define CIENT 1.0
#define SSAO 0.55
#define MGLA 0.0005
#define JASN 1.45
#define OTOCZ 0.55
#define CIEN 1.0
#define OSTR_PEN 0.3
#define OSTR_MAX 3
#define GRUB 4.0
#define ROZM_KROK 1
#define ROZM_SIG 2.5
#define CIEN_ZASIEG 40
cbuffer C : register(b0) {
    float4 m0, m1, m2;
    float4 i0, i1, i2;
    float4 prm;
    int4   scr;
    int4   dim;
    float4 Lp[MAXL], Lc[MAXL], Ld[MAXL];
    float4 Lx[MAXL];
    float4 Cs[16];
    float4 Lk[MAXL];
    int4   Pq;
    float4 Oz;
};
Texture2D<uint>  Bg  : register(t0);    // 640x480 RGB565
Texture2D<float> Dep : register(t1);
Texture2D<float> Gn  : register(t2);
#ifdef RYS
#define KD_T t3
#define KA_T t4
#define KL_T t5
#define KS_S s0
#include "rys/cien.hlsl"
#define CIEN_SRC 0.6
#define CIEN_MOC 1.35
#else
Texture2DArray<float> Sm : register(t3);
#endif
RWTexture2D<uint4> Out : register(u0);
RWStructuredBuffer<float4> BA : register(u1);
RWStructuredBuffer<float> ST : register(u3);
RWStructuredBuffer<float4> BB : register(u2);
static const float3 FF[6] = { float3(1,0,0), float3(-1,0,0), float3(0,1,0), float3(0,-1,0), float3(0,0,1), float3(0,0,-1) };
static const float3 FR[6] = { float3(0,1,0), float3(0,-1,0), float3(-1,0,0), float3(1,0,0), float3(1,0,0), float3(-1,0,0) };
static const float3 FU[6] = { float3(0,0,1), float3(0,0,1), float3(0,0,1), float3(0,0,1), float3(0,1,0), float3(0,1,0) };
#ifdef RYS
float smVis(int l, float3 P, float3 L, float D) { return 1 - saturate((1 - cienPostaci(l, P, Lc[l].w * CIEN_SRC, float2(1.0 + D * 0.002, 1.0))) * CIEN_MOC); }
#else
float smVis(int l, float3 P, float3 L, float D) {
    float3 d = P - L; int f = 0; float best = -1e9; for (int k = 0; k < 6; k++) { float t = dot(d, FF[k]); if (t > best) { best = t; f = k; } }
    float2 uv = float2(dot(d, FR[f]), dot(d, FU[f])) / best; float2 px = float2(uv.x * 0.5 + 0.5, 0.5 - uv.y * 0.5) * 512;
    float bias = 1.5 + D * 0.004;
    { bool hit = false; int nc = dim.w < -1 ? -dim.w - 1 : 0;
      for (int ci = 0; ci < nc && !hit; ci++) { float3 v = L - P, w = Cs[ci].xyz - P; float t = saturate(dot(w, v) / dot(v, v)); float r = Cs[ci].w * 1.25 + 8; float3 q = w - v * t; if (dot(q, q) < r * r) hit = true; }
      if (!hit) return 1; }
    float sum = 0, cnt = 0;
    for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) { float s = Sm.Load(int4(clamp(int2(px + float2(x, y) * 2), 0, 511), l * 6 + f, 0)); if (s > 0 && s < D - bias) { sum += s; cnt += 1; } }
    if (cnt == 0) return 1;
    float dB = sum / cnt, pen = (D - dB) / max(dB, 1) * Lc[l].w * OSTR_PEN;
    float rad = clamp(pen * 256 / D, 1.0, OSTR_MAX);
    float o = 0;
    [unroll] for (int i = 0; i < 32; i++) { float an = i * 2.39996, rr = rad * sqrt((i + 0.5) / 32); float s = Sm.Load(int4(clamp(int2(px + float2(cos(an), sin(an)) * rr), 0, 511), l * 6 + f, 0)); o += (s > 0 && s < D - bias) ? 1 : 0; }
    return 1 - saturate(o / 32 * GRUB);
}
#endif

float3 unproj(float2 uv, float zc) {
    float2 s = uv - scr.zw; float X = Oz.x > 0 ? s.x : -(s.x / 320 - 1) * zc, Y = Oz.x > 0 ? s.y : -(1 - s.y / 240) * zc;
    float3 q = float3(X - m0.w, Y - m1.w, zc - m2.w);
    float3 a = float3(dot(i0.xyz, q), dot(i1.xyz, q), dot(i2.xyz, q));
    return float3(a.x, a.z, a.y) / prm.x;
}
float3 proj(float3 w) {
    float3 a = float3(w.x, w.z, w.y) * prm.x;
    float X = dot(m0.xyz, a) + m0.w, Y = dot(m1.xyz, a) + m1.w, Z = dot(m2.xyz, a) + m2.w;
    if (Oz.x > 0) return float3(X + scr.z, Y + scr.w, Z);
    return float3((-X / Z + 1) * 320 + scr.z, (Y / Z + 1) * 240 + scr.w, Z);
}
float zc(float d) { return (d - prm.y) / prm.z; }
float depAt(int2 p) { p = clamp(p, int2(0, 0), dim.xy - 1); return Dep[p]; }
float3 wpos(int2 p) { return unproj(p, zc(depAt(p))); }
float hash(float2 p) { return frac(sin(dot(p, float2(12.9898, 78.233))) * 43758.5453); }
static const float WZ = 1.0 / 7.4;

float bgVis(int l, float3 P, float zPerWorld, float rnd, int NS, bool chars) {
    float3 L = Lp[l].xyz; float vis = 0;
    for (int s = 0; s < NS; s++) {
        float r1 = frac(rnd + s * 0.618034), r2 = frac(rnd * 7.31 + s * 0.414214), r3 = frac(rnd * 3.17 + s * 0.732051);
        float3 j = (float3(r1, r2, r3) * 2 - 1) * Lc[l].w;
        float3 Q = L + j; float3 a0 = proj(P), a1 = proj(Q);
        float len = length(a1.xy - a0.xy); int st = clamp((int)(len / 2), 2, 160); bool ok = true;
        for (int k = 1; k < st && ok; k++) {
            float t = (k + rnd) / st; if (t >= 0.97) break;
            float3 W = lerp(P, Q, t); float3 pr = proj(W);
            float sd = depAt(int2(round(pr.xy))); if (sd <= 0) continue;
            float dd = (zc(sd) - pr.z) / zPerWorld;
            if (dd > 5 + min(4, k * 0.3) && dd < 70) ok = false;
        }
        for (int ci = 0; chars && ci < dim.w && ok; ci++) {
            float3 rd = float3(0.36, 0.36, 0.92) * Cs[ci].w; float3 so = (P - Cs[ci].xyz) / rd, sv = (Q - P) / rd;
            float qa = dot(sv, sv), qb = dot(so, sv), qc = dot(so, so) - 1; if (qc < 0) continue;
            float di = qb * qb - qa * qc; if (di > 0) { float tt = (-qb - sqrt(di)) / qa; if (tt > 0 && tt < 0.97) ok = false; }
        }
        vis += ok ? 1 : 0;
    }
    return vis;
}
float aoBg(int2 p, float3 P, float3 n, float rnd, int NK) {
    float so = 0; for (int k = 0; k < NK; k++) { float an = (k + rnd) * 2.39996, rr = 3 + 21 * (k + 0.5) / NK; float3 Q = wpos(p + int2(round(float2(cos(an), sin(an)) * rr))) - P; float lq = length(Q) + 1e-3;
        so += saturate(dot(n, Q) / lq - 0.2) * saturate(1 - lq / 60); }
    return saturate(so / NK * 2.2);
}
void surf(int2 p, out float3 P, out float3 n, out float zPerWorld) {
    P = wpos(p);
    float3 px1 = wpos(p + int2(1, 0)) - P, px0 = P - wpos(p - int2(1, 0)), py1 = wpos(p + int2(0, 1)) - P, py0 = P - wpos(p - int2(0, 1));
    float3 dx = length(px1) < length(px0) ? px1 : px0, dy = length(py1) < length(py0) ? py1 : py0;
    n = normalize(cross(dy, dx)); float3 toCam = normalize(unproj(p, -0.8) - unproj(p, -1.0)); if (dot(n, toCam) < 0) n = -n;
    zPerWorld = length(proj(P + toCam).z - proj(P).z);
}
float3 mist(int2 p, float2 seed, int NSM, int nlm) {
        float dP = depAt(p); float3 P = dP > 0 ? wpos(p) : unproj(p, zc(prm.y + 0.5 * prm.z)); float3 V = normalize(unproj(p, -0.8) - unproj(p, -1.0));
        float rn = hash(seed); float3 F = 0;
        for (int s = 0; s < NSM; s++) { float3 W = P + V * (s + rn) * 22 * 20 / NSM;
            for (int l = 0; l < nlm; l++) { float3 dv = Lp[l].xyz - W; float D = length(dv); if (D > Lp[l].w) continue;
                float a = pow(1 - pow(D / Lp[l].w, 2), 2) / (1 + pow(D / (Lp[l].w * 0.2), 2));
                if (Ld[l].w > 0) { float cs = -dot(Ld[l].xyz, dv) / D; float k = saturate((cs - Ld[l].w) / (Lx[l].x - Ld[l].w)); a *= k * k * (3 - 2 * k); } else a *= 0.12;
                if (a < 0.002) continue;
                { float3 a0 = proj(W), a1 = proj(Lp[l].xyz); bool ok = true; for (int k = 1; k < 10 && ok; k++) { float t = (k + rn) / 10; float3 pr = proj(lerp(W, Lp[l].xyz, t)); float sd = depAt(int2(round(pr.xy))); if (sd <= 0) continue; float zpw = length(proj(lerp(W, Lp[l].xyz, t) + V).z - pr.z); float dd = (zc(sd) - pr.z) / zpw; if (dd > 6 && dd < 80) ok = false; } if (!ok) continue; }
                F += Lc[l].xyz * a; } }
        return F * 255 * MGLA * 22 / NSM;
}
[numthreads(8, 8, 1)]
void pre(uint3 id : SV_DispatchThreadID) {
    int2 p = int2(id.xy); if (p.x >= dim.x || p.y >= dim.y) return; int i = p.y * dim.x + p.x, N = dim.x * dim.y;
    if (Pq.x == Pq.z + 1) { float3 F = mist(p, float2(p) * 1.3 + 5.0, 40, Pq.z); ST[(Pq.z + 1) * N + i] = F.x; ST[(Pq.z + 2) * N + i] = F.y; ST[(Pq.z + 3) * N + i] = F.z; return; }
    if (depAt(p) <= 0) { ST[Pq.x * N + i] = Pq.x < Pq.z ? 1 : 0; return; }
    float3 P, n; float zw; surf(p, P, n, zw); float rnd = hash(float2(p) + 17.0);
    if (Pq.x < Pq.z) ST[Pq.x * N + i] = bgVis(Pq.x, P, zw, rnd, 32, false) / 32; else ST[Pq.x * N + i] = aoBg(p, P, n, rnd, 24);
}
[numthreads(8, 8, 1)]
void main(uint3 id : SV_DispatchThreadID) {
    if (id.x >= 640 || id.y >= 480) return;
    uint c = Bg[id.xy];
    float3 alb = float3((c >> 11) & 31, (c >> 5) & 63, c & 31) / float3(31, 63, 31) * 255;
    int2 p = int2(id.xy) + scr.xy;
    float d = depAt(p);
    float3 o = alb; float3 Kh = 1;
    if (d > 0 && p.x < dim.x && p.y < dim.y) {
        float3 P = wpos(p);
        float3 px1 = wpos(p + int2(1, 0)) - P, px0 = P - wpos(p - int2(1, 0)), py1 = wpos(p + int2(0, 1)) - P, py0 = P - wpos(p - int2(0, 1));
        float3 dx = length(px1) < length(px0) ? px1 : px0, dy = length(py1) < length(py0) ? py1 : py0;
        float3 n = normalize(cross(dy, dx)); float3 toCam = normalize(unproj(p, -0.8) - unproj(p, -1.0)); if (dot(n, toCam) < 0) n = -n;
        float zs = proj(P).z; float zPerWorld = length(proj(P + toCam).z - zs);
        float3 E = 0; float occl = 0;
        float rnd = hash(float2(id.xy) + prm.w);
        float ocl[MAXL], ill[MAXL], ell[MAXL]; float eTot = 0;
        for (int l0 = 0; l0 < MAXL; l0++) { ocl[l0] = 0; ill[l0] = 0; ell[l0] = 0; }
        for (int l = 0; l < dim.z; l++) {
            float3 L = Lp[l].xyz; float3 dv = L - P; float D = length(dv); if (D > Lp[l].w) continue;
            float f = (dot(n, dv) / D + 0.12) / 1.12; if (f <= 0) continue;
            float a = pow(1 - pow(D / Lp[l].w, 2), 2) / (1 + pow(D / (Lp[l].w * 0.33), 2));
            if (Ld[l].w > 0) { float cs = -dot(Ld[l].xyz, dv) / D; float k = saturate((cs - Ld[l].w) / (Lx[l].x - Ld[l].w)); a *= k * k * (3 - 2 * k); }
            float e = Lc[l].x + Lc[l].y + Lc[l].z; if (a * f * e < 0.004) continue;
            float vis; const int NS = 12;
            if (Pq.y == 1 && dim.w <= 0 && l < Pq.z) vis = ST[l * dim.x * dim.y + p.y * dim.x + p.x] * NS;
            else if (Pq.y == 1 && l >= Pq.z) vis = NS;
            else vis = bgVis(l, P, zPerWorld, rnd, NS, true);
            vis = lerp(NS, vis, Lk[l].x);
            float o0 = occl; float kc = 1 - Oz.w * smoothstep(0.32, 0.92, D / Lp[l].w);
            occl += (1 - vis / NS) * min(1, a * f * e * 16) * CIENT * kc * saturate(1 - abs(P.z - Lx[0].z) / 40);
            if (dim.w < 0) { float sv = 1 - (1 - smVis(l, P, L, D)) * Lk[l].x; occl += (1 - sv) * min(1, a * f * e * CIEN_ZASIEG) * kc * vis / NS; vis *= sv; }
            E += Lc[l].xyz * a * f * vis / NS;
            ocl[l] = occl - o0; occl = o0; ill[l] = e * a * f; ell[l] = e * a * f * vis / NS; eTot += ell[l];
        }
        for (int l1 = 0; l1 < dim.z; l1++) occl += ocl[l1] * ill[l1] / (ill[l1] + (eTot - ell[l1]) + 1e-4);
        float ao = 0; int nc = dim.w < -1 ? -dim.w - 1 : 0;
        for (int ci = 0; ci < nc; ci++) { float2 dxy = P.xy - Cs[ci].xy; float rr = Cs[ci].w; float h = saturate(1 - abs(P.z - Lx[0].z) / 25); ao = max(ao, exp(-dot(dxy, dxy) / (rr * rr * 0.16)) * h); }
        float so = Pq.y == 1 ? ST[Pq.z * dim.x * dim.y + p.y * dim.x + p.x] : aoBg(p, P, n, rnd, 12);
        float dark = 1 - (1 - 0.75 * ao) * (1 - SSAO * so);
        BA[id.y * 640 + id.x] = float4(E, occl); BB[id.y * 640 + id.x] = float4(zs, zPerWorld, dark, 1); return;
    }
    BA[id.y * 640 + id.x] = 0; BB[id.y * 640 + id.x] = 0;
}
[numthreads(8, 8, 1)]
void fin(uint3 id : SV_DispatchThreadID) {
    if (id.x >= 640 || id.y >= 480) return;
    uint c = Bg[id.xy];
    float3 alb = float3((c >> 11) & 31, (c >> 5) & 63, c & 31) / float3(31, 63, 31) * 255;
    int2 p = int2(id.xy) + scr.xy;
    float3 o = alb; float3 Kh = 1;
    float4 b0 = BB[id.y * 640 + id.x];
    if (b0.w > 0) {
        float4 acc = 0; float ws = 0, ad = 0;
        for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) {
            int2 q = clamp(int2(id.xy) + int2(x, y) * ROZM_KROK, int2(0, 0), int2(639, 479)); float4 bq = BB[q.y * 640 + q.x]; if (bq.w <= 0) continue;
            float dz = (bq.x - b0.x) / b0.y; float w = exp(-(x * x + y * y) / ROZM_SIG) * exp(-dz * dz / 4.0);
            acc += BA[q.y * 640 + q.x] * w; ad += bq.z * w; ws += w; }
        float4 a = acc / max(ws, 1e-4); float3 E = a.xyz; float occl = a.w; float dk = ad / max(ws, 1e-4);
        o = alb * OTOCZ * Lx[0].w * (1 - CIEN * saturate(occl)) * (1 - dk) + alb * (Gn[p] * JASN) * E;
        float gs = 0; for (int gy = -2; gy <= 2; gy++) for (int gx = -2; gx <= 2; gx++) gs += Gn[clamp(p + int2(gx, gy), int2(0, 0), dim.xy - 1)]; gs /= 25;
        Kh = OTOCZ * Lx[0].w * (1 - CIEN * saturate(occl)) * (1 - dk) + gs * JASN * E; Kh = Kh < 1.3 ? Kh : 1.3 + 0.7 * (1 - exp(-(Kh - 1.3) / 0.7));
    }
    float3 ob = o;
    float3 Fg = 0;
    if (Pq.y == 1) { int N = dim.x * dim.y, i = clamp(p.y, 0, dim.y - 1) * dim.x + clamp(p.x, 0, dim.x - 1); Fg = float3(ST[(Pq.z + 1) * N + i], ST[(Pq.z + 2) * N + i], ST[(Pq.z + 3) * N + i]); }
    else Fg = mist(p, float2(id.xy) * 1.3 + prm.w, 20, dim.z);
    for (int l = 0; l < dim.z; l++) if (Lx[l].y > 0) {
        float3 a = proj(Lp[l].xyz); float2 dp = float2(p) - a.xy; float r2 = dot(dp, dp), g = Lx[l].y;
        float3 col = Lc[l].xyz / max(max(Lc[l].x, Lc[l].y), Lc[l].z);
        o += col * 255 * exp(-r2 / (g * g)) + col * 150 * exp(-r2 / (g * g * 36)) * 0.15;
    }
    o = o < 170 ? o : 170 + 85 * (1 - exp(-(o - 170) / 85)); ob = ob < 170 ? ob : 170 + 85 * (1 - exp(-(ob - 170) / 85));
    o += Fg;
    float3 K = Kh; uint3 kq = (uint3)round(saturate(K * 0.5) * 255); float3 G = max(o - ob, 0); uint3 gq = (uint3)round(saturate(G / 255) * 255);
    float dz = (hash(float2(id.yx) * 1.7) - 0.5);
    uint3 q = (uint3)clamp(o / 255 * float3(31, 63, 31) + dz, 0, float3(31, 63, 31));
    // The RGB565 result truncates after dithering, half a step darker on average; w carries the same mean without the dither.
    uint3 lq = (uint3)round(clamp(o - 127.5 / float3(31, 63, 31), 0, 255) * (1023.0 / 255));
    // Upper half of x: 5 more bits of K per channel, gdev.hlsl divides by it.
    uint3 kx = (uint3)clamp(round((saturate(K * 0.5) * 255 - float3(kq)) * 32) + 16, 0, 31);
    Out[id.xy] = uint4((q.x << 11) | (q.y << 5) | q.z | (kx.x << 26) | (kx.y << 21) | (kx.z << 16), (kq.x << 16) | (kq.y << 8) | kq.z, (gq.x << 16) | (gq.y << 8) | gq.z, (lq.x << 20) | (lq.y << 10) | lq.z);
}
