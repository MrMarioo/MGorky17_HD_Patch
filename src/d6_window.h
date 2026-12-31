// The game window of ddraw11.h. The game believes the screen is 640x480, so mouse positions are translated on the way in and out.
#pragma once
static BOOL(WINAPI* o_GetCursorPos)(POINT*);
static BOOL(WINAPI* o_SetCursorPos)(int, int);
static BOOL(WINAPI* o_ClipCursor)(const RECT*);
static BOOL(WINAPI* o_ScreenToClient)(HWND, POINT*);
static BOOL(WINAPI* o_ClientToScreen)(HWND, POINT*);
static BOOL(WINAPI* o_PostMessageA)(HWND, UINT, WPARAM, LPARAM);

static int d6_scaled(RECT* q) {
    RECT r;
    if (!d6.on || !d6.wnd || !GetClientRect(d6.wnd, &r) || r.right < 1 || r.bottom < 1)
        return 0;
    *q = d6_frame(r.right, r.bottom);
    return 1;
}

static void d6_to_game(const RECT* q, POINT* p) {
    int x = MulDiv(p->x - q->left, D6_W, q->right - q->left), y = MulDiv(p->y - q->top, D6_H, q->bottom - q->top);
    p->x = max(0, min(x, D6_W - 1));
    p->y = max(0, min(y, D6_H - 1));
}

static void d6_to_window(const RECT* q, POINT* p) {
    p->x = q->left + MulDiv(p->x, q->right - q->left, D6_W);
    p->y = q->top + MulDiv(p->y, q->bottom - q->top, D6_H);
}

static BOOL WINAPI h_GetCursorPos(POINT* p) {
    RECT q;
    BOOL r = o_GetCursorPos(p);
    if (r && d6_scaled(&q)) {
        o_ScreenToClient(d6.wnd, p);
        d6_to_game(&q, p);
    }
    return r;
}

static BOOL WINAPI h_SetCursorPos(int x, int y) {
    POINT p = {x, y};
    RECT q;
    if (d6_scaled(&q)) {
        d6_to_window(&q, &p);
        o_ClientToScreen(d6.wnd, &p);
    }
    return o_SetCursorPos(p.x, p.y);
}

static BOOL d6_clip(int in) {
    RECT q;
    if (!in || d6.border || !d6_scaled(&q))
        return o_ClipCursor(NULL);
    MapWindowPoints(d6.wnd, NULL, (POINT*)&q, 2);
    return o_ClipCursor(&q);
}

// The game holds the cursor in 637x477 pixels while it is active and asks for the size of the whole screen to let it go.
static BOOL WINAPI h_ClipCursor(const RECT* r) {
    int in = r && r->right - r->left <= D6_W;
    return d6.full || !in ? d6_clip(in) : o_ClipCursor(r);
}

static BOOL WINAPI h_ScreenToClient(HWND w, POINT* p) {
    RECT q;
    return w == d6.wnd && d6_scaled(&q) ? TRUE : o_ScreenToClient(w, p);
}

static BOOL WINAPI h_ClientToScreen(HWND w, POINT* p) {
    RECT q;
    return w == d6.wnd && d6_scaled(&q) ? TRUE : o_ClientToScreen(w, p);
}

static int d6_mouse(UINT m) {
    return m >= WM_MOUSEMOVE && m <= WM_MBUTTONDBLCLK;
}

// The game posts mouse messages to itself with its own coordinates; the window procedure below expects window ones.
static BOOL WINAPI h_PostMessageA(HWND w, UINT m, WPARAM a, LPARAM b) {
    RECT q;
    if (w == d6.wnd && d6_mouse(m) && d6_scaled(&q)) {
        POINT p = {(short)LOWORD(b), (short)HIWORD(b)};
        d6_to_window(&q, &p);
        b = MAKELPARAM(p.x, p.y);
    }
    return o_PostMessageA(w, m, a, b);
}

// In a window the game would set up its whole display again for every new size; the picture is scaled here instead.
static LRESULT CALLBACK d6_proc(HWND w, UINT m, WPARAM a, LPARAM b) {
    RECT q;
    if (m == WM_SIZE && !d6.full)
        return 0;
    if (d6_mouse(m) && d6_scaled(&q)) {
        POINT p = {(short)LOWORD(b), (short)HIWORD(b)};
        d6_to_game(&q, &p);
        b = MAKELPARAM(p.x, p.y);
    }
    LRESULT r = CallWindowProcA(d6.proc, w, m, a, b);
    if (m == WM_ACTIVATEAPP && d6.full)
        d6_clip(a != 0);
    return r;
}

// Full screen is a borderless window over the whole monitor: no mode change and nothing to restore after Alt+Tab.
// The game has just made it topmost (0x4058BE); with d6.border it becomes an ordinary window again.
static void d6_take_window(HWND w, int full) {
    if (d6.wnd != w) {
        D6_REL(d6.scv);
        D6_REL(d6.sc);
        d6.wnd = w;
        d6.proc = (WNDPROC)SetWindowLongA(w, GWL_WNDPROC, (LONG)d6_proc);
    }
    d6.full = full;
    if (!full)
        return;
    MONITORINFO m;
    m.cbSize = sizeof m;
    GetMonitorInfoA(MonitorFromWindow(w, MONITOR_DEFAULTTOPRIMARY), &m);
    SetWindowLongA(w, GWL_STYLE, (GetWindowLongA(w, GWL_STYLE) & ~WS_OVERLAPPEDWINDOW) | WS_POPUP);
    SetWindowPos(w, d6.border ? HWND_NOTOPMOST : HWND_TOP, m.rcMonitor.left, m.rcMonitor.top,
        m.rcMonitor.right - m.rcMonitor.left, m.rcMonitor.bottom - m.rcMonitor.top, SWP_FRAMECHANGED | SWP_NOACTIVATE);
    d6_clip(GetForegroundWindow() == w);
    logf("WLASNY: %s %ldx%ld", d6.border ? "okno bez ramek" : "pelny ekran", m.rcMonitor.right - m.rcMonitor.left,
        m.rcMonitor.bottom - m.rcMonitor.top);
}

typedef BOOL(CALLBACK* D6Enum_t)(GUID*, char*, char*, void*, HMONITOR);

static HRESULT WINAPI d6_EnumerateEx(D6Enum_t f, void* user, DWORD flags) {
    f(NULL, (char*)D6_DRIVER, (char*)"display", user, NULL);
    return DD_OK;
}

typedef BOOL(CALLBACK* D6EnumA_t)(GUID*, char*, char*, void*);

static HRESULT WINAPI d6_Enumerate(D6EnumA_t f, void* user) {
    f(NULL, (char*)D6_DRIVER, (char*)"display", user);
    return DD_OK;
}

// Only the text in the driver window changes: the game saves the reported name in the registry and must find it again.
// Select-string matches prefixes, so no entry may start like another one.
static LRESULT(WINAPI* o_SendDlgItemMessageA)(HWND, int, UINT, WPARAM, LPARAM);

static LRESULT WINAPI h_SendDlgItemMessageA(HWND w, int id, UINT m, WPARAM a, LPARAM b) {
    if (d6.on && b && (m == LB_ADDSTRING || m == LB_SELECTSTRING)) {
        if (!strcmp((char*)b, D6_DRIVER "/" D6_HAL))
            b = (LPARAM) "Gorky 17 HD";
        else if (!strcmp((char*)b, D6_DRIVER "/" D6_RGB))
            b = (LPARAM)D6_RGB;
    }
    return o_SendDlgItemMessageA(w, id, m, a, b);
}

static FARPROC d6_export(const char* n) {
    return d6.on && !strcmp(n, "DirectDrawEnumerateExA") ? (FARPROC)d6_EnumerateEx : NULL;
}

static void mv_keep_window(void);
static void mv_load(void);

static int d6_file(const char* name) {
    char p[MAX_PATH];
    _snprintf(p, MAX_PATH, "%s%s", g_dir, name);
    return GetFileAttributesA(p) != INVALID_FILE_ATTRIBUTES;
}

// Without dgVoodoo the DirectDraw of Windows would get a game it cannot draw, so the player is told what is wrong instead.
// The GOG version has a DDraw.dll of its own, only dgVoodoo comes with D3DImm.dll.
static void d6_give_up(void) {
    logf("WLASNY: Direct3D 11 nie ruszyl, a w folderze gry nie ma dgVoodoo, koniec");
    vg_message(
        L"Nie uda\x0142o si\x0119 uruchomi\x0107 Direct3D 11.\n\nZaktualizuj sterownik karty graficznej i uruchom "
        L"gr\x0119 ponownie. Szczeg\x00F3\x0142y s\x0105 w pliku g17mod.log w folderze gry.",
        L"Direct3D 11 could not start.\n\nUpdate the driver of your graphics card and start the game again. "
        L"The file g17mod.log in the game folder has the details.",
        MB_ICONERROR);
    ExitProcess(1);
}

// Fails when dgVoodoo is to be used.
static HRESULT d6_open(void** dd) {
    HRESULT hr = d6.on ? d6_create(dd) : DDERR_GENERIC;
    if (FAILED(hr) && d6.on) {
        if (!d6_file("D3DImm.dll"))
            d6_give_up();
        d6.on = 0;
        logf("WLASNY: wlasny renderer nie ruszyl, rysuje dgVoodoo");
    }
    if (SUCCEEDED(hr))
        mv_keep_window();
    return hr;
}

static void d6_install(HMODULE exe) {
    InitializeCriticalSection(&d6.cs);
    d6.on = !d6_file("mod\\stary_renderer");
    logf("WLASNY: %s", d6.on ? "wlasny renderer wlaczony" : "wylaczony plikiem mod\\stary_renderer, rysuje dgVoodoo");
    if (!d6.on)
        return;
    rt_hard = d6.hard = d6_file("mod\\stara_glebia");
    SetProcessDPIAware();
    mv_load();
    iat_hook(exe, "USER32.dll", "GetCursorPos", (void*)h_GetCursorPos, (void**)&o_GetCursorPos);
    iat_hook(exe, "USER32.dll", "SetCursorPos", (void*)h_SetCursorPos, (void**)&o_SetCursorPos);
    iat_hook(exe, "USER32.dll", "ClipCursor", (void*)h_ClipCursor, (void**)&o_ClipCursor);
    iat_hook(exe, "USER32.dll", "ScreenToClient", (void*)h_ScreenToClient, (void**)&o_ScreenToClient);
    iat_hook(exe, "USER32.dll", "ClientToScreen", (void*)h_ClientToScreen, (void**)&o_ClientToScreen);
    iat_hook(exe, "USER32.dll", "PostMessageA", (void*)h_PostMessageA, (void**)&o_PostMessageA);
    iat_hook(exe, "USER32.dll", "SendDlgItemMessageA", (void*)h_SendDlgItemMessageA, (void**)&o_SendDlgItemMessageA);
    iat_hook(exe, "DDRAW.dll", "DirectDrawEnumerateA", (void*)d6_Enumerate, NULL);
}
