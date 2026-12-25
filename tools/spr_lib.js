// Gorky 17 .spr ("spr1"). Width with bit 0x8000 = raw RGB565 frame. Otherwise rows: u16 length in words (inclusive), then words: 0xC000|n = n pixels, n = skip n, 0 = end.
'use strict';
const zlib = require('zlib');

function read(s) {
    if (s.toString('latin1', 0, 4) !== 'spr1')
        throw Error('nie spr1');
    const n = s.readUInt32LE(8), fr = [];
    for (let f = 0; f < n; f++) {
        let o = s.readUInt32LE(12 + f * 8);
        const w0 = s.readUInt16LE(16 + f * 8), h0 = s.readUInt16LE(18 + f * 8), w = w0 & 32767, h = h0, rows = [],
              start = o, rawF = w0 > 32767;
        for (let y = 0; y < h; y++) {
            if (rawF) {
                const px = [];
                for (let x = 0; x < w; x++, o += 2)
                    px.push(s.readUInt16LE(o));
                rows.push([ {px} ]);
                continue;
            }
            const len = s.readUInt16LE(o), end = o + len * 2, runs = [];
            let p = o + 2, x = 0;
            while (p < end) {
                const c = s.readUInt16LE(p);
                p += 2;
                if (c === 0)
                    break;
                if ((c & 0xc000) === 0xc000) {
                    const px = [];
                    for (let k = 0; k < (c & 0x3fff); k++, p += 2)
                        px.push(s.readUInt16LE(p));
                    x += px.length;
                    runs.push({px});
                } else if (c & 0xc000)
                    throw Error('nieznany kod ' + c.toString(16));
                else {
                    x += c;
                    runs.push({skip : c});
                }
            }
            if (p !== end || x !== w)
                throw Error(`wiersz ${f}/${y} x=${x}/${w}`);
            rows.push(runs);
            o = end;
        }
        fr.push({raw : rawF, w, h, rows, start, end : o});
    }
    return {u4 : s.readUInt32LE(4), fr};
}

function write(S) {
    const n = S.fr.length, hd = Buffer.alloc(12 + n * 8);
    hd.write('spr1', 0, 'latin1');
    hd.writeUInt32LE(S.u4, 4);
    hd.writeUInt32LE(n, 8);
    const parts = [ hd ];
    let o = hd.length;
    S.fr.forEach((f, i) => {
        hd.writeUInt32LE(o, 12 + i * 8);
        hd.writeUInt16LE(f.w | (f.raw ? 32768 : 0), 16 + i * 8);
        hd.writeUInt16LE(f.h, 18 + i * 8);
        for (const r of f.rows) {
            const a = f.raw ? [] : [ 0 ];
            for (const q of r)
                if (q.px) {
                    if (!f.raw)
                        a.push(q.px.length | 0xc000);
                    a.push(...q.px);
                } else
                    a.push(q.skip);
            if (!f.raw) {
                a.push(0);
                a[0] = a.length;
            }
            const b = Buffer.alloc(a.length * 2);
            a.forEach((x, k) => b.writeUInt16LE(x, k * 2));
            parts.push(b);
            o += b.length;
        }
    });
    return Buffer.concat(parts);
}

function frame(m, raw) {
    const rows = [];
    for (let y = 0; y < m.h; y++) {
        const r = [];
        for (let x = 0; x < m.w; x++) {
            const i = y * m.w + x, t = .5, q = (v, l) => Math.min(l, Math.floor(v * l / 255 + t));
            if (!raw && m.a[i] < 128) {
                if (r.length && r.at(-1).skip)
                    r.at(-1).skip++;
                else
                    r.push({skip : 1});
            } else {
                const c = q(m.rgb[i * 3], 31) << 11 | q(m.rgb[i * 3 + 1], 63) << 5 | q(m.rgb[i * 3 + 2], 31);
                if (r.length && r.at(-1).px)
                    r.at(-1).px.push(c);
                else
                    r.push({px : [ c ]});
            }
        }
        rows.push(r);
    }
    return {raw : !!raw, w : m.w, h : m.h, rows};
}

function img(f) {
    const rgb = Buffer.alloc(f.w * f.h * 3), a = Buffer.alloc(f.w * f.h);
    f.rows.forEach((r, y) => {
        let x = 0;
        for (const q of r) {
            if (q.skip)
                x += q.skip;
            else
                for (const c of q.px) {
                    const i = y * f.w + x++;
                    a[i] = 255;
                    rgb[i * 3] = (c >> 11 & 31) * 255 / 31;
                    rgb[i * 3 + 1] = (c >> 5 & 63) * 255 / 63;
                    rgb[i * 3 + 2] = (c & 31) * 255 / 31;
                }
        }
    });
    return {w : f.w, h : f.h, rgb, a};
}

const crcT = [];
for (let k = 0; k < 256; k++) {
    let c = k;
    for (let j = 0; j < 8; j++)
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcT[k] = c >>> 0;
}
const crc = b => {
    let c = ~0;
    for (const x of b)
        c = crcT[(c ^ x) & 255] ^ (c >>> 8);
    return ~c >>> 0;
};
const chunk = (t, d) => {
    const l = Buffer.alloc(4);
    l.writeUInt32BE(d.length);
    const q = Buffer.concat([ Buffer.from(t), d ]), c = Buffer.alloc(4);
    c.writeUInt32BE(crc(q));
    return Buffer.concat([ l, q, c ]);
};

function png(m) {
    const raw = Buffer.alloc((m.w * 4 + 1) * m.h);
    for (let i = 0; i < m.w * m.h; i++) {
        const o = ((i / m.w | 0) + 1) + i * 4;
        raw[o] = m.rgb[i * 3];
        raw[o + 1] = m.rgb[i * 3 + 1];
        raw[o + 2] = m.rgb[i * 3 + 2];
        raw[o + 3] = m.a[i];
    }
    const h = Buffer.alloc(13);
    h.writeUInt32BE(m.w);
    h.writeUInt32BE(m.h, 4);
    h[8] = 8;
    h[9] = 6;
    return Buffer.concat([
        Buffer.from([ 137, 80, 78, 71, 13, 10, 26, 10 ]), chunk('IHDR', h), chunk('IDAT', zlib.deflateSync(raw)),
        chunk('IEND', Buffer.alloc(0))
    ]);
}

module.exports = {
    frame,
    read,
    write,
    img,
    png
};
