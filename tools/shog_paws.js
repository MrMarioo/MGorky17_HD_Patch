'use strict';
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, out] = process.argv.slice(2);
const ch = readChunks(fs.readFileSync(inp)), at = ch.findIndex(c => c.type === 4),
      o = parseObject(ch[at].raw, ch[at + 1].raw, ch[at + 2].raw, ch[at + 3].raw);
const ARM = new Set([ 18, 19, 20, 21, 22, 37, 38, 39, 40, 41 ]), norm = w => {
    const s = w.reduce((a, x) => a + x[1], 0);
    return w.filter(x => x[1] > 0).map(x => [x[0], x[1] * 100 / s]);
};
const add = (m, b, v) => m.set(b, (m.get(b) || 0) + v);
let na = 0, nh = 0;
for (const v of o.verts) {
    const [x, y, z] = v.p;
    const m = new Map();
    const isArm = process.env.LAPY_RUCH && z > -19.5 && z < -12.5 && y < 8.3 && Math.abs(x) > 1.4;
    if (isArm) {
        na++;
        const R = x > 0, sh = R ? 20 : 39, el = R ? 21 : 40, t = Math.min(1, Math.max(0, (y - 7.3) / 1));
        const body = new Map();
        for (const [b, w] of v.w)
            if (!ARM.has(b))
                add(body, b, w);
        const bs = [...body.values() ].reduce((a, b) => a + b, 0) || 1;
        const u = Math.min(1, Math.max(0, (y - 4.5) / 2.5));
        const armW = new Map([ [ sh, u ], [ el, 1 - u ] ]);
        for (const [b, w] of armW)
            add(m, b, w * (1 - t) * 100);
        for (const [b, w] of body)
            add(m, b, w / bs * t * 100);
    } else {
        let moved = 0;
        for (const [b, w] of v.w) {
            if (ARM.has(b)) {
                add(m, z > -18 ? 42 : 26, w);
                moved = 1;
            } else
                add(m, b, w);
        }
        nh += moved;
    }
    v.w = norm([...m.entries() ]);
}
const w = writeObject(o);
fs.writeFileSync(out, Buffer.concat(ch.map((x, i) => i >= at && i < at + 4 ? w[x.type] : x.raw)));
console.log('punkty lap', na, 'punkty bez kosci lapek (na glowe)', nh);
