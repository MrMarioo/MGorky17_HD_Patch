// node assemble.js in.glb out.msh : legs (objects 0-3) and the sheet (object 4) of the morgue table, built from the shape sampled in surface.js
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js');
const {MeshoptSimplifier} = require('../../tools/node_modules/meshoptimizer'), L = require('./layout.js');
const {X, Z, PARTS, EDGE_Y, ARC, CORNER, W} = L, [ glb, out ] = process.argv.slice(2);
const c = readChunks(fs.readFileSync('../orig_all/trupiarka.msh')), BONE = 0;
const STEP = .3, FAN = 20, ARCS = 8, HANGS = 26, OUTER = 3300, THICK = .25, CEILING = 12.75, TIP = .3;
const sub = (a, b) => a.map((x, k) => x - b[k]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

class Mesh {
    constructor() {
        this.verts = [];
        this.faces = [];
        this.seen = new Map();
    }

    add(p, uv) {
        const k = p.concat(uv).map(x => x.toFixed(6)).join();
        if (!this.seen.has(k))
            this.seen.set(k, this.verts.push({p, uv, w : [ [ BONE, 100 ] ]}) - 1);
        return this.seen.get(k);
    }

    // splits along the diagonal that bends less
    quad(a, b, d, e) {
        const P = [ a, b, d, e ].map(i => this.verts[i].p), n = (i, j, k) => {
            const v = cross(sub(P[j], P[i]), sub(P[k], P[i])), l = Math.hypot(...v) || 1;
            return v.map(x => x / l);
        };
        if (dot(n(0, 1, 2), n(0, 2, 3)) >= dot(n(0, 1, 3), n(1, 2, 3)))
            this.faces.push([ a, b, d ], [ a, d, e ]);
        else
            this.faces.push([ a, b, e ], [ b, d, e ]);
    }
}

// Dense outer surface; every point keeps its place on the flat cloth, so the simplified mesh keeps the texture exactly.
const dense = S => {
    const P = [], flat = [], F = [], put = (p, cloth, s) => {
        flat.push({cloth, s});
        return P.push(p) - 1;
    };
    const quad = (a, b, d, e) => F.push([ a, b, d ], [ a, d, e ]);
    const nx = Math.round(L.DX / STEP), nz = Math.round(L.DZ / STEP);
    const x = i => X[0] + L.DX * i / nx, z = j => Z[0] + L.DZ * j / nz;
    const top = Array.from({length : nz + 1},
        (_, j) => Array.from({length : nx + 1}, (_, i) => put([ x(i), S.top(x(i), z(j)), z(j) ], [ x(i), z(j) ])));
    for (let j = 0; j < nz; j++)
        for (let i = 0; i < nx; i++)
            quad(top[j][i], top[j + 1][i], top[j + 1][i + 1], top[j][i + 1]);
    const cols = [];
    // the last point of a side still belongs to the side, not to the fan that starts there
    const side = (part, n, at) => {
        for (let i = 0; i <= n; i++)
            cols.push({s : Math.min(PARTS[part].s + PARTS[part].len * i / n, PARTS[part + 1].s - 1e-7), v : at(i)});
        for (let k = 1; k < FAN; k++)
            cols.push({s : PARTS[part + 1].s + k / FAN * CORNER, v : at(n)});
    };
    side(0, nx, i => top[nz][i]);
    side(2, nz, i => top[nz - i][nx]);
    side(4, nx, i => top[0][nx - i]);
    side(6, nz, i => top[i][0]);
    for (const o of cols) {
        o.row = [ o.v ];
        for (let k = 1; k <= ARCS + HANGS; k++) {
            const q = k <= ARCS ? k / ARCS : 1 + (k - ARCS) / HANGS, p = S.position(o.s, q);
            const t = q <= 1 ? ARC * q : ARC + EDGE_Y - p[1];
            if (q > 1)
                p[1] += TIP * (q - 1);
            o.row.push(put(p, L.skirtCloth(o.s, t), k === ARCS + HANGS ? o.s : undefined));
        }
    }
    cols.forEach((o, i) => {
        const e = cols[(i + 1) % cols.length].row;
        for (let r = 0; r < ARCS + HANGS; r++)
            if (o.row[r] === e[r])
                F.push([ o.row[r], o.row[r + 1], e[r + 1] ]);
            else
                quad(o.row[r], o.row[r + 1], e[r + 1], e[r]);
    });
    return {P, flat, F};
};

// Triangulates a flat closed line of points by cutting off the best shaped ear.
const flatten = (m, ring) => {
    const P = i => m.verts[i].p, n = ring.length, poly = ring.slice();
    const area = (a, b, d) => (P(b)[0] - P(a)[0]) * (P(d)[2] - P(a)[2]) - (P(d)[0] - P(a)[0]) * (P(b)[2] - P(a)[2]);
    const turn = Math.sign(ring.reduce((s, v, i) => s + area(ring[0], v, ring[(i + 1) % n]), 0));
    const far = (a, b) => (P(a)[0] - P(b)[0]) ** 2 + (P(a)[2] - P(b)[2]) ** 2;
    while (poly.length > 3) {
        const k = poly.length;
        let best = -1, score = 0;
        for (let i = 0; i < k; i++) {
            const a = poly[(i + k - 1) % k], b = poly[i], d = poly[(i + 1) % k], s = area(a, b, d) * turn;
            if (s < 1e-4 || s / (far(a, b) + far(b, d) + far(d, a)) <= score)
                continue;
            if (poly.some(v => v !== a && v !== b && v !== d && area(a, b, v) * turn >= 0 &&
                               area(b, d, v) * turn >= 0 && area(d, a, v) * turn >= 0))
                continue;
            score = s / (far(a, b) + far(b, d) + far(d, a));
            best = i;
        }
        if (best < 0)
            throw Error('nie da sie zamknac spodu');
        m.faces.push([ poly[(best + k - 1) % k], poly[(best + 1) % k], poly[best] ]);
        poly.splice(best, 1);
    }
    m.faces.push([ poly[0], poly[2], poly[1] ]);
};

// Turns the shared edge of two triangles where that follows the dense surface better or removes a sliver.
const relax = (index, P, normals, flat) => {
    const F = [], edges = new Map(), name = (a, b) => a < b ? a + '_' + b : b + '_' + a;
    for (let i = 0; i < index.length; i += 3)
        F.push([ index[i], index[i + 1], index[i + 2] ]);
    const bind = (f, on) => F[f].forEach((a, e) => {
        const k = name(a, F[f][(e + 1) % 3]), l = edges.get(k) || [];
        edges.set(k, on ? [...l, f ] : l.filter(x => x !== f));
    });
    F.forEach((_, f) => bind(f, true));
    const cost = t => {
        const [a, b, d] = t.map(i => P[i]), n = cross(sub(b, a), sub(d, a)), l = Math.hypot(...n);
        const [u, v, w] = t.map(i => flat[i].cloth);
        if ((v[0] - u[0]) * (w[1] - u[1]) - (w[0] - u[0]) * (v[1] - u[1]) > -1e-4 || l < 1e-5)
            return 1e9;
        const bend = t.reduce(
            (s, i) => s + 1 - (n[0] * normals[i * 3] + n[1] * normals[i * 3 + 1] + n[2] * normals[i * 3 + 2]) / l, 0);
        const far = [ sub(b, a), sub(d, b), sub(a, d) ].reduce((s, e) => s + dot(e, e), 0);
        return bend + .05 * Math.max(0, .25 - l / far) / .25;
    };
    let turned = 0;
    for (let round = 0; round < 8; round++) {
        const before = turned;
        for (const k of [...edges.keys()]) {
            const l = edges.get(k);
            if (l.length !== 2)
                continue;
            const [a, b] = k.split('_').map(Number),
                      [ f, g ] = F[l[0]].some((x, e) => x === a && F[l[0]][(e + 1) % 3] === b) ? l : [ l[1], l[0] ];
            const c = F[f].find(x => x !== a && x !== b), d = F[g].find(x => x !== a && x !== b);
            if ((edges.get(name(c, d)) || []).length)
                continue;
            const p = [ a, d, c ], q = [ d, b, c ];
            if (cost(p) + cost(q) >= cost(F[f]) + cost(F[g]) - 1e-3)
                continue;
            bind(f, false);
            bind(g, false);
            F[f] = p;
            F[g] = q;
            bind(f, true);
            bind(g, true);
            turned++;
        }
        if (turned === before)
            break;
    }
    console.log('odwrocone krawedzie', turned, 'trojkaty niezgodne', F.filter(t => cost(t) >= 1e9).length);
    return F.flat();
};

const sheet = () => {
    const S = require('./surface.js')(glb), m = new Mesh(), {P, flat, F} = dense(S);
    const N = P.map(() => [0, 0, 0]);
    for (const t of F) {
        const n = cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]])), l = Math.hypot(...n) || 1;
        t.forEach(i => n.forEach((x, k) => N[i][k] += x / l));
    }
    const normals = Float32Array.from(N.flatMap(n => {
        const l = Math.hypot(...n) || 1;
        return n.map(x => x / l);
    }));
    const BEND = .6;
    const [rough, error] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(F.flat()),
        Float32Array.from(P.flat()), 3, normals, 3, [ BEND, BEND, BEND ], null, OUTER * 3, 1);
    console.log('gesta siatka', F.length, '->', rough.length / 3, 'blad', error.toFixed(5));
    const index = relax(rough, P, normals, flat);
    // the simplified ridge is a little lower than the original one
    const used = [...new Set(index) ], ridge = Math.max(...used.map(i => P[i][1]));
    for (const i of used)
        if (P[i][1] > L.TOP_Y)
            P[i][1] = L.TOP_Y + (P[i][1] - L.TOP_Y) * (L.TOP_MAX - L.TOP_Y) / (ridge - L.TOP_Y);
    const id = new Map(), add = i => {
        if (!id.has(i))
            id.set(i, m.add(P[i], L.clothUv(...flat[i].cloth)));
        return id.get(i);
    };
    for (let i = 0; i < index.length; i += 3)
        m.faces.push([ add(index[i]), add(index[i + 1]), add(index[i + 2]) ]);
    const hem = [...id.keys() ].filter(i => flat[i].s !== undefined).sort((a, b) => flat[a].s - flat[b].s);
    const h = hem.length, at = i => P[hem[(i + h) % h]];

    // Inner side of the hanging cloth, closed by a flat board that the legs reach into.
    const inside = (s, y) => {
        let r = 99;
        for (let d = -1.2; d <= 1.2; d += .15)
            for (let e = -.75; e <= .75; e += .25) {
                const f = (EDGE_Y - y - e) / (EDGE_Y - L.hem(s + d));
                r = Math.min(r, S.outward(s + d, Math.max(0, Math.min(1, f))));
            }
        return r - THICK;
    };
    const inner = hem.map((v, i) => {
        const s = flat[v].s, o = L.outline(s), p = P[v], low = p[1] - TIP;
        const t = [ at(i + 1)[0] - at(i - 1)[0], at(i + 1)[2] - at(i - 1)[2] ], l = Math.hypot(...t);
        const row = [ m.add([ p[0] + t[1] / l * .1, low, p[2] - t[0] / l * .1 ], L.clothUv(...flat[v].cloth)) ];
        for (const k of [.5, 1]) {
            const y = low + (CEILING - low) * k, r = inside(s, y);
            row.push(m.add(
                [ o.c[0] + o.n[0] * r, y, o.c[1] + o.n[1] * r ], L.clothUv(...L.skirtCloth(s, ARC + EDGE_Y - y))));
        }
        return row;
    });
    for (let i = 0; i < h; i++) {
        const k = (i + 1) % h, a = inner[i], b = inner[k];
        m.quad(id.get(hem[i]), a[0], b[0], id.get(hem[k]));
        for (let r = 0; r < 2; r++)
            m.quad(a[r], a[r + 1], b[r + 1], b[r]);
    }
    const dark = [ (W - 40) / W, 40 / W ];
    flatten(m, inner.map(r => m.add(m.verts[r[2]].p, dark)));
    return m;
};

// Square shaft with bevelled edges on a low pyramid, and four closed collars in two pairs.
const leg = (box, shaft, turn) => {
    const m = new Mesh(), mid = [ 0, 2 ].map(k => (box[k][0] + box[k][1]) / 2);
    const foot = [ 0, 2 ].map(k => (box[k][1] - box[k][0]) / 2), [ low, high ] = box[1], HOLD = .12, BEVEL = .1;
    const loop = (y, h, bevel, hold) => {
        const l = [];
        for (let q = 0; q < 4; q++) {
            const e = h[q % 2] - bevel, r = h[1 - q % 2];
            for (const x of hold ? [ -e, -e + HOLD, e - HOLD, e ] : [ -e, e ])
                l.push(
                    {side : q, x, p : [ [ x, r ], [ r, -x ], [ -x, -r ], [ -r, x ] ][q].map((v, k) => mid[k] + v), y});
        }
        return l;
    };
    const uv = (o, side) => {
        const f = L.legField((side + turn) % 4), half = foot[side % 2];
        const x = side === o.side ? o.x : half;
        return [ (f.x + (high - o.y) / (high - low) * f.w) / W, (f.y + f.h * (.5 + x / half / 2)) / W ];
    };
    const wall = (rings, closed) => {
        for (let r = 0; r + (closed ? 0 : 1) < rings.length; r++) {
            const a = rings[r], b = rings[(r + 1) % rings.length], n = a.length;
            for (let i = 0; i < n; i++) {
                const k = (i + 1) % n, put = o => m.add([ o.p[0], o.y, o.p[1] ], uv(o, a[i].side));
                m.quad(put(a[i]), put(a[k]), put(b[k]), put(b[i]));
            }
        }
    };
    const cap = (l, up) => {
        const id = l.map(o => m.add([ o.p[0], o.y, o.p[1] ], uv(o, o.side)));
        const o = m.add([ mid[0], l[0].y, mid[1] ], uv({side : 0, x : 0, y : l[0].y}, 0));
        id.forEach((v, i) => m.faces.push(up ? [ o, v, id[(i + 1) % id.length] ] : [ o, id[(i + 1) % id.length], v ]));
    };
    const rings = [
        loop(low, foot, BEVEL, true), loop(low + .42, foot, BEVEL, true), loop(-2.5, shaft, BEVEL, true),
        loop(-2.3, shaft, BEVEL, true), loop(high, shaft, BEVEL, true)
    ];
    wall(rings, false);
    cap(rings[0], false);
    cap(rings[rings.length - 1], true);
    const wider = d => shaft.map(x => x + d);
    for (const y of [1.95, 3.1, 6.35, 7.5])
        wall(
            [
                loop(y - .22, wider(-.12), .02), loop(y - .2, wider(.09), BEVEL), loop(y + .2, wider(.09), BEVEL),
                loop(y + .22, wider(-.12), .02)
            ],
            true);
    return m;
};

// Side on which the faces of the original are drawn, judged from the middle of the part because the sheet is open.
const sense = o => {
    const m = [ 0, 1, 2 ].map(k => (Math.min(...o.verts.map(v => v.p[k])) + Math.max(...o.verts.map(v => v.p[k]))) / 2);
    return Math.sign(o.faces.reduce((s, t) => {
        const [a, b, d] = t.map(i => sub(o.verts[i].p, m));
        return s + dot(a, cross(b, d));
    }, 0));
};

const main = async () => {
    await MeshoptSimplifier.ready;
    MeshoptSimplifier.useExperimentalFeatures = true;
    let part = 0, all = 0;
    for (let at = 0; at < c.length; at++) {
        if (c[at].type !== 4)
            continue;
        const O = parseObject(c[at].raw, c[at + 1].raw, c[at + 2].raw, c[at + 3].raw), sign = sense(O);
        const box =
            [ 0, 1, 2 ].map(k => [Math.min(...O.verts.map(v => v.p[k])), Math.max(...O.verts.map(v => v.p[k]))]);
        const shaft = [ 0, 2 ].map(k => {
            const l = O.verts.filter(v => v.p[1] > 0).map(v => v.p[k]);
            return (Math.max(...l) - Math.min(...l)) / 2;
        });
        const m = part < 4 ? leg(box, shaft, part) : sheet();
        if (sense(m) !== sign)
            m.faces.forEach(t => t.reverse());
        O.verts = m.verts;
        O.faces = m.faces;
        const w = writeObject(O);
        for (let e = 0; e < 4; e++)
            c[at + e] = {type : c[at + e].type, raw : w[c[at + e].type]};
        console.log('obiekt', part++, 'trojkaty', m.faces.length, 'punkty', m.verts.length, 'strona', sign);
        all += m.faces.length;
    }
    if (part !== 5)
        throw Error('inna liczba obiektow');
    console.log('razem trojkatow', all);
    fs.writeFileSync(out, Buffer.concat(c.map(x => x.raw)));
};
main().catch(e => {
    console.error(e);
    process.exit(1);
});
