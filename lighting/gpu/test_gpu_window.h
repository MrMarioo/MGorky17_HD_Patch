// Shared by test_gpu.c and test_gpu_game.c: a DirectDraw/Direct3D 6 window through dgVoodoo set up like the game's, recorded frames, pictures of the render target.
static const GUID I_DD4 = {0x9c59509a, 0x39bd, 0x11d1, {0x8c, 0x4a, 0x00, 0xc0, 0x4f, 0xd9, 0x30, 0xc5}},
                  I_D3D3 = {0xbb223240, 0xe72b, 0x11d0, {0xa9, 0xb4, 0x00, 0xaa, 0x00, 0xc0, 0x99, 0x3e}},
                  I_HAL = {0x84e63de0, 0x46aa, 0x11cf, {0x81, 0x6f, 0x00, 0x00, 0xc0, 0x20, 0x15, 0x6e}};
#define CK(x)                                                                                                          \
    do {                                                                                                               \
        HRESULT _h = (x);                                                                                              \
        if (FAILED(_h)) {                                                                                              \
            logf("BLAD linia %d: 0x%08lX", __LINE__, _h);                                                              \
            return 1;                                                                                                  \
        }                                                                                                              \
    } while (0)

static HRESULT CALLBACK zf(DDPIXELFORMAT* p, void* u) {
    if (p->dwFlags == DDPF_ZBUFFER && p->dwZBufferBitDepth == 16) {
        *(DDPIXELFORMAT*)u = *p;
        return 0;
    }
    return 1;
}

static void shot(HWND w, const char* n) {
    RECT r;
    GetClientRect(w, &r);
    POINT o = {0, 0};
    ClientToScreen(w, &o);
    HDC s = GetDC(NULL), m = CreateCompatibleDC(s);
    BITMAPINFO b;
    memset(&b, 0, sizeof b);
    b.bmiHeader.biSize = 40;
    b.bmiHeader.biWidth = r.right;
    b.bmiHeader.biHeight = -r.bottom;
    b.bmiHeader.biPlanes = 1;
    b.bmiHeader.biBitCount = 32;
    void* p;
    HBITMAP h = CreateDIBSection(s, &b, 0, &p, NULL, 0);
    SelectObject(m, h);
    BitBlt(m, 0, 0, r.right, r.bottom, s, o.x, o.y, SRCCOPY);
    GdiFlush();
    BITMAPFILEHEADER f = {0x4D42, 54 + r.right * r.bottom * 4, 0, 0, 54};
    FILE* q = fopen(n, "wb");
    fwrite(&f, 14, 1, q);
    fwrite(&b, 40, 1, q);
    fwrite(p, 4, r.right * r.bottom, q);
    fclose(q);
    DeleteObject(h);
    DeleteDC(m);
    ReleaseDC(NULL, s);
}

// Saves dgVoodoo's current render target, resolved, as a 32-bit BMP.
static void target(IDirect3DDevice3* dev, const char* n) {
    if (!gd.n)
        return;
    ID3D11Device* D = gd.dev[gd.n - 1];
    ID3D11DeviceContext* x;
    IDirect3DDevice3_BeginScene(dev);
    gd_touch(dev);
    IDirect3DDevice3_EndScene(dev);
    ID3D11Device_GetImmediateContext(D, &x);
    ID3D11RenderTargetView* v = NULL;
    GD_C(OMGetRenderTargets)(x, 1, &v, NULL);
    if (!v) {
        logf("cel: brak");
        ID3D11DeviceContext_Release(x);
        return;
    }
    ID3D11Resource* r;
    ID3D11RenderTargetView_GetResource(v, &r);
    D3D11_TEXTURE2D_DESC d;
    ID3D11Texture2D_GetDesc((ID3D11Texture2D*)r, &d);
    if (d.Format == DXGI_FORMAT_R8G8B8A8_TYPELESS)
        d.Format = DXGI_FORMAT_R8G8B8A8_UNORM;
    if (d.Format == DXGI_FORMAT_B8G8R8A8_TYPELESS)
        d.Format = DXGI_FORMAT_B8G8R8A8_UNORM;
    D3D11_TEXTURE2D_DESC e = d;
    e.SampleDesc.Count = 1;
    e.SampleDesc.Quality = 0;
    e.BindFlags = 0;
    e.MiscFlags = 0;
    e.Usage = D3D11_USAGE_DEFAULT;
    e.CPUAccessFlags = 0;
    ID3D11Texture2D *a = NULL, *s = NULL;
    ID3D11Device_CreateTexture2D(D, &e, NULL, &a);
    e.Usage = D3D11_USAGE_STAGING;
    e.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
    ID3D11Device_CreateTexture2D(D, &e, NULL, &s);
    if (d.SampleDesc.Count > 1)
        GD_C(ResolveSubresource)(x, (ID3D11Resource*)a, 0, r, 0, d.Format);
    else
        GD_C(CopyResource)(x, (ID3D11Resource*)a, r);
    GD_C(CopyResource)(x, (ID3D11Resource*)s, (ID3D11Resource*)a);
    D3D11_MAPPED_SUBRESOURCE m;
    if (SUCCEEDED(GD_C(Map)(x, (ID3D11Resource*)s, 0, D3D11_MAP_READ, 0, &m))) {
        BITMAPINFOHEADER b = {40, d.Width, -(int)d.Height, 1, 32};
        BITMAPFILEHEADER f = {0x4D42, 54 + d.Width * d.Height * 4, 0, 0, 54};
        FILE* q = fopen(n, "wb");
        fwrite(&f, 14, 1, q);
        fwrite(&b, 40, 1, q);
        static BYTE row[4 * 8192];
        int sw = d.Format == DXGI_FORMAT_R8G8B8A8_UNORM;
        for (UINT y = 0; y < d.Height; y++) {
            memcpy(row, (BYTE*)m.pData + y * m.RowPitch, d.Width * 4);
            if (sw)
                for (UINT i = 0; i < d.Width; i++) {
                    BYTE t = row[i * 4];
                    row[i * 4] = row[i * 4 + 2];
                    row[i * 4 + 2] = t;
                }
            fwrite(row, 4, d.Width, q);
        }
        fclose(q);
        GD_C(Unmap)(x, (ID3D11Resource*)s, 0);
    }
    ID3D11Texture2D_Release(a);
    ID3D11Texture2D_Release(s);
    ID3D11Resource_Release(r);
    ID3D11RenderTargetView_Release(v);
    ID3D11DeviceContext_Release(x);
}

static float* kv;
static DWORD* ki;
static int knv, kni, knc;
static float kC[16][4];
static WORD* bgf;
static int bgw;

static int klatka(const char* n) {
    free(kv);
    free(ki);
    FILE* m = fopen(n, "rb");
    int h[6];
    if (!m || fread(h, 4, 6, m) != 6)
        return 0;
    knv = h[3];
    kni = h[4];
    knc = h[5];
    kv = malloc(knv * 16);
    ki = malloc(kni * 4);
    fread(kv, 16, knv, m);
    fread(ki, 4, kni, m);
    fread(kC, 16, 16, m);
    fclose(m);
    return 1;
}

static int tlo(const char* n, int w) {
    free(bgf);
    FILE* f = fopen(n, "rb");
    if (!f)
        return 0;
    fseek(f, 0, SEEK_END);
    long s = ftell(f);
    rewind(f);
    bgf = malloc(s);
    fread(bgf, 1, s, f);
    fclose(f);
    bgw = w;
    return 1;
}

static void wait_ms(double ms) {
    double t = gd_ms();
    while (gd_ms() - t < ms)
        ;
}

static int g_enum;
static HRESULT(WINAPI* p_ddc)(GUID*, IDirectDraw**, IUnknown*);
static GUID g_last;
static int g_haslast;

static BOOL CALLBACK en(GUID* g, char* a, char* b, void* c) {
    IDirectDraw* d = NULL;
    HRESULT hr = p_ddc(g, &d, NULL);
    logf("ekran %s: 0x%08lX", a, hr);
    if (g && !g_haslast) {
        g_last = *g;
        g_haslast = 1;
    }
    if (d)
        IDirectDraw_Release(d);
    return TRUE;
}

static HWND g_w;
static RECT g_r = {0, 0, 1920, 1440};
static IDirectDraw4* dd;
static IDirect3DDevice3* dev;
static IDirectDrawSurface4 *pr, *bk;
// OKNO=1: an ordinary maximised window for a person to look at. Closing it ends the program.
static int g_podg;

static void okno_miejsce(void) {
    RECT c;
    POINT p = {0, 0};
    GetClientRect(g_w, &c);
    ClientToScreen(g_w, &p);
    int w = c.right, h = c.bottom;
    if (w < 64 || h < 48)
        return;
    if (w * 3 > h * 4)
        w = h * 4 / 3;
    else
        h = w * 3 / 4;
    g_r.left = p.x + (c.right - w) / 2;
    g_r.top = p.y + (c.bottom - h) / 2;
    g_r.right = g_r.left + w;
    g_r.bottom = g_r.top + h;
}

static int okno(int fs) {
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = DefWindowProcA;
    wc.lpszClassName = "t";
    wc.hInstance = GetModuleHandle(NULL);
    RegisterClassA(&wc);
    HWND w = g_w = CreateWindowExA(fs ? WS_EX_TOPMOST : WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, "t", "test gpu",
        fs ? WS_POPUP | WS_VISIBLE : WS_POPUP, 0, 0, fs ? g_r.right : 640, fs ? g_r.bottom : 480, NULL, NULL,
        wc.hInstance, NULL);
    if (!fs)
        SetWindowPos(w, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
    if (!fs && getenv("OKNO")) {
        DestroyWindow(w);
        wc.lpszClassName = "podglad";
        wc.hbrBackground = (HBRUSH)GetStockObject(BLACK_BRUSH);
        wc.hCursor = LoadCursorA(NULL, IDC_ARROW);
        RegisterClassA(&wc);
        g_podg = 1;
        w = g_w =
            CreateWindowExA(0, "podglad", "Podglad swiatla: strzalki przesuwaja, spacja = nastepna plansza, Esc zamyka",
                WS_OVERLAPPEDWINDOW, 60, 60, 1280, 1000, NULL, NULL, wc.hInstance, NULL);
        ShowWindow(w, SW_SHOWMAXIMIZED);
        UpdateWindow(w);
        okno_miejsce();
    }
    IDirectDraw* d1;
    IDirect3D3* d3;
    IDirectDrawSurface4* zb;
    IDirect3DViewport3* vp;
    DDSURFACEDESC2 d;
    HMODULE L = LoadLibraryA(".\\DDraw.dll");
    p_ddc = (void*)GetProcAddress(L, "DirectDrawCreate");
    typedef HRESULT(WINAPI * DE)(LPDDENUMCALLBACKA, void*);
    ((DE)GetProcAddress(L, "DirectDrawEnumerateA"))((LPDDENUMCALLBACKA)en, NULL);
#ifdef D6_IN
    if (getenv("WLASNY")) {
        InitializeCriticalSection(&d6.cs);
        d6.on = 1;
        CK(d6_open((void**)&d1));
    } else
#endif
        CK(p_ddc(g_haslast ? &g_last : NULL, &d1, NULL));
    CK(IDirectDraw_QueryInterface(d1, &I_DD4, (void**)&dd));
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    DDPIXELFORMAT zp;
    if (fs) {
        CK(IDirectDraw4_SetCooperativeLevel(dd, w, DDSCL_EXCLUSIVE | DDSCL_FULLSCREEN));
        CK(IDirectDraw4_SetDisplayMode(dd, 640, 480, 16, 0, 0));
        d.dwFlags = DDSD_CAPS | DDSD_BACKBUFFERCOUNT;
        d.dwBackBufferCount = 1;
        d.ddsCaps.dwCaps = DDSCAPS_PRIMARYSURFACE | DDSCAPS_FLIP | DDSCAPS_COMPLEX | DDSCAPS_3DDEVICE;
        CK(IDirectDraw4_CreateSurface(dd, &d, &pr, NULL));
        DDSCAPS2 c = {DDSCAPS_BACKBUFFER};
        CK(IDirectDrawSurface4_GetAttachedSurface(pr, &c, &bk));
    } else {
        CK(IDirectDraw4_SetCooperativeLevel(dd, w, DDSCL_NORMAL));
        d.dwFlags = DDSD_CAPS;
        d.ddsCaps.dwCaps = DDSCAPS_PRIMARYSURFACE;
        CK(IDirectDraw4_CreateSurface(dd, &d, &pr, NULL));
        IDirectDrawClipper* cl;
        CK(IDirectDraw4_CreateClipper(dd, 0, &cl, NULL));
        IDirectDrawClipper_SetHWnd(cl, 0, w);
        IDirectDrawSurface4_SetClipper(pr, cl);
        memset(&d, 0, sizeof d);
        d.dwSize = sizeof d;
        d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT;
        d.dwWidth = 640;
        d.dwHeight = 480;
        d.ddsCaps.dwCaps = DDSCAPS_OFFSCREENPLAIN | DDSCAPS_3DDEVICE;
        d.ddpfPixelFormat.dwSize = 32;
        d.ddpfPixelFormat.dwFlags = DDPF_RGB;
        d.ddpfPixelFormat.dwRGBBitCount = 16;
        d.ddpfPixelFormat.dwRBitMask = 0xF800;
        d.ddpfPixelFormat.dwGBitMask = 0x7E0;
        d.ddpfPixelFormat.dwBBitMask = 0x1F;
        CK(IDirectDraw4_CreateSurface(dd, &d, &bk, NULL));
    }
    CK(IDirectDraw4_QueryInterface(dd, &I_D3D3, (void**)&d3));
    IDirect3D3_EnumZBufferFormats(d3, &I_HAL, zf, &zp);
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT;
    d.dwWidth = 640;
    d.dwHeight = 480;
    d.ddsCaps.dwCaps = DDSCAPS_ZBUFFER | DDSCAPS_VIDEOMEMORY;
    d.ddpfPixelFormat = zp;
    CK(IDirectDraw4_CreateSurface(dd, &d, &zb, NULL));
    CK(IDirectDrawSurface4_AddAttachedSurface(bk, zb));
    CK(IDirect3D3_CreateDevice(d3, &I_HAL, bk, &dev, NULL));
    CK(IDirect3D3_CreateViewport(d3, &vp, NULL));
    CK(IDirect3DDevice3_AddViewport(dev, vp));
    D3DVIEWPORT2 v;
    memset(&v, 0, sizeof v);
    v.dwSize = sizeof v;
    v.dwWidth = 640;
    v.dwHeight = 480;
    v.dvClipX = -1;
    v.dvClipY = 1;
    v.dvClipWidth = v.dvClipHeight = 2;
    v.dvMaxZ = 1;
    CK(IDirect3DViewport3_SetViewport2(vp, &v));
    CK(IDirect3DDevice3_SetCurrentViewport(dev, vp));
    return 0;
}

static int pokaz(int fs) {
    if (fs)
        CK(IDirectDrawSurface4_Flip(pr, NULL, DDFLIP_WAIT));
    else {
        RECT s = {0, 0, 640, 480};
        CK(IDirectDrawSurface4_Blt(pr, &g_r, bk, &s, DDBLT_WAIT, NULL));
    }
    return 0;
}

// 1 = surfaces were lost and have been restored, repeat the frame
static int czysc(void) {
    DDBLTFX fx;
    memset(&fx, 0, sizeof fx);
    fx.dwSize = sizeof fx;
    fx.dwFillColor = 0xF81F;
    HRESULT hr = IDirectDrawSurface4_Blt(bk, NULL, NULL, NULL, DDBLT_COLORFILL | DDBLT_WAIT, &fx);
    if (hr != DDERR_SURFACELOST)
        CK(hr);
    if (hr != DDERR_SURFACELOST)
        return 0;
    static int n;
    if (++n > 100)
        exit(5);
    Sleep(50);
    SetForegroundWindow(g_w);
    logf("powierzchnie utracone, odtworzenie 0x%08lX", IDirectDraw4_RestoreAllSurfaces(dd));
    return 1;
}
