// The game moves things 30 times a second and blends only the poses between two ticks. This blends positions, headings and the camera
// too: 0x420500 draws the world with the blended values, which are taken back before the next tick, so the game's logic never sees them.
#pragma once

#define MV_MAX 1024  // power of two
// The longest step still taken for a move, in units of the models (0x51E21C puts them into the world): people walk 25-35 a tick.
#define MV_STEP 200.0f
#define MV_STEP_SHOT 1600.0f
#define MV_STEP_CAM 160

typedef void(__cdecl* mv_call_t)(void);
static mv_call_t o_MvTick, o_MvWorld;

typedef struct {
    BYTE* o;
    DWORD tick;
    float was[4], now[4];
} MvObj;

typedef struct {
    int x, y;
    float zoom;
} MvCam;

static MvObj mv_ob[MV_MAX];
static MvCam mv_was, mv_now;

static struct {
    DWORD tick, t0;
    LONGLONG spent;
    int frames, moved, cuts, cam;
    float step;
} mv;

typedef struct {
    float* at[4];
    float v[4];
} MvPut;

typedef struct {
    BYTE* o;
    int box[4];
    float depth;
} MvBox;

static MvPut mv_put[MV_MAX];
static MvBox mv_box[MV_MAX];

// Where a class keeps its position and heading, told apart by the method that finds its box on the screen (vtable +0x5C).
static int mv_place(BYTE* o, float** at) {
    DWORD box = (*(DWORD**)o)[0x5C / 4];
    at[3] = NULL;
    if (box == 0x42A830) {
        at[0] = *(float**)(o + 0x2456C);
        at[1] = *(float**)(o + 0x24570);
        at[2] = *(float**)(o + 0x24574);
        at[3] = *(float**)(o + 0x2457C);
        return at[0] && at[1] && at[2] && at[3];
    }
    if (box == 0x4ADA90) {
        at[0] = *(float**)(o + 0x330);
        at[1] = *(float**)(o + 0x334);
        at[2] = *(float**)(o + 0x338);
        return at[0] && at[1] && at[2];
    }
    DWORD late = (*(DWORD**)o)[0x54 / 4];
    DWORD at0 = late == 0x4A60E0 ? 0x39C : late == 0x4CB710 ? 0x2D0 : box == 0x49B470 ? 0x2E0 : 0;
    for (int i = 0; i < 3 && at0; i++)
        at[i] = (float*)(o + at0) + i;
    return at0 ? 2 : 0;
}

static MvObj* mv_find(BYTE* o) {
    DWORD i = ((DWORD)o >> 4) * 2654435761u >> 22;
    for (int k = 0; k < 32; k++, i = (i + 1) & (MV_MAX - 1))
        if (mv_ob[i].o == o || mv.tick - mv_ob[i].tick > 1)
            return &mv_ob[i];
    return NULL;
}

static void mv_record(void) {
    float scale = *(float*)0x51E21C, limit[2] = {MV_STEP * scale, MV_STEP_SHOT * scale};
    mv.tick++;
    for (BYTE* o = *(BYTE**)0x5A5BC8; o; o = *(BYTE**)(o + 0x2C0)) {
        float* at[4];
        int kind;
        if (!*(int*)(o + 0x5C) || !(kind = mv_place(o, at)))
            continue;
        MvObj* m = mv_find(o);
        if (!m)
            continue;
        int known = m->o == o && m->tick == mv.tick - 1;
        memcpy(m->was, m->now, sizeof m->was);
        for (int i = 0; i < 4; i++)
            m->now[i] = at[i] ? *at[i] : 0;
        float dx = m->now[0] - m->was[0], dy = m->now[1] - m->was[1], dz = m->now[2] - m->was[2];
        float d = known ? sqrtf(dx * dx + dy * dy + dz * dz) : 0;
        if (!known || !(d < limit[kind - 1])) {
            mv.cuts += known;
            memcpy(m->was, m->now, sizeof m->was);
        } else if (d > mv.step)
            mv.step = d;
        m->o = o;
        m->tick = mv.tick;
    }
    mv_was = mv_now;
    mv_now.x = *(int*)0x54C068;
    mv_now.y = *(int*)0x54C06C;
    mv_now.zoom = *(float*)0x51EC6C;
    if (abs(mv_now.x - mv_was.x) > MV_STEP_CAM || abs(mv_now.y - mv_was.y) > MV_STEP_CAM)
        mv_was = mv_now;
}

static void __cdecl h_MvTick(void) {
    o_MvTick();
    mv_record();
}

static void mv_camera(MvCam c) {
    *(int*)0x54C068 = c.x;
    *(int*)0x54C06C = c.y;
    *(float*)0x51EC6C = c.zoom;
    ((void(__fastcall*)(void*, void*, float, int))0x4301A0)((void*)0x54C010, 0, c.zoom, 1);
    ((void(__cdecl*)(void))0x42CE60)();
}

#ifdef MOTION
static void mv_trace(float f) {
    static FILE* h;
    static LONGLONG q0;
    LARGE_INTEGER t, q;
    if (!h)
        h = fopen("motion.txt", "w");
    QueryPerformanceCounter(&t);
    QueryPerformanceFrequency(&q);
    if (!q0)
        q0 = t.QuadPart;
    float* at[4];
    static float sc;
    if (sc != *(float*)0x51E21C)
        logf("RUCH: skala modeli %g", sc = *(float*)0x51E21C);
    fprintf(h, "%.2f %lu %.3f %d %d %.3f", (t.QuadPart - q0) * 1000.0 / q.QuadPart, mv.tick, f, *(int*)0x54C068,
        *(int*)0x54C06C, *(float*)0x51EC6C);
    int n = 0;
    for (BYTE* o = *(BYTE**)0x5A5BC8; o && n < 6; o = *(BYTE**)(o + 0x2C0))
        if (*(int*)(o + 0x5C) && (*(DWORD**)o)[0x5C / 4] == 0x42A830 && mv_place(o, at)) {
            n++;
            fprintf(h, " %06lX %.2f %.2f %.2f %.3f", (DWORD)o & 0xFFFFFF, *at[0], *at[1], *at[2], *at[3]);
        }
    for (BYTE* o = *(BYTE**)0x5A5BC8; o; o = *(BYTE**)(o + 0x2C0))
        if (*(int*)(o + 0x5C) && (*(DWORD**)o)[0x5C / 4] == 0x49B470 && mv_place(o, at))
            fprintf(h, " P%05lX %.2f %.2f %.2f 0", (DWORD)o & 0xFFFFF, *at[0], *at[1], *at[2]);
    static int burn = -1;
    if (burn < 0) {
        char p[MAX_PATH];
        _snprintf(p, MAX_PATH, "%smod\\burn.txt", g_dir);
        burn = GetFileAttributesA(p) != INVALID_FILE_ATTRIBUTES;
    }
    for (BYTE* o = *(BYTE**)0x5A5BC8; o && burn; o = *(BYTE**)(o + 0x2C0))
        if (*(int*)(o + 0x5C) && (*(DWORD**)o)[0x5C / 4] == 0x42A830)
            *(int*)(o + 0x248DC) = 3;
    fprintf(h, "\n");
}
#endif

// The shorter way round.
static float mv_turn(float a, float b) {
    float d = fmodf(b - a, 6.2831853f);
    return d > 3.1415927f ? d - 6.2831853f : d < -3.1415927f ? d + 6.2831853f : d;
}

static void __cdecl h_MvWorld(void) {
    float f = *(float*)0x535868;
    LARGE_INTEGER a, b, q;
    QueryPerformanceCounter(&a);
    int n = 0, nb = 0, cam = 0;
    mv.frames++;
    if (f >= 0 && f < 1) {
        for (BYTE* o = *(BYTE**)0x5A5BC8; o && n < MV_MAX; o = *(BYTE**)(o + 0x2C0)) {
            MvPut* p = &mv_put[n];
            if (!*(int*)(o + 0x5C) || !mv_place(o, p->at))
                continue;
            MvObj* m = mv_find(o);
            if (!m || m->o != o || m->tick != mv.tick || !memcmp(m->was, m->now, sizeof m->was))
                continue;
            int same = 1;
            for (int i = 0; i < 4; i++)
                if (p->at[i])
                    same &= (p->v[i] = *p->at[i]) == m->now[i];
            if (!same)
                continue;
            for (int i = 0; i < 3; i++)
                *p->at[i] = m->was[i] + (m->now[i] - m->was[i]) * f;
            if (p->at[3])
                *p->at[3] = m->now[3] - mv_turn(m->was[3], m->now[3]) * (1 - f);
            n++;
        }
        MvCam c = mv_now;
        if (memcmp(&mv_was, &mv_now, sizeof c) && *(int*)0x54C068 == mv_now.x && *(int*)0x54C06C == mv_now.y &&
            *(float*)0x51EC6C == mv_now.zoom) {
            // Keeps the goal inside the map, as the drawing would.
            mv_camera(mv_now);
            mv_now.x = *(int*)0x54C068;
            mv_now.y = *(int*)0x54C06C;
            c.x = mv_was.x + (int)floorf((mv_now.x - mv_was.x) * f + 0.5f);
            c.y = mv_was.y + (int)floorf((mv_now.y - mv_was.y) * f + 0.5f);
            c.zoom = mv_was.zoom + (mv_now.zoom - mv_was.zoom) * f;
            mv_camera(c);
            cam = 1;
        }
        for (BYTE* o = n || cam ? *(BYTE**)0x5A5BC8 : NULL; o && nb < MV_MAX; o = *(BYTE**)(o + 0x2C0)) {
            DWORD box = (*(DWORD**)o)[0x5C / 4];
            if (!*(int*)(o + 0x5C) || (box != 0x42A830 && box != 0x4ADA90 && box != 0x49B470))
                continue;
            MvBox* k = &mv_box[nb++];
            k->o = o;
            memcpy(k->box, o + 0x64, sizeof k->box);
            if (box == 0x42A830)
                k->depth = *(float*)(o + 0x325C);
            ((void(__fastcall*)(void*, void*))box)(o, 0);
        }
    }
    QueryPerformanceCounter(&b);
    mv.spent += b.QuadPart - a.QuadPart;
#ifdef MOTION
    mv_trace(f);
#endif
    o_MvWorld();
    QueryPerformanceCounter(&a);
    for (int i = 0; i < nb; i++) {
        memcpy(mv_box[i].o + 0x64, mv_box[i].box, sizeof mv_box[i].box);
        if ((*(DWORD**)mv_box[i].o)[0x5C / 4] == 0x42A830)
            *(float*)(mv_box[i].o + 0x325C) = mv_box[i].depth;
    }
    while (n--) {
        for (int i = 0; i < 4; i++)
            if (mv_put[n].at[i])
                *mv_put[n].at[i] = mv_put[n].v[i];
        mv.moved++;
    }
    if (cam) {
        mv_camera(mv_now);
        mv.cam++;
    }
    QueryPerformanceCounter(&b);
    mv.spent += b.QuadPart - a.QuadPart;
    DWORD t = GetTickCount();
    if (t - mv.t0 >= 5000) {
        QueryPerformanceFrequency(&q);
        if (mv.moved || mv.cam)
            logf(
                "RUCH: 5 s: klatek %d, z ruchem kamery %d, obiektow w ruchu %.2f na klatke, najdluzszy krok %.1f, skokow %d, %.3f ms",
                mv.frames, mv.cam, (float)mv.moved / mv.frames, mv.step, mv.cuts,
                mv.spent * 1000.0 / q.QuadPart / mv.frames);
        mv.frames = mv.cam = mv.moved = mv.cuts = 0;
        mv.step = 0;
        mv.spent = 0;
        mv.t0 = t;
    }
}

static void motion_install(void) {
    char p[MAX_PATH];
    _snprintf(p, MAX_PATH, "%smod\\stary_ruch", g_dir);
    if (GetFileAttributesA(p) != INVALID_FILE_ATTRIBUTES) {
        logf("RUCH: 30 krokow na sekunde (plik mod\\stary_ruch)");
        return;
    }
    static const BYTE tick[5] = {0xA0, 0x76, 0xC3, 0x54, 0x00}, world[5] = {0xA1, 0x7C, 0x27, 0x59, 0x00};
    o_MvWorld = (mv_call_t)inline_hook(0x420500, world, 5, (void*)h_MvWorld, "ruch-klatka");
    if (o_MvWorld)
        o_MvTick = (mv_call_t)inline_hook(0x406000, tick, 5, (void*)h_MvTick, "ruch-krok");
}
