// compress.exe pieces.txt index.txt package.bin: joins the pieces ("offset|length|file" per line) into one stream, packs it in independent LZMS chunks
// (cabinet.dll) and checks every chunk by unpacking it
#include "package.h"
#include <stdio.h>
#include <stdlib.h>

typedef struct {
    unsigned long long at;  // place in the stream
    DWORD off, len;
    char* file;
} Piece;

static Piece* pieces;
static int npieces;
static HANDLE out;
static volatile LONG next_chunk, failed;
static unsigned long long raw_size;
static PkChunk* table;
static BYTE** packed;
static int chunks;

static BOOL read_stream(unsigned long long at, BYTE* to, DWORD n) {
    int k = 0;
    while (k < npieces && pieces[k].at + pieces[k].len <= at)
        k++;
    for (; n && k < npieces; k++) {
        DWORD skip = (DWORD)(at - pieces[k].at), m = min(n, pieces[k].len - skip), got = 0;
        HANDLE f = CreateFileA(pieces[k].file, GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, 0, NULL);
        OVERLAPPED o = {0};
        o.Offset = pieces[k].off + skip;
        BOOL ok = f != INVALID_HANDLE_VALUE && (!m || ReadFile(f, to, m, &got, &o)) && got == m;
        CloseHandle(f);
        if (!ok)
            return printf("cannot read %s\n", pieces[k].file), FALSE;
        to += m;
        at += m;
        n -= m;
    }
    return !n;
}

static BOOL pack_chunk(int i) {
    unsigned long long at = (unsigned long long)i * PK_CHUNK;
    DWORD n = (DWORD)min(raw_size - at, PK_CHUNK);
    BYTE *raw = malloc(n), *back = malloc(n), *z = malloc(n + 65536);
    BOOL ok = raw && back && z && read_stream(at, raw, n);
    for (int attempt = 0; ok && attempt < 4; attempt++) {
        COMPRESSOR_HANDLE c;
        SIZE_T size = 0;
        DWORD block = PK_CHUNK;
        ok = CreateCompressor(COMPRESS_ALGORITHM_LZMS | COMPRESS_RAW, NULL, &c);
        if (!ok)
            break;
        SetCompressorInformation(c, COMPRESS_INFORMATION_CLASS_BLOCK_SIZE, &block, sizeof block);
        BOOL done = Compress(c, raw, n, z, n + 65536, &size);
        CloseCompressor(c);
        if (done && pk_unpack(z, (DWORD)size, back, n) && !memcmp(raw, back, n)) {
            table[i].packed = (DWORD)size;
            table[i].raw = n;
            pk_md5(raw, n, table[i].md5);
            packed[i] = realloc(z, size);
            z = NULL;
            break;
        }
        printf("chunk %d: attempt %d failed (%lu)\n", i, attempt + 1, GetLastError());
        ok = attempt < 3;
    }
    free(raw);
    free(back);
    free(z);
    return ok;
}

static DWORD WINAPI worker(void* unused) {
    for (int i; !failed && (i = InterlockedIncrement(&next_chunk) - 1) < chunks;)
        if (!pack_chunk(i))
            failed = 1;
    return 0;
}

static BOOL put(const void* p, DWORD n) {
    DWORD done;
    return WriteFile(out, p, n, &done, NULL) && done == n;
}

int main(int argc, char** argv) {
    if (argc < 4)
        return puts("compress.exe pieces.txt index.txt package.bin"), 2;
    FILE* l = fopen(argv[1], "r");
    char line[1024], name[1024];
    Piece p;
    while (l && fgets(line, sizeof line, l) && sscanf(line, "%lu|%lu|%1023[^\n]", &p.off, &p.len, name) == 3) {
        p.at = raw_size;
        p.file = _strdup(name);
        raw_size += p.len;
        pieces = realloc(pieces, (npieces + 1) * sizeof p);
        pieces[npieces++] = p;
    }
    if (!npieces)
        return puts("no pieces"), 1;
    chunks = (int)((raw_size + PK_CHUNK - 1) / PK_CHUNK);
    table = calloc(chunks, sizeof *table);
    packed = calloc(chunks, sizeof *packed);

    DWORD_PTR mine, all;
    int n = 0;
    HANDLE t[32];
    GetProcessAffinityMask(GetCurrentProcess(), &mine, &all);
    for (; mine; mine &= mine - 1)
        n++;
    if (n > 16)
        n = 16;
    for (int i = 0; i < n; i++)
        t[i] = CreateThread(NULL, 0, worker, NULL, 0, NULL);
    WaitForMultipleObjects(n, t, TRUE, INFINITE);
    if (failed)
        return puts("compression failed"), 1;

    HANDLE f = CreateFileA(argv[2], GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, 0, NULL);
    DWORD index = f == INVALID_HANDLE_VALUE ? 0 : GetFileSize(f, NULL), got = 0;
    DWORD tail = index + chunks * sizeof *table;
    BYTE* b = malloc(tail);
    if (!index || !ReadFile(f, b, index, &got, NULL) || got != index)
        return puts("no index"), 1;
    memcpy(b + index, table, chunks * sizeof *table);

    PkFooter e = {PK_MAGIC};
    e.chunks = chunks;
    e.index = index;
    e.raw = raw_size;
    pk_md5(b, tail, e.md5);
    out = CreateFileA(argv[3], GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, 0, NULL);
    BOOL ok = out != INVALID_HANDLE_VALUE;
    for (int i = 0; ok && i < chunks; i++) {
        ok = put(packed[i], table[i].packed);
        e.size += table[i].packed;
    }
    e.size += tail + sizeof e;
    ok = ok && put(b, tail) && put(&e, sizeof e);
    printf("%s: %d chunks, %.1f MB -> %.1f MB\n", ok ? "ok" : "write failed", chunks, raw_size / 1e6, e.size / 1e6);
    return !ok;
}
