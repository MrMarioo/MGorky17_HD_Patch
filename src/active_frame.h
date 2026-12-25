// The running frame around the active hero's field: 0x47DD50 draws its 50 pieces one by one, all with the same texture and colour, added to the picture (ONE + ONE).
// Between its calls at 0x47DD85 and 0x47DE34 the pieces are collected and then sent to Direct3D as one draw. The file mod\stara_ramka turns this off.
#pragma once
#define RM_V 2048
#define RM_I 8192

static struct {
    int on, off, n, ni, kaw, kaw0, wys, kl;
    DWORD pt, fvf, f, pol, t5;
    void* d;
    double t0, ms;
} rm;

static BYTE rm_v[RM_V * 64];
static WORD rm_ix[RM_I];

static void rm_wyslij(void) {
    if (!rm.ni)
        return;
    IDirect3DDevice3* d = rm.d;
    DWORD s = rm.pol;
    IDirect3DDevice3_GetRenderState(d, D3DRENDERSTATE_SPECULARENABLE, &s);
    // 0x44D200 switches this state for every piece and has already restored it when the loop ends.
    if (s != rm.pol)
        IDirect3DDevice3_SetRenderState(d, D3DRENDERSTATE_SPECULARENABLE, rm.pol);
    HRESULT hr = o_RtDIP(d, rm.pt, rm.fvf, rm_v, rm.n, rm_ix, rm.ni, rm.f);
    if (s != rm.pol)
        IDirect3DDevice3_SetRenderState(d, D3DRENDERSTATE_SPECULARENABLE, s);
    static int nl;
    if (nl < 2) {
        nl++;
        logf("RAMKA: polaczona, kawalkow %d, wierzch %d, indeksow %d, kolor %08lX, hr 0x%08lX", rm.kaw - rm.kaw0, rm.n,
            rm.ni, *(DWORD*)(rm_v + 16), hr);
    }
    rm.wys++;
    rm.n = rm.ni = 0;
}

// Stands in for the game's DrawIndexedPrimitive: outside the frame it draws at once.
static HRESULT rm_dip(void* d, DWORD pt, DWORD fvf, void* v, DWORD n, WORD* ix, DWORD ni, DWORD f) {
    int st = rt_stride(fvf);
    if (!rm.on || rm.off)
        return o_RtDIP(d, pt, fvf, v, n, ix, ni, f);
    if (pt != D3DPT_TRIANGLELIST || st > 64 || n > RM_V || ni > RM_I) {
        rm_wyslij();
        rm.wys++;
        return o_RtDIP(d, pt, fvf, v, n, ix, ni, f);
    }
    if (rm.ni && (d != rm.d || fvf != rm.fvf || f != rm.f || rm.n + n > RM_V || rm.ni + ni > RM_I))
        rm_wyslij();
    if (!rm.ni) {
        rm.d = d;
        rm.pt = pt;
        rm.fvf = fvf;
        rm.f = f;
        rm.pol = 0;
        IDirect3DDevice3_GetRenderState((IDirect3DDevice3*)d, D3DRENDERSTATE_SPECULARENABLE, &rm.pol);
    }
    memcpy(rm_v + rm.n * st, v, n * st);
    for (DWORD i = 0; i < ni; i++)
        rm_ix[rm.ni + i] = (WORD)(ix[i] + rm.n);
    rm.n += n;
    rm.ni += ni;
    return S_OK;
}

static void __cdecl rm_start(void) {
    rm.t0 = gd_ms();
    rm.on = 1;
    rm.kaw0 = rm.kaw;
    rm.n = rm.ni = 0;
    ((void(__cdecl*)(void))0x408900)();
}

static void __cdecl rm_koniec(void) {
    rm_wyslij();
    rm.on = 0;
    ((void(__cdecl*)(void))0x408A30)();
    rm.ms += gd_ms() - rm.t0;
    rm.kl++;
    DWORD t = GetTickCount();
    if (!rm.t5)
        rm.t5 = t;
    if (t - rm.t5 < 5000)
        return;
    logf("RAMKA: 5 s: klatek %d, kawalkow na klatke %.1f, wywolan karty %.1f, CPU %.3f ms na klatke%s", rm.kl,
        (double)rm.kaw / rm.kl, (double)rm.wys / rm.kl, rm.ms / rm.kl, rm.off ? " (osobno)" : "");
    rm.t5 = t;
    rm.kl = rm.kaw = rm.wys = 0;
    rm.ms = 0;
}

static void rm_install(void) {
    char p[MAX_PATH];
    _snprintf(p, MAX_PATH, "%smod\\stara_ramka", g_dir);
    rm.off = GetFileAttributesA(p) != INVALID_FILE_ATTRIBUTES;
    if (!rp_call(0x47DD85, 0x408900, NULL, 1) || !rp_call(0x47DE34, 0x408A30, NULL, 1)) {
        logf("RAMKA: inna wersja exe, rysuje gra");
        return;
    }
    rp_call(0x47DD85, 0, (void*)rm_start, 0);
    rp_call(0x47DE34, 0, (void*)rm_koniec, 0);
    logf("RAMKA: podpieta%s", rm.off ? ", plik stara_ramka: kawalki osobno" : "");
}
