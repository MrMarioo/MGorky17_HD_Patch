// Connects the character renderer (swiatlo\gpu\rys) to the game's frame: meshes are collected in h_RtBg, prepared inside gd_pass
// and drawn by the hook on 0x44D200. Works only while the light runs on dgVoodoo's device; in every other case the game draws.
#pragma once
#define logf crt_logf   // the patch has its own logf
#include <math.h>
#undef logf
#define ry_log logf
#define sk_log logf
#include "../swiatlo/gpu/rys/draw.h"
#include "../swiatlo/gpu/rys/hook.h"
#include "../swiatlo/gpu/rt_csc.h"
#define RP_PLAIN 14   // most of the game's own lights passed on, they only light models
static struct { int allow, got, said, n, ours, game, mark, cast, tiles, tri, drop; double zb, pr; DWORD t0; } rp;

static void rp_koniec(void) { rh.mode = 0; rp.got = rp.said = 0; memset(&rh.vp, 0, sizeof rh.vp); rt_cien = NULL; RT_REL(ID3D11ComputeShader, rt_csc); if (ry.dev) ry_free(); }
static void rp_plansza(void) {
    rp_koniec(); if (!rp.allow) return;
    const char* no = rh.dead ? "wczesniejszy blad" : !rt.on ? "swiatlo wylaczone" : !rt.gpu ? "swiatlo na wlasnym urzadzeniu" : !rt.dep ? "brak glebi planszy" : !rt_zok() ? "nieznana glebia Direct3D planszy" : rt.nl > RY_STAT ? "za duzo lamp" : NULL;
    if (no) { logf("POSTACIE: rysuje gra (%s)", no); return; }
    static RyLevel v; memset(&v, 0, sizeof v); memcpy(v.M, rt.M, 36); memcpy(v.T, rt.T, 12); v.S = rt.S; v.za = rt.za; v.zb = rt.zb; v.orto = rt.orto; v.csx = rt.csx; v.csy = rt.csy; v.w = rt.w; v.h = rt.h; v.dep = rt.dep; v.nl = rt.nl;
    for (int l = 0; l < rt.nl; l++) { const RtLight* A = &rt.L[l]; RyLamp* o = &v.L[l]; float mx = max(A->c[0], max(A->c[1], A->c[2])); if (mx <= 0) mx = 1; memcpy(o->p, A->p, 12); o->r = A->r; for (int k = 0; k < 3; k++) o->c[k] = A->c[k] / mx; o->src = A->s; memcpy(o->d, A->d, 12); o->c0 = A->c0; o->c1 = A->c1; o->m = A->m; o->cien = A->cien; memcpy(o->sc, rt.sc[l], 12); }
    HRESULT hr = ry_init(rt.dev, &v); if (SUCCEEDED(hr)) hr = ID3D11Device_CreateComputeShader(rt.dev, g_rt_csc, sizeof g_rt_csc, NULL, &rt_csc);
    if (FAILED(hr)) { logf("POSTACIE: modul nie ruszyl (0x%08lX), postacie rysuje gra", hr); rp_koniec(); return; }
    rh.d3d = rt.dev; rh.ctx = rt.ctx; logf("POSTACIE: modul gotowy, lamp %d", rt.nl);
}
static int rp_gra(RyDyn* o, const float* t) { if (t[3] <= 0 && t[4] <= 0 && t[5] <= 0) return 0; memset(o, 0, sizeof *o); memcpy(o->p, t + 8, 12); o->r = t[11]; memcpy(o->c, t + 3, 12); o->plain = 1; return 1; }
static int rp_swiatla(RyDyn* o) {
    int n = 0, mx = min(RY_MAXL - rt.nl, 1 + RT_OG + RP_PLAIN), np = *(int*)0x631DA0, all = 0;
    // rt.hlsl finds the shadow maps of the shot and the fires by their fixed place in this list, so a dark one before a lit one keeps its place.
    int nd = 0; for (int i = 0; i <= RT_OG; i++) if (rt_dyn(i).K > 0.02f) nd = i + 1;
    for (int i = 0; i < nd && n < mx; i++) { RtDyn d = rt_dyn(i); RyDyn* q = &o[n++]; memset(q, 0, sizeof *q); q->src = 3; q->fire = i > 0; C_ASSERT(RY_OWN == RT_OWN); memcpy((void*)q->own, d.own, sizeof q->own); if (d.K <= 0.02f) { q->p[2] = -1e6f; q->r = 1; continue; } memcpy(q->p, d.P, 12); q->r = d.R; for (int k = 0; k < 3; k++) q->c[k] = d.C[k] * 3.5f * d.K * d.M; }
    for (int i = 0; i < np && i < 128; i++) { const float* t = ((const float**)0x6319A0)[i]; RyDyn q; if (t && rp_gra(&q, t)) { all++; if (n < mx) o[n++] = q; } }
    for (int i = 0; i < g_rt_first; i++) { RyDyn q; if (rp_gra(&q, (const float*)((BYTE*)0x612A00 + i * 0x30))) { all++; if (n < mx) o[n++] = q; } }
    static int nl; if (all > RP_PLAIN && nl++ < 3) logf("POSTACIE: swiatel samej gry %d, uzyte %d", all, RP_PLAIN); return n;
}
static int rp_wyjatek(const EXCEPTION_POINTERS* e) { const EXCEPTION_RECORD* r = e->ExceptionRecord; logf("POSTACIE: wyjatek %08lX w %p przy zbieraniu, postac %d, postacie rysuje gra", r->ExceptionCode, r->ExceptionAddress, rh.grp); return EXCEPTION_EXECUTE_HANDLER; }
// Collecting reads objects of the game that no test has seen. A fault there ends the module, not the game; 0x5B2B64 is the depth of the matrix stack.
static void rp_aktorzy(void) {
    int dep = *(int*)0x5B2B64; WORD cw; __asm { fnstcw cw } __try { rh_actors(); } __except (rp_wyjatek(GetExceptionInformation())) { __asm { fninit } __asm { fldcw cw } while (*(int*)0x5B2B64 > dep) rh_pop(); rh.dead = 1; }
}
// Runs the draw methods of all actors in collecting mode. Nothing is drawn; +0x3130 (visible) gets the value the real draw writes later.
static void rp_zbierz(void) {
    rh.mode = 0; rp.got = 0; if (!ry.on || rh.dead) return; DWORD* fw = HD_FW; if (!fw || !fw[16]) return; rh.dev3 = (IDirect3DDevice3*)(ULONG_PTR)fw[16]; double t = gd_ms();
    static RyDyn d[RY_MAXL]; rh_begin(d, rp_swiatla(d)); if (rh.mode != 1) return; rp_aktorzy(); rh.mode = 0; if (rh.dead) return; rp.got = 1;
    rt.nc = g_nsph; memcpy(rt.C, g_sph, sizeof rt.C);   // h_RtOmni has just noted the spheres of this frame
    rp.zb += gd_ms() - t;
}
static void rp_przed(void) {
    rt_cien = NULL; if (!rp.got) return; rp.got = 0; rh.mode = 1; double t = gd_ms(); if (rh_end()) rt_cien = ry_bind_shadows; rp.pr += gd_ms() - t;
    if (rt_cien && !rp.said) { rp.said = 1; logf("POSTACIE: pierwsza klatka gotowa, obiektow %d, postaci %d, modeli %d, siatek %d, kafli cienia %d, trojkatow w mapach %d, cel %.0fx%.0f", rh.all, rh.grp, rh.n, ry.nd_, ry.nt, ry.smtri, rh.vpp.Width, rh.vpp.Height); }
}
static int __fastcall rp_Model(BYTE* mod, void* edx, DWORD* pose, int idx, int flat, int a0, int a1) {
    if (rh.mode == 2 && !g_lu_drawn && !*(BYTE*)0x571611 && rh_plain(flat)) { g_lu_drawn = 1; lu_draw(rh.dev3); } return h_Model(mod, edx, pose, idx, flat, a0, a1);
}
static void rp_koniec_klatki(void) {
    if (!ry.on) { rh.mode = 0; return; } if (rh.ours || rh.game) { rp.n++; rp.ours += rh.ours; rp.game += rh.game; rp.mark += rh.mark; } if (rh.mode == 2) { rp.cast = ry.nd_; rp.tiles = ry.nt; rp.tri = ry.smtri; rp.drop += ry.drop; } rh.mode = 0; rh.ours = rh.game = rh.mark = 0;
    DWORD t = GetTickCount(); if (!rp.t0) rp.t0 = t; if (t - rp.t0 < 5000) return; rp.t0 = t;
    if (rp.n) logf("POSTACIE: 5 s: klatek %d, modeli na klatke: latka %.1f, gra %.1f, znaczniki i podswietlone %.1f | CPU: zbieranie %.2f ms, przygotowanie %.2f ms | siatek %d, kafli cienia %d (pominietych %d), trojkatow w mapach %d, swiatel ruchomych %d", rp.n, (double)rp.ours / rp.n, (double)rp.game / rp.n, (double)rp.mark / rp.n, rp.zb / rp.n, rp.pr / rp.n, rp.cast, rp.tiles, rp.drop, rp.tri, ry.nd);
    rp.n = rp.ours = rp.game = rp.mark = rp.drop = 0; rp.zb = rp.pr = 0;
}
// The two places where the game frees or rebuilds a mesh; a cached copy must not outlive it.
typedef int (__fastcall *RpZw_t)(void*, void*);
static int __fastcall rp_zw1(void* m, void* e) { sk_forget(m); return ((RpZw_t)0x4C6540)(m, e); }
static int __fastcall rp_zw2(void* m, void* e) { sk_forget(m); return ((RpZw_t)0x4C6A90)(m, e); }
static int rp_call(DWORD at, DWORD was, void* fn, int test) {
    BYTE* p = (BYTE*)(ULONG_PTR)at; DWORD old; if (test) return !IsBadReadPtr(p, 5) && p[0] == 0xE8 && at + 5 + *(int*)(p + 1) == was;
    VirtualProtect(p, 5, PAGE_EXECUTE_READWRITE, &old); *(int*)(p + 1) = (int)((BYTE*)fn - (p + 5)); VirtualProtect(p, 5, old, &old); FlushInstructionCache(GetCurrentProcess(), p, 5); return 1;
}
static void rp_install(void) {
    static const BYTE sig[] = { 0x83, 0xEC, 0x30, 0x8D, 0x44, 0x24, 0x00 }; char p[MAX_PATH]; _snprintf(p, MAX_PATH, "%smod\\swiatlo\\stare_postacie", g_dir);
    if (GetFileAttributesA(p) != INVALID_FILE_ATTRIBUTES) { logf("POSTACIE: plik stare_postacie, rysuje gra"); return; } if (!gd.allow || !o_HdPresent) { logf("POSTACIE: bez urzadzenia dgVoodoo, rysuje gra"); return; }
    if (!rp_call(0x4C63F5, 0x4C6540, NULL, 1) || !rp_call(0x44D153, 0x4C6A90, NULL, 1)) { logf("POSTACIE: inna wersja exe, rysuje gra"); return; }
    rh.orig = (RhModel)inline_hook(0x44D200, sig, sizeof sig, (void*)rp_Model, "postacie-model"); if (!rh.orig) return;
    rp_call(0x4C63F5, 0, (void*)rp_zw1, 0); rp_call(0x44D153, 0, (void*)rp_zw2, 0); gd_przed = rp_przed; rp.allow = 1;
}
