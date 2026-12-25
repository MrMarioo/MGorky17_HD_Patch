// Runs the game's own lock, unlock and present code (read from the installed gorky17.exe at run time) with the patch hooked into it, in the game's order.
// Usage: test_e.exe okno|pelny scenario.txt log.txt   scenario line: level bg.raw width frames.bin sx sy flash frames name
// Built twice: with the patch compiled in, and with /D DLLKA as a plain program that loads the finished DLL, DLL=name (winmm_gpu.dll without it).
// A name with _z15 or _z20 zooms the camera 1.5 or 2 times, _zp changes the zoom every frame.
// Environment: WYL=file,file switches in mod\, POMOC=gra|565|brak helper surface, ZEPSUJ=n[,frame[,frames]] failure (0 depth lock, 1 background lock, 3 skinning, 4 touch, 5 shadow maps, 10 depth Blt, 11 background Blt, 20 second depth surface),
// PRACA=ms processor time spent before the models, WZOR=1 near blocks in the depth buffer, LINIE=1 thin lines in every frame but the last, PRAWDZIWY=1 real clock, TEMPO=ms frame pacing, STANA=1 own light device from the start, GDZGON=n shared light device dies at frame n, UTRATA=n surfaces restored at frame n
#define WIN32_LEAN_AND_MEAN
#define _CRT_SECURE_NO_WARNINGS
#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
#define M(T, a) (*(T*)(a))
static DWORD e_tick = 100000;
static int e_n, e_bad_at = -1, e_bad_n = 45, e_bad_len = 1;
static HRESULT e_bad_hr = E_FAIL;
#ifndef DLLKA
static int e_bad(int at) {
    return at == e_bad_at && e_n >= e_bad_n && e_n < e_bad_n + e_bad_len;
}

static HRESULT e_val(int at) {
    if (at == 1)
        M(DWORD, 0x54B0F8) = 1;
    return at < 3 || at == 5 ? 0 : at == 3 ? 1 : e_bad_hr;
}

#define RT_PROBE(x) (e_bad(5) ? 0 : (x))
#define GD_TOUCH(d) (e_bad(4) ? e_bad_hr : gd_touch(d))
#define LK_PROBE(at, x) (e_bad(at) ? e_val(at) : (x))
static int e_real;

static DWORD e_ticks(void) {
    return e_real ? GetTickCount() : e_tick;
}

#define GetTickCount() e_ticks()
#include "../../src/g17mod.c"
#undef GetTickCount
#define E_FLASH_POS                                                                                                    \
    if (rt.on) {                                                                                                       \
        float P[3] = {kC[0][0] + 60, kC[0][1], kC[0][2] + 50}, s[3];                                                   \
        rt_proj(P, s);                                                                                                 \
        cx = s[0] - g_sx;                                                                                              \
        cy = s[1] - g_sy;                                                                                              \
        z = rt.orto ? .45f : -s[2];                                                                                    \
    }

#else
#define COBJMACROS
#define DIRECT3D_VERSION 0x0600
#define DIRECTDRAW_VERSION 0x0600
#include <ddraw.h>
#include <d3d.h>
#include <d3d11.h>
#include <stdarg.h>
static FILE* g_log;

static void logf(const char* f, ...) {
    va_list a;
    va_start(a, f);
    vfprintf(g_log, f, a);
    va_end(a);
    fputc('\n', g_log);
    fflush(g_log);
}

static struct {
    int n;
    ID3D11Device* dev[6];
} gd;

static void gd_touch(void* d) {
    (void)d;
}

#define E_FLASH_POS

static double gd_ms(void) {
    static LARGE_INTEGER f;
    LARGE_INTEGER t;
    if (!f.QuadPart)
        QueryPerformanceFrequency(&f);
    QueryPerformanceCounter(&t);
    return t.QuadPart * 1000.0 / f.QuadPart;
}

#define GD_C(f) ID3D11DeviceContext_##f

static FARPROC e_gpa(HMODULE m, const char* n) {
    return !strcmp(n, "DirectDrawCreate") ? (FARPROC)DirectDrawCreate : GetProcAddress(m, n);
}

#define GetProcAddress e_gpa
#endif
#include "test_gpu_window.h"
#include "test_e_count.h"
#define EXE "D:\\Steam\\steamapps\\common\\Gorky 17\\gorky17.exe"

static int e_exe(void) {
    FILE* f = fopen(getenv("GORKY17_EXE") ? getenv("GORKY17_EXE") : EXE, "rb");
    if (!f)
        return 0;
    fseek(f, 0, SEEK_END);
    long n = ftell(f);
    BYTE* b = malloc(n);
    rewind(f);
    fread(b, 1, n, f);
    fclose(f);
    IMAGE_NT_HEADERS32* nt = (IMAGE_NT_HEADERS32*)(b + ((IMAGE_DOS_HEADER*)b)->e_lfanew);
    IMAGE_SECTION_HEADER* s = IMAGE_FIRST_SECTION(nt);
    if (nt->OptionalHeader.ImageBase != 0x400000)
        return 0;
    for (int i = 0; i < nt->FileHeader.NumberOfSections; i++)
        if (s[i].VirtualAddress + s[i].SizeOfRawData <= 0x240000)
            memcpy((BYTE*)0x400000 + s[i].VirtualAddress, b + s[i].PointerToRawData, s[i].SizeOfRawData);
    free(b);
    return 1;
}

// The patch recognises the locks by the return address, so the call pushes the game's one, and a jump planted there leads back here.
static __declspec(naked) void e_back(void) {
    __asm { add esp, 16 }
    __asm {
        pop edi
    }
    __asm { pop esi }
    __asm {
        pop ebx
    }
    __asm { pop ebp }
    __asm {
        ret
    }
}

static __declspec(naked) DWORD __cdecl e_call(DWORD fn, DWORD ret, DWORD a, DWORD b, DWORD c, DWORD d) {
    __asm { push ebp }
    __asm {
        mov ebp, esp
    }
    __asm { push ebx }
    __asm {
        push esi
    }
    __asm { push edi }
    __asm {
        push dword ptr[ebp + 28]
    }
    __asm { push dword ptr [ebp+24] }
    __asm {
        push dword ptr[ebp + 20]
    }
    __asm { push dword ptr [ebp+16] }
    __asm {
        push dword ptr[ebp + 12]
    }
    __asm { jmp dword ptr [ebp+8] }
}

static void e_plant(void) {
    static const DWORD at[] = {0x420705, 0x42074B, 0x420786, 0x4207CE, 0x4207F6, 0x420940, 0x420A16};
    for (int i = 0; i < 7; i++) {
        M(BYTE, at[i]) = 0xE9;
        M(DWORD, at[i] + 1) = (DWORD)e_back - at[i] - 5;
    }
}

static void e_camera(float zoom, int move) {
    ((void(__fastcall*)(void*, void*, float, int))0x4301A0)((void*)0x54C010, NULL, zoom, move);
}  // the game's zoom, scroll limits and clip rectangle

static int g_sx, g_sy, g_fs;
static float g_z = 1;
static WORD* e_z;
static int e_zw, e_zh;

static void e_paint(const WORD* from, int W, int H) {
    const int* c = (const int*)0x54C080;
    for (int y = c[1]; y <= c[3]; y++)
        for (int x = c[0]; x <= c[2]; x++)
            if (x + g_sx >= 0 && x + g_sx < W && y + g_sy >= 0 && y + g_sy < H)
                ((WORD*)(M(BYTE*, 0x54C060) + y * M(int, 0x54C05C)))[x] = from[(y + g_sy) * W + x + g_sx];
}

static int bgh;

static void __fastcall s_bg(void* self, void* edx) {
    (void)self;
    (void)edx;
    e_paint((const WORD*)bgf, bgw, bgh);
}

static void e_block(int x0, int y0, int w, int h, WORD c) {
    for (int y = y0; y < y0 + h; y++)
        for (int x = x0; x < x0 + w; x++)
            ((WORD*)(M(BYTE*, 0x54C060) + y * M(int, 0x54C05C)))[x] = c;
}

static void e_depth(int W, int H, int wzor) {
    free(e_z);
    e_zw = W;
    e_zh = H;
    e_z = malloc(W * H * 2);
    memset(e_z, 0xFF, W * H * 2);
    int real = 0;
#ifndef DLLKA
    if (rt.on && rt.dep && !rt.orto && rt.w == W && rt.h == H) {
        real = 1;
        for (int i = 0; i < W * H; i++) {
            float z = -(rt.dep[i] - rt.za) / rt.zb;
            e_z[i] = z <= 0 ? 0 : z >= 1 ? 0xFFFF : (WORD)(z * 65535);
        }
    }
#endif
    if (wzor)
        for (int y = 0; y < H; y++)
            for (int x = 0; x < W; x++)
                if (x % 96 < 24 && y % 80 < 40)
                    e_z[y * W + x] = 0;
    logf("glebia tla: %s%s", real ? "z planszy" : "pusta", wzor ? ", z bliskimi klockami" : "");
}

typedef struct {
    DWORD x[16];
} ESpr;

static ESpr e_spr;
static IDirect3DTexture2* e_tex[2];
static DWORD e_obj[2][16];

static void __fastcall s_spr(BYTE* self, void* edx, int x, int y, int fr, void* src) {
    (void)self;
    (void)edx;
    (void)fr;
    (void)src;
    for (int j = 0; j < 40; j++)
        for (int i = 0; i < 60; i++)
            ((WORD*)(M(BYTE*, 0x54C060) + (y + j) * M(int, 0x54C05C)))[x + i] = 0xF800;
}

typedef void(__fastcall* Spr_t)(BYTE*, void*, int, int, int, void*);

static int e_textures(void) {
    static const char* N[2] = {"gfx_3d\\potwor.3df", "gfx_3d\\effects\\chaingun\\blysk01.3df"};
    for (int i = 0; i < 2; i++) {
        DDSURFACEDESC2 d;
        IDirectDrawSurface4* s;
        memset(&d, 0, sizeof d);
        d.dwSize = sizeof d;
        d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT;
        d.dwWidth = d.dwHeight = 32;
        d.ddsCaps.dwCaps = DDSCAPS_TEXTURE;
        d.ddsCaps.dwCaps2 = DDSCAPS2_TEXTUREMANAGE;
        d.ddpfPixelFormat.dwSize = 32;
        d.ddpfPixelFormat.dwFlags = DDPF_RGB;
        d.ddpfPixelFormat.dwRGBBitCount = 16;
        d.ddpfPixelFormat.dwRBitMask = 0xF800;
        d.ddpfPixelFormat.dwGBitMask = 0x7E0;
        d.ddpfPixelFormat.dwBBitMask = 0x1F;
        static const GUID T2 = {0x93281502, 0x8cf8, 0x11d0, {0x89, 0xab, 0x00, 0xa0, 0xc9, 0x05, 0x41, 0x29}};
        CK(IDirectDraw4_CreateSurface(dd, &d, &s, NULL));
        memset(&d, 0, sizeof d);
        d.dwSize = sizeof d;
        CK(IDirectDrawSurface4_Lock(s, NULL, &d, DDLOCK_WAIT, NULL));
        for (int y = 0; y < 32; y++)
            for (int x = 0; x < 32; x++)
                ((WORD*)((BYTE*)d.lpSurface + y * d.lPitch))[x] = i ? 0xFFF0 : ((x ^ y) & 8 ? 0xFFFF : 0xC618);
        IDirectDrawSurface4_Unlock(s, NULL);
        CK(IDirectDrawSurface4_QueryInterface(s, &T2, (void**)&e_tex[i]));
        e_obj[i][2] = (DWORD)e_tex[i];
        e_obj[i][9] = (DWORD)N[i];
        M(DWORD, 0x54A5DC + 4 * i) = (DWORD)e_obj[i];
    }
    return 0;
}

static void rs(DWORD s, DWORD v) {
    IDirect3DDevice3_SetRenderState(dev, s, v);
}

static HRESULT modele(int flash, int orto) {
    static D3DTLVERTEX v[3000];
    static WORD ix[3000];
    HRESULT hr = 0;
    rs(D3DRENDERSTATE_CULLMODE, D3DCULL_NONE);
    rs(D3DRENDERSTATE_ZENABLE, 1);
    rs(D3DRENDERSTATE_ZFUNC, D3DCMP_LESSEQUAL);
    rs(D3DRENDERSTATE_ALPHABLENDENABLE, 0);
    rs(D3DRENDERSTATE_ZWRITEENABLE, 1);
    IDirect3DDevice3_SetTexture(dev, 0, e_tex[0]);
    M(float, 0x602120) = kC[0][0];
    M(float, 0x602124) = kC[0][1];
    M(float, 0x602128) = kC[0][2];
    M(float, 0x60212C) = kC[0][3];
    for (int t = 0, k = 0; t < kni && SUCCEEDED(hr); t += 3000, k++) {
        int n = min(3000, kni - t);
        for (int i = 0; i < n; i++) {
            const float* p = kv + ki[t + i] * 4;
            memset(&v[i], 0, sizeof v[i]);
            v[i].sx = 320 + (p[0] - g_sx - 320) * g_z;
            v[i].sy = 240 + (p[1] - g_sy - 240) * g_z;
            v[i].sz = p[2];
            v[i].rhw = orto ? 1 : 1 / p[2];
            v[i].color = 0xFF606060 + (ki[t + i] % 7) * 0x101010;
            v[i].tu = (ki[t + i] & 31) / 32.f;
            v[i].tv = (ki[t + i] >> 5 & 31) / 32.f;
            ix[i] = (WORD)i;
        }
        hr = IDirect3DDevice3_DrawIndexedPrimitive(dev, D3DPT_TRIANGLELIST, D3DFVF_TLVERTEX, v, n, ix, n, 0);
        if (k == 2 || k == 5) {
            M(DWORD, 0x5B8924) = 0x42A1B0;
            rs(D3DRENDERSTATE_ALPHABLENDENABLE, 1);
            rs(D3DRENDERSTATE_SRCBLEND, D3DBLEND_SRCALPHA);
            rs(D3DRENDERSTATE_DESTBLEND, D3DBLEND_INVSRCALPHA);
            rs(D3DRENDERSTATE_ZWRITEENABLE, 0);
            for (int i = 0; i < n; i++)
                v[i].color = 0x406080FF;
            IDirect3DDevice3_DrawIndexedPrimitive(dev, D3DPT_TRIANGLELIST, D3DFVF_TLVERTEX, v, n, ix, n, 0);
            rs(D3DRENDERSTATE_ALPHABLENDENABLE, 0);
            rs(D3DRENDERSTATE_ZWRITEENABLE, 1);
            M(DWORD, 0x5B8924) = 0;
        }
    }
    if (flash) {
        static const WORD q[6] = {0, 1, 2, 0, 2, 3};
        float cx = (kv[0] + kv[4]) / 2 - g_sx, cy = (kv[1] + kv[5]) / 2 - g_sy - 20, z = kv[2];
        E_FLASH_POS cx = 320 + (cx - 320) * g_z;
        cy = 240 + (cy - 240) * g_z;
        memset(v, 0, sizeof *v * 4);
        for (int i = 0; i < 4; i++) {
            v[i].sx = cx + (i == 1 || i == 2 ? 14.f : -14.f) * g_z;
            v[i].sy = cy + (i > 1 ? 14.f : -14.f) * g_z;
            v[i].sz = z;
            v[i].rhw = orto ? 1 : 1 / z;
            v[i].color = 0xFFFFFFFF;
            v[i].tu = i == 1 || i == 2;
            v[i].tv = i > 1;
        }
        IDirect3DDevice3_SetTexture(dev, 0, e_tex[1]);
        rs(D3DRENDERSTATE_ALPHABLENDENABLE, 1);
        rs(D3DRENDERSTATE_SRCBLEND, D3DBLEND_ONE);
        rs(D3DRENDERSTATE_DESTBLEND, D3DBLEND_ONE);
        rs(D3DRENDERSTATE_ZWRITEENABLE, 0);
        IDirect3DDevice3_DrawIndexedPrimitive(dev, D3DPT_TRIANGLELIST, D3DFVF_TLVERTEX, v, 4, (WORD*)q, 6, 0);
        IDirect3DDevice3_DrawPrimitive(dev, D3DPT_TRIANGLELIST, D3DFVF_TLVERTEX, v, 3, 0);
    }
    rs(D3DRENDERSTATE_ALPHABLENDENABLE, 0);
    rs(D3DRENDERSTATE_ZWRITEENABLE, 1);
    IDirect3DDevice3_SetTexture(dev, 0, NULL);
    return hr;
}

// Lines a third of a game pixel wide, elsewhere in every frame: dgVoodoo misses them when it looks for changed 640x480 pixels.
static void e_lines(void) {
    static D3DTLVERTEX v[6 * 40];
    memset(v, 0, sizeof v);
    for (int k = 0; k < 40; k++) {
        float x = 5.4f + k * 15 + e_n % 15;
        for (int i = 0; i < 6; i++) {
            D3DTLVERTEX* p = &v[k * 6 + i];
            p->sx = x + (i == 1 || i == 2 || i == 4 ? .3f : 0);
            p->sy = i == 2 || i == 4 || i == 5 ? 400.f : 100.f;
            p->sz = .001f;
            p->rhw = 1;
            p->color = 0xFF00FF00;
        }
    }
    rs(D3DRENDERSTATE_ZENABLE, 0);
    IDirect3DDevice3_BeginScene(dev);
    IDirect3DDevice3_DrawPrimitive(dev, D3DPT_TRIANGLELIST, D3DFVF_TLVERTEX, v, 240, 0);
    IDirect3DDevice3_EndScene(dev);
    rs(D3DRENDERSTATE_ZENABLE, 1);
}

static char e_name[320];
static int e_save;
static void(__cdecl* e_pres)(void);

static void __cdecl s_present(void) {
    if (e_save) {
        int n = gd.n;
        if (!n && ec_x) {
            ID3D11DeviceContext_GetDevice(ec_x, &gd.dev[0]);
            gd.n = 1;
        }
        target(dev, e_name);
        if (!n && ec_x)
            ID3D11Device_Release(gd.dev[0]);
        gd.n = n;
        e_save = 0;
    }
    e_pres();
}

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
        if (VirtualAllocEx(p.hProcess, (void*)0x400000, 0x240000, MEM_RESERVE | MEM_COMMIT, PAGE_EXECUTE_READWRITE)) {
            ResumeThread(p.hThread);
            if (WaitForSingleObject(p.hProcess, getenv("OKNO") ? INFINITE : 55000))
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

static int envi(const char* n, int d) {
    return getenv(n) ? atoi(getenv(n)) : d;
}

static int e_level(const char* lev) {  // the patch learns the level from the name of the opened file
#ifdef DLLKA
    char p[300];
    sprintf(p, "dat\\%s\\sprite.dat", lev);
    HANDLE h = CreateFileA(p, GENERIC_READ, 0, NULL, OPEN_EXISTING, 0, NULL);
    if (h != INVALID_HANDLE_VALUE)
        CloseHandle(h);
#else
    strcpy(g_level, lev);
#endif
    return 1;
}

static IDirectDrawSurface4* e_helper(void) {
    const char* p = getenv("POMOC") ? getenv("POMOC") : g_fs ? "gra" : "565";
    if (!strcmp(p, "brak"))
        return NULL;
    if (!strcmp(p, "gra")) {
        M(DWORD, 0x54B08C) = 1;
        int r = ((int(__cdecl*)(void))0x408480)();
        logf("0x408480 -> %d, 0x54B0B0 = %p", r, M(void*, 0x54B0B0));
    } else {
        DDSURFACEDESC2 d;
        memset(&d, 0, sizeof d);
        d.dwSize = sizeof d;
        d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT;
        d.dwWidth = 640;
        d.dwHeight = 480;
        d.ddsCaps.dwCaps = DDSCAPS_OFFSCREENPLAIN | DDSCAPS_VIDEOMEMORY;
        d.ddpfPixelFormat.dwSize = 32;
        d.ddpfPixelFormat.dwFlags = DDPF_RGB;
        d.ddpfPixelFormat.dwRGBBitCount = 16;
        d.ddpfPixelFormat.dwRBitMask = 0xF800;
        d.ddpfPixelFormat.dwGBitMask = 0x7E0;
        d.ddpfPixelFormat.dwBBitMask = 0x1F;
        IDirectDrawSurface4* s = NULL;
        HRESULT hr = IDirectDraw4_CreateSurface(dd, &d, &s, NULL);
        logf("powierzchnia pomocnicza 565: 0x%08lX", hr);
        M(void*, 0x54B0B0) = s;
    }
    return M(IDirectDrawSurface4*, 0x54B0B0);
}

int main(int ac, char** av) {
    if (ac < 4)
        return 9;
    if (!getenv("GRA_ADRESY"))
        return start();
    g_fs = !strcmp(av[1], "pelny");
    SetProcessDPIAware();
    char dir[MAX_PATH];
    GetCurrentDirectoryA(MAX_PATH, dir);
    strcat(dir, "\\");
    if (!e_exe()) {
        printf("nie wczytano gorky17.exe\n");
        return 2;
    }
    e_plant();
    M(DWORD, 0x54B0E0) = 0x42FC80;
    M(float, 0x51EC6C) = 1;
    M(float, 0x54C064) = 1;
    {
        static WORD own[640 * 480];
        M(void*, 0x54C054) = own;
    }
    int wzor = envi("WZOR", 0), linie = envi("LINIE", 0), praca = envi("PRACA", 0), gdzgon = envi("GDZGON", -1),
        utrata = envi("UTRATA", -1);
    double tempo = getenv("TEMPO") ? atof(getenv("TEMPO")) : 0;
    char wyl[200] = "";
    if (getenv("WYL"))
        strncpy(wyl, getenv("WYL"), 199);
    char wp[8][MAX_PATH];
    int nw = 0;
    for (char* q = strtok(wyl, ","); q && nw < 8; q = strtok(NULL, ",")) {
        sprintf(wp[nw], "%smod\\%s", dir, q);
        FILE* f = fopen(wp[nw++], "wb");
        if (f)
            fclose(f);
    }
    if (getenv("ZEPSUJ")) {
        sscanf(getenv("ZEPSUJ"), "%d,%d,%d", &e_bad_at, &e_bad_n, &e_bad_len);
        if (envi("ZGUBA", 0))
            e_bad_hr = DDERR_SURFACELOST;
    }
#ifdef DLLKA
    g_log = fopen(av[3], "w");
    const char* dn = getenv("DLL") ? getenv("DLL") : "winmm_gpu.dll";
    char dp[MAX_PATH];
    sprintf(dp, ".\\%s", dn);
    HMODULE L = LoadLibraryA(dp);
    logf("%s %p, blad %lu", dn, L, L ? 0 : GetLastError());
    if (!L)
        return 3;
    FARPROC tg = GetProcAddress(L, "timeGetTime");
    logf("timeGetTime przez latke %lu", tg ? ((DWORD(WINAPI*)(void))tg)() : 0);
#else
    e_real = envi("PRAWDZIWY", 0);
    InitializeCriticalSection(&g_cs);
    g_log = fopen(av[3], "w");
    SetUnhandledExceptionFilter(crash_handler);
    strcpy(g_dir, dir);
    g_dirlen = strlen(g_dir);
    install_locks();
    install_hdicons();
    install_light();
    if (envi("STANA", 0))
        gd.dead = 1;
    if (o_HdSpr)
        o_HdSpr = s_spr;
    if (!o_HdLock || !o_ZLock || !o_Skin || !o_RtBg) {
        logf("brak hakow");
        return 4;
    }
    o_RtBg = s_bg;
    e_pres = o_HdPresent;
    o_HdPresent = s_present;
    gd_install();
#endif
    for (int i = 0; i < nw; i++)
        DeleteFileA(wp[i]);
#ifdef DLLKA
    // 0x430720 is entered through the patch; its own code would need the game's map, so the rest of it becomes a jump to the test's background.
    {
        BYTE* p = (BYTE*)0x43072B;
        p[0] = 0x5F;
        p[1] = 0x5E;
        p[2] = 0xE9;
        *(DWORD*)(p + 3) = (DWORD)s_bg - (DWORD)(p + 7);
    }
#endif
    if (okno(g_fs))
        return 1;
    static DWORD fw[128];
    DDSCAPS2 zc = {DDSCAPS_ZBUFFER};
    IDirectDrawSurface4* zb;
    IDirect3DViewport3* vp;
    CK(IDirectDrawSurface4_GetAttachedSurface(bk, &zc, &zb));
    IDirect3DDevice3_GetCurrentViewport(dev, &vp);
    fw[0] = (DWORD)g_w;
    fw[1] = g_fs;
    fw[2] = 640;
    fw[3] = 480;
    memcpy(&fw[4], &g_r, 16);
    fw[10] = 640;
    fw[11] = 480;
    fw[12] = (DWORD)pr;
    fw[13] = (DWORD)bk;
    fw[14] = (DWORD)bk;
    fw[15] = (DWORD)zb;
    fw[16] = (DWORD)dev;
    fw[17] = (DWORD)vp;
    fw[18] = (DWORD)dd;
    M(DWORD*, 0x54B048) = fw;
    for (int k = 0; k < 3; k++)
        M(float, 0x602164 + 4 * k) = M(float, 0x60217C + 4 * k) = .5f;
    M(BYTE, 0x571610) = 1;
    M(int, 0x54C080) = M(int, 0x54C084) = 0;
    M(int, 0x54C088) = 639;
    M(int, 0x54C08C) = 479;
    e_helper();
    if (e_textures())
        return 1;
    BYTE* spr = NULL;
    {
        FILE* f = fopen("riffle.spr", "rb");
        if (f) {
            spr = malloc(65536);
            fread(spr, 1, 65536, f);
            fclose(f);
            e_spr.x[2] = *(DWORD*)(spr + 4) & 0xFFFF;
            e_spr.x[4] = (DWORD)spr;
        }
    }
#ifndef DLLKA
    for (int i = 0; spr && i < g_nhd; i++) {
        e_spr.x[2] = g_hd[i].n;
        if (hd_find((BYTE*)&e_spr, 0))
            break;
    }
    logf("ikon HD %d, klatek sprite'a %lu, rozpoznany %d", g_nhd, e_spr.x[2], spr && hd_find((BYTE*)&e_spr, 0) != NULL);
#endif
    FILE* sc = fopen(av[2], "r");
    char lev[300], bg[300], kl[300], out[300];
    int W, tx, ty, fl, N;
    DWORD *buf = &M(DWORD, 0x53D574), *pit = &M(DWORD, 0x53D570);
    int all = 0;
    while (sc && fscanf(sc, "%299s %299s %d %299s %d %d %d %d %299s", lev, bg, &W, kl, &tx, &ty, &fl, &N, out) == 9) {
        if (!klatka(kl) || !tlo(bg, W)) {
            logf("brak plikow %s %s", kl, bg);
            return 2;
        }
        int H;
        {
            FILE* f = fopen(bg, "rb");
            fseek(f, 0, SEEK_END);
            H = ftell(f) / 2 / W;
            fclose(f);
        }
        bgh = H;
        e_level(lev);
        logf("--- %s", out);
        int zp = strstr(out, "_zp") != NULL;
        float zs = strstr(out, "_z15") ? 1.5f : strstr(out, "_z20") ? 2.f : 1.f;
        int orto = strstr(lev, "heavy") != NULL, zd = 0;
        e_depth(W, H, wzor);
        ec_zero();
        double t0 = gd_ms(), tl = t0;
        M(int, 0x54C078) = W;
        M(int, 0x54C07C) = H;
        M(int, 0x61EA00) = 5;
#ifndef DLLKA
        memset(g_lu, 0, sizeof g_lu);
        g_lu_i = 0;
        g_lu_r = 12345;
        rt_flK = 0;
#endif
        for (e_n = 0; e_n < N; e_n++, all++) {
            MSG q;
            while (PeekMessageA(&q, NULL, 0, 0, PM_REMOVE))
                DispatchMessageA(&q);
            e_tick += 33;
            int last = e_n == N - 1;
            ec_seg(S_PRESENT);
            if (e_n == 30) {
                ec_zero();
                t0 = gd_ms();
            }
            // every frame but the last one looks elsewhere, so a picture that is one frame late cannot pass for a correct one
            g_sx = last ? tx : tx >= 48 ? tx - 40 - (e_n & 7) : tx + 40 + (e_n & 7);
            g_sy = last ? ty : ty >= 32 ? ty - 24 : ty + 24;
            g_z = !zp ? zs : last ? 1.35f : 1 + .05f * (e_n % 21);
            M(float, 0x51EC6C) = g_z;
            M(int, 0x54C068) = g_sx;
            M(int, 0x54C06C) = g_sy;
            e_camera(g_z, 1);
            e_camera(g_z, 1);
            g_sx = M(int, 0x54C068);
            g_sy = M(int, 0x54C06C);
#ifndef DLLKA
            if (!zd && rt.on) {
                zd = 1;
                e_depth(W, H, wzor);
            }
            if (e_n == gdzgon)
                gd_fail("PROBA", 0);
            memcpy(g_sph, kC, sizeof g_sph);
            g_nsph = knc;
#endif
            if (e_n == utrata)
                logf("odtworzenie wszystkich powierzchni 0x%08lX", IDirectDraw4_RestoreAllSurfaces(dd));
            ec_seg(S_ZLOCK);
            if ((char)e_call(0x4081E0, 0x420705, (DWORD)buf, (DWORD)pit, 1, 0)) {
                e_paint(e_z, e_zw, e_zh);
                ((void(__fastcall*)(void*))0x42FE20)((void*)0x54C010);
                ec_seg(S_ZUNLOCK);
                e_call(0x4083F0, 0x42074B, 0, 0, 0, 0);
            } else
                logf("blokada glebi nieudana, klatka %d", e_n);
            ec_seg(S_BGLOCK);
            if ((char)e_call(0x407ED0, 0x420786, (DWORD)buf, (DWORD)pit, 1, g_z > 1)) {
                ((void(__fastcall*)(void*, void*))0x430720)((void*)0x54C010, NULL);
                e_block(last ? 60 : 40, 60, 160, 30, 0x07FF);
                if (g_z > 1)
                    e_block(last ? 250 : 230, 200, 41, 13, 0x07FF);
                if (spr)
                    ((Spr_t)0x41B870)((BYTE*)&e_spr, NULL, last ? 300 : 340, 300, 0, NULL);
                if (!M(DWORD, 0x54B0F8))
                    ((void(__fastcall*)(void*))0x42FE20)((void*)0x54C010);
                ec_seg(S_BGUNLOCK);
                e_call(0x408160, 0x4207CE, 0, 0, 0, 0);
                if (M(DWORD, 0x54B0F8)) {
                    static int z1;
                    if (!z1++)
                        logf("gra sama kopiuje 0x54B0B0 (0x408540), klatka %d", e_n);
                    {
                        const int* c = (const int*)0x54C080;
                        e_call(0x408540, 0x4207F6, c[0], c[1], c[2], c[3]);
                    }
                }
            } else
                logf("blokada tla nieudana, klatka %d", e_n);
            ec_seg(S_MODELS);
            for (double w = gd_ms(); gd_ms() - w < praca;)
                ;
            IDirect3DDevice3_BeginScene(dev);
            HRESULT hm = modele(fl && e_n % 24 < 6, orto);
            IDirect3DDevice3_EndScene(dev);
            if (FAILED(hm))
                logf("modele 0x%08lX", hm);
            if (linie && !last)
                e_lines();
            ec_seg(S_PANEL);
            if ((char)e_call(0x407ED0, 0x420940, (DWORD)buf, (DWORD)pit, 0, 0)) {
                e_camera(1, 0);
                for (int y = 420; y < 470; y++)
                    for (int x = 20; x < 620; x++)
                        ((WORD*)((BYTE*)*buf + y * *pit))[x] = (WORD)(0x2104 + ((x >> 4) & 3) * 0x0841);
                if (spr)
                    ((Spr_t)0x41B870)((BYTE*)&e_spr, NULL, 420, 424, 0, NULL);
                ec_seg(S_PANELUN);
                e_call(0x408160, 0x420A16, 0, 0, 0, 0);
                e_camera(g_z, 1);
            } else
                logf("blokada panelu nieudana, klatka %d", e_n);
            ec_seg(S_PRESENT);
            int bz = e_n >= e_bad_n && e_n < e_bad_n + e_bad_len && e_bad_at >= 0;
            if (last || bz) {
                sprintf(e_name, bz ? "%s_awaria%d_%d.bmp" : "%s.bmp", out, e_bad_at, e_n);
                e_save = 1;
            }
            ((void(__cdecl*)(void))0x407DC0)();
#ifdef DLLKA
            if (last) {
                Sleep(80);
                shot(g_w, e_name);
            }
#endif
            if (tempo) {
                while (gd_ms() - tl < tempo)
                    if (tempo - (gd_ms() - tl) > 2)
                        Sleep(1);
                tl = gd_ms();
            }
        }
        ec_seg(S_PRESENT);
        if (N > 30) {
            logf("CZAS %s: %.3f ms na klatke", out, (gd_ms() - t0) / (N - 30));
            if (ec_x)
                ec_log(N - 30);
        }
#ifndef DLLKA
        logf("WYNIK %s: swiatlo %s %s, tlo %s, glebia %s, skinning %s, blyski %.2f, lusek %d, ostrych ikon %lu", out,
            rt.on ? "dziala" : "nie ma", rt.gpu ? "dgVoodoo" : "wlasne", lk[LK_BG].off ? "stare" : "nowe",
            lk[LK_Z].off ? "stara" : "nowa", lk[LK_SKIN].off ? "stary" : "nowy", rt_flK, g_lu_i, g_hs.shown);
#endif
    }
    ((void(__cdecl*)(void))0x408510)();
    logf("KONIEC");
    return 0;
}
