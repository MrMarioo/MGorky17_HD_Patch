// The game side of the module: what the hook on 0x44D200 does while collecting the models of a frame and while drawing them.
// The includer provides rh.dev3 (IDirect3DDevice3), rh.ctx, rh.d3d (D3D11 device of dgVoodoo) and rh.orig (trampoline to the original 0x44D200).
#pragma once
#include <stddef.h>
#define RHG(a, t) (*(t*)(a))
#define RH_MAX 96
#define RH_PARTS 16
#ifndef RH_UNIT
#define RH_UNIT() 1.f  // game world units in one unit of the level file
#endif
typedef int(__fastcall* RhModel)(BYTE* mod, void* edx, DWORD* pose, int idx, int flat, int a0, int a1);

typedef struct {
    BYTE* mod;
    float top[9], topt[3], sph[4];
    int a0, n, ok, used, id[RH_PARTS];
    const char* no;
} RhItem;

static struct {
    int mode, dead, n, next, grp;
    RhItem it[RH_MAX];
    RhModel orig;
    IDirect3DDevice3* dev3;
    ID3D11Device* d3d;
    ID3D11DeviceContext* ctx;
    ID3D11RenderTargetView* rtv;
    ID3D11DepthStencilView* dsv;
    ID3D11ShaderResourceView* sv;
    D3D11_VIEWPORT vp, vpp;
    RyCam cam;
    int ours, game, mark, all,
        blind;  // blind: frames in a row in which the context had no target although the game drew a model
} rh;  // mode: 0 the game draws, 1 collecting, 2 drawing, 3 the game draws and the size of its target is read; vpp: viewport the frame was prepared for

// dgVoodoo binds textures as arrays of one slice, the module samples a plain 2D view of the same resource.
static ID3D11ShaderResourceView* rh_view2d(ID3D11ShaderResourceView* a) {
    D3D11_SHADER_RESOURCE_VIEW_DESC d, q;
    ID3D11ShaderResourceView_GetDesc(a, &d);
    if (d.ViewDimension == D3D11_SRV_DIMENSION_TEXTURE2D) {
        ID3D11ShaderResourceView_AddRef(a);
        return a;
    }
    if (d.ViewDimension != D3D11_SRV_DIMENSION_TEXTURE2DARRAY || d.Texture2DArray.FirstArraySlice)
        return NULL;
    ID3D11Resource* r;
    ID3D11ShaderResourceView* v = NULL;
    memset(&q, 0, sizeof q);
    q.Format = d.Format;
    q.ViewDimension = D3D11_SRV_DIMENSION_TEXTURE2D;
    q.Texture2D.MostDetailedMip = d.Texture2DArray.MostDetailedMip;
    q.Texture2D.MipLevels = d.Texture2DArray.MipLevels;
    ID3D11ShaderResourceView_GetResource(a, &r);
    HRESULT hr = ID3D11Device_CreateShaderResourceView(rh.d3d, r, &q, &v);
    ID3D11Resource_Release(r);
    return SUCCEEDED(hr) ? v : NULL;
}

// One zero-area triangle with the model's texture and states; the blend toggle makes dgVoodoo send it to Direct3D 11, after which everything it uses is bound in the context.
static int rh_probe(int tex) {
    static float v[3][10];
    for (int i = 0; i < 3; i++) {
        v[i][0] = v[i][1] = 1;
        v[i][2] = .5f;
        v[i][3] = 1;
    }
    ((void(__cdecl*)(int, int))0x40A1D0)(tex, 0);
    if (FAILED(IDirect3DDevice3_DrawPrimitive(rh.dev3, D3DPT_TRIANGLELIST, 0x2C4, v, 3, 0x1C)))
        return 0;
    IDirect3DDevice3_SetRenderState(rh.dev3, D3DRENDERSTATE_ALPHABLENDENABLE, 1);
    IDirect3DDevice3_SetRenderState(rh.dev3, D3DRENDERSTATE_ALPHABLENDENABLE, 0);
    SK_REL(rh.rtv);
    SK_REL(rh.dsv);
    SK_REL(rh.sv);
    ID3D11ShaderResourceView* s = NULL;
    UINT n = 1;
    ID3D11DeviceContext_OMGetRenderTargets(rh.ctx, 1, &rh.rtv, &rh.dsv);
    ID3D11DeviceContext_RSGetViewports(rh.ctx, &n, &rh.vp);
    ID3D11DeviceContext_PSGetShaderResources(rh.ctx, 0, 1, &s);
    if (s) {
        rh.sv = rh_view2d(s);
        ID3D11ShaderResourceView_Release(s);
    }
    return n && rh.rtv && rh.dsv;
}

// 0x40E000 is what the game runs before every draw: it sets the screen centre and scale of the projection, which other drawing code overwrites.
static void rh_cam(RyCam* c) {
    ((void*(__cdecl*)(void))0x40E000)();
    memcpy(c->P, (void*)0x5B2A60, 36);
    memcpy(c->PT, (void*)0x5B2A50, 12);
    memcpy(c->V, (void*)0x620A28, 36);
    memcpy(c->VT, (void*)0x620A18, 12);
    for (int i = 0; i < 9; i++)
        c->V[i] *= RH_UNIT();
    c->cx = RHG(0x545594, float);
    c->cy = RHG(0x545590, float);
    c->sx = RHG(0x54559C, float);
    c->sy = RHG(0x545598, float);
    c->k = RHG(0x508348, float);
    c->persp = RHG(0x5455A0, BYTE);
    c->hw = 320;
    c->hh = 240;
    c->uv[0] = RHG(0x51C9B4, float);
    c->uv[1] = RHG(0x51C9B8, float);
    c->uv[2] = RHG(0x54B09C, float);
    c->uv[3] = RHG(0x54B0A0, float);
    memcpy(c->amb, (void*)0x602164, 12);
    c->gloss = RHG(0x526D60, float);
    memcpy(c->dir, (void*)0x60217C, 12);
    float* d = (float*)0x602188;
    float l = ry_len(d);
    for (int i = 0; i < 3; i++)
        c->dd[i] = l > 0 ? d[i] / l : 0;
}

static int rh_tex(const BYTE* mod, int i) {
    return RHG(RHG(mod + 0x24, BYTE*) + i * 0x88 + 0x6C, int);
}

// A texture the game really has: object table 0x54A5DC, +8 = IDirect3DTexture2. Without one dgVoodoo leaves a dummy bound, so the game draws the model.
static int rh_loaded(int t) {
    return t >= 0 && RHG(0x54A5DC + t * 4, BYTE*) && RHG(RHG(0x54A5DC + t * 4, BYTE*) + 8, void*);
}

// Opaque, lit, textured, nothing replaced: 0x54B0EC blend mode, 0x5B8924 overlay drawing, 0x5B890C box display, 0x54B090 texture lock, 0x54B060 software renderer, 0x59276C wireframe or background view.
static int rh_plain(int flat) {
    return !flat && !RHG(0x54B0EC, int) && !RHG(0x5B8924, int) && !RHG(0x5B890C, int) && !RHG(0x54B090, int) &&
           !RHG(0x54B060, int) && !RHG(0x59276C, BYTE);
}

// One log line per model and reason why the game draws it.
static int rh_no(BYTE* mod, int a0, const char* why) {
    static struct {
        BYTE* m;
        const char* w;
    } seen[48];

    static int n;
    for (int i = 0; i < n; i++)
        if (seen[i].m == mod && seen[i].w == why)
            return 0;
    if (n >= 48)
        return 0;
    seen[n].m = mod;
    seen[n++].w = why;
    int t = rh_tex(mod, a0), k = 0;
    const char* o = t >= 0 && t < 512 && RHG(0x54A5DC + t * 4, BYTE*)
                        ? RHG(RHG(0x54A5DC + t * 4, BYTE*) + 0x24, const char*)
                        : NULL;
    char s[61];
    if (o)
        for (; k < 60 && o[k] >= 32 && o[k] < 127; k++)
            s[k] = o[k];
    s[k] = 0;
    ry_log("POSTACIE: %s rysuje gra: %s", k ? s : "model bez nazwy", why);
    return 0;
}

static void rh_matrix(BYTE* mod, float* top, float* topt) {
    float R[9], T[3];
    ((void(__fastcall*)(void*, void*, float*, float*))0x44BF50)(mod, 0, R, T);
    ((void(__cdecl*)(float*, float*, int))0x4427F0)(R, T, 0);
    memcpy(top, (void*)0x5B2B40, 36);
    memcpy(topt, (void*)0x5B2B30, 12);
}

#define rh_pop() ((void(__cdecl*)(void))0x442B80)()

// 0x47EF60 leaves the world bounding sphere of the model in 0x602120..0x60212C, the background light needs it for the contact shadows.
static int rh_collect(BYTE* mod, DWORD* pose, int idx, int flat, int a0, int a1) {
    if (RHG(0x54B0EC, int) || rh.n >= RH_MAX)
        return 1;
    RhItem* q = &rh.it[rh.n];
    memset(q, 0, sizeof *q);
    rh_matrix(mod, q->top, q->topt);
    BYTE* bb = RHG(mod + 0x4C, BYTE*) + (idx < 0 ? 0 : idx) * 24;
    int vis = idx < 0 || ((int(__cdecl*)(void*, void*))0x443680)(bb, bb + 12) != -1;
    if (vis) {
        ((void(__cdecl*)(void*, void*))0x47EF60)(bb, bb + 12);
        memcpy(q->sph, (void*)0x602120, 16);
    }
    if (pose)
        ((void(__fastcall*)(void*, void*))0x44FCB0)(pose, 0);
    rh_pop();
    int e = min(a1 + 1, RHG(mod + 0x20, int)), nb = 0, skip = 0;
    q->mod = mod;
    q->a0 = a0;
    q->n = e - a0;
    q->ok = q->n > 0 && q->n <= RH_PARTS && vis && rh_plain(flat);
    if (!q->ok)
        q->no = vis ? "nakladka albo liczba czesci" : "poza kadrem przy zbieraniu";
    if (q->n <= 0 || q->n > RH_PARTS)
        return vis;
    // An object without animation (a barrel) has a pose with an empty bone pointer: 0x4C65C1 then leaves the vertices as they are.
    if (pose && pose[1]) {
        if (pose[0])
            nb = RHG(pose[0] + 8, int);
        else
            skip = 1;
    } else if (pose)
        for (int i = 0; i < q->n; i++)
            skip |= !sk_still(RHG(mod + 0x24, BYTE*) + (a0 + i) * 0x88);
    if (skip) {
        q->ok = 0;
        q->no = "poza bez kosci";
        rh.n++;
        return vis;
    }
    for (int i = 0; i < q->n; i++)
        if (rh_tex(mod, a0 + i) < 0) {
            q->ok = 0;
            q->no = "bez tekstury";
        }
    for (int i = 0; i < q->n; i++) {
        q->id[i] = ry_add(RHG(mod + 0x24, BYTE*) + (a0 + i) * 0x88, nb ? (float*)pose[1] : NULL, nb, q->top, q->topt,
            rh.grp, q->ok ? 0 : RY_CAST);
        if (q->id[i] < 0) {
            q->ok = 0;
            q->no = "siatka odrzucona";
        }
    }
    rh.n++;
    return vis;
}

// 1 when the model was drawn, 0 when the game has to do it. A failure of Direct3D ends the module for this session.
static int rh_draw(BYTE* mod, int flat, int a0) {
    float top[9], topt[3];
    RyCam c;
    RhItem* q = NULL;
    if (!rh_plain(flat))
        return rh_no(mod, a0, flat ? "plaskie rysowanie" : "nakladka");
    rh_matrix(mod, top, topt);
    rh_pop();
    for (int k = 0; k < rh.n && !q; k++) {
        RhItem* p = &rh.it[(rh.next + k) % rh.n];
        if (!p->used && p->mod == mod && p->a0 == a0 && !memcmp(p->top, top, 36) && !memcmp(p->topt, topt, 12))
            q = p;
    }
    if (!q) {
        const char* w = "nie zebrany";
        for (int k = 0; k < rh.n; k++)
            if (rh.it[k].mod == mod)
                w = rh.it[k].used ? "drugi raz w klatce" : "inne polozenie niz przy zbieraniu";
        return rh_no(mod, a0, w);
    }
    if (!q->ok)
        return rh_no(mod, a0, q->no);
    rh_cam(&c);
    if (memcmp(&c, &rh.cam, offsetof(RyCam, amb)))
        return rh_no(mod, a0, "inna kamera");
    rh.next = (int)(q - rh.it) + 1;
    q->used = 1;
    ID3D11ShaderResourceView* tv[RH_PARTS] = {0};
    int tx[RH_PARTS], ok = 1;
    for (int i = 0; i < q->n && ok; i++) {
        int j;
        tx[i] = rh_tex(mod, a0 + i);
        for (j = 0; j < i && tx[j] != tx[i]; j++)
            ;
        if (j < i) {
            tv[i] = tv[j];
            if (tv[i])
                ID3D11ShaderResourceView_AddRef(tv[i]);
        } else {
            ok = rh_probe(tx[i]) && rh_loaded(tx[i]) && rh.sv;
            tv[i] = rh.sv;
            rh.sv = NULL;
        }
    }
    if (!ok || memcmp(&rh.vp, &rh.vpp, sizeof rh.vp)) {
        for (int i = 0; i < q->n; i++)
            SK_REL(tv[i]);
        return rh_no(mod, a0, ok ? "inny rozmiar celu" : "tekstura niegotowa");
    }
    if (ok) {
        static RyState s;
        ry_save(rh.ctx, &s);
        for (int i = 0; i < q->n && ok; i++) {
            ID3D11DeviceContext_PSSetSamplers(rh.ctx, 0, 1, &s.sa[0]);
            ID3D11DeviceContext_PSSetShaderResources(rh.ctx, 0, 1, &tv[i]);
            ok = SUCCEEDED(ry_draw(rh.ctx, q->id[i], &rh.vp, 0));
        }
        ry_restore(rh.ctx, &s);
    }
    for (int i = 0; i < q->n; i++)
        SK_REL(tv[i]);
    if (!ok) {
        rh.dead = 1;
        rh.mode = 0;
        ry_log("RYSOWANIE: blad, postacie rysuje znow gra");
    }
    return ok;
}

// The game projects its own shadows from the faces skinned on the CPU: 0x41A810 (thiscall 0x56F1F8, stack: actor, model) reads the list
// made in the 0x571611 pass, 0x20 bytes each: +0 faces of a mesh, +0x18 actor, +0x1C model. A model drawn by the module still needs both.
static void rh_game_shadow(BYTE* mod, DWORD* pose, int a0, int a1) {
    if (!RHG(0x571612, BYTE) || RHG(0x5B892C, int))
        return;
    int n = RHG(0x56F1F8 + 0x2000, int), e = min(a1 + 1, RHG(mod + 0x20, int)), hit = 0;
    DWORD who = RHG(0x592778, DWORD);
    for (int i = 0; i < n; i++) {
        const BYTE* c = (const BYTE*)0x56F1F8 + i * 0x20;
        if (RHG(c + 0x18, DWORD) != who || RHG(c + 0x1C, BYTE*) != mod)
            continue;
        hit = 1;
        for (int k = a0; k < e && pose; k++) {
            BYTE* m = RHG(mod + 0x24, BYTE*) + k * 0x88;
            if (RHG(m + 0x7C, void*) == RHG(c, void*))
                ((void(__fastcall*)(void*, void*, DWORD))0x4C65B0)(m, 0, pose[1]);
        }
    }
    if (!hit)
        return;
    float R[9], T[3];
    rh_matrix(mod, R, T);
    ((void(__fastcall*)(void*, void*, DWORD, void*))0x41A810)((void*)0x56F1F8, 0, who, mod);
    rh_pop();
}

static int __fastcall h_Model(BYTE* mod, void* edx, DWORD* pose, int idx, int flat, int a0, int a1) {
    if (rh.dead || !rh.mode || RHG(0x571611, BYTE))
        return rh.orig(mod, edx, pose, idx, flat, a0, a1);
    if (rh.mode == 1)
        return rh_collect(mod, pose, idx, flat, a0, a1);
    if (rh.mode == 3) {
        if (rh_plain(flat)) {
            rh.mode = 0;
            rh_probe(-1);
            rh.blind = rh.vp.Width < 1 ? rh.blind + 1 : 0;
        }
        rh.game++;
        return rh.orig(mod, edx, pose, idx, flat, a0, a1);
    }
    if (idx >= 0) {
        float R[9], T[3];
        BYTE* bb = RHG(mod + 0x4C, BYTE*) + idx * 24;
        ((void(__fastcall*)(void*, void*, float*, float*))0x44BF50)(mod, 0, R, T);
        ((void(__cdecl*)(float*, float*, int))0x4427F0)(R, T, 0);
        int v = ((int(__cdecl*)(void*, void*))0x443680)(bb, bb + 12);
        rh_pop();
        if (v == -1)
            return 0;
    }
    if (rh_draw(mod, flat, a0)) {
        if (pose)
            ((void(__fastcall*)(void*, void*))0x44FCB0)(pose, 0);
        rh_game_shadow(mod, pose, a0, a1);
        rh.ours++;
        return 1;
    }
    if (rh_plain(flat))
        rh.game++;
    else
        rh.mark++;
    return rh.orig(mod, edx, pose, idx, flat, a0, a1);
}

// Before the background is lit: rh_begin, the draw methods of all actors, rh_end. The camera of the frame (0x42CE60) has to be final.
static void rh_begin(const RyDyn* d, int nd) {
    rh.n = rh.next = rh.ours = rh.game = rh.mark = rh.all = 0;
    rh.mode = 0;
    if (rh.dead || !ry.on)
        return;
    rh_cam(&rh.cam);
    ry_begin(&rh.cam, d, nd);
    rh.grp = 0;
    rh.mode = 1;
}

static int rh_end(void) {
    if (rh.mode != 1)
        return 0;
    rh.mode = rh.vp.Width < 1 ? 3 : 0;
    if (!rh.n || rh.mode)
        return 0;
    rh.vpp = rh.vp;
    HRESULT hr = ry_prepare(rh.ctx, &rh.vpp);
    if (FAILED(hr)) {
        rh.dead = 1;
        ry_log("RYSOWANIE: blad %08lX, postacie rysuje znow gra", hr);
        return 0;
    }
    rh.mode = 2;
    return 1;
}

// The actors of the battle: list head 0x5A5BC8, next +0x2C0, active +0x5C, draw = vtable +0x50, casts a shadow = vtable +0x60.
// Weapons in the backpacks are actors too and draw nothing, so only an actor that added a mesh takes one of the shadow groups.
static void rh_actors(void) {
    static const DWORD own[] = {0x42A1E0, 0x4AD980, 0x49B850, 0x4A4760};
    for (BYTE* o = RHG(0x5A5BC8, BYTE*); o; o = RHG(o + 0x2C0, BYTE*)) {
        DWORD* vt = RHG(o, DWORD*);
        if (!RHG(o + 0x5C, int))
            continue;
        int y = 0;
        for (int i = 0; i < 4; i++)
            y |= vt[0x50 / 4] == own[i];
        if (!y && !((int(__fastcall*)(void*, void*))vt[0x60 / 4])(o, 0))
            continue;
        if (rh.grp >= RY_GROUPS - 1) {
            static int said;
            if (!said) {
                said = 1;
                ry_log("POSTACIE: za duzo postaci (%d), reszte rysuje gra", rh.grp);
            }
            break;
        }
        int nd = ry.nd_, it = rh.n;
        ((void(__fastcall*)(void*, void*))vt[0x50 / 4])(o, 0);
        rh.all++;
        if (ry.nd_ > nd) {
            int t = rh.n > it ? rh_tex(rh.it[it].mod, rh.it[it].a0) : -1;
            ry.g[rh.grp].name = rh_loaded(t) ? RHG(RHG(0x54A5DC + t * 4, BYTE*) + 0x24, const char*) : NULL;
            ry.g[rh.grp++].who = o;
        }
    }
}
