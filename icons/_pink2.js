const fs = require('fs'), L = require('../tools/spr_lib.js');
const g = (d, f) => L.read(fs.readFileSync(d + '/' + f)).fr.map(L.img), R = [];
const pk = m => {
    let n = 0, p = 0;
    for (let i = 0; i < m.w * m.h; i++)
        if (m.a[i]) {
            n++;
            if (Math.min(m.rgb[i * 3], m.rgb[i * 3 + 2]) - m.rgb[i * 3 + 1] > 18)
                p++;
        }
    return p;
};
let ksz = 0;
for (const f of fs.readdirSync('nowe_spr')) {
    const a = g('nowe_spr_v1', f), b = g('nowe_spr', f), o = g('orig', f);
    const zm = !fs.readFileSync('nowe_spr/' + f).equals(fs.readFileSync('nowe_spr_v1/' + f));
    a.forEach((m, k) => {
        if (!m.a.equals(b[k].a))
            ksz++;
    });
    R.push([ f.slice(7, -4), pk(o[0]), pk(a[0]), pk(b[0]), zm ]);
}
console.log('ikona oryginal | teraz w grze | po');
R.sort((a, b) => b[2] - a[2]).filter(r => r[2] > 0).forEach(r => console.log(r.join(' ')));
console.log('zmienione ikony', R.filter(r => r[4]).length, 'klatki o innym obrysie', ksz);
const P = process.argv.slice(2), Z = 3, cw = 240 * Z, ch = 100 * Z;
const b = {
    w : cw * 2,
    h : ch * P.length
};
b.rgb = Buffer.alloc(b.w * b.h * 3, 40);
b.a = Buffer.alloc(b.w * b.h, 255);
P.forEach((n, r) => ['nowe_spr_v1', 'nowe_spr'].forEach((d, c) => {
    const m = g(d, 'icons__' + n + '.spr')[0];
    for (let y = 0; y < Math.min(ch - 4, m.h * Z); y++)
        for (let x = 0; x < Math.min(cw - 6, m.w * Z); x++) {
            const i = (y / Z | 0) * m.w + (x / Z | 0);
            if (m.a[i])
                m.rgb.copy(b.rgb, ((r * ch + y + 2) * b.w + c * cw + x + 3) * 3, i * 3, i * 3 + 3);
        }
}));
fs.writeFileSync('_roz2.png', L.png(b));
