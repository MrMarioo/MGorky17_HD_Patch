static __declspec(noinline) int siatka_orto(void* d, DWORD fvf, const BYTE* v, DWORD n, const WORD* ix, DWORD ni) {
    if (ni < 3 || ni > 18 || ni % 3 || !(fvf & 0x40))
        return 0;
    int st = rt_stride(fvf);
    float x0 = 1e9f, x1 = -1e9f, y0 = 1e9f, y1 = -1e9f, z0 = 1e9f, z1 = -1e9f, kr = 0;
    int sr = 0, sg = 0, sb = 0;
    const char* zle = NULL;
    for (DWORD i = 0; i < ni; i++) {
        if (ix[i] >= n)
            return 0;
        const float* p = (const float*)(v + ix[i] * st);
        const BYTE* q = (const BYTE*)p + 16;
        if (p[3] != 1.0f)
            return 0;
        if (p[0] < x0)
            x0 = p[0];
        if (p[0] > x1)
            x1 = p[0];
        if (p[1] < y0)
            y0 = p[1];
        if (p[1] > y1)
            y1 = p[1];
        if (p[2] < z0)
            z0 = p[2];
        if (p[2] > z1)
            z1 = p[2];
        sb += q[0];
        sg += q[1];
        sr += q[2];
    }
    float w = x1 - x0, h = y1 - y0;
    if (sg * 2 < sr * 3 || sg * 2 < sb * 3 || sg < 8 * (int)ni || w < .01f || h < .01f || w > 160 || h > 160)
        return 0;
    float pole = 0;
    for (DWORD i = 0; i < ni; i += 3) {
        const float *a = (const float*)(v + ix[i] * st), *b = (const float*)(v + ix[i + 1] * st),
                    *e = (const float*)(v + ix[i + 2] * st);
        float t = (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]);
        pole += t < 0 ? -t : t;
    }
    kr = pole * .5f / (w * h);
    if (z0 < .40f || z1 > .60f)
        zle = "z";
    else if (w > 74 || h > 53)
        zle = "za duze";
    else if ((w < 67 && x0 > 1 && x1 < 638) || (h < 47 && y0 > 1 && y1 < 478))
        zle = "za male";
    else if (kr < .97f || kr > 1.03f)
        zle = "ksztalt";
    if (zle) {
        static int nl;
        if (nl < 12) {
            nl++;
            const BYTE* q = v + ix[0] * st + 16;
            logf(
                "SIATKA: zielone pominiete (%s): x %.1f..%.1f y %.1f..%.1f z %.4f..%.4f wypelnienie %.2f, wierzch %lu ind %lu kolor %08lX",
                zle, x0, x1, y0, y1, z0, z1, kr, n, ni, *(const DWORD*)q);
        }
        return 0;
    }
    static BYTE t[4 * 64];
    static const WORD I[6] = {0, 1, 2, 0, 2, 3};
    if (st > 64)
        return 0;
    const float X[4] = {x0, x1, x1, x0}, Y[4] = {y0, y0, y1, y1};
    for (int k = 0; k < 4; k++) {
        memcpy(t + k * st, v + ix[0] * st, st);
        float* p = (float*)(t + k * st);
        p[0] = X[k];
        p[1] = Y[k];
        BYTE* q = (BYTE*)p + 16;
        q[0] = (BYTE)(sb / (int)ni);
        q[1] = (BYTE)(sg / (int)ni);
        q[2] = (BYTE)(sr / (int)ni);
    }
    return siatka_ruch(d, fvf, t, I, 6);
}
