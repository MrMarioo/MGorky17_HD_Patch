const fs = require('fs');
for (const n of process.argv.slice(2)) {
    const b = fs.readFileSync(n + '.bmp'), W = b.readInt32LE(18), H = Math.abs(b.readInt32LE(22));
    let c = 0;
    for (let y = 0; y < H * .93; y++)
        for (let x = 0; x < W; x++) {
            const i = 54 + (y * W + x) * 4;
            if (b[i + 2] - b[i] > 25)
                c++;
        }
    console.log(n, W + 'x' + H, 'pikseli kresek', c)
}