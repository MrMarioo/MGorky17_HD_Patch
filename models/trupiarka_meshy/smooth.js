// node smooth.js in.png out.png : takes most of the coarse Meshy weave off the texture and keeps folds, streaks and the outlines of the stains
const {readPng, writePng} = require('./image.js'), L = require('./layout.js');
const [inp, out] = process.argv.slice(2), t = readPng(inp), {w, h} = t, N = w * h;
const src = Float32Array.from(t.rgb), LEG = L.SHEET_H;

const pass = (a, guide, sigma, range, dx, dy) => {
    const r = Math.ceil(sigma * 2.2), o = new Float32Array(a.length), table = new Float32Array(1024);
    const near = Array.from({length : 2 * r + 1}, (_, i) => Math.exp(-((i - r) ** 2) / 2 / sigma / sigma));
    table.forEach((_, i) => table[i] = Math.exp(-((i / 4) ** 2) / 2 / range / range));
    for (let y = 0; y < h; y++) {
        const y0 = y < LEG ? 0 : LEG, y1 = y < LEG ? LEG - 1 : h - 1;
        for (let x = 0; x < w; x++) {
            const k = (y * w + x) * 3;
            let s = 0, p = 0, q = 0, c = 0;
            for (let i = -r; i <= r; i++) {
                const X = Math.max(0, Math.min(w - 1, x + i * dx)), Y = Math.max(y0, Math.min(y1, y + i * dy));
                const e = (Y * w + X) * 3;
                let g = near[i + r];
                if (guide) {
                    const d = Math.abs(guide[e] - guide[k]) + 2 * Math.abs(guide[e + 1] - guide[k + 1]) +
                              Math.abs(guide[e + 2] - guide[k + 2]);
                    g *= table[Math.min(1023, d | 0)];
                }
                s += g;
                p += g * a[e];
                q += g * a[e + 1];
                c += g * a[e + 2];
            }
            o[k] = p / s;
            o[k + 1] = q / s;
            o[k + 2] = c / s;
        }
    }
    return o;
};
const both = (a, guide, sigma, range) => pass(pass(a, guide, sigma, range, 1, 0), guide, sigma, range, 0, 1);

let guide = both(src, null, 4.2);
for (let i = 0; i < 3; i++)
    guide = both(src, guide, 4.2, 11);
const px = Buffer.alloc(N * 3), fine = both(src, null, .9), soft = both(guide, null, 3);
for (let i = 0; i < N * 3; i++) {
    const k = i - i % 3, sheet = k < LEG * w * 3, red = soft[k] - (soft[k + 1] + soft[k + 2]) / 2;
    // stains keep their own outlines
    const stain = sheet ? Math.max(0, Math.min(1, (red - 24) / 24)) : 0;
    const weave = (sheet ? .2 : .45) * Math.max(-45, Math.min(45, src[i] - guide[i]));
    px[i] = Math.max(0, Math.min(255, Math.round(guide[i] + weave * (1 - stain) + .8 * stain * (fine[i] - guide[i]))));
}
writePng(out, w, h, px);
