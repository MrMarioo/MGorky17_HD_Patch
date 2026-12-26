// node detale.js in.png back_view.png out.png : draws the dark gaps, the shade along the frame, the board joints and the nail heads
const {W, D, B, GAP, N, SIZE, PANELS, REVEAL, DARK, NAIL, plank, nails} = require('./uklad.js'),
                                                                 {readPng, save, sample} = require('./obraz.js');
const [inp, view, out] = process.argv.slice(2), m = readPng(inp), v = readPng(view), im = m.rgb;
const ease = x => {
    x = Math.max(0, Math.min(1, x));
    return x * x * (3 - 2 * x);
};
const DEEP = [ 26, 17, 11 ], HEAD = [ 1592, 177 ], HR = 25;
for (const P of Object.values(PANELS)) {
    const w = P.swap ? P.h : SIZE, h = P.swap ? SIZE : P.h, all = nails(P.h), small = [];
    for (let i = 0; i < N; i++) {
        const [t, d] = plank(P.h, i);
        for (const [e, s] of [[ 0, B + .13 ], [ 1, SIZE - B - .13 ]])
            small.push([ s, t + d * ((i + e) % 2 ? .3 : .68) ]);
    }
    for (let y = Math.round(P.y) - 6; y < P.y + h * D + 6; y++)
        for (let x = Math.round(P.x) - 6; x < P.x + w * D + 6; x++) {
            const a = Math.max(0, Math.min(w, (x + .5 - P.x) / D)), b = Math.max(0, Math.min(h, (y + .5 - P.y) / D)),
                  [ s, t ] = P.swap ? [ b, a ] : [ a, b ], k = (y * W + x) * 3;
            let c = [ im[k], im[k + 1], im[k + 2] ];
            const inS = Math.min(s, SIZE - s) - B, inT = Math.min(t, P.h - t) - B;
            if (inS > 0 && inT > 0) {
                const pitch = (P.h - 2 * B) / N, g = Math.abs((t - B) / pitch - Math.round((t - B) / pitch)) * pitch,
                      f = (.6 + .4 * ease(Math.min(inS, inT) / .32)) * (.72 + .28 * ease((g - GAP / 2) / .09)),
                      deep = 1 - ease((g - GAP / 2 + .012) / .02);
                c = c.map((x, i) => x * f * (1 - deep) + DEEP[i] * deep);
            } else if (inS <= 0 && inT > 0) {
                const f = .45 + .55 * ease((inT - .008) / .035);
                c = c.map(x => x * f);
            }
            for (const [list, r] of [[ all, NAIL ], [ small, NAIL * .45 ]])
                for (const n of list) {
                    const dx = (s - n[0]) / r, dy = (t - n[1]) / r, l = Math.hypot(dx, dy);
                    if (l > 1.7)
                        continue;
                    const sh = .55 + .45 * ease((l - .9) / .8), e = 1 - ease((l - .86) / .16),
                          q = sample(v, HEAD[0] + dx * HR, HEAD[1] + dy * HR).map(x => x * .62);
                    c = c.map((x, i) => x * sh * (1 - e) + q[i] * e);
                }
            for (let i = 0; i < 3; i++)
                im[k + i] = Math.round(Math.min(255, c[i]));
        }
}
for (let y = 0; y < REVEAL.y + REVEAL.len * D + 6; y++)
    for (let x = Math.round(REVEAL.x) - 6; x < REVEAL.x + REVEAL.depth * D + 6; x++) {
        const f = .6 - .33 * ease((x + .5 - REVEAL.x) / D / .24);
        for (let i = 0; i < 3; i++)
            im[(y * W + x) * 3 + i] *= f;
    }
for (let y = DARK.y - 8; y < DARK.y + DARK.size + 8; y++)
    for (let x = DARK.x - 8; x < DARK.x + DARK.size + 8; x++)
        for (let i = 0; i < 3; i++)
            im[(y * W + x) * 3 + i] = DEEP[i] * .7;
save(out, W, W, im);
