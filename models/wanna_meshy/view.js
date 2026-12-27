// node view.js out.png WIDTHxHEIGHT "yaw,pitch,zoom,x,y,z;..." model1 texture1 [model2 texture2 ...] : one row per model, orthographic views; x,y,z is the point in the middle of the picture; BACK=1 paints faces seen from behind magenta, GREY=1 shows the bare shape
const A = require('../../tools/anim_lib.js'), {writePng, loadFloat, clamp, sample} = require('./lib.js');
const [out, cell, views, ...rows] = process.argv.slice(2), VIEWS = views.split(';').map(v => v.split(',').map(Number));
const [C, R] = cell.split('x').map(Number), SS = 3, c = C * SS, r = R * SS;
const W = C * VIEWS.length, H = R * rows.length / 2, px = new Float32Array(W * H * 3);
const {BACK, GREY} = process.env;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => {
    const l = Math.hypot(...v) || 1;
    return v.map(x => x / l);
};
for (let ro = 0; ro < rows.length / 2; ro++) {
    const O = A.load(rows[ro * 2]), t = loadFloat(rows[ro * 2 + 1]);
    const vol = O.reduce((s, o) => s + o.faces.reduce((e, q) => {
        const [a, b, d] = q.map(i => o.verts[i].p);
        return e + dot(a, cross(b, d));
    }, 0), 0), sg = Math.sign(vol);
    // smooth normals of points with the same position; sharp edges stay flat
    const N = O.map(o => {
        const sum = new Map(), key = i => o.verts[i].p.join();
        const flat = o.faces.map(q => {
            const [a, b, d] = q.map(i => o.verts[i].p);
            const n = cross(b.map((x, k) => x - a[k]), d.map((x, k) => x - a[k])).map(x => x * sg);
            q.forEach(i => {
                const s = sum.get(key(i)) || [ 0, 0, 0 ];
                sum.set(key(i), s.map((x, k) => x + n[k]));
            });
            return unit(n);
        });
        return o.faces.map((q, f) => q.map(i => {
            const n = unit(sum.get(key(i)));
            return dot(n, flat[f]) > .8 ? n : flat[f];
        }));
    });
    VIEWS.forEach(([ y, e, zoom, ...mid ], vi) => {
        const Fw = [ Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e) ];
        const X = [ Math.cos(y), 0, -Math.sin(y) ], U = cross(Fw, X);
        const light = unit(Fw.map((v, k) => v * .55 + U[k] * .75 - X[k] * .5));
        const z = c / 48 * zoom, zb = new Float32Array(c * r).fill(-1e9), im = new Float32Array(c * r * 3).fill(48);
        const rgb = [ 0, 0, 0 ];
        O.forEach((o, oi) => {
            const P = o.verts.map(v => {
                const p = v.p.map((x, k) => x - mid[k]);
                return [ c / 2 + dot(p, X) * z, r / 2 - dot(p, U) * z, dot(p, Fw) ];
            });
            o.faces.forEach((q, fi) => {
                const [a, d, g] = q.map(i => P[i]), u = q.map(i => o.verts[i].uv), n = N[oi][fi];
                const D = (d[1] - g[1]) * (a[0] - g[0]) + (g[0] - d[0]) * (a[1] - g[1]);
                if (Math.abs(D) < 1e-9)
                    return;
                const y1 = Math.min(r - 1, Math.max(a[1], d[1], g[1])),
                      x1 = Math.min(c - 1, Math.max(a[0], d[0], g[0]));
                for (let yy = Math.max(0, Math.floor(Math.min(a[1], d[1], g[1]))); yy <= y1; yy++)
                    for (let xx = Math.max(0, Math.floor(Math.min(a[0], d[0], g[0]))); xx <= x1; xx++) {
                        const b1 = ((d[1] - g[1]) * (xx - g[0]) + (g[0] - d[0]) * (yy - g[1])) / D;
                        const b2 = ((g[1] - a[1]) * (xx - g[0]) + (a[0] - g[0]) * (yy - g[1])) / D, b3 = 1 - b1 - b2;
                        if (b1 < 0 || b2 < 0 || b3 < 0)
                            continue;
                        const Z = b1 * a[2] + b2 * d[2] + b3 * g[2], k = yy * c + xx;
                        if (Z <= zb[k])
                            continue;
                        zb[k] = Z;
                        const nn = unit([ 0, 1, 2 ].map(j => b1 * n[0][j] + b2 * n[1][j] + b3 * n[2][j]));
                        const h = .72 + .5 * Math.max(0, dot(nn, light));
                        const uv = [ 0, 1 ].map(j => b1 * u[0][j] + b2 * u[1][j] + b3 * u[2][j]);
                        sample(t, uv[0] * t.w, uv[1] * t.h, rgb);
                        for (let j = 0; j < 3; j++) {
                            const v = GREY ? 120 : 255 * Math.pow(rgb[j] / 255, .8);
                            im[k * 3 + j] = BACK && dot(cross(d.map((s, i) => s - a[i]), g.map((s, i) => s - a[i])),
                                                        [ 0, 0, -sg ]) < 0
                                                ? [ 255, 0, 255 ][j]
                                                : clamp(v * h, 0, 255);
                        }
                    }
            });
        });
        for (let yy = 0; yy < R; yy++)
            for (let xx = 0; xx < C; xx++)
                for (let j = 0; j < 3; j++) {
                    let s = 0;
                    for (let q = 0; q < SS * SS; q++)
                        s += im[((yy * SS + (q / SS | 0)) * c + xx * SS + q % SS) * 3 + j];
                    px[((ro * R + yy) * W + vi * C + xx) * 3 + j] = s / SS / SS;
                }
    });
}
writePng(out, W, H, px);
