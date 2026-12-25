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
        if (t.includes('0x' + a))
            ((R[a] ??= {})[f] ??= []).push(m[1] + ' ' + t.replace(/\s+/g, ' '));
}
for (const a of w) {
    console.log('##', a);
    for (const k in R[a] || {})
        console.log('  f_' + k + ' (' + R[a][k].length + '): ' + R[a][k].slice(0, 2).join(' ; '));
}
