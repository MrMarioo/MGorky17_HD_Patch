// node zloz.js shape.json out.msh : builds the five parts of the barrier as clean closed solids (rounded beam, feet and posts, domed rivets) in the boxes of the original parts
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js');
const {W, D, RIVET, PARTS, FIELDS, across, pixel} = require('./uklad.js');
const [shape, out] = process.argv.slice(2), HEADS = JSON.parse(fs.readFileSync(shape));
const c = readChunks(fs.readFileSync('../orig_all/barierka.msh'));
const BONE = 0, SUNK = 9.803, HOLD = .08;
// heights of the rivets in 0..1 down the post, for walls on which the Meshy model has none
const ROWS = {
    front : [ .06, .242, .418, .596, .799, .955 ],
    back : [ .074, .251, .432, .606, .799, .955 ],
    left : [ .073, .249, .42, .595, .799, .955 ],
    right : [ .073, .249, .42, .595, .799, .955 ]
};

const vol = (V, F) => F.reduce((e, t) => {
    const [x, y, z] = t.map(i => V[i].p);
    return e + x[0] * (y[1] * z[2] - y[2] * z[1]) + x[1] * (y[2] * z[0] - y[0] * z[2]) +
           x[2] * (y[0] * z[1] - y[1] * z[0]);
}, 0);
const uvAt = (f, s, t) => pixel(f, Math.max(0, Math.min(1, s)), Math.max(0, Math.min(1, t))).map(x => x / W);

// Rounded box with extra loops next to the bevels, so that averaged normals stay flat on the walls.
const block = (box, axis, bevel, cuts) => {
    const [u, v] = [ [ 1, 2 ], [ 0, 2 ], [ 0, 1 ] ][axis], mid = k => (box[k][0] + box[k][1]) / 2;
    const half = k => (box[k][1] - box[k][0]) / 2;
    const loop = (at, r, full) => {
        const a = half(u) - r, b = half(v) - r, l = [], C = full ? bevel : 0;
        for (let q = 0; q < 4; q++) {
            const e = q % 2 ? b : a;
            for (const x of full ? [ -e + C, -e + C + HOLD, e - C - HOLD, e - C ] : [ -e, -e + HOLD, e - HOLD, e ]) {
                const p = [ 0, 0, 0 ];
                p[axis] = at;
                p[u] = mid(u) + [ x, a, -x, -a ][q];
                p[v] = mid(v) + [ -b, x, b, -x ][q];
                l.push(p);
            }
        }
        return l;
    };
    const [lo, hi] = box[axis];
    const rings = [
        loop(lo, bevel + HOLD), loop(lo, bevel), loop(lo + bevel, 0, true), loop(lo + bevel + HOLD, 0, true),
        ...cuts.map(x => loop(x, 0, true)), loop(hi - bevel - HOLD, 0, true), loop(hi - bevel, 0, true),
        loop(hi, bevel), loop(hi, bevel + HOLD)
    ];
    const tris = [], N = 16;
    for (let i = 1; i < rings.length; i++)
        for (let k = 0; k < N; k++) {
            const n = (k + 1) % N, [ a, b, d, e ] = [ rings[i - 1][k], rings[i - 1][n], rings[i][k], rings[i][n] ];
            tris.push([ a, b, d ], [ b, e, d ]);
        }
    for (const [r, turn] of [[ rings[0], 1 ], [ rings[rings.length - 1], 0 ]]) {
        const o = [ 0, 1, 2 ].map(k => k === axis ? r[0][k] : mid(k));
        r.forEach((p, k) => tris.push(turn ? [ o, r[(k + 1) % N], p ] : [ o, p, r[(k + 1) % N] ]));
    }
    // neighbouring sides share the corner point of a sharp loop
    return tris.filter(t => {
        const key = t.map(p => p.map(x => x.toFixed(5)).join());
        return key[0] !== key[1] && key[1] !== key[2] && key[0] !== key[2];
    });
};
const SIDES = {
    front : [ 2, 1 ],
    back : [ 2, -1 ],
    right : [ 0, 1 ],
    left : [ 0, -1 ],
    top : [ 1, 1 ],
    bottom : [ 1, -1 ]
};
const facing = n =>
    Object.keys(SIDES).reduce((a, k) => n[SIDES[k][0]] * SIDES[k][1] > n[SIDES[a][0]] * SIDES[a][1] + 1e-6 ? k : a);

const build = (part, sign) => {
    const V = [], F = [], kind = FIELDS[`board${part}_left`] ? 'board' : FIELDS[`post${part}_left`] ? 'post' : 'foot';
    const box = PARTS[part].box;
    const field = (side, x) => FIELDS[`${kind}${part}_${side}`] || FIELDS[`${kind}${part}_${side}${x < 0 ? 'L' : 'R'}`];
    const add = (tris, uv) => {
        const v = [], f = [], seen = new Map();
        for (const t of tris) {
            const T = uv(t);
            f.push(t.map((p, i) => {
                const k = p.concat(T[i]).map(x => x.toFixed(6)).join();
                if (!seen.has(k))
                    seen.set(k, v.push({p, uv : T[i], w : [ [ BONE, 100 ] ]}) - 1);
                return seen.get(k);
            }));
        }
        if (Math.sign(vol(v, f)) !== sign)
            f.forEach(t => t.reverse());
        const n = V.length;
        V.push(...v);
        F.push(...f.map(t => t.map(i => i + n)));
    };
    const wall = t => {
        const [a, b, d] = t, p = b.map((x, i) => x - a[i]), q = d.map((x, i) => x - a[i]);
        const n = [ p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0] ];
        const m = [ 0, 1, 2 ].map(k => (a[k] + b[k] + d[k]) / 3), l = Math.hypot(...n),
              side = facing(n.map(x => x / l));
        const on = (f, p) => uvAt(f, across(f.box, f.U, p), across(f.box, f.V, p));
        const z = box[2], depth = p => (z[1] - p[2]) / (box[1][1] - box[1][0]);
        if (kind === 'post' && (side === 'top' || side === 'bottom')) {
            const f = field('front');
            return t.map(p => uvAt(f, across(f.box, f.U, p), side === 'top' ? depth(p) * .7 : 1));
        }
        if (kind === 'board' && side === 'bottom') {
            const f = field('front', m[0]);
            return t.map(p => uvAt(f, across(f.box, f.U, p), 1 - depth(p)));
        }
        // the ends of the beam continue the stripes of the front, as in the original
        if (kind === 'board' && (side === 'left' || side === 'right')) {
            const f = field('front', m[0]), e = p => (z[1] - p[2]) / (f.box[0][1] - f.box[0][0]);
            return t.map(p => uvAt(f, side === 'left' ? e(p) : 1 - e(p), across(f.box, f.V, p)));
        }
        const f = field(side === 'bottom' ? 'top' : side, m[0]);
        return t.map(p => on(f, p));
    };
    if (kind === 'board')
        add(block(box, 0, .1, [ -16, -12, -8, -4, 0, 4, 8, 12, 16 ]), wall);
    if (kind === 'foot')
        add(block(box, 2, .12, []), wall);
    if (kind === 'post') {
        add(block([ box[0], [ -SUNK, box[1][1] ], box[2] ], 1, .1, [ -7, -2, 3 ]), wall);
        for (const side of ['front', 'back', 'left', 'right']) {
            const f = field(side), wide = side === 'front' || side === 'back', H = wide ? RIVET.z : RIVET.x;
            const R = wide ? .58 : .46, N = wide ? 10 : 8;
            const [a, sa] = f.U, [ n, sn ] = f.N, top = box[n][sn > 0 ? 1 : 0];
            for (const row of ROWS[side]) {
                const [s, t, rx, ry] =
                    HEADS[f.name].find(r => Math.abs(r[1] - row) < .05) || [ .47, row, R * D, R * D ];
                const squeeze = [ rx / D / R, ry / D / R ].map(x => Math.min(1.1, x) * .97);
                const o = [ 0, 0, 0 ];
                o[a] = sa > 0 ? box[a][0] + s * (box[a][1] - box[a][0]) : box[a][1] - s * (box[a][1] - box[a][0]);
                o[1] = box[1][1] - t * (box[1][1] - box[1][0]);
                const rings =
                    [ [ 1, -.03 ], [ .93, H * .5 ], [ .6, H ] ].map(([ r, h ]) => Array.from({length : N}, (_, i) => {
                        const w = (i + .5) / N * 2 * Math.PI, p = o.slice();
                        p[a] += Math.cos(w) * R * r;
                        p[1] += Math.sin(w) * R * r;
                        p[n] = top + sn * h;
                        return p;
                    }));
                const tris = [];
                for (let i = 1; i < 3; i++)
                    for (let k = 0; k < N; k++) {
                        const e = (k + 1) % N;
                        tris.push([ rings[i - 1][k], rings[i - 1][e], rings[i][k] ],
                            [ rings[i - 1][e], rings[i][e], rings[i][k] ]);
                    }
                for (let k = 2; k < N; k++)
                    tris.push(
                        [ rings[2][0], rings[2][k - 1], rings[2][k] ], [ rings[0][0], rings[0][k], rings[0][k - 1] ]);
                add(tris, l => l.map(p => {
                    const q = p.map((x, i) => i === n ? x : o[i] + (x - o[i]) * squeeze[i === a ? 0 : 1]);
                    return uvAt(f, across(f.box, f.U, q), across(f.box, f.V, q));
                }));
            }
        }
    }
    return [ V, F ];
};

let part = 0;
for (let at = 0; at < c.length; at++) {
    if (c[at].type !== 4)
        continue;
    const O = parseObject(c[at].raw, c[at + 1].raw, c[at + 2].raw, c[at + 3].raw);
    const [V, F] = build(part, Math.sign(vol(O.verts, O.faces)));
    const range = l => [0, 1, 2].map(k => [Math.min(...l.map(v => v.p[k])), Math.max(...l.map(v => v.p[k]))]);
    const want = range(O.verts), have = range(V);
    for (const v of V)
        v.p = v.p.map((x, k) => {
            const e = (x - have[k][0]) / (have[k][1] - have[k][0]);
            return want[k][0] * (1 - e) + want[k][1] * e;
        });
    O.verts = V;
    O.faces = F;
    const w = writeObject(O);
    for (let e = 0; e < 4; e++)
        c[at + e] = {type : c[at + e].type, raw : w[c[at + e].type]};
    console.log('obiekt', part, 'trojkaty', F.length, 'punkty', V.length);
    part++;
}
if (part !== 5)
    throw Error('inna liczba obiektow');
fs.writeFileSync(out, Buffer.concat(c.map(x => x.raw)));
