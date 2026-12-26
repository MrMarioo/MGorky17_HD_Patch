// node measure_colour.js model.msh texture.png [model.msh texture.png ...] : area-weighted colour of the used texture, per part of the body
const A = require('../../tools/anim_lib.js'), {readPng} = require('../../tools/pngread.js'), a = process.argv.slice(2);
const L = c => .299 * c[0] + .587 * c[1] + .114 * c[2];

function part(p, c) {
    const x = Math.abs(p[0]), [ R, G, B ] = c;
    if (x > 12.2)
        return 'dlonie';
    if (p[1] > 23.6 && Math.hypot(p[0], p[2] + 1) < 2.6)
        return p[1] > 26 ? 'wlosy' : p[2] > -.2 ? 'twarz' : 'glowa bok i tyl';
    if (p[1] < 2)
        return 'buty';
    const kind = R > 1.8 * G && R > 90 ? ' czerwone' : Math.min(R, G, B) > 135 ? ' biale' : ' niebieskie';
    if (p[1] < 13.5 && p[1] > 3.5)
        return 'spodnie' + kind;
    if (p[1] > 15.5 && p[1] < 22.5 && x < 11)
        return 'bluza' + kind;
    return null;
}

for (let i = 0; i < a.length; i += 2) {
    const o = A.load(a[i]).sort((x, y) => y.verts.length - x.verts.length)[0], t = readPng(a[i + 1]), S = {};
    for (const f of o.faces) {
        const [p, q, r] = f.map(k => o.verts[k]), e = q.p.map((x, k) => x - p.p[k]), g = r.p.map((x, k) => x - p.p[k]);
        const ar = Math.hypot(e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]) / 2,
              n = Math.max(1, Math.ceil(Math.sqrt(ar / .002)));
        for (let u = 0; u < n; u++)
            for (let v = 0; v < n - u; v++) {
                const b = (u + 1 / 3) / n, c = (v + 1 / 3) / n, d = 1 - b - c,
                      m = k => p.p[k] * d + q.p[k] * b + r.p[k] * c;
                const [X, Y] = [ 0, 1 ].map(k => {
                    const w = p.uv[k] * d + q.uv[k] * b + r.uv[k] * c, s = k ? t.h : t.w;
                    return Math.min(s - 1, Math.floor((w - Math.floor(w)) * s));
                });
                const col = [...t.px.subarray((Y * t.w + X) * 3, (Y * t.w + X) * 3 + 3) ], w = ar / (n * (n + 1) / 2);
                for (const z of ['calosc', part([ 0, 1, 2 ].map(m), col)])
                    if (z) {
                        const s = S[z] ??= [ 0, 0, 0, 0 ];
                        s[0] += w;
                        col.forEach((x, k) => s[k + 1] += x * w);
                    }
            }
    }
    console.log(a[i + 1]);
    for (const k of Object.keys(S).sort()) {
        const c = S[k].slice(1).map(x => x / S[k][0]);
        console.log('  ' + k.padEnd(20), (S[k][0] / S.calosc[0] * 100).toFixed(1).padStart(5) + '%', 'jasnosc',
            L(c).toFixed(1).padStart(6), ' RGB', c.map(x => x.toFixed(0)).join(' '));
    }
}
