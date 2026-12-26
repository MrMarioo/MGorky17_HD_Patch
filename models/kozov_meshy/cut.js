// node cut.js in.obj out.obj : game units, bags and pouches separated from the body along the gap between them, both sides closed (closing triangles in *_cap)
const {readObj, writeObj, weld, edge, defects, components} = require('./mesh.js');
const [inp, out] = process.argv.slice(2), SC = 14.975;
const m = weld(readObj(inp)), P = m.P.map(p => [p[0] * SC, p[1] * SC + 13.8, p[2] * SC - 1]), U = m.U;
let body = m.parts.body;

// a = axis from the body to the part, s = its direction, u and v = the other axes, box = footprint [u0, u1, v0, v1], top = height that only the part reaches, seed = a point of the part
const PARTS = {
    pouchR :
        {a : 0, s : -1, u : 2, v : 1, box : [ -1.7, 1.5, 13.4, 16.8 ], from : 1.5, top : 3.3, seed : [ -3.9, 15, .1 ]},
    pouchL :
        {a : 0, s : 1, u : 2, v : 1, box : [ -1.7, 1.5, 13.4, 16.8 ], from : 1.5, top : 3.3, seed : [ 3.9, 15, .1 ]},
    bagTop :
        {a : 2, s : -1, u : 0, v : 1, box : [ -2.4, 2.4, 18.4, 22.4 ], from : -1.2, top : 3.3, seed : [ 0, 20, -4.6 ]},
    bagLow :
        {a : 2, s : -1, u : 0, v : 1, box : [ -2.3, 2.3, 15.1, 18.4 ], from : -1.2, top : 3.1, seed : [ 0, 16.5, -4.4 ]}
};
const STEP = .05;

// Height field between the body and the part: middle of the gap where there is one, smooth filling where they are joined.
function gap({a, s, u, v, box, from, top}) {
    const nu = Math.round((box[1] - box[0]) / STEP) + 1, nv = Math.round((box[3] - box[2]) / STEP) + 1,
          hit = Array.from({length : nu * nv}, () => []);
    for (const t of body) {
        const [A, B, C] = t.map(c => P[c[0]]);
        if (Math.max(A[a] * s, B[a] * s, C[a] * s) < from * s)
            continue;
        const D = (B[v] - C[v]) * (A[u] - C[u]) + (C[u] - B[u]) * (A[v] - C[v]);
        if (Math.abs(D) < 1e-12)
            continue;
        const lo = Math.max(0, Math.ceil((Math.min(A[u], B[u], C[u]) - box[0]) / STEP)),
              hi = Math.min(nu - 1, Math.floor((Math.max(A[u], B[u], C[u]) - box[0]) / STEP)),
              bo = Math.max(0, Math.ceil((Math.min(A[v], B[v], C[v]) - box[2]) / STEP)),
              to = Math.min(nv - 1, Math.floor((Math.max(A[v], B[v], C[v]) - box[2]) / STEP));
        for (let i = lo; i <= hi; i++)
            for (let k = bo; k <= to; k++) {
                const x = box[0] + i * STEP, y = box[2] + k * STEP,
                      r = ((B[v] - C[v]) * (x - C[u]) + (C[u] - B[u]) * (y - C[v])) / D,
                      q = ((C[v] - A[v]) * (x - C[u]) + (A[u] - C[u]) * (y - C[v])) / D, w = 1 - r - q;
                if (r >= 0 && q >= 0 && w >= 0)
                    hit[k * nu + i].push((r * A[a] + q * B[a] + w * C[a]) * s);
            }
    }
    const z = new Float64Array(nu * nv).fill(NaN), high = hit.map(h => h.reduce((t, x) => Math.max(t, x), 0)),
          beside = i => [i, i - 1, i + 1, i - nu, i + nu].every(k => !(high[k] >= top));
    let known = 0;
    hit.forEach((h, i) => {
        h.sort((x, y) => x - y);
        const q = h.filter((x, k) => !k || x - h[k - 1] > 1e-6);
        if (q.length && beside(i)) {
            z[i] = q.at(-1) + .2;
            known++;
        } else if (q.length >= 3 && q[1] - q[0] < 1.2 && q[1] < top - .35) {
            z[i] = (q[0] + q[1]) / 2;
            known++;
        }
    });
    const mean = z.reduce((t, x) => t + (x || 0), 0) / known, fix = z.map(x => isNaN(x) ? 0 : 1);
    z.forEach((x, i) => isNaN(x) && (z[i] = mean));
    for (let it = 0; it < 3000; it++)
        for (let k = 0; k < nv; k++)
            for (let i = 0; i < nu; i++) {
                const c = k * nu + i;
                if (fix[c])
                    continue;
                const n = [];
                if (i)
                    n.push(z[c - 1]);
                if (i < nu - 1)
                    n.push(z[c + 1]);
                if (k)
                    n.push(z[c - nu]);
                if (k < nv - 1)
                    n.push(z[c + nu]);
                z[c] += 1.7 * (n.reduce((x, y) => x + y) / n.length - z[c]);
            }
    return {
        known,
        at : p => {
            const x = Math.min(nu - 1.001, Math.max(0, (p[u] - box[0]) / STEP)),
                  y = Math.min(nv - 1.001, Math.max(0, (p[v] - box[2]) / STEP)), i = x | 0, k = y | 0, f = x - i,
                  g = y - k, c = k * nu + i;
            return (z[c] * (1 - f) + z[c + 1] * f) * (1 - g) + (z[c + nu] * (1 - f) + z[c + nu + 1] * f) * g;
        }
    };
}

// Largest square of the texture filled only by the chosen piece of the surface: [middle u, middle v, half side].
function cloth(name, take) {
    const N = 1024, on = new Uint8Array(N * N), run = new Uint16Array(N * N);
    for (const t of body) {
        if (!t.every(c => take(P[c[0]])))
            continue;
        const [a, b, c] = t.map(x => U[x[1]].map(y => y * N - .5)),
                     D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
        if (!D)
            continue;
        const [x0, y0] = [ 0, 1 ].map(k => Math.max(0, Math.ceil(Math.min(a[k], b[k], c[k])))),
                   [ x1, y1 ] = [ 0, 1 ].map(k => Math.min(N - 1, Math.floor(Math.max(a[k], b[k], c[k]))));
        for (let y = y0; y <= y1; y++)
            for (let x = x0; x <= x1; x++) {
                const p = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / D,
                      q = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / D;
                if (p >= 0 && q >= 0 && p + q <= 1)
                    on[y * N + x] = 1;
            }
    }
    let best = 0, at = 0;
    for (let y = 1; y < N; y++)
        for (let x = 1; x < N; x++) {
            const i = y * N + x;
            if (on[i] && (run[i] = Math.min(run[i - 1], run[i - N], run[i - N - 1]) + 1) > best) {
                best = run[i];
                at = i;
            }
        }
    console.log('faktura', name, best, 'px z', N);
    return [ (at % N - best / 2 + 1) / N, ((at / N | 0) - best / 2 + 1) / N, (best / 2 - 2) / N ];
}

const LEATHER = cloth('pas', p => p[1] > 15.2 && p[1] < 16.3 && Math.abs(p[0]) < 3 && p[2] < 2.2),
      VEST = cloth('kamizelka', p => p[1] > 16.8 && p[1] < 21.5 && p[2] < 0 && p[2] > -2.55 && Math.abs(p[0]) < 3.1),
      TROUSERS = cloth('spodnie', p => p[1] > 5 && p[1] < 13),
      BAG = cloth('torba', p => p[2] < -2.9 && p[1] > 15.3 && p[1] < 22.2 && Math.abs(p[0]) < 2.3),
      POUCH = cloth('ladownica', p => Math.abs(p[0]) > 3 && p[1] > 13.6 && p[1] < 16.6);

const parts = {
    body_cap : []
};
for (const [name, q] of Object.entries(PARTS)) {
    const g = gap(q), {a, s, u, v, box} = q,
          inside = p => p[u] > box[0] && p[u] < box[1] && p[v] > box[2] && p[v] < box[3] && p[a] * s > q.from * s;
    const side = new Map(), f = i => {
        if (!side.has(i)) {
            let d = P[i][a] * s - g.at(P[i]);
            if (Math.abs(d) < 1e-5)
                d = 1e-5;
            side.set(i, d);
        }
        return side.get(i);
    };
    // split the triangles crossing the height field
    const cutP = new Map(), F = [], pos = (i, k) => {
        const e = edge(i, k);
        if (!cutP.has(e)) {
            const [x, y] = i < k ? [ i, k ] : [ k, i ], t = f(x) / (f(x) - f(y));
            cutP.set(e, [ P.length, t ]);
            P.push(P[x].map((c, n) => c + (P[y][n] - c) * t));
        }
        return cutP.get(e);
    };
    const cut = (c, d) => {
        const [i, t] = pos(c[0], d[0]), w = c[0] < d[0] ? t : 1 - t;
        U.push(U[c[1]].map((x, n) => x + (U[d[1]][n] - x) * w));
        return [ i, U.length - 1 ];
    };
    const near = [], far = [], back = [];
    for (const t of body) {
        if (!t.every(c => inside(P[c[0]]))) {
            back.push(t);
            continue;
        }
        const d = t.map(c => f(c[0]) > 0);
        if (d[0] === d[1] && d[1] === d[2]) {
            (d[0] ? near : far).push(t);
            continue;
        }
        const k = [ 0, 1, 2 ].find(i => d[i] !== d[(i + 1) % 3] && d[i] !== d[(i + 2) % 3]),
              [ A, B, C ] = [ t[k], t[(k + 1) % 3], t[(k + 2) % 3] ], x = cut(A, B), y = cut(A, C);
        (d[k] ? near : far).push([ A, x, y ]);
        (d[k] ? far : near).push([ x, B, C ], [ x, C, y ]);
    }
    // the part is what can be reached from its seed without crossing the field
    const on = new Map();
    near.forEach((t, i) => t.forEach((c, k) => {
        const e = edge(c[0], t[(k + 1) % 3][0]);
        on.set(e, [...(on.get(e) || []), i ]);
    }));
    const start = near.reduce((b, t, i) => {
        const d = Math.hypot(...P[t[0][0]].map((x, k) => x - q.seed[k]));
        return d < b[0] ? [ d, i ] : b;
    }, [ 1e9, 0 ])[1];
    const seen = new Set([ start ]), stack = [ start ];
    while (stack.length) {
        const t = near[stack.pop()];
        for (let k = 0; k < 3; k++)
            for (const i of on.get(edge(t[k][0], t[(k + 1) % 3][0])))
                if (!seen.has(i)) {
                    seen.add(i);
                    stack.push(i);
                }
    }
    // neighbours outside the box get the new points of the shared edges as well
    const outside = back.flatMap(t => {
        const k = [ 0, 1, 2 ].filter(i => cutP.has(edge(t[i][0], t[(i + 1) % 3][0])));
        if (!k.length)
            return [ t ];
        if (k.length > 1)
            throw new Error(name + ': two cut edges outside the box');
        const [A, B, C] = [ t[k[0]], t[(k[0] + 1) % 3], t[(k[0] + 2) % 3] ], x = cut(A, B);
        return [ [ A, x, C ], [ x, B, C ] ];
    });
    // pieces of the remaining surface that no longer hang on the body belong to the part
    const rest = outside.concat(far, near.filter((_, i) => !seen.has(i))), comp = components(rest), size = new Map();
    comp.forEach(c => size.set(c, (size.get(c) || 0) + 1));
    const main = [...size ].reduce((x, y) => y[1] > x[1] ? y : x)[0];
    const part = near.filter((_, i) => seen.has(i)).concat(rest.filter((_, i) => comp[i] !== main));
    body = rest.filter((_, i) => comp[i] === main);

    // open border of the part as closed loops
    const next = new Map(), have = new Set();
    for (const t of part)
        for (let k = 0; k < 3; k++)
            have.add(t[k][0] + '_' + t[(k + 1) % 3][0]);
    for (const t of part)
        for (let k = 0; k < 3; k++) {
            const x = t[k][0], y = t[(k + 1) % 3][0];
            if (!have.has(y + '_' + x))
                next.set(x, y);
        }
    const loops = [];
    while (next.size) {
        let i = next.keys().next().value;
        const L = [];
        while (next.has(i)) {
            L.push(i);
            const n = next.get(i);
            next.delete(i);
            i = n;
        }
        loops.push(L);
    }
    const lo = [ 0, 1, 2 ].map(k => part.reduce((x, t) => Math.min(x, P[t[0][0]][k]), 1e9).toFixed(2)),
          hi = [ 0, 1, 2 ].map(k => part.reduce((x, t) => Math.max(x, P[t[0][0]][k]), -1e9).toFixed(2));
    console.log(name, 'trojkatow', part.length, 'od', lo.join(' '), 'do', hi.join(' '), 'petle',
        loops.map(L => L.length).join(), 'szczelina w', g.known, 'punktach');
    // caps: rings towards the middle on the height field, moved by "push" along the axis on the side of the part
    const cap = (F, L, flip, push, uv) => {
        const mid = [ u, v ].map(k => L.reduce((t, i) => t + P[i][k], 0) / L.length), RINGS = [ .75, .5, .25 ];
        const reach = L.reduce((t, i) => Math.max(t, ...[u, v].map((k, n) => Math.abs(P[i][k] - mid[n]))), 0),
              scale = Math.min(.018, uv[2] / reach);
        const uvOf = p => {
            U.push([ uv[0] + (p[u] - mid[0]) * scale, uv[1] + (p[v] - mid[1]) * scale ]);
            return U.length - 1;
        };
        const add = (x, y, w) => {
            const p = [];
            p[u] = x;
            p[v] = y;
            p[a] = 0;
            p[a] = (g.at(p) - push * w) * s;
            P.push(p);
            return [ P.length - 1, uvOf(p) ];
        };
        let ring = L.map(i => [i, uvOf(P[i])]);
        const tri = (x, y, z) => F.push(flip ? [ x, y, z ] : [ x, z, y ]);
        RINGS.forEach((r, n) => {
            const inner = L.map(
                i => add(mid[0] + (P[i][u] - mid[0]) * r, mid[1] + (P[i][v] - mid[1]) * r, Math.min(1, (n + 1) / 1.5)));
            ring.forEach((c, i) => {
                const k = (i + 1) % ring.length;
                tri(c, ring[k], inner[i]);
                tri(ring[k], inner[k], inner[i]);
            });
            ring = inner;
        });
        const c = add(mid[0], mid[1], 1);
        ring.forEach((x, i) => tri(x, ring[(i + 1) % ring.length], c));
    };
    const pouch = name.startsWith('pouch');
    const lid = parts[name + '_cap'] = [];
    for (const L of loops) {
        cap(lid, L, false, .25, pouch ? POUCH : BAG);
        cap(parts.body_cap, L, true, 0, !pouch ? VEST : P[L[0]][1] > 15.2 ? LEATHER : TROUSERS);
    }
    parts[name] = part;
    console.log('  krawedzie otwarte/wielokrotne: czesc', Object.values(defects(part.concat(lid))).join('/'), 'cialo',
        Object.values(defects(body.concat(parts.body_cap))).join('/'));
}
writeObj(out, {P, U, parts : {body, ...parts}});
