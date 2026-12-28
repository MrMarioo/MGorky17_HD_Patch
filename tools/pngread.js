'use strict';
const fs = require('fs'), zlib = require('zlib');

function readPng(file) {
    const b = fs.readFileSync(file);
    let p = 8, w, h, ct, bd, idat = [];
    while (p < b.length) {
        const len = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + len);
        if (t === 'IHDR') {
            w = d.readUInt32BE(0);
            h = d.readUInt32BE(4);
            bd = d[8];
            ct = d[9];
        } else if (t === 'IDAT')
            idat.push(d);
        else if (t === 'IEND')
            break;
        p += 12 + len;
    }
    if (bd !== 8)
        throw Error('bit depth ' + bd);
    const ch = {2 : 3, 6 : 4, 0 : 1, 4 : 2}[ct];
    const raw = zlib.inflateSync(Buffer.concat(idat)), st = w * ch, o = Buffer.alloc(w * h * ch);
    for (let y = 0; y < h; y++) {
        const f = raw[y * (st + 1)];
        for (let x = 0; x < st; x++) {
            const a = x >= ch ? o[y * st + x - ch] : 0, u = y ? o[(y - 1) * st + x] : 0,
                  c = (x >= ch && y) ? o[(y - 1) * st + x - ch] : 0;
            let v = raw[y * (st + 1) + 1 + x];
            if (f === 1)
                v += a;
            else if (f === 2)
                v += u;
            else if (f === 3)
                v += (a + u) >> 1;
            else if (f === 4) {
                const pp = a + u - c, pa = Math.abs(pp - a), pb = Math.abs(pp - u), pc = Math.abs(pp - c);
                v += (pa <= pb && pa <= pc) ? a : pb <= pc ? u : c;
            }
            o[y * st + x] = v & 255;
        }
    }
    const rgb = Buffer.alloc(w * h * 3);
    for (let i = 0; i < w * h; i++)
        for (let k = 0; k < 3; k++)
            rgb[i * 3 + k] = o[i * ch + (ch < 3 ? 0 : k)];
    const alpha = Buffer.alloc(w * h, 255);
    if (ch === 4)
        for (let i = 0; i < w * h; i++)
            alpha[i] = o[i * 4 + 3];
    return {w, h, px : rgb, alpha};
}

module.exports = {readPng};
