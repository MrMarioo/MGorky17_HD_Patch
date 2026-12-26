// node kontrola.js : compares _z_cap.msh with the original barrier part by part (chunks, bone, weights, box, closed solids, winding, shared points, overlapping walls) and prints the texture sizes
const fs = require('fs'), A = require('../../tools/anim_lib.js'), {readChunks} = require('../../tools/msh_smooth.js');
const files = [ '../orig_all/barierka.msh', '_z_cap.msh' ], C = files.map(f => readChunks(fs.readFileSync(f)));
console.log('kolejnosc blokow zgodna', C[0].map(x => x.type).join() === C[1].map(x => x.type).join(), '| rozne bloki',
    [...new Set(C[0].map((x, i) => x.raw.equals(C[1][i].raw) ? '' : x.type).filter(x => x !== '')) ].join());
const M = files.map(f => A.load(f)), sub = (a, b) => a.map((x, k) => x - b[k]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const range =
    o => [0, 1, 2].flatMap(k => [Math.min(...o.verts.map(v => v.p[k])), Math.max(...o.verts.map(v => v.p[k]))]);
let worst = 0;
const planes = [];
M[1].forEach((o, i) => {
    const key = v => v.p.map(x => x.toFixed(4)).join(), E = new Map(), up = o.verts.map((_, k) => k), id = new Map();
    const root = k => up[k] === k ? k : up[k] = root(up[k]);
    o.verts.forEach((v, k) => id.has(key(v)) ? up[root(k)] = root(id.get(key(v))) : id.set(key(v), k));
    const edges = o.faces.map(t => {
        t.forEach(k => up[root(k)] = root(t[0]));
        return t;
    });
    const vol = new Map();
    let empty = 0, open = 0, thin = 0;
    for (const t of edges) {
        const [a, b, d] = t.map(k => o.verts[k].p), n = cross(sub(b, a), sub(d, a)), l = Math.hypot(...n);
        empty += l < 1e-6;
        const r = root(t[0]), part = vol.get(r) || {v : 0, n : 0};
        part.v += a[0] * (b[1] * d[2] - b[2] * d[1]) + a[1] * (b[2] * d[0] - b[0] * d[2]) +
                  a[2] * (b[0] * d[1] - b[1] * d[0]);
        part.n++;
        vol.set(r, part);
        const k = n.findIndex(x => Math.abs(x) / l > .9999);
        if (k >= 0)
            planes.push({
                i,
                r,
                k,
                at : a[k],
                box : [ 0, 1, 2 ].map(c => [Math.min(a[c], b[c], d[c]), Math.max(a[c], b[c], d[c])])
            });
        for (let e = 0; e < 3; e++) {
            const s = key(o.verts[t[e]]) + '|' + key(o.verts[t[(e + 1) % 3]]);
            E.set(s, (E.get(s) || 0) + 1);
        }
    }
    for (const [e, n] of E)
        open += n !== 1 || E.get(e.split('|').reverse().join('|')) !== 1;
    const same = M[0][i], sign = Math.sign(same.faces.reduce((s, t) => {
        const [a, b, d] = t.map(k => same.verts[k].p), n = cross(b, d);
        return s + a[0] * n[0] + a[1] * n[1] + a[2] * n[2];
    }, 0));
    const r0 = range(same), r1 = range(o), d = Math.max(...r0.map((x, k) => Math.abs(x - r1[k])));
    worst = Math.max(worst, d);
    console.log('obiekt', i, '| trojkaty', same.faces.length, '->', o.faces.length, 'punkty', o.verts.length, '| kosci',
        [...new Set(o.verts.flatMap(v => v.w.map(w => w[0]))) ].join(), 'sumy wag',
        [...new Set(o.verts.map(v => v.w.reduce((s, w) => s + w[1], 0).toFixed(3))) ].join(), '| roznica zakresu',
        d.toExponential(1), '| bryl', vol.size, 'odwroconych',
        [...vol.values() ].filter(p => Math.sign(p.v) !== sign).length, '| krawedzie bez pary', open, 'puste trojkaty',
        empty, '| uv',
        [ 0, 1 ]
            .map(c => Math.min(...o.verts.map(v => v.uv[c])).toFixed(3) + '..' +
                      Math.max(...o.verts.map(v => v.uv[c])).toFixed(3))
            .join(' '));
});
// walls of different solids that lie closer than the depth buffer can tell apart and cover each other
let fight = 0;
for (let x = 0; x < planes.length; x++)
    for (let y = x + 1; y < planes.length; y++) {
        const p = planes[x], q = planes[y];
        if ((p.i === q.i && p.r === q.r) || p.k !== q.k || Math.abs(p.at - q.at) > .02)
            continue;
        fight += [ 0, 1, 2 ].every(
            c => c === p.k || Math.min(p.box[c][1], q.box[c][1]) - Math.max(p.box[c][0], q.box[c][0]) > .01);
    }
console.log('razem trojkatow', M[1].reduce((s, o) => s + o.faces.length, 0), '| najwieksza roznica zakresu',
    worst.toExponential(1), '| nakladajace sie sciany', fight);
for (const f of ['barierka_tex.png', 'barierka_tex_ciemna.png', 'barierka_tex_C.png'].filter(f => fs.existsSync(f))) {
    const b = fs.readFileSync(f);
    console.log(f, b.readUInt32BE(16) + 'x' + b.readUInt32BE(20));
}
