'use strict';
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, hj, out, dp = '0.3', my = '10'] = process.argv.slice(2), DEP = +dp, MY = +my;
const ch = readChunks(fs.readFileSync(inp)), at = ch.findIndex(c => c.type === 4),
      o = parseObject(ch[at].raw, ch[at + 1].raw, ch[at + 2].raw, ch[at + 3].raw), H = JSON.parse(fs.readFileSync(hj));
const isW = v => v.w.some(x => x[0] >= 22), C = 0.25;
const grid = (tris) => {
    const G = new Map();
    tris.forEach((t, ti) => {
        const xs = t.map(p => p[0]), zs = t.map(p => p[2]);
        for (let gx = Math.floor(Math.min(...xs) / C); gx <= Math.floor(Math.max(...xs) / C); gx++)
            for (let gz = Math.floor(Math.min(...zs) / C); gz <= Math.floor(Math.max(...zs) / C); gz++) {
                const k = gx + ',' + gz;
                if (!G.has(k))
                    G.set(k, []);
                G.get(k).push(ti);
            }
    });
    return G;
};
const hitY = (tris, G, p, skip) => {
    const L = G.get(Math.floor(p[0] / C) + ',' + Math.floor(p[2] / C)) || [], r = [];
    for (const ti of L) {
        if (skip && skip(ti))
            continue;
        const [a, b, c] = tris[ti], d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
        if (Math.abs(d) < 1e-12)
            continue;
        const l1 = ((b[2] - c[2]) * (p[0] - c[0]) + (c[0] - b[0]) * (p[2] - c[2])) / d,
              l2 = ((c[2] - a[2]) * (p[0] - c[0]) + (a[0] - c[0]) * (p[2] - c[2])) / d, l3 = 1 - l1 - l2;
        if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6)
            continue;
        r.push(l1 * a[1] + l2 * b[1] + l3 * c[1]);
    }
    return r;
};
const HT = H.F.map(f => f.map(i => H.V[i])), HG = grid(HT);
const BF = [], BFi = [], WT = [];
o.faces.forEach((f, fi) => {
    const P = f.map(i => o.verts[i].p);
    if (f.every(i => isW(o.verts[i])))
        WT.push(P);
    else if (!f.some(i => isW(o.verts[i]))) {
        BF.push(P);
        BFi.push(fi);
    }
});
const BG = grid(BF), WG = grid(WT);
const key = p => p.map(x => x.toFixed(4)).join(), pos = new Map();
o.verts.forEach((v, i) => {
    if (isW(v))
        return;
    const k = key(v.p);
    if (!pos.has(k))
        pos.set(k, {p : v.p.slice(), ids : []});
    pos.get(k).ids.push(i);
});
let n = 0;
const moved = new Set();
for (const [k, e] of pos) {
    const p = e.p;
    if (p[1] < MY)
        continue;
    const hy = hitY(HT, HG, p);
    if (!hy.length)
        continue;
    const top = Math.max(...hy);
    if (top - p[1] < DEP)
        continue;
    const above = hitY(BF, BG, p).filter(y => y > p[1] + 0.05);
    if (above.length)
        continue;
    const wy = hitY(WT, WG, p).filter(y => y > p[1]);
    let ny = top - 0.03;
    if (wy.length)
        ny = Math.min(ny, Math.min(...wy) - 0.15);
    if (ny <= p[1])
        continue;
    for (const i of e.ids) {
        o.verts[i].p[1] = ny;
        moved.add(i);
    }
    n++;
}
const sc = [];
o.faces.forEach((f, fi) => {
    if (f.some(i => moved.has(i)) && !f.some(i => isW(o.verts[i])))
        sc.push(fi);
});
const w = writeObject(o);
fs.writeFileSync(out, Buffer.concat(ch.map((x, i) => i >= at && i < at + 4 ? w[x.type] : x.raw)));
fs.writeFileSync(out + '.sciany.json', JSON.stringify(sc));
console.log('podniesione punkty', n, 'sciany do przemalowania', sc.length);
