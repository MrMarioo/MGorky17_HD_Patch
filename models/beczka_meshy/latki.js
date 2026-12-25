// node latki.js in.png out.png : paints out the copied crack and the scribble that Meshy added to the side wall, with texture cloned from the best matching place nearby
const fs = require('fs'), SL = require('../../tools/spr_lib.js'),
      lib = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    lib.slice(0, lib.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [inp, out] = process.argv.slice(2), m = readPng(inp), {w, h} = m, src = Buffer.from(m.rgb),
            dst = Buffer.from(m.rgb), GROW = 11, SOFT = 5;
const BOXES = [ [ 474, 380, 762, 684 ], [ 1455, 380, 1650, 625 ] ];
const line = new Uint8Array(w * h);
for (const [x0, y0, x1, y1] of [...BOXES, [ 235, 400, 520, 670 ]]) {
    const hot = (x, y) => {
        const s = [ 0, 0, 0 ];
        for (let dy = -1; dy < 2; dy++)
            for (let dx = -1; dx < 2; dx++)
                for (let g = 0; g < 3; g++)
                    s[g] += src[((y + dy) * w + x + dx) * 3 + g] / 9;
        return s[0] > 172 && s[1] > 92 && s[0] - s[2] > 110;
    };
    const seen = new Set();
    for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
            if (seen.has(y * w + x) || !hot(x, y))
                continue;
            const st = [ [ x, y ] ], l = [];
            seen.add(y * w + x);
            while (st.length) {
                const p = st.pop();
                l.push(p);
                for (let dy = -2; dy < 3; dy++)
                    for (let dx = -2; dx < 3; dx++) {
                        const a = p[0] + dx, c = p[1] + dy, k = c * w + a;
                        if (a >= x0 && c >= y0 && a < x1 && c < y1 && !seen.has(k) && hot(a, c)) {
                            seen.add(k);
                            st.push([ a, c ]);
                        }
                    }
            }
            if (l.length > 60)
                for (const p of l)
                    line[p[1] * w + p[0]] = 1;
        }
}
for (const [x0, y0, x1, y1] of BOXES) {
    const M = [], G = GROW + SOFT;
    for (let y = y0 - G; y < y1 + G; y++)
        for (let x = x0 - G; x < x1 + G; x++) {
            let d = 1e9;
            for (let dy = -G; dy <= G; dy++)
                for (let dx = -G; dx <= G; dx++) {
                    const a = x + dx, c = y + dy;
                    if (a >= x0 && c >= y0 && a < x1 && c < y1 && line[c * w + a])
                        d = Math.min(d, Math.hypot(dx, dy));
                }
            if (d < G)
                M.push([ x, y, Math.min(1, (G - d) / SOFT) ]);
        }
    const edge = M.filter(p => p[2] < 1);
    let best = [ 1e18, 0, 0 ];
    for (let dy = -90; dy <= 90; dy += 6)
        for (let dx = -330; dx <= 330; dx += 6) {
            if (Math.hypot(dx, dy) < 30)
                continue;
            let bad = false, s = 0;
            for (let i = 0; i < M.length && !bad; i += 3) {
                const y = M[i][1] + dy, x = (M[i][0] + dx + w) % w;
                bad = y < 330 || y > 715 || line[y * w + x];
            }
            if (bad)
                continue;
            for (let i = 0; i < edge.length; i += 2) {
                const a = (edge[i][1] * w + edge[i][0]) * 3,
                      c = ((edge[i][1] + dy) * w + (edge[i][0] + dx + w) % w) * 3;
                for (let g = 0; g < 3; g++)
                    s += (src[a + g] - src[c + g]) ** 2;
            }
            if (s < best[0])
                best = [ s, dx, dy ];
        }
    if (best[0] > 1e17)
        throw Error('brak miejsca do skopiowania');
    for (const [x, y, e] of M)
        for (let g = 0; g < 3; g++) {
            const a = (y * w + x) * 3 + g, c = ((y + best[2]) * w + (x + best[1] + w) % w) * 3 + g;
            dst[a] = Math.round(src[a] * (1 - e) + src[c] * e);
        }
    console.log('latka', [ x0, y0, x1, y1 ].join(), 'pikseli', M.length, 'przesuniecie', best[1], best[2]);
}
fs.writeFileSync(out, SL.png({w, h, rgb : dst, a : Buffer.alloc(w * h, 255)}));
