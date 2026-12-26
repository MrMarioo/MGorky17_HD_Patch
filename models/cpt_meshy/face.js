// node face.js in.msh layout.glb out.msh [EDGE=.34] : more triangles on the head; long edges are split and the new points are put on the surface of the full Meshy mesh
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js');
const [inp, glb, out, edge = '.34'] = process.argv.slice(2), ch = readChunks(fs.readFileSync(inp));
const i = ch.findIndex(c => c.type === 4), o = parseObject(ch[i].raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw);
const b = fs.readFileSync(glb), jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)),
      a = j.accessors[j.meshes[0].primitives[0].attributes.POSITION], bv = j.bufferViews[a.bufferView],
      off = 28 + jl + (bv.byteOffset || 0) + (a.byteOffset || 0), st = bv.byteStride || 12, C = .12, cell = new Map();
const key = p => p.map(x => Math.floor(x / C)).join(), inside = p => p[1] > 14.3 && Math.abs(p[0]) < 1.95;
for (let q = 0; q < a.count; q++) {
    const p = [ 0, 1, 2 ].map(k => b.readFloatLE(off + q * st + k * 4));
    if (inside(p))
        (cell.get(key(p)) || cell.set(key(p), []).get(key(p))).push(p);
}
const len = (p, q) => Math.hypot(...p.map((x, k) => x - q[k]));

// weighted mean of the source points around p, searched only close to it
const surface = (p, lim) => {
    const c = p.map(x => Math.floor(x / C)), L = [];
    for (let x = -2; x <= 2; x++)
        for (let y = -2; y <= 2; y++)
            for (let z = -2; z <= 2; z++)
                for (const q of cell.get([ c[0] + x, c[1] + y, c[2] + z ].join()) || [])
                    L.push([ len(p, q), q ]);
    if (!L.length)
        return p;
    L.sort((u, v) => u[0] - v[0]);
    if (L[0][0] > lim)
        return p;
    const s = [ 0, 0, 0 ];
    let t = 0;
    for (const [d, q] of L.slice(0, 6)) {
        const w = 1 / (d - L[0][0] + .01);
        t += w;
        q.forEach((x, k) => s[k] += x * w);
    }
    return s.map(x => x / t);
};
const before = o.faces.length, on = v => inside(v.p) && v.w.every(([ q ]) => q >= 12 && q <= 16 || q > 28);
for (let pass = 0; pass < 3; pass++) {
    const mids = new Map(), next = [];
    const mid = (x, y) => {
        const [m, n] = x < y ? [ x, y ] : [ y, x ], p = o.verts[m], q = o.verts[n], k = m + '_' + n, d = len(p.p, q.p);
        // finer on the face than on the hair
        const face = Math.max(p.p[2], q.p[2]) > -.9 && Math.max(p.p[1], q.p[1]) < 17.6;
        if (!on(p) || !on(q) || d < +edge * (face ? 1 : 1.9))
            return -1;
        if (!mids.has(k)) {
            mids.set(k, o.verts.length);
            o.verts.push({
                p : surface(p.p.map((x, r) => (x + q.p[r]) / 2), d * .3),
                uv : p.uv.map((x, r) => (x + q.uv[r]) / 2),
                w : p.w
            });
        }
        return mids.get(k);
    };
    for (const [x, y, z] of o.faces) {
        const m = [ mid(x, y), mid(y, z), mid(z, x) ], n = m.filter(q => q >= 0).length, r = m.findIndex(q => q >= 0),
              V = [ x, y, z ];
        if (n === 0)
            next.push(V);
        else if (n === 3)
            next.push([ x, m[0], m[2] ], [ m[0], y, m[1] ], [ m[2], m[1], z ], m);
        else if (n === 1) {
            const [p, q, t] = [ V[r], V[(r + 1) % 3], V[(r + 2) % 3] ];
            next.push([ p, m[r], t ], [ m[r], q, t ]);
        } else {
            const e = m.findIndex(q => q < 0), p = V[e], q = V[(e + 1) % 3], t = V[(e + 2) % 3], u = m[(e + 1) % 3],
                  v = m[(e + 2) % 3];
            next.push([ u, t, v ]);
            if (len(o.verts[p].p, o.verts[u].p) < len(o.verts[q].p, o.verts[v].p))
                next.push([ p, q, u ], [ p, u, v ]);
            else
                next.push([ p, q, v ], [ q, u, v ]);
        }
    }
    o.faces = next;
    if (!mids.size)
        break;
}
// points in one place are welded by the game: they are moved together and get the same weights
const place = new Map(), group = o.verts.map(v => {
    const k = v.p.map(Math.fround).join();
    return place.get(k) || (place.set(k, {p : v.p, L : [], near : new Set()}), place.get(k));
});
o.verts.forEach((v, q) => group[q].L.push(v));
o.faces.forEach(f => f.forEach((q, k) => [1, 2].forEach(s => group[q].near.add(group[f[(k + s) % 3]]))));
const G = [...place.values() ], bump = (x, c, r) => Math.max(0, 1 - ((x - c) / r) ** 2);
for (const g of G)
    g.L.forEach(v => v.w = g.L[0].w);

// a single point sticking out between the lip and the chin
for (let pass = 0; pass < 3; pass++) {
    const next = G.map(g => {
        const k = g.p[2] > 0 ? .8 * bump(g.p[0], .1, .4) * bump(g.p[1], 15.3, .3) : 0,
              N = [...g.near ].filter(q => q !== g);
        return k ? g.p.map((x, m) => m < 2 ? x : x * (1 - k) + N.reduce((t, q) => t + q.p[m], 0) / N.length * k) : g.p;
    });
    G.forEach((g, q) => g.p = next[q]);
}
for (const g of G)
    g.L.forEach(v => v.p = g.p);
const r = writeObject(o);
fs.writeFileSync(out, Buffer.concat(ch.map((c, k) => k >= i && k < i + 4 ? r[4 + k - i] : c.raw)));
console.log('glowa: trojkaty', before, '->', o.faces.length);
