// node floor_height.js [level] : height of the floor in the level files (.g17l) against centerZ, the height at which the game puts the actors
const fs = require('fs');
const inv = m => {
    const [a, b, c, d, e, f, g, h, i] = m, D = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
    return [ e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d ].map(x => x / D);
};
for (const f of fs.readdirSync(__dirname).filter(x => /^01__port_\w+\.g17l$/.test(x) && x.includes(process.argv[2] || ''))) {
    const n = f.replace('.g17l', ''), dir = `${__dirname}/../dat_${n.slice(9)}/`, cm = fs.readFileSync(dir + n + '.cm', 'latin1');
    const C = k => +(new RegExp(k + '=([-\\d.]+)').exec(cm) || [])[1], b = fs.readFileSync(__dirname + '/' + f);
    const w = b.readUInt32LE(8), h = b.readUInt32LE(12), F = i => b.readFloatLE(16 + 4 * i), M = [...Array(12).keys()].map(F), I = inv(M.slice(0, 9));
    const S = F(12), za = F(13), zb = F(14), sx = b.readInt32LE(76), sy = b.readInt32LE(80), G = F(17), V = b.readUInt32LE(4), or = V >= 5 && b.readInt32LE(96);
    const off = 96 + (V >= 5 ? 16 : 0), z = [];
    for (let y = 0; y < h; y += 3)
        for (let x = 0; x < w; x += 3) {
            const d = b.readFloatLE(off + 4 * (y * w + x));
            if (!d)
                continue;
            const Z = (d - za) / zb, X = or ? x - sx : -((x - sx) / 320 - 1) * Z, Y = or ? y - sy : -(1 - (y - sy) / 240) * Z;
            const q = [ X - M[9], Y - M[10], Z - M[11] ];
            const up = (I[3] * q[0] + I[4] * q[1] + I[5] * q[2]) / S;
            if (Math.abs(up - C('centerZ')) < 25)
                z.push(up - C('centerZ'));
        }
    z.sort((p, q) => p - q);
    const P = t => z.length ? z[Math.floor(t * (z.length - 1))].toFixed(1) : '-';
    console.log(n.slice(9).padEnd(12), 'centerZ', C('centerZ').toFixed(0).padStart(5), 'GZ', G.toFixed(0).padStart(5), ' floor minus centerZ: 10%', P(.1), '25%', P(.25), '50%', P(.5), '75%', P(.75), '90%', P(.9), ' share', (z.length / (w * h / 9)).toFixed(2));
}
