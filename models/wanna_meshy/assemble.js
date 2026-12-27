// node assemble.js texture.png out.msh : builds the basin as closed solids (body with rim, plates and liquid surface; bolts) around the walls of the original, with its single bone
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js');
const L = require('./layout.js'), {loadFloat, clamp, smooth, lum, blur} = require('./lib.js'), {BOX} = L;
const [texture, out] = process.argv.slice(2), GRID = [ 42, 22 ];
const c = readChunks(fs.readFileSync('../orig_all/wanna.msh')), at = c.findIndex(x => x.type === 4);
const O = parseObject(c[at].raw, c[at + 1].raw, c[at + 2].raw, c[at + 3].raw), bone = O.verts[0].w[0][0];

const V = [], F = [];
const vol = (V, F) => F.reduce((e, t) => {
    const [x, y, z] = t.map(i => V[i].p);
    return e + x[0] * (y[1] * z[2] - y[2] * z[1]) + x[1] * (y[2] * z[0] - y[0] * z[2]) +
           x[2] * (y[0] * z[1] - y[1] * z[0]);
}, 0), sign = Math.sign(vol(O.verts, O.faces));
// adds a closed solid turned the same way as the original; tri takes [position, uv] corners
const solid = make => {
    const v = [], f = [], id = new Map();
    const add = ([ q, uv ]) => {
        // whole steps, so that points shared by two walls stay identical after rounding to 32 bits
        const p = q.map(x => Math.round(x * 8192) / 8192);
        const k = [...p, ...uv ].map(x => x.toFixed(6)).join();
        if (!id.has(k))
            id.set(k, v.push({p, uv, w : [ [ bone, 100 ] ]}) - 1);
        return id.get(k);
    };
    make((a, b, c) => f.push([ add(a), add(b), add(c) ]));
    if (Math.sign(vol(v, f)) !== sign)
        f.forEach(t => t.reverse());
    const n = V.length;
    V.push(...v);
    F.push(...f.map(t => t.map(i => i + n)));
};

// Height of the original top. Its flat triangles are rounded, then pulled back towards the height of the original
// vertices. The liquid never sinks below CALM, and the bump of the head is lowered to HEAD so that the chest stays the
// highest and the slope behind the head is gentle.
const CALM = 10, HEAD = 11.2;
const STEP = .2, HX = Math.round(L.long / STEP) + 1, HZ = Math.round(L.short / STEP) + 1;
const up =
    O.faces.map(t => t.map(i => O.verts[i].p))
        .filter(t => Math.max(...t.map(p => p[1])) > BOX.y[0] + 1 && Math.min(...t.map(p => p[1])) > BOX.y[0] + 1);
const original = (x, z) => {
    let best = -1e9;
    for (const [a, b, d] of up) {
        const A = (b[2] - d[2]) * (a[0] - d[0]) + (d[0] - b[0]) * (a[2] - d[2]);
        if (Math.abs(A) < 1e-9)
            continue;
        const i = ((b[2] - d[2]) * (x - d[0]) + (d[0] - b[0]) * (z - d[2])) / A;
        const j = ((d[2] - a[2]) * (x - d[0]) + (a[0] - d[0]) * (z - d[2])) / A;
        if (Math.min(i, j, 1 - i - j) > -1e-6)
            best = Math.max(best, i * a[1] + j * b[1] + (1 - i - j) * d[1]);
    }
    return best;
};
let field = new Float32Array(HX * HZ);
for (let k = 0; k < field.length; k++)
    field[k] = original(BOX.x[0] + clamp((k % HX) * STEP, .001, L.long - .001),
        BOX.z[0] + clamp((k / HX | 0) * STEP, .001, L.short - .001));
field = blur(field.map(y => Math.max(CALM, y)), HX, HZ, 1, .9 / STEP);
const heightAt = (x, z) => {
    const u = clamp((x - BOX.x[0]) / STEP, 0, HX - 1.001), v = clamp((z - BOX.z[0]) / STEP, 0, HZ - 1.001);
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * HX + i;
    return (field[k] * (1 - a) + field[k + 1] * a) * (1 - b) + (field[k + HX] * (1 - a) + field[k + HX + 1] * a) * b;
};
const knots = O.verts.map(v => v.p)
                  .filter(p => Math.min(p[0] - BOX.x[0], BOX.x[1] - p[0], p[2] - BOX.z[0], BOX.z[1] - p[2]) > 1)
                  .map(p => [p[0], p[0] > 15 ? Math.min(HEAD, Math.max(CALM, p[1])) : Math.max(CALM, p[1]), p[2]]);
for (let n = 0; n < 6; n++) {
    const miss = knots.map(p => p[1] - heightAt(p[0], p[2]));
    for (let k = 0; k < field.length; k++) {
        const x = BOX.x[0] + (k % HX) * STEP, z = BOX.z[0] + (k / HX | 0) * STEP;
        let s = 0, w = .35;
        knots.forEach((p, i) => {
            const e = Math.exp(-((x - p[0]) ** 2 + (z - p[2]) ** 2) / 2 / 1.96);
            s += e * miss[i];
            w += e;
        });
        field[k] += s / w;
    }
}

// slight relief from the brightness of the picture: bones a little higher than the liquid around them
const tex = loadFloat(texture), RT = 8, R = {
    w : L.TOP.w / RT | 0,
    h : L.TOP.hgt / RT | 0
},
      RELIEF = .1;
const light = new Float32Array(R.w * R.h);
for (let y = 0; y < R.h * RT; y++)
    for (let x = 0; x < R.w * RT; x++)
        light[(y / RT | 0) * R.w + (x / RT | 0)] += lum(tex.m, (L.TOP.y + y) * L.W + L.TOP.x + x) / RT / RT;
const near = blur(light, R.w, R.h, 1, .4 * L.T / RT), far = blur(light, R.w, R.h, 1, 1.7 * L.T / RT);
const [X0, X1] = [ BOX.x[0] + L.LIP, BOX.x[1] - L.LIP ], [ Z0, Z1 ] = [ BOX.z[0] + L.LIP, BOX.z[1] - L.LIP ];
const PEAK = Math.max(...O.verts.map(v => v.p[1]));
const surface = (x, z) => {
    const d = Math.min(x - X0, X1 - x, z - Z0, Z1 - z), k = smooth(d, 0, 1.3);
    const [u, v] = L.topUv([ x, 0, z ]);
    const i = clamp(Math.floor((v * L.W - L.TOP.y) / RT), 0, R.h - 1) * R.w +
              clamp(Math.floor((u * L.W - L.TOP.x) / RT), 0, R.w - 1);
    const y =
        L.EDGE_Y * (1 - k) + heightAt(x, z) * k + clamp((near[i] - far[i]) / 25, -1, 1) * RELIEF * smooth(d, .8, 2);
    return Math.min(PEAK, y);
};

// rings of the body from the bottom up: offset from the walls of the original, height, corner radius
const RINGS = [
    [ L.BAND_OUT - .06, BOX.y[0], .14 ], [ L.BAND_OUT, BOX.y[0] + .06, .2 ], [ L.BAND_OUT, L.BAND_TOP - .06, .2 ],
    [ L.BAND_OUT - .05, L.BAND_TOP, .15 ], [ 0, L.BAND_TOP, .12 ], [ 0, L.BAND_TOP + .2, .12 ],
    [ 0, (L.BAND_TOP + L.RIM_LOW) / 2, .12 ], [ 0, L.RIM_LOW - .2, .12 ], [ 0, L.RIM_LOW, .12 ],
    [ L.RIM_OUT - .06, L.RIM_LOW, .56 ], [ L.RIM_OUT, L.RIM_LOW + .06, .62 ], [ L.RIM_OUT, BOX.y[1] - .12, .62 ],
    [ L.RIM_OUT - .12, BOX.y[1], .5 ], [ L.RIM_OUT - .3, BOX.y[1], .35 ], [ -L.RIM_IN + .15, BOX.y[1], .1 ],
    [ -L.RIM_IN, BOX.y[1], .08 ], [ -L.RIM_IN - .04, BOX.y[1] - .1, .06 ]
];
const RIM_TOP = 11, ARC = 2, HOLD = .15, names = Object.keys(L.WALLS);
// The part of a ring that belongs to one wall, from the middle of one corner to the middle of the next, with split points
// between the two corners. On top the points stand where the scale of topUv changes, so that the picture is not bent.
const part = (f, i, split) => {
    const [o, y, r] = RINGS[i];
    const pts = [], put = (a, inward) => {
        const p = [ 0, y, 0 ], ax = [ 'x', 'y', 'z' ];
        p[f.h[0]] = f.h[1] > 0 ? BOX[ax[f.h[0]]][0] + a : BOX[ax[f.h[0]]][1] - a;
        p[f.n[0]] = f.n[1] > 0 ? BOX[ax[f.n[0]]][1] + o - inward : BOX[ax[f.n[0]]][0] - o + inward;
        pts.push(p);
    };
    for (let i = 0; i <= ARC; i++) {
        const t = Math.PI / 4 * (1 - i / ARC);
        put(-o + r - Math.sin(t) * r, r - Math.cos(t) * r);
    }
    const end = -o + r, stops = i > RIM_TOP ? [ Math.max(end + .05, L.RIM_IN), L.LIP ] : [ end + HOLD, L.LIP ];
    for (const a of stops)
        put(a, 0);
    for (let k = 1; k < split; k++)
        put(L.LIP + (f.len - 2 * L.LIP) * k / split, 0);
    for (const a of stops.reverse())
        put(f.len - a, 0);
    for (let i = 0; i <= ARC; i++) {
        const t = Math.PI / 4 * i / ARC;
        put(f.len + o - r + Math.sin(t) * r, r - Math.cos(t) * r);
    }
    return pts;
};
solid(tri => {
    const top = p => [p, L.topUv(p)];
    const split = f => f.len > 30 ? 4 : 2;
    const quad = (a, b, c, d) => {
        tri(a, b, c);
        tri(a, c, d);
    };
    for (const name of names) {
        const f = L.WALLS[name], all = RINGS.map((_, i) => part(f, i, split(f)));
        for (let i = 1; i < all.length; i++) {
            const uv = i <= RIM_TOP ? p => [p, L.wallUv(f, p)] : top;
            for (let k = 1; k < all[i].length; k++)
                quad(uv(all[i - 1][k - 1]), uv(all[i - 1][k]), uv(all[i][k]), uv(all[i][k - 1]));
        }
        // foot of the inner wall: the ring has fewer points than the edge of the grid
        const ring = all[all.length - 1], along = p => L.along(f, p), edge = [];
        const n = GRID[f.h[0] ? 1 : 0], [ a0, a1 ] = [ L.LIP, f.len - L.LIP ];
        for (let i = 0; i <= n; i++) {
            const p = [ 0, L.EDGE_Y, 0 ], e = f.h[1] > 0 ? i / n : 1 - i / n;
            p[f.h[0]] = f.h[0] ? Z0 + (Z1 - Z0) * e : X0 + (X1 - X0) * e;
            p[f.n[0]] = f.n[0] ? (f.n[1] > 0 ? Z1 : Z0) : (f.n[1] > 0 ? X1 : X0);
            edge.push(p);
        }
        let i = 0, j = 0;
        while (i < ring.length - 1 || j < n) {
            const next = i < ring.length - 1 ? along(ring[i + 1]) : 1e9,
                  step = j < n ? a0 + (a1 - a0) * (j + 1) / n : 1e9;
            const s =
                i < ring.length - 1 ? (next - along(ring[0])) / (along(ring[ring.length - 1]) - along(ring[0])) : 2;
            if (j < n && (step - a0) / (a1 - a0) <= s) {
                tri(top(ring[i]), top(edge[j + 1]), top(edge[j]));
                j++;
            } else {
                tri(top(ring[i]), top(ring[i + 1]), top(edge[j]));
                i++;
            }
        }
    }
    const P = [];
    for (let j = 0; j <= GRID[1]; j++)
        for (let i = 0; i <= GRID[0]; i++) {
            const x = X0 + (X1 - X0) * i / GRID[0], z = Z0 + (Z1 - Z0) * j / GRID[1];
            const rim = !i || !j || i === GRID[0] || j === GRID[1];
            P.push(top([ x, rim ? L.EDGE_Y : surface(x, z), z ]));
        }
    for (let j = 0; j < GRID[1]; j++)
        for (let i = 0; i < GRID[0]; i++) {
            const k = j * (GRID[0] + 1) + i, a = P[k], b = P[k + 1], c = P[k + GRID[0] + 2], d = P[k + GRID[0] + 1];
            // the diagonal that bends less
            if (Math.abs(a[0][1] - c[0][1]) < Math.abs(b[0][1] - d[0][1])) {
                tri(a, c, b);
                tri(a, d, c);
            } else {
                tri(a, d, b);
                tri(b, d, c);
            }
        }
    const loop = names.flatMap(n => part(L.WALLS[n], 0, split(L.WALLS[n])).slice(0, -1)), B = L.BOTTOM;
    const flat = p => [p, [
        (B.x + (p[0] - BOX.x[0] + 1) / (L.long + 2) * B.w) / L.W,
        (B.y + (p[2] - BOX.z[0] + 1) / (L.short + 2) * B.hgt) / L.W
    ]];
    const mid = flat([ (BOX.x[0] + BOX.x[1]) / 2, BOX.y[0], 0 ]);
    loop.forEach((p, i) => tri(mid, flat(loop[(i + 1) % loop.length]), flat(p)));
});

let bolts = 0;
for (const f of Object.values(L.WALLS)) {
    const n = f.plates * L.PLATE_BOLTS, SIDES = 8, y = (BOX.y[0] + L.BAND_TOP) / 2, ax = [ 'x', 'y', 'z' ];
    for (let i = 0; i < n; i++) {
        const a0 = (i + .5) * f.len / n, S = L.BOLTS[bolts++ % 4];
        const place = (r, t, o) => {
            const u = Math.cos(t) * r, v = Math.sin(t) * r, p = [ 0, y + v, 0 ];
            p[f.h[0]] = f.h[1] > 0 ? BOX[ax[f.h[0]]][0] + a0 + u : BOX[ax[f.h[0]]][1] - a0 - u;
            p[f.n[0]] = f.n[1] > 0 ? BOX[ax[f.n[0]]][1] + o : BOX[ax[f.n[0]]][0] - o;
            const k = .3 / L.BOLT_R;
            return [ p, [ (S.x + (.5 + u * k) * S.w) / L.W, (S.y + (.5 - v * k) * S.hgt) / L.W ] ];
        };
        solid(tri => {
            const ring = (r, o) => Array.from({length : SIDES}, (_, k) => place(r, (k + .5) / SIDES * 2 * Math.PI, o));
            const a = ring(L.BOLT_R, L.BAND_OUT - .04), b = ring(L.BOLT_R * .86, L.BAND_OUT + .12),
                  tip = place(0, 0, L.BOLT_OUT);
            for (let k = 0; k < SIDES; k++) {
                const q = (k + 1) % SIDES;
                tri(a[k], a[q], b[k]);
                tri(a[q], b[q], b[k]);
                tri(b[k], b[q], tip);
                if (k > 1)
                    tri(a[0], a[k], a[k - 1]);
            }
        });
    }
}
O.verts = V;
O.faces = F;
const w = writeObject(O);
for (let e = 0; e < 4; e++)
    c[at + e] = {type : c[at + e].type, raw : w[c[at + e].type]};
fs.writeFileSync(out, Buffer.concat(c.map(x => x.raw)));
console.log(out, 'trojkaty', F.length, 'punkty', V.length, 'sruby', bolts);
