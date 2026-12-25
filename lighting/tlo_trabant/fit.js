const fs = require('fs'), Zb = require('../zbf.js'), KL = require('../camera_lev.js');
fs.writeFileSync(__dirname + '/../tla/01__port_trabant.cfg',
    'vx -10.032\nvy 3.137\nvz 3.977\ntx -10.032\nty 3.137\ntz 3.977\ntl 10.10472\n');
const q = Zb.load(__dirname + '/../tla/01__port_trabant.zbf'), {w, h, z} = q;
const K = KL(__dirname + '/../dat_trabant/01__port_trabant.lev', __dirname + '/../tla/01__port_trabant.cfg', w, h);
console.log('domyslne za,zb', K.za.toFixed(0), K.zb.toFixed(0), 'M', K.M.map(x => x.toFixed(3)).join(' '), 'T',
    K.T.map(x => x.toFixed(3)).join(' '));
for (const [n, p] of [[ 'refl1', [ -789.36, 593.58, -44.63 ] ], [ 'refl2', [ -787.63, 538.3, -39.49 ] ],
         [ 'czerw', [ -656.69, 748.1, -9.86 ] ], [ 'lampa', [ -1041.56, 779.7, 12.9 ] ]]) {
    const a = K.proj(p), x = Math.round(a[0]), y = Math.round(a[1]);
    console.log(n, 'ekran', a.map(v => v.toFixed(3)).join(' '), 'zbf', z[y * w + x]);
}
const R = [
    [ 180, 170, 340, 290 ], [ 460, 200, 620, 290 ], [ 900, 200, 1010, 290 ], [ 60, 330, 340, 450 ],
    [ 380, 330, 700, 400 ], [ 880, 340, 1020, 440 ], [ 1060, 330, 1180, 440 ], [ 620, 520, 800, 620 ],
    [ 900, 500, 1300, 620 ], [ 1380, 170, 1560, 230 ]
];
const G = [];
for (const [r, [ a, b, c, d ]] of R.entries())
    for (let y = b; y < d; y += 6)
        for (let x = a; x < c; x += 6)
            if (z[y * w + x])
                G.push([ x, y, z[y * w + x], r ]);
const P = G.map(([ x, y, d ]) => {
    const a = K.unproj(x, y, -1)[2], b = K.unproj(x, y, -2)[2];
    return {s : a - b, o : 2 * a - b, d, x, y};
});
const Hof = (p, Z) => p.o + p.s * (Z + 0) * 1;
const t0 = K.unproj(500, 300, -3)[2], tp = P[0];
for (const p of P) {
    const a = K.unproj(p.x, p.y, -1)[2], b = K.unproj(p.x, p.y, -2)[2];
    p.B = a - b;
    p.A = a + p.B;
}
let best = [];
for (let gz = -200; gz <= 0; gz += 5) {
    let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    const pt = P.map(p => [(gz - p.A) / p.B, p.d]);
    for (const [a, b] of pt) {
        n++;
        sx += a;
        sy += b;
        sxx += a * a;
        sxy += a * b;
    }
    const zb = (n * sxy - sx * sy) / (n * sxx - sx * sx), za = (sy - zb * sx) / n;
    let e = 0;
    for (const p of P) {
        const hh = p.A + p.B * (p.d - za) / zb;
        e += (hh - gz) ** 2;
    }
    const hl = [ [ -789.36, 593.58, -44.63 ], [ -787.63, 538.3, -39.49 ] ].map(p => {
        const a = K.proj(p), d = z[Math.round(a[1]) * w + Math.round(a[0])];
        return ((d - za) / zb - a[2]).toFixed(3);
    });
    if (gz % 20 == 0 || (gz > -120 && gz < -60))
        console.log('ziemia', gz, 'za', za.toFixed(0), 'zb', zb.toFixed(0), 'blad wys', Math.sqrt(e / n).toFixed(1),
            'reflektory dZ', hl.join(' '));
}
