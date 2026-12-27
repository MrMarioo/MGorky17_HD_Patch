// Package layout: LZMS chunks, index text, PkChunk table, PkFooter. The installer has it glued to the end of its own exe.
#pragma once
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <bcrypt.h>
#include <compressapi.h>
#pragma comment(lib, "cabinet.lib")
#pragma comment(lib, "bcrypt.lib")

#define PK_CHUNK (16u << 20)
#define PK_MAGIC "G17PACK"

typedef struct {
    DWORD packed, raw;
    BYTE md5[16];
} PkChunk;

typedef struct {
    char magic[8];
    DWORD chunks, index;
    unsigned long long raw, size;
    BYTE md5[16];  // of the index and the table
} PkFooter;

static BOOL pk_md5(const void* p, DWORD n, BYTE out[16]) {
    BCRYPT_ALG_HANDLE a;
    if (BCryptOpenAlgorithmProvider(&a, BCRYPT_MD5_ALGORITHM, NULL, 0))
        return FALSE;
    BCRYPT_HASH_HANDLE h;
    BOOL ok = !BCryptCreateHash(a, &h, NULL, 0, NULL, 0, 0);
    if (ok) {
        ok = !BCryptHashData(h, (PUCHAR)p, n, 0) && !BCryptFinishHash(h, out, 16, 0);
        BCryptDestroyHash(h);
    }
    BCryptCloseAlgorithmProvider(a, 0);
    return ok;
}

static BOOL pk_unpack(const BYTE* z, DWORD zn, BYTE* raw, DWORD n) {
    DECOMPRESSOR_HANDLE d;
    DWORD block = PK_CHUNK;
    SIZE_T got = 0;
    if (!CreateDecompressor(COMPRESS_ALGORITHM_LZMS | COMPRESS_RAW, NULL, &d))
        return FALSE;
    SetDecompressorInformation(d, COMPRESS_INFORMATION_CLASS_BLOCK_SIZE, &block, sizeof block);
    BOOL ok = Decompress(d, z, zn, raw, n, &got) && got == n;
    CloseDecompressor(d);
    return ok;
}
