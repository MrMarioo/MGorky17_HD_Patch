#include <windows.h>
#include <tlhelp32.h>
#include <stdio.h>
static HANDLE P;

static int rd(DWORD a, void* b, DWORD n) {
    SIZE_T k = 0;
    return ReadProcessMemory(P, (void*)(ULONG_PTR)a, b, n, &k) && k == n;
}

int main(int ac, char** av) {
    PROCESSENTRY32 e = {sizeof e};
    HANDLE s = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    DWORD pid = 0;
    if (Process32First(s, &e))
        do
            if (!_stricmp(e.szExeFile, "gorky17.exe"))
                pid = e.th32ProcessID;
        while (Process32Next(s, &e));
    CloseHandle(s);
    if (!pid)
        return 1;
    P = OpenProcess(PROCESS_VM_READ | PROCESS_QUERY_INFORMATION, 0, pid);
    MODULEENTRY32 m = {sizeof m};
    s = CreateToolhelp32Snapshot(TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32, pid);
    DWORD base = 0, size = 0;
    if (Module32First(s, &m))
        do
            if (!_stricmp(m.szModule, "winmm.dll") && strstr(m.szExePath, "Gorky")) {
                base = (DWORD)(ULONG_PTR)m.modBaseAddr;
                size = m.modBaseSize;
            }
        while (Module32Next(s, &m));
    CloseHandle(s);
    if (!base) {
        printf("brak winmm.dll gry\n");
        return 2;
    }
    BYTE* img = malloc(size);
    DWORD got = 0;
    for (DWORD o = 0; o < size; o += 4096)
        if (rd(base + o, img + o, 4096))
            got += 4096;
        else
            memset(img + o, 0, 4096);
    int pat[6] = {1, 960, 720, 6, 0, 122};
    DWORD at = 0;
    for (DWORD o = 0; o + 24 <= size; o += 4)
        if (!memcmp(img + o, pat, 24)) {
            at = base + o;
            break;
        }
    if (!at) {
        printf("nie znaleziono rt (przeczytano %lu B)\n", got);
        return 3;
    }
    DWORD q[5];
    rd(at + 2440, q, 20);
    printf("rt %08lX mv %08lX mi %08lX nv %lu ni %lu mesh %lu\n", at, q[0], q[1], q[2], q[3], q[4]);
    int nv = q[2], ni = q[3];
    if (nv <= 0 || ni <= 0) {
        Sleep(3);
        rd(at + 2440, q, 20);
        nv = q[2];
        ni = q[3];
    }
    nv = 200000;
    ni = 600000;
    float* v = malloc(nv * 16);
    DWORD* ix = malloc(ni * 4);
    rd(q[0], v, nv * 16);
    rd(q[1], ix, ni * 4);
    int sc[2];
    rd(0x54C068, sc, 8);
    FILE* f = fopen(av[1], "wb");
    int h[4] = {sc[0], sc[1], nv, ni};
    fwrite(h, 4, 4, f);
    fwrite(v, 16, nv, f);
    fwrite(ix, 4, ni, f);
    fclose(f);
    printf("zapisane, przewiniecie %d,%d\n", sc[0], sc[1]);
    return 0;
}
