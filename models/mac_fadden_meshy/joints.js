// node joints.js [NAME] : joints of the original skeleton measured from the animation (point that moves the same with both bones)
const A = require('../../tools/anim_lib.js'), N = process.argv[2] || 'mac_fadden';
const B = A.bfr(process.env.BFR || '../_test_anim/pliki/' + N + '.bfr'), O = A.load('../orig_all/' + N + '.msh');
const M = Array.from({length : B.n}, (_, k) => Array.from({length : B.nb}, (_, j) => B.mat(k, j)));
const c = Array.from({length : B.nb}, () => [0, 0, 0, 0]);
for (const o of O)
    for (const v of o.verts)
        for (const [b, w] of v.w) {
            v.p.forEach((x, i) => c[b][i] += x * w);
            c[b][3] += w;
        }
const cen = c.map(q => q.slice(0, 3).map(x => x / q[3]));
const solve = (H, g) => {
    const m = H.map((r, i) => [...r, g[i]]);
    for (let i = 0; i < 3; i++) {
        let p = i;
        for (let r = i; r < 3; r++)
            if (Math.abs(m[r][i]) > Math.abs(m[p][i]))
                p = r;
        [m[i], m[p]] = [ m[p], m[i] ];
        for (let r = 0; r < 3; r++)
            if (r !== i) {
                const f = m[r][i] / m[i][i];
                for (let q = i; q < 4; q++)
                    m[r][q] -= f * m[i][q];
            }
    }
    return m.map((r, i) => r[3] / r[i]);
};
exports.cen = cen;
exports.joint = (a, b) => {
    const mid = [ 0, 1, 2 ].map(i => (cen[a][i] + cen[b][i]) / 2), H = [ [ 0, 0, 0 ], [ 0, 0, 0 ], [ 0, 0, 0 ] ],
          g = [ 0, 0, 0 ];
    let turn = 0;
    const D = M.map(f => f[a].map((x, i) => x - f[b][i]));
    for (const d of D)
        for (let r = 0; r < 3; r++) {
            const row = [ d[r], d[3 + r], d[6 + r] ];
            turn += row.reduce((s, x) => s + x * x, 0);
            for (let i = 0; i < 3; i++) {
                g[i] -= row[i] * d[9 + r];
                for (let j = 0; j < 3; j++)
                    H[i][j] += row[i] * row[j];
            }
        }
    // weak pull towards the middle of both bones, for joints that turn around one axis only
    const e = 1e-3 * turn + 1e-9;
    for (let i = 0; i < 3; i++) {
        H[i][i] += e;
        g[i] += e * mid[i];
    }
    const p = solve(H, g);
    let max = 0;
    for (const d of D)
        max = Math.max(
            max, Math.hypot(...[0, 1, 2].map(r => d[r] * p[0] + d[3 + r] * p[1] + d[6 + r] * p[2] + d[9 + r])));
    return {p, max, turn : Math.sqrt(turn / M.length / 2) * 57.3};
};
if (require.main === module) {
    cen.forEach((p, b) => console.log('kosc', b, 'srodek', p.map(x => x.toFixed(2)).join(' ')));
    for (let a = 0; a < B.nb; a++)
        for (let b = a + 1; b < B.nb; b++) {
            const j = exports.joint(a, b);
            if (j.max < .25)
                console.log(a, b, 'staw', j.p.map(x => x.toFixed(2)).join(' '), 'blad', j.max.toFixed(2), 'obrot',
                    j.turn.toFixed(0));
        }
}
