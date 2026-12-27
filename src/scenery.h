// Animated scenery (.ba and .aba objects: doors, levers, fans) is painted by the game over the background after 0x430720, so the light would miss it.
// It is painted here as well, before the background is copied for the light; the game then paints the same pixels again.
static void scenery_draw(void) {
    if (hb.on)
        return;
    for (BYTE* o = *(BYTE**)0x5A5BC8; o; o = *(BYTE**)(o + 0x2C0)) {
        DWORD* vt = *(DWORD**)o;
        if (*(int*)(o + 0x5C) && vt[0x40 / 4] == 0x4B3EA0)
            ((void(__fastcall*)(void*, void*))0x4B3EA0)(o, 0);
    }
}
