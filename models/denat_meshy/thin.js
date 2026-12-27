// node thin.js posed.mb out.mb TRIANGLES (writes also out.mb.seen, one byte per triangle) : game mesh as one closed skin without texture coordinates; the head, the hands and the boots keep more triangles, surfaces that cannot be seen from above the ground keep few
const {MeshoptSimplifier : MS} = require('../../tools/node_modules/meshoptimizer');
const {loadMb, saveMb, compact, edges, normals, sub, add, times, cross, dot, unit} = require('./mesh.js');
const [input, output, count] = process.argv.slice(2), m = loadMb(input);
const {P, T, I : F} = m, n = P.length / 3;

// in how many views from above the ground a triangle covers at least one pixel
const seen = (P, F) => {
    const S = 700, zoom = S / 46, hits = new Uint16Array(F.length / 3), id = new Int32Array(S * S),
          z = new Float32Array(S * S);
    for (const pitch of [.06, .4, .8, 1.25])
        for (let k = 0; k < 12; k++) {
            const y = k * Math.PI / 6 + pitch,
                  D = [ Math.sin(y) * Math.cos(pitch), Math.sin(pitch), Math.cos(y) * Math.cos(pitch) ],
                  X = [ Math.cos(y), 0, -Math.sin(y) ], U = cross(D, X), Q = new Float32Array(P.length);
            for (let i = 0; i < P.length; i += 3) {
                const p = P.subarray(i, i + 3);
                Q[i] = S / 2 + dot(p, X) * zoom;
                Q[i + 1] = S / 2 - dot(p, U) * zoom;
                Q[i + 2] = dot(p, D);
            }
            id.fill(-1);
            z.fill(-1e9);
            for (let i = 0; i < F.length; i += 3) {
                const a = F[i] * 3, b = F[i + 1] * 3, c = F[i + 2] * 3;
                const x0 = Math.min(Q[a], Q[b], Q[c]), x1 = Math.max(Q[a], Q[b], Q[c]),
                      y0 = Math.min(Q[a + 1], Q[b + 1], Q[c + 1]), y1 = Math.max(Q[a + 1], Q[b + 1], Q[c + 1]);
                const A = (Q[b + 1] - Q[c + 1]) * (Q[a] - Q[c]) + (Q[c] - Q[b]) * (Q[a + 1] - Q[c + 1]);
                if (A >= 0)
                    continue;
                for (let v = Math.max(0, Math.floor(y0)); v <= Math.min(S - 1, y1 + .5); v++)
                    for (let u = Math.max(0, Math.floor(x0)); u <= Math.min(S - 1, x1 + .5); u++) {
                        const p = ((Q[b + 1] - Q[c + 1]) * (u - Q[c]) + (Q[c] - Q[b]) * (v - Q[c + 1])) / A,
                              q = ((Q[c + 1] - Q[a + 1]) * (u - Q[c]) + (Q[a] - Q[c]) * (v - Q[c + 1])) / A;
                        if (p < -.3 || q < -.3 || p + q > 1.3)
                            continue;
                        const d = p * Q[a + 2] + q * Q[b + 2] + (1 - p - q) * Q[c + 2], k = v * S + u;
                        if (d > z[k]) {
                            z[k] = d;
                            id[k] = i / 3;
                        }
                    }
            }
            const now = new Set(id);
            now.delete(-1);
            now.forEach(t => hits[t]++);
        }
    return hits;
};
// where the simplifier made two sheets share an edge or a point, every sheet gets its own points, moved apart a little so that the game does not join them again
const split = ({P, T, I}) => {
    const around = new Map(), third = (t, a, b) => [0, 1, 2].map(e => I[t * 3 + e]).find(v => v !== a && v !== b);
    for (let i = 0; i < I.length; i++) {
        const t = Math.floor(i / 3), a = I[i], b = I[t * 3 + (i + 1) % 3], k = Math.min(a, b) + '_' + Math.max(a, b);
        (around.get(k) || around.set(k, []).get(k)).push({t, up : a < b});
    }
    const joined = Array.from({length : I.length / 3}, () => []), at = i => P.subarray(i * 3, i * 3 + 3);
    const join = (t, g, a, b) => {
        joined[t].push([ g, a, b ]);
        joined[g].push([ t, a, b ]);
    };
    for (const [k, l] of around) {
        const [a, b] = k.split('_').map(Number);
        if (l.length === 2) {
            join(l[0].t, l[1].t, a, b);
            continue;
        }
        const u = unit(sub(at(b), at(a))), x = unit(cross(u, Math.abs(u[0]) < .8 ? [ 1, 0, 0 ] : [ 0, 1, 0 ])),
              y = cross(u, x);
        for (const o of l) {
            const d = sub(at(third(o.t, a, b)), at(a));
            o.angle = Math.atan2(dot(d, y), dot(d, x));
        }
        const turn = v => (v + 4 * Math.PI) % (2 * Math.PI);
        // the inside of the body lies on the falling side of a triangle that runs a -> b
        for (const o of l.filter(o => o.up)) {
            const g = l.filter(q => !q.up).sort((p, q) => turn(o.angle - p.angle) - turn(o.angle - q.angle))[0];
            join(o.t, g.t, a, b);
            l.splice(l.indexOf(g), 1);
        }
    }
    const fans = new Map(), done = new Uint8Array(I.length), points = [...P ], places = [...T ], R = I.slice();
    let copies = 0;
    for (let i = 0; i < I.length; i++) {
        if (done[i])
            continue;
        const v = I[i], fan = [], stack = [ Math.floor(i / 3) ];
        while (stack.length) {
            const t = stack.pop(), e = [ 0, 1, 2 ].find(e => I[t * 3 + e] === v);
            if (done[t * 3 + e])
                continue;
            done[t * 3 + e] = 1;
            fan.push(t * 3 + e);
            joined[t].forEach(([ g, a, b ]) => (a === v || b === v) && stack.push(g));
        }
        (fans.get(v) || fans.set(v, []).get(v)).push(fan);
    }
    for (const [v, l] of fans) {
        if (l.length < 2)
            continue;
        const p = [...at(v) ];
        l.forEach((fan, k) => {
            const mid = [ 0, 0, 0 ];
            for (const c of fan)
                for (let e = 0; e < 3; e++)
                    for (let q = 0; q < 3; q++)
                        mid[q] += P[I[c - c % 3 + e] * 3 + q] / fan.length / 3;
            const q = add(p, times(unit(sub(mid, p)), .02)), id = k ? points.length / 3 : v;
            q[1] = Math.max(q[1], .01);
            for (let e = 0; e < 3; e++)
                points[id * 3 + e] = q[e];
            if (k) {
                places.push(T[v * 2], T[v * 2 + 1]);
                copies++;
            }
            fan.forEach(c => R[c] = id);
        });
    }
    return {P : Float32Array.from(points), T : Float32Array.from(places), I : R, copies};
};
// a triangle and its own back side are all that is left of the thinnest strands of hair
const dropFlat = ({P, T, I}) => {
    const name = t => [...t].sort((a, b) => a - b).join(), seen = new Map(), R = [];
    for (let i = 0; i < I.length; i += 3) {
        const k = name(I.subarray(i, i + 3));
        seen.set(k, (seen.get(k) || 0) + 1);
    }
    for (let i = 0; i < I.length; i += 3)
        if (seen.get(name(I.subarray(i, i + 3))) === 1)
            R.push(I[i], I[i + 1], I[i + 2]);
    return compact({P, T, I : Uint32Array.from(R)});
};
module.exports = {seen};

if (require.main === module)
    (async () => {
        await MS.ready;
        MS.useExperimentalFeatures = true;
        console.log('gesta siatka', F.length / 3, 'punkty', n, 'krawedzie bez pary', edges(F).open);
        const hits = seen(P, F), near = Array.from({length : n}, () => new Set());
        let show = new Uint8Array(n);
        for (let i = 0; i < F.length; i += 3)
            for (let e = 0; e < 3; e++) {
                near[F[i + e]].add(F[i + (e + 1) % 3]).add(F[i + (e + 2) % 3]);
                show[F[i + e]] |= hits[i / 3] > 0;
            }
        // single hits inside a hidden area do not count, and its border stays away from what can be seen
        for (const share of [.45, .45, .01, .01, .01])
            show = show.map((_, i) => {
                let s = 0;
                for (const j of near[i])
                    s += show[j];
                return s / near[i].size >= share ? 1 : 0;
            });
        const lock = show;
        const N = normals(P, F), BEND = [ .3, .3, .3 ];
        const [open] = MS.simplifyWithAttributes(F, P, 3, N, 3, BEND, lock, 3, .02, []);
        console.log('ukryte punkty', n - lock.reduce((s, v) => s + v, 0), 'po ich uproszczeniu', open.length / 3);
        // enlarged parts count more in the error of the simplifier
        const PARTS = [
            [ [ -1, 4, -17.4 ], 3, 1.6 ], [ [ .8, 1.2, -14.6 ], 1.3, -.7 ], [ [ -14.2, 1.2, -2.3 ], 2.6, 1.4 ],
            [ [ 15.8, 1.2, -7.8 ], 2.6, 1.4 ], [ [ -4, 2, 17.3 ], 4.2, .2 ], [ [ 2.2, 2.8, 16.8 ], 4.2, .2 ]
        ];
        const big = P.slice();
        for (let i = 0; i < big.length; i += 3)
            for (const [c, r, k] of PARTS) {
                const d = [ 0, 1, 2 ].map(e => P[i + e] - c[e]), l = Math.hypot(...d), g = k * (l < r ? 1 : r / l);
                for (let e = 0; e < 3; e++)
                    big[i + e] += d[e] * g;
            }
        const [R, error] = MS.simplifyWithAttributes(open, big, 3, N, 3, BEND, null, count * 3, 1, []);
        const r = split(dropFlat({P, T, I : R}));
        console.log('po uproszczeniu', r.I.length / 3, 'punkty', r.P.length / 3, 'blad', error.toFixed(5),
            'rozdzielone punkty', r.copies, 'krawedzie bez pary', edges(r.I).open);
        const inZone = f => {
            let c = 0;
            for (let i = 0; i < r.I.length; i += 3)
                c += f(r.P.subarray(r.I[i] * 3, r.I[i] * 3 + 3));
            return c;
        };
        console.log('glowa', inZone(p => p[2] < -14.6), 'dlonie', inZone(p => p[0] < -12.6), inZone(p => p[0] > 13.8),
            'buty', inZone(p => p[2] > 14.3 && p[0] < -.6), inZone(p => p[2] > 14.3 && p[0] > -.6));
        saveMb(output, r);
        require('fs').writeFileSync(output + '.seen', Uint8Array.from(seen(r.P, r.I), v => v > 0 ? 1 : 0));
    })();
