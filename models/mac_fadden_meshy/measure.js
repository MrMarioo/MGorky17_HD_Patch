// node measure.js new.msh "texture;texture..." : brightness of the same body parts, hands and soles against the original, weights and the welding done by the game
const fs = require('fs'), A = require('../../tools/anim_lib.js'),
      src = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    src.slice(0, src.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [file = '_z_cap.msh', list = 'mf_tex.png'] = process.argv.slice(2);
const B = A.bfr('../_test_anim/pliki/mac_fadden.bfr'), O = A.load('../orig_all/mac_fadden.msh'), M = A.load(file),
      OLD = A.load('../raw_all/gfx_3d/mac_fadden.msh');
const dom = v => v.w.reduce((a, b) => b[1] > a[1] ? b : a)[0], len = a => Math.hypot(...a),
      sub = (a, b) => a.map((x, k) => x - b[k]);
const part = (o, f, p, k) => {
    const d = dom(o.verts[f[0]]);
    if (k < 2)
        return 'wlosy';
    if (d === 25 || d === 26)
        return p[1] > 22.3 && p[1] < 24.4 && p[2] > 1 ? 'twarz' : '';
    if ([ 11, 12, 14, 19, 20, 22 ].includes(d))
        return 'dlonie';
    if ([ 1, 2, 4, 30, 31, 33 ].includes(d))
        return p[1] > 2.8 && p[1] < 11 ? 'dzinsy' : '';
    if (d === 3 || d === 32)
        return p[1] < 1.3 ? 'buty' : '';
    return [ 7, 8, 16, 9, 17, 10, 18 ].includes(d) && p[1] > 14.5 && p[1] < 21 ? 'kurtka' : '';
};
const colors = (m, tex) => {
    const T = readPng(tex), r = {};
    m.forEach((o, k) => o.faces.forEach(f => {
        const v = f.map(i => o.verts[i]), e = sub(v[1].p, v[0].p), g = sub(v[2].p, v[0].p);
        const area = len([ e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0] ]) / 2;
        const n = Math.max(1, Math.ceil(Math.sqrt(area * 200))),
              c = part(o, f, [ 0, 1, 2 ].map(q => (v[0].p[q] + v[1].p[q] + v[2].p[q]) / 3), k);
        if (!c)
            return;
        const s = r[c] ??= [ 0, 0, 0, 0 ];
        for (let i = 0; i < n; i++)
            for (let j = 0; j < n; j++) {
                let a = (i + .5) / n, b = (j + .5) / n;
                if (a + b > 1)
                    [a, b] = [ 1 - a, 1 - b ];
                const [x, y] = [ 0, 1 ].map(q => {
                    const t = v[0].uv[q] * (1 - a - b) + v[1].uv[q] * a + v[2].uv[q] * b;
                    return t - Math.floor(t);
                }),
                          z = (Math.floor(y * T.h) * T.w + Math.floor(x * T.w)) * 3;
                for (let q = 0; q < 3; q++)
                    s[q] += T.rgb[z + q] * area / n / n;
                s[3] += area / n / n;
            }
    }));
    return r;
};
const rows = [ [ 'w grze', OLD, '../../textures/out_all/mac_fadden.png' ], ...list.split(';').map(t => [t, M, t]) ].map(
    ([ n, m, t ]) => [n, colors(m, t)]);
for (const c of ['twarz', 'wlosy', 'dlonie', 'dzinsy', 'buty', 'kurtka'])
    console.log(c.padEnd(7), rows.filter((_, i) => c !== 'kurtka' || i)
                                 .map(([ n, r ]) => {
                                     const q = r[c].slice(0, 3).map(x => x / r[c][3]);
                                     return n + ' ' + (q[0] * .299 + q[1] * .587 + q[2] * .114).toFixed(1) + ' (' +
                                            q.map(x => x.toFixed(0)).join() + ')';
                                 })
                                 .join(' | '));

// hands: centre and long axis of the palm and of the fingers, measured on the surface
const patch = (o, P, bones) => {
    const c = [ 0, 0, 0 ], L = [];
    let t = 0;
    o.faces.forEach(f => {
        if (f.reduce((s, i) => s + o.verts[i].w.reduce((t, x) => t + (bones.includes(x[0]) ? x[1] : 0), 0), 0) < 160)
            return;
        const [a, b, d] = f.map(i => P[i]), e = sub(b, a), g = sub(d, a),
                     s = len([ e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0] ]);
        const m = a.map((x, k) => (x + b[k] + d[k]) / 3);
        t += s;
        m.forEach((x, k) => c[k] += x * s);
        L.push([ m, s ]);
    });
    return {c : c.map(x => x / t), L};
};
const body = m => m[m.length - 1], fr = {
    spoczynek : 0,
    chod : 4420,
    pistolet : 2963,
    karabin : 1660,
    granat : 800,
    drabina : 2370,
    kucniecie : 333
};
for (const [n, k] of Object.entries(fr)) {
    const po = A.poseG(body(O), B, k), pn = A.poseG(body(M), B, k), r = [];
    for (const [h, palm, tip] of [[ 'prawa', [ 19, 22 ], [ 20 ] ], [ 'lewa', [ 11, 14 ], [ 12 ] ]]) {
        const a = patch(body(O), po, [...palm, ...tip ]), b = patch(body(M), pn, [...palm, ...tip ]),
              ta = patch(body(O), po, tip), tb = patch(body(M), pn, tip);
        const u = sub(ta.c, a.c), v = sub(tb.c, b.c);
        r.push(h + ' srodek ' + len(sub(a.c, b.c)).toFixed(2) + ' palce ' + len(sub(ta.c, tb.c)).toFixed(2) + ' os ' +
               (Math.acos((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / len(u) / len(v)) * 57.3).toFixed(0) + ' st.');
    }
    console.log(n.padEnd(10), r.join(' | '));
}
let sum = 0, far = [ 0, 0 ], low = 9, lowO = 9;
for (let k = 0; k < B.n; k += 3) {
    const y = m => Math.min(...body(m).verts.flatMap((v, i) => [3, 32].includes(dom(v)) ? [ i ] : []).map(i => {
        const v = body(m).verts[i], q = [ 0, 0, 0 ];
        v.w.forEach(
            ([ b, w ]) => q[1] +=
            (B.mat(k, b)[1] * v.p[0] + B.mat(k, b)[4] * v.p[1] + B.mat(k, b)[7] * v.p[2] + B.mat(k, b)[10]) * w / 100);
        return q[1];
    }));
    const a = y(O), b = y(M);
    low = Math.min(low, b);
    lowO = Math.min(lowO, a);
    sum += Math.abs(a - b);
    if (Math.abs(a - b) > Math.abs(far[0]))
        far = [ b - a, k ];
}
console.log('podeszwy: srednia roznica', (sum / Math.ceil(B.n / 3)).toFixed(2), 'najwieksza', far[0].toFixed(2),
    'klatka', far[1], 'najnizej', low.toFixed(2), 'oryginal', lowO.toFixed(2));
const range = m => [0, 1, 2]
                       .map(k => {
                           const v = m.flatMap(o => o.verts.map(x => x.p[k]));
                           return v.reduce((a, b) => Math.min(a, b)).toFixed(2) + '..' +
                                  v.reduce((a, b) => Math.max(a, b)).toFixed(2);
                       })
                       .join(' ');
console.log('zakres oryginal', range(O), '| nowy', range(M));
const bones = new Set(), all = M.map(o => {
    const at = new Map(), e = new Map();
    let clash = 0, bad = 0;
    o.verts.forEach(v => {
        const k = v.p.map(Math.fround).join(), w = JSON.stringify(v.w);
        clash += at.has(k) && at.get(k) !== w;
        at.set(k, w);
        bad += Math.abs(v.w.reduce((s, x) => s + x[1], 0) - 100) > 1e-3;
        v.w.forEach(x => bones.add(x[0]));
    });
    o.faces.forEach(f => f.forEach((a, k) => {
        const q = [ a, f[(k + 1) % 3] ].map(i => o.verts[i].p.join()).sort().join('|');
        e.set(q, (e.get(q) || 0) + 1);
    }));
    return {
        tr : o.faces.length,
        pkt : o.verts.length,
        wplywy : o.verts.reduce((s, v) => s + v.w.length, 0),
        zleSumy : bad,
        sklejaneRozneWagi : clash,
        brzegi : [...e.values() ].filter(x => x === 1).length
    };
});
console.log(all.map(x => JSON.stringify(x)).join('\n'));
const had = new Set(O.flatMap(o => o.verts.flatMap(v => v.w.map(x => x[0]))));
console.log(
    'kosci oryginalu bez punktow w nowym:', [...had ].filter(b => !bones.has(b)).sort((a, b) => a - b).join(' '));
