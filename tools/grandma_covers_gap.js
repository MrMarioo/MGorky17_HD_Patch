'use strict';
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, out, ff = '0.45'] = process.argv.slice(2), F = +ff;
const ch = readChunks(fs.readFileSync(inp)), at = ch.findIndex(c => c.type === 4),
      o = parseObject(ch[at].raw, ch[at + 1].raw, ch[at + 2].raw, ch[at + 3].raw);
const isW = v => v.w.some(x => x[0] >= 22), body = o.verts.filter(v => !isW(v) && v.p[1] > 12);
let n = 0;
for (const v of o.verts) {
    if (!isW(v))
        continue;
    let b = null, d = 1e9;
    for (const q of body) {
        const e = (q.p[0] - v.p[0]) ** 2 + (q.p[1] - v.p[1]) ** 2 + (q.p[2] - v.p[2]) ** 2;
        if (e < d) {
            d = e;
            b = q;
        }
    }
    const m = new Map();
    for (const [k, x] of v.w)
        m.set(k, (m.get(k) || 0) + x * F);
    for (const [k, x] of b.w)
        m.set(k, (m.get(k) || 0) + x * (1 - F));
    let w = [...m ].sort((a, c) => c[1] - a[1]).slice(0, 4);
    const s = w.reduce((a, x) => a + x[1], 0);
    v.w = w.map(([ k, x ]) => [k, x * 100 / s]);
    n++;
}
const w = writeObject(o);
fs.writeFileSync(out, Buffer.concat(ch.map((x, i) => i >= at && i < at + 4 ? w[x.type] : x.raw)));
console.log('punkty pokryw', n);
