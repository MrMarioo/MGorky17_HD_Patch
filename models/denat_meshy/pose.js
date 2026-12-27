// node pose.js base.mb texture.png out.mb : lets the body go limp on the ground y = 0 (limbs, head, coat flap and hair), in the units of the game
const {loadMb, saveMb, weld, sub, add, times, dot, cross, len, unit, clamp, ramp} = require('./mesh.js');
const {readPng, lum} = require('./image.js'), [ input, picture, output ] = process.argv.slice(2), m = loadMb(input);
const {P, T, I} = m, W = weld(P), n = P.length / 3, skin = readPng(picture);
const at = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], own = [];
for (let i = 0; i < n; i++)
    if (W[i] === i)
        own.push(i);
const near = Array.from({length : n}, () => null);
for (let i = 0; i < I.length; i += 3)
    for (let e = 0; e < 3; e++) {
        const a = W[I[i + e]], b = W[I[i + (e + 1) % 3]];
        (near[a] ||= new Set()).add(b);
        (near[b] ||= new Set()).add(a);
    }

// vertices reachable from the one closest to a point without leaving the allowed area
const flood = (start, allowed) => {
    let s = -1, best = 1e9;
    for (const i of own) {
        const d = len(sub(at(i), start));
        if (d < best && allowed(at(i), i)) {
            best = d;
            s = i;
        }
    }
    const seen = new Uint8Array(n), stack = [ s ];
    seen[s] = 1;
    while (stack.length)
        for (const j of near[stack.pop()])
            if (!seen[j] && allowed(at(j), j)) {
                seen[j] = 1;
                stack.push(j);
            }
    return seen;
};

// smooth field over the surface: fixed(p, i) gives a value or null where the field is free
const spread = fixed => {
    const v = new Float64Array(n).fill(.5), free = [];
    for (const i of own) {
        const x = fixed(at(i), i);
        if (x === null)
            free.push(i);
        else
            v[i] = x;
    }
    const link = free.map(i => [...near[i]].map(j => [j, 1 / Math.max(.02, len(sub(at(i), at(j))))]));
    const total = link.map(l => l.reduce((s, [, w ]) => s + w, 0));
    for (let round = 0; round < 3000; round++) {
        let change = 0;
        free.forEach((i, k) => {
            let s = 0;
            for (const [j, w] of link[k])
                s += v[j] * w;
            const x = v[i] + 1.85 * (s / total[k] - v[i]);
            change = Math.max(change, Math.abs(x - v[i]));
            v[i] = x;
        });
        if (change < 1e-5)
            break;
    }
    return v.map(x => clamp(x, 0, 1));
};

// rigid move of a limb segment from its joints a, b to the joints c, d, with its length fitted along the axis and a turn around it
const segment = ([ a, b ], [ c, d ], turn = 0) => {
    const la = len(sub(b, a)), lb = len(sub(d, c)), u = unit(sub(b, a)), v = unit(sub(d, c)), x = cross(u, v),
          co = dot(u, v), t = turn * Math.PI / 180;
    return p => {
        const q = sub(p, a), s = dot(q, u), r = add(q, times(u, s * (lb / la - 1)));
        const e = add(add(times(r, co), cross(x, r)), times(x, dot(x, r) / (1 + co)));
        const f =
            add(add(times(e, Math.cos(t)), times(cross(v, e), Math.sin(t))), times(v, dot(v, e) * (1 - Math.cos(t))));
        return add(c, f);
    };
};
// signed distance to the plane that halves the angle at a joint
const past = (p, a, j, b) => dot(sub(p, j), unit(add(unit(sub(j, a)), unit(sub(b, j)))));

const SINK = 1.35, TRUNK = p => [p[0], p[1] - SINK, p[2]];
const LIMBS = [
    {
        name : 'reka -x',
        from : [ [ -4.2, 4.2, -10.3 ], [ -8.25, 3.9, -8.1 ], [ -12.4, 5.6, -3.7 ], [ -15, 7, -1.5 ] ],
        to : [ [ -4.2, 2.85, -10.3 ], [ -8.3, 1.5, -8.05 ], [ -12.45, 1.2, -3.6 ], [ -15.3, .95, -1.35 ] ],
        turn : [ 0, 0, 0 ],
        soft : [ 1.3, .8 ],
        plane : [ [ -5.9, 4, -9 ], [ -.87, 0, .5 ] ]
    },
    {
        name : 'reka +x',
        from : [ [ 4.3, 3.7, -11.2 ], [ 9.2, 3.4, -9.6 ], [ 13.6, 5.2, -8.4 ], [ 17.2, 7.8, -7.8 ] ],
        to : [ [ 4.3, 2.35, -11.2 ], [ 9, 1.45, -9.85 ], [ 13.3, 1.1, -8.45 ], [ 17.3, .75, -7.5 ] ],
        turn : [ 0, 0, 0 ],
        soft : [ 1.3, .8 ],
        plane : [ [ 6.2, 4, -10.9 ], [ .96, 0, .28 ] ]
    },
    {
        name : 'noga -x',
        from : [ [ -2.6, 5, 1 ], [ -4.6, 6.4, 8.6 ], [ -3.4, 4.4, 15.5 ], [ -3.3, 4.2, 18 ] ],
        to : [ [ -2.6, 3.65, 1 ], [ -4.7, 4, 8.7 ], [ -3.6, 1.8, 15.6 ], [ -3.5, 1.5, 18.1 ] ],
        turn : [ 12, 22, 26 ],
        soft : [ 1.8, .8 ]
    },
    {
        name : 'noga +x',
        from : [ [ 2.4, 5.2, 1 ], [ 3.05, 7.2, 7.8 ], [ 1.9, 3, 14.8 ], [ 2, 2.6, 17.5 ] ],
        to : [ [ 2.4, 3.85, 1 ], [ 3.1, 7.45, 7.6 ], [ 2.1, 2.85, 14.4 ], [ 2.2, 2.4, 17.1 ] ],
        turn : [ 0, 0, 0 ],
        soft : [ 1.8, .8 ]
    }
];
const isArm = LIMBS.slice(0, 2).map(l => {
    const [o, d] = l.plane;
    const arm = flood(l.from[3], p => dot(sub(p, o), d) > 0);
    if (own.some(i => arm[i] && P[i * 3 + 2] > 2))
        throw Error('rekaw polaczony z tulowiem');
    return arm;
});
// behind z = 1.8 the coat hangs free of the trousers
const hem = flood([ 0, 1.2, 3.5 ], p => p[2] > 1.8);
const root = LIMBS.map((l, k) => {
    if (k < 2) {
        const [o, d] = l.plane;
        return spread((p, i) => {
            const s = dot(sub(p, o), d);
            if (isArm[k][i])
                return s > .9 ? 1 : null;
            return s < -1.5 || p[2] > -6.5 || p[0] * d[0] < 0 ? 0 : null;
        });
    }
    const side = k === 2 ? -1 : 1;
    return spread((p, i) => {
        if (hem[i] || p[2] < -1.2)
            return 0;
        if (p[2] > 3.4)
            return p[0] * side > (p[2] > 14 ? -.45 * side : 0) ? 1 : 0;
        return null;
    });
});
const HEAD = {
    from : [ [ -.1, 4.7, -13 ], [ -.4, 5.2, -17.5 ] ],
    to : [ [ -.1, 3.35, -13 ], [ -.3, 2.75, -17.5 ] ],
    turn : 10
};
const head = spread(p => p[2] < -15.4 ? 1 : p[2] > -13.1 ? 0 : null), nod = segment(HEAD.from, HEAD.to, HEAD.turn);

const moves = LIMBS.map(l => [0, 1, 2].map(k => segment(l.from.slice(k, k + 2), l.to.slice(k, k + 2), l.turn[k])));
const Q = own.map(i => {
    const p = at(i), rest = [];
    let sum = 0;
    LIMBS.forEach((l, k) => {
        const w = root[k][i];
        if (w < 1e-4)
            return;
        const f = l.from, a = ramp(past(p, f[0], f[1], f[2]) / l.soft[0] / 2 + .5),
              b = ramp(past(p, f[1], f[2], f[3]) / l.soft[1] / 2 + .5);
        rest.push([ w * (1 - a), moves[k][0](p) ], [ w * a * (1 - b), moves[k][1](p) ], [ w * a * b, moves[k][2](p) ]);
        sum += w;
    });
    if (head[i] > 1e-4) {
        rest.push([ head[i], nod(p) ]);
        sum += head[i];
    }
    if (sum < 1)
        rest.push([ 1 - sum, TRUNK(p) ]);
    const all = Math.max(1, sum);
    return rest.reduce((s, [ w, q ]) => add(s, times(q, w / all)), [ 0, 0, 0 ]);
});
const put = new Map(own.map((i, k) => [i, k]));

// ---- open flap of the coat: laid on the ground from the side seam outwards
const HINGE = [ -3.4, .2 ], GRID = .5, NR = 24, NZ = 28;
const flap = flood([ -10.6, 6.6, 2.5 ], (p, i) => p[2] > -7.4 && p[0] < -3.75 && !isArm[0][i]);
{
    const cell = (r, z) => [clamp(r / GRID, 0, NR - 1), clamp((z + 7.5) / GRID, 0, NZ - 1)];
    let s = new Float64Array(NR * NZ), c = new Float64Array(NR * NZ);
    const polar = q => [Math.hypot(q[0] - HINGE[0], q[1] - HINGE[1]), Math.atan2(q[1] - HINGE[1], HINGE[0] - q[0])];
    own.forEach((i, k) => {
        if (!flap[i])
            return;
        const [r, a] = polar(Q[k]), [ x, y ] = cell(r, Q[k][2]).map(Math.round);
        s[y * NR + x] += a;
        c[y * NR + x]++;
    });
    for (let i = 0; i < c.length; i++)
        if (c[i]) {
            s[i] /= c[i];
            c[i] = 1;
        }
    for (let round = 0; round < 6; round++) {
        const s2 = new Float64Array(NR * NZ), c2 = new Float64Array(NR * NZ);
        for (let y = 0; y < NZ; y++)
            for (let x = 0; x < NR; x++)
                for (let j = Math.max(0, y - 1); j <= Math.min(NZ - 1, y + 1); j++)
                    for (let i = Math.max(0, x - 1); i <= Math.min(NR - 1, x + 1); i++) {
                        const w = (i === x ? 2 : 1) * (j === y ? 2 : 1) * c[j * NR + i];
                        s2[y * NR + x] += s[j * NR + i] * w;
                        c2[y * NR + x] += w;
                    }
        s = s2.map((v, i) => c2[i] ? v / c2[i] : 0);
        c = c2.map(v => v ? 1 : 0);
    }
    const mean = (r, z) => {
        const [x, y] = cell(r, z), i = Math.min(NR - 2, Math.floor(x)), j = Math.min(NZ - 2, Math.floor(y)), a = x - i,
                  b = y - j;
        let v = 0, w = 0;
        for (const [d, e, f] of [
                 [ 0, 0, (1 - a) * (1 - b) ], [ 1, 0, a * (1 - b) ], [ 0, 1, (1 - a) * b ], [ 1, 1, a * b ]]) {
            v += s[(j + e) * NR + i + d] * f * c[(j + e) * NR + i + d];
            w += f * c[(j + e) * NR + i + d];
        }
        return w ? v / w : 0;
    };
    own.forEach((i, k) => {
        if (!flap[i])
            return;
        const q = Q[k], [ r, a ] = polar(q), w = ramp((q[2] + 7.4) / 5.2), near = ramp(r / 1.2);
        const far = Math.hypot(q[0] + 4, q[2] + 8), fan = Math.atan2(-(q[0] + 4), q[2] + 8);
        const wave = .16 + .15 * (1 + Math.sin(fan * 17)) * ramp((far - 3) / 6), flat = Math.atan2(wave - HINGE[1], r);
        const b = a - w * near * (mean(r, q[2]) - flat), R = r * (1 - .15 * w * near);
        Q[k] = [ HINGE[0] - R * Math.cos(b), HINGE[1] + R * Math.sin(b), q[2] ];
    });
}

// ---- hair behind the ear: the loose strands drop to the ground instead of standing off the neck
{
    const NAPE = -15.5, neck = flood([ 0, 6, -12 ], p => p[2] > NAPE);
    // the dark wound counts as skin, single light spots on the strands as hair
    const average = (v, rounds) => {
        for (let round = 0; round < rounds; round++) {
            const next = v.slice();
            for (const i of own) {
                let s = v[i] * 2;
                for (const j of near[i])
                    s += v[j];
                next[i] = s / (near[i].size + 2);
            }
            v = next;
        }
        return v;
    };
    let light = new Float32Array(n);
    for (const i of own) {
        const x = Math.min(skin.w - 1, Math.floor(T[i * 2] * skin.w)),
              y = Math.min(skin.h - 1, Math.floor(T[i * 2 + 1] * skin.h));
        const c = skin.rgb.subarray((y * skin.w + x) * 3, (y * skin.w + x) * 3 + 3);
        light[i] = c[0] > c[1] * 1.45 ? 100 : Math.min(100, lum(...c));
    }
    light = average(light, 12);
    const hair = average(spread((p, i) => {
        if (p[2] > -13.4 || p[2] < -18.5)
            return 0;
        if (p[2] > NAPE)
            return neck[i] ? 0 : 1;
        return light[i] < 50 ? 1 : light[i] > 72 ? 0 : null;
    }).map((v, i) => v * ramp((P[i * 3 + 2] + 17.6) / 3)),
        60);
    own.forEach((i, k) => {
        const p = at(i), q = Q[k], w = hair[i];
        if (w > 1e-3)
            Q[k] = [ q[0] * (1 + .12 * w), q[1] * (1 - .55 * w), q[2] ];
    });
}

// ---- ground: whatever sinks into it is pressed flat just above y = 0
const SOFT = .25;
const flatten = y => y > SOFT ? y : SOFT * Math.exp(y / SOFT - 1);
for (let i = 0; i < n; i++) {
    const q = Q[put.get(W[i])];
    P.set([ q[0], process.env.RAW ? q[1] : flatten(q[1]), q[2] ], i * 3);
}
saveMb(output, m);
