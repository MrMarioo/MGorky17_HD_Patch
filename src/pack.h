// The game maps the whole common pack for the entire session. Here its textures leave the permanent mapping and get a view only when the game
// asks for them; everything else (animations keep pointers into the pack) stays mapped. Pack object 0x54C550: +4 mapping handle, +8 base,
// +0xC table of 128-byte entries (offset, length, 8 bytes, name), +0x10 count, +0x78 heap copies of some entries.
#pragma once
#include <intrin.h>
#define PK_OBJ 0x54C550
#define PK_BIG (256 * 1024)
#define PK_RING                                                                                                        \
    4  // the texture reader copies the data and closes before the next texture is opened, so a few views are plenty

typedef struct {
    DWORD off, len;
    int run;
} PkEntry;  // run -1: mapped on demand

typedef struct {
    DWORD off, end;
    BYTE *view, *data;
} PkRun;

typedef int(__fastcall* PkOpen_t)(BYTE*, void*, const char*, const char*, int);
typedef int(__fastcall* PkFind_t)(BYTE*, void*, const char*, BYTE**, DWORD*);
typedef void(__fastcall* PkClose_t)(BYTE*, void*);
static PkOpen_t o_PkOpen;
static PkFind_t o_PkFind;
static PkClose_t o_PkClose;

static struct {
    int allow, on, n, nr, slot, opens, fails;
    PkEntry* e;
    PkRun* r;
    PkRun ring[PK_RING];
    const PkEntry* who[PK_RING];
    double ms, worst;
} pk;

static CRITICAL_SECTION pk_cs;

static double pk_ms(void) {
    static LARGE_INTEGER f;
    LARGE_INTEGER t;
    if (!f.QuadPart)
        QueryPerformanceFrequency(&f);
    QueryPerformanceCounter(&t);
    return t.QuadPart * 1000.0 / f.QuadPart;
}

static unsigned pk_free_mb(void) {
    MEMORYSTATUSEX m;
    m.dwLength = sizeof m;
    GlobalMemoryStatusEx(&m);
    return (unsigned)(m.ullAvailVirtual >> 20);
}

static int pk_cmp(const void* a, const void* b) {
    DWORD x = ((const PkEntry*)a)->off, y = ((const PkEntry*)b)->off;
    return x < y ? -1 : x > y;
}

static int pk_map(HANDLE h, PkRun* r) {  // a view starts at a multiple of 64 KB
    DWORD at = r->off & ~0xFFFFu;
    r->view = (BYTE*)MapViewOfFile(h, FILE_MAP_READ, 0, at, r->end - at);
    r->data = r->view ? r->view + (r->off - at) : NULL;
    return r->view != NULL;
}

static void pk_unmap(PkRun* r) {
    if (r->view)
        UnmapViewOfFile(r->view);
    r->view = r->data = NULL;
}

static void pk_drop(void) {
    for (int i = 0; i < PK_RING; i++) {
        pk_unmap(&pk.ring[i]);
        pk.who[i] = NULL;
    }
}

static void pk_forget(void) {
    free(pk.e);
    free(pk.r);
    pk.e = NULL;
    pk.r = NULL;
    pk.on = pk.n = pk.nr = 0;
}

// Called right after the game has mapped the pack whole; on any failure that mapping simply stays.
static void pk_split(BYTE* o) {
    HANDLE h = *(HANDLE*)(o + 4);
    BYTE* base = *(BYTE**)(o + 8);
    BYTE* tab = *(BYTE**)(o + 0xC);
    int n = *(int*)(o + 0x10), big = 0;
    DWORD hdr = 0x20 + n * 128u;
    double mb = 0;
    unsigned before = pk_free_mb();
    if (!h || !base || tab != base + 0x20 || n <= 0 || n > 65536) {
        logf("PACZKA: nieznany uklad, zostaje cala");
        return;
    }
    pk.e = (PkEntry*)calloc(n, sizeof *pk.e);
    pk.r = (PkRun*)calloc(n + 1, sizeof *pk.r);
    if (!pk.e || !pk.r) {
        pk_forget();
        return;
    }
    pk.n = n;
    for (int i = 0; i < n; i++) {
        const BYTE* t = tab + i * 128;
        PkEntry* e = &pk.e[i];
        const char* x = (const char*)t + 16;
        size_t l = strnlen(x, 112);
        e->off = *(DWORD*)t;
        e->len = *(DWORD*)(t + 4);
        if (e->off < hdr || e->off + e->len < e->off) {
            logf("PACZKA: zly wpis %d, zostaje cala", i);
            pk_forget();
            return;
        }
        if (l > 4 && e->len >= PK_BIG && !_stricmp(x + l - 4, ".3df")) {
            e->run = -1;
            big++;
            mb += e->len / 1048576.0;
        }
    }
    if (!big) {
        logf("PACZKA: brak duzych tekstur, zostaje cala");
        pk_forget();
        return;
    }
    qsort(pk.e, n, sizeof *pk.e, pk_cmp);
    pk.nr = 1;
    pk.r[0].end = hdr;
    int open = 1;
    for (int i = 0; i < n; i++) {
        PkEntry* e = &pk.e[i];
        if (e->run < 0) {
            open = 0;
            continue;
        }
        if (!open) {
            pk.r[pk.nr].off = pk.r[pk.nr].end = e->off;
            pk.nr++;
            open = 1;
        }
        PkRun* r = &pk.r[pk.nr - 1];
        if (e->off + e->len > r->end)
            r->end = e->off + e->len;
        e->run = pk.nr - 1;
    }
    for (int i = 0; i < pk.nr; i++)
        if (!pk_map(h, &pk.r[i])) {
            DWORD er = GetLastError();
            while (--i >= 0)
                pk_unmap(&pk.r[i]);
            logf("PACZKA: widok nieudany (%lu), zostaje cala", er);
            pk_forget();
            return;
        }
    *(BYTE**)(o + 8) = pk.r[0].view;
    *(BYTE**)(o + 0xC) = pk.r[0].view + 0x20;
    UnmapViewOfFile(base);
    pk.on = 1;
    logf(
        "PACZKA: tekstur na zadanie %d (%.0f MB), reszta na stale w %d widokach, wolna przestrzen adresowa %u -> %u MB",
        big, mb, pk.nr, before, pk_free_mb());
}

static int __fastcall h_PkOpen(BYTE* o, void* e, const char* name, const char* dir, int write) {
    int ok = o_PkOpen(o, e, name, dir, write);
    if (ok && pk.allow && (DWORD)(ULONG_PTR)o == PK_OBJ && !write && !*(BYTE*)0x54C374) {
        EnterCriticalSection(&pk_cs);
        if (!pk.on)
            pk_split(o);
        LeaveCriticalSection(&pk_cs);
    }
    return ok;
}

static void __fastcall h_PkClose(BYTE* o, void* e) {  // the original unmaps +8, which is the first view
    if ((DWORD)(ULONG_PTR)o == PK_OBJ && pk.on) {
        EnterCriticalSection(&pk_cs);
        pk_drop();
        for (int i = 1; i < pk.nr; i++)
            pk_unmap(&pk.r[i]);
        logf("PACZKA: zamknieta, otwarto tekstur %d, srednio %.3f ms, najdluzej %.3f ms, nieudanych %d", pk.opens,
            pk.opens ? pk.ms / pk.opens : 0, pk.worst, pk.fails);
        pk_forget();
        LeaveCriticalSection(&pk_cs);
    }
    o_PkClose(o, e);
}

static BYTE* pk_texture(HANDLE h, const PkEntry* e) {
    for (int i = 0; i < PK_RING; i++)
        if (pk.who[i] == e)
            return pk.ring[i].data;
    double t = pk_ms();
    int s = pk.slot;
    pk.slot = (s + 1) % PK_RING;
    PkRun* r = &pk.ring[s];
    pk_unmap(r);
    pk.who[s] = NULL;
    r->off = e->off;
    r->end = e->off + e->len;
    if (!pk_map(h, r)) {
        pk_drop();
        if (!pk_map(h, r)) {
            if (pk.fails++ < 20)
                logf("PACZKA: tekstura %lu B nieudana (%lu), wolne %u MB", e->len, GetLastError(), pk_free_mb());
            return NULL;
        }
    }
    pk.who[s] = e;
    pk.opens++;
    t = pk_ms() - t;
    pk.ms += t;
    if (t > pk.worst)
        pk.worst = t;
    return r->data;
}

// Which game code asks for textures: the finder is reached through 0x44A670 (8 bytes of locals), usually called from 0x436570 (no locals, two arguments).
static void pk_caller(const DWORD* ret, const char* name) {
    static DWORD seen[16];
    static int n;
    DWORD at = ret[0];
    if (at == 0x44A691) {
        at = ret[6];
        if (at == 0x436584)
            at = ret[9];
    }
    for (int i = 0; i < n; i++)
        if (seen[i] == at)
            return;
    if (n < 16) {
        seen[n++] = at;
        logf("PACZKA: teksture na zadanie bierze %08lX (%.60s)", at, name);
    }
}

static const PkEntry* pk_entry(DWORD off, DWORD len) {  // an empty file shares its offset with the next one
    PkEntry k;
    k.off = off;
    const PkEntry *e = (const PkEntry*)bsearch(&k, pk.e, pk.n, sizeof k, pk_cmp), *end = pk.e + pk.n;
    if (!e)
        return NULL;
    while (e > pk.e && e[-1].off == off)
        e--;
    for (; e < end && e->off == off; e++)
        if (e->len == len)
            return e;
    return NULL;
}

static int pk_copy(BYTE* o, const BYTE* p) {
    BYTE** c = *(BYTE***)(o + 0x78);
    for (int i = 0; i < pk.n; i++)
        if (c[i] == p)
            return 1;
    return 0;
}

// The original returns base + offset, or a heap copy; only the first kind is translated.
static int __fastcall h_PkFind(BYTE* o, void* edx, const char* name, BYTE** p, DWORD* size) {
    if (tx_file(name, p, size))
        return 1;
    int ok = o_PkFind(o, edx, name, p, size);
    if (!ok || !pk.on || (DWORD)(ULONG_PTR)o != PK_OBJ)
        return ok;
    EnterCriticalSection(&pk_cs);
    if (!pk_copy(o, *p)) {
        const PkEntry* e = pk_entry((DWORD)(ULONG_PTR)*p - *(DWORD*)(o + 8), *size);
        if (!e) {
            if (pk.fails++ < 20)
                logf("PACZKA: nieznany wpis %.60s (%lu B)", name, *size);
            *p = NULL;
        } else if (e->run < 0) {
            pk_caller((const DWORD*)_AddressOfReturnAddress(), name);
            *p = pk_texture(*(HANDLE*)(o + 4), e);
        } else
            *p = pk.r[e->run].data + (e->off - pk.r[e->run].off);
        if (!*p) {
            *size = 0;
            ok = 0;
        }
    }
    LeaveCriticalSection(&pk_cs);
    return ok;
}

static void pk_install(void) {
    static const BYTE so[] = {0x53, 0x8B, 0xD9, 0x55, 0x33, 0xED}, sf[] = {0x81, 0xEC, 0x80, 0x00, 0x00, 0x00},
                      sc[] = {0x53, 0x56, 0x8B, 0xF1, 0x33, 0xDB};
    char f[MAX_PATH];
    InitializeCriticalSection(&pk_cs);
    _snprintf(f, MAX_PATH, "%smod\\cala_paczka", g_dir);
    if (GetFileAttributesA(f) != INVALID_FILE_ATTRIBUTES) {
        logf("PACZKA: plik cala_paczka, mapowana cala");
        return;
    }
    if (IsBadReadPtr((void*)0x44A320, 6) || memcmp((void*)0x44A320, so, 6) || memcmp((void*)0x44A580, sf, 6) ||
        memcmp((void*)0x44A500, sc, 6)) {
        logf("PACZKA: inna wersja exe, mapowana cala");
        return;
    }
    o_PkFind = (PkFind_t)inline_hook(0x44A580, sf, 6, (void*)h_PkFind, "paczka-szukanie");
    o_PkClose = (PkClose_t)inline_hook(0x44A500, sc, 6, (void*)h_PkClose, "paczka-zamkniecie");
    o_PkOpen = (PkOpen_t)inline_hook(0x44A320, so, 6, (void*)h_PkOpen, "paczka-otwarcie");
    pk.allow = o_PkFind && o_PkClose && o_PkOpen;
}
