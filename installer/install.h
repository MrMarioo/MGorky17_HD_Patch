// Installing and removing the mod. Runs on its own thread and reports through say() and in_progress.
#pragma once
#include "unpack.h"
#include <shlobj.h>
#include <stdio.h>
#include <tlhelp32.h>

#define IN_LIST L"mod\\gorky17_hd_files.txt"
#define IN_REMOVER L"Gorky17_HD_Uninstall.exe"
#define IN_KEY L"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Gorky17HD"
#define IN_BACKUP L".before_hd"
#define TR(pl, en) (in_polish ? pl : en)

static BOOL in_polish;
static wchar_t in_game[MAX_PATH], in_error[600];
static volatile LONG in_progress;  // 0..1000

static void say(const wchar_t* text);

static BOOL fail(const wchar_t* f, ...) {
    va_list a;
    va_start(a, f);
    _vsnwprintf_s(in_error, _countof(in_error), _TRUNCATE, f, a);
    va_end(a);
    return FALSE;
}

static wchar_t* in_path(const char* rel) {
    static wchar_t p[4][MAX_PATH * 2];
    static int k;
    wchar_t *o = p[k = (k + 1) % 4], w[MAX_PATH];
    MultiByteToWideChar(CP_UTF8, 0, rel, -1, w, MAX_PATH);
    swprintf_s(o, MAX_PATH * 2, L"%s\\%s", in_game, w);
    for (wchar_t* c = o; *c; c++)
        if (*c == '/')
            *c = '\\';
    return o;
}

static wchar_t* in_file(const wchar_t* rel) {
    static wchar_t p[4][MAX_PATH * 2];
    static int k;
    wchar_t* o = p[k = (k + 1) % 4];
    swprintf_s(o, MAX_PATH * 2, L"%s\\%s", in_game, rel);
    return o;
}

static BOOL exists(const wchar_t* p) {
    return GetFileAttributesW(p) != INVALID_FILE_ATTRIBUTES;
}

static BYTE* load(const wchar_t* p, DWORD* n) {
    HANDLE f = CreateFileW(p, GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, 0, NULL);
    DWORD got = 0;
    BYTE* b = NULL;
    if (f == INVALID_HANDLE_VALUE)
        return NULL;
    *n = GetFileSize(f, NULL);
    if (*n != INVALID_FILE_SIZE && (b = malloc(*n + 1))) {
        b[*n] = 0;
        if (!ReadFile(f, b, *n, &got, NULL) || got != *n) {
            free(b);
            b = NULL;
        }
    }
    CloseHandle(f);
    return b;
}

static BOOL save(const wchar_t* p, const void* b, DWORD n) {
    HANDLE f = CreateFileW(p, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, 0, NULL);
    DWORD done = 0;
    BOOL ok = f != INVALID_HANDLE_VALUE && WriteFile(f, b, n, &done, NULL) && done == n;
    if (f != INVALID_HANDLE_VALUE)
        CloseHandle(f);
    return ok;
}

static void hex(const BYTE md5[16], char out[33]) {
    for (int i = 0; i < 16; i++)
        sprintf_s(out + i * 2, 3, "%02x", md5[i]);
}

static BOOL same_md5(const void* b, DWORD n, const char* want) {
    BYTE m[16];
    char h[33];
    if (!pk_md5(b, n, m))
        return FALSE;
    hex(m, h);
    return !_stricmp(h, want);
}

static BOOL game_runs(void) {
    PROCESSENTRY32W e = {sizeof e};
    HANDLE s = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    BOOL r = FALSE;
    for (BOOL ok = Process32FirstW(s, &e); ok && !r; ok = Process32NextW(s, &e))
        r = !_wcsicmp(e.szExeFile, L"gorky17.exe");
    CloseHandle(s);
    return r;
}

static BOOL is_game(const wchar_t* dir) {
    wchar_t p[MAX_PATH * 2];
    swprintf_s(p, _countof(p), L"%s\\gorky17.exe", dir);
    return exists(p);
}

// Steam keeps its library folders in libraryfolders.vdf. The game has the app id 253920.
static BOOL find_game(wchar_t out[MAX_PATH]) {
    wchar_t steam[MAX_PATH], p[MAX_PATH * 2];
    DWORD n = sizeof steam;
    if (RegGetValueW(HKEY_CURRENT_USER, L"Software\\Valve\\Steam", L"SteamPath", RRF_RT_REG_SZ, NULL, steam, &n))
        return FALSE;
    swprintf_s(p, _countof(p), L"%s\\steamapps\\libraryfolders.vdf", steam);
    char* v = (char*)load(p, &n);
    BOOL ok = FALSE;
    for (char* c = v; c && !ok && (c = strstr(c, "\"path\"")) != NULL;) {
        char lib[MAX_PATH], *o = lib;
        c = strchr(c + 6, '"');
        if (!c)
            break;
        for (c++; *c && *c != '"' && o < lib + sizeof lib - 1; c++)
            *o++ = *c == '\\' && c[1] == '\\' ? *c++ : *c;
        *o = 0;
        wchar_t w[MAX_PATH];
        MultiByteToWideChar(CP_UTF8, 0, lib, -1, w, MAX_PATH);
        swprintf_s(out, MAX_PATH, L"%s\\steamapps\\common\\Gorky 17", w);
        ok = is_game(out);
    }
    free(v);
    return ok;
}

// Sets or clears the Large Address Aware flag, and only when the result is exactly the other known file.
static BOOL set_large(const char* from, const char* to, BOOL on) {
    DWORD n;
    wchar_t* p = in_file(L"gorky17.exe");
    BYTE* b = load(p, &n);
    if (!b)
        return FALSE;
    BOOL ok = same_md5(b, n, to);
    if (!ok && same_md5(b, n, from)) {
        BYTE* flags = b + *(DWORD*)(b + 60) + 22;
        *flags = on ? *flags | 0x20 : *flags & ~0x20;
        DWORD done = 0;
        HANDLE f =
            same_md5(b, n, to) ? CreateFileW(p, GENERIC_WRITE, 0, NULL, OPEN_EXISTING, 0, NULL) : INVALID_HANDLE_VALUE;
        if (f != INVALID_HANDLE_VALUE) {
            SetFilePointer(f, (LONG)(flags - b), NULL, FILE_BEGIN);
            ok = WriteFile(f, flags, 1, &done, NULL) && done == 1;
            CloseHandle(f);
        }
    }
    free(b);
    return ok;
}

static char* next_line(char** at) {
    char* s = *at;
    if (!s || !*s)
        return NULL;
    char* e = strchr(s, '\n');
    *at = e ? e + 1 : s + strlen(s);
    if (e)
        *e = 0;
    if (e && e > s && e[-1] == '\r')
        e[-1] = 0;
    return s;
}

static int fields(char* line, char* f[], int max) {
    int n = 0;
    for (char* c = line; c && n < max; n++) {
        f[n] = c;
        if ((c = strchr(c, '\t')) != NULL)
            *c++ = 0;
    }
    return n;
}

typedef struct {
    HANDLE f;
    BCRYPT_ALG_HANDLE alg;
    BCRYPT_HASH_HANDLE md5;
    wchar_t path[MAX_PATH * 2], temp[MAX_PATH * 2];
    BOOL ok;
} Out;

static unsigned long long in_done, in_total;

static void out_open(Out* o, const wchar_t* path) {
    wcscpy_s(o->path, _countof(o->path), path);
    swprintf_s(o->temp, _countof(o->temp), L"%s.new", path);
    wchar_t dir[MAX_PATH * 2];
    wcscpy_s(dir, _countof(dir), path);
    *wcsrchr(dir, '\\') = 0;
    SHCreateDirectoryExW(NULL, dir, NULL);
    o->f = CreateFileW(o->temp, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, 0, NULL);
    o->ok = o->f != INVALID_HANDLE_VALUE;
    BCryptOpenAlgorithmProvider(&o->alg, BCRYPT_MD5_ALGORITHM, NULL, 0);
    BCryptCreateHash(o->alg, &o->md5, NULL, 0, NULL, 0, 0);
}

static void out_write(Out* o, const BYTE* b, DWORD n) {
    DWORD done = 0;
    o->ok = o->ok && WriteFile(o->f, b, n, &done, NULL) && done == n && !BCryptHashData(o->md5, (PUCHAR)b, n, 0);
    in_done += n;
    in_progress = (LONG)(in_done * 1000 / in_total);
}

static BOOL out_close(Out* o, const char* want) {
    BYTE m[16];
    char h[33] = "";
    if (!BCryptFinishHash(o->md5, m, 16, 0))
        hex(m, h);
    BCryptDestroyHash(o->md5);
    BCryptCloseAlgorithmProvider(o->alg, 0);
    if (o->f != INVALID_HANDLE_VALUE)
        CloseHandle(o->f);
    if (!o->ok)
        fail(TR(L"Nie można zapisać pliku:\n%s", L"Cannot write the file:\n%s"), o->path);
    else if (_stricmp(h, want))
        o->ok = fail(TR(L"Plik wyszedł uszkodzony:\n%s", L"The file came out damaged:\n%s"), o->path);
    else if (!MoveFileExW(o->temp, o->path, MOVEFILE_REPLACE_EXISTING))
        o->ok = fail(TR(L"Nie można podmienić pliku:\n%s", L"Cannot replace the file:\n%s"), o->path);
    if (!o->ok)
        DeleteFileW(o->temp);
    return o->ok;
}

static BOOL from_package(Out* o, DWORD n) {
    while (n && o->ok) {
        DWORD got;
        const BYTE* b = un_next(n, &got);
        if (!b)
            return fail(TR(L"Instalator jest uszkodzony. Pobierz go jeszcze raz.",
                L"The installer is damaged. Download it again."));
        out_write(o, b, got);
        n -= got;
    }
    return TRUE;
}

// Everything that can go wrong is checked here, before the first file is written.
static BOOL check(char* index, char* exe_old, char* exe_new) {
    char *copy = _strdup(index), *at = copy, *l, *f[8];
    unsigned long long need = 0;
    DWORD n;
    BOOL ok = TRUE;
    in_total = 1;
    while (ok && (l = next_line(&at)) != NULL) {
        int k = fields(l, f, 8);
        if (!strcmp(f[0], "exe") && k > 2) {
            strcpy_s(exe_old, 33, f[1]);
            strcpy_s(exe_new, 33, f[2]);
            BYTE* b = load(in_file(L"gorky17.exe"), &n);
            ok = b && (same_md5(b, n, exe_old) || same_md5(b, n, exe_new));
            free(b);
            if (!ok)
                fail(TR(
                    L"To inna wersja gry. Mod działa tylko z polską wersją ze Steam.\nW Steam ustaw we właściwościach gry język polski i użyj „Sprawdź spójność plików gry”.",
                    L"This is a different version of the game. The mod works only with the Polish Steam version.\nIn Steam, set the game language to Polish and use \"Verify integrity of game files\"."));
        } else if ((!strcmp(f[0], "file") || !strcmp(f[0], "build")) && k > 3) {
            WIN32_FILE_ATTRIBUTE_DATA a;
            unsigned long long size = strtoul(f[1], NULL, 10);
            in_total += size;
            need += size;
            if (GetFileAttributesExW(in_path(f[3]), GetFileExInfoStandard, &a))
                need -= min(size, a.nFileSizeLow);
            if (*f[0] == 'b') {
                BYTE* b = load(in_path(f[6]), &n);
                ok = b && same_md5(b, n, f[5]);
                free(b);
                if (!ok)
                    fail(
                        TR(L"Plik gry jest zmieniony albo go nie ma:\n%s\nMod działa tylko z polską wersją ze Steam. Ustaw tam we właściwościach gry język polski i użyj „Sprawdź spójność plików gry”.",
                            L"A game file is changed or missing:\n%s\nThe mod works only with the Polish Steam version. Set the game language to Polish there and use \"Verify integrity of game files\"."),
                        in_path(f[6]));
            }
        }
    }
    free(copy);
    ULARGE_INTEGER free_space;
    need += 900u << 20;
    if (ok && GetDiskFreeSpaceExW(in_game, &free_space, NULL, NULL) && free_space.QuadPart < need)
        ok = fail(TR(L"Za mało miejsca na dysku z grą. Potrzeba %.1f GB, wolne jest %.1f GB.",
                      L"Not enough space on the game drive. %.1f GB needed, %.1f GB free."),
            need / 1e9, free_space.QuadPart / 1e9);
    return ok;
}

static BOOL write_files(char* index) {
    char *at = index, *l, *f[8];
    while ((l = next_line(&at)) != NULL) {
        int k = fields(l, f, 8);
        BOOL whole = !strcmp(f[0], "file");
        if (k < 4 || (!whole && strcmp(f[0], "build")))
            continue;
        Out o;
        char want[33];
        strcpy_s(want, sizeof want, f[2]);
        out_open(&o, in_path(f[3]));
        BOOL read = TRUE;
        if (whole)
            read = from_package(&o, strtoul(f[1], NULL, 10));
        else {
            DWORD n;
            BYTE* old = load(in_path(f[6]), &n);
            for (int parts = atoi(f[7]); parts > 0 && read; parts--) {
                char* p[3];
                if (fields(next_line(&at), p, 3) < 3)
                    break;
                DWORD off = strtoul(p[1], NULL, 10), size = strtoul(p[2], NULL, 10);
                if (*p[0] == 'n')
                    read = from_package(&o, size);
                else if (old && off <= n && size <= n - off)
                    out_write(&o, old + off, size);
            }
            free(old);
        }
        if (!read) {
            wchar_t why[_countof(in_error)];
            wcscpy_s(why, _countof(why), in_error);
            out_close(&o, "");
            wcscpy_s(in_error, _countof(in_error), why);
            return FALSE;
        }
        if (!out_close(&o, want))
            return FALSE;
    }
    return TRUE;
}

// The patch itself is a resource of the exe, so it can be newer than the package.
static BOOL write_patch(void) {
    HRSRC r = FindResourceW(NULL, L"WINMM", RT_RCDATA);
    DWORD n = SizeofResource(NULL, r), old;
    const void* dll = LockResource(LoadResource(NULL, r));
    wchar_t *p = in_file(L"winmm.dll"), *keep = in_file(L"winmm.dll" IN_BACKUP);
    BYTE* b = load(p, &old);
    BOOL ours = FALSE;
    for (DWORD i = 0; b && i + 13 < old && !ours; i++)
        ours = !memcmp(b + i, "g17mod loaded", 13);
    if (b && !ours && !exists(keep))
        CopyFileW(p, keep, TRUE);
    free(b);
    return (dll && save(p, dll, n)) || fail(TR(L"Nie można zapisać pliku:\n%s", L"Cannot write the file:\n%s"), p);
}

// The copy in the game folder is this exe without the package.
static BOOL write_remover(void) {
    HANDLE f = un_file();
    DWORD n = (DWORD)un.base;
    BYTE* b = malloc(n);
    BOOL ok = b && un_read_at(f, 0, b, n) && save(in_file(IN_REMOVER), b, n);
    free(b);
    CloseHandle(f);
    HKEY k;
    if (ok && !RegCreateKeyExW(HKEY_CURRENT_USER, IN_KEY, 0, NULL, 0, KEY_WRITE, NULL, &k, NULL)) {
        wchar_t cmd[MAX_PATH * 2];
        DWORD kb = (DWORD)(in_total >> 10), one = 1;
        swprintf_s(cmd, _countof(cmd), L"\"%s\"", in_file(IN_REMOVER));
        RegSetValueExW(k, L"DisplayName", 0, REG_SZ, (BYTE*)L"Gorky 17 HD", 24);
        RegSetValueExW(k, L"DisplayVersion", 0, REG_SZ, (BYTE*)VERSION, sizeof VERSION);
        RegSetValueExW(k, L"UninstallString", 0, REG_SZ, (BYTE*)cmd, (DWORD)(wcslen(cmd) + 1) * 2);
        RegSetValueExW(k, L"DisplayIcon", 0, REG_SZ, (BYTE*)cmd, (DWORD)(wcslen(cmd) + 1) * 2);
        RegSetValueExW(k, L"InstallLocation", 0, REG_SZ, (BYTE*)in_game, (DWORD)(wcslen(in_game) + 1) * 2);
        RegSetValueExW(k, L"EstimatedSize", 0, REG_DWORD, (BYTE*)&kb, 4);
        RegSetValueExW(k, L"NoModify", 0, REG_DWORD, (BYTE*)&one, 4);
        RegSetValueExW(k, L"NoRepair", 0, REG_DWORD, (BYTE*)&one, 4);
        RegCloseKey(k);
    }
    return ok || fail(TR(L"Nie można zapisać programu do odinstalowania.", L"Cannot write the uninstaller."));
}

// The list of installed files. Written before the first of them, so a broken installation can be removed as well.
static BOOL write_list(const char* index, const char* exe_old, const char* exe_new, const char* older) {
    char *copy = _strdup(index), *at = copy, *l, *f[8];
    size_t cap = strlen(index) + (older ? strlen(older) : 0) + 200, n = 0;
    char* o = malloc(cap);
    n = sprintf_s(o, cap, "exe\t%s\t%s\n", exe_old, exe_new);
    while ((l = next_line(&at)) != NULL)
        if (fields(l, f, 8) > 3 && (!strcmp(f[0], "file") || !strcmp(f[0], "build")))
            n += sprintf_s(o + n, cap - n, "%s\n", f[3]);
    free(copy);
    copy = older ? _strdup(older) : NULL;
    for (at = copy; (l = next_line(&at)) != NULL;) {
        char key[MAX_PATH + 2];
        sprintf_s(key, sizeof key, "\n%s\n", l);
        if (strncmp(l, "exe\t", 4) && !strstr(o, key))
            n += sprintf_s(o + n, cap - n, "%s\n", l);
    }
    free(copy);
    SHCreateDirectoryExW(NULL, in_file(L"mod"), NULL);
    BOOL ok = save(in_file(IN_LIST), o, (DWORD)n);
    free(o);
    return ok || fail(TR(L"Nie można zapisywać w folderze gry:\n%s", L"Cannot write to the game folder:\n%s"), in_game);
}

static void remove_old(const char* index, char* older) {
    char *l, *at = older, key[MAX_PATH + 4];
    while ((l = next_line(&at)) != NULL) {
        sprintf_s(key, sizeof key, "\t%s\n", l);
        char tab[MAX_PATH + 4];
        sprintf_s(tab, sizeof tab, "\t%s\t", l);
        if (strncmp(l, "exe\t", 4) && !strstr(index, key) && !strstr(index, tab))
            DeleteFileW(in_path(l));
    }
}

static BOOL install(void) {
    char exe_old[33] = "", exe_new[33] = "";
    DWORD n;
    if (!is_game(in_game))
        return fail(TR(L"W tym folderze nie ma gorky17.exe.", L"There is no gorky17.exe in this folder."));
    if (game_runs())
        return fail(TR(
            L"Gra jest uruchomiona. Zamknij ją i spróbuj ponownie.", L"The game is running. Close it and try again."));
    say(TR(L"Sprawdzam pliki gry…", L"Checking the game files…"));
    if (!check(un.index, exe_old, exe_new))
        return FALSE;
    char* older = (char*)load(in_file(IN_LIST), &n);
    BOOL ok = write_list(un.index, exe_old, exe_new, older);
    if (ok) {
        say(TR(L"Rozpakowuję modele, tekstury i światła…", L"Unpacking models, textures and lighting…"));
        in_done = 0;
        char* index = _strdup(un.index);
        ok = un_start() || fail(TR(L"Za mało pamięci.", L"Not enough memory."));
        ok = ok && write_files(index);
        un_finish();
        free(index);
    }
    if (ok) {
        say(TR(L"Kończę…", L"Finishing…"));
        if (older)
            remove_old(un.index, older);
        ok = write_list(un.index, exe_old, exe_new, NULL) && write_remover() && write_patch() &&
             (set_large(exe_old, exe_new, TRUE) ||
                 fail(TR(L"Nie można zmienić gorky17.exe.", L"Cannot change gorky17.exe.")));
    }
    free(older);
    return ok;
}

static BOOL uninstall(void) {
    static const wchar_t* made[] = {L"mod\\wideo.ini", L"mod\\swiatlo\\klatka.bin", L"g17mod.log", IN_LIST, IN_REMOVER};
    static const wchar_t* dirs[] = {
        L"mod\\dat\\common", L"mod\\dat", L"mod\\ikony_hd", L"mod\\litery_hd", L"mod\\swiatlo", L"mod"};
    DWORD n;
    char *list = (char*)load(in_file(IN_LIST), &n), *at = list, *l, *f[3], exe_old[33] = "", exe_new[33] = "";
    if (!list)
        return fail(TR(L"W tym folderze nie ma zainstalowanego moda.", L"The mod is not installed in this folder."));
    if (game_runs()) {
        free(list);
        return fail(TR(
            L"Gra jest uruchomiona. Zamknij ją i spróbuj ponownie.", L"The game is running. Close it and try again."));
    }
    say(TR(L"Usuwam mod…", L"Removing the mod…"));
    while ((l = next_line(&at)) != NULL)
        if (!strncmp(l, "exe\t", 4) && fields(l, f, 3) == 3) {
            strcpy_s(exe_old, sizeof exe_old, f[1]);
            strcpy_s(exe_new, sizeof exe_new, f[2]);
        } else {
            DeleteFileW(in_path(l));
        }
    free(list);
    if (!DeleteFileW(in_file(L"winmm.dll")) && GetLastError() != ERROR_FILE_NOT_FOUND)
        return fail(TR(L"Nie można usunąć pliku:\n%s", L"Cannot delete the file:\n%s"), in_file(L"winmm.dll"));
    MoveFileW(in_file(L"winmm.dll" IN_BACKUP), in_file(L"winmm.dll"));
    set_large(exe_new, exe_old, FALSE);
    for (int i = 0; i < _countof(made); i++)
        DeleteFileW(in_file(made[i]));
    for (int i = 0; i < _countof(dirs); i++)
        RemoveDirectoryW(in_file(dirs[i]));
    RegDeleteKeyW(HKEY_CURRENT_USER, IN_KEY);
    in_progress = 1000;
    return TRUE;
}
