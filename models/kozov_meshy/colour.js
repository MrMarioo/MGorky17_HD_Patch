// node colour.js model.msh texture.png [...] : mean colour of each material, chosen by the place on the figure and weighted by surface
const A = require('../../tools/anim_lib.js'), {readPng} = require('../../tools/pngread.js');

function material(ob, p) {
    const [x, y, z] = p, ax = Math.abs(x);
    if (ob >= 2 && ob <= 5)
        return ob < 4 ? 'ladownice' : 'torby';
    if (ob !== 6)
        return null;
    if (y > 17.5 && ax > 11.9)
        return 'dlonie';
    if (y > 24 && y < 26 && z > -.6 && ax < 1.05)
        return 'twarz';
    if (y > 17.5 && ax > 4.2 && ax < 10.8)
        return 'mundur';
    if (y < 2.6)
        return 'buty';
    if (y > 4 && y < 12.5)
        return 'mundur';
    return y > 16.6 && y < 20.8 && ax < 3.2 ? 'kamizelka' : null;
}

function colours(msh, texF) {
    const t = readPng(texF), ch = t.ch || 3, sum = {}, N = 10;
    A.load(msh).forEach((o, k) => o.faces.forEach(f => {
        const [a, b, c] = f.map(i => o.verts[i]), e = b.p.map((x, i) => x - a.p[i]), g = c.p.map((x, i) => x - a.p[i]),
                     area = Math.hypot(e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]);
        const m = material(k, a.p.map((x, i) => (x + b.p[i] + c.p[i]) / 3));
        if (!m)
            return;
        const s = sum[m] ??= [ 0, 0, 0, 0 ];
        for (let i = 0; i < N; i++)
            for (let j = 0; j < N - i; j++) {
                const p = (i + 1 / 3) / N, q = (j + 1 / 3) / N, r = 1 - p - q,
                      [ u, v ] = [ 0, 1 ].map(n => p * a.uv[n] + q * b.uv[n] + r * c.uv[n]).map(x => x - Math.floor(x)),
                      at = ((v * t.h | 0) * t.w + (u * t.w | 0)) * ch;
                for (let n = 0; n < 3; n++)
                    s[n] += t.px[at + n] * area;
                s[3] += area;
            }
    }));
    return Object.fromEntries(Object.entries(sum).map(([ m, s ]) => [m, s.slice(0, 3).map(x => x / s[3])]));
}

module.exports = {
    colours,
    material
};

if (require.main === module) {
    const a = process.argv.slice(2);
    for (let i = 0; i < a.length; i += 2) {
        console.log(a[i], a[i + 1]);
        for (const [m, c] of Object.entries(colours(a[i], a[i + 1])).sort())
            console.log('  ', m.padEnd(10), c.map(x => x.toFixed(0).padStart(4)).join(''), ' jasnosc',
                (c[0] * .299 + c[1] * .587 + c[2] * .114).toFixed(1));
    }
}
