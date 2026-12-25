'use strict';
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, ji, jo, out, rs] = process.argv.slice(2), R = rs.split(',').map(Number);
const ch = readChunks(fs.readFileSync(inp)), at = ch.findIndex(c => c.type === 4),
      o = parseObject(ch[at].raw, ch[at + 1].raw, ch[at + 2].raw, ch[at + 3].raw);
const I = JSON.parse(fs.readFileSync(ji)), O = JSON.parse(fs.readFileSync(jo));
const isW = v => v.w.some(x => x[0] >= 22), key = v => v.p.map(x => x.toFixed(4)).join();
const id = new Map(), rec = [], first = [];
o.verts.forEach((v, i) => {
    if (isW(v))
        return;
    const k = key(v);
    if (!id.has(k)) {
        id.set(k, id.size);
        first.push(i);
    }
    rec[i] = id.get(k);
});
const map = [];
o.faces.forEach((f, fi) => {
    if (f.some(i => isW(o.verts[i])))
        return;
    const g = f.map(i => rec[i]);
    if (new Set(g).size < 3)
        return;
    map.push(fi);
});
const DEL = new Set(I.D.map(k => map[k]));
const dv = new Set();
for (const fi of DEL)
    for (const i of o.faces[fi])
        dv.add(i);
const DV = [...dv ].map(i => o.verts[i]);
const P = I.P.concat(O.NP);
let zl = 1e9, zh = -1e9, xl = 1e9, xh = -1e9;
for (const f of O.LF)
    for (const i of f) {
        const p = P[i];
        zl = Math.min(zl, p[2]);
        zh = Math.max(zh, p[2]);
        xl = Math.min(xl, p[0]);
        xh = Math.max(xh, p[0]);
    }
const uv = p => [R[0] + (p[2] - zl) / (zh - zl) * (R[2] - R[0]), R[1] + (p[0] - xl) / (xh - xl) * (R[3] - R[1])];
const near = p => {
    let b = null, d = 1e9;
    for (const q of DV) {
        const e = (q.p[0] - p[0]) ** 2 + (q.p[1] - p[1]) ** 2 + (q.p[2] - p[2]) ** 2;
        if (e < d) {
            d = e;
            b = q;
        }
    }
    return b;
};
const nr = new Map();
const recOf = i => {
    if (nr.has(i))
        return nr.get(i);
    const p = P[i];
    const w = i < I.P.length ? o.verts[first[i]].w : near(p).w;
    const v = {p : p.slice(), uv : uv(p), w : JSON.parse(JSON.stringify(w))};
    const src = o.verts[first[i < I.P.length ? i : 0]];
    for (const k of Object.keys(src))
        if (!(k in v))
            v[k] = JSON.parse(JSON.stringify(src[k]));
    o.verts.push(v);
    nr.set(i, o.verts.length - 1);
    return o.verts.length - 1;
};
o.faces = o.faces.filter((f, fi) => !DEL.has(fi));
for (const f of O.LF) {
    const g = f.map(recOf);
    o.faces.push(g);
}
const w = writeObject(o);
fs.writeFileSync(out, Buffer.concat(ch.map((x, i) => i >= at && i < at + 4 ? w[x.type] : x.raw)));
console.log('usuniete', DEL.size, 'kapsel trojkaty', O.LF.length, 'nowe rekordy', nr.size, 'z', zl.toFixed(1),
    zh.toFixed(1), 'x', xl.toFixed(1), xh.toFixed(1), 'tr razem', o.faces.length);
