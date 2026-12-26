// node pouches.js in.glb out.glb [SCALE=.55] : belt pouches made flatter, so that the hands and forearms do not sink into them
const {readGlb, waist} = require('./waist.js');
const [inp, out, scale = '.55'] = process.argv.slice(2), {P, write} = readGlb(inp), W = waist(P), ZC = -1.3;
let n = 0, before = 0, after = 0;
for (const p of P) {
    const {radius : r, jacket, part} = W(p);
    if (!part || r <= jacket)
        continue;
    const q = jacket + (r - jacket) * (1 - part * (1 - +scale));
    before = Math.max(before, r - jacket);
    after = Math.max(after, q - jacket);
    p[0] *= q / r;
    p[2] = ZC + (p[2] - ZC) * q / r;
    n++;
}
write(out);
console.log('ladownice: punktow', n, 'odstaja od bluzy', before.toFixed(2), '->', after.toFixed(2));
