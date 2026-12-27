// Loading a save closes the picture pack of the location (0x54C4D0) and maps it again, but 0x430200 keeps the old background when the location has
// the same name. Its tile table and pixels point into the pack, so they are only right if the new view lands at the old address.
#pragma once

typedef int(__fastcall* BgLoad_t)(BYTE*, void*, const char*, int);
static BgLoad_t o_BgLoad;

static int __fastcall h_BgLoad(BYTE* o, void* edx, const char* name, int loose) {
    static const BYTE* seen;
    const BYTE* view = *(const BYTE**)(0x54C4D0 + 8);
    char* loaded = (char*)o + 0x80;
    if (view != seen && *loaded && !strcmp(loaded, name)) {
        logf("TLO: %s wczytane ponownie, plik mapy lezy teraz pod %p zamiast %p", name, view, seen);
        *loaded = 0;
    }
    seen = view;
    int r = o_BgLoad(o, edx, name, loose);
    if (strcmp(g_level, loaded)) {
        lstrcpynA(g_level, loaded, sizeof g_level);
        logf("TLO: na ekranie %s, plansza gry %s", g_level, (const char*)0x59270C);
    }
    return r;
}

static void background_fix(void) {
    static const BYTE x[6] = {0x81, 0xEC, 0xF4, 0x03, 0x00, 0x00};
    o_BgLoad = (BgLoad_t)inline_hook(0x430200, x, 6, (void*)h_BgLoad, "tlo-mapy");
}
