// node uvcheck.js posed.glb model.msh : share of the model surface whose texture samples fall outside the UV islands of the source, or on an island from another place of the body
const fs = require('fs'), A = require('../../tools/anim_lib.js'), [ glb, msh ] = process.argv.slice(2), S = 2048;
const b = fs.readFileSync(glb), jl = b.readUInt32LE(12), J = JSON.parse(b.toString('utf8', 20, 20 + jl)), B0 = 28 + jl;
const view = (i, C, n) => {
    const a = J.accessors[i], o = b.byteOffset + B0 + J.bufferViews[a.bufferView].byteOffset;
    return new C(b.buffer.slice(o, o + a.count * n * 4));
};
const P = view(0, Float32Array, 3), T = view(1, Float32Array, 2), I = view(2, Uint32Array, 1),
      at = new Float32Array(S * S * 3).fill(NaN);
const raster = (uv, put) => {
    const [a, c, d] = uv.map(q => [q[0] * S - .5, q[1] * S - .5]),
                 D = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]);
    if (!D)
        return;
    const X = [ a, c, d ].map(q => q[0]), Y = [ a, c, d ].map(q => q[1]);
    for (let y = Math.max(0, Math.ceil(Math.min(...Y) - .5)); y <= Math.min(S - 1, Math.max(...Y) + .5); y++)
        for (let x = Math.max(0, Math.ceil(Math.min(...X) - .5)); x <= Math.min(S - 1, Math.max(...X) + .5); x++) {
            const v = ((x - a[0]) * (d[1] - a[1]) - (y - a[1]) * (d[0] - a[0])) / D,
                  w = ((c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0])) / D;
            if (v >= 0 && w >= 0 && v + w <= 1)
                put(x, y, 1 - v - w, v, w);
        }
};
for (let i = 0; i < I.length; i += 3) {
    const t = [ I[i], I[i + 1], I[i + 2] ];
    raster(t.map(k => [T[k * 2], T[k * 2 + 1]]), (x, y, ...g) => {
        for (let c = 0; c < 3; c++)
            at[(y * S + x) * 3 + c] = t.reduce((s, k, n) => s + P[k * 3 + c] * g[n], 0);
    });
}
const o = A.load(msh).at(-1);
let all = 0, empty = 0, alien = 0;
const worst = [];
for (const f of o.faces) {
    const v = f.map(i => o.verts[i]);
    let bad = 0;
    raster(v.map(q => q.uv), (x, y, ...g) => {
        all++;
        const k = (y * S + x) * 3;
        if (isNaN(at[k]))
            return empty++;
        const p = [ 0, 1, 2 ].map(c => v.reduce((s, q, n) => s + q.p[c] * g[n], 0));
        if (Math.hypot(p[0] - at[k], p[1] - at[k + 1], p[2] - at[k + 2]) > .6)
            alien++, bad++;
    });
    if (bad)
        worst.push([ bad, v[0].p.map(x => x.toFixed(1)).join(' ') ]);
}
worst.sort((x, y) => y[0] - x[0]);
console.log('pikseli', all, 'poza wyspami', (empty / all * 100).toFixed(2) + '%', 'obca wyspa', alien,
    (alien / all * 100).toFixed(3) + '%', 'trojkatow', worst.length,
    worst.slice(0, 5).map(w => w.join('@')).join(' | '));
