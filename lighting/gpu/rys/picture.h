// PNG reading and writing through the GDI+ flat API, 32-bit BGRA.
#pragma once
int __stdcall GdiplusStartup(ULONG_PTR*, const void*, void*);
int __stdcall GdipCreateBitmapFromFile(const WCHAR*, void**);
int __stdcall GdipGetImageWidth(void*, UINT*);
int __stdcall GdipGetImageHeight(void*, UINT*);
int __stdcall GdipDisposeImage(void*);
int __stdcall GdipBitmapLockBits(void*, const int*, UINT, int, void*);
int __stdcall GdipBitmapUnlockBits(void*, void*);
int __stdcall GdipCreateBitmapFromScan0(int, int, int, int, BYTE*, void**);
int __stdcall GdipSaveImageToFile(void*, const WCHAR*, const GUID*, const void*);

typedef struct {
    UINT w, h;
    int stride, fmt;
    void* p;
    UINT_PTR r;
} GpData;

static BYTE* img(const char* p, int* w, int* h) {
    static ULONG_PTR tok;
    if (!tok) {
        struct {
            UINT v;
            void* a;
            BOOL b, c;
        } s = {1};

        GdiplusStartup(&tok, &s, NULL);
    }
    WCHAR u[300];
    MultiByteToWideChar(CP_ACP, 0, p, -1, u, 300);
    void* b;
    if (GdipCreateBitmapFromFile(u, &b)) {
        printf("brak obrazu %s\n", p);
        exit(3);
    }
    GdipGetImageWidth(b, (UINT*)w);
    GdipGetImageHeight(b, (UINT*)h);
    int r[4] = {0, 0, *w, *h};
    GpData d;
    if (GdipBitmapLockBits(b, r, 1, 0x26200A, &d))
        exit(3);
    BYTE* o = malloc(*w * *h * 4);
    for (int y = 0; y < *h; y++)
        memcpy(o + y * *w * 4, (BYTE*)d.p + y * d.stride, *w * 4);
    GdipBitmapUnlockBits(b, &d);
    GdipDisposeImage(b);
    return o;
}

static void png(const char* p, BYTE* bgra, int w, int h) {
    static const GUID E = {0x557CF406, 0x1A04, 0x11D3, {0x9A, 0x73, 0, 0, 0xF8, 0x1E, 0xF3, 0x2E}};
    WCHAR u[300];
    void* b;
    MultiByteToWideChar(CP_ACP, 0, p, -1, u, 300);
    GdipCreateBitmapFromScan0(w, h, w * 4, 0x22009, bgra, &b);
    if (GdipSaveImageToFile(b, u, &E, NULL))
        printf("nie zapisano %s\n", p);
    GdipDisposeImage(b);
}
