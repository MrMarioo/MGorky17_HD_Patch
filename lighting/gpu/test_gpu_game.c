// Runs the real g17mod.c outside the game: maps the game's global variables at their addresses and calls the hooks in the game's order.
// Usage: test_gpu_game.exe okno|pelny 0|1 scenario.txt   (same scenario format as test_gpu.exe; levels are read from mod\swiatlo)
// Environment: PSUJ=n fail between frames, AWARIA=1 light fails inside the pass at frame 45, AWARIA=2 no device after the unlock at frame 45, IKONA=1 an HD icon record in the background lock
static void probe(void* x, int after);
#define GD_PROBE(x, a) probe(x, a)
#include "../../src/g17mod.c"
static int g_psuj_w;

static void probe(void* x, int after) {
    (void)x;
    if (!after && g_psuj_w) {
        g_psuj_w = 0;
        rt_fail("PROBA w przebiegu", E_FAIL);
    }
}

#include "test_gpu_window.h"
#define M(T, a) (*(T*)(a))
static int g_sx, g_sy;

static void __fastcall s_bg(void* self, void* edx) {
    (void)self;
    (void)edx;
    for (int y = 0; y < 480; y++)
        memcpy(M(BYTE*, 0x53D574) + y * M(int, 0x53D570), bgf + (size_t)(y + g_sy) * bgw + g_sx, 1280);
}

static void __cdecl s_unlock(void) {
    IDirectDrawSurface4_Unlock(bk, NULL);
}

static HRESULT rysuj(void) {
    static D3DTLVERTEX v[3000];
    static WORD ix[3000];
    HRESULT hr = 0;
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_CULLMODE, D3DCULL_NONE);
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ZENABLE, 0);
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ALPHABLENDENABLE, 0);
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ZWRITEENABLE, 1);
    IDirect3DDevice3_BeginScene(dev);
    for (int t = 0; t < kni && SUCCEEDED(hr); t += 3000) {
        int n = min(3000, kni - t);
        for (int i = 0; i < n; i++) {
            const float* p = kv + ki[t + i] * 4;
            memset(&v[i], 0, sizeof v[i]);
            v[i].sx = p[0] - g_sx;
            v[i].sy = p[1] - g_sy;
            v[i].sz = p[2];
            v[i].rhw = 1 / p[2];
            v[i].color = 0xFF303030 + (ki[t + i] % 7) * 0x080808;
            ix[i] = (WORD)i;
        }
        hr = IDirect3DDevice3_DrawIndexedPrimitive(dev, D3DPT_TRIANGLELIST, D3DFVF_TLVERTEX, v, n, ix, n, 0);
    }
    IDirect3DDevice3_EndScene(dev);
    return hr;
}

// The game's addresses must be reserved before the loader and heap take them, so the test starts itself suspended.
static int start(void) {
    for (int i = 0; i < 50; i++) {
        STARTUPINFOA s = {sizeof s};
        PROCESS_INFORMATION p;
        char me[MAX_PATH];
        DWORD c = 8;
        GetModuleFileNameA(NULL, me, MAX_PATH);
        SetEnvironmentVariableA("GRA_ADRESY", "1");
        if (!CreateProcessA(me, GetCommandLineA(), NULL, NULL, FALSE, CREATE_SUSPENDED, NULL, NULL, &s, &p))
            return 7;
        if (VirtualAllocEx(p.hProcess, (void*)0x500000, 0x140000, MEM_RESERVE | MEM_COMMIT, PAGE_READWRITE)) {
            ResumeThread(p.hThread);
            if (WaitForSingleObject(p.hProcess, 50000))
                TerminateProcess(p.hProcess, 6);
            GetExitCodeProcess(p.hProcess, &c);
            return c;
        }
        TerminateProcess(p.hProcess, 0);
        CloseHandle(p.hThread);
        CloseHandle(p.hProcess);
    }
    return 8;
}

int main(int ac, char** av) {
    if (ac < 4)
        return 9;
    if (!getenv("GRA_ADRESY"))
        return start();
    int fs = !strcmp(av[1], "pelny"), nowa = atoi(av[2]);
    char ln[64];
    sprintf(ln, "gra_%s_%d.txt", av[1], nowa);
    InitializeCriticalSection(&g_cs);
    g_log = fopen(ln, "w");
    SetProcessDPIAware();
    SetUnhandledExceptionFilter(crash_handler);
    GetCurrentDirectoryA(MAX_PATH, g_dir);
    strcat(g_dir, "\\");
    g_dirlen = strlen(g_dir);
    int psuj = getenv("PSUJ") ? atoi(getenv("PSUJ")) : -1, all = 0, ik = getenv("IKONA") != NULL,
        aw_r = getenv("AWARIA") ? atoi(getenv("AWARIA")) : 0, aw = aw_r ? 45 : -1;
    o_RtBg = s_bg;
    o_HdUnlock = s_unlock;
    gd.allow = nowa;
    gd_install();
    if (okno(fs))
        return 1;
    static DWORD fw[32];
    fw[2] = 640;
    fw[3] = 480;
    fw[16] = (DWORD)(ULONG_PTR)dev;
    fw[18] = (DWORD)(ULONG_PTR)dd;
    M(DWORD*, 0x54B048) = fw;
    for (int k = 0; k < 3; k++)
        M(float, 0x602164 + 4 * k) = M(float, 0x60217C + 4 * k) = .5f;
    M(BYTE, 0x571610) = 1;
    M(int, 0x61EA00) = 5;
    FILE* sc = fopen(av[3], "r");
    char lev[300], hd[300], bg[300], kl[300], out[300];
    int W, fl, N;
    DDSURFACEDESC2 d;
    while (sc && fscanf(sc, "%299s %299s %299s %d %299s %d %d %d %d %299s", lev, hd, bg, &W, kl, &g_sx, &g_sy, &fl, &N,
                     out) == 10) {
        if (!klatka(kl) || !tlo(bg, W)) {
            logf("brak plikow %s %s", kl, bg);
            return 2;
        }
        strcpy(g_level, lev);
        logf("--- %s", out);
        int H = 0;
        {
            FILE* f = fopen(bg, "rb");
            fseek(f, 0, SEEK_END);
            H = ftell(f) / 2 / W;
            fclose(f);
        }
        M(int, 0x54C068) = g_sx;
        M(int, 0x54C06C) = g_sy;
        M(int, 0x54C078) = W;
        M(int, 0x54C07C) = H;
        M(int, 0x61EA00) = 5;
        memset(g_lu, 0, sizeof g_lu);
        g_lu_i = 0;
        g_lu_r = 12345;
        rt_flK = 0;
        for (int n = 0; n < N; n++, all++) {
            MSG q;
            while (PeekMessageA(&q, NULL, 0, 0, PM_REMOVE))
                DispatchMessageA(&q);
            if (all == psuj)
                gd_fail("PROBA", 0);
            if (czysc()) {
                n--;
                all--;
                continue;
            }
            memset(&d, 0, sizeof d);
            d.dwSize = sizeof d;
            CK(IDirectDrawSurface4_Lock(bk, NULL, &d, DDLOCK_WAIT, NULL));
            M(BYTE*, 0x53D574) = d.lpSurface;
            M(int, 0x53D570) = d.lPitch;
            memcpy(g_sph, kC, sizeof g_sph);
            g_nsph = knc;
            g_fl_n = 0;
            if (fl && n % 12 < 3) {
                float P[3] = {kC[0][0] + 60, kC[0][1], kC[0][2]}, s[3];
                if (rt.on) {
                    rt_proj(P, s);
                    g_fl_s[0] = s[0];
                    g_fl_s[1] = s[1];
                    g_fl_s[2] = rt.orto ? .45f : -s[2];
                    g_fl_n = 1;
                }
            }
            h_RtBg(NULL, NULL);
            for (int y = 60; y < 90; y++)
                for (int x = 40; x < 200; x++)
                    ((WORD*)((BYTE*)d.lpSurface + y * d.lPitch))[x] = 0x07FF;
            if (ik) {
                static WORD bg[64 * 40], af[64 * 40], sn[64 * 40];
                static BYTE vi[64 * 40];
                HdRec* k = &g_rec[0];
                memset(k, 0, sizeof *k);
                k->x0 = 300;
                k->y0 = 300;
                k->w = 64;
                k->h = 40;
                k->bg = bg;
                k->after = af;
                k->snap = sn;
                k->vis = vi;
                g_lk = d.lpSurface;
                g_lkp = d.lPitch;
                hd_copy(bg, k, g_lk, g_lkp);
                for (int y = 0; y < 40; y++)
                    for (int x = 0; x < 64; x++)
                        ((WORD*)(g_lk + (300 + y) * g_lkp))[300 + x] = 0xF800;
                hd_copy(af, k, g_lk, g_lkp);
                g_nrec = 1;
                g_hd_locked = 1;
            }
            if (all == aw && aw_r == 1)
                g_psuj_w = 1;
            if (all == aw && aw_r == 2)
                fw[16] = 0;
            h_HdUnlock();
            g_nrec = 0;
            fw[16] = (DWORD)(ULONG_PTR)dev;
            if (all == aw) {
                char an[64];
                sprintf(an, "awaria_%d.bmp", aw_r);
                target(dev, an);
            }
            char nm[320];
            CK(rysuj());
            if (n == N - 1) {
                sprintf(nm, "%s_%d_gra.bmp", out, nowa);
                target(dev, nm);
            }
            if (pokaz(fs))
                return 1;
        }
        logf("WYNIK %s: droga %s, swiatlo %s, swiatel gry %d, trojkatow zebranych %d, lusek %d, K luski 0: %06lX", out,
            rt.gpu ? "dgVoodoo" : "wlasna", rt.on ? "dziala" : "WYLACZONE", M(int, 0x61EA00), rt.ni / 3, g_lu_i,
            rt.gpu ? gd_k[0] & 0xFFFFFF : 0);
    }
    logf("KONIEC");
    return 0;
}
