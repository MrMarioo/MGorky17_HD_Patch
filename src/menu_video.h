// Options > "wideo": window mode and render resolution. Built from the game's own menu classes, its close code does not know the menu.
#pragma once
#pragma comment(lib, "advapi32")
#define MV_STYLE 0xC70000
#define MV_FILE "%smod\\wideo.ini"

typedef struct {
    void** vt;
    BYTE shown, pad[3];
    char* text;
    int at, count;
    BYTE alloc, pad2[3];
    char **first, **last, **end;
    void(__cdecl* changed)(int);
} MvSwitch;

typedef struct {
    void** vt;
    BYTE shown, pad[3];
    char* text;
    void* menu;
} MvLink;

typedef struct {
    char title[20];
    int top, count, selected, y;
    BYTE alloc, pad[3];
    void **first, **last, **end;
    void* parent;
    int rows;
} MvMenu;

static void*(__cdecl* const mv_new)(size_t) = (void*(__cdecl*)(size_t))0x402930;
static void(__cdecl* const mv_delete)(void*) = (void(__cdecl*)(void*))0x4028A0;
static char*(__cdecl* const mv_game_text)(int) = (char*(__cdecl*)(int))0x45B950;
static void(__fastcall* const mv_init)(MvMenu*, void*, void*) = (void(__fastcall*)(MvMenu*, void*, void*))0x412BD0;
static void(__fastcall* const mv_clear)(MvMenu*) = (void(__fastcall*)(MvMenu*))0x412C30;
static void(__fastcall* const mv_title)(
    MvMenu*, void*, const char*) = (void(__fastcall*)(MvMenu*, void*, const char*))0x412CD0;
static void(__fastcall* const mv_add)(MvMenu*, void*, void*) = (void(__fastcall*)(MvMenu*, void*, void*))0x412D10;
static void(__fastcall* const mv_text)(
    void*, void*, const char*) = (void(__fastcall*)(void*, void*, const char*))0x414690;
static void(__cdecl* o_MenuOpen)(void);
static MvMenu* mv_menu;

// The game keeps only window or full screen and the window rectangle in the registry.
static void mv_load(void) {
    char p[MAX_PATH];
    _snprintf(p, MAX_PATH, MV_FILE, g_dir);
    int s = GetPrivateProfileIntA("wideo", "skala", 3, p);
    d6.scale = d6.want = s < 1 || s > D6_SMAX ? 3 : s;
    d6.border = GetPrivateProfileIntA("wideo", "bez_ramek", 0, p) == 1;
}

static void mv_save(void) {
    char p[MAX_PATH], s[8];
    _snprintf(p, MAX_PATH, MV_FILE, g_dir);
    _snprintf(s, sizeof s, "%d", d6.want);
    if (!WritePrivateProfileStringA("wideo", "skala", s, p) ||
        !WritePrivateProfileStringA("wideo", "bez_ramek", d6.border ? "1" : "0", p))
        logf("WIDEO: nie zapisano %s, blad %lu", p, GetLastError());
}

// Window for the chosen resolution, or the largest 4:3 one that fits on the monitor, around the middle of the old one.
static void mv_window_size(RECT* r) {
    RECT f = {0, 0, D6_W, D6_H};
    MONITORINFO m;
    AdjustWindowRect(&f, MV_STYLE, FALSE);
    int fw = f.right - f.left - D6_W, fh = f.bottom - f.top - D6_H;
    m.cbSize = sizeof m;
    if (!GetMonitorInfoA(MonitorFromRect(r, MONITOR_DEFAULTTOPRIMARY), &m))
        return;
    const RECT* a = &m.rcWork;
    int w = min(d6.want * D6_W, a->right - a->left - fw);
    w = min(w, (a->bottom - a->top - fh) * D6_W / D6_H);
    int h = w * D6_H / D6_W + fh, x = (r->left + r->right - (w += fw)) / 2, y = (r->top + r->bottom - h) / 2;
    r->left = max(a->left, min(x, a->right - w));
    r->top = max(a->top, min(y, a->bottom - h));
    r->right = r->left + w;
    r->bottom = r->top + h;
}

// The rectangle the game starts with is for a 640x480 picture in a corner of the screen.
static int mv_window_unset(const RECT* r) {
    RECT f = {0, 0, D6_W, D6_H};
    AdjustWindowRect(&f, MV_STYLE, FALSE);
    return r->right - r->left <= f.right - f.left && d6.want > 1;
}

// Same steps as the game's developer key (0x406018): the main loop switches when 0x53CFE4 differs from the driver entry.
static void mv_again(int full) {
    *(DWORD*)0x53CFE4 = 0;
    *(BYTE*)0x535840 = (BYTE)full;
}

static int mv_mode(void) {
    return !*(BYTE*)0x53CFE1 ? 0 : d6.border ? 1 : 2;
}

static void __cdecl mv_mode_changed(int mode) {
    static const char* const name[] = {"okno", "okno bez ramek", "pelny ekran"};
    RECT* saved = (RECT*)0x535830;
    int was = mv_mode();
    if (mode == was)
        return;
    if (!was)
        GetWindowRect(*(HWND*)0x535790, saved);
    else if (!mode && mv_window_unset(saved))
        mv_window_size(saved);
    d6.border = mode == 1;
    mv_save();
    mv_again(mode != 0);
    logf("WIDEO: %s", name[mode]);
}

static void __cdecl mv_size_changed(int at) {
    RECT* saved = (RECT*)0x535830;
    int full = *(BYTE*)0x53CFE1 != 0;
    if (d6.want == at + 1)
        return;
    d6.want = at + 1;
    if (!full)
        GetWindowRect(*(HWND*)0x535790, saved);
    mv_window_size(saved);
    mv_save();
    mv_again(full);
    logf("WIDEO: rozdzielczosc %dx%d", D6_W * d6.want, D6_H * d6.want);
}

static char* mv_option(const char* s) {
    char* p = (char*)mv_new(strlen(s) + 2);
    p[0] = ' ';
    strcpy(p + 1, s);
    return p;
}

static MvLink* mv_link(const char* text, void* menu) {
    MvLink* l = (MvLink*)mv_new(sizeof *l);
    memset(l, 0, sizeof *l);
    l->vt = (void**)0x508494;
    l->shown = 1;
    l->menu = menu;
    mv_text(l, NULL, text);
    return l;
}

static MvSwitch* mv_switch(const char* text, const char* const* options, int n, int at, void(__cdecl* changed)(int)) {
    MvSwitch* s = (MvSwitch*)mv_new(sizeof *s);
    memset(s, 0, sizeof *s);
    s->vt = (void**)0x508404;
    s->shown = 1;
    mv_text(s, NULL, text);
    s->first = (char**)mv_new(n * sizeof *s->first);
    for (int i = 0; i < n; i++)
        s->first[i] = mv_option(options[i]);
    s->last = s->end = s->first + n;
    s->count = n;
    s->at = at;
    s->changed = changed;
    return s;
}

static void __cdecl h_MenuOpen(void) {
    static const char* const modes[] = {GV_T_WINDOW, GV_T_BORDERLESS, GV_T_FULL};
    static const char* const sizes[D6_SMAX] = {"640x480", "1280x960", "1920x1440", "2560x1920"};
    if (mv_menu) {
        mv_clear(mv_menu);
        mv_delete(mv_menu);
        mv_menu = NULL;
    }
    o_MenuOpen();
    MvMenu* options = *(MvMenu**)0x56E120;
    if (!d6.on || !options || options->count < 2)
        return;
    mv_menu = (MvMenu*)mv_new(sizeof *mv_menu);
    mv_init(mv_menu, NULL, options);
    mv_title(mv_menu, NULL, GV_T_VIDEO);
    mv_menu->y = 2 * (int)*(int*)0x56DF84;

    mv_add(mv_menu, NULL, mv_switch(GV_T_MODE, modes, 3, mv_mode(), mv_mode_changed));
    mv_add(mv_menu, NULL, mv_switch(GV_T_SIZE, sizes, D6_SMAX, d6.want - 1, mv_size_changed));
    mv_add(mv_menu, NULL, mv_link(mv_game_text(0x132), options));

    mv_add(options, NULL, mv_link(GV_T_VIDEO, mv_menu));
    void* added = options->first[options->count - 1];
    memmove(options->first + 2, options->first + 1, (options->count - 2) * sizeof *options->first);
    options->first[1] = added;
}

// The driver window at every start stores full screen (0x4016AC, last byte = the value) over the mode saved at exit.
// The game opens DirectDraw before that window, so a start that falls back to dgVoodoo stays in full screen.
static void mv_keep_window(void) {
    static int done;
    static const BYTE store[8] = {0xC6, 0x84, 0x24, GV_MODE + 16, 0, 0, 0, 1};
    BYTE mode[GV_MODE], *p = (BYTE*)0x4016AC;
    DWORD n = sizeof mode, old;
    if (done++)
        return;
    if (RegGetValueA(HKEY_CURRENT_USER, (char*)0x51C7C4, "rmode", RRF_RT_REG_BINARY, NULL, mode, &n) ||
        n != sizeof mode || !mode[0] || mode[GV_MODE - 20] || memcmp(p, store, sizeof store))
        return;
    VirtualProtect(p, sizeof store, PAGE_EXECUTE_READWRITE, &old);
    p[7] = 0;
    VirtualProtect(p, sizeof store, old, &old);
    logf("WIDEO: start w oknie");
}

static void menu_video_install(void) {
    static const BYTE open[6] = {0x64, 0xA1, 0, 0, 0, 0};
    o_MenuOpen = (void(__cdecl*)(void))inline_hook(0x413430, open, 6, (void*)h_MenuOpen, "menu-wideo");
}
