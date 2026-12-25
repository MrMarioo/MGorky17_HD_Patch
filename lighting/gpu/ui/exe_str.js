const d = require('fs').readFileSync('D:/Steam/steamapps/common/Gorky 17/gorky17.exe');
const pe = d.readUInt32LE(0x3c), n = d.readUInt16LE(pe + 6), o = pe + 24 + d.readUInt16LE(pe + 20);
const S = [];
for (let i = 0; i < n; i++) {
    const q = o + 40 * i;
    S.push([ d.readUInt32LE(q + 12) + 0x400000, d.readUInt32LE(q + 16), d.readUInt32LE(q + 20) ]);
}
const f = va => {
    for (const s of S)
        if (va >= s[0] && va < s[0] + s[1])
            return s[2] + va - s[0];
    return -1
};
const str = va => {
    const p = f(va);
    if (p < 0)
        return null;
    let e = p;
    while (d[e] >= 32 && d[e] < 127)
        e++;
    return d.toString('latin1', p, e);
};
if (process.argv[2] == 't') {
    const p = f(0x405fdc);
    for (let i = 0; i < 6; i++)
        console.log(i + 1, d.readUInt32LE(p + 4 * i).toString(16));
    process.exit();
}
const L = require('fs').readFileSync('asm/g.asm', 'utf8').split(/\r?\n/);
for (const r of process.argv.slice(2)) {
    const [a, b] = r.split('-').map(x => parseInt(x, 16));
    const out = [];
    for (const l of L) {
        const m = l.match(/^\s+([0-9a-f]+):\t(.*)/);
        if (!m)
            continue;
        const v = parseInt(m[1], 16);
        if (v < a || v >= b)
            continue;
        const q = m[2].match(/0x(5[0-3][0-9a-f]{4})\b/);
        if (q) {
            const s = str(parseInt(q[1], 16));
            if (s && s.length > 3)
                out.push(s);
        }
    }
    console.log(r, JSON.stringify([...new Set(out) ].slice(0, 14)));
}
