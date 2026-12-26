// node kontrola.js : compares both crates with the originals (chunks, bone, weights, box, closed parts, winding) and measures the brightness of the textures
const fs = require('fs'), A = require('../../tools/anim_lib.js'), {readChunks} = require('../../tools/msh_smooth.js'),
      lib = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    lib.slice(0, lib.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
for (const [orig, now] of [[ 'skrzynia_metalowa', '_z_cap.msh' ], [ 'md_crate1', '_z_md_crate1.msh' ]]) {
    const files = [ '../orig_all/' + orig + '.msh', now ], C = files.map(f => readChunks(fs.readFileSync(f)));
    console.log(orig, '| kolejnosc blokow zgodna', C[0].map(x => x.type).join() === C[1].map(x => x.type).join(),
        '| rozne bloki', C[0].map((x, i) => x.raw.equals(C[1][i].raw) ? '' : x.type).filter(x => x !== '').join());
    const range = [];
    for (const f of files) {
        const O = A.load(f), o = O[0], E = new Map(), up = o.verts.map((_, i) => i),
              root = i => up[i] === i ? i : up[i] = root(up[i]), id = new Map(),
              key = v => v.p.map(x => x.toFixed(4)).join();
        o.verts.forEach((v, i) => id.has(key(v)) ? up[root(i)] = root(id.get(key(v))) : id.set(key(v), i));
        let zero = 0;
        for (const t of o.faces) {
            const k = t.map(i => key(o.verts[i])), [ a, b, c ] = t.map(i => o.verts[i].p),
                  p = b.map((x, i) => x - a[i]), q = c.map((x, i) => x - a[i]);
            zero += Math.hypot(p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]) < 1e-6;
            up[root(t[1])] = root(t[0]);
            up[root(t[2])] = root(t[0]);
            for (let i = 0; i < 3; i++) {
                const e = k[i] + '|' + k[(i + 1) % 3];
                E.set(e, (E.get(e) || 0) + 1);
            }
        }
        let open = 0;
        for (const [e, n] of E)
            open += n !== 1 || E.get(e.split('|').reverse().join('|')) !== 1;
        const vol = new Map();
        for (const t of o.faces) {
            const [x, y, z] = t.map(i => o.verts[i].p), r = root(t[0]);
            vol.set(r, (vol.get(r) || 0) + x[0] * (y[1] * z[2] - y[2] * z[1]) + x[1] * (y[2] * z[0] - y[0] * z[2]) +
                           x[2] * (y[0] * z[1] - y[1] * z[0]));
        }
        const bb = [ 0, 1, 2 ].map(k => [o.verts.reduce((m, v) => Math.min(m, v.p[k]), 1e9),
                                       o.verts.reduce((m, v) => Math.max(m, v.p[k]), -1e9)]);
        range.push(bb.flat());
        console.log(' ', f, '| obiekty', O.length, 'trojkaty', o.faces.length, 'punkty', o.verts.length, '| kosci',
            [...new Set(o.verts.flatMap(v => v.w.map(w => w[0]))) ].join(), 'sumy wag',
            [...new Set(o.verts.map(v => v.w.reduce((s, w) => s + w[1], 0).toFixed(3))) ].join(), '| zakres',
            bb.map(b => b.map(x => x.toFixed(3)).join('..')).join(' '), '| czesci', vol.size, 'znaki objetosci',
            [...new Set([...vol.values() ].map(Math.sign)) ].join(), '| krawedzie bez pary', open, 'puste trojkaty',
            zero);
    }
    console.log('  najwieksza roznica zakresu', Math.max(...range[0].map((x, i) => Math.abs(x - range[1][i]))));
}
const files = [ '../../textures/out_all/skrzynia.png', 'skrzynia_tex.png', 'skrzynia_tex_ciemna.png' ];
for (const f of files.filter(f => fs.existsSync(f))) {
    const t = readPng(f), s = [ 0, 0, 0 ];
    for (let i = 0; i < t.w * t.h * 3; i++)
        s[i % 3] += t.rgb[i];
    console.log(f, t.w + 'x' + t.h, 'srednia RGB', s.map(x => (x / t.w / t.h).toFixed(1)).join(' '), 'jasnosc',
        ((.299 * s[0] + .587 * s[1] + .114 * s[2]) / t.w / t.h).toFixed(1));
}
