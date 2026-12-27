// Shape of both pipes: axis, radii and broken edge measured on the original, plus the rough edge of the new model.
// A point is [azimuth, height above the bottom plane, radius]; azimuth 0 = +z, 90 deg = +x.
const A = require('../../tools/anim_lib.js');
const TAU = 2 * Math.PI, STEP = .4, HOLD = .07, MID = [ .34, .68 ], GAP = .035;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((x, k) => x - b[k]);
const norm = v => v.map(x => x / Math.hypot(...v));
const wrap = a => a - TAU * Math.floor(a / TAU);

const hash = (i, s) => {
    let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(s + 7, 0x165667b1);
    h = Math.imul(h ^ h >>> 15, 0x85ebca6b);
    h = Math.imul(h ^ h >>> 13, 0xc2b2ae35);
    return ((h ^ h >>> 16) >>> 0) / 4294967296 * 2 - 1;
};
// value noise with straight stretches, so the edge looks chipped and not wavy
const noise = (x, seed) => {
    let s = 0;
    [[ 2.3, .30 ], [ 1.1, .26 ], [ .5, .20 ]].forEach(([ len, amp ], o) => {
        const i = Math.floor(x / len), f = x / len - i;
        s += amp * (hash(i, seed * 8 + o) * (1 - f) + hash(i + 1, seed * 8 + o) * f);
    });
    return s;
};

const measure = o => {
    const seen = new Set(), V = o.verts.map(v => v.p).filter(p => {
        const k = p.map(x => x.toFixed(4)).join();
        return seen.has(k) ? false : seen.add(k);
    });
    const low = V.filter(p => p[1] < -8), top = V.filter(p => p[1] > -8),
          mean = l => [0, 1, 2].map(k => l.reduce((s, p) => s + p[k], 0) / l.length);
    // the bottom ring lies in a plane perpendicular to the axis
    const c = mean(low), S = [ 0, 0, 0, 0, 0 ];
    for (const p of low) {
        const [x, y, z] = sub(p, c);
        [x * x, x * z, z * z, x * y, z * y].forEach((v, i) => S[i] += v);
    }
    const D = S[0] * S[2] - S[1] * S[1], gx = (S[3] * S[2] - S[4] * S[1]) / D, gz = (S[4] * S[0] - S[3] * S[1]) / D;
    const up = norm([ -gx, 1, -gz ]), ex = norm(sub([ 1, 0, 0 ], up.map(x => x * up[0])));
    const ez = [ ex[1] * up[2] - ex[2] * up[1], ex[2] * up[0] - ex[0] * up[2], ex[0] * up[1] - ex[1] * up[0] ];
    const local = p => {
        const d = sub(p, c), x = dot(d, ex), z = dot(d, ez);
        return [ wrap(Math.atan2(x, z)), dot(d, up), Math.hypot(x, z) ];
    };
    const L = low.map(local), split = (Math.min(...L.map(p => p[2])) + Math.max(...L.map(p => p[2]))) / 2;
    const T = top.map(local), by = l => l.sort((a, b) => a[0] - b[0]);
    const out = by(T.filter(p => p[2] > split)), inn = by(T.filter(p => p[2] < split));
    const near = a => inn.reduce((m, p) => {
        const d = Math.abs(p[0] - a), e = Math.min(d, TAU - d);
        return e < m[0] ? [ e, p ] : m;
    }, [ 9 ])[1];
    return {c, up, ex, ez, low : L, split, nodes : out.map(p => ({o : p, i : near(p[0])}))};
};

const pipe = (o, index) => {
    const M = measure(o), outer = M.low.filter(p => p[2] > M.split), inner = M.low.filter(p => p[2] < M.split);
    const world =
        ([ a, h, r ]) => [0, 1, 2].map(k => M.c[k] + h * M.up[k] + r * (Math.sin(a) * M.ex[k] + Math.cos(a) * M.ez[k]));
    // the circle takes the width of the original twelve-sided pipe, whose corners need not lie on x and z
    const half = l => Math.max(...l.map(p => Math.max(Math.abs(Math.sin(p[0])), Math.abs(Math.cos(p[0]))) * p[2]));
    const ratio = half(outer) / outer[0][2], R = outer[0][2] * ratio, r = inner[0][2] * ratio;
    const full = Math.max(...M.nodes.flatMap(n => [n.o[1], n.i[1]])), N = M.nodes.length;
    const lowest = {o : Math.min(...M.nodes.map(n => n.o[1])), i : Math.min(...M.nodes.map(n => n.i[1]))};
    const isMin = (e, k) => {
        const h = M.nodes[k][e][1], p = M.nodes[(k + N - 1) % N][e][1], n = M.nodes[(k + 1) % N][e][1];
        return h < p + .2 && h < n + .2 && h < full - .4;
    };
    const tall = k => world([ M.nodes[k].o[0], M.nodes[k].o[1], R ])[1];
    const highest = M.nodes.reduce((m, n, k) => tall(k) > tall(m) ? k : m, 0);
    // the seam of the texture runs through a whole part of the edge
    const seam = [ 7, 2 ][index];
    const S = Array.from({length : N}, (_, q) => (q + seam) % N), lines = {o : [], i : []}, along = [], corners = [];
    let run = 0;
    S.forEach((k, q) => {
        const n = (k + 1) % N, len = [ 'o', 'i' ].map(e => {
            const a = M.nodes[k][e], b = M.nodes[n][e];
            return Math.hypot(wrap(b[0] - a[0]) * (a[2] + b[2]) / 2, b[1] - a[1]);
        });
        const L = Math.max(...len), count = Math.max(4, Math.round(L / STEP));
        corners.push(along.length);
        for (let j = 0; j < count; j++) {
            const s = j ? (j + .3 * hash(j + q * 64, 90 + index)) / count : 0, x = run + s * L;
            along.push(x);
            for (const [e, rad, seed] of [[ 'o', R, 1 ], [ 'i', r, 2 ]]) {
                const a = M.nodes[k][e], b = M.nodes[n][e], da = wrap(b[0] - a[0]), dh = b[1] - a[1];
                const l = Math.hypot(da * rad, dh),
                      pin = (m, d) => isMin(e, m) || m === highest ? Math.min(1, d / .7) : 1;
                const flat = Math.abs(dh)<.3, high = Math.max(a[1], b[1])>full - .3,
                      deep = Math.min(a[1], b[1]) < lowest[e] + .2;
                let v = noise(x, seed + index * 4) * pin(k, s * L) * pin(n, (1 - s) * L), h = a[1] + s * dh,
                    t = s * da * rad;
                if (flat)
                    v = high ? -Math.abs(v) * .8 : deep ? Math.abs(v) * .8 : v * .6;
                else if (j === 0)
                    v = -Math.abs(v);
                if (!j && !q)
                    v = 0;
                t -= j ? v * dh / l : 0;
                h += v * (j ? da * rad / l : 1);
                if (!flat)
                    h = Math.min(Math.max(a[1], b[1]), Math.max(Math.min(a[1], b[1]), h));
                lines[e].push([ wrap(a[0] - M.nodes[seam].o[0] + .1) - .1 + t / rad, h, rad ]);
            }
        }
        run += L;
    });
    const n = along.length;
    // keeps azimuths growing between the fixed points, so that no part of the wall folds over
    const order = (l, fixed) => {
        const at = [...fixed, n ];
        for (let q = 1; q < at.length; q++) {
            const end = at[q] === n ? TAU : l[at[q]][0];
            for (let i = at[q - 1] + 1; i < at[q]; i++)
                l[i][0] = Math.min(end - (at[q] - i) * GAP / l[i][2], Math.max(l[i][0], l[i - 1][0] + GAP / l[i][2]));
        }
        return l;
    };
    lines.o[0][0] = lines.i[0][0] = 0;
    order(lines.o, corners);
    order(lines.i, corners);
    const mids = MID.map((f, m) => lines.o.map((p, i) => {
        const q = lines.i[i], w = noise(along[i] * 1.7, 11 + m + index * 4) * .55,
              up = hash(i, 40 + m + index * 4) * .1;
        const h = p[1] + (q[1] - p[1]) * f, base = Math.min(p[1], q[1]);
        return [
            p[0] + (q[0] - p[0]) * f, Math.min(full, Math.max(base, h + w + up)),
            R + (r - R) * f + hash(i, 60 + m) * .05
        ];
    }));
    const below = l => order(l.map((p, i) => {
        if (!i)
            return [ 0, p[1] - HOLD, p[2] ];
        const at = k => {
            const g = Math.floor(k / n), v = l[(k + n) % n];
            return [ (v[0] + g * TAU) * p[2], v[1] ];
        };
        const [x0, y0] = at(i - 1), [ x1, y1 ] = at(i), [ x2, y2 ] = at(i + 1);
        const a = norm([ y1 - y0, x0 - x1 ]), b = norm([ y2 - y1, x1 - x2 ]), m = norm([ a[0] + b[0], a[1] + b[1] ]);
        const d = HOLD / Math.max(.5, m[0] * a[0] + m[1] * a[1]);
        return [ p[0] + m[0] * d / p[2], p[1] + m[1] * d, p[2] ];
    }),
        [ 0 ]);
    return {
        ...M,
        R,
        r,
        full,
        world,
        seam : M.nodes[seam].o[0],
        along,
        length : run,
        outer : lines.o,
        inner : lines.i,
        mids,
        outerHold : below(lines.o),
        innerHold : below(lines.i),
        HOLD
    };
};
exports.TAU = TAU;
exports.hash = hash;
exports.measure = measure;
exports.pipes = () => A.load('../orig_all/rura.msh').map(pipe);
