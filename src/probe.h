// Built only with /DPROBE: writes mod\probe_<level>.txt with the camera, the fighters and their size, for tools that place lamps.
#pragma once

// Return addresses of the game's code found on the stack.
static void probe_stack(const char* what) {
    char t[700];
    int n = 0;
    MEMORY_BASIC_INFORMATION mb;
    DWORD* s = (DWORD*)&mb;
    VirtualQuery(s, &mb, sizeof mb);
    DWORD* e = (DWORD*)((BYTE*)mb.BaseAddress + mb.RegionSize);
    for (; s < e && n < 640; s++)
        if (*s > 0x401010 && *s < 0x507000) {
            const BYTE* c = (const BYTE*)*s;
            if (c[-5] == 0xE8 || (c[-2] == 0xFF && (c[-1] & 0x38) == 0x10) ||
                (c[-3] == 0xFF && (c[-2] & 0x38) == 0x10) || (c[-6] == 0xFF && (c[-5] & 0x38) == 0x10))
                n += sprintf(t + n, " %06lX", *s);
        }
    logf("PROBNIK: %s, stos:%s", what, n ? t : " brak");
}

static void(WINAPI* o_ExitProcess)(UINT);
static int(WINAPI* o_MessageBoxA)(HWND, LPCSTR, LPCSTR, UINT);

static void WINAPI h_ExitProcess(UINT c) {
    probe_stack("ExitProcess");
    o_ExitProcess(c);
}

static int WINAPI h_MessageBoxA(HWND w, LPCSTR t, LPCSTR c, UINT f) {
    logf("PROBNIK: okienko [%s] %s", c ? c : "", t ? t : "");
    probe_stack("MessageBoxA");
    return o_MessageBoxA(w, t, c, f);
}

// 0x401F00 and 0x401C80 end the game: (text) and (code, text), a null text ends it silently.
typedef void(__cdecl* probe_fatal_t)(DWORD, DWORD, DWORD, DWORD, DWORD, DWORD);
static probe_fatal_t o_fatal1, o_fatal2;

static void probe_text(const char* f, DWORD t) {
    logf("PROBNIK: %s %08lX [%.200s] ostatni tekst [%.300s]", f, t, t ? (char*)t : "", (char*)0x532F1C);
    probe_stack(f);
}

static void __cdecl h_fatal1(DWORD a, DWORD b, DWORD c, DWORD d, DWORD e, DWORD f) {
    probe_text("401F00", a);
    o_fatal1(a, b, c, d, e, f);
}

static void __cdecl h_fatal2(DWORD a, DWORD b, DWORD c, DWORD d, DWORD e, DWORD f) {
    logf("PROBNIK: kod %lu", a);
    probe_text("401C80", b);
    o_fatal2(a, b, c, d, e, f);
}

static void probe_exit(HMODULE exe) {
    static const BYTE x[10] = {0x8B, 0x44, 0x24, 0x04, 0x81, 0xEC, 0x04, 0x04, 0x00, 0x00};
    o_fatal1 = (probe_fatal_t)inline_hook(0x401F00, x, 10, (void*)h_fatal1, "koniec-1");
    o_fatal2 = (probe_fatal_t)inline_hook(0x401C80, x, 10, (void*)h_fatal2, "koniec-2");
    iat_hook(exe, "KERNEL32.dll", "ExitProcess", (void*)h_ExitProcess, (void**)&o_ExitProcess);
    iat_hook(exe, "USER32.dll", "MessageBoxA", (void*)h_MessageBoxA, (void**)&o_MessageBoxA);
}

static void probe_level(void) {
    static char last[64];
    static int n;
    if (strcmp(last, g_level)) {
        lstrcpynA(last, g_level, sizeof last);
        n = 0;
    }
    if (++n != 90 || !rh.n)
        return;
    char p[MAX_PATH];
    _snprintf(p, MAX_PATH, "%smod\\probe_%s.txt", g_dir, g_level);
    FILE* f = fopen(p, "w");
    if (!f)
        return;
    const RyCam* c = &rh.cam;
    fprintf(f, "M");
    for (int i = 0; i < 9; i++)
        fprintf(f, " %.7g", c->P[i]);
    fprintf(f, "\nT %.7g %.7g %.7g\nscale %.6g\npersp %d\nscroll %d %d\n", c->PT[0], c->PT[1], c->PT[2],
        *(float*)0x51EC60, c->persp, *(int*)0x54C068, *(int*)0x54C06C);
    fprintf(f, "amb %.3f %.3f %.3f\ndir %.3f %.3f %.3f\ndirv %.3f %.3f %.3f\n", c->amb[0], c->amb[1], c->amb[2],
        c->dir[0], c->dir[1], c->dir[2], c->dd[0], c->dd[1], c->dd[2]);
    for (int i = 0; i < *(int*)0x61EA00 && i < 64; i++) {
        const float* t = (const float*)((BYTE*)0x612A00 + i * 0x30);
        fprintf(f, "omni %.0f %.0f %.0f r %.0f c %.2f %.2f %.2f\n", t[8], t[9], t[10], t[11], t[3], t[4], t[5]);
    }
    for (int g = 0; g < ry.ng; g++)
        if (ry.g[g].n)
            fprintf(f, "body %s lo %.1f %.1f %.1f hi %.1f %.1f %.1f\n", ry.g[g].name ? ry.g[g].name : "?",
                ry.g[g].lo[0], ry.g[g].lo[1], ry.g[g].lo[2], ry.g[g].hi[0], ry.g[g].hi[1], ry.g[g].hi[2]);
    fclose(f);
}

// Camera tour: mod\scroll.txt holds "x y" lines, each is held for 120 frames after the first 300 of a level.
static void probe_scroll(void) {
    static int at[64][2], n = -1;
    static char lev[64];
    static DWORD t0;
    if (n < 0) {
        char f[MAX_PATH];
        _snprintf(f, MAX_PATH, "%smod\\scroll.txt", g_dir);
        FILE* h = fopen(f, "r");
        for (n = 0; h && n < 64 && fscanf(h, "%d %d", &at[n][0], &at[n][1]) == 2;)
            n++;
        if (h)
            fclose(h);
    }
    if (strcmp(lev, g_level)) {
        strcpy(lev, g_level);
        t0 = GetTickCount();
    }
    int k = ((int)(GetTickCount() - t0) - 6000) / 2000;
    if (n && GetTickCount() - t0 >= 6000 && k < n) {
        *(int*)0x54C068 = at[k][0];
        *(int*)0x54C06C = at[k][1];
    }
}
