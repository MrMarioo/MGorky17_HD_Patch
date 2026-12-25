'use strict';
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, out, od = '0.35', my = '12'] = process.argv.slice(2), OD = +od, MY = +my;
const ch = readChunks(fs.readFileSync(inp)), at = ch.findIndex(c => c.type === 4),
      o = parseObject(ch[at].raw, ch[at + 1].raw, ch[at + 2].raw, ch[at + 3].raw);
const isW = v => v.w.some(x => x[0] >= 22),
      WT = o.faces.filter(f => f.every(i => isW(o.verts[i]))).map(f => f.map(i => o.verts[i].p));
const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      sub = (a, b) => a.map((x, k) => x - b[k]);
const N = o.verts.map(() => [0, 0, 0]);
for (const f of o.faces) {
    const n = cr(sub(o.verts[f[1]].p, o.verts[f[0]].p), sub(o.verts[f[2]].p, o.verts[f[0]].p));
    for (const i of f)
        for (let k = 0; k < 3; k++)
            N[i][k] += n[k];
}
const key = v => v.p.map(x => x.toFixed(4)).join();
const NK = new Map();
o.verts.forEach((v, i) => {
    const k = key(v);
    const a = NK.get(k) || [ 0, 0, 0 ];
    NK.set(k, a.map((x, j) => x + N[i][j]));
});
const up = p => {
    let best = 1e9;
    for (const [a, b, c] of WT) {
        const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
        if (Math.abs(d) < 1e-9)
            continue;
        const l1 = ((b[2] - c[2]) * (p[0] - c[0]) + (c[0] - b[0]) * (p[2] - c[2])) / d,
              l2 = ((c[2] - a[2]) * (p[0] - c[0]) + (a[0] - c[0]) * (p[2] - c[2])) / d, l3 = 1 - l1 - l2;
        if (l1 < 0 || l2 < 0 || l3 < 0)
            continue;
        const y = l1 * a[1] + l2 * b[1] + l3 * c[1];
        if (y > p[1] && y < best)
            best = y;
    }
    return best;
};
const done = new Map();
let n = 0, dy = 0;
for (const v of o.verts) {
    if (isW(v) || v.p[1] < MY)
        continue;
    const k = key(v);
    if (!done.has(k)) {
        const nn = NK.get(k), l = Math.hypot(...nn) || 1;
        let t = null;
        if (nn[1] / l > 0.2) {
            const y = up(v.p);
            if (y < 1e8 && y - OD > v.p[1] + 0.05)
                t = y - OD;
        }
        done.set(k, t);
    }
    const t = done.get(k);
    if (t !== null) {
        dy = Math.max(dy, t - v.p[1]);
        v.p = [ v.p[0], t, v.p[2] ];
        n++;
    }
}
const w = writeObject(o);
fs.writeFileSync(out, Buffer.concat(ch.map((x, i) => i >= at && i < at + 4 ? w[x.type] : x.raw)));
console.log('podniesione punkty', n, 'najwiecej o', dy.toFixed(2));
