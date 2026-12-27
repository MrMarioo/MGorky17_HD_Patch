// Reads the package at the end of the exe as one stream. Chunks are unpacked ahead by a few threads and checked with their MD5.
#pragma once
#include "package.h"
#include <stdlib.h>

#define UN_THREADS 6
#define UN_SLOTS (UN_THREADS + 2)

typedef struct {
    BYTE* raw;
    DWORD size;
    HANDLE empty, full;
    BOOL ok;
} UnSlot;

static struct {
    wchar_t file[MAX_PATH];
    unsigned long long base;
    PkFooter foot;
    PkChunk* table;
    unsigned long long* at;
    char* index;
    UnSlot slot[UN_SLOTS];
    HANDLE thread[UN_THREADS];
    int threads;
    CRITICAL_SECTION order;
    volatile LONG stop;
    int next;
    int cur;
    DWORD pos;
    BOOL held;
} un;

static BOOL un_read_at(HANDLE f, unsigned long long at, void* to, DWORD n) {
    OVERLAPPED o = {0};
    DWORD got = 0;
    o.Offset = (DWORD)at;
    o.OffsetHigh = (DWORD)(at >> 32);
    return ReadFile(f, to, n, &got, &o) && got == n;
}

static HANDLE un_file(void) {
    return CreateFileW(un.file, GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, 0, NULL);
}

// Finds the package behind the program itself. FALSE: this is the copy without a package, which can only uninstall.
static BOOL un_open(void) {
    GetModuleFileNameW(NULL, un.file, MAX_PATH);
    HANDLE f = un_file();
    LARGE_INTEGER s;
    PkFooter* e = &un.foot;
    BYTE md5[16];
    BOOL ok = f != INVALID_HANDLE_VALUE && GetFileSizeEx(f, &s) && s.QuadPart > sizeof *e &&
              un_read_at(f, s.QuadPart - sizeof *e, e, sizeof *e) && !memcmp(e->magic, PK_MAGIC, sizeof PK_MAGIC) &&
              e->size < (unsigned long long)s.QuadPart;
    if (ok) {
        DWORD tail = e->index + e->chunks * sizeof(PkChunk);
        BYTE* b = calloc(1, tail + 1);
        un.base = s.QuadPart - e->size;
        ok = b && un_read_at(f, s.QuadPart - sizeof *e - tail, b, tail) && pk_md5(b, tail, md5) &&
             !memcmp(md5, e->md5, 16);
        if (ok) {
            un.table = malloc(e->chunks * sizeof(PkChunk));
            un.at = malloc(e->chunks * sizeof *un.at);
            memcpy(un.table, b + e->index, e->chunks * sizeof(PkChunk));
            b[e->index] = 0;
            un.index = (char*)b;
            unsigned long long at = un.base;
            for (DWORD i = 0; i < e->chunks; i++) {
                un.at[i] = at;
                at += un.table[i].packed;
            }
        }
    }
    CloseHandle(f);
    return ok;
}

static BOOL un_chunk(HANDLE f, int i, BYTE* z, BYTE* raw) {
    const PkChunk* c = &un.table[i];
    BYTE md5[16];
    for (int attempt = 0; attempt < 4; attempt++)
        if (un_read_at(f, un.at[i], z, c->packed) && pk_unpack(z, c->packed, raw, c->raw) && pk_md5(raw, c->raw, md5) &&
            !memcmp(md5, c->md5, 16))
            return TRUE;
    return FALSE;
}

static DWORD WINAPI un_worker(void* unused) {
    HANDLE f = un_file();
    BYTE* z = malloc(PK_CHUNK + 65536);
    for (;;) {
        EnterCriticalSection(&un.order);
        int i = un.next++;
        UnSlot* s = &un.slot[i % UN_SLOTS];
        BOOL more = !un.stop && i < (int)un.foot.chunks;
        if (more)
            WaitForSingleObject(s->empty, INFINITE);
        LeaveCriticalSection(&un.order);
        if (!more || un.stop)
            break;
        s->size = un.table[i].raw;
        s->ok = z && f != INVALID_HANDLE_VALUE && un_chunk(f, i, z, s->raw);
        SetEvent(s->full);
    }
    free(z);
    CloseHandle(f);
    return 0;
}

static BOOL un_start(void) {
    SYSTEM_INFO si;
    GetSystemInfo(&si);
    InitializeCriticalSection(&un.order);
    un.next = un.stop = un.cur = un.pos = un.held = 0;
    un.threads = min((int)si.dwNumberOfProcessors, UN_THREADS);
    for (int i = 0; i < UN_SLOTS; i++) {
        UnSlot* s = &un.slot[i];
        s->raw = malloc(PK_CHUNK);
        s->empty = CreateEventW(NULL, FALSE, TRUE, NULL);
        s->full = CreateEventW(NULL, FALSE, FALSE, NULL);
        if (!s->raw)
            return FALSE;
    }
    for (int i = 0; i < un.threads; i++)
        un.thread[i] = CreateThread(NULL, 0, un_worker, NULL, 0, NULL);
    return TRUE;
}

static void un_finish(void) {
    un.stop = 1;
    for (int i = 0; i < UN_SLOTS; i++)
        if (un.slot[i].empty)
            SetEvent(un.slot[i].empty);
    for (int i = 0; i < un.threads; i++) {
        while (WaitForSingleObject(un.thread[i], 50) == WAIT_TIMEOUT)
            for (int k = 0; k < UN_SLOTS; k++)
                SetEvent(un.slot[k].empty);
        CloseHandle(un.thread[i]);
    }
    un.threads = 0;
    DeleteCriticalSection(&un.order);
    for (int i = 0; i < UN_SLOTS; i++) {
        free(un.slot[i].raw);
        CloseHandle(un.slot[i].empty);
        CloseHandle(un.slot[i].full);
    }
    memset(un.slot, 0, sizeof un.slot);
}

// Gives the next piece of the stream, at most n bytes long. NULL: the package is damaged or has ended.
static const BYTE* un_next(DWORD n, DWORD* got) {
    UnSlot* s = &un.slot[un.cur % UN_SLOTS];
    if (un.held && un.pos == s->size) {
        un.held = FALSE;
        un.pos = 0;
        un.cur++;
        SetEvent(s->empty);
        s = &un.slot[un.cur % UN_SLOTS];
    }
    if (!un.held) {
        if (un.cur >= (int)un.foot.chunks)
            return NULL;
        WaitForSingleObject(s->full, INFINITE);
        un.held = TRUE;
    }
    if (!s->ok)
        return NULL;
    *got = min(n, s->size - un.pos);
    un.pos += *got;
    return s->raw + un.pos - *got;
}
