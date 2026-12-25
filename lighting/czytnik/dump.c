#include <windows.h>
#include <tlhelp32.h>
#include <stdio.h>
#include <stdlib.h>

int main(int ac, char** av) {
    PROCESSENTRY32 e = {sizeof e};
    HANDLE s = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    DWORD pid = 0;
    if (Process32First(s, &e))
        do
            if (!_stricmp(e.szExeFile, "gorky17.exe"))
                pid = e.th32ProcessID;
        while (Process32Next(s, &e));
    if (!pid)
        return 1;
    HANDLE P = OpenProcess(PROCESS_VM_READ, 0, pid);
    DWORD a = strtoul(av[1], 0, 16), n = strtoul(av[2], 0, 16);
    BYTE* b = malloc(n);
    SIZE_T k;
    if (!ReadProcessMemory(P, (void*)(ULONG_PTR)a, b, n, &k))
        return 2;
    FILE* f = fopen(av[3], "wb");
    fwrite(b, 1, k, f);
    fclose(f);
    return 0;
}
