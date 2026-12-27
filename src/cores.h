// mod\procesory.txt: numbers of logical processors the game must not use, e.g. "6 7". For a computer with a faulty core: the display driver
// compiles shaders on all of them and a wrong result there ends the game inside nvgpucomp32.dll.
#pragma once

static void cores_install(void) {
    char f[MAX_PATH];
    _snprintf(f, MAX_PATH, "%smod\\procesory.txt", g_dir);
    FILE* h = fopen(f, "r");
    if (!h)
        return;
    DWORD_PTR now = 0, all = 0, skip = 0;
    unsigned n;
    while (fscanf(h, "%u", &n) == 1)
        if (n < sizeof skip * 8)
            skip |= (DWORD_PTR)1 << n;
    fclose(h);
    GetProcessAffinityMask(GetCurrentProcess(), &now, &all);
    BOOL ok = (now & ~skip) && SetProcessAffinityMask(GetCurrentProcess(), now & ~skip);
    logf("PROCESORY: pominiete %08lX, gra uzywa %08lX, %s", (DWORD)skip, (DWORD)(now & ~skip), ok ? "OK" : "nieudane");
}
