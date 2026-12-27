// what every texel of the new texture shows, from its colour and its place on the standing body
const {lum} = require('./image.js'), {blur, N} = require('./atlas.js'),
      {sub, add, times, dot, len, clamp, ramp} = require('./mesh.js');
const NAMES = [ 'skora', 'wlosy', 'kurtka', 'koszula', 'rana piersi', 'dzinsy', 'rany nog', 'buty' ];
const [SKIN, HAIR, COAT, SHIRT, CHEST, JEANS, LEGS, BOOTS] = NAMES.keys();
// middle and radius of the torn places in the trousers
const TORN = [ [ -3.4, 7.7, 4, 1.7 ], [ 2.9, 9.2, 7, 1.6 ], [ 2.9, 9, 4.1, 1 ] ];
const THIGHS = [ [ [ -2.6, 5, 0 ], [ -4.6, 6.4, 8.6 ] ], [ [ 2.4, 5.2, 0 ], [ 3.05, 7.2, 7.8 ] ] ];
const fromLine = (p, [ a, b ]) => {
    const d = sub(b, a), t = clamp(dot(sub(p, a), d) / dot(d, d), 0, 1);
    return len(sub(p, add(a, times(d, t))));
};

const guess = (p, [ r, g, b ]) => {
    const [x, y, z] = p, L = lum(r, g, b), red = r - (g + b) / 2;
    if (x < -12.2 || x > 13.8)
        return L > 78 || (red > 22 && r > 75 && x < -13.2) ? SKIN : COAT;
    if (z < -11.9) {
        const neck = Math.hypot(x + .1, (y - 5.1) * .9);
        if (z < -14.4 || (z < -13.4 && neck < 2.02))
            return L < 46 && red < 13 ? HAIR : SKIN;
        if (L < 40 && red < 9 && y < 5)
            return HAIR;
        return neck < 1.75 ? SKIN : L > 88 || (Math.abs(x) < 2.4 && y > 7 && r < b * 1.32) ? SHIRT : COAT;
    }
    if (z > 13.4 && r > b * 1.12)
        return BOOTS;
    if (TORN.some(([ a, c, d, s ]) => Math.hypot(x - a, y - c, z - d) < s) && red > 14)
        return LEGS;
    if (TORN.some(([ a, c, d, s ]) => Math.hypot(x - a, y - c, z - d) < s * 1.35))
        return JEANS;
    if (z > -1 && Math.abs(x) < 7.5 && (b > r * .93 || z > 6 || (z > .2 && THIGHS.some(l => fromLine(p, l) < 2.1))))
        return JEANS;
    const shirt = z > -7.5 ? z < -.9 && Math.hypot((x + .35) / 4.15, (y - 4.5) / 3.45) < (x < -2.5 ? 1.12 : 1.04)
                           : x > -2.6 - .6 * ramp((z + 9.2) / 1.2) && x < 1.85 && y > 5.5;
    if (!shirt || (z > -1.45 && L < 80 && r > b * 1.32))
        return COAT;
    const wound = Math.hypot((x - .4) / 2.5, (z + 6.6) / 3.5);
    return y > 6 && (wound < .72 || (wound < 1 && red > 12)) ? CHEST : SHIRT;
};

exports.NAMES = NAMES;
exports.split = ({used, color, place}) => {
    const soft = blur(used, color, 3, 3), first = new Float32Array(N * NAMES.length), K = NAMES.length;
    for (const i of used)
        first[i * K + guess(place.subarray(i * 3, i * 3 + 3), soft.subarray(i * 3, i * 3 + 3))] = 1;
    const wide = blur(used, first, K, 6), hard = new Uint8Array(N);
    const vote = first.fill(0);
    for (const i of used) {
        let best = 0;
        for (let k = 1; k < K; k++)
            if (wide[i * K + k] > wide[i * K + best])
                best = k;
        hard[i] = best;
        vote[i * K + best] = 1;
    }
    return {hard, weights : blur(used, vote, K, 2)};
};
Object.assign(exports, {SKIN, HAIR, COAT, SHIRT, CHEST, JEANS, LEGS, BOOTS});
