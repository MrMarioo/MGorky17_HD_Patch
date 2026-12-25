// node xref.js addr.. - functions that use an address
const L = require('fs').readFileSync(__dirname + '/asm/g.asm', 'utf8').split('\n');
const C = new Set();
for (const l of L) {
    const m = l.match(/call\s+0x([0-9a-f]+)$/);
    if (m)
        C.add(m[1]);
}
let f = '?';
const w = process.argv.slice(2).map(x => x.toLowerCase());
const R = {};
for (const l of L) {
    const m = l.match(/^\s+([0-9a-f]+):\t(.*)/);
    if (!m)
        continue;
    if (C.has(m[1]))
        f = m[1];
    for (const a of w)
        if (m[2].includes('0x' + a))
            ((R[a] ??= {})[f] ??= []).push(m[1] + ' ' + m[2].trim().replace(/\s+/g, ' '));
}
for (const a of w) {
    console.log('##', a);
    for (const k in R[a] || {})
        console.log('  f_' + k + ' (' + R[a][k].length + '): ' + R[a][k].slice(0, 3).join(' ; '));
}
