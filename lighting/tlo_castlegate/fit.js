// The level has no background .cfg: fits the depth scale (za, zb) to the flat ground, whose height is centerZ of the .cm file.
const fs = require('fs'), D = __dirname + '/../', Zb = require(D + 'zbf.js'), KL = require(D + 'camera_lev.js'),
      cfg = D + 'tla/01__port_castlegate.cfg';
if (!fs.existsSync(cfg))
    fs.writeFileSync(cfg, 'vx -5.874\nvy 2.188\nvz 6.250\ntx -5.874\nty 2.188\ntz 6.250\ntl 8.36385\n');
const {w, h, z} = Zb.load(D + 'tla/01__port_castlegate.zbf'),
             K = KL(D + 'dat_castlegate/01__port_castlegate.lev', cfg, w, h), GZ = -112;
console.log(w, h, 'domyslne', K.za.toFixed(0), K.zb.toFixed(0), 'SX,SY', K.SX, K.SY);
const R =
          [
              [ 260, 150, 440, 260 ], [ 200, 260, 600, 460 ], [ 60, 400, 190, 580 ], [ 420, 430, 560, 560 ],
              [ 600, 440, 700, 590 ], [ 520, 250, 600, 300 ]
          ],
      P = [];
for (const [a, b, c, d] of R)
    for (let y = b; y < d; y += 5)
        for (let x = a; x < c; x += 5) {
            const u = K.unproj(x, y, -1)[2], v = K.unproj(x, y, -2)[2], B = u - v, A = u + B;
            P.push({x, y, A, B, Z : (GZ - A) / B, d : z[y * w + x]});
        }
const fit = Q => {
    let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (const p of Q) {
        n++;
        sx += p.Z;
        sy += p.d;
        sxx += p.Z * p.Z;
        sxy += p.Z * p.d;
    }
    const zb = (n * sxy - sx * sy) / (n * sxx - sx * sx);
    return [ (sy - zb * sx) / n, zb ];
};
let Q = P, F;
for (let i = 0; i < 6; i++) {
    F = fit(Q);
    const e = p => Math.abs(p.A + p.B * (p.d - F[0]) / F[1] - GZ);
    Q = P.filter(p => e(p) < [ 60, 30, 15, 10, 8, 8 ][i]);
}
const H = (x, y) => K.unproj(x, y, (z[y * w + x] - F[0]) / F[1]);
let s = 0;
for (const p of Q)
    s += (p.A + p.B * (p.d - F[0]) / F[1] - GZ) ** 2;
console.log('za,zb', F.map(v => v.toFixed(0)).join(), 'punktow', Q.length, 'z', P.length, 'blad wysokosci',
    Math.sqrt(s / Q.length).toFixed(1));
for (const [n, x, y] of [[ 'przed drzwiami', 290, 130 ], [ 'bruk', 400, 180 ], [ 'srodek', 400, 350 ],
         [ 'lewo', 120, 480 ], [ 'prawo', 650, 500 ], [ 'dol', 480, 540 ], [ 'pod mostem', 520, 210 ],
         [ 'drzwi', 255, 60 ], [ 'futryna', 300, 50 ], [ 'mur prawy', 560, 60 ], [ 'wieza', 170, 120 ],
         [ 'wieza dol', 205, 225 ], [ 'namiot', 50, 60 ], [ 'pokrywa', 90, 210 ], [ 'drzewo', 745, 390 ],
         [ 'cegly', 300, 540 ]])
    console.log(n.padEnd(15), x, y, H(x, y).map(v => v.toFixed(0)).join(' '));
const c = [ -703.885, 543.273 ], q = 46.5;
for (const [n, a, b] of [[ 'Sullivan', 1, 4 ], [ 'Trantigne', 2, 2 ], [ 'Owicz', 0, 3 ], [ 'BT', 0, 4 ],
         [ 'Garcia2', 9, 0 ], [ 'Garcia', 6, 7 ], [ 'sfinks', 0, 2 ], [ 'garcia3', 3, 9 ]]) {
    for (const sg of [-1]) {
        const dx = (a + .5) * q, dy = (b + .5) * q, t = sg * -.02, X = c[0] + dx * Math.cos(t) - dy * Math.sin(t),
              Y = c[1] + dx * Math.sin(t) + dy * Math.cos(t), s = K.proj([ X, Y, GZ ]);
        console.log(n.padEnd(10), X.toFixed(0), Y.toFixed(0), 'tlo', s[0].toFixed(0), s[1].toFixed(0));
    }
}
