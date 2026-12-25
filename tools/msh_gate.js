// Skin gate: compare dominant-bone vertex shares of the original vs the converted mesh.
// node msh_gate.js orig.msh new.msh  -> lists bones that lost their vertices (FAIL) or are far off
'use strict';
const fs = require('fs');
const {readChunks, parseObject} = require('./msh_smooth.js');
const dom = w => w.reduce((m, x) => x[1] > m[1] ? x : m, [ -1, -1 ])[0];

function shares(f) {
    const ch = readChunks(fs.readFileSync(f)), c = {};
    let n = 0;
    for (let i = 0; i < ch.length; i++)
        if (ch[i].type === 4 && ch[i + 1]?.type === 5) {
            const o = parseObject(ch[i].raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw);
            if (o.verts.length > 100 || f.includes('orig'))
                for (const v of o.verts) {
                    const d = dom(v.w);
                    c[d] = (c[d] || 0) + 1;
                    n++;
                }
            i += 3;
        }
    for (const k in c)
        c[k] /= n;
    return c;
}

const [a, b] = process.argv.slice(2), A = shares(a), B = shares(b);
let fail = 0;
for (const k of Object.keys(A).map(Number).sort((x, y) => x - y)) {
    const r = (B[k] || 0) / A[k], tag = !B[k] && A[k] > 0.015      ? 'FAIL brak'
                                        : r < 0.35 && A[k] > 0.015 ? 'FAIL malo'
                                        : r > 4                    ? 'za duzo'
                                                                   : '';
    if (tag.startsWith('FAIL'))
        fail++;
    console.log(`kosc ${String(k).padStart(2)}: oryg ${(A[k] * 100).toFixed(1)}%  nowy ${
        ((B[k] || 0) * 100).toFixed(1)}%  ${tag}`);
}
console.log(fail ? `WYNIK: ${fail} kosci bez wierzcholkow` : 'WYNIK: OK');
