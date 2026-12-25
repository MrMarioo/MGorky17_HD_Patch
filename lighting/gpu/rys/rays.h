// Ray traced shadows on the full meshes as ground truth for the shadow maps.
#pragma once

typedef struct {
    float lo[3], hi[3];
    int a, n;
} Bv;  // n > 0: triangles a..a+n, else children a, a + 1

static float* tri;
static int ntri, *ord, nbv;
static Bv* bv;
static int cax;

static int cmp_c(const void* a, const void* b) {
    const float *p = tri + *(const int*)a * 9, *q = tri + *(const int*)b * 9;
    float x = p[cax] + p[3 + cax] + p[6 + cax], y = q[cax] + q[3 + cax] + q[6 + cax];
    return x < y ? -1 : x > y;
}

static void bv_make(int i, int a, int n) {
    Bv* b = &bv[i];
    for (int k = 0; k < 3; k++) {
        b->lo[k] = 1e30f;
        b->hi[k] = -1e30f;
    }
    for (int t = a; t < a + n; t++)
        for (int v = 0; v < 9; v++) {
            float x = tri[ord[t] * 9 + v];
            int k = v % 3;
            b->lo[k] = min(b->lo[k], x);
            b->hi[k] = max(b->hi[k], x);
        }
    if (n <= 4) {
        b->a = a;
        b->n = n;
        return;
    }
    cax = 0;
    for (int k = 1; k < 3; k++)
        if (b->hi[k] - b->lo[k] > b->hi[cax] - b->lo[cax])
            cax = k;
    qsort(ord + a, n, 4, cmp_c);
    int c = nbv;
    nbv += 2;
    b->a = c;
    b->n = 0;
    bv_make(c, a, n / 2);
    bv_make(c + 1, a + n / 2, n - n / 2);
}

static int hit(const float* o, const float* d, float tmax) {
    int st[64], s = 0;
    st[s++] = 0;
    float inv[3];
    for (int k = 0; k < 3; k++)
        inv[k] = 1 / (fabsf(d[k]) > 1e-9f ? d[k] : 1e-9f);
    while (s) {
        const Bv* b = &bv[st[--s]];
        float t0 = 0, t1 = tmax;
        for (int k = 0; k < 3; k++) {
            float x = (b->lo[k] - o[k]) * inv[k], y = (b->hi[k] - o[k]) * inv[k];
            if (x > y) {
                float z = x;
                x = y;
                y = z;
            }
            if (x > t0)
                t0 = x;
            if (y < t1)
                t1 = y;
        }
        if (t0 > t1)
            continue;
        if (!b->n) {
            st[s++] = b->a;
            st[s++] = b->a + 1;
            continue;
        }
        for (int i = b->a; i < b->a + b->n; i++) {
            const float* p = tri + ord[i] * 9;
            float e[3], f[3], h[3], q[3], r[3];
            for (int k = 0; k < 3; k++) {
                e[k] = p[3 + k] - p[k];
                f[k] = p[6 + k] - p[k];
                r[k] = o[k] - p[k];
            }
            h[0] = d[1] * f[2] - d[2] * f[1];
            h[1] = d[2] * f[0] - d[0] * f[2];
            h[2] = d[0] * f[1] - d[1] * f[0];
            float a = e[0] * h[0] + e[1] * h[1] + e[2] * h[2];
            if (fabsf(a) < 1e-12f)
                continue;
            a = 1 / a;
            float u = a * (r[0] * h[0] + r[1] * h[1] + r[2] * h[2]);
            if (u < 0 || u > 1)
                continue;
            q[0] = r[1] * e[2] - r[2] * e[1];
            q[1] = r[2] * e[0] - r[0] * e[2];
            q[2] = r[0] * e[1] - r[1] * e[0];
            float v = a * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]);
            if (v < 0 || u + v > 1)
                continue;
            float t = a * (f[0] * q[0] + f[1] * q[1] + f[2] * q[2]);
            if (t > 0 && t < tmax)
                return 1;
        }
    }
    return 0;
}

static BYTE* readback(ID3D11Resource* r, int* pitch) {
    ID3D11DeviceContext* x = rt.ctx;
    D3D11_RESOURCE_DIMENSION di;
    ID3D11Resource_GetType(r, &di);
    ID3D11Resource* s;
    D3D11_MAPPED_SUBRESOURCE m;
    int n;
    if (di == D3D11_RESOURCE_DIMENSION_BUFFER) {
        D3D11_BUFFER_DESC d;
        ID3D11Buffer_GetDesc((ID3D11Buffer*)r, &d);
        d.Usage = D3D11_USAGE_STAGING;
        d.BindFlags = d.MiscFlags = 0;
        d.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
        CK(ID3D11Device_CreateBuffer(rt.dev, &d, NULL, (ID3D11Buffer**)&s));
        n = d.ByteWidth;
    } else {
        D3D11_TEXTURE2D_DESC d;
        ID3D11Texture2D_GetDesc((ID3D11Texture2D*)r, &d);
        d.Usage = D3D11_USAGE_STAGING;
        d.BindFlags = d.MiscFlags = 0;
        d.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
        CK(ID3D11Device_CreateTexture2D(rt.dev, &d, NULL, (ID3D11Texture2D**)&s));
        n = d.Height;
    }
    ID3D11DeviceContext_CopyResource(x, s, r);
    CK(ID3D11DeviceContext_Map(x, s, 0, D3D11_MAP_READ, 0, &m));
    if (di != D3D11_RESOURCE_DIMENSION_BUFFER) {
        n *= m.RowPitch;
        if (pitch)
            *pitch = m.RowPitch;
    }
    BYTE* p = malloc(n);
    memcpy(p, m.pData, n);
    ID3D11DeviceContext_Unmap(x, s, 0);
    ID3D11Resource_Release(s);
    return p;
}

static BYTE* readview(ID3D11ShaderResourceView* v, int* pitch) {
    ID3D11Resource* r;
    ID3D11ShaderResourceView_GetResource(v, &r);
    BYTE* p = readback(r, pitch);
    ID3D11Resource_Release(r);
    return p;
}

// Visibility of one light over the whole light buffer, computed by the shaders of stage B (m = 2) and of this module (m = 3).
static float* gpu_vis(int m, int l) {
    static ID3D11PixelShader* ps[2];
    static ID3D11Buffer* cb;
    ID3D11Device* d = rt.dev;
    ID3D11DeviceContext* x = rt.ctx;
    if (!cb) {
        D3D11_BUFFER_DESC q = {16, D3D11_USAGE_DEFAULT, D3D11_BIND_CONSTANT_BUFFER};
        CK(ID3D11Device_CreateBuffer(d, &q, NULL, &cb));
        for (int i = 0; i < 2; i++) {
            ID3DBlob *b = NULL, *e = NULL;
            if (FAILED(D3DCompileFromFile(i ? L"test_vis3.hlsl" : L"test_vis2.hlsl", NULL,
                    D3D_COMPILE_STANDARD_FILE_INCLUDE, "psDbg", "ps_5_0", 0, 0, &b, &e))) {
                puts(e ? (char*)ID3D10Blob_GetBufferPointer(e) : "brak shadera");
                exit(4);
            }
            CK(ID3D11Device_CreatePixelShader(
                d, ID3D10Blob_GetBufferPointer(b), ID3D10Blob_GetBufferSize(b), NULL, &ps[i]));
        }
    }
    ID3D11ShaderResourceView* s;
    ID3D11RenderTargetView* r;
    ry.dev = d;
    CK(ry_tex(W3, H3, 1, DXGI_FORMAT_R32_FLOAT, &s, &r));
    int li[4] = {l};
    ID3D11DeviceContext_UpdateSubresource(x, (ID3D11Resource*)cb, 0, NULL, li, 0, 0);
    D3D11_VIEWPORT v = {0, 0, (float)W3, (float)H3, 0, 1};
    ID3D11DeviceContext_ClearState(x);
    float two[4] = {2, 2, 2, 2};
    ID3D11DeviceContext_ClearRenderTargetView(x, r, two);
    ID3D11DeviceContext_OMSetRenderTargets(x, 1, &r, NULL);
    ID3D11DeviceContext_RSSetViewports(x, 1, &v);
    ID3D11DeviceContext_IASetPrimitiveTopology(x, D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
    ID3D11DeviceContext_VSSetShader(x, ry.vsFull, NULL, 0);
    ID3D11DeviceContext_PSSetShader(x, ps[m - 2], NULL, 0);
    ID3D11DeviceContext_PSSetConstantBuffers(x, 2, 1, &cb);
    ID3D11DeviceContext_PSSetConstantBuffers(x, 0, 1, m == 2 ? &pm.cb : &ry.cb);
    if (m == 2) {
        ID3D11ShaderResourceView* q[6] = {pm.sdep, pm.ssm, pm.sgn, pm.sgz};
        ID3D11DeviceContext_PSSetShaderResources(x, 0, 4, q);
    } else {
        ID3D11ShaderResourceView* q[11] = {
            NULL, NULL, ry.sdep, ry.sgn, ry.sgz, NULL, NULL, NULL, ry.sbt, ry.sbl, ry.satlas};
        ID3D11DeviceContext_PSSetShaderResources(x, 0, 11, q);
        ID3D11DeviceContext_PSSetSamplers(x, 1, 1, &ry.scmp);
    }
    ID3D11DeviceContext_Draw(x, 3, 0);
    ID3D11DeviceContext_ClearState(x);
    int p;
    BYTE* b = readview(s, &p);
    float* o = malloc(W3 * H3 * 4);
    for (int y = 0; y < H3; y++)
        memcpy(o + y * W3, b + y * p, W3 * 4);
    free(b);
    SK_REL(s);
    SK_REL(r);
    return o;
}

static void bmp_vis(const char* name, const float* v, int x0, int y0, int w, int h) {
    BYTE* o = malloc(w * h * 4);
    for (int y = 0; y < h; y++)
        for (int x = 0; x < w; x++) {
            float q = v[(y + y0) * W3 + x + x0];
            BYTE* p = o + (y * w + x) * 4;
            p[3] = 255;
            if (q > 1.5f) {
                p[0] = 90;
                p[1] = 60;
                p[2] = 40;
            } else
                p[0] = p[1] = p[2] = (BYTE)(q * 255);
        }
    png(name, o, w, h);
    free(o);
}

static int w_stozku(int l, const float* d, float D) {
    if (l >= ry.lv.nl)
        return 1;
    const RyLamp* A = &ry.lv.L[l];
    if (!(A->d[0] || A->d[1] || A->d[2]) || A->c0 <= 0)
        return 1;
    return -(A->d[0] * d[0] + A->d[1] * d[1] + A->d[2] * d[2]) / D > A->c0;
}

static void prawda(const char* pre, int a, const BYTE* p1, const BYTE* p3) {
    int a_ = a;
    BYTE* so = readback((ID3D11Resource*)sk.out, NULL);
    ntri = 0;
    for (int i = 0; i < ry.nd_; i++)
        ntri += ry.job[i].m->nf;
    tri = malloc(ntri * 36);
    ord = malloc(ntri * 4);
    bv = malloc((ntri * 2 + 2) * sizeof *bv);
    int n = 0;
    for (int i = 0; i < ry.nd_; i++) {
        const SkJob* j = &ry.job[i];
        BYTE* ib = readback((ID3D11Resource*)j->m->sib, NULL);
        for (int k = 0; k < j->m->nf * 3; k++) {
            const float* p = (float*)(so + j->out + ((WORD*)ib)[k] * SK_STRIDE);
            for (int r = 0; r < 3; r++)
                tri[n * 9 + k * 3 + r] =
                    ry.d[i].w[r][0] * p[0] + ry.d[i].w[r][1] * p[1] + ry.d[i].w[r][2] * p[2] + ry.d[i].w[r][3];
        }
        n += j->m->nf;
        free(ib);
    }
    for (int i = 0; i < ntri; i++)
        ord[i] = i;
    nbv = 1;
    bv_make(0, 0, ntri);
    // Compare with the game's vertices: every captured point has to lie on a skinned one.
    static RyCB c;
    ry_consts(&c, view());
    int pz, pn;
    BYTE *z = readview(ry.sgz, &pz), *g = readview(ry.sgn, &pn);
    int x0 = W3, y0 = H3, x1 = 0, y1 = 0;
    float *Pp = malloc(W3 * H3 * 12), *Nn = malloc(W3 * H3 * 12);
    BYTE* on = calloc(W3, H3);
    int cnt = 0;
    for (int y = 0; y < H3; y++)
        for (int x = 0; x < W3; x++) {
            float d = *(float*)(z + y * pz + x * 4);
            if (d > 1.5f)
                continue;
            DWORD q = *(DWORD*)(g + y * pn + x * 4);
            float *N = Nn + (y * W3 + x) * 3, *P = Pp + (y * W3 + x) * 3, w = c.md[0] > 0 ? d : 1,
                  gv[4] = {((x + .5f - c.go[0]) / c.gs[2] - c.sc[0]) * c.sc[2] * w,
                      ((y + .5f - c.go[1]) / c.gs[2] - c.sc[1]) * c.sc[3] * w, d * c.md[1], 1};
            N[0] = (q & 1023) / 511.5f - 1;
            N[1] = (q >> 10 & 1023) / 511.5f - 1;
            N[2] = (q >> 20 & 1023) / 511.5f - 1;
            float l = ry_len(N);
            for (int k = 0; k < 3; k++)
                N[k] /= l;
            const float* u[3] = {c.u0, c.u1, c.u2};
            for (int k = 0; k < 3; k++)
                P[k] = u[k][0] * gv[0] + u[k][1] * gv[1] + u[k][2] * gv[2] + u[k][3];
            int in = 1;
            for (int k = 0; k < 3; k++)
                if (P[k] < ry.g[a].lo[k] - 1 || P[k] > ry.g[a].hi[k] + 1)
                    in = 0;
            if (!in)
                continue;
            on[y * W3 + x] = 1;
            cnt++;
            x0 = min(x0, x);
            x1 = max(x1, x);
            y0 = min(y0, y);
            y1 = max(y1, y);
        }
    printf("postac %d: %d pikseli, wycinek %d %d %d %d\n", a, cnt, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    if (!cnt)
        return;
    {
        double lit = 0, dark = 0;
        int nl = 0, ns = 0;
        for (int i = 0; i < W3 * H3; i++)
            if (on[i]) {
                float A = (p1[i * 4] + p1[i * 4 + 1] + p1[i * 4 + 2]) / 3.f,
                      B = (p3[i * 4] + p3[i * 4 + 1] + p3[i * 4 + 2]) / 3.f;
                if (B > .75f * A) {
                    lit += B;
                    nl++;
                } else if (B < .5f * A) {
                    dark += A - B;
                    ns++;
                }
            }
        printf("obraz: jasne %.2f (%.0f%%) zgaszone %.2f (%.0f%%)\n", lit / cnt, 100. * nl / cnt, dark / cnt,
            100. * ns / cnt);
    }
    {
        double a = 0, b = 0;
        for (int i = 0; i < W3 * H3; i++)
            if (on[i])
                for (int k = 0; k < 3; k++) {
                    a += p1[i * 4 + k];
                    b += p3[i * 4 + k];
                }
        printf("jasnosc postaci %d: teraz %.2f, nowe %.2f, stosunek %.3f\n", a_, a / cnt / 3, b / cnt / 3, b / a);
    }
    if (getenv("SZYBKO"))
        return;
    for (int l = 0; l < ry.lv.nl + ry.nd; l++) {
        const float* L = l < ry.lv.nl ? ry.lv.L[l].p : ry.D[l - ry.lv.nl].p;
        float R = l < ry.lv.nl ? ry.lv.L[l].r : ry.D[l - ry.lv.nl].r,
              S = (l < ry.lv.nl ? ry.lv.L[l].src : ry.D[l - ry.lv.nl].src) * ry.srck;
        if (l >= ry.lv.nl && (ry.D[l - ry.lv.nl].plain || R <= 1))
            continue;
        float *v2 = gpu_vis(2, l), *v3 = gpu_vis(3, l), *vt = malloc(W3 * H3 * 4);
        for (int i = 0; i < W3 * H3; i++)
            vt[i] = 2;
        double e2 = 0, e3 = 0;
        double wl = 0, wd = 0;
        int m = 0, b2 = 0, b3 = 0, dark = 0, w3 = 0;
        for (int y = y0; y <= y1; y++)
            for (int x = x0; x <= x1; x++) {
                int i = y * W3 + x;
                if (!on[i]) {
                    v2[i] = v3[i] = 2;
                    continue;
                }
                if ((x ^ y) & 1) {
                    continue;
                }
                float *P = Pp + i * 3, *N = Nn + i * 3, d[3], o[3];
                for (int k = 0; k < 3; k++)
                    d[k] = L[k] - P[k];
                float D = ry_len(d), nl = (d[0] * N[0] + d[1] * N[1] + d[2] * N[2]) / D;
                if (D > R || !w_stozku(l, d, D))
                    continue;
                if (nl <= .02f) {
                    vt[i] = 0;
                    continue;
                }
                float ax[3] = {d[1], -d[0], 0}, ay[3];
                if (fabsf(d[2]) > .9f * D) {
                    ax[0] = 0;
                    ax[1] = d[2];
                    ax[2] = -d[1];
                }
                float q = ry_len(ax);
                for (int k = 0; k < 3; k++) {
                    ax[k] /= q;
                    o[k] = P[k] + N[k] * .25f;
                }
                ay[0] = (d[1] * ax[2] - d[2] * ax[1]) / D;
                ay[1] = (d[2] * ax[0] - d[0] * ax[2]) / D;
                ay[2] = (d[0] * ax[1] - d[1] * ax[0]) / D;
                int h = 0;
                const int K = 32;
                for (int s = 0; s < K; s++) {
                    float r = S * sqrtf((s + .5f) / K), t = s * 2.39996f, dd[3];
                    for (int k = 0; k < 3; k++)
                        dd[k] = L[k] + ax[k] * r * cosf(t) + ay[k] * r * sinf(t) - o[k];
                    h += hit(o, dd, .995f);
                }
                float v = 1 - (float)h / K;
                vt[i] = v;
                m++;
                wl += v * nl;
                wd += (1 - v) * nl;
                dark += v < .5f;
                if (v2[i] <= 1.5f) {
                    float e = fabsf(v2[i] - v);
                    e2 += e;
                    b2 += e > .5f;
                }
                float e = fabsf(v3[i] - v);
                e3 += e;
                b3 += e > .5f;
                w3 += v3[i] < v - .5f;
            }
        for (int y = y0; y <= y1; y++)
            for (int x = x0 + 1; x <= x1; x++)
                if (on[y * W3 + x] && ((x ^ y) & 1))
                    vt[y * W3 + x] = vt[y * W3 + x - 1];
        if (m)
            printf(
                "swiatlo %d: prawda %d punktow oswietlonej strony, w cieniu %.1f%%; blad sredni: etap B %.4f, pelna siatka %.4f; punkty z bledem > 0,5: etap B %.2f%%, pelna siatka %.2f%% (za ciemne %.2f%%)\n",
                l, m, 100. * dark / m, e2 / m, e3 / m, 100. * b2 / m, 100. * b3 / m, 100. * w3 / m);
        if (m)
            printf("waga %d: swiatlo %.3f cien %.3f\n", l, 2 * wl / cnt, 2 * wd / cnt);
        char nm[300];
        _snprintf(nm, 300, "%s_v%d_2.png", pre, l);
        bmp_vis(nm, v2, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
        _snprintf(nm, 300, "%s_v%d_3.png", pre, l);
        bmp_vis(nm, v3, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
        _snprintf(nm, 300, "%s_v%d_t.png", pre, l);
        bmp_vis(nm, vt, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
        free(v2);
        free(v3);
        free(vt);
    }
}
