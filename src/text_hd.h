// Sharp letters. The game draws its texts with 1-bit letters of about 10x14 pixels (0x434C00 in one colour, 0x434A00 as they are).
// Each letter is redrawn once from the same pixels as strokes of round lines and goes through the records of the sharp icons.
#pragma once
#define TX_S 4
#define TX_ATLAS 1024
#define TX_MAX 600

typedef struct {
    DWORD hash;
    int w, h, x, y;
} TxGlyph;

static HdFrame tx_f;
static TxGlyph tx_g[TX_MAX];
static int tx_on, tx_n, tx_x, tx_y, tx_row, tx_full;

static float tx_line(float px, float py, float ax, float ay, float bx, float by) {
    float dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l > 0 ? ((px - ax) * dx + (py - ay) * dy) / l : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    dx = ax + dx * t - px;
    dy = ay + dy * t - py;
    return dx * dx + dy * dy;
}

// Is the point inside the letter? Neighbouring pixels are joined by lines one pixel wide, four in a square are filled.
static int tx_in(const BYTE* m, int w, int h, float px, float py) {
#define TX_LIT(x, y) ((x) >= 0 && (y) >= 0 && (x) < w && (y) < h && m[(y) * w + (x)])
    int cx = (int)px, cy = (int)py;
    for (int y = cy - 2; y <= cy + 1; y++)
        for (int x = cx - 2; x <= cx + 1; x++) {
            int a = TX_LIT(x, y), b = TX_LIT(x + 1, y), c = TX_LIT(x, y + 1), d = TX_LIT(x + 1, y + 1);
            float X = x + .5f, Y = y + .5f, r = .27f;
            if (a && b && c && d && px >= X && px <= X + 1 && py >= Y && py <= Y + 1)
                return 1;
            if ((a && tx_line(px, py, X, Y, X, Y) < r) || (a && b && tx_line(px, py, X, Y, X + 1, Y) < r) ||
                (a && c && tx_line(px, py, X, Y, X, Y + 1) < r) ||
                (a && d && !b && !c && tx_line(px, py, X, Y, X + 1, Y + 1) < r) ||
                (b && c && !a && !d && tx_line(px, py, X + 1, Y, X, Y + 1) < r))
                return 1;
        }
    return 0;
#undef TX_LIT
}

static TxGlyph* tx_glyph(const BYTE* m, int w, int h) {
    DWORD k = 2166136261u;
    for (int i = 0; i < w * h; i++)
        k = (k ^ m[i]) * 16777619u;
    for (int i = 0; i < tx_n; i++)
        if (tx_g[i].hash == k && tx_g[i].w == w && tx_g[i].h == h)
            return &tx_g[i];
    int W = (w + 2) * TX_S, H = (h + 2) * TX_S;
    if (tx_x + W > TX_ATLAS) {
        tx_x = 0;
        tx_y += tx_row;
        tx_row = 0;
    }
    if (tx_n == TX_MAX || tx_y + H > TX_ATLAS) {
        tx_full = g_hd_frame;
        return NULL;
    }
    TxGlyph* g = &tx_g[tx_n++];
    g->hash = k;
    g->w = w;
    g->h = h;
    g->x = tx_x + TX_S;
    g->y = tx_y + TX_S;
    for (int y = 0; y < H; y++)
        for (int x = 0; x < W; x++) {
            int n = 0;
            for (int s = 0; s < 16; s++)
                n += tx_in(m, w, h, (x + (s % 4 + .5f) / 4) / TX_S - 1, (y + (s / 4 + .5f) / 4) / TX_S - 1);
            *(DWORD*)(tx_f.px + ((tx_y + y) * TX_ATLAS + tx_x + x) * 4) = (DWORD)(n * 255 / 16) << 24 | 0xFFFFFF;
        }
    tx_x += W;
    tx_row = max(tx_row, H);
    hd_release(&tx_f);
    return g;
}

// Letter: width, height, bytes per pixel, transparent value, pixels.
// c: colour in RGB565, or -1 when the letter carries its own.
static HdRec* tx_before(const int* cv, int x, int y, const BYTE* g, int c) {
    int w = *(const int*)g, h = *(const int*)(g + 4);
    int own = c < 0, bytes = *(const int*)(g + 8), key = *(const int*)(g + 12) & (bytes == 1 ? 0xFF : 0xFFFF);
    BYTE m[48 * 48];
    if (tx_full && tx_full != g_hd_frame) {
        tx_full = tx_n = tx_x = tx_y = tx_row = 0;
        memset(tx_f.px, 0, TX_ATLAS * TX_ATLAS * 4);
    }
    if (!tx_on || tx_full || !g_hd_on || cv[10] != 2 || bytes != (own ? 2 : 1) ||
        (BYTE*)(ULONG_PTR)cv[9] != HD_LOCKED || w < 1 || h < 1 || w > 48 || h > 48)
        return NULL;
    for (int i = 0; i < w * h; i++) {
        int p = own ? ((const WORD*)(g + 16))[i] : g[16 + i];
        m[i] = p != key;
        if (own && m[i]) {
            if (c >= 0 && c != p)
                return NULL;
            c = p;
        }
    }
    TxGlyph* q = tx_glyph(m, w, h);
    if (!q)
        return NULL;
    HdRec* r = hd_record(&tx_f, x + cv[3], y + cv[4], w, h, cv + 5, (BYTE*)(ULONG_PTR)cv[9], cv[2]);
    if (r) {
        r->u = q->x;
        r->v = q->y;
        r->tint = 0xFF000000 | (c >> 11 & 31) * 255 / 31 << 16 | (c >> 5 & 63) * 255 / 63 << 8 | (c & 31) * 255 / 31;
    }
    return r;
}

typedef void(__fastcall* TxTint_t)(int*, void*, int, int, const BYTE*, int);
typedef void(__fastcall* TxPlain_t)(int*, void*, int, int, const BYTE*);
static TxTint_t o_TxTint;
static TxPlain_t o_TxPlain;

static void __fastcall h_TxTint(int* cv, void* edx, int x, int y, const BYTE* g, int c) {
    HdRec* r = tx_before(cv, x, y, g, c & 0xFFFF);
    o_TxTint(cv, edx, x, y, g, c);
    if (r)
        hd_after(r);
}

static void __fastcall h_TxPlain(int* cv, void* edx, int x, int y, const BYTE* g) {
    HdRec* r = tx_before(cv, x, y, g, -1);
    o_TxPlain(cv, edx, x, y, g);
    if (r)
        hd_after(r);
}

// Bigger textures of the menu letters and of a different menu background, mod\litery_hd\*.3df, given to the game instead of those in its pack.
static struct {
    char name[32];
    BYTE* data;
    DWORD size;
    int used;
} tx_big[24];

static int tx_nbig;

static void tx_load(void) {
    char p[MAX_PATH];
    WIN32_FIND_DATAA fd;
    _snprintf(p, MAX_PATH, "%smod\\litery_hd\\*.3df", g_dir);
    HANDLE h = FindFirstFileA(p, &fd);
    if (h == INVALID_HANDLE_VALUE)
        return;
    do {
        DWORD n = fd.nFileSizeLow;
        _snprintf(p, MAX_PATH, "%smod\\litery_hd\\%s", g_dir, fd.cFileName);
        FILE* f = strlen(fd.cFileName) < sizeof tx_big[0].name ? fopen(p, "rb") : NULL;
        BYTE* b = f ? (BYTE*)malloc(n) : NULL;
        if (b && fread(b, 1, n, f) == n && n > 64 && !memcmp(b, "3df v", 5)) {
            strcpy(tx_big[tx_nbig].name, fd.cFileName);
            tx_big[tx_nbig].data = b;
            tx_big[tx_nbig++].size = n;
        } else {
            free(b);
            logf("NAPISY: zly plik %s", fd.cFileName);
        }
        if (f)
            fclose(f);
    } while (tx_nbig < _countof(tx_big) && FindNextFileA(h, &fd));
    FindClose(h);
    logf("NAPISY: tekstur liter menu %d", tx_nbig);
}

static int tx_file(const char* name, BYTE** p, DWORD* size) {
    if (!tx_nbig || _strnicmp(name, "gfx_3d\\textures\\", 16))
        return 0;
    for (int i = 0; i < tx_nbig; i++)
        if (!_stricmp(name + 16, tx_big[i].name)) {
            if (!tx_big[i].used++)
                logf("NAPISY: litery %s", tx_big[i].name);
            *p = tx_big[i].data;
            *size = tx_big[i].size;
            return 1;
        }
    return 0;
}

static void tx_drop(void) {
    hd_free();
    hd_release(&tx_f);
    for (int i = 0; i < g_nhd; i++)
        for (int k = 0; k < g_hd[i].n; k++)
            hd_release(&g_hd[i].f[k]);
}

static void install_text(void) {
    static const BYTE a[] = {0x83, 0xEC, 0x18, 0x8B, 0x54, 0x24, 0x24},
                      b[] = {0x83, 0xEC, 0x18, 0x8B, 0x44, 0x24, 0x24};
    char p[MAX_PATH];
    _snprintf(p, MAX_PATH, "%smod\\stare_napisy", g_dir);
    int off = GetFileAttributesA(p) != INVALID_FILE_ATTRIBUTES;
    logf("NAPISY: %s", off ? "zwykle (plik mod\\stare_napisy)" : "ostre");
    if (off || !o_HdLock || !o_HdUnlock || !o_HdPresent)
        return;
    tx_load();
    tx_f.w = tx_f.h = TX_ATLAS / TX_S;
    tx_f.scale = TX_S;
    tx_f.tw = tx_f.th = TX_ATLAS;
    tx_f.px = (BYTE*)calloc(TX_ATLAS * TX_ATLAS, 4);
    o_TxTint = (TxTint_t)inline_hook(0x434C00, a, sizeof a, (void*)h_TxTint, "napisy-kolor");
    o_TxPlain = (TxPlain_t)inline_hook(0x434A00, b, sizeof b, (void*)h_TxPlain, "napisy");
    tx_on = tx_f.px && o_TxTint;
    if (tx_on)
        g_hd_on = 1;
}
