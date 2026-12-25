// Scene file reader and the game's light table, shared by test.c and dgv.c. The includer provides texid(name).
#pragma once
static int texid(const char* n);
static int sx, sy, first;
static float zoom = 1;
static RtDyn dyn[4];
static int nd, W3 = 1920, H3 = 1440;
static WORD bg565[640 * 480];
static Actor act[8];
static int na, przez_gre = -1;  // przez_gre: this actor is drawn by the game, the module only casts its shadow

static void lights(const float* sph) {
    BYTE* t = (BYTE*)0x612A00;
    for (int l = 0; l < rt.nl; l++) {
        float* o = (float*)(t + (first + l) * 0x30);
        RtLight* L = &rt.L[l];
        float mx = max(L->c[0], max(L->c[1], L->c[2])),
              s = (L->m > 8 ? 1.f : L->m / 8.f) / mx * .9f * (sph ? rt_model(l, sph) : 1);
        memset(o, 0, 0x30);
        for (int j = 0; j < 3; j++) {
            o[3 + j] = L->c[j] * s;
            o[8 + j] = L->p[j];
        }
        o[11] = L->r;
    }
    for (int i = 0; i < nd; i++) {
        float* o = (float*)(t + (first + rt.nl + i) * 0x30);
        memset(o, 0, 0x30);
        for (int j = 0; j < 3; j++) {
            o[3 + j] = dyn[i].C[j] * 3.5f * dyn[i].K * dyn[i].M;
            o[8 + j] = dyn[i].P[j];
        }
        o[11] = dyn[i].R;
    }
    G(0x61EA00, int) = first + rt.nl + nd;
}

static float g_amb[3], g_dir[3];

static void lts(const char* p) {
    FILE* f = fopen(p, "r");
    char s[400];
    float a[7];
    int n = 0;
    if (!f) {
        printf("brak %s\n", p);
        exit(3);
    }
    while (fgets(s, 400, f)) {
        if (sscanf(s, "pos: %f,%f,%f, color: %f,%f,%f, range: %f", a, a + 1, a + 2, a + 3, a + 4, a + 5, a + 6) == 7) {
            float* o = (float*)((BYTE*)0x612A00 + n++ * 0x30);
            memset(o, 0, 0x30);
            memcpy(o + 3, a + 3, 12);
            memcpy(o + 8, a, 12);
            o[11] = a[6];
        }
        sscanf(s, "ambient=%f,%f,%f", g_amb, g_amb + 1, g_amb + 2);
        sscanf(s, "directionalColor=%f,%f,%f", g_dir, g_dir + 1, g_dir + 2);
    }
    fclose(f);
    first = n;
}

static const Level* scena_czytaj(const char* path, int* az) {
    FILE* f = fopen(path, "r");
    char s[600];
    const Level* L = NULL;
    if (!f)
        return NULL;
    while (fgets(s, 600, f)) {
        char k[32] = "", a[64], b[64], c[64], d[64];
        float v[12];
        if (s[0] == '#' || sscanf(s, "%31s", k) != 1)
            continue;
        const char* r = s + strlen(k);
        if (!strcmp(k, "plansza")) {
            sscanf(r, "%63s %d %d %f", a, &sx, &sy, &zoom);
            L = !strcmp(a, "truck") ? &LV_TRUCK : &LV_HEAVY;
            if (!rt_init(L->g17l))
                return NULL;
            lts(L == &LV_TRUCK ? "../../dat_truck/01__port_truck.lts" : "../../dat_heavy/01__port_heavy.lts");
            G(0x51EC6C, float) = zoom;
            g_camera(L, rt.w, rt.h, sx, sy);
            for (int i = 0; i < rt.nl; i++) {
                float o[3];
                rt_proj(rt.L[i].p, o);
                printf("lampa %d swiat %.0f %.0f %.0f tlo %.0f %.0f m %.1f r %.0f s %.1f kierunek %.2f %.2f %.2f\n", i,
                    rt.L[i].p[0], rt.L[i].p[1], rt.L[i].p[2], o[0], o[1], rt.L[i].m, rt.L[i].r, rt.L[i].s, rt.L[i].d[0],
                    rt.L[i].d[1], rt.L[i].d[2]);
            }
        }
        if (!strcmp(k, "postac") || !strcmp(k, "wswiecie")) {
            int wo = k[0] == 'w';
            Actor* q = &act[na];
            int n = sscanf(r, "%63s %63s %d %f %f %f %63s %63s", a, b, &q->k, v, v + 1, v + 2, c, d);
            if (n < 6)
                return NULL;
            q->M = mdl(a);
            q->tex = texid(b);
            if (n == 8) {
                q->W = mdl(c);
                q->wtex = texid(d);
            }
            float p[3], e[3];
            rt_unproj(v[0], v[1], rt.orto ? 0 : -.8f, p);
            rt_unproj(v[0], v[1], rt.orto ? 100 : -1.f, e);
            float t = (rt.gz - p[2]) / (e[2] - p[2]);
            for (int i = 0; i < 3; i++)
                q->pos[i] = p[i] + (e[i] - p[i]) * t;
            if (wo) {
                q->pos[0] = v[0];
                q->pos[1] = v[1];
                q->pos[2] = rt.gz;
            }
            q->ang = v[2];
            for (int i = 0; i < q->M->n; i++)
                G(q->M->arr + i * 0x88 + 0x6C, int) = q->tex;
            if (q->W)
                for (int i = 0; i < q->W->n; i++)
                    G(q->W->arr + i * 0x88 + 0x6C, int) = q->wtex;
            {
                float o[3];
                rt_proj(q->pos, o);
                printf(
                    "postac %s swiat %.0f %.0f %.0f tlo %.0f %.0f\n", a, q->pos[0], q->pos[1], q->pos[2], o[0], o[1]);
            }
            na++;
        }
        if (!strcmp(k, "blysk") && sscanf(r, "%f %f %f %f", v, v + 1, v + 2, v + 3) == 4) {
            RtDyn* D = &dyn[0];
            memcpy(D->P, v, 12);
            D->K = v[3];
            D->M = 1.6f;
            D->R = 1300;
            D->C[0] = 1;
            D->C[1] = .72f;
            D->C[2] = .42f;
            if (nd < 1)
                nd = 1;
            memcpy(rt_flP, v, 12);
            rt_flK = v[3];
            rt_flM = 1.6f;
            rt_flR = 1300;
            memcpy(RT_FLC, D->C, 12);
        }
        if (!strcmp(k, "ogien") && sscanf(r, "%f %f %f %f", v, v + 1, v + 2, v + 3) == 4) {
            RtDyn* D = &dyn[max(nd, 1)];
            memcpy(D->P, v, 12);
            D->K = v[3];
            D->M = .7f;
            D->R = 650;
            D->C[0] = 1;
            D->C[1] = .6f;
            D->C[2] = .25f;
            rt_og[max(nd, 1) - 1] = *D;
            nd = max(nd, 1) + 1;
        }
        if (!strcmp(k, "lampa") && sscanf(r, "%f %f %f %f %f", v, v + 1, v + 2, v + 3, v + 4) == 5) {
            int i = (int)v[0];
            memcpy(rt.L[i].p, v + 1, 12);
            rt.L[i].m = v[4];
            rt.L[i].g = 0;
            memset(rt.L[i].d, 0, 12);
        }
        if (!strcmp(k, "bezlamp"))
            rt.nl = 0;
        if (!strcmp(k, "przez_gre"))
            sscanf(r, "%d", &przez_gre);
        if (!strcmp(k, "aktor_a"))
            sscanf(r, "%d", az);
    }
    fclose(f);
    return L;
}
