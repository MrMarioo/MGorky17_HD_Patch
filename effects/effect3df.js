// node effect3df.js pngDir outDir [gamma=0.6] - PNG on black -> argb4444 .3df with alpha from brightness
const fs = require('fs'), path = require('path'), zlib = require('zlib');

function readPng(f) {
    const b = fs.readFileSync(f);
    let p = 8, w, h, ch, id = [];
    while (p < b.length) {
        const n = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + n);
        if (t === 'IHDR') {
            w = d.readUInt32BE(0);
            h = d.readUInt32BE(4);
            ch = d[9] === 6 ? 4 : 3;
        } else if (t === 'IDAT')
            id.push(d);
        p += 12 + n;
    }
    const r = zlib.inflateSync(Buffer.concat(id)), s = w * ch, o = Buffer.alloc(s * h);
    for (let y = 0; y < h; y++) {
        const ft = r[y * (s + 1)];
        for (let x = 0; x < s; x++) {
            const a = x >= ch ? o[y * s + x - ch] : 0, u = y ? o[(y - 1) * s + x] : 0,
                  c = x >= ch && y ? o[(y - 1) * s + x - ch] : 0;
            let v = r[y * (s + 1) + 1 + x];
            if (ft === 1)
                v += a;
            else if (ft === 2)
                v += u;
            else if (ft === 3)
                v += (a + u) >> 1;
            else if (ft === 4) {
                const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c);
                v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c;
            }
            o[y * s + x] = v;
        }
    }
    return {w, h, ch, d : o};
}

const [ind, outd, gm = '0.6'] = process.argv.slice(2), G = +gm;
fs.mkdirSync(outd, {recursive : true});
const B = [ 0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5 ].map(v => (v + .5) / 16 - .5); // Bayer 4x4
for (const f of fs.readdirSync(ind).filter(f => f.endsWith('.png')).sort()) {
    const im = readPng(path.join(ind, f)), W = im.w;
    let P = new Float32Array(W * W * 3);
    for (let i = 0; i < W * W; i++)
        for (let k = 0; k < 3; k++) {
            let v = im.d[i * im.ch + k] / 255;
            v = Math.max(0, (v - 0.03) / 0.97);
            P[i * 3 + k] = v;
        }
    const lv = [];
    let w = W, cur = P;
    while (true) {
        lv.push([ w, cur ]);
        if (w === 1)
            break;
        const n = w / 2, q = new Float32Array(n * n * 3);
        for (let y = 0; y < n; y++)
            for (let x = 0; x < n; x++)
                for (let k = 0; k < 3; k++)
                    q[(y * n + x) * 3 + k] =
                        (cur[((2 * y) * w + 2 * x) * 3 + k] + cur[((2 * y) * w + 2 * x + 1) * 3 + k] +
                            cur[((2 * y + 1) * w + 2 * x) * 3 + k] + cur[((2 * y + 1) * w + 2 * x + 1) * 3 + k]) /
                        4;
        w = n;
        cur = q;
    }
    const parts = [ Buffer.from(`3df v1.1\nargb4444\nlod range: 1 ${W}\naspect ratio: 1 1\n`, 'latin1') ];
    for (const [w, c] of lv) {
        const o = Buffer.alloc(w * w * 2);
        for (let y = 0; y < w; y++)
            for (let x = 0; x < w; x++) {
                const i = y * w + x, m = Math.max(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]), d = B[(y & 3) * 4 + (x & 3)];
                const a = m > 0 ? Math.min(1, Math.pow(m, G)) : 0,
                      qa = Math.max(0, Math.min(15, Math.round(a * 15 + d)));
                const ar = qa / 15;
                const q = [ 0, 1, 2 ].map(
                    k => ar > 0 ? Math.max(0, Math.min(15, Math.round(Math.min(1, c[i * 3 + k] / ar) * 15 + d))) : 0);
                o.writeUInt16BE(qa << 12 | q[0] << 8 | q[1] << 4 | q[2], i * 2);
            }
        parts.push(o);
    }
    fs.writeFileSync(path.join(outd, f.replace('.png', '.3df')), Buffer.concat(parts));
}
console.log('gotowe', fs.readdirSync(outd).length);
