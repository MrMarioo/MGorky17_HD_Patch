// node stride.js - functions of the exe that step through 0x88-byte mesh objects
const L = require('fs').readFileSync(__dirname + '/../../../asm/g.asm', 'utf8').split('\n');
const I = [], C = new Set();
for (const l of L) {
    const m = l.match(/^\s+([0-9a-f]+):\t(.*)/);
    if (!m)
        continue;
    const t = m[2].replace(/\s+/g, ' ');
    I.push([ parseInt(m[1], 16), t ]);
    const c = t.match(/^call 0x([0-9a-f]+)/);
    if (c)
        C.add(parseInt(c[1], 16));
}
let f = 0;
for (let i = 0; i < I.length; i++) {
    const [a, t] = I[i];
    if (C.has(a))
        f = a;
    const hit = /(add|sub|imul|push) .*0x88$/.test(t) && !/esp/.test(t) ||
                (/^shl (\w+),0x4$/.test(t) && I.slice(i + 1, i + 5).some(x => /^(shl \w+,0x3|lea .*\*8)/.test(x[1])));
    if (hit)
        console.log(f.toString(16), a.toString(16), t, '|', I.slice(i + 1, i + 5).map(x => x[1]).join('; '));
}
