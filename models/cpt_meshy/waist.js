// Pouches on the belt: distance of a point from the jacket under them. The jacket is the outline just above and just below the pouches, joined by a straight line.
const fs = require('fs');
const sm = (x, a, c) => {
    const t = Math.min(1, Math.max(0, (x - a) / (c - a)));
    return t * t * (3 - 2 * t);
};
const ZC = -1.3, LOW = 5.6, HIGH = 9.05, N = 72;
const polar = p => [Math.atan2(p[0], p[2] - ZC), Math.hypot(p[0], p[2] - ZC)];

const readGlb = f => {
    const b = Buffer.from(fs.readFileSync(f)), jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)),
          a = j.accessors[j.meshes[0].primitives[0].attributes.POSITION], v = j.bufferViews[a.bufferView],
          off = 28 + jl + (v.byteOffset || 0) + (a.byteOffset || 0), st = v.byteStride || 12;
    const P = Array.from({length : a.count}, (_, i) => [0, 1, 2].map(k => b.readFloatLE(off + i * st + k * 4)));
    const write = f => {
        P.forEach((p, i) => p.forEach((x, k) => b.writeFloatLE(x, off + i * st + k * 4)));
        fs.writeFileSync(f, b);
    };
    return {P, write};
};

const outline = (P, y) => {
    const r = Array(N).fill(0);
    for (const p of P)
        if (Math.abs(p[1] - y) < .1 && Math.abs(p[0]) < 4.5) {
            const [a, d] = polar(p), i = Math.floor((a / 2 / Math.PI + .5) * N) % N;
            r[i] = Math.max(r[i], d);
        }
    return r.map((_, i) => {
        let s = 0, w = 0;
        for (let k = -6; k <= 6; k++) {
            const g = Math.exp(-k * k / 12), v = r[(i + k + N) % N];
            if (v) {
                s += v * g;
                w += g;
            }
        }
        return s / w;
    });
};

// returns p => {angle, radius, jacket: radius of the jacket, part: 0..1 inside the band with the pouches}
exports.waist = P => {
    const lo = outline(P, LOW), hi = outline(P, HIGH);
    const at = (r, a) => {
        const t = (a / 2 / Math.PI + .5) * N - .5 + N, i = Math.floor(t);
        return r[i % N] + (r[(i + 1) % N] - r[i % N]) * (t - i);
    };
    return p => {
        const [angle, radius] = polar(p), t = Math.min(1, Math.max(0, (p[1] - LOW) / (HIGH - LOW)));
        const part =
            Math.abs(p[0]) > 4.6 ? 0 : sm(p[1], 5.65, 5.95) * (1 - sm(p[1], 8.75, 9.05)) * sm(Math.abs(p[0]), 1, 1.25);
        return {angle, radius, jacket : at(lo, angle) + (at(hi, angle) - at(lo, angle)) * t, part};
    };
};
exports.readGlb = readGlb;
exports.sm = sm;
