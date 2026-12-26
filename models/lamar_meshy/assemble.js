// node assemble.js in.glb texture.png out.msh [TRIANGLES] : cuts the armpits and the front of the coat, thins the Meshy model, computes bone weights in its own pose, moves it onto the joints of the original and writes visor, cap and body as three objects
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      {MeshoptSimplifier} = require('../../tools/node_modules/meshoptimizer');
const {loadGlb, readPng, dot, sub, add, times, cross, len, clamp, ramp} = require('./common.js');
const [input, texFile, output, count = '25000'] = process.argv.slice(2), ORIG = '../orig_all/lamar.msh';
const chunks = readChunks(fs.readFileSync(ORIG)), at = chunks.map((c, i) => c.type === 4 ? i : -1).filter(i => i >= 0),
      original = at.map(i => parseObject(...[0, 1, 2, 3].map(k => chunks[i + k].raw))), tex = readPng(texFile);
const BACK = -1.35, MAP = 2048, CROWN = 90;
// middle of a plain part of the texture, its half width and half height, and texture units per game unit
const CLOTH = [ .22, .715, .06, .045, .034 ], LINING = [ .045, .185, .01, .01, .0005 ];

const weld = P => {
    const id = new Map();
    return P.map(p => {
        const k = p.join();
        if (!id.has(k))
            id.set(k, id.size);
        return id.get(k);
    });
};
const mix = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t);

// ---- colour classes of the texture
const kind = (u, v) => {
    const i = (clamp(Math.floor(v * tex.h), 0, tex.h - 1) * tex.w + clamp(Math.floor(u * tex.w), 0, tex.w - 1)) * 3;
    const [r, g, b] = [ tex.rgb[i], tex.rgb[i + 1], tex.rgb[i + 2] ], hi = Math.max(r, g, b), lo = Math.min(r, g, b);
    if (r > 105 && r - b > 38)
        return 'skin';
    if (hi > 85 && hi - lo < 32)
        return 'pale';
    return hi < 46 && hi - lo < 14 ? 'black' : 'dark';
};

// ---- a cut along f = 0 where inside(point) holds: both rims are moved apart by gap and closed with walls
const slit = (M, name, f, inside, gap, axis, patch) => {
    const W = weld(M.P), D = M.P.map(p => f(p) || 1e-6), points = new Map(), copies = new Map(), made = [];
    const point = (i, j) => {
        const [a, b] = W[i] < W[j] ? [ i, j ] : [ j, i ], key = W[a] + ',' + W[b];
        if (!points.has(key)) {
            const t = D[a] / (D[a] - D[b]), p = mix(M.P[a], M.P[b], t);
            points.set(key, {key, p, open : inside(p), used : 0});
        }
        return points.get(key);
    };
    const crossed = t => [0, 1, 2].filter(k => D[t[k]] > 0 !== D[t[(k + 1) % 3]] > 0);
    for (const t of M.F) {
        const e = crossed(t);
        if (e.length) {
            const [a, b] = e.map(k => point(t[k], t[(k + 1) % 3]));
            if (a.open !== b.open)
                (a.open ? a : b).tip = 1;
        }
    }
    const vertex = (i, j, plus) => {
        const q = point(i, j), s = q.tip ? 0 : plus ? 1 : -1, key = Math.min(i, j) + ',' + Math.max(i, j) + ',' + s;
        if (!copies.has(key)) {
            copies.set(key, M.P.length);
            q.at ??= {};
            q.at[s] = M.P.length;
            M.P.push(add(q.p, times(axis, s * gap)).map(Math.fround));
            const t = D[i] / (D[i] - D[j]);
            M.T.push(mix(M.T[i], M.T[j], t));
        }
        return copies.get(key);
    };
    const F = [], chain = [];
    for (const t of M.F) {
        const e = crossed(t);
        if (!e.length) {
            F.push(t);
            continue;
        }
        const q = e.map(k => point(t[k], t[(k + 1) % 3])), open = q.filter(x => x.open);
        if (!open.length) {
            F.push(t);
            continue;
        }
        if (open.length === 1) {
            const k = e[q.indexOf(open[0])], [ a, b, c ] = [ t[k], t[(k + 1) % 3], t[(k + 2) % 3] ],
                  m = vertex(a, b, 1);
            F.push([ a, m, c ], [ m, b, c ]);
            continue;
        }
        const k = [ 0, 1, 2 ].find(k => !e.includes((k + 1) % 3)),
              [ a, b, c ] = [ t[k], t[(k + 1) % 3], t[(k + 2) % 3] ], plus = D[a] > 0;
        F.push([ a, vertex(a, b, plus), vertex(c, a, plus) ], [ vertex(a, b, !plus), b, c ],
            [ vertex(a, b, !plus), c, vertex(c, a, !plus) ]);
        chain.push(plus ? [ point(a, b), point(c, a) ] : [ point(c, a), point(a, b) ]);
    }
    M.F = F;
    const next = new Map(chain.map(([ a, b ]) => [a, b])), ends = new Set(chain.map(c => c[1])),
          starts = [...next.keys() ].filter(x => !ends.has(x));
    if (starts.length !== 1)
        throw Error(name + ': the cut has ' + starts.length + ' pieces');
    const path = [ starts[0] ];
    while (next.has(path[path.length - 1]))
        path.push(next.get(path[path.length - 1]));
    if (path.length !== chain.length + 1)
        throw Error(name + ': the cut is not one line, ' + path.length + ' of ' + (chain.length + 1));
    const middle = [ 0, 1, 2 ].map(k => {
        const l = path.map(q => q.p[k]);
        return (Math.min(...l) + Math.max(...l)) / 2;
    });
    const flat = p => {
        const [u, v, w, h, k] = patch;
        return [ u + clamp((p[2] - middle[2]) * k, -w, w), v + clamp((middle[1] - p[1]) * k, -h, h) ];
    };
    for (const s of [1, -1]) {
        const base = M.P.length;
        path.forEach(q => {
            M.wall.add(M.P.length);
            M.P.push(q.tip ? M.P[q.at[0]] : add(q.p, times(axis, s * gap)).map(Math.fround));
            M.T.push(flat(q.p));
        });
        for (let i = 0, j = path.length - 1; j - i > 1;) {
            const down = path[i + 1].p[1] > path[j - 1].p[1], t = down ? [ i, i + 1, j ] : [ i, j - 1, j ];
            down ? i++ : j--;
            M.F.push((s > 0 ? [ t[1], t[0], t[2] ] : t).map(k => k + base));
        }
    }
    M.rims.push(...path.map(q => ({p : q.p, gap, axis, tip : q.tip})));
    console.log(name, 'rim', path.length, 'from', path[0].p.map(x => x.toFixed(2)).join(' '), 'to',
        path[path.length - 1].p.map(x => x.toFixed(2)).join(' '), 'lowest',
        Math.min(...path.map(q => q.p[1])).toFixed(2));
};

// ---- the ragged rims of the armpit cuts are smoothed together with the cloth around them
const relax = M => {
    const W = weld(M.P), n = W.reduce((m, x) => Math.max(m, x), 0) + 1, at = [],
          near = Array.from({length : n}, () => new Set()), REACH = .4;
    M.P.forEach((p, i) => at[W[i]] ??= p);
    const tips = new Set(M.rims.filter(r => r.tip).map(r => r.p.join()));
    const soft = at.map(p => {
        if (p[1] < 7.4 || p[1] > 10.1 || Math.abs(p[0]) < 1.9 || Math.abs(p[0]) > 3.3)
            return 0;
        const d = M.rims.reduce((m, r) => Math.min(m, len(sub(r.p, p))), 9);
        return tips.has(p.join()) ? 0 : ramp((REACH - d) / (REACH - .1));
    });
    M.F.forEach(t => t.forEach((i, k) => {
        const a = W[i], b = W[t[(k + 1) % 3]];
        if (soft[a] || soft[b]) {
            near[a].add(b);
            near[b].add(a);
        }
    }));
    const list = [...soft.keys() ].filter(i => soft[i] > 0);
    for (let r = 0; r < 60; r++) {
        const next = list.map(i => {
            let s = [ 0, 0, 0 ], w = 0;
            for (const j of near[i]) {
                const d = Math.min(20, 1 / Math.max(1e-3, len(sub(at[i], at[j]))));
                s = add(s, times(at[j], d));
                w += d;
            }
            return mix(at[i], times(s, 1 / w), .5 * soft[i]);
        });
        list.forEach((i, k) => at[i] = next[k]);
    }
    const moved = new Set(list);
    M.P = M.P.map((p, i) => moved.has(W[i]) ? at[W[i]].map(Math.fround) : p);
};

// ---- thinning: the face and the hands keep more triangles than the rest
const HANDS = 3000;
const isFace = p => p[1] > 12.7 && p[1] < 15.1 && p[2] > -1.3 && Math.abs(p[0]) < 1.3,
      isHand = p => p[1] < 3.8 && Math.abs(p[0]) > 4.2;
const thin = M => {
    const P = Float32Array.from(M.P.flat()), T = Float32Array.from(M.T.flat()),
          lock = test => Uint8Array.from(M.P, p => test(p) ? 1 : 0);
    const run = (I, n, test) =>
        MeshoptSimplifier.simplifyWithAttributes(I, P, 3, T, 2, [ .6, .6 ], lock(test), Math.round(n) * 3, .2)[0];
    const hands = I => {
        let n = 0;
        for (let i = 0; i < I.length; i += 3)
            n += isHand(M.P[I[i]]) ? 1 : 0;
        return n;
    };
    let I = run(Uint32Array.from(M.F.flat()), +count * 3, () => false);
    I = run(I, +count * 1.8, isFace);
    I = run(I, I.length / 3 - hands(I) + HANDS, p => !isHand(p));
    I = run(I, +count - CROWN, p => isFace(p) || isHand(p));
    const F = [];
    for (let i = 0; i < I.length; i += 3)
        F.push([ I[i], I[i + 1], I[i + 2] ]);
    return F;
};
// cloth under the arms with less than 38 texels to a unit is laid flat on an even piece of wool, seen from the side or from below
const WOOL = [ .22, .715, .034 ];
const underArm = (p, q) => {
    const m = times(add(add(p[0], p[1]), p[2]), 1 / 3), x = Math.abs(m[0]);
    if (x < 1.7 || x > 3.6 || m[1] < 6.8 || m[1] > 10.4 || !['dark', 'black'].includes(kind(...q[0])))
        return null;
    const u = sub(p[1], p[0]), v = sub(p[2], p[0]), n = cross(u, v), e = times(u, 1 / Math.max(1e-9, len(u))),
          g = cross(times(n, 1 / Math.max(1e-12, len(n))), e), c = dot(v, g) || 1e-9;
    const [a, b] = [ 0, 1 ].map(k => {
        const s = (q[1][k] - q[0][k]) / Math.max(1e-9, len(u));
        return [ s, (q[2][k] - q[0][k] - s * dot(v, e)) / c ];
    });
    const A = a[0] * a[0] + b[0] * b[0], B = a[0] * a[1] + b[0] * b[1], C = a[1] * a[1] + b[1] * b[1],
          least = Math.sqrt(Math.max(0, (A + C) / 2 - Math.hypot((A - C) / 2, B)));
    if (least * 2048 > 38)
        return null;
    const below = Math.abs(n[1]) > Math.abs(n[0]);
    return p.map(
        r => [WOOL[0] + (r[2] + 1.8) * WOOL[2], WOOL[1] - (below ? Math.abs(r[0]) - 2.7 : r[1] - 8.7) * WOOL[2]]);
};
// thinning leaves a few triangles that reach over a foreign texture island and show it as a streak; they get a small piece of the island under their middle
const clean = (M, F) => {
    const up = M.P.map((_, i) => i), top = x => {
        while (up[x] !== x)
            x = up[x] = up[up[x]];
        return x;
    };
    M.F.forEach(([ a, b, c ]) => {
        up[top(a)] = top(b);
        up[top(b)] = top(c);
    });
    const map = new Int32Array(MAP * MAP).fill(-1);
    const texels = (q, step, visit) => {
        const size =
                  Math.max(...[0, 1, 2].map(k => Math.hypot(q[k][0] - q[(k + 1) % 3][0], q[k][1] - q[(k + 1) % 3][1]))),
              n = Math.max(2, Math.ceil(size * MAP * step));
        for (let i = 0; i <= n; i++)
            for (let j = 0; j <= n - i; j++) {
                const [x, y] = [ 0, 1 ].map(
                    k => clamp(Math.floor((q[0][k] * i + q[1][k] * j + q[2][k] * (n - i - j)) / n * MAP), 0, MAP - 1));
                visit(y * MAP + x);
            }
    };
    const wall = t => t.some(i => M.wall.has(i)), solid = M.F.filter(t => !wall(t)),
          middle = solid.map(t => times(t.reduce((s, i) => add(s, M.P[i]), [ 0, 0, 0 ]), 1 / 3));
    solid.forEach(t => texels(t.map(i => M.T[i]), 1.6, k => map[k] = top(t[0])));
    const foreign = (q, own) => {
        let bad = 0, all = 0;
        texels(q, 1, k => {
            all++;
            for (const d of [0, 1, -1, MAP, -MAP, MAP + 1, MAP - 1, 1 - MAP, -MAP - 1])
                if (map[k + d] === own)
                    return;
            bad++;
        });
        return bad / all;
    };
    let mended = 0, laid = 0;
    const done = F.map(t => {
        const wool = underArm(t.map(i => M.P[i]), t.map(i => M.T[i]));
        if (wool) {
            laid++;
            return t.map((i, k) => ({i, uv : wool[k]}));
        }
        const own = top(t[0]);
        if (wall(t) || foreign(t.map(i => M.T[i]), own) < .02)
            return t.map(i => ({i, uv : M.T[i]}));
        mended++;
        const p = t.map(i => M.P[i]), mid = times(add(add(p[0], p[1]), p[2]), 1 / 3),
              n = cross(sub(p[1], p[0]), sub(p[2], p[0]));
        let best = 1e9, f = null;
        solid.forEach((g, e) => {
            const d = Math.hypot(middle[e][0] - mid[0], middle[e][1] - mid[1], middle[e][2] - mid[2]);
            if (d >= best)
                return;
            const [a, b, c] = g.map(i => M.P[i]);
            if (dot(cross(sub(b, a), sub(c, a)), n) >= 0) {
                best = d;
                f = g;
            }
        });
        const uv = [ 0, 1 ].map(k => (M.T[f[0]][k] + M.T[f[1]][k] + M.T[f[2]][k]) / 3), home = top(f[0]),
              x = times(sub(p[1], p[0]), 1 / Math.max(1e-9, len(sub(p[1], p[0])))),
              y = cross(times(n, 1 / Math.max(1e-12, len(n))), x);
        for (let size = .022;; size *= .7) {
            const q = p.map(v => [uv[0] + dot(sub(v, mid), x) * size, uv[1] + dot(sub(v, mid), y) * size]);
            if (size < 1e-4 || foreign(q, home) < .02)
                return t.map((i, k) => ({i, uv : q[k]}));
        }
    });
    console.log('streaks mended', mended, 'laid under the arms', laid);
    return done;
};

// ---- weights: every field is fixed on clear parts and spread smoothly over the surface between them
const spread = (P, F, W, fixed) => {
    const n = Math.max(...W) + 1, near = Array.from({length : n}, () => new Map()),
          value = new Float64Array(n).fill(.5), hold = new Uint8Array(n);
    F.forEach(t => {
        for (let k = 0; k < 3; k++) {
            const i = t[k], j = t[(k + 1) % 3], d = 1 / Math.max(.02, len(sub(P[i], P[j])));
            near[W[i]].set(W[j], d);
            near[W[j]].set(W[i], d);
        }
    });
    P.forEach((p, i) => {
        const v = fixed(p, i);
        if (v !== null) {
            value[W[i]] = v;
            hold[W[i]] = 1;
        }
    });
    const list = near.map(m => [...m]), loose = [...value.keys() ].filter(i => !hold[i] && list[i].length);
    for (let r = 0; r < 4000; r++) {
        let change = 0;
        for (const i of loose) {
            let s = 0, w = 0;
            for (const [j, d] of list[i]) {
                s += value[j] * d;
                w += d;
            }
            const v = value[i] + 1.7 * (s / w - value[i]);
            change = Math.max(change, Math.abs(v - value[i]));
            value[i] = v;
        }
        if (change < 1e-6)
            break;
    }
    return W.map(w => clamp(value[w], 0, 1));
};

// ---- heights of the Meshy model -> heights of the original: hem and boots up, shoulders and head up, cap lower
const LEVELS = [
    [ -9.885, -9.885 ], [ -8.3, -8.25 ], [ -4.45, -3.95 ], [ -1.1, -.55 ], [ 3.6, 3.75 ], [ 6.2, 6.25 ], [ 9.4, 10 ],
    [ 11.6, 12.25 ], [ 15.05, 15.7 ], [ 16.951, 16.951 ]
];
const level = y => {
    const k = Math.max(1, LEVELS.findIndex((l, i) => y < l[0] || i === LEVELS.length - 1)),
          [ a, b ] = [ LEVELS[k - 1], LEVELS[k] ];
    return y <= LEVELS[0][0] ? y : a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]);
};
const lift = p => {
    let s = 0;
    for (let k = -4; k <= 4; k++)
        s += level(p[1] + k * .11);
    return [ p[0], p[1] < -9 || p[1] > 16.2 ? level(p[1]) : s / 9, p[2] ];
};

// the breeches are baggier than those of the original and would sink into the ground under a kneeling man
const slim = p => {
    const side = Math.sign(p[0]), x = p[0] - side * 1.7, z = p[2] + 1.5, d = Math.hypot(x, z),
          k = 1 - .2 * bump(p[1], -3.9, -1.9, .4) * (1 - ramp((d - 1.5) / .5));
    return [ side * 1.7 + x * (1 + k) / 2, p[1], z * k - 1.5 ];
};

// joints of the Meshy model -> joints of the original, in game units; x < 0 is the right side of the body; the legs start from the lifted model
const LIMBS = {
    arms : [
        {
            side : 1,
            bones : [ 18, 19, 20, 22, 21 ],
            clavicle : 17,
            from : [
                [ 3.35, 10.9, -1.85 ], [ 3.98, 7.6, -2 ], [ 5.38, 3.7, -1.25 ], [ 5.8, 2.45, -.98 ],
                [ 5.75, 1.9, -.94 ], [ 5.3, 1.3, -.85 ]
            ],
            to : [
                [ 3.4, 11.6, -2.12 ], [ 3.72, 8.55, -2.4 ], [ 4.2, 4.9, -1.58 ], [ 4.42, 3.86, -1.4 ],
                [ 4.12, 3.45, -1.36 ], [ 3.45, 3.42, -1.23 ]
            ],
            twist : [ 0, 4, 10, 10, 10 ]
        },
        {
            side : -1,
            bones : [ 24, 25, 26, 28, 27 ],
            clavicle : 23,
            from : [
                [ -3.35, 10.9, -1.85 ], [ -3.98, 7.6, -2 ], [ -5.38, 3.7, -1.27 ], [ -5.8, 2.45, -1 ],
                [ -5.75, 1.9, -.95 ], [ -5.3, 1.3, -.87 ]
            ],
            to : [
                [ -3.45, 11.6, -2.05 ], [ -3.7, 8.6, -2.05 ], [ -3.87, 4.9, -1.18 ], [ -3.96, 3.92, -1.0 ],
                [ -3.76, 3.5, -.85 ], [ -3.24, 3.26, -.6 ]
            ],
            twist : [ 0, -2, -5, -3, -1 ]
        }
    ],
    legs : [
        {
            side : 1,
            bones : [ 2, 3, 4, 5 ],
            from : [ [ 1.7, 4.3, -1.45 ], [ 1.68, -1.4, -1.57 ], [ 2.06, -4, -2.17 ], [ 2.18, -8.15, -2.15 ] ],
            to : [ [ 1.7, 4.3, -1.45 ], [ 1.62, -1.4, -.8 ], [ 1.92, -4, -1.12 ], [ 2.05, -8.15, -.88 ] ]
        },
        {
            side : -1,
            bones : [ 7, 8, 9, 10 ],
            from : [ [ -1.7, 4.3, -1.45 ], [ -1.72, -1.4, -1.57 ], [ -2.1, -4, -2.17 ], [ -2.23, -8.15, -2.15 ] ],
            to : [ [ -1.7, 4.3, -1.45 ], [ -1.42, -1.4, -1.75 ], [ -1.52, -4, -2.42 ], [ -1.45, -8.15, -2.8 ] ]
        }
    ]
};
// turn of a limb segment: length fitted along the axis, thickness scaled by thick, turned around the axis by twist degrees
const segment = (f0, f1, t0, t1, thick = 1, twist = 0) => {
    const a = sub(f1, f0), b = sub(t1, t0), la = len(a), lb = len(b), u = times(a, 1 / la), v = times(b, 1 / lb),
          n = cross(u, v), c = dot(u, v), C = Math.cos(twist / 57.2958), Z = Math.sin(twist / 57.2958);
    return p => {
        const d = sub(p, f0), s = dot(d, u), q = add(times(sub(d, times(u, s)), thick), times(u, s * lb / la)),
              m = cross(n, q), k = dot(n, q) / (1 + c), r = [ 0, 1, 2 ].map(i => q[i] * c + m[i] + n[i] * k),
              w = cross(v, r), e = dot(v, r);
        return r.map((x, i) => x * C + w[i] * Z + v[i] * e * (1 - C) + t0[i]);
    };
};
// boot: narrower and shorter than the Meshy one, the toes turned 8 degrees inwards
const boot = (side, from, to) => p => {
    const x = (p[0] - from[0]) * .95, z = (p[2] - from[2]) * .87, c = Math.cos(.14), e = Math.sin(.14) * side;
    return add(to, [ x * c - z * e - .08 * side, p[1] - from[1], z * c + x * e ]);
};
// position across a joint: negative before it, positive behind it
const across = (p, a, j, b) => {
    const u = sub(j, a), v = sub(b, j), n = add(times(u, 1 / len(u)), times(v, 1 / len(v)));
    return dot(sub(p, j), n) / len(n);
};
const bump = (x, a, m, b) => ramp((x - a) / (m - a)) * ramp((b - x) / (b - m));
const volume = (P, F) => F.reduce((s, t) => s + dot(P[t[0]], cross(P[t[1]], P[t[2]])), 0);

(async () => {
    await MeshoptSimplifier.ready;
    MeshoptSimplifier.useExperimentalFeatures = true;
    const heights = original.flatMap(o => o.verts.map(v => v.p[1])),
          M = loadGlb(input, Math.min(...heights), Math.max(...heights), BACK);
    M.wall = new Set();
    M.rims = [];
    const PIT = 9.6;
    for (const side of [1, -1])
        slit(M, 'armpit ' + side, p => {
            const t = ramp((p[1] - 8.05) / .45);
            return p[0] * side - 2.757 - (p[1] < 8 ? .12 * (8 - p[1]) : 0) + t * (.075 - .12 * (p[2] + 1.85));
        }, p => p[1] < PIT && p[1] > 7.6 && p[0] * side > 2, .03, [ side, 0, 0 ], CLOTH);
    relax(M);
    const FRONT = -.5;
    slit(M, 'front', p => p[0] - FRONT, p => p[1] < 1.6 && p[2] > 1.9 + BACK, .03, [ 1, 0, 0 ], LINING);

    const R = thin(M), id = new Map(), P = [], T = [], from = [];
    const F = clean(M, R).map(t => t.map(({i, uv}) => {
        const key = i + ',' + uv.join();
        if (!id.has(key)) {
            id.set(key, P.length);
            P.push(M.P[i]);
            T.push(uv);
            from.push(i);
        }
        return id.get(key);
    }));
    const W = weld(P), near = Array.from({length : Math.max(...W) + 1}, () => new Set());
    F.forEach(t => {
        for (let k = 0; k < 3; k++) {
            near[W[t[k]]].add(W[t[(k + 1) % 3]]);
            near[W[t[(k + 1) % 3]]].add(W[t[k]]);
        }
    });
    const flood = (start, ok) => {
        const seen = new Set([ start ]), stack = [ start ];
        while (stack.length)
            for (const g of near[stack.pop()])
                if (!seen.has(g) && ok(g)) {
                    seen.add(g);
                    stack.push(g);
                }
        return seen;
    };
    const spot = [];
    P.forEach((p, i) => spot[W[i]] ??= p);
    const farthest = f => spot.reduce((m, p, i) => f(p) > f(spot[m]) ? i : m, 0);
    const armSet =
        LIMBS.arms.map(({side}) => flood(farthest(p => p[1] < 3 ? p[0] * side : -9), g => spot[g][1] < PIT - .15));
    const inArm = (n, i) => armSet[n].has(W[i]);
    if (armSet[0].has(farthest(p => -Math.abs(p[0]) - Math.abs(p[1] - 7))))
        throw Error('an arm is still joined with the coat');

    // sides below the slits: flaps by their own cut, legs by the middle
    const sideOf = p => p[0] > (p[2] > 1.9 + BACK ? FRONT : p[2] < -2 + BACK ? -.12 : 0) ? 1 : -1;
    const classes = P.map((p, i) => kind(...T[i]));
    const jaw = p => p[1] > 12.8 + Math.max(0, .2 - p[2]) * .45;
    const head = spread(P, F, W, (p, i) => {
        if (p[1] > 13.55 || p[2] > 0 && p[1] > 12.98)
            return 1;
        if (p[1] < 12.1 || Math.abs(p[0]) > 1.75)
            return 0;
        return classes[i] === 'skin' ? jaw(p) ? 1 : null : 0;
    });
    const sleeve = LIMBS.arms.map(({side}, n) => spread(P, F, W, (p, i) => {
        const x = p[0] * side;
        if (inArm(n, i))
            return p[1] < 8.6 || x > 3.3 ? 1 : null;
        if (p[1] < PIT - .15 || x < (p[2] < -2.6 ? 1.3 : 1.9))
            return 0;
        return x > 3.25 + .1 * (p[1] - 9.6) && p[1] < 11.3 ? 1 : null;
    }));
    const thigh = LIMBS.legs.map(({side}) => spread(P, F, W, (p, i) => {
        if (inArm(0, i) || inArm(1, i) || p[1] > 6.9)
            return 0;
        // the crotch between the thighs is shared by both of them
        const flap = p[2] > 1.9 + BACK || p[2] < -2 + BACK, far = ramp((Math.abs(p[0]) - .3) / 1.4),
              edge = flap                   ? -.4 + 1.7 * far
                     : Math.abs(p[0]) > 1.5 ? 1.3
                                            : -1.2;
        return p[1] < edge ? sideOf(p) === side ? 1 : 0 : null;
    }));

    const moves = {
        arms : LIMBS.arms.map(({from : f, to : t, twist : w}) => [0, 1, 2, 3, 4].map(
                                  k => segment(f[k], f[k + 1], t[k], t[k + 1], k > 1 ? .88 : .97, w[k]))),
        legs : LIMBS.legs.map(
            ({side, from : f, to : t}) => [segment(f[0], f[1], t[0], t[1]), segment(f[1], f[2], t[1], t[2]),
                segment(f[2], f[3], t[2], t[3]), boot(side, f[3], t[3])])
    };
    const cap = new Set();
    const verts = P.map((p, i) => {
        const w = [], q = [ 0, 0, 0 ], high = slim(lift(p)), [ x, y, z ] = high;
        let left = 1;
        const give = (bones, share, to) => {
            for (let k = 0; k < 3; k++)
                q[k] += to[k] * share;
            bones.forEach(([ b, v ]) => v * share > 0 && w.push([ b, v * share ]));
        };
        LIMBS.arms.forEach(({side, bones : B, clavicle, from : f}, n) => {
            const s = sleeve[n][i];
            if (s < 1e-3)
                return;
            left -= s;
            const elbow = ramp((across(p, f[0], f[1], f[2]) + 1.15) / 2.3),
                  wrist = ramp((across(p, f[1], f[2], f[3]) + 1) / 1.2),
                  cuff = ramp((across(p, f[1], f[2], f[3]) + .25) / .5),
                  knuckle = ramp((across(p, f[2], f[3], f[4]) + .35) / .7),
                  tip = ramp((across(p, f[3], f[4], f[5]) + .25) / .5), m = moves.arms[n].map(g => g(p));
            // the thumb stands apart from the fingers and turns with the palm
            const c = .5 * bump(s, .05, .5, .95);
            give([ [ B[0], 1 - c ], [ clavicle, c ] ], s * (1 - elbow), m[0]);
            const hand = [ (1 - cuff), cuff * (1 - knuckle), cuff * knuckle * (1 - tip), cuff * knuckle * tip ];
            const place = [ 0, 1, 2 ].map(k => hand.reduce((a, h, e) => a + h * m[e + 1][k], 0));
            give(
                [
                    [ B[1], 1 - wrist ], [ B[2], wrist * (1 - knuckle) ], [ B[3], wrist * knuckle * (1 - tip) ],
                    [ B[4], wrist * knuckle * tip ]
                ],
                s * elbow, place);
        });
        LIMBS.legs.forEach(({side, bones : B, from : f, to : t}, n) => {
            const s = thigh[n][i];
            if (s < 1e-3)
                return;
            left -= s;
            const a = across(high, f[0], f[1], f[2]), knee = ramp((a + 1.9) / 3.8), bend = ramp((a + 1.3) / 2.6),
                  calf = ramp((across(high, f[1], f[2], f[3]) + 1) / 2), ankle = ramp((-8.15 - y + .55) / 1.1),
                  m = moves.legs[n].map(g => g(high));
            const foot = ramp((-8.15 - y + .7) / 1.4),
                  h = [ 1 - bend, bend * (1 - calf), bend * calf * (1 - foot), bend * calf * foot ];
            const place = [ 0, 1, 2 ].map(k => h.reduce((a, h, e) => a + h * m[e][k], 0)),
                  toe = .5 * ramp((-8.2 - y) / .5) + .5 * ramp((place[2] - t[3][2] - .2) / 1.3);
            give(
                [
                    [ B[0], 1 - knee ], [ B[1], knee * (1 - ankle) ], [ B[2], knee * ankle * (1 - toe) ],
                    [ B[3], knee * ankle * toe ]
                ],
                s, place);
        });
        if (left > 1e-4) {
            const h = head[i], body = 1 - h, belly = ramp((y - 5) / 2), ribs = ramp((y - 7) / 4.4),
                  chest = ramp((y - 9.8) / 1.7),
                  breath = .92 * bump(y, 7.9, 11.2, 13.3) * ramp((z + .7) / 1.1) * ramp((2.6 - Math.abs(x)) / 1.4),
                  collar = .9 * ramp((-z - 2.75) / .7) * ramp((y - 12.4) / .9),
                  rest = body * (1 - breath) * (1 - collar), hip = ramp((Math.abs(x) - .5) / 1.2);
            give(
                [
                    [ y > 14.6 ? 15 : 14, h ], [ 31, body * breath ], [ 32, body * (1 - breath) * collar ],
                    [ y > 13.1 && z < -1.3 ? 16 : 13, rest * chest ], [ 12, rest * (1 - chest) * ribs ],
                    [
                        Math.abs(x) > 1.1 && z < -1.2 && y < 7.6 ? x > 0 ? 30 : 29 : 11,
                        rest * (1 - chest) * (1 - ribs) * belly
                    ],
                    [ x > 0 ? 1 : 6, rest * (1 - chest) * (1 - ribs) * (1 - belly) * hip ],
                    [ 0, rest * (1 - chest) * (1 - ribs) * (1 - belly) * (1 - hip) ]
                ],
                left, high);
        }
        const sum = new Map();
        w.forEach(([ b, v ]) => sum.set(b, (sum.get(b) || 0) + v));
        const l = [...sum ].sort((a, b) => b[1] - a[1]).slice(0, 5), total = l.reduce((s, v) => s + v[1], 0),
              r = l.map(([ b, v ]) => [b, Math.round(v / total * 100)]).filter(v => v[1] > 0);
        r[0][1] += 100 - r.reduce((s, v) => s + v[1], 0);
        return {p : q, uv : T[i], w : r};
    });

    // ---- objects: 0 visor, 1 cap, 2 body with a closed crown under the cap
    const isCap = P.map((p, i) => p[1] > 14.55 && p[1] > 14.98 + .13 * Math.min(0, p[2] + .3) &&
                                  classes[i] !== 'skin' && (classes[i] !== 'pale' || p[1] > 15.15));
    const split = [ [], [], [] ];
    F.forEach(t => {
        const c = times(t.reduce((s, i) => add(s, P[i]), [ 0, 0, 0 ]), 1 / 3),
              hat = t.filter(i => isCap[i]).length > 1 || c[1] > 15.4;
        const visor = hat && c[1] < 15.45 && c[2] > .1 && t.filter(i => classes[i] === 'black').length > 1;
        split[visor ? 0 : hat ? 1 : 2].push(t);
    });
    const objects = split.map(list => {
        const map = new Map(), o = {verts : [], faces : []};
        o.faces = list.map(t => t.map(i => {
            if (!map.has(i)) {
                map.set(i, o.verts.length);
                o.verts.push(verts[i]);
            }
            return map.get(i);
        }));
        return o;
    });
    // the head is closed under the cap: every rim of the cut gets a shallow dome
    const under = new Map();
    split[0].concat(split[1]).forEach(t => t.forEach((i, k) => under.set(W[i] + ',' + W[t[(k + 1) % 3]], 1)));
    const rim = [];
    split[2].forEach(t => t.forEach((i, k) => {
        const j = t[(k + 1) % 3];
        if (under.has(W[j] + ',' + W[i]))
            rim.push([ i, j ]);
    }));
    const group = new Map(), root = x => group.get(x) === x ? x : root(group.get(x));
    rim.flat().forEach(i => group.set(W[i], W[i]));
    rim.forEach(([ i, j ]) => group.set(root(W[i]), root(W[j])));
    const body = objects[2], skull = [ [ 15, 100 ] ], shade = LINING.slice(0, 2);
    for (const g of new Set([...group.keys() ].map(root))) {
        const edges = rim.filter(([ i ]) => root(W[i]) === g), at = new Map();
        const place = i => {
            if (!at.has(W[i])) {
                at.set(W[i], body.verts.length);
                body.verts.push({p : verts[i].p, uv : shade, w : verts[i].w});
            }
            return at.get(W[i]);
        };
        const list = edges.map(([ i, j ]) => [place(j), place(i)]),
              middle = times([...at.values() ].reduce((s, i) => add(s, body.verts[i].p), [ 0, 0, 0 ]), 1 / at.size);
        const top = body.verts.length;
        body.verts.push({p : add(middle, [ 0, edges.length > 8 ? .15 : 0, 0 ]), uv : shade, w : skull});
        list.forEach(([ a, b ]) => body.faces.push([ a, b, top ]));
        console.log('crown', edges.length, middle.map(x => x.toFixed(2)).join(' '));
    }
    const all = objects.flatMap(o => o.faces.map(t => t.map(i => o.verts[i].p))),
          signed = l => l.reduce((s, [ a, b, c ]) => s + dot(a, cross(b, c)), 0),
          wrong = Math.sign(signed(all)) !==
                  Math.sign(signed(original.flatMap(o => o.faces.map(t => t.map(i => o.verts[i].p)))));
    const used = {}, raw = objects.map((o, n) => {
        if (wrong)
            o.faces = o.faces.map(t => [t[0], t[2], t[1]]);
        o.verts.forEach(v => v.w.forEach(([ b, x ]) => used[b] = (used[b] || 0) + x / 100));
        return writeObject({...original[n], ...o});
    });
    const res = chunks.map(c => c.raw);
    at.forEach((i, n) => [4, 5, 6, 7].forEach((type, k) => res[i + k] = raw[n][type]));
    fs.writeFileSync(output, Buffer.concat(res));
    console.log('triangles', objects.map(o => o.faces.length).join(' + '), 'vertices',
        objects.map(o => o.verts.length).join(' + '), 'bad sums',
        verts.filter(v => v.w.reduce((s, x) => s + x[1], 0) !== 100).length);
    console.log('bones', Object.entries(used).map(([ b, x ]) => b + ':' + x.toFixed(0)).join(' '));
})();
