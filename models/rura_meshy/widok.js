// node widok.js out.png CELL "yaw,pitch[,zoom,x,y,z];..." model1 texture1 [model2 texture2 ...] : one row per model, orthographic views at one scale lit with averaged vertex normals; zoom looks at the point x,y,z; BACK=1 paints faces seen from behind magenta
const A = require('../../tools/anim_lib.js'), {load, save, sample} = require('./lib.js');
const [out, cell, views, ...rows] = process.argv.slice(2), V = views.split(';').map(v => v.split(',').map(Number));
const C = +cell, SS = 2, c = C * SS, W = C * V.length, H = C * rows.length / 2;
const pic = {
    w : W,
    h : H,
    c : [ 0, 1, 2 ].map(() => new Float32Array(W * H))
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((x, k) => x - b[k]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = v => {
    const l = Math.hypot(...v) || 1;
    return v.map(x => x / l);
};
const SUN = norm([ .35, .8, .5 ]), cache = {};

const prepare = f => {
    const O = A.load(f), all = O.flatMap(o => o.verts.map(v => v.p));
    const box = [ 0, 1, 2 ].map(k => {
        const l = all.map(p => p[k]);
        return [ Math.min(...l), Math.max(...l) ];
    });
    let vol = 0;
    for (const o of O)
        for (const q of o.faces)
            vol += dot(o.verts[q[0]].p, cross(o.verts[q[1]].p, o.verts[q[2]].p));
    const sign = Math.sign(vol), T = [];
    for (const o of O) {
        const sum = new Map();
        for (const q of o.faces) {
            const [a, b, d] = q.map(i => o.verts[i].p), n = cross(sub(b, a), sub(d, a)).map(x => x * sign);
            for (const i of q) {
                const k = A.key(o.verts[i]);
                sum.set(k, (sum.get(k) || [ 0, 0, 0 ]).map((x, e) => x + n[e]));
            }
        }
        for (const q of o.faces)
            T.push(q.map(i => ({p : o.verts[i].p, uv : o.verts[i].uv, n : norm(sum.get(A.key(o.verts[i])))})));
    }
    return {T, sign, mid : box.map(b => (b[0] + b[1]) / 2), R : Math.hypot(...box.map(b => (b[1] - b[0]) / 2))};
};

for (let row = 0; row < rows.length / 2; row++) {
    const f = rows[row * 2 + 1], t = cache[f] = cache[f] || load(f), M = prepare(rows[row * 2]);
    V.forEach(([ yaw, e, zoom = 1, ...at ], col) => {
        const F = [ Math.sin(yaw) * Math.cos(e), Math.sin(e), Math.cos(yaw) * Math.cos(e) ],
              X = [ Math.cos(yaw), 0, -Math.sin(yaw) ];
        const U = cross(F, X), z = c * .47 / M.R * zoom, look = at.length ? at : M.mid;
        const zb = new Float32Array(c * c).fill(-1e9), id = new Int32Array(c * c).fill(-1);
        const wa = new Float32Array(c * c), wb = new Float32Array(c * c), back = new Uint8Array(M.T.length);
        M.T.forEach((q, n) => {
            const [a, d, g] = q.map(v => {
                const p = sub(v.p, look);
                return [ c / 2 + dot(p, X) * z, c / 2 - dot(p, U) * z, dot(p, F) ];
            });
            const D = (d[1] - g[1]) * (a[0] - g[0]) + (g[0] - d[0]) * (a[1] - g[1]);
            if (Math.abs(D) < 1e-9)
                return;
            back[n] = D * M.sign > 0;
            const x0 = Math.max(0, Math.floor(Math.min(a[0], d[0], g[0]))),
                  x1 = Math.min(c - 1, Math.max(a[0], d[0], g[0]));
            const y0 = Math.max(0, Math.floor(Math.min(a[1], d[1], g[1]))),
                  y1 = Math.min(c - 1, Math.max(a[1], d[1], g[1]));
            const ux = (d[1] - g[1]) / D, uy = (g[0] - d[0]) / D, vx = (g[1] - a[1]) / D, vy = (a[0] - g[0]) / D;
            for (let y = y0; y <= y1; y++)
                for (let x = x0; x <= x1; x++) {
                    const u = ux * (x - g[0]) + uy * (y - g[1]), v = vx * (x - g[0]) + vy * (y - g[1]);
                    if (u < -1e-6 || v < -1e-6 || u + v > 1.000001)
                        continue;
                    const d3 = u * a[2] + v * d[2] + (1 - u - v) * g[2], k = y * c + x;
                    if (d3 <= zb[k])
                        continue;
                    zb[k] = d3;
                    id[k] = n;
                    wa[k] = u;
                    wb[k] = v;
                }
        });
        for (let k = 0; k < c * c; k++) {
            let s = [ 55, 55, 55 ];
            if (id[k] >= 0) {
                const q = M.T[id[k]], w = [ wa[k], wb[k], 1 - wa[k] - wb[k] ],
                      mix = (g, i) => w[0] * q[0][g][i] + w[1] * q[1][g][i] + w[2] * q[2][g][i];
                const n = norm([ mix('n', 0), mix('n', 1), mix('n', 2) ]);
                const h = .55 + .45 * Math.max(0, dot(n, SUN)) + .2 * Math.max(0, dot(n, F));
                const wrap = x => x - Math.floor(x);
                s = process.env.BACK && back[id[k]] ? [ 255, 0, 255 ]
                                                    : sample(t, wrap(mix('uv', 0)) * t.w, wrap(mix('uv', 1)) * t.h)
                                                          .map(x => Math.min(255, 255 * Math.pow(x / 255, .7) * h));
            }
            const to = (row * C + (k / c / SS | 0)) * W + col * C + (k % c / SS | 0);
            pic.c.forEach((p, i) => p[to] += s[i] / SS / SS);
        }
    });
}
save(out, pic);
