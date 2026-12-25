// node dat_extract.js other.dat outDir "regex" [list] - reads Gorky 17 archives (u32 count, 128-byte records from byte 32: offset, size, 8 bytes, name)
const fs = require('fs');
const [d, o, re, l] = process.argv.slice(2), fd = fs.openSync(d, 'r'), h = Buffer.alloc(4);
fs.readSync(fd, h, 0, 4, 0);
const n = h.readUInt32LE(0), t = Buffer.alloc(n * 128);
fs.readSync(fd, t, 0, t.length, 32);
const R = new RegExp(re, 'i');
let k = 0;
for (let i = 0; i < n; i++) {
    const r = t.subarray(i * 128, i * 128 + 128), nm = r.subarray(16).toString('latin1').replace(/\0.*$/s, '');
    if (!R.test(nm))
        continue;
    const a = r.readUInt32LE(0), s = r.readUInt32LE(4);
    k++;
    if (l) {
        console.log(nm, s);
        continue;
    }
    const b = Buffer.alloc(s);
    fs.readSync(fd, b, 0, s, a);
    fs.writeFileSync(o + '/' + nm.split('\\').pop().toLowerCase(), b);
}
console.log('plikow', k, 'z', n);
