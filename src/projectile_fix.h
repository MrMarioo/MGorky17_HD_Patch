// 0x4A56C0, the constructor of the Incubus' sphere, passes its own +0x324 as the target of the flight before anything is stored there.
// The direction, and from it the model matrix, then comes from heap garbage; a vertical one makes the game quit with "Cannot invert matrix".
#pragma once

typedef void*(__fastcall* SphereNew_t)(BYTE*, void*, const float*, DWORD, DWORD, DWORD, DWORD, DWORD, DWORD);
static SphereNew_t o_SphereNew;

static void* __fastcall h_SphereNew(
    BYTE* o, void* edx, const float* start, DWORD a, DWORD b, DWORD c, DWORD d, DWORD e, DWORD f) {
    float* target = (float*)(o + 0x324);
    logf("KULA: start %g %g %g, cel z pamieci %g %g %g", start[0], start[1], start[2], target[0], target[1], target[2]);
    target[0] = start[0] - 1;
    target[1] = start[1];
    target[2] = start[2];
    return o_SphereNew(o, edx, start, a, b, c, d, e, f);
}

static void projectile_fix(void) {
    static const BYTE x[7] = {0x6A, 0xFF, 0x68, 0x88, 0x60, 0x50, 0x00};
    o_SphereNew = (SphereNew_t)inline_hook(0x4A56C0, x, 7, (void*)h_SphereNew, "kula-inkubusa");
}
