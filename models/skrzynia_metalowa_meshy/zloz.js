// node zloz.js shape.json original.msh out.msh : builds the metal crate as a clean mesh (rounded edges, sunken panels, half-round diagonal bars, rivets) from the measurements of wypal.js, in the box of the original and with its single bone
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      {W, CELL, PAD, FACES} = require('./uklad.js');
const [shape, orig, out] = process.argv.slice(2), S = JSON.parse(fs.readFileSync(shape));
// world units of skrzynia_metalowa.msh; every other original is a stretched copy
const BOX = {
    x : 8.94,
    y0 : -4.33,
    y1 : 12.06
},
      RIVET = .1, A = BOX.x - RIVET, H = BOX.y1 - BOX.y0, ROUND = .32, MID = ROUND * (1 - Math.SQRT1_2), HOLD = .12,
      DEEP = .37, SLOPE = .12;
const SIDES = [
    {tex : 'front', ...FACES.front}, {tex : 'right', flip : true, ...FACES.right}, {tex : 'back', ...FACES.back},
    {tex : 'front', flip : true, U : [ 0, 0, 1 ], V : [ 0, -1, 0 ], D : [ -1, 0, 0 ]}, {tex : 'lid', ...FACES.lid},
    {tex : 'lid', flat : true, U : [ 1, 0, 0 ], V : [ 0, 0, -1 ], D : [ 0, -1, 0 ]}
];
const c = readChunks(fs.readFileSync(orig)), at = c.findIndex(x => x.type === 4),
      O = parseObject(c[at].raw, c[at + 1].raw, c[at + 2].raw, c[at + 3].raw), bone = O.verts[0].w[0][0];
const V = [], F = [];
const vol = (V, F) => F.reduce((e, t) => {
    const [x, y, z] = t.map(i => V[i].p);
    return e + x[0] * (y[1] * z[2] - y[2] * z[1]) + x[1] * (y[2] * z[0] - y[0] * z[2]) +
           x[2] * (y[0] * z[1] - y[1] * z[0]);
}, 0), sign = Math.sign(vol(O.verts, O.faces));
// a closed part, turned the same way as the original
const shell = make => {
    const v = [], f = [];
    make((p, uv) => v.push({p, uv, w : [ [ bone, 100 ] ]}) - 1, f);
    if (Math.sign(vol(v, f)) !== sign)
        f.forEach(t => t.reverse());
    const n = V.length;
    V.push(...v);
    F.push(...f.map(t => t.map(i => i + n)));
};
// face coordinates: a and b in world units from the left and top edge, d above the frame
const face = s => {
    const wall = !s.D[1], [ cx, cy ] = FACES[s.tex].at, L = [ 2 * A, wall ? H : 2 * A ], mid = (BOX.y0 + BOX.y1) / 2;
    const top = wall ? A : H / 2;
    return {
        L,
        put : add => (a, b, d) => {
            const u = a / L[0], v = b / L[1], p = [
                0, 1, 2
            ].map(k => s.U[k] * (a - L[0] / 2) + s.V[k] * (b - L[1] / 2) + s.D[k] * (top + d) + (k === 1 ? mid : 0));
            return add(p, [
                (cx * CELL + PAD + (s.flip ? 1 - u : u) * (CELL - 2 * PAD)) / W,
                (cy * CELL + PAD + v * (CELL - 2 * PAD)) / W
            ]);
        },
        at : ([ u, v ]) => [(s.flip ? 1 - u : u) * L[0], v * L[1]]
    };
};
shell((add, f) => {
    for (const s of SIDES) {
        const {L, put} = face(s), P = put(add), M = S[s.tex].panel,
                  q = [ s.flip ? 1 - M[1] : M[0], s.flip ? 1 - M[0] : M[1], M[2], M[3] ].map((x, k) => x * L[k >> 1]);
        const inset = e => [e, L[0] - e, e, L[1] - e], grow = e => [q[0] - e, q[1] + e, q[2] - e, q[3] + e];
        const R = [ [ inset(MID), -MID ], [ inset(ROUND), 0 ], [ inset(ROUND + HOLD), 0 ] ];
        if (!s.flat)
            R.push([ grow(HOLD), 0 ], [ q, 0 ], [ grow(-SLOPE), -DEEP ], [ grow(-SLOPE - HOLD), -DEEP ]);
        const I = R.map(([ r, d ]) => [[ 0, 2 ], [ 1, 2 ], [ 1, 3 ], [ 0, 3 ]].map(([ a, b ]) => P(r[a], r[b], d)));
        for (let i = 1; i < I.length; i++)
            for (let k = 0; k < 4; k++) {
                const n = (k + 1) % 4;
                f.push([ I[i - 1][k], I[i][k], I[i - 1][n] ], [ I[i - 1][n], I[i][k], I[i][n] ]);
            }
        const e = I[I.length - 1];
        f.push([ e[0], e[3], e[1] ], [ e[1], e[3], e[2] ]);
    }
});
for (const s of SIDES.filter(s => !s.flat)) {
    const X = face(s);
    for (const b of S[s.tex].bars) {
        const p = X.at(b.a), q = X.at(b.b), len = Math.hypot(q[0] - p[0], q[1] - p[1]),
              t = [ (q[0] - p[0]) / len, (q[1] - p[1]) / len ], r = s.D[1] ? .36 : .43, N = 6;
        shell((add, f) => {
            const P = X.put(add);
            // rings along the bar: position, size; the two short ones round off the ends
            const R = [
                [ .1 * r, .45 ], [ .35 * r, .8 ], [ r, 1 ], [ len - r, 1 ], [ len - .35 * r, .8 ], [ len - .1 * r, .45 ]
            ].map(([ o, k ]) => Array.from({length : N + 3}, (_, i) => {
                const a = Math.PI * Math.min(i, N) / N, foot = i > N;
                const w = foot ? (i === N + 1 ? -1 : 1) * r * k : Math.cos(a) * r * k,
                      h = foot ? -.12 : Math.sin(a) * r * k;
                return P(p[0] + t[0] * o - t[1] * w, p[1] + t[1] * o + t[0] * w, h - DEEP);
            }));
            const M = N + 3;
            for (let i = 1; i < R.length; i++)
                for (let k = 0; k < M; k++) {
                    const n = (k + 1) % M;
                    f.push([ R[i - 1][k], R[i - 1][n], R[i][k] ], [ R[i - 1][n], R[i][n], R[i][k] ]);
                }
            for (let k = 2; k < M; k++) {
                f.push([ R[0][0], R[0][k], R[0][k - 1] ]);
                f.push([ R[5][0], R[5][k - 1], R[5][k] ]);
            }
        });
    }
    for (const v of S[s.tex].rivets) {
        const o = X.at([ v.x, v.y ]);
        shell((add, f) => {
            const P = X.put(add), N = 6;
            const R = [ [ 1.05, -.03 ], [ .62, RIVET ] ].map(([ k, d ]) => Array.from({length : N}, (_, i) => {
                const a = (i + .5) / N * 2 * Math.PI;
                return P(o[0] + Math.cos(a) * v.r * k * X.L[0], o[1] + Math.sin(a) * v.r * k * X.L[1], d);
            }));
            for (let k = 0; k < N; k++) {
                const n = (k + 1) % N;
                f.push([ R[0][k], R[0][n], R[1][k] ], [ R[0][n], R[1][n], R[1][k] ]);
                if (k > 1)
                    f.push([ R[1][0], R[1][k - 1], R[1][k] ], [ R[0][0], R[0][k], R[0][k - 1] ]);
            }
        });
    }
}
const box =
          l => [0, 1, 2].map(k => l.reduce((r, v) => [Math.min(r[0], v.p[k]), Math.max(r[1], v.p[k])], [ 1e9, -1e9 ])),
      G = box(O.verts), B = box(V);
for (const v of V)
    v.p = v.p.map((x, k) => {
        const e = (x - B[k][0]) / (B[k][1] - B[k][0]);
        return G[k][0] * (1 - e) + G[k][1] * e;
    });
O.verts = V;
O.faces = F;
const w = writeObject(O);
for (let e = 0; e < 4; e++)
    c[at + e] = {type : c[at + e].type, raw : w[c[at + e].type]};
fs.writeFileSync(out, Buffer.concat(c.map(x => x.raw)));
console.log(out, 'trojkaty', F.length, 'punkty', V.length, '| rozmiar przed dopasowaniem',
    B.map(b => (b[1] - b[0]).toFixed(3)).join(' '), 'po', G.map(b => (b[1] - b[0]).toFixed(3)).join(' '));
