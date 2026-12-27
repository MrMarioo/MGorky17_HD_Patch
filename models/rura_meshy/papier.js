// Place of the scrap of paper in the original: its middle in duza_rura and the point of the outer wall that shows it
const UV = [ .4445, .525 ];
exports.UV = UV;
// box of the scrap in the original texture, with its shadow
exports.BOX = [ .375, .43, .51, .69 ];
exports.find = (o, p) => {
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    for (const f of o.faces) {
        const [a, b, c] = f.map(i => o.verts[i]), q = [ a, b, c ].map(v => {
            const d = v.p.map((x, k) => x - p.c[k]);
            return [ dot(d, p.ex), dot(d, p.up), dot(d, p.ez) ];
        });
        if (q.some(v => Math.hypot(v[0], v[2]) < 4.45))
            continue;
        const D = (b.uv[1] - c.uv[1]) * (a.uv[0] - c.uv[0]) + (c.uv[0] - b.uv[0]) * (a.uv[1] - c.uv[1]);
        const u = ((b.uv[1] - c.uv[1]) * (UV[0] - c.uv[0]) + (c.uv[0] - b.uv[0]) * (UV[1] - c.uv[1])) / D;
        const v = ((c.uv[1] - a.uv[1]) * (UV[0] - c.uv[0]) + (a.uv[0] - c.uv[0]) * (UV[1] - c.uv[1])) / D;
        if (u < 0 || v < 0 || u + v > 1)
            continue;
        const m = [ 0, 1, 2 ].map(k => u * q[0][k] + v * q[1][k] + (1 - u - v) * q[2][k]);
        return {a : Math.atan2(m[0], m[2]), h : m[1]};
    }
};
