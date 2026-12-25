// node zloz.js shape.json out.msh : builds the barrel as a clean solid of revolution from the profile measured by wypal.js, in the box of the original and with its single bone
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      {W, SIDE, LID, BOT, RL} = require('./uklad.js');
const [shape, out] = process.argv.slice(2), S = JSON.parse(fs.readFileSync(shape)), SEG = 36, TOL = .003, JOIN = .672,
              HOLD = .014, BS = 8, TAU = 2 * Math.PI;
const c = readChunks(fs.readFileSync('../orig_all/beczka.msh')), at = c.findIndex(x => x.type === 4),
      O = parseObject(c[at].raw, c[at + 1].raw, c[at + 2].raw, c[at + 3].raw);
const box =
          l => [0, 1, 2].map(k => l.reduce((r, v) => [Math.min(r[0], v.p[k]), Math.max(r[1], v.p[k])], [ 1e9, -1e9 ])),
      G = box(O.verts);

const simple = (l, tol) => {
    const keep = new Set([ 0, l.length - 1 ]), go = (i, j) => {
        const [a, b] = [ l[i], l[j] ], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        let m = 0, at = -1;
        for (let k = i + 1; k < j; k++) {
            const e = Math.abs((b[0] - a[0]) * (l[k][1] - a[1]) - (b[1] - a[1]) * (l[k][0] - a[0])) / d;
            if (e > m)
                [m, at] = [ e, k ];
        }
        if (m > tol) {
            keep.add(at);
            go(i, at);
            go(at, j);
        }
    };
    go(0, l.length - 1);
    return [...keep ].sort((a, b) => a - b).map(i => l[i]);
};
// flat stretches get a ring close to both ends, otherwise the smooth normals of the rims and ribs bleed over the whole wall
const hold = l => l.flatMap((p, i) => {
    const n = l[i + 1];
    if (!n)
        return [ p ];
    const d = Math.hypot(n[0] - p[0], n[1] - p[1]), e = [ (n[0] - p[0]) / d * HOLD, (n[1] - p[1]) / d * HOLD ];
    return d < .1 ? [ p ] : [ p, [ p[0] + e[0], p[1] + e[1] ], [ n[0] - e[0], n[1] - e[1] ] ];
});
const disc = l => l.filter(p => p[1] !== null && p[0] > .3 && p[0] < JOIN).map(p => [p[0], p[1]]);
const lid = hold(simple(disc(S.lid), TOL)), bot = simple(disc(S.bot), TOL * 2),
      jy = [ lid, bot ].map(l => l[l.length - 1][1]);
const side = hold(simple(
    [
        lid[lid.length - 1], ...S.side.filter(p => p[1] < jy[0] && p[1] > jy[1]).map(p => [p[0], p[1]]),
        bot[bot.length - 1]
    ],
    TOL));

const rad = Math.max(...side.map(p => p[0])), ys = [...lid, ...bot, ...side ].map(p => p[1]), lo = Math.min(...ys),
      hi = Math.max(...ys), sr = G[0][1] / rad, sy = (G[1][1] - G[1][0]) / (hi - lo);
const at3 = (r, y, a) => [r * sr * Math.sin(a), G[1][0] + (y - lo) * sy, r * sr * Math.cos(a)];
const uvS = (y, k) => [(SIDE.x0 + k / SEG * (SIDE.x1 - SIDE.x0)) / W,
          (SIDE.y0 + (S.hi - y) / (S.hi - S.lo) * (SIDE.y1 - SIDE.y0)) / W],
      uvD = (C, x, z) => [(C[0] + x / S.rad * RL) / W, (C[1] + z / S.rad * RL) / W];
const V = [], F = [], bone = O.verts[0].w[0][0], add = (p, uv) => V.push({p, uv, w : [ [ bone, 100 ] ]}) - 1;
const quad = (a, b, d, e, turn) => F.push(...(turn ? [ [ a, d, b ], [ b, d, e ] ] : [ [ a, b, d ], [ b, e, d ] ]));

const rings =
    side.map(p => Array.from({length : SEG + 1}, (_, k) => add(at3(p[0], p[1], k % SEG / SEG * TAU), uvS(p[1], k))));
for (let i = 1; i < rings.length; i++)
    for (let k = 0; k < SEG; k++)
        quad(rings[i - 1][k], rings[i][k], rings[i - 1][k + 1], rings[i][k + 1], false);
[[ LID, lid, S.lid, false ], [ BOT, bot, S.bot, true ]].forEach(([ C, l, raw, down ]) => {
    const R = l.map(p => Array.from({length : SEG}, (_, k) => {
        const a = k / SEG * TAU;
        return add(at3(p[0], p[1], a), uvD(C, p[0] * Math.sin(a), p[0] * Math.cos(a)));
    })), m = add(at3(0, l[0][1], 0), uvD(C, 0, 0));
    for (let k = 0; k < SEG; k++) {
        const n = (k + 1) % SEG;
        F.push(down ? [ m, R[0][n], R[0][k] ] : [ m, R[0][k], R[0][n] ]);
        for (let i = 1; i < R.length; i++)
            quad(R[i - 1][k], R[i][k], R[i - 1][n], R[i][n], down);
    }
});
for (const b of S.bolts) {
    const y0 = S.base - .012, R = [ [ 1.12, y0 ], [ 1.02, b.top - .008 ],
        [ .8, b.top ] ].map(([ e, y ]) => Array.from({length : BS}, (_, k) => {
        const a = (k + .5) / BS * TAU, x = b.x + b.r * e * Math.sin(a), z = b.z + b.r * e * Math.cos(a);
        return add([ x * sr, G[1][0] + (y - lo) * sy, z * sr ], uvD(LID, x, z));
    }));
    for (let k = 0; k < BS; k++) {
        const n = (k + 1) % BS;
        quad(R[1][k], R[0][k], R[1][n], R[0][n], false);
        quad(R[2][k], R[1][k], R[2][n], R[1][n], false);
        if (k > 1)
            F.push([ R[2][0], R[2][k - 1], R[2][k] ], [ R[0][0], R[0][k], R[0][k - 1] ]);
    }
}
const vol = (V, F) => F.reduce((e, t) => {
    const [x, y, z] = t.map(i => V[i].p);
    return e + x[0] * (y[1] * z[2] - y[2] * z[1]) + x[1] * (y[2] * z[0] - y[0] * z[2]) +
           x[2] * (y[0] * z[1] - y[1] * z[0]);
}, 0);
if (Math.sign(vol(V, F)) !== Math.sign(vol(O.verts, O.faces)))
    F.forEach(t => t.reverse());
O.verts = V;
O.faces = F;
const w = writeObject(O);
for (let e = 0; e < 4; e++)
    c[at + e] = {type : c[at + e].type, raw : w[c[at + e].type]};
fs.writeFileSync(out, Buffer.concat(c.map(x => x.raw)));
console.log('pierscienie bok', side.length, 'pokrywa', lid.length, 'spod', bot.length, '| trojkaty', F.length, 'punkty',
    V.length, '| skala promien', sr.toFixed(3), 'wysokosc', sy.toFixed(3));
