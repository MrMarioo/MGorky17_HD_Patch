// The whole patch with real models: fighters built like the game's are drawn by its own method 0x42A1E0 in the game's frame order.
// Usage: test_g.exe okno|pelny scene.txt log.txt [picture]. Scene lines: plansza name bg.raw width sx sy frames zoom | aktor model texture frame x y angle weapon|- wtexture|- burning(0/1) | ekran ... (the same, x y in background pixels) | blysk x y z | jedzie dx dy
// Environment: WYL=file,file switches in mod\, BEZOG=1 fire outside the screen as before the change, GDZGON=n shared device dies at frame n, UTRATA=n surfaces restored at frame n, RYBLAD=n module fails at frame n, SIATKI=n meshes freed at frame n, PRZEWIN=px scroll per frame, WYJATEK=n fault while collecting at frame n, BEZKOSCI=1 no bones for any fighter (the game does it for objects without animation)
#define main e_main
#include "test_e.c"
#undef main
#undef EXE
#pragma comment(lib, "gdiplus.lib")
#include <math.h>
#define h_FaceNormals sc_FaceNormals
#define h_NormNeg sc_NormNeg
#include "rys/scena.h"
#undef h_FaceNormals
#include "rys/obraz.h"
#define FMAX 10
static const GUID I_TEX = {0x93281502,0x8cf8,0x11d0,{0x89,0xab,0x00,0xa0,0xc9,0x05,0x41,0x29}};
static Actor act[FMAX]; static int na, pali[FMAX], k0[FMAX]; static char stn[32][64]; static int ntx = 2; static float bl[3]; static int blysk; static int jdx, jdy; static DWORD vt[64]; static BYTE plo[15][0x40]; static DWORD pl[16];
static int ekr[FMAX];   // position given in background pixels instead of the world
static void na_ziemi(float x, float y, float* o) { float p[3], e[3]; rt_unproj(x, y, rt.orto ? 0 : -.8f, p); rt_unproj(x, y, rt.orto ? 100 : -1.f, e); float t = (rt.gz - p[2]) / (e[2] - p[2]); for (int i = 0; i < 3; i++) o[i] = p[i] + (e[i] - p[i]) * t; }
static int __fastcall v_one(void* o, void* e) { (void)o; (void)e; return 1; }
static int texid(const char* n) {
    for (int i = 2; i < ntx; i++) if (!strcmp(stn[i], n)) return i; char p[300]; int w, h; _snprintf(p, 300, "../../../tekstury_nowe/%s.png", n); BYTE* b = img(p, &w, &h);
    DDSURFACEDESC2 d; memset(&d, 0, sizeof d); d.dwSize = sizeof d; d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT | DDSD_MIPMAPCOUNT; d.dwWidth = w; d.dwHeight = h; d.dwMipMapCount = 1; while ((w >> d.dwMipMapCount) && (h >> d.dwMipMapCount)) d.dwMipMapCount++; d.ddsCaps.dwCaps = DDSCAPS_TEXTURE | DDSCAPS_MIPMAP | DDSCAPS_COMPLEX; d.ddsCaps.dwCaps2 = DDSCAPS2_TEXTUREMANAGE;
    d.ddpfPixelFormat.dwSize = 32; d.ddpfPixelFormat.dwFlags = DDPF_RGB; d.ddpfPixelFormat.dwRGBBitCount = 16; d.ddpfPixelFormat.dwRBitMask = 0xF800; d.ddpfPixelFormat.dwGBitMask = 0x7E0; d.ddpfPixelFormat.dwBBitMask = 0x1F;
    IDirectDrawSurface4 *s, *t, *u; CK(IDirectDraw4_CreateSurface(dd, &d, &s, NULL)); t = s; for (;;) {
        DDSURFACEDESC2 q; memset(&q, 0, sizeof q); q.dwSize = sizeof q; CK(IDirectDrawSurface4_Lock(t, NULL, &q, DDLOCK_WAIT, NULL)); for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { BYTE* c = b + (y * w + x) * 4; ((WORD*)((BYTE*)q.lpSurface + y * q.lPitch))[x] = (WORD)((c[2] >> 3) << 11 | (c[1] >> 2) << 5 | c[0] >> 3); } IDirectDrawSurface4_Unlock(t, NULL);
        DDSCAPS2 c = { DDSCAPS_TEXTURE | DDSCAPS_MIPMAP }; if (w < 2 || h < 2 || FAILED(IDirectDrawSurface4_GetAttachedSurface(t, &c, &u))) break; t = u; w /= 2; h /= 2; for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) for (int k = 0; k < 4; k++) b[(y * w + x) * 4 + k] = (BYTE)((b[(y * 2 * w * 2 + x * 2) * 4 + k] + b[(y * 2 * w * 2 + x * 2 + 1) * 4 + k] + b[((y * 2 + 1) * w * 2 + x * 2) * 4 + k] + b[((y * 2 + 1) * w * 2 + x * 2 + 1) * 4 + k] + 2) / 4); }
    free(b); BYTE* o = calloc(1, 0x40); CK(IDirectDrawSurface4_QueryInterface(s, &I_TEX, (void**)(o + 8))); static char nm[32][96]; sprintf(nm[ntx], "gfx_3d\\%s.3df", n); *(char**)(o + 0x24) = nm[ntx]; G(0x54A5DC + ntx * 4, void*) = o; strcpy(stn[ntx], n); return ntx++;
}
static float levf(const char* s, const char* k) { const char* p = s; size_t n = strlen(k); while ((p = strstr(p, k)) && p[n] != '=' && p[n] != ' ') p += n; return p ? (float)atof(strchr(p, '=') + 1) : 0; }
static Level g_lev; static int g_first;
static void level_files(const char* lev) {   // camera from .lev, the level's own lights from .lts
    char p[300], s[400]; long n; const char* k = strrchr(lev, '_') + 1; _snprintf(p, 300, "../../dat_%s/%s.lev", k, lev); char* b = (char*)slurp(p, &n); b[n] = 0; Level* L = &g_lev; memset(L, 0, sizeof *L); L->front = levf(b, "frontPlane"); L->back = levf(b, "backPlane"); L->view[0] = levf(b, "viewX"); L->view[1] = levf(b, "viewY"); L->view[2] = levf(b, "viewZ"); L->aim[0] = levf(b, "aimX"); L->aim[1] = levf(b, "aimY"); L->aim[2] = levf(b, "aimZ"); L->angle = levf(b, "angle"); L->persp = L->angle > 0; free(b);
    _snprintf(p, 300, "../../dat_%s/%s.lts", k, lev); FILE* f = fopen(p, "r"); float a[7]; int c = 0; while (f && fgets(s, 400, f)) { if (sscanf(s, "pos: %f,%f,%f, color: %f,%f,%f, range: %f", a, a + 1, a + 2, a + 3, a + 4, a + 5, a + 6) == 7) { float* o = (float*)((BYTE*)0x612A00 + c++ * 0x30); memset(o, 0, 0x30); memcpy(o + 3, a + 3, 12); memcpy(o + 8, a, 12); o[11] = a[6]; } sscanf(s, "ambient=%f,%f,%f", (float*)0x602164, (float*)0x602168, (float*)0x60216C); sscanf(s, "directionalColor=%f,%f,%f", (float*)0x60217C, (float*)0x602180, (float*)0x602184); } if (f) fclose(f); else logf("brak %s", p);
    G(0x61EA00, int) = g_first = c; logf("plansza %s: swiatel gry %d, otoczenie %.2f, kierunkowe %.2f, kat %.1f", lev, c, G(0x602164, float), G(0x60217C, float), L->angle); }
static void fighter(int i) {
    Actor* a = &act[i]; if (!a->fake) a->fake = calloc(1, 0x25000); BYTE* f = a->fake; G(f, void*) = vt; G(f + 0x5C, int) = 1; G(f + 0x2C0, void*) = i + 1 < na ? act[i + 1].fake : NULL; G(f + 0x311C, int) = 0xFF; G(f + 0x3120, int) = 0; G(f + 0x2456C, void*) = &a->pos[0]; G(f + 0x24570, void*) = &a->pos[1]; G(f + 0x24574, void*) = &a->pos[2]; G(f + 0x2457C, void*) = &a->ang; memcpy(f + 0x24588, a->pose, 8); if (a->M->nb == 1 || envi("BEZKOSCI", 0)) G(f + 0x2458C, void*) = NULL; G(f + 0x245AC, int) = a->k % a->M->nk; G(f + 0x245C4, void*) = a->M->mo; G(f + 0x248DC, int) = pali[i]; }
static int __fastcall zly(void* o, void* e) { if (rh.mode == 1) { float t[9], tt[3]; rh_matrix(act[0].M->mo, t, tt); *(volatile int*)0 = 0; } return ((int(__fastcall*)(void*, void*))0x42A1E0)(o, 0); }
static int f_name(const BYTE* o) { const DWORD* A = pl; return A[1 + ((DWORD)((int)(ULONG_PTR)o >> 8) + G(0x54C37C, DWORD)) % A[0]]; }
static void quad(int tex, const float* P, float r) {
    static const WORD q[6] = {0, 1, 2, 0, 2, 3}; D3DTLVERTEX v[6]; float s[3]; rt_proj((float*)P, s); float z = rt.orto ? .45f : -s[2], cx = 320 + (s[0] - g_sx - 320) * g_z, cy = 240 + (s[1] - g_sy - 240) * g_z; r *= g_z; if (cx + r < 0 || cx - r > 640 || cy + r < 0 || cy - r > 480) return;
    memset(v, 0, sizeof v); for (int i = 0; i < 6; i++) { int c = q[i]; v[i].sx = cx + (c == 1 || c == 2 ? r : -r); v[i].sy = cy + (c > 1 ? r : -r); v[i].sz = z; v[i].rhw = rt.orto ? 1 : 1 / z; v[i].color = 0xFFFFFFFF; v[i].tu = (float)(c == 1 || c == 2); v[i].tv = (float)(c > 1); }
    IDirect3DDevice3_SetTexture(dev, 0, *(IDirect3DTexture2**)(G(0x54A5DC + tex * 4, BYTE*) + 8)); rs(D3DRENDERSTATE_ALPHABLENDENABLE, 1); rs(D3DRENDERSTATE_SRCBLEND, D3DBLEND_ONE); rs(D3DRENDERSTATE_DESTBLEND, D3DBLEND_ONE); rs(D3DRENDERSTATE_ZWRITEENABLE, 0); rs(D3DRENDERSTATE_ZENABLE, 0); { static WORD ix[6] = {0, 1, 2, 3, 4, 5}; if (tex == 1) IDirect3DDevice3_DrawIndexedPrimitive(dev, D3DPT_TRIANGLELIST, D3DFVF_TLVERTEX, v, 6, ix, 6, 0); else IDirect3DDevice3_DrawPrimitive(dev, D3DPT_TRIANGLELIST, D3DFVF_TLVERTEX, v, 6, 0); } rs(D3DRENDERSTATE_ZENABLE, 1); rs(D3DRENDERSTATE_ALPHABLENDENABLE, 0); rs(D3DRENDERSTATE_ZWRITEENABLE, 1); G(0x51C9D4, int) = -2; }
static int flame_tex(void) {   // a soft round spot for the flame and the shot
    for (int t = 0; t < 2; t++) { DDSURFACEDESC2 d; IDirectDrawSurface4* s; memset(&d, 0, sizeof d); d.dwSize = sizeof d; d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT; d.dwWidth = d.dwHeight = 64; d.ddsCaps.dwCaps = DDSCAPS_TEXTURE; d.ddsCaps.dwCaps2 = DDSCAPS2_TEXTUREMANAGE; d.ddpfPixelFormat.dwSize = 32; d.ddpfPixelFormat.dwFlags = DDPF_RGB; d.ddpfPixelFormat.dwRGBBitCount = 16; d.ddpfPixelFormat.dwRBitMask = 0xF800; d.ddpfPixelFormat.dwGBitMask = 0x7E0; d.ddpfPixelFormat.dwBBitMask = 0x1F;
        CK(IDirectDraw4_CreateSurface(dd, &d, &s, NULL)); memset(&d, 0, sizeof d); d.dwSize = sizeof d; CK(IDirectDrawSurface4_Lock(s, NULL, &d, DDLOCK_WAIT, NULL)); for (int y = 0; y < 64; y++) for (int x = 0; x < 64; x++) { float r = 1 - (float)sqrt((x - 31.5) * (x - 31.5) + (y - 31.5) * (y - 31.5)) / 31; if (r < 0) r = 0; ((WORD*)((BYTE*)d.lpSurface + y * d.lPitch))[x] = (WORD)((int)(31 * min(1, r * 2)) << 11 | (int)(63 * r) << 5 | (int)(31 * r * r * r)); } IDirectDrawSurface4_Unlock(s, NULL);
        IDirect3DTexture2* q; CK(IDirectDrawSurface4_QueryInterface(s, &I_TEX, (void**)&q)); if (t) { static DWORD o[16]; o[2] = (DWORD)q; o[9] = (DWORD)"gfx_3d\\effects\\chaingun\\blysk01.3df"; G(0x54A5DC + 4, void*) = o; } else for (int i = 0; i < 15; i++) { static char nm[15][64]; sprintf(nm[i], "gfx_3d\\effects\\flame\\plom%04d.3df", i + 1); G(plo[i] + 8, void*) = q; G(plo[i] + 0x24, char*) = nm[i]; G(0x54A5DC + (100 + i) * 4, void*) = plo[i]; pl[i + 1] = 100 + i; } }
    pl[0] = 15; G(0x63CED0, void*) = pl; return 0; }

// Runs the game's own instructions that fill the colour of the two hit lights, as the patch has left them.
static void cios_proba(void) {
    static float L[2][16]; static float poz[3] = { 7, 8, 9 }; BYTE* c = (BYTE*)VirtualAlloc(NULL, 4096, MEM_COMMIT, PAGE_EXECUTE_READWRITE); float *a = L[0], *b = L[1], *q = poz;
    memcpy(c, (void*)0x4917C2, 27); c[27] = 0xE8; *(int*)(c + 28) = (int)(0x4445D0 - (DWORD)(ULONG_PTR)(c + 32)); c[32] = 0xC3; BYTE* d = c + 64; memcpy(d, (void*)0x491CFB, 14); d[14] = 0xC3;
    __asm { pushad }  __asm { mov edi, a } __asm { lea edx, [edi + 0x20] } __asm { mov eax, q } __asm { mov ecx, [eax + 4] } __asm { mov ebx, c } __asm { call ebx } __asm { popad }
    __asm { pushad }  __asm { mov edi, b } __asm { mov ebx, d } __asm { call ebx } __asm { popad }
    logf("CIOS: czerwone swiatlo krwi %.2f %.2f %.2f (pozycja y z %.0f %.0f), biale swiatlo iskier %.2f %.2f %.2f", a[3], a[4], a[5], a[9], a[10], b[3], b[4], b[5]);
}
static void podglad(int* x, int* y, int W, int H, int N) {
    static int sp; if (!IsWindow(g_w)) { fclose(g_log); ExitProcess(0); } Sleep(12); okno_miejsce(); memcpy(&M(DWORD*, 0x54B048)[4], &g_r, 16); if (GetForegroundWindow() != g_w) return;
    #define KL(k) (GetAsyncKeyState(k) & 0x8000)
    if (KL(VK_ESCAPE)) DestroyWindow(g_w); *x += KL(VK_RIGHT) ? 6 : KL(VK_LEFT) ? -6 : 0; *y += KL(VK_DOWN) ? 6 : KL(VK_UP) ? -6 : 0; *x = max(0, min(W - 640, *x)); *y = max(0, min(H - 480, *y)); int s = KL(VK_SPACE) != 0; if (s && !sp && e_n > 10) e_n = N - 1; sp = s;
}
int main(int ac, char** av) {
    if (ac < 4) return 9; if (!getenv("GRA_ADRESY")) return start(); g_fs = !strcmp(av[1], "pelny"); SetProcessDPIAware(); char dir[MAX_PATH]; GetCurrentDirectoryA(MAX_PATH, dir); strcat(dir, "\\"); int gdzgon = envi("GDZGON", -1), utrata = envi("UTRATA", -1), ryblad = envi("RYBLAD", -1), siatki = envi("SIATKI", -1), przewin = envi("PRZEWIN", 0);
    if (!g_load("D:\\Steam\\steamapps\\common\\Gorky 17\\gorky17.exe")) { printf("nie wczytano gorky17.exe\n"); return 2; } e_plant(); M(DWORD, 0x54B0E0) = 0x42FC80; M(float, 0x51EC6C) = 1; M(float, 0x54C064) = 1; { static WORD own[640 * 480]; M(void*, 0x54C054) = own; }
    char wyl[200] = ""; if (getenv("WYL")) strncpy(wyl, getenv("WYL"), 199); char wp[8][MAX_PATH]; int nw = 0; for (char* q = strtok(wyl, ","); q && nw < 8; q = strtok(NULL, ",")) { sprintf(wp[nw], "%smod\\%s", dir, q); FILE* f = fopen(wp[nw++], "wb"); if (f) fclose(f); }
    InitializeCriticalSection(&g_cs); g_log = fopen(av[3], "w"); SetUnhandledExceptionFilter(crash_handler); strcpy(g_dir, dir); g_dirlen = strlen(g_dir); g_jmp(0x47E780, h_LitVert); g_jmp(0x4C67F0, h_FaceNormals);
    install_locks(); install_hdicons(); install_light(); if (!o_HdLock || !o_ZLock || !o_Skin || !o_RtBg) { logf("brak hakow"); return 4; } o_RtBg = s_bg; e_pres = o_HdPresent; o_HdPresent = s_present; gd_install(); for (int i = 0; i < nw; i++) DeleteFileA(wp[i]);
    cios_proba(); if (envi("CIOS", 0)) { fclose(g_log); return 0; }
    ((void(__cdecl*)(void))0x446DF0)(); if (okno(g_fs)) return 1; static DWORD fw[128]; DDSCAPS2 zc = {DDSCAPS_ZBUFFER}; IDirectDrawSurface4* zb; IDirect3DViewport3* vp; CK(IDirectDrawSurface4_GetAttachedSurface(bk, &zc, &zb)); IDirect3DDevice3_GetCurrentViewport(dev, &vp);
    fw[0] = (DWORD)g_w; fw[1] = g_fs; fw[2] = 640; fw[3] = 480; memcpy(&fw[4], &g_r, 16); fw[10] = 640; fw[11] = 480; fw[12] = (DWORD)pr; fw[13] = (DWORD)bk; fw[14] = (DWORD)bk; fw[15] = (DWORD)zb; fw[16] = (DWORD)dev; fw[17] = (DWORD)vp; fw[18] = (DWORD)dd; M(DWORD*, 0x54B048) = fw;
    M(BYTE, 0x571610) = 1; M(int, 0x54C080) = M(int, 0x54C084) = 0; M(int, 0x54C088) = 639; M(int, 0x54C08C) = 479; e_helper(); G(0x51C998, int) = 1; G(0x526D5C, float) = 1; if (flame_tex()) return 1; vt[0x50 / 4] = 0x42A1E0; vt[0x54 / 4] = envi("BEZOG", 0) ? 1 : 0x4DC560; vt[0x60 / 4] = (DWORD)v_one;
    FILE* sc = fopen(av[2], "r"); char ln[600], lev[100], bg[200], a[64], b[64], c[64], d[64]; int nsc = 0; if (!sc) return 5; 
    int W = 0, H = 0, tx = 0, ty = 0, N = 0; float zs = 1, x, y, g; int k, p; *lev = 0; SetCurrentDirectoryA(dir); SetCurrentDirectoryA("../rys");
    for (int more = 1; more;) {
        more = fgets(ln, 600, sc) != NULL; int nowa = !more || !strncmp(ln, "plansza", 7);
        if (nowa && *lev) {
            char out[300]; sprintf(out, "%s%s%d", dir, ac > 4 ? av[4] : "g", nsc++); logf("--- %s, postaci %d, zoom %.2f", lev, na, zs); e_level(lev); int zd = 0; e_depth(W, H, 0); M(int, 0x54C078) = W; M(int, 0x54C07C) = H; double t0 = gd_ms(); for (int i = 0; i < na; i++) if (!act[i].fake) act[i].fake = calloc(1, 0x25000); G(0x5A5BC8, void*) = na ? act[0].fake : NULL;
            for (e_n = 0; e_n < N; e_n++) { MSG q; if (g_podg) podglad(&tx, &ty, W, H, N); for (double w = gd_ms(); gd_ms() - w < envi("PRACA", 0);) YieldProcessor(); while (PeekMessageA(&q, NULL, 0, 0, PM_REMOVE)) DispatchMessageA(&q); e_tick += 33; G(0x54C37C, DWORD) = e_n / 3; int last = e_n == N - 1; g_z = zs; g_sx = tx - jdx * (N - 1 - e_n) - przewin * (N - 1 - e_n); g_sy = ty - jdy * (N - 1 - e_n); M(float, 0x51EC6C) = g_z; M(int, 0x54C068) = g_sx; M(int, 0x54C06C) = g_sy; e_camera(g_z, 1); e_camera(g_z, 1); g_sx = M(int, 0x54C068); g_sy = M(int, 0x54C06C); g_camera(&g_lev, W, H, g_sx, g_sy);
                if (!zd && rt.on && e_n) { zd = 1; e_depth(W, H, 0); if (envi("LAMPA", -1) >= 0) for (int j = 0; j < rt.nl; j++) if (j != envi("LAMPA", -1)) rt.L[j].cien = 1e-4f; for (int i = 0; i < na; i++) { float* q = act[i].pos; if (ekr[i]) na_ziemi(q[0], q[1], q); q[2] = rt.gz; logf("postac %d swiat %.0f %.0f %.0f", i, q[0], q[1], q[2]); } } if (e_n == gdzgon) gd_fail("PROBA", 0); if (e_n == utrata) logf("odtworzenie wszystkich powierzchni 0x%08lX", IDirectDraw4_RestoreAllSurfaces(dd)); if (e_n == ryblad) { rh.vp.Width = 40000; logf("PROBA: niemozliwy rozmiar celu"); }
                { int w = envi("WYJATEK", -2); if (e_n == w) vt[0x50 / 4] = (DWORD)zly; if (e_n == w + 1) { vt[0x50 / 4] = 0x42A1E0; logf("PROBA: po wyjatku, stos macierzy %d", G(0x5B2B64, int)); } }
                if (e_n == siatki) { for (int i = 0; i < na; i++) for (int m = 0; m < act[i].M->n; m++) sk_forget(act[i].M->arr + m * 0x88); logf("PROBA: siatki zapomniane"); }
                for (int i = 0; i < na; i++) { act[i].k = envi("STOI", 0) ? k0[i] : max(0, k0[i] - (N - 1 - e_n)); a_pose(&act[i]); fighter(i); if (act[i].W) w_attach(&act[i]); }
                DWORD *buf = &M(DWORD, 0x53D574), *pit = &M(DWORD, 0x53D570); if ((char)e_call(0x4081E0, 0x420705, (DWORD)buf, (DWORD)pit, 1, 0)) { e_paint(e_z, e_zw, e_zh); ((void (__fastcall*)(void*))0x42FE20)((void*)0x54C010); e_call(0x4083F0, 0x42074B, 0, 0, 0, 0); } else logf("blokada glebi nieudana, klatka %d", e_n);
                if ((char)e_call(0x407ED0, 0x420786, (DWORD)buf, (DWORD)pit, 1, g_z > 1)) { ((void (__fastcall*)(void*, void*))0x430720)((void*)0x54C010, NULL); if (!M(DWORD, 0x54B0F8)) ((void (__fastcall*)(void*))0x42FE20)((void*)0x54C010); e_call(0x408160, 0x4207CE, 0, 0, 0, 0); if (M(DWORD, 0x54B0F8)) { const int* c2 = (const int*)0x54C080; e_call(0x408540, 0x4207F6, c2[0], c2[1], c2[2], c2[3]); } } else logf("blokada tla nieudana, klatka %d", e_n);
                IDirect3DDevice3_BeginScene(dev); ((void(__cdecl*)(void))0x406CD0)(); ((void(__cdecl*)(int))0x408A50)(0); rs(D3DRENDERSTATE_CULLMODE, D3DCULL_NONE); rs(D3DRENDERSTATE_ZENABLE, 1); rs(D3DRENDERSTATE_ZWRITEENABLE, 1); rs(D3DRENDERSTATE_ZFUNC, D3DCMP_LESSEQUAL); rs(D3DRENDERSTATE_SHADEMODE, D3DSHADE_GOURAUD); G(0x51C9D4, int) = -2;
                for (int i = 0; i < na; i++) ((void(__fastcall*)(void*, void*))vt[0x50 / 4])(act[i].fake, 0);
                for (int i = 0; i < na; i++) if (pali[i] && G(act[i].fake + 0x3130, BYTE)) { float P[3] = {act[i].pos[0], act[i].pos[1], act[i].pos[2] + 42}; quad(f_name(act[i].fake), P, 26); } if (blysk && e_n >= N - 5) quad(1, bl, 12);
                if (last) { for (int i = 1; i <= RT_OG; i++) { RtDyn d = rt_dyn(i); if (d.K > .02f) logf("swieci ogien: %.0f %.0f %.0f, sila %.2f", d.P[0], d.P[1], d.P[2], d.K); } char s[300] = ""; for (int i = 0; i < na; i++) sprintf(s + strlen(s), " %d", G(act[i].fake + 0x3130, BYTE)); logf("widoczne (+0x3130):%s, ognie %d, bryl %d, latka %d gra %d", s, g_ogn, rt.nc, rh.ours, rh.game); }
                IDirect3DDevice3_EndScene(dev); if (last && ac > 4) { sprintf(e_name, "%s.bmp", out); e_save = 1; } ((void (__cdecl*)(void))0x407DC0)(); }
            logf("WYNIK %s: swiatlo %s %s, postacie %s, awaria %d, ms na klatke %.2f", lev, rt.on ? "dziala" : "nie ma", rt.gpu ? "dgVoodoo" : "wlasne", ry.on ? "latka" : "gra", rh.dead, (gd_ms() - t0) / N); na = 0; G(0x631DA0, int) = 0; memset(act, 0, sizeof act); blysk = 0; jdx = jdy = 0; }
        if (!more) break;
        { static float gl[8][12]; float v[7]; int c = G(0x631DA0, int); if (c < 8 && sscanf(ln, "gra %f %f %f %f %f %f %f", v, v + 1, v + 2, v + 3, v + 4, v + 5, v + 6) == 7) { memset(gl[c], 0, 48); memcpy(gl[c] + 8, v, 12); memcpy(gl[c] + 3, v + 3, 12); gl[c][11] = v[6]; ((void**)0x6319A0)[c] = gl[c]; G(0x631DA0, int) = c + 1; } }
        if (sscanf(ln, "plansza %99s %199s %d %d %d %d %f", lev, bg, &W, &tx, &ty, &N, &zs) == 7) { char p2[400]; sprintf(p2, "%s%s", dir, bg); if (!tlo(p2, W)) { logf("brak %s", p2); return 2; } FILE* f = fopen(p2, "rb"); fseek(f, 0, SEEK_END); H = ftell(f) / 2 / W; fclose(f); bgh = H; level_files(lev); }
        int e = !strncmp(ln, "ekran", 5); if (e) memcpy(ln, "aktor", 5);
        if (sscanf(ln, "aktor %63s %63s %d %f %f %f %63s %63s %d", a, b, &k, &x, &y, &g, c, d, &p) == 9 && na < FMAX) { Actor* o = &act[na]; o->M = mdl(a); o->tex = texid(b); if (*c != '-') { o->W = mdl(c); o->wtex = texid(d); } o->pos[0] = x; o->pos[1] = y; o->pos[2] = (float)envi("ZIEMIA", 0); o->ang = g; k0[na] = k; ekr[na] = e; pali[na++] = p; for (int i = 0; i < o->M->n; i++) G(o->M->arr + i * 0x88 + 0x6C, int) = o->tex; if (o->W) for (int i = 0; i < o->W->n; i++) G(o->W->arr + i * 0x88 + 0x6C, int) = o->wtex; }
        if (sscanf(ln, "blysk %f %f %f", bl, bl + 1, bl + 2) == 3) blysk = 1; sscanf(ln, "jedzie %d %d", &jdx, &jdy); }
    ((void (__cdecl*)(void))0x408510)(); logf("KONIEC"); fflush(g_log); ExitProcess(0);
}
