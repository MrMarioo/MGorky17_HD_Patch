#include <windows.h>
#include <tlhelp32.h>
#include <stdio.h>
static HANDLE P;
static FILE* o;

static int rd(DWORD a, void* b, DWORD n) {
    SIZE_T k = 0;
    return ReadProcessMemory(P, (void*)(ULONG_PTR)a, b, n, &k) && k == n;
}

static void fl(const char* nm, DWORD a, int n) {
    float f[64];
    if (!rd(a, f, n * 4)) {
        fprintf(o, "%s %08lX BLAD\n", nm, a);
        return;
    }
    fprintf(o, "%s %08lX:", nm, a);
    for (int i = 0; i < n; i++)
        fprintf(o, " %.6g", f[i]);
    fprintf(o, "\n");
}

static void in(const char* nm, DWORD a, int n) {
    int f[64];
    if (!rd(a, f, n * 4)) {
        fprintf(o, "%s %08lX BLAD\n", nm, a);
        return;
    }
    fprintf(o, "%s %08lX:", nm, a);
    for (int i = 0; i < n; i++)
        fprintf(o, " %d", f[i]);
    fprintf(o, "\n");
}

int main(int ac, char** av) {
    o = ac > 1 ? fopen(av[1], "w") : stdout;
    if (!o)
        return 3;
    PROCESSENTRY32 e = {sizeof e};
    HANDLE s = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    DWORD pid = 0;
    if (Process32First(s, &e))
        do
            if (!_stricmp(e.szExeFile, "gorky17.exe"))
                pid = e.th32ProcessID;
        while (Process32Next(s, &e));
    CloseHandle(s);
    if (!pid) {
        fprintf(o, "gra nie dziala\n");
        return 1;
    }
    P = OpenProcess(PROCESS_VM_READ | PROCESS_QUERY_INFORMATION, FALSE, pid);
    if (!P) {
        fprintf(o, "OpenProcess blad %lu\n", GetLastError());
        return 2;
    }
    BYTE persp = 0;
    rd(0x5A5A90, &persp, 1);
    fprintf(o, "perspektywa 5A5A90: %d\n", persp);
    fl("kamera 5A5A64..98", 0x5A5A64, 14);
    fl("macierz 620A18..4C", 0x620A18, 14);
    fl("6209B0..E8", 0x6209B0, 15);
    fl("6209F0 (9)", 0x6209F0, 9);
    in("przewiniecie 54C068", 0x54C068, 2);
    in("54C078", 0x54C078, 2);
    in("ekran 51CBA8", 0x51CBA8, 2);
    fl("51CBB0", 0x51CBB0, 2);
    fl("51EC60..6C", 0x51EC60, 4);
    fl("ambient 602164", 0x602164, 3);
    fl("kierunkowe 60217C", 0x60217C, 3);
    fl("cien 6039F0", 0x6039F0, 3);
    fl("sila cienia 526D78", 0x526D78, 1);
    int n = 0;
    rd(0x61EA00, &n, 4);
    fprintf(o, "omni %d\n", n);
    for (int i = 0; i < n && i < 16; i++) {
        char t[32];
        sprintf(t, "omni%d", i);
        fl(t, 0x612A00 + i * 0x30, 12);
    }
    int m = 0;
    rd(0x631DA0, &m, 4);
    fprintf(o, "ruchome %d\n", m);
    WORD lut[16];
    if (rd(0x571674, lut, 32)) {
        fprintf(o, "lut 571674:");
        for (int i = 0; i < 16; i++)
            fprintf(o, " %u", lut[i]);
        fprintf(o, "\n");
    }
    return 0;
}
