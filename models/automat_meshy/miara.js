// colours of a texture on the pixels that a model really uses
const A = require('../../tools/anim_lib.js'), {step, lum} = require('./lib.js');

const used = (t, file) => {
    const m = new Uint8Array(t.w * t.h);
    for (const o of A.load(file))
        for (const f of o.faces) {
            const [p, q, r] = f.map(i => [o.verts[i].uv[0] * t.w - .5, o.verts[i].uv[1] * t.h - .5]),
                         S = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1]);
            if (Math.abs(S) < 1e-9)
                continue;
            for (let y = Math.max(0, Math.ceil(Math.min(p[1], q[1], r[1])));
                 y <= Math.min(t.h - 1, Math.max(p[1], q[1], r[1])); y++)
                for (let x = Math.max(0, Math.ceil(Math.min(p[0], q[0], r[0])));
                     x <= Math.min(t.w - 1, Math.max(p[0], q[0], r[0])); x++) {
                    const u = ((q[1] - r[1]) * (x - r[0]) + (r[0] - q[0]) * (y - r[1])) / S,
                          v = ((r[1] - p[1]) * (x - r[0]) + (p[0] - r[0]) * (y - r[1])) / S;
                    if (u >= 0 && v >= 0 && u + v <= 1)
                        m[y * t.w + x] = 1;
                }
        }
    return m;
};
const at = (t, i) => [t.rgb[i * 3], t.rgb[i * 3 + 1], t.rgb[i * 3 + 2]];
const yellow = c => step(105, 135, c[0]) * step(.68, .75, c[1] / (c[0] + 1)) * step(35, 60, c[0] - c[2]);
const navy = c => step(-6, 6, c[2] - c[0]) * (1 - yellow(c));
const stats = (t, m) => {
    const r = {all : [ 0, 0, 0, 0 ], yellow : [ 0, 0, 0, 0 ], navy : [ 0, 0, 0, 0 ], full : 0};
    for (let i = 0; i < m.length; i++)
        if (m[i]) {
            const c = at(t, i);
            for (const [k, w] of [[ 'all', 1 ], [ 'yellow', yellow(c) ], [ 'navy', navy(c) ]]) {
                c.forEach((x, q) => r[k][q] += x * w);
                r[k][3] += w;
            }
            r.full += Math.max(...c) > 253;
        }
    for (const k of ['all', 'yellow', 'navy'])
        r[k] = r[k].slice(0, 3).map(x => x / r[k][3]);
    return r;
};
const show = (name, r) => console.log(name, 'jasnosc', lum(r.all).toFixed(1), '| RGB',
    r.all.map(x => x.toFixed(0)).join(' '), '| zolty', r.yellow.map(x => x.toFixed(0)).join(' '), '| granat',
    r.navy.map(x => x.toFixed(0)).join(' '), '| przepalone piksele', r.full);

module.exports = {
    used,
    at,
    yellow,
    navy,
    stats,
    show
};
