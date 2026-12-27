// node assemble.js out.msh : dinghy built from the outline of the original; only the blocks with points and triangles are replaced, so names, attachment points and the missing bones stay
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js');
const L = require('./layout.js'), O = require('./original.js'), {TAU, SEAM, HALF, LOOP, cross, sub, unit, uv} = L;
const c = readChunks(fs.readFileSync('../orig_all/ponton.msh')), at = c.findIndex(x => x.type === 4);
const old = parseObject(c[at].raw, c[at + 1].raw, c[at + 2].raw, c[at + 3].raw), verts = [], faces = [], count = {};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Side on which the original tube is drawn: +1 when its triangles turn outwards.
const SENSE = (() => {
    const mid = [];
    for (let s = 0; s < LOOP; s += .5) {
        const a = L.tube(s, 0), b = L.tube(s, Math.PI);
        mid.push(a.map((v, k) => (v + b[k]) / 2));
    }
    let sum = 0;
    for (const t of O.pieces().find(p => p.part === 'burta').faces) {
        const [a, b, d] = t.map(i => old.verts[i].p), m = a.map((v, k) => (v + b[k] + d[k]) / 3);
        const near = mid.reduce((x, y) => Math.hypot(...sub(m, y)) < Math.hypot(...sub(m, x)) ? y : x);
        sum += dot(cross(sub(b, a), sub(d, a)), sub(m, near));
    }
    return Math.sign(sum);
})();

// Collects one closed solid and turns its faces to the side of the original.
class Solid {
    constructor(part) {
        this.part = part;
        this.v = [];
        this.f = [];
        this.seen = new Map();
    }

    add(p, t) {
        const k = p.concat(t).map(x => x.toFixed(5)).join();
        if (!this.seen.has(k))
            this.seen.set(k, this.v.push({p, uv : t.map(x => Math.max(0, Math.min(1, x))), w : []}) - 1);
        return this.seen.get(k);
    }

    tri(a, b, d) {
        const k = [ a, b, d ].map(i => this.v[i].p.map(x => x.toFixed(5)).join());
        if (new Set(k).size === 3)
            this.f.push([ a, b, d ]);
    }

    // splits along the diagonal that bends less
    quad(a, b, d, e) {
        const P = [ a, b, d, e ].map(i => this.v[i].p), n = (i, j, k) => unit(cross(sub(P[j], P[i]), sub(P[k], P[i])));
        if (dot(n(0, 1, 2), n(0, 2, 3)) >= dot(n(0, 1, 3), n(1, 2, 3)) - 1e-9) {
            this.tri(a, b, d);
            this.tri(a, d, e);
        } else {
            this.tri(a, b, e);
            this.tri(b, d, e);
        }
    }

    // rows of points joined to a surface
    grid(rows) {
        for (let i = 0; i + 1 < rows.length; i++)
            for (let j = 0; j + 1 < rows[i].length; j++)
                this.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
    }

    // convex lid over the first or the last (back) row of a grid; its last point repeats the place of the first
    lid(row, back) {
        for (let i = 1; i + 2 < row.length; i++)
            this.tri(...(back ? [ row[0], row[i], row[i + 1] ] : [ row[0], row[i + 1], row[i] ]));
    }

    close() {
        const volume = this.f.reduce((s, t) => s + dot(this.v[t[0]].p, cross(this.v[t[1]].p, this.v[t[2]].p)), 0);
        if (Math.sign(volume) !== SENSE)
            this.f.forEach(t => t.reverse());
        const base = verts.length;
        verts.push(...this.v);
        faces.push(...this.f.map(t => t.map(i => i + base)));
        count[this.part] = (count[this.part] || 0) + this.f.length;
    }
}

const span = (a, b, n) => Array.from({length : n + 1}, (_, i) => a + (b - a) * i / n);

// Tube: rings between the bands, none under them.
const ROUND = 24, angles = span(SEAM, SEAM + TAU, ROUND);
{
    const HIDE = 1, b = L.BANDS.map(x => x.s).sort((x, y) => x - y), STEPS = [ 8, 7, 6, 8, 6, 7, 8 ], rings = [];
    // the free stretch over the stern is cut in the middle, where the two halves of the texture meet
    b.forEach((s, i) => {
        const e = i + 1 < b.length ? b[i + 1] : LOOP;
        const stretch = i === 3 ? span(s + HIDE, HALF, 8).concat(span(HALF, e - HIDE, 8).slice(1))
                                : span(s + HIDE, e - HIDE, STEPS[i]);
        rings.push(...stretch);
    });
    rings.unshift(0);
    rings.push(LOOP);
    const m = new Solid('burta');
    for (let i = 0; i + 1 < rings.length; i++) {
        const port = rings[i] >= HALF - 1e-6, row = s => angles.map((w, j) => {
            const u = port ? (LOOP - s) / HALF : s / HALF;
            return m.add(L.tube(s, w), uv(port ? 'tube1' : 'tube0', u, j === ROUND ? 1 : L.toRow(w)));
        });
        m.grid([ row(rings[i]), row(rings[i + 1]) ]);
    }
    m.close();
}

for (const b of L.BANDS) {
    const m = new Solid('pasy');
    const rows = angles.map((w, j) => {
        const speed = L.frame(b.s, w).speed, h = L.bandHeight(w), row = L.PROFILE.map(([ a, d, v ]) => {
            const f = L.frame(b.s + a / speed, w), up = d === null ? -.3 : h + d;
            return m.add(f.p.map((x, k) => x + f.n[k] * up),
                uv('band' + b.art, j === ROUND ? 1 : L.toRow(w), b.turned ? 1 - v : v));
        });
        return row.concat(row[0]);
    });
    m.grid(rows);
    m.close();
}

// Floor: thin slab that ends inside the tube; the outer ring keeps the light of the edge under the tube.
{
    const m = new Solid('podloga'), N = 40, UP = L.FLOOR, DOWN = UP - .14;
    const place = (i, k) => {
        const s = (i + .5) / N * LOOP, a = L.outer(s), b = L.inner(s);
        return a.map((v, e) => b[e] + (v - b[e]) * k);
    };
    const row = (k, y) => Array.from({length : N + 1}, (_, i) => {
        const p = place(i % N, k),
              t = [ L.FLOOR_BOX.z, L.FLOOR_BOX.x ].map((r, e) => (p[1 - e] - r[0]) / (r[1] - r[0]));
        return m.add([ p[0], y, p[1] ], uv('floor', ...t));
    });
    const top = row(.36, UP), low = row(.5, DOWN);
    m.grid([ top, row(.5, UP), low ]);
    for (let i = 0; i + 1 < N / 2; i++) {
        const a = [ i, i + 1, N - 2 - i, N - 1 - i ];
        m.quad(...a.map(q => top[q]).reverse());
        m.quad(...a.map(q => low[q]));
    }
    m.close();
}

// Benches: the top follows both triangles of the original boards, one of which is folded along its diagonal.
const BOARDS = O.pieces().filter(p => p.part === 'deski').map(p => p.faces.map(t => t.map(i => old.verts[i].p)));
L.PLANKS.forEach((q, n) => {
    const m = new Solid('deski'), THICK = .45, B = .09, WIDE = 2.41, ALL = WIDE + 2 * THICK, SEG = 4;
    const line = [
        [ 0, -THICK, 0 ], [ 0, -B, THICK - B ], [ B / WIDE, 0, THICK + B ], [ 1 - B / WIDE, 0, ALL - THICK - B ],
        [ 1, -B, ALL - THICK + B ], [ 1, -THICK, ALL ]
    ];
    const near = (p, i) => Math.hypot(...sub(p, q[i])) < .02;
    const [t1, t2] = BOARDS.find(l => l[0].some(p => near(p, 0) || near(p, 1)));
    const shared = [ 0, 1, 2, 3 ].filter(i => t1.some(p => near(p, i)) && t2.some(p => near(p, i)));
    const c = shared.includes(0) ? q : [ q[3], q[2], q[1], q[0] ];
    // the diagonal joins c[0] and c[2]; k goes along the board, f across it
    const board = (k, f) => {
        const s = c === q ? k : 1 - k;
        return [ 0, 1, 2 ].map(e => c[0][e] + (f < s ? s * (c[3][e] - c[0][e]) + f * (c[2][e] - c[3][e])
                                                     : f * (c[1][e] - c[0][e]) + s * (c[2][e] - c[1][e])));
    };
    const rows = span(0, 1, SEG).map(k => {
        const f = Math.max(B / WIDE, Math.min(1 - B / WIDE, c === q ? k : 1 - k)), fold = [ f, 0, THICK + f * WIDE ];
        const row = [...line.slice(0, 3), fold, ...line.slice(3) ].map(([ f, d, v ]) => {
            const p = board(k, f);
            return m.add([ p[0], p[1] + d, p[2] ], uv('plank' + n, k, v / ALL));
        });
        return row.concat(row[0]);
    });
    m.grid(rows);
    m.lid(rows[0], false);
    m.lid(rows[SEG], true);
    m.close();
});

// Valves and grips stand on the tube along its normal.
for (const f of L.FITTINGS) {
    const m = new Solid('zawory'), g = L.frame(...f.place), N = 10, valve = f.kind === 'valve',
          size = valve ? [ .8, .8 ] : [ 1.2, .62 ];
    const PROFILE = valve ? [ [ 1, -.35 ], [ 1, .06 ], [ .88, .17 ], [ .6, .17 ], [ .5, .46 ], [ .34, .54 ] ]
                          : [ [ 1, -.35 ], [ 1, .05 ], [ .9, .14 ], [ .66, .16 ], [ .58, .36 ], [ .42, .42 ] ];
    const rows = PROFILE.map(([ r, h ]) => Array.from({length : N + 1}, (_, i) => {
        const w = i % N / N * TAU, q = valve ? 1 : 2.6,
              cs = [ Math.cos(w), Math.sin(w) ].map(x => Math.sign(x) * Math.abs(x) ** (2 / q * (valve ? .5 : 1)));
        const a = cs[0] * size[0] * r, b = cs[1] * size[1] * r;
        return m.add(g.p.map((x, k) => x + g.t[k] * a + g.b[k] * b + g.n[k] * h),
            uv(f.kind, .5 + cs[0] * r * .47, .5 + cs[1] * r * .47));
    }));
    m.grid(rows);
    m.lid(rows[0], false);
    m.lid(rows[rows.length - 1], true);
    m.close();
}

// Motor.
{
    const H = L.HOOD, N = 16, zc = (H.z[0] + H.z[1]) / 2, hz = (H.z[1] - H.z[0]) / 2, m = new Solid('silnik');
    const LEVELS = [
        [ -.54, .82, .84 ], [ -.38, .95, .96 ], [ .1, 1, 1 ], [ .75, 1, 1 ], [ 1.45, .92, .985 ], [ 2.1, .78, .94 ],
        [ 2.52, .58, .84 ], [ 2.7, .34, .62 ]
    ];
    const TOP = 5, ring = (level, top) => Array.from({length : N + 1}, (_, i) => {
        const w = i % N / N * TAU, [ y, sx, sz ] = LEVELS[level], e = 2 / 4.2;
        const a = Math.sign(Math.cos(w)) * Math.abs(Math.cos(w)) ** e,
              b = Math.sign(Math.sin(w)) * Math.abs(Math.sin(w)) ** e;
        const p = [ a * sx * H.x, y, zc + b * sz * hz ];
        if (top)
            return m.add(p, uv('hoodTop', .5 + a * sx * .5, .5 + b * sz * .5));
        const u = Math.atan2(b, a) / TAU;
        return m.add(p, uv('hoodSide', i === N ? 1 : u - Math.floor(u),
                            Math.min(1, (.97 - (y - H.y[0]) / (H.y[1] - H.y[0])) / .94)));
    });
    const side = LEVELS.slice(0, TOP + 1).map((_, i) => ring(i, false)),
          lid = LEVELS.slice(TOP).map((_, i) => ring(i + TOP, true));
    m.grid(side);
    m.grid(lid);
    m.lid(side[0], false);
    m.lid(lid[lid.length - 1], true);
    m.close();
}
// Solid turned around the line from a to b; profile = [part of the length, radius].
const turned = (a, b, profile, N, field, tex) => {
    const m = new Solid('silnik'), d = unit(sub(b, a)),
          e1 = unit(cross(Math.abs(d[1]) > .9 ? [ 0, 0, 1 ] : [ 0, 1, 0 ], d)), e2 = cross(d, e1);
    const rows = profile.map(([ k, r ]) => Array.from({length : N + 1}, (_, i) => {
        const w = i % N / N * TAU,
              p = a.map((x, q) => x + (b[q] - x) * k + (e1[q] * Math.cos(w) + e2[q] * Math.sin(w)) * r);
        return m.add(p, uv(field, ...tex(k, i / N)));
    }));
    m.grid(rows);
    m.lid(rows[0], false);
    m.lid(rows[rows.length - 1], true);
    m.close();
};
// Box with cut edges between two corners, bent by fn.
const box = (lo, hi, cut, fn = p => p) => {
    const m = new Solid('silnik'), mid = lo.map((v, k) => (v + hi[k]) / 2), h = lo.map((v, k) => (hi[k] - v) / 2),
          id = new Map();
    const v = (s, axis) => {
        const key = s.join() + axis;
        if (!id.has(key)) {
            const p = mid.map((x, k) => x + s[k] * (h[k] - (k === axis ? 0 : cut)));
            const [a, b] = [ 0, 1, 2 ].filter(k => k !== axis);
            id.set(key, m.add(fn(p), uv('metal', .1 + .4 * (s[a] + 1), .1 + .4 * (s[b] + 1))));
        }
        return id.get(key);
    };
    const S = [ -1, 1 ];
    for (let k = 0; k < 3; k++) {
        const [a, b] = [ (k + 1) % 3, (k + 2) % 3 ], at = (x, y, z) => {
            const s = [ 0, 0, 0 ];
            s[k] = x;
            s[a] = y;
            s[b] = z;
            return s;
        };
        for (const x of S) {
            const f = [ at(x, -1, -1), at(x, 1, -1), at(x, 1, 1), at(x, -1, 1) ].map(s => v(s, k));
            m.quad(...(x > 0 ? f : f.reverse()));
        }
        for (const y of S)
            for (const z of S) {
                const f = [ v(at(-1, y, z), a), v(at(1, y, z), a), v(at(1, y, z), b), v(at(-1, y, z), b) ];
                m.quad(...(y * z < 0 ? f : f.reverse()));
            }
    }
    for (const x of S)
        for (const y of S)
            for (const z of S) {
                const f = [ 0, 1, 2 ].map(k => v([ x, y, z ], k));
                m.tri(...(x * y * z > 0 ? f : f.reverse()));
            }
    m.close();
};
{
    const {z, y} = L.SHAFT, len = y[1] - y[0], k = h => (y[1] - h) / len;
    turned([ 0, y[1], z ], [ 0, y[0], z ],
        [ [ k(-.3), .56 ], [ k(-1.5), .56 ], [ k(-1.65), .44 ], [ k(-5.4), .4 ], [ k(-6), .44 ], [ k(-6.75), .3 ] ], 10,
        'shaft', (h, u) => [u, h]);
    const GEAR = -6.33, metal = (h, u) => [.08 + .84 * h, .08 + .84 * Math.abs(u * 2 - 1)];
    turned([ 0, GEAR, 20.02 ], [ 0, GEAR, 22.1 ],
        [ [ 0, .12 ], [ .1, .32 ], [ .35, .4 ], [ .72, .34 ], [ .74, .24 ], [ .95, .2 ], [ 1, .08 ] ], 8, 'metal',
        metal);
    box([ -.6, -5.5, 19.98 ], [ .6, -5.38, 22 ], .04, p => [p[0] * (p[2] > 21 ? .6 : 1), p[1], p[2]]);
    box([ -.07, -7.05, 20.35 ], [ .07, -6.5, 21.3 ], .03,
        p => [p[0], p[1], p[1] < -6.8 ? 20.95 + (p[2] - 20.8) * .45 : p[2]]);
    for (let i = 0; i < 3; i++) {
        const w = i / 3 * TAU + .5, cs = Math.cos(w), sn = Math.sin(w);
        box([ -.27, .1, -.035 ], [ .27, .8, .035 ], .02, ([ x, r, h ]) => {
            const turn = 1.05 - .55 * r, a = x * (1.25 - .5 * r) * Math.cos(turn) + h * Math.sin(turn),
                  b = h * Math.cos(turn) - x * Math.sin(turn);
            return [ a * cs - r * sn, GEAR + a * sn + r * cs, 21.76 + b * .6 ];
        });
    }
    // clamp between the housing and the tube
    for (const x of [-1, 1])
        box([ x * .72 - .17, -3.3, 18.95 ], [ x * .72 + .17, -.42, 20.15 ], .06,
            p => [p[0], p[1], p[1] < -2 ? p[2] - .05 : p[2]]);
    box([ -.75, -1.75, 19.35 ], [ .75, -.95, 20.25 ], .06);
    const {from, to, r} = L.RODS;
    for (const x of [-1, 1])
        turned([ x * .1, from[1], from[2] + .3 ], [ x * to[0], to[1], to[2] ], [ [ 0, r * .85 ], [ 1, r * .85 ] ], 8,
            'rod', (h, u) => [h, u]);
    turned([ 0, from[1], from[2] - .02 ], [ 0, from[1], 14 ],
        [ [ 0, .16 ], [ .05, .26 ], [ .5, .29 ], [ .93, .27 ], [ 1, .18 ] ], 10, 'handle', (h, u) => [h, u]);
}

old.verts = verts;
old.faces = faces;
const w = writeObject(old);
for (let e = 0; e < 4; e++)
    c[at + e] = {type : c[at + e].type, raw : w[c[at + e].type]};
fs.writeFileSync(process.argv[2], Buffer.concat(c.map(x => x.raw)));
console.log('trojkaty', faces.length, 'punkty', verts.length, Object.entries(count).map(x => x.join(' ')).join(', '),
    '| strona', SENSE);
