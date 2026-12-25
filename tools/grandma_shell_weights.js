'use strict';
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, out, nv, nf, it = '30'] = process.argv.slice(2);
const ch = readChunks(fs.readFileSync(inp)), at = ch.findIndex(c => c.type === 4),
      o = parseObject(ch[at].raw, ch[at + 1].raw, ch[at + 2].raw, ch[at + 3].raw);
const V0 = o.verts.length - (+nv), F = o.faces.slice(o.faces.length - (+nf)), nb = new Map();
for (const f of F)
    for (const a of f)
        for (const b of f)
            if (a !== b) {
                if (!nb.has(a))
                    nb.set(a, new Set());
                nb.get(a).add(b);
            }
let W = new Map();
for (let i = V0; i < o.verts.length; i++) {
    const m = {};
    for (const [b, w] of o.verts[i].w)
        m[b] = (m[b] || 0) + w;
    W.set(i, m);
}
for (let k = 0; k < +it; k++) {
    const N = new Map();
    for (const [i, m] of W) {
        const s = {...m};
        let n = 1;
        for (const j of nb.get(i) || []) {
            for (const b in W.get(j))
                s[b] = (s[b] || 0) + W.get(j)[b];
            n++;
        }
        for (const b in s)
            s[b] /= n;
        N.set(i, s);
    }
    W = N;
}
for (const [i, m] of W) {
    let e = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const t = e.reduce((s, x) => s + x[1], 0);
    o.verts[i].w = e.map(([ b, w ]) => [+b, w * 100 / t]);
}
const w = writeObject(o);
fs.writeFileSync(out, Buffer.concat(ch.map((x, i) => i >= at && i < at + 4 ? w[x.type] : x.raw)));
console.log('wygladzone punkty', W.size);
