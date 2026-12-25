'use strict';
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, texf, out, dbg] = process.argv.slice(2);
const ps = fs.readFileSync(__dirname + '/obj_preview_tex.js', 'utf8');
const rp = new Function('fs', 'zlib',
          ps.slice(ps.indexOf('function readPng'), ps.indexOf('const crcT')) + ';return readPng;')(fs, require('zlib')),
      T = rp(texf);
const ch = readChunks(fs.readFileSync(inp)), at = ch.findIndex(c => c.type === 4),
      o = parseObject(ch[at].raw, ch[at + 1].raw, ch[at + 2].raw, ch[at + 3].raw);
const WL = [ 22, 23, 24 ], WR = [ 25, 26, 27 ], WB = new Set([...WL, ...WR ]);
const FL = +(process.env.FL || 0), col = uv => {
    const u = Math.min(T.w - 1, Math.max(0, Math.floor(uv[0] * T.w))),
          v = Math.min(T.h - 1, Math.max(0, Math.floor((FL ? 1 - uv[1] : uv[1]) * T.h))), k = (v * T.w + u) * T.ch;
    return [ T.px[k], T.px[k + 1], T.px[k + 2] ];
};
const G = +(process.env.G || 1.06), Y0 = +(process.env.Y0 || 14), Z0 = +(process.env.Z0 || 4);
let wf = o.faces.map(f => {
    const uv = [ 0, 1 ].map(k => f.reduce((a, i) => a + o.verts[i].uv[k], 0) / 3), c = col(uv),
          p = [ 0, 1, 2 ].map(k => f.reduce((a, i) => a + o.verts[i].p[k], 0) / 3);
    return c[1] > c[0] * G && c[1] > c[2] * 1.25 && p[1] > Y0 && p[2] < Z0;
});
console.log("surowe", wf.filter(Boolean).length);
const key = v => v.p.map(x => x.toFixed(4)).join(), vid = new Map(), m = o.verts.map(v => {
    const k = key(v);
    if (!vid.has(k))
        vid.set(k, vid.size);
    return vid.get(k);
});
const vf = [...Array(vid.size) ].map(() => []);
o.faces.forEach((f, fi) => f.forEach(i => vf[m[i]].push(fi)));
for (let it = 0; it < 4; it++) {
    wf = o.faces.map((f, fi) => {
        let a = 0, n = 0;
        for (const i of f)
            for (const g of vf[m[i]]) {
                n++;
                a += wf[g] ? 1 : 0;
            }
        return a / n > .5;
    });
}
const cx = +(process.env.CX || -0.5);
const cls = o.faces.map((f, fi) => wf[fi] ? (f.reduce((a, i) => a + o.verts[i].p[0], 0) / 3 < cx ? 1 : 2) : 0);
const U = o.verts.map(() => new Set());
o.faces.forEach((f, fi) => f.forEach(i => U[i].add(cls[fi])));
const own = o.verts.map((_, i) => U[i].has(0) ? 0 : Math.min(...U[i]));
const dup = new Map();
let nd = 0;
o.faces.forEach((f, fi) => {
    const c = cls[fi];
    for (let k = 0; k < 3; k++) {
        const i = f[k];
        if (own[i] === c)
            continue;
        const kk = i + ':' + c;
        if (!dup.has(kk)) {
            dup.set(kk, o.verts.length);
            o.verts.push(JSON.parse(JSON.stringify(o.verts[i])));
            own.push(c);
            nd++;
        }
        f[k] = dup.get(kk);
    }
});
const isWr = own.map(c => c > 0 ? 1 : 0);
const body = o.verts.filter((v, i) => !own[i] && !v.w.some(([ b ]) => WB.has(b)));
const near = p => {
    let b = null, d = 1e9;
    for (const q of body) {
        const e = (q.p[0] - p[0]) ** 2 + (q.p[1] - p[1]) ** 2 + (q.p[2] - p[2]) ** 2;
        if (e < d) {
            d = e;
            b = q;
        }
    }
    return b;
};
let nw = 0, nb = 0;
const cache = new Map();
o.verts.forEach((v, i) => {
    if (own[i]) {
        nw++;
        const S = own[i] === 1 ? WL : WR, O = own[i] === 1 ? WR : WL;
        let w = v.w.filter(([ b ]) => S.includes(b));
        const w2 = v.w.filter(([ b ]) => O.includes(b)).map(([ b, x ]) => [S[O.indexOf(b)], x]);
        for (const [b, x] of w2) {
            const e = w.find(q => q[0] === b);
            if (e)
                e[1] += x;
            else
                w.push([ b, x ]);
        }
        if (!w.length)
            w = [ [ S[0], 100 ] ];
        const t = w.reduce((a, x) => a + x[1], 0);
        v.w = w.map(([ b, x ]) => [b, x * 100 / t]);
    } else if (v.w.some(([ b ]) => WB.has(b))) {
        nb++;
        const k = key(v);
        if (!cache.has(k))
            cache.set(k, near(v.p).w);
        v.w = JSON.parse(JSON.stringify(cache.get(k)));
    }
});
const KC = new Map();
o.verts.forEach((v, i) => {
    const k = key(v);
    if (!KC.has(k))
        KC.set(k, new Set());
    KC.get(k).add(own[i]);
});
const cen = c => {
    const q = o.verts.filter((v, i) => own[i] === c);
    return [ 0, 1, 2 ].map(k => q.reduce((a, v) => a + v.p[k], 0) / q.length);
};
const CC = {
    1 : cen(1),
    2 : cen(2)
};
let no = 0;
o.verts.forEach((v, i) => {
    if (own[i] && KC.get(key(v)).size > 1) {
        const c = CC[own[i]], d = v.p.map((x, k) => c[k] - x), l = Math.hypot(...d) || 1;
        v.p = v.p.map((x, k) => x + d[k] / l * 0.03);
        no++;
    }
});
console.log('skopiowane punkty', nd, 'odsuniete', no);
const w = writeObject(o);
fs.writeFileSync(out, Buffer.concat(ch.map((x, i) => i >= at && i < at + 4 ? w[x.type] : x.raw)));
console.log('trojkaty pokryw', wf.filter(Boolean).length, 'punkty pokryw', nw, 'punkty ciala bez kosci pokryw', nb);
if (dbg) {
    let s = '';
    o.verts.forEach((v, i) => s += `v ${v.p.join(' ')}\nvt ${isWr[i] ? 0.9 : 0.1} 0.5\n`);
    o.faces.forEach(f => s += `f ${f.map(i => (i + 1) + '/' + (i + 1)).join(' ')}\n`);
    fs.writeFileSync(dbg, s);
}
