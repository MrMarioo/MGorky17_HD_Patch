// GPU time of the parts of the light, for builds with /DGPU_MARKS: characters and their shadow tiles, light, blur, laying over the background.
#ifdef GPU_MARKS
enum { GM_N = 10 };

static void gpu_mark(ID3D11Device* dev, ID3D11DeviceContext* x, int i) {
    static ID3D11Query *dj, *q[GM_N];
    static int state, seen;
    static double sum[GM_N];
    static int n;
    if (!dj) {
        D3D11_QUERY_DESC d = {D3D11_QUERY_TIMESTAMP_DISJOINT, 0};
        ID3D11Device_CreateQuery(dev, &d, &dj);
        d.Query = D3D11_QUERY_TIMESTAMP;
        for (int k = 0; k < GM_N; k++)
            ID3D11Device_CreateQuery(dev, &d, &q[k]);
    }
    if (i == 0 && state == 2) {
        D3D11_QUERY_DATA_TIMESTAMP_DISJOINT d;
        UINT64 t[GM_N];
        if (ID3D11DeviceContext_GetData(x, (ID3D11Asynchronous*)dj, &d, sizeof d, 1) != S_OK)
            return;
        for (int k = 0; k < GM_N; k++)
            if (ID3D11DeviceContext_GetData(x, (ID3D11Asynchronous*)q[k], &t[k], 8, 1) != S_OK)
                return;
        state = 0;
        if (!d.Disjoint) {
            for (int k = 1; k < GM_N; k++)
                sum[k] += (double)(t[k] - t[k - 1]) * 1000 / d.Frequency;
            if (++n == 100) {
                rt_log(
                    "CZASY: skinning %.2f, mapy cieni %.2f, siatki %.2f, widocznosc %.2f, swiatlo postaci %.2f, reszta %.2f | tlo %.2f, rozmycie %.2f, nalozenie %.2f ms",
                    sum[1] / n, sum[2] / n, sum[3] / n, sum[4] / n, sum[5] / n, sum[6] / n, sum[7] / n, sum[8] / n,
                    sum[9] / n);
                memset(sum, 0, sizeof sum);
                n = 0;
            }
        }
    }
    if (i == 0 && state == 0) {
        ID3D11DeviceContext_Begin(x, (ID3D11Asynchronous*)dj);
        state = 1;
        seen = 0;
    }
    if (state == 1) {
        seen |= 1 << i;
        ID3D11DeviceContext_End(x, (ID3D11Asynchronous*)q[i]);
    }
    if (i == GM_N - 1 && state == 1) {
        ID3D11DeviceContext_End(x, (ID3D11Asynchronous*)dj);
        state = seen == (1 << GM_N) - 1 ? 2 : 0;
    }
}

#define GPU_MARK(i) gpu_mark(rt.dev, rt.ctx, i)

static void gpu_mark_ry(int i) {
    GPU_MARK(i + 1);
}
#else
#define GPU_MARK(i)
#endif
