// node widok.js out.png WIDTH HEIGHT "yaw,pitch[,zoom,x,y,z];..." model1.msh texture1 [model2 texture2 ...] : one row per model, straight views at one scale (zoom 1 = whole machine, x,y,z = point in the middle), light on welded normals as in the game; BACK=1 paints faces seen from behind magenta
const A = require('../../tools/anim_lib.js'), {readPng, save, sample} = require('./lib.js');
const [out, width, height, views, ...rows] = process.argv.slice(2), CW = +width, CH = +height, SS = 3, w = CW * SS,
                                  h = CH * SS, VIEWS = views.split(';').map(v => v.split(',').map(Number)),
                                  n = rows.length / 2, W = CW * VIEWS.length, H = CH * n, px = Buffer.alloc(W * H * 3);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => a.map(x => x / (Math.hypot(...a) || 1));
const LIGHT = unit([ -.55, .75, .5 ]);
for (let row = 0; row < n; row++) {
    const O = A.load(rows[row * 2]), t = readPng(rows[row * 2 + 1]);
    const cross = (o, f) => {
        const [a, b, c] = f.map(i => o.verts[i].p), p = b.map((x, i) => x - a[i]), q = c.map((x, i) => x - a[i]);
        return [ p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0] ];
    };
    const sign =
              Math.sign(O.reduce((s, o) => s + o.faces.reduce((r, f) => r + dot(cross(o, f), o.verts[f[0]].p), 0), 0)),
          sum = new Map();
    for (const o of O)
        for (const f of o.faces) {
            const c = cross(o, f);
            for (const i of f) {
                const k = A.key(o.verts[i]), s = sum.get(k) || [ 0, 0, 0 ];
                sum.set(k, s.map((x, g) => x + c[g] * sign));
            }
        }
    VIEWS.forEach(([ y, e, zoom = 1, X0 = 0, Y0 = 13.6, Z0 = 0 ], col) => {
        const F = [ Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e) ],
              R = [ Math.cos(y), 0, -Math.sin(y) ],
              U = [ F[1] * R[2] - F[2] * R[1], F[2] * R[0] - F[0] * R[2], F[0] * R[1] - F[1] * R[0] ],
              z = h / 43 * zoom, depth = new Float32Array(w * h).fill(-1e9), im = new Float32Array(w * h * 3).fill(52),
              light = unit(LIGHT.map((x, i) => x + F[i] * .9));
        for (const o of O) {
            const P = o.verts.map(v => {
                const p = [ v.p[0] - X0, v.p[1] - Y0, v.p[2] - Z0 ];
                return [ w / 2 + dot(p, R) * z, h / 2 - dot(p, U) * z, dot(p, F) ];
            }),
                  N = o.verts.map(v => .5 + .62 * Math.max(0, dot(unit(sum.get(A.key(v))), light)));
            for (const f of o.faces) {
                const [a, b, c] = f.map(i => P[i]), q = f.map(i => o.verts[i].uv), l = f.map(i => N[i]),
                             D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
                if (Math.abs(D) < 1e-9)
                    continue;
                const bad = process.env.BACK && dot(cross(o, f), F) * sign < 0;
                for (let yy = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
                     yy <= Math.min(h - 1, Math.max(a[1], b[1], c[1])); yy++)
                    for (let xx = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
                         xx <= Math.min(w - 1, Math.max(a[0], b[0], c[0])); xx++) {
                        const u = ((b[1] - c[1]) * (xx - c[0]) + (c[0] - b[0]) * (yy - c[1])) / D,
                              v = ((c[1] - a[1]) * (xx - c[0]) + (a[0] - c[0]) * (yy - c[1])) / D, s = 1 - u - v,
                              k = yy * w + xx;
                        if (u < 0 || v < 0 || s < 0)
                            continue;
                        const d = u * a[2] + v * b[2] + s * c[2];
                        if (d <= depth[k])
                            continue;
                        depth[k] = d;
                        const m = x => x - Math.floor(x), g = u * l[0] + v * l[1] + s * l[2],
                              r = sample(t, m(u * q[0][0] + v * q[1][0] + s * q[2][0]) * t.w,
                                  m(u * q[0][1] + v * q[1][1] + s * q[2][1]) * t.h);
                        for (let j = 0; j < 3; j++)
                            im[k * 3 + j] = bad ? [ 255, 0, 255 ][j] : Math.min(255, 255 * (r[j] / 255) ** .75 * g);
                    }
            }
        }
        for (let yy = 0; yy < CH; yy++)
            for (let xx = 0; xx < CW; xx++)
                for (let j = 0; j < 3; j++) {
                    let s = 0;
                    for (let q = 0; q < SS * SS; q++)
                        s += im[((yy * SS + (q / SS | 0)) * w + xx * SS + q % SS) * 3 + j];
                    px[((row * CH + yy) * W + col * CW + xx) * 3 + j] = s / SS / SS;
                }
    });
}
save(out, W, H, px);
