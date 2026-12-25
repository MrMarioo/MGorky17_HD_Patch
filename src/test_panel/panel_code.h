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
