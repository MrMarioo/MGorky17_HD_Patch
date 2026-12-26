// node rigid.js in.msh out.msh mask.png [check.msh] : the backpack, the holster, the arm pockets and the head with its cap each follow exactly one bone, the cloth around them blends into it; mask.png = materials from texture.js; check.msh = copy whose uv show the rigid parts
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      s = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [inp, out, maskf, check] = process.argv.slice(2), ch = readChunks(fs.readFileSync(inp)), T = readPng(maskf);
const at = ch.map((c, i) => c.type === 4 ? i : -1).filter(i => i >= 0).pop(),
      o = parseObject(ch[at].raw, ch[at + 1].raw, ch[at + 2].raw, ch[at + 3].raw);
const key = v => v.p.map(x => Math.fround(x)).join(), id = new Map(), P = [], W = [], C = [];
const w = o.verts.map(v => {
    const k = key(v);
    if (!id.has(k)) {
        id.set(k, P.length);
        P.push(v.p);
        W.push(new Map(v.w));
        C.push([]);
    }
    const q = (Math.min(T.h - 1, Math.floor(v.uv[1] * T.h)) * T.w + Math.min(T.w - 1, Math.floor(v.uv[0] * T.w))) * 3;
    C[id.get(k)].push([ T.rgb[q], T.rgb[q + 1], T.rgb[q + 2] ].join());
    return id.get(k);
});
const N = P.map(() => new Set());
for (const f of o.faces)
    for (let k = 0; k < 3; k++) {
        const a = w[f[k]], b = w[f[(k + 1) % 3]];
        if (a !== b)
            N[a].add(b), N[b].add(a);
    }
// the uv of a border point can touch the island of another part, so the hand is excluded by its bones
const maroon = C.map((c, i) => c.includes('160,30,60') && ![20, 21, 22, 15, 16, 17].some(b => (W[i].get(b) || 0) > 50)),
      rigid = P.map(([ x, y, z ], i) => {
          const m = maroon[i];
          if (y > 24.1)
              return 10;
          if (Math.abs(x) < 2.8 && y > 18 && y < 23.4 && (z < -1.95 || m && z < -.9))
              return 9;
          if (m && x < -1.9 && y > 9 && y < 15.2)
              return 1;
          if (m && y > 17 && Math.abs(x) > 2.6)
              return x > 0 ? 14 : 19;
          return -1;
      });
// small islands of another material inside a rigid part (straps, studs, buckles)
for (let it = 0; it < 4; it++)
    P.forEach((p, i) => {
        if (rigid[i] >= 0)
            return;
        const c = {};
        N[i].forEach(j => rigid[j] >= 0 && (c[rigid[j]] = (c[rigid[j]] || 0) + 1));
        const [b, n] = Object.entries(c).sort((x, y) => y[1] - x[1])[0] || [ -1, 0 ];
        if (n > N[i].size * .7)
            rigid[i] = +b;
    });
rigid.forEach((b, i) => {
    if (b >= 0)
        W[i] = new Map([ [ b, 100 ] ]);
});
let ring = rigid.map(b => b >= 0 ? 0 : 99);
for (let r = 1; r <= 5; r++)
    ring = ring.map((x, i) => Math.min(x, [...N[i] ].some(j => ring[j] === r - 1) ? r : 99));
for (let it = 0; it < 12; it++) {
    const Q = W.map((m, i) => {
        if (rigid[i] >= 0 || ring[i] > 5)
            return m;
        const q = new Map();
        for (const [b, x] of m)
            q.set(b, x * .5);
        for (const j of N[i])
            for (const [b, x] of W[j])
                q.set(b, (q.get(b) || 0) + x * .5 / N[i].size);
        return q;
    });
    Q.forEach((m, i) => W[i] = m);
}
const final = W.map(m => {
    const e = [...m ].sort((a, b) => b[1] - a[1]).slice(0, 4).filter(x => x[1] > 1),
          t = e.reduce((a, x) => a + x[1], 0), r = e.map(x => [x[0], Math.round(x[1] * 100 / t)]);
    r[0][1] += 100 - r.reduce((a, x) => a + x[1], 0);
    return r;
});
o.verts.forEach((v, i) => v.w = final[w[i]].map(x => x.slice()));
const save = f => {
    const q = writeObject(o);
    fs.writeFileSync(f, Buffer.concat(ch.map((c, k) => k >= at && k < at + 4 ? q[c.type] : c.raw)));
};
save(out);
const n = {};
rigid.forEach(b => b >= 0 && (n[b] = (n[b] || 0) + 1));
console.log('rigid points per bone', JSON.stringify(n), 'of', P.length);
if (check) {
    const col = {9 : .1, 1 : .3, 14 : .5, 19 : .7, 10 : .9};
    o.verts.forEach((v, i) => v.uv = [ rigid[w[i]] < 0 ? .02 : col[rigid[w[i]]], .5 ]);
    save(check);
}
