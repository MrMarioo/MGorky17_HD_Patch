const fs = require('fs');
const [, , inp, out, minY] = process.argv;
const L = fs.readFileSync(inp, 'utf8').split('\n');
const V = [], T = [], F = [], M = [];
let mt = '';
for (const l of L) {
    if (l.startsWith('v '))
        V.push(l);
    else if (l.startsWith('vt '))
        T.push(l);
    else if (l.startsWith('usemtl'))
        mt = l;
    else if (l.startsWith('f ')) {
        const ix = l.slice(2).trim().split(' ').map(s => s.split('/').map(x => parseInt(x) - 1));
        if (ix.every(q => +V[q[0]].split(' ')[2] > +minY)) {
            F.push(ix);
            M.push(mt);
        }
    }
}
const vm = new Map(), tm = new Map(), ov = [], ot = [], of = [];
let last = '';
F.forEach((ix, k) => {
    if (M[k] !== last) {
        of.push(M[k]);
        last = M[k];
    }
    of.push('f ' + ix.map(([ v, t ]) => {
                         if (!vm.has(v)) {
                             vm.set(v, ov.length + 1);
                             ov.push(V[v]);
                         }
                         if (!tm.has(t)) {
                             tm.set(t, ot.length + 1);
                             ot.push(T[t]);
                         }
                         return vm.get(v) + '/' + tm.get(t);
                     }).join(' '));
});
fs.writeFileSync(out, [...ov, ...ot, ...of ].join('\n'));
