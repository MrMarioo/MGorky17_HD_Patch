// Parts of the captain by position on the model and by colour (skin and hair); weight 0..1, soft at the borders, sum 1.
const sm = (x, a, c) => {
    const t = Math.min(1, Math.max(0, (x - a) / (c - a)));
    return t * t * (3 - 2 * t);
};
const lum = c => .299 * c[0] + .587 * c[1] + .114 * c[2];
exports.sm = sm;
exports.lum = lum;
exports.NAMES = [ 'skora', 'wlosy', 'bluza', 'mundur', 'buty' ];
// p = position, c = colour of the texel, m = borders: boot = top of the boots, hem = lower edge of the jacket, arm = arm hole, neck = lowest skin of the neck, head = everything above it is head at the back and in front, skin = brightness of the darkest skin, collar = height up to which the collar may cover the back of the neck
exports.zones = (p, c, m) => {
    const [x, y, z] = p, ax = Math.abs(x), l = lum(c), edge = m.head[0] + (m.head[1] - m.head[0]) * sm(z, -2.4, .4);
    const boots = 1 - sm(y, m.boot - .08, m.boot + .08), hand = sm(ax, 11.8, 11.95),
          head = ax < 2.3 ? sm(y, edge - .06, edge + .06) : 0, arm = y > 9 ? sm(ax, m.arm - .15, m.arm + .15) : 0;
    const warm = sm(c[0] / Math.max(1, c[1]), 1.1, 1.16), bright = sm(l, ...m.skin),
          neck = ax < 2.2 && y > m.neck ? warm * bright * (1 - head) : 0;
    const high = m.collar ? Math.max(sm(y, m.collar - .1, m.collar + .1), warm, sm(z, -1.6, -1.2)) : 1;
    const hair = head * (1 - sm(l, ...m.hair)) * (m.collar ? sm(y, 15.15, 15.3) : 1),
          skin = Math.max(hand, (head - hair) * high, neck), rest = 1 - Math.min(1, skin + hair),
          jacket = sm(y, m.hem - .05, m.hem + .05) * (1 - arm);
    return {
        skora : skin,
        wlosy : hair,
        bluza : rest * jacket,
        mundur : rest * (1 - jacket) * (1 - boots),
        buty : rest * (1 - jacket) * boots
    };
};
