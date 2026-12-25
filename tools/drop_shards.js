// node drop_shards.js in.msh out.msh [maxVerts=400] [list] - lists loose pieces of the main object; removes small ones that contain a cut cap (3 identical UVs)
'use strict';
const fs = require('fs');
const {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, out, mx] = process.argv.slice(2), M = +mx || 400;
const ch = readChunks(fs.readFileSync(inp)), objs = [];
ch.forEach((x, i) => {
    if (x.type === 4)
        objs.push(parseObject(x.raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw));
});
const n = objs.reduce((a, b) => a.verts.length > b.verts.length ? a : b), V = n.verts;
const dom = w => w.reduce((m, x) => x[1] > m[1] ? x : m, [ -1, -1 ])[0], id = new Map(), w = V.map(v => {
    const k = v.p.map(x => x.toFixed(4)).join();
    if (!id.has(k))
        id.set(k, id.size);
    return id.get(k);
}),
      p = [...Array(id.size).keys() ], f = a => {
          while (p[a] !== a)
              a = p[a] = p[p[a]];
          return a;
      };
for (const t of n.faces) {
    p[f(w[t[0]])] = f(w[t[1]]);
    p[f(w[t[1]])] = f(w[t[2]]);
}
const C = new Map();
for (const t of n.faces) {
    const r = f(w[t[0]]);
    if (!C.has(r))
        C.set(r, {v : new Set(), t : 0, cap : 0, b : {}, lo : [ 99, 99, 99 ], hi : [ -99, -99, -99 ]});
    const c = C.get(r);
    c.t++;
    const u = t.map(i => V[i].uv.join());
    if (u[0] === u[1] && u[1] === u[2])
        c.cap++;
    for (const i of t) {
        if (!c.v.has(w[i])) {
            const d = dom(V[i].w);
            c.b[d] = (c.b[d] || 0) + 1;
        }
        c.v.add(w[i]);
        V[i].p.forEach((x, k) => {
            c.lo[k] = Math.min(c.lo[k], x);
            c.hi[k] = Math.max(c.hi[k], x);
        });
    }
}
const del = new Set();
for (const [r, c] of [...C].sort((a, b) => b[1].v.size - a[1].v.size)) {
    const d = c.cap && c.v.size <= M;
    if (d)
        del.add(r);
    console.log(d ? 'USUWAM' : 'zostaje', 'punkty', c.v.size, 'tr', c.t, 'latki', c.cap, 'kosci', JSON.stringify(c.b),
        'zakres', c.lo.map((x, k) => x.toFixed(1) + '..' + c.hi[k].toFixed(1)).join(' '));
}
n.faces = n.faces.filter(t => !del.has(f(w[t[0]])));
const m = new Map(), nv = [];
for (const t of n.faces)
    for (let k = 0; k < 3; k++) {
        if (!m.has(t[k])) {
            m.set(t[k], nv.length);
            nv.push(V[t[k]]);
        }
        t[k] = m.get(t[k]);
    }
n.verts = nv;
console.log('po:', nv.length, 'wierzch.', n.faces.length, 'tr.');
const res = [];
let k = 0;
for (let i = 0; i < ch.length; i++) {
    if (ch[i].type !== 4) {
        res.push(ch[i].raw);
        continue;
    }
    const r = writeObject(objs[k++]);
    for (const z of [4, 5, 6, 7])
        res.push(r[z]);
    i += 3;
}
fs.writeFileSync(out, Buffer.concat(res));
