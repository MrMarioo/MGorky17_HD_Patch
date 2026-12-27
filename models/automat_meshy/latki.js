// Patch quilting: covers w x h pixels with patches cut from src (rgb, ok = usable pixels) along the least visible seams
const TRIES = 320;
module.exports = (src, w, h, rnd, P = 104, V = 38) => {
    const STEP = P - V;
    const out = new Float32Array(w * h * 3), sum = new Uint32Array((src.w + 1) * (src.h + 1)), n = src.w + 1, used = [];
    for (let y = 0; y < src.h; y++)
        for (let x = 0; x < src.w; x++)
            sum[(y + 1) * n + x + 1] =
                src.ok[y * src.w + x] + sum[y * n + x + 1] + sum[(y + 1) * n + x] - sum[y * n + x];
    // how much a patch stands out, so that rust spots and scratches do not come back
    const loud = c => {
        let e = 0;
        for (let y = 4; y < P; y += 8)
            for (let x = 4; x < P; x += 8) {
                const k = ((c.y + y) * src.w + c.x + x) * 3;
                e += Math.max(0, src.rgb[k] - src.rgb[k + 2]);
            }
        return e / (P / 8) ** 2;
    };
    const fits = (x, y) =>
        sum[(y + P) * n + x + P] - sum[y * n + x + P] - sum[(y + P) * n + x] + sum[y * n + x] === P * P;
    const pick = () => {
        for (;;) {
            const c = {x : rnd() * (src.w - P) | 0, y : rnd() * (src.h - P) | 0, fx : rnd() < .5, fy : rnd() < .5};
            if (fits(c.x, c.y))
                return c;
        }
    };
    const at = (c, x, y) => ((c.y + (c.fy ? P - 1 - y : y)) * src.w + c.x + (c.fx ? P - 1 - x : x)) * 3;
    for (let oy = 0; oy < h; oy += STEP)
        for (let ox = 0; ox < w; ox += STEP) {
            const left = ox > 0, top = oy > 0, X = Math.min(P, w - ox), Y = Math.min(P, h - oy);
            const diff = (c, x, y) => {
                const k = at(c, x, y), o = ((oy + y) * w + ox + x) * 3;
                return (src.rgb[k] - out[o]) ** 2 + (src.rgb[k + 1] - out[o + 1]) ** 2 +
                       (src.rgb[k + 2] - out[o + 2]) ** 2;
            };
            let best, cost = 1e18;
            for (let i = 0; i < (left || top ? TRIES : 1); i++) {
                const c = pick();
                let e = 0, again = 1;
                for (let y = 0; y < Y; y += 3)
                    for (let x = 0; x < X; x += 3)
                        if ((left && x < V) || (top && y < V))
                            e += diff(c, x, y);
                for (const u of used)
                    if (Math.abs(u.x - c.x) < P * .7 && Math.abs(u.y - c.y) < P * .7)
                        again += .15 + loud(c) * .12;
                e *= again;
                if (e < cost) {
                    cost = e;
                    best = c;
                }
            }
            used.push(best);
            // cut line for every row (from the left) and column (from the top)
            const cut = (len, d) => {
                const E = [];
                for (let i = 0; i < len; i++)
                    E.push(Array.from({length : V}, (_, j) => {
                        const prev =
                            i ? Math.min(E[i - 1][j], j ? E[i - 1][j - 1] : 1e18, j < V - 1 ? E[i - 1][j + 1] : 1e18)
                              : 0;
                        return d(i, j) + prev;
                    }));
                const r = new Array(len);
                let j = E[len - 1].indexOf(Math.min(...E[len - 1]));
                for (let i = len - 1; i >= 0; i--) {
                    r[i] = j;
                    if (i)
                        j = [ j - 1, j, j + 1 ]
                                .filter(q => q >= 0 && q < V)
                                .reduce((a, b) => E[i - 1][b] < E[i - 1][a] ? b : a);
                }
                return r;
            };
            const cl = left && cut(Y, (i, j) => j < X ? diff(best, j, i) : 0),
                  ct = top && cut(X, (i, j) => j < Y ? diff(best, i, j) : 0);
            for (let y = 0; y < Y; y++)
                for (let x = 0; x < X; x++) {
                    let a = 1;
                    if (left && x < V)
                        a = Math.min(a, Math.max(0, Math.min(1, (x - cl[y] + 3) / 6)));
                    if (top && y < V)
                        a = Math.min(a, Math.max(0, Math.min(1, (y - ct[x] + 3) / 6)));
                    const k = at(best, x, y), o = ((oy + y) * w + ox + x) * 3;
                    for (let g = 0; g < 3; g++)
                        out[o + g] += (src.rgb[k + g] - out[o + g]) * a;
                }
        }
    return out;
};
