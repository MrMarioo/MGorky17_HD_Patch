// Redirects the two per-frame back buffer locks to system memory and submits the result as textures.
// Background (before 3D): RGB565 texture. Panel (after 3D): ARGB8888 texture, alpha = coverage, black with partial alpha = darkening.
#include <emmintrin.h>
#define U2_KEY 0xF81F
static __declspec(align(16)) WORD u2_bg[480][640], u2_bgp[480][640], u2_ui[480][640], u2_uip[480][640];
static BYTE u2_dim[480][640], u2_dimp[480][640];
static BYTE u2_dimrow[480], u2_dimrowp[480];
static IDirectDrawSurface4 *u2_sb, *u2_su;
static IDirect3DTexture2 *u2_tb, *u2_tu;
static int u2_valb, u2_valu, u2_rows, u2_top, u2_bot;
// 0x41BD00 keeps 1/2, 5/8 or 3/4 of the pixel below; as black over the picture that is alpha 1/2, 3/8, 1/4.
static const DWORD u2_alpha[4] = {0, 0x80000000, 0x60000000, 0x40000000};

static HRESULT u2_make(IDirectDraw4* dd, DWORD bpp, DWORD caps2, IDirectDrawSurface4** s, IDirect3DTexture2** t) {
    static const GUID T2 = {0x93281502, 0x8cf8, 0x11d0, {0x89, 0xab, 0x00, 0xa0, 0xc9, 0x05, 0x41, 0x29}};
    HRESULT hr;
    DDSURFACEDESC2 d;
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT;
    d.dwWidth = 1024;
    d.dwHeight = 512;
    d.ddsCaps.dwCaps = DDSCAPS_TEXTURE;
    d.ddsCaps.dwCaps2 = caps2;
    if (!(caps2 & DDSCAPS2_TEXTUREMANAGE))
        d.ddsCaps.dwCaps |= DDSCAPS_VIDEOMEMORY;
    d.ddpfPixelFormat.dwSize = 32;
    d.ddpfPixelFormat.dwFlags = DDPF_RGB | (bpp == 32 ? DDPF_ALPHAPIXELS : 0);
    d.ddpfPixelFormat.dwRGBBitCount = bpp;
    if (bpp == 32) {
        d.ddpfPixelFormat.dwRBitMask = 0xFF0000;
        d.ddpfPixelFormat.dwGBitMask = 0xFF00;
        d.ddpfPixelFormat.dwBBitMask = 0xFF;
        d.ddpfPixelFormat.dwRGBAlphaBitMask = 0xFF000000;
    } else {
        d.ddpfPixelFormat.dwRBitMask = 0xF800;
        d.ddpfPixelFormat.dwGBitMask = 0x7E0;
        d.ddpfPixelFormat.dwBBitMask = 0x1F;
    }
    if (FAILED(hr = IDirectDraw4_CreateSurface(dd, &d, s, NULL)))
        return hr;
    return IDirectDrawSurface4_QueryInterface(*s, &T2, (void**)t);
}

static HRESULT u2_quad(IDirect3DDevice3* dev, IDirect3DTexture2* t, int y0, int y1, int blend) {
    static const DWORD rs[][2] = {{D3DRENDERSTATE_ZENABLE, 0}, {D3DRENDERSTATE_ZWRITEENABLE, 0},
        {D3DRENDERSTATE_ALPHABLENDENABLE, 0}, {D3DRENDERSTATE_SRCBLEND, D3DBLEND_SRCALPHA},
        {D3DRENDERSTATE_DESTBLEND, D3DBLEND_INVSRCALPHA}, {D3DRENDERSTATE_CULLMODE, D3DCULL_NONE},
        {D3DRENDERSTATE_ALPHATESTENABLE, 0}, {D3DRENDERSTATE_FOGENABLE, 0}, {D3DRENDERSTATE_FILLMODE, D3DFILL_SOLID},
        {D3DRENDERSTATE_SPECULARENABLE, 0}, {D3DRENDERSTATE_COLORKEYENABLE, 0}, {D3DRENDERSTATE_STENCILENABLE, 0},
        {D3DRENDERSTATE_WRAP0, 0}};
    static const DWORD ts[][3] = {{0, D3DTSS_COLOROP, D3DTOP_SELECTARG1}, {0, D3DTSS_COLORARG1, D3DTA_TEXTURE},
        {0, D3DTSS_ALPHAOP, D3DTOP_SELECTARG1}, {0, D3DTSS_ALPHAARG1, D3DTA_TEXTURE}, {0, D3DTSS_TEXCOORDINDEX, 0},
        {0, D3DTSS_ADDRESSU, D3DTADDRESS_CLAMP}, {0, D3DTSS_ADDRESSV, D3DTADDRESS_CLAMP},
        {0, D3DTSS_MAGFILTER, D3DTFG_POINT}, {0, D3DTSS_MINFILTER, D3DTFN_POINT}, {0, D3DTSS_MIPFILTER, D3DTFP_NONE},
        {1, D3DTSS_COLOROP, D3DTOP_DISABLE}, {1, D3DTSS_ALPHAOP, D3DTOP_DISABLE}};

    enum { NR = sizeof rs / sizeof rs[0], NT = sizeof ts / sizeof ts[0] };

    DWORD sr[NR], st[NT];
    IDirect3DTexture2* t0 = NULL;
    HRESULT sc = IDirect3DDevice3_BeginScene(dev);
    for (int i = 0; i < NR; i++) {
        IDirect3DDevice3_GetRenderState(dev, rs[i][0], &sr[i]);
        IDirect3DDevice3_SetRenderState(dev, rs[i][0], i == 2 ? blend : rs[i][1]);
    }
    for (int i = 0; i < NT; i++) {
        IDirect3DDevice3_GetTextureStageState(dev, ts[i][0], ts[i][1], &st[i]);
        IDirect3DDevice3_SetTextureStageState(dev, ts[i][0], ts[i][1], ts[i][2]);
    }
    IDirect3DDevice3_GetTexture(dev, 0, &t0);
    IDirect3DDevice3_SetTexture(dev, 0, t);
    D3DTLVERTEX v[4];
    memset(v, 0, sizeof v);
    for (int i = 0; i < 4; i++) {
        float x = i & 1 ? 640.f : 0, y = (float)(i & 2 ? y1 : y0);
        v[i].sx = x - .5f;
        v[i].sy = y - .5f;
        v[i].rhw = 1;
        v[i].color = 0xFFFFFFFF;
        v[i].tu = x / 1024;
        v[i].tv = y / 512;
    }
    HRESULT hr =
        IDirect3DDevice3_DrawPrimitive(dev, D3DPT_TRIANGLESTRIP, D3DFVF_TLVERTEX, v, 4, D3DDP_DONOTUPDATEEXTENTS);
    IDirect3DDevice3_SetTexture(dev, 0, t0);
    if (t0)
        IDirect3DTexture2_Release(t0);
    for (int i = NT - 1; i >= 0; i--)
        IDirect3DDevice3_SetTextureStageState(dev, ts[i][0], ts[i][1], st[i]);
    for (int i = NR - 1; i >= 0; i--)
        IDirect3DDevice3_SetRenderState(dev, rs[i][0], sr[i]);
    if (SUCCEEDED(sc))
        IDirect3DDevice3_EndScene(dev);
    return hr;
}

static HRESULT u2_lock(IDirectDrawSurface4* s, int y0, int y1, DDSURFACEDESC2* d) {
    RECT r = {0, y0, 640, y1};
    memset(d, 0, sizeof *d);
    d->dwSize = sizeof *d;
    return IDirectDrawSurface4_Lock(s, &r, d, DDLOCK_WAIT | DDLOCK_WRITEONLY, NULL);
}

static HRESULT u2_submit_bg(IDirect3DDevice3* dev, int all) {
    int a = 480, b = 0;
    for (int y = 0; y < 480; y++)
        if (all || !u2_valb || memcmp(u2_bg[y], u2_bgp[y], 1280)) {
            if (y < a)
                a = y;
            b = y + 1;
            memcpy(u2_bgp[y], u2_bg[y], 1280);
        }
    u2_rows = b > a ? b - a : 0;
    if (b > a) {
        DDSURFACEDESC2 d;
        HRESULT hr = u2_lock(u2_sb, a, b, &d);
        if (FAILED(hr))
            return hr;
        for (int y = a; y < b; y++)
            memcpy((BYTE*)d.lpSurface + (y - a) * d.lPitch, u2_bg[y], 1280);
        IDirectDrawSurface4_Unlock(u2_sb, NULL);
    }
    u2_valb = 1;
    return u2_quad(dev, u2_tb, 0, 480, 0);
}

static void u2_begin_ui(void) {
    __m128i k = _mm_set1_epi16((short)U2_KEY);
    __m128i* p = (__m128i*)u2_ui;
    for (int i = 0; i < 640 * 480 / 8; i++)
        _mm_store_si128(p + i, k);
    for (int y = 0; y < 480; y++)
        if (u2_dimrow[y]) {
            memset(u2_dim[y], 0, 640);
            u2_dimrow[y] = 0;
        }
}

static int u2_empty(int y) {
    if (u2_dimrow[y])
        return 0;
    __m128i k = _mm_set1_epi16((short)U2_KEY), a = _mm_set1_epi16(-1);
    const __m128i* p = (const __m128i*)u2_ui[y];
    for (int i = 0; i < 80; i++)
        a = _mm_and_si128(a, _mm_cmpeq_epi16(p[i], k));
    return _mm_movemask_epi8(a) == 0xFFFF;
}

static void u2_conv(DWORD* o, int y) {
    const __m128i K = _mm_set1_epi16((short)U2_KEY), F = _mm_set1_epi16(-1);
    const WORD* s = u2_ui[y];
    for (int x = 0; x < 640; x += 8) {
        __m128i c = _mm_load_si128((const __m128i*)(s + x)), m = _mm_xor_si128(_mm_cmpeq_epi16(c, K), F);
        __m128i r = _mm_srli_epi16(c, 11), g = _mm_and_si128(_mm_srli_epi16(c, 5), _mm_set1_epi16(63)),
                b = _mm_and_si128(c, _mm_set1_epi16(31));
        r = _mm_or_si128(_mm_slli_epi16(r, 3), _mm_srli_epi16(r, 2));
        g = _mm_or_si128(_mm_slli_epi16(g, 2), _mm_srli_epi16(g, 4));
        b = _mm_or_si128(_mm_slli_epi16(b, 3), _mm_srli_epi16(b, 2));
        __m128i gb = _mm_and_si128(_mm_or_si128(_mm_slli_epi16(g, 8), b), m),
                ar = _mm_and_si128(_mm_or_si128(r, _mm_set1_epi16((short)0xFF00)), m);
        _mm_storeu_si128((__m128i*)(o + x), _mm_unpacklo_epi16(gb, ar));
        _mm_storeu_si128((__m128i*)(o + x + 4), _mm_unpackhi_epi16(gb, ar));
    }
    if (u2_dimrow[y])
        for (int x = 0; x < 640; x++)
            if (u2_dim[y][x] && s[x] == U2_KEY)
                o[x] = u2_alpha[u2_dim[y][x]];
}

static HRESULT u2_submit_ui(IDirect3DDevice3* dev, int all) {
    int a = 480, b = 0, t = 480, e = 0;
    for (int y = 0; y < 480; y++) {
        int dim = u2_dimrow[y] | u2_dimrowp[y];
        if (all || !u2_valu || memcmp(u2_ui[y], u2_uip[y], 1280) || (dim && memcmp(u2_dim[y], u2_dimp[y], 640))) {
            if (y < a)
                a = y;
            b = y + 1;
            memcpy(u2_uip[y], u2_ui[y], 1280);
            if (dim) {
                memcpy(u2_dimp[y], u2_dim[y], 640);
            }
        }
        u2_dimrowp[y] = u2_dimrow[y];
        if (!u2_empty(y)) {
            if (y < t)
                t = y;
            e = y + 1;
        }
    }
    u2_rows = b > a ? b - a : 0;
    if (b > a) {
        DDSURFACEDESC2 d;
        HRESULT hr = u2_lock(u2_su, a, b, &d);
        if (FAILED(hr))
            return hr;
        for (int y = a; y < b; y++)
            u2_conv((DWORD*)((BYTE*)d.lpSurface + (y - a) * d.lPitch), y);
        IDirectDrawSurface4_Unlock(u2_su, NULL);
    }
    u2_valu = 1;
    return e > t ? u2_quad(dev, u2_tu, t, e, 1) : S_OK;
}

// Writes the redirected buffers through a real lock when the texture path fails.
static HRESULT u2_fallback(IDirectDrawSurface4* s, int ui) {
    DDSURFACEDESC2 d;
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    HRESULT hr = IDirectDrawSurface4_Lock(s, NULL, &d, ui ? DDLOCK_WAIT : DDLOCK_WAIT | DDLOCK_WRITEONLY, NULL);
    if (FAILED(hr))
        return hr;
    for (int y = 0; y < 480; y++) {
        WORD* o = (WORD*)((BYTE*)d.lpSurface + y * d.lPitch);
        if (!ui) {
            memcpy(o, u2_bg[y], 1280);
            continue;
        }
        for (int x = 0; x < 640; x++)
            if (u2_ui[y][x] != U2_KEY)
                o[x] = u2_ui[y][x];
            else if (u2_dimrow[y] && u2_dim[y][x]) {
                int l = u2_dim[y][x];
                WORD c = o[x];
                o[x] = (WORD)(((c >> 1) & 0x7BEF) + (l == 2 ? (c >> 3) & 0x18E3 : l == 3 ? (c >> 2) & 0x39E7 : 0));
            }
    }
    u2_valb = u2_valu = 0;
    return IDirectDrawSurface4_Unlock(s, NULL);
}
