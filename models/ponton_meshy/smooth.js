// node smooth.js bake.png out.png : removes glued-on Meshy details from the baked fields and turns the coarse weave into fine grain
const {load, writePng, clamp, step, blur} = require('./lib.js'), L = require('./layout.js'), {W, F, PAD} = L;
const [inp, out] = process.argv.slice(2), t = load(inp);

const field = (name, f) => {
    const [x0, y0, w, h] = F[name], X = x0 - PAD, Y = y0 - PAD, fw = w + 2 * PAD, fh = h + 2 * PAD,
                      m = new Float32Array(fw * fh * 3);
    for (let y = 0; y < fh; y++)
        m.set(t.rgb.subarray(((Y + y) * W + X) * 3, ((Y + y) * W + X + fw) * 3), y * fw * 3);
    const o = f(m, fw, fh);
    for (let y = 0; y < fh; y++)
        t.rgb.set(o.subarray(y * fw * 3, (y + 1) * fw * 3), ((Y + y) * W + X) * 3);
};
// Places to paint over, in pixels of the texture: x0, y0, x1, y1, then the way to the place that gives the grain.
const REPAIRS = {
    tube0 : [
        [ 1126, 52, 1366, 94, 300, 0 ], [ 1752, 46, 1862, 94, -120, 0 ], [ 1908, 104, 2014, 236, -110, 60 ],
        [ 1914, 52, 1966, 96, -70, 0 ], [ 388, 320, 434, 600, 60, 0 ], [ 1512, 320, 1578, 600, -80, 0 ],
        [ 0, 270, 112, 616, 130, 0 ], [ 1990, 400, 2048, 510, -80, 0 ]
    ],
    tube1 : [
        [ 1120, 666, 1368, 718, 300, 0 ], [ 1750, 662, 1862, 714, -120, 0 ], [ 388, 936, 434, 1216, 60, 0 ],
        [ 1512, 936, 1578, 1216, -80, 0 ], [ 0, 880, 114, 1232, 130, 0 ], [ 1990, 1010, 2048, 1126, -80, 0 ]
    ],
    band1 : [ [ 1580, 1230, 1640, 1376, -70, 0 ], [ 1896, 1230, 1950, 1376, -70, 0 ] ],
    band3 : [ [ 1580, 1370, 1640, 1516, -70, 0 ], [ 1896, 1370, 1950, 1516, -70, 0 ] ],
    hoodSide : [ [ 1446, 1972, 1568, 2042, -200, 0 ] ]
};
// Patch with marks that look like letters: only its plain colour stays inside the frame.
const PLAIN = {
    tube1 : [ 1690, 774, 1808, 838 ]
};
const repair = (name, m, w, h) => {
    const list = REPAIRS[name];
    if (!list)
        return m;
    const X = F[name][0] - PAD, Y = F[name][1] - PAD, ok = new Uint8Array(w * h).fill(1);
    for (const [x0, y0, x1, y1] of list)
        for (let y = Math.max(0, y0 - Y); y < Math.min(h, y1 - Y); y++)
            for (let x = Math.max(0, x0 - X); x < Math.min(w, x1 - X); x++)
                ok[y * w + x] = 0;
    const base = blur(m, w, h, 3, 60, 12, ok), near = blur(m, w, h, 3, 12, 6, ok), o = Float32Array.from(m);
    for (const [x0, y0, x1, y1, dx, dy] of list)
        for (let y = Math.max(0, y0 - Y); y < Math.min(h, y1 - Y); y++)
            for (let x = Math.max(0, x0 - X); x < Math.min(w, x1 - X); x++) {
                const edge = Math.min(x + X - x0, x1 - 1 - x - X, y + Y - y0, y1 - 1 - y - Y), k = step(0, 7, edge),
                      i = (y * w + x) * 3;
                const q = (clamp(y + dy, 0, h - 1) * w + clamp(x + dx, 0, w - 1)) * 3;
                for (let c = 0; c < 3; c++) {
                    const grain = dx || dy ? m[q + c] - near[q + c] : 0;
                    o[i + c] = m[i + c] + k * (base[i + c] + grain - m[i + c]);
                }
            }
    if (PLAIN[name]) {
        const [x0, y0, x1, y1] = PLAIN[name], inside = new Uint8Array(w * h);
        for (let y = y0 - Y; y < y1 - Y; y++)
            inside.fill(1, y * w + x0 - X, y * w + x1 - X);
        const flat = blur(m, w, h, 3, 16, 16, inside);
        for (let y = y0 - Y; y < y1 - Y; y++)
            for (let x = x0 - X; x < x1 - X; x++) {
                const k = .9 * step(0, 5, Math.min(x + X - x0, x1 - 1 - x - X, y + Y - y0, y1 - 1 - y - Y)),
                      i = (y * w + x) * 3;
                for (let c = 0; c < 3; c++)
                    o[i + c] += k * (flat[i + c] - o[i + c]);
            }
    }
    return o;
};

// One direction of a bilateral filter that takes its edges from guide.
const pass = (a, guide, w, h, sigma, range, dx, dy) => {
    const r = Math.ceil(sigma * 2.2), o = new Float32Array(a.length), table = new Float32Array(1024);
    const near = Array.from({length : 2 * r + 1}, (_, i) => Math.exp(-((i - r) ** 2) / 2 / sigma / sigma));
    table.forEach((_, i) => table[i] = Math.exp(-((i / 4) ** 2) / 2 / range / range));
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const k = (y * w + x) * 3;
            let s = 0, p = 0, q = 0, c = 0;
            for (let i = -r; i <= r; i++) {
                const e = (clamp(y + i * dy, 0, h - 1) * w + clamp(x + i * dx, 0, w - 1)) * 3;
                const d = Math.abs(guide[e] - guide[k]) + 2 * Math.abs(guide[e + 1] - guide[k + 1]) +
                          Math.abs(guide[e + 2] - guide[k + 2]);
                const g = near[i + r] * table[Math.min(1023, d | 0)];
                s += g;
                p += g * a[e];
                q += g * a[e + 1];
                c += g * a[e + 2];
            }
            o[k] = p / s;
            o[k + 1] = q / s;
            o[k + 2] = c / s;
        }
    return o;
};
const unweave = (m, w, h, sigma, keep) => {
    let guide = blur(m, w, h, 3, sigma);
    for (let i = 0; i < 3; i++)
        guide = pass(pass(m, guide, w, h, sigma, 11, 1, 0), guide, w, h, sigma, 11, 0, 1);
    return guide.map((v, i) => v + keep * clamp(m[i] - v, -40, 40));
};
const STRENGTH = {
    tube0 : [ 4.4, .2 ],
    tube1 : [ 4.4, .2 ],
    band0 : [ 3, .3 ],
    band1 : [ 3, .3 ],
    band2 : [ 3, .3 ],
    band3 : [ 3, .3 ],
    hoodSide : [ 2, .3 ],
    hoodTop : [ 2.4, .25 ],
    shaft : [ 4.5, .08 ],
    rod : [ 3, .2 ]
};
for (const [name, [ sigma, keep ]] of Object.entries(STRENGTH))
    field(name, (m, w, h) => unweave(repair(name, m, w, h), w, h, sigma, keep));
writePng(out, W, W, t.rgb);
