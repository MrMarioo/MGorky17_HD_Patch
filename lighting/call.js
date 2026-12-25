const L = require('fs').readFileSync(__dirname + '/asm/g.asm', 'utf8').split('\n');
let f = '?', pn = true;
const w = process.argv.slice(2), R = {};
for (const l of L) {
    const m = l.match(/^\s+([0-9a-f]+):\t(.*)/);
    if (!m)
        continue;
    const t = m[2].trim();
    if (/^nop/.test(t)) {
        pn = true;
        continue;
    }
    if (pn && m[1].endsWith('0'))
        f = m[1];
    pn = /^ret|^jmp/.test(t);
    for (const a of w)
        if (new RegExp('(call|jmp|push|mov).*0x' + a + '$').test(t))
            (R[a] ??= []).push(m[1] + '(f_' + f + ')' + (t.startsWith('call') ? '' : ' ' + t));
}
for (const a of w)
    console.log('<-', a, (R[a] || []).join('  '));
