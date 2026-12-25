// Checks run by dgv.c. One picture per way of drawing the same scene, compared sample by sample.
static void level(int lamps) {
    memset(&rl, 0, sizeof rl);
    memcpy(rl.M, rt.M, 36);
    memcpy(rl.T, rt.T, 12);
    rl.S = rt.S;
    rl.za = rt.za;
    rl.zb = rt.zb;
    rl.orto = rt.orto;
    rl.csx = rt.csx;
    rl.csy = rt.csy;
    rl.w = rt.w;
    rl.h = rt.h;
    rl.dep = rt.dep;
    rl.nl = lamps ? rt.nl : 0;
    for (int l = 0; l < rl.nl; l++) {
        RtLight* A = &rt.L[l];
        RyLamp* o = &rl.L[l];
        float mx = max(A->c[0], max(A->c[1], A->c[2]));
        memcpy(o->p, A->p, 12);
        o->r = A->r;
        for (int k = 0; k < 3; k++)
            o->c[k] = A->c[k] / mx;
        o->src = A->s;
        memcpy(o->d, A->d, 12);
        o->c0 = A->c0;
        o->c1 = A->c1;
        o->m = A->m;
        o->cien = A->cien;
    }
    CK(ry_init(g_dev, &rl));
}

static int prepare(float amb) {
    RyCam c;
    cam_game(&c);
    for (int k = 0; k < 3; k++) {
        c.amb[k] = amb;
        c.dir[k] = 0;
    }
    RyDyn d[4];
    int n = 0;
    if (ry.lv.nl)
        for (; n < nd; n++) {
            memset(&d[n], 0, sizeof *d);
            memcpy(d[n].p, dyn[n].P, 12);
            d[n].r = dyn[n].R;
            for (int k = 0; k < 3; k++)
                d[n].c[k] = dyn[n].C[k] * 3.5f * dyn[n].K * dyn[n].M;
            d[n].src = 3;
        }
    ry_begin(&c, d, n);
    for (int m = 0; m < nmo; m++)
        for (int k = 0; k < mo[m].n; k++)
            mo[m].id[k] = ry_add(mo[m].arr + k * 0x88, mo[m].bones, mo[m].nb, mo[m].top, mo[m].topt, mo[m].act, 0);
    HRESULT hr = ry_prepare(g_ctx, &rh.vp);
    if (FAILED(hr))
        printf("ry_prepare %08lX\n", hr);
    return SUCCEEDED(hr);
}

static void game_actor(int i) {
    cur_act = i;
    a_draw(&act[i]);
}

static void our_actor(int i, int opis) {
    for (int m = 0; m < nmo; m++)
        if (mo[m].act == i && !ours(m, opis))
            printf("model %d nie narysowany\n", m);
}

static void begin(int zwall) {
    MSG m;
    while (PeekMessageA(&m, NULL, 0, 0, PM_REMOVE))
        DispatchMessageA(&m);
    lock_fill(bk, bg565);
    for (int i = 0; i < 640 * 480; i++)
        z16[i] = zwall && (i % 640) / 16 & 1 ? (WORD)zwall : 0xFFFF;
    if (zwall)
        lock_fill(zb, z16);
    else {
        DDBLTFX fx;
        memset(&fx, 0, sizeof fx);
        fx.dwSize = sizeof fx;
        fx.dwFillDepth = 0xFFFF;
        CK(IDirectDrawSurface4_Blt(zb, NULL, NULL, NULL, DDBLT_DEPTHFILL | DDBLT_WAIT, &fx));
    }
    CK(IDirect3DDevice3_BeginScene(dev));
    ((void(__cdecl*)(void))0x406CD0)();
    ((void(__cdecl*)(int))0x408A50)(0);
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_CULLMODE, D3DCULL_NONE);
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ZENABLE, !getenv("BEZZ"));
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ZWRITEENABLE, 1);
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_ZFUNC, D3DCMP_LESSEQUAL);
    IDirect3DDevice3_SetRenderState(dev, D3DRENDERSTATE_SHADEMODE, D3DSHADE_GOURAUD);
    G(0x51C9D4, int) = -2;
}

static BYTE* end(const char* name) {
    probe(-1, 0);
    D3D11_TEXTURE2D_DESC d;
    BYTE* p = grab(&d);
    if (name) {
        char f[200];
        _snprintf(f, 200, "wynik/dgv_%s.png", name);
        png(f, p, d.Width, d.Height);
    }
    CK(IDirect3DDevice3_EndScene(dev));
    return p;
}

static void cmp(const char* what, const BYTE* a, const BYTE* b, const BYTE* bg, int W, int H) {
    int n = 0, in = 0, e8 = 0, e32 = 0, i32 = 0;
    double s = 0, sa = 0, sb = 0;
    for (int y = 1; y < H - 1; y++)
        for (int x = 1; x < W - 1; x++) {
            int i = y * W + x, m = 0;
            for (int k = 0; k < 3; k++)
                m |= a[i * 4 + k] != bg[i * 4 + k] || b[i * 4 + k] != bg[i * 4 + k];
            if (!m)
                continue;
            n++;
            int q = 1;
            for (int dy = -1; dy <= 1; dy++)
                for (int dx = -1; dx <= 1; dx++) {
                    int j = i + dy * W + dx, w = 0;
                    for (int k = 0; k < 3; k++)
                        w |= a[j * 4 + k] != bg[j * 4 + k];
                    q &= w;
                }
            in += q;
            int e = 0;
            for (int k = 0; k < 3; k++) {
                int d = abs(a[i * 4 + k] - b[i * 4 + k]);
                e = max(e, d);
                s += d / 3.;
                sa += a[i * 4 + k];
                sb += b[i * 4 + k];
            }
            e8 += e > 8;
            e32 += e > 32;
            i32 += q && e > 32;
        }
    printf(
        "%s: %d pikseli modeli, sredni blad %.3f/255, jasnosc nasza/gry %.4f, z bledem >8: %.2f%%, >32: %.3f%% (wewnatrz sylwetki %.3f%%)\n",
        what, n, n ? s / n : 0, sa ? sb / sa : 0, 100. * e8 / max(n, 1), 100. * e32 / max(n, 1),
        100. * i32 / max(in, 1));
}

// Share of the game's samples whose depth ours equals after an offset of o depth steps: our mesh is drawn black over the lit game picture with the test EQUAL.
static void depth_check(const BYTE* all, const BYTE* bg, int W, int H) {
    D3D11_DEPTH_STENCIL_DESC z = {TRUE, D3D11_DEPTH_WRITE_MASK_ZERO, D3D11_COMPARISON_EQUAL};
    ID3D11DepthStencilState* eq;
    CK(ID3D11Device_CreateDepthStencilState(g_dev, &z, &eq));
    ID3D11RasterizerState* keep = ry.rcull;
    double got = 0;
    for (int o = -2; o <= 2; o++) {
        D3D11_RASTERIZER_DESC r = {D3D11_FILL_SOLID, D3D11_CULL_BACK, TRUE, o, 0, 0, TRUE, FALSE, TRUE, FALSE};
        CK(ID3D11Device_CreateRasterizerState(g_dev, &r, &ry.rcull));
        prepare(0);
        begin(0);
        for (int i = 0; i < na; i++)
            game_actor(i);
        probe(0, 0);
        RyState s;
        ry_save(g_ctx, &s);
        ID3D11DeviceContext_OMSetDepthStencilState(g_ctx, eq, 0);
        for (int m = 0; m < nmo; m++)
            for (int k = 0; k < mo[m].n; k++)
                ry_draw(g_ctx, mo[m].id[k], &rh.vp, 0);
        ry_restore(g_ctx, &s);
        BYTE* p = end(NULL);
        double num = 0, den = 0;
        for (int i = 0; i < W * H; i++) {
            int a = all[i * 4] + all[i * 4 + 1] + all[i * 4 + 2], g = bg[i * 4] + bg[i * 4 + 1] + bg[i * 4 + 2],
                b = p[i * 4] + p[i * 4 + 1] + p[i * 4 + 2];
            if (abs(a - g) < 24 || a < 60)
                continue;
            den += a;
            num += a - b;
        }
        printf("glebia rowna przy przesunieciu %+d: %.2f%%\n", o, 100 * num / den);
        got += num / den;
        free(p);
        ID3D11RasterizerState_Release(ry.rcull);
    }
    printf("glebia w granicach 2 krokow D16: %.2f%%\n", got * 100);
    ry.rcull = keep;
    ID3D11DepthStencilState_Release(eq);
}

// The whole path of the hook: the actors are drawn twice by the same calls, first only noted, then drawn by the module or, after a failure, by the game.
static int fcmp(const void* a, const void* b);

static void hak_check(const BYTE* g, const BYTE* bg, int W, int H) {
    static BYTE tr[16];
    DWORD op;
    memcpy(tr, (void*)0x44D200, 7);
    tr[7] = 0xE9;
    *(int*)(tr + 8) = (int)(0x44D207 - (DWORD)(tr + 12));
    VirtualProtect(tr, 16, PAGE_EXECUTE_READWRITE, &op);
    rh.orig = (RhModel)tr;
    g_jmp(0x44D200, h_Model);
    memset((void*)0x44D205, 0x90, 2);
    static const char* n[6] = {"hak: wszystko", "hak: postac 0 z nakladka, rysuje gra", "hak: awaria w polowie klatki",
        "hak: kamera zmieniona po zebraniu", "hak: rozmiar celu nieznany", "hak: rozmiar celu zmieniony"};
    D3D11_VIEWPORT vp = rh.vp;
    for (int t = 0; t < 6; t++) {
        rh.dead = 0;
        if (t > 3)
            rh.vp.Width = t == 4 ? 0.f : vp.Width + 160;
        rh_begin(NULL, 0);
        for (int i = 0; i < na; i++) {
            if (t == 1 && !i)
                G(0x5B8924, int) = 0x40E6D0;
            game_actor(i);
            G(0x5B8924, int) = 0;
            rh.grp++;
        }
        int ok = rh_end(), cast = 0;
        for (int i = 0; i < ry.nd_; i++)
            cast += ry.d[i].flags & RY_CAST;
        if (!t)
            for (int i = 0; i < rh.n; i++)
                printf("kula modelu %d: %.0f %.0f %.0f r %.0f\n", i, rh.it[i].sph[0], rh.it[i].sph[1], rh.it[i].sph[2],
                    rh.it[i].sph[3]);
        begin(0);
        if (t == 3)
            rh.cam.sx += 1;
        for (int i = 0; i < na; i++) {
            if (t == 2 && i)
                rh.dead = 1;
            if (t == 1 && !i)
                G(0x5B8924, int) = 0x40E6D0;
            game_actor(i);
            G(0x5B8924, int) = 0;
        }
        BYTE* p = end(t ? NULL : "hak");
        if (memcmp(&rh.vp, &vp, sizeof vp) || rh.dead != (t == 2))
            puts("ZLE: rozmiar celu lub stan modulu");
        printf("przygotowanie %d, modeli %d, siatek tylko do cienia %d, narysowal modul %d, gra %d; ", ok, rh.n, cast,
            rh.ours, rh.game);
        cmp(n[t], g, p, bg, W, H);
        free(p);
    }
    // The game changes the zoom after the models were collected: that frame is the game's, the next one ours.
    {
        float z0 = G(0x51EC6C, float), z1 = z0 > 1 ? 1 : 1.25f;
        rh.dead = 0;
        rh_begin(NULL, 0);
        for (int i = 0; i < na; i++) {
            game_actor(i);
            rh.grp++;
        }
        rh_end();
        G(0x51EC6C, float) = z1;
        ((void(__cdecl*)(void))0x42CE60)();
        BYTE* p[3];
        for (int f = 0; f < 3; f++) {
            if (f == 1) {
                rh_begin(NULL, 0);
                for (int i = 0; i < na; i++) {
                    game_actor(i);
                    rh.grp++;
                }
                rh_end();
            }
            if (f == 2)
                rh.mode = 0;
            begin(0);
            for (int i = 0; i < na; i++)
                game_actor(i);
            p[f] = end(NULL);
            if (f < 2)
                printf("zoom %.2f -> %.2f, klatka %d: modul %d, gra %d\n", z0, z1, f, rh.ours, rh.game);
        }
        cmp("hak: zoom zmieniony po zebraniu", p[2], p[0], bg, W, H);
        cmp("hak: nastepna klatka", p[2], p[1], bg, W, H);
        for (int f = 0; f < 3; f++)
            free(p[f]);
        G(0x51EC6C, float) = z0;
        ((void(__cdecl*)(void))0x42CE60)();
    }
    // A mesh without a texture.
    {
        DWORD* tx = (DWORD*)(G((BYTE*)act[0].M->mo + 0x24, BYTE*) + 0x6C);
        DWORD o = *tx;
        *tx = ~0u;
        BYTE* p[2];
        for (int f = 0; f < 2; f++) {
            rh.mode = 0;
            if (f) {
                rh_begin(NULL, 0);
                for (int i = 0; i < na; i++) {
                    game_actor(i);
                    rh.grp++;
                }
                rh_end();
            }
            begin(0);
            for (int i = 0; i < na; i++)
                game_actor(i);
            p[f] = end(NULL);
        }
        printf("bez tekstury: modul %d, gra %d, wylaczony %d\n", rh.ours, rh.game, rh.dead);
        cmp("hak: siatka bez tekstury", p[0], p[1], bg, W, H);
        free(p[0]);
        free(p[1]);
        *tx = o;
    }
    {
        static double t[60];
        for (int f = 0; f < 60; f++) {
            double a = now();
            rh_begin(NULL, 0);
            for (int i = 0; i < na; i++) {
                game_actor(i);
                rh.grp++;
            }
            rh_end();
            double b = now();
            begin(0);
            double c = now();
            for (int i = 0; i < na; i++)
                game_actor(i);
            t[f] = now() - c + b - a;
            free(end(NULL));
        }
        qsort(t, 60, 8, fcmp);
        printf("CPU calej drogi haka: min %.3f mediana %.3f ms\n", t[0], t[30]);
    }
    memcpy((void*)0x44D200, o_model, 16);
    rh.dead = rh.mode = 0;
}

static int fcmp(const void* a, const void* b) {
    double d = *(double*)a - *(double*)b;
    return d < 0 ? -1 : d > 0;
}

static ID3D11Query* tq[8];

static void stamp(int n) {
    if (tq[n + 1])
        ID3D11DeviceContext_End(g_ctx, (ID3D11Asynchronous*)tq[n + 1]);
}

// Private targets of the size the game has with 3x resolution and 4x MSAA; in a window dgVoodoo keeps 640 x 480.
static void big_target(void) {
    D3D11_TEXTURE2D_DESC t = {1920, 1440, 1, 1, DXGI_FORMAT_R8G8B8A8_TYPELESS, {4, 0}, 0, D3D11_BIND_RENDER_TARGET};
    ID3D11Texture2D* x;
    CK(ID3D11Device_CreateTexture2D(g_dev, &t, NULL, &x));
    D3D11_RENDER_TARGET_VIEW_DESC r = {DXGI_FORMAT_R8G8B8A8_UNORM, D3D11_RTV_DIMENSION_TEXTURE2DMS};
    CK(ID3D11Device_CreateRenderTargetView(g_dev, (ID3D11Resource*)x, &r, &duzy.rtv));
    ID3D11Texture2D_Release(x);
    t.Format = DXGI_FORMAT_D16_UNORM;
    t.BindFlags = D3D11_BIND_DEPTH_STENCIL;
    CK(ID3D11Device_CreateTexture2D(g_dev, &t, NULL, &x));
    CK(ID3D11Device_CreateDepthStencilView(g_dev, (ID3D11Resource*)x, NULL, &duzy.dsv));
    ID3D11Texture2D_Release(x);
    D3D11_VIEWPORT v = {.5f, .5f, 1920, 1440, 0, 1};
    duzy.vp = v;
}

static void profil(void) {
    static const DWORD at[4] = {0x40E6D0, 0x47E780, 0x4C65B0, 0x446E10};
    static const char* n[5] = {"calosc", "bez D3D", "i bez swiatla", "i bez skinningu", "i bez skladania"};
    BYTE o[4][5];
    for (int p = 0; p < 5; p++) {
        if (p) {
            BYTE* q = (BYTE*)at[p - 1];
            memcpy(o[p - 1], q, 5);
            if (p == 3) {
                q[0] = 0xC2;
                q[1] = 4;
                q[2] = 0;
            } else
                q[0] = 0xC3;
        }
        static double t[60];
        for (int f = 0; f < 60; f++) {
            double a = now();
            for (int i = 0; i < na; i++)
                game_actor(i);
            t[f] = now() - a;
        }
        qsort(t, 60, 8, fcmp);
        printf("  CPU gry %-16s min %.3f mediana %.3f\n", n[p], t[0], t[30]);
    }
    for (int p = 3; p >= 0; p--)
        memcpy((void*)at[p], o[p], 5);
}

static void timing(void) {
    enum { N = 120 };

    static double c[8][N], gp[6][N];
    static const char* nm[6] = {
        "kosci na karcie", "mapy cieni", "normalne i glebia", "zaslanianie tla", "swiatlo", "rysowanie postaci"};
    ID3D11Query* dj;
    D3D11_QUERY_DESC q = {D3D11_QUERY_TIMESTAMP};
    for (int i = 0; i < 8; i++)
        CK(ID3D11Device_CreateQuery(g_dev, &q, &tq[i]));
    q.Query = D3D11_QUERY_TIMESTAMP_DISJOINT;
    CK(ID3D11Device_CreateQuery(g_dev, &q, &dj));
    int ng = 0, tr = 0;
    double a0 = adresy();
    lights(NULL);
    BYTE o_dip[8];
    memcpy(o_dip, (void*)0x40E6D0, 8);
    for (int f = 0; f < N; f++)
        for (int p = 0; p < 2; p++) {
            if (p)
                G(0x40E6D0, BYTE) = 0xC3;
            begin(0);
            double t0 = now();
            for (int i = 0; i < na; i++)
                game_actor(i);
            double t1 = now();
            probe(-1, 0);
            CK(IDirect3DDevice3_EndScene(dev));
            c[p ? 6 : 0][f] = t1 - t0;
            G(0x40E6D0, BYTE) = o_dip[0];
        }
    printf("przestrzen adresowa: przed celem 1920x1440 %.0f, ", adresy());
    big_target();
    printf("po %.0f (start pomiaru %.0f)\n", adresy(), a0);
    D3D11_VIEWPORT keep = rh.vp;
    for (int f = 0; f < N; f++) {
        for (int i = 0; i < na; i++)
            act[i].k++;
        float z[4] = {0};
        ID3D11DeviceContext_ClearRenderTargetView(g_ctx, duzy.rtv, z);
        ID3D11DeviceContext_ClearDepthStencilView(g_ctx, duzy.dsv, D3D11_CLEAR_DEPTH, 1, 0);
        double t0 = now();
        collect_all();
        double t1 = now();
        ry.mark = stamp;
        ID3D11DeviceContext_Begin(g_ctx, (ID3D11Asynchronous*)dj);
        ID3D11DeviceContext_End(g_ctx, (ID3D11Asynchronous*)tq[0]);
        rh.vp = duzy.vp;
        prepare(.2f);
        rh.vp = keep;
        double t2 = now();
        ry.mark = NULL;
        begin(0);
        probe(-1, 0);
        ID3D11DeviceContext_End(g_ctx, (ID3D11Asynchronous*)tq[6]);
        t_probe = t_save = t_draw = 0;
        n_probe = 0;
        duzy.on = 1;
        double t3 = now();
        for (int i = 0; i < na; i++)
            our_actor(i, 0);
        double t4 = now();
        duzy.on = 0;
        ID3D11DeviceContext_End(g_ctx, (ID3D11Asynchronous*)tq[7]);
        ID3D11DeviceContext_End(g_ctx, (ID3D11Asynchronous*)dj);
        CK(IDirect3DDevice3_EndScene(dev));
        c[1][f] = t1 - t0;
        c[2][f] = t2 - t1;
        c[3][f] = t4 - t3;
        c[4][f] = t_probe;
        c[7][f] = t_save;
        c[5][f] = t1 - t0 + t2 - t1 + t4 - t3;
        D3D11_QUERY_DATA_TIMESTAMP_DISJOINT d;
        UINT64 t[8];
        while (ID3D11DeviceContext_GetData(g_ctx, (ID3D11Asynchronous*)dj, &d, sizeof d, 0) != S_OK)
            Sleep(0);
        for (int i = 0; i < 8; i++)
            while (ID3D11DeviceContext_GetData(g_ctx, (ID3D11Asynchronous*)tq[i], &t[i], 8, 0) != S_OK)
                Sleep(0);
        if (d.Disjoint)
            continue;
        for (int i = 0; i < 6; i++)
            gp[i][ng] = (t[i + (i > 4) + 1] - t[i + (i > 4)]) * 1e3 / d.Frequency;
        ng++;
    }
    for (int m = 0; m < nmo; m++)
        for (int k = 0; k < mo[m].n; k++)
            tr += ry.job[mo[m].id[k]].m->nf;
    printf(
        "czasy przy 1920x1440 MSAA 4x: %d postaci, %d modeli, %d trojkatow, w mapach cieni %d, kafli %d, sprawdzen stanu %d\n",
        na, nmo, tr, ry.smtri, ry.nt, n_probe);
    static double sum[N];
    for (int f = 0; f < ng; f++) {
        sum[f] = 0;
        for (int i = 0; i < 6; i++)
            sum[f] += gp[i][f];
    }
    for (int i = 0; i < 6; i++) {
        qsort(gp[i], ng, 8, fcmp);
        printf("  GPU %-20s min %.3f mediana %.3f ms\n", nm[i], gp[i][0], gp[i][ng / 2]);
    }
    qsort(sum, ng, 8, fcmp);
    printf("  GPU razem min %.3f mediana %.3f ms\n", sum[0], sum[ng / 2]);
    static const char* cn[8] = {"gra: cale 0x44D200", "nasze: zebranie pozy", "nasze: przygotowanie",
        "nasze: rysowanie", "  w tym odczyt stanu", "nasze razem", "gra bez wywolania D3D", "  w tym zapis i zwrot"};
    for (int i = 0; i < 8; i++) {
        qsort(c[i], N, 8, fcmp);
        printf("  CPU %-24s min %.3f mediana %.3f ms\n", cn[i], c[i][0], c[i][N / 2]);
    }
    for (int i = 0; i < 8; i++)
        SK_REL(tq[i]);
    SK_REL(dj);
}

int main(int ac, char** av) {
    if (ac < 2 || strcmp(av[1], "--child"))
        return g_child(ac, av);
    setvbuf(stdout, NULL, _IONBF, 0);
    SetUnhandledExceptionFilter(g_crash);
    if (ac < 3 || !g_load(EXE))
        return 2;
    SetProcessDPIAware();
    if (!SetCurrentDirectoryA("bez_gita/dgv"))
        return 2;
    double ad0 = adresy();
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = DefWindowProcA;
    wc.lpszClassName = "rys";
    wc.hInstance = GetModuleHandle(NULL);
    RegisterClassA(&wc);
    HWND w = CreateWindowExA(
        WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, "rys", "rys", WS_POPUP, 40, 40, 640, 480, NULL, NULL, wc.hInstance, NULL);
    ShowWindow(w, SW_SHOWNOACTIVATE);
    g_p = (BYTE*)GetProcAddress(LoadLibraryA("d3d11.dll"), "D3D11CreateDevice");
    DWORD op;
    memcpy(g_o, g_p, 5);
    VirtualProtect(g_p, 5, PAGE_EXECUTE_READWRITE, &op);
    g_p[0] = 0xE9;
    *(int*)(g_p + 1) = (int)((BYTE*)h_create - g_p - 5);
    IDirectDraw* d1;
    IDirect3D3* d3;
    IDirectDrawSurface4* pr;
    IDirect3DViewport3* vp;
    DDSURFACEDESC2 d;
    char dl[MAX_PATH];
    GetFullPathNameA("DDraw.dll", MAX_PATH, dl, NULL);
    HMODULE L = LoadLibraryA(dl);
    if (!L) {
        puts("brak DDraw.dll");
        return 4;
    }
    CK(((HRESULT(WINAPI*)(GUID*, IDirectDraw**, IUnknown*))GetProcAddress(L, "DirectDrawCreate"))(NULL, &d1, NULL));
    CK(IDirectDraw_QueryInterface(d1, &I_DD4, (void**)&dd));
    CK(IDirectDraw4_SetCooperativeLevel(dd, w, DDSCL_NORMAL));
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    d.dwFlags = DDSD_CAPS;
    d.ddsCaps.dwCaps = DDSCAPS_PRIMARYSURFACE;
    CK(IDirectDraw4_CreateSurface(dd, &d, &pr, NULL));
    IDirectDrawClipper* cl;
    CK(IDirectDraw4_CreateClipper(dd, 0, &cl, NULL));
    IDirectDrawClipper_SetHWnd(cl, 0, w);
    IDirectDrawSurface4_SetClipper(pr, cl);
    memset(&d, 0, sizeof d);
    d.dwSize = sizeof d;
    d.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT | DDSD_PIXELFORMAT;
    d.dwWidth = 640;
    d.dwHeight = 480;
    d.ddsCaps.dwCaps = DDSCAPS_OFFSCREENPLAIN | DDSCAPS_3DDEVICE;
    d.ddpfPixelFormat.dwSize = 32;
    d.ddpfPixelFormat.dwFlags = DDPF_RGB;
    d.ddpfPixelFormat.dwRGBBitCount = 16;
    d.ddpfPixelFormat.dwRBitMask = 0xF800;
    d.ddpfPixelFormat.dwGBitMask = 0x7E0;
    d.ddpfPixelFormat.dwBBitMask = 0x1F;
    CK(IDirectDraw4_CreateSurface(dd, &d, &bk, NULL));
    DDPIXELFORMAT zp;
    CK(IDirectDraw4_QueryInterface(dd, &I_D3D3, (void**)&d3));
    IDirect3D3_EnumZBufferFormats(d3, &I_HAL, zf, &zp);
    d.ddsCaps.dwCaps = DDSCAPS_ZBUFFER | DDSCAPS_VIDEOMEMORY;
    d.ddpfPixelFormat = zp;
    CK(IDirectDraw4_CreateSurface(dd, &d, &zb, NULL));
    CK(IDirectDrawSurface4_AddAttachedSurface(bk, zb));
    CK(IDirect3D3_CreateDevice(d3, &I_HAL, bk, &dev, NULL));
    CK(IDirect3D3_CreateViewport(d3, &vp, NULL));
    CK(IDirect3DDevice3_AddViewport(dev, vp));
    D3DVIEWPORT2 v;
    memset(&v, 0, sizeof v);
    v.dwSize = sizeof v;
    v.dwWidth = 640;
    v.dwHeight = 480;
    v.dvClipX = -1;
    v.dvClipY = 1;
    v.dvClipWidth = v.dvClipHeight = 2;
    v.dvMaxZ = 1;
    CK(IDirect3DViewport3_SetViewport2(vp, &v));
    CK(IDirect3DDevice3_SetCurrentViewport(dev, vp));
    SetCurrentDirectoryA("../..");
    G(G(0x54B048, BYTE*) + 0x40, void*) = dev;
    G(0x51C998, int) = 1;
    rh.dev3 = dev;
    rh.ctx = g_ctx;
    rh.d3d = g_dev;
    begin(0);
    CK(IDirect3DDevice3_EndScene(dev));
    if (!g_ctx) {
        puts("brak urzadzenia D3D11");
        return 5;
    }
    memcpy(g_p, g_o, 5);
    FlushInstructionCache(GetCurrentProcess(), g_p, 5);
    printf("urzadzen D3D11: %d, tryb debug %s\n", g_ncr, getenv("DEBUG") ? "wlaczony" : "nie");

    memcpy(o_model, (void*)0x44D200, 16);
    g_jmp(0x47E780, h_LitVert);
    g_jmp(0x4C67F0, h_FaceNormals);
    tfmt = getenv("TEX32") != NULL;
    int az = 0;
    const Level* L0 = scena_czytaj(av[2], &az);
    if (!L0)
        return 2;
    double ad1 = adresy();
    G(0x61EA00, int) = 0;
    for (int k = 0; k < 3; k++) {
        G(0x602164 + k * 4, float) = 1;
        G(0x60217C + k * 4, float) = 0;
    }
    G(0x526D5C, float) = 1;
    {
        int iw, ih;
        BYTE* b = img(L0->bg, &iw, &ih);
        for (int y = 0; y < 480; y++)
            for (int x = 0; x < 640; x++) {
                BYTE* q = b + (min(y + sy, ih - 1) * iw + min(x + sx, iw - 1)) * 4;
                bg565[y * 640 + x] = (WORD)((q[2] >> 3) << 11 | (q[1] >> 2) << 5 | q[0] >> 3);
            }
        free(b);
    }
    double ad2 = adresy();
    level(0);
    double ad3 = adresy();
    collect_all();
    printf("postaci %d, modeli %d\n", na, nmo);
    begin(0);
    probe(act[0].tex, 1);
    D3D11_TEXTURE2D_DESC dc;
    BYTE* bg = end("tlo");
    free(grab(&dc));
    int W = dc.Width, H = dc.Height;
    begin(0);
    for (int i = 0; i < na; i++)
        game_actor(i);
    BYTE* g = end("gra");
    double ad4 = adresy();
    prepare(1);
    double ad5 = adresy();
    begin(0);
    for (int i = 0; i < na; i++)
        our_actor(i, 0);
    BYTE* o = end("nasze");
    printf(
        "przestrzen adresowa: przed modulem %.0f MB, po ry_init %.0f MB, po klatce gry %.0f MB, po ry_prepare %.0f MB, po rysowaniu %.0f MB\n",
        ad2, ad3, ad4, ad5, adresy());
    cmp("biale swiatlo, wszystko nasze", g, o, bg, W, H);
    {
        prepare(1);
        begin(0);
        RyState a, b;
        probe(0, 0);
        ry_save(g_ctx, &a);
        for (int k = 0; k < mo[0].n; k++)
            ry_draw(g_ctx, mo[0].id[k], &rh.vp, 0);
        {
            RyState t = a;
            ry_restore(g_ctx, &t);
        }
        ry_save(g_ctx, &b);
        printf("stan potoku przywrocony: %s\n", !memcmp(&a, &b, sizeof a) ? "tak" : "NIE");
        BYTE* p = end(NULL);
        free(p);
    }
    for (int r = 0; r < 2 * na; r++) {
        prepare(1);
        begin(0);
        for (int j = 0; j < na; j++) {
            int i = r & 1 ? na - 1 - j : j;
            if (i == r / 2)
                game_actor(i);
            else
                our_actor(i, 0);
        }
        char t[80];
        _snprintf(t, 80, "tylko postac %d gra, kolejnosc %d", r / 2, r & 1);
        BYTE* p = end(r ? NULL : "mieszane");
        cmp(t, g, p, bg, W, H);
        free(p);
    }
    {
        int zw = 0;
        Actor* a = &act[az];
        float z0 = 1, z1 = 0;
        begin(0);
        for (int k = 0; k < 1; k++) {
            game_actor(az);
            BYTE* v0 = G(0x54B0D0, BYTE*);
            int n = G(0x54B0D4, int);
            for (int i = 0; i < n; i++) {
                float z = G(v0 + i * 40 + 8, float);
                z0 = min(z0, z);
                z1 = max(z1, z);
            }
        }
        free(end(NULL));
        (void)a;
        zw = (int)((z0 + z1) / 2 * 65535);
        begin(zw);
        for (int i = 0; i < na; i++)
            game_actor(i);
        BYTE* p = end("sciana_gra");
        prepare(1);
        begin(zw);
        for (int i = 0; i < na; i++)
            our_actor(i, 0);
        BYTE* q = end("sciana_nasze");
        cmp("plotek z glebi przez postac", p, q, bg, W, H);
        free(p);
        free(q);
    }
    hak_check(g, bg, W, H);
    depth_check(g, bg, W, H);
    int bad = debug_dump();
    if (bad >= 0)
        printf("bledow i ostrzezen D3D11: %d\n", bad);
    G(0x61EA00, int) = 0;
    level(1);
    collect_all();
    if (getenv("PROFIL")) {
        begin(0);
        profil();
        CK(IDirect3DDevice3_EndScene(dev));
    }
    timing();
    bad = debug_dump();
    if (bad >= 0)
        printf("bledow i ostrzezen D3D11 przy swietle: %d\n", bad);
    printf("przestrzen adresowa: start %.0f MB, z dgVoodoo i scena %.0f MB, z modulem %.0f MB\n", ad0, ad1, adresy());
    CK(IDirectDrawSurface4_Blt(pr, NULL, bk, NULL, DDBLT_WAIT, NULL));
    ry_free();
    ExitProcess(0);
}
