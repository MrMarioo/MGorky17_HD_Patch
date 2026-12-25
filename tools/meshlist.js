// node meshlist.js dir - every .msh: objects, vertices, triangles, joints, bounds, texture names
const fs = require('fs');
const {readChunks, parseObject} = require('./msh_smooth.js');
const d = process.argv[2];
for (const f of fs.readdirSync(d).filter(x => /\.msh$/i.test(x))) {
    try {
        const c = readChunks(fs.readFileSync(d + '/' + f));
        let o = 0, v = 0, t = 0, lo = [ 1e9, 1e9, 1e9 ], hi = [ -1e9, -1e9, -1e9 ], b = new Set();
        c.forEach((x, i) => {
            if (x.type !== 4)
                return;
            const p = parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw);
            o++;
            v += p.verts.length;
            t += p.faces.length;
            for (const q of p.verts) {
                q.p.forEach((z, k) => {
                    lo[k] = Math.min(lo[k], z);
                    hi[k] = Math.max(hi[k], z);
                });
                for (const w of q.w)
                    b.add(w[0]);
            }
        });
        const s = c.filter(x => x.type === 9)
                      .map(x => x.raw.subarray(8).toString('latin1').replace(/[^\x20-\x7e]+/g, ' ').trim());
        console.log(f.padEnd(26), 'ob', o, 'w', v, 'tr', t, 'kosci', b.size, 'rozm',
            lo.map((x, k) => (hi[k] - x).toFixed(1)).join('x'), '|', s.join(','));
    } catch (e) {
        console.log(f, 'BLAD', e.message);
    }
}
