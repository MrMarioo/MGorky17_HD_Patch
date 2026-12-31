// Installing and removing the mod. Runs on its own thread and reports through say() and in_progress.
#pragma once
#include "unpack.h"
#include <shlobj.h>
#include <stdio.h>
#include <tlhelp32.h>

#define IN_LIST L"mod\\gorky17_hd_files.txt"
#define IN_REMOVER L"Gorky17_HD_Uninstall.exe"
#define IN_KEY L"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Gorky17HD"
#define IN_KEY_GOG IN_KEY L"_GOG"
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
static BOOL find_steam_game(wchar_t out[MAX_PATH]) {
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

static BOOL find_game(wchar_t out[MAX_PATH]) {
    DWORD n = MAX_PATH * sizeof *out;
    return find_steam_game(out) || (!RegGetValueW(HKEY_LOCAL_MACHINE, L"SOFTWARE\\GOG.com\\Games\\1207658744", L"path",
                                        RRF_RT_REG_SZ | RRF_SUBKEY_WOW6432KEY, NULL, out, &n) &&
                                       is_game(out));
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

// versions.txt from languages.js: "exe name md5 md5-with-the-flag" of gorky17.exe, then "build target md5-of-the-original md5-of-the-result".
// The steps after a build are for archives of the player that differ from the Polish ones, which the package describes:
// "move at shift", "add at size", "put at value", see recipe in languages.js.
// Versions can have the same exe. Such an exe line ends with the md5 of dat/common/sprite.dat, which is different in every language.
// A build line can end with the original to use when the version has no file of the name in the package.
typedef struct {
    char kind;
    DWORD at, value;
} Step;

typedef struct {
    char *target, *from, *to, *original;
    int step, steps;
} Build;

static struct {
    char *name, *exe_old, *exe_new;
    int builds, steps;
    Build build[8];
    Step step[400];
} in_version;

static const void* resource(const wchar_t* name, DWORD* n) {
    HRSRC r = FindResourceW(NULL, name, RT_RCDATA);
    *n = r ? SizeofResource(NULL, r) : 0;
    return r ? LockResource(LoadResource(NULL, r)) : NULL;
}

static const void* version_resource(const wchar_t* kind, const char* version, DWORD* n) {
    wchar_t name[40];
    swprintf_s(name, _countof(name), L"%s_%hs", kind, version);
    return resource(name, n);
}

static BOOL from_gog(const char* version) {
    return !strncmp(version, "gog_", 4);
}

static const char* language(const char* version) {
    return from_gog(version) ? version + 4 : version;
}

static const wchar_t* version_name(const char* name) {
    static const struct {
        const char* name;
        const wchar_t *pl, *en;
    } all[] = {{"polish", L"polska", L"Polish"}, {"english", L"angielska", L"English"},
        {"french", L"francuska", L"French"}, {"german", L"niemiecka", L"German"}, {"russian", L"rosyjska", L"Russian"},
        {"spanish", L"hiszpańska", L"Spanish"}};

    for (int i = 0; i < _countof(all); i++)
        if (!strcmp(name, all[i].name))
            return TR(all[i].pl, all[i].en);
    return L"?";
}

static BOOL has_file(const char* rel, const char* md5) {
    DWORD n;
    BYTE* b = load(in_path(rel), &n);
    BOOL ok = b && same_md5(b, n, md5);
    free(b);
    return ok;
}

static const char* original(const Build* b, const char* usual) {
    return b->original ? b->original : usual;
}

static BOOL find_version(void) {
    static char text[32768];
    DWORD n;
    BYTE m[16];
    char md5[33] = "", *at = text, *l, *f[5];
    wchar_t known[200] = L"";
    BOOL found = FALSE;
    const void* list = resource(L"VERSIONS", &n);
    memset(&in_version, 0, sizeof in_version);
    if (!list || n >= sizeof text)
        return FALSE;
    memcpy(text, list, n);
    text[n] = 0;
    BYTE* exe = load(in_file(L"gorky17.exe"), &n);
    if (exe && pk_md5(exe, n, m))
        hex(m, md5);
    free(exe);
    while ((l = next_line(&at)) != NULL) {
        int k = fields(l, f, 5);
        if (k == 3 && found && in_version.builds && in_version.steps < _countof(in_version.step)) {
            Step s = {*f[0], strtoul(f[1], NULL, 10), (DWORD)strtol(f[2], NULL, 10)};
            in_version.step[in_version.steps++] = s;
            in_version.build[in_version.builds - 1].steps++;
        }
        if (k < 4)
            continue;
        if (!strcmp(f[0], "exe")) {
            if (!from_gog(f[1])) {
                if (*known)
                    wcscat_s(known, _countof(known), L", ");
                wcscat_s(known, _countof(known), version_name(f[1]));
            }
            found = (!strcmp(md5, f[2]) || !strcmp(md5, f[3])) && (k < 5 || has_file("dat/common/sprite.dat", f[4]));
            if (found) {
                in_version.builds = in_version.steps = 0;
                in_version.name = f[1];
                in_version.exe_old = f[2];
                in_version.exe_new = f[3];
            }
        } else if (found && in_version.builds < _countof(in_version.build)) {
            Build b = {f[1], f[2], f[3], k > 4 ? f[4] : NULL, in_version.steps};
            in_version.build[in_version.builds++] = b;
        }
    }
    return in_version.name ||
           fail(
               TR(L"Nie znam tej wersji gry. Mod działa z wersjami językowymi ze Steam i GOG: %s.\nUstaw jedną z nich w Steam lub GOG Galaxy i sprawdź tam pliki gry.",
                   L"This version of the game is not known. The mod works with these language versions from Steam and GOG: %s.\nChoose one of them in Steam or GOG Galaxy and verify the game files there."),
               known);
}

static const Build* find_build(const char* target) {
    static const Build none = {"", "", ""};
    for (int i = 0; i < in_version.builds; i++)
        if (!strcmp(target, in_version.build[i].target))
            return &in_version.build[i];
    return &none;
}

typedef struct {
    HANDLE f;
    BCRYPT_ALG_HANDLE alg;
    BCRYPT_HASH_HANDLE md5;
    wchar_t path[MAX_PATH * 2], temp[MAX_PATH * 2];
    const Build* build;
    unsigned long long size;
    BOOL ok;
} Out;

static unsigned long long in_done, in_total;

static void out_open(Out* o, const wchar_t* path, const Build* build) {
    o->build = build;
    o->size = 0;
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

static void out_write(Out* o, BYTE* b, DWORD n) {
    DWORD done = 0;
    for (int i = 0; o->build && i < o->build->steps; i++) {
        const Step* s = &in_version.step[o->build->step + i];
        for (int k = 0; s->kind == 'p' && k < 4; k++)
            if (s->at + k >= o->size && s->at + k < o->size + n)
                b[s->at + k - o->size] = (BYTE)(s->value >> k * 8);
    }
    o->size += n;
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
        BYTE* b = un_next(n, &got);
        if (!b)
            return fail(TR(L"Instalator jest uszkodzony. Pobierz go jeszcze raz.",
                L"The installer is damaged. Download it again."));
        out_write(o, b, got);
        n -= got;
    }
    return TRUE;
}

static void from_player(Out* o, BYTE* old, DWORD all, DWORD at, DWORD n) {
    if (old && at <= all && n <= all - at)
        out_write(o, old + at, n);
}

static DWORD moved(const Build* b, DWORD at) {
    DWORD shift = 0;
    for (int i = 0; i < b->steps; i++) {
        const Step* s = &in_version.step[b->step + i];
        if (s->kind == 'm' && s->at <= at)
            shift = s->value;
    }
    return shift;
}

// Everything that can go wrong is checked here, before the first file is written.
static BOOL check(char* index) {
    char *copy = _strdup(index), *at = copy, *l, *f[8];
    unsigned long long need = 0;
    BOOL ok = find_version();
    in_total = 1;
    while (ok && (l = next_line(&at)) != NULL) {
        int k = fields(l, f, 8);
        if ((!strcmp(f[0], "file") || !strcmp(f[0], "build")) && k > 3) {
            WIN32_FILE_ATTRIBUTE_DATA a;
            unsigned long long size = strtoul(f[1], NULL, 10);
            in_total += size;
            need += size;
            if (GetFileAttributesExW(in_path(f[3]), GetFileExInfoStandard, &a))
                need -= min(size, a.nFileSizeLow);
            if (*f[0] == 'b') {
                const Build* build = find_build(f[3]);
                f[6] = (char*)original(build, f[6]);
                ok = has_file(f[6], build->from);
                if (!ok)
                    fail(
                        TR(L"Plik gry jest zmieniony albo go nie ma:\n%s\nSprawdź pliki gry w Steam lub GOG Galaxy albo zainstaluj grę od nowa.",
                            L"A game file is changed or missing:\n%s\nVerify the game files in Steam or GOG Galaxy, or install the game again."),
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
        const Build* build = whole ? NULL : find_build(f[3]);
        strcpy_s(want, sizeof want, whole ? f[2] : build->to);
        out_open(&o, in_path(f[3]), build);
        BOOL read = TRUE;
        if (whole)
            read = from_package(&o, strtoul(f[1], NULL, 10));
        else {
            DWORD n;
            BYTE* old = load(in_path(original(build, f[6])), &n);
            for (int parts = atoi(f[7]); parts > 0 && read; parts--) {
                char* p[3];
                if (fields(next_line(&at), p, 3) < 3)
                    break;
                DWORD off = strtoul(p[1], NULL, 10), size = strtoul(p[2], NULL, 10);
                if (*p[0] == 'n')
                    read = from_package(&o, size);
                else
                    from_player(&o, old, n, off + moved(build, off), size);
            }
            for (int i = 0; i < build->steps && read; i++) {
                const Step* s = &in_version.step[build->step + i];
                if (s->kind == 'a')
                    from_player(&o, old, n, s->at, s->value);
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
    DWORD n, old;
    const void* dll = version_resource(L"WINMM", in_version.name, &n);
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

// The files with text in the language of the game, a package in the exe itself: the picture of the save slot instead of the
// Polish one, letters, and a menu background of its own. The Polish version has none.
static char* extra_index(const PkChunk** chunk, DWORD* chunks, const BYTE** packed) {
    DWORD n;
    const BYTE* b = version_resource(L"EXTRA", language(in_version.name), &n);
    if (!b)
        return calloc(1, 1);
    const PkFooter* e = (const PkFooter*)(b + n - sizeof *e);
    const BYTE* tail = (const BYTE*)e - e->index - e->chunks * sizeof(PkChunk);
    char* index = calloc(1, e->index + 1);
    if (index)
        memcpy(index, tail, e->index);
    *chunk = (const PkChunk*)(tail + e->index);
    *chunks = e->chunks;
    *packed = b;
    return index;
}

static BOOL write_extra(void) {
    const PkChunk* c = NULL;
    const BYTE* packed = NULL;
    DWORD chunks = 0, size = 0, pos = 0;
    char *index = extra_index(&c, &chunks, &packed), *at = index, *l, *f[4];
    for (DWORD i = 0; i < chunks; i++)
        size += c[i].raw;
    BYTE *raw = malloc(size + 1), *to = raw;
    BOOL ok = index && raw;
    for (DWORD i = 0; i < chunks && ok; i++) {
        ok = pk_unpack(packed, c[i].packed, to, c[i].raw);
        packed += c[i].packed;
        to += c[i].raw;
    }
    while (ok && (l = next_line(&at)) != NULL)
        if (fields(l, f, 4) == 4) {
            DWORD n = strtoul(f[1], NULL, 10);
            ok = same_md5(raw + pos, n, f[2]) && save(in_path(f[3]), raw + pos, n);
            pos += n;
        }
    free(raw);
    free(index);
    return ok || fail(TR(L"Nie można zapisywać w folderze gry:\n%s", L"Cannot write to the game folder:\n%s"), in_game);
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
    BOOL gog = from_gog(in_version.name);
    if (ok && !RegCreateKeyExW(HKEY_CURRENT_USER, gog ? IN_KEY_GOG : IN_KEY, 0, NULL, 0, KEY_WRITE, NULL, &k, NULL)) {
        const wchar_t* title = gog ? L"Gorky 17 HD (GOG)" : L"Gorky 17 HD";
        wchar_t cmd[MAX_PATH * 2];
        DWORD kb = (DWORD)(in_total >> 10), one = 1;
        swprintf_s(cmd, _countof(cmd), L"\"%s\"", in_file(IN_REMOVER));
        RegSetValueExW(k, L"DisplayName", 0, REG_SZ, (BYTE*)title, (DWORD)(wcslen(title) + 1) * 2);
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
static BOOL write_list(const char* index, const char* older) {
    const PkChunk* chunk;
    const BYTE* packed;
    DWORD chunks;
    char *copy, *at, *l, *f[8], *extra = extra_index(&chunk, &chunks, &packed);
    size_t cap = strlen(index) + strlen(extra) + (older ? strlen(older) : 0) + 200, n = 0;
    char* o = malloc(cap);
    n = sprintf_s(o, cap, "exe\t%s\t%s\n", in_version.exe_old, in_version.exe_new);
    for (int i = 0; i < 2; i++) {
        copy = _strdup(i ? extra : index);
        for (at = copy; (l = next_line(&at)) != NULL;)
            if (fields(l, f, 8) > 3 && (!strcmp(f[0], "file") || !strcmp(f[0], "build")))
                n += sprintf_s(o + n, cap - n, "%s\n", f[3]);
        free(copy);
    }
    free(extra);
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
    static wchar_t now[120];
    DWORD n;
    if (!is_game(in_game))
        return fail(TR(L"W tym folderze nie ma gorky17.exe.", L"There is no gorky17.exe in this folder."));
    if (game_runs())
        return fail(TR(
            L"Gra jest uruchomiona. Zamknij ją i spróbuj ponownie.", L"The game is running. Close it and try again."));
    say(TR(L"Sprawdzam pliki gry…", L"Checking the game files…"));
    if (!check(un.index))
        return FALSE;
    char* older = (char*)load(in_file(IN_LIST), &n);
    BOOL ok = write_list(un.index, older);
    if (ok) {
        swprintf_s(now, _countof(now),
            TR(L"Wersja %s%s. Rozpakowuję modele, tekstury i światła…",
                L"%s version%s. Unpacking models, textures and lighting…"),
            version_name(language(in_version.name)), from_gog(in_version.name) ? L" (GOG)" : L"");
        say(now);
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
        ok = write_extra() && write_list(un.index, NULL) && write_remover() && write_patch() &&
             (set_large(in_version.exe_old, in_version.exe_new, TRUE) ||
                 fail(TR(L"Nie można zmienić gorky17.exe.", L"Cannot change gorky17.exe.")));
    }
    free(older);
    return ok;
}

// The Steam and the GOG game can both have the mod, only the entry of this folder goes away.
static void remove_entry(const wchar_t* key) {
    wchar_t dir[MAX_PATH], p[MAX_PATH * 2];
    DWORD n = sizeof dir;
    if (RegGetValueW(HKEY_CURRENT_USER, key, L"InstallLocation", RRF_RT_REG_SZ, NULL, dir, &n))
        return;
    swprintf_s(p, _countof(p), L"%s\\%s", dir, IN_LIST);
    if (!_wcsicmp(dir, in_game) || !exists(p))
        RegDeleteKeyW(HKEY_CURRENT_USER, key);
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
    remove_entry(IN_KEY);
    remove_entry(IN_KEY_GOG);
    in_progress = 1000;
    return TRUE;
}
