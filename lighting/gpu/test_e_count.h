// Counts the calls on dgVoodoo's Direct3D 11 context per part of the frame; Map(READ) is a wait for the GPU. The runtime swaps the context vtable, so ec_seg hooks it again every time.
enum { S_ZLOCK, S_ZUNLOCK, S_BGLOCK, S_BGUNLOCK, S_MODELS, S_PANEL, S_PANELUN, S_PRESENT, S_N };

static const char* S_NAME[S_N] = {"blokada glebi", "oddanie glebi", "blokada tla", "oddanie tla+swiatlo", "modele",
    "blokada panelu", "oddanie panelu", "pokazanie"};

typedef struct {
    int rd, copy, draw, upd;
    double rdms, ms;
} EcCnt;

static EcCnt ec[S_N];
static int ec_s;
static ID3D11DeviceContext* ec_x;
static double ec_t;
typedef HRESULT(STDMETHODCALLTYPE* EcM)(
    ID3D11DeviceContext*, ID3D11Resource*, UINT, D3D11_MAP, UINT, D3D11_MAPPED_SUBRESOURCE*);
typedef void(STDMETHODCALLTYPE* EcR)(ID3D11DeviceContext*, ID3D11Resource*, ID3D11Resource*);
typedef void(STDMETHODCALLTYPE* EcD)(ID3D11DeviceContext*, UINT, UINT);
typedef void(STDMETHODCALLTYPE* EcI)(ID3D11DeviceContext*, UINT, UINT, INT);
typedef void(STDMETHODCALLTYPE* EcU)(
    ID3D11DeviceContext*, ID3D11Resource*, UINT, const D3D11_BOX*, const void*, UINT, UINT);
static EcM ec_oM;
static EcR ec_oR;
static EcD ec_oD;
static EcI ec_oI;
static EcU ec_oU;

static HRESULT STDMETHODCALLTYPE ec_M(
    ID3D11DeviceContext* x, ID3D11Resource* r, UINT s, D3D11_MAP t, UINT f, D3D11_MAPPED_SUBRESOURCE* m) {
    double a = gd_ms();
    HRESULT h = ec_oM(x, r, s, t, f, m);
    if (x == ec_x && (t == D3D11_MAP_READ || t == D3D11_MAP_READ_WRITE) && !(f & D3D11_MAP_FLAG_DO_NOT_WAIT)) {
        ec[ec_s].rd++;
        ec[ec_s].rdms += gd_ms() - a;
    }
    return h;
}

static void STDMETHODCALLTYPE ec_R(ID3D11DeviceContext* x, ID3D11Resource* a, ID3D11Resource* b) {
    if (x == ec_x)
        ec[ec_s].copy++;
    ec_oR(x, a, b);
}

static void STDMETHODCALLTYPE ec_D(ID3D11DeviceContext* x, UINT a, UINT b) {
    if (x == ec_x)
        ec[ec_s].draw++;
    ec_oD(x, a, b);
}

static void STDMETHODCALLTYPE ec_I(ID3D11DeviceContext* x, UINT a, UINT b, INT c) {
    if (x == ec_x)
        ec[ec_s].draw++;
    ec_oI(x, a, b, c);
}

static void STDMETHODCALLTYPE ec_U(
    ID3D11DeviceContext* x, ID3D11Resource* a, UINT b, const D3D11_BOX* q, const void* p, UINT r, UINT d) {
    if (x == ec_x)
        ec[ec_s].upd++;
    ec_oU(x, a, b, q, p, r, d);
}

static void ec_put(void** v, int i, void* fn, void** o) {
    DWORD p;
    if (v[i] == fn)
        return;
    *o = v[i];
    VirtualProtect(v + i, 4, PAGE_EXECUTE_READWRITE, &p);
    v[i] = fn;
    VirtualProtect(v + i, 4, p, &p);
}

static void ec_seg(int s) {
    double t = gd_ms();
    if (ec_t)
        ec[ec_s].ms += t - ec_t;
    ec_t = t;
    ec_s = s;
    if (!ec_x) {
        if (!gd.n)
            return;
        ID3D11Device_GetImmediateContext(gd.dev[gd.n - 1], &ec_x);
    }
    void** v = *(void***)ec_x;
    ec_put(v, 14, (void*)ec_M, (void**)&ec_oM);
    ec_put(v, 47, (void*)ec_R, (void**)&ec_oR);
    ec_put(v, 13, (void*)ec_D, (void**)&ec_oD);
    ec_put(v, 12, (void*)ec_I, (void**)&ec_oI);
    ec_put(v, 48, (void*)ec_U, (void**)&ec_oU);
}

static void ec_zero(void) {
    memset(ec, 0, sizeof ec);
    ec_t = 0;
}

static void ec_log(int n) {
    int rd = 0;
    double w = 0, ms = 0;
    for (int i = 0; i < S_N; i++) {
        rd += ec[i].rd;
        w += ec[i].rdms;
        ms += ec[i].ms;
    }
    logf("LICZNIK: %d klatek: Map(READ) %.2f na klatke, czekanie %.3f ms, klatka %.3f ms", n, (double)rd / n, w / n,
        ms / n);
    for (int i = 0; i < S_N; i++)
        logf("LICZNIK:   %-20s %.3f ms, Map(READ) %.2f (%.3f ms), kopii %.2f, rysowan %.2f, UpdateSubresource %.2f",
            S_NAME[i], ec[i].ms / n, (double)ec[i].rd / n, ec[i].rdms / n, (double)ec[i].copy / n,
            (double)ec[i].draw / n, (double)ec[i].upd / n);
}
