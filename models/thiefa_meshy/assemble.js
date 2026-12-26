// node assemble.js in.glb out.msh [TRIANGLES] : cuts the sleeves off the coat below the armpits, thins the Meshy model, computes bone weights in its own pose and moves it onto the joints of the original
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      {MeshoptSimplifier} = require('../../tools/node_modules/meshoptimizer');
const {loadGlb, dot, sub, add, times, cross, len, clamp, ramp} = require('./common.js');
const [input, output, count = '14050'] = process.argv.slice(2);
const chunks = readChunks(fs.readFileSync('../orig_all/thiefa.msh')), at = chunks.findIndex(x => x.type === 4),
      original = parseObject(chunks[at].raw, chunks[at + 1].raw, chunks[at + 2].raw, chunks[at + 3].raw);
// the face and the hands keep twice as many triangles as the rest
const fine = p =>
    p[1] > 23.4 && p[1] < 25.4 && p[2] > .4 && Math.abs(p[0]) < 1.1 || p[1] < 14.8 && Math.abs(p[0]) > 4.6;
const thin = M => {
    const P = Float32Array.from(M.P.flat()), T = Float32Array.from(M.T.flat()),
          lock = Uint8Array.from(M.P, p => fine(p) ? 1 : 0);
    const run = (I, n, l) => MeshoptSimplifier.simplifyWithAttributes(I, P, 3, T, 2, [ .6, .6 ], l, n * 3, .2)[0];
    return run(run(Uint32Array.from(M.F.flat()), +count * 2, null), +count, lock);
};
// thinning leaves a few triangles that reach over a foreign texture island and show it as a streak; they get a small piece of the island under their middle
const MAP = 2048;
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
        const n = Math.max(2,
            Math.ceil(
                Math.max(...[0, 1, 2].map(k => Math.hypot(q[k][0] - q[(k + 1) % 3][0], q[k][1] - q[(k + 1) % 3][1]))) *
                MAP * step));
        for (let i = 0; i <= n; i++)
            for (let j = 0; j <= n - i; j++) {
                const [x, y] = [ 0, 1 ].map(
                    k => clamp(Math.floor((q[0][k] * i + q[1][k] * j + q[2][k] * (n - i - j)) / n * MAP), 0, MAP - 1));
                visit(y * MAP + x);
            }
    };
    const wall = t => M.wall.has(t[0]), solid = M.F.filter(t => !wall(t)),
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
    let mended = 0;
    const done = F.map(t => {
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
    console.log('streaks mended', mended);
    return done;
};
const volume = (P, F) => F.reduce((s, t) => s + dot(P[t[0]], cross(P[t[1]], P[t[2]])), 0);
const span = P => P.reduce((r, p) => [Math.min(r[0], p[1]), Math.max(r[1], p[1])], [ 1e9, -1e9 ]);

const weld = P => {
    const id = new Map();
    return P.map(p => {
        const k = p.join();
        if (!id.has(k))
            id.set(k, id.size);
        return id.get(k);
    });
};
const neighbours = (F, W) => {
    const edge = new Map(), near = F.map(() => []);
    F.forEach((t, f) => {
        for (let k = 0; k < 3; k++) {
            const a = W[t[k]], b = W[t[(k + 1) % 3]], key = a < b ? a * 1e6 + b : b * 1e6 + a, g = edge.get(key);
            if (g === undefined)
                edge.set(key, f);
            else {
                near[f].push(g);
                near[g].push(f);
            }
        }
    });
    return near;
};
const flood = (near, start, allowed) => {
    const seen = new Uint8Array(near.length), stack = [ start ];
    seen[start] = 1;
    while (stack.length)
        for (const g of near[stack.pop()])
            if (!seen[g] && allowed(g)) {
                seen[g] = 1;
                stack.push(g);
            }
    return seen;
};

// ---- armpits: Meshy fused the sleeves with the coat up to 1.7 units below the pit of the arm
const PATCH = [ .076, .32, .06 ], PIT = 20.3, seam = y => 2.75 - .1 * (y - 18.55), GAP = .03;
const cutSleeve = (M, side) => {
    const W = weld(M.P), near = neighbours(M.F, W),
          mid = M.F.map(t => times(t.reduce((s, i) => add(s, M.P[i]), [ 0, 0, 0 ]), 1 / 3));
    let hand = 0;
    mid.forEach((c, f) => {
        if (c[0] * side > mid[hand][0] * side)
            hand = f;
    });
    const beyond = mid.map(c => c[1] < PIT && (c[1] < 18.4 || c[0] * side > seam(c[1])));
    const hem = mid.findIndex(c => c[1] < 10.5 && c[1] > 10 && c[0] * side > 2), around = [];
    M.F.forEach((t, f) => t.forEach(i => (around[W[i]] ??= []).push(f)));
    let arm = flood(near, hand, f => beyond[f]), next;
    // one clean line around the armpit: both parts in one piece and no vertex passed twice
    for (let turn = 0, pinched = 1; pinched && turn < 40; turn++) {
        for (let k = 0; k < 4; k++)
            arm = arm.map((x, f) => mid[f][1] < PIT - .1 && near[f].filter(g => arm[g] !== x).length > 1 ? 1 - x : x);
        arm = flood(near, hand, f => arm[f]);
        const rest = flood(near, hem, f => !arm[f]);
        arm = arm.map((_, f) => rest[f] ? 0 : 1);
        next = new Map();
        const twice = [];
        M.F.forEach((t, f) => {
            if (arm[f])
                for (let k = 0; k < 3; k++) {
                    const a = W[t[k]], b = W[t[(k + 1) % 3]];
                    if (near[f].some(g => !arm[g] && mid[g][1] < PIT && M.F[g].some(i => W[i] === a) &&
                                          M.F[g].some(i => W[i] === b))) {
                        if (next.has(a))
                            twice.push(a);
                        next.set(a, b);
                    }
                }
        });
        pinched = twice.length;
        twice.forEach(w => around[w].forEach(f => arm[f] = 0));
    }
    const ends = new Set(next.values()), path = [ [...next.keys() ].find(w => !ends.has(w)) ];
    while (next.has(path[path.length - 1]))
        path.push(next.get(path[path.length - 1]));
    if (path.length !== next.size + 1)
        throw Error('the cut is not one line: ' + path.length + ' of ' + next.size);
    const spot = [], inner = new Map(path.slice(1, -1).map((w, i) => [w, i + 1]));
    M.P.forEach((p, i) => spot[W[i]] ??= p);
    // both rims are laid flat on the cut; the gap also keeps the game from welding them together again
    const rim = path.map((w, i) => {
        const p = spot[w], open = i && i < path.length - 1 ? GAP : 0;
        return [ 1, -1 ].map(d => open ? [ side * (seam(p[1]) + d * open), p[1], p[2] ].map(Math.fround) : p);
    });
    const copy = new Map(), total = M.F.length;
    for (let f = 0; f < total; f++)
        M.F[f] = M.F[f].map(i => {
            const k = inner.get(W[i]);
            if (k === undefined)
                return i;
            const key = i * 2 + arm[f];
            if (!copy.has(key)) {
                copy.set(key, M.P.length);
                M.P.push(rim[k][arm[f] ? 0 : 1]);
                M.T.push(M.T[i]);
            }
            return copy.get(key);
        });
    // the walls of the cut take their texture from the largest clean piece of leather, laid flat
    const leather = p => [0, 1].map(k => PATCH[k] + clamp((k ? 19.45 - p[1] : p[2] + .5) / 2.2, -.5, .5) * PATCH[2]);
    const uv = rim.map(r => leather(r[1])), walls = [];
    [0, 1].forEach(which => {
        const base = M.P.length;
        rim.forEach((r, i) => {
            M.wall.add(M.P.length);
            M.P.push(r[which]);
            M.T.push(uv[i]);
        });
        for (let i = 0, j = rim.length - 1; j - i > 1;) {
            const t = rim[i + 1][0][1] > rim[j - 1][0][1] ? [ i, i + 1, j ] : [ i, j - 1, j ];
            if (t[1] === i + 1)
                i++;
            else
                j--;
            M.F.push((which ? t : [ t[1], t[0], t[2] ]).map(k => k + base));
            walls.push(which ? 0 : 1);
        }
    });
    console.log('sleeve', side, 'triangles', arm.reduce((s, x) => s + x, 0), 'rim', path.length, 'from',
        spot[path[0]].map(x => x.toFixed(2)).join(' '), 'to',
        spot[path[path.length - 1]].map(x => x.toFixed(2)).join(' '));
    const label = new Uint8Array(M.P.length);
    M.F.forEach((t, f) => {
        if (f < total ? arm[f] : walls[f - total])
            t.forEach(i => label[i] = 1);
    });
    return label;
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

const LONGEST = 1.3;
// joints of the Meshy model -> joints of the original, in game units; x < 0 is the right side of the body
const LIMBS = {
    arms : [
        {
            side : 1,
            from : [ [ 2.9, 21.6, -.3 ], [ 3.97, 18.5, -.75 ], [ 5.4, 14.95, .35 ], [ 5.95, 13.7, 1.05 ] ],
            to : [ [ 2.8, 21.62, 0 ], [ 3.66, 18.45, -.6 ], [ 4.82, 15.1, .42 ], [ 5.27, 14.02, .85 ] ]
        },
        {
            side : -1,
            from : [ [ -2.9, 21.6, -.3 ], [ -3.97, 18.5, -.75 ], [ -5.4, 14.95, .35 ], [ -5.95, 13.7, 1.05 ] ],
            to : [ [ -2.95, 21.55, .1 ], [ -3.88, 18.6, -.5 ], [ -4.95, 15, .3 ], [ -5.56, 13.75, .58 ] ]
        }
    ],
    legs : [
        {
            side : 1,
            from : [ [ 1.5, 15.5, -.1 ], [ 2.2, 8.4, -.35 ], [ 2.65, 1.07, -.8 ] ],
            to : [ [ 1.5, 15.5, -.05 ], [ 1.88, 8.45, -.92 ], [ 2.05, 1.07, -1.25 ] ]
        },
        {
            side : -1,
            from : [ [ -1.5, 15.5, -.1 ], [ -2.2, 8.4, -.35 ], [ -2.65, 1.07, -.8 ] ],
            to : [ [ -1.5, 15.5, -.08 ], [ -1.85, 8.45, .85 ], [ -2.17, 1.07, -.08 ] ]
        }
    ]
};
// halves the long edges of the coat between hem and waist, on both sides of a texture seam alike, so that it can bend there
const refine = (P, T, arm, F, longest) => {
    const wide = (i, j) =>
        !arm[i] && !arm[j] && [ i, j ].every(k => P[k][1] > 11 && P[k][1] < 20) && len(sub(P[i], P[j])) > longest;
    for (let again = true; again;) {
        again = false;
        const half = new Map(), middle = (i, j) => {
            const key = Math.min(i, j) + ',' + Math.max(i, j);
            if (!half.has(key)) {
                half.set(key, P.length);
                P.push(P[i].map((x, k) => Math.fround((x + P[j][k]) / 2)));
                T.push(T[i].map((x, k) => (x + T[j][k]) / 2));
                arm.push(0);
            }
            return half.get(key);
        };
        F = F.flatMap(t => {
            const cut = [ 0, 1, 2 ].map(k => wide(t[k], t[(k + 1) % 3])), n = cut.filter(x => x).length;
            if (!n)
                return [ t ];
            again = true;
            if (n === 3) {
                const [x, y, z] = [ 0, 1, 2 ].map(k => middle(t[k], t[(k + 1) % 3]));
                return [ [ t[0], x, z ], [ x, t[1], y ], [ z, y, t[2] ], [ x, y, z ] ];
            }
            const s = n === 1 ? cut.indexOf(true) : (cut.indexOf(false) + 1) % 3,
                  [ a, b, c ] = [ 0, 1, 2 ].map(k => t[(s + k) % 3]), x = middle(a, b);
            if (n === 1)
                return [ [ a, x, c ], [ x, b, c ] ];
            const y = middle(b, c);
            return [ [ x, b, y ], [ a, x, y ], [ a, y, c ] ];
        });
    }
    return F;
};

// rigid turn of a limb segment with its length fitted along the axis
const segment = (f0, f1, t0, t1) => {
    const a = sub(f1, f0), b = sub(t1, t0), la = len(a), lb = len(b), u = times(a, 1 / la), v = times(b, 1 / lb),
          n = cross(u, v), c = dot(u, v);
    return p => {
        const d = sub(p, f0), s = dot(d, u), q = add(d, times(u, s * (lb / la - 1))), m = cross(n, q),
              k = dot(n, q) / (1 + c);
        return [ 0, 1, 2 ].map(i => t0[i] + q[i] * c + m[i] + n[i] * k);
    };
};
const shift = (f, t) => p => add(p, sub(t, f));
// position across a joint: negative before it, positive behind it
const across = (p, a, j, b) => {
    const u = sub(j, a), v = sub(b, j), n = add(times(u, 1 / len(u)), times(v, 1 / len(v)));
    return dot(sub(p, j), n) / len(n);
};

(async () => {
    await MeshoptSimplifier.ready;
    MeshoptSimplifier.useExperimentalFeatures = true;
    const heights = original.verts.map(v => v.p[1]), M = loadGlb(input, Math.min(...heights), Math.max(...heights));
    M.wall = new Set();
    let arms = cutSleeve(M, 1);
    const second = cutSleeve(M, -1), armOf = i => second[i] ? -1 : arms[i] ? 1 : 0;
    const R = thin(M);
    const id = new Map(), P = [], T = [], arm = [], N = [];
    for (let i = 0; i < R.length; i += 3)
        N.push([ R[i], R[i + 1], R[i + 2] ]);
    const coarse = clean(M, N).map(t => t.map(({i, uv}) => {
        const key = i + ',' + uv.join();
        if (!id.has(key)) {
            id.set(key, P.length);
            P.push(M.P[i]);
            T.push(uv);
            arm.push(armOf(i));
        }
        return id.get(key);
    }));
    const F = refine(P, T, arm, coarse, LONGEST), W = weld(P), near = neighbours(F, W),
          mid = F.map(t => times(t.reduce((s, i) => add(s, P[i]), [ 0, 0, 0 ]), 1 / 3));

    const top = mid.reduce((m, c, f) => c[1] > mid[m][1] ? f : m, 0), skull = flood(near, top, f => mid[f][1] > 23.95),
          inHead = new Uint8Array(P.length);
    F.forEach((t, f) => {
        if (skull[f])
            t.forEach(i => inHead[i] = 1);
    });
    const head = spread(P, F, W,
        (p, i) => inHead[i] && p[1] > 24 || p[1] > 23.45 && p[2] > 1 && Math.abs(p[0]) < .9 ? 1
                  : p[1] < 22.4 || !inHead[i] && p[1] > 24.15                               ? 0
                                                                                            : null);
    const sleeve =
        LIMBS.arms.map(({side}) => spread(P, F, W,
                           (p, i) => arm[i] === side && p[1] < 19.7                                         ? 1
                                     : arm[i] !== side && (p[1] < 19.2 || p[0] * side < 1.5 || p[1] > 23.4) ? 0
                                                                                                            : null));
    const thigh = LIMBS.legs.map(({side}) => spread(P, F, W,
                                     (p, i) => arm[i]        ? 0
                                               : p[1] < 11.2 ? (p[0] * side > 0 ? 1 : 0)
                                               : p[1] > 17.4 ? 0
                                                             : null));

    const moves = {
        arms : LIMBS.arms.map(({from : f, to : t}) => [segment(f[0], f[1], t[0], t[1]), segment(f[1], f[2], t[1], t[2]),
                                  segment(f[2], f[3], t[2], t[3])]),
        legs : LIMBS.legs.map(({from : f,
            to : t}) => [segment(f[0], f[1], t[0], t[1]), segment(f[1], f[2], t[1], t[2]), shift(f[2], t[2])])
    };
    const verts = P.map((p, i) => {
        const w = [], q = [ 0, 0, 0 ];
        let left = 1;
        const give = (bones, share, move) => {
            left -= share;
            const m = move ? move(p) : p;
            for (let k = 0; k < 3; k++)
                q[k] += m[k] * share;
            bones.forEach(([ b, x ]) => w.push([ b, x * share ]));
        };
        LIMBS.arms.forEach(({side, from : f}, n) => {
            const s = sleeve[n][i];
            if (s < 1e-3)
                return;
            const elbow = ramp((across(p, f[0], f[1], f[2]) + 1.1) / 2.2),
                  wrist = ramp((across(p, f[1], f[2], f[3]) + .45) / .9), B = side > 0 ? [ 14, 15 ] : [ 19, 20 ];
            // the left hand turns at the wrist, the right one only at the knuckles
            const palm = side > 0 ? [ [ 16, 1 ] ] : (k => [[ 21, 1 - k ], [ 22, k ]])(ramp((14.05 - p[1]) / .7));
            give([ [ B[0], 1 ] ], s * (1 - elbow), moves.arms[n][0]);
            give([ [ B[1], 1 ] ], s * elbow * (1 - wrist), moves.arms[n][1]);
            give(palm, s * elbow * wrist, moves.arms[n][2]);
        });
        LIMBS.legs.forEach(({side, from : f}, n) => {
            const s = thigh[n][i];
            if (s < 1e-3)
                return;
            // the coat reaches below the hip only, so the knee bends nothing but the trousers
            const knee = ramp((across(p, f[0], f[1], f[2]) + 1.3) / 2.6),
                  ankle = ramp((across(p, f[1], f[2], add(f[2], [ 0, -.6, .8 ])) + .5) / 1),
                  B = side > 0 ? [ 5, 6, 7 ] : [ 1, 2, 3 ];
            give([ [ B[0], 1 ] ], s * (1 - knee), moves.legs[n][0]);
            give([ [ B[1], 1 ] ], s * knee * (1 - ankle), moves.legs[n][1]);
            give([ [ B[2], 1 ] ], s * knee * ankle, moves.legs[n][2]);
        });
        if (left > 1e-4) {
            const waist = ramp((p[1] - 14.6) / 4.4), chest = ramp((p[1] - 18) / 3.2), h = head[i];
            const breath = p[2] > .8 ? .9 * Math.exp(-((p[0] / 1.7) ** 2) - ((p[1] - 19.9) / 1.3) ** 2) *
                                           ramp((p[2] - .8) / .8)
                                     : 0,
                  t = 1 - breath;
            give(
                [
                    [ 10, h ], [ 23, (1 - h) * breath ], [ 9, (1 - h) * t * chest ],
                    [ 8, (1 - h) * t * (1 - chest) * waist ], [ 24, (1 - h) * t * (1 - chest) * (1 - waist) ]
                ],
                left);
        }
        const sum = new Map();
        w.forEach(([ b, x ]) => sum.set(b, (sum.get(b) || 0) + x));
        const l = [...sum ].sort((a, b) => b[1] - a[1]).slice(0, 5), total = l.reduce((s, x) => s + x[1], 0),
              r = l.map(([ b, x ]) => [b, Math.round(x / total * 100)]).filter(x => x[1] > 0);
        r[0][1] += 100 - r.reduce((s, x) => s + x[1], 0);
        return {p : q, uv : T[i], w : r};
    });
    const wrong =
        Math.sign(volume(verts.map(v => v.p), F)) !== Math.sign(volume(original.verts.map(v => v.p), original.faces));
    original.verts = verts;
    original.faces = wrong ? F.map(t => [t[0], t[2], t[1]]) : F;
    const raw = writeObject(original), used = {};
    for (let e = 0; e < 4; e++)
        chunks[at + e] = {type : chunks[at + e].type, raw : raw[chunks[at + e].type]};
    fs.writeFileSync(output, Buffer.concat(chunks.map(x => x.raw)));
    verts.forEach(v => v.w.forEach(([ b, x ]) => used[b] = (used[b] || 0) + x / 100));
    console.log('triangles', F.length, 'vertices', verts.length, 'bad sums',
        verts.filter(v => v.w.reduce((s, x) => s + x[1], 0) !== 100).length, 'legs mixed below the slits',
        verts.filter((v, i) => P[i][1] < 11 && v.w.some(x => x[0] < 4) && v.w.some(x => x[0] > 4 && x[0] < 8)).length);
    console.log('bones', Object.entries(used).map(([ b, x ]) => b + ':' + x.toFixed(0)).join(' '));
})();
