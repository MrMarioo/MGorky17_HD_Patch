// node bones.js [a:b ...] : how far the vertices of bone a of the original drift when bone b moves them instead (largest and 99th percentile over all frames)
const A = require('../../tools/anim_lib.js');
const O = A.load('../orig_all/hutchens.msh'), B = A.bfr('../_test_anim/pliki/hutchens.bfr');
const at = (m, p) => [0, 1, 2].map(i => m[i] * p[0] + m[3 + i] * p[1] + m[6 + i] * p[2] + m[9 + i]);
for (const pair of process.argv.slice(2)) {
    const [a, b] = pair.split(':').map(Number),
              P = O.flatMap(o => o.verts).filter(v => v.w.some(w => w[0] === a)).map(v => v.p);
    const d = [];
    for (let k = 1; k < B.n; k++) {
        const x = B.mat(k, a), y = B.mat(k, b);
        d.push(Math.max(...P.map(p => Math.hypot(...at(x, p).map((q, i) => q - at(y, p)[i])))));
    }
    d.sort((p, q) => p - q);
    console.log(pair, 'punktow', P.length, 'najwiecej', d.at(-1).toFixed(2), '99%',
        d[Math.floor(d.length * .99)].toFixed(2), 'mediana', d[d.length >> 1].toFixed(2));
}
