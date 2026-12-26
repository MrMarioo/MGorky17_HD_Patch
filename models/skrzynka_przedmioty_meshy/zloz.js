// node zloz.js out.msh [boards.json] : builds the box from separate boards, the base on bone 0 and the lid on bone 1, in the closed pose and the extremes of the original
// The game sums unit normals of all triangles meeting in one position (0x4C67F0), so every face has its own corners, moved out by EPS in its plane: flat shading, no gaps, nothing to weld.
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      {W, BASE, LID, TX, TZ, FLOOR, RAIL, LF, LIP, PANELS, px, brace} = require('./uklad.js');
const out = process.argv[2], EPS = .002, C = .035;
const c = readChunks(fs.readFileSync('../orig_all/skrzynia.msh')), at = c.findIndex(x => x.type === 4),
      O = parseObject(c[at].raw, c[at + 1].raw, c[at + 2].raw, c[at + 3].raw);
[BASE, LID].forEach((b, bone) => [b.x, b.y, b.z].forEach((r, k) => {
    const v = O.verts.filter(q => q.w[0][0] === bone).map(q => q.p[k]);
    if (Math.abs(Math.min(...v) - r[0]) > 1e-3 || Math.abs(Math.max(...v) - r[1]) > 1e-3)
        throw Error('inne wymiary oryginalu, kosc ' + bone + ' os ' + k);
}));

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((x, i) => x - b[i]),
      add = (a, b, k) => a.map((x, i) => x + b[i] * k),
      cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      unit = a => a.map(x => x / Math.hypot(...a));
const facing = O.faces.reduce((s, f) => {
    const [a, b, q] = f.map(i => O.verts[i].p);
    return s + dot(a, cross(b, q));
}, 0) > 0;
const V = [], F = [];
const starts = [];
// planes: list of [outward normal, distance] around one convex board; world(p) places it, uv(p, n) gives texture pixels
const solid = (bone, planes, world, uv) => {
    const faces = planes.map(([ n, d ], i) => {
        const a = unit(cross(n, Math.abs(n[0]) < .9 ? [ 1, 0, 0 ] : [ 0, 1, 0 ])), b = cross(n, a),
              o = n.map(x => x * d);
        let poly = [ [ 1, 1 ], [ -1, 1 ], [ -1, -1 ], [ 1, -1 ] ].map(q => add(add(o, a, q[0] * 50), b, q[1] * 50));
        planes.forEach(([ m, e ], j) => {
            if (i === j)
                return;
            const r = [];
            poly.forEach((p, k) => {
                const q = poly[(k + 1) % poly.length], x = dot(p, m) - e, y = dot(q, m) - e;
                if (x <= 0)
                    r.push(p);
                if ((x < 0 && y > 0) || (x > 0 && y < 0))
                    r.push(add(p, sub(q, p), x / (x - y)));
            });
            poly = r;
        });
        poly = poly.filter((p, k) => Math.hypot(...sub(p, poly[(k + 1) % poly.length])) > 1e-6);
        return {n, poly};
    });
    starts.push(V.length);
    const all = faces.flatMap(f => f.poly.map(world)),
          mid = [ 0, 1, 2 ].map(k => all.reduce((s, p) => s + p[k], 0) / all.length);
    for (const {n, poly} of faces) {
        if (poly.length < 3)
            throw Error('deska bez jednej ze scian');
        const m = poly.length, dir = poly.map((p, k) => unit(sub(poly[(k + 1) % m], p))), area = cross(dir[0], dir[1]),
              s = Math.sign(dot(area, n)), side = dir.map(d => cross(d, n).map(x => x * s)),
              grown = poly.map((p, k) => {
                  const a = side[(k + m - 1) % m], b = side[k];
                  return add(p, a.map((x, i) => x + b[i]), EPS / (1 + dot(a, b)));
              }),
              q = grown.map(world), w = cross(sub(q[1], q[0]), sub(q[2], q[0])), first = V.length,
              turn = (dot(w, sub(q[0], mid)) > 0) !== facing;
        grown.forEach((p, k) => V.push({p : q[k], uv : uv(p, n).map(x => x / W), w : [ [ bone, 100 ] ]}));
        for (let k = 2; k < m; k++)
            F.push(turn ? [ first, first + k, first + k - 1 ] : [ first, first + k - 1, first + k ]);
    }
};
// a board between lo and hi; long = axis it runs along; cut = [axis, side] pairs naming the long edges to chamfer
const board = (lo, hi, long, cut) => {
    const r = [], e = i => [0, 1, 2].map(k => k === i ? 1 : 0), [ a, b ] = [ 0, 1, 2 ].filter(k => k !== long);
    for (let k = 0; k < 3; k++)
        r.push([ e(k), hi[k] ], [ e(k).map(x => -x), -lo[k] ]);
    for (const sa of [-1, 1])
        for (const sb of [-1, 1]) {
            if (cut && !cut.some(([ k, s ]) => (k === a && s === sa) || (k === b && s === sb)))
                continue;
            const n = add(e(a).map(x => x * sa), e(b), sb).map(x => x / Math.SQRT2), p = dot(n, [ 0, 1,
                2 ].map(k => (k === a ? sa : sb) > 0 ? hi[k] : lo[k]).map((x, k) => k === long ? 0 : x));
            r.push([ n, p - C / Math.SQRT2 ]);
        }
    return r;
};
const strip = (name, along, across) => px(name, .05 + Math.abs(along) % 7.4, .03 + Math.min(.6, Math.abs(across)));

// walls of the base: s along the wall as seen from outside, t down from the rim, d inwards
const X = BASE.x, Y = BASE.y, Z = BASE.z, H = Y[1] - Y[0];
const WALLS = [
    {
        out : 'front',
        inn : 'back',
        T : TZ,
        p : ([ s, t, d ]) => [X[0] + s, Y[1] - t, Z[1] - d],
        next : [ 'left', 'right' ]
    },
    {
        out : 'back',
        inn : 'front',
        T : TZ,
        p : ([ s, t, d ]) => [X[1] - s, Y[1] - t, Z[0] + d],
        next : [ 'right', 'left' ]
    },
    {out : 'right', inn : 'left', T : TX, p : ([ s, t, d ]) => [X[1] - d, Y[1] - t, Z[1] - s]},
    {out : 'left', inn : 'right', T : TX, p : ([ s, t, d ]) => [X[0] + d, Y[1] - t, Z[0] + s]}
];
WALLS.forEach((w, wi) => {
    const P = PANELS[w.out], L = P.w, T = w.T, long = wi < 2, deep = long ? .14 : .12;
    const uv = (shift = 0) => ([ s, t, d ], n) => {
        if (n[2] < -.5)
            return px(w.out, s, t);
        if (n[2] > .5)
            return px(w.inn, L - s + (s > L / 2 ? -shift : shift), t);
        // the ends of the front and back wall are the corners of the side walls
        if (long && Math.abs(n[0]) > .9 && (s < .05 || s > L - .05))
            return px(w.next[s < .05 ? 0 : 1], s < .05 ? BASE.z[1] - BASE.z[0] - d : d, t);
        if (n[1] < -.5 && t < .05)
            return strip('rim', s, d);
        return strip('dark', Math.abs(n[0]) > .5 ? t : s, d);
    };
    const e = long ? EPS : .012, s0 = long ? EPS : TZ - .03, s1 = L - s0;
    solid(0, board([ s0, e, e ], [ s1, RAIL, T - e ], 0), w.p, uv());
    solid(0, board([ s0, H - RAIL, e ], [ s1, H - EPS, T - e ], 0), w.p, uv());
    for (const [a, b] of long ? [ [ .015, P.post ], [ L - P.post, L - .015 ] ] : [])
        solid(0, board([ a, RAIL - .05, .015 ], [ b, H - RAIL + .05, T - .015 ], 1), w.p, uv());
    // battens framing the inner side of the short walls
    for (const [a, b] of long ? [] : [ [ TZ - .03, TZ + .2 ], [ L - TZ - .2, L - TZ + .03 ] ])
        solid(0, board([ a, RAIL - .05, T / 2 ], [ b, H - RAIL + .05, T - .02 ], 1), w.p, uv(TZ - .1));
    for (let i = 0; i < P.n; i++) {
        const u = ((i * 7 + wi * 5) % 11) / 11 * .02, a = P.first + i * P.pitch, g = .05;
        solid(0,
            board([ P.post - g, a - (i ? .002 : g), deep + u ],
                [ L - P.post + g, a + P.pitch + (i < P.n - 1 ? .002 : g), T - deep + u ], 0),
            w.p, uv());
    }
    for (const inner of [false, true])
        for (const up of [true, false]) {
            // laid out on the panel seen from that side, then turned over for the inner side
            const Q = PANELS[inner ? w.inn : w.out], g = .03, off = inner && !long ? .1 : 0, q0 = brace(Q, 0, up),
                  k = brace(Q, 1, up).mid - q0.mid, l = Math.hypot(k, 1), h = q0.half / l, m = inner ? -1 : 1,
                  b = inner ? L : 0, top = up ? .035 : .065, z = d => inner ? T - d : d, n1 = [ -k * m / l, 1 / l, 0 ],
                  n2 = n1.map(x => -x), d1 = (q0.mid - k * m * b) / l, face = [ 0, 0, inner ? 1 : -1 ];
            const planes = [
                [ n1, d1 + h ], [ n2, -d1 + h ], [ [ 1, 0, 0 ], L - Q.post + g - off ],
                [ [ -1, 0, 0 ], -(Q.post - g + off) ], [ [ 0, 1, 0 ], H - RAIL + g ], [ [ 0, -1, 0 ], -(RAIL - g) ],
                [ face, inner ? T - top : -top ], [ face.map(x => -x), inner ? -(T - deep - .03) : deep + .03 ]
            ];
            for (const n of [n1, n2]) {
                const a = add(n, face, 1).map(x => x / Math.SQRT2), dn = n === n1 ? d1 + h : -d1 + h;
                planes.push([ a, (dn + (inner ? T - top : -top)) / Math.SQRT2 - C / Math.SQRT2 ]);
            }
            solid(0, planes, w.p, ([ s, t, d ], n) => {
                if (Math.abs(n[2]) > .5)
                    return n[2] * face[2] > 0 ? px(inner ? w.inn : w.out, inner ? L - s : s, t) : strip('dark', s, 0);
                return strip('dark', s, z(d) - top);
            });
        }
});
{
    const P = PANELS.floor, w = ([ s, t, d ]) => [X[0] + TX + s, FLOOR - d, Z[0] + TZ + t];
    for (let i = 0; i < P.n; i++) {
        const g = .1, a = i * P.pitch, u = ((i * 5) % 7) / 7 * .015;
        solid(0,
            board([ -g, a - (i ? .002 : g), u ],
                [ P.w + g, a + P.pitch + (i < P.n - 1 ? .002 : g), FLOOR - Y[0] - .03 ], 0),
            w,
            ([ s, t, d ], n) => n[2] < -.5 ? px('floor', Math.max(0, Math.min(P.w, s)), Math.max(0, Math.min(P.h, t)))
                                           : strip('dark', s, d));
    }
}

// lid: s along x, t along z from the back, d down from its top
{
    const LX = LID.x, LY = LID.y, LZ = LID.z, P = PANELS.lidout, Q = PANELS.lidin, L = P.w, B = P.h, h = LY[1] - LY[0],
          w = ([ s, t, d ]) => [LX[0] + s, LY[1] - d, LZ[0] + t], IN = LY[1] - .012;
    const uv = ([ s, t, d ], n) => {
        if (n[2] < -.5)
            return px('lidout', s, t);
        if (n[2] > .5)
            return px('lidin', s, t);
        const x = Math.abs(n[0]) > .5, away = x ? (s < .05 && n[0] < 0) || (s > L - .05 && n[0] > 0)
                                                : (t < .05 && n[1] < 0) || (t > B - .05 && n[1] > 0);
        if (!away)
            return strip('dark', x ? t : s, d);
        if (x)
            return n[0] > 0 ? px('edge1', 1.2 + B - t, d) : px('edge2', 1.2 + t, d);
        return n[1] > 0 ? px('edge1', s, d) : px('edge2', L - s, d);
    };
    // frame on top, skirt that closes over the base, inner frame that rests on its rim
    for (const [a, b] of [[ EPS, LF ], [ B - LF, B - EPS ]])
        solid(1, board([ EPS, a, EPS ], [ L - EPS, b, LIP ], 0), w, uv);
    for (const [a, b] of [[ .012, LF ], [ L - LF, L - .012 ]])
        solid(1, board([ a, LF - .03, .012 ], [ b, B - LF + .03, LIP - .004 ], 1), w, uv);
    for (const [a, b] of [[ .015, .155 ], [ B - .155, B - .015 ]])
        solid(1, board([ .02, a, LIP - .03 ], [ L - .02, b, h - EPS ], 0, [ [ 2, 1 ] ]), w, uv);
    for (const [a, b] of [[ .024, .235 ], [ L - .235, L - .024 ]])
        solid(1, board([ a, .13, LIP - .03 ], [ b, B - .13, h - .006 ], 1, [ [ 2, 1 ] ]), w, uv);
    for (const [a, b] of [[ .14, Q.rail ], [ B - Q.rail, B - .14 ]])
        solid(1, board([ .2, a, LIP - .03 ], [ L - .2, b, IN ], 0, [ [ 2, 1 ] ]), w, uv);
    for (const [a, b] of [[ .21, Q.post ], [ L - Q.post, L - .21 ]])
        solid(1, board([ a, Q.rail - .03, LIP - .03 ], [ b, B - Q.rail + .03, IN - .008 ], 1, [ [ 2, 1 ] ]), w, uv);
    for (let i = 0; i < P.n; i++) {
        const g = .05, a = P.first + i * P.pitch, u = ((i * 7) % 11) / 11 * .02;
        solid(1,
            board([ P.post - g, a - (i ? .002 : g), .13 + u ],
                [ L - P.post + g, a + P.pitch + (i < P.n - 1 ? .002 : g), LIP + u ], 0),
            w, uv);
    }
    for (const inner of [false, true])
        for (const up of [true, false]) {
            const R = inner ? Q : P, g = .03, q0 = brace(R, 0, up), k = brace(R, 1, up).mid - q0.mid,
                  l = Math.hypot(k, 1), e = q0.half / l, n1 = [ -k / l, 1 / l, 0 ], n2 = n1.map(x => -x),
                  d1 = q0.mid / l, face = [ 0, 0, inner ? 1 : -1 ], top = inner ? (up ? .4 : .37) : (up ? .035 : .065),
                  low = inner ? .26 : .17, fd = inner ? top : -top;
            const planes = [
                [ n1, d1 + e ], [ n2, -d1 + e ], [ [ 1, 0, 0 ], L - R.post + g ], [ [ -1, 0, 0 ], -(R.post - g) ],
                [ [ 0, 1, 0 ], B - R.rail + g ], [ [ 0, -1, 0 ], -(R.rail - g) ], [ face, fd ],
                [ face.map(x => -x), inner ? -low : low ]
            ];
            for (const [n, d] of [[ n1, d1 + e ], [ n2, -d1 + e ]])
                planes.push([ add(n, face, 1).map(x => x / Math.SQRT2), (d + fd - C) / Math.SQRT2 ]);
            solid(1, planes, w, ([ s, t, d ], n) => {
                if (Math.abs(n[2]) > .5)
                    return n[2] * face[2] > 0 ? px(inner ? 'lidin' : 'lidout', s, t) : strip('dark', s, 0);
                return strip('dark', s, Math.abs(d - top));
            });
        }
}
O.verts = V;
O.faces = F;
const w = writeObject(O);
for (let e = 0; e < 4; e++)
    c[at + e] = {type : c[at + e].type, raw : w[c[at + e].type]};
fs.writeFileSync(out, Buffer.concat(c.map(x => x.raw)));
const n = [ 0, 1 ].map(b => F.filter(f => V[f[0]].w[0][0] === b).length);
if (process.argv[3])
    fs.writeFileSync(process.argv[3], JSON.stringify(starts));
console.log('deski', starts.length, 'trojkaty', F.length, '(spod', n[0] + ', wieko', n[1] + ')', 'punkty', V.length);
