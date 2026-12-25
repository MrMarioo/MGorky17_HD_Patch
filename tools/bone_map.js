// node bone_map.js model.msh out.obj palette.png "0,1,2;3,4;..."  -> mesh coloured by bone group (last colour = unlisted bones)
const fs = require('fs'), zlib = require('zlib'), {readChunks, parseObject} = require('./msh_smooth.js');
const [msh, obj, pal, spec = ''] = process.argv.slice(2),
                             groups = spec ? spec.split(';').map(s => s.split(',').map(Number)) : [];
const base = [
    [ 255, 60, 60 ], [ 60, 120, 255 ], [ 255, 220, 0 ], [ 0, 220, 220 ], [ 0, 150, 0 ], [ 140, 220, 100 ],
    [ 255, 140, 0 ], [ 170, 80, 255 ], [ 255, 0, 255 ], [ 255, 140, 200 ], [ 120, 100, 60 ], [ 0, 90, 130 ],
    [ 150, 30, 30 ], [ 180, 255, 220 ]
];
const col = groups.map((_, i) => base[i % base.length]).concat([ [ 230, 230, 230 ] ]), n = col.length;
const crc = b => {
    let c = -1;
    for (const x of b) {
        c ^= x;
        for (let k = 0; k < 8; k++)
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    return (c ^ -1) >>> 0;
};
const chunk = (t, d) => {
    const l = Buffer.alloc(4), k = Buffer.alloc(4), q = Buffer.concat([ Buffer.from(t), d ]);
    l.writeUInt32BE(d.length);
    k.writeUInt32BE(crc(q));
    return Buffer.concat([ l, q, k ]);
};
const h = Buffer.alloc(13);
h.writeUInt32BE(n, 0);
h.writeUInt32BE(1, 4);
h[8] = 8;
h[9] = 2;
fs.writeFileSync(pal, Buffer.concat([
    Buffer.from([ 137, 80, 78, 71, 13, 10, 26, 10 ]), chunk('IHDR', h),
    chunk('IDAT', zlib.deflateSync(Buffer.from([ 0, ...col.flat() ]))), chunk('IEND', Buffer.alloc(0))
]));
const c = readChunks(fs.readFileSync(msh)), cent = {};
let V = '', F = '', off = 1, oi = 0;
const top = v => v.w.reduce((a, b) => b[1] > a[1] ? b : a)[0], grp = b => {
    const i = groups.findIndex(g => g.includes(b));
    return i < 0 ? n - 1 : i;
};
c.forEach((x, i) => {
    if (x.type !== 4)
        return;
    const o = parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw);
    for (const v of o.verts) {
        V += 'v ' + v.p.join(' ') + '\n';
        const k = oi + ':' + top(v);
        (cent[k] = cent[k] || []).push(v.p);
    }
    for (const t of o.faces) {
        const g = t.map(j => grp(top(o.verts[j]))).sort((a, b) => a - b)[1] + 1;
        F += 'f ' + t.map(j => (j + off) + '/' + g).join(' ') + '\n';
    }
    off += o.verts.length;
    oi++;
});
fs.writeFileSync(obj, V + col.map((_, i) => 'vt ' + (i + .5) / n + ' .5').join('\n') + '\n' + F);
for (const k in cent)
    console.log(k, cent[k].length,
        [ 0, 1, 2 ].map(a => (cent[k].reduce((s, p) => s + p[a], 0) / cent[k].length).toFixed(1)).join(' '));
