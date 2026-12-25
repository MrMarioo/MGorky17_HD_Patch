const fs = require('fs');
for (const f of process.argv.slice(2)) {
    const b = fs.readFileSync(f);
    let o = 4;
    const n = b.readUInt32LE(0), r = [];
    const s = () => {
        const l = b.readUInt32LE(o);
        o += 4;
        const t = b.toString('latin1', o, o + l).replace(/\0.*/, '');
        o += l;
        return t;
    };
    try {
        for (let i = 0; i < n; i++) {
            const m = s(), a = b.readUInt32LE(o), e = b.readUInt32LE(o + 4);
            o += 12;
            const k = b.readUInt32LE(o);
            o += 4;
            for (let j = 0; j < k; j++) {
                s();
                o += 5;
            }
            r.push(m + ' ' + a + '-' + e);
        }
    } catch (e) {
        r.push('BLAD')
    }
    console.log(f.split('/').pop() + ': ' + r.join(', '));
}
