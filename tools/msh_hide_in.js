// node msh_hide_in.js in.msh tex.png out.msh "seed" "area" minG-R cx,cy,cz rx,ry,rz scale
// Same selection as msh_cut_grow, but moves the vertices into the ellipsoid instead of deleting them.
// UVFIX=1 copies UV and weights from the nearest untouched vertex.
'use strict';
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const s = fs.readFileSync(__dirname + '/g17tex.js', 'utf8'),
      readPng = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [inp, tex, out, seed, area, mg, cs, rs, sk] = process.argv.slice(2),
                                              S = new Function('x', 'y', 'z', 'return ' + seed),
                                              A = new Function('x', 'y', 'z', 'return ' + area), T = readPng(tex),
                                              C = cs.split(',').map(Number), R = rs.split(',').map(x => x * sk);
const ch = readChunks(fs.readFileSync(inp)), at = ch.findIndex(c => c.type === 4),
      o = parseObject(ch[at].raw, ch[at + 1].raw, ch[at + 2].raw, ch[at + 3].raw);
const col = f => {
    let r = 0, g = 0;
    for (const i of f) {
        const [u, v] = o.verts[i].uv, x = Math.min(T.w - 1, Math.max(0, Math.floor(u * T.w))),
                  y = Math.min(T.h - 1, Math.max(0, Math.floor(v * T.h))), k = (y * T.w + x) * 3;
        r += T.rgb[k];
        g += T.rgb[k + 1];
    }
    return (g - r) / 3;
};
const cen = f => [0, 1, 2].map(k => f.reduce((s, i) => s + o.verts[i].p[k], 0) / 3),
      key = i => o.verts[i].p.map(x => x.toFixed(4)).join(','), vf = new Map();
o.faces.forEach((f, j) => f.forEach(i => {
    const k = key(i);
    if (!vf.has(k))
        vf.set(k, []);
    vf.get(k).push(j);
}));
const sel = new Uint8Array(o.faces.length), q = [];
o.faces.forEach((f, j) => {
    if (S(...cen(f))) {
        sel[j] = 1;
        q.push(j);
    }
});
while (q.length) {
    const j = q.pop();
    for (const i of o.faces[j])
        for (const k of vf.get(key(i))) {
            if (sel[k])
                continue;
            if (A(...cen(o.faces[k])) && col(o.faces[k]) > +mg) {
                sel[k] = 1;
                q.push(k);
            }
        }
}
const P0 = new Map();
for (const v of o.verts)
    P0.set(v, v.p.slice());
const mv = new Set();
o.faces.forEach((f, j) => {
    if (sel[j])
        f.forEach(i => mv.add(key(i)));
});
let n = 0;
for (const v of o.verts) {
    if (!mv.has(v.p.map(x => x.toFixed(4)).join(',')))
        continue;
    const d = v.p.map((x, k) => (x - C[k]) / R[k]), e = Math.hypot(...d);
    if (e > 1) {
        v.p = v.p.map((x, k) => C[k] + (x - C[k]) / e);
        n++;
    }
}
const moved = o.verts.filter(v => mv.has(v.p.map(x => x.toFixed(4)).join(","))), bnd = [];
o.faces.forEach((f, j) => {
    if (sel[j])
        return;
    for (const i of f)
        if (mv.has(key(i)))
            return;
});
const near = new Set();
o.faces.forEach((f, j) => {
    if (!sel[j])
        return;
});
if (process.env.UVFIX) {
    const keep = o.verts.filter(
        v => !mv.has(v.p.map(x => x.toFixed(4)).join(",")) && Math.hypot(...v.p.map((x, k) => x - C[k])) < 12);
    for (let t = 0; t < moved.length; t++) {
        const v = moved[t], p0 = P0.get(v);
        let b = null, bd = 1e9;
        for (const u of keep) {
            const d = (u.p[0] - p0[0]) ** 2 + (u.p[1] - p0[1]) ** 2 + (u.p[2] - p0[2]) ** 2;
            if (d < bd) {
                bd = d;
                b = u;
            }
        }
        if (b) {
            v.uv = b.uv.slice();
            v.w = JSON.parse(JSON.stringify(b.w));
        }
    }
}
const w = writeObject(o);
fs.writeFileSync(out, Buffer.concat(ch.map((x, i) => i >= at && i < at + 4 ? w[x.type] : x.raw)));
console.log('trojkatow wybranych', sel.reduce((a, b) => a + b, 0), 'przesunietych punktow', n);
