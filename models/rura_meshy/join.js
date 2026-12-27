// node join.js out.png a.png b.png ... : puts pictures of the same height side by side
const {load, save} = require('./lib.js'), [ out, ...files ] = process.argv.slice(2), M = files.map(load);
const w = M.reduce((s, m) => s + m.w, 0), h = M[0].h, o = {
    w,
    h,
    c : [ 0, 1, 2 ].map(() => new Float32Array(w * h))
};
let at = 0;
for (const m of M) {
    for (let y = 0; y < h; y++)
        for (let x = 0; x < m.w; x++)
            o.c.forEach((p, k) => p[y * w + at + x] = m.c[k][y * m.w + x]);
    at += m.w;
}
save(out, o);
