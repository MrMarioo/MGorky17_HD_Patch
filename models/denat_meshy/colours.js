// mean colours of the materials on a model lying on the ground, by surface; only what can be seen from above counts
const {lum} = require('./image.js'), {sub, cross, len} = require('./mesh.js');

// list of {rgb, w, name} : m = {P, T, I}, name(place, rgb, texel) gives the material
exports.samples = (m, t, name) => {
    const out = [], K = 8, corner = (A, i, w) => Array.from(A.subarray(i * w, i * w + w));
    for (let f = 0; f < m.I.length; f += 3) {
        const v = [ m.I[f], m.I[f + 1], m.I[f + 2] ], [ a, b, c ] = v.map(i => corner(m.P, i, 3)),
              [ ua, ub, uc ] = v.map(i => corner(m.T, i, 2));
        const n = cross(sub(b, a), sub(c, a)), area = len(n) / 2, up = n[1] / area / 2;
        if (!area || up < .05)
            continue;
        for (let i = 0; i < K; i++)
            for (let j = 0; j < 2 * (K - i) - 1; j++) {
                const p = (i + (j % 2 ? 2 : 1) / 3) / K, q = ((j >> 1) + (j % 2 ? 2 : 1) / 3) / K, r = 1 - p - q;
                const at = [ 0, 1, 2 ].map(e => a[e] * p + b[e] * q + c[e] * r);
                const [x, y] = [ 0, 1 ].map(e => ua[e] * p + ub[e] * q + uc[e] * r).map(v => v - Math.floor(v));
                const k = Math.min(t.h - 1, Math.floor(y * t.h)) * t.w + Math.min(t.w - 1, Math.floor(x * t.w));
                const rgb = [ t.rgb[k * 3], t.rgb[k * 3 + 1], t.rgb[k * 3 + 2] ];
                out.push({rgb, w : area / K / K, name : name(at, rgb, k, up)});
            }
    }
    return out;
};

// materials of the original corpse
exports.original = ([ x, y, z ], [ r, g, b ], texel, up) => {
    if (z < -14.2)
        return x > .9 || lum(r, g, b) < 26 ? 'wlosy' : 'skora';
    if (x < -12.2 || x > 14.4)
        return 'skora';
    if (z > 14)
        return 'buty';
    if (z > -.4 && !(Math.abs(x) > 4.6 && z < 3))
        return r > g * 1.35 && r > 70 ? 'rany nog' : 'dzinsy';
    if (Math.abs(x + .2) < 2.9 && y > 5 && up > .3 && z > -13)
        return r > g * 1.9 && r > 70 ? 'rana piersi' : 'koszula';
    return 'kurtka';
};

// per material and for the whole ("calosc"): surface, mean colour, mean brightness
exports.table = list => {
    const out = {};
    for (const s of list)
        for (const name of [s.name, 'calosc']) {
            const o = out[name] ||= {w : 0, rgb : [ 0, 0, 0 ]};
            o.w += s.w;
            s.rgb.forEach((v, e) => o.rgb[e] += v * s.w);
        }
    for (const o of Object.values(out)) {
        o.rgb = o.rgb.map(v => v / o.w);
        o.lum = lum(...o.rgb);
    }
    return out;
};
