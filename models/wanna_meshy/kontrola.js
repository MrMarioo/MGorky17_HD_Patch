// node kontrola.js [model.msh a.png b.png] : compares the basin with the original (chunks, bone, weights, size, closed solids, winding, UV, heights of the liquid) and measures the brightness of walls and top in the used part of the textures
const fs = require('fs'), A = require('../../tools/anim_lib.js'), {readChunks} = require('../../tools/msh_smooth.js');
const L = require('./layout.js'), {loadFloat, lum} = require('./lib.js'), {BOX} = L, orig = '../orig_all/wanna.msh';
const [model = '_z_cap.msh', a = 'wanna_tex.png', b = 'wanna_tex_B.png'] = process.argv.slice(2);
const C = [ orig, model ].map(f => readChunks(fs.readFileSync(f)));
console.log('kolejnosc blokow zgodna', C[0].map(x => x.type).join() === C[1].map(x => x.type).join(), '| rozne bloki',
    C[0].map((x, i) => x.raw.equals(C[1][i].raw) ? '' : x.type).filter(x => x !== '').join());
const M = [ orig, model ].map(f => A.load(f));
const sub = (p, q) => p.map((x, k) => x - q[k]),
      cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const vol6 = (o, t) => {
    const [p, q, r] = t.map(i => o.verts[i].p), n = cross(q, r);
    return p[0] * n[0] + p[1] * n[1] + p[2] * n[2];
};
const sign = Math.sign(M[0][0].faces.reduce((s, t) => s + vol6(M[0][0], t), 0));
const range = o => [0, 1, 2].map(k => [Math.min(...o.verts.map(v => v.p[k])), Math.max(...o.verts.map(v => v.p[k]))]);
let bad = C[0].map(x => x.type).join() !== C[1].map(x => x.type).join() || M[1].length !== 1;
for (const [n, O] of M.entries())
    for (const o of O) {
        const key = v => v.p.join(), up = o.verts.map((_, i) => i), id = new Map(), E = new Map(), V = new Map();
        const root = i => up[i] === i ? i : up[i] = root(up[i]);
        o.verts.forEach((v, i) => id.has(key(v)) ? up[root(i)] = root(id.get(key(v))) : id.set(key(v), i));
        let empty = 0, open = 0, small = 1e9;
        for (const t of o.faces) {
            t.forEach(i => up[root(i)] = root(t[0]));
            const [p, q, r] = t.map(i => o.verts[i].p), area = Math.hypot(...cross(sub(q, p), sub(r, p))) / 2;
            small = Math.min(small, area);
            empty += area < 1e-6;
            for (let e = 0; e < 3; e++) {
                const s = key(o.verts[t[e]]) + '|' + key(o.verts[t[(e + 1) % 3]]);
                E.set(s, (E.get(s) || 0) + 1);
            }
        }
        for (const [e, k] of E)
            open += k !== 1 || E.get(e.split('|').reverse().join('|')) !== 1;
        for (const t of o.faces)
            V.set(root(t[0]), (V.get(root(t[0])) || 0) + vol6(o, t));
        const turned = [...V.values() ].filter(v => Math.sign(v) !== sign).length;
        const sums = [...new Set(o.verts.map(v => v.w.reduce((s, w) => s + w[1], 0).toFixed(3))) ];
        const uv = [ 0, 1 ].map(k => [Math.min(...o.verts.map(v => v.uv[k])), Math.max(...o.verts.map(v => v.uv[k]))]);
        console.log(n ? 'NOWY' : 'ORYGINAL', '| trojkaty', o.faces.length, 'punkty', o.verts.length, '| kosci',
            [...new Set(o.verts.flatMap(v => v.w.map(w => w[0]))) ].join(), 'sumy wag', sums.join(), '| bryly', V.size,
            'odwrocone', turned, '| otwarte krawedzie', open, 'puste trojkaty', empty, 'najmniejszy', small.toFixed(4),
            '| uv', uv.map(u => u.map(x => x.toFixed(4)).join('..')).join(' '));
        console.log('   zakres', range(o).map(r => r.map(x => x.toFixed(3)).join('..')).join('  '));
        if (n)
            bad = bad || open || empty || turned || sums.join() !== '100.000' || uv.some(u => u[0] < 0 || u[1] > 1);
    }
const inset = p => Math.min(p[0] - BOX.x[0], BOX.x[1] - p[0], p[2] - BOX.z[0], BOX.z[1] - p[2]);
const highest = l => l.reduce((m, p) => p[1] > m[1] ? p : m, [ 0, -1e9, 0 ]).map(x => x.toFixed(3)).join(' ');
for (const [n, O] of M.entries()) {
    const P = O[0].verts.map(v => v.p);
    console.log(n ? 'nowy' : 'oryginal', '| brzeg', highest(P.filter(p => inset(p) < 1.3)),
        '| najwyzszy punkt w srodku', highest(P.filter(p => inset(p) > 1.3)));
}
const height = (o, x, z) => {
    let best = -1e9;
    for (const t of o.faces) {
        const [p, q, r] = t.map(i => o.verts[i].p), D = (q[2] - r[2]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[2] - r[2]);
        if (Math.abs(D) < 1e-9)
            continue;
        const i = ((q[2] - r[2]) * (x - r[0]) + (r[0] - q[0]) * (z - r[2])) / D;
        const j = ((r[2] - p[2]) * (x - r[0]) + (p[0] - r[0]) * (z - r[2])) / D;
        if (Math.min(i, j, 1 - i - j) > -1e-6)
            best = Math.max(best, i * p[1] + j * q[1] + (1 - i - j) * r[1]);
    }
    return best;
};
console.log('wysokosci w punktach oryginalu (x z: oryginal -> nowy):');
const seen = new Set();
console.log('  ' + M[0][0]
                       .verts.map(v => v.p)
                       .filter(p => inset(p) > 1 && !seen.has(p.join()) && seen.add(p.join()))
                       .map(p => `${p[0].toFixed(1)} ${p[2].toFixed(1)}: ${p[1].toFixed(2)} -> ${
                                height(M[1][0], p[0], p[2]).toFixed(2)}`)
                       .join(' | '));

const measure = (file, o) => {
    const t = loadFloat(file), S = {}, done = new Uint8Array(t.w * t.h);
    for (const f of o.faces) {
        const v = f.map(i => o.verts[i]), p = v.map(x => [x.uv[0] * t.w, x.uv[1] * t.h]);
        const D = (p[1][1] - p[2][1]) * (p[0][0] - p[2][0]) + (p[2][0] - p[1][0]) * (p[0][1] - p[2][1]);
        if (Math.abs(D) < 1e-9 || v.every(x => x.p[1] < BOX.y[0] + .01))
            continue;
        const n = cross(sub(v[1].p, v[0].p), sub(v[2].p, v[0].p)),
              part = Math.abs(n[1]) / Math.hypot(...n) < .35 ? 'sciany' : 'wierzch';
        const s = S[part] = S[part] || [ 0, 0, 0, 0, 0 ];
        for (let y = Math.max(0, Math.floor(Math.min(...p.map(q => q[1]))));
             y <= Math.min(t.h - 1, Math.max(...p.map(q => q[1]))); y++)
            for (let x = Math.max(0, Math.floor(Math.min(...p.map(q => q[0]))));
                 x <= Math.min(t.w - 1, Math.max(...p.map(q => q[0]))); x++) {
                const i = ((p[1][1] - p[2][1]) * (x + .5 - p[2][0]) + (p[2][0] - p[1][0]) * (y + .5 - p[2][1])) / D;
                const j = ((p[2][1] - p[0][1]) * (x + .5 - p[2][0]) + (p[0][0] - p[2][0]) * (y + .5 - p[2][1])) / D,
                      k = y * t.w + x;
                if (Math.min(i, j, 1 - i - j) < 0 || done[k])
                    continue;
                done[k] = 1;
                for (let g = 0; g < 3; g++)
                    s[g] += t.m[k * 3 + g];
                s[3]++;
                s[4] += Math.max(t.m[k * 3], t.m[k * 3 + 1], t.m[k * 3 + 2]) >= 254;
            }
    }
    const all = Object.values(S).reduce((x, s) => x.map((v, k) => v + s[k]), [ 0, 0, 0, 0, 0 ]);
    const show = s => `${lum(s, 0) / s[3] < 0 ? '' : (lum(s, 0) / s[3]).toFixed(1)} (${
        s.slice(0, 3).map(x => (x / s[3]).toFixed(0)).join(' ')}, przepalone ${(s[4] / s[3] * 100).toFixed(2)}%)`;
    console.log(file, t.w + 'x' + t.h, '| sciany', show(S.sciany), '| wierzch', show(S.wierzch), '| razem', show(all));
};
console.log('srednia jasnosc uzywanej czesci (RGB):');
measure('../../textures/out_all/wanna.png', M[0][0]);
for (const f of [a, b].filter(f => fs.existsSync(f)))
    measure(f, M[1][0]);
console.log(bad ? 'KONTROLA: BLAD' : 'KONTROLA: w porzadku');
process.exit(bad ? 1 : 0);
