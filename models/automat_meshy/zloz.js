// node zloz.js original.msh out.msh : builds the machine as closed parts (body with recess, coin slot and grooves, screen frame, disc, roof, screws) in the box and with the single bone of the original
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      U = require('./uklad.js'), {clamp, mix} = require('./lib.js');
const [orig, out] = process.argv.slice(2),
             {HW, Y0, YC, A, HULL, SINK, FRONT, ROWS, RAIL, SLOPE, GROOVE, SIDE, FIELDS} = U;
const c = readChunks(fs.readFileSync(orig)), at = c.findIndex(x => x.type === 4),
      O = parseObject(c[at].raw, c[at + 1].raw, c[at + 2].raw, c[at + 3].raw), bone = O.verts[0].w[0][0];
const ROUND = .16, MID = ROUND * (1 - Math.SQRT1_2), HOLD = .08, EDGE = .08, YTOP = 30, PANEL = .2, TRENCH = .55;

const volume = (V, F) => F.reduce((e, t) => {
    const [x, y, z] = t.map(i => V[i].p);
    return e + x[0] * (y[1] * z[2] - y[2] * z[1]) + x[1] * (y[2] * z[0] - y[0] * z[2]) +
           x[2] * (y[0] * z[1] - y[1] * z[0]);
}, 0);
const sign = Math.sign(volume(O.verts, O.faces)), key = p => p.map(x => x.toFixed(4)).join(), V = [], F = [],
      count = {};
// adds one closed part; the triangles may come in any order of corners, neighbours are turned the same way and the whole part like the original
const part = (name, make) => {
    const v = [], f = [], seen = new Map();
    const add = (p, uv) => {
        const k = key([...p, ...uv ]);
        if (!seen.has(k))
            seen.set(k, v.push({p, uv, w : [ [ bone, 100 ] ]}) - 1);
        return seen.get(k);
    };
    make(add, (...q) => {
        for (let i = 2; i < q.length; i++) {
            const t = [ q[0], q[i - 1], q[i] ], k = t.map(e => key(v[e].p));
            if (k[0] !== k[1] && k[1] !== k[2] && k[0] !== k[2])
                f.push(t);
        }
    });
    const E = new Map(), done = new Uint8Array(f.length),
          ends = t => t.map((x, i) => [key(v[x].p), key(v[t[(i + 1) % 3]].p)]);
    f.forEach((t, i) => ends(t).forEach(e => {
        const k = e.slice().sort().join('|');
        E.set(k, [...(E.get(k) || []), i ]);
    }));
    for (const [k, l] of E)
        if (l.length !== 2)
            throw Error(name + ': krawedz ' + k + ' ma ' + l.length + ' trojkatow');
    const st = [ 0 ];
    done[0] = 1;
    while (st.length) {
        const i = st.pop();
        for (const [a, b] of ends(f[i]))
            for (const n of E.get([ a, b ].sort().join('|')))
                if (!done[n]) {
                    done[n] = 1;
                    if (ends(f[n]).some(e => e[0] === a && e[1] === b))
                        f[n].reverse();
                    st.push(n);
                }
    }
    if (done.includes(0))
        throw Error(name + ': czesc nie jest spojna');
    if (Math.sign(volume(v, f)) !== sign)
        f.forEach(t => t.reverse());
    const n = V.length;
    V.push(...v);
    F.push(...f.map(t => t.map(i => i + n)));
    count[name] = (count[name] || 0) + f.length;
};

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const area = P => P.reduce((s, p, i) => s + cross([ 0, 0 ], p, P[(i + 1) % P.length]), 0) / 2;
// polygon moved inwards by r
const inset = (P, r) => {
    const g = Math.sign(area(P)), n = P.length;
    return P.map((p, i) => {
        const a = P[(i + n - 1) % n], b = P[(i + 1) % n], u = [ p[0] - a[0], p[1] - a[1] ],
              w = [ b[0] - p[0], b[1] - p[1] ], lu = Math.hypot(...u), lw = Math.hypot(...w),
              nu = [ -u[1] / lu * g, u[0] / lu * g ], nw = [ -w[1] / lw * g, w[0] / lw * g ],
              k = r / (1 + nu[0] * nw[0] + nu[1] * nw[1]);
        return [ p[0] + (nu[0] + nw[0]) * k, p[1] + (nu[1] + nw[1]) * k ];
    });
};
// ear clipping, returns triples of indices
const ears = P => {
    const g = Math.sign(area(P)), l = P.map((_, i) => i), r = [];
    while (l.length > 3) {
        let best = -1, top = 0;
        for (let i = 0; i < l.length; i++) {
            const [a, b, d] = [ l[(i + l.length - 1) % l.length], l[i], l[(i + 1) % l.length] ].map(k => P[k]);
            const s = cross(a, b, d) * g / (Math.hypot(a[0] - d[0], a[1] - d[1]) || 1);
            if (s <= 1e-6 || l.some(k => ![a, b, d].includes(P[k]) && cross(a, b, P[k]) * g >= -1e-9 &&
                                         cross(b, d, P[k]) * g >= -1e-9 && cross(d, a, P[k]) * g >= -1e-9))
                continue;
            if (s > top) {
                top = s;
                best = i;
            }
        }
        if (best < 0)
            throw Error('nie da sie pociac wielokata');
        r.push([ l[(best + l.length - 1) % l.length], l[best], l[(best + 1) % l.length] ]);
        l.splice(best, 1);
    }
    return [...r, l ];
};
const ring = (face, a, b) => a.forEach((_, k) => {
    const n = (k + 1) % a.length;
    face(a[k], b[k], b[n], a[n]);
});
// strip between ring a and ring b, where b has extra points on some sides: b[k] is the list that starts opposite a[k]
const fan = (face, a, b) => a.forEach((_, k) => {
    const n = (k + 1) % a.length, l = [...b[k], b[n][0] ], m = Math.floor(l.length / 2);
    for (let i = 1; i < l.length; i++)
        face(l[i - 1], l[i], i <= m ? a[k] : a[n]);
    face(a[k], l[m], a[n]);
});

const sinA = Math.sin(A), cosA = Math.cos(A);
const frontUv = p =>
    U.uv('front', p[2] + HW, p[1] > HULL.yc ? SLOPE - (p[0] + HW) * sinA - (p[1] - YC) * cosA : SLOPE + YC - p[1]);
const sideUv = (g, p) => U.uv(g > 0 ? 'right' : 'left', g > 0 ? p[0] + HW : HW - p[0], U.drop(p[1]));
const darkUv = (a, b) => U.uv('dark', clamp(a, .05, FIELDS.dark.w - .05), clamp(b, .05, FIELDS.dark.h - .05));
const onSlope = (z, q, d) => [q * sinA - HW + d * cosA, YC + q * cosA - d * sinA, z];

// corner points of the body in the middle of its rounded edges: f front, b back, level 0 floor, 1 crease, 2 under the roof
const corner = (front, g, level) => {
    const y = [ Y0 + MID, HULL.yc, YTOP - MID ][level], x = front ? U.hullFront(y) + MID : HULL.x1 - MID;
    return [ x, y, g * (U.hullSide(y) - MID) ];
};

// front plate with the coin slot and the recess: a grid of lines, every node has its own depth below the front of the original
const {plate, slot, niche, hole, pocket, flapY} = FRONT, low = slot.y0, high = slot.y1, in0 = hole.y0, in1 = hole.y1,
                                         DEEP = 3;
const RECTS = [
    {...plate, d : .2}, {...slot, d : .09}, {z0 : niche.z0, z1 : niche.z1, y0 : low, y1 : high, d : .09},
    {z0 : pocket.z0, z1 : pocket.z1, y0 : in0, y1 : in1, d : .8, dark : 1}, {...hole, d : DEEP, dark : 1}
];
const grid = (() => {
    const zs = RECTS.flatMap(r => [r.z0, r.z0 + EDGE, r.z1 - EDGE, r.z1]),
          ys = [...RECTS.flatMap(r => [r.y0, r.y0 + EDGE, r.y1 - EDGE, r.y1]), flapY, flapY + EDGE ];
    const line = l => [...new Set(l.map(x => x.toFixed(4)))].map(Number).sort((a, b) => a - b), Z = line(zs),
          Y = line(ys), E = 1e-3;
    const node = (z, y) => {
        let d = SINK, dark = 0;
        for (const r of RECTS)
            if (z > r.z0 + EDGE - E && z < r.z1 - EDGE + E && y > r.y0 + EDGE - E && y < r.y1 - EDGE + E) {
                d = r.d;
                dark = r.dark || 0;
            }
        const p = RECTS[3];
        if (dark && d === p.d && y > flapY + EDGE - E) {
            d = .14;
            dark = 0;
        }
        return {z, y, d, dark};
    };
    return {Z, Y, N : Y.map(y => Z.map(z => node(z, y)))};
})();

part('kadlub', (add, face) => {
    const F0 = [ [ -1, 0 ], [ 1, 0 ], [ 1, 1 ], [ -1, 1 ] ].map(([ g, l ]) => corner(true, g, l)),
          put = (p, d = SINK) => {
              const q = [ d - HW, p[1], p[0] ];
              return add(q, frontUv(q));
          };
    const border = [ [ -HULL.z, Y0 ], [ HULL.z, Y0 ], [ HULL.z, HULL.yc ], [ -HULL.z, HULL.yc ] ];
    let last = F0.map(p => add(p, frontUv(p)));
    for (const r of [ROUND, ROUND + HOLD]) {
        const next = inset(border, r).map(p => put(p));
        ring(face, last, next);
        last = next;
    }
    const {Z, Y, N} = grid, my = Y.length - 1, mz = Z.length - 1, node = (i, j) => put([ Z[i], Y[j] ], N[j][i].d);
    fan(face, last, [
        Z.slice(0, -1).map((_, i) => node(i, 0)), Y.slice(0, -1).map((_, j) => node(mz, j)),
        Z.slice(1).map((_, i) => node(mz - i, my)), Y.slice(1).map((_, j) => node(0, my - j))
    ]);
    for (let j = 0; j < my; j++)
        for (let i = 0; i < mz; i++) {
            const q = [ [ i, j ], [ i + 1, j ], [ i + 1, j + 1 ], [ i, j + 1 ] ].map(
                      ([ a, b ]) => ({...N[b][a], a, b})),
                  n = q.filter(e => e.dark).length;
            const wall = n > 0 && n < 4 || new Set(q.map(e => e.d)).size > 1 && q.some(e => e.d > .7);
            const id = q.map(e => wall ? add([ e.d - HW, e.y, e.z ],
                                             darkUv(e.z - Z[0] + e.y - Y[0], Math.max(0, e.d - .1) / DEEP * 2.4))
                                       : node(e.a, e.b));
            // the diagonal follows the bend of the corner
            const same = (a, b) => Math.abs(q[a].d - q[b].d) < 1e-6;
            if (same(0, 2) || !same(1, 3))
                face(...id);
            else
                face(id[1], id[2], id[3], id[0]);
        }

    const S0 = [ [ -1, 1 ], [ 1, 1 ], [ 1, 2 ], [ -1, 2 ] ].map(([ g, l ]) => corner(true, g, l)),
          flat = [ [ -HULL.z, HULL.yc ], [ HULL.z, HULL.yc ], [ U.hullSide(YTOP), YTOP ], [ -U.hullSide(YTOP), YTOP ] ];
    last = S0.map(p => add(p, frontUv(p)));
    for (const r of [ROUND, ROUND + HOLD]) {
        const next = inset(flat, r).map(([ z, y ]) => {
            const p = [ U.hullFront(y), y, z ];
            return add(p, frontUv(p));
        });
        ring(face, last, next);
        last = next;
    }
    face(...last);
    for (const l of [0, 2]) {
        const uv = p => U.uv('bottom', (p[2] + HW) / 2 / HW * FIELDS.bottom.w, (p[0] + HW) / 2 / HW * FIELDS.bottom.h),
              base = [ [ true, -1 ], [ true, 1 ], [ false, 1 ], [ false, -1 ] ].map(([ f, g ]) => corner(f, g, l));
        last = base.map(p => add(p, uv(p)));
        if (!l) {
            const next =
                inset(base.map(p => [p[2], p[0]]), ROUND - MID).map(([ z, x ]) => add([ x, Y0, z ], uv([ x, Y0, z ])));
            ring(face, last, next);
            last = next;
        }
        face(...last);
    }

    const back = [ [ 1, 0 ], [ -1, 0 ], [ -1, 1 ], [ -1, 2 ], [ 1, 2 ], [ 1, 1 ] ],
          uvBack = p => U.uv('back', HW - p[2], U.YT - p[1]);
    const shape = back.map(([ g, l ]) => [g * U.hullSide([ Y0, HULL.yc, YTOP ][l]), [ Y0, HULL.yc, YTOP ][l]]);
    const outer = shape.map(([ z, y ]) => [z, y === YTOP ? 29.6 : y]);
    last = back.map(([ g, l ]) => corner(false, g, l)).map(p => add(p, uvBack(p)));
    for (const [r, d] of [[ ROUND, 0 ], [ SIDE.rim, 0 ], [ SIDE.rim + EDGE, .12 ], [ SIDE.rim + EDGE + HOLD, .12 ]]) {
        const next = inset(r === ROUND ? shape : outer, r).map(([ z, y ]) => {
            const p = [ HULL.x1 - d, y, z ];
            return add(p, uvBack(p));
        });
        ring(face, last, next);
        last = next;
    }
    face(...last);

    for (const g of [1, -1]) {
        const P = ([ x, y ], d = 0) => {
            const p = [ x, y, g * (U.hullSide(y) - d) ];
            return add(p, sideUv(g, p));
        };
        const ids = [ [ true, 0 ], [ false, 0 ], [ false, 1 ], [ false, 2 ], [ true, 2 ], [ true, 1 ] ];
        const sheet = top => [[ HULL.x0, Y0 ], [ HULL.x1, Y0 ], [ HULL.x1, HULL.yc ], [ HULL.x1, top ],
            [ U.hullFront(top), top ], [ HULL.x0, HULL.yc ]];
        last = ids.map(([ f, l ]) => corner(f, g, l)).map(p => add(p, sideUv(g, p)));
        for (const [r, top] of [[ ROUND, YTOP ], [ SIDE.rim, 29.6 ]]) {
            const next = inset(sheet(top), r).map(p => P(p));
            ring(face, last, next);
            last = next;
        }
        const Q = inset(sheet(29.6), SIDE.rim + EDGE), yb = Q[0][1], xb = Q[1][0], yc = HULL.yc,
              [ a, b ] = GROOVE.map(
                  e => [[ e.x, yb ], [ e.x, e.y ], [ e.x + (yc - e.y) / (e.at(1) - e.at(0)), yc ], [ xb, e.at(xb) ]]);
        const pt = l => l.map(p => P(p, PANEL));
        fan(face, last, [
            pt([ Q[0], a[0], b[0] ]), pt([ Q[1] ]), pt([ Q[2], b[3], a[3] ]), pt([ Q[3] ]), pt([ Q[4] ]), pt([ Q[5] ])
        ]);
        const sheets = [
            {P : [ Q[0], ...a, Q[3], Q[4], Q[5] ], cut : [ [ 0, 1, 2, 3, 7 ], [ 3, 4, 5, 6, 7 ] ]},
            {P : [ b[0], Q[1], Q[2], b[3], b[2], b[1] ], cut : [ [ 0, 1, 2, 4, 5 ], [ 2, 3, 4 ] ]}
        ];
        for (const s of sheets) {
            const I = inset(s.P, HOLD), i = I.map(p => P(p, PANEL));
            ring(face, s.P.map(p => P(p, PANEL)), i);
            for (const l of s.cut)
                for (const t of ears(l.map(k => I[k])))
                    face(...t.map(k => i[l[k]]));
        }
        const T = [...a, ...b.slice().reverse() ], B = inset(T, EDGE).map(p => P(p, PANEL + TRENCH));
        ring(face, T.map(p => P(p, PANEL)), B);
        for (let k = 0; k < 3; k++)
            face(B[k], B[k + 1], B[6 - k], B[7 - k]);
    }
});

part('ramka', (add, face) => {
    const E = .1, BACK = .5, {lip, glass0, glass1, sign0, sign1} = ROWS;
    const Q = [ lip, lip + E, glass0 - E, glass0, glass1, glass1 + E, sign0 - E, sign0, sign1, sign1 + E, SLOPE - .02 ];
    const line = (i, q) => {
        const w = U.halfWidth(q), l = [ w, w - E, w - RAIL + E, w - RAIL ];
        return i < 4 ? -l[i] : l[7 - i];
    };
    const open = (i, j) => i < 0 || j < 0 || i > 6 || j > Q.length - 2 || (i === 3 && (j === 3 || j === 7));
    const drop = (i, j) => [[ -1, -1 ], [ 0, -1 ], [ -1, 0 ], [ 0, 0 ]].some(([ a, b ]) => open(i + a, j + b)) ? E : 0;
    const P = (i, j, d, uv) => {
        const p = onSlope(line(i, Q[j]), Q[j], d);
        return add(p, uv || U.uv('front', p[2] + HW, SLOPE - Q[j]));
    };
    for (let j = 0; j < Q.length - 1; j++)
        for (let i = 0; i < 7; i++) {
            if (open(i, j))
                continue;
            const q = [ [ i, j ], [ i + 1, j ], [ i + 1, j + 1 ], [ i, j + 1 ] ],
                  up = q.map(([ a, b ]) => P(a, b, drop(a, b)));
            if (drop(...q[0]) !== drop(...q[2]))
                face(up[1], up[2], up[3], up[0]);
            else
                face(...up);
            face(...q.map(([ a, b ]) => P(a, b, BACK)));
            [[ 0, -1 ], [ 1, 0 ], [ 0, 1 ], [ -1, 0 ]].forEach(([ a, b ], k) => {
                if (!open(i + a, j + b))
                    return;
                const e = [ q[k], q[(k + 1) % 4] ], out = i + a < 0 || i + a > 6;
                const uv = ([ s, t ], d) => {
                    const p = onSlope(line(s, Q[t]), Q[t], d), push = d === BACK ? .12 : 0;
                    return out ? sideUv(p[2], p) : U.uv('front', p[2] + HW + a * push, SLOPE - Q[t] - b * push);
                };
                const w = [ [ e[0], E ], [ e[1], E ], [ e[1], BACK ], [ e[0], BACK ] ];
                face(...w.map(([ n, d ]) => P(...n, d, uv(n, d))));
            });
        }
});

part('krazek', (add, face) => {
    const N = 36, z = -.08, q = (ROWS.disc0 + ROWS.disc1) / 2, rz = 4.72, rq = (ROWS.disc1 - ROWS.disc0) / 2 - .02;
    const P = (r, d, i) => {
        const a = i / N * 2 * Math.PI, s = z + Math.cos(a) * (rz - r), t = q + Math.sin(a) * (rq - r);
        return add(onSlope(s, t, d), U.uv('front', s + HW, SLOPE - t));
    };
    const R = [ [ .02, .45 ], [ 0, .29 ], [ .09, .22 ], [ .2, .22 ] ].map(
        ([ r, d ]) => Array.from({length : N}, (_, i) => P(r, d, i)));
    for (let k = 1; k < R.length; k++)
        ring(face, R[k - 1], R[k]);
    face(...R[0]);
    face(...R[3]);
});

part('dach', (add, face) => {
    // front and back x, half width, height, distance from the top on the unfolded texture
    const L = [
        [ -.42, 9.02, 7.05, 29.5, 2 ], [ -.4, 9.02, 7.045, 29.58, 1.92 ], [ -.2, 9.02, 6.99, 30.2, 1.28 ],
        [ -.17, 8.99, 6.96, 30.28, 1.2 ], [ -.09, 8.94, 6.89, 30.36, 1.1 ], [ .68, 8.42, 6.26, 31.08, .1 ],
        [ .76, 8.36, 6.19, 31.16, 0 ], [ .86, 8.26, 6.09, 31.16, -.1 ]
    ];
    const f = FIELDS.roof, R = L.map(([ x0, x1, z, y, e ]) => {
        const k = .1, n = [];
        for (const [a, b] of [[ 1, 1 ], [ 1, -1 ], [ -1, -1 ], [ -1, 1 ]]) {
            const t = [ [ k, 0 ], [ k * .3, k * .3 ], [ 0, k ] ];
            for (const [p, q] of a * b > 0 ? t : t.reverse())
                n.push([ a > 0 ? x1 - p : x0 + p, y, b * (z - q) ]);
        }
        return n.map(p => {
            const u = (p[2] + z) / 2 / z, v = (x1 - p[0]) / (x1 - x0);
            return add(p, U.uv('roof', mix(2 - e, f.w - 2 + e, u), mix(2 - e, f.h - 2 + e, v)));
        });
    });
    for (let k = 1; k < R.length; k++)
        ring(face, R[k - 1], R[k]);
    face(...R[0]);
    face(...R[R.length - 1]);
});

for (const s of U.SCREWS)
    part(
        'sruby', (add, face) => {
            const N = 8, R = [ [ 1, -.06 ], [ .92, .05 ], [ .5, .1 ] ].map(([ k, d ]) =>
                                                                               Array.from(
                                                                                   {length : N}, (_, i) => {
                                                                                       const a = (i + .5) / N * 2 *
                                                                                                 Math.PI,
                                                                                             u = s.u +
                                                                                                 Math.cos(a) * s.r * k,
                                                                                             v = s.v +
                                                                                                 Math.sin(a) * s.r * k;
                                                                                       if (s.wall === 'slope')
                                                                                           return add(
                                                                                               onSlope(u, v, s.d - d),
                                                                                               U.uv('front', u + HW,
                                                                                                   SLOPE - v));
                                                                                       const p = s.wall === 'front' ? [ s.d - d - HW, v, u ] : s.wall === 'back' ? [ HULL.x1 - s.d + d, v, u ]
                                                                                       : [ u, v, (s.wall === 'right' ? 1 : -1) * (U.hullSide(s.v) - s.d + d) ];
                                                                                       return add(
                                                                                           p, s.wall === 'front'
                                                                                                  ? frontUv(p)
                                                                                              : s.wall === 'back'
                                                                                                  ? U.uv('back', HW - u,
                                                                                                        U.YT - v)
                                                                                                  : sideUv(p[2], p));
                                                                                   }));
            ring(face, R[0], R[1]);
            ring(face, R[1], R[2]);
            face(...R[0]);
            face(...R[2]);
        });

const box =
          l => [0, 1, 2].map(k => l.reduce((r, v) => [Math.min(r[0], v.p[k]), Math.max(r[1], v.p[k])], [ 1e9, -1e9 ])),
      G = box(O.verts), B = box(V);
for (const v of V)
    v.p = v.p.map((x, k) => mix(G[k][0], G[k][1], (x - B[k][0]) / (B[k][1] - B[k][0])));
O.verts = V;
O.faces = F;
const w = writeObject(O);
for (let e = 0; e < 4; e++)
    c[at + e] = {type : c[at + e].type, raw : w[c[at + e].type]};
fs.writeFileSync(out, Buffer.concat(c.map(x => x.raw)));
console.log(out, 'trojkaty', F.length, 'punkty', V.length, JSON.stringify(count), '| zakres przed dopasowaniem',
    B.map(b => b.map(x => x.toFixed(3)).join('..')).join(' '), 'po',
    G.map(b => b.map(x => x.toFixed(3)).join('..')).join(' '));
