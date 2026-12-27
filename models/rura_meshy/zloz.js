// node zloz.js out.msh : builds both pipes as closed round solids with the rough edge from rim.js, at the places of the original objects and with its single bone
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js');
const {W, OUTER, INNER, BREAK} = require('./uklad.js'), {pipes, TAU} = require('./rim.js');
const [out] = process.argv.slice(2), SEG = 48, BONE = 0;
const c = readChunks(fs.readFileSync('../orig_all/rura.msh'));
const starts = c.map((x, i) => x.type === 4 ? i : -1).filter(i => i >= 0), P = pipes();
const vol = (V, F) => F.reduce((e, t) => {
    const [x, y, z] = t.map(i => V[i].p);
    return e + x[0] * (y[1] * z[2] - y[2] * z[1]) + x[1] * (y[2] * z[0] - y[0] * z[2]) +
           x[2] * (y[0] * z[1] - y[1] * z[0]);
}, 0);

const build = (p, i) => {
    const V = [], F = [], inside = (s, u, v) => [(s.x0 + u * (s.x1 - s.x0)) / W, (s.y0 + v * (s.y1 - s.y0)) / W];
    // the first point of a ring is repeated at its end, because the texture starts there
    const ring = (l, uv) => l.concat([ l[0] ]).map((q, k) => {
        const last = k === l.length;
        return {
            a : last ? TAU : q[0],
            id : V.push({
                p : p.world([ q[0] + p.seam, q[1], q[2] ]),
                uv : uv(q, last ? 1 : null, k),
                w : [ [ BONE, 100 ] ]
            }) - 1
        };
    });
    const wall = s => (q, u) => inside(s, u ?? q[0] / TAU, Math.max(0, 1 - q[1] / p.full));
    const strip = v => (q, u, k) => inside(BREAK[i], u ?? p.along[k] / p.length, v);
    const under = v => (q, u) => inside(BREAK[i], u ?? q[0] / TAU, v);
    const quads = (a, b) => {
        for (let k = 1; k < a.length; k++)
            F.push([ a[k - 1].id, b[k - 1].id, a[k].id ], [ a[k].id, b[k - 1].id, b[k].id ]);
    };
    // joins two rings with different numbers of points
    const merge = (a, b) => {
        for (let k = 0, m = 0; k < a.length - 1 || m < b.length - 1;)
            if (m === b.length - 1 || (k < a.length - 1 && a[k + 1].a <= b[m + 1].a))
                F.push([ a[k].id, b[m].id, a[++k].id ]);
            else
                F.push([ a[k].id, b[m].id, b[++m].id ]);
    };
    const even = (h, r) => Array.from({length : SEG}, (_, k) => [k / SEG * TAU, h, r]);
    const low = Math.min(...p.outerHold.map(q => q[1]), ...p.innerHold.map(q => q[1])) - .8;
    const side = (hold, edge, s, r) => {
        const e = ring(edge, wall(s)), h = ring(hold, wall(s)), m = ring(hold.map(q => [q[0], low, r]), wall(s));
        const f = ring(even(p.HOLD, r), wall(s)), b = ring(even(0, r), wall(s));
        return [ e, h, m, f, b ];
    };
    const [oe, oh, om, of, ob] = side(p.outerHold, p.outer, OUTER[i], p.R);
    const [ie, ih, im, inf, ib] = side(p.innerHold, p.inner, INNER[i], p.r);
    quads(oe, oh);
    quads(oh, om);
    merge(om, of);
    quads(of, ob);
    quads(ih, ie);
    quads(im, ih);
    merge(inf, im);
    quads(ib, inf);
    const L = [ p.inner, p.mids[1], p.mids[0], p.outer ], v = [ 1, .68, .34, 0 ].map(strip);
    const across = L.map((l, k) => ring(l, v[k]));
    for (let k = 1; k < across.length; k++)
        quads(across[k - 1], across[k]);
    quads(ring(even(0, p.R), under(0)), ring(even(0, p.r), under(1)));
    return {V, F};
};

P.forEach((p, i) => {
    const at = starts[i], O = parseObject(c[at].raw, c[at + 1].raw, c[at + 2].raw, c[at + 3].raw), {V, F} = build(p, i);
    if (Math.sign(vol(V, F)) !== Math.sign(vol(O.verts, O.faces)))
        F.forEach(t => t.reverse());
    O.verts = V;
    O.faces = F;
    const w = writeObject(O);
    for (let e = 0; e < 4; e++)
        c[at + e] = {type : c[at + e].type, raw : w[c[at + e].type]};
    console.log('obiekt', i, '| kolumny przelomu', p.along.length, 'trojkaty', F.length, 'punkty', V.length,
        '| promien', p.R.toFixed(3), p.r.toFixed(3));
});
fs.writeFileSync(out, Buffer.concat(c.map(x => x.raw)));
