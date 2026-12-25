// node kontrola.js : compares _z_cap.msh with the original crate (chunks, bone, weights, box, closed solids) and the brightness of the textures
const fs = require('fs'), A = require('../../tools/anim_lib.js'), {readChunks} = require('../../tools/msh_smooth.js'),
      lib = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    lib.slice(0, lib.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const files = [ '../orig_all/md_crate2.msh', '_z_cap.msh' ], C = files.map(f => readChunks(fs.readFileSync(f)));
console.log('kolejnosc blokow zgodna', C[0].map(x => x.type).join() === C[1].map(x => x.type).join(), '| rozne bloki',
    C[0].map((x, i) => x.raw.equals(C[1][i].raw) ? '' : x.type).filter(x => x !== '').join());
for (const f of files) {
    const O = A.load(f);
    for (const o of O) {
        const bb = [ 0, 1, 2 ].map(k => [Math.min(...o.verts.map(v => v.p[k])), Math.max(...o.verts.map(v => v.p[k]))]),
              key = v => v.p.map(x => x.toFixed(4)).join(), E = new Map();
        let zero = 0;
        for (const t of o.faces) {
            const k = t.map(i => key(o.verts[i]));
            zero += k[0] === k[1] || k[1] === k[2] || k[0] === k[2];
            for (let i = 0; i < 3; i++) {
                const e = k[i] + '|' + k[(i + 1) % 3];
                E.set(e, (E.get(e) || 0) + 1);
            }
        }
        let open = 0;
        for (const [e, n] of E)
            open += n !== 1 || E.get(e.split('|').reverse().join('|')) !== 1;
        console.log(f, '| obiekty', O.length, 'trojkaty', o.faces.length, 'punkty', o.verts.length, '| kosci',
            [...new Set(o.verts.flatMap(v => v.w.map(w => w[0]))) ].join(), 'sumy wag',
            [...new Set(o.verts.map(v => v.w.reduce((s, w) => s + w[1], 0).toFixed(3))) ].join(), '| zakres',
            bb.map(b => b.map(x => x.toFixed(3)).join('..')).join(' '), '| krawedzie bez pary', open, 'puste trojkaty',
            zero, '| uv',
            [ 0, 1 ]
                .map(k => Math.min(...o.verts.map(v => v.uv[k])).toFixed(3) + '..' +
                          Math.max(...o.verts.map(v => v.uv[k])).toFixed(3))
                .join(' '));
    }
}
// parts lying on top of each other would be welded by the game and share normals
const o = A.load(files[1])[0], part = o.verts.map((_, i) => i), root = i => part[i] === i ? i : part[i] = root(part[i]),
      pos = v => Array.from(new Float32Array(v.p)).join(), own = new Map(), all = new Map();
o.faces.forEach(f => f.forEach(i => part[root(i)] = root(f[0])));
o.verts.forEach((v, i) => {
    const k = pos(v);
    all.set(k, (all.get(k) || []).concat(i));
});
// texture seams split a solid into patches; patches sharing an edge belong to the same solid
const E = new Map();
o.faces.forEach(f => f.forEach((a, i) => {
    const e = [ pos(o.verts[a]), pos(o.verts[f[(i + 1) % 3]]) ].sort().join('|');
    if (E.has(e))
        part[root(a)] = root(E.get(e));
    else
        E.set(e, a);
}));
console.log('osobnych bryl', new Set(o.verts.map((_, i) => root(i))).size, 'punkty wspolne dla roznych bryl',
    [...all.values() ].filter(l => new Set(l.map(root)).size > 1).length, 'polozen', all.size);
const {W, D, SIZE, PANELS} = require('./uklad.js');
const light = (t, boxes) => {
    const s = [ 0, 0, 0 ];
    let n = 0;
    for (const [x0, y0, x1, y1] of boxes)
        for (let y = Math.round(y0); y < y1; y++)
            for (let x = Math.round(x0); x < x1; x++, n++)
                for (let g = 0; g < 3; g++)
                    s[g] += t.rgb[(y * t.w + x) * 3 + g];
    return s.map(x => x / n);
};
const old = readPng('../../textures/out_all/skrzynia2.png'),
      used =
          Object.values(PANELS).map(p => [p.x, p.y, p.x + (p.swap ? p.h : SIZE) * D, p.y + (p.swap ? SIZE : p.h) * D]),
      lum = c => .299 * c[0] + .587 * c[1] + .114 * c[2], a = light(old, [ [ 0, 0, old.w, old.h ] ]);
console.log('tekstura w grze', old.w + 'x' + old.h, 'srednia RGB', a.map(x => x.toFixed(1)).join(' '), 'jasnosc',
    lum(a).toFixed(1));
for (const f of ['skrzynia_tex.png', 'skrzynia_tex_ciemna.png'].filter(f => fs.existsSync(f))) {
    const t = readPng(f), b = light(t, used);
    console.log(f, t.w + 'x' + t.h, 'srednia RGB', b.map(x => x.toFixed(1)).join(' '), 'jasnosc', lum(b).toFixed(1),
        'mnoznik do tekstury w grze', (lum(a) / lum(b)).toFixed(3));
}
