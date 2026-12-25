// node field_uses.js - reads of mesh fields reached through model+0x24 (small register dataflow inside each function)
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
let f = 0, T = {};
const D = /^\w+ (e[a-ds][xip]|ebp)\b/;
for (const [a, t] of I) {
    if (C.has(a)) {
        f = a;
        T = {};
    }
    for (const r in T) {
        const m = t.match(new RegExp('\\[' + r + '\\+0x(74|78|7c|80|84|4c|50|54|58|5c|60|28|2c|30|20|24)\\]'));
        if (m && a - T[r] < 200)
            console.log(f.toString(16), a.toString(16), t, ' (from ' + T[r].toString(16) + ')');
    }
    const m = t.match(/^mov (e\w\w),\[(e\w\w)\+0x24\]$/);
    if (m) {
        T[m[1]] = a;
        continue;
    }
    if (/^call/.test(t)) {
        for (const r of ['eax', 'ecx', 'edx'])
            delete T[r];
        continue;
    }
    const w = t.match(/^(mov|lea|pop|xor|movzx|fnstsw) (e\w\w)\b/);
    if (w)
        delete T[w[2]];
}
