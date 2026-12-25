// Usage: test_gpu.exe okno|pelny 0|1 scenario.txt   (0 = own device with readback, 1 = dgVoodoo's device)
// Scenario line: level.g17l hd.g17h|- background.raw width frame.bin scrollX scrollY flash(0|1) frames outName
// Environment: CPU=ms of simulated game work per frame, BEZPANELU=1 no second Lock, BEZMODELI=1 no models, STAN=1 state check, PSUJ=n fail the shared path at frame n, DRUGIE=n add a foreign device to the captured list at frame n, ALT=n minimise and restore the window at frame n
#define WIN32_LEAN_AND_MEAN
#define _CRT_SECURE_NO_WARNINGS
#include <windows.h>
#include <stdio.h>
#include <stdarg.h>
#include <string.h>
#include <stdlib.h>
static FILE* g_log;

static void logf(const char* f, ...) {
    va_list a;
    va_start(a, f);
    vfprintf(g_log, f, a);
    va_end(a);
    fputc('\n', g_log);
    fflush(g_log);
}

static DWORD g_fw[32];
static DWORD* p_fw = g_fw;
static BYTE* t_base;
static int t_pitch, t_clip[4] = {0, 0, 639, 479};
#define HD_TEST
#define HD_FW p_fw
#define HD_SOFT 0
#define HD_BASE t_base
#define HD_PITCH t_pitch
#define HD_LOCKED t_base
#define HD_CLIP t_clip
#define HB_BUF t_base
#define HB_PITCH t_pitch
#include "../../src/hdicon.h"
#define rt_log logf
static void probe(void* x, int after);
#define GD_PROBE(x, after) probe(x, after)
#include "gdev.h"
#include "rtlib.h"
#include "hd_background.h"
#include "gdev_pass.h"
#include "test_gpu_window.h"

static int g_stan, g_stan_n, g_stan_zle;

static int snap(ID3D11DeviceContext* x, void** o) {
    int n = 0;
    static void* t[600];
    UINT a[32], b[32];
#define TAKE(cnt)                                                                                                      \
    for (int i_ = 0; i_ < (cnt); i_++) {                                                                               \
        o[n++] = t[i_];                                                                                                \
        if (t[i_])                                                                                                     \
            IUnknown_Release((IUnknown*)t[i_]);                                                                        \
        t[i_] = NULL;                                                                                                  \
    }
#define STAGE(S)                                                                                                       \
    {                                                                                                                  \
        t[0] = NULL;                                                                                                   \
        GD_C(S##GetShader)(x, (void*)t, NULL, NULL);                                                                   \
        TAKE(1) GD_C(S##GetConstantBuffers)(x, 0, 14, (void*)t);                                                       \
        TAKE(14) GD_C(S##GetShaderResources)(x, 0, 128, (void*)t);                                                     \
        TAKE(128) GD_C(S##GetSamplers)(x, 0, 16, (void*)t);                                                            \
        TAKE(16)                                                                                                       \
    }
    STAGE(VS) STAGE(PS) STAGE(GS) STAGE(HS) STAGE(DS) STAGE(CS) GD_C(CSGetUnorderedAccessViews)(x, 0, 8, (void*)t);
    TAKE(8)
    GD_C(IAGetInputLayout)(x, (void*)t);
    TAKE(1) memset(a, 0, sizeof a);
    memset(b, 0, sizeof b);
    GD_C(IAGetVertexBuffers)(x, 0, 32, (void*)t, a, b);
    TAKE(32) memcpy(o + n, a, 128);
    n += 32;
    memcpy(o + n, b, 128);
    n += 32;
    DXGI_FORMAT f;
    GD_C(IAGetIndexBuffer)(x, (void*)t, &f, a);
    TAKE(1) o[n++] = (void*)f;
    o[n++] = (void*)a[0];
    D3D11_PRIMITIVE_TOPOLOGY tp;
    GD_C(IAGetPrimitiveTopology)(x, &tp);
    o[n++] = (void*)tp;
    GD_C(OMGetRenderTargets)(x, 8, (void*)t, (void*)(t + 8));
    TAKE(9) float bf[4];
    GD_C(OMGetBlendState)(x, (void*)t, bf, a);
    TAKE(1) memcpy(o + n, bf, 16);
    n += 4;
    o[n++] = (void*)a[0];
    GD_C(OMGetDepthStencilState)(x, (void*)t, a);
    TAKE(1) o[n++] = (void*)a[0];
    GD_C(RSGetState)(x, (void*)t);
    TAKE(1) D3D11_VIEWPORT v[16];
    memset(v, 0, sizeof v);
    UINT c = 16;
    GD_C(RSGetViewports)(x, &c, v);
    o[n++] = (void*)c;
    memcpy(o + n, v, sizeof v);
    n += sizeof v / 4;
    D3D11_RECT r[16];
    memset(r, 0, sizeof r);
    c = 16;
    GD_C(RSGetScissorRects)(x, &c, r);
    o[n++] = (void*)c;
    memcpy(o + n, r, sizeof r);
    n += sizeof r / 4;
    GD_C(SOGetTargets)(x, 4, (void*)t);
    TAKE(4) BOOL pv = 0;
    GD_C(GetPredication)(x, (void*)t, &pv);
    TAKE(1) o[n++] = (void*)pv;
    return n;
}

static void probe(void* x, int after) {
    static void *A[2000], *B[2000];
    if (!g_stan)
        return;
    if (!after) {
        snap((ID3D11DeviceContext*)x, A);
        return;
    }
    int n = snap((ID3D11DeviceContext*)x, B), z = 0, first = -1;
    for (int i = 0; i < n; i++)
        if (A[i] != B[i]) {
            z++;
            if (first < 0)
                first = i;
        }
    g_stan_n++;
    if (z) {
        if (!g_stan_zle++)
            logf("STAN: rozni sie %d z %d pol, pierwsze %d", z, n, first);
    }
}

static void siatki(void) {
    if (!rt.mesh)
        return;
    memcpy(rt.mv, kv, knv * 16);
    memcpy(rt.mi, ki, kni * 4);
    rt.nv = knv;
    rt.ni = kni;
    rt_ncz = 0;
    int s = 0;
    DWORD lo = ~0u, hi = 0;
    for (int t = 0; t < kni; t += 3) {
        DWORD a = ~0u, b = 0;
        for (int j = 0; j < 3; j++) {
            DWORD q = ki[t + j];
            if (q < a)
                a = q;
            if (q > b)
                b = q;
        }
        if (t - s >= 6000 && a > hi) {
            rt_czesc(lo, hi - lo + 1, s, t - s);
            s = t;
            lo = a;
            hi = b;
        } else {
            if (a < lo)
                lo = a;
            if (b > hi)
                hi = b;
        }
    }
    rt_czesc(lo, hi - lo + 1, s, kni - s);
}

static HRESULT modele(IDirect3DDevice3* dev, int sx, int sy) {
    static D3DTLVERTEX v[3000];
    HRESULT hr = 0;
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_CULLMODE, D3DCULL_NONE);
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ZENABLE, 0);
    for (int t = 0; t < kni && SUCCEEDED(hr); t += 3000) {
        int n = min(3000, kni - t);
        for (int i = 0; i < n; i++) {
            const float* p = kv + ki[t + i] * 4;
            memset(&v[i], 0, sizeof v[i]);
            v[i].sx = p[0] - sx;
            v[i].sy = p[1] - sy;
            v[i].sz = .5f;
            v[i].rhw = 1;
            v[i].color = 0xFF303030 + (ki[t + i] % 7) * 0x080808;
        }
        hr = IDirect3DDevice3_DrawPrimitive(dev, D3DPT_TRIANGLELIST, D3DFVF_TLVERTEX, v, n, 0);
    }
    return hr;
}

int main(int ac, char** av) {
    if (ac < 4)
        return 9;
    int fs = !strcmp(av[1], "pelny"), nowa = atoi(av[2]);
    char ln[64];
    sprintf(ln, "log_%s_%d.txt", av[1], nowa);
    g_log = fopen(ln, "w");
    SetProcessDPIAware();
    g_stan = getenv("STAN") != NULL;
    double cpu = getenv("CPU") ? atof(getenv("CPU")) : 0;
    int psuj = getenv("PSUJ") ? atoi(getenv("PSUJ")) : -1, drugie = getenv("DRUGIE") ? atoi(getenv("DRUGIE")) : -1,
        alt = getenv("ALT") ? atoi(getenv("ALT")) : -1, panel = !getenv("BEZPANELU"), mod = !getenv("BEZMODELI");
    gd_install();
    gd.allow = nowa;
    if (okno(fs))
        return 1;
    DDSURFACEDESC2 d;
    g_fw[2] = 640;
    g_fw[3] = 480;
    g_fw[16] = (DWORD)(ULONG_PTR)dev;
    g_fw[18] = (DWORD)(ULONG_PTR)dd;
    logf("urzadzen dgVoodoo: %d, droga %s", gd.n, nowa ? "nowa" : "stara");
    FILE* sc = fopen(av[3], "r");
    char lev[300], hd[300], bg[300], kl[300], out[300];
    int W, sx, sy, fl, N, all = 0;
    while (sc && fscanf(sc, "%299s %299s %299s %d %299s %d %d %d %d %299s", lev, hd, bg, &W, kl, &sx, &sy, &fl, &N,
                     out) == 10) {
        if (!klatka(kl) || !tlo(bg, W)) {
            logf("brak plikow %s %s", kl, bg);
            return 2;
        }
        rt_free();
        hb_free();
        if (!gd_level(lev)) {
            logf("nie wczytane %s", lev);
            return 3;
        }
        if (hd[0] != '-')
            hb_load(hd);
        double step = 0, frame = 0, lock2 = 0, last = 0, worst = 0;
        int m = 0, ms_ = 0;
        memset(&gd_t, 0, sizeof gd_t);
        {
            MEMORYSTATUSEX q = {sizeof q};
            GlobalMemoryStatusEx(&q);
            logf("zajete adresy %u MB", (unsigned)((q.ullTotalVirtual - q.ullAvailVirtual) >> 20));
        }
        logf("--- %s przewiniecie %d,%d blysk %d", out, sx, sy, fl);
        for (int n = 0; n < N; n++, all++) {
            MSG q;
            while (PeekMessageA(&q, NULL, 0, 0, PM_REMOVE))
                DispatchMessageA(&q);
            if (all == psuj)
                gd_fail("PROBA", 0);
            if (all == alt) {
                alt = -1;
                ShowWindow(g_w, SW_MINIMIZE);
                double t = gd_ms();
                while (gd_ms() - t < 1500) {
                    while (PeekMessageA(&q, NULL, 0, 0, PM_REMOVE))
                        DispatchMessageA(&q);
                    Sleep(10);
                }
                ShowWindow(g_w, SW_RESTORE);
                SetForegroundWindow(g_w);
                logf("okno schowane i przywrocone");
            }
            if (all == drugie) {
                D3D_FEATURE_LEVEL l = D3D_FEATURE_LEVEL_11_0;
                ID3D11Device* o = NULL;
                gd_oCreate(NULL, D3D_DRIVER_TYPE_HARDWARE, NULL, 0, &l, 1, D3D11_SDK_VERSION, &o, NULL, NULL);
                if (o) {
                    gd.dev[gd.n++] = o;
                    gd.gen++;
                }
                logf("obce urzadzenie dolozone, urzadzen %d", gd.n);
            }
            if (gd_stale()) {
                logf("przeladowanie planszy");
                rt_free();
                hb_free();
                if (!gd_level(lev))
                    return 4;
                if (hd[0] != '-')
                    hb_load(hd);
            }
            if (n == N - 1) {
                target(dev, "_nic.bmp");
            }
            wait_ms(cpu / 2);
            if (czysc()) {
                n--;
                all--;
                continue;
            }
            memset(&d, 0, sizeof d);
            d.dwSize = sizeof d;
            CK(IDirectDrawSurface4_Lock(bk, NULL, &d, DDLOCK_WAIT, NULL));
            t_base = d.lpSurface;
            t_pitch = d.lPitch;
            for (int y = 0; y < 480; y++)
                memcpy(t_base + y * t_pitch, bgf + (size_t)(y + sy) * bgw + sx, 1280);
            memcpy(rt.C, kC, sizeof rt.C);
            rt.nc = knc;
            siatki();
            rt_flK = 0;
            if (fl) {
                rt_flK = 1;
                rt_flM = 1.6f;
                rt_flR = 1300;
                for (int k = 0; k < 3; k++)
                    rt_flP[k] = kC[0][k];
                rt_flP[0] += 60;
            }
            for (int k = 0; k < GD_ASK; k++)
                gd_ask[k].x = -1;
            for (int k = 0; k < 4; k++) {
                gd_ask[k].x = 100 + k * 130;
                gd_ask[k].y = 330;
            }
            gdp.asked = 1;
            double t = gd_ms(), c = 0;
            if (!gd_bg(t_base, t_pitch, sx, sy)) {
                rt_frame((WORD*)t_base, t_pitch, sx, sy);
                hb.pend = hb.on && rt.on;
                hb.sx = sx;
                hb.sy = sy;
            }
            c += gd_ms() - t;
            for (int y = 60; y < 140; y++)
                for (int x = 40; x < 200; x++)
                    if (((x / 4) ^ (y / 4)) & 1 || y < 90)
                        ((WORD*)(t_base + y * t_pitch))[x] = y < 90 ? 0x07FF : 0xFFE0;
            t = gd_ms();
            int g = gdp.pend;
            if (g)
                gd_unlock(t_base, t_pitch);
            else
                hb_pre();
            c += gd_ms() - t;
            IDirectDrawSurface4_Unlock(bk, NULL);
            t = gd_ms();
            if (g)
                gd_post();
            else
                hb_post();
            c += gd_ms() - t;
            char nm[320];
            if (n == N - 1) {
                sprintf(nm, "%s_%d_tlo.bmp", out, nowa);
                target(dev, nm);
            }
            IDirect3DDevice3_BeginScene(dev);
            if (mod)
                CK(modele(dev, sx, sy));
            IDirect3DDevice3_EndScene(dev);
            wait_ms(cpu / 2);
            if (panel) {
                t = gd_ms();
                memset(&d, 0, sizeof d);
                d.dwSize = sizeof d;
                CK(IDirectDrawSurface4_Lock(bk, NULL, &d, DDLOCK_WAIT, NULL));
                double e = gd_ms() - t;
                if (n >= 20)
                    lock2 += e;
                WORD px = ((WORD*)((BYTE*)d.lpSurface + 300 * d.lPitch))[320];
                if (n == N - 1)
                    logf("piksel 320,300 widziany przez drugi Lock: %d %d %d", (px >> 11) << 3, (px >> 5 & 63) << 2,
                        (px & 31) << 3);
                for (int y = 440; y < 480; y++)
                    for (int x = 0; x < 640; x++) {
                        WORD* p = (WORD*)((BYTE*)d.lpSurface + y * d.lPitch) + x;
                        *p = (*p >> 1) & 0x7BEF;
                    }
                IDirectDrawSurface4_Unlock(bk, NULL);
            }
            if (n == N - 1) {
                sprintf(nm, "%s_%d_calosc.bmp", out, nowa);
                target(dev, nm);
            }
            if (pokaz(fs))
                return 1;
            double now = gd_ms();
            if (n >= 20 && n < N - 1) {
                step += c;
                m++;
                frame += now - last;
                if (now - last > worst)
                    worst = now - last;
            }
            last = now;
        }
        Sleep(60);
        {
            char nm[320];
            sprintf(nm, "%s_%d_ekran.bmp", out, nowa);
            shot(fs ? GetDesktopWindow() : g_w, nm);
        }
        logf(
            "WYNIK %s %s: krok swiatla CPU %.2f ms, drugi Lock %.2f ms, klatka %.2f ms (najdluzsza %.2f), GPU swiatla %.2f ms (%d pomiarow), odczyt punktow spozniony %d",
            out, rt.gpu ? "dgVoodoo" : "wlasne", step / m, lock2 / (m + 1), frame / m, worst,
            gd_t.ng ? gd_t.gpu / gd_t.ng : 0, gd_t.ng, gd_t.late);
        for (int k = 0; k < 4; k++) {
            DWORD K = rt.gpu ? gd_k[k] : rt_K[330 * 640 + 100 + k * 130];
            logf("  K w punkcie %d: %06lX", k, K & 0xFFFFFF);
        }
    }
    if (g_stan)
        logf("STAN: sprawdzonych klatek %d, z roznica %d", g_stan_n, g_stan_zle);
    rt_free();
    {
        MEMORYSTATUSEX q = {sizeof q};
        GlobalMemoryStatusEx(&q);
        logf("KONIEC, zajete adresy %u MB", (unsigned)((q.ullTotalVirtual - q.ullAvailVirtual) >> 20));
    }
    return 0;
}
