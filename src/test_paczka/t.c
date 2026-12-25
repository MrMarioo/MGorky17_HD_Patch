// Runs the game's own pack code (from the installed exe) on the installed pack: first mapped whole, then with pack.h, and compares every file.
// Usage: t.exe [pack]. Environment: BRAK=n fails the n-th view, to test the way back; DLL=file uses the finished patch instead of pack.h; WYSOKO=1 occupies the low 2 GB.
#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdarg.h>
static char g_dir[MAX_PATH] = ".\\";
static int brak, widok;

static void logf(const char* f, ...) {
    va_list a;
    va_start(a, f);
    printf("   ");
    vprintf(f, a);
    va_end(a);
    printf("\n");
}

static void* inline_hook(DWORD at, const BYTE* expect, int n, void* fn, const char* name) {
    BYTE* p = (BYTE*)at;
    if (memcmp(p, expect, n)) {
        printf("inne bajty %s\n", name);
        return NULL;
    }
    BYTE* tr = (BYTE*)VirtualAlloc(NULL, 32, MEM_COMMIT | MEM_RESERVE, PAGE_EXECUTE_READWRITE);
    memcpy(tr, p, n);
    tr[n] = 0xE9;
    *(DWORD*)(tr + n + 1) = (DWORD)(p + n) - (DWORD)(tr + n + 5);
    p[0] = 0xE9;
    *(DWORD*)(p + 1) = (DWORD)fn - (DWORD)(p + 5);
    for (int i = 5; i < n; i++)
        p[i] = 0x90;
    return tr;
}

static LPVOID WINAPI t_view(HANDLE h, DWORD a, DWORD hi, DWORD lo, SIZE_T n) {
    if (brak && ++widok == brak) {
        SetLastError(8);
        return NULL;
    }
    return MapViewOfFile(h, a, hi, lo, n);
}

#define MapViewOfFile t_view
#include "../pack.h"
#undef MapViewOfFile
#define EXE "D:\\Steam\\steamapps\\common\\Gorky 17\\gorky17.exe"

static void* __cdecl t_alloc(unsigned n) {
    return malloc(n + 16);
}

static void __cdecl t_free(void* p) {
    free(p);
}

static void __cdecl t_err(const char* f, ...) {
    printf("   blad gry: %s\n", f);
}

static void jump(DWORD at, void* fn) {
    *(BYTE*)at = 0xE9;
    *(DWORD*)(at + 1) = (DWORD)fn - (at + 5);
}

static int load(void) {
    FILE* f = fopen(EXE, "rb");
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
    for (int i = 0; i < nt->FileHeader.NumberOfSections; i++)
        if (s[i].VirtualAddress + s[i].SizeOfRawData <= 0x240000)
            memcpy((BYTE*)0x400000 + s[i].VirtualAddress, b + s[i].PointerToRawData, s[i].SizeOfRawData);
    for (IMAGE_IMPORT_DESCRIPTOR* d = (void*)(0x400000 + nt->OptionalHeader.DataDirectory[1].VirtualAddress); d->Name;
         d++) {
        const char* dll = (char*)0x400000 + d->Name;
        if (_stricmp(dll, "KERNEL32.dll"))
            continue;
        HMODULE m = GetModuleHandleA(dll);
        DWORD *q = (DWORD*)(0x400000 + (d->OriginalFirstThunk ? d->OriginalFirstThunk : d->FirstThunk)),
              *t = (DWORD*)(0x400000 + d->FirstThunk);
        for (; *q; q++, t++)
            if (!(*q >> 31))
                *t = (DWORD)GetProcAddress(m, (char*)0x400002 + *q);
    }
    free(b);
    jump(0x402930, t_alloc);
    jump(0x4028A0, t_free);
    jump(0x401F00, t_err);
    return 1;
}

static unsigned hash(const BYTE* p, DWORD n) {
    unsigned h = 2166136261u;
    for (; n >= 4; n -= 4, p += 4)
        h = (h ^ *(DWORD*)p) * 16777619u;
    while (n--)
        h = (h ^ *p++) * 16777619u;
    return h;
}

#define OPEN ((PkOpen_t)0x44A320)
#define FIND ((PkFind_t)0x44A580)
#define CLOSE ((PkClose_t)0x44A500)

typedef struct {
    char name[112];
    DWORD len, h;
    int none;
} Ref;

static Ref* ref;
static int nref;

static int pass(const char* what, int save, int seed) {
    BYTE* o = (BYTE*)PK_OBJ;
    int bad = 0;
    srand(seed);
    int* ord = malloc(nref * 4);
    for (int i = 0; i < nref; i++)
        ord[i] = i;
    if (seed)
        for (int i = nref - 1; i > 0; i--) {
            int j = (rand() * 32768 + rand()) % (i + 1), t = ord[i];
            ord[i] = ord[j];
            ord[j] = t;
        }
    double t0 = pk_ms();
    for (int k = 0; k < nref; k++) {
        Ref* r = &ref[ord[k]];
        char nm[112];
        strcpy(nm, r->name);
        if (k & 1)
            _strupr(nm);
        BYTE* p = NULL;
        DWORD n = 0;
        int got = FIND(o, 0, nm, &p, &n) && p;
        if (save)
            r->none = !got;
        if (!got) {
            if (!r->none) {
                bad++;
                if (bad < 5)
                    printf("   brak \"%s\"\n", nm);
            }
            continue;
        }
        unsigned h = hash(p, n);
        if (save) {
            r->len = n;
            r->h = h;
        } else if (r->len != n || r->h != h) {
            bad++;
            if (bad < 5)
                printf("   inne dane %s\n", nm);
        }
    }
    printf("%s: plikow %d, zlych %d, %.0f ms, wolna przestrzen adresowa %u MB\n", what, nref, bad, pk_ms() - t0,
        pk_free_mb());
    free(ord);
    return bad;
}

static int reader(void) {  // the same calls as at 0x4091FE: open by name, read, close
    int bad = 0, n3 = 0;
    BYTE* buf = malloc(8 << 20);
    double t0 = pk_ms();
    for (int i = 0; i < nref; i++) {
        Ref* r = &ref[i];
        size_t l = strlen(r->name);
        if (l < 4 || _stricmp(r->name + l - 4, ".3df") || r->len > (8u << 20))
            continue;
        BYTE ob[0x100] = {0};
        ((void(__fastcall*)(void*, void*))0x4032A0)(ob, 0);
        ((void(__cdecl*)(void*, const char*))0x436570)(ob, r->name);
        if (*(int*)(ob + 0x20)) {
            bad++;
            continue;
        }
        DWORD a = r->len / 3 & ~3u;
        ((int(__fastcall*)(void*, void*, void*, int))0x4035F0)(ob, 0, buf, a);
        ((int(__fastcall*)(void*, void*, void*, int))0x4035F0)(ob, 0, buf + a, r->len - a);
        ((void(__fastcall*)(void*, void*))0x4035A0)(ob, 0);
        n3++;
        if (hash(buf, r->len) != r->h)
            bad++;
    }
    printf("czytnik gry: tekstur %d, zlych %d, srednio %.2f ms na teksture\n", n3, bad, (pk_ms() - t0) / max(n3, 1));
    free(buf);
    return bad;
}

// Fills the low 2 GB, so that every view and heap block of the test lies above it (needs the large address flag in t.exe).
static void high(void) {
    for (SIZE_T z = 64u << 20; z >= 65536; z >>= 1)
        for (;;) {
            MEMORY_BASIC_INFORMATION b;
            BYTE* p = (BYTE*)0x10000;
            int got = 0;
            while ((DWORD)p < 0x7FF00000u && VirtualQuery(p, &b, sizeof b)) {
                if (b.State == MEM_FREE && b.RegionSize >= z && (DWORD)b.BaseAddress + z <= 0x7FFE0000u &&
                    VirtualAlloc((void*)(((DWORD)b.BaseAddress + 0xFFFF) & ~0xFFFFu), z, MEM_RESERVE, PAGE_NOACCESS)) {
                    got = 1;
                    break;
                }
                p = (BYTE*)b.BaseAddress + b.RegionSize;
            }
            if (!got)
                break;
        }
}

int main(int c, char** a) {
    if (!getenv("DZIECKO")) {
        SetEnvironmentVariableA("DZIECKO", "1");
        for (int i = 0; i < 50; i++) {
            STARTUPINFOA s = {sizeof s};
            PROCESS_INFORMATION p;
            DWORD k = 8;
            if (!CreateProcessA(NULL, GetCommandLineA(), NULL, NULL, TRUE, CREATE_SUSPENDED, NULL, NULL, &s, &p))
                return 7;
            if (VirtualAllocEx(
                    p.hProcess, (void*)0x400000, 0x240000, MEM_RESERVE | MEM_COMMIT, PAGE_EXECUTE_READWRITE)) {
                ResumeThread(p.hThread);
                WaitForSingleObject(p.hProcess, 60000);
                GetExitCodeProcess(p.hProcess, &k);
                return k;
            }
            TerminateProcess(p.hProcess, 0);
        }
        return 8;
    }
    setvbuf(stdout, NULL, _IONBF, 0);
    if (!load())
        return 2;
    if (getenv("WYSOKO"))
        high();
    const char* pack = c > 1 ? a[1] : "D:\\Steam\\steamapps\\common\\Gorky 17\\mod\\dat\\common\\other.dat";
    BYTE* o = (BYTE*)PK_OBJ;
    int bad = 0;
    unsigned f0 = pk_free_mb();
    printf("start: wolna przestrzen adresowa %u MB\n", f0);
    if (!OPEN(o, 0, pack, "dat\\Common\\Other", 0))
        return 3;
    nref = *(int*)(o + 0x10);
    ref = calloc(nref, sizeof *ref);
    for (int i = 0; i < nref; i++)
        strncpy(ref[i].name, (char*)*(BYTE**)(o + 0xC) + i * 128 + 16, 111);
    int kop = 0;
    for (int i = 0; i < nref; i++)
        kop += (*(BYTE***)(o + 0x78))[i] != NULL;
    printf("kopii na stercie %d, paczka pod adresem %08lX\n", kop, *(DWORD*)(o + 8));
    bad += pass("cala paczka", 1, 0);
    CLOSE(o, 0);
    unsigned f1 = pk_free_mb();
    if (getenv("DLL")) {
        if (!LoadLibraryA(getenv("DLL"))) {
            printf("nie wczytano lataki %lu\n", GetLastError());
            return 4;
        }
    } else {
        pk_install();
        if (!pk.allow)
            return 4;
    }
    brak = getenv("BRAK") ? atoi(getenv("BRAK")) : 0;
    for (int i = 0; i < 3; i++) {
        if (!OPEN(o, 0, pack, "dat\\Common\\Other", 0))
            return 5;
        bad += pass(getenv("DLL") ? "gotowy plik DLL" : pk.on ? "z latka" : "z latka, ale cala", 0, i);
        bad += reader();
        BYTE* p;
        DWORD n;
        if (FIND(o, 0, "gfx_3d\\textures\\nie_ma.3df", &p, &n) || p || n) {
            printf("brakujacy plik znaleziony\n");
            bad++;
        }
        if (i == 1) {
            if (!OPEN(o, 0, pack, "dat\\Common\\Other", 0))
                return 6;
            bad += pass("ponowne otwarcie", 0, 9);
        }
        CLOSE(o, 0);
    }
    printf("po zamknieciu: %u MB (bylo %u)\nRAZEM bledow %d\n", pk_free_mb(), f1, bad);
    return bad ? 1 : 0;
}
