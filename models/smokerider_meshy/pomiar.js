// node pomiar.js : distance of the rifle muzzles and of the soles from the original in the real animations
const A = require('../../tools/anim_lib.js'), FR = JSON.parse(require('fs').readFileSync('bron_uklad.json'));
const bfr = n => A.bfr('../_test_anim/pliki/' + n + '.bfr'), old = n => A.load('../orig/' + n + '.msh'),
      now = n => A.load('_z_' + n + '_cap.msh');
const tip = (o, L) => {
    const h = o.verts.map(v => L.z.reduce((s, x, k) => s + x * (v.p[k] - L.c[k]), 0)),
          top = h.reduce((a, b) => Math.max(a, b)),
          I = h.map((x, i) => [x, i]).filter(q => q[0] > top - .4).map(q => q[1]);
    return V => [0, 1, 2].map(k => I.reduce((s, i) => s + V[i][k], 0) / I.length);
};
for (const [n, L, a, b] of [[ 'smokerider', FR.wierzchowiec, 189, 273 ], [ 'smokestrzelec', FR.strzelec, 197, 279 ]]) {
    const B = bfr(n), o = old(n)[0], w = now(n)[0], f = tip(o, L), g = tip(w, L), D = [];
    for (let k = a; k <= b; k++) {
        const p = f(A.poseG(o, B, k)), q = g(A.poseG(w, B, k));
        D.push(Math.hypot(...p.map((x, i) => x - q[i])));
    }
    console.log(n, 'koniec lufy w strzale: srednio', (D.reduce((x, y) => x + y) / D.length).toFixed(2), 'najwiecej',
        Math.max(...D).toFixed(2));
}
const B = bfr('smokerider'), low = (m, k) => A.poseG(m, B, k).reduce((s, p) => Math.min(s, p[1]), 1e9),
      o = old('smokerider')[1], w = now('smokerider')[1];
let m = 0;
for (let k = 581; k <= 706; k += 3)
    m = Math.max(m, Math.abs(low(o, k) - low(w, k)));
console.log('stopy w chodzie i oddechu: roznica najwyzej', m.toFixed(2));
for (const n of ['smokerider', 'smokepilot', 'smokestrzelec'])
    console.log(n, 'trojkaty', old(n).map(x => x.faces.length).join('+'), '->',
        now(n).map(x => x.faces.length).join('+'), '| teraz w paczce',
        A.load('../raw_all/gfx_3d/' + n + '.msh').map(x => x.faces.length).join('+'));
