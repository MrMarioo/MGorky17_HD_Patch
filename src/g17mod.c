// Gorky 17 mod loader, built as a winmm.dll proxy (mss32.dll imports winmm, so it loads at startup).
// - forwards every winmm export to the system winmm.dll
// - file overlay: if <game>\mod\<relative path> exists, the game opens that file instead
// - diagnostic log: <game>\g17mod.log (opened files, LoadLibrary/GetProcAddress, DirectDraw modes/surfaces, D3D interfaces)
// Original game files are never modified. Delete winmm.dll to disable.
#define WIN32_LEAN_AND_MEAN
#define _CRT_SECURE_NO_WARNINGS
#include <windows.h>
#include <stdio.h>
#include <stdarg.h>
#include <string.h>
#include <stdlib.h>
#include <ctype.h>

static FARPROC winmm_procs[256];
#include "winmm_exports.h"

static char g_dir[MAX_PATH];  // game folder, with trailing backslash
static size_t g_dirlen;
static FILE* g_log;
static CRITICAL_SECTION g_cs;

static void logf(const char* fmt, ...) {
    if (!g_log)
        return;
    EnterCriticalSection(&g_cs);
    SYSTEMTIME t;
    GetLocalTime(&t);
    fprintf(g_log, "%02d:%02d:%02d.%03d ", t.wHour, t.wMinute, t.wSecond, t.wMilliseconds);
    va_list a;
    va_start(a, fmt);
    vfprintf(g_log, fmt, a);
    va_end(a);
    fputc('\n', g_log);
    fflush(g_log);
    LeaveCriticalSection(&g_cs);
}

// ---------- file overlay ----------
// returns pointer to redirected path (thread-local buffer) or the original
static const char* overlay(const char* path, const char* who) {
    static __declspec(thread) char out[MAX_PATH * 2];
    char full[MAX_PATH * 2];
    if (!path || !GetFullPathNameA(path, sizeof full, full, NULL))
        return path;
    if (_strnicmp(full, g_dir, g_dirlen) != 0)
        return path;
    const char* rel = full + g_dirlen;
    if (_strnicmp(rel, "mod\\", 4) == 0)
        return path;
    _snprintf(out, sizeof out, "%smod\\%s", g_dir, rel);
    out[sizeof out - 1] = 0;
    DWORD a = GetFileAttributesA(out);
    if (a != INVALID_FILE_ATTRIBUTES && !(a & FILE_ATTRIBUTE_DIRECTORY)) {
        logf("%s: %s -> mod\\%s", who, rel, rel);
        return out;
    }
    return path;
}

typedef HANDLE(WINAPI* CreateFileA_t)(LPCSTR, DWORD, DWORD, LPSECURITY_ATTRIBUTES, DWORD, DWORD, HANDLE);
typedef HFILE(WINAPI* OpenFile_t)(LPCSTR, LPOFSTRUCT, UINT);
typedef DWORD(WINAPI* GetFileAttributesA_t)(LPCSTR);
typedef HMODULE(WINAPI* LoadLibraryA_t)(LPCSTR);
typedef FARPROC(WINAPI* GetProcAddress_t)(HMODULE, LPCSTR);
static CreateFileA_t o_CreateFileA;
static OpenFile_t o_OpenFile;
static GetFileAttributesA_t o_GetFileAttributesA;
static LoadLibraryA_t o_LoadLibraryA;
static GetProcAddress_t o_GetProcAddress;

static char g_level[64];

static void note_level(const char* n) {
    const char* a = n ? strstr(n, "dat\\") : NULL;
    if (!a)
        return;
    a += 4;
    const char* b = strchr(a, 0x5C);
    if (!b || b - a <= 0 || b - a >= 63 || (_stricmp(b, "\\sprite.dat") && _stricmp(b, "\\other.dat")))
        return;
    if (b - a == 6 && !_strnicmp(a, "common", 6))
        return;
    if (b - a > 2 && b[-2] == 0x2E)
        return;
    memcpy(g_level, a, b - a);
    g_level[b - a] = 0;
}

static HANDLE WINAPI h_CreateFileA(
    LPCSTR n, DWORD acc, DWORD sh, LPSECURITY_ATTRIBUTES sa, DWORD cd, DWORD fl, HANDLE t) {
    note_level(n);
    const char* p = overlay(n, "CreateFileA");
    HANDLE h = o_CreateFileA(p, acc, sh, sa, cd, fl, t);
    logf("open %s%s", n ? n : "(null)", h == INVALID_HANDLE_VALUE ? " [FAIL]" : "");
    return h;
}

static HFILE WINAPI h_OpenFile(LPCSTR n, LPOFSTRUCT of, UINT st) {
    HFILE h = OpenFile(overlay(n, "OpenFile"), of, st);
    logf("OpenFile %s%s", n ? n : "(null)", h == HFILE_ERROR ? " [FAIL]" : "");
    return h;
}

static DWORD WINAPI h_GetFileAttributesA(LPCSTR n) {
    return o_GetFileAttributesA(overlay(n, "GetFileAttributesA"));
}

static HMODULE WINAPI h_LoadLibraryA(LPCSTR n) {
    HMODULE m = o_LoadLibraryA(n);
    logf("LoadLibraryA %s -> %p", n ? n : "(null)", m);
    return m;
}

static FARPROC d6_export(const char* n);

static FARPROC WINAPI h_GetProcAddress(HMODULE m, LPCSTR n) {
    FARPROC f = (ULONG_PTR)n > 0xffff ? d6_export(n) : NULL;
    if (!f)
        f = o_GetProcAddress(m, n);
    if ((ULONG_PTR)n > 0xffff)
        logf("GetProcAddress %s -> %p", n, f);
    else
        logf("GetProcAddress #%u -> %p", (unsigned)(ULONG_PTR)n, f);
    return f;
}

// ---------- DirectDraw diagnostics (vtable hooks on the object the game gets) ----------
typedef HRESULT(WINAPI* DDCreate_t)(GUID*, void**, void*);
static DDCreate_t o_DirectDrawCreate;
typedef HRESULT(STDMETHODCALLTYPE* QI_t)(void*, REFIID, void**);
typedef HRESULT(STDMETHODCALLTYPE* SDM1_t)(void*, DWORD, DWORD, DWORD);
typedef HRESULT(STDMETHODCALLTYPE* CS_t)(void*, void*, void**, void*);
static QI_t o_QI;
static SDM1_t o_SDM1;
static CS_t o_CS;
static DWORD* g_hist;
static HRESULT STDMETHODCALLTYPE h_Flip(void*, void*, DWORD);
typedef HRESULT(STDMETHODCALLTYPE* Flip_t)(void*, void*, DWORD);
static Flip_t o_Flip;
static void patch(void** slot, void* fn, void** orig);

static const char* iidname(REFIID r) {
    static const struct {
        DWORD d1;
        const char* n;
    } k[] = {
        {0x6C14DB80, "IDirectDraw"},
        {0xB3A6F3E0, "IDirectDraw2"},
        {0x9C59509A, "IDirectDraw4"},
        {0x15e65ec0, "IDirectDraw7"},
        {0x3BBA0080, "IDirect3D"},
        {0x6aae1ec1, "IDirect3D2"},
        {0xbb223240, "IDirect3D3"},
        {0xf5049e77, "IDirect3D7"},
        {0x6C14DB81, "IDirectDrawSurface"},
        {0x57805885, "IDirectDrawSurface2"},
        {0xDA044E00, "IDirectDrawSurface3"},
        {0x0B2B8630, "IDirectDrawSurface4"},
        {0x84e63de0, "IID_IDirect3DHALDevice"},
        {0xa4665c60, "IID_IDirect3DRGBDevice"},
        {0xf2086b20, "IID_IDirect3DMMXDevice"},
        {0x50936643, "IID_IDirect3DRampDevice"},
    };

    for (int i = 0; i < (int)(sizeof k / sizeof k[0]); i++)
        if (r->Data1 == k[i].d1)
            return k[i].n;
    return "?";
}

static HRESULT STDMETHODCALLTYPE h_QI(void* self, REFIID r, void** o) {
    HRESULT hr = o_QI(self, r, o);
    logf("IDirectDraw::QueryInterface {%08lX-...} %s -> 0x%08lX", r->Data1, iidname(r), hr);
    return hr;
}

static HRESULT STDMETHODCALLTYPE h_SDM1(void* self, DWORD w, DWORD h, DWORD bpp) {
    HRESULT hr = o_SDM1(self, w, h, bpp);
    logf("IDirectDraw::SetDisplayMode %lux%lu %lubpp -> 0x%08lX", w, h, bpp, hr);
    return hr;
}

static HRESULT STDMETHODCALLTYPE h_CS(void* self, void* desc, void** surf, void* u) {
    HRESULT hr = o_CS(self, desc, surf, u);
    DWORD* d = (DWORD*)desc;  // DDSURFACEDESC: dwSize, dwFlags, dwHeight, dwWidth, ... ddsCaps at offset 104
    logf("IDirectDraw::CreateSurface flags=%08lX %lux%lu caps=%08lX -> 0x%08lX", d[1], d[3], d[2], d[26], hr);
    if (SUCCEEDED(hr) && surf && *surf && (d[26] & 0x200) && g_hist) {
        void** vt = *(void***)*surf;
        patch(&vt[11], (void*)h_Flip, (void**)&o_Flip);
    }
    return hr;
}

static void patch(void** slot, void* fn, void** orig) {
    DWORD old;
    if (*orig)
        return;
    *orig = *slot;
    VirtualProtect(slot, sizeof(void*), PAGE_EXECUTE_READWRITE, &old);
    *slot = fn;
    VirtualProtect(slot, sizeof(void*), old, &old);
}

static void gd_start(void);
static HRESULT d6_open(void** dd);

#ifdef DD_TRACE
#include "dd_trace.h"
#endif

static HRESULT WINAPI h_DirectDrawCreate(GUID* g, void** dd, void* u) {
    gd_start();
    HRESULT hr = d6_open(dd);
    if (FAILED(hr))
        hr = o_DirectDrawCreate(g, dd, u);
    logf("DirectDrawCreate guid=%p -> 0x%08lX", g, hr);
    if (SUCCEEDED(hr) && dd && *dd) {
#ifdef DD_TRACE
        tr_start(*dd);
#endif
        void** vt = *(void***)*dd;
        patch(&vt[0], (void*)h_QI, (void**)&o_QI);
        patch(&vt[6], (void*)h_CS, (void**)&o_CS);
        patch(&vt[21], (void*)h_SDM1, (void**)&o_SDM1);
    }
    return hr;
}

// ---------- IAT patching of gorky17.exe ----------
static void iat_hook(HMODULE mod, const char* dll, const char* fn, void* hook, void** orig) {
    BYTE* b = (BYTE*)mod;
    IMAGE_NT_HEADERS* nt = (IMAGE_NT_HEADERS*)(b + ((IMAGE_DOS_HEADER*)b)->e_lfanew);
    IMAGE_DATA_DIRECTORY dirent = nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_IMPORT];
    if (!dirent.VirtualAddress)
        return;
    for (IMAGE_IMPORT_DESCRIPTOR* d = (IMAGE_IMPORT_DESCRIPTOR*)(b + dirent.VirtualAddress); d->Name; d++) {
        if (_stricmp((char*)(b + d->Name), dll) != 0)
            continue;
        IMAGE_THUNK_DATA* names =
            (IMAGE_THUNK_DATA*)(b + (d->OriginalFirstThunk ? d->OriginalFirstThunk : d->FirstThunk));
        IMAGE_THUNK_DATA* addrs = (IMAGE_THUNK_DATA*)(b + d->FirstThunk);
        for (; names->u1.AddressOfData; names++, addrs++) {
            if (IMAGE_SNAP_BY_ORDINAL(names->u1.Ordinal))
                continue;
            IMAGE_IMPORT_BY_NAME* ibn = (IMAGE_IMPORT_BY_NAME*)(b + names->u1.AddressOfData);
            if (strcmp((char*)ibn->Name, fn) != 0)
                continue;
            DWORD old;
            if (orig)
                *orig = (void*)addrs->u1.Function;
            VirtualProtect(&addrs->u1.Function, sizeof(void*), PAGE_EXECUTE_READWRITE, &old);
            addrs->u1.Function = (ULONG_PTR)hook;
            VirtualProtect(&addrs->u1.Function, sizeof(void*), old, &old);
            logf("hook %s!%s", dll, fn);
        }
    }
}

// ---------- inline hooks (code patches in gorky17.exe, Steam build) ----------
// Writes a JMP at `at` to `fn`; returns a trampoline that runs the `n` stolen bytes and jumps back.
// Refuses to patch if the bytes are not exactly `expect` (different exe version).
static void* inline_hook(DWORD at, const BYTE* expect, int n, void* fn, const char* name) {
    BYTE* p = (BYTE*)at;
    if (IsBadReadPtr(p, n) || memcmp(p, expect, n) != 0) {
        logf("patch %s: SKIPPED (bytes differ, other exe version?)", name);
        return NULL;
    }
    BYTE* tr = (BYTE*)VirtualAlloc(NULL, 32, MEM_COMMIT | MEM_RESERVE, PAGE_EXECUTE_READWRITE);
    memcpy(tr, p, n);
    tr[n] = 0xE9;
    *(DWORD*)(tr + n + 1) = (DWORD)(p + n) - (DWORD)(tr + n + 5);
    DWORD old;
    VirtualProtect(p, n, PAGE_EXECUTE_READWRITE, &old);
    p[0] = 0xE9;
    *(DWORD*)(p + 1) = (DWORD)fn - (DWORD)(p + 5);
    for (int i = 5; i < n; i++)
        p[i] = 0x90;
    VirtualProtect(p, n, old, &old);
    FlushInstructionCache(GetCurrentProcess(), p, n);
    logf("patch %s at %08lX: OK", name, at);
    return tr;
}

// 3DF header parser 0x43f070(reader, info). info: [0]=width [1]=height [2]=smallLodLog2 [3]=largeLodLog2
// [4]=aspect [5]=format [8]=data bytes of all mip levels. The original maps sizes only up to 256 (log2 8);
// for 512 the large lod stays 0 -> one mip, wrong data size -> black texture. Fix it up afterwards.
typedef void(__cdecl* Parse3df_t)(void*, DWORD*);
static Parse3df_t o_Parse3df;
static int g_big_tex;

static void __cdecl h_Parse3df(void* rdr, DWORD* info) {
    o_Parse3df(rdr, info);
    DWORD w = info[0], h = info[1], big = w > h ? w : h;
    if (big <= 256)
        return;
    int lg = 0;
    while ((1u << lg) < big)
        lg++;
    info[3] = lg;
    DWORD fmt = info[5], bpp = (fmt == 0xa || fmt == 0xc) ? 2 : 1, total = 0;
    int levels = (int)info[3] - (int)info[2] + 1;
    for (int i = 0; i < levels; i++) {
        total += w * h * bpp;
        if (w > 1)
            w >>= 1;
        if (h > 1)
            h >>= 1;
    }
    info[8] = total;
    if (g_big_tex++ < 50)
        logf("3df %lux%lu fmt=%lu lod %lu..%lu -> %lu bytes", info[0], info[1], fmt, info[2], info[3], total);
}

// size -> log2 code helper 0x409f80 (handles 2..256); add 512/1024/2048
typedef int(__cdecl* SizeCode_t)(int);
static SizeCode_t o_SizeCode;

static int __cdecl h_SizeCode(int s) {
    if (s == 512)
        return 9;
    if (s == 1024)
        return 10;
    if (s == 2048)
        return 11;
    return o_SizeCode(s);
}

// ---- diagnostics: game's own debug logger (0x437330, printf-style, normally disabled) -> g17mod.log
static volatile LONG g_gamelog_lines;

static void __cdecl h_GameLog(const char* fmt, ...) {
    if (InterlockedIncrement(&g_gamelog_lines) > 20000)
        return;
    char buf[1024];
    va_list ap;
    va_start(ap, fmt);
    _vsnprintf(buf, sizeof buf - 1, fmt, ap);
    va_end(ap);
    buf[sizeof buf - 1] = 0;
    size_t n = strlen(buf);
    while (n && (buf[n - 1] == '\n' || buf[n - 1] == '\r'))
        buf[--n] = 0;
    logf("game: %s", buf);
}

// ---- diagnostics: crash logger (registers + probable call stack inside gorky17.exe)
static int is_ret_addr(DWORD v) {
    if (v < 0x401005 || v > 0x5072a2)
        return 0;
    const BYTE* p = (const BYTE*)v;
    return p[-5] == 0xE8 || (p[-2] == 0xFF && (p[-1] & 0x38) == 0x10) || (p[-3] == 0xFF && (p[-2] & 0x38) == 0x10) ||
           (p[-6] == 0xFF && (p[-5] & 0x38) == 0x10) || (p[-7] == 0xFF && (p[-6] & 0x38) == 0x10);
}

static LONG CALLBACK crash_handler(EXCEPTION_POINTERS* ep) {
    DWORD code = ep->ExceptionRecord->ExceptionCode;
    if (code != EXCEPTION_ACCESS_VIOLATION && code != EXCEPTION_ILLEGAL_INSTRUCTION &&
        code != EXCEPTION_INT_DIVIDE_BY_ZERO && code != EXCEPTION_STACK_OVERFLOW && code != 0xC0000374)
        return EXCEPTION_CONTINUE_SEARCH;
    static LONG once;
    if (InterlockedIncrement(&once) > 3)
        return EXCEPTION_CONTINUE_SEARCH;
    CONTEXT* c = ep->ContextRecord;
    logf("CRASH code=%08lX at %08lX (rw=%lu addr=%08lX)", code, (DWORD)(ULONG_PTR)ep->ExceptionRecord->ExceptionAddress,
        ep->ExceptionRecord->NumberParameters > 0 ? (DWORD)ep->ExceptionRecord->ExceptionInformation[0] : 0,
        ep->ExceptionRecord->NumberParameters > 1 ? (DWORD)ep->ExceptionRecord->ExceptionInformation[1] : 0);
    logf("  eax=%08lX ebx=%08lX ecx=%08lX edx=%08lX esi=%08lX edi=%08lX ebp=%08lX esp=%08lX eip=%08lX", c->Eax, c->Ebx,
        c->Ecx, c->Edx, c->Esi, c->Edi, c->Ebp, c->Esp, c->Eip);
    char line[1024];
    int len = _snprintf(line, sizeof line, "  stos:");
    DWORD* sp = (DWORD*)(ULONG_PTR)c->Esp;
    int found = 0;
    for (int i = 0; i < 2048 && found < 24; i++) {
        DWORD v;
        __try {
            v = sp[i];
        } __except (EXCEPTION_EXECUTE_HANDLER) {
            break;
        }
        int ok = 0;
        __try {
            ok = is_ret_addr(v);
        } __except (EXCEPTION_EXECUTE_HANDLER) {
            ok = 0;
        }
        if (ok) {
            len += _snprintf(line + len, sizeof line - len, " %08lX(+%X)", v, i * 4);
            found++;
            if (len > 900)
                break;
        }
    }
    logf("%s", line);
    if (g_log)
        fflush(g_log);
    return EXCEPTION_CONTINUE_SEARCH;
}

// ---- engine limit: per-vertex scratch arrays were 1024 entries (static at 0x5B2B80 / 0x5B4B80);
// relocate them to 65536 entries so meshes with more vertices don't overwrite engine globals.
#include "vtx_sites.h"

static void patch_vertex_arrays(void) {
    const DWORD N = 65536, SZ = N * 8;
    BYTE* mem = (BYTE*)VirtualAlloc(NULL, SZ * 2, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
    if (!mem) {
        logf("patch vertex-arrays: alloc FAILED");
        return;
    }
    DWORD nA = (DWORD)(ULONG_PTR)mem, nB = nA + SZ;
    int n = (int)(sizeof vtx_sites / sizeof vtx_sites[0]), bad = 0;
    for (int i = 0; i < n; i++)
        if (*(DWORD*)(ULONG_PTR)vtx_sites[i][0] != vtx_sites[i][1])
            bad++;
    if (bad) {
        logf("patch vertex-arrays: %d/%d sites differ, SKIPPED", bad, n);
        return;
    }
    for (int i = 0; i < n; i++) {
        DWORD *p = (DWORD*)(ULONG_PTR)vtx_sites[i][0], old = vtx_sites[i][1], nv;
        if (old == 0x5B2B80)
            nv = nA;
        else if (old == 0x5B2B84)
            nv = nA + 4;
        else if (old == 0x5B4B80)
            nv = nB;
        else
            nv = nB + 4;
        DWORD prot;
        VirtualProtect(p, 4, PAGE_EXECUTE_READWRITE, &prot);
        *p = nv;
        VirtualProtect(p, 4, prot, &prot);
    }
    FlushInstructionCache(GetCurrentProcess(), NULL, 0);
    logf("patch vertex-arrays: %d sites -> %08lX/%08lX (%lu vertices): OK", n, nA, nB, N);
}

// ---- engine limit: per-mesh triangle index list (u16) was static at 0x5A7FF8, 0x3000 bytes = 2048 triangles,
// filled without a bounds check (count at 0x5B2B7C). Bigger meshes overwrote the clip-vertex pool at 0x5AAFF8
// -> crash at 0x4479F1 when such a mesh is clipped at the screen edge. Relocate to 262144 triangles.
static const DWORD idx_sites[] = {0x40E89F, 0x446EC9, 0x44701B, 0x447127, 0x44727D, 0x4478A1, 0x447A62, 0x447F8C,
    0x448151, 0x4486AA, 0x44886E, 0x448D92, 0x448F57};  // all hold 0x5A7FF8
static const DWORD idx_site_plus2 = 0x40E797;           // holds 0x5A7FFA

static void patch_index_buffer(void) {
    const DWORD TRIS = 262144, SZ = TRIS * 3 * 2;
    BYTE* mem = (BYTE*)VirtualAlloc(NULL, SZ, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
    if (!mem) {
        logf("patch index-buffer: alloc FAILED");
        return;
    }
    int n = (int)(sizeof idx_sites / sizeof idx_sites[0]), bad = 0;
    for (int i = 0; i < n; i++)
        if (*(DWORD*)(ULONG_PTR)idx_sites[i] != 0x5A7FF8)
            bad++;
    if (*(DWORD*)(ULONG_PTR)idx_site_plus2 != 0x5A7FFA)
        bad++;
    if (bad) {
        logf("patch index-buffer: %d sites differ, SKIPPED", bad);
        return;
    }
    DWORD nb = (DWORD)(ULONG_PTR)mem, prot;
    for (int i = 0; i <= n; i++) {
        DWORD* p = (DWORD*)(ULONG_PTR)(i < n ? idx_sites[i] : idx_site_plus2);
        VirtualProtect(p, 4, PAGE_EXECUTE_READWRITE, &prot);
        *p = i < n ? nb : nb + 2;
        VirtualProtect(p, 4, prot, &prot);
    }
    FlushInstructionCache(GetCurrentProcess(), NULL, 0);
    logf("patch index-buffer: %d sites -> %08lX (%lu triangles): OK", n + 1, nb, TRIS);
}

// ---- engine limit: transformed-vertex buffer for drawing (pointer 0x54B0D0, 40 B per vertex) is allocated
// once at startup with malloc(0x1E000) = 3072 vertices (push imm at 0x4068EE). Bigger meshes overwrote the heap
// (e.g. sound data -> crash in mss32 AIL_quick_load_mem). Raise to 65536 vertices.
static void patch_draw_vertex_buffer(void) {
    DWORD *p = (DWORD*)(ULONG_PTR)0x4068EE, prot;
    if (*((BYTE*)p - 1) != 0x68 || *p != 0x1E000) {
        logf("patch draw-vertex-buffer: site differs, SKIPPED");
        return;
    }
    VirtualProtect(p, 4, PAGE_EXECUTE_READWRITE, &prot);
    *p = 65536 * 40;
    VirtualProtect(p, 4, prot, &prot);
    FlushInstructionCache(GetCurrentProcess(), NULL, 0);
    logf("patch draw-vertex-buffer: 3072 -> 65536 vertices: OK");
}

// ---- diagnostics: sampling profiler of the main thread + frame times (only if <game>\g17prof exists)
static HANDLE g_main;
static DWORD g_img_lo, g_img_hi;
#define PROF_BUCKET 8  // 256-byte buckets
static DWORD g_nb;

static struct {
    HMODULE m;
    DWORD n;
} g_mods[48];

static int g_nmods;
static DWORD g_unknown;
static volatile LONG g_frames;
static volatile LONG64 g_ft_sum, g_ft_max;
static LARGE_INTEGER g_qpf;

static void prof_dump(DWORD total, DWORD ms) {
    logf("PROFIL: %lu probek w %lu ms, klatek %ld, sredni czas klatki %.1f ms, najdluzsza %.1f ms", total, ms, g_frames,
        g_frames ? (double)g_ft_sum * 1000.0 / g_qpf.QuadPart / g_frames : 0.0,
        (double)g_ft_max * 1000.0 / g_qpf.QuadPart);
    InterlockedExchange(&g_frames, 0);
    InterlockedExchange64(&g_ft_sum, 0);
    InterlockedExchange64(&g_ft_max, 0);
    DWORD exe = 0;
    for (DWORD i = 0; i < g_nb; i++)
        exe += g_hist[i];
    logf("PROFIL:   gorky17.exe %.1f%%", total ? 100.0 * exe / total : 0);
    for (int i = 0; i < g_nmods; i++) {
        char n[MAX_PATH];
        GetModuleFileNameA(g_mods[i].m, n, MAX_PATH);
        char* b = strrchr(n, '\\');
        if (g_mods[i].n * 200 >= total)
            logf("PROFIL:   %s %.1f%%", b ? b + 1 : n, 100.0 * g_mods[i].n / total);
        g_mods[i].n = 0;
    }
    if (g_unknown)
        logf("PROFIL:   (nieznane) %.1f%%", 100.0 * g_unknown / total);
    g_unknown = 0;
    for (int k = 0; k < 30; k++) {
        DWORD bi = 0, bv = 0;
        for (DWORD i = 0; i < g_nb; i++)
            if (g_hist[i] > bv) {
                bv = g_hist[i];
                bi = i;
            }
        if (!bv)
            break;
        logf("PROFIL:   exe %08lX-%08lX %.1f%%", g_img_lo + (bi << PROF_BUCKET),
            g_img_lo + ((bi + 1) << PROF_BUCKET) - 1, 100.0 * bv / total);
        g_hist[bi] = 0;
    }
    memset(g_hist, 0, g_nb * 4);
}

static DWORD WINAPI prof_thread(void* u) {
    HMODULE real = (HMODULE)u;
    typedef UINT(WINAPI * tbp_t)(UINT);
    tbp_t tbp = real ? (tbp_t)GetProcAddress(real, "timeBeginPeriod") : NULL;
    if (tbp)
        tbp(1);
    SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_TIME_CRITICAL);
    Sleep(5000);
    DWORD total = 0, t0 = GetTickCount();
    for (;;) {
        Sleep(1);
        if (SuspendThread(g_main) == (DWORD)-1)
            return 0;
        CONTEXT c;
        memset(&c, 0, sizeof c);
        c.ContextFlags = CONTEXT_CONTROL;
        BOOL ok = GetThreadContext(g_main, &c);
        ResumeThread(g_main);  // nothing else between suspend and resume
        if (!ok)
            continue;
        DWORD eip = c.Eip;
        total++;
        if (eip >= g_img_lo && eip < g_img_hi)
            g_hist[(eip - g_img_lo) >> PROF_BUCKET]++;
        else {
            HMODULE m = NULL;
            GetModuleHandleExA(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
                (LPCSTR)(ULONG_PTR)eip, &m);
            int i = 0;
            for (; i < g_nmods && g_mods[i].m != m; i++)
                ;
            if (!m)
                g_unknown++;
            else if (i < g_nmods)
                g_mods[i].n++;
            else if (g_nmods < 48) {
                g_mods[g_nmods].m = m;
                g_mods[g_nmods++].n = 1;
            }
        }
        DWORD now = GetTickCount();
        if (now - t0 >= 20000) {
            prof_dump(total, now - t0);
            total = 0;
            t0 = now;
        }
    }
}

static HRESULT STDMETHODCALLTYPE h_Flip(void* self, void* t, DWORD f) {
    static LARGE_INTEGER last;
    LARGE_INTEGER now;
    QueryPerformanceCounter(&now);
    if (last.QuadPart) {
        LONG64 d = now.QuadPart - last.QuadPart;
        InterlockedExchangeAdd64(&g_ft_sum, d);
        if (d > g_ft_max)
            g_ft_max = d;
        InterlockedIncrement(&g_frames);
    }
    last = now;
    return o_Flip(self, t, f);
}

static void prof_start(HMODULE real) {
    char p[MAX_PATH];
    _snprintf(p, MAX_PATH, "%sg17prof", g_dir);
    if (GetFileAttributesA(p) == INVALID_FILE_ATTRIBUTES)
        return;
    BYTE* b = (BYTE*)GetModuleHandleA(NULL);
    IMAGE_NT_HEADERS* nt = (IMAGE_NT_HEADERS*)(b + ((IMAGE_DOS_HEADER*)b)->e_lfanew);
    g_img_lo = (DWORD)(ULONG_PTR)b;
    g_img_hi = g_img_lo + nt->OptionalHeader.SizeOfImage;
    g_nb = (g_img_hi - g_img_lo) >> PROF_BUCKET;
    g_hist = (DWORD*)calloc(g_nb + 1, 4);
    QueryPerformanceFrequency(&g_qpf);
    DuplicateHandle(GetCurrentProcess(), GetCurrentThread(), GetCurrentProcess(), &g_main,
        THREAD_SUSPEND_RESUME | THREAD_GET_CONTEXT | THREAD_QUERY_INFORMATION, FALSE, 0);
    CreateThread(NULL, 0, prof_thread, real, 0, NULL);
    logf("PROFIL: wlaczony (plik g17prof), zrzut co 20 s");
}

// ---- speed: normal normalisation loop 0x4C6A20 (thiscall, count [this+0x80], vec3 array [this+0x84]).
// Original: x87 fsqrt + fdivr by -1.0 (double) per vector = ~47% of frame time with big meshes.
// Same math with SSE rsqrt + one Newton step: v *= -1/|v|.
#include <xmmintrin.h>

static void __fastcall h_NormNeg(BYTE* self) {
    int n = *(int*)(self + 0x80);
    float* p = *(float**)(self + 0x84);
    if (!p || n <= 0)
        return;
    const __m128 half = _mm_set1_ps(0.5f), three = _mm_set1_ps(3.0f), neg = _mm_set1_ps(-1.0f);
    int i = 0;
    for (; i + 4 <= n; i += 4, p += 12) {  // 4 vectors per step: AoS -> SoA
        __m128 a = _mm_loadu_ps(p), b = _mm_loadu_ps(p + 4), c = _mm_loadu_ps(p + 8);
        // a = x0 y0 z0 x1, b = y1 z1 x2 y2, c = z2 x3 y3 z3
        float t[12];
        _mm_storeu_ps(t, a);
        _mm_storeu_ps(t + 4, b);
        _mm_storeu_ps(t + 8, c);
        __m128 x = _mm_set_ps(t[9], t[6], t[3], t[0]);
        __m128 y = _mm_set_ps(t[10], t[7], t[4], t[1]), z = _mm_set_ps(t[11], t[8], t[5], t[2]);
        __m128 l2 = _mm_add_ps(_mm_add_ps(_mm_mul_ps(x, x), _mm_mul_ps(y, y)), _mm_mul_ps(z, z));
        __m128 r = _mm_rsqrt_ps(l2);
        r = _mm_mul_ps(_mm_mul_ps(half, r), _mm_sub_ps(three, _mm_mul_ps(l2, _mm_mul_ps(r, r))));
        r = _mm_mul_ps(r, neg);
        x = _mm_mul_ps(x, r);
        y = _mm_mul_ps(y, r);
        z = _mm_mul_ps(z, r);
        float X[4], Y[4], Z[4];
        _mm_storeu_ps(X, x);
        _mm_storeu_ps(Y, y);
        _mm_storeu_ps(Z, z);
        for (int k = 0; k < 4; k++) {
            p[k * 3] = X[k];
            p[k * 3 + 1] = Y[k];
            p[k * 3 + 2] = Z[k];
        }
    }
    for (; i < n; i++, p += 3) {
        __m128 l2 = _mm_set_ss(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]), r = _mm_rsqrt_ss(l2);
        r = _mm_mul_ss(_mm_mul_ss(half, r), _mm_sub_ss(three, _mm_mul_ss(l2, _mm_mul_ss(r, r))));
        float s = -_mm_cvtss_f32(r);
        p[0] *= s;
        p[1] *= s;
        p[2] *= s;
    }
}

// ---- speed: face + vertex normals 0x4C67F0 (thiscall, no args). Faces at [this+0x7C] (count [this+0x24], 32 B:
// n.xyz, d, vertA*, vertB*, vertC*; vertex = {float* pos, ?, int index}). Vertex normals [this+0x84] (count [this+0x80])
// are zeroed, face normals (cross(A-B, C-B), normalised) accumulated, then 0x4C6A20 normalises them.
// Same math as the original, but SSE scalar floats instead of x87 double fsqrt/fdiv.

static void __fastcall h_FaceNormals(BYTE* self) {
    BYTE* faces = *(BYTE**)(self + 0x7C);
    if (!faces)
        return;
    int nv = *(int*)(self + 0x80);
    float* vn = *(float**)(self + 0x84);
    if (nv > 0)
        memset(vn, 0, (size_t)nv * 12);
    int nf = *(int*)(self + 0x24);
    for (int i = 0; i < nf; i++) {
        BYTE* f = faces + i * 32;
        float* fn = (float*)f;
        BYTE *A = *(BYTE**)(f + 0x10), *B = *(BYTE**)(f + 0x14), *C = *(BYTE**)(f + 0x18);
        const float *pa = *(float**)A, *pb = *(float**)B, *pc = *(float**)C;
        float ax = pa[0] - pb[0], ay = pa[1] - pb[1], az = pa[2] - pb[2];
        float bx = pc[0] - pb[0], by = pc[1] - pb[1], bz = pc[2] - pb[2];
        float nx = bz * ay - by * az, ny = bx * az - bz * ax, nz = ax * by - bx * ay;
        float s = 1.0f / _mm_cvtss_f32(_mm_sqrt_ss(_mm_set_ss(nx * nx + ny * ny + nz * nz)));
        nx *= s;
        ny *= s;
        nz *= s;
        fn[0] = nx;
        fn[1] = ny;
        fn[2] = nz;
        fn[3] = -(nz * pa[2] + ny * pa[1] + nx * pa[0]);
        float* v;
        v = vn + *(int*)(A + 8) * 3;
        v[0] += nx;
        v[1] += ny;
        v[2] += nz;
        v = vn + *(int*)(B + 8) * 3;
        v[0] += nx;
        v[1] += ny;
        v[2] += nz;
        v = vn + *(int*)(C + 8) * 3;
        v[0] += nx;
        v[1] += ny;
        v[2] += nz;
    }
    h_NormNeg(self);
}

#include "hdicon.h"
#include "locks.h"
typedef void(__fastcall* HdSpr_t)(BYTE*, void*, int, int, int, void*);
static HdSpr_t o_HdSpr;

static void __fastcall h_HdSpr(BYTE* self, void* edx, int x, int y, int fr, void* src) {
    HdRec* r = hd_before(self, x, y, fr);
    o_HdSpr(self, edx, x, y, fr, src);
    if (r)
        hd_after(r);
}

static void install_hdicons(void) {
    char d[MAX_PATH];
    _snprintf(d, MAX_PATH, "%smod\\ikony_hd\\", g_dir);
    hd_load(d);
    if (!g_nhd)
        return;
    static const BYTE sig[] = {0x83, 0xEC, 0x0C, 0x8B, 0x54, 0x24, 0x18};
    if (o_HdLock && o_HdUnlock && o_HdPresent)
        o_HdSpr = (HdSpr_t)inline_hook(0x41B870, sig, sizeof sig, (void*)h_HdSpr, "ikony-sprite");
    if (!o_HdSpr)
        hd_off("inna wersja exe", 0);
}

#define rt_log logf
#include "../lighting/gpu/gdev.h"
#include "../lighting/gpu/rtlib.h"
#include "tiles.h"
#include "edge.h"
#include "../lighting/gpu/hd_background.h"
#include "../lighting/gpu/gdev_pass.h"
#include "ddraw11.h"

static void gd_start(void) {
    if (gd.allow)
        gd_install();
}

static int gd_waiting(void) {
    return gdp.pend;
}

// Without 0x54B0B0 the game paints a zoomed background into its own buffer first (0x54C060) and stretches that into the locked surface (0x42FE20).
static BYTE* lk_paper(int* pitch) {
    *pitch = LK_ZOOMED ? HD_PITCH : HB_PITCH;
    return LK_ZOOMED ? HD_BASE : HB_BUF;
}

static void gd_before_unlock(void) {
    int p;
    const BYTE* b = lk_paper(&p);
    gd_unlock(b, p);
}

static int lk_step(int size) {
    return (int)(((double)size * 65536 - 65536) / (size * lk_zoom() - 1));
}

static GdView lk_view(void) {
    GdView w = {{0, 0}, {1, 1}, {0, 0, 639, 479}, 0};
    if (lk_zoom() == 1)
        return w;
    const int* c = HD_CLIP;
    memcpy(w.c, c, 16);
    if (!LK_ZOOMED)
        w.s = .498f;  // dgVoodoo samples a stretched Blt at the corner of the target pixel, not at its centre
    for (int i = 0; i < 2; i++) {
        w.o[i] = (float)c[i];
        w.k[i] = (float)(c[i + 2] - c[i]) / (i ? 480 : 640);
        if (LK_ZOOMED) {
            int st = lk_step(((int*)0x54C078)[i]), fr = ((int)(((int*)0x54C068)[i] * lk_zoom()) * st) & 0xFFFF;
            w.k[i] = st / 65536.f;
            w.o[i] += fr / 65536.f - w.k[i] * .5f;
        }
    }
    return w;
}

static int g_f2, g_klat;
static float g_f2b, g_f2p[3];
static int g_next, g_ex_nf, g_ex_lufa, g_fl_lufa;
typedef void(__fastcall* RtBg_t)(void*, void*);
static RtBg_t o_RtBg;
static char g_rt_level[64];
static int g_rt_dead;

static struct {
    DWORD n, t0;
    double ms;
} g_rs;

static int g_rs_tri;
static float g_sph[16][4], g_sph_last[16][4];
static int g_nsph, g_nsph_last;
typedef void(__cdecl* RtOmni_t)(void*);
static RtOmni_t o_RtOmni;
static int g_rt_first = -1;

static void __cdecl h_RtOmni(void* l) {
    const float* s = (const float*)0x602120;
    int i;
    if (s[3] >= 15 && s[3] <= 200) {
        for (i = 0; i < g_nsph; i++)
            if (!memcmp(g_sph[i], s, 16))
                break;
        if (i == g_nsph && g_nsph < 16)
            memcpy(g_sph[g_nsph++], s, 16);
    }
    int n0 = *(int*)0x6039FC;
    o_RtOmni(l);
    if (rt.on && rt.dep && g_rt_first >= 0 && *(int*)0x6039FC == n0 + 1 && n0 >= 0 && n0 < 256) {
        int idx = (int)(((BYTE*)l - (BYTE*)0x612A00) / 0x30) - g_rt_first;
        if (idx >= 0 && idx < rt.nl && ((BYTE*)l - (BYTE*)0x612A00) % 0x30 == 0) {
            float v = rt_model(idx, s);
            if (v < 0.004f)
                *(int*)0x6039FC = n0;
            else {
                static float pool[512][12];
                static int pi;
                float* c = pool[pi++ & 511];
                memcpy(c, l, 0x30);
                c[3] *= v;
                c[4] *= v;
                c[5] *= v;
                ((void**)0x603A00)[n0] = c;
            }
        }
    }
    for (int di = 0; di <= RT_OG; di++) {
        static int w;
        RtDyn dy;
        if (w || !rt.on || g_rt_first < 0)
            break;
        dy = rt_dyn(di);
        if (dy.K > 0.02f && *(int*)0x6039FC < 250) {
            BYTE* fs_ = (BYTE*)0x612A00 + (g_rt_first + rt.nl + di) * 0x30;
            int n1 = *(int*)0x6039FC, j;
            for (j = 0; j < n1; j++)
                if (((void**)0x603A00)[j] == fs_)
                    break;
            float ex = s[0] - dy.P[0], ey = s[1] - dy.P[1], ez = s[2] - dy.P[2], R = dy.R + s[3];
            if (j == n1 && (void*)fs_ != l && ex * ex + ey * ey + ez * ez < R * R) {
                w = 1;
                o_RtOmni(fs_);
                w = 0;
                static int nlog;
                if (nlog++ < 20)
                    logf("BLYSK: swiatlo dla modelu (%.0f %.0f %.0f), lista %d -> %d", s[0], s[1], s[2], n1,
                        *(int*)0x6039FC);
            }
        }
    }
}

static void rt_hook_dev(void);

typedef struct {
    float p[3], v[3], a, w, t;
    int on;
} Luska;

static Luska g_lu[96];
static int g_lu_i, g_lu_drawn;
static unsigned g_lu_r = 12345;

static float lu_rnd(void) {
    g_lu_r = g_lu_r * 1103515245u + 12345u;
    return ((g_lu_r >> 8) & 0xFFFF) / 65535.f;
}

static float lu_sin(float x) {
    int k = (int)(x / 6.2831853f);
    x -= k * 6.2831853f;
    if (x < 0)
        x += 6.2831853f;
    if (x > 3.1415927f)
        x -= 6.2831853f;
    float s = 1.27323954f * x - 0.405284735f * x * (x < 0 ? -x : x);
    return 0.225f * (s * (s < 0 ? -s : s) - s) + s;
}

static float lu_cos(float x) {
    return lu_sin(x + 1.5707963f);
}

static void lu_spawn(const float* P) {
    gd_k[g_lu_i % 96] = 0;
    Luska* L = &g_lu[g_lu_i++ % 96];
    float an = lu_rnd() * 6.2832f, sp = 70 + lu_rnd() * 70;
    memset(L, 0, sizeof *L);
    memcpy(L->p, P, 12);
    L->v[0] = lu_cos(an) * sp;
    L->v[1] = lu_sin(an) * sp;
    L->v[2] = 140 + lu_rnd() * 90;
    L->a = lu_rnd() * 6.28f;
    L->w = (lu_rnd() - .5f) * 50;
    L->on = 1;
}

static void lu_step(float dt) {
    for (int i = 0; i < 96; i++) {
        Luska* L = &g_lu[i];
        if (!L->on)
            continue;
        L->t += dt;
        if (L->t > 8) {
            L->on = 0;
            continue;
        }
        L->v[2] -= 900 * dt;
        for (int k = 0; k < 3; k++)
            L->p[k] += L->v[k] * dt;
        L->a += L->w * dt;
        if (L->p[2] < rt.gz + 1) {
            L->p[2] = rt.gz + 1;
            if (L->v[2] < -25) {
                L->v[2] = -L->v[2] * 0.35f;
                L->v[0] *= 0.55f;
                L->v[1] *= 0.55f;
                L->w *= 0.6f;
            } else {
                L->v[2] = 0;
                L->v[0] *= 0.8f;
                L->v[1] *= 0.8f;
                L->w *= 0.8f;
            }
        }
    }
}

// Asks the GPU for the light under each shell casing; lu_draw uses the answer from an earlier frame.
static void lu_ask(void) {
    int sx = *(int*)0x54C068, sy = *(int*)0x54C06C, n = 0;
    for (int i = 0; i < 96; i++) {
        gd_ask[i].x = -1;
        if (!g_lu[i].on)
            continue;
        float c[3];
        rt_proj(g_lu[i].p, c);
        int px = (int)c[0] - sx, py = (int)c[1] - sy;
        if (px < 0 || py < 0 || px >= 640 || py >= 480)
            continue;
        gd_ask[i].x = (short)px;
        gd_ask[i].y = (short)py;
        n++;
    }
    gdp.asked = n > 0;
}

static __declspec(noinline) HRESULT rysuj_kolor(IDirect3DDevice3* dev, void* V, int n) {
    static const DWORD rs[][2] = {{D3DRENDERSTATE_ZWRITEENABLE, 0}, {D3DRENDERSTATE_ALPHABLENDENABLE, 1},
        {D3DRENDERSTATE_SRCBLEND, D3DBLEND_SRCALPHA}, {D3DRENDERSTATE_DESTBLEND, D3DBLEND_INVSRCALPHA},
        {D3DRENDERSTATE_CULLMODE, D3DCULL_NONE}, {D3DRENDERSTATE_ALPHATESTENABLE, 0}, {D3DRENDERSTATE_FOGENABLE, 0},
        {D3DRENDERSTATE_SPECULARENABLE, 0}};
    static const DWORD ts[][3] = {{0, D3DTSS_COLOROP, D3DTOP_SELECTARG1}, {0, D3DTSS_COLORARG1, D3DTA_DIFFUSE},
        {0, D3DTSS_ALPHAOP, D3DTOP_SELECTARG1}, {0, D3DTSS_ALPHAARG1, D3DTA_DIFFUSE},
        {1, D3DTSS_COLOROP, D3DTOP_DISABLE}, {1, D3DTSS_ALPHAOP, D3DTOP_DISABLE}};

    enum { NR = sizeof rs / sizeof rs[0], NT = sizeof ts / sizeof ts[0] };

    DWORD sr[NR], st[NT];
    IDirect3DTexture2* t0 = NULL;
    for (int i = 0; i < NR; i++) {
        IDirect3DDevice3_GetRenderState(dev, rs[i][0], &sr[i]);
        IDirect3DDevice3_SetRenderState(dev, rs[i][0], rs[i][1]);
    }
    for (int i = 0; i < NT; i++) {
        IDirect3DDevice3_GetTextureStageState(dev, ts[i][0], ts[i][1], &st[i]);
        IDirect3DDevice3_SetTextureStageState(dev, ts[i][0], ts[i][1], ts[i][2]);
    }
    IDirect3DDevice3_GetTexture(dev, 0, &t0);
    IDirect3DDevice3_SetTexture(dev, 0, NULL);
    lkf.own++;
    HRESULT hr = IDirect3DDevice3_DrawPrimitive(
        dev, D3DPT_TRIANGLELIST, D3DFVF_XYZRHW | D3DFVF_DIFFUSE, V, n, D3DDP_DONOTUPDATEEXTENTS);
    lkf.own--;
    IDirect3DDevice3_SetTexture(dev, 0, t0);
    if (t0)
        IDirect3DTexture2_Release(t0);
    for (int i = NT - 1; i >= 0; i--)
        IDirect3DDevice3_SetTextureStageState(dev, ts[i][0], ts[i][1], st[i]);
    for (int i = NR - 1; i >= 0; i--)
        IDirect3DDevice3_SetRenderState(dev, rs[i][0], sr[i]);
    return hr;
}

static void lu_draw(void* dv) {
    IDirect3DDevice3* dev = (IDirect3DDevice3*)dv;

    struct {
        float x, y, z, rhw;
        DWORD c;
    } V[96 * 6];

    int n = 0;
    int sx = *(int*)0x54C068, sy = *(int*)0x54C06C;
    float zk = lk_zoom();
    for (int i = 0; i < 96; i++) {
        Luska* L = &g_lu[i];
        if (!L->on)
            continue;
        float d[3] = {lu_cos(L->a) * 1.4f, lu_sin(L->a) * 1.4f, 0}, A[3], B[3], C[3], a[3], b[3], c[3];
        for (int k = 0; k < 3; k++) {
            A[k] = L->p[k] - d[k];
            B[k] = L->p[k] + d[k];
            C[k] = L->p[k];
        }
        C[2] += 0.55f;
        rt_proj(A, a);
        rt_proj(B, b);
        rt_proj(L->p, c);
        float cz[3];
        rt_proj(C, cz);
        float hw = cz[1] - c[1];
        if (hw < 0)
            hw = -hw;
        if (hw < 0.45f)
            hw = 0.45f;
        float ex = b[0] - a[0], ey = b[1] - a[1], el = rt_sqrt(ex * ex + ey * ey) + 1e-3f;
        float nx = -ey / el * hw, ny = ex / el * hw;
        float z = rt.orto ? (0.70711f * (L->p[2] - rt.gz) - rt.oz[1]) / rt.oz[0] : -c[2];
        if (z <= 0.001f || (rt.orto && z >= 0.999f))
            continue;
        int px = (int)c[0] - sx, py = (int)c[1] - sy;
        if (px < 0 || py < 0 || px >= 640 || py >= 480)
            continue;
        DWORD K = !rt.gpu ? rt_K[py * 640 + px] : gd_k[i] ? gd_k[i] : 0x808080;
        float kr = ((K >> 16) & 255) / 127.5f, kg = ((K >> 8) & 255) / 127.5f, kb = (K & 255) / 127.5f;
        float fade = L->t > 7 ? 8 - L->t : 1;
        int R = (int)(235 * (0.18f + kr)), G = (int)(185 * (0.18f + kg)), Bc = (int)(85 * (0.18f + kb));
        if (R > 255)
            R = 255;
        if (G > 255)
            G = 255;
        if (Bc > 255)
            Bc = 255;
        DWORD col = ((DWORD)(255 * fade) << 24) | (R << 16) | (G << 8) | Bc;
        float q[4][2] = {
            {a[0] + nx, a[1] + ny}, {b[0] + nx, b[1] + ny}, {b[0] - nx, b[1] - ny}, {a[0] - nx, a[1] - ny}};
        static const int ix[6] = {0, 1, 2, 0, 2, 3};
        for (int j = 0; j < 6; j++) {
            V[n].x = 320 + (q[ix[j]][0] - sx - 320) * zk;
            V[n].y = 240 + (q[ix[j]][1] - sy - 240) * zk;
            V[n].z = z;
            V[n].rhw = rt.orto ? 1 : 1 / z;
            V[n].c = col;
            n++;
        }
    }
    if (!n)
        return;
    HRESULT hr = rysuj_kolor(dev, V, n);
    static int nl;
    if (nl < 3) {
        nl++;
        logf("LUSKI: rysowane %d, hr 0x%08lX", n / 6, hr);
    }
}

static float g_fl_s[3];
static int g_fl_n;
#define OG_BLISKO 110.f

typedef struct {
    float s[3], w, k, c[3];
    int n;
    const void* own[RT_OWN];
} OgSk;

static OgSk g_og[8];
static int g_ogn;

static int og_dodaj(const float* P, float k, const float* c) {
    int i;
    float w = k + 1e-3f;
    for (i = 0; i < g_ogn; i++) {
        float d = 0;
        for (int j = 0; j < 3; j++) {
            float e = g_og[i].s[j] / g_og[i].w - P[j];
            d += e * e;
        }
        if (d < OG_BLISKO * OG_BLISKO)
            break;
    }
    if (i == g_ogn) {
        if (g_ogn >= 8)
            return -1;
        memset(&g_og[g_ogn++], 0, sizeof *g_og);
    }
    OgSk* o = &g_og[i];
    for (int j = 0; j < 3; j++)
        o->s[j] += P[j] * w;
    o->w += w;
    o->n++;
    if (k > o->k) {
        o->k = k;
        memcpy(o->c, c, 12);
    }
    return i;
}

static void og_wlasc(int i, const void* o) {
    if (i < 0 || !o)
        return;
    const void** w = g_og[i].own;
    for (int k = 0; k < RT_OWN; k++) {
        if (w[k] == o)
            return;
        if (!w[k]) {
            w[k] = o;
            return;
        }
    }
}

static void og_klatka(void) {  // skupiska -> swiatla rt_og: to samo miejsce trzyma to samo swiatlo, bez ognia gasnie
    int uz[8] = {0}, ma[RT_OG] = {0};
    for (int pas = 0; pas < 2; pas++)
        for (int s = 0; s < RT_OG; s++) {
            RtDyn* L = &rt_og[s];
            int b = -1;
            float bd = pas ? -1 : 200.f * 200.f;
            if (ma[s] || (!pas && L->K <= 0.02f))
                continue;
            for (int i = 0; i < g_ogn; i++) {
                if (uz[i])
                    continue;
                if (pas) {
                    float q = g_og[i].k * (1 + g_og[i].n * .1f);
                    if (q > bd) {
                        bd = q;
                        b = i;
                    }
                } else {
                    float d = 0;
                    for (int j = 0; j < 3; j++) {
                        float e = g_og[i].s[j] / g_og[i].w - L->P[j];
                        d += e * e;
                    }
                    if (d < bd) {
                        bd = d;
                        b = i;
                    }
                }
            }
            if (b < 0)
                continue;
            if (pas && L->K > 0.3f)
                continue;
            OgSk* o = &g_og[b];
            uz[b] = 1;
            ma[s] = 1;
            int m = o->n > 7 ? 6 : o->n - 1;
            for (int j = 0; j < 3; j++) {
                float p = o->s[j] / o->w;
                if (j == 2 && p < rt.gz + 25)
                    p = rt.gz + 25;
                L->P[j] = pas ? p : L->P[j] + (p - L->P[j]) * (o->own[0] ? .25f : .6f);
            }
            L->K = o->k * (1 + .12f * m);
            L->M = .7f;
            L->R = 650;
            memcpy(L->C, o->c, 12);
            memcpy((void*)L->own, o->own, sizeof L->own);
            static int nl;
            if (nl < 60 && (pas || nl < 10)) {
                nl++;
                logf("OGIEN: swiatlo %d, sila %.2f, czesci %d, swiat %.0f %.0f %.0f", s, L->K, o->n, L->P[0], L->P[1],
                    L->P[2]);
            }
        }
    for (int s = 0; s < RT_OG; s++)
        if (!ma[s])
            rt_og[s].K *= 0.78f;
    {
        float sum = 0;
        for (int s = 0; s < RT_OG; s++)
            sum += rt_og[s].K;
        if (sum > 1.15f)
            for (int s = 0; s < RT_OG; s++)
                rt_og[s].K *= 1.15f / sum;
    }
    g_ogn = 0;
}

static void rt_add_omni(void) {
    int* n = (int*)0x61EA00;
    BYTE* t = (BYTE*)0x612A00;
    int k = 0;
    if (g_rt_first >= 0 && *n == g_rt_first + rt.nl + 1 + RT_OG && !memcmp(t + g_rt_first * 0x30 + 0x20, rt.L[0].p, 12))
        return;
    if (*n < 0 || *n + rt.nl + 1 + RT_OG > 0x400)
        return;
    g_rt_first = *n;
    for (int l = 0; l < rt.nl; l++, k++) {
        float* o = (float*)(t + (g_rt_first + l) * 0x30);
        RtLight* L = &rt.L[l];
        memset(o, 0, 0x30);
        float mx = L->c[0] > L->c[1] ? L->c[0] : L->c[1];
        if (L->c[2] > mx)
            mx = L->c[2];
        float s = (L->m > 8 ? 1.f : L->m / 8.f) / mx * 0.9f;
        for (int j = 0; j < 3; j++) {
            o[3 + j] = L->c[j] * s;
            o[8 + j] = L->p[j];
        }
        o[11] = L->r;
    }
    for (int i = 0; i <= RT_OG; i++) {
        float* o = (float*)(t + (g_rt_first + k) * 0x30);
        memset(o, 0, 0x30);
        o[11] = 1;
        k++;
    }
    *n = g_rt_first + k;
    logf("SWIATLO: lampy dla postaci: swiatel gry %d -> %d", g_rt_first, *n);
}

// One-off log of the draw order (KOLEJNOSC), written after the frame ends, at most three frames per level: a quiet one, one with a transparent draw between two models, one with a gunshot.
enum { KO_QUIET = 1, KO_MIX = 2, KO_FLASH = 4, KO_MAX = 300 };

typedef struct {
    void* tex;
    DWORD nv, ni, ov;
    BYTE dip, ab, sb, db, zw, sp, acc, same, own;
} KoRec;

static struct {
    int want, arm, rec, n, lost, draws, models, panel, seq, mix, tries;
    const void* v;
    DWORD t0;
    int cnt[KO_MAX];
    KoRec r[KO_MAX];
} ko;

static int ex_name(void* tex, char* out, int on);

static void ko_level(void) {
    ko.want = KO_QUIET | KO_MIX | KO_FLASH;
    ko.arm = ko.rec = ko.tries = 0;
    ko.t0 = GetTickCount();
}

static void ko_begin(void) {
    ko.seq = ko.mix = 0;
    ko.v = NULL;
    if (!ko.want)
        return;
    if (!ko.arm && (ko.want & KO_QUIET) && GetTickCount() - ko.t0 > 3000)
        ko.arm = KO_QUIET;
    ko.rec = ko.arm;
    ko.arm = 0;
    ko.n = ko.lost = ko.draws = ko.models = 0;
    ko.panel = -1;
}

static void ko_draw(void* d, int dip, const void* v, DWORD n, DWORD ni, int ab, int acc) {
    if (!lkf.own) {
        if (acc) {
            if (ko.seq == 2)
                ko.mix = 1;
            ko.seq = 1;
        } else if (ab && ko.seq)
            ko.seq = 2;
    }
    if (ko.rec) {
        typedef HRESULT(STDMETHODCALLTYPE * GRS)(void*, DWORD, DWORD*);
        typedef HRESULT(STDMETHODCALLTYPE * GT)(void*, DWORD, IUnknown**);
        GRS g = (GRS)(*(void***)d)[21];
        DWORD x = 0;
        IUnknown* t = NULL;
        KoRec q;
        memset(&q, 0, sizeof q);
        if (SUCCEEDED(((GT)(*(void***)d)[37])(d, 0, &t)) && t) {
            q.tex = t;
            IUnknown_Release(t);
        }
        q.nv = n;
        q.ni = ni;
        q.dip = (BYTE)dip;
        q.ab = ab != 0;
        q.acc = (BYTE)acc;
        q.same = v == ko.v;
        q.own = lkf.own > 0;
        q.ov = *(DWORD*)0x5B8924;
        if (ab) {
            g(d, D3DRENDERSTATE_SRCBLEND, &x);
            q.sb = (BYTE)x;
            g(d, D3DRENDERSTATE_DESTBLEND, &x);
            q.db = (BYTE)x;
        }
        x = 0;
        g(d, D3DRENDERSTATE_ZWRITEENABLE, &x);
        q.zw = x != 0;
        x = 0;
        g(d, D3DRENDERSTATE_SPECULARENABLE, &x);
        q.sp = x != 0;
        ko.draws++;
        ko.models += acc;
        if (ko.n && ko.n != ko.panel && !memcmp(&ko.r[ko.n - 1], &q, sizeof q))
            ko.cnt[ko.n - 1]++;
        else if (ko.n < KO_MAX) {
            ko.cnt[ko.n] = 1;
            ko.r[ko.n++] = q;
        } else
            ko.lost++;
    }
    if (acc)
        ko.v = v;
}

static void ko_panel(void) {
    if (!ko.rec)
        return;
    ko.panel = ko.n;
    if (ko.rec == KO_QUIET && rt.on && rt.gpu) {
        ID3D11RenderTargetView* r = NULL;
        ID3D11DepthStencilView* z = NULL;
        GD_C(OMGetRenderTargets)(rt.ctx, 1, &r, &z);
        gd_describe(r, z, "przed blokada panelu");
        GD_R(r);
        GD_R(z);
    }
}

static void ko_short(void* tex, char* out, int on) {
    char s[128] = "";
    if (!tex) {
        lstrcpynA(out, "bez", on);
        return;
    }
    if (!ex_name(tex, s, sizeof s)) {
        lstrcpynA(out, "?", on);
        return;
    }
    char* e = strrchr(s, '.');
    if (e)
        *e = 0;
    e = s;
    if (!_strnicmp(e, "gfx_3d\\", 7))
        e += 7;
    if (!_strnicmp(e, "effects\\", 8))
        e += 8;
    int n = (int)strlen(e);
    lstrcpynA(out, n >= on ? e + n - on + 1 : e, on);
}

static void rp_koniec_klatki(void);

static void ko_flush(void) {
    rp_koniec_klatki();
    if (!ko.want)
        return;
    int what = ko.rec, fl = g_fl_n > 0;
    ko.rec = 0;
    if (!what) {
        if (fl && (ko.want & KO_FLASH))
            ko.arm = KO_FLASH;
        else if (ko.mix && (ko.want & KO_MIX))
            ko.arm = KO_MIX;
        ko.mix = 0;
        return;
    }
    if (what == KO_QUIET ? fl : what == KO_MIX ? !ko.mix : !fl) {
        if (what == KO_QUIET)
            ko.t0 = GetTickCount();
        if (++ko.tries >= 60) {
            ko.want = 0;
            logf("KOLEJNOSC: %s, nie udalo sie zapisac reszty klatek", g_level);
        }
        return;
    }
    static int leg;
    if (!leg) {
        leg = 1;
        logf(
            "KOLEJNOSC: opis: D/I = DrawPrimitive/DrawIndexedPrimitive wierzcholki/indeksy xile, a5/6 = przezroczystosc src/dest, Z = zapis glebi, S = polysk, N.. = wartosc 0x5B8924 (hex, gdy nie zero), M = przyjety model, = te same wierzcholki co ostatni model, mod = rysuje latka, tekstura");
    }
    ko.want &= ~what;
    logf(
        "KOLEJNOSC: %s, klatka %s: rysowan %d, wpisow %d (pominietych rysowan %d), modeli %d, przezroczyste miedzy modelami %s, blokada panelu przed wpisem %d",
        g_level,
        what == KO_QUIET ? "spokojna"
        : what == KO_MIX ? "z przezroczystym miedzy modelami"
                         : "z blyskiem strzalu",
        ko.draws, ko.n, ko.lost, ko.models, ko.mix ? "sa" : "brak", ko.panel);
    char s[1100];
    int n = 0;

    static struct {
        void* t;
        char s[28];
    } nm[64];

    int nn = 0;
    for (int i = 0; i <= ko.n; i++) {
        if (i == ko.panel)
            n += sprintf(s + n, " <<PANEL>>");
        if (i == ko.n)
            break;
        KoRec* q = &ko.r[i];
        char ab[12] = "", c[12] = "", ov[12] = "";
        int k;
        for (k = 0; k < nn && nm[k].t != q->tex; k++)
            ;
        if (k == nn) {
            if (nn == 64)
                k = nn = 0;
            nm[k].t = q->tex;
            ko_short(q->tex, nm[k].s, sizeof nm[k].s);
            nn++;
        }
        if (q->ab)
            sprintf(ab, "a%d/%d ", q->sb, q->db);
        if (ko.cnt[i] > 1)
            sprintf(c, "x%d", ko.cnt[i]);
        if (q->ov)
            sprintf(ov, "N%lX ", q->ov);
        n += sprintf(s + n, " [%d]%c%lu/%lu%s %s%s%s%s%s%s%s%s;", i, q->dip ? 'I' : 'D', q->nv, q->ni, c, ab,
            q->zw ? "Z" : "", q->sp ? "S" : "", ov, q->acc ? "M" : "", q->same ? "=" : "", q->own ? " mod " : " ",
            nm[k].s);
        if (n > 950) {
            logf("KOLEJNOSC:%s", s);
            n = 0;
        }
    }
    if (n)
        logf("KOLEJNOSC:%s", s);
}

static void oga_klatka(void);
#include "characters.h"

static void __fastcall h_RtBg(void* self, void* edx) {
    rh.mode = 0;
    rp.got = 0;
    kf_klatka();
    o_RtBg(self, edx);
    if (HD_SOFT)
        return;
    rt_hook_dev();
    if (g_rt_dead || !g_level[0])
        return;
    int inna = strcmp(g_rt_level, g_level) != 0;
    if (inna || gd_stale()) {
        strcpy(g_rt_level, g_level);
        char p[MAX_PATH];
        _snprintf(p, MAX_PATH, "%smod\\swiatlo\\%s.g17l", g_dir, g_level);
        rt.on = 0;
        if (GetFileAttributesA(p) == INVALID_FILE_ATTRIBUTES) {
            logf("SWIATLO: plansza %s bez pliku, zwykle tlo", g_level);
            rp_koniec();
            if (rt.gpu)
                rt_free();
            hb_free();
            return;
        }
        rp_koniec();
        rt_free();
        hb_free();
        if (inna) {
            g_rt_first = -1;
            g_next = 0;
            memset(rt_og, 0, sizeof rt_og);
            g_ogn = 0;
            ko_level();
        }
        if (gd_level(p)) {
            _snprintf(p, MAX_PATH, "%smod\\swiatlo\\%s.g17h", g_dir, g_level);
            hb_load(p);
        } else
            rt_free();
        rp_plansza();
    }
    rt.nc = g_nsph;
    memcpy(rt.C, g_sph, sizeof rt.C);
    memcpy(g_sph_last, g_sph, sizeof g_sph_last);
    g_nsph_last = g_nsph;
    g_nsph = 0;
    rt_hook_dev();
    if (rt.on) {
        rt_add_omni();
        ko_begin();
    }
    if (rt.on) {
        static int ciag, przerwa = 99, f2p = 99;
        int nowy = 0;
        g_klat++;
        if (g_f2) {
            if (f2p >= 10)
                lu_spawn(g_f2p);
            f2p = 0;
            g_f2 = 0;
        } else
            f2p++;
        if (g_fl_n) {
            int nst = ciag == 0 && przerwa >= 3;
            przerwa = 0;
            ciag++;
            if (ciag < 40 || g_fl_lufa) {
                nowy = 1;
                float w = 1.f / g_fl_n;
                float P[3];
                rt_unproj(g_fl_s[0] * w, g_fl_s[1] * w, rt_hwzc(g_fl_s[2] * w, g_fl_s[0] * w, g_fl_s[1] * w), P);
                if (rt_flK < 0.3f) {
                    static int nlog;
                    if (nlog++ < 30)
                        logf("BLYSK: efekt %d czesci, ekran %.0f,%.0f, swiat %.0f %.0f %.0f", g_fl_n,
                            g_fl_s[0] * w - *(int*)0x54C068, g_fl_s[1] * w - *(int*)0x54C06C, P[0], P[1], P[2]);
                }
                memcpy(rt_flP, P, 12);
                if (nst || (g_fl_lufa && ciag % 8 == 0))
                    lu_spawn(P);
                rt_flK = 1;
                if (g_fl_lufa && ciag > 4)
                    rt_flK = (ciag / 3) % 2 ? 0.38f : 0.5f;
                if (ciag == 41) {
                    static int nlog;
                    if (nlog++ < 10)
                        logf("BLYSK: dluga seria z lufy, swieci dalej");
                }
            }
        } else {
            przerwa++;
            if (ciag > 4) {
                static int nlog;
                if (nlog++ < 20)
                    logf("BLYSK: koniec, trwal %d klatek", ciag);
            }
            ciag = 0;
        }
        {
            static DWORD t0;
            DWORD t = GetTickCount();
            float dt = t0 ? (t - t0) / 1000.f : 0;
            t0 = t;
            if (dt > 0.05f)
                dt = 0.05f;
            lu_step(dt);
            g_lu_drawn = 0;
            if (rt.gpu)
                lu_ask();
        }
        if (nowy) {
            rt_flM = 1.6f;
            rt_flR = 1300;
            RT_FLC[0] = 1;
            RT_FLC[1] = .72f;
            RT_FLC[2] = .42f;
        }
        if (!nowy)
            rt_flK *= 0.78f;
        g_fl_n = 0;
        g_fl_lufa = 0;
        g_fl_s[0] = g_fl_s[1] = g_fl_s[2] = 0;
        oga_klatka();
        og_klatka();
        if (g_rt_first >= 0)
            for (int di = 0; di <= RT_OG; di++) {
                RtDyn dy = rt_dyn(di);
                float* o = (float*)((BYTE*)0x612A00 + (g_rt_first + rt.nl + di) * 0x30);
                float k = dy.K > 0.02f ? dy.K : 0;
                for (int j = 0; j < 3; j++) {
                    o[3 + j] = dy.C[j] * 3.5f * k * dy.M;
                    o[8 + j] = dy.P[j];
                }
                o[11] = k > 0 ? dy.R : 1;
            }
    }
    {
        static float org[3], set[3];
        static int have;
        float* A = (float*)0x602164;
        if (rt.on) {
            if (!have || memcmp(A, set, 12)) {
                memcpy(org, A, 12);
                have = 1;
                logf("SWIATLO: otoczenie modeli %.3f %.3f %.3f -> x%.2f", org[0], org[1], org[2], 0.35f * rt.ot);
            }
            for (int k = 0; k < 3; k++)
                set[k] = org[k] * 0.35f * rt.ot;
            memcpy(A, set, 12);
        } else if (have) {
            if (!memcmp(A, set, 12))
                memcpy(A, org, 12);
            have = 0;
        }
    }
    {
        static float org[3], set[3];
        static int have;
        float* A = (float*)0x60217C;
        if (rt.on && rt.kd != 1) {
            if (!have || memcmp(A, set, 12)) {
                memcpy(org, A, 12);
                have = 1;
                logf("SWIATLO: kierunkowe modeli %.3f %.3f %.3f -> x%.2f", org[0], org[1], org[2], rt.kd);
            }
            for (int k = 0; k < 3; k++)
                set[k] = org[k] * rt.kd;
            memcpy(A, set, 12);
        } else if (have) {
            if (!memcmp(A, set, 12))
                memcpy(A, org, 12);
            have = 0;
        }
    }
    {
        static int saved = -1;
        if (rt.on && rt_zok()) {
            if (saved < 0) {
                saved = *(BYTE*)0x571610;
                logf("SWIATLO: domyslne cienie gry wylaczone (bylo %d)", saved);
            }
            *(BYTE*)0x571610 = 0;
        } else if (saved >= 0) {
            *(BYTE*)0x571610 = (BYTE)saved;
            saved = -1;
            logf("SWIATLO: domyslne cienie gry przywrocone");
        }
    }
    if (!rt.on && rp_unlit())
        rp_zbierz();
    DWORD* fw = HD_FW;
    int pitch;
    BYTE* buf = lk_paper(&pitch);
    if (!rt.on || !fw || fw[2] != 640 || fw[3] != 480 || !buf || pitch < 1280 || *(int*)0x54C078 != rt.w ||
        *(int*)0x54C07C != rt.h)
        return;
    {
        static DWORD t0;
        static int done;
        if (!t0)
            t0 = GetTickCount();
        if (!done && rt.mesh && rt.ni > 3000 && GetTickCount() - t0 > 8000) {
            done = 1;
            char p[MAX_PATH];
            _snprintf(p, MAX_PATH, "%smod\\swiatlo\\klatka.bin", g_dir);
            FILE* f = fopen(p, "wb");
            if (f) {
                int h[6] = {0x4B4C4B31, *(int*)0x54C068, *(int*)0x54C06C, rt.nv, rt.ni, g_nsph_last};
                fwrite(h, 4, 6, f);
                fwrite(rt.mv, 16, rt.nv, f);
                fwrite(rt.mi, 4, rt.ni, f);
                fwrite(g_sph_last, 16, 16, f);
                for (int y = 0; y < 480; y++)
                    fwrite(buf + y * pitch, 2, 640, f);
                fclose(f);
                logf("SWIATLO: zapisana klatka do sprawdzenia: trojkatow %d, przewiniecie %d,%d", rt.ni / 3,
                    *(int*)0x54C068, *(int*)0x54C06C);
            }
        }
    }
    g_rs_tri = rt.ni / 3;
    rp_zbierz();
    GdView w = lk_view();
    if (!gd_bg_view(buf, pitch, *(int*)0x54C068, *(int*)0x54C06C, &w)) {
        double a = gd_ms();
        rt_frame((WORD*)buf, pitch, *(int*)0x54C068, *(int*)0x54C06C);
        hb.pend = hb.on && rt.on && lk_zoom() == 1;
        hb.sx = *(int*)0x54C068;
        hb.sy = *(int*)0x54C06C;
        g_rs.ms += gd_ms() - a;
    }
    g_rs.n++;
    DWORD t = GetTickCount();
    if (!g_rs.t0)
        g_rs.t0 = t;
    if (t - g_rs.t0 >= 5000) {
        // Falls back to 640x480 when the light is slow and the frame rate really suffers, twice in a row.
        static int zle;
        double gp = gd_t.ng > 20 ? gd_t.gpu / gd_t.ng : 0;
        zle = rt.sk > 1 && rt.frame > 600 && gp > 8 && g_rs.n * 1000.0 / (t - g_rs.t0) < 50 ? zle + 1 : 0;
        if (zle > 1) {
            zle = 0;
            rt.sk = 1;
            logf("SWIATLO: karta nie wyrabia (GPU %.2f ms), swiatlo 640x480 do konca planszy", gp);
        }
        g_rs.ms += gd_t.cpu + g_hb_ms;
        g_hb_ms = 0;
        logf(
            "SWIATLO: 5 s: klatek %lu, droga %s, CPU srednio %.2f ms, GPU %.2f ms (%d pomiarow), rysunkow pomocniczych %d, przewiniecie %d,%d, postaci %d, trojkatow postaci %d, do map cieni %d z %d",
            g_rs.n, rt.gpu ? "dgVoodoo" : "wlasna", g_rs.ms / g_rs.n, gd_t.ng ? gd_t.gpu / gd_t.ng : 0, gd_t.ng,
            gd_t.touch, *(int*)0x54C068, *(int*)0x54C06C, rt.nc, g_rs_tri, rt_dr, rt_drw);
        for (int i = 0; i < rt.nc; i++)
            logf("SWIATLO:   bryla %.0f,%.0f,%.0f r %.0f", rt.C[i][0], rt.C[i][1], rt.C[i][2], rt.C[i][3]);
        g_rs.n = 0;
        g_rs.ms = 0;
        g_rs.t0 = t;
        memset(&gd_t, 0, sizeof gd_t);
    }
}

typedef HRESULT(STDMETHODCALLTYPE* RtDP_t)(void*, DWORD, DWORD, void*, DWORD, DWORD);
typedef HRESULT(STDMETHODCALLTYPE* RtDIP_t)(void*, DWORD, DWORD, void*, DWORD, WORD*, DWORD, DWORD);
typedef HRESULT(STDMETHODCALLTYPE* RtVB_t)(void*, DWORD, void*, DWORD, DWORD, DWORD);
typedef HRESULT(STDMETHODCALLTYPE* RtIVB_t)(void*, DWORD, void*, WORD*, DWORD, DWORD);
static RtDP_t o_RtDP;
static RtDIP_t o_RtDIP;
static RtVB_t o_RtVB;
static RtIVB_t o_RtIVB;
static int g_dlog, g_dvb;
static void rt_dsample(const char* k, DWORD pt, DWORD fvf, const float* v, DWORD n, DWORD ni);

static int rt_stride(DWORD fvf) {
    return 16 + ((fvf & 0x40) ? 4 : 0) + ((fvf & 0x80) ? 4 : 0) + ((fvf >> 8) & 0xF) * 8;
}

static void rt_capture(DWORD pt, DWORD fvf, const BYTE* v, DWORD n, const WORD* ix, DWORD ni) {
    if (!rt.on || !rt.mesh || pt != 4 || (fvf & 0xE) != 0x4 || !v || !ix || ni < 3)
        return;
    int st = rt_stride(fvf);
    if (((const float*)v)[3] == 1.0f && !(rt.orto && ((const float*)v)[2] > 0.01f && ((const float*)v)[2] < 0.99f))
        return;
    if (rt.orto) {
        const float* s = (const float*)0x602120;
        if (s[3] < 15 || s[3] > 200)
            return;
        float P[3];
        rt_proj(s, P);
        rt.mz[0] = rt.oz[0];
        rt.mz[1] = P[2] + rt.oz[1] - 0.70711f * (s[2] - rt.gz);
    }
    rt_mesh_add_z(v, st, n, ix, ni, 1 / lk_zoom(), lk_plane_x(0) + *(int*)0x54C068, lk_plane_y(0) + *(int*)0x54C06C);
}

static void rt_dsample(const char* k, DWORD pt, DWORD fvf, const float* v, DWORD n, DWORD ni) {
    if (g_dlog >= 12 || !rt.on || !(fvf & 0x4) || !v || !n)
        return;
    g_dlog++;
    int st = 4 * 4 + ((fvf & 0x40) ? 4 : 0) + ((fvf & 0x80) ? 4 : 0) + ((fvf >> 8) & 0xF) * 8;
    float a = 1e9f, b = -1e9f, ra = 1e9f, rb = -1e9f;
    for (DWORD i = 0; i < n; i++) {
        const float* p = (const float*)((const BYTE*)v + i * st);
        if (p[2] < a)
            a = p[2];
        if (p[2] > b)
            b = p[2];
        if (p[3] < ra)
            ra = p[3];
        if (p[3] > rb)
            rb = p[3];
    }
    logf(
        "SWIATLO: %s typ %lu fvf %lX wierzch %lu indeksow %lu krok %d | v0 %.2f %.2f %.5f %.5f | z %.5f..%.5f rhw %.4f..%.4f | bryl %d: %.0f %.0f %.0f r%.0f",
        k, pt, fvf, n, ni, st, v[0], v[1], v[2], v[3], a, b, ra, rb, g_nsph, g_nsph ? g_sph[g_nsph - 1][0] : 0,
        g_nsph ? g_sph[g_nsph - 1][1] : 0, g_nsph ? g_sph[g_nsph - 1][2] : 0, g_nsph ? g_sph[g_nsph - 1][3] : 0);
}

static void ex_seen(void* d, DWORD fvf, void* v, DWORD n, int ab, const char* droga);
static int ex_efekt(void* d);

static HRESULT STDMETHODCALLTYPE h_RtDP(void* d, DWORD pt, DWORD fvf, void* v, DWORD n, DWORD f) {
    rt_dsample("DP", pt, fvf, (float*)v, n, 0);
    if (rt.on) {
        typedef HRESULT(STDMETHODCALLTYPE * GRS)(void*, DWORD, DWORD*);
        DWORD ab = 0;
        ((GRS)(*(void***)d)[21])(d, 27, &ab);
        ex_seen(d, fvf, v, n, ab, "DP");
        if (ko.want)
            ko_draw(d, 0, v, n, 0, ab, 0);
    }
    return o_RtDP(d, pt, fvf, v, n, f);
}

#include "active_frame.h"
#define SIATKA_FILL 0.12f
static BYTE g_sv[65536 * 40];
static WORD g_sl[65536 * 4];
#define SIATKA_LEKKA 0.62f
#define SIATKA_OBRYS 1

static __declspec(noinline) int siatka_ruch(void* dv, DWORD fvf, const BYTE* v, const WORD* ix, DWORD ni) {
    if (!SIATKA_OBRYS || ni != 6)
        return 0;
    int st = rt_stride(fvf);
    const float* p[4] = {(const float*)(v + ix[0] * st), (const float*)(v + ix[1] * st), (const float*)(v + ix[2] * st),
        (const float*)(v + ix[5] * st)};
    for (int i = 0; i < 4; i++) {
        const BYTE* q = (const BYTE*)p[i] + 16;
        if (q[1] < 8 || q[1] * 2 < q[0] * 3 || q[1] * 2 < q[2] * 3)
            return 0;
    }
    static float full[4][4];
    if (p[0][3] == 1.0f) {
        for (int i = 0; i < 4; i++) {
            memcpy(full[i], p[i], 16);
        }
        kf_caly(full);
        for (int i = 0; i < 4; i++)
            p[i] = full[i];
    }
    for (int i = 0; i < 4; i++) {
        const float *a = p[i], *b = p[(i + 1) & 3];
        float x = b[0] - a[0], y = b[1] - a[1];
        if (x * x + y * y < KF_MIN * KF_MIN) {
            static int zm;
            if (zm < 4) {
                zm++;
                logf("SIATKA: zielone pole za male, bok %.1f, %.1f,%.1f rhw %.4f", kf_sqrt(x * x + y * y), a[0], a[1],
                    a[3]);
            }
            return 0;
        }
    }
    static KfV V[KF_NV];
    int n = kf_pole(p, *(int*)0x54C068, *(int*)0x54C06C, V);
    if (!n)
        return 1;
    HRESULT hr = rysuj_kolor((IDirect3DDevice3*)dv, V, n);
    static int nl;
    if (nl < 3) {
        nl++;
        logf(
            "SIATKA: obrys pol ruchu, pol %d, wierzch %d, z %.4f rhw %.4f, hr 0x%08lX", kf_nl, n, p[0][2], p[0][3], hr);
    }
    return hr == S_OK;
}

static __declspec(noinline) int siatka_orto(void* d, DWORD fvf, const BYTE* v, DWORD n, const WORD* ix, DWORD ni) {
    if (ni < 3 || ni > 18 || ni % 3 || !(fvf & 0x40))
        return 0;
    int st = rt_stride(fvf);
    float x0 = 1e9f, x1 = -1e9f, y0 = 1e9f, y1 = -1e9f, z0 = 1e9f, z1 = -1e9f, kr = 0;
    int sr = 0, sg = 0, sb = 0;
    const char* zle = NULL;
    for (DWORD i = 0; i < ni; i++) {
        if (ix[i] >= n)
            return 0;
        const float* p = (const float*)(v + ix[i] * st);
        const BYTE* q = (const BYTE*)p + 16;
        if (p[3] != 1.0f)
            return 0;
        if (p[0] < x0)
            x0 = p[0];
        if (p[0] > x1)
            x1 = p[0];
        if (p[1] < y0)
            y0 = p[1];
        if (p[1] > y1)
            y1 = p[1];
        if (p[2] < z0)
            z0 = p[2];
        if (p[2] > z1)
            z1 = p[2];
        sb += q[0];
        sg += q[1];
        sr += q[2];
    }
    float w = x1 - x0, h = y1 - y0;
    if (sg * 2 < sr * 3 || sg * 2 < sb * 3 || sg < 8 * (int)ni || w < .01f || h < .01f || w > 160 || h > 160)
        return 0;
    float pole = 0;
    for (DWORD i = 0; i < ni; i += 3) {
        const float *a = (const float*)(v + ix[i] * st), *b = (const float*)(v + ix[i + 1] * st),
                    *e = (const float*)(v + ix[i + 2] * st);
        float t = (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]);
        pole += t < 0 ? -t : t;
    }
    kr = pole * .5f / (w * h);
    if (z0 < .40f || z1 > .60f)
        zle = "z";
    else if (w > 74 || h > 53)
        zle = "za duze";
    else if ((w < 67 && x0 > 1 && x1 < 638) || (h < 47 && y0 > 1 && y1 < 478))
        zle = "za male";
    else if (kr < .97f || kr > 1.03f)
        zle = "ksztalt";
    if (zle) {
        static int nl;
        if (nl < 12) {
            nl++;
            const BYTE* q = v + ix[0] * st + 16;
            logf(
                "SIATKA: zielone pominiete (%s): x %.1f..%.1f y %.1f..%.1f z %.4f..%.4f wypelnienie %.2f, wierzch %lu ind %lu kolor %08lX",
                zle, x0, x1, y0, y1, z0, z1, kr, n, ni, *(const DWORD*)q);
        }
        return 0;
    }
    static BYTE t[4 * 64];
    static const WORD I[6] = {0, 1, 2, 0, 2, 3};
    if (st > 64)
        return 0;
    const float X[4] = {x0, x1, x1, x0}, Y[4] = {y0, y0, y1, y1};
    for (int k = 0; k < 4; k++) {
        memcpy(t + k * st, v + ix[0] * st, st);
        float* p = (float*)(t + k * st);
        p[0] = X[k];
        p[1] = Y[k];
        BYTE* q = (BYTE*)p + 16;
        q[0] = (BYTE)(sb / (int)ni);
        q[1] = (BYTE)(sg / (int)ni);
        q[2] = (BYTE)(sr / (int)ni);
    }
    return siatka_ruch(d, fvf, t, I, 6);
}

static int siatka(void* d, DWORD pt, DWORD fvf, void* v, DWORD n, WORD* ix, DWORD ni, DWORD f) {
    if (!rm.on && pt == 4 && ex_efekt(d))
        return 0;
    if (pt == 4 && (fvf & 0xE) == 0x4 && v && ix && ni >= 3 && ix[0] < n &&
        ((const float*)((BYTE*)v + ix[0] * rt_stride(fvf)))[3] == 1.0f)
        return siatka_orto(d, fvf, (const BYTE*)v, n, ix, ni);
    if (pt == 4 && (fvf & 0xE) == 0x4 && (fvf & 0x40) && v && ix && SIATKA_OBRYS) {
        static float q4[4][4];
        static BYTE t[4 * 64];
        static const WORD I[6] = {0, 1, 2, 0, 2, 3};
        int st = rt_stride(fvf),
            b = st <= 64 ? brzeg((const BYTE*)v, n, ix, ni, st, *(int*)0x54C068, *(int*)0x54C06C, q4) : 0;
        if (b == 1) {
            for (int k = 0; k < 4; k++) {
                memcpy(t + k * st, (BYTE*)v + ix[0] * st, st);
                memcpy(t + k * st, q4[k], 16);
            }
            if (siatka_ruch(d, fvf, t, I, 6))
                return 1;
        } else if (b < 0) {
            static int od, ost = -9;
            if (g_klat - ost > 1)
                od = g_klat;
            ost = g_klat;
            static int nl;
            if (nl < 24) {
                nl++;
                const float* p = (const float*)((BYTE*)v + ix[0] * st);
                logf(
                    "SIATKA: pole przy krawedzi nieodtworzone, wierzch %lu ind %lu, %.1f,%.1f rhw %.4f, wzor %d, przewiniecie %d,%d, wzoru %d,%d, klatka z rzedu %d",
                    n, ni, p[0], p[1], p[3], bz_ok, *(int*)0x54C068, *(int*)0x54C06C, bz_sx, bz_sy, g_klat - od);
            }
            if (g_klat - od < 15)
                return 1;
        }
    }
    if (pt != 4 || (fvf & 0xE) != 0x4 || !(fvf & 0x40) || !v || !ix || ni < 6 || ni % 6 || n > 65536 ||
        ni / 6 * 8 > 65536 * 4)
        return 0;
    for (DWORD i = 0; i < ni; i += 6)
        if (ix[i] != ix[i + 3] || ix[i + 2] != ix[i + 4])
            return 0;
    int st = rt_stride(fvf);
    if (st > 40)
        return 0;
    for (DWORD i = 0; i < ni; i += 6) {
        const float *A = (const float*)((BYTE*)v + ix[i] * st), *C = (const float*)((BYTE*)v + ix[i + 2] * st);
        if (A[3] == 1.0f || (A[2] - C[2] < 1e-5f && C[2] - A[2] < 1e-5f))
            return 0;
    }
    if (siatka_ruch(d, fvf, (const BYTE*)v, ix, ni))
        return 1;
    memcpy(g_sv, v, n * st);
    if (SIATKA_LEKKA) {
        for (DWORD i = 0; i < n; i++) {
            BYTE* q = g_sv + i * st + 16;
            int atak = q[2] > q[1] + 20 || q[0] > q[1] + 20;
            q[3] = (BYTE)(q[3] * (atak ? 0.8f : SIATKA_LEKKA));
        }
        HRESULT h = rm_dip(d, pt, fvf, g_sv, n, ix, ni, f);
        static int o1;
        if (o1 < 3) {
            o1++;
            logf("SIATKA: przezroczystsza x%.2f, pol %lu, kolor %08lX -> 0x%08lX", SIATKA_LEKKA, ni / 6,
                *(DWORD*)((BYTE*)v + 16), h);
        }
        return 1;
    }
    for (DWORD i = 0; i < n; i++) {
        BYTE* q = g_sv + i * st + 16;
        int atak = q[2] > q[1] + 20 || q[0] > q[1] + 20;
        q[3] = (BYTE)(q[3] * (atak ? 0.55f : SIATKA_FILL));
        if (atak) {
            q[0] = 20;
            q[1] = 20;
            q[2] = 200;
        }
    }
    RtDIP_t draw = o_RtDIP;
    HRESULT hr = draw(d, pt, fvf, g_sv, n, ix, ni, f);
    DWORD nl = 0;
    for (DWORD i = 0; i < ni; i += 6) {
        WORD a = ix[i], b = ix[i + 1], c = ix[i + 2], e = ix[i + 5];
        WORD q[8] = {a, b, b, c, c, e, e, a};
        memcpy(g_sl + nl, q, 16);
        nl += 8;
    }
    memcpy(g_sv, v, n * st);
    for (DWORD i = 0; i < n; i++) {
        BYTE* p = g_sv + i * st + 16;
        int k;
        if (p[0] > p[1] + 20 || p[2] > p[1] + 20) {
            p[0] = 30;
            p[1] = 30;
            p[2] = 255;
            p[3] = 220;
        } else {
            for (k = 0; k < 3; k++)
                p[k] = (BYTE)(p[k] * 0.45f);
            p[3] = 235;
        }
    }
    static const float SO[5][2] = {{0, 0}, {.34f, 0}, {0, .34f}, {-.34f, 0}, {0, -.34f}};
    for (int pass = 0; pass < 5; pass++) {
        for (DWORD i = 0; i < n; i++) {
            float* q = (float*)(g_sv + i * st);
            q[0] += SO[pass][0] - (pass ? SO[pass - 1][0] : 0);
            q[1] += SO[pass][1] - (pass ? SO[pass - 1][1] : 0);
        }
        hr = draw(d, 2, fvf, g_sv, n, g_sl, nl, f);
    }
    static int once;
    if (once < 12) {
        once++;
        DWORD c0 = *(DWORD*)((BYTE*)v + 16);
        logf("SIATKA: pol %lu, wierzch %lu, kolor %08lX, fvf %lX -> 0x%08lX", ni / 6, n, c0, fvf, hr);
    }
    return 1;
}

static void rt_flash_seen(void* d, void* gv, DWORD pt, DWORD fvf, void* v, DWORD n) {
    typedef HRESULT(STDMETHODCALLTYPE * GRS)(void*, DWORD, DWORD*);
    GRS g = (GRS)gv;
    DWORD sb = 0, db = 0;
    g(d, 19, &sb);
    g(d, 20, &db);
    static int nl;
    if (nl < 25) {
        static DWORD seen[64];
        static int ns;
        DWORD key = (sb << 8) | db | (pt << 16);
        int i;
        for (i = 0; i < ns && seen[i] != key; i++)
            ;
        if (i == ns && ns < 64) {
            seen[ns++] = key;
            nl++;
            logf("BLYSK: przezroczyste rysowanie typ %lu, src %lu dest %lu, wierzch %lu, fvf %lX", pt, sb, db, n, fvf);
        }
    }
    if (g_ex_nf || db != 2 || !v || n < 3 || n > 4000 || !(fvf & 0x4))
        return;
    int st = rt_stride(fvf);
    float x0 = 1e9f, x1 = -1e9f, y0 = 1e9f, y1 = -1e9f, z = 0;
    for (DWORD i = 0; i < n; i++) {
        const float* p = (const float*)((BYTE*)v + i * st);
        if (p[3] == 1.0f && !(rt.orto && p[2] > 0.01f && p[2] < 0.99f))
            return;
        if (p[0] < x0)
            x0 = p[0];
        if (p[0] > x1)
            x1 = p[0];
        if (p[1] < y0)
            y0 = p[1];
        if (p[1] > y1)
            y1 = p[1];
        z += p[2];
    }
    if (x1 - x0 > 260 * lk_zoom() || y1 - y0 > 260 * lk_zoom())
        return;
    float cx = lk_plane_x((x0 + x1) * 0.5f) + *(int*)0x54C068, cy = lk_plane_y((y0 + y1) * 0.5f) + *(int*)0x54C06C,
          P[3];
    rt_unproj(cx, cy, rt_hwzc(z / n, cx, cy), P);
    if (!rt.orto && P[2] < rt.gz + 27)
        return;
    g_fl_s[0] += cx;
    g_fl_s[1] += cy;
    g_fl_s[2] += z / n;
    g_fl_n++;
    if (g_ex_lufa)
        g_fl_lufa = 1;
}

#include "../lighting/gpu/ex_tab.h"

typedef struct {
    const char* k;
    int max;
    float c[3];
} ExTyp;

static const ExTyp EX_T[] = {{"effects\\explosion1\\", 21, {1, .58f, .25f}},
    {"effects\\explosion\\", 18, {1, .62f, .28f}}, {"effects\\molotov\\", 35, {1, .55f, .22f}},
    {"effects\\kulaexpl\\", 27, {.55f, .85f, 1}}, {"effects\\napalm\\", 0, {1, .55f, .22f}},
    {"effects\\flame\\", 0, {1, .6f, .25f}}, {"effects\\flame2\\", 0, {1, .6f, .25f}}};
#include "actor_fire.h"

static struct {
    void* t;
    signed char typ;
    unsigned char kl, nf, wiek, lufa, ef;
    BYTE* o;
    int f;
    DWORD h;
} g_ext[256];

static int g_next;
static BYTE* g_exo;
static int g_exf;

static DWORD ex_hash(const char* s) {
    DWORD h = 5381;
    for (int i = 0; s[i] && i < 127; i++)
        h = h * 33 + (BYTE)s[i];
    return h;
}

static int ex_ta(int i) {
    if (!g_ext[i].o)
        return ++g_ext[i].wiek < 60;
    if (IsBadReadPtr(g_ext[i].o, 0x40) || *(void**)(g_ext[i].o + g_ext[i].f) != g_ext[i].t)
        return 0;
    const char* nm = *(const char**)(g_ext[i].o + 0x24);
    return nm && !IsBadReadPtr(nm, 4) && ex_hash(nm) == g_ext[i].h;
}

static int ex_name(void* tex, char* out, int on) {
    g_exo = NULL;
    void** tab = (void**)0x54a5dc;
    for (int i = 0; i < 512; i++) {
        BYTE* o = (BYTE*)tab[i];
        if (!o || IsBadReadPtr(o, 0x40))
            continue;
        for (int f = 0; f < 0x40; f += 4)
            if (*(void**)(o + f) == tex) {
                const char* nm = *(const char**)(o + 0x24);
                if (!nm || IsBadReadPtr(nm, 4))
                    return 0;
                lstrcpynA(out, nm, on);
                g_exo = o;
                g_exf = f;
                return 1;
            }
    }
    return 0;
}

// Index in g_ext of the texture set on the device, -1 without a texture.
static int ex_find(void* d, int ab, const char* droga) {
    typedef HRESULT(STDMETHODCALLTYPE * GT)(void*, DWORD, IUnknown**);
    IUnknown* tex = NULL;
    if (FAILED(((GT)(*(void***)d)[37])(d, 0, &tex)) || !tex)
        return -1;
    IUnknown_Release(tex);
    int i;
    for (i = 0; i < g_next && g_ext[i].t != tex; i++)
        ;
    if (i == g_next || !ex_ta(i)) {
        if (i == g_next) {
            if (g_next >= 256) {
                g_next = 0;
                i = 0;
            }
            g_next++;
        }
        char nm[128] = "", lo[128];
        int typ = -1, kl = 0;
        g_ext[i].t = tex;
        g_ext[i].wiek = 0;
        if (ex_name(tex, nm, sizeof nm)) {
            int k;
            for (k = 0; nm[k] && k < 127; k++)
                lo[k] = (char)tolower((unsigned char)nm[k]);
            lo[k] = 0;
            for (int t = 0; t < (int)(sizeof EX_T / sizeof *EX_T); t++)
                if (strstr(lo, EX_T[t].k)) {
                    typ = t;
                    break;
                }
            if (typ >= 0) {
                const char* e = strstr(lo, ".3df");
                const char* p = e;
                if (e) {
                    while (p > lo && !isdigit((unsigned char)p[-1]))
                        p--;
                    const char* q = p;
                    while (q > lo && isdigit((unsigned char)q[-1]))
                        q--;
                    kl = atoi(q);
                }
            }
        }
        g_ext[i].o = g_exo;
        g_ext[i].f = g_exf;
        g_ext[i].h = nm[0] ? ex_hash(nm) : 0;
        {
            static const char* NB[] = {"disturb", "\\sel.", "redcircle", "menu", "stun", "kaluza", "poswiata", "arrows",
                "wave", "smoke", "gas", "trucizna", "nitro", "trail", "sparks", "flare"};
            int nf = typ >= 0 || !nm[0];
            for (int b = 0; b < (int)(sizeof NB / sizeof *NB) && !nf; b++)
                if (strstr(lo, NB[b]))
                    nf = 1;
            g_ext[i].nf = (unsigned char)nf;
            g_ext[i].lufa = nm[0] && strstr(lo, "effects\\chaingun\\") != NULL;
            g_ext[i].ef = nm[0] && strstr(lo, "\\effects\\") != NULL;
        }
        g_ext[i].typ = (signed char)typ;
        g_ext[i].kl = (unsigned char)kl;
        static int nlog, nog;
        if (typ >= 0 ? nog++ < 60 : ab && nm[0] && nlog++ < 40)
            logf("WYBUCH: tekstura (%s%s) %s -> %s, klatka %d", droga, ab ? "" : ", bez przezroczystosci",
                nm[0] ? nm : "(nie znaleziona)", typ >= 0 ? EX_T[typ].k : "nie ogien", kl);
    }
    return i;
}

// Effect sprites (the trail of Grandma's shot, explosions, smoke) are tilted quads like the fields of the battle grid; only the texture tells them apart.
static int ex_efekt(void* d) {
    int i = ex_find(d, 1, "SIATKA");
    if (i < 0 || (g_ext[i].h && !g_ext[i].ef))
        return 0;
    static DWORD w[8];
    static int nl;
    int k;
    for (k = 0; k < nl && w[k] != g_ext[i].h; k++)
        ;
    if (k == nl && nl < 8) {
        w[nl++] = g_ext[i].h;
        logf(
            "SIATKA: to efekt, nie pole: %s", g_ext[i].o ? *(const char**)(g_ext[i].o + 0x24) : "(tekstura bez nazwy)");
    }
    return 1;
}

static void ex_seen(void* d, DWORD fvf, void* v, DWORD n, int ab, const char* droga) {
    g_ex_nf = 1;
    g_ex_lufa = 0;
    int i = ex_find(d, ab, droga);
    if (i < 0)
        return;
    g_ex_nf = g_ext[i].nf;
    g_ex_lufa = g_ext[i].lufa;
    if (g_ext[i].typ < 0 || !v || n < 3 || !(fvf & 0x4))
        return;
    int ty = g_ext[i].typ, kl = g_ext[i].kl < 100 ? g_ext[i].kl : 0;
    const ExTyp* T = &EX_T[ty];
    float k = EX_K[ty][kl] * (T->max ? 1.f : .6f), tu = EX_U[ty][kl], tv = EX_V[ty][kl];
    int st = rt_stride(fvf), to = 16 + ((fvf & 0x40) ? 4 : 0) + ((fvf & 0x80) ? 4 : 0);
    int ntx = (fvf >> 8) & 15;
    double A[3][3] = {{0}}, B[3][3] = {{0}};
    float x0 = 1e9f, x1 = -1e9f, y0 = 1e9f, y1 = -1e9f, zs = 0;
    for (DWORD j = 0; j < n; j++) {
        const float* p = (const float*)((BYTE*)v + j * st);
        const float* t = (const float*)((BYTE*)p + to);
        double q[3] = {1, ntx ? t[0] : 0, ntx ? t[1] : 0};
        if (p[0] < x0)
            x0 = p[0];
        if (p[0] > x1)
            x1 = p[0];
        if (p[1] < y0)
            y0 = p[1];
        if (p[1] > y1)
            y1 = p[1];
        zs += p[2];
        for (int r = 0; r < 3; r++) {
            for (int c = 0; c < 3; c++)
                A[r][c] += q[r] * q[c];
            B[0][r] += q[r] * p[0];
            B[1][r] += q[r] * p[1];
            B[2][r] += q[r] * p[2];
        }
    }
    float cx = (x0 + x1) * .5f, cy = (y0 + y1) * .5f, cz = zs / n;
    {
        double d = A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) -
                   A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) +
                   A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
        if (ntx && (d > 1e-9 || d < -1e-9)) {
            double I[3][3];
            for (int r = 0; r < 3; r++)
                for (int c = 0; c < 3; c++) {
                    int r1 = (c + 1) % 3, r2 = (c + 2) % 3, c1 = (r + 1) % 3, c2 = (r + 2) % 3;
                    I[r][c] = (A[r1][c1] * A[r2][c2] - A[r1][c2] * A[r2][c1]) / d;
                }
            double q[3] = {1, tu, tv}, o[3];
            for (int m = 0; m < 3; m++) {
                double cf[3];
                for (int r = 0; r < 3; r++)
                    cf[r] = I[r][0] * B[m][0] + I[r][1] * B[m][1] + I[r][2] * B[m][2];
                o[m] = cf[0] + cf[1] * q[1] + cf[2] * q[2];
            }
            if (o[0] > x0 - 50 && o[0] < x1 + 50 && o[1] > y0 - 50 && o[1] < y1 + 50) {
                cx = (float)o[0];
                cy = (float)o[1];
                cz = (float)o[2];
            }
        }
    }
    cx = lk_plane_x(cx) + *(int*)0x54C068;
    cy = lk_plane_y(cy) + *(int*)0x54C06C;
    float P[3];
    rt_unproj(cx, cy, rt_hwzc(cz, cx, cy), P);
    float col[3] = {T->c[0], T->c[1], T->c[2]};
    if (ty == 6 && (fvf & 0x40)) {
        DWORD c = *(DWORD*)((BYTE*)v + 16);
        float bl = (c & 255) / 255.f - (c >> 16 & 255) / 255.f;
        if (!g_f2 || bl > g_f2b) {
            g_f2 = 1;
            g_f2b = bl;
            memcpy(g_f2p, P, 12);
        }
    }
    if (k > 0.01f && !(ty == OG_PLOMIEN && oga_rysuje(P, k, col)))
        og_dodaj(P, k, col);
}

static HRESULT STDMETHODCALLTYPE h_RtDIP(void* d, DWORD pt, DWORD fvf, void* v, DWORD n, WORD* ix, DWORD ni, DWORD f) {
    if (rm.on) {
        rm.kaw++;
        if (rm.off)
            rm.wys++;
        else
            return siatka(d, pt, fvf, v, n, ix, ni, f) ? S_OK : rm_dip(d, pt, fvf, v, n, ix, ni, f);
    }
    rt_dsample("DIP", pt, fvf, (float*)v, n, ni);
    {
        typedef HRESULT(STDMETHODCALLTYPE * GRS)(void*, DWORD, DWORD*);
        GRS g = (GRS)(*(void***)d)[21];
        DWORD ab = 0, zw = 1;
        g(d, 27, &ab);
        g(d, 14, &zw);  // 27 ALPHABLENDENABLE, 14 ZWRITEENABLE
        if (!ab && zw && rt.on && rt_zok() && !g_lu_drawn) {
            g_lu_drawn = 1;
            lu_draw(d);
        }
        int ni0 = rt.ni;
        if (!ab && zw)
            rt_capture(pt, fvf, (const BYTE*)v, n, ix, ni);
        if (rt.on && ko.want)
            ko_draw(d, 1, v, n, ni, ab, rt.ni != ni0);
        if (rt.on)
            ex_seen(d, fvf, v, n, ab, "DIP");
        if (ab && rt.on) {
            rt_flash_seen(d, (void*)g, pt, fvf, v, n);
        }
        if (ab && siatka(d, pt, fvf, v, n, ix, ni, f))
            return S_OK;
    }
    return o_RtDIP(d, pt, fvf, v, n, ix, ni, f);
}

static HRESULT STDMETHODCALLTYPE h_RtVB(void* d, DWORD pt, void* vb, DWORD s, DWORD n, DWORD f) {
    if (rt.on && g_dvb++ < 5)
        logf("SWIATLO: DrawPrimitiveVB typ %lu n %lu", pt, n);
    return o_RtVB(d, pt, vb, s, n, f);
}

static HRESULT STDMETHODCALLTYPE h_RtIVB(void* d, DWORD pt, void* vb, WORD* ix, DWORD ni, DWORD f) {
    if (rt.on && g_dvb++ < 5)
        logf("SWIATLO: DrawIndexedPrimitiveVB typ %lu n %lu", pt, ni);
    return o_RtIVB(d, pt, vb, ix, ni, f);
}

static void rt_hook_dev(void) {
    static int done;
    DWORD* fw = HD_FW;
    if (done || !fw || !fw[16])
        return;
    done = 1;
    void* dev = NULL;
    if (FAILED(IUnknown_QueryInterface((IUnknown*)fw[16], &hd_IID_Dev3, &dev)) || !dev) {
        logf("SWIATLO: brak IDirect3DDevice3");
        return;
    }
    void** vt = *(void***)dev;
    patch(&vt[28], (void*)h_RtDP, (void**)&o_RtDP);
    patch(&vt[29], (void*)h_RtDIP, (void**)&o_RtDIP);
    patch(&vt[34], (void*)h_RtVB, (void**)&o_RtVB);
    patch(&vt[35], (void*)h_RtIVB, (void**)&o_RtIVB);
    IUnknown_Release((IUnknown*)dev);
    logf("SWIATLO: podpiete rysowanie Direct3D");
}

#include "litvert.h"

static void install_light(void) {
    char d[MAX_PATH];
    _snprintf(d, MAX_PATH, "%smod\\swiatlo", g_dir);
    if (GetFileAttributesA(d) == INVALID_FILE_ATTRIBUTES)
        return;
    static const BYTE sig[] = {0x56, 0x8B, 0xF1, 0x57, 0x81, 0x7E, 0x1C, 0x57, 0x04, 0x00, 0x00};
    o_RtBg = (RtBg_t)inline_hook(0x430720, sig, sizeof sig, (void*)h_RtBg, "swiatlo-tlo");
    static const BYTE sig2[] = {0x8B, 0x54, 0x24, 0x04, 0xD9, 0x42, 0x28};
    o_RtOmni = (RtOmni_t)inline_hook(0x47EDF0, sig2, sizeof sig2, (void*)h_RtOmni, "swiatlo-postacie");
    oga_install();
    char m[MAX_PATH];
    _snprintf(m, MAX_PATH, "%s\\mala_mapa", d);
    if (GetFileAttributesA(m) != INVALID_FILE_ATTRIBUTES) {
        rt_skala = 1;
        logf("SWIATLO: plik mala_mapa, swiatlo 640x480");
    }
    strcat(d, "\\stara_droga");
    int stara = GetFileAttributesA(d) != INVALID_FILE_ATTRIBUTES;
    gd.allow = o_RtBg && o_HdUnlock && !stara;
    if (!gd.allow)
        logf("SWIATLO: urzadzenie dgVoodoo nieuzywane (%s)",
            stara ? "plik stara_droga" : "brak haka odblokowania bufora");
    if (o_RtBg) {
        cios_install();
        rp_install();
    }
}

static void __cdecl h_PanelSpace(void) {
    logf("PANEL: spacja, panel zostaje (byl %s)", *(BYTE*)0x524740 ? "widoczny" : "schowany");
    *(BYTE*)0x524740 = 1;
}

static void patch_panel(void) {
    static const BYTE sig[] = {
        0xA0, 0x40, 0x47, 0x52, 0x00, 0x84, 0xC0, 0x0F, 0x94, 0xC0, 0xA2, 0x40, 0x47, 0x52, 0x00};
    BYTE* p = (BYTE*)0x45A7CB;
    DWORD prot;
    if (IsBadReadPtr(p, sizeof sig) || memcmp(p, sig, sizeof sig)) {
        logf("patch panel: site differs, SKIPPED");
        return;
    }
    VirtualProtect(p, sizeof sig, PAGE_EXECUTE_READWRITE, &prot);
    memset(p, 0x90, sizeof sig);
    p[0] = 0xE8;
    *(DWORD*)(p + 1) = (DWORD)(ULONG_PTR)h_PanelSpace - (DWORD)(ULONG_PTR)(p + 5);
    VirtualProtect(p, sizeof sig, prot, &prot);
    FlushInstructionCache(GetCurrentProcess(), p, sizeof sig);
    logf("patch panel at 0045A7CB: OK");
}

static void install_patches(void) {
    {
        static const BYTE lit_sig[] = {0x53, 0x8B, 0xDC, 0x83, 0xEC, 0x08};
        inline_hook(0x47E780, lit_sig, sizeof lit_sig, (void*)h_LitVert, "swiatlo-wierzcholki-sse");
    }
    patch_panel();
    patch_vertex_arrays();
    patch_index_buffer();
    patch_draw_vertex_buffer();
    static const BYTE norm_sig[] = {0x8B, 0x81, 0x84, 0x00, 0x00, 0x00};  // mov eax,[ecx+84h]
    inline_hook(0x4C6A20, norm_sig, sizeof norm_sig, (void*)h_NormNeg, "normals-sse");
    static const BYTE fnorm_sig[] = {0x8B, 0xD1, 0x83, 0xEC, 0x10};  // mov edx,ecx; sub esp,10h
    inline_hook(0x4C67F0, fnorm_sig, sizeof fnorm_sig, (void*)h_FaceNormals, "face-normals-sse");
    static const BYTE log_sig[] = {0xB8, 0x14, 0x10, 0x00, 0x00};  // mov eax,1014h (game debug printf)
    inline_hook(0x437330, log_sig, sizeof log_sig, (void*)h_GameLog, "game-debug-log");
    AddVectoredExceptionHandler(1, crash_handler);
    static const BYTE parse_sig[] = {0x83, 0xEC, 0x34, 0x53, 0x55};             // sub esp,34h; push ebx; push ebp
    static const BYTE code_sig[] = {0x8B, 0x44, 0x24, 0x04, 0x83, 0xC0, 0xFE};  // mov eax,[esp+4]; add eax,-2
    o_Parse3df = (Parse3df_t)inline_hook(0x43f070, parse_sig, sizeof parse_sig, (void*)h_Parse3df, "3df-parser-512");
    o_SizeCode = (SizeCode_t)inline_hook(0x409f80, code_sig, sizeof code_sig, (void*)h_SizeCode, "size-code-512");
}

#include "pack.h"

BOOL WINAPI DllMain(HINSTANCE inst, DWORD reason, LPVOID r) {
    if (reason != DLL_PROCESS_ATTACH)
        return TRUE;
    DisableThreadLibraryCalls(inst);
    InitializeCriticalSection(&g_cs);

    char sys[MAX_PATH];
    GetSystemDirectoryA(sys, MAX_PATH);
    strcat(sys, "\\winmm.dll");
    HMODULE real = LoadLibraryA(sys);
    for (int i = 0; i < WINMM_COUNT; i++)
        winmm_procs[i] = real ? GetProcAddress(real, winmm_names[i]) : NULL;

    GetModuleFileNameA(inst, g_dir, MAX_PATH);
    char* s = strrchr(g_dir, '\\');
    if (s)
        s[1] = 0;
    g_dirlen = strlen(g_dir);
    char logp[MAX_PATH];
    _snprintf(logp, MAX_PATH, "%sg17mod.log", g_dir);
    g_log = fopen(logp, "w");
    logf("g17mod loaded, game dir %s, system winmm %p", g_dir, real);

    HMODULE exe = GetModuleHandleA(NULL);
    iat_hook(exe, "KERNEL32.dll", "CreateFileA", (void*)h_CreateFileA, (void**)&o_CreateFileA);
    iat_hook(exe, "KERNEL32.dll", "OpenFile", (void*)h_OpenFile, NULL);
    iat_hook(exe, "KERNEL32.dll", "GetFileAttributesA", (void*)h_GetFileAttributesA, (void**)&o_GetFileAttributesA);
    iat_hook(exe, "KERNEL32.dll", "LoadLibraryA", (void*)h_LoadLibraryA, (void**)&o_LoadLibraryA);
    iat_hook(exe, "KERNEL32.dll", "GetProcAddress", (void*)h_GetProcAddress, (void**)&o_GetProcAddress);
    iat_hook(exe, "DDRAW.dll", "DirectDrawCreate", (void*)h_DirectDrawCreate, (void**)&o_DirectDrawCreate);
    d6_install(exe);
    install_patches();
    pk_install();
    install_locks();
    install_hdicons();
    install_light();
    rm_install();
    prof_start(real);
    return TRUE;
}
