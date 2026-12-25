// Draws the HD background through the game's Direct3D right after the background buffer is unlocked (0x408160). Any error falls back to the normal background.
#ifndef HD_TEST
#define HB_BUF (*(BYTE**)0x53D574)  // locked background and its pitch
#define HB_PITCH (*(int*)0x53D570)
#endif
#define HB_TS 1024
#define HB_TC 1008

typedef struct {
    float x, y, z, rhw;
    DWORD c, s;
    float u0, v0, u1, v1;
} HbV;

#define HB_FVF (D3DFVF_XYZRHW | D3DFVF_DIFFUSE | D3DFVF_SPECULAR | D3DFVF_TEX2)

static struct {
    int on, W, H, k, ntx, nty, pend, sx, sy, frames, fails;
    DWORD t0;
    double ms;
    BYTE* px;
    IDirectDrawSurface4* s[64];
    IDirect3DTexture2* t[64];
    IDirectDrawSurface4 *ks, *gs;
    IDirect3DTexture2 *kt, *gt;
    BYTE mask[640 * 480];
} hb;

static void hb_off(const char* why, HRESULT hr) {
    if (hb.on)
        logf("HDTLO: WYLACZONE - %s (0x%08lX)", why, hr);
    hb.on = 0;
    hb.pend = 0;
}

static void hb_free(void) {
    for (int i = 0; i < 64; i++) {
        if (hb.t[i])
            IDirect3DTexture2_Release(hb.t[i]);
        if (hb.s[i])
            IDirectDrawSurface4_Release(hb.s[i]);
        hb.t[i] = NULL;
        hb.s[i] = NULL;
    }
    if (hb.kt)
        IDirect3DTexture2_Release(hb.kt);
    if (hb.ks)
        IDirectDrawSurface4_Release(hb.ks);
    if (hb.gt)
        IDirect3DTexture2_Release(hb.gt);
    if (hb.gs)
        IDirectDrawSurface4_Release(hb.gs);
    hb.kt = hb.gt = NULL;
    hb.ks = hb.gs = NULL;
    free(hb.px);
    hb.px = NULL;
    hb.on = 0;
}

static void hb_load(const char* file) {
    hb_free();
    FILE* f = fopen(file, "rb");
    if (!f) {
        logf("HDTLO: brak %s, zwykle tlo", file);
        return;
    }
    char m[4];
    int h[3];
    int ok = fread(m, 1, 4, f) == 4 && !memcmp(m, "G17H", 4) && fread(h, 4, 3, f) == 3 && h[0] > 0 && h[1] > 0 &&
             h[0] <= 8192 && h[1] <= 8192 && h[2] >= 1 && h[2] <= 8;
    if (ok) {
        hb.W = h[0];
        hb.H = h[1];
        hb.k = h[2];
        size_t n = (size_t)hb.W * hb.H * 4;
        hb.px = (BYTE*)malloc(n);
        ok = hb.px && fread(hb.px, 1, n, f) == n;
    }
    fclose(f);
    hb.ntx = (hb.W + HB_TC - 1) / HB_TC;
    hb.nty = (hb.H + HB_TC - 1) / HB_TC;
    if (!ok || hb.ntx * hb.nty > 64 || hb.W != rt.w * hb.k || hb.H != rt.h * hb.k) {
        logf("HDTLO: zly plik %s (%dx%d, skala %d, tlo %dx%d)", file, hb.W, hb.H, hb.k, rt.w, rt.h);
        free(hb.px);
        hb.px = NULL;
        return;
    }
    hb.on = 1;
    logf("HDTLO: wczytane %s, %dx%d, skala %d, kafli %d", file, hb.W, hb.H, hb.k, hb.ntx * hb.nty);
}

static HRESULT hb_tex(
    IDirectDraw4* dd, IDirect3DDevice3* dev, int w, int h, IDirectDrawSurface4** s, IDirect3DTexture2** t) {
    HRESULT hr;
    DDSURFACEDESC2 d;
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    if (*s && IDirectDrawSurface4_IsLost(*s) == DDERR_SURFACELOST) {
        IDirect3DTexture2_Release(*t);
        IDirectDrawSurface4_Release(*s);
        *t = NULL;
        *s = NULL;
    }
    if (*t)
        return S_OK;
    IDirect3DDevice3_EnumTextureFormats(dev, hd_fmt, &d.ddpfPixelFormat);
    if (!d.ddpfPixelFormat.dwSize)
        return DDERR_INVALIDPIXELFORMAT;
    d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT;
    d.dwWidth = w;
    d.dwHeight = h;
    d.ddsCaps.dwCaps = DDSCAPS_TEXTURE;
    d.ddsCaps.dwCaps2 = DDSCAPS2_TEXTUREMANAGE;
    if (FAILED(hr = IDirectDraw4_CreateSurface(dd, &d, s, NULL)))
        return hr;
    return IDirectDrawSurface4_QueryInterface(*s, &hd_IID_Tex2, (void**)t);
}

static HRESULT hb_tiles(IDirectDraw4* dd, IDirect3DDevice3* dev) {
    HRESULT hr;
    for (int ty = 0; ty < hb.nty; ty++)
        for (int tx = 0; tx < hb.ntx; tx++) {
            int i = ty * hb.ntx + tx;
            if (hb.t[i] && IDirectDrawSurface4_IsLost(hb.s[i]) != DDERR_SURFACELOST)
                continue;
            if (!hb.px)
                return DDERR_SURFACELOST;
            if (FAILED(hr = hb_tex(dd, dev, HB_TS, HB_TS, &hb.s[i], &hb.t[i])))
                return hr;
            DDSURFACEDESC2 d;
            memset(&d, 0, sizeof d);
            d.dwSize = sizeof d;
            if (FAILED(hr = IDirectDrawSurface4_Lock(hb.s[i], NULL, &d, DDLOCK_WAIT | DDLOCK_WRITEONLY, NULL)))
                return hr;
            int x0 = tx * HB_TC - 2, y0 = ty * HB_TC - 2;
            for (int y = 0; y < HB_TS; y++) {
                DWORD* p = (DWORD*)((BYTE*)d.lpSurface + y * d.lPitch);
                int sy = y0 + y;
                if (sy < 0)
                    sy = 0;
                if (sy >= hb.H)
                    sy = hb.H - 1;
                const DWORD* s = (const DWORD*)hb.px + (size_t)sy * hb.W;
                for (int x = 0; x < HB_TS; x++) {
                    int sx = x0 + x;
                    if (sx < 0)
                        sx = 0;
                    if (sx >= hb.W)
                        sx = hb.W - 1;
                    p[x] = s[sx] | 0xFF000000;
                }
            }
            IDirectDrawSurface4_Unlock(hb.s[i], NULL);
        }
    return S_OK;
}

static void hb_pre(void) {
    if (!hb.on || !hb.pend)
        return;
    const BYTE* buf = HB_BUF;
    int pitch = HB_PITCH;
    if (!buf || pitch < 1280) {
        hb.pend = 0;
        return;
    }
    for (int y = 0; y < 480; y++) {
        const WORD* p = (const WORD*)(buf + y * pitch);
        const WORD* o = rt_O + y * 640;
        BYTE* m = hb.mask + y * 640;
        for (int x = 0; x < 640; x++)
            m[x] = p[x] == o[x];
    }
}

static void hb_post(void) {
    if (!hb.on || !hb.pend)
        return;
    hb.pend = 0;
    LARGE_INTEGER q, a, b;
    QueryPerformanceFrequency(&q);
    QueryPerformanceCounter(&a);
    DWORD* fw = HD_FW;
    if (!fw || !fw[16] || !fw[18])
        return;
    IDirect3DDevice3* dev = NULL;
    HRESULT hr;
    IDirectDraw4* dd = (IDirectDraw4*)fw[18];
    if (FAILED(hr = IUnknown_QueryInterface((IUnknown*)fw[16], &hd_IID_Dev3, (void**)&dev))) {
        hb_off("to nie jest IDirect3DDevice3", hr);
        return;
    }
    if (FAILED(hr = hb_tiles(dd, dev))) {
        hb_off("kafle", hr);
        IDirect3DDevice3_Release(dev);
        return;
    }
    if (hb.px) {
        free(hb.px);
        hb.px = NULL;
    }
    if (FAILED(hr = hb_tex(dd, dev, 1024, 512, &hb.ks, &hb.kt)) ||
        FAILED(hr = hb_tex(dd, dev, 1024, 512, &hb.gs, &hb.gt))) {
        hb_off("tekstury swiatla", hr);
        IDirect3DDevice3_Release(dev);
        return;
    }
    {
        DDSURFACEDESC2 d, e;
        memset(&d, 0, sizeof d);
        d.dwSize = sizeof d;
        e = d;
        if (FAILED(hr = IDirectDrawSurface4_Lock(hb.ks, NULL, &d, DDLOCK_WAIT | DDLOCK_WRITEONLY, NULL))) {
            hb_off("Lock K", hr);
            IDirect3DDevice3_Release(dev);
            return;
        }
        if (FAILED(hr = IDirectDrawSurface4_Lock(hb.gs, NULL, &e, DDLOCK_WAIT | DDLOCK_WRITEONLY, NULL))) {
            IDirectDrawSurface4_Unlock(hb.ks, NULL);
            hb_off("Lock G", hr);
            IDirect3DDevice3_Release(dev);
            return;
        }
        for (int y = 0; y < 482 && y < 512; y++) {
            int yy = y < 480 ? y : 479;
            DWORD* k = (DWORD*)((BYTE*)d.lpSurface + y * d.lPitch);
            DWORD* g = (DWORD*)((BYTE*)e.lpSurface + y * e.lPitch);
            const DWORD* K = rt_K + yy * 640;
            const DWORD* G = rt_G + yy * 640;
            const BYTE* m = hb.mask + yy * 640;
            for (int x = 0; x < 642; x++) {
                int xx = x < 640 ? x : 639;
                k[x] = m[xx] ? (K[xx] & 0xFFFFFF) | 0xFF000000 : 0;
                g[x] = m[xx] ? (G[xx] & 0xFFFFFF) | 0xFF000000 : 0xFF000000;
            }
        }
        IDirectDrawSurface4_Unlock(hb.gs, NULL);
        IDirectDrawSurface4_Unlock(hb.ks, NULL);
    }
    static HbV v[64 * 6 + 6];
    int nv = 0;
    float k = (float)hb.k;
    int sx = hb.sx, sy = hb.sy;
    for (int ty = 0; ty < hb.nty; ty++)
        for (int tx = 0; tx < hb.ntx; tx++) {
            float b0 = (float)(tx * HB_TC) / k, b1 = (float)((tx + 1) * HB_TC) / k, c0 = (float)(ty * HB_TC) / k,
                  c1 = (float)((ty + 1) * HB_TC) / k;
            if (b1 > rt.w)
                b1 = (float)rt.w;
            if (c1 > rt.h)
                c1 = (float)rt.h;
            float X0 = b0 - sx, X1 = b1 - sx, Y0 = c0 - sy, Y1 = c1 - sy;
            if (X0 < 0)
                X0 = 0;
            if (Y0 < 0)
                Y0 = 0;
            if (X1 > 640)
                X1 = 640;
            if (Y1 > 480)
                Y1 = 480;
            if (X0 >= X1 || Y0 >= Y1)
                continue;
            float c[4][2] = {{X0, Y0}, {X1, Y0}, {X1, Y1}, {X0, Y1}};
            static const int ix[6] = {0, 1, 2, 0, 2, 3};
            for (int j = 0; j < 6; j++) {
                float* p = c[ix[j]];
                HbV* o = &v[nv++];
                o->x = p[0] - .5f;
                o->y = p[1] - .5f;
                o->z = 0;
                o->rhw = 1;
                o->c = 0xFFFFFFFF;
                o->s = 0;
                o->u0 = ((p[0] + sx) * k - (tx * HB_TC - 2)) / HB_TS;
                o->v0 = ((p[1] + sy) * k - (ty * HB_TC - 2)) / HB_TS;
                o->u1 = p[0] / 1024.f;
                o->v1 = p[1] / 512.f;
            }
            v[nv - 6].c = (DWORD)(ty * hb.ntx + tx);
        }
    static const DWORD rs[][2] = {{D3DRENDERSTATE_ZENABLE, 0}, {D3DRENDERSTATE_ZWRITEENABLE, 0},
        {D3DRENDERSTATE_ALPHABLENDENABLE, 1}, {D3DRENDERSTATE_SRCBLEND, D3DBLEND_SRCALPHA},
        {D3DRENDERSTATE_DESTBLEND, D3DBLEND_INVSRCALPHA}, {D3DRENDERSTATE_CULLMODE, D3DCULL_NONE},
        {D3DRENDERSTATE_ALPHATESTENABLE, 0}, {D3DRENDERSTATE_FOGENABLE, 0}, {D3DRENDERSTATE_FILLMODE, D3DFILL_SOLID},
        {D3DRENDERSTATE_SPECULARENABLE, 0}, {D3DRENDERSTATE_SHADEMODE, D3DSHADE_GOURAUD},
        {D3DRENDERSTATE_COLORKEYENABLE, 0}, {D3DRENDERSTATE_STENCILENABLE, 0}, {D3DRENDERSTATE_TEXTUREPERSPECTIVE, 1},
        {D3DRENDERSTATE_WRAP0, 0}, {D3DRENDERSTATE_WRAP1, 0}};
    static const DWORD ts[][3] = {{0, D3DTSS_COLOROP, D3DTOP_SELECTARG1}, {0, D3DTSS_COLORARG1, D3DTA_TEXTURE},
        {0, D3DTSS_ALPHAOP, D3DTOP_SELECTARG1}, {0, D3DTSS_ALPHAARG1, D3DTA_TEXTURE}, {0, D3DTSS_TEXCOORDINDEX, 0},
        {0, D3DTSS_ADDRESSU, D3DTADDRESS_CLAMP}, {0, D3DTSS_ADDRESSV, D3DTADDRESS_CLAMP},
        {0, D3DTSS_MAGFILTER, D3DTFG_LINEAR}, {0, D3DTSS_MINFILTER, D3DTFN_LINEAR}, {0, D3DTSS_MIPFILTER, D3DTFP_NONE},
        {1, D3DTSS_COLOROP, D3DTOP_MODULATE2X}, {1, D3DTSS_COLORARG1, D3DTA_TEXTURE},
        {1, D3DTSS_COLORARG2, D3DTA_CURRENT}, {1, D3DTSS_ALPHAOP, D3DTOP_SELECTARG1},
        {1, D3DTSS_ALPHAARG1, D3DTA_TEXTURE}, {1, D3DTSS_TEXCOORDINDEX, 1}, {1, D3DTSS_ADDRESSU, D3DTADDRESS_CLAMP},
        {1, D3DTSS_ADDRESSV, D3DTADDRESS_CLAMP}, {1, D3DTSS_MAGFILTER, D3DTFG_LINEAR},
        {1, D3DTSS_MINFILTER, D3DTFN_LINEAR}, {1, D3DTSS_MIPFILTER, D3DTFP_NONE}, {2, D3DTSS_COLOROP, D3DTOP_DISABLE},
        {2, D3DTSS_ALPHAOP, D3DTOP_DISABLE}};

    enum { NR = sizeof rs / sizeof rs[0], NT = sizeof ts / sizeof ts[0] };

    DWORD sr[NR], st[NT];
    IDirect3DTexture2 *t0 = NULL, *t1 = NULL;
    IDirect3DViewport3* vp = NULL;
    D3DVIEWPORT2 old, full;
    int vpset = 0;
    memset(&old, 0, sizeof old);
    old.dwSize = sizeof old;
    if (SUCCEEDED(IDirect3DDevice3_GetCurrentViewport(dev, &vp)) && vp &&
        SUCCEEDED(IDirect3DViewport3_GetViewport2(vp, &old)) &&
        (old.dwX || old.dwY || old.dwWidth != fw[2] || old.dwHeight != fw[3])) {
        full = old;
        full.dwX = full.dwY = 0;
        full.dwWidth = fw[2];
        full.dwHeight = fw[3];
        vpset = SUCCEEDED(IDirect3DViewport3_SetViewport2(vp, &full));
    }
    HRESULT sc = IDirect3DDevice3_BeginScene(dev);
    for (int i = 0; i < NR; i++) {
        IDirect3DDevice3_GetRenderState(dev, rs[i][0], &sr[i]);
        IDirect3DDevice3_SetRenderState(dev, rs[i][0], rs[i][1]);
    }
    for (int i = 0; i < NT; i++) {
        IDirect3DDevice3_GetTextureStageState(dev, ts[i][0], ts[i][1], &st[i]);
        IDirect3DDevice3_SetTextureStageState(dev, ts[i][0], ts[i][1], ts[i][2]);
    }
    IDirect3DDevice3_GetTexture(dev, 0, &t0);
    IDirect3DDevice3_GetTexture(dev, 1, &t1);
    hr = S_OK;
    IDirect3DDevice3_SetTexture(dev, 1, hb.kt);
    for (int q = 0; q < nv && SUCCEEDED(hr); q += 6) {
        int ti = (int)v[q].c;
        v[q].c = 0xFFFFFFFF;
        IDirect3DDevice3_SetTexture(dev, 0, hb.t[ti]);
        hr = IDirect3DDevice3_DrawPrimitive(dev, D3DPT_TRIANGLELIST, HB_FVF, v + q, 6, D3DDP_DONOTUPDATEEXTENTS);
    }
    if (SUCCEEDED(hr)) {
        HbV w[6];
        float c[4][2] = {{0, 0}, {640, 0}, {640, 480}, {0, 480}};
        static const int ix[6] = {0, 1, 2, 0, 2, 3};
        for (int j = 0; j < 6; j++) {
            float* p = c[ix[j]];
            HbV* o = &w[j];
            memset(o, 0, sizeof *o);
            o->x = p[0] - .5f;
            o->y = p[1] - .5f;
            o->rhw = 1;
            o->c = 0xFFFFFFFF;
            o->u0 = o->u1 = p[0] / 1024.f;
            o->v0 = o->v1 = p[1] / 512.f;
        }
        IDirect3DDevice3_SetTexture(dev, 0, hb.gt);
        IDirect3DDevice3_SetTexture(dev, 1, NULL);
        IDirect3DDevice3_SetTextureStageState(dev, 1, D3DTSS_COLOROP, D3DTOP_DISABLE);
        IDirect3DDevice3_SetTextureStageState(dev, 1, D3DTSS_ALPHAOP, D3DTOP_DISABLE);
        IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_SRCBLEND, D3DBLEND_ONE);
        IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_DESTBLEND, D3DBLEND_ONE);
        hr = IDirect3DDevice3_DrawPrimitive(dev, D3DPT_TRIANGLELIST, HB_FVF, w, 6, D3DDP_DONOTUPDATEEXTENTS);
    }
    IDirect3DDevice3_SetTexture(dev, 0, t0);
    IDirect3DDevice3_SetTexture(dev, 1, t1);
    if (t0)
        IDirect3DTexture2_Release(t0);
    if (t1)
        IDirect3DTexture2_Release(t1);
    for (int i = NT - 1; i >= 0; i--)
        IDirect3DDevice3_SetTextureStageState(dev, ts[i][0], ts[i][1], st[i]);
    for (int i = NR - 1; i >= 0; i--)
        IDirect3DDevice3_SetRenderState(dev, rs[i][0], sr[i]);
    if (SUCCEEDED(sc))
        IDirect3DDevice3_EndScene(dev);
    if (vpset)
        IDirect3DViewport3_SetViewport2(vp, &old);
    if (vp)
        IDirect3DViewport3_Release(vp);
    IDirect3DDevice3_Release(dev);
    static int once;
    if (!once) {
        once = 1;
        logf("HDTLO: pierwsze rysowanie: hr 0x%08lX, scena 0x%08lX, kafli %d, widok %lu,%lu %lux%lu", hr, sc, nv / 6,
            old.dwX, old.dwY, old.dwWidth, old.dwHeight);
    }
    if (FAILED(hr)) {
        if (++hb.fails > 3)
            hb_off("DrawPrimitive", hr);
        return;
    }
    QueryPerformanceCounter(&b);
    hb.ms += (b.QuadPart - a.QuadPart) * 1000.0 / q.QuadPart;
    hb.frames++;
    DWORD t = GetTickCount();
    if (!hb.t0)
        hb.t0 = t;
    if (t - hb.t0 >= 5000) {
        int n = 0;
        for (int i = 0; i < 640 * 480; i++)
            n += hb.mask[i];
        logf("HDTLO: 5 s: klatek %d, srednio %.2f ms, tlo HD na %d%% ekranu", hb.frames, hb.ms / hb.frames,
            n * 100 / (640 * 480));
        hb.frames = 0;
        hb.ms = 0;
        hb.t0 = t;
    }
}
