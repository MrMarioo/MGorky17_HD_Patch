// crop.js in.obj out.obj x0 x1 y0 y1 z0 z1 : keep faces with all verts in box
const fs = require('fs');
const [i, o, ...b] = process.argv.slice(2), B = b.map(Number);
const L = fs.readFileSync(i, 'utf8').split('\n'), V = [];
for (const l of L)
    if (l.startsWith('v '))
        V.push(l.split(' ').slice(1).map(Number));
const ok = V.map(p => p[0] >= B[0] && p[0] <= B[1] && p[1] >= B[2] && p[1] <= B[3] && p[2] >= B[4] && p[2] <= B[5]);
const F = L.filter(l => l.startsWith('f ') && l.slice(2).split(' ').every(s => ok[parseInt(s) - 1]));
const vt = L.filter(l => l.startsWith('vt '));
const c = V[ok.indexOf(true)];
fs.writeFileSync(o, V.map((p, k) => 'v ' + (ok[k] ? p : c).join(' ')).concat(vt, F).join('\n'));
console.log(F.length);
