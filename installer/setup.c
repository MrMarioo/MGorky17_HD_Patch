// Gorky17_HD_Setup.exe: window and command line of the installer. The package follows the program in the same file.
// Command line: [/dir "game folder"] [/quiet] [/uninstall]. /quiet shows no window and writes the result to %TEMP%\Gorky17_HD_Setup.log.
#include "install.h"
#include <commctrl.h>
#include <shellapi.h>
#pragma comment(lib, "user32.lib")
#pragma comment(lib, "gdi32.lib")
#pragma comment(lib, "advapi32.lib")
#pragma comment(lib, "shell32.lib")
#pragma comment(lib, "ole32.lib")
#pragma comment(lib, "comctl32.lib")

#define WM_DONE (WM_APP + 1)

enum { ID_DIR = 100, ID_BROWSE, ID_GO, ID_REMOVE, ID_CLOSE, ID_BAR, ID_STATUS, ID_ABOUT };

static HWND wnd;
static BOOL full, quiet, removing, busy, start_now;
static const wchar_t* volatile status = L"";

static void say(const wchar_t* text) {
    status = text;
}

static HWND item(int id) {
    return GetDlgItem(wnd, id);
}

static void enable(BOOL on) {
    static const int ids[] = {ID_DIR, ID_BROWSE, ID_GO, ID_REMOVE, ID_CLOSE};
    for (int i = 0; i < _countof(ids); i++)
        if (item(ids[i]))
            EnableWindow(item(ids[i]), on);
}

static DWORD WINAPI work(void* unused) {
    CoInitialize(NULL);
    BOOL ok = removing ? uninstall() : install();
    PostMessageW(wnd, WM_DONE, ok, 0);
    return 0;
}

static BOOL can_write(void) {
    wchar_t* p = in_file(L"gorky17_hd_test.tmp");
    HANDLE f = CreateFileW(p, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_FLAG_DELETE_ON_CLOSE, NULL);
    if (f != INVALID_HANDLE_VALUE)
        CloseHandle(f);
    return f != INVALID_HANDLE_VALUE || GetLastError() != ERROR_ACCESS_DENIED;
}

static void go(BOOL uninstalling) {
    GetWindowTextW(item(ID_DIR), in_game, MAX_PATH);
    if (uninstalling && !start_now &&
        MessageBoxW(wnd, TR(L"Usunąć mod Gorky 17 HD z tego folderu?", L"Remove Gorky 17 HD from this folder?"),
            L"Gorky 17 HD", MB_YESNO | MB_ICONQUESTION) != IDYES)
        return;
    start_now = FALSE;
    size_t n = wcslen(in_game);
    while (n && (in_game[n - 1] == '\\' || in_game[n - 1] == ' '))
        in_game[--n] = 0;
    if (is_game(in_game) && !can_write()) {
        wchar_t args[MAX_PATH * 2];
        swprintf_s(args, _countof(args), L"/dir \"%s\" /go%s", in_game, uninstalling ? L" /uninstall" : L"");
        if ((INT_PTR)ShellExecuteW(wnd, L"runas", un.file, args, NULL, SW_SHOW) > 32)
            DestroyWindow(wnd);
        return;
    }
    removing = uninstalling;
    busy = TRUE;
    in_progress = 0;
    enable(FALSE);
    SetTimer(wnd, 1, 100, NULL);
    CloseHandle(CreateThread(NULL, 0, work, NULL, 0, NULL));
}

static void browse(void) {
    BROWSEINFOW b = {wnd};
    b.lpszTitle =
        TR(L"Wskaż folder gry (ten z plikiem gorky17.exe)", L"Choose the game folder (the one with gorky17.exe)");
    b.ulFlags = BIF_RETURNONLYFSDIRS | BIF_NEWDIALOGSTYLE | BIF_NONEWFOLDERBUTTON;
    PIDLIST_ABSOLUTE id = SHBrowseForFolderW(&b);
    wchar_t p[MAX_PATH];
    if (id && SHGetPathFromIDListW(id, p))
        SetWindowTextW(item(ID_DIR), p);
    CoTaskMemFree(id);
}

static void show_status(void) {
    static wchar_t last[200];
    wchar_t t[200];
    int k = in_progress;
    if (busy && k > 0 && k < 1000 && !removing)
        swprintf_s(t, _countof(t), L"%s %d%%", status, k / 10);
    else
        wcscpy_s(t, _countof(t), status);
    if (wcscmp(t, last)) {
        wcscpy_s(last, _countof(last), t);
        SetWindowTextW(item(ID_STATUS), t);
    }
    SendMessageW(item(ID_BAR), PBM_SETPOS, k, 0);
}

static void done(BOOL ok) {
    KillTimer(wnd, 1);
    busy = FALSE;
    enable(TRUE);
    in_progress = ok ? 1000 : 0;
    status = !ok        ? TR(L"Nie udało się.", L"It did not work.")
             : removing ? TR(L"Mod usunięty. Gra jest taka jak przed instalacją.",
                              L"The mod is removed. The game is as it was before.")
                        : TR(L"Gotowe. Możesz uruchomić grę.", L"Done. You can start the game now.");
    show_status();
    if (!ok)
        MessageBoxW(wnd, in_error, L"Gorky 17 HD", MB_ICONERROR);
}

static LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) {
    switch (m) {
    case WM_COMMAND:
        if (LOWORD(w) == ID_BROWSE)
            browse();
        else if (LOWORD(w) == ID_GO)
            go(FALSE);
        else if (LOWORD(w) == ID_REMOVE)
            go(TRUE);
        else if (LOWORD(w) == ID_CLOSE || LOWORD(w) == IDCANCEL)
            SendMessageW(h, WM_CLOSE, 0, 0);
        return 0;
    case WM_TIMER:
        show_status();
        return 0;
    case WM_DONE:
        done((BOOL)w);
        return 0;
    case WM_CTLCOLORSTATIC:
        SetBkMode((HDC)w, TRANSPARENT);
        return (LRESULT)GetSysColorBrush(COLOR_WINDOW);
    case WM_CLOSE:
        if (!busy)
            DestroyWindow(h);
        return 0;
    case WM_DESTROY:
        PostQuitMessage(0);
        return 0;
    }
    return DefWindowProcW(h, m, w, l);
}

static void make_window(HINSTANCE inst) {
    HDC dc = GetDC(NULL);
    int dpi = GetDeviceCaps(dc, LOGPIXELSX);
    ReleaseDC(NULL, dc);
#define D(x) MulDiv(x, dpi, 96)
    INITCOMMONCONTROLSEX ic = {sizeof ic, ICC_PROGRESS_CLASS};
    InitCommonControlsEx(&ic);
    WNDCLASSEXW c = {sizeof(c), 0, proc, 0, 0, inst};
    c.hCursor = LoadCursorW(NULL, IDC_ARROW);
    c.hIcon =
        LoadImageW(inst, MAKEINTRESOURCEW(1), IMAGE_ICON, GetSystemMetrics(SM_CXICON), GetSystemMetrics(SM_CYICON), 0);
    c.hIconSm = LoadImageW(
        inst, MAKEINTRESOURCEW(1), IMAGE_ICON, GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON), 0);
    c.hbrBackground = GetSysColorBrush(COLOR_WINDOW);
    c.lpszClassName = L"Gorky17HdSetup";
    RegisterClassExW(&c);
    RECT r = {0, 0, D(560), D(268)};
    DWORD style = WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX | WS_CLIPCHILDREN;
    AdjustWindowRect(&r, style, FALSE);
    int ww = r.right - r.left, wh = r.bottom - r.top;
    wnd = CreateWindowW(c.lpszClassName, L"Gorky 17 HD", style, (GetSystemMetrics(SM_CXSCREEN) - ww) / 2,
        (GetSystemMetrics(SM_CYSCREEN) - wh) / 2, ww, wh, NULL, NULL, inst, NULL);
    HFONT big = CreateFontW(
              -D(26), 0, 0, 0, FW_SEMIBOLD, 0, 0, 0, DEFAULT_CHARSET, 0, 0, CLEARTYPE_QUALITY, 0, L"Segoe UI"),
          font = CreateFontW(
              -D(13), 0, 0, 0, FW_NORMAL, 0, 0, 0, DEFAULT_CHARSET, 0, 0, CLEARTYPE_QUALITY, 0, L"Segoe UI");

    const struct {
        const wchar_t *cls, *text;
        DWORD style;
        int id, x, y, w, h;
    } it[] = {
        {L"STATIC", L"Gorky 17 HD", 0, 0, 24, 16, 512, 36},
        {L"STATIC",
            full
                ? TR(L"Nowe modele, tekstury, światło i cienie. Oryginalne pliki w folderze dat zostają bez zmian, a mod można w każdej chwili odinstalować.",
                      L"New models, textures, lighting and shadows. The original files in the dat folder stay as they are and the mod can be removed at any time.")
                : TR(L"Usuwa mod i przywraca grę do stanu sprzed instalacji. Zapisy gry zostają.",
                      L"Removes the mod and brings the game back to the state before it. Saved games stay."),
            0, ID_ABOUT, 24, 58, 512, 40},
        {L"STATIC", TR(L"Folder gry:", L"Game folder:"), 0, 0, 24, 108, 300, 18},
        {L"EDIT", in_game, WS_BORDER | WS_TABSTOP | ES_AUTOHSCROLL, ID_DIR, 24, 128, 396, 24},
        {L"BUTTON", TR(L"Zmień…", L"Change…"), WS_TABSTOP, ID_BROWSE, 428, 127, 108, 26},
        {PROGRESS_CLASSW, L"", 0, ID_BAR, 24, 168, 512, 14},
        {L"STATIC", L"", 0, ID_STATUS, 24, 188, 512, 20},
        {L"BUTTON", TR(L"Zainstaluj", L"Install"), WS_TABSTOP | BS_DEFPUSHBUTTON, ID_GO, 188, 222, 112, 30},
        {L"BUTTON", TR(L"Odinstaluj", L"Uninstall"), WS_TABSTOP, ID_REMOVE, 306, 222, 112, 30},
        {L"BUTTON", TR(L"Zamknij", L"Close"), WS_TABSTOP, ID_CLOSE, 424, 222, 112, 30},
    };

    for (int i = 0; i < _countof(it); i++) {
        if (it[i].id == ID_GO && !full)
            continue;
        HWND h = CreateWindowW(it[i].cls, it[i].text, WS_CHILD | WS_VISIBLE | it[i].style, D(it[i].x), D(it[i].y),
            D(it[i].w), D(it[i].h), wnd, (HMENU)(INT_PTR)it[i].id, inst, NULL);
        SendMessageW(h, WM_SETFONT, (WPARAM)(i ? font : big), 0);
    }
    SendMessageW(item(ID_BAR), PBM_SETRANGE32, 0, 1000);
    if (!is_game(in_game))
        status = TR(L"Nie znalazłem gry. Wskaż jej folder.", L"The game was not found. Choose its folder.");
    show_status();
    ShowWindow(wnd, SW_SHOW);
}

// The uninstaller cannot delete its own running file, so it moves to the temp folder first.
static BOOL leave_game_folder(void) {
    wchar_t dir[MAX_PATH], to[MAX_PATH], args[MAX_PATH * 2];
    wcscpy_s(dir, MAX_PATH, un.file);
    *wcsrchr(dir, '\\') = 0;
    if (!is_game(dir))
        return FALSE;
    GetTempPathW(MAX_PATH, to);
    wcscat_s(to, MAX_PATH, IN_REMOVER);
    swprintf_s(args, _countof(args), L"/dir \"%s\"%s", dir, quiet ? L" /quiet /uninstall" : L"");
    return CopyFileW(un.file, to, FALSE) && (INT_PTR)ShellExecuteW(NULL, NULL, to, args, NULL, SW_SHOW) > 32;
}

static int run_quiet(void) {
    wchar_t p[MAX_PATH], text[800];
    BOOL ok = removing ? uninstall() : full ? install() : fail(L"No package in this file.");
    swprintf_s(text, _countof(text), L"\xFEFF%s\r\n", ok ? L"ok" : in_error);
    GetTempPathW(MAX_PATH, p);
    wcscat_s(p, MAX_PATH, L"Gorky17_HD_Setup.log");
    save(p, text, (DWORD)wcslen(text) * 2);
    return !ok;
}

int WINAPI wWinMain(HINSTANCE inst, HINSTANCE prev, LPWSTR line, int show) {
    int n;
    wchar_t** a = CommandLineToArgvW(GetCommandLineW(), &n);
    in_polish = PRIMARYLANGID(GetUserDefaultUILanguage()) == LANG_POLISH;
    full = un_open();
    for (int i = 1; i < n; i++)
        if (!_wcsicmp(a[i], L"/dir") && i + 1 < n)
            wcscpy_s(in_game, MAX_PATH, a[++i]);
        else if (!_wcsicmp(a[i], L"/quiet"))
            quiet = TRUE;
        else if (!_wcsicmp(a[i], L"/uninstall"))
            removing = TRUE;
        else if (!_wcsicmp(a[i], L"/go"))
            start_now = TRUE;
    if (!full && !*in_game && leave_game_folder())
        return 0;
    if (!*in_game && !find_game(in_game))
        *in_game = 0;
    if (quiet)
        return run_quiet();
    CoInitialize(NULL);
    make_window(inst);
    if (start_now)
        go(removing);
    for (MSG m; GetMessageW(&m, NULL, 0, 0) > 0;)
        if (!IsDialogMessageW(wnd, &m)) {
            TranslateMessage(&m);
            DispatchMessageW(&m);
        }
    return 0;
}
