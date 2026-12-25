// node arm_fit.js in.msh orig.msh out.msh "18,19,20,21,22;24,25,26,27,28" shoulderY
// Slides each arm (vertices dominated by the listed bones) onto the original arm's centre line, so the hand sits where the
// game attaches the weapon. Weights stay; displacement fades to 0 at the shoulder.
'use strict';
const fs = require('fs');
const {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, orig, out, sets, shS] = process.argv.slice(2), SH = +shS;
const load = f => {
    const c = readChunks(fs.readFileSync(f)), r = [];
    c.forEach((x, i) => {
        if (x.type === 4)
            r.push(parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw));
    });
    return [ c, r ];
};
const dom = w => w.reduce((m, x) => x[1] > m[1] ? x : m, [ -1, -1 ])[0],
      big = r => r.reduce((a, b) => a.verts.length > b.verts.length ? a : b);
const [ch, no] = load(inp), [, oo ] = load(orig), n = big(no), om = big(oo);
const id = new Map(), w = n.verts.map(v => {
    const k = v.p.map(x => x.toFixed(4)).join();
    if (!id.has(k))
        id.set(k, id.size);
    return id.get(k);
}),
      N = id.size, P = [], lab = new Int8Array(N).fill(-1);
const L = sets.split(';').map(s => new Set(s.split(',').map(Number)));
n.verts.forEach((v, i) => {
    P[w[i]] = v.p.slice();
    L.forEach((s, k) => {
        if (s.has(dom(v.w)))
            lab[w[i]] = k;
    });
});
const adj = Array.from({length : N}, () => new Set());
for (const f of n.faces)
    for (let k = 0; k < 3; k++) {
        const a = w[f[k]], b = w[f[(k + 1) % 3]];
        if (a !== b) {
            adj[a].add(b);
            adj[b].add(a);
        }
    }
let dp = P.map(() => [0, 0, 0]);
const rng = (q, k) => {
    const s = q.map(p => p[k]).sort((a, b) => a - b);
    return [ s[Math.floor(s.length * .03)], s[Math.floor(s.length * .97)] ];
};
L.forEach((set, si) => {
    const o = [];
    for (const f of om.faces) {
        const v = f.map(i => om.verts[i]);
        if (!v.every(x => set.has(dom(x.w))))
            continue;
        const [a, b, c] = v.map(x => x.p);
        for (let i = 0; i <= 24; i++)
            for (let j = 0; j <= 24 - i; j++)
                o.push([ 0, 1, 2 ].map(k => a[k] + (b[k] - a[k]) * i / 24 + (c[k] - a[k]) * j / 24));
    }
    const idx = [...lab.keys() ].filter(i => lab[i] === si), q = idx.map(i => P[i]), lo = Math.min(...o.map(p => p[1])),
          ln = Math.min(...q.map(p => p[1]));
    const fy = y => y >= SH ? y : SH - (SH - y) * (SH - lo) / (SH - ln);
    const q2 = q.map(p => [p[0], fy(p[1]), p[2]]);
    const mid = (pts, y) => {
        const s = pts.filter(p => Math.abs(p[1] - y) < .6);
        return s.length < 6 ? null : [ 0, 2 ].map(k => {
            const r = rng(s, k);
            return (r[0] + r[1]) / 2;
        });
    };
    let line = [];
    for (let y = lo + .5; y < SH - 1.5; y += .5) {
        const a = mid(o, y), b = mid(q2, y);
        if (a && b)
            line.push([ y, a[0] - b[0], a[1] - b[1] ]);
    }
    for (let t = 0; t < 3; t++)
        line = line.map((r, i) => [r[0], ...[1, 2].map(k => {
            const z = line.slice(Math.max(0, i - 1), i + 2);
            return z.reduce((s, x) => s + x[k], 0) / z.length;
        })]);
    line.push([ SH, 0, 0 ]);
    console.log('reka', si, 'dol oryg', lo.toFixed(1), 'nowy', ln.toFixed(1), ' y:dx/dz',
        line.map(r => r.map(x => x.toFixed(1)).join('/')).join('  '));
    const at = y => {
        if (y <= line[0][0])
            return line[0].slice(1);
        for (let i = 1; i < line.length; i++)
            if (y <= line[i][0]) {
                const t = (y - line[i - 1][0]) / (line[i][0] - line[i - 1][0]);
                return [ 1, 2 ].map(k => line[i - 1][k] * (1 - t) + line[i][k] * t);
            }
        return [ 0, 0 ];
    };
    idx.forEach((i, k) => {
        const y = q2[k][1], d = at(y);
        dp[i] = [ d[0], y - P[i][1], d[1] ];
    });
});
for (let it = 0; it < 30; it++)
    dp = dp.map((d, i) => {
        if (lab[i] < 0 && ![...adj[i]].some(j => dp[j][0] || dp[j][2]))
            return d;
        const m = [ 0, 0, 0 ];
        for (const j of adj[i])
            for (let k = 0; k < 3; k++)
                m[k] += dp[j][k] / adj[i].size;
        return d.map((x, k) => x * .5 + m[k] * .5);
    });
n.verts.forEach((v, i) => { v.p = P[w[i]].map((x, k) => x + dp[w[i]][k]); });
const res = [];
let k = 0;
for (let i = 0; i < ch.length; i++) {
    if (ch[i].type !== 4) {
        res.push(ch[i].raw);
        continue;
    }
    const r = writeObject(no[k++]);
    for (const q of [4, 5, 6, 7])
        res.push(r[q]);
    i += 3;
}
fs.writeFileSync(out, Buffer.concat(res));
let a = '';
for (const v of n.verts)
    a += `v ${v.p.join(' ')}\n`;
for (const v of n.verts)
    a += `vt ${v.uv[0]} ${1 - v.uv[1]}\n`;
fs.writeFileSync(out + '.after.obj', a + n.faces.map(f => 'f ' + f.map(i => `${i + 1}/${i + 1}`).join(' ')).join('\n'));
