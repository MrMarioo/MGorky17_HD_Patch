// node msh_fit_y.js in.msh orig.msh out.msh - stretch Y so feet/top match the original (ICP in meshy2msh shrinks models, feet hover)
const fs = require('fs');
const {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [a, b, o] = process.argv.slice(2);
const get = (f, big) => {
    const c = readChunks(fs.readFileSync(f)), r = [];
    c.forEach((x, i) => {
        if (x.type === 4) {
            const q = parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw);
            r.push(q);
        }
    });
    const u = big ? r.filter(q => q.verts.length > 1000) : r;
    let l = 1e9, h = -1e9;
    for (const q of u)
        for (const v of q.verts) {
            l = Math.min(l, v.p[1]);
            h = Math.max(h, v.p[1]);
        }
    return {c, r, l, h};
};
const n = get(a, 1), g = get(b);
const s = (g.h - g.l) / (n.h - n.l);
let k = 0;
const res = [];
for (let i = 0; i < n.c.length; i++) {
    if (n.c[i].type !== 4) {
        res.push(n.c[i].raw);
        continue;
    }
    const q = n.r[k++];
    if (q.verts.length > 1000)
        for (const v of q.verts)
            v.p[1] = g.l + (v.p[1] - n.l) * s;
    const w = writeObject(q);
    for (const t of [4, 5, 6, 7])
        res.push(w[t]);
    i += 3;
}
fs.writeFileSync(o, Buffer.concat(res));
console.log(
    o, 'Y', n.l.toFixed(2) + '..' + n.h.toFixed(2), '->', g.l.toFixed(2) + '..' + g.h.toFixed(2), 'x' + s.toFixed(3));
