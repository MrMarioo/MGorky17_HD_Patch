// One battle scene run through the game's own code: camera 0x42CE60, base matrix 0x44F150, model draw 0x44D200, weapon attachment 0x4293F0.
#pragma once
#include "../skin/game.h"
#include "../../../src/litvert.h"
#include "../skin/normals_now.h"
#define EXE "D:\\Steam\\steamapps\\common\\Gorky 17\\gorky17.exe"

typedef struct {
    GMesh m[16];
    int n, nb, nk;
    float *bones, *bnd, *cur;
    BYTE mo[0x80], *arr, *c13;
    float* piv;
    DWORD hdr[3];
} Model;

typedef struct {
    Model *M, *W;
    float pos[3], ang;
    int k;
    float t;
    int tex, wtex;
    DWORD pose[16];
    float bb[12];
    BYTE* fake;
    float sph[4];
    int grip;
} Actor;

typedef struct {
    const char *g17l, *bg;
    int persp;
    float front, back, view[3], aim[3], angle, amb, dir, scale;
    int W, H;
} Level;

static const Level LV_TRUCK = {"../01__port_truck.g17l", "../../tla/01__port_truck.jpg", 1, -28.8604f, -39.6723f,
    {2.218f, 19.701f, 37.807f}, {-3.424f, -0.664f, 8.785f}, 7.302f, .470588f, .784314f, 960, 720};
static const Level LV_HEAVY = {
    "../01__port_heavy.g17l", "../../tla/01__port_heavy.jpg", 0, 600, -600, {0}, {0}, 0, .392157f, .666667f, 0, 0};

static BYTE* slurp(const char* p, long* n) {
    FILE* f = fopen(p, "rb");
    if (!f) {
        printf("brak %s\n", p);
        exit(3);
    }
    fseek(f, 0, SEEK_END);
    *n = ftell(f);
    fseek(f, 0, SEEK_SET);
    BYTE* b = malloc(*n + 16);
    if (fread(b, 1, *n, f) != (size_t)*n)
        exit(3);
    fclose(f);
    return b;
}

static Model* mdl(const char* name) {
    char p[300];
    long n;
    Model* M = calloc(1, sizeof *M);
    BYTE* o = M->mo;
    G(o + 0x5C, float) = 1;
    _snprintf(p, 300, "../../../models/raw_all/gfx_3d/%s.msh", name);
    if (GetFileAttributesA(p) == INVALID_FILE_ATTRIBUTES)
        _snprintf(p, 300, "../../../models/orig_all/%s.msh", name);
    BYTE* b = slurp(p, &n);
    for (long q = 0; q + 8 <= n;) {
        DWORD sz = r32(b + q), t = r32(b + q + 4);
        BYTE* d = b + q + 8;
        if (!sz)
            break;
        if (t == 4 && M->n < 16) {
            BYTE *c4 = b + q, *c5 = c4 + r32(c4), *c6 = c5 + r32(c5), *c7 = c6 + r32(c6);
            M->m[M->n++] = g_mesh(c4, c5, c6, c7, 1);
        }
        if (t == 11)
            memcpy(o + 0x28, d, 12);
        if (t == 14)
            memcpy(o + 0x34, d, 12);
        if (t == 12)
            memcpy(o + 0x5C, d, 4);
        if (t == 1) {
            M->piv = malloc(sz);
            memcpy(M->piv, d + 4, sz - 12);
        }
        if (t == 13) {
            int c = r32(d);
            BYTE* r = d + 4;
            M->c13 = calloc(c + 1, 0x3C);
            for (int i = 0; i < c; i++) {
                int k = r32(r);
                BYTE* e = M->c13 + i * 0x3C;
                memcpy(e, r + 4, min(k, 31));
                memcpy(e + 0x20, r + 4 + k, 28);
                r += k + 32;
            }
        }
        q += sz;
    }
    free(b);
    M->arr = malloc(M->n * 0x88);
    for (int i = 0; i < M->n; i++)
        memcpy(M->arr + i * 0x88, M->m[i].o, 0x88);
    G(o + 0x20, int) = M->n;
    G(o + 0x24, void*) = M->arr;
    G(o + 0x58, void*) = M->piv;
    _snprintf(p, 300, "../../../models/_test_anim/pliki/%s.bfr", name);
    b = slurp(p, &n);
    M->nk = r32(b);
    M->nb = ((n - 4) / M->nk) / 48;
    M->bones = malloc(M->nk * M->nb * 48 + 4);
    memcpy(M->bones, b + 4, M->nk * M->nb * 48);
    M->bnd = malloc(M->nk * 24);
    memcpy(M->bnd, b + 4 + M->nk * M->nb * 48, M->nk * 24);
    free(b);
    G(o + 0x4C, void*) = M->bnd;
    M->cur = malloc(M->nb * 48 + 16);
    return M;
}

static void a_pose(Actor* a) {
    Model* M = a->M;
    M->hdr[2] = M->nb;
    a->pose[0] = (DWORD)M->hdr;
    a->pose[1] = (DWORD)M->cur;
    if (!M->nb)
        return;
    int i = a->k % M->nk, j = min(i + 1, M->nk - 1);
    g_lerp(M->bones + i * M->nb * 12, M->bones + j * M->nb * 12, M->cur, M->nb * 12, a->t);
}

static float tz_view[3];

// Parallel levels: 0x430BF0 looks the ground depth up in the level map; recorded frames show D3D depth 0.5 at the ground point under a model.
static float __cdecl my_height(const float* p) {
    const float* R = (const float*)0x620A28;
    float x = R[0] * p[0] + R[1] * p[1] + R[2] * p[2], y = -(R[3] * p[0] + R[4] * p[1] + R[5] * p[2]);
    if (x < 0 || y < 0 || x >= G(0x54C078, int) || y >= G(0x54C07C, int))
        return p[2];  // what the game does outside the map; its shadow light stands there
    return p[2] - (R[6] * p[0] + R[7] * p[1] + R[8] * p[2] + *(float*)0x620A20);
}

static __declspec(naked) void h_height(void) {
    __asm { mov eax, [esp + 4] }
    __asm {
        push eax
    }
    __asm { call my_height }
    __asm {
        add esp, 4
    }
    __asm { ret 4 }
}

static void g_camera(const Level* L, int w, int h, int sx, int sy) {
    G(0x5B88F4, int) = 1;
    G(0x5A5A90, BYTE) = (BYTE)L->persp;
    G(0x51CBB0, float) = L->front;
    G(0x51CBB4, float) = L->back;
    G(0x5A5A8C, float) = L->view[0];
    G(0x5A5A88, float) = L->view[1];
    G(0x5A5A84, float) = L->view[2];
    G(0x5A5A80, float) = L->aim[0];
    G(0x5A5A7C, float) = L->aim[1];
    G(0x5A5A78, float) = L->aim[2];
    G(0x5A5A74, float) = L->angle;
    G(0x51EC60, float) = L->scale > 0 ? L->scale : .0057f;
    G(0x5A5A64, float) = 0;
    G(0x5A5A94, float) = 0;
    G(0x5B8A24, int) = 0;
    G(0x54C068, int) = sx;
    G(0x54C06C, int) = sy;
    G(0x54C078, int) = w;
    G(0x54C07C, int) = h;
    g_jmp(0x430BF0, (void*)h_height);
    G(0x401F00, BYTE) = 0xC3;
    ((void(__cdecl*)(void))0x4219C0)();
    ((void(__cdecl*)(void))0x42CE60)();
}

static void w_attach(Actor* a) {
    if (!a->W || !a->M->c13)
        return;
    if (!a->fake)
        a->fake = calloc(1, 0x24600);
    BYTE *f = a->fake, *e = f + 0x32C8;
    G(f + 0x2458C, void*) = a->M->cur;
    G(f + 0x245C4, void*) = a->M->mo;
    G(f + 0x30D0, int) = 1;
    BYTE* h = a->M->c13;
    while (h[0] && strcmp((char*)h, a->grip ? "one_hand" : "two_hands"))
        h += 0x3C;
    if (!h[0])
        return;
    G(e, void*) = h;
    G(e + 4, void*) = a->W->mo;
    for (int i = 0; i < 3; i++)
        G(e + 0x24 + i * 16, float) = 1;
    G(e + 0x48, float) = 1;
}

static void a_base(Actor* a) {
    ((void(__cdecl*)(const float*, float, float))0x44F150)(a->pos, a->ang, G(0x51E21C, float));
}

static int __declspec(naked) __fastcall g_model(void* mo, void* edx, void* pose, int idx, int flat, int a0, int a1) {
    __asm { mov eax, 0x44D200 }
    __asm {
        jmp eax
    }
}

static int a_draw(Actor* a) {
    a_pose(a);
    a_base(a);
    int r = g_model(a->M->mo, 0, a->M->nb ? (void*)a->pose : NULL, a->k % a->M->nk, 0, 0, 100000);
    memcpy(a->sph, (void*)0x602120, 16);
    if (a->W) {
        w_attach(a);
        ((void(__fastcall*)(void*, void*))0x4293F0)(a->fake, 0);
    }
    return r;
}

static LONG WINAPI g_crash(EXCEPTION_POINTERS* e) {
    DWORD* s = (DWORD*)e->ContextRecord->Esp;
    char mn[260] = "?";
    HMODULE mh = NULL;
    if (GetModuleHandleExA(6, (char*)e->ExceptionRecord->ExceptionAddress, &mh))
        GetModuleFileNameA(mh, mn, 260);
    printf("AWARIA w %s+%lX, %08lX pod %08lX adres %08lX eax %08lX ecx %08lX, stos:", mn,
        (DWORD)e->ExceptionRecord->ExceptionAddress - (DWORD)mh, e->ExceptionRecord->ExceptionCode,
        (DWORD)e->ExceptionRecord->ExceptionAddress, (DWORD)e->ExceptionRecord->ExceptionInformation[1],
        e->ContextRecord->Eax, e->ContextRecord->Ecx);
    for (int i = 0; i < 200; i++)
        if (s[i] > 0x401000 && s[i] < 0x507000)
            printf(" %08lX", s[i]);
    printf("\n");
    for (DWORD q = 0x5B2A60; q < 0x5B2B00; q += 4)
        printf("%g%s", G(q, float), (q - 0x5B2A60) % 48 == 44 ? "\n" : " ");
    fflush(stdout);
    ExitProcess(50);
    return 0;
}
