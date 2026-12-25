// node kontrola.js : compares _z_cap.msh with the original barrel (chunks, bone, weights, box, closed surface, roundness) and the brightness of both textures
const fs = require('fs'), A = require('../../tools/anim_lib.js'), {readChunks} = require('../../tools/msh_smooth.js'),
      lib = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    lib.slice(0, lib.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const files = [ '../orig_all/beczka.msh', '_z_cap.msh' ], C = files.map(f => readChunks(fs.readFileSync(f)));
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
const o = A.load(files[1])[0], byY = new Map();
for (const v of o.verts) {
    const r = Math.hypot(v.p[0], v.p[2]);
    if (r > 2.7)
        byY.set(v.p[1].toFixed(3), [...(byY.get(v.p[1].toFixed(3)) || []), r ]);
}
console.log('najwieksza roznica promienia w jednym pierscieniu',
    Math.max(...[...byY.values()].map(l => Math.max(...l) - Math.min(...l))).toFixed(5));
for (const f of ['../../textures/out_all/beczka.png', 'beczka_tex.png']) {
    const t = readPng(f), used = f === 'beczka_tex.png' ? 1160 : t.h, s = [ 0, 0, 0 ];
    for (let i = 0; i < used * t.w * 3; i++)
        s[i % 3] += t.rgb[i];
    console.log(f, t.w + 'x' + t.h, 'srednia RGB', s.map(x => (x / used / t.w).toFixed(1)).join(' '), 'jasnosc',
        ((.299 * s[0] + .587 * s[1] + .114 * s[2]) / used / t.w).toFixed(1));
}
