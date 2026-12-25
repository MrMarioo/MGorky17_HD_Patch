const fs = require('fs'), rd = f => {
    const b = fs.readFileSync(f);
    return { w: b.readInt32LE(18), h: Math.abs(b.readInt32LE(22)), d: b.subarray(54) }
};
const A = rd(process.argv[2]), B = rd(process.argv[3]);
const X0 = +process.argv[4] || A.w * .35 | 0, Y0 = A.h * .35 | 0, X1 = X0 + A.w * .3 | 0, Y1 = Y0 + A.h * .3 | 0;
const res = [];
for (let dy = -2; dy <= 2; dy += .25)
    for (let dx = -2; dx <= 2; dx += .25) {
        const ix = Math.floor(dx), iy = Math.floor(dy), fx = dx - ix, fy = dy - iy;
        let s = 0, n = 0;
        for (let y = Y0; y < Y1; y += 2)
            for (let x = X0; x < X1; x += 2) {
                const g = (a, b) => B.d[((y + iy + b) * A.w + x + ix + a) * 4 + 1];
                const v = (g(0, 0) * (1 - fx) + g(1, 0) * fx) * (1 - fy) + (g(0, 1) * (1 - fx) + g(1, 1) * fx) * fy;
                s += Math.abs(v - A.d[(y * A.w + x) * 4 + 1]);
                n++;
            }
        res.push([ s / n, dx, dy ]);
    }
res.sort((a, b) => a[0] - b[0]);
console.log(process.argv[2], res.slice(0, 3).map(r => r[0].toFixed(3) + ' @ ' + r[1] + ',' + r[2]).join(' | '),
    ' at 0,0:', res.find(r => !r[1] && !r[2])[0].toFixed(3));
