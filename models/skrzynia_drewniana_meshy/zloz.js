// node zloz.js out.msh : builds the crate from separate closed solids (two rings, four posts, seven planks on each wall and on the lid, dark core) in the box of the original and with its single bone
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      {W, D, B, H, N, TOP, SIZE, REVEAL, DARK, px, plank} = require('./uklad.js');
const out = process.argv[2], C = .04, HOLD = .05, STEP = .035, IN = .24, THICK = .16, CORE = .36, SINK = .1;
const c = readChunks(fs.readFileSync('../orig_all/md_crate2.msh')), at = c.findIndex(x => x.type === 4),
      O = parseObject(c[at].raw, c[at + 1].raw, c[at + 2].raw, c[at + 3].raw),
      box = [ 0, 1, 2 ].map(k => [Math.min(...O.verts.map(v => v.p[k])), Math.max(...O.verts.map(v => v.p[k]))]),
      [ Y0, Y1 ] = box[1];
if (Math.abs(box[0][1] - H) > 1e-5 || Math.abs(Y1 - Y0 - TOP) > 1e-4)
    throw Error('inne wymiary oryginalu');

// face: outward axis, texture panel, place of a point on that panel
const FACES = [
    {n : [ 0, 0, 1 ], panel : 'A', st : p => [p[0] + H, Y1 - p[1]], p : (s, t, d) => [s - H, Y1 - t, H - d]},
    {n : [ 0, 0, -1 ], panel : 'A', st : p => [p[0] + H, Y1 - p[1]], p : (s, t, d) => [s - H, Y1 - t, d - H]},
    {n : [ 1, 0, 0 ], panel : 'B', st : p => [H - p[2], Y1 - p[1]], p : (s, t, d) => [H - d, Y1 - t, H - s]},
    {n : [ -1, 0, 0 ], panel : 'C', st : p => [p[2] + H, Y1 - p[1]], p : (s, t, d) => [d - H, Y1 - t, s - H]},
    {n : [ 0, 1, 0 ], panel : 'L', st : p => [p[2] + H, p[0] + H], p : (s, t, d) => [t - H, Y1 - d, s - H]}
];
const uvOn = (f, p) => px(f.panel, ...f.st(p)).map(x => x / W),
      uvDark = p => [(DARK.x + (p[0] + H) / SIZE * DARK.size) / W, (DARK.y + (p[1] + p[2] + H) / 12 * DARK.size) / W],
      uvIn = (depth, along) => [(REVEAL.x + Math.min(depth, REVEAL.depth) * D) / W,
          (REVEAL.y + Math.max(0, Math.min(REVEAL.len, along)) * D) / W];

const V = [], F = [], bone = O.verts[0].w[0][0],
      sign = l => Math.sign(
          l.reduce((e, [ x, y, z ]) => e + x[0] * (y[1] * z[2] - y[2] * z[1]) + x[1] * (y[2] * z[0] - y[0] * z[2]) +
                                       x[2] * (y[0] * z[1] - y[1] * z[0]),
              0)),
      want = sign(O.faces.map(f => f.map(i => O.verts[i].p)));
// tris: list of [a, b, c] points of one closed solid; uv(points, outward normal) gives three texture places
const solid = (tris, uv) => {
    const flip = sign(tris) < 0, seen = new Map();
    for (const q of tris) {
        const t = flip ? [ q[0], q[2], q[1] ] : q, a = t[1].map((x, i) => x - t[0][i]),
              b = t[2].map((x, i) => x - t[0][i]),
              n = [ a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0] ],
              l = Math.hypot(...n), T = uv(t, n.map(x => x / l));
        const id = t.map((p, i) => {
            const k = p.concat(T[i]).join();
            if (!seen.has(k))
                seen.set(k, V.push({p, uv : T[i], w : [ [ bone, 100 ] ]}) - 1);
            return seen.get(k);
        });
        F.push(want > 0 ? id : [ id[0], id[2], id[1] ]);
    }
};
// joins two closed loops of [position along the loop, point]
const band = (a, b) => {
    const r = [], n = a.length, m = b.length;
    let i = 0, j = 0;
    while (i < n || j < m) {
        const u = i < n ? a[(i + 1) % n][0] + (i + 1 === n ? 4 : 0) : 1e9,
              v = j < m ? b[(j + 1) % m][0] + (j + 1 === m ? 4 : 0) : 1e9;
        if (u <= v) {
            r.push([ a[i % n][1], b[j % m][1], a[(i + 1) % n][1] ]);
            i++;
        } else {
            r.push([ a[i % n][1], b[j % m][1], b[(j + 1) % m][1] ]);
            j++;
        }
    }
    return r;
};
const cap = l => l.slice(2).map((_, i) => [l[0][1], l[i + 2][1], l[i + 1][1]]);
// square loop at the given distance from the outer walls; full = with cut corners and guard points next to them
const loop = (r, y, full) => {
    const e = H - r, side = full ? [ -e + C, -e + C + HOLD, e - C - HOLD, e - C ] : [ -e ];
    return [ 0, 1, 2, 3 ].flatMap(q => side.map(x => {
        const p = [ [ x, e ], [ e, -x ], [ -x, -e ], [ -e, x ] ][q];
        return [ q + (full ? (x + H) / SIZE * .98 + .01 : 0), [ p[0], y, p[1] ] ];
    }));
};
const stack = (loops, closed) => {
    const r = loops.slice(1).flatMap((l, i) => band(loops[i], l));
    return closed ? r.concat(band(loops[loops.length - 1], loops[0]))
                  : r.concat(cap(loops[0].slice().reverse()), cap(loops[loops.length - 1]));
};
const side = n => FACES.slice(0, 4).reduce(
          (a, f) => f.n[0] * n[0] + f.n[2] * n[2] > a.n[0] * n[0] + a.n[2] * n[2] + 1e-6 ? f : a),
      depth = p => H - Math.max(Math.abs(p[0]), Math.abs(p[2])),
      alongXZ = t => t.reduce((e, p) => e + Math.abs(p[0]) - Math.abs(p[2]), 0) > 0 ? p => p[2] + H : p => p[0] + H,
      outward = (t, n) => t.reduce((s, p) => s + p[0] * n[0] + p[2] * n[2], 0) > 0;

const yT = Y1 - B, yB = Y0 + B;
solid(stack(
          [
              loop(0, Y1 - C, true), loop(0, Y1 - C - HOLD, true), loop(0, yT + C + HOLD, true), loop(0, yT + C, true),
              loop(C, yT), loop(B, yT), loop(B, Y1 - C), loop(B - C, Y1), loop(B - C - HOLD, Y1), loop(C + HOLD, Y1),
              loop(C, Y1)
          ],
          true),
    (t, n) => {
        if (n[1] > .9)
            return t.map(p => uvOn(FACES[4], p));
        if (n[1] < -.9)
            return t.map(p => uvIn(depth(p), alongXZ(t)(p)));
        if (outward(t, n))
            return t.map(p => uvOn(side(n), p));
        return n[1] > .1 ? t.map(p => uvOn(FACES[4], p)) : t.map(p => uvIn(Y1 - p[1], alongXZ(t)(p)));
    });
solid(stack(
          [
              loop(.3, Y0), loop(0, Y0, true), loop(0, Y0 + HOLD, true), loop(0, yB - C - HOLD, true),
              loop(0, yB - C, true), loop(C, yB), loop(C + HOLD, yB)
          ],
          false),
    (t, n) => n[1] < -.9  ? t.map(uvDark)
              : n[1] > .9 ? t.map(p => uvIn(depth(p), alongXZ(t)(p)))
                          : t.map(p => uvOn(side(n), p)));

const Q = STEP, sec = [
    [ Q, B - C ], [ Q, B - C - HOLD ], [ Q, Q + C + HOLD ], [ Q, Q + C ], [ Q + C, Q ], [ Q + C + HOLD, Q ],
    [ B - C - HOLD, Q ], [ B - C, Q ], [ B, Q + C ], [ B, B ], [ Q + C, B ]
];
for (const sx of [1, -1])
    for (const sz of [1, -1]) {
        const l = [ yB - SINK, yB - SINK + HOLD, yT + SINK - HOLD, yT + SINK ].map(
            y => sec.map((r, i) => [i / sec.length * 4, [ sx * (H - r[0]), y, sz * (H - r[1]) ]]));
        solid(l.slice(1).flatMap((x, i) => band(l[i], x)).concat(...[l[0].slice().reverse(), l[3]].map(x => {
            const k = x.findIndex(p => p[1][0] === sx * (H - B) && p[1][2] === sz * (H - B));
            return cap(x.slice(k).concat(x.slice(0, k)));
        })),
            (t, n) => Math.abs(n[1]) > .9           ? t.map(uvDark)
                      : n[0] * sx + n[2] * sz > .01 ? t.map(p => uvOn(side(n), p))
                                                    : t.map(p => uvIn(depth(p), Y1 - B - p[1])));
    }

// deterministic small differences in depth between the planks
const uneven = (f, i) => ((i * 7 + f * 5) % 11) / 11 * .03;
FACES.forEach((f, fi) => {
    const h = fi === 4 ? SIZE : TOP;
    for (let i = 0; i < N; i++) {
        const [t0, d] = plank(h, i), z = IN + uneven(fi, i), s0 = B - SINK, s1 = SIZE - B + SINK,
                   rect = (e,
                       z) => [[ s0 + e, t0 + e ], [ s1 - e, t0 + e ], [ s1 - e, t0 + d - e ], [ s0 + e, t0 + d - e ]]
                                 .map((q, k) => [k, f.p(q[0], q[1], z)]),
                   mid = f.st(f.p(0, t0 + d / 2, 0))[1];
        solid(stack([ rect(0, z + THICK), rect(0, z + C), rect(C, z), rect(C + HOLD, z) ], false), (t, n) => {
            const back = n.reduce((s, x, k) => s + x * f.n[k], 0) < -.9;
            return back ? t.map(uvDark) : t.map(p => {
                const q = f.st(p), deep = Math.abs(p[0] * f.n[0] + p[1] * f.n[1] + p[2] * f.n[2]) <
                                          (fi === 4 ? Y1 : H) - z - C - .01;
                return px(f.panel, q[0], deep ? q[1] + Math.sign(q[1] - mid) * .035 : q[1]).map(x => x / W);
            });
        });
    }
});
{
    const e = H - CORE, l = [ Y0 + CORE, Y1 - CORE ].map(
                            y => [[ -e, e ], [ e, e ], [ e, -e ], [ -e, -e ]].map((q, k) => [k, [ q[0], y, q[1] ]]));
    solid(stack(l, false), t => t.map(uvDark));
}
O.verts = V;
O.faces = F;
const w = writeObject(O);
for (let e = 0; e < 4; e++)
    c[at + e] = {type : c[at + e].type, raw : w[c[at + e].type]};
fs.writeFileSync(out, Buffer.concat(c.map(x => x.raw)));
console.log('trojkaty', F.length, 'punkty', V.length);
