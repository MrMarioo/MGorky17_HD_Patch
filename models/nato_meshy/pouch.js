// Shape of the belt kit: two pairs of pouches in front (18 to 88 degrees from the middle) and one bag at the back.
const sm = (x, a, c) => {
    const t = Math.min(1, Math.max(0, (x - a) / (c - a)));
    return t * t * (3 - 2 * t);
};
exports.sm = sm;
const AXIS = -1.3, BIN = 10;
const angle = p => Math.atan2(p[0], p[2] - AXIS) * 180 / Math.PI, radius = p => Math.hypot(p[0], p[2] - AXIS);
// points = surface points of the model; returns a test: 1 = the point belongs to a pouch, 0 = body, belt or jacket
exports.pouches = points => {
    const n = 360 / BIN, R = new Float64Array(n);
    for (const p of points)
        if (p[1] > 5.35 && p[1] < 5.55 && Math.abs(p[0]) < 4.5) {
            const a = (angle(p) + 360) / BIN, i = Math.floor(a);
            for (const k of [i, i + 1])
                R[k % n] = Math.max(R[k % n], radius(p));
        }
    const base = a => {
        const t = (a + 360) / BIN, i = Math.floor(t);
        return R[i % n] + (R[(i + 1) % n] - R[i % n]) * (t - i);
    };
    return p => {
        const a = angle(p), arc = Math.abs(a) > 14 && Math.abs(a) < 90 || Math.abs(a) > 133;
        return arc && p[1] > 5.5 && p[1] < 8.7 && Math.abs(p[0]) < 4.5
                   ? sm(radius(p) - base(a), .1, .22) * sm(p[1], 5.55, 5.68)
                   : 0;
    };
};
