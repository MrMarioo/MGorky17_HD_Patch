// node detale.js in.png front_view.png out.png : draws the dark joints, the shade next to the frame and the braces, and nail heads over the holes Meshy left on the back wall
const {W, D, PAD, LIP, PANELS, brace} = require('./uklad.js'), {readPng, save, sample} = require('./obraz.js');
const [inp, view, out] = process.argv.slice(2), m = readPng(inp), v = readPng(view), im = m.rgb;
const ease = x => {
    x = Math.max(0, Math.min(1, x));
    return x * x * (3 - 2 * x);
};
const DEEP = [ 26, 17, 11 ], GROOVE = .028, HEAD = [ 114, 71 ], HR = 24, NAIL = .085;
const NAILS = {
    back : [ [ .283, .2 ], [ 6.79, .238 ], [ .28, 2.693 ], [ 6.79, 2.693 ] ]
};
const shade = (n, p, s, t) => {
    if (n === 'dark')
        return [ .5, 0 ];
    if (n === 'rim')
        return [ .95, 0 ];
    if (n === 'edge1' || n === 'edge2')
        return [ t < LIP ? 1 : .5 + .5 * ease((t - LIP) / .09), 0 ];
    const inS = Math.min(s, p.w - s) - p.post, inT = Math.min(t, p.h - t) - p.rail;
    if (inT < 0)
        return [ .7 + .3 * ease(-inT / .02), 0 ];
    if (inS < 0)
        return [ (.45 + .55 * ease(inT / .04)) * (.75 + .25 * ease(-inS / .02)), 0 ];
    let f = 1;
    if (p.post) {
        const up = brace(p, s, true), eu = Math.abs(t - up.mid) - up.half, k = up.half * 2 / .44;
        if (eu < 0)
            return [ .55 + .45 * ease(-eu / k / .03), 0 ];
        const lo = brace(p, s, false), el = Math.abs(t - lo.mid) - lo.half;
        if (el < 0)
            return [ (.55 + .45 * ease(-el / k / .03)) * (.45 + .55 * ease(eu / k / .1)), 0 ];
        f = .5 + .5 * ease(Math.min(eu, el) / k / .16);
    }
    const g = (t - p.first) / p.pitch, e = Math.abs(g - Math.round(g)) * p.pitch,
          side = p.post ? .55 + .45 * ease(Math.min(inS, inT) / .32) : .38 + .62 * ease(Math.min(inS, inT) / .6);
    return [ f * side * (.72 + .28 * ease((e - GROOVE) / .08)), 1 - ease((e - GROOVE + .012) / .02) ];
};
for (const [n, p] of Object.entries(PANELS))
    for (let y = p.y - PAD; y < p.y + p.h * D + PAD; y++)
        for (let x = p.x - PAD; x < p.x + p.w * D + PAD; x++) {
            const s = Math.max(0, Math.min(p.w, (x + .5 - p.x) / D)),
                  t = Math.max(0, Math.min(p.h, (y + .5 - p.y) / D)), k = (y * W + x) * 3,
                  [ f, deep ] = shade(n, p, s, t);
            let c = [ 0, 1, 2 ].map(i => im[k + i] * f * (1 - deep) + DEEP[i] * deep);
            for (const q of NAILS[n] || []) {
                const dx = (s - q[0]) / NAIL, dy = (t - q[1]) / NAIL, l = Math.hypot(dx, dy);
                if (l > 1.7)
                    continue;
                const e = 1 - ease((l - .86) / .16), sh = .55 + .45 * ease((l - .9) / .8),
                      h = sample(v, HEAD[0] + dx * HR, HEAD[1] + dy * HR);
                c = c.map((a, i) => a * sh * (1 - e) + h[i] * e);
            }
            for (let i = 0; i < 3; i++)
                im[k + i] = Math.round(Math.min(255, c[i]));
        }
save(out, W, W, im);
