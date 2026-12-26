// node assemble.js in.glb in.png out.msh [TRIANGLES] : cuts the sleeves off the waistcoat and the legs off the skirt, thins the Meshy model, computes bone weights and moves it onto the joints of the original
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      {MeshoptSimplifier} = require('../../tools/node_modules/meshoptimizer');
const {loadGlb, readPng, dot, sub, add, times, cross, len, clamp, ramp} = require('./common.js');
const {clean, weld, neighbours, flood, spread, segment, across} = require('./mesh.js'), drape = require('./drape.js');
const [input, picture, output, count = '15000'] = process.argv.slice(2);
const chunks = readChunks(fs.readFileSync('../orig_all/girl.msh')), at = chunks.findIndex(x => x.type === 4),
      original = parseObject(chunks[at].raw, chunks[at + 1].raw, chunks[at + 2].raw, chunks[at + 3].raw);
const centre = (P, t) => times(t.reduce((s, i) => add(s, P[i]), [ 0, 0, 0 ]), 1 / t.length);
const volume = (P, F) => F.reduce((s, t) => s + dot(P[t[0]], cross(P[t[1]], P[t[2]])), 0);

// clean spots of the texture for the walls of the cuts: centre and size
const PATCH = {
    green : [ .569, .911, .05 ],
    white : [ .704, .787, .03 ],
    skin : [ .476, .9265, .025 ],
    skirt : [ .4917, .735, .05 ]
};
const spot = (name, a, b) => {
    const [u, v, size] = PATCH[name];
    return [ u + clamp(a / 6, -.5, .5) * size, v + clamp(b / 6, -.5, .5) * size ];
};

// material of every triangle, from its colour
const materials = (M, png) => M.F.map(t => {
    const c = [ 0, 0, 0 ];
    for (const [a, b, d] of [[ 4, 1, 1 ], [ 1, 4, 1 ], [ 1, 1, 4 ], [ 2, 2, 2 ]]) {
        const [u, v] = [ 0, 1 ].map(k => (M.T[t[0]][k] * a + M.T[t[1]][k] * b + M.T[t[2]][k] * d) / 6),
                  e = (Math.floor(v * png.h) * png.w + Math.floor(u * png.w)) * 3;
        for (let k = 0; k < 3; k++)
            c[k] += png.rgb[e + k];
    }
    const [r, g, b] = c;
    return b > r * .84 && r < 560 ? 'skirt' : g > r * .955 && b < r * .72 ? 'green' : r > 480 ? 'light' : 'dark';
});

const GAP = .03;
// parts the triangles marked in "part" from the rest along their common edge; edges for which "open" is false stay joined, every opening is closed on both sides
const separate = (M, part, open, colours, push) => {
    const W = weld(M.P), near = neighbours(M.F, W), next = new Map(), closed = new Set(), place = [];
    M.P.forEach((p, i) => place[W[i]] ??= p);
    let edges = 0;
    M.F.forEach((t, f) => {
        if (!part[f])
            return;
        const other = near[f].filter(g => !part[g]);
        if (other.length)
            for (let k = 0; k < 3; k++) {
                const a = W[t[k]], b = W[t[(k + 1) % 3]];
                if (!other.some(g => {
                        const w = M.F[g].map(i => W[i]);
                        return w.includes(a) && w.includes(b);
                    }))
                    continue;
                if (open(times(add(place[a], place[b]), .5))) {
                    if (!next.has(a))
                        next.set(a, []);
                    next.get(a).push(b);
                    edges++;
                } else {
                    closed.add(a);
                    closed.add(b);
                }
            }
    });
    const chains = [], total = M.F.length, copy = new Map(), label = [];
    const incoming = new Map();
    next.forEach(l => l.forEach(b => incoming.set(b, (incoming.get(b) || 0) + 1)));
    const starts = [...next.keys() ].filter(a => next.get(a).length > (incoming.get(a) || 0));
    const walk = a => {
        const chain = [ a ];
        while (next.get(a)?.length) {
            a = next.get(a).pop();
            chain.push(a);
        }
        chains.push(chain);
    };
    starts.forEach(walk);
    for (const a of next.keys())
        while (next.get(a).length)
            walk(a);
    const loose = new Set(chains.flat().filter(w => !closed.has(w)));
    const moved = (w, side) => loose.has(w) ? push(place[w], side).map(Math.fround) : place[w];
    for (let f = 0; f < total; f++)
        M.F[f] = M.F[f].map(i => {
            if (!loose.has(W[i])) {
                if (part[f])
                    label[i] = 1;
                return i;
            }
            const key = i * 2 + part[f];
            if (!copy.has(key)) {
                copy.set(key, M.P.length);
                label[M.P.length] = part[f];
                M.P.push(moved(W[i], part[f]));
                M.T.push(M.T[i]);
            }
            return copy.get(key);
        });
    return {
        chains : chains.map(c => c.map(w => ({side : [ moved(w, 0), moved(w, 1) ]}))),
        label,
        fan(chain, side) {
            const p = chain.map(c => c.side[side]),
                  ring = chain[0] === chain[chain.length - 1] || len(sub(p[0], p[p.length - 1])) < 1e-9 ? p.slice(0, -1)
                                                                                                        : p;
            if (ring.length < 3)
                return;
            const mid = push(times(ring.reduce(add, [ 0, 0, 0 ]), 1 / ring.length), side), base = M.P.length;
            for (const q of [...ring, mid]) {
                const d = sub(q, mid);
                M.wall.add(M.P.length);
                label[M.P.length] = side;
                M.P.push(q.map(Math.fround));
                M.T.push(spot(colours[side], d[0] + d[2], d[1]));
            }
            ring.forEach((_, i) => {
                const j = (i + 1) % ring.length, t = [ base + j, base + i, base + ring.length ];
                M.F.push(side ? t : [ t[1], t[0], t[2] ]);
            });
        },
        edges
    };
};
module.exports = {separate};

const PIT = 16.75;
const cutSleeve = (M, png, side) => {
    const kind = materials(M, png), W = weld(M.P), near = neighbours(M.F, W), mid = M.F.map(t => centre(M.P, t));
    let hand = 0, back = 0;
    mid.forEach((c, f) => {
        if (c[1] < 12 && c[0] * side > mid[hand][0] * side)
            hand = f;
        if (c[1] > 14 && c[1] < 15 && c[2] < mid[back][2])
            back = f;
    });
    let arm = flood(near, hand, f => kind[f] !== 'green' && mid[f][1] < 19.4 && mid[f][0] * side > 2.7);
    for (let k = 0; k < 12; k++)
        arm = arm.map((x, f) => near[f].filter(g => arm[g] !== x).length > 1 ? 1 - x : x);
    arm = flood(near, hand, f => arm[f]);
    const rest = flood(near, back, f => !arm[f]);
    arm = arm.map((_, f) => rest[f] ? 0 : 1);
    const cut =
        separate(M, arm, p => p[1] < PIT, [ 'green', 'white' ], (p, s) => [p[0] + side * (s ? GAP : -GAP), p[1], p[2]]);
    cut.chains.forEach(c => [0, 1].forEach(s => cut.fan(c, s)));
    console.log('sleeve', side, 'triangles', arm.reduce((s, x) => s + x, 0), 'openings',
        cut.chains.map(c => c.length).sort((a, b) => b - a).slice(0, 8).join(' '));
    return cut.label;
};

// joints of the Meshy model -> joints of the original, in game units; x < 0 is the right side of the body, whose leg is in front
const LIMBS = {
    arms : [
        {
            side : 1,
            bones : [ 28, 29, 30 ],
            from : [ [ 3.6, 16.5, -.05 ], [ 4.72, 12.1, -.45 ], [ 5.17, 9, .28 ], [ 4.95, 6.25, .55 ] ],
            to : [ [ -13.17, 16.42, -8.8 ], [ -11, 10.92, -8.22 ], [ -11.85, 7.35, -6.95 ], [ -12.5, 4.95, -6.45 ] ]
        },
        {
            side : -1,
            bones : [ 24, 25, 26 ],
            from : [ [ -3.6, 16.5, -.05 ], [ -4.72, 12.1, -.45 ], [ -5.17, 9, .28 ], [ -4.95, 6.25, .55 ] ],
            to : [ [ -20.46, 16.6, -9.89 ], [ -22.1, 11.22, -11.45 ], [ -21.95, 7.3, -11.3 ], [ -21.8, 4.85, -11.2 ] ]
        }
    ],
    legs : [
        {
            side : 1,
            bones : [ 0, 1, 2 ],
            cut : -.3,
            from : [ [ 1.24, .2, -3.37 ], [ .78, -4.97, -7.6 ] ],
            to : [ [ -15.16, 6.87, -9.51 ], [ -15.82, -.91, -10.59 ], [ -16.06, -5.02, -15.89 ] ]
        },
        {
            side : -1,
            bones : [ 3, 4, 5 ],
            cut : -.75,
            from : [ [ -1.1, -.29, 2.82 ], [ -.55, -6.74, 4.75 ] ],
            to : [ [ -17.91, 6.99, -9.93 ], [ -17.82, .12, -5.93 ], [ -17.64, -6.62, -5.67 ] ]
        }
    ]
};
LIMBS.legs.forEach(l => {
    const up = sub(l.from[0], l.from[1]);
    l.from.unshift(add(l.from[0], times(up, len(sub(l.to[1], l.to[0])) / len(up))));
});
// the shoes from Meshy are longer than in the original
const FOOT = .82;

// closed line around the triangles f >= 0 for which "keep" is true, below the ones that are not
const border = (M, keep) => {
    const W = weld(M.P), next = new Map(), edge = new Set(), place = [];
    M.P.forEach((p, i) => place[W[i]] ??= i);
    const kept = M.F.filter((_, f) => keep[f]);
    kept.forEach(t => [0, 1, 2].forEach(k => edge.add(W[t[k]] + ',' + W[t[(k + 1) % 3]])));
    kept.forEach(t => [0, 1, 2].forEach(k => {
        const a = W[t[k]], b = W[t[(k + 1) % 3]];
        if (!edge.has(b + ',' + a))
            next.set(a, b);
    }));
    const loops = [];
    while (next.size) {
        const loop = [];
        for (let a = next.keys().next().value; next.has(a);) {
            loop.push(a);
            const b = next.get(a);
            next.delete(a);
            a = b;
        }
        loops.push(loop.map(w => place[w]));
    }
    return loops.sort((a, b) => b.length - a.length)[0];
};

// the bare legs are cut below the hem, where they are free, and go on as tubes hidden inside the skirt
const cutLeg = (M, png, {side, from, cut : level}) => {
    const kind = materials(M, png), W = weld(M.P), near = neighbours(M.F, W), mid = M.F.map(t => centre(M.P, t));
    const mine = p => side > 0 ? p[2] < -1 : p[2] > -.2;
    let foot = -1, waist = 0;
    mid.forEach((c, f) => {
        if (mine(c) && c[1] < 0 && (foot < 0 || c[1] < mid[foot][1]))
            foot = f;
        if (Math.abs(c[1] - 8) < Math.abs(mid[waist][1] - 8))
            waist = f;
    });
    let leg = flood(near, foot, f => mid[f][1] < -1.2 || kind[f] !== 'skirt' && mid[f][1] < 1.6 && mine(mid[f]));
    for (let k = 0; k < 12; k++)
        leg = leg.map((x, f) => near[f].filter(g => leg[g] !== x).length > 1 ? 1 - x : x);
    leg = flood(near, foot, f => leg[f]);
    // the other leg may be cut off already
    const rest = flood(near, waist, f => !leg[f]), body = flood(near, waist, () => true);
    leg = leg.map((_, f) => body[f] && !rest[f] ? 1 : 0);
    const axis = times(sub(from[0], from[1]), 1 / len(sub(from[0], from[1])));
    const cut = separate(M, leg, () => true, [ 'skirt', 'skin' ], p => p);
    cut.chains.forEach(c => cut.fan(c, 0));
    const keep = M.F.map((t, f) => f < leg.length && leg[f] && mid[f][1] < level), loop = border(M, keep);
    const extra = M.F.map((t, f) => f < leg.length && leg[f] && !keep[f]);
    M.F = M.F.filter((_, f) => !extra[f]);
    const rim = loop.map(i => M.P[i]), high = rim.map(p => dot(sub(p, from[1]), axis)), base = M.P.length,
          rings = [ .3, .8, 1.4, 2.2, 3.4, 5 ].map(h => h + Math.max(...high)),
          middle = h => add(from[1], times(axis, h));
    rim.forEach((p, i) => {
        const out = sub(p, middle(high[i])), turn = Math.atan2(out[0], out[2]);
        [high[i], ...rings].forEach((h, k) => {
            M.wall.add(M.P.length);
            cut.label[M.P.length] = 1;
            M.P.push((k ? add(middle(h), out) : p).map(Math.fround));
            M.T.push(spot('skin', turn, h));
        });
    });
    const n = rings.length + 1, top = M.P.length;
    M.wall.add(top);
    cut.label[top] = 1;
    M.P.push(middle(rings[rings.length - 1] + .5).map(Math.fround));
    M.T.push(spot('skin', 0, rings[rings.length - 1]));
    rim.forEach((_, i) => {
        const j = (i + 1) % rim.length, a = base + i * n, b = base + j * n;
        for (let k = 0; k + 1 < n; k++)
            M.F.push([ b + k, a + k, a + k + 1 ], [ b + k, a + k + 1, b + k + 1 ]);
        M.F.push([ b + n - 1, a + n - 1, top ]);
    });
    console.log('leg', side, 'triangles', leg.reduce((s, x) => s + x, 0), 'openings',
        cut.chains.map(c => c.length).slice(0, 8).join(' '), 'rim', rim.length, 'from',
        Math.min(...rim.map(p => p[1])).toFixed(2), 'to', Math.max(...rim.map(p => p[1])).toFixed(2));
    return cut.label;
};

// rigid place of the trunk and of the head in the original, which stands away from the origin and is slightly turned
const place = (yaw, x, z) => {
    const c = Math.cos(yaw / 57.29578), s = Math.sin(yaw / 57.29578);
    return p => [x + p[0] * c - p[2] * s, p[1], z + p[0] * s + p[2] * c];
};
const BODY = place(8, -16.65, -9.4), HEAD = place(3.5, -16.55, -8.2);

// the hem follows eleven bones, each at one point of the hem of the original
const HEM = [];
original.verts.forEach(v => {
    const [b, w] = v.w[0];
    if (b > 5 && b < 17 && w > 99 && !HEM.some(h => h.bone === b))
        HEM.push({bone : b, turn : Math.atan2(v.p[0] + 16.7, v.p[2] + 9.4)});
});
HEM.sort((a, b) => a.turn - b.turn);
const hemBones = p => {
    const turn = Math.atan2(p[0] + 16.7, p[2] + 9.4), full = 2 * Math.PI, n = HEM.length;
    let i = HEM.findIndex(h => h.turn > turn);
    if (i < 0)
        i = 0;
    const a = HEM[(i + n - 1) % n], b = HEM[i], gap = (b.turn - a.turn + full) % full,
          f = ((turn - a.turn + full) % full) / gap;
    return [ [ a.bone, 1 - f ], [ b.bone, f ] ];
};

const fine = p => p[1] > 21.2 && p[2] > 1.2 && Math.abs(p[0]) < 2 ||
                  p[1] > 19.9 && p[1] < 21.3 && p[2] > .3 && Math.abs(p[0]) < 1.8 ||
                  p[1] < 9.2 && Math.abs(p[0]) > 4.05 && p[1] > 6;
const thin = M => {
    const P = Float32Array.from(M.P.flat()), T = Float32Array.from(M.T.flat()),
          lock = Uint8Array.from(M.P, p => fine(p) ? 1 : 0);
    const run = (I, n, l) => MeshoptSimplifier.simplifyWithAttributes(I, P, 3, T, 2, [ .6, .6 ], l, n * 3, .2)[0];
    return run(run(Uint32Array.from(M.F.flat()), +count * 2, null), +count, lock);
};

(async () => {
    await MeshoptSimplifier.ready;
    MeshoptSimplifier.useExperimentalFeatures = true;
    const heights = original.verts.map(v => v.p[1]), M = loadGlb(input, Math.min(...heights), Math.max(...heights)),
          png = readPng(picture);
    M.wall = new Set();
    const labels = [
        ...LIMBS.arms.map(l => [cutSleeve(M, png, l.side), l.side * 2]),
        ...LIMBS.legs.map(l => [cutLeg(M, png, l), l.side])
    ];
    // 0 trunk, head and skirt, +-2 arms, +-1 legs
    const partOf = i => labels.reduce((r, [ l, name ]) => l[i] ? name : r, 0);
    const R = thin(M), id = new Map(), P = [], T = [], part = [], N = [];
    for (let i = 0; i < R.length; i += 3)
        N.push([ R[i], R[i + 1], R[i + 2] ]);
    const F = clean(M, N).map(t => t.map(({i, uv}) => {
        const key = i + ',' + uv.join();
        if (!id.has(key)) {
            id.set(key, P.length);
            P.push(M.P[i]);
            T.push(uv);
            part.push(partOf(i));
        }
        return id.get(key);
    }));
    const W = weld(P), near = neighbours(F, W), mid = F.map(t => centre(P, t));

    const tail = [ 1, -1 ].map(side => {
        const far = mid.reduce((m, c, f) => c[1] > 23 && c[0] * side > mid[m][0] * side ? f : m, 0),
              hit = flood(near, far, f => mid[f][1] > 20.1 && mid[f][0] * side > 2.55), on = new Uint8Array(P.length);
        F.forEach((t, f) => {
            if (hit[f])
                t.forEach(i => on[i] = 1);
        });
        // loose strands are separate shells
        P.forEach((p, i) => {
            if (p[1] > 20.1 && p[0] * side > 3.15 && !part[i])
                on[i] = 1;
        });
        return on;
    });
    const head = spread(P, F, W,
        (p, i) => part[i] || p[1] < 20.35 && !tail[0][i] && !tail[1][i]                   ? 0
                  : p[1] > 21.6 || tail[0][i] || tail[1][i] || p[1] > 20.85 && p[2] > 1.3 ? 1
                                                                                          : null);
    const sleeve = LIMBS.arms.map(({side}) => spread(P, F, W,
                                      (p, i) => part[i] === side * 2 && p[1] < 16                          ? 1
                                                : part[i] !== side * 2 && (p[1] < 16 || p[0] * side < 2.4) ? 0
                                                                                                           : null));
    const moves = {
        arms : LIMBS.arms.map(({from : f, to : t}) => [segment(f[0], f[1], t[0], t[1]), segment(f[1], f[2], t[1], t[2]),
                                  segment(f[2], f[3], t[2], t[3])]),
        legs : LIMBS.legs.map(
            ({from : f, to : t}) => [segment(f[0], f[1], t[0], t[1]), segment(f[1], f[2], t[1], t[2]),
                p => [t[2][0] + p[0] - f[2][0], t[2][1] + p[1] - f[2][1], t[2][2] + (p[2] - f[2][2]) * FOOT]])
    };
    const verts = P.map((p, i) => {
        const w = [], q = [ 0, 0, 0 ];
        let left = 1;
        const give = (bones, share, move) => {
            if (share < 1e-5)
                return;
            left -= share;
            const m = move(p);
            for (let k = 0; k < 3; k++)
                q[k] += m[k] * share;
            bones.forEach(([ b, x ]) => w.push([ b, x * share ]));
        };
        LIMBS.legs.forEach(({side, bones, from : f}, n) => {
            if (part[i] !== side)
                return;
            const knee = ramp((across(p, f[0], f[1], f[2]) + 1) / 2),
                  ankle = ramp((across(p, f[1], f[2], add(f[2], [ 0, -.6, .8 ])) + .5) / 1);
            give([ [ bones[0], 1 ] ], 1 - knee, moves.legs[n][0]);
            give([ [ bones[1], 1 ] ], knee * (1 - ankle), moves.legs[n][1]);
            give([ [ bones[2], 1 ] ], knee * ankle, moves.legs[n][2]);
        });
        if (!part[i] || Math.abs(part[i]) > 1)
            LIMBS.arms.forEach(({bones, from : f}, n) => {
                const s = sleeve[n][i], elbow = ramp((across(p, f[0], f[1], f[2]) + 1) / 2),
                      wrist = ramp((across(p, f[1], f[2], f[3]) + .4) / .8);
                give([ [ bones[0], 1 ] ], s * (1 - elbow), moves.arms[n][0]);
                give([ [ bones[1], 1 ] ], s * elbow * (1 - wrist), moves.arms[n][1]);
                give([ [ bones[2], 1 ] ], s * elbow * wrist, moves.arms[n][2]);
            });
        if (left > 1e-4) {
            const h = head[i] * left;
            const n = tail[0][i] ? 0 : tail[1][i] ? 1 : -1, ax = Math.abs(p[0]);
            const t = n < 0 ? 0 : ramp((ax - 2.8) / .5), low = n < 0 ? 0 : ramp((24.5 - p[1]) / 1.6);
            give([ [ 18, 1 - t ], [ n ? 21 : 19, t * (1 - low) ], [ n ? 22 : 20, t * low ] ], h, HEAD);
            const chest = ramp((p[1] - 11.2) / 3.2), right = 1 - ramp((p[0] + .5) / 1),
                  d = clamp((8.9 - p[1]) / 9.1, 0, 1),
                  // the inside of the skirt near its axis hangs on the waist alone

                hem = clamp(d + .9 * d * d * (1 - d), 0, 1) * ramp(Math.hypot(p[0], p[2]) / 2.2), l = left;
            give(
                [
                    [ 23, chest * right ], [ 27, chest * (1 - right) ], [ 17, (1 - chest) * (1 - hem) ],
                    ...hemBones(BODY(p)).map(([ b, x ]) => [b, x * (1 - chest) * hem])
                ],
                l, BODY);
        }
        const sum = new Map();
        w.forEach(([ b, x ]) => sum.set(b, (sum.get(b) || 0) + x));
        const l = [...sum ].sort((a, b) => b[1] - a[1]).slice(0, 5), total = l.reduce((s, x) => s + x[1], 0),
              r = l.map(([ b, x ]) => [b, Math.round(x / total * 100)]).filter(x => x[1] > 0);
        r[0][1] += 100 - r.reduce((s, x) => s + x[1], 0);
        return {p : q, uv : T[i], w : r};
    });
    drape(verts, F, part, original);
    const wrong =
        Math.sign(volume(verts.map(v => v.p), F)) !== Math.sign(volume(original.verts.map(v => v.p), original.faces));
    original.verts = verts;
    original.faces = wrong ? F.map(t => [t[0], t[2], t[1]]) : F;
    const raw = writeObject(original), used = {};
    for (let e = 0; e < 4; e++)
        chunks[at + e] = {type : chunks[at + e].type, raw : raw[chunks[at + e].type]};
    fs.writeFileSync(output, Buffer.concat(chunks.map(x => x.raw)));
    verts.forEach(v => v.w.forEach(([ b, x ]) => used[b] = (used[b] || 0) + x / 100));
    const share = {};
    F.forEach(t => share[part[t[0]]] = (share[part[t[0]]] || 0) + 1);
    console.log('triangles', F.length, JSON.stringify(share), 'tails',
        F.filter(t => tail[0][t[0]] || tail[1][t[0]]).length, 'vertices', verts.length, 'bad sums',
        verts.filter(v => v.w.reduce((s, x) => s + x[1], 0) !== 100).length);
    console.log('bones', Object.entries(used).map(([ b, x ]) => b + ':' + x.toFixed(0)).join(' '));
})();
