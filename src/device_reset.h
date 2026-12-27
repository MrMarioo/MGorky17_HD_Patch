// Recovery after the card was reset or its driver restarted. The game is told to set its display up again, as after a change of the video mode:
// it releases every surface and loads its textures anew, and d6_start takes a new device in between.
#pragma once

// Modules switch themselves off for good after an error. The errors of the frame in which the card went away must not count.
static struct {
    int gd, rh, rt, lk[4], n;
} dr;

static void dr_good(void) {
    dr.gd = gd.dead;
    dr.rh = rh.dead;
    dr.rt = g_rt_dead;
    for (int i = 0; i < 4; i++)
        dr.lk[i] = lk[i].off;
}

static void dr_modules(void) {
    rp_koniec();
    if (rt.dev)
        rt_free();
    hb_free();
    tx_drop();
    gd_free();
    while (gd.n)
        gd_drop(gd.n - 1);
    gd.dead = dr.gd;
    rh.dead = dr.rh;
    g_rt_dead = dr.rt;
    for (int i = 0; i < 4; i++)
        lk[i].off = dr.lk[i];
    g_rt_again = 1;
}

static void d6_lose(HRESULT why) {
    if (d6.lost)
        return;
    d6.lost = 1;
    logf("WLASNY: karta utracona (0x%08lX), odtwarzanie nr %d", why, ++dr.n);
    if (!*(BYTE*)0x53CFE1)
        GetWindowRect(*(HWND*)0x535790, (RECT*)0x535830);
    mv_again(*(BYTE*)0x53CFE1);
}
