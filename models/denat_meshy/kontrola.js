// node kontrola.js [model.msh] : the new corpse against the original: blocks, closed skin, winding, texture range, places of the parts of the body, what touches the ground, brightness of the textures
const fs = require('fs'), A = require('../../tools/anim_lib.js'), {readChunks} = require('../../tools/msh_smooth.js');
const {readPng, lum} = require('./image.js'), {sub, dot, cross, len, weld, edges} = require('./mesh.js');
const model = process.argv[2] || '_z_cap.msh', files = [ '../orig_all/denat.msh', model ];
const C = files.map(f => readChunks(fs.readFileSync(f))), M = files.map(f => A.load(f)[0]);
console.log('kolejnosc blokow zgodna', C[0].map(x => x.type).join() === C[1].map(x => x.type).join(), '| rozne bloki',
    C[0].filter((x, i) => !x.raw.equals(C[1][i].raw)).map(x => x.type).join(), '| zapis tekstury',
    C[1].find(x => x.type === 9).raw.toString('latin1').match(/[\w.]+3df/)[0], '| plik', fs.statSync(model).size, 'B');

M.forEach(
    (o, k) => {
        const P = Float32Array.from(o.verts.flatMap(v => v.p)), W = weld(P), I = o.faces.flat().map(i => W[i]);
        let empty = 0, volume = 0, squeezed = 0, reversed = 0;
        for (const t of o.faces) {
            const [a, b, c] = t.map(i => o.verts[i].p), n = cross(sub(b, a), sub(c, a));
            const [p, q, r] = t.map(i => o.verts[i].uv),
                         flat = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
            empty += len(n) / 2 < 1e-6 || new Set(t.map(i => W[i])).size < 3;
            squeezed += Math.abs(flat) < 1e-10;
            reversed += flat > 0;
            volume += dot(a, cross(b, c)) / 6;
        }
        const uv = [ 0, 1 ].map(e => o.verts.map(v => v.uv[e]));
        console.log(k ? 'NOWY    ' : 'ORYGINAL', 'trojkaty', o.faces.length, 'punkty', o.verts.length, '| krawedzie bez pary',
        edges(I).open, 'puste', empty, '| objetosc', volume.toFixed(0), volume > 0 ? '(na zewnatrz)' : '(ODWROCONA)',
        '| wplywy kosci', o.verts.reduce((s, v) => s + v.w.length, 0), '| uv',
        uv.map(l => Math.min(...l).toFixed(4) + '..' + Math.max(...l).toFixed(4)).join(' '),
        ...(k ? [ '| puste w teksturze', squeezed, 'odbite w teksturze', Math.min(reversed, o.faces.length - reversed) ] : []));
    });

const PARTS = {
    'calosc' : () => true,
    'glowa' : p => p[2] < -14.8,
    'dlon -x' : p => p[0] < -12.4 && p[2] > -6,
    'dlon +x' : p => p[0] > 14.8 && p[2] < -5,
    'but -x' : p => p[2] > 14.3 && p[0] < -.55,
    'but +x' : p => p[2] > 14.3 && p[0] > -.2,
    'tulow' : p => p[2] > -11 && p[2] < -2 && Math.abs(p[0]) < 3,
    'biodra' : p => p[2] > -1 && p[2] < 2 && Math.abs(p[0]) < 5,
    'kolano -x' : p => p[2] > 6.5 && p[2] < 10 && p[0] < -1,
    'kolano +x' : p => p[2] > 5.5 && p[2] < 9 && p[0] > 1
};
const box = l =>
    'xyz'.split('')
        .map((n, k) => {
            const v = l.map(p => p[k]);
            return n + ' ' + Math.min(...v).toFixed(1).padStart(5) + '..' + Math.max(...v).toFixed(1).padEnd(5);
        })
        .join(' ');
for (const [name, inside] of Object.entries(PARTS))
    console.log(
        name.padEnd(10), ...M.map((o, k) => (k ? '| nowy ' : 'oryginal ') + box(o.verts.map(v => v.p).filter(inside))));

const low = f => {
    const v = M[1].verts.map(v => v.p).filter(f);
    return 'najnizej ' + Math.min(...v.map(p => p[1])).toFixed(3) + ', punktow do 0.3 nad ziemia ' +
           v.filter(p => p[1] < .3).length;
};
console.log('punkty pod ziemia', M[1].verts.filter(v => v.p[1] < 0).length);
for (const [name, f] of Object.entries({
         'tyl glowy' : p => p[2] < -14.8,
                       'plecy' : p => p[2] > -12 && p[2] < -4 && Math.abs(p[0]) < 5,
                       'posladki i pola' : p => p[2] > -3 && p[2] < 3 && Math.abs(p[0]) < 5,
                       'przedramie -x' : p => p[0] < -8 && p[0] > -12.4,
                       'przedramie +x' : p => p[0] > 9 && p[0] < 14,
                       'dlon -x' : PARTS['dlon -x'],
                       'dlon +x' : PARTS['dlon +x'],
                       'pieta -x' : PARTS['but -x'],
                       'pieta +x' : PARTS['but +x']
     }))
    console.log('ziemia,', name.padEnd(16), low(f));

for (const [name, file] of [
         [ 'gra', '../../textures/out_all/trup_wyzarty.png' ], [ 'A', 'denat_tex.png' ], [ 'B', 'denat_tex_B.png' ]]) {
    const t = readPng(file), o = M[name === 'gra' ? 0 : 1], on = new Uint8Array(t.w * t.h);
    for (const f of o.faces) {
        const [a, b, c] = f.map(i => [o.verts[i].uv[0] * t.w - .5, o.verts[i].uv[1] * t.h - .5]);
        const D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1])));
             D && y <= Math.min(t.h - 1, Math.max(a[1], b[1], c[1])); y++)
            for (let x = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0])));
                 x <= Math.min(t.w - 1, Math.max(a[0], b[0], c[0])); x++) {
                const p = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / D,
                      q = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / D;
                if (p >= 0 && q >= 0 && p + q <= 1)
                    on[y * t.w + x] = 1;
            }
    }
    let n = 0, sum = 0, burnt = 0, top = 0;
    for (let i = 0; i < on.length; i++)
        if (on[i]) {
            const v = lum(t.rgb[i * 3], t.rgb[i * 3 + 1], t.rgb[i * 3 + 2]);
            n++;
            sum += v;
            burnt += v >= 250;
            top = Math.max(top, v);
        }
    console.log('tekstura', name.padEnd(3), t.w + 'x' + t.h, 'uzywana czesc', (n / on.length * 100).toFixed(0) + '%',
        'jasnosc', (sum / n).toFixed(1), 'najjasniejszy', top.toFixed(0), 'od 250 w gore',
        (burnt / n * 100).toFixed(2) + '%');
}
