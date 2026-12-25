// node squeaker_fix.js in out - Squeaker only: whole head incl. jaw and horns on bone 10 with a soft neck, braid bones 12-17 unused, tail bones by length
const fs = require('fs');
const {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [a, b] = process.argv.slice(2), c = readChunks(fs.readFileSync(a)), o = [];
c.forEach((x, i) => {
    if (x.type === 4)
        o.push(parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw));
});
const n = o.reduce((p, q) => p.verts.length > q.verts.length ? p : q);
const T = [ [ 18, .4 ], [ 19, -1.7 ], [ 20, -3.8 ], [ 21, -5.4 ], [ 22, -7.4 ] ];
let h = 0, t = 0;
for (const v of n.verts) {
    const m = new Map(), add = (k, x) => x > 0 && m.set(k, (m.get(k) || 0) + x);
    let core = 0, tail = 0;
    for (const [k, x] of v.w) {
        if (k === 1 || (k >= 10 && k <= 17))
            core += x;
        else if (k >= 19 && k <= 22 && v.p[2] < -1.7)
            tail += x;
        else
            add(k, x);
    }
    if (core) {
        let s = Math.max(0, Math.min(1, (v.p[2] - 5.9) / 1.2));
        s = s * s * (3 - 2 * s);
        add(10, core * s);
        add(1, core * (1 - s));
        h++;
    }
    if (tail) {
        const z = v.p[2];
        let i = 0;
        while (i < T.length - 2 && z < T[i + 1][1])
            i++;
        const s = Math.max(0, Math.min(1, (T[i][1] - z) / (T[i][1] - T[i + 1][1])));
        add(T[i][0], tail * (1 - s));
        add(T[i + 1][0], tail * s);
        t++;
    }
    const e = [...m ].filter(x => x[1] > 1.5).sort((x, y) => y[1] - x[1]).slice(0, 4),
          s = e.reduce((q, x) => q + x[1], 0);
    v.w = e.map(([ k, x ]) => [k, x * 100 / s]);
}
console.log('tulow/glowa', h, 'ogon', t);
const r = [];
let k = 0;
for (let i = 0; i < c.length; i++) {
    if (c[i].type !== 4) {
        r.push(c[i].raw);
        continue;
    }
    const w = writeObject(o[k++]);
    for (const q of [4, 5, 6, 7])
        r.push(w[q]);
    i += 3;
}
fs.writeFileSync(b, Buffer.concat(r));
