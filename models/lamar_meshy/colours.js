// node colours.js model.msh texture.png [...] : mean colour of the parts of the body, weighted by surface; the first pair is the reference
const A = require('../../tools/anim_lib.js'), {readPng} = require('./common.js');
const AREAS = {
    coat : (p, b) => b === 'trunk' && p[1] > 5.5 && p[1] < 11.5,
    skirt : (p, b, out) => b !== 'arm' && p[1] > .6 && p[1] < 5 && out > .4,
    sleeves : (p, b) => b === 'arm' && p[1] > 5.9 && p[1] < 9.6,
    cap : (p, b) => b === 'head' && p[1] > 16.35,
    face : (p, b) => b === 'head' && p[1] > 13.6 && p[1] < 15.3 && p[2] > -.9 && Math.abs(p[0]) < 1.1,
    hair : (p, b) => b === 'head' && p[1] > 14.3 && p[1] < 15.4 && p[2] < -2.2,
    hands : (p, b) => b === 'arm' && p[1] < 4.4,
    trousers : (p, b) => b === 'leg' && p[1] > -3.4 && p[1] < -1,
    'boot shafts' : (p, b) => b === 'leg' && p[1] > -7.8 && p[1] < -5,
    boots : (p, b) => b === 'leg' && p[1] < -8.6,
    all : () => true
};
const part = b => b > 0 && b < 11                ? 'leg'
                  : b === 14 || b === 15         ? 'head'
                  : b > 17 && b < 29 && b !== 23 ? 'arm'
                                                 : 'trunk';
const files = process.argv.slice(2), rows = [];
for (let i = 0; i < files.length; i += 2) {
    const t = readPng(files[i + 1]), sum = {};
    for (const o of A.load(files[i]))
        for (const f of o.faces) {
            const V = f.map(i => o.verts[i]), p = V.map(v => v.p), u = p[1].map((x, k) => x - p[0][k]),
                  v = p[2].map((x, k) => x - p[0][k]);
            const s = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
            const nx = u[1] * v[2] - u[2] * v[1], nz = u[0] * v[1] - u[1] * v[0],
                  out = q => (nx * q[0] + nz * (q[2] + 1.6)) / (Math.hypot(q[0], q[2] + 1.6) * s || 1);
            const n = Math.max(3, Math.min(40, Math.ceil(Math.sqrt(s) * 8))),
                  b = part(V[0].w.reduce((a, c) => c[1] > a[1] ? c : a)[0]);
            for (let a = 0; a < n; a++)
                for (let c = 0; c < n - a; c++) {
                    const r = (a + 1 / 3) / n, q = (c + 1 / 3) / n, m = [ 1 - r - q, r, q ],
                          mix = k => m[0] * k(V[0]) + m[1] * k(V[1]) + m[2] * k(V[2]);
                    const P = [ 0, 1, 2 ].map(k => mix(v => v.p[k])), fr = x => x - Math.floor(x);
                    const at = (Math.floor(fr(mix(v => v.uv[1])) * t.h) * t.w +
                                   Math.floor(fr(mix(v => v.uv[0])) * t.w)) *
                               3,
                          w = s / (n * (n + 1) / 2);
                    for (const [name, is] of Object.entries(AREAS))
                        if (is(P, b, out(P))) {
                            const e = sum[name] ??= [ 0, 0, 0, 0 ];
                            for (let k = 0; k < 3; k++)
                                e[k] += t.rgb[at + k] * w;
                            e[3] += w;
                        }
                }
        }
    rows.push(sum);
}
for (const name of Object.keys(AREAS)) {
    const c = rows.map(r => r[name] ? r[name].slice(0, 3).map(x => x / r[name][3]) : [ 0, 0, 0 ]),
          l = c.map(x => .3 * x[0] + .59 * x[1] + .11 * x[2]);
    console.log(name.padEnd(10), c.map((x, i) => x.map(v => v.toFixed(0).padStart(3)).join(' ') + ' (' +
                                                 l[i].toFixed(0) + (i ? ', x' + (l[i] / l[0]).toFixed(2) : '') + ')')
                                     .join('  |  '));
}
