const fs = require('fs'), KL = require('../camera_lev.js'), D = __dirname + '/../';
const A = KL(D + 'dat_bulldozer/01__port_bulldozer.lev', D + 'tla/01__port_bulldozer.cfg', 640, 480),
      B = KL(D + 'dat_trabant/01__port_trabant.lev', D + 'tla/01__port_trabant.cfg', 1600, 640);
const b = fs.readFileSync(__dirname + '/klatka_bd.bin'), nv = b.readInt32LE(12), ni = b.readInt32LE(16),
      nc = b.readInt32LE(20);
const f = o => b.readFloatLE(o), cs = 24 + nv * 16 + ni * 4;
const C = [...Array(nc) ].map((_, i) => [0, 1, 2, 3].map(k => f(cs + i * 16 + k * 4)));
const V = [...Array(nv) ].map((_, i) => A.unproj(f(24 + i * 16), f(28 + i * 16), -f(32 + i * 16)));
const own = V.map(p => {
    let q = 1e9, j = 0;
    C.forEach((c, i) => {
        const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2;
        if (d < q) {
            q = d;
            j = i;
        }
    });
    return j;
});
const low = C.map((_, j) => V.reduce((m, p, i) => own[i] === j ? Math.min(m, p[2]) : m, 1e9));
const gr = (x, y) => {
    const a = B.unproj(x, y, -1), c = B.unproj(x, y, -2), t = (-58 - a[2]) / (c[2] - a[2]);
    return a.map((v, i) => v + (c[i] - v) * t);
};
const T = [ [ 900, 320 ], [ 635, 345 ], [ 995, 265 ], [ 330, 350 ] ].map(p => gr(...p));
const o = Buffer.from(b), Q = 42.5 / 59.5;

V.forEach((p, i) => {
    const j = own[i], w = [ (p[0] - C[j][0]) * Q + T[j][0], (p[1] - C[j][1]) * Q + T[j][1], (p[2] - low[j]) * Q - 58 ],
          q = B.proj(w);
    o.writeFloatLE(q[0], 24 + i * 16);
    o.writeFloatLE(q[1], 28 + i * 16);
    o.writeFloatLE(-q[2], 32 + i * 16);
    o.writeFloatLE(-1 / q[2], 36 + i * 16);
});
C.forEach((c, j) => [T[j][0], T[j][1], (c[2] - low[j]) * Q - 58, c[3] * Q].forEach(
              (v, k) => o.writeFloatLE(v, cs + j * 16 + k * 4)));
fs.writeFileSync(__dirname + '/klatka_tb.bin', o);
console.log('stopy bylo', low.map(x => x.toFixed(0)).join(), 'postaci', nc);