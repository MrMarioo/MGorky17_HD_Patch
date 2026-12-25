const K = require('../camera.js'), fs = require('fs');
const V = [], I = [];
const box = (c, s) => {
    const b = V.length;
    for (let i = 0; i < 8; i++) {
        const w = [ c[0] + (i & 1 ? 1 : -1) * s[0], c[1] + (i & 2 ? 1 : -1) * s[1], c[2] + (i & 4 ? 1 : -1) * s[2] ];
        const p = K.proj(w);
        V.push([ p[0], p[1], -p[2] ]);
    }
    for (const f of [[ 0, 1, 3, 2 ], [ 4, 6, 7, 5 ], [ 0, 4, 5, 1 ], [ 2, 3, 7, 6 ], [ 0, 2, 6, 4 ], [ 1, 5, 7, 3 ]])
        I.push(b + f[0], b + f[1], b + f[2], b + f[0], b + f[2], b + f[3]);
};
for (const [x, y] of [[ -592, 1221 ], [ -520, 1422 ], [ -650, 1330 ]]) {
    const g = -152;
    box([ x, y, g + 45 ], [ 10, 7, 45 ]);
    box([ x, y, g + 100 ], [ 8, 8, 9 ]);
    box([ x, y, g + 80 ], [ 38, 5, 4 ]);
    box([ x - 6, y, g + 22 ], [ 4, 4, 22 ]);
    box([ x + 6, y, g + 22 ], [ 4, 4, 22 ]);
}
const b = Buffer.alloc(8 + V.length * 16 + I.length * 2);
b.writeUInt32LE(V.length, 0);
b.writeUInt32LE(I.length, 4);
V.forEach((v, i) => {
    for (let k = 0; k < 3; k++)
        b.writeFloatLE(v[k], 8 + i * 16 + k * 4)
});
I.forEach((x, i) => b.writeUInt16LE(x, 8 + V.length * 16 + i * 2));
fs.writeFileSync(process.argv[2], b);
console.log('wierzch', V.length, 'trojk', I.length / 3, 'pozycje na tle:', [
    [ -592, 1221 ], [ -520, 1422 ], [ -650, 1330 ]
].map(([ x, y ]) => K.proj([ x, y,
                         -100 ]).slice(0, 2).map(Math.round).join(',')).join(' '));
