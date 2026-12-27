// Skinning of Gorky 17 meshes on a Direct3D 11 device. Input is the game's own mesh object (0x88 bytes, see 0x4C65B0).
#pragma once
#ifndef COBJMACROS
#define COBJMACROS
#endif
#include <windows.h>
#include <d3d11.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "skin_pos_cs.h"
#include "skin_nrm_cs.h"
#include "skin_nrm2_cs.h"
#ifndef sk_log
#define sk_log(...) ((void)0)
#endif
#define SK_MESHES 256
#define SK_JOBS 256
#define SK_STRIDE 24
#define SK_OUT_SLOTS 262144
#define SK_BONES 8192

// Offsets in the game's mesh object.
#define SKM(m, o, T) (*(T*)((BYTE*)(m) + (o)))

enum {
    SKM_NV = 0x20,
    SKM_NF = 0x24,
    SKM_RANGE = 0x28,
    SKM_INFL = 0x2C,
    SKM_REST = 0x30,
    SKM_VERT = 0x74,
    SKM_REC = 0x78,
    SKM_FACE = 0x7C,
    SKM_NN = 0x80,
    SKM_NORM = 0x84
};

// ib + vb (uv, slot) draw with SV_VertexID-free fetch from sk.osrv; sib indexes sk.out directly as a vertex buffer (shadow maps).
typedef struct {
    float p[4];
    int n, b[8];
    float w[8];
} SkPoint;

typedef struct {
    const void* mesh;
    DWORD key[8];
    DWORD hash, used;
    int nslot, nv, nf, maxbone, bytes, nbs;
    float* bs;
    int* lr;
    SkPoint* lp;
    ID3D11Buffer *buf, *ib, *sib, *vb;
    ID3D11ShaderResourceView* srv;
} SkMesh;

typedef struct {
    SkMesh* m;
    DWORD bone, out;
} SkJob;

static struct {
    int on, dead, cheap;
    ID3D11Device* dev;
    ID3D11ComputeShader* cs[3];
    ID3D11Buffer *cb, *bones, *out;
    ID3D11ShaderResourceView *bsrv, *osrv;
    ID3D11UnorderedAccessView* uav;
    SkMesh mesh[SK_MESHES];
    SkJob job[SK_JOBS];
    int njob;
    DWORD nbone, nout, frame;
    float* bm;
    DWORD uploads, upload_bytes;
} sk;

#define SK_REL(p)                                                                                                      \
    do {                                                                                                               \
        if (p) {                                                                                                       \
            IUnknown_Release((IUnknown*)(p));                                                                          \
            (p) = NULL;                                                                                                \
        }                                                                                                              \
    } while (0)

static int sk_fail(const char* s, HRESULT hr) {
    sk_log("SKIN: %s 0x%08lX, wylaczone", s, hr);
    sk.dead = 1;
    sk.on = 0;
    return 0;
}

static void sk_mesh_free(SkMesh* m) {
    SK_REL(m->srv);
    SK_REL(m->buf);
    SK_REL(m->ib);
    SK_REL(m->sib);
    SK_REL(m->vb);
    free(m->bs);
    free(m->lr);
    free(m->lp);
    memset(m, 0, sizeof *m);
}

static void sk_free(void) {
    for (int i = 0; i < SK_MESHES; i++)
        sk_mesh_free(&sk.mesh[i]);
    for (int i = 0; i < 3; i++)
        SK_REL(sk.cs[i]);
    SK_REL(sk.cb);
    SK_REL(sk.bsrv);
    SK_REL(sk.bones);
    SK_REL(sk.osrv);
    SK_REL(sk.uav);
    SK_REL(sk.out);
    SK_REL(sk.dev);
    free(sk.bm);
    memset(&sk, 0, sizeof sk);
}

static int sk_init(ID3D11Device* dev) {
    HRESULT hr;
    sk.dev = dev;
    ID3D11Device_AddRef(dev);
    if (ID3D11Device_GetFeatureLevel(dev) < D3D_FEATURE_LEVEL_11_0)
        return sk_fail("poziom funkcji", 0);
    if (FAILED(hr = ID3D11Device_CreateComputeShader(dev, g_sk_pos, sizeof g_sk_pos, NULL, &sk.cs[0])) ||
        FAILED(hr = ID3D11Device_CreateComputeShader(dev, g_sk_nrm, sizeof g_sk_nrm, NULL, &sk.cs[1])) ||
        FAILED(hr = ID3D11Device_CreateComputeShader(dev, g_sk_nrm2, sizeof g_sk_nrm2, NULL, &sk.cs[2])))
        return sk_fail("shader", hr);
    D3D11_BUFFER_DESC b = {16, D3D11_USAGE_DYNAMIC, D3D11_BIND_CONSTANT_BUFFER, D3D11_CPU_ACCESS_WRITE, 0, 0};
    if (FAILED(hr = ID3D11Device_CreateBuffer(dev, &b, NULL, &sk.cb)))
        return sk_fail("stale", hr);
    b.ByteWidth = SK_BONES * 48;
    b.BindFlags = D3D11_BIND_SHADER_RESOURCE;
    b.MiscFlags = D3D11_RESOURCE_MISC_BUFFER_ALLOW_RAW_VIEWS;
    if (FAILED(hr = ID3D11Device_CreateBuffer(dev, &b, NULL, &sk.bones)))
        return sk_fail("kosci", hr);
    D3D11_SHADER_RESOURCE_VIEW_DESC sv;
    memset(&sv, 0, sizeof sv);
    sv.Format = DXGI_FORMAT_R32_TYPELESS;
    sv.ViewDimension = D3D11_SRV_DIMENSION_BUFFEREX;
    sv.BufferEx.Flags = D3D11_BUFFEREX_SRV_FLAG_RAW;
    sv.BufferEx.NumElements = SK_BONES * 12;
    if (FAILED(hr = ID3D11Device_CreateShaderResourceView(dev, (ID3D11Resource*)sk.bones, &sv, &sk.bsrv)))
        return sk_fail("widok kosci", hr);
    D3D11_BUFFER_DESC o = {SK_OUT_SLOTS * SK_STRIDE, D3D11_USAGE_DEFAULT,
        D3D11_BIND_UNORDERED_ACCESS | D3D11_BIND_SHADER_RESOURCE | D3D11_BIND_VERTEX_BUFFER, 0,
        D3D11_RESOURCE_MISC_BUFFER_ALLOW_RAW_VIEWS, 0};
    if (FAILED(hr = ID3D11Device_CreateBuffer(dev, &o, NULL, &sk.out)))
        return sk_fail("wynik", hr);
    sv.BufferEx.NumElements = SK_OUT_SLOTS * SK_STRIDE / 4;
    if (FAILED(hr = ID3D11Device_CreateShaderResourceView(dev, (ID3D11Resource*)sk.out, &sv, &sk.osrv)))
        return sk_fail("widok wyniku", hr);
    D3D11_UNORDERED_ACCESS_VIEW_DESC ud;
    memset(&ud, 0, sizeof ud);
    ud.Format = DXGI_FORMAT_R32_TYPELESS;
    ud.ViewDimension = D3D11_UAV_DIMENSION_BUFFER;
    ud.Buffer.NumElements = SK_OUT_SLOTS * SK_STRIDE / 4;
    ud.Buffer.Flags = D3D11_BUFFER_UAV_FLAG_RAW;
    if (FAILED(hr = ID3D11Device_CreateUnorderedAccessView(dev, (ID3D11Resource*)sk.out, &ud, &sk.uav)))
        return sk_fail("uav", hr);
    sk.bm = (float*)malloc(SK_BONES * 48);
    if (!sk.bm)
        return sk_fail("pamiec", 0);
    sk.on = 1;
    return 1;
}

static void sk_key(const void* m, DWORD* k) {
    static const BYTE o[8] = {SKM_NV, SKM_NF, SKM_RANGE, SKM_INFL, SKM_REST, SKM_VERT, SKM_REC, SKM_FACE};
    for (int i = 0; i < 8; i++)
        k[i] = SKM(m, o[i], DWORD);
}

static DWORD sk_mix(DWORD h, const DWORD* p, int n) {
    while (n--)
        h = _rotl(h ^ *p++, 13) * 0x9E3779B1u;
    return h;
}

// 48 samples of rest positions, ranges, influences and UV. Memory that is freed and refilled is caught by this or by sk_forget.
static DWORD sk_sample(const void* m) {
    int nv = SKM(m, SKM_NV, int);
    const DWORD* rest = SKM(m, SKM_REST, const DWORD*);
    const BYTE *rg = SKM(m, SKM_RANGE, const BYTE*), *in = SKM(m, SKM_INFL, const BYTE*),
               *rec = SKM(m, SKM_REC, const BYTE*);
    DWORD h = nv;
    int ni = in && nv ? *(const WORD*)(rg + (nv - 1) * 8 + 2) : 0;
    if (!rest || !rg) {
        const BYTE* v = SKM(m, SKM_VERT, const BYTE*);
        for (int s = 0; s < 48; s++) {
            int i = (int)((LONGLONG)s * nv / 48);
            h = sk_mix(h, (const DWORD*)(v + i * 20), 3);
            h = sk_mix(h, (const DWORD*)(rec + i * 32 + 16), 2);
        }
        return h;
    }
    for (int s = 0; s < 48; s++) {
        int i = (int)((LONGLONG)s * nv / 48);
        h = sk_mix(h, rest + i * 3, 3);
        h = sk_mix(h, (const DWORD*)(rg + i * 8), 2);
        h = sk_mix(h, (const DWORD*)(rec + i * 32 + 16), 2);
        if (ni)
            h = sk_mix(h, (const DWORD*)(in + (int)((LONGLONG)s * ni / 48) * 8), 2);
    }
    return h;
}

// Call from hooks on 0x4C6540 (mesh arrays freed) and 0x4C6A90 (mesh arrays built).
static void sk_forget(const void* mesh) {
    for (int i = 0; i < SK_MESHES; i++)
        if (sk.mesh[i].mesh == mesh)
            sk_mesh_free(&sk.mesh[i]);
}

// Per bone: centre and radius of the vertices it moves, entry 0 for the part of a vertex that no bone moves.
static int sk_bounds(SkMesh* d, const BYTE* vert, const DWORD* infl, int ns, int mb) {
    int n = mb + 2;
    float* lo = (float*)malloc(n * 24);
    d->bs = (float*)calloc(n, 16);
    d->nbs = n;
    if (!lo || !d->bs) {
        free(lo);
        return 0;
    }
    for (int i = 0; i < n * 6; i++)
        lo[i] = i % 6 < 3 ? 1e30f : -1e30f;
    for (int s = 0; s < ns; s++) {
        const DWORD* v = (const DWORD*)(vert + s * 24);
        const float* p = (const float*)v;
        for (int e = (int)v[4] - 1; e < (int)v[5]; e++) {
            int k = e < (int)v[4] ? 0 : (int)infl[e * 2] + 1;
            if (!k && !(p[3] > 0))
                continue;
            float* a = lo + k * 6;
            for (int j = 0; j < 3; j++) {
                if (p[j] < a[j])
                    a[j] = p[j];
                if (p[j] > a[3 + j])
                    a[3 + j] = p[j];
            }
        }
    }
    for (int k = 0; k < n; k++) {
        const float* a = lo + k * 6;
        float* o = d->bs + k * 4;
        if (a[0] > a[3]) {
            o[3] = -1;
            continue;
        }
        float q = 0;
        for (int j = 0; j < 3; j++) {
            o[j] = (a[j] + a[3 + j]) * .5f;
            q += (a[3 + j] - a[j]) * (a[3 + j] - a[j]) * .25f;
        }
        o[3] = sqrtf(q);
    }
    free(lo);
    return 1;
}

// Per bone: the vertices it moves most that lie farthest in 26 directions, enough to find the lowest point of the mesh in any pose.
static int sk_extremes(SkMesh* d, const BYTE* vert, const DWORD* infl, int ns) {
    int n = d->nbs, np = 0;
    float dir[26][3];
    for (int i = 0, k = 0; i < 27; i++)
        if (i != 13) {
            float x = (float)(i / 9 - 1), y = (float)(i / 3 % 3 - 1), z = (float)(i % 3 - 1),
                  l = 1 / sqrtf(x * x + y * y + z * z);
            dir[k][0] = x * l;
            dir[k][1] = y * l;
            dir[k++][2] = z * l;
        }
    int* at = (int*)malloc(n * 26 * 4);
    float* top = (float*)malloc(n * 26 * 4);
    d->lr = (int*)calloc(n + 1, 4);
    d->lp = (SkPoint*)calloc(n * 26, sizeof(SkPoint));
    int ok = at && top && d->lr && d->lp;
    for (int i = 0; ok && i < n * 26; i++) {
        at[i] = -1;
        top[i] = -1e30f;
    }
    for (int s = 0; ok && s < ns; s++) {
        const DWORD* v = (const DWORD*)(vert + s * 24);
        const float* p = (const float*)v;
        int k = 0;
        float w = p[3];
        if (v[5] - v[4] > 8)
            continue;
        for (DWORD e = v[4]; e < v[5]; e++)
            if (*(const float*)&infl[e * 2 + 1] > w) {
                w = *(const float*)&infl[e * 2 + 1];
                k = (int)infl[e * 2] + 1;
            }
        for (int j = 0; j < 26; j++) {
            float q = p[0] * dir[j][0] + p[1] * dir[j][1] + p[2] * dir[j][2];
            if (q > top[k * 26 + j]) {
                top[k * 26 + j] = q;
                at[k * 26 + j] = s;
            }
        }
    }
    for (int k = 0; ok && k < n; k++) {
        d->lr[k] = np;
        for (int j = 0; j < 26; j++) {
            int s = at[k * 26 + j], old = s < 0;
            for (int i = 0; i < j && !old; i++)
                old = at[k * 26 + i] == s;
            if (old)
                continue;
            const DWORD* v = (const DWORD*)(vert + s * 24);
            SkPoint* o = &d->lp[np++];
            memcpy(o->p, v, 16);
            for (DWORD e = v[4]; e < v[5]; e++) {
                o->b[o->n] = (int)infl[e * 2];
                memcpy(&o->w[o->n++], &infl[e * 2 + 1], 4);
            }
        }
    }
    if (ok)
        d->lr[n] = np;
    free(at);
    free(top);
    return ok;
}

static int sk_build(SkMesh* d, const void* m) {
    int nv = SKM(m, SKM_NV, int), nf = SKM(m, SKM_NF, int);
    const float* rest = SKM(m, SKM_REST, const float*);
    const BYTE *rg = SKM(m, SKM_RANGE, const BYTE*), *in = SKM(m, SKM_INFL, const BYTE*),
               *rec = SKM(m, SKM_REC, const BYTE*), *vert = SKM(m, SKM_VERT, const BYTE*),
               *face = SKM(m, SKM_FACE, const BYTE*);
    if (nv < 1 || nv > 65536 || nf < 1 || nf > 262144 || !rec || !vert || !face)
        return 0;
    int *slot = (int*)malloc(nv * 4), *last = (int*)malloc(nv * 4), *of = (int*)malloc(nv * 4), rigid = !rest || !rg,
        ns = 0, ni = 0, ok = 0;
    DWORD *data = NULL, *iu = NULL;
    WORD *ib = NULL, *sb = NULL;
    float* vb = NULL;
    if (!slot || !last || !of)
        goto end;
    for (int i = 0; i < nv; i++)
        of[i] = -1;
    for (int i = 0; i < nv; i++) {
        DWORD d0 = (DWORD)(*(const BYTE* const*)(rec + i * 32) - vert), v = d0 / 20;
        if (d0 % 20 || v >= (DWORD)nv)
            goto end;
        if (of[v] < 0)
            of[v] = ns++;
        slot[i] = of[v];
        last[slot[i]] = i;
    }
    for (int s = 0; s < ns && !rigid; s++) {
        const WORD* r = (const WORD*)(rg + last[s] * 8);
        if (r[1] > r[0]) {
            if (!in)
                goto end;
            ni += r[1] - r[0];
        }
    }
    {
        DWORD oV = 32, oI = oV + ns * 24, oR = oI + ni * 8, oA = oR + (ns + 1) * 4, oF = oA + nf * 12,
              oN = oF + nf * 12, tot = oN + ns * 12;
        BYTE* b = (BYTE*)(data = (DWORD*)calloc(1, tot));
        ib = (WORD*)malloc(nf * 6);
        sb = (WORD*)malloc(nf * 6);
        vb = (float*)malloc(nv * 12);
        iu = (DWORD*)calloc(ns + 1, 4);
        if (!data || !ib || !sb || !vb || !iu)
            goto end;
        data[0] = ns;
        data[1] = oV;
        data[2] = oI;
        data[3] = oR;
        data[4] = oA;
        data[5] = oF;
        data[6] = oN;
        data[7] = nf;
        DWORD* I = (DWORD*)(b + oI);
        int k = 0, mb = -1;
        for (int s = 0; s < ns; s++) {
            int i = last[s];
            if (rigid) {
                DWORD* v = (DWORD*)(b + oV + s * 24);
                memcpy(v, *(const BYTE* const*)(rec + i * 32), 12);
                *(float*)(v + 3) = 1;
                v[4] = v[5] = 0;
                continue;
            }
            const WORD* r = (const WORD*)(rg + i * 8);
            DWORD* v = (DWORD*)(b + oV + s * 24);
            memcpy(v, rest + i * 3, 12);
            v[3] = *(const DWORD*)(rg + i * 8 + 4);
            v[4] = k;
            for (int e = r[0]; e < r[1]; e++) {
                DWORD bo = *(const DWORD*)(in + e * 8);
                if (bo > 65535)
                    goto end;
                if ((int)bo > mb)
                    mb = bo;
                I[k * 2] = bo;
                I[k * 2 + 1] = *(const DWORD*)(in + e * 8 + 4);
                k++;
            }
            v[5] = k;
        }
        DWORD *R = (DWORD*)(b + oR), *A = (DWORD*)(b + oA), *F = (DWORD*)(b + oF);
        float* N = (float*)(b + oN);
        for (int f = 0; f < nf; f++)
            for (int c = 0; c < 3; c++) {
                DWORD i = (DWORD)(*(const BYTE* const*)(face + f * 32 + 16 + c * 4) - rec) / 32;
                if (i >= (DWORD)nv)
                    goto end;
                F[f * 3 + c] = slot[i];
                ib[f * 3 + c] = (WORD)i;
                sb[f * 3 + c] = (WORD)slot[i];
            }
            // Faces with two corners in one slot have no normal. In an object collapsed to a point all of them would land in a single thread.
#define SK_FLAT(f) (F[(f) * 3] == F[(f) * 3 + 1] || F[(f) * 3 + 1] == F[(f) * 3 + 2] || F[(f) * 3] == F[(f) * 3 + 2])
        for (int f = 0; f < nf; f++)
            for (int c = 0; c < 3 && !SK_FLAT(f); c++)
                R[F[f * 3 + c] + 1]++;
        for (int s = 0; s < ns; s++) {
            R[s + 1] += R[s];
            iu[s] = R[s];
        }
        for (int f = 0; f < nf; f++)
            for (int c = 0; c < 3 && !SK_FLAT(f); c++)
                A[iu[F[f * 3 + c]]++] = f;
        for (int f = 0; f < nf; f++) {
            const float *p = (float*)(b + oV + F[f * 3] * 24), *q = (float*)(b + oV + F[f * 3 + 1] * 24),
                        *t = (float*)(b + oV + F[f * 3 + 2] * 24);
            float a[3], c[3], n[3];
            for (int j = 0; j < 3; j++) {
                a[j] = p[j] - q[j];
                c[j] = t[j] - q[j];
            }
            n[0] = a[1] * c[2] - a[2] * c[1];
            n[1] = a[2] * c[0] - a[0] * c[2];
            n[2] = a[0] * c[1] - a[1] * c[0];
            float l = n[0] * n[0] + n[1] * n[1] + n[2] * n[2];
            if (!(l > 0))
                continue;
            l = -1 / sqrtf(l);
            for (int j = 0; j < 3; j++)
                for (int z = 0; z < 3; z++)
                    N[F[f * 3 + j] * 3 + z] += n[z] * l;
        }
        for (int s = 0; s < ns; s++) {
            float* n = N + s * 3;
            float l = n[0] * n[0] + n[1] * n[1] + n[2] * n[2];
            if (l > 0) {
                l = 1 / sqrtf(l);
                n[0] *= l;
                n[1] *= l;
                n[2] *= l;
            }
        }
        for (int i = 0; i < nv; i++) {
            memcpy(vb + i * 3, rec + i * 32 + 16, 8);
            ((DWORD*)vb)[i * 3 + 2] = slot[i];
        }
        D3D11_BUFFER_DESC bd = {
            tot, D3D11_USAGE_IMMUTABLE, D3D11_BIND_SHADER_RESOURCE, 0, D3D11_RESOURCE_MISC_BUFFER_ALLOW_RAW_VIEWS, 0};
        D3D11_SUBRESOURCE_DATA sd = {data, 0, 0};
        if (FAILED(ID3D11Device_CreateBuffer(sk.dev, &bd, &sd, &d->buf)))
            goto end;
        D3D11_SHADER_RESOURCE_VIEW_DESC sv;
        memset(&sv, 0, sizeof sv);
        sv.Format = DXGI_FORMAT_R32_TYPELESS;
        sv.ViewDimension = D3D11_SRV_DIMENSION_BUFFEREX;
        sv.BufferEx.Flags = D3D11_BUFFEREX_SRV_FLAG_RAW;
        sv.BufferEx.NumElements = tot / 4;
        if (FAILED(ID3D11Device_CreateShaderResourceView(sk.dev, (ID3D11Resource*)d->buf, &sv, &d->srv)))
            goto end;
        bd.ByteWidth = nf * 6;
        bd.BindFlags = D3D11_BIND_INDEX_BUFFER;
        bd.MiscFlags = 0;
        sd.pSysMem = ib;
        if (FAILED(ID3D11Device_CreateBuffer(sk.dev, &bd, &sd, &d->ib)))
            goto end;
        sd.pSysMem = sb;
        if (FAILED(ID3D11Device_CreateBuffer(sk.dev, &bd, &sd, &d->sib)))
            goto end;
        bd.ByteWidth = nv * 12;
        bd.BindFlags = D3D11_BIND_VERTEX_BUFFER;
        sd.pSysMem = vb;
        if (FAILED(ID3D11Device_CreateBuffer(sk.dev, &bd, &sd, &d->vb)))
            goto end;
        if (!sk_bounds(d, b + oV, I, ns, mb) || !sk_extremes(d, b + oV, I, ns))
            goto end;
        d->mesh = m;
        sk_key(m, d->key);
        d->hash = sk_sample(m);
        d->nslot = ns;
        d->nv = nv;
        d->nf = nf;
        d->maxbone = mb;
        d->bytes = tot + nf * 12 + nv * 12;
        sk.uploads++;
        sk.upload_bytes += d->bytes;
        ok = 1;
    }
end:
    free(slot);
    free(last);
    free(of);
    free(data);
    free(ib);
    free(sb);
    free(vb);
    free(iu);
    if (!ok)
        sk_mesh_free(d);
    return ok;
}

static SkMesh* sk_get(const void* m) {
    SkMesh *fr = NULL, *old = NULL;
    DWORD k[8];
    sk_key(m, k);
    for (int i = 0; i < SK_MESHES; i++) {
        SkMesh* d = &sk.mesh[i];
        if (d->mesh == m) {
            if (!memcmp(k, d->key, sizeof k) && d->hash == sk_sample(m)) {
                d->used = sk.frame;
                return d;
            }
            sk_mesh_free(d);
            fr = d;
            break;
        }
        if (!d->mesh) {
            if (!fr)
                fr = d;
        } else if (!old || d->used < old->used)
            old = d;
    }
    if (!fr) {
        if (!old || old->used == sk.frame)
            return NULL;
        sk_mesh_free(old);
        fr = old;
    }
    if (!sk_build(fr, m))
        return NULL;
    fr->used = sk.frame;
    return fr;
}

// 1 when the current vertices of the mesh are its rest pose, which is what the game draws when it has no bones to apply.
static int sk_still(const void* m) {
    int nv = SKM(m, SKM_NV, int);
    const float* rest = SKM(m, SKM_REST, const float*);
    const BYTE* rec = SKM(m, SKM_REC, const BYTE*);
    if (!rest || !SKM(m, SKM_RANGE, void*))
        return 1;
    if (!rec || !SKM(m, SKM_VERT, void*))
        return 0;
    for (int i = 0; i < nv; i++) {
        const float* v = *(const float* const*)(rec + i * 32);
        for (int k = 0; k < 3; k++)
            if (!(fabsf(v[k] - rest[i * 3 + k]) < 1e-3f))
                return 0;
    }
    return 1;
}

static void sk_frame(void) {
    sk.frame++;
    sk.nout = 0;
    sk.nbone = 0;
    sk.njob = 0;
}

// mats: nb matrices of 12 floats (3 rows, translation) as passed to 0x4C65B0. Returns 0 when the caller must use the CPU path.
static int sk_add(const void* mesh, const float* mats, int nb, SkJob* res) {
    if (!sk.on || sk.njob >= SK_JOBS)
        return 0;
    SkMesh* m = sk_get(mesh);
    if (!m || m->maxbone >= nb || sk.nbone + nb > SK_BONES || sk.nout + m->nslot > SK_OUT_SLOTS)
        return 0;
    SkJob* j = &sk.job[sk.njob++];
    j->m = m;
    j->bone = sk.nbone * 48;
    j->out = sk.nout * SK_STRIDE;
    if (nb)
        memcpy(sk.bm + sk.nbone * 12, mats, nb * 48);
    sk.nbone += nb;
    sk.nout += m->nslot;
    if (res)
        *res = *j;
    return 1;
}

// Runs the queued jobs. Saves and restores the compute stage slots it touches, because the context belongs to dgVoodoo.
static int sk_flush(ID3D11DeviceContext* c) {
    if (!sk.on || !sk.njob)
        return 0;
    D3D11_MAPPED_SUBRESOURCE mp;
    if (FAILED(ID3D11DeviceContext_Map(c, (ID3D11Resource*)sk.bones, 0, D3D11_MAP_WRITE_DISCARD, 0, &mp)))
        return sk_fail("Map", 0);
    memcpy(mp.pData, sk.bm, sk.nbone * 48);
    ID3D11DeviceContext_Unmap(c, (ID3D11Resource*)sk.bones, 0);
    ID3D11ComputeShader* ocs = NULL;
    ID3D11ClassInstance* oci[256];
    UINT nci = 256;
    ID3D11ShaderResourceView* osr[2] = {0};
    ID3D11UnorderedAccessView* oua = NULL;
    ID3D11Buffer* ocb = NULL;
    UINT keep = (UINT)-1;
    ID3D11DeviceContext_CSGetShader(c, &ocs, oci, &nci);
    ID3D11DeviceContext_CSGetShaderResources(c, 0, 2, osr);
    ID3D11DeviceContext_CSGetUnorderedAccessViews(c, 0, 1, &oua);
    ID3D11DeviceContext_CSGetConstantBuffers(c, 0, 1, &ocb);
    ID3D11DeviceContext_CSSetUnorderedAccessViews(c, 0, 1, &sk.uav, &keep);
    ID3D11DeviceContext_CSSetConstantBuffers(c, 0, 1, &sk.cb);
    for (int p = 0; p < 2; p++) {
        ID3D11DeviceContext_CSSetShader(c, sk.cs[p ? (sk.cheap ? 2 : 1) : 0], NULL, 0);
        for (int i = 0; i < sk.njob; i++) {
            SkJob* j = &sk.job[i];
            ID3D11ShaderResourceView* s[2] = {j->m->srv, sk.bsrv};
            if (FAILED(ID3D11DeviceContext_Map(c, (ID3D11Resource*)sk.cb, 0, D3D11_MAP_WRITE_DISCARD, 0, &mp)))
                continue;
            DWORD* u = (DWORD*)mp.pData;
            u[0] = j->bone;
            u[1] = j->out;
            u[2] = j->m->nslot;
            u[3] = 0;
            ID3D11DeviceContext_Unmap(c, (ID3D11Resource*)sk.cb, 0);
            ID3D11DeviceContext_CSSetShaderResources(c, 0, 2, s);
            ID3D11DeviceContext_Dispatch(c, (j->m->nslot + 63) / 64, 1, 1);
        }
    }
    ID3D11DeviceContext_CSSetUnorderedAccessViews(c, 0, 1, &oua, &keep);
    ID3D11DeviceContext_CSSetShaderResources(c, 0, 2, osr);
    ID3D11DeviceContext_CSSetConstantBuffers(c, 0, 1, &ocb);
    ID3D11DeviceContext_CSSetShader(c, ocs, nci ? oci : NULL, nci);
    SK_REL(ocs);
    for (UINT i = 0; i < nci; i++)
        SK_REL(oci[i]);
    SK_REL(osr[0]);
    SK_REL(osr[1]);
    SK_REL(oua);
    SK_REL(ocb);
    sk.njob = 0;
    sk.nbone = 0;
    return 1;
}
