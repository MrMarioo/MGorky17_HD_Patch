// Surfaces of ddraw11.h: front and back buffer, depth, textures with their mip levels, plain CPU images.
#pragma once
#define D6_S1(p) ((D6Surf*)((void**)(p)-1))
#define D6_ST(p) ((D6Surf*)((void**)(p)-2))
#define D6_SG(p) ((D6Surf*)((void**)(p)-3))

static void* d6_vt4[45];
static void* d6_vt1[36];
static void* d6_vtt[6];
static void* d6_vtg[5];

static const DDPIXELFORMAT d6_565 = {sizeof(DDPIXELFORMAT), DDPF_RGB, 0, {16}, {0xF800}, {0x7E0}, {0x1F}, {0}};

static DXGI_FORMAT d6_format(const DDPIXELFORMAT* p, int* alpha) {
    static const struct {
        DWORD bits, r, a;
        DXGI_FORMAT f;
    } k[] = {{16, 0xF800, 0, DXGI_FORMAT_B5G6R5_UNORM}, {16, 0x7C00, 0, DXGI_FORMAT_B5G5R5A1_UNORM},
        {16, 0x7C00, 0x8000, DXGI_FORMAT_B5G5R5A1_UNORM}, {16, 0xF00, 0xF000, DXGI_FORMAT_B4G4R4A4_UNORM},
        {32, 0xFF0000, 0, DXGI_FORMAT_B8G8R8X8_UNORM}, {32, 0xFF0000, 0xFF000000, DXGI_FORMAT_B8G8R8A8_UNORM}};

    DWORD a = p->dwFlags & DDPF_ALPHAPIXELS ? p->dwRGBAlphaBitMask : 0;
    if (p->dwFlags & DDPF_RGB)
        for (int i = 0; i < 6; i++)
            if (p->dwRGBBitCount == k[i].bits && p->dwRBitMask == k[i].r && a == k[i].a) {
                *alpha = a != 0;
                return k[i].f;
            }
    return DXGI_FORMAT_UNKNOWN;
}

static D6Surf* d6_surf(int kind, int w, int h, const DDPIXELFORMAT* pf, DWORD caps, DWORD caps2, DWORD flags) {
    D6Surf* s = (D6Surf*)calloc(1, sizeof *s);
    s->v4 = d6_vt4;
    s->v1 = d6_vt1;
    s->vt = d6_vtt;
    s->vg = d6_vtg;
    s->top = s;
    s->ref = 1;
    s->kind = kind;
    s->w = w;
    s->h = h;
    s->pf = *pf;
    s->pf.dwSize = sizeof s->pf;
    s->gen = d6.gen;
    s->bytes = pf->dwFlags & DDPF_ZBUFFER ? pf->dwZBufferBitDepth / 8 : (pf->dwRGBBitCount + 7) / 8;
    s->levels = 1;
    s->caps = caps;
    s->caps2 = caps2;
    s->flags = flags;
    return s;
}

static void d6_free(D6Surf* s) {
    D6_REL(s->srv);
    D6_REL(s->tex);
    if (s->kind == D6_TEX) {
        d6.textures--;
        for (D6Surf* q = s; q; q = q->next)
            d6.bytes -= (__int64)q->w * q->h * q->bytes;
    }
    if (s->zbuf)
        IDirectDrawSurface4_Release((IDirectDrawSurface4*)s->zbuf);
    while (s) {
        D6Surf* n = s->next;
        if (d6.back == s)
            d6.back = NULL;
        free(s->mem);
        free(s);
        s = n;
    }
}

static int d6_texture_make(D6Surf* s, int levels) {
    DXGI_FORMAT f = d6_format(&s->pf, &s->alpha);
    if (f == DXGI_FORMAT_UNKNOWN) {
        d6_missing("format tekstury");
        return 0;
    }
    s->levels = levels;
    s->tex = d6_texture(f, s->w, s->h, levels, 1, D3D11_BIND_SHADER_RESOURCE, D3D11_USAGE_DEFAULT);
    s->srv = d6_srv(s->tex, f, 1);
    if (!s->srv)
        return 0;
    D6Surf* p = s;
    for (int i = 1; i < levels; i++) {
        D6Surf* q = d6_surf(D6_TEX, max(p->w / 2, 1), max(p->h / 2, 1), &s->pf, s->caps, s->caps2, s->flags);
        q->top = s;
        q->level = i;
        q->levels = levels - i;
        q->alpha = s->alpha;
        p->next = q;
        p = q;
    }
    d6.textures++;
    for (p = s; p; p = p->next)
        d6.bytes += (__int64)p->w * p->h * p->bytes;
    return 1;
}

static void d6_describe(const D6Surf* s, DDSURFACEDESC2* d, void* mem) {
    DWORD size = d->dwSize;
    DDSURFACEDESC2 q;
    if (size != sizeof(DDSURFACEDESC2) && size != sizeof(DDSURFACEDESC))
        size = sizeof(DDSURFACEDESC);
    memset(&q, 0, sizeof q);
    q.dwSize = size;
    q.dwFlags = DDSD_CAPS | DDSD_HEIGHT | DDSD_WIDTH | DDSD_PITCH | DDSD_PIXELFORMAT | s->flags;
    q.dwHeight = s->h;
    q.dwWidth = s->w;
    q.lPitch = s->w * s->bytes;
    if (s->kind == D6_TEX && (s->caps & DDSCAPS_MIPMAP)) {
        q.dwFlags |= DDSD_MIPMAPCOUNT;
        q.dwMipMapCount = s->levels;
    }
    if (mem) {
        q.dwFlags |= DDSD_LPSURFACE;
        q.lpSurface = mem;
    }
    q.ddpfPixelFormat = s->pf;
    q.ddsCaps.dwCaps = s->caps;
    q.ddsCaps.dwCaps2 = s->caps2;
    memcpy(d, &q, size);
}

static ULONG d6_addref(D6Surf* s) {
    return InterlockedIncrement(&s->top->ref);
}

static ULONG d6_release(D6Surf* s) {
    D6_IN;
    s = s->top;
    ULONG n = InterlockedDecrement(&s->ref);
    if (!n)
        d6_free(s);
    D6_OUT(n);
}

static HRESULT d6_query(D6Surf* s, REFIID r, void** o) {
    static const DWORD iid[4] = {0x0B2B8630, 0x6C14DB81, 0x93281502, 0x69C11C3E};
    void** p[4] = {(void**)&s->v4, (void**)&s->v1, (void**)&s->vt, (void**)&s->vg};
    *o = NULL;
    for (int i = 0; i < 4; i++)
        if (r->Data1 == iid[i] || (!i && !r->Data1)) {
            *o = p[i];
            d6_addref(s);
            return DD_OK;
        }
    logf("WLASNY: powierzchnia bez interfejsu %08lX", r->Data1);
    return E_NOINTERFACE;
}

static D6API s4_QI(void* p, REFIID r, void** o) {
    return d6_query((D6Surf*)p, r, o);
}

static ULONG STDMETHODCALLTYPE s4_AddRef(void* p) {
    return d6_addref((D6Surf*)p);
}

static ULONG STDMETHODCALLTYPE s4_Release(void* p) {
    return d6_release((D6Surf*)p);
}

static D6API s4_AddAttached(void* p, void* a) {
    D6Surf *s = (D6Surf*)p, *z = (D6Surf*)a;
    if (z->kind != D6_DEPTH) {
        d6_missing("AddAttachedSurface innej powierzchni niz glebia");
        return DDERR_UNSUPPORTED;
    }
    D6_IN;
    z->caps2 = 0;
    z->sent = 1;
    s->zbuf = z;
    d6_addref(z);
    D6_OUT(DD_OK);
}

static D6API s4_GetAttached(void* p, DWORD* caps, void** o) {
    D6Surf *s = (D6Surf*)p, *q = NULL;
    if (*caps & DDSCAPS_ZBUFFER)
        q = s->zbuf;
    else if (s->kind == D6_FRONT || s->kind == D6_TEX)
        q = s->next;
    *o = q;
    if (!q)
        return DDERR_NOTFOUND;
    d6_addref(q);
    return DD_OK;
}

// Reads a level of a texture back; needed only when the game locks one again after its CPU copy was dropped.
static void d6_texture_read(D6Surf* s) {
    D3D11_MAPPED_SUBRESOURCE m;
    D3D11_TEXTURE2D_DESC d;
    ID3D11Texture2D_GetDesc(s->top->tex, &d);
    ID3D11Texture2D* t = d6_texture(d.Format, s->w, s->h, 1, 1, 0, D3D11_USAGE_STAGING);
    if (!t)
        return;
    D6_C(CopySubresourceRegion)(d6.ctx, (ID3D11Resource*)t, 0, 0, 0, 0, (ID3D11Resource*)s->top->tex, s->level, NULL);
    if (!d6_bad("odczyt tekstury", D6_C(Map)(d6.ctx, (ID3D11Resource*)t, 0, D3D11_MAP_READ, 0, &m))) {
        for (int y = 0; y < s->h; y++)
            memcpy(s->mem + y * s->w * s->bytes, (BYTE*)m.pData + y * m.RowPitch, s->w * s->bytes);
        D6_C(Unmap)(d6.ctx, (ID3D11Resource*)t, 0);
    }
    ID3D11Texture2D_Release(t);
}

static BYTE* d6_memory(D6Surf* s) {
    if (s->rt) {
        d6_fetch(s->rt);
        return (BYTE*)s->rt->mem;
    }
    if (!s->mem) {
        s->mem = (BYTE*)calloc(s->h, s->w * s->bytes);
        if (s->mem && s->kind == D6_TEX && s->sent)
            d6_texture_read(s);
    }
    if (s->mem && s->kind == D6_DEPTH && s->sent)
        d6_zfetch((WORD*)s->mem);
    return s->mem;
}

static HRESULT d6_lock(D6Surf* s, const RECT* r, DDSURFACEDESC2* d) {
    D6_IN;
    BYTE* m = d6_memory(s);
    if (!m) {
        logf("WLASNY: brak pamieci na powierzchnie %dx%d", s->w, s->h);
        D6_OUT(DDERR_OUTOFMEMORY);
    }
    d6_describe(s, d, m + (r ? r->top * s->w * s->bytes + r->left * s->bytes : 0));
    D6_OUT(DD_OK);
}

// A texture larger than 256x256 is written once, so its CPU copy goes away: that is what fills the 32-bit address space.
static HRESULT d6_unlock(D6Surf* s) {
    static const RECT all = {0, 0, D6_W, D6_H};
    D6_IN;
    if (s->rt) {
        d6_push(s->rt);
        if (s->kind == D6_FRONT)
            d6_present(s->rt, 0);
    } else if (s->kind == D6_DEPTH && s->sent)
        d6_stretch(NULL, d6.zv, &all, s->mem, s->w * s->bytes, &all);
    else if (s->kind == D6_TEX && s->mem) {
        D6_C(UpdateSubresource)(d6.ctx, (ID3D11Resource*)s->top->tex, s->level, NULL, s->mem, s->w * s->bytes, 0);
        s->sent = 1;
        if (s->top->next || s->w * s->h > 65536) {
            free(s->mem);
            s->mem = NULL;
        }
    }
    D6_OUT(DD_OK);
}

static D6API s4_Lock(void* p, RECT* r, DDSURFACEDESC2* d, DWORD flags, HANDLE e) {
    return d6_lock((D6Surf*)p, r, d);
}

static D6API s4_Unlock(void* p, RECT* r) {
    return d6_unlock((D6Surf*)p);
}

static void d6_copy_cpu(D6Surf* to, const RECT* a, D6Surf* from, const RECT* b) {
    BYTE *x = d6_memory(to), *y = d6_memory(from);
    int w = a->right - a->left, h = a->bottom - a->top, sw = b->right - b->left, sh = b->bottom - b->top;
    if (!x || !y || to->bytes != from->bytes)
        return;
    for (int j = 0; j < h; j++) {
        BYTE* q = x + ((a->top + j) * to->w + a->left) * to->bytes;
        const BYTE* s = y + ((b->top + j * sh / h) * from->w + b->left) * from->bytes;
        if (w == sw)
            memmove(q, s, w * to->bytes);
        else
            for (int i = 0; i < w; i++)
                memcpy(q + i * to->bytes, s + i * sw / w * to->bytes, to->bytes);
    }
}

static HRESULT d6_blit(D6Surf* to, const RECT* a, D6Surf* from, const RECT* b, DWORD flags, const DDBLTFX* fx) {
    RECT ra = {0, 0, to->w, to->h}, rb = {0, 0, 0, 0};
    D6_IN;
    if (a && !(to->kind == D6_FRONT && !d6.full))
        ra = *a;
    if (flags & DDBLT_COLORFILL) {
        DWORD c = fx ? fx->dwFillColor : 0;
        if (to->rt && !a) {
            float f[4] = {(c >> 11 & 31) / 31.f, (c >> 5 & 63) / 63.f, (c & 31) / 31.f, 1};
            D6_C(ClearRenderTargetView)(d6.ctx, to->rt->v, f);
            to->rt->known = 0;
        } else {
            BYTE* m = d6_memory(to);
            for (int y = ra.top; m && y < ra.bottom; y++)
                for (int x = ra.left; x < ra.right; x++)
                    memcpy(m + (y * to->w + x) * to->bytes, &c, to->bytes);
            d6_unlock(to);
        }
        D6_OUT(DD_OK);
    }
    if (!from) {
        d6_missing("Blt bez zrodla");
        D6_OUT(DDERR_UNSUPPORTED);
    }
    rb.right = from->w;
    rb.bottom = from->h;
    if (b)
        rb = *b;
    if (rb.right <= rb.left || rb.bottom <= rb.top || ra.right <= ra.left || ra.bottom <= ra.top)
        D6_OUT(DDERR_INVALIDRECT);
    if (to->kind == D6_FRONT && from->rt)
        d6_present(from->rt, 1);
    else if (to->kind == D6_DEPTH && to->sent && from->mem)
        d6_stretch(NULL, d6.zv, &ra, from->mem, from->w * 2, &rb);
    else if (to->rt && !from->rt && from->mem && from->bytes == 2 && rb.right <= D6_W && rb.bottom <= D6_H) {
        d6_stretch(to->rt->v, NULL, &ra, from->mem, from->w * 2, &rb);
        to->rt->known = 0;
        if (to->kind == D6_FRONT)
            d6_present(to->rt, 0);
    } else {
        d6_copy_cpu(to, &ra, from, &rb);
        d6_unlock(to);
    }
    D6_OUT(DD_OK);
}

static D6API s4_Blt(void* p, RECT* a, void* q, RECT* b, DWORD flags, DDBLTFX* fx) {
    return d6_blit((D6Surf*)p, a, (D6Surf*)q, b, flags, fx);
}

static D6API s4_BltFast(void* p, DWORD x, DWORD y, void* q, RECT* b, DWORD flags) {
    D6Surf* f = (D6Surf*)q;
    RECT s = {0, 0, f->w, f->h}, d;
    if (b)
        s = *b;
    if (flags & ~DDBLTFAST_WAIT)
        d6_missing("BltFast z kolorem klucza");
    d.left = x;
    d.top = y;
    d.right = x + s.right - s.left;
    d.bottom = y + s.bottom - s.top;
    return d6_blit((D6Surf*)p, &d, f, &s, 0, NULL);
}

static D6API s4_Flip(void* p, void* q, DWORD flags) {
    D6Surf *f = (D6Surf*)p, *b = f->next;
    if (!f->rt || !b)
        return DDERR_NOTFLIPPABLE;
    D6_IN;
    D6Target* t = f->rt;
    f->rt = b->rt;
    b->rt = t;
    d6_present(f->rt, 1);
    D6_OUT(DD_OK);
}

static D6API s4_GetCaps(void* p, DWORD* c) {
    c[0] = ((D6Surf*)p)->caps;
    c[1] = ((D6Surf*)p)->caps2;
    c[2] = c[3] = 0;
    return DD_OK;
}

static D6API s4_GetPixelFormat(void* p, DDPIXELFORMAT* f) {
    *f = ((D6Surf*)p)->pf;
    return DD_OK;
}

static D6API s4_GetSurfaceDesc(void* p, DDSURFACEDESC2* d) {
    d6_describe((D6Surf*)p, d, NULL);
    return DD_OK;
}

static D6API s4_GetDDInterface(void* p, void** o);

static D6API s4_GetPalette(void* p, void** o) {
    *o = NULL;
    return DDERR_NOPALETTEATTACHED;
}

static D6API s4_Good(void* p) {
    return DD_OK;
}

static D6API s4_Good2(void* p, DWORD a) {
    return DD_OK;
}

D6_NO2(s4_AddOverlayDirtyRect)
D6_NO4(s4_BltBatch)
D6_NO3(s4_DeleteAttached)
D6_NO3(s4_EnumAttached)
D6_NO4(s4_EnumOverlay)
D6_NO2(s4_GetClipper)
D6_NO3(s4_GetColorKey)
D6_NO2(s4_GetDC)
D6_NO3(s4_GetOverlayPosition)
D6_NO3(s4_Initialize)
D6_NO2(s4_ReleaseDC)
D6_NO3(s4_SetColorKey)
D6_NO3(s4_SetOverlayPosition)
D6_NO2(s4_SetPalette)
D6_NO6(s4_UpdateOverlay)
D6_NO2(s4_UpdateOverlayDisplay)
D6_NO3(s4_UpdateOverlayZOrder)
D6_NO3(s4_SetSurfaceDesc)
D6_NO5(s4_SetPrivateData)
D6_NO4(s4_GetPrivateData)
D6_NO2(s4_FreePrivateData)
D6_NO2(s4_GetUniqueness)
D6_NO1(s4_ChangeUniqueness)

// A texture kept over a reset of the card is gone; its owner makes it again.
static D6API s4_IsLost(void* a) {
    D6Surf* s = (D6Surf*)a;
    return s->kind == D6_TEX && s->gen != d6.gen ? DDERR_SURFACELOST : DD_OK;
}

static void* d6_vt4[45] = {(void*)s4_QI, (void*)s4_AddRef, (void*)s4_Release, (void*)s4_AddAttached,
    (void*)s4_AddOverlayDirtyRect, (void*)s4_Blt, (void*)s4_BltBatch, (void*)s4_BltFast, (void*)s4_DeleteAttached,
    (void*)s4_EnumAttached, (void*)s4_EnumOverlay, (void*)s4_Flip, (void*)s4_GetAttached, (void*)s4_Good2,
    (void*)s4_GetCaps, (void*)s4_GetClipper, (void*)s4_GetColorKey, (void*)s4_GetDC, (void*)s4_Good2,
    (void*)s4_GetOverlayPosition, (void*)s4_GetPalette, (void*)s4_GetPixelFormat, (void*)s4_GetSurfaceDesc,
    (void*)s4_Initialize, (void*)s4_IsLost, (void*)s4_Lock, (void*)s4_ReleaseDC, (void*)s4_Good, (void*)s4_Good2,
    (void*)s4_SetColorKey, (void*)s4_SetOverlayPosition, (void*)s4_SetPalette, (void*)s4_Unlock,
    (void*)s4_UpdateOverlay, (void*)s4_UpdateOverlayDisplay, (void*)s4_UpdateOverlayZOrder, (void*)s4_GetDDInterface,
    (void*)s4_Good2, (void*)s4_Good2, (void*)s4_SetSurfaceDesc, (void*)s4_SetPrivateData, (void*)s4_GetPrivateData,
    (void*)s4_FreePrivateData, (void*)s4_GetUniqueness, (void*)s4_ChangeUniqueness};

static D6API s1_QI(void* p, REFIID r, void** o) {
    return d6_query(D6_S1(p), r, o);
}

static ULONG STDMETHODCALLTYPE s1_AddRef(void* p) {
    return d6_addref(D6_S1(p));
}

static ULONG STDMETHODCALLTYPE s1_Release(void* p) {
    return d6_release(D6_S1(p));
}

static D6API s1_Blt(void* p, RECT* a, void* q, RECT* b, DWORD flags, DDBLTFX* fx) {
    return d6_blit(D6_S1(p), a, q ? D6_S1(q) : NULL, b, flags, fx);
}

static D6API s1_BltFast(void* p, DWORD x, DWORD y, void* q, RECT* b, DWORD flags) {
    return s4_BltFast(D6_S1(p), x, y, D6_S1(q), b, flags);
}

static D6API s1_GetAttached(void* p, DWORD* caps, void** o) {
    HRESULT hr = s4_GetAttached(D6_S1(p), caps, o);
    if (SUCCEEDED(hr))
        *o = &((D6Surf*)*o)->v1;
    return hr;
}

static D6API s1_GetCaps(void* p, DWORD* c) {
    *c = D6_S1(p)->caps;
    return DD_OK;
}

static D6API s1_GetPixelFormat(void* p, DDPIXELFORMAT* f) {
    return s4_GetPixelFormat(D6_S1(p), f);
}

static D6API s1_GetSurfaceDesc(void* p, DDSURFACEDESC2* d) {
    return s4_GetSurfaceDesc(D6_S1(p), d);
}

static D6API s1_Lock(void* p, RECT* r, DDSURFACEDESC2* d, DWORD flags, HANDLE e) {
    return d6_lock(D6_S1(p), r, d);
}

static D6API s1_Unlock(void* p, void* m) {
    return d6_unlock(D6_S1(p));
}

D6_NO2(s1_AddAttached)
D6_NO3(s1_Flip)
D6_NO2(s1_GetDC)
D6_NO2(s1_GetClipper)
D6_NO3(s1_GetColorKey)
D6_NO3(s1_SetColorKey)
D6_NO2(s1_SetPalette)

static void* d6_vt1[36] = {(void*)s1_QI, (void*)s1_AddRef, (void*)s1_Release, (void*)s1_AddAttached,
    (void*)s4_AddOverlayDirtyRect, (void*)s1_Blt, (void*)s4_BltBatch, (void*)s1_BltFast, (void*)s4_DeleteAttached,
    (void*)s4_EnumAttached, (void*)s4_EnumOverlay, (void*)s1_Flip, (void*)s1_GetAttached, (void*)s4_Good2,
    (void*)s1_GetCaps, (void*)s1_GetClipper, (void*)s1_GetColorKey, (void*)s1_GetDC, (void*)s4_Good2,
    (void*)s4_GetOverlayPosition, (void*)s4_GetPalette, (void*)s1_GetPixelFormat, (void*)s1_GetSurfaceDesc,
    (void*)s4_Initialize, (void*)s4_Good, (void*)s1_Lock, (void*)s4_ReleaseDC, (void*)s4_Good, (void*)s4_Good2,
    (void*)s1_SetColorKey, (void*)s4_SetOverlayPosition, (void*)s1_SetPalette, (void*)s1_Unlock,
    (void*)s4_UpdateOverlay, (void*)s4_UpdateOverlayDisplay, (void*)s4_UpdateOverlayZOrder};

static D6API t2_QI(void* p, REFIID r, void** o) {
    return d6_query(D6_ST(p), r, o);
}

static ULONG STDMETHODCALLTYPE t2_AddRef(void* p) {
    return d6_addref(D6_ST(p));
}

static ULONG STDMETHODCALLTYPE t2_Release(void* p) {
    return d6_release(D6_ST(p));
}

D6_NO3(t2_GetHandle)
D6_NO3(t2_PaletteChanged)
D6_NO2(t2_Load)

static void* d6_vtt[6] = {
    (void*)t2_QI, (void*)t2_AddRef, (void*)t2_Release, (void*)t2_GetHandle, (void*)t2_PaletteChanged, (void*)t2_Load};

static D6API g_QI(void* p, REFIID r, void** o) {
    return d6_query(D6_SG(p), r, o);
}

static ULONG STDMETHODCALLTYPE g_AddRef(void* p) {
    return d6_addref(D6_SG(p));
}

static ULONG STDMETHODCALLTYPE g_Release(void* p) {
    return d6_release(D6_SG(p));
}

static D6API g_Get(void* p, DWORD flags, void* r) {
    memcpy(r, d6.gamma, sizeof d6.gamma);
    return DD_OK;
}

static D6API g_Set(void* p, DWORD flags, const void* r) {
    D6_IN;
    memcpy(d6.gamma, r, sizeof d6.gamma);
    d6_ramp();
    logf("WLASNY: gamma, srodek zakresu %u z 32896", d6.gamma[1][128]);
    D6_OUT(DD_OK);
}

static void* d6_vtg[5] = {(void*)g_QI, (void*)g_AddRef, (void*)g_Release, (void*)g_Get, (void*)g_Set};

static HRESULT d6_create_surface(const DDSURFACEDESC2* d, D6Surf** o) {
    enum { VID = DDSCAPS_VIDEOMEMORY | DDSCAPS_LOCALVIDMEM };

    DWORD c = d->ddsCaps.dwCaps, c2 = d->dwSize == sizeof(DDSURFACEDESC2) ? d->ddsCaps.dwCaps2 : 0;
    const DDPIXELFORMAT* pf = d->dwFlags & DDSD_PIXELFORMAT ? &d->ddpfPixelFormat : &d6_565;
    D6Surf* s;
    *o = NULL;
    if (c & DDSCAPS_PRIMARYSURFACE) {
        int flip = (c & DDSCAPS_FLIP) != 0;
        d6_rescale();
        s = d6_surf(D6_FRONT, D6_W, D6_H, &d6_565, c | VID | DDSCAPS_VISIBLE | (flip ? DDSCAPS_FRONTBUFFER : 0), 0, 0);
        s->rt = &d6.tg[0];
        s->rt->known = 0;
        if (flip) {
            s->next = d6_surf(D6_BACK, D6_W, D6_H, &d6_565,
                VID | DDSCAPS_BACKBUFFER | DDSCAPS_FLIP | DDSCAPS_COMPLEX | DDSCAPS_3DDEVICE, 0, 0);
            s->next->top = s;
        }
    } else if (c & DDSCAPS_ZBUFFER) {
        if (pf->dwZBufferBitDepth != 16 || d->dwWidth != D6_W || d->dwHeight != D6_H)
            return d6_missing("inna glebia niz 640x480 16 bitow"), DDERR_INVALIDPIXELFORMAT;
        s = d6_surf(D6_DEPTH, D6_W, D6_H, pf, c | VID, 0, 0);
        s->mem = (BYTE*)calloc(D6_W * D6_H, 2);
    } else if (c & DDSCAPS_TEXTURE) {
        int n = d->dwFlags & DDSD_MIPMAPCOUNT ? d->dwMipMapCount : 1;
        s = d6_surf(D6_TEX, d->dwWidth, d->dwHeight, pf, c | DDSCAPS_SYSTEMMEMORY, c2, 0);
        if (!d6_texture_make(s, n ? n : 1)) {
            free(s);
            return DDERR_INVALIDPIXELFORMAT;
        }
    } else if (c & DDSCAPS_3DDEVICE)
        s = d6_surf(D6_BACK, D6_W, D6_H, &d6_565, c | VID, 0, 0);
    else {
        s = d6_surf(D6_PLAIN, d->dwWidth, d->dwHeight, pf, c & DDSCAPS_SYSTEMMEMORY ? c : c | VID, c2, 0);
        s->mem = (BYTE*)calloc(s->h, s->w * s->bytes);
    }
    D6Surf* b = s->kind == D6_BACK ? s : s->kind == D6_FRONT ? s->next : NULL;
    if (b) {
        static const float black[4] = {0, 0, 0, 1};
        b->rt = &d6.tg[1];
        d6.back = b;
        for (int i = 0; i < 2; i++) {
            d6.tg[i].known = 0;
            D6_C(ClearRenderTargetView)(d6.ctx, d6.tg[i].v, black);
        }
        D6_C(ClearDepthStencilView)(d6.ctx, d6.zv, D3D11_CLEAR_DEPTH, 1, 0);
        d6_home();
    }
    *o = s;
    return DD_OK;
}
