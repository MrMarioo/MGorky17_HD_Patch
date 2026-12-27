// node kontrola.js : compares the machine with the original (chunks, bone, weights, box, outline, closed parts, winding, UV) and measures the brightness of the textures
const fs = require('fs'), A = require('../../tools/anim_lib.js'), {readChunks} = require('../../tools/msh_smooth.js'),
      {readPng} = require('./lib.js'), {used, stats, show} = require('./miara.js');
const files = [ '../orig_all/automat.msh', '_z_cap.msh' ], C = files.map(f => readChunks(fs.readFileSync(f)));
const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const name = p => p.map(x => x.toFixed(4)).join();
console.log('kolejnosc blokow zgodna', C[0].map(x => x.type).join() === C[1].map(x => x.type).join(), '| bloki',
    C[1].map(x => x.type).join(), '| rozne bloki',
    C[0].map((x, i) => x.raw.equals(C[1][i].raw) ? '' : x.type).filter(x => x !== '').join());

const range = [];
for (const f of files) {
    const O = A.load(f), o = O[0], E = new Map(), up = o.verts.map((_, i) => i),
          root = i => up[i] === i ? i : up[i] = root(up[i]), id = new Map();
    o.verts.forEach((v, i) => id.has(name(v.p)) ? up[root(i)] = root(id.get(name(v.p))) : id.set(name(v.p), i));
    let zero = 0, open = 0, flat = 0;
    for (const t of o.faces) {
        const p = t.map(i => o.verts[i].p), k = p.map(name), q = t.map(i => o.verts[i].uv);
        zero += Math.hypot(...cross(sub(p[1], p[0]), sub(p[2], p[0]))) < 1e-6;
        flat += Math.abs((q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0])) < 1e-12;
        up[root(t[1])] = root(t[0]);
        up[root(t[2])] = root(t[0]);
        for (let i = 0; i < 3; i++) {
            const e = k[i] + '|' + k[(i + 1) % 3];
            E.set(e, (E.get(e) || 0) + 1);
        }
    }
    for (const [e, n] of E)
        open += n !== 1 || E.get(e.split('|').reverse().join('|')) !== 1;
    const vol = new Map();
    for (const t of o.faces) {
        const [a, b, c] = t.map(i => o.verts[i].p), r = root(t[0]);
        vol.set(r, (vol.get(r) || 0) + dot(a, cross(b, c)));
    }
    const bb = [ 0, 1, 2 ].map(k => [Math.min(...o.verts.map(v => v.p[k])), Math.max(...o.verts.map(v => v.p[k]))]),
          uv = o.verts.flatMap(v => v.uv);
    range.push(bb.flat());
    console.log(f, '| obiekty', O.length, 'trojkaty', o.faces.length, 'punkty', o.verts.length, '| kosci',
        [...new Set(o.verts.flatMap(v => v.w.map(w => w[0]))) ].join(), 'sumy wag',
        [...new Set(o.verts.map(v => v.w.reduce((s, w) => s + w[1], 0).toFixed(3))) ].join(), '| zakres',
        bb.map(b => b.map(x => x.toFixed(3)).join('..')).join(' '), '| czesci', vol.size, 'znaki objetosci',
        [...new Set([...vol.values() ].map(Math.sign)) ].join(), '| krawedzie bez pary', open, 'puste trojkaty', zero,
        'puste UV', flat, '| UV', Math.min(...uv).toFixed(4) + '..' + Math.max(...uv).toFixed(4));
}
console.log('najwieksza roznica zakresu', Math.max(...range[0].map((x, i) => Math.abs(x - range[1][i]))));

const P = [...new Map(A.load(files[0])[0].verts.map(v => [name(v.p), v.p])).values() ], planes = [];
for (let i = 0; i < P.length; i++)
    for (let j = i + 1; j < P.length; j++)
        for (let k = j + 1; k < P.length; k++) {
            const n = cross(sub(P[j], P[i]), sub(P[k], P[i])), l = Math.hypot(...n);
            if (l < 1e-4)
                continue;
            const d = P.map(p => dot(sub(p, P[i]), n) / l), side = d.every(x => x < 1e-4)    ? 1
                                                                   : d.every(x => x > -1e-4) ? -1
                                                                                             : 0;
            if (side)
                planes.push({n : n.map(x => x / l * side), p : P[i]});
        }
let far = [ -1e9 ];
for (const v of A.load(files[1])[0].verts) {
    const d = Math.max(...planes.map(e => dot(sub(v.p, e.p), e.n)));
    if (d > far[0])
        far = [ d, v.p ];
}
console.log(
    'najdalej poza wypukly obrys oryginalu', far[0].toFixed(3), 'w punkcie', far[1].map(x => x.toFixed(2)).join(' '));

for (const [label, tex, msh] of [[ 'A     ', 'automat_tex.png', files[1] ], [ 'B     ', 'automat_tex_B.png', files[1] ],
         [ 'obecna', '../../textures/out_all/automat.png', files[0] ]]) {
    const t = readPng(tex);
    show(label + ' ' + t.w + 'x' + t.h, stats(t, used(t, msh)));
}
