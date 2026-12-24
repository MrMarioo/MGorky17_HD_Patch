// Swiatlo i cienie na tle planszy, liczone na karcie: promienie po mapie glebi tla (jedna warstwa, bez sprzetowego RT).
// Wejscie: obraz tla z gry (RGB565, okno 640x480 przy przewinieciu scroll), glebia i wzmocnienie planszy, swiatla w swiecie gry.
#define MAXL 32
#define CIENT 1.0   // sila cienia przedmiotow tla na oryginalnym tle
#define SSAO 0.55   // sila AO tla (kąty, styk przedmiotow z ziemia)
#define MGLA 0.0005   // gestosc mgly w snopach swiatla
#define JASN 1.45   // sila lamp na tle (bylo 4): gra ma byc mroczna
#define OTOCZ 0.55   // jasnosc tla bez lamp (bylo 0.94)
#define CIEN 1.0   // sila cienia postaci na oryginalnym tle (0..1)
#define OSTR_PEN 0.3   // szerokosc polcienia postaci (bylo 1.5)
#define OSTR_MAX 3     // najwiekszy polcien w tekselach mapy (bylo 10)
#define GRUB 4.0      // grubosc cienia postaci: wiecej = szerszy i pelniejszy (bylo 1.6)
#define ROZM_KROK 1
#define ROZM_SIG 2.5   // szerokosc rozmycia cienia na ekranie (bylo 8)
#define CIEN_ZASIEG 40 // cien postaci pelny takze dalej od lampy (bylo 16)    // krok rozmycia cienia na ekranie w pikselach (bylo 2)
cbuffer C : register(b0) {
    float4 m0, m1, m2;      // macierz kamery (wiersze), w .w: T
    float4 i0, i1, i2;      // odwrotnosc macierzy
    float4 prm;             // S, za, zb, czas
    int4   scr;             // przewiniecie teraz (x,y), przewiniecie przy pomiarze kamery (x,y)
    int4   dim;             // szer, wys tla, liczba swiatel, szum
    float4 Lp[MAXL], Lc[MAXL], Ld[MAXL];   // pos+zasieg | kolor*moc + promien | kierunek + cos0 ; Lc.w=promien
    float4 Lx[MAXL];                       // cos1, blask, - ; Lx[0].z = poziom ziemi planszy
    float4 Cs[16];                         // postacie: srodek bryly (swiat) + promien; liczba w dim.w
    float4 Lk[MAXL];                       // .x: sila cieni od tej lampy (1 = pelne, 0 = bez cieni)
    int4   Pq;
    float4 Oz;                             // x: 1 = rzut rownolegly (piksel tla wprost), y,z: z Direct3D gry -> zc                             // x: co liczy "pre" (lampa 0..nl-1, nl = AO), y: 1 = stale czesci z pamieci ST, z: liczba lamp planszy (nl)
};
Texture2D<uint>  Bg  : register(t0);    // 640x480 RGB565
Texture2D<float> Dep : register(t1);    // glebia tla (wygladzone zbf), 0 = brak
Texture2D<float> Gn  : register(t2);    // wzmocnienie
Texture2DArray<float> Sm : register(t3);   // mapy cieni postaci: lampa*6 + sciana, odleglosc od lampy (0 = pusto)
RWTexture2D<uint4> Out : register(u0);
RWStructuredBuffer<float4> BA : register(u1);   // przebieg 1 -> 2: swiatlo lamp E (rgb), cien occl (a)
RWStructuredBuffer<float> ST : register(u3);   // stale czesci planszy, liczone raz (pre): widocznosc lampy l (0..1) w ST[l*N + piksel planszy], AO tla w ST[nl*N + piksel]
RWStructuredBuffer<float4> BB : register(u2);   // zc, zc na jednostke swiata, plama pod postaciami, 1 = piksel z glebia   // x: RGB565 dla gry, y: mnoznik swiatla K/2 (0xRRGGBB), z: dodatek (blask, 0xRRGGBB) - dla tla w wysokiej rozdzielczosci
static const float3 FF[6] = { float3(1,0,0), float3(-1,0,0), float3(0,1,0), float3(0,-1,0), float3(0,0,1), float3(0,0,-1) };
static const float3 FR[6] = { float3(0,1,0), float3(0,-1,0), float3(-1,0,0), float3(1,0,0), float3(1,0,0), float3(-1,0,0) };
static const float3 FU[6] = { float3(0,0,1), float3(0,0,1), float3(0,0,1), float3(0,0,1), float3(0,1,0), float3(0,1,0) };
float smVis(int l, float3 P, float3 L, float D) {   // 1 = lampa widzi punkt, 0 = zaslania postac
    float3 d = P - L; int f = 0; float best = -1e9; for (int k = 0; k < 6; k++) { float t = dot(d, FF[k]); if (t > best) { best = t; f = k; } }
    float2 uv = float2(dot(d, FR[f]), dot(d, FU[f])) / best; float2 px = float2(uv.x * 0.5 + 0.5, 0.5 - uv.y * 0.5) * 512;
    float bias = 1.5 + D * 0.004;
    // miekki cien jak w PZ (PCSS): szukanie zaslaniajacych, polcien rosnie z odlegloscia od postaci
    { bool hit = false; int nc = dim.w < -1 ? -dim.w - 1 : 0;   // szybko: czy odcinek punkt-lampa przechodzi przez bryle ktorejs postaci (wiekszosc tla: nie)
      for (int ci = 0; ci < nc && !hit; ci++) { float3 v = L - P, w = Cs[ci].xyz - P; float t = saturate(dot(w, v) / dot(v, v)); float r = Cs[ci].w * 1.25 + 8; float3 q = w - v * t; if (dot(q, q) < r * r) hit = true; }
      if (!hit) return 1; }
    float sum = 0, cnt = 0;
    for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) { float s = Sm.Load(int4(clamp(int2(px + float2(x, y) * 2), 0, 511), l * 6 + f, 0)); if (s > 0 && s < D - bias) { sum += s; cnt += 1; } }
    if (cnt == 0) return 1;
    float dB = sum / cnt, pen = (D - dB) / max(dB, 1) * Lc[l].w * OSTR_PEN;   // szerokosc polcienia w swiecie
    float rad = clamp(pen * 256 / D, 1.0, OSTR_MAX);                          // w tekselach mapy (teksel = 2D/512)
    float o = 0;
    [unroll] for (int i = 0; i < 32; i++) { float an = i * 2.39996, rr = rad * sqrt((i + 0.5) / 32); float s = Sm.Load(int4(clamp(int2(px + float2(cos(an), sin(an)) * rr), 0, 511), l * 6 + f, 0)); o += (s > 0 && s < D - bias) ? 1 : 0; }
    return 1 - saturate(o / 32 * GRUB);
}

float3 unproj(float2 uv, float zc) {     // uv = piksel tla
    float2 s = uv - scr.zw; float X = Oz.x > 0 ? s.x : -(s.x / 320 - 1) * zc, Y = Oz.x > 0 ? s.y : -(1 - s.y / 240) * zc;
    float3 q = float3(X - m0.w, Y - m1.w, zc - m2.w);
    float3 a = float3(dot(i0.xyz, q), dot(i1.xyz, q), dot(i2.xyz, q));
    return float3(a.x, a.z, a.y) / prm.x;
}
float3 proj(float3 w) {                 // -> uv tla, zc
    float3 a = float3(w.x, w.z, w.y) * prm.x;
    float X = dot(m0.xyz, a) + m0.w, Y = dot(m1.xyz, a) + m1.w, Z = dot(m2.xyz, a) + m2.w;
    if (Oz.x > 0) return float3(X + scr.z, Y + scr.w, Z);
    return float3((-X / Z + 1) * 320 + scr.z, (Y / Z + 1) * 240 + scr.w, Z);
}
float zc(float d) { return (d - prm.y) / prm.z; }
float depAt(int2 p) { p = clamp(p, int2(0, 0), dim.xy - 1); return Dep[p]; }
float3 wpos(int2 p) { return unproj(p, zc(depAt(p))); }
float hash(float2 p) { return frac(sin(dot(p, float2(12.9898, 78.233))) * 43758.5453); }
static const float WZ = 1.0 / 7.4;      // ile zc na jednostke swiata wzdluz widoku (przeliczane w main)

float bgVis(int l, float3 P, float zPerWorld, float rnd, int NS, bool chars) {   // cienie tla: promienie do kilku punktow kuli swiatla, kroki po mapie glebi; zwraca ile z NS widzi lampe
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
            float dd = (zc(sd) - pr.z) / zPerWorld;            // o ile scena jest blizej kamery niz promien (swiat)
            if (dd > 5 + min(4, k * 0.3) && dd < 70) ok = false;
        }
        for (int ci = 0; chars && ci < dim.w && ok; ci++) {   // cien postaci: elipsoida wokol bryly modelu
            float3 rd = float3(0.36, 0.36, 0.92) * Cs[ci].w; float3 so = (P - Cs[ci].xyz) / rd, sv = (Q - P) / rd;
            float qa = dot(sv, sv), qb = dot(so, sv), qc = dot(so, so) - 1; if (qc < 0) continue;
            float di = qb * qb - qa * qc; if (di > 0) { float tt = (-qb - sqrt(di)) / qa; if (tt > 0 && tt < 0.97) ok = false; }
        }
        vis += ok ? 1 : 0;
    }
    return vis;
}
float aoBg(int2 p, float3 P, float3 n, float rnd, int NK) {   // AO tla: ile sasiednich punktow sceny wystaje nad powierzchnie
    float so = 0; for (int k = 0; k < NK; k++) { float an = (k + rnd) * 2.39996, rr = 3 + 21 * (k + 0.5) / NK; float3 Q = wpos(p + int2(round(float2(cos(an), sin(an)) * rr))) - P; float lq = length(Q) + 1e-3;
        so += saturate(dot(n, Q) / lq - 0.2) * saturate(1 - lq / 60); }
    return saturate(so / NK * 2.2);
}
void surf(int2 p, out float3 P, out float3 n, out float zPerWorld) {   // punkt planszy, normalna, zc na jednostke swiata
    P = wpos(p);
    float3 px1 = wpos(p + int2(1, 0)) - P, px0 = P - wpos(p - int2(1, 0)), py1 = wpos(p + int2(0, 1)) - P, py0 = P - wpos(p - int2(0, 1));
    float3 dx = length(px1) < length(px0) ? px1 : px0, dy = length(py1) < length(py0) ? py1 : py0;
    n = normalize(cross(dy, dx)); float3 toCam = normalize(unproj(p, -0.8) - unproj(p, -1.0)); if (dot(n, toCam) < 0) n = -n;
    zPerWorld = length(proj(P + toCam).z - proj(P).z);
}
float3 mist(int2 p, float2 seed, int NSM, int nlm) {   // mgla w snopach swiatla (jak FogPass w PZ): odcinek promienia kamery przed punktem sceny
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
// stale czesci planszy, raz po wczytaniu (Pq.x: lampa albo nl = AO), w pikselach planszy, wiecej probek niz co klatke
[numthreads(8, 8, 1)]
void pre(uint3 id : SV_DispatchThreadID) {
    int2 p = int2(id.xy); if (p.x >= dim.x || p.y >= dim.y) return; int i = p.y * dim.x + p.x, N = dim.x * dim.y;
    if (Pq.x == Pq.z + 1) { float3 F = mist(p, float2(p) * 1.3 + 5.0, 40, Pq.z); ST[(Pq.z + 1) * N + i] = F.x; ST[(Pq.z + 2) * N + i] = F.y; ST[(Pq.z + 3) * N + i] = F.z; return; }   // mgla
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
    float3 o = alb; float3 Kh = 1;   // Kh: mnoznik swiatla dla tla HD (bez szumu starego tla)
    if (d > 0 && p.x < dim.x && p.y < dim.y) {
        float3 P = wpos(p);
        // normalna: mniejsza roznica z obu stron (krawedzie obiektow nie mieszaja sie)
        float3 px1 = wpos(p + int2(1, 0)) - P, px0 = P - wpos(p - int2(1, 0)), py1 = wpos(p + int2(0, 1)) - P, py0 = P - wpos(p - int2(0, 1));
        float3 dx = length(px1) < length(px0) ? px1 : px0, dy = length(py1) < length(py0) ? py1 : py0;
        float3 n = normalize(cross(dy, dx)); float3 toCam = normalize(unproj(p, -0.8) - unproj(p, -1.0)); if (dot(n, toCam) < 0) n = -n;
        float zs = proj(P).z; float zPerWorld = length(proj(P + toCam).z - zs);   // zc na jednostke swiata
        float3 E = 0; float occl = 0;   // occl: ile swiatla zabieraja cienie postaci (przyciemnia tez oryginalne tlo)
        float rnd = hash(float2(id.xy) + prm.w);
        float ocl[MAXL], ill[MAXL], ell[MAXL]; float eTot = 0;   // cien, swiatlo bez cienia i z cieniem kazdej lampy: cien przykryty innym swiatlem slabnie
        for (int l0 = 0; l0 < MAXL; l0++) { ocl[l0] = 0; ill[l0] = 0; ell[l0] = 0; }
        for (int l = 0; l < dim.z; l++) {
            float3 L = Lp[l].xyz; float3 dv = L - P; float D = length(dv); if (D > Lp[l].w) continue;
            float f = (dot(n, dv) / D + 0.12) / 1.12; if (f <= 0) continue;
            float a = pow(1 - pow(D / Lp[l].w, 2), 2) / (1 + pow(D / (Lp[l].w * 0.33), 2));
            if (Ld[l].w > 0) { float cs = -dot(Ld[l].xyz, dv) / D; float k = saturate((cs - Ld[l].w) / (Lx[l].x - Ld[l].w)); a *= k * k * (3 - 2 * k); }
            float e = Lc[l].x + Lc[l].y + Lc[l].z; if (a * f * e < 0.004) continue;
            // cien: promienie do kilku punktow kuli swiatla, kroki po mapie glebi
            float vis; const int NS = 12;
            if (Pq.y == 1 && dim.w <= 0 && l < Pq.z) vis = ST[l * dim.x * dim.y + p.y * dim.x + p.x] * NS;   // stale cienie tla z pamieci
            else if (Pq.y == 1 && l >= Pq.z) vis = NS;                                                   // blysk: bez cieni tla (szybko)
            else vis = bgVis(l, P, zPerWorld, rnd, NS, true);
            vis = lerp(NS, vis, Lk[l].x);   // slabsze cienie od tej lampy
            float o0 = occl; float kc = 1 - Oz.w * smoothstep(0.32, 0.92, D / Lp[l].w);   // Oz.w > 0: cien tym mocniejszy, im blizej lampy
            occl += (1 - vis / NS) * min(1, a * f * e * 16) * CIENT * kc * saturate(1 - abs(P.z - Lx[0].z) / 40);   // tylko na ziemi: sciany i mur cieniowaly same siebie (kwadratowe laty)   // cien przedmiotow z tla (np. wrak) przyciemnia tez oryginalne tlo
            if (dim.w < 0) { float sv = 1 - (1 - smVis(l, P, L, D)) * Lk[l].x; occl += (1 - sv) * min(1, a * f * e * CIEN_ZASIEG) * kc * vis / NS; vis *= sv; }   // postacie z prawdziwych trojkatow
            E += Lc[l].xyz * a * f * vis / NS;
            ocl[l] = occl - o0; occl = o0; ill[l] = e * a * f; ell[l] = e * a * f * vis / NS; eTot += ell[l];
        }
        for (int l1 = 0; l1 < dim.z; l1++) occl += ocl[l1] * ill[l1] / (ill[l1] + (eTot - ell[l1]) + 1e-4);
        float ao = 0; int nc = dim.w < -1 ? -dim.w - 1 : 0;   // plama kontaktowa pod postaciami (jak AO w PZ)
        for (int ci = 0; ci < nc; ci++) { float2 dxy = P.xy - Cs[ci].xy; float rr = Cs[ci].w; float h = saturate(1 - abs(P.z - Lx[0].z) / 25); ao = max(ao, exp(-dot(dxy, dxy) / (rr * rr * 0.16)) * h); }
        float so = Pq.y == 1 ? ST[Pq.z * dim.x * dim.y + p.y * dim.x + p.x] : aoBg(p, P, n, rnd, 12);   // AO tla jak w PZ
        float dark = 1 - (1 - 0.75 * ao) * (1 - SSAO * so);
        BA[id.y * 640 + id.x] = float4(E, occl); BB[id.y * 640 + id.x] = float4(zs, zPerWorld, dark, 1); return;
    }
    BA[id.y * 640 + id.x] = 0; BB[id.y * 640 + id.x] = 0;
}
// przebieg 2 (jak visibilityBlur w PZ): cien i swiatlo rozmyte tylko miedzy pikselami o podobnej glebi -> gladkie granice cienia, ostre krawedzie przedmiotow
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
    float3 ob = o;   // bez blasku
    float3 Fg = 0;
    if (Pq.y == 1) { int N = dim.x * dim.y, i = clamp(p.y, 0, dim.y - 1) * dim.x + clamp(p.x, 0, dim.x - 1); Fg = float3(ST[(Pq.z + 1) * N + i], ST[(Pq.z + 2) * N + i], ST[(Pq.z + 3) * N + i]); }   // stala mgla z pamieci
    else Fg = mist(p, float2(id.xy) * 1.3 + prm.w, 20, dim.z);
    // blask zarowek (na ekranie)
    for (int l = 0; l < dim.z; l++) if (Lx[l].y > 0) {
        float3 a = proj(Lp[l].xyz); float2 dp = float2(p) - a.xy; float r2 = dot(dp, dp), g = Lx[l].y;
        float3 col = Lc[l].xyz / max(max(Lc[l].x, Lc[l].y), Lc[l].z);
        o += col * 255 * exp(-r2 / (g * g)) + col * 150 * exp(-r2 / (g * g * 36)) * 0.15;
    }
    o = o < 170 ? o : 170 + 85 * (1 - exp(-(o - 170) / 85)); ob = ob < 170 ? ob : 170 + 85 * (1 - exp(-(ob - 170) / 85));
    o += Fg;   // mgla po ograniczeniu jasnosci: gladka, bez faktury ziemi
    float3 K = Kh; uint3 kq = (uint3)round(saturate(K * 0.5) * 255); float3 G = max(o - ob, 0); uint3 gq = (uint3)round(saturate(G / 255) * 255);
    float dz = (hash(float2(id.yx) * 1.7) - 0.5);           // rozproszenie przed zapisem do 16 bitow (bez pasow)
    uint3 q = (uint3)clamp(o / 255 * float3(31, 63, 31) + dz, 0, float3(31, 63, 31));
    Out[id.xy] = uint4((q.x << 11) | (q.y << 5) | q.z, (kq.x << 16) | (kq.y << 8) | kq.z, (gq.x << 16) | (gq.y << 8) | gq.z, 0);
}
