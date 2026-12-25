const fs = require('fs'), zlib = require('zlib');
const [datF, want, outP, scS] = process.argv.slice(2), SC = +(scS || 4);
const b = fs.readFileSync(datF), n = b.readUInt32LE(0);
let s = null;
for (let i = 0; i < n; i++) {
    const o = 0x20 + i * 0x80, name = b.toString('latin1', o + 16, o + 128).replace(/\0.*$/s, '');
    if (name.toLowerCase() === want.toLowerCase())
        s = b.subarray(b.readUInt32LE(o), b.readUInt32LE(o) + b.readUInt32LE(o + 4));
}
if (!s)
    throw Error('brak ' + want);
const crcT = [];
for (let k = 0; k < 256; k++) {
    let c = k;
    for (let j = 0; j < 8; j++)
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcT[k] = c >>> 0;
}
const crc = buf => {
    let c = 0xffffffff;
    for (const x of buf)
        c = crcT[(c ^ x) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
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
    const hd = Buffer.alloc(13);
    hd.writeUInt32BE(w);
    hd.writeUInt32BE(h, 4);
    hd[8] = 8;
    hd[9] = 2;
    return Buffer.concat([
        Buffer.from([ 137, 80, 78, 71, 13, 10, 26, 10 ]), chunk('IHDR', hd), chunk('IDAT', zlib.deflateSync(raw)),
        chunk('IEND', Buffer.alloc(0))
    ]);
};
const nf = s.readUInt32LE(8);
let start = s.readUInt32LE(12);
for (let f = 0; f < nf; f++) {
    const e = 16 + f * 8, w = s.readUInt16LE(e) & 0x7fff, h = s.readUInt16LE(e + 2) & 0x7fff,
          end = f + 1 < nf ? s.readUInt32LE(e + 4) : s.length;
    if (!w || !h || w > 2000 || h > 2000)
        break;
    const img = Buffer.alloc(w * h * 3, 30);
    let o = start;
    for (let y = 0; y < h && o + 2 <= s.length; y++) {
        const len = s.readUInt16LE(o), rowEnd = o + len * 2;
        let p = o + 2, x = 0;
        if (rowEnd > s.length)
            break;
        while (p + 4 <= rowEnd) {
            x += s.readUInt16LE(p);
            const cnt = s.readUInt16LE(p + 2) & 0x3fff;
            p += 4;
            for (let k = 0; k < cnt && p + 2 <= rowEnd; k++, p += 2, x++) {
                const c = s.readUInt16LE(p);
                if (x < w) {
                    const i = (y * w + x) * 3;
                    img[i] = ((c >> 11) & 31) * 255 / 31;
                    img[i + 1] = ((c >> 5) & 63) * 255 / 63;
                    img[i + 2] = (c & 31) * 255 / 31;
                }
            }
        }
        o = rowEnd;
    }
    console.log("klatka", f, "start", start.toString(16), "koniec", o.toString(16), "nastepna", end.toString(16));
    const W = w * SC, H = h * SC, big = Buffer.alloc(W * H * 3);
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
            img.copy(big, (y * W + x) * 3, (((y / SC) | 0) * w + ((x / SC) | 0)) * 3,
                (((y / SC) | 0) * w + ((x / SC) | 0)) * 3 + 3);
    fs.writeFileSync(`${outP}_${f}.png`, png(W, H, big));
    console.log(`klatka ${f}: ${w}x${h}`);
    start = end;
}
