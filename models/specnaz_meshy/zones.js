// Parts of the uniform by position on the model (the same skeleton for specnaz, nato and cpt); weight 0..1, soft at the borders.
const sm = (x, a, c) => {
    const t = Math.min(1, Math.max(0, (x - a) / (c - a)));
    return t * t * (3 - 2 * t);
};
exports.sm = sm;
// p = position, edge = height of the upper edge of the boots, hem = lower edge of the vest, arm = distance of the arm hole from the middle, neck = bottom of the balaclava at the back and in front
exports.zones = (p, m) => {
    const [x, y, z] = p, ax = Math.abs(x), neck = m.neck[0] + (m.neck[1] - m.neck[0]) * sm(z, -2.4, .4);
    const boots = 1 - sm(y, m.boot - .08, m.boot + .08), hand = sm(ax, 11.8, 11.95),
          head = ax < 2.2 ? sm(y, neck - .08, neck + .08) : 0, arm = y > 9 ? sm(ax, m.arm - .1, m.arm + .1) : 0;
    const vest = sm(y, m.hem - .06, m.hem + .06) * (1 - arm) * (1 - head);
    return {
        glowa : head,
        kamizelka : vest,
        mundur : Math.max(0, 1 - boots - hand - head - vest),
        buty : boots,
        dlonie : hand
    };
};
