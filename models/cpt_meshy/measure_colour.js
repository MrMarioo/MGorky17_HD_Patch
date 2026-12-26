// node measure_colour.js marks.json original|new model.msh texture.png [marks.json original|new model.msh texture.png ...] : area-weighted colour of the used texture in every zone; texture.png,mask.png = zones found by the colours of the second one
const fs = require('fs'), A = require('../../tools/anim_lib.js'), {readPng} = require('../../tools/pngread.js'),
      {zones, lum} = require('./zones.js');
exports.measure = (model, texture, marks, mask = texture) => {
    const o = A.load(model).sort((x, y) => y.verts.length - x.verts.length)[0], t = readPng(texture), T = readPng(mask),
          S = {};
    for (const f of o.faces) {
        const [p, q, r] = f.map(k => o.verts[k]), e = q.p.map((x, k) => x - p.p[k]), g = r.p.map((x, k) => x - p.p[k]);
        const ar = Math.hypot(e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]) / 2,
              n = Math.max(1, Math.ceil(Math.sqrt(ar / .002)));
        for (let u = 0; u < n; u++)
            for (let v = 0; v < n - u; v++) {
                const b = (u + 1 / 3) / n, c = (v + 1 / 3) / n, d = 1 - b - c;
                const P = [ 0, 1, 2 ].map(k => p.p[k] * d + q.p[k] * b + r.p[k] * c), [ X, Y ] = [ 0, 1 ].map(k => {
                    const w = p.uv[k] * d + q.uv[k] * b + r.uv[k] * c, s = k ? t.h : t.w;
                    return Math.min(s - 1, Math.floor((w - Math.floor(w)) * s));
                });
                const at = (Y * t.w + X) * 3, pick = t => [...t.px.subarray(at, at + 3)], col = pick(t),
                      w = ar / (n * (n + 1) / 2), Z = {...zones(P, pick(T), marks), calosc : 1};
                for (const k of Object.keys(Z)) {
                    const a = S[k] ??= [ 0, 0, 0, 0, 0 ], z = w * Z[k];
                    a[0] += z;
                    col.forEach((x, i) => a[i + 1] += x * z);
                    a[4] += lum(col) ** 2 * z;
                }
            }
    }
    const R = {};
    for (const k of Object.keys(S)) {
        const rgb = S[k].slice(1, 4).map(x => x / S[k][0]);
        R[k] = {
            share : S[k][0] / S.calosc[0],
            rgb,
            lum : lum(rgb),
            dev : Math.sqrt(Math.max(0, S[k][4] / S[k][0] - lum(rgb) ** 2))
        };
    }
    return R;
};
if (require.main === module) {
    const a = process.argv.slice(2);
    for (let i = 0; i < a.length; i += 4) {
        console.log(a[i + 3]);
        for (const [k, r] of Object.entries(exports.measure(a[i + 2], a[i + 3].split(',')[0],
                 JSON.parse(fs.readFileSync(a[i]))[a[i + 1]], a[i + 3].split(',').pop())))
            console.log('  ' + k.padEnd(10), (r.share * 100).toFixed(1).padStart(5) + '%', 'jasnosc',
                r.lum.toFixed(1).padStart(6), 'rozrzut', r.dev.toFixed(1).padStart(5), 'RGB',
                r.rgb.map(x => x.toFixed(0)).join(' '));
    }
}
