// plot.js out.png  meshA meshB [joints] : front (x,y) and side (z,y) dot plots with 1-unit grid
const T = __dirname + '/';
const {readChunks, parseObject} = require(T + 'msh_smooth.js'), fs = require('fs'), zlib = require('zlib');
const crcT = new Int32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++)
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c;
});
const crc = b => {
    let c = -1;
    for (const x of b)
        c = crcT[(c ^ x) & 255] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
};
const chunk = (t, d) => {
    const l = Buffer.alloc(4);
    l.writeUInt32BE(d.length);
    const td = Buffer.concat([ Buffer.from(t), d ]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([ l, td, c ]);
};
const png = (w, h, rgb) => {
    const raw = Buffer.alloc((w * 3 + 1) * h);
    for (let y = 0; y < h; y++)
        rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
    const ih = Buffer.alloc(13);
    ih.writeUInt32BE(w, 0);
    ih.writeUInt32BE(h, 4);
    ih[8] = 8;
    ih[9] = 2;
    return Buffer.concat([
        Buffer.from([ 137, 80, 78, 71, 13, 10, 26, 10 ]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)),
        chunk('IEND', Buffer.alloc(0))
    ]);
};
const load = f => {
    const c = readChunks(fs.readFileSync(f)), P = [], F = [];
    c.forEach((x, i) => {
        if (x.type !== 4)
            return;
        const o = parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw);
        if (/_[a-z]/.test(f) && o.verts.length < 1000)
            return;
        const b = P.length;
        o.verts.forEach(v => P.push(v.p));
        o.faces.forEach(t => F.push(t.map(k => k + b)));
    });
    return {P, F};
};
const JF = process.env.JF, [ U, X0, X1, Y0, Y1 ] = process.env.BOX.split(',').map(Number), W = (X1 - X0) * U,
      H = (Y1 - Y0) * U, [ out, ...fs2 ] = process.argv.slice(2), img = Buffer.alloc(W * 4 * H * 3, 20), WW = W * 4;
const J = [];
{
    const c = readChunks(fs.readFileSync(JF)).find(x => x.type === 1).raw;
    for (let i = 0; i < c.readUInt32LE(8); i++)
        J.push([ 0, 1, 2 ].map(k => c.readFloatLE(12 + i * 12 + k * 4)));
}
const px = (x, y, c) => {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= WW || y >= H)
        return;
    const o = (y * WW + x) * 3;
    for (let k = 0; k < 3; k++)
        img[o + k] = c[k];
};
fs2.forEach((f, fi) => {
    const {P, F} = load(f);
    for (const ax of [0, 2]) {
        const ox = (fi * 2 + (ax ? 1 : 0)) * W, zb = new Float32Array(W * H).fill(-1e9), dep = ax ? 0 : 2;
        for (const t of F) {
            const a = P[t[0]], b = P[t[1]], c = P[t[2]],
                  n = Math.max(1, Math.ceil(Math.max(...[[ a, b ], [ b, c ], [ a, c ]].map(
                                                ([ p, q ]) => Math.hypot(...p.map((x, k) => x - q[k])))) *
                                            U * 1.3));
            const u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]);
            const nn = [ u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0] ],
                  l = Math.hypot(...nn) || 1, sh = 60 + 150 * Math.abs((nn[dep] * .8 + nn[1] * .6) / l);
            for (let i = 0; i <= n; i++)
                for (let j = 0; j <= n - i; j++) {
                    const p = [ 0, 1, 2 ].map(k => a[k] + u[k] * i / n + v[k] * j / n),
                          x = Math.floor((p[ax] - X0) * U), y = Math.floor((Y1 - p[1]) * U);
                    if (x < 0 || y < 0 || x >= W || y >= H || p[dep] < zb[y * W + x])
                        continue;
                    zb[y * W + x] = p[dep];
                    px(ox + x, y, [ sh, sh, sh ]);
                }
        }
        for (let g = X0; g <= X1; g++)
            for (let y = 0; y < H; y += g % 5 === 0 ? 1 : 4)
                px(ox + (g - X0) * U, y, g === 0 ? [ 255, 80, 80 ] : [ 0, 110, 110 ]);
        for (let g = Y0; g <= Y1; g++)
            for (let x = 0; x < W; x += g % 5 === 0 ? 1 : 4)
                px(ox + x, (Y1 - g) * U, g === 0 ? [ 255, 80, 80 ] : [ 0, 110, 110 ]);
        J.forEach((p, i) => {
            for (let d = -5; d <= 5; d++)
                for (let e = -5; e <= 5; e++)
                    px(ox + (p[ax] - X0) * U + d, (Y1 - p[1]) * U + e,
                        i >= (+process.env.A0) && i <= (+process.env.A1)   ? [ 255, 230, 0 ]
                        : i >= (+process.env.B0) && i <= (+process.env.B1) ? [ 80, 160, 255 ]
                                                                           : [ 80, 200, 80 ]);
        });
    }
});
fs.writeFileSync(out, png(WW, H, img));
