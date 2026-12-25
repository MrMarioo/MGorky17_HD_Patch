#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
#include <stdarg.h>
#include <string.h>

static void logf_(const char* f, ...) {
    va_list a;
    va_start(a, f);
    vprintf(f, a);
    va_end(a);
    puts("");
}

#define logf logf_
#include "panel_code.h"
static BYTE big[0x200000];

int main(int c, char** v) {
    FILE* f = fopen(v[1], "rb");
    BYTE* x = (BYTE*)malloc(0x130000);
    DWORD pr;
    fread(x, 1, 0x130000, f);
    BYTE* m = (BYTE*)0x450000;
    if (big > m || big + sizeof big < m + 0xE0000) {
        printf("zly uklad %p\n", big);
        return 2;
    }
    VirtualProtect(big, sizeof big, PAGE_EXECUTE_READWRITE, &pr);
    memcpy(m, x + 0x50000, 0xE0000);
    BYTE* r = (BYTE*)0x45A7DA;
    BYTE old = *r;
    for (int k = 0; k < 2; k++) {
        if (k) {
            *r = old;
            patch_panel();
        }
        *r = 0xC3;
        *(BYTE*)0x524740 = 1;
        printf(k ? "PO: " : "PRZED: ");
        for (int i = 0; i < 4; i++) {
            ((void (*)(void))0x45A7CB)();
            printf("%d ", *(BYTE*)0x524740);
        }
        puts("");
    }
    return 0;
}
