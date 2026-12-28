// Steam changes the game files when the player picks another language, and every build of gorky17.exe has its own addresses. In a different
// version nothing is hooked, the player gets a message and the game ends: without the patch it cannot load the models of the mod.
#pragma once

static void vg_message(const wchar_t* polish, const wchar_t* english, UINT icon) {
    MessageBoxW(NULL, PRIMARYLANGID(GetUserDefaultUILanguage()) == LANG_POLISH ? polish : english, L"Gorky 17 HD",
        MB_OK | icon | MB_TOPMOST | MB_SETFOREGROUND);
}

static void __cdecl vg_stop(void) {
    vg_message(L"Gorky 17 HD jest zainstalowany dla innej wersji j\x0119zykowej gry.\n\n"
               L"Uruchom jeszcze raz Gorky17_HD_Setup.exe.",
        L"Gorky 17 HD is installed for a different language version of the game.\n\n"
        L"Run Gorky17_HD_Setup.exe again.",
        MB_ICONINFORMATION);
    ExitProcess(1);
}

// The Polish and the Russian version have the same exe, only the archives tell them apart.
static DWORD vg_pack(void) {
    char p[MAX_PATH];
    WIN32_FILE_ATTRIBUTE_DATA a;
    _snprintf(p, MAX_PATH, "%sdat\\common\\other.dat", g_dir);
    return GetFileAttributesExA(p, GetFileExInfoStandard, &a) ? a.nFileSizeLow : 0;
}

static int vg_same_game(HMODULE exe) {
    const IMAGE_NT_HEADERS* h = (const IMAGE_NT_HEADERS*)((BYTE*)exe + ((IMAGE_DOS_HEADER*)exe)->e_lfanew);
    DWORD stamp = h->FileHeader.TimeDateStamp, pack = vg_pack();
    if (stamp == GV_STAMP && pack == GV_PACK) {
        logf("WERSJA: %s", GV_NAME);
        return 1;
    }
    logf("WERSJA: gra %08lX %lu, latka dla %s %08X %d, gra zatrzymana", stamp, pack, GV_NAME, GV_STAMP, GV_PACK);
    BYTE* p = (BYTE*)exe + h->OptionalHeader.AddressOfEntryPoint;
    DWORD old;
    if (VirtualProtect(p, 5, PAGE_EXECUTE_READWRITE, &old)) {
        p[0] = 0xE9;
        *(DWORD*)(p + 1) = (DWORD)((BYTE*)vg_stop - p - 5);
        VirtualProtect(p, 5, old, &old);
        FlushInstructionCache(GetCurrentProcess(), p, 5);
    }
    return 0;
}
