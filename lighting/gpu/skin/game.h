// Runs the game's own machine code. gorky17.exe is read from the installed game at run time, no game bytes are stored here.
#pragma once
#include "../../../src/vtx_sites.h"
#define G(a, T) (*(T*)(a))

static void* __cdecl g_alloc(size_t n) {
    return malloc(n + 64);
}

static void __cdecl g_free(void* p) {
    free(p);
}

static void g_jmp(DWORD at, void* to) {
    *(BYTE*)at = 0xE9;
    *(DWORD*)(at + 1) = (DWORD)to - at - 5;
}

// The image range must be reserved before the C runtime starts, so the real work happens in a child process.
static int g_child(int ac, char** av) {
    char c[4096];
    int n = sprintf(c, "\"%s\" --child", av[0]);
    for (int i = 1; i < ac; i++)
        n += _snprintf(c + n, sizeof c - n - 1, " \"%s\"", av[i]);
    STARTUPINFOA si = {sizeof si};
    PROCESS_INFORMATION pi;
    for (int t = 0;; t++) {
        if (!CreateProcessA(NULL, c, NULL, NULL, TRUE, CREATE_SUSPENDED, NULL, NULL, &si, &pi))
            return 8;
        if (VirtualAllocEx(pi.hProcess, (void*)0x400000, 0x240000, MEM_RESERVE | MEM_COMMIT, PAGE_EXECUTE_READWRITE))
            break;
        if (t == 40) {
            for (BYTE* p = (BYTE*)0x400000; p < (BYTE*)0x640000;) {
                MEMORY_BASIC_INFORMATION b;
                if (!VirtualQueryEx(pi.hProcess, p, &b, sizeof b))
                    break;
                if (b.State != MEM_FREE)
                    printf("zajete %p baza %p rozmiar %X typ %lX\n", b.BaseAddress, b.AllocationBase,
                        (unsigned)b.RegionSize, b.Type);
                p = (BYTE*)b.BaseAddress + b.RegionSize;
            }
        }
        TerminateProcess(pi.hProcess, 9);
        WaitForSingleObject(pi.hProcess, 1000);
        if (t == 40)
            return 9;
    }
    ResumeThread(pi.hThread);
    if (WaitForSingleObject(pi.hProcess, 58000) != WAIT_OBJECT_0) {
        printf("za dlugo, przerwane\n");
        TerminateProcess(pi.hProcess, 7);
    }
    DWORD k;
    GetExitCodeProcess(pi.hProcess, &k);
    return k;
}

static int g_load(const char* exe) {
    FILE* f = fopen(exe, "rb");
    if (!f)
        return 0;
    fseek(f, 0, SEEK_END);
    long n = ftell(f);
    BYTE* b = (BYTE*)malloc(n);
    fseek(f, 0, SEEK_SET);
    if (fread(b, 1, n, f) != (size_t)n)
        return 0;
    fclose(f);
    IMAGE_NT_HEADERS32* nt = (IMAGE_NT_HEADERS32*)(b + ((IMAGE_DOS_HEADER*)b)->e_lfanew);
    IMAGE_SECTION_HEADER* s = IMAGE_FIRST_SECTION(nt);
    for (int i = 0; i < nt->FileHeader.NumberOfSections; i++)
        if (s[i].VirtualAddress + s[i].SizeOfRawData <= 0x240000)
            memcpy((BYTE*)0x400000 + s[i].VirtualAddress, b + s[i].PointerToRawData, s[i].SizeOfRawData);
    free(b);
    static const BYTE sig[] = {0x8B, 0x41, 0x7C, 0x83, 0xEC, 0x44};
    if (memcmp((void*)0x4C65B0, sig, sizeof sig))
        return 0;
    g_jmp(0x402930, g_alloc);
    g_jmp(0x4028A0, g_free);
    BYTE* a = (BYTE*)calloc(2, 65536 * 8);
    for (int i = 0; i < (int)(sizeof vtx_sites / sizeof vtx_sites[0]); i++) {
        DWORD o = vtx_sites[i][1];
        G(vtx_sites[i][0], DWORD) = (DWORD)a + (o < 0x5B4B80 ? o - 0x5B2B80 : 65536 * 8 + o - 0x5B4B80);
    }
    static const DWORD ix[] = {0x40E89F, 0x446EC9, 0x44701B, 0x447127, 0x44727D, 0x4478A1, 0x447A62, 0x447F8C, 0x448151,
        0x4486AA, 0x44886E, 0x448D92, 0x448F57};
    BYTE* q = (BYTE*)malloc(262144 * 6);
    for (int i = 0; i < 13; i++)
        G(ix[i], DWORD) = (DWORD)q;
    G(0x54B0D0, void*) = malloc(65536 * 40);
    static DWORD wnd[32];
    wnd[2] = 640;
    wnd[3] = 480;
    G(0x54B048, void*) = wnd;
    return 1;
}

typedef void(__fastcall* GSkin)(void*, void*, const float*);
typedef void(__fastcall* GThis)(void*);
typedef void(__cdecl* GDraw)(void*, int, void*);
typedef void(__cdecl* GLerp)(const float*, const float*, float*, int, float);
#define g_skin ((GSkin)0x4C65B0)
#define g_normals ((GThis)0x4C67F0)
#define g_weld ((GThis)0x4C6A90)
#define g_assemble ((GDraw)0x446E10)
#define g_lerp ((GLerp)0x44FC20)

typedef struct {
    BYTE o[0x88];
    char name[64];
    int nf0;
} GMesh;

static DWORD r32(const BYTE* p) {
    return *(const DWORD*)p;
}

static GMesh g_mesh(const BYTE* c4, const BYTE* c5, const BYTE* c6, const BYTE* c7, float wmul) {
    GMesh m;
    memset(&m, 0, sizeof m);
    BYTE* o = m.o;
    int nv = r32(c4 + 8), nf = r32(c6 + 8), ni = r32(c7 + 8);
    c4 += 12;
    c5 += 12;
    c6 += 12;
    c7 += 12;
    m.nf0 = nf;
    G(o + 0x20, int) = nv;
    G(o + 0x24, int) = nf;
    G(o + 0x6C, int) = -1;
    o[0x70] = 1;
    BYTE *rg = malloc(nv * 8 + 8), *in = malloc(ni * 8 + 8), *vb = calloc((nv + 3) / 4, 0x100),
         *fb = calloc((nf + 3) / 4, 0xC0);
    float* rs = malloc(nv * 12 + 12);
    for (int i = 0; i < ni; i++) {
        G(in + i * 8, DWORD) = r32(c7 + i * 8);
        G(in + i * 8 + 4, float) = (float)((double)G(c7 + i * 8 + 4, float) * G(0x508B64, float));
    }
    for (int i = 0; i < nv; i++) {
        const BYTE* s = c4 + i * 22;
        memcpy(rs + i * 3, s, 12);
        BYTE *b = vb + (i >> 2) * 0x100, *l = b + (i & 3) * 4;
        memcpy(l + 0x10, s, 4);
        memcpy(l + 0x20, s + 4, 4);
        memcpy(l + 0x30, s + 8, 4);
        memcpy(b + 0x70 + (i & 3) * 40, s + 12, 8);
        WORD a = (WORD)r32(c5 + i * 8), e = (WORD)r32(c5 + i * 8 + 4);
        if (wmul != 1 && i % 7 == 0)
            for (int k = a; k < e; k++)
                G(in + k * 8 + 4, float) *= wmul;
        float w0 = 1;
        for (int k = a; k < e; k++)
            w0 = w0 - G(in + k * 8 + 4, float);
        G(rg + i * 8, WORD) = a;
        G(rg + i * 8 + 2, WORD) = e;
        G(rg + i * 8 + 4, float) = w0;
    }
    for (int f = 0; f < nf; f++)
        for (int c = 0; c < 3; c++) {
            int v = G(c6 + f * 6 + c * 2, WORD);
            G(fb + (f >> 2) * 0xC0 + (f & 3) * 32 + 0x48 + c * 4, void*) = vb + (v >> 2) * 0x100 + (v & 3) * 4;
        }
    G(o + 0x28, void*) = rg;
    G(o + 0x2C, void*) = in;
    G(o + 0x30, void*) = rs;
    G(o + 0x34, void*) = vb;
    G(o + 0x38, void*) = NULL;
    G(o + 0x3C, void*) = fb;
    g_weld(o);
    free(vb);
    free(fb);
    return m;
}
