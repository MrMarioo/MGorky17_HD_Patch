// The original model with a given texture, looked at straight on: wall(name) returns a picture with K pixels per unit in the coordinates of the fields in uklad.js (a right, b down), blurred by sigma units; weigh(color) picks the pixels that count, where none does the answer is null
const A = require('../../tools/anim_lib.js'), {readPng, blur, sample} = require('./lib.js'),
      {HW, YC, A : TILT, SLOPE, drop, FIELDS, YT, ROOF} = require('./uklad.js');
const K = 12, MODEL = '../orig_all/automat.msh', TEXTURE = '../../textures/postacie/postacie/automat.png';
const SIDES = {
    front : {
        n : [ -1, 0, 0 ],
        at : p => [p[2] + HW,
            p[1] > YC ? SLOPE - (p[0] + HW) * Math.sin(TILT) - (p[1] - YC) * Math.cos(TILT) : SLOPE + YC - p[1]]
    },
    right : {n : [ 0, 0, 1 ], at : p => [p[0] + HW, drop(p[1])]},
    left : {n : [ 0, 0, -1 ], at : p => [HW - p[0], drop(p[1])]},
    back : {n : [ 1, 0, 0 ], at : p => [HW - p[2], YT - p[1]]},
    roof : {n : [ 0, 1, 0 ], at : p => [2 + (p[2] / ROOF.z + 1) * 6.2, 2 + (HW - p[0]) / (HW - ROOF.x) * 7.65]}
};
const model = A.load(MODEL)[0], normal = f => {
    const [a, b, c] = f.map(i => model.verts[i].p), p = b.map((x, i) => x - a[i]), q = c.map((x, i) => x - a[i]),
                 n = [ p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0] ],
                 l = Math.hypot(...n);
    return n.map(x => x / l);
};
const out = Math.sign(model.faces.reduce((s, f) => {
    const [a, b, c] = f.map(i => model.verts[i].p);
    return s + a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) +
           a[2] * (b[0] * c[1] - b[1] * c[0]);
}, 0));
// name of the wall a triangle of the original belongs to
const wallOf = f => {
    const n = normal(f).map(x => x * out);
    let best = 'bottom', top = -n[1];
    for (const [k, s] of Object.entries(SIDES)) {
        const d = n.reduce((r, x, i) => r + x * s.n[i], 0) / Math.hypot(...s.n);
        if (d > top) {
            top = d;
            best = k;
        }
    }
    return best;
};
const wall = (name, sigma, file = TEXTURE, weigh = () => 1) => {
    const t = readPng(file), w = Math.ceil(FIELDS[name].w * K), h = Math.ceil(FIELDS[name].h * K),
          im = new Float32Array(w * h * 4);
    for (const f of model.faces.filter(f => wallOf(f) === name)) {
        const v = f.map(i => model.verts[i]), p = v.map(q => SIDES[name].at(q.p).map(x => x * K)),
              Q = (p[1][1] - p[2][1]) * (p[0][0] - p[2][0]) + (p[2][0] - p[1][0]) * (p[0][1] - p[2][1]);
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                const a = ((p[1][1] - p[2][1]) * (x + .5 - p[2][0]) + (p[2][0] - p[1][0]) * (y + .5 - p[2][1])) / Q,
                      b = ((p[2][1] - p[0][1]) * (x + .5 - p[2][0]) + (p[0][0] - p[2][0]) * (y + .5 - p[2][1])) / Q,
                      c = 1 - a - b;
                if (a < 0 || b < 0 || c < 0)
                    continue;
                const u = a * v[0].uv[0] + b * v[1].uv[0] + c * v[2].uv[0],
                      s = a * v[0].uv[1] + b * v[1].uv[1] + c * v[2].uv[1], e = sample(t, u * t.w, s * t.h),
                      k = (y * w + x) * 4, g0 = weigh(e);
                for (let g = 0; g < 3; g++)
                    im[k + g] = e[g] * g0;
                im[k + 3] = g0;
            }
    }
    const soft = blur(im, w, h, 4, sigma * K), rgb = new Float32Array(w * h * 3);
    for (let i = 0; i < w * h; i++)
        for (let g = 0; g < 3; g++)
            rgb[i * 3 + g] = soft[i * 4 + 3] > 1e-3 ? soft[i * 4 + g] / soft[i * 4 + 3] : 0;
    const m = {w, h, rgb};
    return (a, b) => {
        const x = Math.max(0, Math.min(w - 1, a * K | 0)), y = Math.max(0, Math.min(h - 1, b * K | 0));
        return soft[(y * w + x) * 4 + 3] > .02 ? sample(m, a * K, b * K) : null;
    };
};
module.exports = {
    wall,
    wallOf,
    model
};
