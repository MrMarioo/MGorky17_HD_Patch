const fs = require('fs'), b = Buffer.from(fs.readFileSync(process.argv[2]));
const nv = b.readInt32LE(12), ni = b.readInt32LE(16), ns = b.readInt32LE(20);
let o = 24 + nv * 16 + ni * 4;
const S = [];
for (let i = 0; i < ns; i++)
    S.push([ 0, 1, 2, 3 ].map(k => b.readFloatLE(o + i * 16 + k * 4)));
const pr = w => [.866025 * w[0] - .5 * w[1], .353553 * w[0] + .612372 * w[1] - .707107 * w[2],
    .353553 * w[0] + .612372 * w[1] + .707107 * w[2]];
const P = S.map(pr);
const I = [];
for (let i = 0; i < ni; i++)
    I.push(b.readUInt32LE(24 + nv * 16 + i * 4));
const p = [...Array(nv).keys() ], f = x => {
    while (p[x] !== x)
        x = p[x] = p[p[x]];
    return x;
};
for (let i = 0; i + 2 < ni; i += 3) {
    const a = f(I[i]);
    p[f(I[i + 1])] = a;
    p[f(I[i + 2])] = a;
}
const G = {};
for (let i = 0; i < nv; i++) {
    const r = f(i);
    (G[r] = G[r] || []).push(i);
}
let ok = 0;
for (const g of Object.values(G)) {
    let cx = 0, cy = 0, cz = 0;
    for (const i of g) {
        cx += b.readFloatLE(24 + i * 16);
        cy += b.readFloatLE(24 + i * 16 + 4);
        cz += b.readFloatLE(24 + i * 16 + 8);
    }
    cx /= g.length;
    cy /= g.length;
    cz /= g.length;
    let bs = -1, bd = 1e9;
    S.forEach((s, k) => {
        const d = Math.hypot(P[k][0] - cx, P[k][1] - cy) / s[3];
        if (d < bd) {
            bd = d;
            bs = k;
        }
    });
    if (bd > 1.5) {
        for (const i of g)
            b.writeFloatLE(0, 24 + i * 16 + 8);
        continue;
    }
    ok += g.length;
    for (const i of g) {
        const z = b.readFloatLE(24 + i * 16 + 8);
        b.writeFloatLE(P[bs][2] + 600 - 1200 * z - .707107 * S[bs][2], 24 + i * 16 + 8);
    }
}
fs.writeFileSync(process.argv[3], b);
console.log('wierzcholkow', nv, 'przypisanych', ok);
