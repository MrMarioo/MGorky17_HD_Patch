const fs = require('fs');
const R = 'D:/Steam/steamapps/common/Gorky 17/dat/';
const base = fs.readFileSync(R + 'common/sprite.dat');
const L = b => {
    const n = b.readUInt32LE(0), r = [];
    for (let i = 0; i < n; i++) {
        const o = 32 + i * 128;
        r.push({
            n : b.toString('latin1', o + 16, o + 128).replace(/\0.*$/s, ''),
            a : b.readUInt32LE(o),
            l : b.readUInt32LE(o + 4),
            h : b.subarray(o + 8, o + 16).toString('hex')
        });
    }
    return r;
};
let c = {};
for (const d of fs.readdirSync(R)) {
    const f = R + d + '/sprite.dat';
    if (d === 'common' || !fs.existsSync(f))
        continue;
    for (const e of L(fs.readFileSync(f)))
        if (/icon|menu|face/i.test(e.n))
            c[e.n] = (c[e.n] || 0) + 1;
}
console.log('ikony w mapach', c);
const l = L(base);
console.log('rozmiar', base.length);
for (const e of [...l.slice(0, 3), ...l.slice(-3)])
    console.log(e.n, e.a, e.l, e.h, 'mod32', e.a % 32);
let ok = 0;
for (let i = 1; i < l.length; i++)
    if (l[i].a === Math.ceil((l[i - 1].a + l[i - 1].l) / 32) * 32)
        ok++;
console.log('wyrownanie 32 ciagle', ok, '/', l.length - 1);
