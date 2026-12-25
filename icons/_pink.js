const fs = require('fs'), L = require('../tools/spr_lib.js');
const R = [];
const pk = (m) => {
    let e = 0, p = 0, mx = 0;
    for (let y = 0; y < m.h; y++)
        for (let x = 0; x < m.w; x++) {
            const i = y * m.w + x;
            if (!m.a[i])
                continue;
            let ed = false;
            for (let d = -2; d <= 2 && !ed; d++)
                for (let c = -2; c <= 2; c++) {
                    const X = x + c, Y = y + d;
                    if (X < 0 || Y < 0 || X >= m.w || Y >= m.h || !m.a[Y * m.w + X]) {
                        ed = true;
                        break;
                    }
                }
            if (!ed)
                continue;
            e++;
            const v = Math.min(m.rgb[i * 3], m.rgb[i * 3 + 2]) - m.rgb[i * 3 + 1];
            if (v > 18)
                p++;
            mx = Math.max(mx, v);
        }
    return [ p / e * 100, mx ];
};
const N = [];
for (const f of fs.readdirSync('nowe_spr')) {
    const a = L.img(L.read(fs.readFileSync('nowe_spr/' + f)).fr[0]),
          b = L.img(L.read(fs.readFileSync('orig/' + f)).fr[0]);
    R.push([ f.slice(7, -4), ...pk(a), ...pk(b) ]);
    N.push([ f, a ]);
}
R.sort((a, b) => b[1] - a[1]);
console.log('ikona | nowa: % rozowych na brzegu, max | oryginal');
R.slice(0, 14).forEach(r => console.log(r[0], r.slice(1).map(x => x.toFixed(1)).join(' ')));
console.log('ikon z >2%:', R.filter(r => r[1] > 2).length, 'z', R.length);
const P = [
    'riffle', 'karabinico', 'shotgun', 'pistolet', 'rewolwer', 'axe', 'chaingun', 'dartgun', R[0][0], R[1][0], R[2][0],
    R[3][0]
].map(n => N.find(q => q[0] === 'icons__' + n + '.spr')[1]);
const Z = 2, cw = 240 * Z, ch = 100 * Z, C = 3, W = cw * C, H = ch * 4, b = {
    w : W,
    h : H,
    rgb : Buffer.alloc(W * H * 3, 40),
    a : Buffer.alloc(W * H, 255)
};
P.forEach((m, k) => {
    const X = k % C * cw + 8, Y = (k / C | 0) * ch + 4;
    for (let y = 0; y < Math.min(ch - 6, m.h * Z); y++)
        for (let x = 0; x < Math.min(cw - 10, m.w * Z); x++) {
            const i = (y / Z | 0) * m.w + (x / Z | 0);
            if (m.a[i])
                m.rgb.copy(b.rgb, ((Y + y) * W + X + x) * 3, i * 3, i * 3 + 3);
        }
});
fs.writeFileSync('_roz.png', L.png(b));
const src = fs.readFileSync('build_icons.js', 'utf8');
const code = src.slice(0, src.indexOf('const bbox=')) + ';return{readPng,cell};';
const F = new Function('require', code.replace("'use strict';", ''))(require);
const S = F.readPng('nowe_png/bron_4.png');
const I = F.cell(S, 650, 90, 912, 195);
const out = {
    w : I.w,
    h : I.h,
    rgb : Buffer.alloc(I.w * I.h * 3),
    a : Buffer.alloc(I.w * I.h, 255)
};
let mx = 0;
for (let i = 0; i < I.w * I.h; i++) {
    const A = I.p[i * 4 + 3];
    for (let k = 0; k < 3; k++)
        out.rgb[i * 3 + k] = Math.round(Math.min(1, I.p[i * 4 + k] + 30 / 255 * (1 - A)) * 255);
    mx = Math.max(mx, Math.min(out.rgb[i * 3], out.rgb[i * 3 + 2]) - out.rgb[i * 3 + 1]);
}
console.log('wzor: max rozu', mx);
fs.writeFileSync('_wzor_maly.png', L.png(out));
