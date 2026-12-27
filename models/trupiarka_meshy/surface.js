const L = require('./layout.js'), A = require('../../tools/anim_lib.js');
const {X, Z, R, EDGE_Y, TOP_Y, CORNER, LOOP, PARTS, DX, DZ} = L;

// Scale of the Meshy table: its table edges land on the edges of the original one.
const KX = 21.59, KZ = 26.54, KY = 24.5, MX = .72, FLAT = .372, FAR = 6, LEG_OUT = .8;
const gx = x => (x - MX) / KX, gz = z => z / KZ, EDGE_G = FLAT - R / KY;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (x, a, b) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
};
// How far folds may leave the flat side: outwards (box of the original + 0.5) and inwards, per side.
const OUT = [ .5, .7, .9, .7 ], IN = [ .9, 1.1, .6, 1.1 ];
const squeeze = (e, side) => {
    const m = e > 0 ? OUT[side] : IN[side];
    return m * Math.tanh(e / m);
};
// Thick folds of the corners: middle (0..1 of the turn), width and height of the main one, then a second one.
const FOLDS = {
    1 : [ [ .47, .24, 1.25 ], [ -.3, .22, -.45 ], [ 1.3, .28, -.7 ], [ 1.95, .24, .4 ] ],
    3 : [ [ .55, .25, 1.2 ], [ -.35, .28, -.75 ], [ -1, .25, .35 ], [ 1.4, .25, -.4 ] ],
    5 : [ [ .42, .22, 1.2 ], [ -.35, .24, -.4 ], [ 1.25, .27, -.7 ], [ 1.9, .22, .35 ] ],
    7 : [ [ .53, .24, 1.25 ], [ -.28, .27, -.7 ], [ -.95, .22, .4 ], [ 1.3, .22, -.45 ] ]
};
const bell = (x, m, w) => Math.exp(-((x - m) ** 2) / 2 / w / w);

const blurLoop = (a, n, sigma) => {
    const r = Math.ceil(sigma * 3), g = Array.from({length : r + 1}, (_, d) => Math.exp(-d * d / 2 / sigma / sigma));
    const o = new Float64Array(a.length);
    for (let y = 0; y < a.length / n; y++)
        for (let i = 0; i < n; i++) {
            let s = 0, w = 0;
            for (let d = -r; d <= r; d++) {
                s += g[Math.abs(d)] * a[y * n + (i + d + n * 4) % n];
                w += g[Math.abs(d)];
            }
            o[y * n + i] = s / w;
        }
    return o;
};
const blurSheet = (a, w, h, sx, sy) => {
    let s = a;
    for (const [d, len, step, lines, sg] of [[ 1, w, w, h, sx ], [ w, h, 1, w, sy ]]) {
        const r = Math.ceil(sg * 3), o = new Float64Array(a.length);
        for (let l = 0; l < lines; l++)
            for (let i = 0; i < len; i++) {
                let v = 0, k = 0;
                for (let j = Math.max(0, i - r); j <= Math.min(len - 1, i + r); j++) {
                    const g = Math.exp(-((i - j) ** 2) / 2 / sg / sg);
                    v += g * s[l * step + j * d];
                    k += g;
                }
                o[l * step + i * d] = v / k;
            }
        s = o;
    }
    return s;
};
const lerp2 = (a, w, x, y, h, loop) => {
    const i = Math.floor(x), j = Math.max(0, Math.min(h - 2, Math.floor(y))), fx = x - i,
          fy = Math.max(0, Math.min(1, y - j));
    const c = k => loop ? (k + w * 4) % w : Math.max(0, Math.min(w - 1, k)), p = c(i), q = c(i + 1);
    return (a[j * w + p] * (1 - fx) + a[j * w + q] * fx) * (1 - fy) +
           (a[(j + 1) * w + p] * (1 - fx) + a[(j + 1) * w + q] * fx) * fy;
};

module.exports = glb => {
    const cast = require('./raycast.js')(glb);
    const down = (x, z) => cast([ gx(x), 1, gz(z) ], [ 0, -1, 0 ]);
    // Rows of the skirt: q 0..1 turns over the edge, 1..2 hangs down to the hem.
    const aim = (s, q, hemG) => {
        const o = L.outline(s), w = Math.PI / 2 * Math.max(0, 1 - q), y = EDGE_G + (hemG - EDGE_G) * Math.max(0, q - 1);
        const d = [ o.n[0] * Math.cos(w) / KX, Math.sin(w) / KY, o.n[1] * Math.cos(w) / KZ ];
        const p = [ gx(o.c[0]), y, gz(o.c[1]) ];
        return cast(p.map((v, k) => v + d[k] * FAR), d.map(v => -v));
    };

    const N = Math.round(LOOP / .1), ARCS = 16, HANGS = 48, ROWS = ARCS + HANGS + 1, S = i => i / N * LOOP;
    const rowQ = j => j <= ARCS ? j / ARCS : 1 + (j - ARCS) / HANGS;
    // Distance along a side to the nearest corner of the table; the corners themselves give 0.
    const inside = s => {
        const o = L.outline(s);
        return o.corner ? 0 : Math.min(o.k, 1 - o.k) * PARTS[o.part].len;
    };
    const hemG = Float64Array.from({length : N}, (_, i) => {
        const o = L.outline(S(i));
        if (inside(S(i)) < 1.6)
            return NaN;
        const p = [ gx(o.c[0]), 0, gz(o.c[1]) ], d = [ o.n[0] / KX, 0, o.n[1] / KZ ];
        for (let y = .2; y > -.4; y -= .002) {
            const h = cast([ p[0] + d[0] * FAR, y, p[2] + d[2] * FAR ], d.map(v => -v));
            if (!h || FAR - h.d < LEG_OUT)
                return y + .006;
        }
        return NaN;
    });
    for (let i = 0; i < N; i++) {
        if (!Number.isNaN(hemG[i]) || Number.isNaN(hemG[(i + N - 1) % N]))
            continue;
        let n = 1;
        while (Number.isNaN(hemG[(i + n) % N]))
            n++;
        const a = hemG[(i + N - 1) % N], b = hemG[(i + n) % N];
        for (let k = 0; k < n; k++)
            hemG[(i + k) % N] = a + (b - a) * (k + 1) / (n + 1);
    }
    const hemSoft = blurLoop(hemG, N, 3);
    const hemOf = s => {
        const x = L.wrap(s) / LOOP * N, i = Math.floor(x);
        return hemSoft[i % N] * (1 - x + i) + hemSoft[(i + 1) % N] * (x - i);
    };

    const raw = new Float64Array(N * ROWS);
    for (let j = 0; j < ROWS; j++) {
        const row = Float64Array.from({length : N}, (_, i) => {
            if (inside(S(i)) < 1.2)
                return NaN;
            const h = aim(S(i), rowQ(j), hemG[i]), r = h ? FAR - h.d : NaN;
            return r > LEG_OUT ? r : NaN;
        });
        for (let i = 0; i < N; i++) {
            if (!Number.isNaN(row[i]) || Number.isNaN(row[(i + N - 1) % N]))
                continue;
            let n = 1;
            while (Number.isNaN(row[(i + n) % N]))
                n++;
            const a = row[(i + N - 1) % N], b = row[(i + n) % N];
            for (let k = 0; k < n; k++)
                row[(i + k) % N] = a + (b - a) * (k + 1) / (n + 1);
        }
        raw.set(row, j * N);
    }
    const wide = blurLoop(raw, N, 55), E = new Float64Array(N * ROWS),
          near = Float64Array.from({length : N}, (_, i) => smooth(inside(S(i)), 1.4, 5.2));
    for (let j = 0; j < ROWS; j++)
        for (let i = 0; i < N; i++) {
            const o = L.outline(S(i));
            let e = (raw[j * N + i] - wide[j * N + i]) * near[i];
            if (!o.corner)
                e = squeeze(e, o.part / 2);
            E[j * N + i] = e;
        }

    const orig = A.load('../orig_all/trupiarka.msh')[4];
    const origTop = (x, z) => {
        let best = -99;
        for (const f of orig.faces) {
            const [a, b, c] = f.map(i => orig.verts[i].p),
                         D = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
            if (Math.abs(D) < 1e-9)
                continue;
            const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / D,
                  v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / D;
            if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6)
                best = Math.max(best, u * a[1] + v * b[1] + (1 - u - v) * c[1]);
        }
        return best;
    };
    const G = .15, TW = Math.round(DX / G) + 1, TH = Math.round(DZ / G) + 1, tx = i => X[0] + DX * i / (TW - 1),
          tz = j => Z[0] + DZ * j / (TH - 1);
    const grid = f => Float64Array.from({length : TW * TH}, (_, k) => f(tx(k % TW), tz(k / TW | 0)));
    const meshy = grid((x, z) => (1 - down(x, z).d) * KY), slow = blurSheet(meshy, TW, TH, 3 / G, 2.4 / G);
    const body =
        blurSheet(grid((x, z) => origTop(Math.max(-16.8, Math.min(17.8, x)), Math.max(-7.6, Math.min(7.6, z)))), TW, TH,
            1.5 / G, 1.3 / G);
    const crease = meshy.map((y, i) => y - slow[i]), tall = Float64Array.from(body, (y, i) => y + crease[i]);
    const most = Math.max(...tall), k = (L.TOP_MAX - TOP_Y) / (most - TOP_Y);
    tall.forEach((y, i) => tall[i] = y > TOP_Y ? TOP_Y + (y - TOP_Y) * k : y);
    const at = (a, x, z) => lerp2(a, TW, (x - X[0]) / DX * (TW - 1), (z - Z[0]) / DZ * (TH - 1), TH, false);
    const top = (x, z) => at(tall, x, z);
    const row = q => q <= 1 ? q * ARCS : ARCS + (q - 1) * HANGS;
    const push = (a, s, q) => lerp2(a, N, L.wrap(s) / LOOP * N, row(q), ROWS, true);

    // the folds of a corner run out into the neighbouring sides
    const gathers = (s, f) => {
        const grow = clamp((EDGE_Y - L.hem(s)) * f / 5, 0, 1) ** .7;
        let e = 0;
        for (const [part, list] of Object.entries(FOLDS)) {
            const d = L.wrap(s - PARTS[part].s + 8) - 8;
            if (d < CORNER + 8)
                for (const [m, w, a] of list)
                    e += a * grow * bell(d / CORNER, m, w);
        }
        return e;
    };
    const outward = (s, f) => {
        const o = L.outline(s);
        let e = push(E, s, 1 + f);
        if (!o.corner) {
            const leg = o.n[1] ? smooth(2.6 - Math.min(Math.abs(o.c[0] - 15.92), Math.abs(o.c[0] + 15.79)), 0, 1.2) : 0;
            const least = o.part === 0 ? -.15 : -.45;
            if (leg && e < least)
                e += (least - e) * leg;
        }
        e += gathers(s, f);
        // the sheet stays within half a unit of the box of the original
        const over = (v, m) => v > m - .4 ? m - .4 + .4 * Math.tanh((v - m + .4) / .4) : v;
        const lim = [ 0, 1 ].map(k => {
            const w = Math.abs(o.n[k]),
                  free = [ o.n[0] > 0 ? 20.2 - X[1] : X[0] + 18.75, o.n[1] > 0 ? 10.18 - Z[1] : 10.8 + Z[0] ][k];
            return w < .05 ? 99 : free / w;
        });
        return over(R + e, Math.min(...lim));
    };
    const position = (s, q) => {
        const o = L.outline(s);
        if (q >= 1) {
            const f = q - 1, r = outward(s, f);
            return [ o.c[0] + o.n[0] * r, EDGE_Y - (EDGE_Y - L.hem(s)) * f, o.c[1] + o.n[1] * r ];
        }
        const w = Math.PI / 2 * (1 - q), c = Math.cos(w), v = Math.sin(w), p = .8;
        const a = outward(s, 0), b = top(...o.c) - EDGE_Y,
              extra = push(E, s, q) - c * push(E, s, 1) - v * push(E, s, 0);
        const g = extra * Math.sin(2 * w) ** 2, u = c ** p, h = a * u + g * c;
        // carries the slope of the top over the outline
        const slope = (top(o.c[0] - o.n[0] * .5, o.c[1] - o.n[1] * .5) - top(...o.c)) / .5;
        return [ o.c[0] + o.n[0] * h, EDGE_Y + b * v ** p + g * v - slope * a * u * (1 - u), o.c[1] + o.n[1] * h ];
    };
    return {cast : {down, side : (s, q) => aim(s, q, hemOf(s))}, top, position, outward, gathers, inside, blurSheet};
};
