// node find_code.js regex [context] - instructions matching regex, prefixed with their function
const L = require('fs').readFileSync(__dirname + '/../../../asm/g.asm', 'utf8').split('\n');
const I = [], C = new Set();
for (const l of L) {
    const m = l.match(/^\s+([0-9a-f]+):\t(.*)/);
    if (!m)
        continue;
    const t = m[2].replace(/\s+/g, ' ').replace(/DWORD PTR /g, '').trim();
    I.push([ parseInt(m[1], 16), t ]);
    const c = t.match(/^call 0x([0-9a-f]+)/);
    if (c)
        C.add(parseInt(c[1], 16));
}
let f = 0;
const r = new RegExp(process.argv[2]), n = +process.argv[3] || 0;
I.forEach(([ a, t ], i) => {
    if (C.has(a))
        f = a;
    if (r.test(t))
        console.log(f.toString(16) + ': ' +
                    I.slice(Math.max(0, i - n), i + 1 + n).map(x => x[0].toString(16) + ' ' + x[1]).join('; '));
});
